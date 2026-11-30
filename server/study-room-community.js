"use strict";
const fs = require('fs');
const path = require('path');
const day = time => new Date(time + 8 * 3600000).toISOString().slice(0, 10);
module.exports = function community({ now = Date.now, dataDir } = {}) {
  const file = dataDir && path.join(dataDir, 'study-room-lights.json');
  let days = {};
  if (file) {
    try { const data = JSON.parse(fs.readFileSync(file, 'utf8')); if (data && typeof data === 'object') days = data; }
    catch (error) { if (error.code !== 'ENOENT') console.error('Study room lights: could not read saved totals'); }
  }
  function add(start, end) {
    while (start < end) {
      const date = day(start), boundary = Date.parse(date + 'T00:00:00+08:00') + 86400000;
      const until = Math.min(end, boundary);
      days[date] = Math.max(0, Number(days[date]) || 0) + until - start;
      start = until;
    }
  }
  function accrue(people) {
    const time = now(); let changed = false;
    for (const person of people.values()) {
      const from = person.accruedAt ?? person.lastSeen;
      const end = Math.min(time, person.lastSeen + 120000, person.lastSeen + (person.progress?.remainingSeconds || 0) * 1000);
      if (person.activityState === 'focus' && end > from) { add(from, end); changed = true; }
      person.accruedAt = time;
    }
    if (changed && file) {
      try {
        days = Object.fromEntries(Object.entries(days).sort(([a], [b]) => b.localeCompare(a)).slice(0, 14));
        fs.mkdirSync(dataDir, { recursive: true });
        fs.writeFileSync(file + '.tmp', JSON.stringify(days)); fs.renameSync(file + '.tmp', file);
      } catch { console.error('Study room lights: totals could not be saved'); }
    }
  }
  function snapshot() {
    const totalSeconds = Math.floor(Math.max(0, Number(days[day(now())]) || 0) / 1000);
    return { date: day(now()), totalSeconds, goalSeconds: 36000, lit: totalSeconds >= 36000 };
  }
  return { accrue, snapshot };
};
