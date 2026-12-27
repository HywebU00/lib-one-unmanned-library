// 場景、光線、鏡頭、可動零件、機器畫面
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { MeshoptDecoder } from '../vendor/MeshoptDecoder.js';
import { RoomEnvironment } from '../vendor/RoomEnvironment.js';
export const V = (x, y, z = 0) => new THREE.Vector3(x, z, -y);
const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;

export class World {
  constructor(canvas) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.pr = Math.min(devicePixelRatio || 1, 2); r.setPixelRatio(this.pr); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.shadowMap.autoUpdate = false;
    r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = .92;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(30, 1, .1, 120);
    const pm = new THREE.PMREMGenerator(r); this.scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; this.scene.environmentIntensity = .5;
    this.day = new THREE.Color('#E4E3D7'); this.dark = new THREE.Color('#0c1a16'); this.scene.background = this.day.clone();
    this.hemi = new THREE.HemisphereLight('#ffffff', '#cbb999', 1.0); this.scene.add(this.hemi);
    const s = this.sun = new THREE.DirectionalLight('#fff1dc', 2.7); s.position.copy(V(-2, -7, 14)); s.target.position.copy(V(5.6, 3, 0)); s.castShadow = true;
    s.shadow.mapSize.set(2048, 2048); Object.assign(s.shadow.camera, { left: -11, right: 11, top: 9, bottom: -9, near: 1, far: 34 }); s.shadow.bias = -.0004; s.shadow.normalBias = .025; s.shadow.radius = 5;
    this.scene.add(s, s.target);
    this.lamps = [[1.6, 6.4, 2.6], [6, 3.4, 3], [10.8, 5.6, 2.8], [-1.4, 3.8, 2.3]].map(p => { const l = new THREE.PointLight('#ffdcae', 0, 9, 1.6); l.position.copy(V(...p)); l.visible = false; this.scene.add(l); return l; });
    const g = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), new THREE.ShadowMaterial({ opacity: .16 })); g.rotation.x = -Math.PI / 2; g.position.y = -.165; g.receiveShadow = true; this.scene.add(g);
    this.v = { t: new THREE.Vector3(6, 0, -3), az: 0, el: .8, d: 20 }; this.to = null; this.off = [0, 0]; this.pad = { l: 0, r: 0, t: 0, b: 0 };
    this.nightK = 0; this.screens = {}; this.loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder); this.perf = { s: 0 };
  }
  // 模型存成幾個 JSON（說明＋分段資料），貼圖內嵌在說明裡；在這裡組回 GLB 再交給 GLTFLoader
  async load(url, onp) {
    const get = async (u, step) => { const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); const j = await r.json(); step && step(); return j; };
    const m = await get(url); let n = 0; const bin = new Uint8Array(Math.ceil(m.bytes / 4) * 4), size = 1.5e6;
    await Promise.all(m.parts.map(async (p, i) => { const s = atob((await get('assets/' + p)).data), o = i * size; for (let k = 0; k < s.length; k++) bin[o + k] = s.charCodeAt(k); onp && onp(++n / m.parts.length); }));
    let js = new TextEncoder().encode(JSON.stringify(m.gltf)); const pad = (4 - js.length % 4) % 4, buf = new ArrayBuffer(28 + js.length + pad + bin.length), v = new DataView(buf), b = new Uint8Array(buf);
    v.setUint32(0, 0x46546C67, true); v.setUint32(4, 2, true); v.setUint32(8, buf.byteLength, true); v.setUint32(12, js.length + pad, true); v.setUint32(16, 0x4E4F534A, true); b.set(js, 20); b.fill(32, 20 + js.length, 20 + js.length + pad);
    const o = 20 + js.length + pad; v.setUint32(o, bin.length, true); v.setUint32(o + 4, 0x004E4942, true); b.set(bin, o + 8); return this.loader.parseAsync(buf, 'assets/');
  }
  build(gltf) {
    const root = this.root = gltf.scene, N = this.N = {}; this.scene.add(root);
    root.traverse(o => {
      N[o.userData.name || o.name] = o;
      if (!o.isMesh) return; const m = o.material, clearish = m.transparent || m.transmission > 0;
      o.receiveShadow = !clearish; o.castShadow = !clearish; m.aoMapIntensity = 1; if (clearish) { m.depthWrite = false; }
    });
    root.updateMatrixWorld(true);
    const S = { '01': '01 智慧預約取書櫃 螢幕', '02': '02 RFID獨立式自助還書機 螢幕', '03': '03 智慧辦證 螢幕', '06': '06 空間座位預約機 螢幕', '07': '07 行動圖書館 螢幕', '08': '08 多功能設備充電櫃 螢幕', '09': '09 自助借書機（直立式） 螢幕', '09d': '09 自助借書機（桌上型） 螢幕', '10': '10 智慧借閱通關系統 螢幕', '11': '11 館藏查詢機 螢幕' };
    const A = { '01': .336 / .545, '02': .574 / .323, '03': .5625, '06': 1.74, '08': 1.78, '09': 1.78, '09d': 1.74, '10': .6, '11': 1.74 };
    for (const [k, n] of Object.entries(S)) { const o = this.find(n); if (o) this.screens[k] = { o, idle: o.material, ar: A[k] || 1.7 }; else console.warn('no screen', n); }
    const piv = (names, x, y) => { const g = new THREE.Group(); g.position.copy(V(x, y)); this.scene.add(g); g.updateMatrixWorld(true); for (const n of [].concat(names)) { const o = this.find(n); o ? g.attach(o) : console.warn('no node', n); } return g; };
    this.gate = [piv('04 智慧閘門 左門片', 1.30, .515), piv('04 智慧閘門 右門片', 2.26, .515)];
    this.passA = [piv('10 智慧借閱通關系統 A門 右片', 10.04, 2.585), piv('10 智慧借閱通關系統 A門 左片', 11.08, 2.585)];
    this.passB = [piv('10 智慧借閱通關系統 B門 右片', 10.04, .545), piv('10 智慧借閱通關系統 B門 左片', 11.08, .545)];
    this.slide = piv('討論室橫拉門', 1.13, 4.92);
    this.cell = piv(['08 多功能設備充電櫃 格門 1', '08 多功能設備充電櫃 格門 1 窗'], 13.18, 5.36);
    this.flap = new THREE.Group(); this.flap.position.copy(V(-.895, 2.08, .945)); this.scene.add(this.flap); this.flap.updateMatrixWorld(true); this.flap.attach(this.find('02 RFID獨立式自助還書機 投書口擋板'));
    this.books = {}; for (const i of [1, 2, 3]) { const o = this.find('可取用的書 ' + i); this.books[i] = o; }
    this.plate = this.find('借書平台上的書'); this.locker(); this.tabletIn = this.tablet(); this.tabletIn.position.copy(V(13.22, 5.30, .84)); this.tabletIn.rotation.set(0, Math.PI / 2, 0); this.scene.add(this.tabletIn); this.tabletIn.visible = false;
    this.r.shadowMap.needsUpdate = true;
    for (const k in this.screens) this.screen(k, ' ', '', 'dots'); for (const k in this.screens) this.screen(k);
  }
  // 先把貼圖送進顯示卡、先編好著色器，操作途中才不會頓
  async warm() {
    const seen = new Set(); this.scene.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) for (const k in m) { const t = m[k]; if (t && t.isTexture && t.image && !seen.has(t)) { seen.add(t); this.r.initTexture(t); } } }); for (const s of Object.values(this.screens)) if (s.tex) this.r.initTexture(s.tex);
    await this.r.compileAsync(this.scene, this.cam).catch(() => { });
  }
  async warmNight() { for (const l of this.lamps) l.visible = true; const p = this.r.compileAsync(this.scene, this.cam); for (const l of this.lamps) l.visible = this.nightK > 0; await p.catch(() => { }); }
  // 跟不上就降一點解析度，跟得上再升回來
  pace(dt) {
    const p = this.perf, max = Math.min(devicePixelRatio || 1, 2); if (dt > .6 || p.lock) return; (p.a ??= []).push(dt); p.s += dt; if (p.a.length < 45 && (p.s < 1.2 || p.a.length < 6)) return; const ms = p.a.sort((a, b) => a - b)[p.a.length >> 1] * 1000; p.a = []; p.s = 0; let q = this.pr;
    if (p.from && ms > p.ms * .88) { q = p.from; p.lock = true; }   // 降了也沒比較快，代表是手機限制更新率（例如低耗電模式），畫質還回去
    else if (ms > 23 && q > 1.25) { p.from = q; p.ms = ms; q = Math.max(1.25, q * .82); } else p.from = 0;
    if (q !== this.pr) { this.pr = q; this.r.setPixelRatio(q); this.r.setSize(this.w, this.h, false); }
  }
  find(n) { const k = n.replace(/\s/g, ''); return this.N[n] || Object.entries(this.N).find(([a]) => a.replace(/[\s_]/g, '') === k.replace(/_/g, ''))?.[1]; }
  tablet() { const g = new THREE.Group(), b = new THREE.Mesh(new THREE.BoxGeometry(.17, .235, .009), new THREE.MeshStandardMaterial({ color: '#23282a', roughness: .4 })), f = new THREE.Mesh(new THREE.PlaneGeometry(.152, .212), new THREE.MeshBasicMaterial({ color: '#e9f4ec' })), h = new THREE.Mesh(new THREE.PlaneGeometry(.152, .05), new THREE.MeshBasicMaterial({ color: '#0B5D3B' })); f.position.z = .0052; h.position.set(0, .08, .0056); g.add(b, f, h); return g; }
  locker() {   // 取書櫃：每個黑色小窗是一格，一格放一本書。這裡做出會彈開的那一格
    const y = 4.454, z = 1.029, w = .072, h = .302, x = -.4545, g = this.lockIn = new THREE.Group(); g.position.copy(V(x, y, z)); g.rotation.y = -Math.PI / 2;
    const c = document.createElement('canvas'); c.width = 72; c.height = 302; const k = c.getContext('2d'); k.fillStyle = '#c9cbc6'; k.fillRect(0, 0, 72, 302); let q = k.createLinearGradient(0, 0, 72, 0); q.addColorStop(0, '#0b100e'); q.addColorStop(.5, '#26302b'); q.addColorStop(1, '#0b100e'); k.fillStyle = q; k.fillRect(5, 5, 62, 292); q = k.createLinearGradient(0, 5, 0, 90); q.addColorStop(0, 'rgba(0,196,106,.95)'); q.addColorStop(.12, 'rgba(0,196,106,.4)'); q.addColorStop(1, 'rgba(0,196,106,0)'); k.fillStyle = q; k.fillRect(5, 5, 62, 90);
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; g.add(new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tx, toneMapped: false }))); g.visible = false; this.scene.add(g);
    const d = this.lockDoor = new THREE.Group(); d.position.copy(V(x - .003, y - w / 2, z)); const m = new THREE.Mesh(new THREE.BoxGeometry(.005, h, w), new THREE.MeshStandardMaterial({ color: '#d5d7d2', roughness: .5 })), n = new THREE.Mesh(new THREE.BoxGeometry(.0065, .264, .044), new THREE.MeshStandardMaterial({ color: '#141b1a', roughness: .25 })); m.position.z = n.position.z = -w / 2; d.add(m, n); d.visible = false; this.scene.add(d);
  }
  ring() { const m = new THREE.Mesh(new THREE.RingGeometry(.17, .23, 40), new THREE.MeshBasicMaterial({ color: '#FF6B4A', transparent: true, depthTest: false })); m.rotation.x = -Math.PI / 2; this.scene.add(m); return m; }
  onScreen(x, y, m = 90) { const [a, b, z] = this.project(x, y, .8); return z < 1 && a > -m && a < this.w + m && b > -m * 1.6 && b < this.h + m * 1.6; }
  reset() {
    for (const k in this.screens) this.screen(k); for (const g of [...this.gate, ...this.passA, ...this.passB, this.cell]) g.rotation.set(0, 0, 0);
    this.flap.rotation.set(0, 0, 0); this.slide.position.copy(V(1.13, 4.92)); this.lockIn.visible = this.lockDoor.visible = this.tabletIn.visible = false; this.lockDoor.rotation.y = 0;
    if (this.pick) this.pick.visible = true; if (this.plate) this.plate.visible = true;
  }
  swing(pair, k) { pair[0].rotation.y = -k * 1.5; pair[1].rotation.y = k * 1.5; }
  // 機器畫面：不給內容就回到待機畫面
  screen(id, title, sub = '', icon = 'ok') {
    const s = this.screens[id]; if (!s) return; if (!title) { if (s.live) s.o.material = s.idle; return; }
    if (!s.live) { const c = document.createElement('canvas'), W = 960; c.width = s.ar >= 1 ? W : Math.round(W * s.ar) + 80; c.height = Math.round(c.width / s.ar); s.c = c; s.tex = new THREE.CanvasTexture(c); s.tex.flipY = false; s.tex.colorSpace = THREE.SRGBColorSpace; s.tex.anisotropy = 4; s.live = new THREE.MeshBasicMaterial({ map: s.tex, toneMapped: false }); }
    const c = s.c, x = c.getContext('2d'), W = c.width, H = c.height, tall = H > W, u = Math.min(W, H) / 10; x.fillStyle = '#f7f9f7'; x.fillRect(0, 0, W, H); x.fillStyle = '#0B5D3B'; x.fillRect(0, 0, W, u * 1.3);
    x.fillStyle = '#fff'; x.font = `700 ${u * .62}px "Inter Tight",sans-serif`; x.textBaseline = 'middle'; x.fillText('Lib One', u * .5, u * .68);
    const cy = H * (tall ? .34 : .40), R = u * (tall ? 1.9 : 1.65); x.fillStyle = icon === 'ok' ? '#00A85B' : '#dcece1'; x.beginPath(); x.arc(W / 2, cy, R, 0, 7); x.fill();
    x.strokeStyle = icon === 'ok' ? '#fff' : '#0B5D3B'; x.lineWidth = u * .34; x.lineCap = x.lineJoin = 'round'; x.beginPath();
    if (icon === 'ok') { x.moveTo(W / 2 - R * .42, cy + R * .02); x.lineTo(W / 2 - R * .1, cy + R * .34); x.lineTo(W / 2 + R * .45, cy - R * .32); } else for (const a of [0, 1, 2]) { x.moveTo(W / 2 + (a - 1) * R * .5, cy); x.lineTo(W / 2 + (a - 1) * R * .5 + .1, cy); }
    x.stroke(); x.fillStyle = '#0E1512'; x.textAlign = 'center'; const fit = (t, z, y, w, col) => { x.fillStyle = col; do { x.font = `${w} ${z}px "Noto Sans TC",sans-serif`; z -= 2; } while (x.measureText(t).width > W * .92); x.fillText(t, W / 2, y); };
    fit(title, u * 1.35, H * (tall ? .62 : .76), 900, '#0E1512'); if (sub) fit(sub, u * .8, H * (tall ? .72 : .905), 500, '#4c5a53'); x.textAlign = 'left'; s.tex.needsUpdate = true; s.o.material = s.live;
  }
  // 自助借書機的畫面：card 刷證、read 讀取中、list 書單待確認
  borrow(id, step, reader = '') {
    this.screen(id, ' ', '', 'dots'); const s = this.screens[id], c = s.c, x = c.getContext('2d'), W = c.width, H = c.height, u = H / 10, F = (z, w = 700) => { x.font = `${w} ${z * u}px "Noto Sans TC",sans-serif`; }, T = (t, X, Y, z, w, col, al = 'left') => { F(z, w); x.fillStyle = col; x.textAlign = al; x.fillText(t, X, Y); };
    const R = (X, Y, w, h, r, col) => { x.fillStyle = col; x.beginPath(); x.roundRect(X, Y, w, h, r); x.fill(); };
    x.fillStyle = '#f7f9f7'; x.fillRect(0, u * 1.3, W, H); x.textBaseline = 'middle'; T('自助借書', W - u * .5, u * .68, .62, 700, '#fff', 'right');
    if (step === 'card') {
      const X = W * .30, Y = H * .56; R(X - u * 2, Y - u * 1.3, u * 4, u * 2.6, u * .3, '#0B5D3B'); R(X - u * 1.6, Y - u * .55, u * 1.0, u * .8, u * .12, '#ffd9a0'); R(X - u * .3, Y - u * .5, u * 1.9, u * .22, 4, '#fff'); R(X - u * .3, Y, u * 1.3, u * .22, 4, '#bfe3cd');
      x.strokeStyle = '#00A85B'; x.lineWidth = u * .2; x.lineCap = 'round'; for (const k of [1, 2, 3]) { x.beginPath(); x.arc(X + u * 2.1, Y, u * .55 * k, -.7, .7); x.stroke(); }
      T('請感應', W * .58, H * .48, 1.15, 900, '#0E1512'); T('讀者證', W * .58, H * .62, 1.15, 900, '#0E1512');
    } else {
      T(`讀者　${reader}`, u * .5, u * 2.0, .62, 500, '#4c5a53'); T(step === 'read' ? '讀取中' : '已讀取 1 本', W - u * .5, u * 2.0, .7, 900, '#0B5D3B', 'right');
      R(u * .4, u * 2.6, W - u * .8, u * 4.2, u * .3, '#fff'); x.strokeStyle = '#d5dcd6'; x.lineWidth = 2; x.stroke();
      if (step === 'read') { for (const k of [0, 1, 2]) { x.fillStyle = ['#00A85B', '#7cc9a1', '#c5e5d3'][k]; x.beginPath(); x.arc(W / 2 + (k - 1) * u, u * 4.7, u * .3, 0, 7); x.fill(); } }
      else { R(u * .8, u * 2.95, u * 2.5, u * 3.5, u * .12, '#1C4F42'); T('聲音', u * 1.05, u * 3.6, .72, 900, '#fff'); T('地圖', u * 1.05, u * 4.45, .72, 900, '#fff'); R(u * .95, u * 5.55, u * 2.2, u * .12, 2, '#8fc4ae'); T('聲音地圖', u * 3.8, u * 3.9, 1.05, 900, '#0E1512'); T('可外借', u * 3.8, u * 5.2, .68, 500, '#4c5a53'); x.strokeStyle = '#00A85B'; x.lineWidth = u * .22; x.lineCap = x.lineJoin = 'round'; x.beginPath(); x.moveTo(W - u * 1.9, u * 4.7); x.lineTo(W - u * 1.5, u * 5.1); x.lineTo(W - u * .8, u * 4.2); x.stroke(); }
      R(u * .4, u * 7.4, W - u * .8, u * 1.9, u * .5, step === 'list' ? '#0B8A55' : '#cfd6d0'); T('確認借閱', W / 2, u * 8.38, .95, 900, '#fff', 'center');
    }
    x.textAlign = 'left'; s.tex.needsUpdate = true;
  }
  // ---- 鏡頭
  size() {
    const w = innerWidth, h = innerHeight; this.r.setSize(w, h, false); this.cam.aspect = w / h; this.w = w; this.h = h; this.applyPad();
  }
  applyPad() { const p = this.pad, w = this.w, h = this.h; this.cam.setViewOffset(w, h, (p.r - p.l) / 2, (p.b - p.t) / 2, w, h); this.cam.fov = 30; this.cam.updateProjectionMatrix(); }
  setPad(p) { this.padTo = p; }
  zoom() { const p = this.padTo || this.pad, a = (this.w - p.l - p.r) / Math.max(120, this.h - p.t - p.b); const f = (this.h) / Math.max(200, this.h - p.t - p.b); return f * (a < 1.15 ? clamp(1.15 / a, 1, 1.5) * .92 : 1.16); }
  from(c) { const dx = c[0] - c[3], dy = c[1] - c[4], dz = c[2] - c[5], h = Math.hypot(dx, dy); return { t: V(c[3], c[4], c[5]), az: Math.atan2(dy, dx), el: Math.atan2(dz, h), d: Math.hypot(h, dz) * this.zoom() }; }
  overview() {
    const p = this.padTo || this.pad, W = this.w - p.l - p.r, H = this.h - p.t - p.b, tall = W / H < 1.12, az = (tall ? -169 : -122) * Math.PI / 180, el = (tall ? 47 : 40) * Math.PI / 180, t = V(5.2, 2.9, .3);
    const tan = Math.tan(15 * Math.PI / 180), d0 = new THREE.Vector3(Math.cos(az) * Math.cos(el), Math.sin(el), -Math.sin(az) * Math.cos(el)), fw = d0.clone().negate(), rt = new THREE.Vector3().crossVectors(fw, new THREE.Vector3(0, 1, 0)).normalize(), up = new THREE.Vector3().crossVectors(rt, fw); let d = 8;
    const pts = []; for (const x of [-3.5, 14]) for (const y of [-2.7, 8.2]) for (const z of [0, x > 10 || y > 5 ? 2.6 : .8]) pts.push(V(x, y, z).sub(t));
    let cx = 0, cy = 0; for (let k = 0; k < 40; k++) { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const q of pts) { const z = d + q.dot(fw), a = q.dot(rt) / z, b = q.dot(up) / z; x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b); } const need = Math.max((x1 - x0) / (2 * tan * W / this.h), (y1 - y0) / (2 * tan * H / this.h)) * 1.04; cx = (x0 + x1) / 2; cy = (y0 + y1) / 2; d *= lerp(1, need, .6); }
    return { t: t.add(rt.multiplyScalar(cx * d)).add(up.multiplyScalar(cy * d)), az, el, d };
  }
  settle() { const v = this.v; v.az += this.off[0]; v.el = clamp(v.el + this.off[1], .12, 1.45); v.d *= this.zk || 1; this.off = [0, 0]; this.zk = 1; }
  shot(v, sec = 1.6) { this.follow = null; this.settle(); let a = v.az - this.v.az; a = Math.atan2(Math.sin(a), Math.cos(a)); this.to = { a: { ...this.v, t: this.v.t.clone() }, b: { ...v, az: this.v.az + a }, k: 0, sec }; if (sec <= 0) { this.v = { ...v, t: v.t.clone() }; this.to = null; } }
  chase(reader, d = 6.6, el = .62) { this.settle(); this.to = null; this.follow = { reader, d: d * this.zoom(), el }; }
  drag(dx, dy) { const s = 3.0 / Math.min(this.w, 900); this.off[0] -= dx * s; this.off[1] = clamp(this.off[1] + dy * s, .2 - this.v.el, 1.45 - this.v.el); }
  wheel(k) { this.zk = clamp((this.zk || 1) * k, .45, 1.7); }
  update(dt) {
    if (this.padTo) { let m = 0; for (const k in this.pad) { const n = lerp(this.pad[k], this.padTo[k], 1 - Math.exp(-dt * 6)); m += Math.abs(n - this.pad[k]); this.pad[k] = n; } if (m > .05) this.applyPad(); }
    if (this.to) { const s = this.to; s.k = Math.min(1, s.k + dt / s.sec); const e = s.k < .5 ? 4 * s.k ** 3 : 1 - (-2 * s.k + 2) ** 3 / 2; this.v.t.lerpVectors(s.a.t, s.b.t, e); for (const k of ['az', 'el', 'd']) this.v[k] = lerp(s.a[k], s.b[k], e); if (s.k >= 1) this.to = null; }
    else if (this.follow) { const f = this.follow, q = 1 - Math.exp(-dt * 3.2); this.v.t.lerp(V(f.reader.x, f.reader.y, .8), q); this.v.d = lerp(this.v.d, f.d, q * .7); this.v.el = lerp(this.v.el, f.el, q * .7); if (f.az != null) { let a = f.az - this.v.az; a = Math.atan2(Math.sin(a), Math.cos(a)); this.v.az += a * q * .5; } }
    if (this.spin) this.v.az += dt * this.spin;
    const az = this.v.az + this.off[0], el = clamp(this.v.el + this.off[1], .12, 1.45), d = this.v.d * (this.zk || 1), c = this.cam.position; c.set(Math.cos(az) * Math.cos(el), Math.sin(el), -Math.sin(az) * Math.cos(el)).multiplyScalar(d).add(this.v.t);
    if (c.y < 2.8) { c.x = Math.min(c.x, 13.5); c.z = Math.max(c.z, -7.9); } this.cam.lookAt(this.v.t);
    const n = this.night ? 1 : 0; if (Math.abs(n - this.nightK) > .001) { const k = this.nightK = Math.abs(n - this.nightK) < .01 ? n : lerp(this.nightK, n, 1 - Math.exp(-dt * 3.5)); this.scene.background.lerpColors(this.day, this.dark, k); this.sun.intensity = lerp(2.7, .32, k); this.sun.color.set('#fff1dc').lerp(new THREE.Color('#9db8ff'), k); this.hemi.intensity = lerp(1.0, .28, k); this.scene.environmentIntensity = lerp(.5, .16, k); for (const l of this.lamps) { l.intensity = 15 * k; l.visible = k > 0; } }
  }
  draw() { this.r.render(this.scene, this.cam); }
  project(x, y, z) { const p = V(x, y, z).project(this.cam); return [(p.x + 1) / 2 * this.w, (1 - p.y) / 2 * this.h, p.z]; }
  floor(px, py) { const r = new THREE.Raycaster(); r.setFromCamera(new THREE.Vector2(px / this.w * 2 - 1, 1 - py / this.h * 2), this.cam); const o = new THREE.Vector3(); return r.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), o) ? [o.x, -o.z] : null; }
}
