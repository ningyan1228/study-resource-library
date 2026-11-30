/* Local civil time, with a decorative 15-degrees-per-hour shadow. */
(() => {
  const branches = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
  function reading(date) {
    const minutes = date.getHours() * 60 + date.getMinutes();
    const shifted = (minutes + 60) % 1440;
    const quarter = Math.floor((shifted % 120) / 15);
    const clock = `${String(date.getHours()).padStart(2,"0")}:${String(date.getMinutes()).padStart(2,"0")}`;
    return { text: `${clock} · ${branches[Math.floor(shifted / 120)]}时${["初","一","二","三","四","五","六","七"][quarter]}刻`, angle: (minutes + date.getSeconds() / 60) / 4 - 180, night: date.getHours() >= 19 || date.getHours() < 5 };
  }
  if (typeof module === "object" && module.exports) module.exports = { reading };
  if (typeof document === "undefined") return;
  const dial = document.querySelector("#studySundial"); if (!dial) return;
  const ring = dial.querySelector(".sundial-labels"), shadow = dial.querySelector(".sundial-shadow"), output = dial.querySelector("time");
  branches.forEach((text, index) => {
    const theta = (index * 30 - 180) * Math.PI / 180;
    const label = document.createElementNS("http://www.w3.org/2000/svg", "text");
    label.setAttribute("x", String(110 + 99 * Math.sin(theta))); label.setAttribute("y", String(110 - 99 * Math.cos(theta)));
    label.setAttribute("text-anchor", "middle"); label.setAttribute("dominant-baseline", "central"); label.textContent = text; ring.append(label);
  });
  let timer, lastAngle;
  function update() {
    clearTimeout(timer); const date = new Date(), state = reading(date);
    // Do not spin backwards at midnight or after a clock/timezone adjustment.
    let angle = state.angle;
    if (lastAngle !== undefined) angle += 360 * Math.round((lastAngle - angle) / 360);
    shadow.style.transition = "none"; shadow.style.transform = `rotate(${angle}deg)`;
    dial.classList.toggle("is-night", state.night); output.textContent = state.text;
    output.dateTime = `${String(date.getHours()).padStart(2,"0")}:${String(date.getMinutes()).padStart(2,"0")}`;
    const wait = 60000 - date.getSeconds() * 1000 - date.getMilliseconds();
    // Animate the fractional turn continuously until the next minute boundary.
    shadow.getBoundingClientRect(); shadow.style.transition = `transform ${wait}ms linear, opacity 2s ease`;
    shadow.style.transform = `rotate(${angle + wait / 240000}deg)`; lastAngle = angle;
    timer = setTimeout(update, wait);
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) update(); }); update();
})();
