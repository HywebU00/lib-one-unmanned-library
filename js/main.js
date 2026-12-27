// 三個畫面：home 全館、device 看一台機器、path 走一件事；另有 roam 自己逛。
// 每次切換都從 enter() 進來，先把上一件事停乾淨，所以任何時候按都有效。
import { World, V } from './world.js';
import { Reader } from './reader.js';
import { Story, STOP } from './story.js';
import { free, nearest } from './nav.js';
import { DEVICES, ROUTES, READERS, STEP, byId, stop } from './data.js';
self.createImageBitmap = undefined;   // 讓貼圖一律走 <img>，各瀏覽器行為一致
const $ = i => document.getElementById(i), el = (t, p = {}, ...c) => { const e = Object.assign(document.createElement(t), p); e.append(...c); return e; };
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, S = $('stage'), num = id => id.slice(0, 2);
const CARRY = /^(02|09|09d|10)$/;   // 示範時手上要先有書的機器
let world, story, me, who = 0, mode = 'load', gen = 0, goal = null, tapGoal = null, near = null, auto = false, sitters = [], cast = {}, panelTop = 0;

// ---------------------------------------------------------------- 畫面文字與按鈕
const ui = {
  say(t) { $('say').textContent = t.replace(/。$/, ''); },
  where(t) { $('where').textContent = t; },
  // main 永遠在同一個位置：k 是 go（等你按）、busy（進行中）、off（現在不能按）
  acts(main, ...rest) { const [t, f, k = 'go'] = main; $('acts').replaceChildren(el('button', { type: 'button', className: 'btn main ' + k, textContent: t, onclick: f, disabled: k === 'off' }), ...rest.filter(Boolean).map(([t, f, on]) => { const b = el('button', { type: 'button', className: 'btn', textContent: t, onclick: f }); if (on != null) b.setAttribute('aria-pressed', on); return b; })); },
  steps(r, i) { $('track').replaceChildren(...r.stops.map((s, n) => { const b = el('button', { type: 'button', textContent: r.step?.[s] || STEP[s], onclick: () => walk(r, n, true) }), li = el('li', { className: n < i ? 'done' : n === i ? 'now' : '' }, b); if (n === i) b.setAttribute('aria-current', 'step'); return li; })); },
};
function pad(now) {
  if (!world) return; const p = $('panel').getBoundingClientRect(), side = innerWidth >= 760 || innerHeight < 520; panelTop = side ? innerHeight : p.top;
  world.setPad(side ? { l: p.right * (innerWidth > 1100 ? .62 : .85), r: $('drawer').hidden || innerWidth < 1000 ? 0 : 430, t: 70, b: 0 } : { l: 0, r: 0, t: 62, b: innerHeight - p.top }); if (now) { world.pad = { ...world.padTo }; world.applyPad(); }
}
function enter(m) {
  gen++; story.begin(); story.tidy(); world.reset(); mode = m; goal = tapGoal = near = null; auto = m === 'path' && auto; keys.clear(); drawer(false);
  for (const g of [world.gate, world.passA, world.passB]) g.k = 0; world.sk = 0; me.halt(); me.hold(null); me.tab = me.seated = me.borrowed = false; me.play('idle', .2);
  document.body.dataset.mode = m; $('map').setAttribute('aria-pressed', m === 'home'); if (m !== 'path') $('track').replaceChildren(); return gen;
}
const guard = f => (...a) => f(...a).catch(e => { if (e !== STOP) console.error(e); });
const fly = (v, s) => world.shot(v, calm ? 0 : s);

// ---------------------------------------------------------------- 全館
function home(sec = 1.3) {
  enter('home'); me.place(1.78, -1.6, .2, 1); pad(); fly(world.overview(), sec);
}
function pickWho(i) {
  if (i === who) return; const g = ++gen, b = $('who').children; [...b].forEach((x, n) => { x.setAttribute('aria-pressed', n === i); x.classList.toggle('wait', n === i); });
  reader(i).then(r => { b[i].classList.remove('wait'); if (g !== gen && mode !== 'home') return; if (b[i].getAttribute('aria-pressed') !== 'true') return; who = i; const o = me; me = r; story.r = r; r.show(true); r.place(o.x, o.y, Math.sin(o.a), -Math.cos(o.a)); r.play('idle', 0); if (o !== r) o.show(false); seat(); }).catch(e => { console.error(e); b[i].classList.remove('wait'); });
}
const reader = i => cast[i] ??= world.load(READERS[i].file).then(g => { const r = new Reader(world, g, READERS[i]); r.show(false); return r; }).catch(e => { delete cast[i]; throw e; });
// 閱讀區坐著的兩位用輕量模型
async function seat() {
  const want = [0, 1, 2].filter(i => i !== who); for (const i of want) sitters[i] ??= world.load(READERS[i].sit).then(g => { const r = new Reader(world, g, READERS[i]); r.show(false); return r; });
  const L = await Promise.all(sitters.map(p => p || null)); L.forEach((r, i) => { if (!r) return; const k = want.indexOf(i); r.on = k >= 0 && i !== who; if (r.on) { r.place(10.6 + k * .86, 6.5, 0, 1); r.play('sit', 0); r.act.sit.time = k * 2.3; r.update(.01); } r.show(r.on); }); seat.list = L.filter(Boolean);
}

// ---------------------------------------------------------------- 看一台機器
const order = DEVICES.map(d => d.id).sort();
const device = guard(async id => {
  enter('device'); const d = byId[id], n = order.length, i = order.indexOf(id), side = [['上一台', () => device(order[(i + n - 1) % n])], ['下一台', () => device(order[(i + 1) % n])]];
  const ready = () => { me.place(...d.at); me.play('idle', .2); me.hold(CARRY.test(id) ? story.book(2) : null); };
  const demo = guard(async () => { story.begin(); story.tidy(); world.reset(); me.seated = me.tab = me.borrowed = false; ready(); goal = tapGoal = null; fly(world.from(d.cam), .7); ui.acts(['停止', () => device(id), 'busy'], ...side); await story.use(id); await story.wait(.4); ui.acts(['重新示範', demo], ...side); goal = id; tapGoal = demo; });
  ready(); goal = id; tapGoal = demo; ui.where(d.name); ui.say(d.tag); ui.acts([d.go, demo], ...side); pad(); fly(world.from(d.cam), 1.3);
});

// ---------------------------------------------------------------- 走一件事
// 直接跳到第 n 步時，把前面幾步的結果先擺好（手上有沒有書、借了沒）
function prepare(r, n) {
  let has = r.stops[0] === '02' ? 1 : 0; for (const s of r.stops.slice(0, n)) { if (s === '02') has = 0; if (s === '01' || s === 'shelf') has = 2; if (s === 'shelf') world.pick.visible = false; if (s === '08') has = 3; if (/^09/.test(s)) me.borrowed = true; }
  me.tab = has === 3; me.hold(has === 3 ? world.tablet() : has ? story.book(has) : null);
  if (!n) return me.place(r.from[0], r.from[1], .4, 1); const [x, y, dx, dy] = stop(r.stops[n]).at, k = [1.3, .9, .5, 0].find(k => free(x - dx * k, y - dy * k)) ?? 0; me.place(x - dx * k, y - dy * k, dx, dy);
}
const walk = guard(async (r, n = 0, keep) => {
  if (!keep) auto = false; const a = auto; enter('path'); auto = a; prepare(r, n); const last = r.stops.length; let first = true, kind = '09';
  for (let i = n; i < last; i++) {
    let id = r.stops[i]; if (id === '09') id = kind; const d = stop(id); let state = 'walk';
    const toggle = () => ['自動播放', () => { auto = !auto; draw(); if (auto && state === 'wait') press(); }, auto];
    const other = () => /^09/.test(id) && state === 'wait' && !auto && [id === '09' ? '改用桌上型' : '改用直立式', () => { kind = id === '09' ? '09d' : '09'; swap(); }];
    let press = () => { }, swap = () => { };
    const draw = () => ui.acts(state === 'wait' ? [d.go, () => press()] : i < last - 1 ? ['略過', () => walk(r, i + 1, true), 'busy'] : ['略過', () => finish(r), 'busy'], other(), toggle());
    ui.steps(r, i); ui.where(d.name); ui.say(SAY[id] || d.tag); draw(); goal = id; if (first) pad();
    if (first && n) { fly(world.from(d.cam0 || d.cam), 1.2); await story.walk(d.at[0], d.at[1]); me.face(d.at[2], d.at[3]); await story.wait(.3); } else { if (first) world.shot(world.from([d.cam[0] - 1, d.cam[1] - 1.5, 5, me.x, me.y, .8]), calm ? 0 : 1); await story.arrive(id); } first = false;
    if (auto) await story.wait(.5); else { state = 'wait'; let changed = false; await story.hang(ok => { press = ok; swap = () => { changed = true; ok(); }; tapGoal = () => press(); draw(); }); if (changed) { tapGoal = null; i--; continue; } }
    tapGoal = goal = null; state = 'use'; draw(); await story.use(id);
  }
  finish(r);
});
const SAY = { shelf: '圖書位於第二排書架。', room: '前往已預約的討論室。', desk: '前往閱讀區使用平板。' };
function finish(r) {
  const seated = me.seated, x = me.x, y = me.y; story.begin(); mode = 'end'; goal = tapGoal = null; auto = false; ui.steps(r, r.stops.length); ui.where(r.name); ui.say(r.end); ui.acts(['其他服務流程', () => home()], ['重新體驗', () => walk(r)]); if (!seated) me.halt(); fly(world.overview(), 2);
}

// ---------------------------------------------------------------- 自己逛
const keys = new Set(); let keyed = false;
function roam() { enter('roam'); me.place(1.78, -1.6, 0, 1); pad(); roamText(); world.chase(me, 7.6, .72); world.follow.az = null; fly({ t: V(me.x, me.y, .8), az: -1.9, el: .72, d: 7.6 * world.zoom() }, 1.1); roam.follow = 1.1; }
function roamText() { near = null; ui.where('自由參觀'); ui.say('點選地面移動，或點選設備名稱前往。'); ui.acts(['靠近設備即可操作', null, 'off']); }
const operate = guard(async id => {
  const d = byId[id]; mode = 'use'; near = tapGoal = null; story.begin(); me.halt(); ui.acts(['停止', () => back(), 'busy']); if (CARRY.test(id) && !me.prop) me.hold(story.book(2));
  await story.arrive(id); await story.use(id); await story.wait(.6); back();
});
function back() { story.begin(); world.reset(); mode = 'roam'; me.halt(); if (!me.act[me.name].isRunning() || me.name !== 'idle') me.play('idle', .2); world.chase(me, 7.6, .72); roamText(); }
function roamTick(dt) {
  if (roam.follow > 0 && (roam.follow -= dt) <= 0 || !world.follow && !world.to) world.chase(me, 7.6, .72);
  if (keys.size) { const a = world.v.az + world.off[0]; let f = 0, s = 0; if (keys.has('ArrowUp') || keys.has('w')) f++; if (keys.has('ArrowDown') || keys.has('s')) f--; if (keys.has('ArrowLeft') || keys.has('a')) s--; if (keys.has('ArrowRight') || keys.has('d')) s++; if (f || s) { me.path = null; const dx = -Math.cos(a) * f - Math.sin(a) * s, dy = -Math.sin(a) * f + Math.cos(a) * s, n = Math.hypot(dx, dy), v = 1.9 * dt, x = me.x + dx / n * v, y = me.y + dy / n * v; me.ta = Math.atan2(dx, -dy); if (free(x, y)) { me.x = x; me.y = y; } else if (free(x, me.y)) me.x = x; else if (free(me.x, y)) me.y = y; me.act.walk.timeScale = 1.6; me.play('walk', .2); keyed = true; } }
  else if (keyed) { keyed = false; if (!me.path) me.play('idle', .2); }
  for (const [g, x, y] of [[world.gate, 1.78, .5], [world.passA, 10.56, 2.6], [world.passB, 10.56, .55]]) { const on = Math.hypot(me.x - x, me.y - y) < 1.15 ? 1 : 0; g.k = (g.k || 0) + (on - (g.k || 0)) * (1 - Math.exp(-dt * 8)); world.swing(g, g.k); }
  { const on = Math.hypot(me.x - 1.64, me.y - 4.95) < 1.1 ? 1 : 0; world.sk = (world.sk || 0) + (on - (world.sk || 0)) * (1 - Math.exp(-dt * 6)); world.slide.position.copy(V(1.13 - world.sk * 1.02, 4.92)); }
  let b = null, bd = .95; for (const d of DEVICES) { const q = Math.hypot(me.x - d.at[0], me.y - d.at[1]); if (q < bd) { bd = q; b = d.id; } }
  if (b !== near) { if (b) { near = b; const d = byId[b]; ui.where(d.name); ui.say(d.tag); tapGoal = () => operate(b); ui.acts([d.go, tapGoal]); } else { tapGoal = null; roamText(); } }
}

// ---------------------------------------------------------------- 設備清單
function drawer(on = $('drawer').hidden) { $('drawer').hidden = !on; $('list').setAttribute('aria-expanded', on); if (on) { $('drawer').scrollTop = 0; } if (innerWidth >= 1000) pad(); }

// ---------------------------------------------------------------- 編號標
const pins = {};
function buildPins() {
  for (const d of DEVICES) { const b = pins[d.id] = el('button', { type: 'button', textContent: d.label || d.name, onclick: () => tapPin(d.id) }); b.line = el('i'); b.hidden = b.line.hidden = true; $('lines').append(b.line); $('labels').append(b); }
}
function tapPin(id) { if (mode === 'roam') { roam.follow = 0; if (near === id && tapGoal) tapGoal(); else me.go(byId[id].at[0], byId[id].at[1], () => me.face(byId[id].at[2], byId[id].at[3])); } else if (tapGoal && id === goal) tapGoal(); else device(id); }
const SIDE = { '10': 'r', '09d': 'r', '09': 'r', '07': 'r', '11': 'r', '03': 'r', '04': 'r', '05': 'l', '06': 'l', '01': 'd', '02': 'd' };   // 直式手機看全館時，名稱讓到哪一邊才不擋模型
// 名稱從機器上方長出來，互相擠到就讓開，用細線連回機器
function layout() {
  const all = mode === 'home' || mode === 'end' || mode === 'roam', P = [], bare = $('drawer').hidden || innerWidth >= 760, side = panelTop >= innerHeight, L = 8, R = innerWidth - 8, T = 68, B = panelTop - 8, tall = !side && (mode === 'home' || mode === 'end'), box = side && $('panel').getBoundingClientRect();
  for (const d of DEVICES) {
    const b = pins[d.id]; let on = (all || d.id === goal && tapGoal) && bare, x, y, z; if (on) { [x, y, z] = world.project(...d.top); on = z < 1 && x > 10 && y > 72 && x < innerWidth - 10 && y < B; }
    if (b.hidden === !!on) { b.hidden = b.line.hidden = !on; b.fresh = true; } if (!on) continue; const c = tapGoal && (d.id === goal || d.id === near) ? 'tap' : ''; if (b.className !== c) { b.className = b.line.className = c; b.w = 0; } if (!b.w) { b.w = b.offsetWidth; b.h = b.offsetHeight; } const w = b.w / 2 + 2, h = b.h / 2 + 2, s = tall && SIDE[d.id], tx = s === 'r' ? R - w - x : s === 'l' ? L + w - x : s === 'd' ? (d.id === '01' ? -34 : 14) : 0, ty = s === 'd' ? (d.id === '01' ? 76 : 96) : s ? -4 : -26; if (b.fresh) { b.ox = tx; b.oy = ty; } P.push({ b, x, y, w, h, tx, ty });
  }
  const fresh = P.some(p => p.b.fresh); for (const p of P) p.b.fresh = false;
  for (let k = fresh ? 160 : 6; k--;) {
    for (const { b, x, y, w, h, tx, ty } of P) { b.ox += (tx - b.ox) * .05; b.oy += (ty - b.oy) * .05; b.ox = Math.max(L + w - x, Math.min(R - w - x, b.ox)); b.oy = Math.max(T + h - y, Math.min(B - h - y, b.oy)); if (box && y + b.oy + h > box.top - 6 && x + b.ox - w < box.right + 6) b.ox = box.right + 6 + w - x; }
    for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
      const p = P[i], q = P[j], dx = q.x + q.b.ox - p.x - p.b.ox, dy = q.y + q.b.oy - p.y - p.b.oy, ax = p.w + q.w - Math.abs(dx), ay = p.h + q.h - Math.abs(dy); if (ax <= 0 || ay <= 0) continue;
      if (ay < ax * 1.6) { const s = (dy || q.y - p.y || 1) > 0 ? ay / 2 : -ay / 2; p.b.oy -= s; q.b.oy += s; } else { const s = dx > 0 ? ax / 2 : -ax / 2; p.b.ox -= s; q.b.ox += s; }
    }
  }
  for (const { b, x, y, w, h } of P) {
    const X = x + b.ox, Y = y + b.oy, ex = Math.max(X - w + 10, Math.min(X + w - 10, x)), ey = Math.max(Y - h + 3, Math.min(Y + h - 3, y)), dx = ex - x, dy = ey - y, n = Math.hypot(dx, dy);
    b.style.transform = `translate(${Math.round(X - b.w / 2)}px,${Math.round(Y - b.h / 2)}px)`; b.line.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${Math.atan2(dy, dx).toFixed(3)}rad)`; b.line.style.setProperty('--n', n.toFixed(1) + 'px');
  }
}

// ---------------------------------------------------------------- 手勢與鍵盤
const ptr = new Map(); let moved = 0, pinch = 0;
S.addEventListener('pointerdown', e => { S.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); if (ptr.size === 1) moved = 0; if (ptr.size === 2) { const [a, b] = [...ptr.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); moved = 99; } });
S.addEventListener('pointermove', e => { const p = ptr.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; ptr.set(e.pointerId, [e.clientX, e.clientY]); if (ptr.size === 2) { const [a, b] = [...ptr.values()], q = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) world.wheel(pinch / q); pinch = q; return; } moved += Math.abs(dx) + Math.abs(dy); if (moved > 8) world.drag(dx, dy); });
const up = e => {
  if (!ptr.delete(e.pointerId) || e.type !== 'pointerup' || moved > 8) return; if (!$('drawer').hidden) return drawer(false); const x = e.clientX, y = e.clientY;
  if (tapGoal && mode !== 'roam' && goal) { const c = stop(goal).cam, [a, b] = world.project(c[3], c[4], c[5]); if (Math.hypot(a - x, b - y) < Math.min(170, innerWidth * .32)) return tapGoal(); }   // 直接點機器也算
  if (mode === 'home' || mode === 'end') { let hit = null, hd = 46; for (const d of DEVICES) { for (const z of [d.top[2], d.top[2] * .5]) { const [a, b, q] = world.project(d.top[0], d.top[1], z), h = Math.hypot(a - x, b - y); if (q < 1 && h < hd) { hd = h; hit = d.id; } } } if (hit) device(hit); return; }
  if (mode === 'roam') { const f = world.floor(x, y), n = f && nearest(...f); if (n) { me.go(...n); ring(n); } }
};
S.addEventListener('pointerup', up); S.addEventListener('pointercancel', up);
S.addEventListener('wheel', e => { e.preventDefault(); world.wheel(Math.exp(e.deltaY * .001)); }, { passive: false });
let mark; function ring([x, y]) { mark ??= world.ring(); mark.position.copy(V(x, y, .02)); mark.material.opacity = .9; mark.scale.setScalar(1); mark.visible = true; }
addEventListener('keydown', e => { const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; if (k === 'Escape') $('drawer').hidden ? mode !== 'home' && mode !== 'load' && home() : drawer(false); if (mode === 'roam' && /^(Arrow|[wasd]$)/.test(k)) { keys.add(k); e.preventDefault(); } });
addEventListener('keyup', e => keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key)); addEventListener('blur', () => keys.clear());

// ---------------------------------------------------------------- 開始
function build() {
  $('who').append(...READERS.map((r, i) => { const b = el('button', { type: 'button', title: r.name, onclick: () => pickWho(i) }, el('img', { src: r.img, alt: '' })); b.setAttribute('aria-label', '選擇角色：' + r.name); b.setAttribute('aria-pressed', i === who); return b; }));
  $('routes').append(...ROUTES.map(r => el('button', { type: 'button', onclick: () => walk(r) }, el('b', { textContent: r.name }), el('small', { textContent: r.note }))), el('button', { type: 'button', onclick: roam }, el('b', { textContent: '自由參觀' }), el('small', { textContent: '自行走動與操作' })));
  $('groups').append(...order.map(i => el('button', { type: 'button', onclick: () => device(i) }, el('img', { src: `assets/d-${i}.webp`, alt: '', loading: 'lazy' }), el('span', {}, el('b', {}, el('i', { textContent: num(i) }), byId[i].name), el('small', { textContent: byId[i].tag })))));
  $('map').onclick = $('home').onclick = $('quit').onclick = () => home(); $('list').onclick = () => drawer(); $('drawerx').onclick = () => drawer(false); buildPins();
  $('night').onclick = () => { const n = world.night = !world.night; $('night').setAttribute('aria-pressed', n); document.body.classList.toggle('night', n); };
}
let last = 0;
function frame(t) { requestAnimationFrame(frame); const raw = (t - last) / 1000 || 0; last = t; if (document.hidden) return; world.pace(raw); step(Math.min(.1, raw)); world.draw(); }
function step(dt) {
  story.tick(dt); me.update(dt); for (const r of seat.list || []) if (r.on) { const v = world.onScreen(r.x, r.y); r.show(v); if (v) r.update(dt); }
  if (mode === 'roam') roamTick(dt); if (mark?.visible) { mark.scale.addScalar(dt * 1.2); mark.material.opacity -= dt * 1.6; if (mark.material.opacity <= 0) mark.visible = false; }
  world.update(dt); layout();
}
async function boot() {
  try { world = new World(S); } catch (e) { $('pct').textContent = '此裝置不支援 3D 顯示，請改用其他瀏覽器。'; return; }
  story = new Story(world, ui); const got = [0, 0], tell = () => { const k = Math.min(.96, got[0] * .7 + got[1] * .26); $('pct').textContent = `載入場景 ${Math.round(k * 100)}%`; $('bar').style.width = k * 100 + '%'; };
  const [a, b] = await Promise.all([world.load('assets/3d/library.json', n => { got[0] = n; tell(); }), world.load(READERS[0].file, n => { got[1] = n; tell(); })]);
  world.build(a); world.pick = story.book(2); world.pick.position.copy(V(6.50, 5.80, 1.325)); world.pick.rotation.set(0, -Math.PI / 2, 0); world.pick.scale.setScalar(1); world.scene.add(world.pick); world.books[2].visible = false; me = new Reader(world, b, READERS[0]); cast[0] = Promise.resolve(me); story.r = me; build(); world.size(); enter('home'); pad(true); home(0); step(.01); await world.warm(); world.draw();
  $('load').classList.add('done'); setTimeout(() => $('load').remove(), 700); let rw = innerWidth; addEventListener('resize', () => { world.size(); pad(true); if (mode === 'home' || mode === 'end') world.shot(world.overview(), 0); rw = innerWidth; });
  self.__app = { world, story, step, ui, home, device, walk, roam, operate, pickWho, ROUTES, READERS, get me() { return me; }, get mode() { return mode; }, get tap() { return tapGoal; } };
  if (!self.__manual) requestAnimationFrame(frame); setTimeout(() => seat().then(() => world.warm()).then(() => world.warmNight()).catch(e => console.warn(e)), 600);
}
boot().catch(e => { console.error(e); $('pct').textContent = '載入失敗，請重新整理頁面。'; });
