(() => {
  const apiBase = String(window.STUDY_RESOURCE_API_BASE || "").replace(/\/$/, "");
  const $ = selector => document.querySelector(selector);
  const storage = { get(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch (_) { return fallback; } }, set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) {} } };
  const roomKey = "study-room-profile-v2", focusKey = "study-room-focus-v1";
  const baseRooms = [{ id: "gk", name: "公考馆" }, { id: "ky", name: "考研馆" }, { id: "zh", name: "综合馆" }];
  const validRoom = value => /^(gk|ky|zh)(?:-([2-9]|[1-9]\d+))?$/.test(value);
  const saved = storage.get(roomKey, {});
  let profile = { id: "", examType: "公务员", stage: "基础", region: "未选择", task: "刷题", roomId: "gk", seatId: "", ...(saved && typeof saved === "object" ? saved : {}) };
  if (!/^[a-zA-Z0-9_-]{8,100}$/.test(profile.id)) profile.id = (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`).replace(/[^a-zA-Z0-9_-]/g, "");
  if (!validRoom(profile.roomId)) profile.roomId = "gk";
  if (/^seat-(?:[1-9]|[12]\d|3[0-6])$/.test(profile.seatId)) { profile.roomId = "gk"; profile.seatId = `gk-${profile.seatId}`; }
  if (!String(profile.seatId).startsWith(`${profile.roomId}-seat-`)) profile.seatId = "";
  let duration = 25 * 60, remaining = duration, running = false, resting = false, timer = 0;
  let deadline = 0, paused = false;
  let claiming = false, connected = null, quickIssue = '';
  function syncClock() {
    if (!running) return;
    remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    if (!remaining) finishFocus();
  }
  function tick() {
    const previous=remaining;
    syncClock();
    if (remaining!==previous) { renderTimer(); updateSeatProgress(); }
  }
  let rooms = baseRooms, seats = [], currentRequest = null, mutating = false, refreshQueued = false;
  const el = { time: $("#pomodoroTime"), status: $("#pomodoroStatus"), start: $("#pomodoroStart"), reset: $("#pomodoroReset"), task: $("#studyTask"), exam: $("#examType"), stage: $("#studyStage"), region: $("#studyRegion"), connection: $("#roomConnection"), seats: $("#classroomSeats"), seatNote: $("#seatSelectionNote"), seat: $("#studySeat"), halls: $("#studyRoomHalls") };
  const quick = {
    root:$('.quick-focus'), title:$('#quickFocusTitle'), context:$('#quickContext'),
    presets:$('.quick-presets'), start:$('#quickStart'), local:$('#quickLocal'),
    clock:$('#quickClock'), help:$('#quickHelp'), message:$('#quickMessage')
  };
  const fields = [[el.task, "task"], [el.exam, "examType"], [el.stage, "stage"], [el.region, "region"]];
  const taskKey = "study-room-tasks-v1";
  const rememberedTasks = storage.get(taskKey, {});
  const taskMemory = rememberedTasks && typeof rememberedTasks === "object" ? rememberedTasks : {};
  const taskSets = {
    gk: [["行测四大板块", ["言语理解", "资料分析", "数量关系", "判断推理"]], ["考公综合", ["申论", "时政", "公基", "刷题", "晚自习", "面试", "整理资料", "安静自习"]]],
    ky: [["考研公共课", ["考研政治", "英语一", "英语二", "数学一", "数学二", "数学三"]], ["专业与复试", ["专业课一", "专业课二", "专业课背诵", "真题练习", "复试专业课", "复试英语", "整理笔记"]]],
    zh: [["通用学习", ["自主学习", "阅读", "写作", "外语学习", "课程学习", "作业练习", "技能学习", "整理笔记"]]]
  };
  const taskFamily = roomId => roomId.split("-")[0];
  const taskDefault = family => family === "gk" ? "刷题" : taskSets[family][0][1][0];
  if (!taskMemory[taskFamily(profile.roomId)]) taskMemory[taskFamily(profile.roomId)] = { value: taskFamily(profile.roomId) === "gk" ? profile.task : taskDefault(taskFamily(profile.roomId)) };
  profile.task = taskMemory[taskFamily(profile.roomId)].value || taskDefault(taskFamily(profile.roomId));
  function renderTaskOptions() {
    const family = taskFamily(profile.roomId), presets = taskSets[family];
    el.task.replaceChildren();
    for (const [name, values] of presets) { const group = document.createElement("optgroup"); group.label = name; values.forEach(value => group.append(new Option(value, value))); el.task.append(group); }
    const custom = taskMemory[family]?.custom;
    const extra = new Set([custom, profile.task].filter(value => value && !presets.some(([, values]) => values.includes(value))));
    if (extra.size) { const group = document.createElement("optgroup"); group.label = "我的学习内容"; extra.forEach(value => group.append(new Option(value, value))); el.task.append(group); }
    const stage = profile.stage === "面试" && family === "ky" ? "复试" : profile.stage === "复试" && family !== "ky" ? "面试" : profile.stage;
    el.stage.replaceChildren(...["起步", "基础", "强化", "冲刺", family === "ky" ? "复试" : "面试"].map(value => new Option(value, value)));
    profile.stage = stage;
  }
  const activity = () => running ? "focus" : resting ? "break" : "idle";
  const labelForSeat = id => { const index = Number(String(id).split("-seat-").pop()) - 1; return `${String.fromCharCode(65 + Math.floor(index / 6))}${index % 6 + 1}`; };
  const escape = text => String(text).replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  function updateText(id, value) { const node = $(id); if (node) node.textContent = String(value); }
  function syncFields() { renderTaskOptions(); fields.forEach(([node, key]) => { node.value = profile[key]; }); el.seat.value = profile.seatId; }
  function setBusy() {
    el.halls.setAttribute("aria-busy", String(mutating));
    fields.forEach(([node]) => { node.disabled = mutating; }); el.seat.disabled = mutating;
    $("#editStudyTask").disabled = mutating; $("#saveStudyTask").disabled = mutating;
    el.halls.querySelectorAll("button").forEach(button => { button.disabled = mutating; });
    el.seats.querySelectorAll("button").forEach(button => { button.disabled = mutating; });
    el.start.disabled = el.reset.disabled = claiming;
    renderQuick();
  }
  fields.forEach(([node, key]) => node.addEventListener("change", () => changeProfile({ [key]: node.value })));
  el.seat.addEventListener("change", () => changeProfile({ seatId: el.seat.value }));
  $("#editStudyTask").addEventListener("click", () => { $("#customStudyTask").value = profile.task; $("#taskEditor").hidden = false; $("#taskEditError").textContent = ""; $("#customStudyTask").focus(); });
  $("#cancelStudyTask").addEventListener("click", () => { $("#taskEditor").hidden = true; $("#editStudyTask").focus(); });
  $("#saveStudyTask").addEventListener("click", async () => {
    const value = $("#customStudyTask").value.replace(/\s+/g, " ").trim();
    if (!value || [...value].length > 32) { $("#taskEditError").textContent = "请填写 1–32 个字的学习内容。"; return; }
    if (await changeProfile({ task: value })) { taskMemory[taskFamily(profile.roomId)].custom = value; storage.set(taskKey, taskMemory); $("#taskEditor").hidden = true; syncFields(); $("#editStudyTask").focus(); }
  });
  $("#customStudyTask").addEventListener("keydown", event => { if (event.key === "Enter" && !event.isComposing) { event.preventDefault(); $("#saveStudyTask").click(); } if (event.key === "Escape") $("#cancelStudyTask").click(); });
  function todayKey() { return new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Shanghai" }); }
  function focusCount() { return Number(storage.get(focusKey, {})[todayKey()] || 0); }
  function renderFocusCount() { updateText("#todayFocusCount", `今日 ${focusCount()} 次`); }
  function renderQuick() {
    const active=running || paused;
    const room=rooms.find(room=>room.id===profile.roomId);
    const seat=profile.seatId && connected ? labelForSeat(profile.seatId) : '';
    const full=connected && !seat && seats.length>=36;
    const issue=quickIssue || (connected===false || !apiBase ? '暂时无法同步座位，可以稍后重试。' : full ? '本馆已满，可以换个自习馆。' : '');
    const text=(node,value)=>{if(node.textContent!==value)node.textContent=value;};
    text(quick.title,running?'正在专注':paused?'已暂停':'专心学一会儿');
    const task=profile.task || '安静自习';
    const place=seat ? (room?.name || '')+' '+seat : active ? (profile.seatId?'座位未同步':'独立计时') :
      full ? '请切换自习馆' : profile.seatId ? (connected===false?'座位未同步':'正在确认座位') : '自动选空座';
    const custom=!active && ![25,45,60].includes(duration/60);
    text(quick.context,place+' · '+task+(custom?' · '+duration/60+' 分钟':''));
    quick.context.title=quick.context.textContent;
    quick.presets.hidden=active;
    quick.clock.hidden=!active;
    if(active) text(quick.clock,el.time.textContent);
    text(quick.start,claiming?'正在入座…':running?'暂停':paused?'继续专注':
      seat?'开始专注':full?'本馆已满':issue?'重试入座':'入座并开始');
    quick.start.disabled=mutating || (!active && full);
    quick.local.disabled=mutating;
    quick.root.classList.toggle('in-progress',active);
    quick.root.setAttribute('aria-busy',String(claiming));
    quick.help.hidden=active || claiming || !issue;
    text(quick.message,issue);
    quick.presets.querySelectorAll('button').forEach(button=>{
      button.setAttribute('aria-pressed',String(Number(button.dataset.quickMinutes)*60===duration));
      button.disabled=mutating || active;
    });
    document.querySelectorAll('[data-minutes], #customDuration').forEach(button=>{button.disabled=running || claiming;});
  }

  function renderTimer() {
    const minutes = String(Math.floor(remaining / 60)).padStart(2, "0"), seconds = String(remaining % 60).padStart(2, "0");
    el.time.textContent = `${minutes}:${seconds}`;
    el.status.textContent = running ? "正在专注中" : resting ? (profile.seatId && connected ? "休息中 · 座位保留" : "休息中") : "准备开始";
    el.start.textContent = running ? "暂停" : paused ? "继续专注" : "开始专注";
    renderQuick();
    document.title = running ? `${minutes}:${seconds}｜上岸自习室` : "上岸自习室｜学习资源库";
  }
  function finishFocus() {
    running = false; resting = true; paused = false; clearInterval(timer);
    const data = storage.get(focusKey, {}); data[todayKey()] = focusCount() + 1; storage.set(focusKey, data);
    remaining = duration; renderFocusCount(); renderTimer(); renderSeats(); reportPresence();
    window.studySettlement.complete(duration, profile.task);
  }
  function toggleTimer() {
    const wasRunning = running;
    syncClock();
    if (wasRunning && !running) return;
    running = !running; resting = !running; paused = !running;
    if (running) { deadline = Date.now() + remaining * 1000; timer = window.setInterval(tick, 250); }
    else clearInterval(timer);
    renderTimer(); renderSeats(); reportPresence();
  }
  el.start.addEventListener("click", toggleTimer);
  // Serialize seat claims with the same presence request used by manual seating.
  // A competing click can take the chosen seat. Retry other free seats only when
  // the user asked us to choose, and never start a second timer.
  async function quickStart() {
    if (mutating) return;
    if (running || paused) { toggleTimer(); return; }
    if (!apiBase) { connected=false;renderQuick();return; }
    claiming=mutating=true;quickIssue='';setBusy();
    try {
      if (currentRequest) await currentRequest;
      if (!connected) await send({...profile});
      const fixed=profile.seatId;
      const taken=new Set(seats.map(seat=>seat.seatId));
      const free=Array.from({length:36},(_,i)=>profile.roomId+'-seat-'+(i+1)).filter(id=>!taken.has(id));
      for (let n=0; n<3 && (fixed || free.length); n++) {
        const id=fixed || free.splice(Math.floor(Math.random()*free.length),1)[0];
        try {
          await send({...profile,seatId:id});
          if (profile.seatId!==id || !seats.some(seat=>seat.seatId===id)) {
            throw new Error('座位尚未确认，请重新选择。');
          }
          toggleTimer();
          return;
        } catch(error) {
          if(error.code!=='SEAT_TAKEN') throw error;
          if(fixed) {
            profile.seatId='';storage.set(roomKey,profile);
            quickIssue='原座位已有同学，请重新入座。';refreshQueued=true;return;
          }
        }
      }
      quickIssue='座位刚被选走，请再试一次或换个馆。';
      refreshQueued=true;
    } catch(error) {
      showError(error);
      if(error.code==='ROOM_CLOSED' || error.code==='SEAT_TAKEN') {
        profile.seatId='';storage.set(roomKey,profile);refreshQueued=true;
      }
    } finally {
      claiming=mutating=false;setBusy();renderTimer();flushRefresh();
    }
  }
  quick.start.addEventListener('click',quickStart);
  quick.local.addEventListener('click',()=>{
    if(running || mutating) return;
    profile.seatId='';storage.set(roomKey,profile);
    quickIssue='';toggleTimer();quick.start.focus({preventScroll:true});
  });
  quick.presets.addEventListener('click',event=>{
    const preset=event.target.closest('[data-quick-minutes]');
    if(preset && !running && !paused && !mutating) {
      document.querySelector('[data-minutes="'+preset.dataset.quickMinutes+'"]').click();
    }
  });
  el.reset.addEventListener("click", () => { running = false; resting = false; paused = false; clearInterval(timer); remaining = duration; renderTimer(); renderSeats(); reportPresence(); });
  document.querySelectorAll("[data-minutes]").forEach(button => button.addEventListener("click", () => {
    if (running) return;
    duration = Number(button.dataset.minutes) * 60; remaining = duration; paused = false;
    $("#customDuration").classList.remove("is-active");
    document.querySelectorAll("[data-minutes]").forEach(item => item.classList.toggle("is-active", item === button)); renderTimer(); renderSeats(); reportPresence();
  }));
  const durationDialog = $("#durationDialog"), durationInput = $("#durationMinutes");
  $("#customDuration").addEventListener("click", () => {
    if (running) return;
    const savedMinutes = storage.get("study-room-custom-minutes-v1", 90);
    durationInput.value = Number.isInteger(savedMinutes) && savedMinutes >= 1 && savedMinutes <= 240 ? savedMinutes : 90;
    $("#durationError").textContent = ""; durationDialog.showModal(); durationInput.focus(); durationInput.select();
  });
  $("#cancelDuration").addEventListener("click", () => durationDialog.close());
  durationDialog.addEventListener("close", () => $("#customDuration").focus());
  $("#durationForm").addEventListener("submit", event => {
    event.preventDefault();
    const minutes = Number(durationInput.value);
    if (running || !Number.isInteger(minutes) || minutes < 1 || minutes > 240) { $("#durationError").textContent = "请输入 1–240 的整数分钟。"; return; }
    duration = minutes * 60; remaining = duration; paused = false;
    storage.set("study-room-custom-minutes-v1", minutes);
    document.querySelectorAll("[data-minutes]").forEach(button => button.classList.remove("is-active"));
    $("#customDuration").textContent = minutes + " 分钟"; $("#customDuration").classList.add("is-active");
    renderTimer(); renderSeats(); reportPresence(); durationDialog.close();
  });
  function renderRooms() {
    const focused = document.activeElement?.dataset?.room;
    el.halls.replaceChildren();
    for (const room of rooms) {
      const button = document.createElement("button"); button.type = "button"; button.dataset.room = room.id;
      button.className = room.id === profile.roomId ? "is-active" : "";
      button.setAttribute("aria-pressed", String(room.id === profile.roomId));
      const name = document.createElement("span"); name.textContent = room.name;
      const count = document.createElement("small"); count.textContent = `${room.onlineCount ?? 0}/36`;
      button.append(name, count); button.addEventListener("click", () => { if (room.id !== profile.roomId) changeProfile({ roomId: room.id, seatId: "" }); });
      el.halls.append(button);
      if (focused === room.id) button.focus({ preventScroll: true });
    }
    updateText("#currentRoomName", rooms.find(room => room.id === profile.roomId)?.name || "公考馆"); setBusy();
  }
  let seatsReceivedAt = performance.now();
  function updateSeatProgress() {
    const elapsed = Math.max(0, (performance.now() - seatsReceivedAt) / 1000);
    for (const seat of seats) {
      const mine = seat.seatId === profile.seatId;
      const state = mine ? activity() : seat.activityState;
      const info = mine ? { durationSeconds: duration, remainingSeconds: remaining } : seat.progress;
      const node = el.seats.querySelector('[data-seat="' + seat.seatId + '"] .seat-progress');
      if (!node) continue;
      node.hidden = !info || state === 'idle';
      if (node.hidden) continue;
      const left = Math.max(0, Math.ceil(info.remainingSeconds - (!mine && state === 'focus' ? elapsed : 0)));
      const label = state === 'break' ? '休息中' : left ? Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0') : '待同步';
      node.style.setProperty('--progress', Math.min(1, Math.max(0, 1 - left / info.durationSeconds)) * 360 + 'deg');
      node.querySelector('small').textContent = label;
      node.setAttribute('aria-label', state === 'break' ? '休息中，座位保留' : '本轮剩余 ' + label);
      node.title = node.getAttribute('aria-label');
    }
  }
  function renderSeats() {
    const occupied = new Map(seats.map(person => [person.seatId, person]));
    const focused = document.activeElement?.dataset?.seat;
    updateText('#classroomTitle',profile.seatId && occupied.has(profile.seatId) ? '静心自习 · 已入座 '+labelForSeat(profile.seatId) : '静心自习 · 请选择座位');
    el.seat.innerHTML = '<option value="">暂不入座</option>' + Array.from({ length: 36 }, (_, index) => {
      const id = `${profile.roomId}-seat-${index + 1}`, taken = occupied.has(id) && profile.seatId !== id;
      return `<option value="${id}" ${taken ? "disabled" : ""}>${labelForSeat(id)}${taken ? "（已有人）" : ""}</option>`;
    }).join(""); el.seat.value = profile.seatId;
    el.seats.innerHTML = Array.from({ length: 36 }, (_, index) => {
      const id = `${profile.roomId}-seat-${index + 1}`, person = occupied.get(id), mine = Boolean(person && profile.seatId === id);
      const onBreak = Boolean(person && (mine ? activity() === "break" : person.activityState === "break"));
      const status = onBreak ? "休息中" : mine ? "我的座位" : person ? person.task === "安静自习" ? "自习中" : `${person.task}中` : "空座";
      return `<button type="button" class="classroom-seat ${person ? "is-occupied" : ""} ${mine ? "is-mine" : ""} ${onBreak ? "is-resting" : ""}" data-seat="${id}" data-occupied="${Boolean(person && !mine)}" aria-label="${labelForSeat(id)} 座位，${escape(status)}${mine ? "，我的座位" : person ? "，点击送灯笼" : ""}" title="${person && !mine ? "点一下，为同学送一盏灯" : "选择座位"}"><span class="seat-number">${labelForSeat(id)}</span><span class="seat-person"></span><span class="seat-task">${escape(status)}</span><span class="seat-progress" hidden><i aria-hidden="true"></i><small></small></span></button>`;
    }).join("");
    el.seats.querySelectorAll("[data-seat]").forEach(button => {
      button.addEventListener("click", () => button.dataset.occupied === "true" ? sendApplause(button.dataset.seat) : changeProfile({ seatId: button.dataset.seat }));
      if (focused === button.dataset.seat) button.focus({ preventScroll: true });
    });
    if (!el.seatNote.classList.contains("is-error")) el.seatNote.textContent = profile.seatId ? `你已入座 ${labelForSeat(profile.seatId)}${resting ? " · 休息中，座位保留" : ""}；离开页面 2 分钟后座位会自动释放。` : "请选择一个空座入座；离开页面 2 分钟后座位会自动释放。";
    updateSeatProgress(); setBusy();
  }
  function accept(data, next) {
    if (!Array.isArray(data.rooms) || !Array.isArray(data.seats) || !validRoom(data.roomId)) throw new Error("自习室正在更新，请稍后刷新");
    connected=true;
    if(next.roomId!==profile.roomId || next.seatId) quickIssue='';
    profile = { ...next, roomId: data.roomId, seatId: data.roomId === next.roomId ? next.seatId : "" };
    taskMemory[taskFamily(profile.roomId)] = { ...taskMemory[taskFamily(profile.roomId)], value: profile.task }; storage.set(taskKey, taskMemory);
    storage.set(roomKey, profile); rooms = data.rooms; seats = data.seats; seatsReceivedAt = performance.now();
    updateText("#studyRoomOnline", data.onlineCount ?? 0); updateText("#allRoomsOnline", data.totalOnlineCount ?? 0); updateText("#classroomOnline", data.onlineCount ?? 0);
    updateText("#matchExam", data.match?.sameExam ?? 0); updateText("#matchStage", data.match?.sameStage ?? 0); updateText("#matchRegion", data.match?.sameRegion ?? 0);
    updateText("#matchNote", "仅匹配当前馆内的同学，不展示个人身份或联系方式。");
    el.seatNote.classList.remove("is-error"); renderRooms(); renderSeats(); syncFields();
    el.connection.textContent = `${data.roomName}已连接 · 每 3 秒同步 · 仅统计活跃匿名座位`;
    window.studyCommunity?.update(data, profile.seatId);
  }
  async function send(next) {
    syncClock();
    const controller = new AbortController(); const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const payload = { visitorId: next.id, roomId: next.roomId, examType: next.examType, stage: next.stage, region: next.region, task: running ? next.task : "安静自习", seatId: next.seatId, activityState: activity(), durationSeconds: duration, remainingSeconds: remaining };
      const response = await fetch(`${apiBase}/api/study-room/presence`, { method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload), signal: controller.signal });
      const data = await response.json(); if (!response.ok || !data.ok) { const error = new Error(data.error || "连接失败"); error.code = data.code; throw error; }
      accept(data, next); return true;
    } finally { clearTimeout(timeout); }
  }
  let applausePending = false;
  async function sendApplause(seatId) {
    if (applausePending) return;
    if (!profile.seatId) { window.studyCommunity?.toast('先选个空座，再为同馆同学送一盏灯。'); return; }
    applausePending = true;
    const controller = new AbortController(), timeout = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch(apiBase + '/api/study-room/applause', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ visitorId: profile.id, seatId }), signal: controller.signal });
      const data = await response.json(); if (!response.ok || !data.ok) throw new Error(data.error || '灯笼暂未送达，请稍后重试。');
      window.studyCommunity?.flash(data.seatId, data.applause, false); window.studyCommunity?.toast('小灯笼已送达，陪你一起继续学。');
    } catch (error) { window.studyCommunity?.toast(error.name === 'AbortError' ? '连接超时，请稍后再送。' : error.message); }
    finally { clearTimeout(timeout); applausePending = false; }
  }
  function showError(error) {
    connected=false;renderQuick();
    el.connection.textContent = "自习室暂时未同步，番茄钟仍可正常使用";
    el.seatNote.textContent = error.name === "AbortError" ? "连接超时，请稍后重试。" : error.message || "座位连接失败，请稍后重试。";
    el.seatNote.classList.add("is-error");
  }
  function flushRefresh() { if (refreshQueued) { refreshQueued = false; reportPresence(); } }
  function reportPresence() {
    if (!apiBase || document.hidden) return Promise.resolve(false);
    if (mutating || currentRequest) { refreshQueued = true; return currentRequest || Promise.resolve(false); }
    currentRequest = send({ ...profile }).catch(error => {
      showError(error);
      if (error.code === "SEAT_TAKEN" || error.code === "ROOM_CLOSED") { profile.seatId = ""; storage.set(roomKey, profile); refreshQueued = true; }
      return false;
    }).finally(() => { currentRequest = null; flushRefresh(); });
    return currentRequest;
  }
  async function changeProfile(patch) {
    if (mutating) return;
    mutating = true; setBusy();
    try {
      if (currentRequest) await currentRequest;
      if (patch.roomId) {
        const family = taskFamily(patch.roomId);
        patch.task = taskMemory[family]?.value || taskDefault(family);
        patch.examType = family === "ky" ? "考研" : family === "gk" && profile.examType === "考研" ? "公务员" : family === "zh" ? "其他" : profile.examType;
        patch.stage = family === "ky" && profile.stage === "面试" ? "复试" : family !== "ky" && profile.stage === "复试" ? "面试" : profile.stage;
        $("#taskEditor").hidden = true;
      }
      await send({ ...profile, ...patch }); return true;
    }
    catch (error) { showError(error); syncFields(); return false; }
    finally { mutating = false; setBusy(); flushRefresh(); }
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { tick(); reportPresence(); } });
  window.addEventListener("online", () => { tick(); reportPresence(); });
  window.addEventListener("pageshow", event => { if (event.persisted) { tick(); reportPresence(); } });
  window.setInterval(reportPresence, 3000);
  window.setInterval(() => { if (!running) updateSeatProgress(); }, 1000);
  syncFields(); renderRooms(); renderSeats(); renderFocusCount(); renderTimer(); reportPresence();
})();
