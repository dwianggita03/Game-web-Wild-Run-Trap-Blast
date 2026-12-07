'use strict';
/* ===== Wild Run: Trap & Blast — Prototype Stage 1 =====
   Alur layar mengikuti GDD & wireframe: Start -> Menu (Mulai/Pengaturan/Skor & Profil/Keluar) -> Shop -> Gameplay
   (Pause / Stage Complete / Game Over) -> Victory. Isi Stage 1 mengikuti GDD: 2 banteng, 2 duri tersembunyi, 3 peti,
   10 koin, 3 bom & 10 peluru awal, 3 nyawa, target 90 detik. Data tersimpan di localStorage. */
const VW = 960, VH = 540, TILE = 64;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VW; canvas.height = VH;
let CS = 1;                                                            // skala render: piksel kanvas per satuan logis, supaya gambar & teks tetap tajam di layar besar / HiDPI
function fitCanvas() { const r = canvas.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, window.IS_TOUCH ? 1.6 : 2.5), w = Math.max(VW, Math.round(r.width * dpr)); if (canvas.width !== w) { canvas.width = w; canvas.height = Math.round(w * VH / VW); } CS = canvas.width / VW; }
const UJI_PIJAKAN_RAPUH = false;   // GDD: Pijakan Rapuh baru muncul di Stage 2 & 5 (mekanismenya sudah ada). true = taruh 1 di Stage 1 untuk uji.
const AVAILABLE_STAGES = 5;        // jumlah stage yang tersedia di build ini; setelah stage terakhir -> layar Victory (GDD)
const START_STAGE = Math.min(AVAILABLE_STAGES, Math.max(1, +new URLSearchParams(location.search).get('stage') || 1));   // uji cepat: index.html?stage=2

/* ---------- Data tersimpan (localStorage) ---------- */
const SAVE_KEY = 'wildrun_save_v1';
const defSave = () => ({ high: 0, coins: 0, stars: {}, best: {}, owned: { boots: false, jump: false, heart: false, sling: false, freeze: false, shield: 0 }, vol: { music: .6, sfx: .8, mute: false } });
function loadSave() { const d = defSave(); try { const j = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}'); return { ...d, ...j, owned: { ...d.owned, ...j.owned }, vol: { ...d.vol, ...j.vol }, stars: { ...j.stars }, best: { ...j.best } }; } catch (e) { return d; } }
let SAVE = loadSave();
const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(SAVE)); } catch (e) {} };

/* ---------- Audio (BGM & SFX dari folder audio/) ---------- */
const SFXF = ['bomb_explode', 'checkpoint', 'coin', 'crate_break', 'crumble', 'enemy_hit', 'footstep1', 'footstep2', 'game_over', 'jump', 'pickup_item', 'player_hurt', 'shoot_freeze', 'shoot_slingshot', 'shoot_water', 'shop_buy', 'spike', 'stage_clear', 'ui_click'];
const SFX = {}; SFXF.forEach(n => { const a = new Audio('assets_game/audio/sfx_' + n + '.mp3'); a.preload = 'auto'; SFX[n] = a; });
const sfxPlaying = {};                                                  // batasi jumlah suara sejenis yang diputar bersamaan agar tidak menumpuk
const sfx = (n, v = 1, max = 3) => {
  if (SAVE.vol.mute || !SFX[n] || (sfxPlaying[n] || 0) >= max) return; const a = SFX[n].cloneNode(); a.volume = Math.min(1, SAVE.vol.sfx * v);
  sfxPlaying[n] = (sfxPlaying[n] || 0) + 1; const done = () => { sfxPlaying[n] = Math.max(0, (sfxPlaying[n] || 1) - 1); };
  a.addEventListener('ended', done, { once: true }); a.addEventListener('error', done, { once: true }); a.play().catch(done);
};
let stepAlt = 0, lastStep = 0;
function stepSfx() { const now = performance.now(); if (now - lastStep < 230) return; lastStep = now; stepAlt ^= 1; sfx('footstep' + (stepAlt + 1), .35, 1); }   // 1 langkah = 1 bunyi pendek (kiri/kanan bergantian)
const BGM = { menu: new Audio('assets_game/audio/bgm_menu.mp3'), stage1: new Audio('assets_game/audio/bgm_stage1.mp3'), stage2: new Audio('assets_game/audio/bgm_stage2.mp3'),
  stage3: new Audio('assets_game/audio/bgm_stage3.mp3'), stage4: new Audio('assets_game/audio/bgm_stage4.mp3'), stage5: new Audio('assets_game/audio/bgm_stage5_boss.mp3') };
Object.values(BGM).forEach(a => { a.loop = true; a.preload = 'auto'; });
BGM.stage5.addEventListener('error', () => { BGM.stage5.src = 'assets_game/audio/bgm_stage4.mp3'; BGM.stage5.load(); if (curBgm === BGM.stage5 && !SAVE.vol.mute) BGM.stage5.play().catch(() => {}); }, { once: true });   // belum ada bgm_stage5.mp3 -> sementara pakai musik stage 4
BGM.stage4.addEventListener('error', () => { BGM.stage4.src = 'assets_game/audio/bgm_stage3.mp3'; BGM.stage4.load(); if (curBgm === BGM.stage4 && !SAVE.vol.mute) BGM.stage4.play().catch(() => {}); }, { once: true });   // belum ada bgm_stage4.mp3 -> sementara pakai musik stage 3
let curBgm = null;
const applyVol = () => Object.values(BGM).forEach(a => a.volume = SAVE.vol.mute ? 0 : SAVE.vol.music * .7);
function music(n) { if (curBgm && curBgm !== BGM[n]) curBgm.pause(); curBgm = n ? BGM[n] : null; applyVol(); if (curBgm && !SAVE.vol.mute) curBgm.play().catch(() => {}); }
function toggleMute() { SAVE.vol.mute = !SAVE.vol.mute; persist(); applyVol(); if (!SAVE.vol.mute && curBgm && !state.paused) curBgm.play().catch(() => {}); }
applyVol();

/* ---------- Aset (versi ringan dari folder assets/ — lihat assets_game/) ---------- */
const FILES = {
  bg: 'stage1/bg.jpg', bgVivid: 'stage1/bg_vivid.jpg', titleLogo: 'ui/title.png', groundFull: 'stage1/ground_full.png', rubble: 'trap/rubble.png', bombHD: 'weapon/bomb_hd.png', walkHD: 'player/walk_hd.png', bullHD: 'enemy/banteng_idle_hd.png', top: 'stage1/top.png', dirt: 'stage1/dirt.png', plat_thin: 'stage1/plat_thin.png', plat_root: 'stage1/plat_root.png',
  fence: 'stage1/fence.png', fence2: 'stage1/fence2.png', hay: 'stage1/hay.png', sign: 'stage1/sign.png', barrel: 'stage1/barrel.png',
  crate: 'item/crate.png', coin: 'item/coin.png', gate: 'item/gate.png', checkpoint: 'item/checkpoint.png', bombItem: 'item/bomb_item.png', ammoBox: 'item/ammo_box.png',
  idle: 'player/idle.png', walk: 'player/walk.png', hit: 'player/hit.png',
  bomb: 'weapon/bomb.png', boom: 'weapon/boom.png', gun: 'weapon/gun.png', bullet: 'weapon/bullet.png', sling: 'weapon/sling.png', freezeGun: 'weapon/freeze_gun.png', stone: 'weapon/stone.png', ice: 'weapon/ice.png',
  bg2: 'stage2/bg.jpg', top2: 'stage2/top.png', dirt2: 'stage2/dirt.png', top2s: 'stage2/top_slab.png', dirt2s: 'stage2/dirt_slab.png', plat2_thin: 'stage2/plat_thin.png', plat2_root: 'stage2/plat_root.png',
  tree: 'stage2/tree.png', stump: 'stage2/stump.png', bush: 'stage2/bush.png', rock: 'stage2/rock.png', mush: 'stage2/mush.png', vine: 'stage2/vine.png',
  bg3: 'stage3/bg.jpg', top3: 'stage3/top.png', dirt3: 'stage3/dirt.png', top3s: 'stage3/top_slab.png', dirt3s: 'stage3/dirt_slab.png', plat3_thin: 'stage3/plat_thin.png', plat3_root: 'stage3/plat_root.png',
  tree3: 'stage3/tree.png', rock3: 'stage3/rock.png', rock3b: 'stage3/rock2.png', crystal3: 'stage3/crystal.png', banner3: 'stage3/banner.png',
  p_walk: 'enemy/babi_walk.png', p_run: 'enemy/babi_run.png', p_attack: 'enemy/babi_attack.png', p_idle: 'enemy/babi_idle.png', p_hit: 'enemy/babi_hit.png', p_died: 'enemy/babi_died.png',
  spikes: 'trap/spikes.png', fragile: 'trap/fragile.png',
  b_walk: 'enemy/banteng_walk.png', b_idle: 'enemy/banteng_idle.png', b_attack: 'enemy/banteng_attack.png', b_hit: 'enemy/banteng_hit.png', b_died: 'enemy/banteng_died.png',
  u_walk: 'enemy/burung_walk.png', u_run: 'enemy/burung_run.png', u_attack: 'enemy/burung_attack.png', u_idle: 'enemy/burung_idle.png', u_hit: 'enemy/burung_hit.png', u_died: 'enemy/burung_died.png',
  e_fly: 'enemy/elang_fly.png', e_attack: 'enemy/elang_attack.png', e_idle: 'enemy/elang_idle.png', e_hit: 'enemy/elang_hit.png', e_died: 'enemy/elang_died.png',
  mplat: 'trap/moving_plat.png', rope: 'trap/rope.png', branch: 'trap/branch.png',
  bg4: 'stage4/bg.jpg', top4: 'stage4/top.png', dirt4: 'stage4/dirt.png', top4s: 'stage4/top_slab.png', dirt4s: 'stage4/dirt_slab.png', plat4_thin: 'stage4/plat_thin.png', plat4_root: 'stage4/plat_root.png',
  cactus4: 'stage4/cactus.png', rocks4: 'stage4/rocks.png', bones4: 'stage4/bones.png', arch4: 'stage4/arch.png',
  wall4: 'stage4/wall.png', boulder4: 'stage4/boulder.png', slideShadow4: 'stage4/slide_shadow.png', slidePebbles4: 'stage4/slide_pebbles.png',
  d_walk: 'enemy/predator_walk.png', d_run: 'enemy/predator_run.png', d_attack: 'enemy/predator_attack.png', d_idle: 'enemy/predator_idle.png', d_hit: 'enemy/predator_hit.png', d_died: 'enemy/predator_died.png',
  bg5: 'stage5/stage5/bg.jpg', top5: 'stage5/stage5/top5.png', dirt5: 'stage5/stage5/dirt5.png', top5s: 'stage5/stage5/top5s.png', dirt5s: 'stage5/stage5/dirt5s.png', plat5_thin: 'stage5/stage5/plat_thin_hd.png', plat5_root: 'stage5/stage5/plat_root_hd.png',
  pillar5: 'stage5/stage5/pillar_hd.png', torch5: 'stage5/stage5/torch_hd.png', banner5: 'stage5/stage5/banner_hd.png', arch5: 'stage5/stage5/arch_hd.png', throne5: 'stage5/stage5/throne_hd.png', gate5: 'stage5/stage5/gate5.png', fakeflag: 'stage5/stage5/fakeflag.png',
  bs_idle: 'enemy/boss_idle.png', bs_walk: 'enemy/boss_walk.png', bs_attack: 'enemy/boss_attack.png', bs_hit: 'enemy/boss_hit.png', bs_died: 'enemy/boss_died.png'
};
const IMG = {};
const loadAll = () => Promise.all(Object.entries(FILES).map(([k, f]) => new Promise(res => {
  const i = new Image(); i.onload = () => { IMG[k] = i; res(); };
  i.onerror = () => { console.warn('Gagal memuat assets_game/' + f); res(); }; i.src = 'assets_game/' + f;
})));
const HD = new Set(['top5', 'dirt5', 'top5s', 'dirt5s', 'plat5_thin', 'plat5_root', 'pillar5', 'torch5', 'banner5', 'arch5', 'throne5', 'gate5', 'fakeflag']);   // aset stage 5 disimpan 4x (HD)
const lw = k => IMG[k].width / (HD.has(k) ? 4 : 2), lh = k => IMG[k].height / (HD.has(k) ? 4 : 2);   // aset disimpan 2x supaya tajam
const PANIM = { idle: { n: 2, fps: 1.6 }, walk: { n: 4, fps: 10 } };
// jenis musuh: banteng (menyeruduk lurus) & babi hutan (cepat, mengejar / menghadang). Kecepatan dikali speedMul stage.
const ETYPES = {
  banteng: { w: 70, h: 46, key: 'b', cell: [240, 160], ax: 120, s: .5, ai: 'charge', patrol: 50, charge: 220, windup: .55, detect: 300, chaseAnim: 'attack',
    anims: { walk: { n: 5, fps: 8 }, idle: { n: 4, fps: 6 }, attack: { n: 7, fps: 14 }, hit: { n: 2, fps: 8 }, died: { n: 4, fps: 5 } } },
  babi: { w: 58, h: 40, key: 'p', cell: [158, 129], ax: 79.0, s: .5, ai: 'chase', patrol: 70, charge: 230, windup: .25, detect: 380, chaseTime: 2.0, chaseAnim: 'run',
    anims: { walk: { n: 6, fps: 10 }, idle: { n: 4, fps: 6 }, run: { n: 8, fps: 16 }, attack: { n: 7, fps: 14 }, hit: { n: 2, fps: 8 }, died: { n: 5, fps: 6 } } },
  burung: { w: 46, h: 60, key: 'u', cell: [190, 156], ax: 95, s: .5, ai: 'chase', patrol: 60, charge: 190, windup: .3, detect: 360, chaseTime: 2.2, chaseAnim: 'run',   // Burung Besar: burung darat, berlari mengejar pemain (cara kerjanya sama seperti babi)
    anims: { walk: { n: 6, fps: 10 }, idle: { n: 4, fps: 6 }, run: { n: 4, fps: 14 }, attack: { n: 6, fps: 12 }, hit: { n: 2, fps: 8 }, died: { n: 4, fps: 5 } } },
  elang: { w: 44, h: 34, key: 'e', cell: [192, 154], ax: 96, s: .5, ai: 'fly', hp: 1, patrol: 90, dive: 330, windup: .45, detect: 380, amp: 28, freq: 2.2, cooldown: 1.8, dy: 20, dyDead: 28,   // Elang: terbang bergelombang, menukik ke arah pemain, 1 nyawa
    anims: { fly: { n: 6, fps: 12 }, idle: { n: 4, fps: 6 }, attack: { n: 6, fps: 14 }, hit: { n: 2, fps: 8 }, died: { n: 4, fps: 6 } } },
  predator: { w: 76, h: 52, key: 'd', cell: [154, 85], ax: 77, s: .85, ai: 'ambush', hp: 3, patrol: 85, run: 300, charge: 350, leap: 410, windup: .22, rise: .3, tired: .4, combo: 2, detect: 480, trigger: 380,   // Predator Gurun (sesuai GDD): bersembunyi di pasir -> bangkit -> merunduk -> berlari -> menerkam (sampai 2x beruntun) -> kembali bersembunyi (3 nyawa)
    anims: { walk: { n: 5, fps: 9 }, idle: { n: 4, fps: 6 }, run: { n: 6, fps: 14 }, attack: { n: 5, fps: 12 }, hit: { n: 2, fps: 8 }, died: { n: 3, fps: 5 } } },
  boss: { w: 200, h: 130, key: 'bs', cell: [960, 640], ax: 480, s: .39, dy: 9, ai: 'boss', hp: 10, charge: 540, prep: .9, tired: 2.8,   // Banteng Raksasa: 10 nyawa. Pola berulang: bersiap -> menyeruduk melintasi arena -> kelelahan
    anims: { walk: { n: 5, fps: 8 }, idle: { n: 4, fps: 6 }, attack: { n: 7, fps: 14 }, hit: { n: 2, fps: 8 }, died: { n: 4, fps: 5 } } }
};
const AG = () => STAGE.aggro || 1, TF = () => STAGE.trapFast || 1;   // agresivitas musuh & kecepatan jebakan (khusus stage 5)
const hiddenE = e => !!e.dormant || e.state === 'buried' || e.state === 'burrow';   // musuh tidur (menunggu Bendera Palsu disentuh): belum aktif, tidak bisa ditembak/dibom
const PS = 1.35, PW = Math.round(30 * PS), PH = Math.round(64 * PS);   // PS = skala karakter + senjata (1 = ukuran lama), PW/PH = hitbox pemain
const CELL_W = 213, CELL_H = 141, ANCHOR_X = 91.5, DS = 0.55 * PS, DSH = 0.49 * PS;   // sel sprite 'hit' (lama)
const WALKHD = { cw: 207, ch: 306, ax: 103.5 }, BULLHD = { cw: 651, ch: 426 };   // sprite resolusi tinggi untuk Start Screen
const WALK = { cw: 89, ch: 129, ax: 44.5 };                        // sel sprite jalan/diam/lompat

/* ---------- Senjata (Shop: Ketapel & Freeze Gun) ---------- */
const WEAPONS = {
  water: { name: 'Water Gun', img: 'gun', w: 30 * PS, gx: .23, gy: .77, bullet: 'bullet', bw: 30 * PS, cd: .22, speed: 720, life: .7, dmg: 1, sfx: 'shoot_water' },
  sling: { name: 'Ketapel', img: 'sling', rot: true, h: 35 * PS, bullet: 'stone', bw: 16 * PS, cd: .4, speed: 900, life: 1.1, dmg: 1, sfx: 'shoot_slingshot' },       // jarak lebih jauh, damage 1
  freeze: { name: 'Freeze Gun', img: 'freezeGun', w: 33 * PS, gx: .3, gy: .85, bullet: 'ice', bw: 34 * PS, cd: .32, speed: 700, life: .7, dmg: 1, slow: 3, sfx: 'shoot_freeze' }   // memperlambat musuh sementara
};
const SHOP = [
  { id: 'boots', name: 'Sepatu Cepat', desc: 'Bergerak lebih cepat', price: 20 }, { id: 'jump', name: 'Sepatu Lompat', desc: 'Melompat lebih tinggi', price: 25 },
  { id: 'shield', name: 'Perisai x3', desc: 'Tahan 1 serangan', price: 30, stack: true }, { id: 'heart', name: 'Hati Ekstra', desc: 'Nyawa jadi 5', price: 40 },
  { id: 'sling', name: 'Ketapel', desc: 'Jarak lebih jauh', price: 50 }, { id: 'freeze', name: 'Freeze Gun', desc: 'Musuh melambat', price: 60 }
];

/* ---------- Definisi Stage (data level & parameter sesuai GDD) ----------
   Jalur bawah = koridor tanah (G). Jalur atas = slab melayang. Tangga batu (platform satu arah) di ujung kiri, di tiap celah slab dan di ujung
   kanan agar pemain di bawah selalu bisa naik lagi. Tiap langkah <= 96 px (tinggi lompatan maks ~113 px). */
const G = 10 * TILE, LH = 12 * TILE;   // permukaan tanah (640) & tinggi dunia
const STAGE_NAMES = ['Peternakan', 'Hutan', 'Pegunungan', 'Gurun', 'Wild Kingdom'];
const PARAM = { speed: 235, grav: 1900, jump: -650, bombFuse: 2, bombR: 128, bombEnemyDmg: 2, ammoBox: 5, inv: 1.0 };
let STAGE = null, LW = 150 * TILE, MASS = [], oneway = [], deco = [], hangs = [];
const mass = (c0, c1, top, bot = LH, kind = 'mass') => MASS.push({ x: c0 * TILE, y: top, w: (c1 - c0 + 1) * TILE, h: bot - top, kind });
let seed = 1;
const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const inMass = (x, y, self) => MASS.some(o => o !== self && x > o.x && x < o.x + o.w && y > o.y && y < o.y + o.h);
function avoidList(extra = []) { const S = STAGE; return [...S.peti.map(p => [p[0], 80]), ...S.item.map(i => [i[1], 50]), ...S.duri.map(d => [d.x, 60]), ...S.rapuh.map(r => [r.x + 48, 100]), ...S.checkpoints.map(c => [c.x, 60]), [S.finish.x + 30, 170], [100, 90], ...S.enemies.map(b => [b.x, 0]), ...extra]; }
function genDeco(types, dw, avoid, step = 230, jitter = 130) {   // dekorasi disusun otomatis (acak tetap), hanya di permukaan datar, tidak menimpa item/peti/jebakan/tangga
  MASS.filter(m => m.w >= 300).forEach(m => {
    for (let x = m.x + 90; x < m.x + m.w - 150; x += step + rnd() * jitter) {
      const img = types[Math.floor(rnd() * types.length)], w = dw[img];
      if (x < 300 && m.x === 0) continue;
      if ([x + 2, x + w / 2, x + w - 2].some(px => inMass(px, m.y - 10, m))) continue;
      if (avoid.some(([ax, r]) => Math.abs(x + w / 2 - ax) < r + w / 2)) continue;
      deco.push({ img, x: Math.round(x), y: m.y + 4 });
    }
  });
}
const STAGES = {
  1: {
    nomor: 1, nama: 'Peternakan', target: 90, nyawa: 3, bomAwal: 3, peluruAwal: 10, koinTotal: 10, speedMul: 1, LW: 150 * TILE, music: 'stage1',   // kecepatan musuh "Lambat"
    tiles: { bg: 'bg', top: 'top', dirt: 'dirt', topSlab: 'top', dirtSlab: 'dirt' },
    enemies: [{ type: 'banteng', x: 3200, y: G, min: 2650, max: 3800 }, { type: 'banteng', x: 5400, y: 352, min: 4850, max: 6050 }],   // 2 banteng
    duri: [{ x: 2600, y: 352 }, { x: 7100, y: G }],                    // 2 Duri Tersembunyi
    rapuh: UJI_PIJAKAN_RAPUH ? [{ x: 2240, y: G, w: 128 }] : [],       // GDD: Pijakan Rapuh baru di Stage 2 (true = 1 buah untuk uji)
    peti: [[2150, 304], [2150, 256], [2150, 208]],                     // 3 peti: tumpukan penghalang jalur atas -> perlu bom
    item: [['ammo', 700, G], ['bom', 1900, 352], ['ammo', 3700, 224]],
    checkpoints: [{ x: 4300, y: G }], finish: { x: 9150, y: G - 170, w: 60, h: 170 }, spawn: { x: 100, y: G - PH },
    hints: [[0, 520, 'A / D atau ← → untuk jalan  ·  Spasi untuk lompat'], [520, 980, 'Ambil Ammo Box untuk menambah peluru  ·  klik kiri = tembak, mouse = bidik'],
      [980, 1400, 'Lompat naik tangga batu ke jalur atas  ·  S / ↓ untuk turun dari platform tipis'], [1900, 2400, 'Peti menghalangi jalan? Tekan E untuk pasang bom, lalu menjauh!'],
      [2400, 2850, 'Celah gelap di tanah = Duri Tersembunyi. Lompat tepat waktu!'], [2900, 3800, 'Banteng! Tembak 2 kali atau hindari seruduknya'],
      [4900, 5900, 'Banteng menyeruduk lurus. Lompati atau tembak dari jauh'], [6900, 7400, 'Awas duri tersembunyi di jalur bawah'], [8700, 9100, 'Gerbang finish sudah dekat!']],
    coins() { addCoins(520, 590, 2); addCoins(1700, 302, 2); addArc(2304, 598, 3, 46, 40); addCoins(3640, 174, 2); addCoins(5400, 302, 1); },   // 10 koin
    build() {
      [[0, 34], [37, 62], [65, 98], [101, 149]].forEach(([a, b]) => mass(a, b, G));                 // koridor bawah, jurang: kolom 35-36, 63-64, 99-100
      mass(12, 13, 544, G);
      mass(22, 44, 352, 432, 'slab'); mass(47, 70, 320, 400, 'slab'); mass(73, 96, 352, 432, 'slab'); mass(99, 122, 320, 400, 'slab');
      const ladder = x => [548, 462, 376].forEach(y => oneway.push({ x, y, w: 96, img: 'plat_thin', ow: true }));
      [[1000, 548], [1130, 462], [1260, 376]].forEach(([x, y]) => oneway.push({ x, y, w: 96, img: 'plat_root', ow: true }));
      ladder(2896); ladder(4560); ladder(6224); ladder(7830);
      oneway.push({ x: 3440, y: 272, w: 96, img: 'plat_root', ow: true }, { x: 3520, y: 224, w: 384, img: null, ow: true });   // batu loncatan + pulau atas
      seed = 20260; deco.push({ img: 'fence', x: 40, y: G + 4 }, { img: 'sign', x: 200, y: G + 4 });
      genDeco(['fence', 'hay', 'barrel', 'fence2', 'sign', 'hay', 'barrel', 'fence'], { fence: 101, fence2: 72, hay: 81, sign: 59, barrel: 44 }, avoidList());
    }
  },
  2: {   // Hutan: melatih jebakan (Duri Tersembunyi & Pijakan Rapuh). 5 musuh (3 babi hutan + 2 banteng) + 5 jebakan = total ancaman 10
    nomor: 2, nama: 'Hutan', target: 150, nyawa: 3, bomAwal: 4, peluruAwal: 12, koinTotal: 15, speedMul: 1.18, LW: 225 * TILE, music: 'stage2',    // kecepatan musuh "Sedang"
    tiles: { bg: 'bg2', top: 'top2', dirt: 'dirt2', topSlab: 'top2s', dirtSlab: 'dirt2s' }, bushTraps: true,
    enemies: [{ type: 'babi', x: 3600, y: G, min: 3000, max: 4800 }, { type: 'banteng', x: 4300, y: 320, min: 3600, max: 5000 },
      { type: 'babi', x: 6200, y: G, min: 5500, max: 6700 }, { type: 'babi', x: 8200, y: 320, min: 7500, max: 8900 }, { type: 'banteng', x: 11500, y: G, min: 10800, max: 12400 }],
    duri: [{ x: 2200, y: G }, { x: 6700, y: 352 }, { x: 9300, y: G }],   // 3 Duri Tersembunyi (disamarkan semak gelap)
    rapuh: [{ x: 5104, y: G, w: 96 }, { x: 10224, y: G, w: 96 }],        // 2 Pijakan Rapuh di tengah jurang lebar (192 px): perlu 2 lompatan cepat
    peti: [[2800, 304], [2800, 256], [2800, 208], [6900, 592], [6900, 544]],   // 5 peti: tumpukan 3 (jalur atas, menghalangi) + tumpukan 2 (jalur bawah)
    item: [['ammo', 900, G], ['bom', 2650, 352], ['bom', 6600, G], ['ammo', 6000, 224], ['ammo', 8800, G]],
    checkpoints: [{ x: 5600, y: G }, { x: 10800, y: G }], finish: { x: 13950, y: G - 170, w: 60, h: 170 }, spawn: { x: 100, y: G - PH },
    hints: [[0, 600, 'Hutan rindang: awas semak gelap, bisa menyembunyikan duri!'], [600, 1150, 'Ambil Ammo Box, lalu naik tangga batu ke jalur atas'],
      [2000, 2650, 'Semak gelap + celah di tanah = Duri Tersembunyi. Lompat!'], [2650, 3250, 'Peti menghalangi? Tekan E untuk pasang bom, lalu menjauh!'],
      [3000, 3900, 'Babi hutan cepat dan mengejar! Tembak 2 kali atau jaga jarak'], [4800, 5300, 'Tanah retak = Pijakan Rapuh. Lompat cepat sebelum runtuh!'],
      [6400, 7100, 'Dua peti menumpuk: lompati atau ledakkan dengan bom'], [10000, 10500, 'Tanah retak lagi. Lompat ke pijakan, lalu langsung lompat lagi!'], [13500, 13900, 'Gerbang finish sudah dekat!']],
    coins() { addCoins(520, 590, 2); addCoins(1900, 302, 3); addArc(5152, 598, 3, 46, 40); addCoins(5950, 174, 2); addCoins(8000, 270, 2); addArc(10272, 598, 3, 46, 40); },   // 15 koin
    build() {
      [[0, 40], [43, 78], [82, 118], [121, 158], [162, 199], [202, 224]].forEach(([a, b]) => mass(a, b, G));   // jurang: 41-42, 79-81 (lebar), 119-120, 159-161 (lebar), 200-201
      mass(24, 50, 352, 432, 'slab'); mass(53, 80, 320, 400, 'slab'); mass(83, 110, 352, 432, 'slab'); mass(113, 140, 320, 400, 'slab'); mass(143, 170, 352, 432, 'slab'); mass(173, 200, 320, 400, 'slab');
      const ladder = x => [548, 462, 376].forEach(y => oneway.push({ x, y, w: 96, img: 'plat2_thin', ow: true }));
      [[1128, 548], [1258, 462], [1388, 376]].forEach(([x, y]) => oneway.push({ x, y, w: 96, img: 'plat2_root', ow: true }));
      [3280, 5216, 7120, 9040, 10960, 12880].forEach(ladder);
      oneway.push({ x: 5760, y: 296, w: 96, img: 'plat2_root', ow: true }, { x: 5840, y: 224, w: 384, img: null, ow: true });   // batu loncatan + pulau atas (Ammo Box)
      seed = 777;
      MASS.filter(m => m.kind === 'slab').forEach(m => { for (let x = m.x + 130; x < m.x + m.w - 150; x += 380 + rnd() * 170) hangs.push({ img: 'vine', x: Math.round(x), y: m.y + m.h - 10 }); });   // sulur menggantung
      genDeco(['tree', 'stump', 'bush', 'rock', 'mush', 'stump', 'bush', 'rock', 'tree', 'mush'], { tree: 147, stump: 57, bush: 68, rock: 51, mush: 44 }, avoidList([3280, 5216, 7120, 9040, 10960, 12880, 1180].map(x => [x + 40, 150])), 200, 150);
    }
  },
  3: {   // Pegunungan (langkah 1-4): kerangka level, item & peti, Burung Besar, Elang, Pijakan Bergerak, Ranting.
    nomor: 3, nama: 'Pegunungan', target: 180, nyawa: 3, bomAwal: 4, peluruAwal: 15, koinTotal: 18, speedMul: 1.3, LW: 230 * TILE, music: 'stage3',    // kecepatan musuh "Agak Cepat"
    tiles: { bg: 'bg3', top: 'top3', dirt: 'dirt3', topSlab: 'top3s', dirtSlab: 'dirt3s' },
    rapuh: [{ x: 4880, y: G, img: 'branch', d: .25, g: 3200 }, { x: 5008, y: G, img: 'branch', d: .25, g: 3200 }, { x: 12688, y: G, img: 'branch', d: .25, g: 3200 }, { x: 13840, y: G, img: 'branch', d: .25, g: 3200 }],   // ranting: runtuh 0,25 dtk setelah diinjak, jatuh cepat -> harus langsung lompat lagi
    movers: [{ g0: 38 * TILE, g1: 44 * TILE, ph: 0 }, { g0: 116 * TILE, g1: 122 * TILE, ph: .5 }, { g0: 156 * TILE, g1: 162 * TILE, ph: .25 }],   // pijakan bergerak: bolak-balik di dalam jurang lebar (g0..g1)
    warna: { edge: '#2b3550', g0: 'rgba(60,75,110,0)', g1: 'rgba(30,38,66,.45)', shadow: 'rgba(25,40,70,.24)', shadow2: 'rgba(25,40,70,.3)' },   // salju & batu: garis tepi biru tua, bukan coklat
    enemies: [{ type: 'burung', x: 3500, y: G, min: 3000, max: 4600 }, { type: 'burung', x: 8100, y: 320, min: 7500, max: 8800 },
      { type: 'elang', x: 4200, y: 190, min: 3600, max: 4800 }, { type: 'elang', x: 11900, y: 190, min: 11200, max: 12600 }, { type: 'elang', x: 13400, y: 417, min: 12950, max: 14000 }],   // 2 Burung Besar + 3 Elang = 5 musuh (sesuai GDD)
    duri: [],
    peti: [[6576, 304], [6576, 256], [6576, 208], [8700, 592], [8700, 544]],   // 5 peti: tumpukan 3 (jalur atas, menghalangi) + tumpukan 2 (jalur bawah)
    item: [['ammo', 900, G], ['bom', 6426, 352], ['bom', 7900, G], ['ammo', 9840, 224], ['ammo', 11500, G]],   // bom diletakkan tepat sebelum tumpukan peti; Ammo Box di pulau atas
    checkpoints: [{ x: 5600, y: G }, { x: 10800, y: G }], finish: { x: 14270, y: G - 170, w: 60, h: 170 }, spawn: { x: 100, y: G - PH },
    hints: [[0, 600, 'Pegunungan: jurang dan tebing tinggi. Lompat dengan tepat!'], [900, 1500, 'Naik tangga batu ke jalur atas  ·  S / \u2193 untuk turun dari platform tipis'], [4250, 4780, 'Ranting jatuh begitu diinjak! Langsung lompat lagi ke berikutnya'], [12000, 12580, 'Ranting jatuh begitu diinjak! Langsung lompat lagi'], [1900, 2400, 'Jurang lebar! Naiki pijakan bergerak dan tunggu sampai ke seberang'], [6900, 7380, 'Di pijakan bergerak: berdiri diam, jangan berjalan ke tepi'], [3000, 3550, 'Burung Besar berlari mengejar! Tembak 2 kali (klik kiri) atau jauhi'], [3560, 4300, 'Elang menukik dari atas! Tembak (1 kali kena) atau lompat menghindar'], [6000, 6500, 'Peti menumpuk menghalangi jalur atas? Tekan E untuk pasang bom, lalu menjauh!'], [8100, 8650, 'Dua peti menumpuk: lompati atau ledakkan dengan bom'], [9350, 9850, 'Pulau di atas menyimpan Ammo Box. Naik lewat batu loncatan!'], [13800, 14200, 'Gerbang finish sudah dekat!']],
    coins() { addCoins(520, 590, 2); addCoins(1900, 302, 2); addArc(2624, 598, 3, 46, 40); addArc(4992, 598, 3, 46, 40); addArc(7616, 598, 3, 46, 40); addArc(10176, 598, 3, 46, 40); addCoins(14100, 590, 2); },   // 18 koin
    build() {
      [[0, 37], [44, 74], [81, 115], [122, 155], [162, 196], [201, 214], [219, 229]].forEach(([a, b]) => mass(a, b, G));   // jurang lebar + pijakan bergerak: 38-43, 116-121, 156-161 | jurang lebar + ranting jatuh cepat: 75-80 (2 ranting, 6 petak), 197-200 & 215-218 (1 ranting, 4 petak)
      mass(24, 50, 352, 432, 'slab'); mass(53, 80, 320, 400, 'slab'); mass(83, 110, 352, 432, 'slab'); mass(113, 140, 320, 400, 'slab'); mass(143, 170, 352, 432, 'slab'); mass(173, 200, 320, 400, 'slab');
      const ladder = x => [548, 462, 376].forEach(y => oneway.push({ x, y, w: 96, img: 'plat3_thin', ow: true }));
      [[1128, 548], [1258, 462], [1388, 376]].forEach(([x, y]) => oneway.push({ x, y, w: 96, img: 'plat3_root', ow: true }));
      const LAD = [51, 81, 111, 141, 171, 201].map(c => c * TILE + 16); LAD.forEach(ladder);   // tangga di celah antar-slab (turun lewat celah, naik lewat tangga)
      oneway.push({ x: 9600, y: 296, w: 96, img: 'plat3_root', ow: true }, { x: 9680, y: 224, w: 384, img: null, ow: true });   // batu loncatan + pulau atas (Ammo Box)
      STAGE.movers.forEach(m => { const mn = m.g0, mx = m.g1 - MPW; oneway.push({ x: mn + (mx - mn) * m.ph, y: G, w: MPW, img: 'mplat', ow: true, mv: { mn, mx, v: 80, dir: 1, wait: 0 } }); });   // permukaan papan sejajar tanah
      seed = 3030;
      genDeco(['tree3', 'rock3', 'crystal3', 'tree3', 'rock3b', 'banner3', 'tree3', 'rock3'], { tree3: 85, rock3: 52, rock3b: 56, crystal3: 52, banner3: 54 }, avoidList([...LAD, 1180].map(x => [x + 40, 150]).concat([[9840, 240]], STAGE.movers.map(m => [(m.g0 + m.g1) / 2, 260]).concat(STAGE.rapuh.map(r => [r.x + 48, 140])))), 200, 150);
    }
  },
  4: {   // Gurun: sumber daya terbatas. 4 Predator Gurun + 8 jebakan (4 Batu Longsor, 4 Dinding Penghalang) = total ancaman 12 (sesuai GDD)
    nomor: 4, nama: 'Gurun', target: 210, nyawa: 3, bomAwal: 3, peluruAwal: 10, koinTotal: 20, speedMul: 1.7, LW: 240 * TILE, music: 'stage4',    // kecepatan musuh "Cepat" (dinaikkan: stage 4 = Sulit)
    tiles: { bg: 'bg4', top: 'top4', dirt: 'dirt4', topSlab: 'top4s', dirtSlab: 'dirt4s' },
    warna: { edge: '#6b3f1a', g0: 'rgba(170,100,40,0)', g1: 'rgba(110,55,15,.45)', shadow: 'rgba(110,60,20,.26)', shadow2: 'rgba(110,60,20,.3)' },
    enemies: [{ type: 'predator', x: 4300, y: G, min: 3700, max: 5000 }, { type: 'predator', x: 6700, y: G, min: 6350, max: 7000 },
      { type: 'predator', x: 8200, y: 320, min: 7800, max: 8700 }, { type: 'predator', x: 11600, y: 320, min: 11150, max: 12100 }],   // 4 Predator Gurun (2 jalur bawah, 2 jalur atas)
    duri: [], rapuh: [],
    slides: [{ x: 700, y: G }, { x: 8000, y: 320 }, { x: 12300, y: 320 }, { x: 13700, y: G }],   // 4 Batu Longsor: kerikil + bayangan gelap di tanah = batu akan jatuh
    walls: [{ x: 2400, y: G }, { x: 4400, y: 320 }, { x: 8300, y: G }, { x: 10200, y: 352 }],   // 4 Dinding Penghalang: garis retakan di tanah, pilar batu muncul saat pemain mendekat (bisa diledakkan dengan bom)
    peti: [[6300, 304], [6300, 256], [6300, 208], [9900, 592], [9900, 544], [9900, 496]],   // 6 peti: tumpukan 3 di jalur atas + tumpukan 3 di jalur bawah
    item: [['ammo', 900, G], ['ammo', 7800, 320], ['bom', 9300, 352]],      // sumber daya sangat sedikit: hanya 2 Ammo Box & 1 Bomb Item
    checkpoints: [{ x: 3120, y: G }, { x: 8880, y: G }], finish: { x: 14900, y: G - 170, w: 60, h: 170 }, spawn: { x: 100, y: G - PH },
    hints: [[0, 200, 'Gurun terik: peluru & bom terbatas. Hemat dan pilih jalur dengan cerdas!'], [200, 900, 'Kerikil & bayangan gelap di tanah = Batu Longsor. Tunggu sampai batu jatuh, lalu lewat'],
      [900, 1450, 'Naik tangga batu ke jalur atas  ·  S / \u2193 untuk turun dari platform tipis'], [1900, 2400, 'Garis retakan di tanah = Dinding Penghalang! Naik ke jalur atas atau ledakkan dengan bom (E)'],
      [3500, 3950, 'Gundukan pasir bergetar = Predator Gurun bersembunyi! Ia bangkit dan menerkam. Tembak 3 kali'], [3950, 4400, 'Dinding Penghalang di jalur atas: ledakkan dengan bom, atau turun ke jalur bawah'],
      [5900, 6300, 'Peti menumpuk menghalangi jalur atas. Bom hanya sedikit, pikirkan jalur lain!'], [6350, 6900, 'Predator bersembunyi tepat setelah lubang. Peluru terbatas, hemat!'],
      [7500, 8100, 'Batu Longsor di jalur atas: berhenti dulu saat bayangan muncul'], [8100, 8300, 'Batu longsor dan gundukan pasir sekaligus! Predator menerkam berkali-kali'], [9100, 9800, 'Dua jalur terhalang. Satu-satunya bom ada di sini, gunakan dengan bijak'], [9800, 10300, 'Lubang di jalur bawah. Lompat dengan tepat!'], [11000, 11700, 'Gundukan pasir = Predator Gurun! Ia menerkam sampai 2 kali berturut-turut'], [13300, 13700, 'Batu Longsor terakhir. Gerbang finish sudah dekat!']],
    coins() { addCoins(520, 590, 2); addCoins(1900, 302, 3); addArc(2560, 598, 3, 46, 40); addArc(4400, 270, 3, 46, 40); addCoins(5000, 590, 1); addCoins(6700, 590, 2); addArc(8200, 270, 3, 46, 40); addCoins(11400, 270, 2); addCoins(14100, 590, 1); },   // 20 koin
    build() {
      [[0, 38], [41, 95], [98, 123], [126, 159], [162, 204], [207, 239]].forEach(([a, b]) => mass(a, b, G));   // jalur bawah dengan 5 lubang (kolom 39-40, 96-97, 124-125, 160-161, 205-206): lompat dengan tepat!
      mass(24, 50, 352, 432, 'slab'); mass(53, 80, 320, 400, 'slab'); mass(83, 110, 352, 432, 'slab'); mass(113, 140, 320, 400, 'slab'); mass(143, 170, 352, 432, 'slab'); mass(173, 200, 320, 400, 'slab');   // jalur atas
      const ladder = x => [548, 462, 376].forEach(y => oneway.push({ x, y, w: 96, img: 'plat4_thin', ow: true }));
      [[1128, 548], [1258, 462], [1388, 376]].forEach(([x, y]) => oneway.push({ x, y, w: 96, img: 'plat4_root', ow: true }));
      const LAD = [51, 81, 111, 141, 171, 201].map(c => c * TILE + 16); LAD.forEach(ladder);   // tangga di celah antar-slab: pemain bisa pindah jalur
      seed = 4040;
      genDeco(['cactus4', 'rocks4', 'bones4', 'cactus4', 'arch4', 'rocks4', 'cactus4', 'bones4'], { cactus4: 50, rocks4: 85, bones4: 75, arch4: 95 },
        avoidList([...LAD, 1180].map(x => [x + 40, 150]).concat(STAGE.walls.map(w => [w.x, 110]), STAGE.slides.map(t => [t.x, 90]))), 200, 150);
    }
  },
  5: {   // Wild Kingdom: ujian akhir. 5 hewan (2 banteng, 1 babi hutan, 2 elang) + 8 jebakan (2 duri, 1 pijakan rapuh, 1 ranting, 2 dinding, 2 bendera palsu) = total ancaman 13 + Boss Banteng Raksasa
    nomor: 5, nama: 'Wild Kingdom', target: 240, nyawa: 3, bomAwal: 5, peluruAwal: 20, koinTotal: 25, speedMul: 1.75, aggro: 1.35, trapFast: 1.6, LW: 250 * TILE, music: 'stage5',    // kecepatan musuh "Sangat Cepat"; musuh lebih agresif, jebakan lebih cepat
    tiles: { bg: 'bg5', top: 'top5', dirt: 'dirt5', topSlab: 'top5s', dirtSlab: 'dirt5s' },
    warna: { edge: '#1b1230', g0: 'rgba(60,40,90,0)', g1: 'rgba(20,10,40,.5)', shadow: 'rgba(15,8,35,.38)', shadow2: 'rgba(15,8,35,.45)' },
    wallStyle: { img: 'pillar5', k: .5, w: 64, h: 156, off: 3 }, gateImg: 'gate5', lockGate: true, arenaX: 13300,   // gerbang finish terkunci sampai boss kalah
    enemies: [{ type: 'banteng', x: 2450, y: G, min: 2000, max: 2950 }, { type: 'babi', x: 4500, y: 320, min: 3900, max: 5000 },
      { type: 'elang', x: 6000, y: 200, min: 5500, max: 6500 }, { type: 'elang', x: 8600, y: 190, min: 8100, max: 9000 },
      { type: 'banteng', x: 12600, y: G, min: 12000, max: 12750, dormant: true },   // banteng tidur: bangun & menyergap saat Bendera Palsu #2 disentuh
      { type: 'boss', x: 14800, y: G, min: 13450, max: 15300 }],                      // Banteng Raksasa menjaga arena sebelum gerbang
    duri: [{ x: 2650, y: G }, { x: 6300, y: 352 }],   // 2 Duri Tersembunyi
    rapuh: [{ x: 3952, y: G, w: 96, d: .3 }, { x: 7664, y: G, w: 96, img: 'branch', d: .16, g: 3600 }, { x: 11760, y: G, w: 96, d: .18, g: 2600 }],   // Pijakan Rapuh (jurang 61-63), Ranting (jurang 119-121), dan pijakan di bawah Bendera Palsu #1 (jurang 183-185)
    walls: [{ x: 5000, y: G }, { x: 9700, y: 352 }],   // 2 Dinding Penghalang (pilar batu kastil, bisa diledakkan dengan bom)
    fakes: [{ x: 11808, y: G, kind: 'collapse' }, { x: 12250, y: G, kind: 'ambush' }],   // 2 Bendera Palsu: #1 membuat pijakan runtuh, #2 membangunkan banteng penyergap
    peti: [[3000, 592], [3000, 544], [3000, 496], [11800, 272], [11800, 224], [11800, 176]],   // 6 peti: tumpukan 3 jalur bawah + tumpukan 3 jalur atas
    item: [['ammo', 900, G], ['bom', 4800, G], ['ammo', 6800, 352], ['bom', 9300, 352], ['ammo', 13100, G]],   // hanya 1 Ammo Box di pintu arena boss, tanpa bom tambahan
    checkpoints: [{ x: 5800, y: G }, { x: 13000, y: G }], finish: { x: 15750, y: G - 170, w: 60, h: 170 }, spawn: { x: 100, y: G - PH },
    hints: [[0, 600, 'Wild Kingdom: semua bahaya jadi satu. Kalahkan Banteng Raksasa untuk membuka gerbang!'], [600, 1250, 'Ambil Ammo Box, lalu naik tangga batu ke jalur atas'],
      [1900, 2500, 'Banteng menyeruduk lurus. Lompati atau tembak dari jauh'], [2500, 2950, 'Celah gelap di tanah = Duri Tersembunyi. Lompat!'],
      [3300, 3880, 'Tanah retak = Pijakan Rapuh. Lompat cepat sebelum runtuh!'], [4200, 4700, 'Babi hutan di jalur atas! Tembak 2 kali atau jaga jarak'], [4750, 5000, 'Garis retakan di tanah = Dinding Penghalang. Ledakkan dengan bom (E)'],
      [5400, 6100, 'Elang menukik dari atas! Tembak atau lompat menghindar'], [6100, 6400, 'Celah gelap di tanah = Duri Tersembunyi di jalur atas'], [7200, 7640, 'Ranting jatuh begitu diinjak! Langsung lompat lagi'],
      [9300, 9700, 'Dinding Penghalang muncul saat kamu mendekat. Ledakkan dengan bom'], [11100, 11700, 'Bendera ungu bertanda tengkorak = BENDERA PALSU! Jangan disentuh'], [11950, 12250, 'Bendera palsu bisa memunculkan musuh menyergap'],
      [13000, 13300, 'Gerbang terkunci! Banteng Raksasa kebal saat menyeruduk (bersinar biru)'], [13300, 15700, 'Serang saat ia bersiap atau kelelahan! Awas hujan batu & gelombang kejut (lompati)']],
    coins() { addCoins(520, 590, 2); addCoins(1900, 302, 3); addCoins(2500, 590, 2); addArc(4000, 598, 3, 46, 40); addCoins(5600, 302, 2); addArc(7712, 598, 3, 46, 40); addCoins(8500, 270, 2); addCoins(9500, 302, 2); addArc(11808, 598, 3, 46, 40); addCoins(13900, 590, 3); },   // 25 koin
    build() {
      [[0, 60], [64, 118], [122, 182], [186, 249]].forEach(([a, b]) => mass(a, b, G));   // jurang: 61-63 (pijakan rapuh), 119-121 (ranting), 183-185 (bendera palsu #1); arena boss: kolom 204+
      mass(24, 50, 352, 432, 'slab'); mass(53, 80, 320, 400, 'slab'); mass(83, 110, 352, 432, 'slab'); mass(113, 140, 320, 400, 'slab'); mass(143, 170, 352, 432, 'slab'); mass(173, 200, 320, 400, 'slab');
      const ladder = x => [548, 462, 376].forEach(y => oneway.push({ x, y, w: 96, img: 'plat5_thin', ow: true }));
      [[1128, 548], [1258, 462], [1388, 376]].forEach(([x, y]) => oneway.push({ x, y, w: 96, img: 'plat5_root', ow: true }));
      const LAD = [51, 81, 111, 141, 171, 201].map(c => c * TILE + 16); LAD.forEach(ladder);
      [13736, 14596].forEach(x => oneway.push({ x: x - 96, y: 560, w: 96, img: 'plat5_root', ow: true }, { x, y: 480, w: 200, img: 'plat5_thin', ow: true }, { x: x + 200, y: 560, w: 96, img: 'plat5_root', ow: true }));   // 2 menara batu di arena: berdiri di atasnya (y 480) agar aman dari seruduk boss
      MASS.filter(m => m.kind === 'slab').forEach(m => { for (let x = m.x + 220; x < m.x + m.w - 160; x += 520) hangs.push({ img: 'banner5', x: Math.round(x), y: m.y + m.h - 6 }); });   // bendera kerajaan menggantung di bawah slab
      seed = 5050;
      genDeco(['torch5', 'pillar5', 'torch5', 'arch5'], { torch5: 46, pillar5: 52, arch5: 122 }, avoidList([...LAD, 1180].map(x => [x + 40, 150]).concat(STAGE.walls.map(w => [w.x, 110]), [[11808, 140], [12250, 90], [14100, 900]])), 260, 160);
      [13350, 14100, 14850, 15500].forEach(x => deco.push({ img: 'torch5', x, y: G + 4 })); deco.push({ img: 'throne5', x: 15350, y: G + 4 });   // obor di arena & tahta Banteng Raksasa
    }
  }
};

/* ---------- State dinamis ---------- */
let rain = [], waves = [], fakes = [], slides = [], walls = [], solids = [], coins = [], enemies = [], traps = [], fragiles = [], items = [], bombs = [], bullets = [], booms = [], parts = [], banked = false;
let CPS = [], FINISH = null, spawn = { x: 100, y: G - PH }, run = { total: 0 };
const P = { x: 0, y: 0, w: PW, h: PH, vx: 0, vy: 0, face: 1, onGround: false, coyote: 0, buffer: 0, dropT: 0, t: 0, anim: 'idle', phase: 0, stand: null, inv: 0, hurtT: 0, cd: 0 };
const state = { scene: 'start', stageNo: START_STAGE, lives: 3, score: 0, time: 0, coins: 0, ammo: 0, bombs: 0, shield: 0, weapons: ['water'], wi: 0, hitless: true, kills: 0, paused: false, debug: false, msg: '', msgT: 0, shake: 0, result: null, resetArmed: 0 };
const cam = { x: 0, y: 0 };
const mouse = { x: VW / 2, y: VH / 2, down: false, last: -9 };
const addCoins = (x, y, n, dx = 44) => { for (let i = 0; i < n; i++) coins.push({ x: x + i * dx, y, got: false }); };
const addArc = (cx, y, n, hgt, dx = 36) => { for (let i = 0; i < n; i++) { const t = i / (n - 1) * 2 - 1; coins.push({ x: cx + t * (n - 1) * dx / 2, y: y - hgt * (1 - t * t), got: false }); } };

function loadStage(n) { STAGE = STAGES[n]; LW = STAGE.LW; MASS = []; oneway = []; deco = []; hangs = []; STAGE.build(); FINISH = STAGE.finish; }
function resetStage() {
  loadStage(state.stageNo);
  solids = MASS.slice(); coins = []; enemies = []; traps = []; fragiles = []; items = []; bombs = []; bullets = []; booms = []; parts = []; banked = false;
  STAGE.peti.forEach(([x, y]) => solids.push({ x, y, w: 48, h: 48, kind: 'crate' }));
  slides = (STAGE.slides || []).map(t => ({ x: t.x, y: t.y, state: 'idle', t: 0, by: 0, vy: 0 })); walls = (STAGE.walls || []).map(w => ({ x: w.x, y: w.y, state: 'idle', t: 0, solid: null })); rain = []; waves = []; fakes = (STAGE.fakes || []).map(f => ({ x: f.x, y: f.y, kind: f.kind, state: 'idle' }));
  FINISH.locked = !!STAGE.lockGate; FINISH.openT = 0; if (FINISH.locked) solids.push({ x: FINISH.x, y: FINISH.y, w: FINISH.w, h: FINISH.h, kind: 'gate' });   // stage 5: gerbang terkunci sampai boss kalah
  STAGE.rapuh.forEach(r => { const f = { x: r.x, y: r.y, y0: r.y, w: r.w || 96, h: 22, kind: 'fragile', state: 'idle', t: 0, off: false, img: r.img || 'fragile', d: r.d || 0.5, g: r.g || 1400 }; fragiles.push(f); solids.push(f); });
  STAGE.duri.forEach(d => traps.push({ x: d.x, y: d.y, state: 'hidden', t: 0, h: 0, armed: true, bush: !!STAGE.bushTraps }));
  STAGE.enemies.forEach(d => { const T = ETYPES[d.type]; enemies.push({ type: d.type, x: d.x, y: d.y - T.h, w: T.w, h: T.h, vx: 0, vy: 0, face: -1, hp: T.hp || 2, by: d.y - T.h, cd: 0.8, state: T.ai === 'ambush' ? 'buried' : T.ai === 'boss' ? 'idle' : 'patrol', boss: T.ai === 'boss', maxhp: T.hp || 2, aggro: false, dormant: !!d.dormant, hitT: 0, t: 0, min: d.min, max: d.max, deadT: 0, slow: 0, onGround: false, anim: T.ai === 'fly' ? 'fly' : 'walk', at: Math.random() * 3 }); });
  STAGE.item.forEach(([type, x, y]) => items.push({ type, x, y, got: false }));
  STAGE.coins(); CPS = STAGE.checkpoints.map(c => ({ ...c, on: false })); spawn = { ...STAGE.spawn };
  Object.assign(state, { lives: SAVE.owned.heart ? 5 : STAGE.nyawa, score: 0, time: 0, coins: 0, ammo: STAGE.peluruAwal, bombs: STAGE.bomAwal, shield: SAVE.owned.shield,
    weapons: ['water', ...(SAVE.owned.sling ? ['sling'] : []), ...(SAVE.owned.freeze ? ['freeze'] : [])], wi: 0, hitless: true, kills: 0, paused: false, msgT: 0, shake: 0, result: null });
  Object.assign(P, { x: spawn.x, y: spawn.y, vx: 0, vy: 0, face: 1, inv: 0, hurtT: 0, cd: 0, stand: null });
  updateCamera(0, true);
}
function startGame() { resetStage(); state.scene = 'play'; mouse.down = false; music(STAGE.music); }
function goMenu() { state.scene = 'menu'; state.paused = false; mouse.down = false; music('menu'); }
function beginRun() { run = { total: 0 }; state.stageNo = START_STAGE; state.scene = 'shop'; }                 // Menu > Mulai: ke Shop (opsional) lalu stage pertama
function afterComplete() {                                                                                    // Stage Complete > Lanjut: stage berikutnya, atau Victory bila sudah stage terakhir
  if (state.stageNo < AVAILABLE_STAGES) { run.total += state.score; state.stageNo++; state.scene = 'shop'; return; }
  const total = run.total + state.score, record = total > SAVE.high; if (record) { SAVE.high = total; persist(); }
  state.victory = { total, record }; state.scene = 'victory'; music('menu');
}
function bank() { if (banked) return; banked = true; SAVE.coins += state.coins; persist(); }

/* ---------- Input ---------- */
const keys = new Set();
const is = (...n) => n.some(k => keys.has(k));
let buttons = [], sliders = [], drag = null;
const inb = (m, x, y, w, h) => m.x > x && m.x < x + w && m.y > y && m.y < y + h;
const toLogical = e => { const r = canvas.getBoundingClientRect(); mouse.x = (e.clientX - r.left) * VW / r.width; mouse.y = (e.clientY - r.top) * VH / r.height; mouse.last = performance.now(); };
canvas.addEventListener('mousemove', e => { toLogical(e); if (drag) { SAVE.vol[drag.key] = Math.max(0, Math.min(1, (mouse.x - drag.x) / drag.w)); applyVol(); } });
canvas.addEventListener('mousedown', e => { toLogical(e); if (e.button !== 0) return; if (state.scene === 'play' && !state.paused) mouse.down = true; else uiClick(); });
addEventListener('mouseup', () => { mouse.down = false; if (drag) { persist(); if (drag.key === 'sfx') sfx('ui_click'); drag = null; } });
canvas.addEventListener('contextmenu', e => e.preventDefault());
function uiClick() {
  for (const s of sliders) if (inb(mouse, s.x - 8, s.y, s.w + 16, s.h)) { drag = s; SAVE.vol[s.key] = Math.max(0, Math.min(1, (mouse.x - s.x) / s.w)); applyVol(); return; }
  for (let i = buttons.length - 1; i >= 0; i--) { const b = buttons[i]; if (inb(mouse, b.x, b.y, b.w, b.h)) { if (b.fn) b.fn(); return; } }
  if (state.scene === 'start') goMenu();
  else if (state.scene === 'thanks') goMenu();
}
function cycleWeapon(i) { if (i === undefined) i = (state.wi + 1) % state.weapons.length; if (i < state.weapons.length && i !== state.wi) { state.wi = i; state.msg = WEAPONS[state.weapons[i]].name; state.msgT = 1; sfx('ui_click', .5); } }
function togglePause() { state.paused = !state.paused; mouse.down = false; if (curBgm) { if (state.paused) curBgm.pause(); else if (!SAVE.vol.mute) curBgm.play().catch(() => {}); } }
addEventListener('keydown', e => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (!e.repeat) {
    if (k === 'm') { toggleMute(); return; }
    const sc = state.scene;
    if (sc === 'start') { if (!['Shift', 'Control', 'Alt', 'Meta'].includes(k)) goMenu(); return; }
    if (sc === 'menu') { if (k === 'Enter') { sfx('ui_click'); beginRun(); } return; }
    if (sc === 'shop') { if (k === 'Enter') startGame(); else if (k === 'Escape') goMenu(); return; }
    if (sc === 'settings' || sc === 'profile' || sc === 'exitconfirm') { if (k === 'Escape') goMenu(); return; }
    if (sc === 'thanks') { goMenu(); return; }
    if (sc === 'gameover') { if (k === 'Enter' || k === 'r') startGame(); else if (k === 'Escape') goMenu(); return; }
    if (sc === 'complete') { if (k === 'Enter') afterComplete(); else if (k === 'Escape') goMenu(); return; }
    if (sc === 'victory') { if (k === 'Enter' || k === 'Escape') goMenu(); return; }
    if (k === 'Escape') { togglePause(); return; }
    if (state.paused) return;
    if (k === ' ' || k === 'w' || k === 'ArrowUp') P.buffer = 0.12;
    if (k === 'e') placeBomb();
    if (k === 'q') cycleWeapon();
    if (k === '1' || k === '2' || k === '3') cycleWeapon(+k - 1);
    if (k === 'h') state.debug = !state.debug;
    if (k === 'r') resetStage();
  }
  keys.add(k);
});
addEventListener('keyup', e => keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key));
addEventListener('blur', () => { keys.clear(); mouse.down = false; });

/* ---------- Fisika & tabrakan ---------- */
const hit = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
function moveX(b, dx) { b.blockedX = false; b.x += dx; for (const s of solids) if (!s.off && hit(b, s)) { b.x = dx > 0 ? s.x - b.w : s.x + s.w; b.vx = 0; b.blockedX = true; } }
function moveY(b, dy, useOne) {
  const prevBottom = b.y + b.h; b.y += dy; b.onGround = false; b.stand = null;
  for (const s of solids) if (!s.off && hit(b, s)) {
    if (dy > 0) { b.y = s.y - b.h; b.onGround = true; b.stand = s; if (b === P && s.kind === 'fragile' && s.state === 'idle') { s.state = 'crumble'; s.t = 0; sfx('crumble', .7); } }
    else if (dy < 0) b.y = s.y + s.h;
    b.vy = 0;
  }
  if (useOne && dy >= 0 && !(b.dropT > 0)) for (const o of oneway)
    if (b.x + b.w > o.x && b.x < o.x + o.w && prevBottom <= o.y + 1 && b.y + b.h >= o.y) { b.y = o.y - b.h; b.vy = 0; b.onGround = true; b.stand = o; }
}
const solidAt = (x, y) => solids.some(s => !s.off && x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h);
const burst = (x, y, n, col, sp = 160, life = .5, size = 4) => { for (let i = 0; i < n; i++) { const a = Math.random() * 7, v = sp * (.3 + Math.random()); parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - sp * .4, t: 0, life: life * (.6 + Math.random() * .6), col, size }); } };

/* ---------- Nyawa pemain ---------- */
function hurtPlayer(srcX) {
  if (P.inv > 0 || state.scene !== 'play') return;
  if (state.shield > 0) { state.shield--; SAVE.owned.shield = Math.max(0, SAVE.owned.shield - 1); persist(); P.inv = PARAM.inv; state.msg = 'Perisai menahan serangan!'; state.msgT = 1.2; state.shake = .1; sfx('player_hurt', .5); return; }
  state.lives--; state.hitless = false; P.inv = PARAM.inv; P.hurtT = 0.35; state.shake = 0.2; sfx('player_hurt');
  const d = P.x + P.w / 2 < srcX ? -1 : 1; P.vx = d * 240; P.vy = -320; P.onGround = false;
  if (state.lives <= 0) toGameOver();
}
function toGameOver() {
  bank(); if (state.score > SAVE.high) SAVE.high = state.score; persist();
  state.scene = 'gameover'; mouse.down = false; music(null); sfx('game_over');
}
function respawn() { Object.assign(P, { x: spawn.x, y: spawn.y, vx: 0, vy: 0, inv: 1.5 }); }

/* ---------- Bom & peti ---------- */
function placeBomb() {
  if (state.scene !== 'play' || state.paused || state.bombs <= 0) return;
  state.bombs--; bombs.push({ x: P.x + P.w / 2 - 11, y: P.y + P.h - 26, w: 22, h: 26, vx: 0, vy: 0, t: PARAM.bombFuse }); sfx('ui_click', .6);
}
function explode(b) {
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2, R = PARAM.bombR;
  booms.push({ x: cx, y: cy, t: 0 }); state.shake = 0.3; burst(cx, cy, 14, '#ffb020', 300, .6, 5); sfx('bomb_explode');
  if (dist(cx, cy, P.x + P.w / 2, P.y + P.h / 2) <= R) hurtPlayer(cx);                       // ledakan sendiri -1 nyawa
  enemies.forEach(e => { if (e.state !== 'dead' && !hiddenE(e) && dist(cx, cy, e.x + e.w / 2, e.y + e.h / 2) <= R) damageEnemy(e, PARAM.bombEnemyDmg, cx); });
  let broke = false;
  solids = solids.filter(s => { const wl = s.kind === 'wall'; if ((s.kind !== 'crate' && !wl) || dist(cx, cy, s.x + s.w / 2, s.y + s.h / 2) > R + (wl ? 70 : 24)) return true; burst(s.x + s.w / 2, s.y + s.h / 2, wl ? 16 : 10, wl ? '#8a7352' : '#b57a3a', 200, .7, 5); if (wl) s.wall.state = 'gone'; broke = true; return false; });
  if (broke) sfx('crate_break');
}

/* ---------- Senjata (bidik mouse) ---------- */
const GUN_W = 30, pivot = () => ({ x: P.x + P.w / 2 + P.face * 17 * PS, y: P.y + 40 * PS });   // titik genggaman = tangan depan pemain
const aimAngle = () => { const p = pivot(); if (performance.now() - mouse.last > 2500 && !mouse.down) return P.face > 0 ? 0 : Math.PI; return Math.atan2(mouse.y + cam.y - p.y, mouse.x + cam.x - p.x); };
function shoot() {
  const wp = WEAPONS[state.weapons[state.wi]];
  if (state.ammo <= 0 || P.cd > 0) return;
  state.ammo--; P.cd = wp.cd; const a = aimAngle(), p = pivot(); sfx(wp.sfx, .8);
  bullets.push({ x: p.x + Math.cos(a) * 34 * PS, y: p.y + Math.sin(a) * 34 * PS, vx: Math.cos(a) * wp.speed, vy: Math.sin(a) * wp.speed, a, t: 0, wp });
  P.vx -= Math.cos(a) * 12;
}

/* ---------- Musuh: banteng ---------- */
function damageEnemy(e, d, fromX) {
  if (e.state === 'dead') return;
  if (e.boss && e.state !== 'prepare' && e.state !== 'tired' && e.state !== 'idle') {   // boss kebal saat menyeruduk / melompat
    burst(e.x + e.w / 2, e.y + e.h / 2, 4, '#cfe4ff', 140, .25, 3); sfx('enemy_hit', .2); if (state.msgT <= 0) { state.msg = 'Kebal! Serang saat ia bersiap / kelelahan'; state.msgT = 1; } return;
  }
  if (e.boss) {   // boss: tidak terpental / terhenti saat kena, hanya berkedip
    const ph0 = bossPhase(e); e.hp -= d; e.hitT = .18; if (e.hp > 0 && bossPhase(e) > ph0) { state.msg = 'Banteng Raksasa murka! Serangan baru!'; state.msgT = 2.2; state.shake = .5; } burst(e.x + e.w / 2, e.y + e.h / 2, 6, '#7a3b2a', 140, .35, 3); sfx('enemy_hit', .8);
    if (e.hp <= 0) { e.state = 'dead'; e.deadT = 0; e.vx = 0; state.score += 500; state.kills++; state.shake = .6; burst(e.x + e.w / 2, e.y + e.h / 2, 30, '#ffe070', 320, .9, 6); }
    return;
  }
  e.hp -= d; burst(e.x + e.w / 2, e.y + e.h / 2, 6, '#7a3b2a', 140, .35, 3); sfx('enemy_hit', .8);
  if (e.hp <= 0) { e.state = 'dead'; e.deadT = 0; e.vx = 0; state.score += 50; state.kills++; }
  else { e.state = 'hurt'; e.t = 0; e.vx = (e.x + e.w / 2 < fromX ? -1 : 1) * 120; }
}
const approach = (c, t, step) => c < t ? Math.min(t, c + step) : Math.max(t, c - step);
function updateEagle(e, dt) {   // musuh udara: patroli bergelombang -> bersiap melayang -> menukik ke posisi pemain -> naik lagi
  const T = ETYPES[e.type], m = STAGE.speedMul || 1;
  if (e.state === 'dead') { e.deadT += dt; e.vy += PARAM.grav * dt; moveY(e, e.vy * dt, false); return; }   // jatuh berputar lalu tergeletak
  const f = e.slow > 0 ? 0.35 : 1; if (e.slow > 0) { e.slow -= dt; if (Math.random() < .25) burst(e.x + Math.random() * e.w, e.y + Math.random() * e.h, 1, '#aef0ff', 30, .4, 3); }
  e.t += dt * f; e.at += dt * f; e.cd -= dt;
  const ex = e.x + e.w / 2, ey = e.y + e.h / 2, px = P.x + P.w / 2, py = P.y + P.h / 2, dx = px - ex;
  switch (e.state) {
    case 'patrol':   // terbang bolak-balik sambil bergelombang; setelah menukik, naik lagi ke ketinggian awal dengan kecepatan tetap
      e.anim = 'fly'; e.x += e.face * T.patrol * m * f * dt;
      if ((ex < e.min && e.face < 0) || (ex > e.max && e.face > 0)) e.face *= -1;
      e.y = approach(e.y, e.by + Math.sin(e.at * T.freq) * T.amp, 220 * dt);
      if (e.cd <= 0 && state.scene === 'play' && Math.abs(dx) < T.detect * AG() && py > ey - 40 && py - ey < 380) { e.state = 'windup'; e.t = 0; e.face = dx > 0 ? 1 : -1; }
      break;
    case 'windup': e.anim = 'idle'; if (e.t > T.windup / AG()) {   // melayang sebentar (jadi tanda bagi pemain), lalu kunci arah ke pemain
      const d = Math.hypot(px - ex, py - ey) || 1; e.ux = (px - ex) / d; e.uy = (py - ey) / d; e.tx = px; e.ty = py; e.face = e.ux > 0 ? 1 : -1; e.state = 'dive'; e.t = 0; } break;
    case 'dive':
      e.anim = 'attack'; e.x += e.ux * T.dive * m * f * dt; e.y += e.uy * T.dive * m * f * dt;
      if (Math.hypot(ex - e.tx, ey - e.ty) < 16 || e.t > 1.4 || solidAt(ex, e.y + e.h + 3)) { e.state = 'patrol'; e.t = 0; e.cd = T.cooldown / AG(); }
      break;
    case 'hurt': e.anim = 'hit'; if (e.t > 0.3) { e.state = 'patrol'; e.t = 0; } break;
  }
  if (hit(P, e)) hurtPlayer(ex);
}
function updatePredator(e, dt) {   // Predator Gurun (sesuai GDD): bersembunyi di pasir -> bangkit saat pemain dekat -> merunduk -> berlari -> menerkam (sampai 2x beruntun) -> kelelahan -> kembali bersembunyi
  const T = ETYPES[e.type], m = STAGE.speedMul || 1;
  if (e.state === 'dead') { e.deadT += dt; e.vy += PARAM.grav * dt; moveY(e, e.vy * dt, false); return; }
  const f = e.slow > 0 ? 0.35 : 1; if (e.slow > 0) { e.slow -= dt; if (Math.random() < .25) burst(e.x + Math.random() * e.w, e.y + Math.random() * e.h, 1, '#aef0ff', 30, .4, 3); }
  e.t += dt * f; e.at += dt * f;
  const ex = e.x + e.w / 2, gy = e.y + e.h, dx = P.x + P.w / 2 - ex, lane = Math.abs((P.y + P.h) - gy) < 90, near = Math.abs(dx) < T.detect && lane && state.scene === 'play';
  const front = e.face > 0 ? e.x + e.w + 8 : e.x - 8, edge = e.onGround && !solidAt(front, gy + 8), face = () => { e.face = dx > 0 ? 1 : -1; };
  switch (e.state) {
    case 'buried': e.vx = 0; e.anim = 'idle'; if (Math.random() < dt * 2.5) burst(ex + (Math.random() - .5) * 44, gy, 1, '#e9c46a', 40, .5, 3);   // debu pasir kecil + gundukan bergetar = petunjuk
      if (e.t > .5 && near && Math.abs(dx) < T.trigger) { e.state = 'rise'; e.t = 0; e.pounces = 0; face(); burst(ex, gy, 14, '#e9c46a', 220, .6, 4); sfx('crumble', .6); } break;
    case 'rise': e.vx = 0; e.anim = 'idle'; face(); if (e.t > T.rise) { e.state = 'windup'; e.t = 0; } break;   // keluar dari pasir
    case 'windup': e.vx = 0; e.anim = 'idle'; face(); if (e.t > T.windup) { e.state = 'chase'; e.t = 0; } break;
    case 'chase': e.anim = 'run'; e.vx = e.face * T.run * m * f;
      if (Math.abs(dx) < 150 || e.t > .8 || e.blockedX) { e.pounces = (e.pounces || 0) + 1; e.state = edge ? 'tired' : 'pounce'; e.t = 0; if (!edge) { e.vx = e.face * T.charge * m * f; e.vy = -T.leap; e.onGround = false; } else e.vx = 0; } break;
    case 'pounce': e.anim = 'attack'; e.vx = e.face * T.charge * m * f; if ((e.onGround && e.t > .12) || e.blockedX || e.t > 1.2) { e.state = 'tired'; e.t = 0; e.vx = 0; } break;
    case 'tired': e.vx = 0; e.anim = 'idle'; if (e.t > T.tired) { if (near && e.pounces < T.combo) { e.state = 'windup'; e.t = 0; face(); } else { e.state = 'burrow'; e.t = 0; burst(ex, gy, 10, '#e9c46a', 180, .5, 4); } } break;   // terkaman beruntun, lalu masuk pasir lagi
    case 'burrow': e.vx = 0; e.anim = 'idle'; if (e.t > T.rise) { e.state = 'buried'; e.t = 0; } break;
    case 'hurt': e.anim = 'hit'; e.vx *= 0.9; if (e.t > 0.3) { e.state = 'tired'; e.t = 0; } break;
  }
  e.vy = Math.min(e.vy + PARAM.grav * dt, 900); moveX(e, e.vx * dt); moveY(e, e.vy * dt, false);
  if (ex < e.min - 80) { e.x = e.min - 80 - e.w / 2; e.vx = 0; } else if (ex > e.max + 80) { e.x = e.max + 80 - e.w / 2; e.vx = 0; }
  if (!hiddenE(e) && hit(P, e)) hurtPlayer(ex);
}
const bossPhase = e => e.hp > 6 ? 1 : e.hp > 3 ? 2 : 3;   // fase 1 (nyawa 10-7), fase 2 (6-4), fase 3 (3-1: mengamuk)
const BOSSP = [null, { charge: 620, prep: .8, tired: 2.0, plan: ['charge'], rocks: 1 }, { charge: 780, prep: .6, tired: 1.4, plan: ['charge', 'slam'], rocks: 2 }, { charge: 940, prep: .45, tired: 1.0, plan: ['charge', 'charge', 'slam'], rocks: 3 }];
function bossRocks(n) { for (let i = 0; i < n; i++) rain.push({ x: Math.max(40, Math.min(LW - 40, P.x + P.w / 2 + (i ? (Math.random() - .5) * 340 : 0))), st: 'warn', t: -i * .25, by: 0, vy: 0 }); }   // hujan batu jatuh ke posisi pemain (juga yang berdiri di menara)
function updateBoss(e, dt) {   // Banteng Raksasa: bersiap -> serangan (menyeruduk / lompat menghantam) -> kelelahan; makin ganas tiap fase. Kebal saat menyeruduk/melompat
  const T = ETYPES[e.type], BP = BOSSP[bossPhase(e)];
  if (e.state === 'dead') { e.deadT += dt; e.vy += PARAM.grav * dt; moveY(e, e.vy * dt, false); return; }
  const f = e.slow > 0 ? 0.4 : 1; if (e.slow > 0) { e.slow -= dt; if (Math.random() < .35) burst(e.x + Math.random() * e.w, e.y + Math.random() * e.h, 1, '#aef0ff', 30, .4, 3); }
  e.hitT = Math.max(0, e.hitT - dt); e.t += dt * f; e.at += dt * f;
  const ex = e.x + e.w / 2, gy = e.y + e.h, dx = P.x + P.w / 2 - ex, face = () => { e.face = dx > 0 ? 1 : -1; };
  const next = () => { e.step++; if (e.step >= BP.plan.length) { e.state = 'tired'; e.t = 0; } else { e.state = 'prepare'; e.t = 0; } };
  switch (e.state) {
    case 'idle': e.vx = 0; e.anim = 'idle';   // menunggu pemain masuk arena
      if (state.scene === 'play' && P.x > STAGE.arenaX) { e.aggro = true; e.state = 'prepare'; e.step = 0; e.t = 0; face(); state.msg = 'Banteng Raksasa mengamuk!'; state.msgT = 2; state.shake = .35; } break;
    case 'prepare': e.vx = 0; e.anim = 'idle'; face(); if (Math.random() < dt * 30) burst(ex - e.face * 60, gy, 1, '#d9c7a0', 120, .5, 4);   // menggaruk tanah = peringatan
      if (e.t > (e.step ? .3 : BP.prep)) { if (BP.plan[e.step] === 'slam') { e.state = 'slam'; e.t = 0; e.vy = -860; e.vx = Math.max(-380, Math.min(380, dx * 1.1)); e.onGround = false; } else { e.state = 'charge'; e.t = 0; } } break;
    case 'charge': e.anim = 'attack'; e.vx = e.face * BP.charge * f; if (Math.random() < dt * 40) burst(ex - e.face * 80, gy, 1, '#d9c7a0', 100, .4, 4);
      if (e.blockedX || e.t > 4 || (e.face > 0 && ex >= e.max) || (e.face < 0 && ex <= e.min)) { e.vx = 0; state.shake = .5; burst(ex + e.face * 90, gy - 40, 22, '#9a8a7a', 260, .7, 6); sfx('crate_break', .8); bossRocks(BP.rocks); next(); } break;   // menabrak ujung arena -> batu runtuh
    case 'slam': e.anim = 'attack';
      if (e.onGround && e.t > .25) { e.vx = 0; state.shake = .55; burst(ex, gy, 24, '#d9c7a0', 300, .7, 6); sfx('bomb_explode', .5, 1); waves.push({ x: ex - 70, dir: -1, t: 0 }, { x: ex + 70, dir: 1, t: 0 }); bossRocks(Math.max(1, BP.rocks - 1)); next(); } break;   // hantaman: 2 gelombang kejut menyebar di tanah (lompati)
    case 'tired': e.vx = 0; e.anim = 'hit'; if (Math.random() < dt * 8) burst(ex, e.y - 6, 1, '#ffe070', 60, .6, 4);   // kelelahan: saatnya menyerang
      if (e.t > BP.tired) { e.state = 'prepare'; e.step = 0; e.t = 0; } break;
  }
  e.vy = Math.min(e.vy + PARAM.grav * dt, 900); moveX(e, e.vx * dt); moveY(e, e.vy * dt, false);
  if (e.state !== 'tired' && hit(P, e)) hurtPlayer(ex);
}
function updateBull(e, dt) {
  const T = ETYPES[e.type], m = STAGE.speedMul || 1;
  if (e.state === 'dead') { e.deadT += dt; e.vy += PARAM.grav * dt; moveY(e, e.vy * dt, false); return; }
  const f = e.slow > 0 ? 0.35 : 1; if (e.slow > 0) { e.slow -= dt; if (Math.random() < .25) burst(e.x + Math.random() * e.w, e.y + Math.random() * e.h, 1, '#aef0ff', 30, .4, 3); }
  e.t += dt * f; e.at += dt * f;
  const ex = e.x + e.w / 2, dx = P.x + P.w / 2 - ex, near = Math.abs(dx) < T.detect * AG() && Math.abs((P.y + P.h) - (e.y + e.h)) < 80;
  const front = e.face > 0 ? e.x + e.w + 8 : e.x - 8, edge = e.onGround && !solidAt(front, e.y + e.h + 8);
  switch (e.state) {
    case 'patrol':
      e.vx = e.face * T.patrol * m * f; e.anim = 'walk';
      if (edge || e.blockedX || (ex < e.min && e.face < 0) || (ex > e.max && e.face > 0)) e.face *= -1;
      if (near && (Math.sign(dx) === e.face || Math.abs(dx) < 140) && state.scene === 'play') { e.state = 'windup'; e.t = 0; e.face = dx > 0 ? 1 : -1; e.vx = 0; }
      break;
    case 'windup': e.vx = 0; e.anim = 'idle'; if (e.t > T.windup / AG()) { e.state = 'charge'; e.t = 0; } break;                 // bersiap
    case 'charge':
      if (T.ai === 'chase') {                                                                                          // babi hutan: cepat, mengejar & menghadang pemain
        e.face = Math.sign(dx) || e.face; e.vx = e.face * T.charge * m * f; e.anim = T.chaseAnim;
        if (edge || e.blockedX || e.t > T.chaseTime * AG() || Math.abs(dx) > T.detect * 1.6) { e.state = 'tired'; e.t = 0; e.vx = 0; }
      } else {                                                                                                         // banteng: menyeruduk lurus
        e.vx = e.face * T.charge * m * f; e.anim = T.chaseAnim; if (edge || e.blockedX || e.t > 1.4) { e.state = 'tired'; e.t = 0; e.vx = 0; }
      }
      break;
    case 'tired': e.vx = 0; e.anim = 'idle'; if (e.t > (T.ai === 'chase' ? 0.6 : 0.9) / AG()) { e.state = 'patrol'; e.t = 0; } break;   // kelelahan
    case 'hurt': e.anim = 'hit'; e.vx *= 0.9; if (e.t > 0.3) { e.state = 'patrol'; e.t = 0; } break;
  }
  e.vy = Math.min(e.vy + PARAM.grav * dt, 900); moveX(e, e.vx * dt); moveY(e, e.vy * dt, false);
  if (hit(P, e)) hurtPlayer(ex);
}

/* ---------- Update ---------- */
function update(dt) {
  if (state.scene !== 'play' || state.paused) return;
  state.time += dt; state.msgT -= dt; state.shake = Math.max(0, state.shake - dt); P.inv = Math.max(0, P.inv - dt); P.hurtT -= dt; P.cd -= dt;
  const aimOn = performance.now() - mouse.last < 2500, spd = PARAM.speed * (SAVE.owned.boots ? 1.2 : 1);
  const dir = (is('d', 'ArrowRight') ? 1 : 0) - (is('a', 'ArrowLeft') ? 1 : 0), jumpHeld = is(' ', 'w', 'ArrowUp'), down = is('s', 'ArrowDown');
  const acc = P.onGround ? 2600 : 1500, fr = P.onGround ? 3000 : 500;
  if (dir) { P.vx += dir * acc * dt; P.vx = Math.max(-spd, Math.min(spd, P.vx)); }
  else { const d = fr * dt; P.vx = Math.abs(P.vx) <= d ? 0 : P.vx - Math.sign(P.vx) * d; }
  P.face = aimOn ? (mouse.x + cam.x < P.x + P.w / 2 ? -1 : 1) : (dir || P.face);
  P.coyote = P.onGround ? 0.1 : P.coyote - dt; P.buffer -= dt; P.dropT -= dt;
  if (P.buffer > 0 && P.coyote > 0) { P.vy = PARAM.jump * (SAVE.owned.jump ? 1.12 : 1); P.buffer = 0; P.coyote = 0; P.onGround = false; sfx('jump', .7); }
  P.vy = Math.min(P.vy + PARAM.grav * dt * (P.vy < 0 && !jumpHeld ? 2.4 : 1), 900);
  for (const o of oneway) if (o.mv) {   // pijakan bergerak: meluncur bolak-balik di tali (jeda 0,5 dtk di ujung), pemain di atasnya ikut terbawa
    const v = o.mv; if (v.wait > 0) { v.wait -= dt; continue; }
    let dx = v.dir * v.v * dt; if (o.x + dx >= v.mx) { dx = v.mx - o.x; v.dir = -1; v.wait = 0.5; } else if (o.x + dx <= v.mn) { dx = v.mn - o.x; v.dir = 1; v.wait = 0.5; }
    o.x += dx; if (P.stand === o && P.onGround) P.x += dx;
  }
  if (down && P.onGround && P.stand && P.stand.ow) { P.dropT = 0.25; P.y += 2; P.onGround = false; }
  moveX(P, P.vx * dt); P.x = Math.max(0, Math.min(LW - P.w, P.x)); moveY(P, P.vy * dt, true);
  if (mouse.down) shoot();
  if (P.y > LH + 120) { state.lives--; state.hitless = false; sfx('player_hurt'); if (state.lives <= 0) { toGameOver(); return; } respawn(); }
  for (let i = bombs.length - 1; i >= 0; i--) { const b = bombs[i]; b.t -= dt; b.vy = Math.min(b.vy + PARAM.grav * dt, 900); moveY(b, b.vy * dt, false); if (b.t <= 0) { explode(b); bombs.splice(i, 1); } }
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i], wp = b.wp; b.t += dt; b.x += b.vx * dt; b.y += b.vy * dt; let dead = b.t > wp.life || solidAt(b.x, b.y);
    if (!dead) for (const e of enemies) if (e.state !== 'dead' && !hiddenE(e) && b.x > e.x && b.x < e.x + e.w && b.y > e.y && b.y < e.y + e.h) {
      if (wp.dmg > 0) damageEnemy(e, wp.dmg, b.x - Math.sign(b.vx) * 40);
      if (wp.slow) { e.slow = wp.slow; burst(b.x, b.y, 8, '#aef0ff', 140, .5, 3); sfx('enemy_hit', .5); }
      dead = true; break;
    }
    if (dead) { burst(b.x, b.y, 5, wp.slow ? '#aef0ff' : wp.dmg && wp.bullet === 'stone' ? '#9a9a9a' : '#4fb8ff', 120, .3, 3); bullets.splice(i, 1); }
  }
  enemies.forEach(e => { if (e.dormant) return; const ai = ETYPES[e.type].ai; (ai === 'fly' ? updateEagle : ai === 'ambush' ? updatePredator : ai === 'boss' ? updateBoss : updateBull)(e, dt); });
  const pcx = P.x + P.w / 2;
  for (const s of traps) {
    const d = Math.abs(pcx - s.x);
    if (s.state === 'hidden') { if (s.armed && d < 110 * TF() && Math.abs(P.y + P.h - s.y) < 70) { s.state = 'warn'; s.t = 0; } if (d > 150) s.armed = true; }
    else { s.t += dt;
      if (s.state === 'warn') { if (Math.random() < .5) burst(s.x + (Math.random() - .5) * 30, s.y - 2, 1, '#8a6a3a', 50, .35, 3); if (s.t >= 0.3 / TF()) { s.state = 'rising'; s.t = 0; sfx('spike', .8); } }
      else if (s.state === 'rising') { s.h = Math.min(1, s.t / 0.15); if (s.t >= 0.15) { s.state = 'up'; s.t = 0; } }
      else if (s.state === 'up') { s.h = 1; if (s.t > 1.3) { s.state = 'down'; s.t = 0; } }
      else if (s.state === 'down') { s.h = 1 - Math.min(1, s.t / 0.25); if (s.t >= 0.25) { s.state = 'hidden'; s.h = 0; s.armed = false; } } }
    if (s.h > 0.4 && hit(P, { x: s.x - 17, y: s.y - 27 * s.h, w: 34, h: 27 * s.h })) hurtPlayer(s.x);
  }
  for (const t of slides) {   // Batu Longsor (2 batu beruntun per jebakan): pemain mendekat -> bayangan gelap + kerikil -> batu jatuh -> pecah
    const dxs = t.x - pcx, ln = Math.abs(P.y + P.h - t.y) < 80;
    if (t.state === 'idle') { if (ln && dxs < 320 && dxs > -90) { t.state = 'warn'; t.t = 0; } }
    else if (t.state === 'warn') { t.t += dt; if (Math.random() < .6) burst(t.x + (Math.random() - .5) * 140, t.y - 150 - Math.random() * 120, 1, '#a07a4a', 30, .5, 3);
      if (t.t >= 0.45) { t.state = 'fall'; t.t = 0; t.rk = [{ ox: 0, d: 0 }, { ox: 105, d: .22 }, { ox: -105, d: .44 }].map(r => ({ ...r, st: 'wait', by: t.y - 440, vy: 0 })); } }
    else if (t.state === 'fall') { t.t += dt;
      for (const r of t.rk) {
        if (r.st === 'wait' && t.t >= r.d) { r.st = 'fall'; sfx('crumble', .8); }
        if (r.st !== 'fall') continue; const rx = t.x + r.ox; r.vy += 3600 * dt; r.by += r.vy * dt;
        if (hit(P, { x: rx - 30, y: r.by - 30, w: 60, h: 60 })) hurtPlayer(rx);
        if (r.by + 30 >= t.y) { r.by = t.y - 30; r.st = 'done'; burst(rx, t.y - 10, 16, '#9a7a52', 260, .6, 5); state.shake = .3; sfx('bomb_explode', .5, 1); if (hit(P, { x: rx - 40, y: t.y - 46, w: 80, h: 46 })) hurtPlayer(rx); }
      }
      if (t.rk.every(r => r.st === 'done')) { t.state = 'done'; t.t = 0; } }
    else if (t.state === 'done') { if (Math.abs(pcx - t.x) > 700) t.state = 'idle'; }
  }
  for (const w of walls) {   // Dinding Penghalang: pemain mendekat di jalur yang sama -> pilar batu muncul dari retakan tanah
    const dxw = w.x - pcx, ln = Math.abs(P.y + P.h - w.y) < 80;
    if (w.state === 'idle') { if (ln && dxw < 230 && dxw > 90) { w.state = 'rise'; w.t = 0; sfx('crumble', .8); state.shake = .2; } }
    else if (w.state === 'rise') { w.t += dt; if (Math.random() < .8) burst(w.x + (Math.random() - .5) * 60, w.y - 4, 1, '#d9b36a', 90, .5, 4);
      if (w.t >= 0.18) { const ws = WS(), sl = { x: w.x - ws.w / 2, y: w.y - ws.h, w: ws.w, h: ws.h, kind: 'wall', wall: w }; solids.push(sl); w.solid = sl; w.state = 'up'; state.shake = .25; burst(w.x, w.y - 8, 14, '#d9b36a', 200, .6, 5); } }
  }
  for (const r of rain) {   // hujan batu dari boss: bayangan -> batu jatuh dari atas
    r.t += dt; if (r.t < 0) continue;
    if (r.st === 'warn') { if (r.t >= .75) { r.st = 'fall'; r.by = G - 470; r.vy = 0; sfx('crumble', .6); } }
    else if (r.st === 'fall') { r.vy += 3600 * dt; r.by += r.vy * dt; if (hit(P, { x: r.x - 30, y: r.by - 30, w: 60, h: 60 })) hurtPlayer(r.x);
      if (r.by + 30 >= G) { r.st = 'done'; burst(r.x, G - 10, 14, '#9a7a52', 240, .6, 5); state.shake = Math.max(state.shake, .25); if (hit(P, { x: r.x - 40, y: G - 46, w: 80, h: 46 })) hurtPlayer(r.x); } }
  }
  rain = rain.filter(r => r.st !== 'done');
  for (const w of waves) { w.t += dt; w.x += w.dir * 560 * dt; if (hit(P, { x: w.x - 22, y: G - 38, w: 44, h: 38 })) hurtPlayer(w.x); }
  waves = waves.filter(w => w.t < 1.8 && w.x > 0 && w.x < LW);
  for (const f of fragiles) {
    if (f.state === 'crumble') { f.t += dt; if (f.t >= f.d) { f.state = 'fall'; f.t = 0; f.off = true; } }
    else if (f.state === 'fall') { f.t += dt; f.y = f.y0 + 0.5 * f.g * f.t * f.t; if (f.t > 3.2) { f.state = 'idle'; f.off = false; f.y = f.y0; f.t = 0; } }
  }
  for (const it of items) if (!it.got && hit(P, { x: it.x, y: it.y - 32, w: 32, h: 32 })) {
    it.got = true; sfx('pickup_item'); if (it.type === 'ammo') { state.ammo += PARAM.ammoBox; state.msg = '+5 peluru'; } else { state.bombs++; state.msg = '+1 bom'; } state.msgT = 1.2; burst(it.x + 16, it.y - 16, 8, '#ffe070', 150, .4, 3);
  }
  for (const c of coins) if (!c.got && dist(c.x, c.y, pcx, P.y + P.h / 2) < 32) { c.got = true; state.coins++; state.score += 10; sfx('coin', .8); }
  for (const c of CPS) if (!c.on && Math.abs(pcx - c.x) < 40 && P.y + P.h >= c.y - 80 && P.y < c.y) { c.on = true; spawn = { x: c.x - P.w / 2, y: G - P.h }; state.msg = 'Checkpoint!'; state.msgT = 1.4; sfx('checkpoint'); }
  for (const fl of fakes) if (fl.state === 'idle' && Math.abs(pcx - fl.x) < 34 && P.y + P.h >= fl.y - 90 && P.y < fl.y + 4) {   // Bendera Palsu: disentuh -> jebakan aktif
    fl.state = 'sprung'; sfx('spike', .8); state.shake = .25; state.msg = 'Bendera palsu!'; state.msgT = 1.4; burst(fl.x, fl.y - 50, 16, '#a050d0', 220, .6, 4);
    if (fl.kind === 'collapse') { const g = fragiles.find(q => Math.abs(q.x + q.w / 2 - fl.x) < 70); if (g && g.state === 'idle') { g.state = 'crumble'; g.t = 0; sfx('crumble', .8); } }   // tanah di bawahnya runtuh
    else { const e = enemies.find(q => q.dormant); if (e) { e.dormant = false; e.state = 'windup'; e.t = 0; e.face = e.x + e.w / 2 > pcx ? -1 : 1; burst(e.x + e.w / 2, e.y + e.h / 2, 12, '#d9c7a0', 200, .5, 4); } }   // musuh muncul menyergap
  }
  if (FINISH.locked && !enemies.some(e => e.boss && e.state !== 'dead')) {   // boss kalah -> gerbang terbuka
    FINISH.locked = false; solids = solids.filter(q => q.kind !== 'gate'); state.msg = 'Gerbang terbuka!'; state.msgT = 2.4; sfx('stage_clear', .6); burst(FINISH.x + FINISH.w / 2, FINISH.y + 70, 26, '#ffe070', 280, .9, 5);
  }
  if (!FINISH.locked) FINISH.openT = Math.min(1, (FINISH.openT || 0) + dt * 1.2);
  if (hit(P, FINISH)) finishStage();
  for (let i = booms.length - 1; i >= 0; i--) { booms[i].t += dt; if (booms[i].t > 0.45) booms.splice(i, 1); }
  for (let i = parts.length - 1; i >= 0; i--) { const q = parts[i]; q.t += dt; q.vy += 900 * dt; q.x += q.vx * dt; q.y += q.vy * dt; if (q.t > q.life) parts.splice(i, 1); }
  P.anim = !P.onGround ? 'jump' : Math.abs(P.vx) > 20 ? 'walk' : 'idle'; P.t += dt;
  if (P.anim === 'walk') { const before = Math.floor(P.phase / 2); P.phase += Math.abs(P.vx) * dt / 32; if (Math.floor(P.phase / 2) !== before) { burst(P.x + P.w / 2 - P.face * 8, P.y + P.h, 3, '#d9c7a0', 45, .3, 3); stepSfx(); } }   // ~3,7 langkah/detik saat kecepatan penuh
}
function finishStage() {
  const fast = state.time <= STAGE.target, bonus = fast ? 50 : 0; state.score += 100 + bonus;
  const stars = state.hitless ? 3 : state.coins >= Math.ceil(STAGE.koinTotal * 0.7) ? 2 : 1;   // GDD: 1 selesai, 2 koin >= 70%, 3 tanpa kehilangan nyawa
  const record = state.score > SAVE.high; if (record) SAVE.high = state.score;
  SAVE.best[STAGE.nomor] = Math.max(SAVE.best[STAGE.nomor] || 0, state.score); SAVE.stars[STAGE.nomor] = Math.max(SAVE.stars[STAGE.nomor] || 0, stars);
  bank(); persist(); state.result = { stars, bonus, record, high: SAVE.high };
  state.scene = 'complete'; mouse.down = false; music(null); sfx('stage_clear');
}
function updateCamera(dt, snap) {
  const tx = Math.max(0, Math.min(LW - VW, P.x + P.w / 2 - VW / 2 + P.face * 70)), ty = Math.max(0, Math.min(LH - VH, P.y + P.h / 2 - VH * 0.55));
  const k = snap ? 1 : 1 - Math.exp(-8 * dt); cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k;
}

/* ---------- Render dunia ---------- */
const PATS = {};
function pat(key) { if (!PATS[key]) { PATS[key] = ctx.createPattern(IMG[key], 'repeat'); try { PATS[key].setTransform(new DOMMatrix(HD.has(key) ? [.25, 0, 0, .25, 0, 0] : [.5, 0, 0, .5, 0, 0])); } catch (e) {} } return PATS[key]; }
const MPW = 184, MP_TOP = 83.5, MP_LEFT = 18;   // pijakan bergerak: lebar papan, jarak permukaan papan dari atas sprite, jarak tepi kiri papan dari kiri sprite (satuan logis)
const COLORS0 = { edge: '#3a2210', g0: 'rgba(70,40,15,0)', g1: 'rgba(45,22,6,.5)', shadow: 'rgba(30,50,20,.22)', shadow2: 'rgba(30,50,20,.28)' };   // garis tepi, gradasi kedalaman tanah, bayangan dekorasi & gerbang
const COL = () => STAGE.warna ? { ...COLORS0, ...STAGE.warna } : COLORS0;                                                                           // tiap stage boleh menimpa lewat properti 'warna'
function massBody(m) {
  const R = 14, bot = m.y + m.h >= LH ? 0 : R, rr = [R, R, bot, bot], T = STAGE.tiles;
  ctx.save(); ctx.beginPath(); ctx.roundRect(m.x, m.y, m.w, m.h, rr); ctx.clip();
  ctx.fillStyle = pat(m.kind === 'slab' ? T.dirtSlab : T.dirt); ctx.fillRect(m.x, m.y, m.w, m.h);
  const g = ctx.createLinearGradient(0, m.y, 0, m.y + Math.min(m.h, 220)); g.addColorStop(0, COL().g0); g.addColorStop(1, COL().g1);
  ctx.fillStyle = g; ctx.fillRect(m.x, m.y, m.w, m.h); ctx.restore();
  ctx.lineWidth = 4; ctx.strokeStyle = COL().edge; ctx.beginPath(); ctx.roundRect(m.x, m.y, m.w, m.h, rr); ctx.stroke();
}
function massTop(m) { const k = m.kind === 'slab' ? STAGE.tiles.topSlab : STAGE.tiles.top, n = Math.max(1, Math.round(m.w / 128)), tw = m.w / n, th = lh(k) + 4; for (let i = 0; i < n; i++) ctx.drawImage(IMG[k], m.x + i * tw, m.y - 10, tw + 1, th); }
function strip(key, f, cw, ch, ax, cx, feetY, face, s) {
  ctx.save(); ctx.translate(Math.round(cx), Math.round(feetY)); ctx.scale(face * s, s);
  ctx.drawImage(IMG[key], f * cw, 0, cw, ch, -ax, -ch, cw, ch); ctx.restore();
}
function drawWeapon() {                                                       // senjata digenggam di tangan depan, laras mengarah ke kursor
  const wp = WEAPONS[state.weapons[state.wi]], p = pivot(), ang = aimAngle(), left = Math.cos(ang) < 0, iw = lw(wp.img), ih = lh(wp.img);
  ctx.save(); ctx.translate(Math.round(p.x), Math.round(p.y));
  if (wp.rot) { const h = wp.h, w = iw * h / ih; ctx.rotate(ang + Math.PI / 2); ctx.drawImage(IMG[wp.img], -w / 2, -h * .85, w, h); }   // ketapel: ujung garpu ke arah bidikan
  else { const w = wp.w, h = ih * w / iw; ctx.rotate(ang); if (left) ctx.scale(1, -1); ctx.drawImage(IMG[wp.img], -w * wp.gx, -h * wp.gy, w, h); }
  ctx.restore();
}
function drawPlayer() {
  if (P.inv > 0 && Math.floor(P.inv * 12) % 2 === 0) return;
  const hurt = P.hurtT > 0, a = hurt ? 'hit' : P.anim, cx = P.x + P.w / 2, fy = P.y + P.h + 2;
  if (hurt) strip('hit', 0, CELL_W, CELL_H, ANCHOR_X, cx, fy, P.face, DSH);
  else if (a === 'walk') strip('walk', Math.floor(P.phase) % PANIM.walk.n, WALK.cw, WALK.ch, WALK.ax, cx, fy, P.face, DS);
  else if (a === 'jump') strip('walk', P.vy < -150 ? 1 : P.vy > 150 ? 3 : 0, WALK.cw, WALK.ch, WALK.ax, cx, fy, P.face, DS);
  else strip('idle', Math.floor(P.t * PANIM.idle.fps) % PANIM.idle.n, WALK.cw, WALK.ch, WALK.ax, cx, fy, P.face, DS);
  if (!hurt) drawWeapon();
  if (state.shield > 0) { ctx.strokeStyle = 'rgba(90,190,255,.8)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(cx, P.y + P.h / 2, 25 * PS, 41 * PS, 0, 0, 7); ctx.stroke(); }
}
function drawEnemySprite(e) {
  const T = ETYPES[e.type], dead = e.state === 'dead', A = T.anims[dead ? 'died' : e.anim] || T.anims.idle;
  const f = dead ? Math.min(A.n - 1, Math.floor(e.deadT * A.fps)) : (T.ai === 'ambush' && e.anim === 'attack') ? Math.min(A.n - 1, Math.floor(e.t * A.fps)) : Math.floor(e.at * A.fps) % A.n, key = T.key + '_' + (dead ? 'died' : e.anim);
  ctx.save(); if (dead) ctx.globalAlpha = Math.max(0, 1 - Math.max(0, e.deadT - 1.2) / 0.6);
  if (e.state === 'windup' || e.state === 'prepare') ctx.translate(Math.sin(e.t * 60) * (e.boss ? 3 : 1.5), 0);
  if (e.boss && (e.state === 'charge' || e.state === 'slam')) { ctx.shadowColor = 'rgba(120,190,255,.95)'; ctx.shadowBlur = 22; }   // bersinar biru = kebal
  if (e.hitT > 0 && Math.floor(e.hitT * 40) % 2 === 0) ctx.globalAlpha = .55;   // boss berkedip saat terkena
  strip(key, f, T.cell[0], T.cell[1], T.ax, e.x + e.w / 2, e.y + e.h + 2 + (dead ? (T.dyDead || 0) : (T.dy || 0)), e.face, T.s); ctx.restore();
}
const WS = () => STAGE.wallStyle || { img: 'wall4', k: 1.25, w: 60, h: 146, off: 7 };   // sprite & ukuran Dinding Penghalang per stage
function drawWalls() {
  walls.forEach(w => {
    if (w.state === 'gone') return;
    if (w.state === 'idle') {   // petunjuk: garis retakan gelap di tanah
      ctx.save(); ctx.strokeStyle = 'rgba(55,35,18,.85)'; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      [[[-38, 3], [-24, -1], [-14, 4], [-4, -1], [6, 3], [18, -2], [30, 3], [40, 0]], [[-20, 7], [-8, 4], [4, 8], [16, 5], [26, 8]]].forEach(pts => { ctx.beginPath(); pts.forEach(([dx, dy], i) => i ? ctx.lineTo(w.x + dx, w.y + dy) : ctx.moveTo(w.x + dx, w.y + dy)); ctx.stroke(); });
      ctx.restore(); return;
    }
    const ws = WS(), dw = lw0(ws.img) * ws.k, dh = lh0(ws.img) * ws.k, p = w.state === 'rise' ? 1 - Math.pow(1 - Math.min(1, w.t / .18), 2) : 1;
    ctx.save(); ctx.beginPath(); ctx.rect(w.x - 90, w.y - 300, 180, 300 + 8); ctx.clip(); ctx.translate(0, (1 - p) * dh);
    ctx.drawImage(IMG[ws.img], w.x - dw / 2, w.y + ws.off - dh, dw, dh); ctx.restore();
  });
}
const lw0 = k => IMG[k].width, lh0 = k => IMG[k].height;   // aset 1x (ukuran asli)
function drawSlides() {
  slides.forEach(t => {
    const k = t.state === 'warn' ? Math.min(1, t.t / .45) : t.state === 'fall' ? 1 : 0, sw = lw0('slideShadow4'), sh = lh0('slideShadow4'), pw = lw0('slidePebbles4'), ph = lh0('slidePebbles4');
    [-105, 0, 105].forEach(ox => {
      ctx.save(); ctx.globalAlpha = t.state === 'done' ? .35 : 1; ctx.drawImage(IMG.slidePebbles4, t.x + ox - 10, t.y - ph + 6, pw, ph);                       // kerikil di tanah (petunjuk)
      ctx.globalAlpha = (t.state === 'done' ? .25 : .3 + .7 * k); const scx = 1 + .45 * k; ctx.drawImage(IMG.slideShadow4, t.x + ox - sw * scx / 2, t.y - sh * .7, sw * scx, sh); ctx.restore();   // bayangan gelap membesar
    });
    if (t.state === 'fall') t.rk.forEach(r => { if (r.st !== 'fall') return; const bw = lw0('boulder4') * .9, bh = lh0('boulder4') * .9; ctx.drawImage(IMG.boulder4, t.x + r.ox - bw * .45, r.by - bh * .5, bw, bh); });
  });
}
function drawEnemy(e) {
  const T = ETYPES[e.type];
  if (T.ai !== 'ambush' || !['buried', 'rise', 'burrow'].includes(e.state)) { drawEnemySprite(e); return; }
  const gy = e.y + e.h + 2, cx = e.x + e.w / 2, p = e.state === 'buried' ? 0 : e.state === 'rise' ? Math.min(1, e.t / T.rise) : 1 - Math.min(1, e.t / T.rise);
  if (e.state !== 'buried') {   // keluar / masuk pasir: sprite naik-turun, terpotong garis tanah
    ctx.save(); ctx.beginPath(); ctx.rect(e.x - 120, e.y - 140, e.w + 240, 140 + e.h + 2); ctx.clip(); ctx.translate(0, (1 - p) * (e.h + 18)); drawEnemySprite(e); ctx.restore();
  }
  const near = Math.abs(P.x + P.w / 2 - cx) < T.detect * 1.1, sh = e.state === 'buried' && near ? Math.sin(performance.now() / 35) * 1.5 : 0;   // gundukan bergetar saat pemain dekat
  ctx.save(); ctx.translate(sh, 0); ctx.fillStyle = '#e8c56d'; ctx.strokeStyle = '#a8742f'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(cx, gy, 40, e.state === 'buried' ? 13 : 8, 0, Math.PI, 2 * Math.PI); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(168,116,47,.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx - 8, gy - 2, 14, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke(); ctx.restore();
}
function drawBossHazards() {   // hujan batu & gelombang kejut dari boss
  rain.forEach(r => { if (r.t < 0) return;
    if (r.st === 'warn') { const sw = lw0('slideShadow4'), sh = lh0('slideShadow4'), k = Math.min(1, r.t / .75), sc = 1 + .45 * k; ctx.save(); ctx.globalAlpha = .3 + .7 * k; ctx.drawImage(IMG.slideShadow4, r.x - sw * sc / 2, G - sh * .7, sw * sc, sh); ctx.restore(); }
    else { const bw = lw0('boulder4') * .9, bh = lh0('boulder4') * .9; ctx.drawImage(IMG.boulder4, r.x - bw * .45, r.by - bh * .5, bw, bh); } });
  waves.forEach(w => { ctx.save(); ctx.globalAlpha = Math.max(0, 1 - w.t / 1.8) * .95; ctx.fillStyle = '#f2d28a'; ctx.strokeStyle = '#7a4a1e'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(w.x, G - 2, 24, 30, 0, Math.PI, 2 * Math.PI); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore(); });
}
function drawPortcullis(gx, y0) {   // jeruji gerbang terkunci; terangkat naik saat boss kalah
  const top = y0 + 58, bot = G - 6, hh = bot - top, up = (FINISH.openT || 0) * hh;
  ctx.save(); ctx.beginPath(); ctx.rect(gx - 56, top, 112, hh); ctx.clip(); ctx.translate(0, -up);
  for (let x = gx - 52; x <= gx + 52; x += 13) { ctx.fillStyle = '#2d2840'; ctx.fillRect(x, top - 4, 5, hh + 8); ctx.fillStyle = '#c9a227'; ctx.fillRect(x + 1, top - 4, 1.5, hh + 8); }
  [top + 12, top + 40].forEach(y => { ctx.fillStyle = '#2d2840'; ctx.fillRect(gx - 56, y, 112, 5); ctx.fillStyle = '#c9a227'; ctx.fillRect(gx - 56, y + 1, 112, 1.5); });
  ctx.restore();
}
function drawWorld() {
  const bgI = IMG[STAGE.tiles.bg], bw = bgI.width * VH / bgI.height, off = cam.x / (LW - VW) * (bw - VW);
  ctx.drawImage(bgI, -off, 0, bw, VH);
  ctx.save(); const sh = state.shake > 0 ? state.shake * 14 : 0; ctx.translate(-Math.round(cam.x) + (Math.random() - .5) * sh, -Math.round(cam.y) + (Math.random() - .5) * sh);
  const vis = o => o.x + (o.w || 120) > cam.x - 120 && o.x < cam.x + VW + 120;
  deco.filter(vis).forEach(d => { const w = lw(d.img), h = lh(d.img); ctx.fillStyle = COL().shadow; ctx.beginPath(); ctx.ellipse(d.x + w / 2, d.y - 3, w * .5, 5, 0, 0, 7); ctx.fill(); ctx.drawImage(IMG[d.img], d.x, d.y - h, w, h); });
  const M = solids.filter(m => (m.kind === 'mass' || m.kind === 'slab') && vis(m)), isl = oneway.filter(o => !o.img);
  M.forEach(massBody); isl.forEach(o => massBody({ x: o.x, y: o.y, w: o.w, h: 64 }));
  M.forEach(massTop); isl.forEach(o => massTop({ x: o.x, y: o.y, w: o.w }));
  hangs.filter(vis).forEach(h => ctx.drawImage(IMG[h.img], h.x, h.y, lw(h.img), lh(h.img)));
  solids.filter(s => s.kind === 'slab').forEach(s => { const g = ctx.createLinearGradient(0, s.y + s.h, 0, s.y + s.h + 26); g.addColorStop(0, 'rgba(20,40,20,.3)'); g.addColorStop(1, 'rgba(20,40,20,0)'); ctx.fillStyle = g; ctx.fillRect(s.x, s.y + s.h, s.w, 26); });
  oneway.filter(o => o.img && !o.mv).forEach(o => ctx.drawImage(IMG[o.img], o.x, o.y - 8, o.w, lh(o.img) * o.w / lw(o.img)));
  oneway.filter(o => o.mv && o.mv.mx + MPW + 200 > cam.x && o.mv.mn - 200 < cam.x + VW).forEach(o => {   // tali jalur (diam) lalu papan + katrol (bergerak)
    const sx = o.x - MP_LEFT, sy = o.y - MP_TOP, rh = lh('rope'), rw = lw('rope'), ry = sy + 3.5 - rh / 2, rx0 = o.mv.mn - MP_LEFT + 35, rx1 = o.mv.mx - MP_LEFT + 182;
    for (let x = rx0; x < rx1; x += rw) { const w = Math.min(rw, rx1 - x); ctx.drawImage(IMG.rope, 0, 0, IMG.rope.width * w / rw, IMG.rope.height, x, ry, w + .5, rh); }
    ctx.drawImage(IMG.mplat, sx, sy, lw('mplat'), lh('mplat'));
  });
  solids.filter(s => s.kind === 'crate').forEach(s => ctx.drawImage(IMG.crate, s.x, s.y, s.w, s.h));
  fragiles.forEach(f => { ctx.save(); let ox = 0, ang = 0, al = 1;
    if (f.state === 'crumble') ox = Math.sin(f.t * 90) * 1.8; if (f.state === 'fall') { ang = f.t * 1.2; al = Math.max(0, 1 - f.t / 1.2); }
    const sw = f.w + 16, sh2 = lh(f.img) * sw / lw(f.img); ctx.globalAlpha = al; ctx.translate(f.x + f.w / 2 + ox, f.y + 10); ctx.rotate(ang); ctx.drawImage(IMG[f.img], -sw / 2, -16, sw, sh2); ctx.restore(); });
  traps.forEach(s => {
    ctx.fillStyle = 'rgba(35,18,6,.5)'; ctx.beginPath(); ctx.ellipse(s.x + (s.state === 'warn' ? Math.sin(s.t * 80) * 1.5 : 0), s.y + 3, s.state === 'warn' ? 24 : 20, 3, 0, 0, 7); ctx.fill();   // petunjuk: celah gelap tipis
    if (s.h > 0) { ctx.save(); ctx.beginPath(); ctx.rect(s.x - 40, s.y - 60, 80, 60); ctx.clip(); ctx.drawImage(IMG.spikes, s.x - lw('spikes') / 2, s.y - lh('spikes') + 6 + (1 - s.h) * lh('spikes'), lw('spikes'), lh('spikes')); ctx.restore(); }
    if (s.bush) { const w = lw('bush') * .9, h = lh('bush') * .9; ctx.drawImage(IMG.bush, s.x - w / 2, s.y + 5 - h, w, h); }                                   // semak gelap menyamarkan duri (Stage 2)
  });
  drawWalls(); drawSlides(); drawBossHazards();
  const bob = Math.sin(performance.now() / 250) * 3;
  items.filter(i => !i.got).forEach(i => { const k = i.type === 'ammo' ? 'ammoBox' : 'bombItem'; ctx.drawImage(IMG[k], i.x + (32 - lw(k)) / 2, i.y - lh(k) + bob, lw(k), lh(k)); });
  fakes.forEach(fl => { if (fl.state === 'idle') { ctx.globalAlpha = .6; ctx.drawImage(IMG.fakeflag, fl.x - lw('fakeflag') / 2, fl.y + 4 - lh('fakeflag'), lw('fakeflag'), lh('fakeflag')); ctx.globalAlpha = 1; } });   // bendera palsu (ungu + tengkorak)
  CPS.forEach(c => { ctx.globalAlpha = c.on ? 1 : .6; ctx.drawImage(IMG.checkpoint, c.x - lw('checkpoint') / 2, c.y + 4 - lh('checkpoint'), lw('checkpoint'), lh('checkpoint')); }); ctx.globalAlpha = 1;
  { const gx = FINISH.x + FINISH.w / 2, gk = STAGE.gateImg || 'gate', gw = lw(gk);
    ctx.fillStyle = COL().shadow2; ctx.beginPath(); ctx.ellipse(gx, G + 4, gw * .55, 8, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#9a9aa3'; ctx.strokeStyle = '#3a3a44'; ctx.lineWidth = 3; ctx.beginPath(); ctx.roundRect(gx - gw * .48, G - 8, gw * .96, 14, 5); ctx.fill(); ctx.stroke();
    ctx.drawImage(IMG[gk], gx - gw / 2, G - 4 - lh(gk), gw, lh(gk)); if (STAGE.lockGate && (FINISH.locked || (FINISH.openT || 0) < 1)) drawPortcullis(gx, G - 4 - lh(gk)); }
  coins.filter(c => !c.got && vis(c)).forEach(c => ctx.drawImage(IMG.coin, c.x - lw('coin') / 2, c.y + bob - lh('coin') / 2, lw('coin'), lh('coin')));
  enemies.forEach(e => { if (!e.dormant) drawEnemy(e); });
  bombs.forEach(b => { const cx = b.x + b.w / 2, cy = b.y + b.h / 2, s = 1 + .08 * Math.sin(state.time * (b.t < .8 ? 40 : 18));
    ctx.fillStyle = 'rgba(255,120,0,.12)'; ctx.strokeStyle = 'rgba(255,120,0,.35)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, PARAM.bombR, 0, 7); ctx.fill(); ctx.stroke();
    ctx.save(); ctx.translate(cx, cy); ctx.scale(s, s); ctx.drawImage(IMG.bomb, -b.w / 2, -b.h / 2, b.w, b.h); ctx.restore(); });
  bullets.forEach(b => { const k = b.wp.bullet, w = b.wp.bw, h = lh(k) * w / lw(k); ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.a); ctx.drawImage(IMG[k], -w / 2, -h / 2, w, h); ctx.restore(); });
  drawPlayer();
  booms.forEach(b => { const p = b.t / .45, s = (.55 + .45 * Math.min(1, p * 3)); ctx.save(); ctx.globalAlpha = 1 - p * p; ctx.translate(b.x, b.y); ctx.scale(s, s); ctx.drawImage(IMG.boom, -lw('boom') / 2, -lh('boom') / 2, lw('boom'), lh('boom')); ctx.restore(); });
  parts.forEach(q => { ctx.globalAlpha = Math.max(0, 1 - q.t / q.life); ctx.fillStyle = q.col; ctx.fillRect(q.x - q.size / 2, q.y - q.size / 2, q.size, q.size); ctx.globalAlpha = 1; });
  if (state.debug) { ctx.lineWidth = 2; ctx.strokeStyle = '#f0f'; ctx.strokeRect(P.x, P.y, P.w, P.h); ctx.strokeStyle = '#0ff'; solids.forEach(s => !s.off && ctx.strokeRect(s.x, s.y, s.w, s.h)); ctx.strokeStyle = '#ff0'; oneway.forEach(o => ctx.strokeRect(o.x, o.y, o.w, 4)); ctx.strokeStyle = '#f80'; enemies.forEach(e => ctx.strokeRect(e.x, e.y, e.w, e.h)); }
  ctx.restore();
}

/* ---------- HUD ---------- */
const FONT = 'system-ui, sans-serif';
function pill(x, y, w, h) { ctx.fillStyle = 'rgba(25,40,65,.92)'; ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fill(); }
const mmss = t => String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(Math.floor(t % 60)).padStart(2, '0');
function hud() {
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  pill(12, 12, 392, 40); ctx.fillStyle = '#ff4d5e'; ctx.font = 'bold 22px ' + FONT; ctx.fillText('♥'.repeat(Math.max(0, state.lives)), 26, 33);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 15px ' + FONT; ctx.fillText('SKOR ' + String(state.score).padStart(4, '0') + '     STAGE ' + STAGE.nomor + '/' + STAGE_NAMES.length, state.lives > 3 ? 150 : 120, 33);
  pill(VW - 232, 12, 220, 40); const late = state.time > STAGE.target;
  ctx.fillStyle = late ? '#ffb4b4' : '#fff'; ctx.fillText('⏱ ' + mmss(state.time) + ' / ' + mmss(STAGE.target) + (window.IS_TOUCH ? '   ❚❚' : '   ESC'), VW - 218, 33);
  pill(420, 22, 300, 20); const pr = Math.max(0, Math.min(1, P.x / FINISH.x));                       // progres stage
  ctx.fillStyle = '#3d5a7a'; ctx.beginPath(); ctx.roundRect(428, 28, 284, 8, 4); ctx.fill(); ctx.fillStyle = '#5fd36a'; ctx.beginPath(); ctx.roundRect(428, 28, Math.max(8, 284 * pr), 8, 4); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(428 + 284 * pr, 32, 6, 0, 7); ctx.fill();
  const wn = WEAPONS[state.weapons[state.wi]].name, bw = 372 + (state.weapons.length > 1 ? 30 : 0) + (state.shield > 0 ? 70 : 0);
  ctx.save(); if (window.IS_TOUCH) ctx.translate(250, 0);   // layar sentuh: panel digeser ke tengah supaya tidak tertutup tombol
  pill(12, VH - 52, bw, 40); ctx.font = 'bold 17px ' + FONT;
  ctx.drawImage(IMG.bullet, 22, VH - 39, 30, 15); ctx.fillStyle = state.ammo <= 0 ? '#ff7a7a' : '#fff'; ctx.fillText(state.ammo, 58, VH - 32);
  ctx.drawImage(IMG.bomb, 104, VH - 45, 18, 21); ctx.fillStyle = state.bombs <= 0 ? '#ff7a7a' : '#fff'; ctx.fillText(state.bombs + (window.IS_TOUCH ? '' : '  [E]'), 128, VH - 32);
  ctx.drawImage(IMG.coin, 208, VH - 44, 20, 19); ctx.fillStyle = '#fff'; ctx.fillText(state.coins + '/' + STAGE.koinTotal, 234, VH - 32);
  ctx.font = '13px ' + FONT; ctx.fillStyle = '#9fc4ff'; ctx.fillText(wn + (state.weapons.length > 1 && !window.IS_TOUCH ? '  [Q]' : ''), 296, VH - 32);
  if (state.shield > 0) { drawShield(12 + bw - 54, VH - 32, 9); ctx.fillStyle = '#fff'; ctx.font = 'bold 15px ' + FONT; ctx.fillText('x' + state.shield, 12 + bw - 38, VH - 32); }
  ctx.restore();
  ctx.textAlign = 'center';
  const bsr = enemies.find(e => e.boss && e.aggro && (e.state !== 'dead' || e.deadT < 1.2));
  if (state.msgT > 0) { ctx.fillStyle = '#fff'; ctx.font = 'bold 22px ' + FONT; ctx.fillText(state.msg, VW / 2, bsr ? 148 : 100); }
  const hz = STAGE.hints.find(h => P.x >= h[0] && P.x < h[1]);
  if (hz) { ctx.font = 'bold 14px ' + FONT; const w = ctx.measureText(hz[2]).width + 28; pill(VW / 2 - w / 2, 56, w, 28); ctx.fillStyle = '#ffe9a8'; ctx.fillText(hz[2], VW / 2, 71); }
  if (bsr) {   // bar nyawa Banteng Raksasa
    const bw = 400, bx = VW / 2 - bw / 2, by = 94, pr = Math.max(0, bsr.hp) / bsr.maxhp; pill(bx - 8, by - 8, bw + 16, 34);
    ctx.fillStyle = '#4a2330'; ctx.beginPath(); ctx.roundRect(bx, by + 8, bw, 12, 6); ctx.fill(); ctx.fillStyle = '#e0453a'; if (pr > 0) { ctx.beginPath(); ctx.roundRect(bx, by + 8, Math.max(10, bw * pr), 12, 6); ctx.fill(); }
    ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 1; for (let i = 1; i < bsr.maxhp; i++) { ctx.beginPath(); ctx.moveTo(bx + bw * i / bsr.maxhp, by + 8); ctx.lineTo(bx + bw * i / bsr.maxhp, by + 20); ctx.stroke(); }
    ctx.fillStyle = '#fff'; ctx.font = 'bold 12px ' + FONT; ctx.fillText('BANTENG RAKSASA  ' + Math.max(0, bsr.hp) + '/' + bsr.maxhp, VW / 2, by + 1);
  }
  ctx.textAlign = 'left';
}

/* ---------- Komponen UI (gaya wireframe: panel krem, tab judul, tombol hijau/putih) ---------- */
const CREAM = '#f8ecd2', BROWN = '#8a5a2b', GREEN = '#7dc241', RED = '#e0453a', YELLOW = '#ffc61a', INK = '#3a2a18';
function btn(label, x, y, w, h, fill, txtc, fn, dis) {            // tombol gaya desain: krem (kayu), hijau, merah, abu (nonaktif)
  const over = !dis && inb(mouse, x, y, w, h), kind = dis ? 'gray' : fill === GREEN ? 'green' : fill === RED ? 'red' : 'cream';
  const C = { cream: ['#f7e8c6', '#e0c595', '#6a4326', '#4a2f16'], green: ['#97dc52', '#5ca62a', '#2f6a14', '#1f3d0b'], red: ['#f06e62', '#c7372c', '#6a1a14', '#ffffff'], gray: ['#dcdcdc', '#b6b6b6', '#808080', '#5a5a5a'] }[kind], r = Math.min(14, h / 2.2);
  const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, C[0]); g.addColorStop(1, C[1]);
  ctx.fillStyle = g; ctx.strokeStyle = C[2]; ctx.lineWidth = 3; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); ctx.stroke();
  if (over) { ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); }
  ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.ellipse(x + h * .5, y + h * .27, h * .26, h * .09, -.2, 0, 7); ctx.fill(); ctx.beginPath(); ctx.ellipse(x + h * .95, y + h * .24, h * .07, h * .05, 0, 0, 7); ctx.fill();   // kilau
  ctx.fillStyle = C[3]; ctx.font = '900 ' + (h < 30 ? 12 : h < 46 ? 16 : 19) + 'px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label, x + w / 2, y + h / 2 + 1);
  buttons.push({ x, y, w, h, fn: dis ? null : () => { sfx('ui_click'); fn(); } });
}
function plate(cx, cy, sx, sy) {                                   // sudut logam dengan paku
  const L = 100, M = 124; ctx.save(); ctx.translate(cx, cy); ctx.scale(sx, sy);
  const g = ctx.createLinearGradient(0, 0, L, M); g.addColorStop(0, '#aaa299'); g.addColorStop(1, '#6a635a'); ctx.fillStyle = g; ctx.strokeStyle = '#37302a'; ctx.lineWidth = 3; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(-8, -8); ctx.lineTo(L, -8); ctx.lineTo(L - 10, 12); ctx.lineTo(14, M - 14); ctx.lineTo(-8, M); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#d3cbc1'; for (const [rx, ry] of [[28, 8], [8, 56]]) { ctx.beginPath(); ctx.arc(rx, ry, 7, 0, 7); ctx.fill(); ctx.stroke(); } ctx.restore();
}
function woodBoard(x, y, w, h) {                                    // papan kayu bergaris serat + 4 sudut logam
  const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#9a6632'); g.addColorStop(1, '#68401c');
  ctx.fillStyle = g; ctx.strokeStyle = '#40230d'; ctx.lineWidth = 5; ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(50,25,8,.26)'; ctx.lineWidth = 2; for (let i = 0; i < 10; i++) { const yy = y + 12 + ((i * 53) % Math.max(20, h - 24)); ctx.beginPath(); ctx.moveTo(x + 8, yy); ctx.lineTo(x + w - 8, yy + ((i % 3) - 1) * 3); ctx.stroke(); }
  plate(x, y, 1, 1); plate(x + w, y, -1, 1); plate(x, y + h, 1, -1); plate(x + w, y + h, -1, -1);
}
function ribbon(cx, ty, text, col) {                                // pita judul (hijau / merah / kuning) dengan ekor di kedua sisi
  const P = col === RED ? ['#e85a4e', '#a82f28', '#5a1511', '#fff'] : col === YELLOW ? ['#ffd23a', '#d9a000', '#7a5a00', '#4a3300'] : ['#72c23e', '#4b9a26', '#2a5a10', '#27340c'];
  ctx.font = '900 ' + (text.length > 10 ? 22 : 30) + 'px ' + FONT; const w = Math.max(190, ctx.measureText(text).width + 70), h = 46, x = cx - w / 2;
  ctx.lineJoin = 'round'; ctx.lineWidth = 3; ctx.strokeStyle = P[2];
  for (const sx of [-1, 1]) { const ex = cx + sx * (w / 2 + 6); ctx.fillStyle = P[1]; ctx.beginPath(); ctx.moveTo(ex - sx * 26, ty + 14); ctx.lineTo(ex + sx * 30, ty + 14); ctx.lineTo(ex + sx * 18, ty + 36); ctx.lineTo(ex + sx * 30, ty + 58); ctx.lineTo(ex - sx * 26, ty + 58); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  const g = ctx.createLinearGradient(0, ty, 0, ty + h); g.addColorStop(0, P[0]); g.addColorStop(1, P[1]);
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x, ty + 8); ctx.quadraticCurveTo(cx, ty - 14, x + w, ty + 8); ctx.lineTo(x + w, ty + h); ctx.quadraticCurveTo(cx, ty + h - 12, x, ty + h); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = P[3]; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, cx, ty + 26);
}
function panel(w, h, tab, tabCol, opt = {}) {                       // papan kayu + panel krem + pita judul; mengembalikan y atas panel krem
  const x = (VW - w) / 2, y = opt.y ?? (VH - h) / 2 + 8, pad = 20, strip = opt.strip || 0;
  woodBoard(x - pad, y - pad, w + pad * 2, h + pad * 2 + strip);
  ctx.fillStyle = CREAM; ctx.strokeStyle = '#5a3a1c'; ctx.lineWidth = 5; ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fill(); ctx.stroke();
  if (tab) ribbon(VW / 2, y - pad - 28, tab, tabCol);
  return y;
}
const dim = a => { ctx.fillStyle = 'rgba(25,35,50,' + a + ')'; ctx.fillRect(0, 0, VW, VH); };
const txt = (t, x, y, size, col, align = 'center', weight = 'bold') => { ctx.fillStyle = col; ctx.font = weight + ' ' + size + 'px ' + FONT; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillText(t, x, y); };
function drawHeart(cx, cy, s, col) { ctx.fillStyle = col; ctx.strokeStyle = '#7a1520'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx, cy + s * .9); ctx.bezierCurveTo(cx - s * 1.6, cy - s * .2, cx - s * .8, cy - s * 1.2, cx, cy - s * .4); ctx.bezierCurveTo(cx + s * .8, cy - s * 1.2, cx + s * 1.6, cy - s * .2, cx, cy + s * .9); ctx.fill(); ctx.stroke(); }
function drawShield(cx, cy, s) { ctx.fillStyle = '#4aa3e0'; ctx.strokeStyle = '#1f5f94'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx, cy - s * 1.1); ctx.lineTo(cx + s, cy - s * .7); ctx.lineTo(cx + s, cy + s * .1); ctx.quadraticCurveTo(cx + s, cy + s, cx, cy + s * 1.3); ctx.quadraticCurveTo(cx - s, cy + s, cx - s, cy + s * .1); ctx.lineTo(cx - s, cy - s * .7); ctx.closePath(); ctx.fill(); ctx.stroke(); }
function shopIcon(id, cx, cy) {
  if (id === 'boots') { ctx.fillStyle = '#f5b700'; ctx.strokeStyle = '#8a5a00'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx + 3, cy - 14); ctx.lineTo(cx - 9, cy + 2); ctx.lineTo(cx - 1, cy + 2); ctx.lineTo(cx - 4, cy + 14); ctx.lineTo(cx + 10, cy - 3); ctx.lineTo(cx + 2, cy - 3); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  else if (id === 'jump') { ctx.strokeStyle = '#3b9e3b'; ctx.lineWidth = 4; ctx.lineCap = 'round'; for (const dy of [-6, 6]) { ctx.beginPath(); ctx.moveTo(cx - 10, cy + dy + 5); ctx.lineTo(cx, cy + dy - 5); ctx.lineTo(cx + 10, cy + dy + 5); ctx.stroke(); } ctx.lineCap = 'butt'; }
  else if (id === 'shield') drawShield(cx, cy, 11);
  else if (id === 'heart') drawHeart(cx, cy - 1, 10, '#ff4d5e');
  else { const k = id === 'sling' ? 'sling' : 'freezeGun', s = Math.min(32 / lw(k), 32 / lh(k)); ctx.drawImage(IMG[k], cx - lw(k) * s / 2, cy - lh(k) * s / 2, lw(k) * s, lh(k) * s); }
}
function speakerBtn() {
  const x = VW - 54, y = 12, on = !SAVE.vol.mute, g = ctx.createLinearGradient(0, y, 0, y + 40); g.addColorStop(0, '#a46c36'); g.addColorStop(1, '#704520');
  ctx.fillStyle = g; ctx.strokeStyle = '#40230d'; ctx.lineWidth = 3; ctx.beginPath(); ctx.roundRect(x, y, 40, 40, 10); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#f7e8c6'; ctx.beginPath(); ctx.moveTo(x + 9, y + 15); ctx.lineTo(x + 16, y + 15); ctx.lineTo(x + 23, y + 8); ctx.lineTo(x + 23, y + 32); ctx.lineTo(x + 16, y + 25); ctx.lineTo(x + 9, y + 25); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = on ? '#f7e8c6' : '#ff8a80'; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.beginPath();
  if (on) { ctx.arc(x + 23, y + 20, 6, -1, 1); ctx.moveTo(x + 29, y + 11); ctx.arc(x + 23, y + 20, 12, -.8, .8); } else { ctx.moveTo(x + 27, y + 14); ctx.lineTo(x + 35, y + 26); ctx.moveTo(x + 35, y + 14); ctx.lineTo(x + 27, y + 26); }
  ctx.stroke(); ctx.lineCap = 'butt'; buttons.push({ x, y, w: 40, h: 40, fn: () => { toggleMute(); } });
}
function slider(label, x, y, w, key) {
  txt(label, x, y, 15, INK, 'left'); const tx = x + 90, tw = w - 90, v = SAVE.vol[key];
  ctx.fillStyle = '#cdbd9d'; ctx.beginPath(); ctx.roundRect(tx, y - 4, tw, 8, 4); ctx.fill(); ctx.fillStyle = GREEN; ctx.beginPath(); ctx.roundRect(tx, y - 4, Math.max(8, tw * v), 8, 4); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.strokeStyle = '#5a3a1a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(tx + tw * v, y, 9, 0, 7); ctx.fill(); ctx.stroke(); sliders.push({ x: tx, y: y - 14, w: tw, h: 28, key });
}
function groundStrip() {                                                   // tanah rumput + batu oranye dari sprite asli (tajam)
  const w = 200, h = lh('groundFull') * w / lw('groundFull'); ctx.fillStyle = '#a2542a'; ctx.fillRect(0, 448 + h - 8, VW, VH);
  for (let x = -10; x < VW; x += w) ctx.drawImage(IMG.groundFull, x, 448, w + 1, h);
}
function backdrop(kind) {      // Start/Menu/Shop dll: latar cerah + tanah. Hanya Start Screen yang menampilkan pemain, banteng, dan bom
  const bg = kind === 'dim' ? IMG.bg : IMG.bgVivid; cam.x = 300 + Math.sin(performance.now() / 4000) * 200; cam.y = LH - VH;
  const bw = bg.width * VH / bg.height; ctx.drawImage(bg, -(cam.x / (LW - VW)) * (bw - VW), 0, bw, VH);
  groundStrip();
  if (kind === 'dim') { dim(.62); return; }
  if (kind !== 'start') return;
  const t = performance.now() / 1000, f = Math.floor(t * 6) % 4;
  { const w = 130, h = lh('rubble') * w / lw('rubble'); ctx.drawImage(IMG.rubble, 492 - w / 2, 460 - h, w, h); }                       // reruntuhan papan & batu
  { const w = 56, h = lh('bombHD') * w / lw('bombHD'); ctx.drawImage(IMG.bombHD, 492 - w / 2, 442 - h, w, h);                           // bom di atasnya, sumbu berkedip
    if (Math.floor(t * 12) % 2) { ctx.fillStyle = '#ffd34a'; ctx.beginPath(); ctx.arc(498, 442 - h - 3, 4, 0, 7); ctx.fill(); } }
  strip('walkHD', f, WALKHD.cw, WALKHD.ch, WALKHD.ax, 240, 458 - Math.abs(Math.sin(t * 6 * Math.PI / 2)) * 3, 1, 0.5);                        // pemain berjalan di tempat
  strip('bullHD', f, BULLHD.cw, BULLHD.ch, BULLHD.cw / 2, 765, 460, -1, 1 / 3);                                                              // banteng menghadap pemain
}
function logo(cx, y, w) { const h = lh('titleLogo') * w / lw('titleLogo'); ctx.drawImage(IMG.titleLogo, cx - w / 2, y, w, h); return h; }

/* ---------- Layar ---------- */
function drawStart() {
  backdrop('start'); logo(VW / 2, 60, 376);
  const pulse = .78 + .22 * Math.sin(performance.now() / 500), w = 272, x = VW / 2 - w / 2, y = 314;      // tulisan "tekan tombol apa saja" dalam kapsul putih lembut
  ctx.save(); ctx.shadowColor = 'rgba(255,255,255,.9)'; ctx.shadowBlur = 14; ctx.fillStyle = 'rgba(255,255,255,' + (.7 * pulse + .1) + ')'; ctx.beginPath(); ctx.roundRect(x, y, w, 38, 19); ctx.fill(); ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(x, y, w, 38, 19); ctx.stroke();
  txt(window.IS_TOUCH ? 'Sentuh layar untuk mulai' : 'Tekan tombol apa saja untuk mulai', VW / 2, y + 20, 15, '#2a2a2a');
}
function drawMenu() {
  backdrop('menu'); speakerBtn(); logo(VW / 2, 10, 236);
  const bx = VW / 2 - 118; btn('MULAI', bx, 158, 236, 50, GREEN, '#fff', beginRun); btn('PENGATURAN', bx, 220, 236, 50, '#fff', INK, () => state.scene = 'settings');
  btn('SKOR & PROFIL', bx, 282, 236, 50, '#fff', INK, () => state.scene = 'profile'); btn('KELUAR', bx, 344, 236, 50, '#fff', INK, () => state.scene = 'exitconfirm');
}
function drawShop() {
  backdrop('plain'); const y = panel(660, 274, 'SHOP', GREEN, { y: 90, strip: 96 }), px = VW / 2 - 330;
  const lbl = 'KOIN ' + SAVE.coins; ctx.font = '900 20px ' + FONT; const lw2 = ctx.measureText(lbl).width;                  // saldo koin di kanan atas
  ctx.drawImage(IMG.coin, px + 660 - 28 - lw2 - 36, y + 12, 28, 26); txt(lbl, px + 660 - 28, y + 26, 20, '#4a2f16', 'right', '900');
  SHOP.forEach((it, i) => {
    const cx = px + 28 + (i % 3) * 206, cy = y + 52 + Math.floor(i / 3) * 108, own = it.stack ? false : SAVE.owned[it.id], afford = SAVE.coins >= it.price;
    ctx.fillStyle = '#f3e1bd'; ctx.strokeStyle = '#6a4326'; ctx.lineWidth = 3; ctx.beginPath(); ctx.roundRect(cx, cy, 192, 96, 10); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#d9bd8c'; ctx.strokeStyle = '#8a6a3c'; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(cx + 10, cy + 12, 46, 46, 6); ctx.fill(); ctx.stroke(); shopIcon(it.id, cx + 33, cy + 35);
    txt(it.name, cx + 66, cy + 24, 15, '#4a2f16', 'left', '900'); txt(it.desc, cx + 66, cy + 44, 11, '#5a4326', 'left', 'normal');
    if (it.stack && SAVE.owned.shield > 0) txt('Punya: ' + SAVE.owned.shield, cx + 66, cy + 60, 11, '#2a6aa8', 'left');
    ctx.drawImage(IMG.coin, cx + 12, cy + 68, 18, 17); txt(String(it.price), cx + 36, cy + 77, 15, '#4a2f16', 'left', '900');
    btn(own ? 'DIMILIKI' : 'BELI', cx + 96, cy + 62, 86, 26, own ? '#ddd' : GREEN, '#fff', () => buy(it), own || !afford);
  });
  btn('KEMBALI', px + 28, y + 274 + 20, 170, 54, '#fff', INK, goMenu); btn('MULAI STAGE', px + 660 - 28 - 200, y + 274 + 20, 200, 54, GREEN, '#fff', startGame);
}
function drawCoinTotal(rx, y, label = 'KOIN') { txt(label + ' ' + SAVE.coins, rx, y, 16, INK, 'right'); const w = ctx.measureText(label + ' ' + SAVE.coins).width; ctx.drawImage(IMG.coin, rx - w - 26, y - 10, 20, 19); }
function buy(it) {
  if (SAVE.coins < it.price) return; SAVE.coins -= it.price;
  if (it.stack) SAVE.owned.shield += 3; else SAVE.owned[it.id] = true;
  persist(); sfx('shop_buy');
}
function drawSettings() {
  backdrop('plain'); const y = panel(540, 350, 'PENGATURAN', GREEN), x = VW / 2 - 220;
  slider('Musik', x, y + 60, 440, 'music'); slider('SFX', x, y + 100, 440, 'sfx');
  txt(window.IS_TOUCH ? 'Mute' : 'Mute (M)', x, y + 142, 15, INK, 'left'); const on = SAVE.vol.mute, tx = x + 90;
  ctx.fillStyle = on ? GREEN : '#cdbd9d'; ctx.strokeStyle = '#5a3a1a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(tx, y + 130, 48, 24, 12); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(tx + (on ? 36 : 12), y + 142, 9, 0, 7); ctx.fill(); ctx.stroke();
  buttons.push({ x: tx, y: y + 126, w: 48, h: 32, fn: toggleMute });
  ctx.fillStyle = '#fffaf0'; ctx.strokeStyle = '#8a5a2b'; ctx.beginPath(); ctx.roundRect(x - 10, y + 176, 460, 76, 8); ctx.fill(); ctx.stroke();
  txt('Panduan Kontrol', VW / 2, y + 192, 13, INK); txt(window.IS_TOUCH ? '◀ ▶ jalan  |  ⤒ lompat  |  Tombol tembak: tahan & geser untuk bidik' : 'A/D jalan  |  Spasi lompat  |  Mouse bidik  |  Klik kiri tembak  |  E bom', VW / 2, y + 214, 12, '#5a4a2a', 'center', 'normal'); txt(window.IS_TOUCH ? '▼ turun dari platform  |  Tombol bom  |  Tombol ganti senjata  |  ❚❚ jeda' : 'S/↓ turun dari platform  |  Q ganti senjata  |  Esc jeda  |  M mute', VW / 2, y + 234, 12, '#5a4a2a', 'center', 'normal');
  const armed = state.resetArmed > performance.now();
  btn(armed ? 'KLIK LAGI: HAPUS' : 'RESET DATA', x - 10, y + 276, 190, 40, armed ? '#ffd0cc' : '#fff', INK, () => { if (armed) { SAVE = defSave(); persist(); applyVol(); state.resetArmed = 0; } else state.resetArmed = performance.now() + 3000; });
  btn('KEMBALI', x + 270, y + 276, 180, 40, GREEN, '#fff', goMenu);
}
function drawProfile() {
  backdrop('plain'); const y = panel(540, 380, 'SKOR & PROFIL', GREEN), x = VW / 2 - 230;
  txt('HIGH SCORE', x, y + 50, 14, INK, 'left'); txt(String(SAVE.high).padStart(4, '0'), x + 120, y + 50, 26, INK, 'left'); drawCoinTotal(VW / 2 + 230, y + 50, 'TOTAL KOIN');
  for (let i = 1; i <= 5; i++) {
    const ry = y + 84 + (i - 1) * 40; ctx.fillStyle = '#fffaf0'; ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(x, ry, 460, 32, 8); ctx.fill(); ctx.stroke();
    txt('Stage ' + i + ' · ' + STAGE_NAMES[i - 1], x + 12, ry + 16, 13, i <= AVAILABLE_STAGES ? INK : '#9a8a6a', 'left');
    const st = SAVE.stars[i] || 0; for (let k = 0; k < 3; k++) txt('★', x + 215 + k * 26, ry + 16, 22, k < st ? YELLOW : '#cdbd9d');
    txt('Terbaik ' + String(SAVE.best[i] || 0).padStart(4, '0'), x + 448, ry + 16, 12, INK, 'right');
  }
  btn('KEMBALI', VW / 2 - 70, y + 304, 140, 40, GREEN, '#fff', goMenu);
}
function drawExit() { backdrop('plain'); const y = panel(380, 160, null); txt('Keluar dari game?', VW / 2, y + 48, 20, INK); btn('YA', VW / 2 - 130, y + 90, 120, 42, RED, '#fff', () => { persist(); state.scene = 'thanks'; music(null); }); btn('BATAL', VW / 2 + 10, y + 90, 120, 42, '#fff', INK, goMenu); }
function drawThanks() { backdrop('plain'); const y = panel(480, 130, null); txt('TERIMA KASIH SUDAH BERMAIN!', VW / 2, y + 44, 20, INK); txt('Data tersimpan. Kamu bisa menutup tab ini.', VW / 2, y + 84, 14, '#5a4a2a', 'center', 'normal'); }
function drawPause() { dim(.6); const y = panel(320, 220, 'PAUSE', GREEN); btn('KEMBALI MAIN', VW / 2 - 110, y + 50, 220, 44, GREEN, '#fff', togglePause); btn('KELUAR KE MENU', VW / 2 - 110, y + 106, 220, 44, '#fff', INK, goMenu); txt('Timer dan musuh berhenti.', VW / 2, y + 180, 12, '#6a5a3a', 'center', 'normal'); }
function drawGameOver() {
  dim(.55); const y = panel(420, 290, 'GAME OVER', RED); txt('NYAWA HABIS', VW / 2, y + 62, 18, INK); txt('SKOR ' + String(state.score).padStart(4, '0'), VW / 2, y + 108, 30, INK);
  btn('ULANGI STAGE', VW / 2 - 130, y + 150, 260, 44, GREEN, '#fff', startGame); btn('KEMBALI KE MENU', VW / 2 - 130, y + 206, 260, 44, '#fff', INK, goMenu);
}
function drawStars(n, cy, size) { for (let i = 0; i < 3; i++) txt('★', VW / 2 + (i - 1) * size * 1.25, cy, size, i < n ? YELLOW : '#b9a98a'); }
function recordPill(y) { ctx.fillStyle = YELLOW; ctx.strokeStyle = '#8a5a00'; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(VW / 2 - 70, y - 12, 140, 24, 12); ctx.fill(); ctx.stroke(); txt('REKOR BARU!', VW / 2, y, 12, INK); }
function drawComplete() {
  dim(.55); const r = state.result, y = panel(460, 370, 'STAGE COMPLETE', GREEN); drawStars(r.stars, y + 62, 44);
  txt('SKOR ' + String(state.score).padStart(4, '0'), VW / 2, y + 118, 28, INK); txt('Stage ' + STAGE.nomor + ' · ' + STAGE.nama, VW / 2, y + 92, 13, '#6a5a3a', 'center', 'normal'); txt('KOIN ' + state.coins + '/' + STAGE.koinTotal + '   ·   WAKTU ' + mmss(state.time), VW / 2, y + 152, 15, INK);
  txt(r.bonus ? 'BONUS KECEPATAN +' + r.bonus : 'Belum cepat (target ' + mmss(STAGE.target) + ')', VW / 2, y + 180, 14, r.bonus ? '#2a7a2a' : '#7a5a3a');
  if (r.record) recordPill(y + 212); else txt('HIGH SCORE ' + r.high, VW / 2, y + 212, 13, '#5a4a2a');
  btn('LANJUT', VW / 2 - 110, y + 250, 220, 44, GREEN, '#fff', afterComplete);
  btn('KEMBALI KE MENU', VW / 2 - 110, y + 304, 220, 40, '#fff', INK, goMenu);
}
function drawVictory() {
  dim(.6); const r = state.result, y = panel(440, 340, 'VICTORY!', YELLOW); txt('Kamu berhasil kabur dari wilayah liar!', VW / 2, y + 46, 14, INK); drawStars(r.stars, y + 96, 44);
  const V = state.victory || { total: state.score, record: r.record }; txt('SKOR AKHIR ' + V.total, VW / 2, y + 150, 24, INK); txt('HIGH SCORE ' + SAVE.high, VW / 2, y + 184, 14, '#5a4a2a'); if (V.record) recordPill(y + 216);
  btn('KEMBALI KE MENU', VW / 2 - 120, y + 260, 240, 44, GREEN, '#fff', goMenu);
}
function render() {
  fitCanvas(); ctx.setTransform(CS, 0, 0, CS, 0, 0); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  buttons = []; sliders = [];
  const sc = state.scene;
  if (sc === 'start') return drawStart(); if (sc === 'menu') return drawMenu(); if (sc === 'shop') return drawShop(); if (sc === 'settings') return drawSettings();
  if (sc === 'profile') return drawProfile(); if (sc === 'exitconfirm') return drawExit(); if (sc === 'thanks') return drawThanks();
  drawWorld(); hud();
  if (sc === 'play' && state.paused) drawPause(); if (sc === 'gameover') drawGameOver(); if (sc === 'complete') drawComplete(); if (sc === 'victory') drawVictory();
}

/* ---------- Game loop (langkah waktu tetap 60 Hz) ---------- */
const STEP = 1 / 60; let last = 0, accT = 0;
function loop(now) {
  const dt = Math.min((now - last) / 1000, 0.1); last = now; accT += dt;
  while (accT >= STEP) { update(STEP); accT -= STEP; }
  if (state.scene === 'play' && !state.paused) updateCamera(dt, false);
  render(); requestAnimationFrame(loop);
}
loadAll().then(() => { resetStage(); state.scene = 'start'; requestAnimationFrame(t => { last = t; loop(t); }); });
