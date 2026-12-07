'use strict';
/* ===== Wild Run — lapisan kontrol mobile (sentuh) =====
   Tidak mengubah logika game: tombol layar mengirim event keyboard sintetis (jalan, lompat, bom, ganti senjata, jeda),
   tombol TEMBAK memakai variabel `mouse` bawaan game sebagai pembidik (tahan = tembak, geser = arahkan),
   dan sentuhan di menu/shop diteruskan sebagai event mouse. */
(() => {
  const $ = id => document.getElementById(id), root = document.documentElement;
  const TOUCH = !!window.IS_TOUCH;

  /* ---------- Layar memuat (jalan di semua perangkat) ---------- */
  const loading = $('loading'), bar = $('loadbar'), pct = $('loadpct'), t0 = performance.now();
  const loadTimer = setInterval(() => {
    const total = Object.keys(FILES).length, n = Object.keys(IMG).length, p = Math.min(100, Math.round(n / total * 100));
    bar.style.width = p + '%'; pct.textContent = p + '%';
    if (last > 0 || performance.now() - t0 > 90000) { clearInterval(loadTimer); loading.classList.add('done'); }
  }, 100);

  if (!TOUCH) return;   // sisanya hanya untuk layar sentuh

  /* ---------- Teks petunjuk stage versi sentuh ---------- */
  const HINT_RULES = [[/A \/ D atau ← → untuk jalan\s*·\s*Spasi untuk lompat/g, 'Tombol ◀ ▶ untuk jalan  ·  tombol ⤒ untuk lompat'],
    [/klik kiri = tembak, mouse = bidik/g, 'tombol TEMBAK (tahan & geser untuk membidik)'],
    [/S \/ ↓ untuk turun/g, 'Tombol ▼ untuk turun'], [/Tekan E untuk pasang bom/g, 'Tekan tombol BOM untuk pasang bom'],
    [/\(klik kiri\)/g, '(tombol TEMBAK)'], [/klik kiri/g, 'tombol TEMBAK']];
  Object.values(STAGES).forEach(S => (S.hints || []).forEach(h => HINT_RULES.forEach(([re, to]) => { h[2] = h[2].replace(re, to); })));

  /* ---------- Util: kirim tombol keyboard sintetis ---------- */
  const kd = k => window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
  const ku = k => window.dispatchEvent(new KeyboardEvent('keyup', { key: k, bubbles: true }));
  const held = new Set();
  const press = k => { if (!held.has(k)) { held.add(k); kd(k); } };
  const release = k => { if (held.has(k)) { held.delete(k); ku(k); } };
  const vib = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };

  /* ---------- D-pad (geser jempol antara kiri/kanan tanpa mengangkat) ---------- */
  const dpad = $('tc-dpad'), bl = $('tc-left'), br = $('tc-right'); let dpId = null;
  function dpSet(x) {
    const r = dpad.getBoundingClientRect(), rel = (x - r.left) / r.width;
    const L = rel < .5, R = !L;
    L ? press('ArrowLeft') : release('ArrowLeft'); R ? press('ArrowRight') : release('ArrowRight');
    bl.classList.toggle('on', L); br.classList.toggle('on', R);
  }
  function dpClear() { dpId = null; release('ArrowLeft'); release('ArrowRight'); bl.classList.remove('on'); br.classList.remove('on'); }
  dpad.addEventListener('pointerdown', e => { e.preventDefault(); dpId = e.pointerId; dpad.setPointerCapture(e.pointerId); dpSet(e.clientX); vib(8); });
  dpad.addEventListener('pointermove', e => { if (e.pointerId === dpId) dpSet(e.clientX); });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(ev => dpad.addEventListener(ev, e => { if (e.pointerId === dpId) dpClear(); }));

  /* ---------- Tombol tahan (lompat, turun) & tombol tap (bom, senjata, jeda) ---------- */
  function holdBtn(el, key) {
    let id = null;
    el.addEventListener('pointerdown', e => { e.preventDefault(); id = e.pointerId; el.setPointerCapture(id); el.classList.add('on'); press(key); vib(10); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(ev => el.addEventListener(ev, e => { if (e.pointerId === id) { id = null; el.classList.remove('on'); release(key); } }));
  }
  function tapBtn(el, key) {
    el.addEventListener('pointerdown', e => { e.preventDefault(); el.classList.add('on'); kd(key); ku(key); vib(12); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => el.addEventListener(ev, () => el.classList.remove('on')));
  }
  holdBtn($('tc-jump'), ' '); holdBtn($('tc-down'), 'ArrowDown');
  tapBtn($('tc-bomb'), 'e'); tapBtn($('tc-weapon'), 'q'); tapBtn($('tc-pause'), 'Escape');

  /* ---------- Tombol tembak = tahan untuk menembak, geser untuk membidik ---------- */
  const fire = $('tc-fire'), aimDot = $('tc-aim'); let fId = null, fx = 0, fy = 0, vx = 0, vy = 0;
  function aimUpdate() {   // arah bidik -> posisi "mouse" logis (game memakai mouse + kamera untuk menghitung sudut)
    const d = Math.hypot(vx, vy), a = d > 14 ? Math.atan2(vy, vx) : (P.face > 0 ? 0 : Math.PI), p = pivot();
    mouse.x = p.x - cam.x + Math.cos(a) * 320; mouse.y = p.y - cam.y + Math.sin(a) * 320; mouse.last = performance.now(); mouse.down = true;
    const k = Math.min(d, 30) / (d || 1); aimDot.style.transform = d > 14 ? `translate(${vx * k}px,${vy * k}px)` : 'translate(0,0)';
  }
  function fireStop() { if (fId === null) return; fId = null; fire.classList.remove('on'); mouse.down = false; mouse.last = -9; aimDot.style.transform = ''; }
  fire.addEventListener('pointerdown', e => { e.preventDefault(); fId = e.pointerId; fire.setPointerCapture(fId); fx = e.clientX; fy = e.clientY; vx = vy = 0; fire.classList.add('on'); aimUpdate(); vib(10); });
  fire.addEventListener('pointermove', e => { if (e.pointerId === fId) { vx = e.clientX - fx; vy = e.clientY - fy; } });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(ev => fire.addEventListener(ev, e => { if (e.pointerId === fId) fireStop(); }));

  /* ---------- Sentuhan di menu / shop / pengaturan = klik mouse ---------- */
  const playingNow = () => state.scene === 'play' && !state.paused;
  const mEv = (type, t, tgt) => tgt.dispatchEvent(new MouseEvent(type, { clientX: t.clientX, clientY: t.clientY, button: 0, bubbles: true }));
  let cId = null;
  const cv = $('game');
  cv.addEventListener('touchstart', e => { e.preventDefault(); if (playingNow() || cId !== null) return; const t = e.changedTouches[0]; cId = t.identifier; mEv('mousemove', t, cv); mEv('mousedown', t, cv); }, { passive: false });
  cv.addEventListener('touchmove', e => { e.preventDefault(); if (cId === null) return; for (const t of e.changedTouches) if (t.identifier === cId) mEv('mousemove', t, cv); }, { passive: false });
  const cEnd = e => { e.preventDefault(); if (cId === null) return; for (const t of e.changedTouches) if (t.identifier === cId) { cId = null; mEv('mouseup', t, window); } };
  cv.addEventListener('touchend', cEnd, { passive: false }); cv.addEventListener('touchcancel', cEnd, { passive: false });

  /* ---------- Audio: browser HP baru mengizinkan suara setelah sentuhan ---------- */
  addEventListener('touchend', () => { if (curBgm && curBgm.paused && !state.paused && !SAVE.vol.mute && state.scene !== 'gameover' && state.scene !== 'complete') curBgm.play().catch(() => {}); }, { passive: true });

  /* ---------- Layar penuh + kunci landscape ---------- */
  const fsBtn = $('tc-full'), de = document.documentElement;
  const reqFS = de.requestFullscreen || de.webkitRequestFullscreen, exitFS = document.exitFullscreen || document.webkitExitFullscreen;
  const inFS = () => !!(document.fullscreenElement || document.webkitFullscreenElement) || matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || navigator.standalone;
  const syncFS = () => root.classList.toggle('fs', inFS());
  function goFS() {
    if (!reqFS || inFS()) return;
    try { const r = reqFS.call(de); (r && r.then ? r : Promise.resolve()).then(() => { try { screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {}); } catch (e) {} }).catch(() => {}); } catch (e) {}
  }
  if (!reqFS) fsBtn.style.display = 'none';
  fsBtn.addEventListener('click', () => { if (inFS() && !matchMedia('(display-mode: standalone)').matches) exitFS && exitFS.call(document); else goFS(); });
  document.addEventListener('fullscreenchange', syncFS); document.addEventListener('webkitfullscreenchange', syncFS); syncFS();
  let autoFS = false;
  addEventListener('touchend', () => { if (!autoFS && state.scene === 'start') { autoFS = true; goFS(); } }, { passive: true });   // sentuhan pertama di Start Screen

  /* ---------- Cegah gestur bawaan browser (zoom, tarik-untuk-muat-ulang, menu tekan-lama) ---------- */
  document.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
  ['gesturestart', 'gesturechange', 'dblclick', 'contextmenu'].forEach(ev => document.addEventListener(ev, e => e.preventDefault()));

  /* ---------- Loop UI: tampil/sembunyi kontrol, posisi tombol jeda, aman saat pindah scene ---------- */
  const tc = $('tc'), pauseB = $('tc-pause'), weaponB = $('tc-weapon'); let wasOn = false;
  function frame() {
    const on = playingNow();
    if (on !== wasOn) {
      wasOn = on; tc.classList.toggle('on', on); root.classList.toggle('playing', on);
      if (!on) { dpClear(); fireStop(); ['ArrowDown', ' ', 'e', 'q'].forEach(release); }
    }
    if (on) {
      if (fId !== null) aimUpdate();
      weaponB.style.display = state.weapons.length > 1 ? '' : 'none';
      const r = cv.getBoundingClientRect(), sx = r.width / VW, sy = r.height / VH;   // tombol jeda transparan tepat di atas ikon ❚❚ pada HUD
      Object.assign(pauseB.style, { left: (r.left + (VW - 66) * sx) + 'px', top: (r.top + 6 * sy) + 'px', right: 'auto', width: 58 * sx + 'px', height: 50 * sy + 'px' });
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  /* ---------- Auto-jeda saat HP diputar ke portrait / aplikasi ditinggalkan ---------- */
  const autoPause = () => { if (playingNow()) togglePause(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) autoPause(); });
  addEventListener('pagehide', autoPause);
  matchMedia('(orientation: portrait)').addEventListener('change', e => { if (e.matches) autoPause(); });
})();
