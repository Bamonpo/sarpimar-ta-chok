// Shared by every page: the dark, sparkling love background.
const bg = document.createElement("div");
bg.className = "bg";
bg.setAttribute("aria-hidden", "true");
bg.innerHTML = '<span class="orb o1"></span><span class="orb o2"></span><span class="orb o3"></span><canvas id="sky"></canvas>' +
  '<div class="names"><div><span>Martin</span><span class="nh">♥</span><span>Gwen</span></div></div>';
document.body.prepend(bg);

const canvas = bg.querySelector("#sky"), ctx = canvas.getContext("2d");
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
// soft light colours only: pearl, lavender, champagne gold, ice blue
const COLORS = ["255,230,242", "205,185,255", "255,232,190", "185,215,255"];
let w, h, r, stars, hearts, sparks, raf;

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = () => COLORS[(Math.random() * COLORS.length) | 0];
function makeHeart(fromBottom) {
  return { x: rnd(0, w), y: fromBottom ? h + rnd(10, 80) : rnd(0, h), s: rnd(10, 26) * r, v: rnd(.2, .6) * r,
    a: rnd(.12, .38), c: pick(), p: rnd(0, 6.28), sw: rnd(.4, 1.2) * r };
}
function makeSpark(fromBottom) {
  return { x: rnd(0, w), y: fromBottom ? h + 10 : rnd(0, h), s: rnd(3, 9) * r, v: rnd(.1, .35) * r, c: pick(), p: rnd(0, 6.28), f: rnd(.8, 2.2) };
}
function resize() {
  r = Math.min(devicePixelRatio || 1, 1.5);
  w = canvas.width = innerWidth * r; h = canvas.height = innerHeight * r;
  const k = innerWidth < 700 ? .6 : 1;
  stars = Array.from({ length: 60 * k }, () => ({ x: rnd(0, w), y: rnd(0, h), r: rnd(.3, 1.2) * r, p: rnd(0, 6.28), s: rnd(.5, 1.8) }));
  hearts = Array.from({ length: 18 * k }, () => makeHeart(false));
  sparks = Array.from({ length: 34 * k }, () => makeSpark(false));
}
function heart(x, y, s) {
  ctx.beginPath(); ctx.moveTo(x, y + s * .3);
  ctx.bezierCurveTo(x, y - s * .2, x - s, y - s * .2, x - s, y + s * .35);
  ctx.bezierCurveTo(x - s, y + s * .8, x, y + s, x, y + s * 1.3);
  ctx.bezierCurveTo(x, y + s, x + s, y + s * .8, x + s, y + s * .35);
  ctx.bezierCurveTo(x + s, y - s * .2, x, y - s * .2, x, y + s * .3); ctx.fill();
}
function spark(x, y, s) {            // little four-point twinkle
  ctx.beginPath(); ctx.moveTo(x, y - s);
  ctx.quadraticCurveTo(x, y, x + s, y); ctx.quadraticCurveTo(x, y, x, y + s);
  ctx.quadraticCurveTo(x, y, x - s, y); ctx.quadraticCurveTo(x, y, x, y - s); ctx.fill();
}
function draw(t = 0) {
  ctx.clearRect(0, 0, w, h);
  ctx.shadowBlur = 0; ctx.fillStyle = "#fff";
  for (const s of stars) {
    ctx.globalAlpha = reduced ? .45 : .15 + .45 * Math.abs(Math.sin(t / 1000 * s.s + s.p));
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.28); ctx.fill();
  }
  for (let i = 0; i < hearts.length; i++) {          // glowing hearts
    const o = hearts[i];
    if (!reduced) { o.y -= o.v; if (o.y < -50) hearts[i] = makeHeart(true); }
    ctx.globalAlpha = o.a; ctx.fillStyle = ctx.shadowColor = `rgb(${o.c})`; ctx.shadowBlur = 14 * r;
    heart(o.x + Math.sin(t / 1500 + o.p) * 14 * o.sw, o.y, o.s);
  }
  for (let i = 0; i < sparks.length; i++) {          // twinkling love sparks
    const o = sparks[i];
    if (!reduced) { o.y -= o.v; if (o.y < -20) sparks[i] = makeSpark(true); }
    ctx.globalAlpha = reduced ? .6 : Math.max(0, Math.sin(t / 1000 * o.f + o.p)) * .9;
    ctx.fillStyle = ctx.shadowColor = `rgb(${o.c})`; ctx.shadowBlur = 10 * r;
    spark(o.x, o.y, o.s);
  }
  if (!reduced) raf = requestAnimationFrame(draw);
}
resize(); draw();
addEventListener("resize", () => { resize(); if (reduced) draw(); });
document.addEventListener("visibilitychange", () => {
  if (reduced) return;
  if (document.hidden) cancelAnimationFrame(raf); else raf = requestAnimationFrame(draw);
});

// sparks and hearts burst out of the Send button
document.addEventListener("love-burst", (e) => {
  if (reduced) return;
  for (let i = 0; i < 12; i++) {
    const b = document.createElement("span"), c = pick();
    b.className = "burst"; b.textContent = i % 3 ? "✦" : "♥";
    b.style.cssText = `left:${e.detail.x}px;top:${e.detail.y}px;color:rgb(${c});text-shadow:0 0 12px rgb(${c});font-size:${rnd(1.1, 2.6)}rem`;
    b.style.setProperty("--dx", rnd(-120, 120) + "px"); b.style.setProperty("--dy", rnd(-200, -50) + "px"); b.style.setProperty("--r", rnd(-50, 50) + "deg");
    document.body.append(b); setTimeout(() => b.remove(), 1300);
  }
});
