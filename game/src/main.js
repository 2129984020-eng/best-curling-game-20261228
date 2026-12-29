// CURL KINGDOM — every stone you throw freezes into a new island.
// Sweep to grow it, knock rivals into the melt. 128 sheets · 32 arenas ·
// 96 stone skins · 48 rival captains · daily ice. All procedural, all playable.
import { ARENAS, SHEETS, SKINS, CAPTAINS, COUNTS, dailySheet, rng, hashSeed } from './catalog.js';
import { sfx } from './audio.js';

const W = 1280, H = 720;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const shot = params.get('shot') || '';
const SHEET = { x: 56, y: 92, w: 952, h: 552 };
const HACK = { x: 138, y: SHEET.y + SHEET.h / 2 };
const HOUSE = { x: 884, y: SHEET.y + SHEET.h / 2, r: 122 };
const STONE_R = 17, PER_END = 4, ENDS = 4;

let sheet = dailySheet();
if (params.get('sheet')) sheet = SHEETS[Math.abs(+params.get('sheet')) % SHEETS.length];
let captain = CAPTAINS[sheet.captainId];
let skinId = 0, screen = 'play', demo = !shot, idleT = 0, time = 0, shake = 0;
let stones = [], particles = [], trail = [], floaters = [];
let end = 1, hammer = 'you', score = { you: 0, rival: 0 }, thrown = { you: 0, rival: 0 };
let turn = 'you', phase = 'aim'; // aim | charge | slide | settle | endcard | over
let aimAngle = 0, power = 62, powerDir = 1, charging = false, sweeping = false;
let active = null, settleT = 0, banner = '', bannerT = 0, message = 'Drag, hold, release — throw your stone!';
let sweepGrow = 0, lastInput = performance.now(), selftestDone = false;
const mouse = { x: HOUSE.x, y: HOUSE.y, down: false };

function arena() { return ARENAS[sheet.arenaId]; }
function say(t) { message = t; if (statusEl) statusEl.textContent = t; }
function showBanner(t, dur = 2.2) { banner = t; bannerT = dur; }
function burst(x, y, color, n = 22, speed = 190) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random());
    particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: 0.7 + Math.random() * 0.7, t: 0, color, r: 2 + Math.random() * 4 });
  }
}
function floater(x, y, text, color = '#123') { floaters.push({ x, y, text, color, t: 0 }); }

function seedIslands() {
  return sheet.islands.map((s, i) => ({
    x: SHEET.x + s.x * SHEET.w, y: SHEET.y + s.y * SHEET.h, rad: s.rad,
    kind: 'seed', seed: i * 13 + sheet.id, grown: 1,
  }));
}
let islands = seedIslands();
function meltPools() {
  return sheet.melts.map(m => ({ x: SHEET.x + m.x * SHEET.w, y: SHEET.y + m.y * SHEET.h, rad: m.rad }));
}

function resetMatch(newSheet) {
  if (newSheet) { sheet = newSheet; captain = CAPTAINS[sheet.captainId]; }
  end = 1; score = { you: 0, rival: 0 }; hammer = 'you';
  startEnd();
  say(`${sheet.name} vs ${captain.name}. You have the hammer!`);
}
function startEnd() {
  stones = []; particles = []; trail = []; floaters = [];
  islands = seedIslands();
  thrown = { you: 0, rival: 0 };
  turn = hammer === 'you' ? 'rival' : 'you'; // hammer throws last
  phase = 'aim'; active = null; sweepGrow = 0;
  showBanner(`END ${end} OF ${ENDS} — ${hammer === 'you' ? 'YOU HAVE' : captain.name.split(' ')[0].toUpperCase() + ' HAS'} THE HAMMER 🔨`, 2.4);
  maybeRival();
}
function stonesLeft(team) { return PER_END - thrown[team]; }
function liveStones() { return stones.filter(s => s.state === 'live' || s.state === 'island'); }
function closest() {
  let best = null;
  for (const s of liveStones()) {
    const d = Math.hypot(s.x - HOUSE.x, s.y - HOUSE.y);
    if (d <= HOUSE.r + STONE_R && (!best || d < best.d)) best = { s, d };
  }
  return best;
}
function endScore() {
  const inHouse = liveStones().map(s => ({ s, d: Math.hypot(s.x - HOUSE.x, s.y - HOUSE.y) }))
    .filter(o => o.d <= HOUSE.r + STONE_R).sort((a, b) => a.d - b.d);
  if (!inHouse.length) return { team: null, points: 0 };
  const team = inHouse[0].s.team;
  let points = 0;
  for (const o of inHouse) { if (o.s.team === team) points++; else break; }
  return { team, points };
}

function throwStone(team, angle, pow) {
  const speed = 150 + pow * 4.55; // power ~62 stops on the button
  const st = {
    x: HACK.x, y: HACK.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
    team, skin: team === 'you' ? SKINS[skinId] : SKINS[captain.skinId],
    state: 'live', spin: (Math.random() - 0.5) * 2, curlDir: angle >= 0 ? -1 : 1, rad: STONE_R,
  };
  stones.push(st); active = st; thrown[team]++; phase = 'slide'; sweepGrow = 0; trail = [];
  sfx.throwStone();
  burst(HACK.x, HACK.y, '#ffffff', 14, 120);
  say(team === 'you' ? 'Stone away! HOLD to sweep — sweeping grows its island!' : `${captain.name.split(' ')[0]} throws…`);
}
function rivalThrow() {
  if (phase !== 'aim' || turn !== 'rival') return;
  const skill = captain.skill, r = Math.random;
  const best = closest();
  let tx = HOUSE.x, ty = HOUSE.y, pow = 66;
  if (best && best.s.team === 'you' && r() < 0.55 + skill * 0.3) {
    tx = best.s.x; ty = best.s.y; pow = 84 + r() * 10; // takeout
  } else if (r() < 0.3) { tx = HOUSE.x - 190; ty = HOUSE.y + (r() - 0.5) * 90; pow = 52; } // guard
  else { tx = HOUSE.x + (r() - 0.5) * 70; ty = HOUSE.y + (r() - 0.5) * 90; pow = 63 + r() * 8; }
  const err = (1 - skill) * 0.055;
  const angle = Math.atan2(ty - HACK.y, tx - HACK.x) + (r() - 0.5) * 2 * err;
  throwStone('rival', angle, Math.max(30, Math.min(100, pow + (r() - 0.5) * 14 * (1 - skill))));
}
function maybeRival() {
  if (turn === 'rival' && phase === 'aim' && stonesLeft('rival') > 0) {
    phase = 'wait'; setTimeout(() => { if (phase === 'wait') { phase = 'aim'; rivalThrow(); } }, demo ? 500 : 950);
  }
}
function demoThrow() {
  if (phase !== 'aim') return;
  const r = Math.random;
  if (turn === 'rival') return rivalThrow();
  const best = closest();
  let tx = HOUSE.x + (r() - 0.5) * 80, ty = HOUSE.y + (r() - 0.5) * 110, pow = 62 + r() * 12;
  if (best && best.s.team === 'rival' && r() < 0.6) { tx = best.s.x; ty = best.s.y; pow = 86; }
  throwStone('you', Math.atan2(ty - HACK.y, tx - HACK.x), pow);
}

function freezeStone(st) {
  st.state = 'island'; st.vx = st.vy = 0;
  const grown = 1 + sweepGrow * 0.9;
  islands.push({ x: st.x, y: st.y, rad: 24 * grown, kind: 'stone', team: st.team, seed: stones.length * 7 + 3, grown: 0.2 });
  burst(st.x, st.y, '#bdf3ff', 30, 160); sfx.freeze();
  floater(st.x, st.y - 34, '❄ NEW ISLAND!', st.team === 'you' ? '#0b6e99' : '#b02a5b');
  const c = closest();
  if (c && c.s === st) { showBanner('SHOT STONE! Closest to the button 🎯', 1.8); }
}
function meltStone(st) {
  st.state = 'melted'; st.vx = st.vy = 0;
  burst(st.x, st.y, '#ff9f1c', 36, 220); sfx.melt(); shake = Math.max(shake, 5);
  floater(st.x, st.y - 30, '💦 MELTED!', '#c1440e');
  showBanner(st.team === 'rival' ? 'RIVAL KNOCKED INTO THE MELT! 🔥' : 'YOUR STONE MELTED! 💦', 2);
}
function afterThrow() {
  active = null;
  if (thrown.you >= PER_END && thrown.rival >= PER_END) return finishEnd();
  turn = turn === 'you' ? 'rival' : 'you';
  if (stonesLeft(turn) <= 0) turn = turn === 'you' ? 'rival' : 'you';
  phase = 'aim'; power = 62;
  if (demo) setTimeout(demoThrow, 650);
  else if (turn === 'you') say(`Your stone — ${stonesLeft('you')} left. Aim with mouse, hold to charge!`);
  maybeRival();
}
function finishEnd() {
  const { team, points } = endScore();
  phase = 'endcard';
  if (team) {
    score[team] += points;
    hammer = team === 'you' ? 'rival' : 'you';
    showBanner(team === 'you' ? `YOU SCORE ${points}! 🏆` : `${captain.name.split(' ')[0].toUpperCase()} SCORES ${points}`, 3);
    if (team === 'you') { sfx.score(); burst(HOUSE.x, HOUSE.y, '#ffd166', 70, 300); } else sfx.lose();
  } else { showBanner('BLANK END — hammer stays 🔨', 3); }
  say(`End ${end}: You ${score.you} — ${score.rival} ${captain.name.split(' ')[0]}`);
  setTimeout(() => {
    if (end >= ENDS) {
      phase = 'over';
      const win = score.you > score.rival;
      showBanner(win ? `👑 CURL KINGDOM CHAMPION! ${score.you}–${score.rival}` : score.you === score.rival ? `TIED ${score.you}–${score.rival} — rematch!` : `${captain.name.split(' ')[0]} takes it ${score.rival}–${score.you}`, 5);
      if (win) { sfx.score(); for (let i = 0; i < 5; i++) burst(200 + i * 200, 240, ['#ff5d8f', '#ffd166', '#06d6a0', '#4cc9f0', '#9b5de5'][i], 50, 320); }
      say('Press R for a rematch · N for the next of 128 sheets · M for the map');
      if (demo) setTimeout(() => { if (demo) resetMatch(SHEETS[(sheet.id + 1) % SHEETS.length]); }, 4200);
    } else { end++; startEnd(); if (demo) setTimeout(demoThrow, 900); }
  }, 3000);
}

function stepPhysics(dt) {
  const fr = sheet.friction;
  for (const st of stones) {
    if (st.state !== 'live') continue;
    const sp = Math.hypot(st.vx, st.vy);
    if (sp <= 0) continue;
    const isActive = st === active;
    const sweep = isActive && (sweeping || (demo && Math.random() < 0.8));
    if (sweep && sp > 60) {
      sweepGrow = Math.min(1, sweepGrow + dt * 0.55);
      if (Math.random() < 0.5) particles.push({ x: st.x + (Math.random() - 0.5) * 60, y: st.y + (Math.random() - 0.5) * 40, vx: -st.vx * 0.15, vy: -30, life: 0.5, t: 0, color: '#ffffff', r: 3 });
      if (Math.random() < 0.12) sfx.sweep();
    }
    const decel = (sweep ? 62 : 118) * fr;
    const nsp = Math.max(0, sp - decel * dt);
    const curlAcc = 26 * sheet.curl * st.curlDir * Math.min(1, sp / 320);
    const px = -st.vy / (sp || 1), py = st.vx / (sp || 1);
    st.vx = (st.vx / (sp || 1)) * nsp + px * curlAcc * dt;
    st.vy = (st.vy / (sp || 1)) * nsp + py * curlAcc * dt + sheet.wind * dt * 0.35;
    st.x += st.vx * dt; st.y += st.vy * dt;
    if (isActive && sp > 40) trail.push({ x: st.x, y: st.y, t: 0, sweep });
    if (trail.length > 240) trail.shift();
    // melt pools: slow stones sink, fast stones skim
    for (const m of meltPools()) {
      if (Math.hypot(st.x - m.x, st.y - m.y) < m.rad && nsp < 300) { meltStone(st); break; }
    }
    if (st.state !== 'live') continue;
    // island bounce
    for (const isl of islands) {
      if (isl.kind === 'stone' && Math.abs(isl.x - st.x) < 1 && Math.abs(isl.y - st.y) < 1) continue;
      const dx = st.x - isl.x, dy = st.y - isl.y, d = Math.hypot(dx, dy), min = isl.rad * 0.82 + STONE_R;
      if (d > 0 && d < min) {
        const nx = dx / d, ny = dy / d, dot = st.vx * nx + st.vy * ny;
        if (dot < 0) {
          st.vx -= 1.72 * dot * nx; st.vy -= 1.72 * dot * ny;
          st.x = isl.x + nx * min; st.y = isl.y + ny * min;
          sfx.clack(0.5); burst(st.x, st.y, '#caf0f8', 10, 130);
          floater(st.x, st.y - 26, 'island bank!', '#0b6e99');
        }
      }
    }
    // sheet edges
    if (st.y < SHEET.y + STONE_R) { st.y = SHEET.y + STONE_R; st.vy = Math.abs(st.vy) * 0.72; }
    if (st.y > SHEET.y + SHEET.h - STONE_R) { st.y = SHEET.y + SHEET.h - STONE_R; st.vy = -Math.abs(st.vy) * 0.72; }
    if (st.x > SHEET.x + SHEET.w - STONE_R) { st.x = SHEET.x + SHEET.w - STONE_R; st.vx = -Math.abs(st.vx) * 0.6; }
    if (st.x < SHEET.x + STONE_R) { st.x = SHEET.x + STONE_R; st.vx = Math.abs(st.vx) * 0.6; }
  }
  // stone-stone collisions (island stones are frozen solid)
  const live = stones.filter(s => s.state === 'live' || s.state === 'island');
  for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
    const a = live[i], b = live[j];
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), min = STONE_R * 2;
    if (d === 0 || d >= min) continue;
    const nx = dx / d, ny = dy / d, overlap = (min - d) / 2;
    const aFrozen = a.state === 'island', bFrozen = b.state === 'island';
    if (!aFrozen) { a.x -= nx * overlap; a.y -= ny * overlap; }
    if (!bFrozen) { b.x += nx * overlap; b.y += ny * overlap; }
    const rvx = b.vx - a.vx, rvy = b.vy - a.vy, vn = rvx * nx + rvy * ny;
    if (vn < 0) {
      const imp = -(1.92) * vn / ((aFrozen ? 0 : 1) + (bFrozen ? 0 : 1) || 1);
      if (!aFrozen) { a.vx -= imp * nx; a.vy -= imp * ny; }
      if (!bFrozen) { b.vx += imp * nx; b.vy += imp * ny; }
      const powerHit = Math.min(1, Math.abs(vn) / 420);
      sfx.clack(powerHit); shake = Math.max(shake, powerHit * 7);
      burst((a.x + b.x) / 2, (a.y + b.y) / 2, '#ffe66d', 12 + powerHit * 22, 200);
      if (powerHit > 0.45) floater((a.x + b.x) / 2, (a.y + b.y) / 2 - 30, '💥 TAKEOUT!', '#d90429');
    }
  }
  // settle detection
  if (phase === 'slide') {
    const moving = stones.some(s => s.state === 'live' && Math.hypot(s.vx, s.vy) > 9);
    if (!moving) {
      settleT += dt;
      if (settleT > 0.55) {
        settleT = 0;
        for (const st of stones) if (st.state === 'live') freezeStone(st);
        phase = 'settle';
        setTimeout(afterThrow, 650);
      }
    } else settleT = 0;
  }
}

// ---------- drawing ----------
function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function text(t, x, y, size, color = '#12304a', align = 'left', weight = 800) {
  ctx.font = `${weight} ${size}px "Trebuchet MS", Verdana, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillStyle = color; ctx.fillText(t, x, y);
}
function drawStone(x, y, skin, team, scale = 1, ghost = false) {
  const r = STONE_R * scale;
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = 'rgba(18,60,90,.25)'; ctx.beginPath(); ctx.ellipse(3, 6 * scale, r, r * 0.55, 0, 0, 7); ctx.fill();
  const g = ctx.createRadialGradient(-r * 0.4, -r * 0.45, r * 0.2, 0, 0, r);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.55, '#cfd8dc'); g.addColorStop(1, '#78909c');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(18,60,90,.35)'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = skin.color; ctx.beginPath(); ctx.arc(0, 0, r * 0.66, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.9)';
  const p = skin.pattern;
  if (p === 'Dots') for (let i = 0; i < 6; i++) { const a = i * 1.047; ctx.beginPath(); ctx.arc(Math.cos(a) * r * 0.4, Math.sin(a) * r * 0.4, r * 0.13, 0, 7); ctx.fill(); }
  else if (p === 'Stripes') { ctx.fillRect(-r * 0.66, -r * 0.16, r * 1.32, r * 0.32); }
  else if (p === 'Star' || p === 'Crown' || p === 'Bolt') {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, rad = i % 2 ? r * 0.24 : r * 0.52; ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rad, Math.sin(a) * rad); }
    ctx.closePath(); ctx.fill();
  } else if (p === 'Wave' || p === 'Swirl') {
    ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = r * 0.16; ctx.beginPath();
    ctx.arc(0, 0, r * 0.42, time * 2 % 6.28, time * 2 % 6.28 + 4.2); ctx.stroke();
  } else { for (let i = 0; i < 5; i++) { const a = i * 1.257; ctx.beginPath(); ctx.arc(Math.cos(a) * r * 0.34, Math.sin(a) * r * 0.34, r * 0.2, 0, 7); ctx.fill(); } }
  // handle
  ctx.strokeStyle = team === 'you' ? '#0b6e99' : '#b02a5b'; ctx.lineWidth = 4.5 * scale; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-r * 0.42, -r * 0.1); ctx.quadraticCurveTo(0, -r * 0.62, r * 0.42, -r * 0.1); ctx.stroke();
  if (ghost) { ctx.globalAlpha = 0.5; }
  ctx.restore();
}
function drawIsland(isl) {
  isl.grown = Math.min(1, (isl.grown ?? 1) + 0.02);
  const r = isl.rad * isl.grown, rnd = rng(hashSeed('isl' + isl.seed));
  ctx.save(); ctx.translate(isl.x, isl.y);
  ctx.fillStyle = 'rgba(18,60,90,.18)'; ctx.beginPath(); ctx.ellipse(4, r * 0.35, r * 1.05, r * 0.5, 0, 0, 7); ctx.fill();
  ctx.fillStyle = isl.kind === 'stone' ? (isl.team === 'you' ? '#a8e6ff' : '#ffc2d4') : '#c8f4ff';
  ctx.beginPath();
  for (let i = 0; i <= 10; i++) { const a = i / 10 * Math.PI * 2, rad = r * (0.82 + rnd() * 0.3); ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rad, Math.sin(a) * rad * 0.8); }
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.stroke();
  // pines + crystal
  for (let i = 0; i < 3; i++) {
    const px = (rnd() - 0.5) * r * 1.1, py = (rnd() - 0.5) * r * 0.7, s = 0.6 + rnd() * 0.7;
    ctx.fillStyle = '#1b9e6b';
    ctx.beginPath(); ctx.moveTo(px, py - 20 * s); ctx.lineTo(px - 8 * s, py + 4 * s); ctx.lineTo(px + 8 * s, py + 4 * s); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(px, py - 20 * s); ctx.lineTo(px - 4 * s, py - 9 * s); ctx.lineTo(px + 4 * s, py - 9 * s); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#ff5d8f';
  ctx.beginPath(); ctx.moveTo(r * 0.35, -r * 0.55); ctx.lineTo(r * 0.5, -r * 0.1); ctx.lineTo(r * 0.2, -r * 0.1); ctx.closePath(); ctx.fill();
  ctx.restore();
}
function drawSweeper(x, y, color, flip, phaseOff) {
  const bob = Math.sin(time * 14 + phaseOff) * 3, sweepA = Math.sin(time * 16 + phaseOff) * 0.55;
  ctx.save(); ctx.translate(x, y + bob); ctx.scale(flip, 1);
  ctx.fillStyle = 'rgba(18,60,90,.2)'; ctx.beginPath(); ctx.ellipse(0, 20, 15, 5, 0, 0, 7); ctx.fill();
  ctx.fillStyle = color; rr(-10, -8, 20, 26, 8); ctx.fill(); // coat
  ctx.fillStyle = '#ffd9b3'; ctx.beginPath(); ctx.arc(0, -18, 10, 0, 7); ctx.fill(); // head
  ctx.fillStyle = color; ctx.beginPath(); ctx.arc(0, -22, 10.5, Math.PI, 0); ctx.fill(); // hat
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, -32, 4.5, 0, 7); ctx.fill();
  ctx.strokeStyle = '#8d5a2b'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.save(); ctx.translate(8, 2); ctx.rotate(0.7 + sweepA);
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(30, 16); ctx.stroke();
  ctx.fillStyle = '#ffd166'; rr(24, 12, 18, 9, 3); ctx.fill(); ctx.restore();
  ctx.restore();
}
function drawSheet() {
  const pal = arena().palette;
  const g = ctx.createLinearGradient(SHEET.x, SHEET.y, SHEET.x + SHEET.w, SHEET.y + SHEET.h);
  g.addColorStop(0, pal[1]); g.addColorStop(0.5, '#ffffff'); g.addColorStop(1, pal[0]);
  rr(SHEET.x - 8, SHEET.y - 8, SHEET.w + 16, SHEET.h + 16, 26); ctx.fillStyle = '#0b6e99'; ctx.fill();
  rr(SHEET.x, SHEET.y, SHEET.w, SHEET.h, 20); ctx.fillStyle = g; ctx.fill();
  ctx.save(); rr(SHEET.x, SHEET.y, SHEET.w, SHEET.h, 20); ctx.clip();
  // ice sparkle + lanes
  const rnd = rng(hashSeed('ice' + sheet.id));
  ctx.fillStyle = 'rgba(120,200,240,.35)';
  for (let i = 0; i < 90; i++) { ctx.beginPath(); ctx.arc(SHEET.x + rnd() * SHEET.w, SHEET.y + rnd() * SHEET.h, 1.6 + rnd() * 2.4, 0, 7); ctx.fill(); }
  ctx.strokeStyle = 'rgba(11,110,153,.18)'; ctx.lineWidth = 2;
  for (let i = 1; i < 5; i++) { ctx.beginPath(); ctx.moveTo(SHEET.x, SHEET.y + SHEET.h * i / 5); ctx.lineTo(SHEET.x + SHEET.w, SHEET.y + SHEET.h * i / 5); ctx.stroke(); }
  // hog lines
  ctx.fillStyle = 'rgba(239,71,111,.55)'; ctx.fillRect(HACK.x + 150, SHEET.y, 6, SHEET.h);
  ctx.fillStyle = 'rgba(67,97,238,.5)'; ctx.fillRect(HOUSE.x - 205, SHEET.y, 6, SHEET.h);
  // melt pools
  for (const m of meltPools()) {
    const mg = ctx.createRadialGradient(m.x, m.y, 4, m.x, m.y, m.rad);
    mg.addColorStop(0, '#ffd166'); mg.addColorStop(0.65, '#ff9f1c'); mg.addColorStop(1, 'rgba(255,90,31,.25)');
    ctx.fillStyle = mg; ctx.beginPath(); ctx.ellipse(m.x, m.y, m.rad, m.rad * 0.72, 0.4, 0, 7); ctx.fill();
    text('MELT', m.x, m.y, 13, '#7a2d00', 'center');
    for (let i = 0; i < 4; i++) {
      const bx = m.x + Math.sin(time * 2 + i * 1.7) * m.rad * 0.5, by = m.y + Math.cos(time * 2.6 + i) * m.rad * 0.3;
      ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.beginPath(); ctx.arc(bx, by, 3.5, 0, 7); ctx.fill();
    }
  }
  // house rings
  const rings = [[HOUSE.r, '#4361ee'], [HOUSE.r * 0.72, '#ffffff'], [HOUSE.r * 0.44, '#ef476f'], [HOUSE.r * 0.18, '#ffffff']];
  for (const [r, c] of rings) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(HOUSE.x, HOUSE.y, r, 0, 7); ctx.fill(); }
  ctx.strokeStyle = 'rgba(18,48,74,.35)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(HOUSE.x - HOUSE.r - 24, HOUSE.y); ctx.lineTo(HOUSE.x + HOUSE.r + 24, HOUSE.y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(HOUSE.x, HOUSE.y - HOUSE.r - 24); ctx.lineTo(HOUSE.x, HOUSE.y + HOUSE.r + 24); ctx.stroke();
  text('👑', HOUSE.x, HOUSE.y, 26, '#12304a', 'center');
  // spectator stands along both rails
  const crowd = rng(hashSeed('crowd' + sheet.id));
  for (let i = 0; i < 64; i++) {
    const cx = SHEET.x + 18 + i * (SHEET.w - 36) / 63;
    for (const cy of [SHEET.y + 15, SHEET.y + SHEET.h - 15]) {
      ctx.fillStyle = ['#ff5d8f', '#ffd166', '#06d6a0', '#4cc9f0', '#9b5de5'][Math.floor(crowd() * 5)];
      ctx.beginPath(); ctx.arc(cx, cy + Math.sin(time * 6 + i * 1.3) * 2, 6, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffd9b3'; ctx.beginPath(); ctx.arc(cx, cy - 7 + Math.sin(time * 6 + i * 1.3) * 2, 4, 0, 7); ctx.fill();
    }
  }
  ctx.globalAlpha = 0.05; text(arena().name.toUpperCase(), SHEET.x + SHEET.w / 2 - 60, SHEET.y + 120, 64, '#0b6e99', 'center', 900); ctx.globalAlpha = 1;
  // hack
  ctx.fillStyle = '#12304a'; rr(HACK.x - 26, HACK.y - 5, 52, 10, 5); ctx.fill();
  text('HACK', HACK.x, HACK.y + 34, 12, '#0b6e99', 'center');
  // brush trail
  for (const t of trail) {
    ctx.fillStyle = t.sweep ? 'rgba(255,209,102,.5)' : 'rgba(140,220,255,.4)';
    ctx.beginPath(); ctx.ellipse(t.x, t.y, 15, 8, 0, 0, 7); ctx.fill();
  }
  for (const isl of islands) drawIsland(isl);
  ctx.restore();
}
function drawAim() {
  if (screen !== 'play' || phase !== 'aim' && phase !== 'charge') return;
  if (turn !== 'you' && !demo) return;
  const a = aimAngle, len = 130 + power * 4.6;
  ctx.save();
  ctx.setLineDash([10, 9]); ctx.strokeStyle = '#ef476f'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(HACK.x, HACK.y);
  ctx.quadraticCurveTo(HACK.x + Math.cos(a) * len * 0.55, HACK.y + Math.sin(a) * len * 0.55 + (a >= 0 ? -1 : 1) * -26,
    HACK.x + Math.cos(a) * len, HACK.y + Math.sin(a) * len);
  ctx.stroke(); ctx.setLineDash([]);
  const ex = HACK.x + Math.cos(a) * len, ey = HACK.y + Math.sin(a) * len;
  drawStone(ex, ey, SKINS[skinId], 'you', 0.9, true);
  ctx.restore();
  drawStone(HACK.x, HACK.y, SKINS[skinId], 'you');
  drawSweeper(HACK.x - 44, HACK.y - 40, '#0b6e99', 1, 0);
  drawSweeper(HACK.x - 44, HACK.y + 44, '#06d6a0', 1, 2);
}
function drawTopBar() {
  ctx.fillStyle = '#12304a'; ctx.fillRect(0, 0, W, 80);
  ctx.fillStyle = '#ffd166'; ctx.fillRect(0, 80, W, 5);
  text('👑 CURL KINGDOM', 24, 30, 31, '#ffffff');
  text('every stone freezes into a new island — sweep to grow it, knock rivals into the melt', 26, 60, 15.5, '#a8e6ff', 'left', 600);
  const chips = [
    [`END ${end}/${ENDS}`, '#4cc9f0'], [`HAMMER ${hammer === 'you' ? 'YOU 🔨' : captain.name.split(' ')[0].toUpperCase() + ' 🔨'}`, '#ffd166'],
    [`SCORE  YOU ${score.you} — ${score.rival} ${captain.name.split(' ')[0].toUpperCase()}`, '#ff8fab'],
  ];
  let x = 668;
  for (const [t, c] of chips) {
    ctx.font = '800 17px "Trebuchet MS", Verdana, sans-serif';
    const w = ctx.measureText(t).width + 30;
    rr(x, 18, w, 44, 22); ctx.fillStyle = c; ctx.fill();
    text(t, x + w / 2, 41, 17, '#12304a', 'center');
    x += w + 12;
  }
}
function drawPanel() {
  const x = 1024, w = 240;
  rr(x, 92, w, 552, 20); ctx.fillStyle = '#fff8e6'; ctx.fill();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 4; ctx.stroke();
  text(sheet.name.split(' — ')[0].toUpperCase(), x + w / 2, 122, 19, '#12304a', 'center');
  text(`${sheet.name.split(' — ')[1] || ''} · sheet #${sheet.id + 1}/128`, x + w / 2, 146, 14, '#0b6e99', 'center', 700);
  text(`${arena().weather} · par ${sheet.par}`, x + w / 2, 168, 13.5, '#5a6b7a', 'center', 600);
  // captain card
  rr(x + 14, 188, w - 28, 118, 16); ctx.fillStyle = '#ffe3ee'; ctx.fill();
  ctx.fillStyle = captain.color; ctx.beginPath(); ctx.arc(x + 52, 232, 26, 0, 7); ctx.fill();
  text('🧢', x + 52, 224, 26, '#123', 'center'); text('😤', x + 52, 246, 22, '#123', 'center');
  text(captain.name, x + 88, 216, 16.5, '#b02a5b');
  text(captain.trait, x + 88, 240, 13, '#5a3a4a', 'left', 600);
  text(`skill ${'★'.repeat(Math.round(captain.skill * 5))}${'☆'.repeat(5 - Math.round(captain.skill * 5))}`, x + 88, 264, 15, '#e09f00');
  text(`48 captains · this is #${captain.id + 1}`, x + w / 2, 292, 12.5, '#8a6d7a', 'center', 600);
  // stones left
  text('STONES LEFT', x + w / 2, 330, 14, '#12304a', 'center');
  for (let i = 0; i < PER_END; i++) drawStone(x + 70 + i * 44, 362, SKINS[skinId], 'you', i < stonesLeft('you') ? 0.95 : 0.55);
  for (let i = 0; i < PER_END; i++) drawStone(x + 70 + i * 44, 404, SKINS[captain.skinId], 'rival', i < stonesLeft('rival') ? 0.95 : 0.55);
  text('YOU', x + 28, 362, 12, '#0b6e99', 'center'); text(captain.name.split(' ')[0].toUpperCase().slice(0, 4), x + 28, 404, 12, '#b02a5b', 'center');
  // live shot stone
  const c = closest(), es = endScore();
  rr(x + 14, 436, w - 28, 76, 16); ctx.fillStyle = '#e3f6ff'; ctx.fill();
  text(c ? `🎯 SHOT: ${c.s.team === 'you' ? 'YOU' : captain.name.split(' ')[0].toUpperCase()} +${es.points}` : '🎯 HOUSE IS EMPTY', x + w / 2, 462, 17, '#0b6e99', 'center');
  text(`islands frozen this end: ${islands.filter(i => i.kind === 'stone').length}`, x + w / 2, 490, 14, '#5a6b7a', 'center', 700);
  // skin + counts
  drawStone(x + 44, 548, SKINS[skinId], 'you', 1.05);
  text(SKINS[skinId].name, x + 76, 538, 16, '#12304a');
  text(`skin ${skinId + 1}/96 · press S`, x + 76, 562, 13, '#5a6b7a', 'left', 600);
  text('128 sheets · 32 arenas', x + w / 2, 600, 14.5, '#0b6e99', 'center');
  text('96 skins · 48 captains · daily ice', x + w / 2, 622, 13.5, '#0b6e99', 'center', 700);
}
function drawBottom() {
  ctx.fillStyle = '#12304a'; ctx.fillRect(0, 656, W, 64);
  if (phase === 'slide' && active && active.team === 'you') {
    text(sweeping || demo ? '🧹 SWEEPING! island growing…' : '🧹 HOLD SPACE / MOUSE TO SWEEP!', 28, 688, 22, '#ffd166');
    rr(560, 674, 340, 26, 13); ctx.fillStyle = '#2a4a66'; ctx.fill();
    rr(560, 674, 340 * sweepGrow, 26, 13); ctx.fillStyle = '#06d6a0'; ctx.fill();
    text('ISLAND SIZE', 730, 688, 14, '#12304a', 'center');
  } else {
    text(demo ? '▶ DEMO — click anywhere to play!' : message, 28, 688, 19, '#ffffff');
    rr(692, 674, 260, 26, 13); ctx.fillStyle = '#2a4a66'; ctx.fill();
    const pg = ctx.createLinearGradient(692, 0, 952, 0);
    pg.addColorStop(0, '#06d6a0'); pg.addColorStop(0.6, '#ffd166'); pg.addColorStop(1, '#ef476f');
    rr(692, 674, 260 * power / 100, 26, 13); ctx.fillStyle = pg; ctx.fill();
    text(`POWER ${Math.round(power)}`, 822, 688, 14, '#12304a', 'center');
  }
  text('M map · C catalog · N next sheet · R rematch', 1252, 688, 13, '#7fb3d5', 'right', 600);
}
function drawMap() {
  ctx.fillStyle = 'rgba(10,35,58,.985)'; ctx.fillRect(0, 0, W, H);
  text('THE FROZEN KINGDOM — 32 arenas × 4 sheets = 128 sheets', W / 2, 44, 30, '#ffffff', 'center');
  text('click an arena to play it · daily ice is marked ☀ · M / Esc to go back', W / 2, 76, 16, '#a8e6ff', 'center', 600);
  const daily = dailySheet();
  ARENAS.forEach((a, i) => {
    const col = i % 8, row = Math.floor(i / 8), x = 36 + col * 153, y = 102 + row * 142;
    rr(x, y, 141, 128, 16); ctx.fillStyle = a.palette[1]; ctx.fill();
    if (a.id === sheet.arenaId) { ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 5; ctx.stroke(); }
    ctx.fillStyle = a.palette[0]; ctx.beginPath(); ctx.arc(x + 70, y + 42, 27, 0, 7); ctx.fill();
    ctx.fillStyle = '#4361ee'; ctx.beginPath(); ctx.arc(x + 70, y + 42, 19, 0, 7); ctx.fill();
    ctx.fillStyle = '#ef476f'; ctx.beginPath(); ctx.arc(x + 70, y + 42, 10, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x + 70, y + 42, 4, 0, 7); ctx.fill();
    drawIslandMini(x + 26, y + 36); drawIslandMini(x + 114, y + 52);
    text(a.name, x + 70, y + 88, a.name.length > 17 ? 12 : 14.5, '#12304a', 'center');
    text(`${a.weather}${daily.arenaId === a.id ? ' ☀ DAILY' : ''}`, x + 70, y + 110, 12, '#0b6e99', 'center', 700);
  });
}
function drawIslandMini(x, y) {
  ctx.fillStyle = '#a8e6ff'; ctx.beginPath(); ctx.ellipse(x, y, 16, 10, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#1b9e6b'; ctx.beginPath(); ctx.moveTo(x, y - 18); ctx.lineTo(x - 7, y + 2); ctx.lineTo(x + 7, y + 2); ctx.closePath(); ctx.fill();
}
function drawCatalog() {
  ctx.fillStyle = 'rgba(10,35,58,.985)'; ctx.fillRect(0, 0, W, H);
  text('🎨 96 STONE SKINS — click to equip', 36, 42, 27, '#ffffff');
  SKINS.forEach((s, i) => {
    const col = i % 12, row = Math.floor(i / 12), x = 76 + col * 102, y = 94 + row * 52;
    if (i === skinId) { rr(x - 30, y - 26, 60, 52, 14); ctx.fillStyle = '#ffd166'; ctx.fill(); }
    drawStone(x, y, s, 'you', 1.25);
  });
  text('48 RIVAL CAPTAINS — one guards every sheet', 36, 502, 23, '#ffffff');
  CAPTAINS.forEach((c, i) => {
    const col = i % 6, row = Math.floor(i / 6), x = 36 + col * 208, y = 532 + row * 20;
    text(`${c.id + 1}. ${c.name}`, x, y, 13.5, c.id === captain.id ? '#ffd166' : '#cfe9ff', 'left', c.id === captain.id ? 900 : 600);
  });
  text(`current rival: ${captain.name} — ${captain.trait} · C / Esc back`, 36, 700, 14, '#a8e6ff', 'left', 600);
}
function draw() {
  ctx.save();
  if (shake > 0.2) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
  ctx.fillStyle = '#7fd4f7'; ctx.fillRect(-10, -10, W + 20, H + 20);
  // crowd bunting
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = ['#ff5d8f', '#ffd166', '#06d6a0', '#4cc9f0'][i % 4];
    const bx = 20 + i * 32, by = 84 + Math.sin(time * 3 + i) * 2;
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + 16, by); ctx.lineTo(bx + 8, by + 13); ctx.closePath(); ctx.fill();
  }
  drawSheet();
  // stones (island stones sit on their island)
  const c = closest();
  for (const st of stones) {
    if (st.state === 'melted') continue;
    drawStone(st.x, st.y, st.skin, st.team, st.state === 'island' ? 0.92 : 1.08);
    if (c && c.s === st) text('👑', st.x, st.y - 34 + Math.sin(time * 5) * 3, 24, '#123', 'center');
  }
  if (active && active.state === 'live') {
    const sp = Math.hypot(active.vx, active.vy);
    if (sp > 30) {
      const nx = active.vx / sp, ny = active.vy / sp, px = -ny, py = nx;
      const col = active.team === 'you' ? '#0b6e99' : '#b02a5b';
      drawSweeper(active.x + px * 54 - nx * 10, active.y + py * 54, col, nx >= 0 ? 1 : -1, 0);
      drawSweeper(active.x - px * 54 - nx * 10, active.y - py * 54, active.team === 'you' ? '#06d6a0' : '#ff8fab', nx >= 0 ? 1 : -1, 2.4);
      if (sweeping || demo) text('SWEEP! SWEEP!', active.x, active.y - 62, 17, '#c1440e', 'center');
    }
  }
  drawAim();
  for (const p of particles) { ctx.globalAlpha = 1 - p.t / p.life; ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill(); }
  ctx.globalAlpha = 1;
  for (const f of floaters) text(f.text, f.x, f.y - f.t * 42, 19, f.color, 'center');
  ctx.restore();
  drawTopBar(); drawPanel(); drawBottom();
  if (bannerT > 0) {
    ctx.font = '900 34px "Trebuchet MS", Verdana, sans-serif';
    const w = ctx.measureText(banner).width + 56;
    rr(532 - w / 2, 104, w, 58, 29); ctx.fillStyle = 'rgba(255,209,102,.96)'; ctx.fill();
    ctx.strokeStyle = '#12304a'; ctx.lineWidth = 3; ctx.stroke();
    text(banner, 532, 134, 34, '#12304a', 'center', 900);
  }
  if (screen === 'map') drawMap();
  if (screen === 'catalog') drawCatalog();
}

// ---------- input ----------
function toGame(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
}
function poke() { lastInput = performance.now(); if (demo && !shot) { demo = false; resetMatch(); say('Your turn! Aim with the mouse, hold to charge, release to throw!'); } }
canvas.addEventListener('pointermove', e => {
  const p = toGame(e); mouse.x = p.x; mouse.y = p.y;
  if (phase === 'aim' && turn === 'you') aimAngle = Math.max(-0.42, Math.min(0.42, Math.atan2(p.y - HACK.y, Math.max(60, p.x - HACK.x))));
});
canvas.addEventListener('pointerdown', e => {
  const p = toGame(e); mouse.down = true; sfx.click();
  if (screen === 'map') {
    const col = Math.floor((p.x - 36) / 153), row = Math.floor((p.y - 102) / 142);
    if (col >= 0 && col < 8 && row >= 0 && row < 4) { screen = 'play'; demo = false; resetMatch(SHEETS[(row * 8 + col) * 4]); }
    return;
  }
  if (screen === 'catalog') {
    const col = Math.round((p.x - 76) / 102), row = Math.round((p.y - 94) / 52);
    if (col >= 0 && col < 12 && row >= 0 && row < 8) { skinId = row * 12 + col; say(`Equipped ${SKINS[skinId].name}`); }
    return;
  }
  poke();
  if (phase === 'slide') sweeping = true;
  else if (phase === 'aim' && turn === 'you') { phase = 'charge'; charging = true; power = 18; powerDir = 1; }
});
window.addEventListener('pointerup', () => {
  mouse.down = false; sweeping = false;
  if (charging && phase === 'charge' && turn === 'you') { charging = false; throwStone('you', aimAngle, power); }
});
window.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (k === 'm') { screen = screen === 'map' ? 'play' : 'map'; return; }
  if (k === 'c') { screen = screen === 'catalog' ? 'play' : 'catalog'; return; }
  if (k === 'escape') { screen = 'play'; return; }
  poke();
  if (k === 'arrowup') aimAngle = Math.max(-0.42, aimAngle - 0.02);
  if (k === 'arrowdown') aimAngle = Math.min(0.42, aimAngle + 0.02);
  if (k === 'arrowleft') power = Math.max(10, power - 3);
  if (k === 'arrowright') power = Math.min(100, power + 3);
  if (k === 's') { skinId = (skinId + 1) % 96; say(`Skin: ${SKINS[skinId].name} (${skinId + 1}/96)`); }
  if (k === 'n') { demo = false; resetMatch(SHEETS[(sheet.id + 1) % SHEETS.length]); }
  if (k === 'r') { demo = false; resetMatch(); }
  if (k === 'x') { const m = sfx.toggleMute(); say(m ? 'Sound off' : 'Sound on'); }
  if (k === ' ') {
    e.preventDefault();
    if (phase === 'slide') sweeping = true;
    else if (phase === 'aim' && turn === 'you' && !charging) { phase = 'charge'; charging = true; power = 18; powerDir = 1; }
  }
});
window.addEventListener('keyup', e => {
  if (e.key === ' ') {
    sweeping = false;
    if (charging && phase === 'charge' && turn === 'you') { charging = false; throwStone('you', aimAngle, power); }
  }
});

// ---------- staged scenes for screenshots / cold start ----------
function placeStone(x, y, team, skin, state = 'island') {
  const st = { x, y, vx: 0, vy: 0, team, skin, state, spin: 0, curlDir: 1, rad: STONE_R };
  stones.push(st);
  if (state === 'island') islands.push({ x, y, rad: 27, kind: 'stone', team, seed: stones.length * 11 + 5, grown: 1 });
  return st;
}
function stageBusy(moment = false) {
  demo = false; end = 3; score = { you: 4, rival: 3 }; hammer = 'you';
  thrown = { you: 3, rival: 3 }; turn = 'you'; phase = 'slide';
  islands = seedIslands();
  placeStone(HOUSE.x - 8, HOUSE.y - 14, 'you', SKINS[2]);
  placeStone(HOUSE.x + 52, HOUSE.y + 38, 'rival', SKINS[captain.skinId]);
  placeStone(HOUSE.x - 74, HOUSE.y + 58, 'you', SKINS[14]);
  placeStone(HOUSE.x - 150, HOUSE.y - 66, 'rival', SKINS[captain.skinId]);
  placeStone(HOUSE.x - 235, HOUSE.y + 22, 'you', SKINS[27]); // guard
  placeStone(430, 250, 'rival', SKINS[captain.skinId]);
  placeStone(352, 512, 'you', SKINS[41]);
  placeStone(520, 196, 'rival', SKINS[captain.skinId]);
  placeStone(262, 300, 'you', SKINS[63]);
  islands.push({ x: 470, y: 540, rad: 38, kind: 'seed', seed: 91, grown: 1 });
  islands.push({ x: 300, y: 180, rad: 34, kind: 'seed', seed: 57, grown: 1 });
  // hero stone mid-slide with brush trail
  const hero = placeStone(moment ? HOUSE.x - 96 : 596, moment ? HOUSE.y - 4 : 330, 'you', SKINS[0], 'live');
  hero.vx = 330; hero.vy = moment ? 12 : -26; active = hero; sweeping = true; sweepGrow = 0.72;
  for (let i = 0; i < 42; i++) trail.push({ x: hero.x - i * 9, y: hero.y + Math.sin(i * 0.35) * 9 + i * 0.55, t: 0, sweep: i % 2 === 0 });
  const cols = ['#ff5d8f', '#ffd166', '#06d6a0', '#4cc9f0', '#ffffff'];
  for (let i = 0; i < 60; i++) particles.push({
    x: hero.x + (Math.random() - 0.5) * 260, y: hero.y + (Math.random() - 0.5) * 150,
    vx: (Math.random() - 0.5) * 90, vy: -30 - Math.random() * 70, life: 1.4, t: Math.random() * 0.5,
    color: cols[i % 5], r: 2.5 + Math.random() * 3.5,
  });
  if (moment) {
    const pool = meltPools()[0] || { x: HOUSE.x + 60, y: HOUSE.y - 120, rad: 40 };
    burst(pool.x, pool.y, '#ff9f1c', 44, 260);
    floater(pool.x, pool.y - 52, '💦 RIVAL MELTED!', '#c1440e');
    showBanner('💥 TAKEOUT! RIVAL INTO THE MELT!', 99);
  } else showBanner('❄ EVERY STONE FREEZES INTO AN ISLAND!', 99);
  say('Hold to sweep — grow the island, knock rivals into the melt!');
}
if (shot === 'cover' || shot === 'play') stageBusy(false);
else if (shot === 'moment') stageBusy(true);
else if (shot === 'map') { stageBusy(false); screen = 'map'; bannerT = 0; }
else if (shot === 'catalog') { stageBusy(false); screen = 'catalog'; bannerT = 0; }
else {
  resetMatch();
  showBanner('👑 CURL KINGDOM — DEMO PLAYING, CLICK TO PLAY!', 4);
  setTimeout(demoThrow, 700);
}
console.log('CURL KINGDOM counts', COUNTS, 'sheet', sheet.name, 'captain', captain.name);

// headless cold-start self-test: ?selftest=1 auto-completes the first throw
if (params.get('selftest')) {
  demo = true;
  setTimeout(() => {
    if (phase === 'wait' || phase === 'aim') { phase = 'aim'; demoThrow(); }
    for (let i = 0; i < 1200 && phase === 'slide'; i++) stepPhysics(1 / 30);
    const done = thrown.you + thrown.rival >= 1 && stones.every(st => st.state !== 'live');
    window.__selftest = { ok: done, counts: COUNTS, thrown: { ...thrown }, islands: islands.length, sheet: sheet.name, phase };
    document.title = (done ? 'SELFTEST OK ' : 'SELFTEST FAIL ') + JSON.stringify(window.__selftest);
  }, 1600);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000); last = now; time += dt;
  if (bannerT > 0 && bannerT < 90) bannerT -= dt;
  shake *= Math.pow(0.001, dt);
  if (charging) { power += powerDir * dt * 95; if (power > 100) { power = 100; powerDir = -1; } if (power < 12) { power = 12; powerDir = 1; } }
  if (!shot) stepPhysics(dt);
  else { // staged shots: gentle particle drift only, scene stays composed
    for (const p of particles) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 60 * dt; }
    particles = particles.filter(p => p.t < p.life);
  }
  if (!shot) {
    for (const p of particles) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 190 * dt; }
    particles = particles.filter(p => p.t < p.life);
    for (const f of floaters) f.t += dt;
    floaters = floaters.filter(f => f.t < 1.6);
    for (const t of trail) t.t += dt;
    if (!demo && performance.now() - lastInput > 45000 && phase === 'aim') { demo = true; showBanner('▶ DEMO — click to play', 3); demoThrow(); }
  }
  draw();
  requestAnimationFrame(frame);
}
function resize() { canvas.width = W; canvas.height = H; } // CSS keeps 16:9 and fills the window
window.addEventListener('resize', resize); resize();
requestAnimationFrame(frame);
