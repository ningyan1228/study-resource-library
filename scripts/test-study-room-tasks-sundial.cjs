const assert=require('node:assert/strict');
const {reading}=require('../study-sundial');
for(const [hour,angle]of[[6,-90],[12,0],[14,30],[18,90]])assert.equal(reading(new Date(2026,10,30,hour,0)).angle,angle);
assert.equal(reading(new Date(2026,10,30,14,23)).text,'14:23 · 未时五刻');
assert.equal(reading(new Date(2026,10,30,13,0)).text,'13:00 · 未时初刻');
assert.equal(reading(new Date(2026,10,30,23,0)).text,'23:00 · 子时初刻');
assert.equal(reading(new Date(2026,10,30,0,0)).text,'00:00 · 子时四刻');
assert.equal(reading(new Date(2026,10,30,19,0)).night,true);assert.equal(reading(new Date(2026,10,30,4,59)).night,true);assert.equal(reading(new Date(2026,10,30,5,0)).night,false);
const store=require('../server/study-room-presence')();
const base={visitorId:'task-test-person',roomId:'ky',seatId:'ky-seat-1',examType:'考研',stage:'复试',activityState:'focus'};
for(const task of ['专业课第三章','英语一','数学三','<img src=x onerror=alert(1)>','__proto__','constructor']){const s=store.refresh({...base,task});assert.equal(s.seats[0].task,task);assert.equal(s.taskCounts[task],1)}
assert.throws(()=>store.refresh({...base,task:'长'.repeat(33)}),/32/);assert.equal(store.refresh({...base,task:'  英语\n背诵  '}).seats[0].task,'英语 背诵');
console.log('PASS: custom task normalization, prototype keys, length guard, sundial direction, quarters and midnight/night boundaries');
