// Scroll story. Uses the page's own globals (S, TH, fmt, esc, openItem, ...) from index.html's inline script.
/* global S, $, $$, fmt, sgn, esc, sum, acct, plat, thOf, capOf, cleanTitle, openItem, idAll, ago, AL, view:writable, loadLine, loadIdeas, TOKEN, drawChart */
import { Color } from 'three';
import Lenis from 'lenis';
import { createWorld, clamp, lerp, ss } from './world.js';

const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const el = (id) => document.getElementById(id);
const day = (t, long) => new Date(t).toLocaleDateString([], { month: long ? 'long' : 'short', day: 'numeric' });
const DAY = 864e5;
let W = innerWidth, H = innerHeight, world = null, lenis = null, D = null;
const phone = () => W < 760;

// ---------- numbers for the story ----------
function digest() {
  const hs = S.history, idsAll = S.accounts.map((a) => a.id), tot = (s) => idsAll.reduce((n, id) => n + (s.a[id]?.v || 0), 0);
  // gains only count accounts present in both snapshots, so adding a channel never looks like a viral day
  const gain = (a, b) => idsAll.reduce((n, id) => n + (a.a[id]?.v != null && b.a[id]?.v != null ? Math.max(0, b.a[id].v - a.a[id].v) : 0), 0);
  let pts = hs.map((s) => [s.t, tot(s)]).filter((p) => p[1] > 0); for (let i = 1; i < pts.length; i++) pts[i][1] = Math.max(pts[i][1], pts[i - 1][1]);
  const now = sum(S.stats.videos, 'views'); if (pts.length) pts.push([S.stats.at || Date.now(), Math.max(now, pts[pts.length - 1][1])]);
  const byDay = {}; for (const s of hs) byDay[new Date(s.t).toDateString()] = s; const ds = Object.values(byDay);
  let best = null; for (let i = 1; i < ds.length; i++) { const g = gain(ds[i - 1], ds[i]); if (ds[i].t - ds[i - 1].t < 1.6 * DAY && (!best || g > best.g)) best = { g, t: ds[i].t }; }
  const last = hs[hs.length - 1]; let y = null; for (const s of hs) if (last && s.t <= last.t - DAY) y = s;
  const flags = []; const cross = (v, label) => { const i = pts.findIndex((p) => p[1] >= v); if (i > 0) flags.push({ t: pts[i][0], v: pts[i][1], label, sub: day(pts[i][0]) }); };
  const step = now >= 2e6 ? 1e6 : now >= 2e5 ? 1e5 : 1e4; for (let v = step; v <= now && flags.length < 6; v += step) cross(v, fmt(v).replace('.0', ''));
  const chans = S.accounts.map((a) => { const vs = S.stats.videos.filter((v) => v.account === a.id), v = sum(vs, 'views'); return { a, v, n: vs.length, f: S.stats.accounts[a.id]?.followers, d: y?.a[a.id]?.v != null ? v - y.a[a.id].v : null }; }).sort((p, q) => q.v - p.v);
  const hot = [...chans].sort((p, q) => (q.d || 0) - (p.d || 0))[0]; if (hot?.d > 0) hot.hot = true;
  return { pts, now, best, day24: y && last ? gain(y, last) : null, flags, chans, fol: chans.reduce((n, c) => n + (c.f || 0), 0), posts: S.stats.videos.length,
    hits: [...S.stats.videos].sort((p, q) => (q.views || 0) - (p.views || 0)).slice(0, 10), start: pts[0] };
}
const valAt = (t) => { const p = D.pts; let a = 0, b = p.length - 1; while (b - a > 1) { const m = (a + b) >> 1; p[m][0] <= t ? a = m : b = m; } const k = clamp((t - p[a][0]) / (p[b][0] - p[a][0] || 1)); return lerp(p[a][1], p[b][1], k); };

// ---------- type that fills the screen ----------
function fit(n, maxW, maxH) { n.style.fontSize = '100px'; const r = n.scrollWidth || 1, s = Math.min(maxW / r * 100, maxH / .78); n.style.fontSize = s + 'px'; }

// ---------- sky colors, one mood per place ----------
const SK = [
  ['sLaunch', 0, '#3a1d78', '#ff5d73', '#ffc56b', .25, 0, 1], ['sLaunch', .75, '#1d49d6', '#58b4ff', '#ffd9a6', 0, 0, .3],
  ['sClimb', .35, '#123bc9', '#2f8dff', '#a5e4ff', 0, 0, 0], ['sClimb', .72, '#0b0a4a', '#3a22b0', '#9a4df0', .55, .15, 0], ['sClimb', 1, '#06042a', '#1d0f63', '#5a26ba', 1, .35, 0],
  ['sCrew', .15, '#05031f', '#170b4d', '#43198a', 1, .5, 0], ['sCrew', .9, '#0a0226', '#3b0a5a', '#a51f7f', 1, .6, 0],
  ['sHits', .2, '#01020f', '#05134a', '#0a4ec4', 1, .15, 0], ['sHits', .95, '#02031a', '#0b1a5c', '#1c49b8', 1, .2, 0],
  ['tStats', .1, '#08052a', '#140e4a', '#291c78', .7, .2, 0], ['tStats', .95, '#12052e', '#2a0b4d', '#5b1560', .7, .25, 0],
  ['sQueue', .1, '#33063f', '#a3155f', '#ff6a4b', .4, .25, 0], ['sQueue', 1, '#2b0638', '#8b1259', '#f0554d', .4, .25, 0], ['tQueue', .2, '#1c0530', '#4c0d4f', '#8a1f56', .5, .2, 0], ['tQueue', .9, '#0a0a34', '#152a5c', '#0b5b6e', .6, .2, 0],
  ['sApps', .3, '#022532', '#057a76', '#4fe3a1', .3, .3, 0], ['tApps', .15, '#031c2d', '#06505a', '#0e8a70', .4, .25, 0], ['tApps', .95, '#04062b', '#0f2a66', '#22459c', .7, .25, 0],
  ['sIdeas', .15, '#02021a', '#0d1048', '#2a2399', 1, .2, 0], ['tIdeas', .3, '#04031f', '#120f4a', '#2f2391', 1, .25, 0], ['sEnd', .7, '#0a0530', '#4a1772', '#ff7d5e', 1, .2, 0],
].map(([id, p, a, b, c, st, nb, sn]) => ({ id, p, c: [new Color(a), new Color(b), new Color(c)], st, nb, sn, y: 0 }));

const box = {}; // cached page positions
function measure() {
  W = innerWidth; H = innerHeight; const y = scrollY;
  for (const n of $$('.scene, .tools')) { const r = n.getBoundingClientRect(); box[n.id] = { top: r.top + y, h: r.height }; }
  for (const k of SK) { const b = box[k.id]; k.y = b ? b.top + (b.h - H) * k.p : 0; } SK.sort((a, b) => a.y - b.y);
  world?.size();
  const n = el('mNum'); if (n.textContent) fit(n, W * .94, H * (phone() ? .26 : .44));
  for (const t of $$('.word')) fit(t, W * .94, H * (t.closest('#sIdeas') ? .17 : .5));
  const c = el('mChart'), d = Math.min(devicePixelRatio || 1, 2); c.width = W * d; c.height = H * d; c.getContext('2d').setTransform(d, 0, 0, d, 0, 0);
  const s = el('stars'); s.width = W * d; s.height = H * d; s.getContext('2d').setTransform(d, 0, 0, d, 0, 0); placeStars(); nameAt = -1; stack();
}
const P = (id) => { if (RM) return { sClimb: 1, sIdeas: 1, sEnd: 1, sQueue: .3 }[id] || 0; const b = box[id]; return b ? clamp((Y - b.top) / Math.max(1, b.h - H)) : 0; };
const near = (id) => { const b = box[id]; return b && Y > b.top - H && Y < b.top + b.h; };
const into = (id) => { const b = box[id]; return b ? clamp((Y + H - b.top) / H) : 0; }; // 0..1 while the section slides in
const out = (id) => { const b = box[id]; return b ? clamp((Y + H - b.top - b.h) / H) : 0; }; // 0..1 while it slides away

// ---------- scene 2: the climb ----------
let tip = { x: 0, y: 0, a: 0 };
function drawClimb(p) {
  const c = el('mChart'), x = c.getContext('2d'); x.clearRect(0, 0, W, H); const pts = D.pts, t0 = pts[0][0], t1 = pts[pts.length - 1][0];
  const k = clamp(p / .9), T = lerp(t0 + (t1 - t0) * .035, t1, k * k * (3 - 2 * k) * .35 + k * .65), v = valAt(T), fin = ss(.88, 1, p);
  const L = phone() ? 18 : W * .07, Rr = W * (phone() ? .74 : lerp(.66, .74, fin)), B = H * (phone() ? .78 : .86), Tp = H * (phone() ? .4 : .3), top = v * 1.0;
  const X = (t) => L + (Rr - L) * (t - t0) / (T - t0), Yy = (n) => B - (B - Tp) * n / top;
  // grid lines slide down as the scale grows, which is what makes it feel like climbing
  x.font = `600 ${phone() ? 11 : 13}px "Instrument Sans", sans-serif`; x.textAlign = 'right'; const step = [1e4, 25e3, 5e4, 1e5, 25e4, 5e5, 1e6, 25e5, 5e6, 1e7].find((s) => top * 1.4 / s < 6) || 5e7;
  for (let n = step; n < top * 1.45; n += step) { const y = Yy(n); if (y < 70) break; x.strokeStyle = 'rgba(255,255,255,.2)'; x.lineWidth = 1; x.beginPath(); x.moveTo(L, y); x.lineTo(W - L, y); x.stroke(); x.fillStyle = 'rgba(255,255,255,.75)'; x.fillText(fmt(n).replace('.0', ''), W - L, y - 6); }
  const path = [[t0, pts[0][1]]]; for (const q of pts) if (q[0] > t0 && q[0] < T) path.push(q); path.push([T, v]);
  const g = x.createLinearGradient(0, Tp, 0, B); g.addColorStop(0, 'rgba(255,196,92,.62)'); g.addColorStop(1, 'rgba(255,72,120,.04)');
  x.beginPath(); path.forEach(([t, n], i) => i ? x.lineTo(X(t), Yy(n)) : x.moveTo(X(t), Yy(n))); x.lineTo(X(T), B); x.lineTo(L, B); x.fillStyle = g; x.fill();
  const lg = x.createLinearGradient(L, 0, Rr, 0); lg.addColorStop(0, '#ff4f7b'); lg.addColorStop(.6, '#ff9d4d'); lg.addColorStop(1, '#fff0b8');
  x.beginPath(); path.forEach(([t, n], i) => i ? x.lineTo(X(t), Yy(n)) : x.moveTo(X(t), Yy(n))); x.strokeStyle = lg; x.lineWidth = phone() ? 5 : 8; x.lineJoin = x.lineCap = 'round'; x.stroke();
  // milestones planted on the line
  x.textAlign = 'center'; let lastX = -99;
  for (const f of D.flags) { if (f.t > T) break; const a = clamp((T - f.t) / (DAY * .7)), fx = X(f.t), fy = Yy(f.v); if (fy - (phone() ? 70 : 110) < H * (phone() ? .22 : .29) || fx - lastX < (phone() ? 44 : 78) || X(T) - fx < (phone() ? 74 : 120)) continue; lastX = fx; const up = (phone() ? 34 : 58) * a; x.globalAlpha = a; x.strokeStyle = '#fff'; x.lineWidth = 2; x.beginPath(); x.moveTo(fx, fy); x.lineTo(fx, fy - up); x.stroke(); x.fillStyle = '#fff'; x.beginPath(); x.arc(fx, fy, phone() ? 5 : 7, 0, 7); x.fill(); x.font = `850 ${phone() ? 17 : 28}px Anybody, sans-serif`; x.fillText(f.label, fx, fy - up - (phone() ? 18 : 24)); x.font = `600 ${phone() ? 11 : 13}px "Instrument Sans", sans-serif`; x.fillText(f.sub, fx, fy - up - 6); x.globalAlpha = 1; }
  const tb = T - (T - t0) * .07, dx = X(T) - X(tb), dy = Yy(v) - Yy(valAt(tb)); tip = { x: X(T), y: Yy(v), a: Math.atan2(dx, -dy) };
  el('cNum').textContent = Math.round(v).toLocaleString(); el('cDate').textContent = day(T, true);
  const b = D.best, hit = b && T >= b.t - DAY * .4; el('cBest').classList.toggle('on', !!hit);
}

// ---------- scene 3: channels as planets ----------
let nameAt = -1;
function crew(pos) {
  const i = clamp(Math.round(pos), 0, D.chans.length - 1); if (i === nameAt) return; nameAt = i; const c = D.chans[i], n = el('mName');
  n.textContent = c.a.handle; n.style.color = c.a.color; fit(n, W * .94, H * .3); n.classList.remove('pop'); void n.offsetWidth; n.classList.add('pop');
  el('crewInfo').innerHTML = `<div class="ci1"><b>${fmt(c.v)}</b> views</div><div class="ci2"><span><b>${fmt(c.f)}</b> followers</span><span><b>${c.n}</b> posts</span>${c.d != null ? `<span><b>${sgn(c.d)}</b> last 24h</span>` : ''}</div>${c.hot ? '<div class="ci3">Ringed planet: growing fastest today</div>' : ''}<button class="btn pri" data-chan="${esc(c.a.id)}">See its posts</button>`;
  el('crewDots').innerHTML = D.chans.map((q, k) => `<i class="${k === i ? 'on' : ''}" style="--c:${q.a.color}"></i>`).join('');
}

// ---------- scene 4: fly through the hits ----------
function buildHits() {
  el('tunnel').innerHTML = D.hits.map((v, i) => `<a class="hit" href="${esc(v.url)}" target="_blank" rel="noopener">${v.thumb ? `<img src="${esc(v.thumb)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}<span class="hr">${i + 1}</span><span class="hv">${fmt(v.views)}</span><span class="hc">${esc(cleanTitle(v.title)) || 'No caption'}<em>@${esc(acct(v.account).handle)}</em></span></a>`).join('');
}
function hits(p) {
  document.querySelector('.shead').style.opacity = 1 - ss(.05, .13, p); const cs = el('tunnel').children, n = cs.length, G = 1500, z0 = p * (n - .55) * G - 500, sx = phone() ? W * .1 : W * .23;
  for (let i = 0; i < n; i++) { const z = z0 - i * G, c = cs[i], a = ss(-3600, -1500, z) * (1 - ss(260, 620, z)); c.style.opacity = a; c.style.visibility = a < .02 ? 'hidden' : 'visible'; c.style.pointerEvents = a > .6 && z > -900 ? 'auto' : 'none'; const side = i === 0 ? 0 : i % 2 ? -1 : 1; c.style.transform = `translate(-50%,-50%) translate3d(${side * sx}px,${(i % 3 - 1) * H * .05}px,${z}px) rotateY(${side * -14}deg)`; }
}

// ---------- queue wheel ----------
let deckKey = '';
function buildDeck() {
  const L = S.queue.filter((q) => q.status === 'ready'), dr = S.queue.filter((q) => q.status === 'draft').length, show = [...L].sort((a, b) => (thOf(b) ? 1 : 0) - (thOf(a) ? 1 : 0) || (b.created || 0) - (a.created || 0)).slice(0, 18), key = L.length + dr + show.map((q) => q.id + (thOf(q) ? 1 : 0)).join();
  if (key === deckKey) return; deckKey = key; el('qBig').textContent = L.length; el('qSub').textContent = `ready to post${dr ? `, plus ${dr} draft${dr > 1 ? 's' : ''}` : ''}`;
  el('wheel').innerHTML = show.map((q) => `<button class="card" data-open="${q.id}" aria-label="${esc(capOf(q) || 'Open video')}">${thOf(q) ? `<img src="${thOf(q)}" alt="">` : ''}<span>${esc(capOf(q) || (q.description || '').split('\n')[0]) || 'Untitled'}</span></button>`).join('');
}
function wheel(p, e) {
  const cs = el('wheel').children, n = cs.length, R = Math.max(W * .95, 760), gap = phone() ? .19 : .172, open = ss(.35, 1, e) , mid = lerp(phone() ? .6 : 2.2, n - (phone() ? 1.6 : 3.2), p);
  for (let i = 0; i < n; i++) { const a = (i - mid) * gap * open, c = cs[i], act = Math.abs(i - mid) < .5; const vis = Math.abs(a) < 1; c.style.visibility = vis ? 'visible' : 'hidden'; if (!vis) continue; c.style.zIndex = 50 - Math.round(Math.abs(i - mid)); c.style.transform = `translate(-50%,0) translate(${Math.sin(a) * R}px,${(1 - Math.cos(a)) * R + (1 - open) * H * .5}px) rotate(${a + (1 - open) * (i % 5 - 2) * .06}rad) scale(${act ? 1.08 : 1})`; }
}

// ---------- apps: cards that stack ----------
function stack() { const hd = phone() ? 60 : 84, ft = phone() ? 96 : 24; $$('#alX .al').forEach((c, i) => { const h = c.offsetHeight, room = H - hd - ft; c.style.top = (h > room ? H - ft - h : hd + Math.min(i, 5) * 7) + 'px'; }); }

// ---------- ideas constellation ----------
let ST_ = [], cats = [], pick = null;
function buildStars() {
  const L = idAll().filter((i) => i.status === 'done' && i.c), by = {}; L.forEach((i) => (by[i.c] ||= []).push(i)); cats = Object.entries(by).sort((a, b) => b[1].length - a[1].length).map(([c, l]) => ({ c, l: l.sort((a, b) => b.s - a.s) }));
  let seed = 9; const r = () => (seed = seed * 16807 % 2147483647) / 2147483647; ST_ = []; cats.forEach((g, k) => g.l.forEach((i, j) => ST_.push({ i, k, j, rx: r(), ry: r(), n: g.l.length, tw: r() * 6 })));
  el('iBig').textContent = L.length; el('iSub').textContent = `ideas saved, ${L.filter((i) => i.t === 1).length} worth using right now`; pick = null; placeStars();
}
function placeStars() {
  const n = cats.length; if (!n) return; const per = phone() ? [2, 3, 3, 3, 3] : [3, 9], rows = []; let i = 0; for (const c of per) { if (i < n) rows.push(cats.slice(i, i + c).map((g, j) => ({ g, k: i + j, w: Math.sqrt(g.l.length) + (phone() ? 1.6 : 1.1) }))); i += c; }
  const y0 = H * (phone() ? .31 : .39), hh = H * (phone() ? .41 : .44), wt = rows.map((r) => Math.sqrt(r[0].g.l.length) + 1.2), all = wt.reduce((a, b) => a + b, 0); let y = y0;
  rows.forEach((r, ri) => { const ch = hh * wt[ri] / all, tw = r.reduce((a, c) => a + c.w, 0); let x = W * .04; for (const c of r) { const cw = W * .92 * c.w / tw; Object.assign(c.g, { cx: x + cw / 2, top: y + 14 }); for (const s of ST_) if (s.k === c.k) { const a = s.j * 2.39996, d = Math.sqrt((s.j + .3) / s.n); s.tx = x + cw / 2 + Math.cos(a) * d * Math.min(cw * .42, ch * 1.1); s.ty = y + 30 + (ch - 44) / 2 + Math.sin(a) * d * (ch - 48) / 2; } x += cw; } y += ch; });
}
const TC = { 1: '#ffe08a', 2: '#7df3d0', 3: '#bdb8ff', 4: '#8f88e0' };
function stars(p, t) {
  const x = el('stars').getContext('2d'); x.clearRect(0, 0, W, H); const k = ss(.08, .6, p), prev = {};
  for (const s of ST_) { const e = ss(0, 1, clamp(k * 1.5 - s.rx * .5)); s.x = lerp(s.rx * W, s.tx, e); s.y = lerp(s.ry * H, s.ty, e); if (prev[s.k] && s.i.t <= 2) { x.globalAlpha = k * .5; x.strokeStyle = '#cfc8ff'; x.lineWidth = 1; x.beginPath(); x.moveTo(prev[s.k].x, prev[s.k].y); x.lineTo(s.x, s.y); x.stroke(); } prev[s.k] = s; }
  for (const s of ST_) { const r = { 1: 6, 2: 4.6, 3: 3.6, 4: 2.8 }[s.i.t] || 2.8, on = pick === s; x.fillStyle = TC[s.i.t] || '#fff'; if (s.i.t <= 2 || on) { x.globalAlpha = .2 + .1 * Math.sin(t * 2 + s.tw); x.beginPath(); x.arc(s.x, s.y, r * (on ? 5 : 2.7), 0, 7); x.fill(); } x.globalAlpha = 1; x.beginPath(); x.arc(s.x, s.y, on ? r * 1.7 : r, 0, 7); x.fill(); }
  x.globalAlpha = ss(.45, .7, p); x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = `700 ${phone() ? 13 : 17}px "Instrument Sans", sans-serif`; cats.forEach((g) => x.fillText(`${g.c} ${g.l.length}`, g.cx, g.top)); x.globalAlpha = 1;
  if (!pick && p > .62) choose(ST_.find((s) => s.i.t === 1));
}
function choose(s) { if (!s) return; pick = s; const i = s.i; el('iCard').innerHTML = `<b>${esc(i.n)}</b><p>${esc(i.y || i.w || '')}</p><div><span>${i.s}/10</span>${i.u?.[0] ? `<a href="${esc(i.u[0])}" target="_blank" rel="noopener">Open the video</a>` : ''}</div>`; el('iCard').classList.add('on'); }
el('stars').addEventListener('click', (e) => { let b = null, bd = 34; for (const s of ST_) { const d = Math.hypot(s.x - e.offsetX, s.y - e.offsetY); if (d < bd) { bd = d; b = s; } } if (b) choose(b); });

// ---------- the loop ----------
let Y = scrollY, vel = 0, lastY = Y, T0 = performance.now(), dead = false;
const sky = [new Color(), new Color(), new Color()]; let slow = 0, lowered = false;
function frame(now) {
  requestAnimationFrame(frame); if (document.hidden) { T0 = now; return; }
  const dt = Math.min(.05, (now - T0) / 1000), t = now / 1000; if (!lowered && D) { slow = lerp(slow, now - T0, .02); if (slow > 27 && now > 6000) { lowered = true; world?.low(); } } T0 = now; lenis?.raf(now); Y = scrollY; vel = lerp(vel, clamp(Math.abs(Y - lastY) / Math.max(dt, .008) / 4000), .12); lastY = Y; if (!D) return;
  const ph = phone(), pL = P('sLaunch'), pC = P('sClimb'), pW = P('sCrew'), pH = P('sHits');
  let a = SK[0], b = SK[SK.length - 1]; for (let i = 0; i < SK.length - 1; i++) if (Y >= SK[i].y && Y <= SK[i + 1].y) { a = SK[i]; b = SK[i + 1]; break; } if (Y < SK[0].y) b = a; const m = a === b ? 0 : clamp((Y - a.y) / (b.y - a.y || 1)); sky.forEach((c, i) => c.copy(a.c[i]).lerp(b.c[i], m));

  // liftoff: number stays behind on the ground
  const lift = ss(.42, 1, pL), travel = lift * lift * 13 + pC * 64, mid = el('mNum');
  mid.style.visibility = pL < 1 && !out('sLaunch') ? 'visible' : 'hidden'; mid.style.transform = `translate(-50%,${lift * lift * H * 1.05}px) scaleY(${1 + ss(.25, .42, pL) * .06 * Math.sin(t * 60) * (1 - lift)})`;
  el('launchTxt').style.opacity = 1 - ss(.2, .4, pL); const cd = el('count'), cn = pL > .1 && pL < .43 ? 3 - Math.floor((pL - .1) / .11) : 0; if (cd.dataset.n !== String(cn)) { cd.dataset.n = cn; cd.textContent = cn > 0 ? cn : ''; cd.classList.remove('pop'); void cd.offsetWidth; cd.classList.add('pop'); }

  const climbOn = near('sClimb'), oC = out('sClimb'), eC = into('sClimb'); el('mChart').style.visibility = climbOn ? 'visible' : 'hidden'; el('mChart').style.opacity = ss(.55, 1, eC) * (1 - ss(0, .6, oC)); if (climbOn) drawClimb(pC);
  const crewOn = near('sCrew'), eW = into('sCrew'), oW = out('sCrew'), pos = pW * (D.chans.length - 1); el('mName').style.visibility = crewOn && eW > .6 && oW < .6 ? 'visible' : 'hidden'; el('mName').style.opacity = ss(.7, 1, eW) * (1 - ss(0, .5, oW)); if (crewOn) { crew(pos); const off = pos - Math.round(pos); el('mName').style.translate = `${-off * W * .5}px 0`; }
  if (near('sHits')) hits(pH); if (near('sQueue')) wheel(P('sQueue'), into('sQueue')); if (near('sIdeas')) stars(P('sIdeas'), t);
  for (const w of $$('.word')) { const r = w.parentElement.getBoundingClientRect(), e = clamp(1 - r.top / H); w.style.transform = `scaleX(${lerp(.35, 1, ss(.1, .85, e))})`; }

  // where the rocket wants to be
  const rk = { x: W / 2, y: H * .5, h: H * .3, rz: 0, rx: 0, p: 0, k: 9, shake: 0 };
  const padTop = H / 2 + 4.74 * H / 12.6;
  if (Y < (box.sClimb?.top || 0) - H * .25) { const rh = H * (ph ? .34 : .4), ig = ss(.16, .42, pL); Object.assign(rk, { h: rh, y: lerp(padTop - rh * .47, H * .56, lift), p: ig, shake: ig * (1 - lift * .8), k: 14 }); }
  else if (oC < .35 && pW <= 0) Object.assign(rk, { x: tip.x, y: tip.y, h: H * (ph ? .15 : .21), rz: -tip.a, p: 1, k: 13 });
  else if (oW < .3 && pH <= 0) Object.assign(rk, { x: W * (ph ? .2 : .14), y: H * (ph ? .6 : .3) + Math.sin(t * 1.3) * 10, h: H * (ph ? .12 : .17), rz: -1.35, p: .55 + vel * .4, k: 4 });
  else if (out('sHits') < .3) Object.assign(rk, { x: W / 2 + Math.sin(t * .8) * W * .02, y: H * (ph ? .8 : .86), h: H * (ph ? .15 : .2), rx: -1.05, p: 1, k: 4 });
  else if (into('sEnd') > .25) { const l = ss(.2, .9, P('sEnd')), rh = H * .24, g = H - 3.1 * H / 12.6 * into('sEnd') * 1; Object.assign(rk, { h: rh, y: lerp(-rh, g - rh * .32, l), p: (1 - ss(.9, 1, P('sEnd'))) * .8, k: 9 }); }
  else Object.assign(rk, { x: W - 58, y: H * .5 + Math.sin(t) * 16 - vel * H * .2, h: W > 1240 ? 118 : 0, p: .25 + vel, k: 3 });
  const sm = Y < (box.sClimb?.top || 0) ? ss(.16, .36, pL) * (1 - ss(.5, .75, pL)) : 0;
  if (!dead) try { world.frame({ sky, stars: lerp(a.st, b.st, m), neb: lerp(a.nb, b.nb, m), sun: lerp(a.sn, b.sn, m), depth: Y / H * .06, travel, arms: ss(.1, .24, pL), space: ss(.6, 1, pC), pad: sm, trail: rk.h ? rk.p * (pL >= .6 ? 1 : 0) : 0, crew: pos, crewOn: ss(.35, 1, eW) * (1 - ss(0, .8, oW)), warp: near('sHits') ? ss(.4, 1, into('sHits')) * (1 - ss(0, .7, out('sHits'))) : 0, warpZ: pH * 4, vel, moon: into('sEnd'), rocket: rk }, t, dt); } catch (e) { dead = true; console.error(e); document.body.classList.add('nogl'); }

  document.body.classList.toggle('work', ['tStats', 'tQueue', 'tApps', 'tIdeas'].some((k) => box[k] && Y > box[k].top - 20 && Y < box[k].top + box[k].h - 60));
  // which section are we in (keeps the old per-tab polling working)
  const mk = Y + H * .5, z = ['ideas', 'apps', 'queue', 'stats'].find((k) => mk >= zoneTop(k)) || 'stats', v = z === 'apps' ? 'line' : z;
  if (v !== view) { view = v; $$('#tabs button, #bnav button').forEach((b2) => b2.classList.toggle('on', b2.dataset.v === v)); document.body.dataset.zone = z; history.replaceState(null, '', '#' + z); if (v === 'line' && TOKEN) loadLine(); }
}
const zoneTop = (z) => box[{ stats: 'sLaunch', queue: 'sQueue', apps: 'sApps', ideas: 'sIdeas' }[z]]?.top || 0;
function go(y, now) { if (lenis && !now) lenis.scrollTo(y, { duration: 1.4 }); else scrollTo({ top: y, behavior: 'instant' }); }

document.addEventListener('click', (e) => {
  const j = e.target.closest('[data-jump]'); if (j) { measure(); return go(box[j.dataset.jump].top - (j.dataset.jump[0] === 't' ? 40 : 0)); }
  const c = e.target.closest('[data-open]'); if (c) return openItem(c.dataset.open);
  const ch = e.target.closest('[data-chan]'); if (ch) { $(`#acctChips [data-f="${CSS.escape(ch.dataset.chan)}"]`)?.click(); setTimeout(() => { measure(); go(box.tStats.top - 40); }, 60); }
});
// approving an app launches its card
document.addEventListener('click', (e) => { const b = e.target.closest('#alX [data-alact="approve"]'); if (!b || RM || b.closest('.al').querySelector('[data-pick].on')) return; const c = b.closest('.al'), r = c.getBoundingClientRect(), g = c.cloneNode(true); g.className = 'al launching'; g.style.cssText = `position:fixed;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;z-index:40;margin:0`; document.body.appendChild(g); world?.burst?.(); g.addEventListener('animationend', () => g.remove()); }, true);

let queued = 0; const later = () => { cancelAnimationFrame(queued); queued = requestAnimationFrame(measure); };
let started = false, starsKey = '';
window.Story = {
  update() {
    D = digest(); if (D.pts.length < 2) D.pts = [[Date.now() - DAY, 0], [Date.now(), D.now || 1]];
    el('mNum').textContent = fmt(D.now); el('h1').textContent = `${D.now.toLocaleString()} views`; el('lSub').innerHTML = `views across ${D.chans.length} channels`; el('lDay').textContent = D.day24 != null ? `+${fmt(D.day24)} in the last 24 hours` : `${D.posts} posts so far`;
    el('cBest').innerHTML = D.best ? `<b>+${fmt(D.best.g)}</b> in one day<span>Your best day yet, ${day(D.best.t, true)}</span>` : '';
    const mx = Math.max(...D.chans.map((c) => c.v), 1); world?.setPlanets(D.chans.map((c) => ({ color: c.a.color || '#8f7bff', size: .75 + 2.75 * Math.sqrt(c.v / mx), ring: c.hot })));
    buildHits(); buildDeck(); nameAt = -1;
    if (!started) { started = true; const z = location.hash.slice(1); document.body.classList.add('ready'); measure(); if (['queue', 'apps', 'ideas', 'line'].includes(z)) go(zoneTop(z === 'line' ? 'apps' : z), true); loadIdeas(); loadLine(); } else later();
  },
  queue: () => { if (S) buildDeck(); later(); }, ideas: () => { const k = idAll().map((i) => i.n + i.t).join(); if (k !== starsKey) { starsKey = k; buildStars(); } later(); }, line: () => { later(); const n = Object.values(AL?.items || {}).filter((x) => x.kind === 'digital'), r = n.filter((x) => x.status === 'review').length, l = n.filter((x) => x.status === 'approved').length; el('aBig').textContent = r || l; el('aSub').textContent = r ? `waiting for your OK, ${l} already live` : 'live on Etsy, nothing waiting'; },
  go: (v) => { measure(); go(zoneTop(v === 'line' ? 'apps' : v)); }, tools: (id) => { measure(); go(box[id].top - 40); },
};
try { world = createWorld(el('sky'), el('gl')); } catch (e) { console.error(e); dead = true; document.body.classList.add('nogl'); }
if (!RM) lenis = new Lenis({ lerp: .11, prevent: (n) => !!n.closest?.('.sheet, .alzoom') }); else document.body.classList.add('calm');
addEventListener('resize', later); new ResizeObserver(later).observe(document.querySelector('main')); document.fonts?.ready.then(later);
new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle('in', e.isIntersecting)), { threshold: .4 }).observe(el('timeBox'));
requestAnimationFrame(frame); if (typeof S !== 'undefined' && S) window.Story.update();
