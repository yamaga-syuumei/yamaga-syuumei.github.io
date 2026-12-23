// 保存：localStorage の "sodatsu"。{ count: 押した数, best: いちばんの点, plays: 遊んだ回数 }
// 読めない時や形が違う時は、足りない値を 0 で補う。
const KEY = "sodatsu";
const state = { count: 0, best: 0, plays: 0 };
try {
  const saved = JSON.parse(localStorage.getItem(KEY));
  for (const k of Object.keys(state)) if (saved && Number.isFinite(saved[k])) state[k] = saved[k];
} catch {}
function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} }

const SEEDS = 10;
// speed：ふくらむ速さ  limit：破裂する大きさの幅  hue：花の色  petals：花びらの数
const KINDS = [
  { name: "ふつうのつぼみ", speed: 1, limit: [38, 100], hue: 330, petals: 6 },
  { name: "せっかちなつぼみ", speed: 1.7, limit: [45, 110], hue: 25, petals: 8 },
  { name: "のんびりなつぼみ", speed: .65, limit: [30, 130], hue: 210, petals: 5 },
];
const EDGE = .9;            // 限界のこの割合より大きく咲かせると、点が2倍
const TELL = [13, 32];      // 限界の手前、この大きさの幅のどこかで震え始める
const W = 640, H = 400, GROUND = 340, BUD_Y = 150;

const $ = (id) => document.getElementById(id);
const cv = $("field"), g = cv.getContext("2d"), push = $("push"), note = $("note");
const rnd = (a, b) => a + Math.random() * (b - a);
const slotX = (i) => W * (i + .5) / SEEDS;

const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;   // 揺らさず、色と縁だけで知らせる

let garden = [], bits = [], total = 0, seed = null, phase = "ready", t = 0, holding = false, newBest = false, last = 0;

function nextSeed() {
  const kind = KINDS[garden.length < 2 ? 0 : Math.floor(Math.random() * KINDS.length)];
  const limit = rnd(...kind.limit);
  seed = { kind, limit, tell: limit - rnd(...TELL), size: 0, time: 0, x: W / 2, y: BUD_Y };
  phase = "ready"; t = 0;
  say(garden.length ? `${kind.name}　あと${SEEDS - garden.length}つ` : "長押しでふくらむ。破裂する前に、はなす");
}
function restart() { garden = []; total = 0; newBest = false; nextSeed(); hud(); }

function say(text, kind = "") { note.textContent = text; note.className = kind; }
function hud() {
  $("score").textContent = total.toLocaleString("ja-JP");
  $("best").textContent = state.best.toLocaleString("ja-JP");
  $("count").textContent = state.count.toLocaleString("ja-JP");
  push.textContent = phase === "end" ? "もう一度" : phase === "grow" ? "はなす" : "長押し";
}

function down() {
  if (holding) return;
  holding = true;
  state.count++;
  if (phase === "end") {
    holding = false;
    if (t > .6) restart();     // 花畑が出た直後の押し間違いでは始めない
    hud(); save();
    return;
  }
  if (phase === "ready") phase = "grow";
  hud(); save();
}
function up() {
  if (!holding) return;
  holding = false;
  if (phase === "grow") bloom();
}

function bloom() {
  const edge = seed.size >= seed.limit * EDGE, base = Math.max(1, Math.round(seed.size));
  const points = edge ? base * 2 : base;
  total += points;
  garden.push({ size: seed.size, kind: seed.kind, edge, born: 0 });
  say(edge ? `ぎりぎり！ +${points}` : seed.size >= seed.tell ? `みごと +${points}` : `+${points}　まだふくらんだかも`, edge ? "gold" : "");
  spray(seed.x, seed.y, seed.kind.hue, edge ? 40 : 14);
  phase = "bloom"; t = 0; hud();
}
function burst() {
  holding = false;
  garden.push({ size: 0, kind: seed.kind, born: 0 });
  say("ぱんっ！ 0点", "bad");
  spray(seed.x, seed.y, seed.kind.hue, 60);
  phase = "bloom"; t = 0; hud();
}
function finish() {
  phase = "end"; t = 0; state.plays++;
  newBest = total > state.best;
  if (newBest) state.best = total;
  const bloomed = garden.filter((f) => f.size).length, edges = garden.filter((f) => f.edge).length;
  say(`${newBest ? "いちばんの花畑！　" : ""}${bloomed}本咲いた${edges ? `　ぎりぎり${edges}本` : ""}`, newBest ? "gold" : "");
  hud(); save();
}
function spray(x, y, hue, n) {
  for (let i = 0; i < n; i++) {
    const a = rnd(0, Math.PI * 2), v = rnd(60, 260);
    bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, r: rnd(3, 7), hue: hue + rnd(-15, 15), life: rnd(.5, 1.1), a });
  }
}

function step(dt) {
  t += dt;
  for (const f of garden) f.born += dt;
  bits = bits.filter((b) => (b.life -= dt) > 0);
  for (const b of bits) { b.vy += 420 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.a += dt * 5; }
  if (phase === "grow") {
    seed.time += dt;
    seed.size += (15 + 13 * seed.time) * seed.kind.speed * dt;
    if (seed.size >= seed.limit) burst();
  } else if (phase === "bloom" && t > .75) {
    if (garden.length >= SEEDS) finish(); else { nextSeed(); hud(); }
  }
}

function petals(x, y, r, n, hue, light, turn = 0) {
  g.fillStyle = `hsl(${hue} 80% ${light}%)`;
  for (let i = 0; i < n; i++) {
    const a = turn + i / n * Math.PI * 2;
    g.beginPath();
    g.ellipse(x + Math.cos(a) * r * .55, y + Math.sin(a) * r * .55, r * .5, r * .3, a, 0, 7);
    g.fill();
  }
}
function flower(f, i) {
  const x = slotX(i), k = Math.min(1, f.born / .5), ease = 1 - (1 - k) ** 3;
  if (!f.size) {
    g.strokeStyle = "#5a6a58"; g.lineWidth = 3;
    g.beginPath(); g.moveTo(x, GROUND); g.quadraticCurveTo(x, GROUND - 14, x + 9 * ease, GROUND - 12); g.stroke();
    return;
  }
  const h = (24 + f.size * 1.35) * ease, r = (7 + f.size * .24) * ease, sway = Math.sin(clock * 1.4 + i) * 3;
  g.strokeStyle = "#4f9a5c"; g.lineWidth = 4;
  g.beginPath(); g.moveTo(x, GROUND); g.quadraticCurveTo(x, GROUND - h * .6, x + sway, GROUND - h); g.stroke();
  g.fillStyle = "#4f9a5c";
  g.beginPath(); g.ellipse(x + 8, GROUND - h * .35, 9 * ease, 4 * ease, -.6, 0, 7); g.fill();
  const y = GROUND - h;
  if (f.edge) { g.fillStyle = "rgba(255,215,110,.25)"; g.beginPath(); g.arc(x + sway, y, r * 1.6, 0, 7); g.fill(); petals(x + sway, y, r * 1.25, f.kind.petals, 45, 65, .3); }
  petals(x + sway, y, r, f.kind.petals, f.kind.hue, 70);
  g.fillStyle = "#ffe08a"; g.beginPath(); g.arc(x + sway, y, r * .3, 0, 7); g.fill();
}
function bud() {
  const s = seed.size, warn = phase === "grow" && s >= seed.tell, r = 12 + s * .8;
  const shake = warn && !calm ? 3 + (s - seed.tell) * .25 : 0;
  const x = seed.x + rnd(-shake, shake), y = seed.y + rnd(-shake, shake) + (phase === "ready" ? Math.sin(clock * 3) * 3 : 0);
  g.fillStyle = `hsl(${seed.kind.hue} ${warn ? 95 : 65}% ${warn ? 78 : 58}%)`;
  g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  if (warn) { g.strokeStyle = "#fff"; g.lineWidth = 3; g.stroke(); }
  g.strokeStyle = "rgba(255,255,255,.35)"; g.lineWidth = 2;
  for (const d of [-.45, 0, .45]) { g.beginPath(); g.moveTo(x, y - r); g.quadraticCurveTo(x + r * d * 2, y, x, y + r); g.stroke(); }
  g.fillStyle = "#4f9a5c";
  g.beginPath(); g.moveTo(x - r * .5, y + r * .85); g.lineTo(x, y + r * 1.3); g.lineTo(x + r * .5, y + r * .85); g.fill();
  if (phase === "grow") { g.fillStyle = "#fff"; g.font = "700 24px system-ui, sans-serif"; g.textAlign = "center"; g.fillText(Math.round(s), x, y + 8); }
}
let clock = 0;
function draw() {
  g.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
  g.clearRect(0, 0, W, H);
  g.fillStyle = "#26352c"; g.fillRect(0, GROUND, W, H - GROUND);
  for (let i = garden.length; i < SEEDS; i++) { g.fillStyle = "#1a2620"; g.beginPath(); g.ellipse(slotX(i), GROUND + 12, 12, 4, 0, 0, 7); g.fill(); }
  garden.forEach(flower);
  if (phase === "ready" || phase === "grow") bud();
  for (const b of bits) { g.globalAlpha = Math.min(1, b.life * 2); g.fillStyle = `hsl(${b.hue} 80% 70%)`; g.beginPath(); g.ellipse(b.x, b.y, b.r, b.r * .5, b.a, 0, 7); g.fill(); }
  g.globalAlpha = 1;
}
function fit() { const d = Math.min(2, devicePixelRatio || 1); cv.width = Math.round(cv.clientWidth * d); cv.height = Math.round(cv.width * H / W); }

function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000 || 0);
  last = now; clock += dt;
  step(dt); draw();
  requestAnimationFrame(frame);
}

for (const el of [push, cv]) {
  el.addEventListener("pointerdown", (e) => { if (e.button) return; e.preventDefault(); push.focus({ preventScroll: true }); down(); });
  el.addEventListener("contextmenu", (e) => e.preventDefault());
}
addEventListener("pointerup", up);
addEventListener("pointercancel", up);
addEventListener("blur", up);
push.addEventListener("keydown", (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); if (!e.repeat) down(); } });
push.addEventListener("keyup", (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); up(); } });
addEventListener("resize", fit);

fit(); restart();
requestAnimationFrame(frame);
