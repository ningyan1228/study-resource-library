"use strict";

// Anonymous, memory-only seats. One visitor owns at most one seat across all halls.
const CAPACITY = 36;
const EXPAND_AT = 29;
const TTL_MS = 120000;
const TYPES = { gk: "公考", ky: "考研", zh: "综合" };
const EXAMS = new Set(["公务员", "事业单位", "教招教资", "考研", "其他"]);
const STAGES = new Set(["起步", "基础", "强化", "冲刺", "面试", "复试"]);
const TASKS = new Set(["言语理解", "资料分析", "数量关系", "判断推理", "申论", "时政", "公基", "刷题", "晚自习", "面试", "整理资料", "安静自习"]);
const REGIONS = new Set(["未选择", "北京", "天津", "河北", "山西", "内蒙古", "辽宁", "吉林", "黑龙江", "上海", "江苏", "浙江", "安徽", "福建", "江西", "山东", "河南", "湖北", "湖南", "广东", "广西", "海南", "重庆", "四川", "贵州", "云南", "西藏", "陕西", "甘肃", "青海", "宁夏", "新疆"]);
function parseRoom(value = "gk") {
  const match = /^(gk|ky|zh)(?:-([2-9]|[1-9]\d+))?$/.exec(String(value));
  const number = match ? Number(match[2] || 1) : NaN;
  if (!Number.isSafeInteger(number)) throw new Error("无效的自习馆");
  return { id: String(value), type: match[1], number };
}
function roomId(type, number) { return number === 1 ? type : `${type}-${number}`; }
function normalizeTask(value) {
  if (typeof value !== "string") return "安静自习";
  const text = value.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, " ").replace(/\s+/g, " ").trim();
  if ([...text].length > 32) throw new Error("学习内容最多 32 个字");
  return text || "安静自习";
}
function roomName(room) {
  const names = ["", "", "二", "三", "四", "五", "六", "七", "八", "九", "十"];
  return TYPES[room.type] + (room.number === 1 ? "" : names[room.number] || String(room.number)) + "馆";
}

module.exports = function createStudyRoomPresence({ now = Date.now, dataDir } = {}) {
  const people = new Map();
  const community = require("./study-room-community")({ now, dataDir });
  const applauseCooldowns = new Map();
  let applauseSequence = 0;
  const openingLeases = new Map();
  function prune() {
    community.accrue(people);
    const time = now();
    for (const [key, until] of applauseCooldowns) if (until <= time) applauseCooldowns.delete(key);
    for (const [id, person] of people) if (time - person.lastSeen > TTL_MS) people.delete(id);
  }
  function halls() {
    const counts = new Map(Object.keys(TYPES).map(type => [type, 0]));
    for (const person of people.values()) counts.set(person.roomId, (counts.get(person.roomId) || 0) + 1);
    // Give newly offered halls a short entry window: the 29th person must be able
    // to leave the original hall and then choose a seat without losing the new tab.
    for (const [id, count] of [...counts]) {
      const room = parseRoom(id);
      if (count >= EXPAND_AT && Number.isSafeInteger(room.number + 1)) {
        const next = roomId(room.type, room.number + 1);
        openingLeases.set(next, now());
      }
    }
    for (const [id, openedAt] of openingLeases) {
      if (now() - openedAt > TTL_MS) openingLeases.delete(id);
      else if (!counts.has(id)) counts.set(id, 0);
    }
    const order = Object.keys(TYPES);
    return [...counts].map(([id, onlineCount]) => {
      const room = parseRoom(id);
      return { ...room, name: roomName(room), onlineCount, capacity: CAPACITY };
    }).sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type) || a.number - b.number);
  }
  function profile(raw) {
    const id = String(raw?.visitorId || "");
    if (!/^[a-zA-Z0-9_-]{8,100}$/.test(id)) throw new Error("缺少匿名座位标识");
    const legacy = raw.roomId === undefined;
    const room = parseRoom(legacy ? "gk" : raw.roomId);
    let seatId = String(raw.seatId || "");
    if (legacy && /^seat-(?:[1-9]|[12]\d|3[0-6])$/.test(seatId)) seatId = `gk-${seatId}`;
    if (seatId && (!seatId.startsWith(`${room.id}-seat-`) || !/^(?:[1-9]|[12]\d|3[0-6])$/.test(seatId.slice(`${room.id}-seat-`.length)))) throw new Error("座位不属于当前馆或座位编号无效");
    return { id, roomId: room.id, legacy, seatId,
      examType: EXAMS.has(raw.examType) ? raw.examType : "公务员",
      stage: STAGES.has(raw.stage) ? raw.stage : "基础",
      region: REGIONS.has(raw.region) ? raw.region : "未选择",
      task: normalizeTask(raw.task),
      progress: Number.isInteger(raw.durationSeconds) && raw.durationSeconds >= 60 && raw.durationSeconds <= 14400 && Number.isFinite(raw.remainingSeconds) && raw.remainingSeconds >= 0 && raw.remainingSeconds <= raw.durationSeconds ? { durationSeconds: raw.durationSeconds, remainingSeconds: Math.ceil(raw.remainingSeconds) } : null,
      activityState: ["focus", "break", "idle"].includes(raw.activityState) ? raw.activityState : raw.task && raw.task !== "安静自习" ? "focus" : "idle"
    };
  }
  function snapshot(view = {}) {
    prune();
    const rooms = halls();
    const requested = parseRoom(view.roomId || "gk");
    const selected = rooms.find(room => room.id === requested.id) || rooms.find(room => room.id === requested.type);
    const occupants = [...people.values()].filter(person => person.roomId === selected.id);
    const others = occupants.filter(person => person.id !== view.id);
    const taskCounts = Object.assign(Object.create(null), Object.fromEntries([...TASKS].map(task => [task, 0])));
    for (const person of occupants) taskCounts[person.task] = (taskCounts[person.task] || 0) + 1;
    return {
      roomId: selected.id, roomName: selected.name, rooms, capacity: CAPACITY,
      community: community.snapshot(),
      onlineCount: occupants.length, totalOnlineCount: people.size, taskCounts,
      match: { sameExam: others.filter(person => person.examType === view.examType).length,
        sameStage: others.filter(person => person.stage === view.stage).length,
        sameRegion: view.region && view.region !== "未选择" ? others.filter(person => person.region === view.region).length : 0,
        hasRegion: Boolean(view.region && view.region !== "未选择") },
      seats: occupants.map(person => ({ seatId: view.legacy ? person.seatId.replace(/^gk-/, "") : person.seatId, task: person.task, activityState: person.activityState, applause: person.applause && now() - person.applause.at < 60000 ? person.applause : null, progress: person.progress ? { durationSeconds: person.progress.durationSeconds, remainingSeconds: Math.max(0, person.progress.remainingSeconds - (person.activityState === "focus" ? Math.floor((now() - person.lastSeen) / 1000) : 0)) } : null })),
      updatedAt: new Date(now()).toISOString()
    };
  }
  function refresh(raw) {
    const next = profile(raw);
    prune();
    if (next.seatId) {
      if (!halls().some(room => room.id === next.roomId)) {
        const error = new Error("该分馆暂未开放，请先切回同类主馆。"); error.code = "ROOM_CLOSED"; throw error;
      }
      const occupied = [...people.values()].find(person => person.id !== next.id && person.seatId === next.seatId);
      if (occupied) { const error = new Error("这个座位刚刚被其他同学选走了，请换一个空座。"); error.code = "SEAT_TAKEN"; throw error; }
      // Validation completes before replacing the old seat, so failed moves keep it intact.
      people.set(next.id, { ...next, applause: people.get(next.id)?.applause, lastSeen: now(), accruedAt: now() });
    } else people.delete(next.id);
    return snapshot(next);
  }
  function applaud(raw) {
    prune();
    const sender = people.get(String(raw?.visitorId || ''));
    const target = [...people.values()].find(person => person.seatId === raw?.seatId);
    if (!sender || !target || sender.id === target.id || sender.roomId !== target.roomId) throw new Error('请先入座，再给同馆同学送灯笼。');
    const senderKey = 'sender:' + sender.id, pairKey = sender.id + ':' + target.id, targetKey = 'target:' + target.id;
    if (applauseCooldowns.has(senderKey) || applauseCooldowns.has(pairKey) || applauseCooldowns.has(targetKey)) throw new Error('灯笼已送到，过一会儿再为同学加油吧。');
    applauseCooldowns.set(senderKey, now() + 30000); applauseCooldowns.set(pairKey, now() + 600000); applauseCooldowns.set(targetKey, now() + 10000);
    target.applause = { id: String(++applauseSequence) + '-' + now(), at: now() };
    return { seatId: target.seatId, applause: target.applause };
  }
  return { refresh, snapshot, applaud };
};
