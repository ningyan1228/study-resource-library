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
  let rooms = baseRooms, seats = [], currentRequest = null, mutating = false, refreshQueued = false;
  const el = { time: $("#pomodoroTime"), status: $("#pomodoroStatus"), start: $("#pomodoroStart"), reset: $("#pomodoroReset"), task: $("#studyTask"), exam: $("#examType"), stage: $("#studyStage"), region: $("#studyRegion"), connection: $("#roomConnection"), seats: $("#classroomSeats"), seatNote: $("#seatSelectionNote"), seat: $("#studySeat"), halls: $("#studyRoomHalls") };
  const fields = [[el.task, "task"], [el.exam, "examType"], [el.stage, "stage"], [el.region, "region"]];
  const activity = () => running ? "focus" : resting ? "break" : "idle";
  const labelForSeat = id => { const index = Number(String(id).split("-seat-").pop()) - 1; return `${String.fromCharCode(65 + Math.floor(index / 6))}${index % 6 + 1}`; };
  const escape = text => String(text).replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  function updateText(id, value) { const node = $(id); if (node) node.textContent = String(value); }
  function syncFields() { fields.forEach(([node, key]) => { node.value = profile[key]; }); el.seat.value = profile.seatId; }
  function setBusy() {
    el.halls.setAttribute("aria-busy", String(mutating));
    fields.forEach(([node]) => { node.disabled = mutating; }); el.seat.disabled = mutating;
    el.halls.querySelectorAll("button").forEach(button => { button.disabled = mutating; });
    el.seats.querySelectorAll("button").forEach(button => { button.disabled = mutating || button.dataset.occupied === "true"; });
  }
  fields.forEach(([node, key]) => node.addEventListener("change", () => changeProfile({ [key]: node.value })));
  el.seat.addEventListener("change", () => changeProfile({ seatId: el.seat.value }));
  function todayKey() { return new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Shanghai" }); }
  function focusCount() { return Number(storage.get(focusKey, {})[todayKey()] || 0); }
  function renderFocusCount() { updateText("#todayFocusCount", `今日 ${focusCount()} 次`); }
  function renderTimer() {
    const minutes = String(Math.floor(remaining / 60)).padStart(2, "0"), seconds = String(remaining % 60).padStart(2, "0");
    el.time.textContent = `${minutes}:${seconds}`;
    el.status.textContent = running ? "正在专注中" : resting ? "休息中 · 座位保留" : "准备开始";
    el.start.textContent = running ? "暂停" : remaining === duration ? "开始专注" : "继续专注";
    document.title = running ? `${minutes}:${seconds}｜上岸自习室` : "上岸自习室｜学习资源库";
  }
  function finishFocus() {
    running = false; resting = true; clearInterval(timer);
    const data = storage.get(focusKey, {}); data[todayKey()] = focusCount() + 1; storage.set(focusKey, data);
    remaining = duration; renderFocusCount(); renderTimer(); renderSeats(); reportPresence();
    window.alert("这一轮专注完成，休息一下，再继续向上岸靠近。");
  }
  function toggleTimer() {
    running = !running; resting = !running;
    if (running) timer = window.setInterval(() => { remaining -= 1; if (remaining <= 0) finishFocus(); else renderTimer(); }, 1000);
    else clearInterval(timer);
    renderTimer(); renderSeats(); reportPresence();
  }
  el.start.addEventListener("click", toggleTimer);
  el.reset.addEventListener("click", () => { running = false; resting = false; clearInterval(timer); remaining = duration; renderTimer(); renderSeats(); reportPresence(); });
  document.querySelectorAll("[data-minutes]").forEach(button => button.addEventListener("click", () => {
    if (running) return;
    duration = Number(button.dataset.minutes) * 60; remaining = duration;
    document.querySelectorAll("[data-minutes]").forEach(item => item.classList.toggle("is-active", item === button)); renderTimer();
  }));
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
  function renderSeats() {
    const occupied = new Map(seats.map(person => [person.seatId, person]));
    const focused = document.activeElement?.dataset?.seat;
    el.seat.innerHTML = '<option value="">暂不入座</option>' + Array.from({ length: 36 }, (_, index) => {
      const id = `${profile.roomId}-seat-${index + 1}`, taken = occupied.has(id) && profile.seatId !== id;
      return `<option value="${id}" ${taken ? "disabled" : ""}>${labelForSeat(id)}${taken ? "（已有人）" : ""}</option>`;
    }).join(""); el.seat.value = profile.seatId;
    el.seats.innerHTML = Array.from({ length: 36 }, (_, index) => {
      const id = `${profile.roomId}-seat-${index + 1}`, person = occupied.get(id), mine = Boolean(person && profile.seatId === id);
      const onBreak = Boolean(person && (mine ? activity() === "break" : person.activityState === "break"));
      const status = onBreak ? "休息中" : mine ? "我的座位" : person ? person.task === "安静自习" ? "自习中" : `${person.task}中` : "空座";
      return `<button type="button" class="classroom-seat ${person ? "is-occupied" : ""} ${mine ? "is-mine" : ""} ${onBreak ? "is-resting" : ""}" data-seat="${id}" data-occupied="${Boolean(person && !mine)}" aria-label="${labelForSeat(id)} 座位，${escape(status)}${mine ? "，我的座位" : ""}" ${person && !mine ? "disabled" : ""}><span class="seat-number">${labelForSeat(id)}</span><span class="seat-person"></span><span class="seat-task">${escape(status)}</span></button>`;
    }).join("");
    el.seats.querySelectorAll("[data-seat]").forEach(button => {
      button.addEventListener("click", () => changeProfile({ seatId: button.dataset.seat }));
      if (focused === button.dataset.seat) button.focus({ preventScroll: true });
    });
    if (!el.seatNote.classList.contains("is-error")) el.seatNote.textContent = profile.seatId ? `你已入座 ${labelForSeat(profile.seatId)}${resting ? " · 休息中，座位保留" : ""}；离开页面 2 分钟后座位会自动释放。` : "请选择一个空座入座；离开页面 2 分钟后座位会自动释放。";
    setBusy();
  }
  function accept(data, next) {
    if (!Array.isArray(data.rooms) || !Array.isArray(data.seats) || !validRoom(data.roomId)) throw new Error("自习室正在更新，请稍后刷新");
    profile = { ...next, roomId: data.roomId, seatId: data.roomId === next.roomId ? next.seatId : "" };
    storage.set(roomKey, profile); rooms = data.rooms; seats = data.seats;
    updateText("#studyRoomOnline", data.onlineCount ?? 0); updateText("#allRoomsOnline", data.totalOnlineCount ?? 0); updateText("#classroomOnline", data.onlineCount ?? 0);
    updateText("#matchExam", data.match?.sameExam ?? 0); updateText("#matchStage", data.match?.sameStage ?? 0); updateText("#matchRegion", data.match?.sameRegion ?? 0);
    updateText("#matchNote", "仅匹配当前馆内的同学，不展示个人身份或联系方式。");
    el.seatNote.classList.remove("is-error"); renderRooms(); renderSeats(); syncFields();
    el.connection.textContent = `${data.roomName}已连接 · 仅统计活跃匿名座位`;
  }
  async function send(next) {
    const controller = new AbortController(); const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const payload = { visitorId: next.id, roomId: next.roomId, examType: next.examType, stage: next.stage, region: next.region, task: running ? next.task : "安静自习", seatId: next.seatId, activityState: activity() };
      const response = await fetch(`${apiBase}/api/study-room/presence`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload), signal: controller.signal });
      const data = await response.json(); if (!response.ok || !data.ok) { const error = new Error(data.error || "连接失败"); error.code = data.code; throw error; }
      accept(data, next); return true;
    } finally { clearTimeout(timeout); }
  }
  function showError(error) {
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
    try { if (currentRequest) await currentRequest; await send({ ...profile, ...patch }); }
    catch (error) { showError(error); syncFields(); }
    finally { mutating = false; setBusy(); flushRefresh(); }
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) reportPresence(); });
  window.setInterval(reportPresence, 45000);
  syncFields(); renderRooms(); renderSeats(); renderFocusCount(); renderTimer(); reportPresence();
})();
