// VideoDash: a normal page that moves. Nothing is pinned and native scrolling is never taken over.
// Uses the page's own globals (S, fmt, esc, openItem, ...) from index.html's inline script.
/* global S, $, $$, fmt, sgn, esc, sum, acct, plat, thOf, capOf, kindOf, cleanTitle, openItem, idAll, ago, AL, view:writable, loadLine, loadIdeas, loadNow, TOKEN */
import { Color } from 'three';
import { createWorld, planetArt, clamp, lerp, ss } from './world.js';

const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const el = (id) => document.getElementById(id);
const day = (t, long) => new Date(t).toLocaleDateString([], { month: long ? 'long' : 'short', day: 'numeric' });
const DAY = 864e5;
let W = innerWidth, H = innerHeight, CW = 1, CH = 1, SH = 1, SW = 1, world = null, D = null;
const phone = () => W < 760;
const MYQ = () => S.queue.filter((q) => ['videos'].includes(kindOf(q)));

// ---------- numbers ----------
function digest() {
  const hs = S.history, idsAll = S.accounts.map((a) => a.id), tot = (s) => idsAll.reduce((n, id) => n + (s.a[id]?.v || 0), 0);
  // gains only count accounts present in both snapshots, so adding a channel never looks like a viral day
  const gain = (a, b) => idsAll.reduce((n, id) => n + (a.a[id]?.v != null && b.a[id]?.v != null ? Math.max(0, b.a[id].v - a.a[id].v) : 0), 0);
  let pts = hs.map((s) => [s.t, tot(s)]).filter((p) => p[1] > 0); for (let i = 1; i < pts.length; i++) pts[i][1] = Math.max(pts[i][1], pts[i - 1][1]);
  const mine = S.stats.videos.filter((v) => idsAll.includes(v.account)), now = sum(mine, 'views'), wk = mine.filter((v) => Date.now() - v.posted < 7 * DAY).length; if (pts.length) pts.push([S.stats.at || Date.now(), Math.max(now, pts[pts.length - 1][1])]);
  const byDay = {}; for (const s of hs) byDay[new Date(s.t).toDateString()] = s; const ds = Object.values(byDay);
  let best = null; for (let i = 1; i < ds.length; i++) { const g = gain(ds[i - 1], ds[i]); if (ds[i].t - ds[i - 1].t < 1.6 * DAY && (!best || g > best.g)) best = { g, t: ds[i].t }; }
  const last = hs[hs.length - 1]; const y = snap24(); // same comparison point as the numbers table, so they always agree
  const flags = []; const cross = (v, label) => { const i = pts.findIndex((p) => p[1] >= v); if (i > 0) flags.push({ t: pts[i][0], v: pts[i][1], label, sub: day(pts[i][0]) }); };
  const step = now >= 2e6 ? 1e6 : now >= 2e5 ? 1e5 : 1e4; for (let v = step; v <= now && flags.length < 6; v += step) cross(v, fmt(v).replace('.0', ''));
  const chans = S.accounts.map((a) => { const vs = S.stats.videos.filter((v) => v.account === a.id), v = sum(vs, 'views'); return { a, v, n: vs.length, f: S.stats.accounts[a.id]?.followers, d: y?.a[a.id]?.v != null ? v - y.a[a.id].v : null }; }).sort((p, q) => q.v - p.v);
  const hot = [...chans].sort((p, q) => (q.d || 0) - (p.d || 0))[0]; if (hot?.d > 0) hot.hot = true;
  return { pts, now, best, day24: y ? now - tot(y) : null, flags, chans, fol: chans.reduce((n, c) => n + (c.f || 0), 0), posts: mine.length, wk,
    hits: [...mine].sort((p, q) => (q.views || 0) - (p.views || 0)).slice(0, 12), start: pts[0] };
}
const valAt = (t) => { const p = D.pts; let a = 0, b = p.length - 1; while (b - a > 1) { const m = (a + b) >> 1; p[m][0] <= t ? a = m : b = m; } const k = clamp((t - p[a][0]) / (p[b][0] - p[a][0] || 1)); return lerp(p[a][1], p[b][1], k); };

function fit(n, maxW, maxH) { n.style.fontSize = '100px'; const r = n.scrollWidth || 1, s = Math.min(maxW / r * 100, maxH / .78); n.style.fontSize = s + 'px'; }

// ---------- sky colors by place on the page ----------
const SK = [
  ['sHero', 0, '#3a1d78', '#ff5d73', '#ffc56b', .25, 0, 1], ['sGraph', 0, '#123bc9', '#2f8dff', '#ffb98a', 0, 0, 0], ['sGraph', 1, '#0b0a4a', '#3a22b0', '#9a4df0', .6, .15, 0],
  ['sCrew', .5, '#05031f', '#1a0d55', '#4d1d9a', 1, .5, 0], ['sHits', .5, '#0a0226', '#3b0a5a', '#a51f7f', 1, .5, 0], ['tStats', .2, '#08052a', '#140e4a', '#291c78', .7, .2, 0], ['tStats', .95, '#12052e', '#2a0b4d', '#5b1560', .7, .25, 0],
  ['sQueue', .3, '#33063f', '#a3155f', '#ff6a4b', .4, .25, 0], ['tQueue', .5, '#1c0530', '#4c0d4f', '#8a1f56', .5, .2, 0],
  ['sApps', .3, '#022532', '#057a76', '#2fae8a', .3, .3, 0], ['tApps', .8, '#04203c', '#0c4a72', '#1a7a86', .5, .25, 0], ['sIdeas', .3, '#02021a', '#0d1048', '#2a2399', 1, .2, 0], ['tIdeas', .6, '#04031f', '#120f4a', '#2f2391', 1, .25, 0],
  ['sLive', .3, '#03122e', '#0b2f63', '#14708a', .8, .2, 0], ['tLive', .7, '#04102c', '#0d2450', '#174f78', .8, .2, 0],
].map(([id, p, a, b, c, st, nb, sn]) => ({ id, p, c: [new Color(a), new Color(b), new Color(c)], st, nb, sn, y: 0 }));

const box = {};
function canvas(id) { const c = el(id), r = c.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2); c.width = r.width * d; c.height = r.height * d; c.getContext('2d').setTransform(d, 0, 0, d, 0, 0); return r; }
function measure() {
  W = document.documentElement.clientWidth; H = innerHeight;
  const n = el('mNum'); if (n.textContent) fit(n, W * (phone() ? .92 : .62), H * (phone() ? .2 : .36));
  for (const t of $$('.word')) fit(t, W * .7, H * (phone() ? .1 : .17));
  const c = canvas('mChart'); CW = c.width; CH = c.height; { const q = canvas('stars'); SH = q.height; SW = q.width; }
  for (const q of $$('.scene, .tools')) { const r = q.getBoundingClientRect(); box[q.id] = { top: r.top + scrollY, h: r.height }; } // read scrollY here: resizing the words above can move it
  for (const k of SK) { const b = box[k.id]; k.y = k.id === 'sHero' ? 0 : b.top - H * .5 + b.h * k.p; } SK.sort((a, b) => a.y - b.y);
  world?.size(); placeStars(); drawn = -1; $$('.row').forEach(arc);
  if (held && performance.now() < held.until) go(zoneTop(held.z), true);
}
const near = (id) => { const b = box[id]; return b && Y > b.top - H && Y < b.top + b.h; };
const seen = (id, a = .9, b = .25) => { if (RM) return 1; const q = box[id]; return q ? clamp((Y + H * a - q.top) / (H * (a - b))) : 0; }; // 0..1 as its top rises from a to b of the screen

// ---------- the graph ----------
let drawn = -1;
let tip = { x: 0, y: 0, a: 0 };
function drawClimb(p) { const W = CW, H = CH;
  const c = el('mChart'), x = c.getContext('2d'); x.clearRect(0, 0, CW, CH); const pts = D.pts, t0 = pts[0][0], t1 = pts[pts.length - 1][0];
  const k = clamp(p / .9), T = lerp(t0 + (t1 - t0) * .035, t1, k * k * (3 - 2 * k) * .35 + k * .65), v = valAt(T), fin = ss(.88, 1, p);
  const L = phone() ? 18 : W * .07, Rr = W * (phone() ? .74 : lerp(.7, .86, fin)), B = H - 34, Tp = H * (phone() ? .4 : .32), top = v * 1.0;
  const X = (t) => L + (Rr - L) * (t - t0) / (T - t0), Yy = (n) => B - (B - Tp) * n / top;
  // grid lines slide down as the scale grows, which is what makes it feel like climbing
  x.font = `600 ${phone() ? 11 : 13}px "Instrument Sans", sans-serif`; x.textAlign = 'right'; const step = [1e4, 25e3, 5e4, 1e5, 25e4, 5e5, 1e6, 25e5, 5e6, 1e7].find((s) => top * 1.4 / s < 6) || 5e7;
  for (let n = step; n < top * 1.45; n += step) { const y = Yy(n); if (y < 24) break; x.strokeStyle = 'rgba(255,255,255,.2)'; x.lineWidth = 1; x.beginPath(); x.moveTo(L, y); x.lineTo(W - L, y); x.stroke(); x.fillStyle = 'rgba(255,255,255,.75)'; x.fillText(fmt(n).replace('.0', ''), W - L, y - 6); }
  const path = [[t0, pts[0][1]]]; for (const q of pts) if (q[0] > t0 && q[0] < T) path.push(q); path.push([T, v]);
  const g = x.createLinearGradient(0, Tp, 0, B); g.addColorStop(0, 'rgba(255,196,92,.62)'); g.addColorStop(1, 'rgba(255,72,120,.04)');
  x.beginPath(); path.forEach(([t, n], i) => i ? x.lineTo(X(t), Yy(n)) : x.moveTo(X(t), Yy(n))); x.lineTo(X(T), B); x.lineTo(L, B); x.fillStyle = g; x.fill();
  const lg = x.createLinearGradient(L, 0, Rr, 0); lg.addColorStop(0, '#ff4f7b'); lg.addColorStop(.6, '#ff9d4d'); lg.addColorStop(1, '#fff0b8');
  x.beginPath(); path.forEach(([t, n], i) => i ? x.lineTo(X(t), Yy(n)) : x.moveTo(X(t), Yy(n))); x.strokeStyle = lg; x.lineWidth = phone() ? 5 : 8; x.lineJoin = x.lineCap = 'round'; x.stroke();
  // milestones planted on the line
  x.textAlign = 'center'; let lastX = -99;
  for (const f of D.flags) { if (f.t > T) break; const a = clamp((T - f.t) / (DAY * .7)), fx = X(f.t), fy = Yy(f.v); if (fy - (phone() ? 70 : 110) < H * (phone() ? .2 : .2) || fx - lastX < (phone() ? 44 : 78) || X(T) - fx < (phone() ? 74 : 120)) continue; lastX = fx; const up = (phone() ? 34 : 58) * a; x.globalAlpha = a; x.strokeStyle = '#fff'; x.lineWidth = 2; x.beginPath(); x.moveTo(fx, fy); x.lineTo(fx, fy - up); x.stroke(); x.fillStyle = '#fff'; x.beginPath(); x.arc(fx, fy, phone() ? 5 : 7, 0, 7); x.fill(); x.font = `850 ${phone() ? 17 : 28}px Anybody, sans-serif`; x.fillText(f.label, fx, fy - up - (phone() ? 18 : 24)); x.font = `600 ${phone() ? 11 : 13}px "Instrument Sans", sans-serif`; x.fillText(f.sub, fx, fy - up - 6); x.globalAlpha = 1; }
  const tb = T - (T - t0) * .07, dx = X(T) - X(tb), dy = Yy(v) - Yy(valAt(tb)); tip = { x: X(T), y: Yy(v), a: Math.atan2(dx, -dy) };
  el('cNum').textContent = Math.round(v).toLocaleString(); el('cDate').textContent = day(T, true);
  const b = D.best, hit = b && T >= b.t - DAY * .4; el('cBest').classList.toggle('on', !!hit);
}


// ---------- channels ----------
function buildCrew() {
  const mx = Math.max(...D.chans.map((c) => c.v), 1);
  el('crew').innerHTML = D.chans.map((c, i) => `<button class="chan${c.hot ? ' hot' : ''}" data-chan="${esc(c.a.id)}" style="--s:${(.42 + .58 * Math.sqrt(c.v / mx)).toFixed(3)};--i:${i}"><span class="orb"><i style="background-image:url(${planetArt(c.a.color || '#8f7bff', i + 2)})"></i></span><span class="cn">@${esc(c.a.handle)}${c.a.platform === 'youtube' ? ' <em>YouTube</em>' : ''}</span><span class="cv">${fmt(c.v)}</span><span class="cs">${c.d > 0 ? `<b>${sgn(c.d)}</b> in 24h` : 'no change in 24h'}, ${fmt(c.f)} followers</span></button>`).join('');
}

// ---------- rows you swipe: top videos and the queue ----------
function buildHits() {
  el('hits').innerHTML = D.hits.map((v, i) => `<a class="hit" href="${esc(v.url)}" target="_blank" rel="noopener">${v.thumb ? `<img src="${esc(v.thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}<span class="hr">${i + 1}</span><span class="hv">${fmt(v.views)}</span><span class="hc">${esc(cleanTitle(v.title)) || 'No caption'}<em>@${esc(acct(v.account).handle)}</em></span></a>`).join('');
}
let deckKey = '';
function buildDeck() {
  const L = MYQ().filter((q) => q.status === 'ready'), dr = MYQ().filter((q) => q.status === 'draft').length, show = [...L].sort((a, b) => (thOf(b) ? 1 : 0) - (thOf(a) ? 1 : 0) || (b.created || 0) - (a.created || 0)).slice(0, 18), key = L.length + dr + show.map((q) => q.id + (thOf(q) ? 1 : 0)).join();
  if (key === deckKey) return; deckKey = key; el('qBig').textContent = L.length; el('qSub').textContent = `ready to post${dr ? `, plus ${dr} draft${dr > 1 ? 's' : ''}` : ''}`;
  el('wheel').innerHTML = show.map((q) => `<button class="card" data-open="${q.id}" aria-label="${esc(capOf(q) || 'Open video')}">${thOf(q) ? `<img src="${thOf(q)}" alt="">` : ''}<span>${esc(capOf(q) || (q.description || '').split('\n')[0]) || 'Untitled'}</span></button>`).join('');
}
function arc(row) { // cards lean and dip toward the edges as you swipe
  if (RM) return; const c = row.scrollLeft + row.clientWidth / 2, fan = row.id === 'wheel'; for (const k of row.children) { const d = clamp((k.offsetLeft + k.offsetWidth / 2 - c) / (row.clientWidth / 2), -1.3, 1.3); k.style.transform = fan ? `translateY(${d * d * 46}px) rotate(${d * 9}deg)` : `perspective(900px) rotateY(${d * -20}deg) scale(${1 - Math.abs(d) * .07})`; }
}
$$('.row').forEach((r) => r.addEventListener('scroll', () => arc(r), { passive: true }));

// ---------- ideas constellation ----------
let ST_ = [], cats = [], pick = null;
function buildStars() {
  const L = idAll().filter((i) => i.status === 'done' && i.c), by = {}; L.forEach((i) => (by[i.c] ||= []).push(i)); cats = Object.entries(by).sort((a, b) => b[1].length - a[1].length).map(([c, l]) => ({ c, l: l.sort((a, b) => b.s - a.s) }));
  let seed = 9; const r = () => (seed = seed * 16807 % 2147483647) / 2147483647; ST_ = []; cats.forEach((g, k) => g.l.forEach((i, j) => ST_.push({ i, k, j, rx: r(), ry: r(), n: g.l.length, tw: r() * 6 })));
  el('iBig').textContent = L.length; el('iSub').textContent = `ideas saved, ${L.filter((i) => i.t === 1).length} worth using right now`; pick = null; placeStars();
}
function placeStars() { const H = SH, W = SW;
  const n = cats.length; if (!n) return; const per = phone() ? [2, 3, 3, 3, 3] : [3, 9], rows = []; let i = 0; for (const c of per) { if (i < n) rows.push(cats.slice(i, i + c).map((g, j) => ({ g, k: i + j, w: Math.sqrt(g.l.length) + (phone() ? 1.6 : 1.1) }))); i += c; }
  const y0 = H * (phone() ? .03 : .05), hh = H * (phone() ? .92 : .9), wt = rows.map((r) => Math.sqrt(r[0].g.l.length) + 1.2), all = wt.reduce((a, b) => a + b, 0); let y = y0;
  rows.forEach((r, ri) => { const ch = hh * wt[ri] / all, tw = r.reduce((a, c) => a + c.w, 0); let x = W * .04; for (const c of r) { const cw = W * .92 * c.w / tw; Object.assign(c.g, { cx: x + cw / 2, top: y + 14 }); for (const s of ST_) if (s.k === c.k) { const a = s.j * 2.39996, d = Math.sqrt((s.j + .3) / s.n); s.tx = x + cw / 2 + Math.cos(a) * d * Math.min(cw * .42, ch * 1.1); s.ty = y + 30 + (ch - 44) / 2 + Math.sin(a) * d * (ch - 48) / 2; } x += cw; } y += ch; });
}
const TC = { 1: '#ffe08a', 2: '#7df3d0', 3: '#bdb8ff', 4: '#8f88e0' };
function stars(p, t) { const H = SH, W = SW;
  const x = el('stars').getContext('2d'); x.clearRect(0, 0, W, H); const k = ss(.35, .95, p), prev = {};
  for (const s of ST_) { const e = ss(0, 1, clamp(k * 1.5 - s.rx * .5)); s.x = lerp(s.rx * W, s.tx, e); s.y = lerp(s.ry * H, s.ty, e); if (prev[s.k] && s.i.t <= 2) { x.globalAlpha = k * .5; x.strokeStyle = '#cfc8ff'; x.lineWidth = 1; x.beginPath(); x.moveTo(prev[s.k].x, prev[s.k].y); x.lineTo(s.x, s.y); x.stroke(); } prev[s.k] = s; }
  for (const s of ST_) { const r = { 1: 6, 2: 4.6, 3: 3.6, 4: 2.8 }[s.i.t] || 2.8, on = pick === s; x.fillStyle = TC[s.i.t] || '#fff'; if (s.i.t <= 2 || on) { x.globalAlpha = .2 + .1 * Math.sin(t * 2 + s.tw); x.beginPath(); x.arc(s.x, s.y, r * (on ? 5 : 2.7), 0, 7); x.fill(); } x.globalAlpha = 1; x.beginPath(); x.arc(s.x, s.y, on ? r * 1.7 : r, 0, 7); x.fill(); }
  x.globalAlpha = ss(.75, 1, p); x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = `700 ${phone() ? 13 : 17}px "Instrument Sans", sans-serif`; cats.forEach((g) => x.fillText(`${g.c} ${g.l.length}`, g.cx, g.top)); x.globalAlpha = 1;
  if (!pick && p > .9) choose(ST_.find((s) => s.i.t === 1));
}
function choose(s) { if (!s) return; pick = s; const i = s.i; el('iCard').innerHTML = `<b>${esc(i.n)}</b><p>${esc(i.y || i.w || '')}</p><div><span>${i.s}/10</span>${i.u?.[0] ? `<a href="${esc(i.u[0])}" target="_blank" rel="noopener">Open the video</a>` : ''}</div>`; el('iCard').classList.add('on'); }
el('stars').addEventListener('click', (e) => { let b = null, bd = 34; for (const s of ST_) { const d = Math.hypot(s.x - e.offsetX, s.y - e.offsetY); if (d < bd) { bd = d; b = s; } } if (b) choose(b); });

// ---------- the loop ----------
let Y = scrollY, vel = 0, lastY = Y, T0 = performance.now(), dead = false, slow = 0, lowered = false, born = 0;
const sky = [new Color(), new Color(), new Color()];
function frame(now) {
  requestAnimationFrame(frame); if (document.hidden) { T0 = now; return; }
  const raw = now - T0, dt = Math.min(.05, raw / 1000), t = now / 1000; T0 = now; if (!D) return; born ||= t;
  if (!lowered) { slow = lerp(slow, raw, .02); if (slow > 27 && t - born > 6) { lowered = true; world?.low(); } }
  Y = scrollY; vel = lerp(vel, clamp(Math.abs(Y - lastY) / Math.max(dt, .008) / 4000), .12); lastY = Y; const ph = phone();
  let a = SK[0], b = SK[SK.length - 1]; for (let i = 0; i < SK.length - 1; i++) if (Y >= SK[i].y && Y <= SK[i + 1].y) { a = SK[i]; b = SK[i + 1]; break; } if (Y < SK[0].y) b = a; const m = a === b ? 0 : clamp((Y - a.y) / (b.y - a.y || 1)); sky.forEach((c, i) => c.copy(a.c[i]).lerp(b.c[i], m));

  const g = seen('sGraph', .8, .08); if (near('sGraph') && g !== drawn) { drawn = g; drawClimb(g); }
  if (near('sIdeas')) stars(seen('sIdeas', .8, .15), t);

  // rocket: on its pad, then on the tip of the graph, then it keeps you company on the side
  const wu = 12.6 / H, up = clamp(Y / (H * .55)), px = ph ? .5 : .82, padY = ph ? 1.5 : 0, rh = H * (ph ? .24 : .46), floor = H / 2 + (4.74 - padY) / wu;
  let rk = { x: W * px, y: floor - rh * .47 - up * up * H * .75, h: rh, rz: 0, rx: 0, p: ss(0, .12, up), k: 14, shake: ss(0, .1, up) * (1 - up) };
  const cb = box.sGraph && el('mChart').getBoundingClientRect();
  if (g > .02 && cb.bottom > H * .2) { const h = H * (ph ? .11 : .16); rk = { x: cb.left + tip.x + Math.sin(tip.a) * h * .42, y: cb.top + tip.y - Math.cos(tip.a) * h * .42, h, rz: -tip.a, rx: 0, p: .5 + .5 * (1 - ss(.9, 1, g)), k: 15, shake: 0 }; }
  else if (Y > H) rk = { x: W - 56, y: H * .55 + Math.sin(t) * 14 - vel * H * .22, h: W > 1300 ? 112 : 0, rz: 0, rx: 0, p: .22 + vel, k: 4, shake: 0 };
  if (!dead) try { world.frame({ sky, stars: lerp(a.st, b.st, m), neb: lerp(a.nb, b.nb, m), sun: lerp(a.sn, b.sn, m), clouds: Y < box.sCrew.top - H * .55, depth: Y / H * .1, travel: Y * wu, padX: (px - .5) * W * wu, padY, arms: ss(0, .1, up), space: ss(H, H * 3, Y), pad: up > 0 && up < .6 ? 1 - up : 0, trail: rk.h ? rk.p * .8 : 0, vel, rocket: rk }, t, dt); } catch (e) { dead = true; console.error(e); document.body.classList.add('nogl'); }

  document.body.classList.toggle('scrolled', Y > 60);
  const mk = Y + H * .4, z = ['live', 'ideas', 'apps', 'queue', 'stats'].find((k) => mk >= zoneTop(k)) || 'stats', v = z === 'apps' ? 'line' : z;
  if (v !== view) { view = v; $$('#tabs button, #bnav button').forEach((b2) => b2.classList.toggle('on', b2.dataset.v === v)); history.replaceState(null, '', '#' + z); if (v === 'line' && TOKEN) loadLine(); if (v === 'live') loadNow(); }
}
const zoneTop = (z) => box[{ stats: 'sHero', queue: 'sQueue', apps: 'sApps', ideas: 'sIdeas', live: 'sLive' }[z]]?.top || 0;
// a jump holds its section in place while the lists above it are still loading, until you scroll yourself
let held = null;
const jump = (z) => { held = { z, until: performance.now() + 5000 }; go(zoneTop(z), true); };
for (const e of ['wheel', 'touchstart', 'keydown', 'pointerdown']) addEventListener(e, () => { held = null; }, { passive: true, capture: true });
const go = (y, now) => scrollTo({ top: y, behavior: now || RM || Math.abs(y - scrollY) > H * 4 ? 'instant' : 'smooth' });

document.addEventListener('click', (e) => {
  const n = e.target.closest('[data-row]'); if (n) { const r = el(n.dataset.row); return r.scrollBy({ left: +n.dataset.by * r.clientWidth * .7, behavior: RM ? 'instant' : 'smooth' }); }
  const c = e.target.closest('[data-open]'); if (c) return openItem(c.dataset.open);
  const ch = e.target.closest('[data-chan]'); if (ch) { $(`#acctChips [data-f="${CSS.escape(ch.dataset.chan)}"]`)?.click(); setTimeout(() => { measure(); go(box.tStats.top - 50); }, 60); }
});
// approving an app launches its card
document.addEventListener('click', (e) => { const b = e.target.closest('#alX [data-alact="approve"]'); if (!b || RM || b.closest('.al').querySelector('[data-pick].on')) return; const c = b.closest('.al'), r = c.getBoundingClientRect(), g = c.cloneNode(true); g.className = 'al launching'; g.style.cssText = `position:fixed;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;z-index:40;margin:0`; document.body.appendChild(g); world?.burst?.(); g.addEventListener('animationend', () => g.remove()); }, true);

let queued = 0; const later = () => { cancelAnimationFrame(queued); queued = requestAnimationFrame(measure); };
let started = false, starsKey = '';
window.Story = {
  update() {
    D = digest(); if (D.pts.length < 2) D.pts = [[Date.now() - DAY, 0], [Date.now(), D.now || 1]];
    el('mNum').textContent = fmt(D.now); el('h1').textContent = `${D.now.toLocaleString()} views`;
    const k = (v, l) => `<div><b>${v}</b><span>${l}</span></div>`; el('hero4').innerHTML = (D.day24 != null ? k('+' + fmt(D.day24), 'last 24 hours') : '') + k(fmt(D.fol), 'followers') + k(D.wk, 'posts this week') + k(MYQ().filter((q) => q.status === 'ready').length, 'ready to post');
    el('lSub').textContent = `total views on your ${D.chans.length} channels`;
    el('cBest').innerHTML = D.best ? `<b>+${fmt(D.best.g)}</b> best day, ${day(D.best.t)}` : '';
    buildCrew(); buildHits(); buildDeck();
    if (!started) { started = true; const z = location.hash.slice(1); document.body.classList.add('ready'); measure(); if (['queue', 'apps', 'ideas', 'line', 'live'].includes(z)) jump(z === 'line' ? 'apps' : z); loadIdeas(); loadLine(); } else later();
  },
  queue: () => { if (S) buildDeck(); later(); }, ideas: () => { const k = idAll().map((i) => i.n + i.t).join(); if (k !== starsKey) { starsKey = k; buildStars(); } later(); },
  line: () => { later(); const n = Object.values(AL?.items || {}).filter((x) => x.kind === 'digital'), r = n.filter((x) => x.status === 'review').length, l = n.filter((x) => x.status === 'approved').length; el('aBig').textContent = r || l; el('aSub').textContent = r ? `waiting for your OK, ${l} already live` : 'live on Etsy, nothing waiting'; },
  go: (v) => { measure(); jump(v === 'line' ? 'apps' : v); }, refit: () => later(), tools: (id) => { measure(); go(box[id].top - 50); },
};
try { world = createWorld(el('sky'), el('gl')); } catch (e) { console.error(e); dead = true; document.body.classList.add('nogl'); }
if (RM) document.body.classList.add('calm');
addEventListener('resize', later); new ResizeObserver(later).observe(document.querySelector('main')); document.fonts?.ready.then(later);
const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .2 }); ['timeBox', 'crew', 'hits', 'wheel'].forEach((i) => io.observe(el(i)));
requestAnimationFrame(frame); if (typeof S !== 'undefined' && S) window.Story.update();
