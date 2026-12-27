// 每一站實際發生的事。c.say 換字幕、c.ask 等按鈕、c.wait 等時間、c.act 做動作
import * as THREE from 'three';
import { V } from './world.js';
import { stop, byId } from './data.js';
const STOP = Symbol('stop'); export { STOP };

export class Story {
  constructor(world, ui) { this.w = world; this.ui = ui; this.jobs = []; this.speed = 1; this.paused = false; }
  tidy() { for (const p of this.left || []) this.w.scene.remove(p); this.left = []; }
  begin() { this.cancel(); const run = this.run = { live: true }; return run; }
  cancel() { this.watch = null; if (this.r) this.r.pace = 1; if (this.run) this.run.live = false; const j = this.jobs; this.jobs = []; j.forEach(x => x.no(STOP)); }
  tick(dt) { this.watch && this.watch(); for (const j of [...this.jobs]) { j.t += dt; if (j.t >= j.d) { this.jobs.splice(this.jobs.indexOf(j), 1); j.f && j.f(1); j.ok(); } else j.f && j.f(j.t / j.d); } }
  tween(d, f) { if (!this.run?.live) return Promise.reject(STOP); const p = new Promise((ok, no) => this.jobs.push({ d, f, t: 0, ok, no })); p.catch(() => { }); return p; }
  wait(d) { return this.tween(d); }
  ease(d, f) { return this.tween(d, k => f(k * k * (3 - 2 * k))); }
  hang(setup) { return new Promise((ok, no) => { const j = { d: Infinity, t: 0, ok, no }; this.jobs.push(j); setup(() => { const i = this.jobs.indexOf(j); if (i >= 0) { this.jobs.splice(i, 1); ok(); } }); }); }
  walk(x, y) { const r = this.r; if (Math.hypot(r.x - x, r.y - y) < .06) return Promise.resolve(); return this.hang(ok => { if (!r.go(x, y, ok)) { r.place(x, y); ok(); } }); }
  say(t, sec) { this.ui.say(t); return this.wait(sec ?? Math.max(1.5, .8 + t.length * .1)); }
  async act(n, at, f) { const r = this.r, a = r.act[n], d = a.getClip().duration; r.play(n, .15); await this.wait(d * at); f && f(); await this.wait(d * (1 - at)); r.play('idle', .3); }
  async doors(pair, on, sec = .55) { await this.ease(sec, k => this.w.swing(pair, on ? k : 1 - k)); }
  book(i = 2) { const o = this.w.books[i].clone(); o.visible = true; o.quaternion.identity(); const g = new THREE.Group(); const b = new THREE.Box3().setFromObject(o), c = b.getCenter(new THREE.Vector3()); o.position.sub(c); const q = new THREE.Group(); q.add(o); q.rotation.set(0, 0, Math.PI / 2); const up = new THREE.Group(); up.rotation.x = Math.PI / 2; up.add(q); g.add(up); g.scale.set(.76, 1.08, 1.08); return g; }

  // 走到這一站。快到的時候鏡頭就先轉過去，不等人站定
  async arrive(id) {
    const s = stop(id), r = this.r, w = this.w, v = w.from(s.cam0 || s.cam); let near = false; r.pace = 1.5; w.chase(r); w.follow.az = v.az;
    const go = this.walk(s.at[0], s.at[1]); this.watch = () => { if (!near && Math.hypot(r.x - s.at[0], r.y - s.at[1]) < 2.4) { near = true; this.watch = null; w.shot(v, 1.9); } }; this.watch();
    await go; r.pace = 1; r.face(s.at[2], s.at[3]); if (this.watch) { this.watch = null; w.shot(v, 1.5); } await this.wait(.3);
  }
  async use(id, tour) { this.tour = tour; await this['at' + id](); }

  async at02() {
    const { w, r } = this; if (!r.prop) r.hold(this.book(1)); const say = this.say('將圖書放入投書口，每次一本。');
    this.w.screen('02', '感應中', '請稍候', 'dots');
    await this.act('low', .45, () => { this.ease(.35, k => { w.flap.rotation.z = -k * .95; }).then(() => this.wait(.7)).then(() => this.ease(.4, k => { w.flap.rotation.z = -.95 * (1 - k); })).catch(() => { }); const p = r.prop; r.prop = null; const a = p.position.clone(), b = V(-.62, 2.08, .86), q0 = p.quaternion.clone(), q1 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -Math.PI / 2)); this.ease(.75, k => { p.position.lerpVectors(a, b, k); p.quaternion.slerpQuaternions(q0, q1, Math.min(1, k * 2)); }).then(() => w.scene.remove(p)).catch(() => w.scene.remove(p)); });
    await say; w.screen('02', '歸還完成', '感謝您的使用'); await this.say('系統讀取圖書資料，歸還紀錄即時更新。');
  }
  async at01() {
    const { w, r } = this; const say = this.say('感應讀者證，或掃描手機取書碼。'); await this.act('use', .45, () => w.screen('01', '驗證成功', '請至亮燈櫃格取書')); await say;
    w.lockIn.visible = w.lockDoor.visible = true; const b = this.book(2); b.position.copy(V(-.485, 4.454, 1.0)); b.rotation.set(0, Math.PI / 2, 0); b.visible = true; w.scene.add(b);
    try {
      const s2 = this.say('對應的櫃格自動開啟，每格存放一本圖書。'); w.shot(w.from([-2.55, 3.35, 1.75, -.55, 4.62, 1.08]), 1.2); await this.ease(.7, k => { w.lockDoor.rotation.y = k * 1.85; }); await s2;
      await this.walk(-1.0, 4.42); r.face(1, 0); await this.wait(.25); await this.act('low', .45, () => { r.hold(b); });
    } catch (e) { if (r.prop !== b) w.scene.remove(b); throw e; }
    await this.ease(.5, k => { w.lockDoor.rotation.y = 1.85 * (1 - k); }); w.lockIn.visible = w.lockDoor.visible = false; w.screen('01', '取書完成', '祝您閱讀愉快'); await this.say('取書完成，無須臨櫃辦理。');
  }
  async at03() { const say = this.say('放置證件，依畫面指示填寫資料。'); await this.act('use', .45, () => this.w.screen('03', '資料確認中', '請稍候', 'dots')); await say; this.w.screen('03', '辦證完成', '即可開始借閱'); await this.say('辦證完成，即可入館借閱。'); }
  async at04() {
    const { w, r } = this; const say = this.say('於閘門感應讀者證。'); await this.act('low', .45); await this.doors(w.gate, true); await say; const s2 = this.say('身分驗證完成，閘門開啟。'); await this.walk(1.78, 2.35); r.face(1, .3); await s2; await this.doors(w.gate, false);
  }
  async at05() { await this.say('電子紙顯示空間目前的使用狀態。'); await this.say('預約時段開始時，內容自動更新。'); }
  async at06() { const { w } = this; const say = this.say('選擇空間與時段，按下確認。'); await this.act('use', .45, () => w.screen('06', '預約完成', '討論室，即可使用')); await say; await this.say('預約完成，可直接前往使用。'); }
  async atroom() {
    const { w, r } = this; if (!this.tour) { r.face(.8, .6); await this.say('空間電子紙同步更新為本次預約資訊。'); }
    const s1 = this.say('進入討論室，開始使用。'); await this.ease(.8, k => { w.slide.position.copy(V(1.13 - k * 1.02, 4.92)); }); w.shot(w.from(stop('room').cam), 1.6); await this.walk(1.64, 5.45); await this.walk(.70, 5.62); await s1; await this.sit(1.15, 5.95, 0, 1); await this.say('適合個人閱讀與小組討論。', 3.4);
  }
  async atdesk() { const { r } = this; await this.sit(9.74, 4.105, 0, 1); await this.say('於閱讀區使用平板。'); await this.say('使用完畢歸還至充電櫃，設備自動充電。'); }
  async sit(x, y, dx, dy) { const r = this.r, a = [r.x, r.y]; r.face(dx, dy); await this.wait(.3); if (r.prop) { const p = r.prop; r.prop = null; if (r.tab) { const p0 = p.position.clone(), p1 = V(x - dx, y + .47, .80), q0 = p.quaternion.clone(), q1 = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)); (this.left ??= []).push(p); this.ease(.5, k => { p.position.lerpVectors(p0, p1, k); p.quaternion.slerpQuaternions(q0, q1, k); }).catch(() => { }); } else this.w.scene.remove(p); } r.play('sit', .6); await this.ease(.6, k => { r.x = a[0] + (x - a[0]) * k; r.y = a[1] + (y - a[1]) * k; }); r.seated = true; }
  async stand(x, y) { const r = this.r; if (!r.seated) return; const a = [r.x, r.y]; r.seated = false; r.play('idle', .5); await this.ease(.5, k => { r.x = a[0] + (x - a[0]) * k; r.y = a[1] + (y - a[1]) * k; }); }
  async at07() { const say = this.say('瀏覽書籍封面，點選查看內容。'); await this.act('use', .45); await say; await this.say('以手機掃描條碼，即可借閱電子書。'); }
  async at08() {
    const { w, r } = this; const say = this.say('感應讀者證，選擇平板或筆電。'); await this.act('use', .45, () => w.screen('08', '櫃門已開', '請取出平板')); w.tabletIn.visible = true; await this.ease(.6, k => { w.cell.rotation.y = k * 1.75; }); await say;
    const s2 = this.say('對應櫃門開啟，取出已充電的平板。'); await this.walk(12.68, 5.2); r.face(1, .05); await this.wait(.25); await this.act('low', .45, () => { w.tabletIn.visible = false; r.tab = true; r.hold(w.tablet(), w.tabletIn); }); await s2; await this.ease(.5, k => { w.cell.rotation.y = 1.75 * (1 - k); }); w.screen('08', '借用完成', '使用後請歸還原櫃');
  }
  async at11() { const { w } = this; const say = this.say('輸入書名或作者進行查詢。'); await this.act('use', .45, () => w.screen('11', '第二排書架', '在館，可外借')); await say; await this.say('顯示館藏位置與在館狀態。'); }
  async atshelf() { const { w, r } = this; const say = this.say('依查詢結果至書架取書。'); await this.act('take', .45, () => { w.pick.visible = false; r.tab = false; r.hold(this.book(2), w.pick); }); await say; }
  async desk_(id, px, py, pz, near) {
    const { w, r } = this, who = r.info.name; if (!r.prop) r.hold(this.book(2)); if (id === '09' && w.plate) w.plate.visible = false; let p;
    w.borrow(id, 'card'); if (!this.tour) { const s0 = this.say('感應讀者證，登入借閱帳號。'); await this.act('low', .45, () => w.borrow(id, 'read', who)); await s0; }
    const s1 = this.say('將圖書置於平台，系統自動讀取。'); w.shot(w.from(near), 1.4);
    await this.act('low', .45, () => { p = r.prop; r.prop = null; const a = p.position.clone(), b = V(px, py, pz), q0 = p.quaternion.clone(), q1 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -Math.PI / 2)); this.ease(.35, k => { p.position.lerpVectors(a, b, k); p.quaternion.slerpQuaternions(q0, q1, k); }).catch(() => { }); w.borrow(id, 'read', who); });
    try {
      await s1; w.borrow(id, 'list', who); await this.say('螢幕顯示書目資料，請確認內容。');
      const s2 = this.say('按下「確認借閱」。'), back = [r.x, r.y]; if (id === '09') { await this.walk(6.70, 1.0); r.face(0, -1); await this.wait(.2); } await this.act('use', .45, () => w.screen(id, '借閱完成', '請取回圖書')); await s2;
      const s3 = this.say('借閱完成，取回圖書。'); await this.walk(...back); r.face(0, -1); await this.wait(.2); await this.act('low', .45, () => { r.hold(p); p = null; }); await s3;
    } catch (e) { if (p) w.scene.remove(p); throw e; }
    r.borrowed = true;
  }
  async at09() { await this.desk_('09', 6.40, .46, .872, [7.72, 1.95, 1.72, 6.68, .45, 1.10]); }
  async at09d() { await this.desk_('09d', 7.82, .70, .768, [9.0, 2.0, 1.7, 7.82, .5, 1.02]); }
  async at10() {
    const { w, r } = this; if (!r.prop) r.hold(this.book(2)); const did = r.borrowed; const say = this.say(did ? '已完成借閱，通過後自動開門。' : '攜書進入通道，系統自動感應。'); await this.doors(w.passA, true); await this.walk(10.56, 1.62); r.face(0, -1); await say; await this.doors(w.passA, false, .4);
    w.screen('10', did ? '可以離館' : '借閱完成', did ? '歡迎再次蒞臨' : '已登記 1 本'); const s2 = this.say(did ? '確認完成，可離館。' : '借閱登記完成，可離館。'); await this.wait(.5); await this.doors(w.passB, true); await this.walk(10.56, -1.2); await s2; await this.doors(w.passB, false, .4); r.face(-1, -.6);
  }
}
