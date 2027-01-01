/* ============================================================
   CRYPTO EMPIRE v2 — Open World + Shops + PHP-Account-System
   Dual-Mode: Offline (localStorage) oder Online (server/api.php)
   ============================================================ */
'use strict';

/* Sicherheitsnetz: falls alter Browser-Cache noch den Querformat-Hinweis enthält → entfernen */
(function () {
  const kill = () => {
    const rh = document.getElementById('rotateHint');
    if (rh) { rh.remove(); console.log('rotateHint (Cache) entfernt'); }
  };
  kill();
  document.addEventListener('DOMContentLoaded', kill);
})();

/* ---------------- Kataloge ---------------- */

const COINS = [
  // Blue Chips — stabil, langsam, solide
  { sym:'BTQ',  name:'Bitquartz',  base:60000,  vol:0.004,  drift:0.00025, mineMult:1.00, color:'#f7931a', cat:'Blue Chip' },
  { sym:'ETR',  name:'Etherium',   base:3500,   vol:0.006,  drift:0.00030, mineMult:1.12, color:'#8fa7ff', cat:'Blue Chip' },
  { sym:'STBL', name:'StableCoin', base:1,      vol:0.0006, drift:0,       mineMult:0.80, color:'#2fd573', cat:'Stable' },
  // Growth — mittelvolatil, gutes Mining
  { sym:'SOLR', name:'Solarana',   base:120,    vol:0.011,  drift:0.00040, mineMult:1.30, color:'#20e3b2', cat:'Growth' },
  { sym:'AXLR', name:'Axelarion',  base:42,     vol:0.013,  drift:0.00045, mineMult:1.38, color:'#c77dff', cat:'Growth' },
  { sym:'RNKR', name:'Ronkoin',    base:8.5,    vol:0.015,  drift:0.00035, mineMult:1.45, color:'#4da3ff', cat:'Growth' },
  { sym:'LNKW', name:'LinkWave',   base:15,     vol:0.010,  drift:0.00028, mineMult:1.25, color:'#2a5adf', cat:'Growth' },
  // Memecoins — Casino! Extrem volatil, aber Mining-Jackpot
  { sym:'DOGZ', name:'DogeZilla',  base:0.08,   vol:0.020,  drift:0.00020, mineMult:1.75, color:'#ffc94d', cat:'Meme' },
  { sym:'PEPZ', name:'PepeZap',    base:0.0031, vol:0.028,  drift:0.00018, mineMult:1.90, color:'#3fd54d', cat:'Meme' },
  { sym:'FROG', name:'FrogCoin',   base:0.00042,vol:0.034,  drift:0.00015, mineMult:2.10, color:'#8fd54d', cat:'Meme' },
];
const CPUS = [
  { name:'Alter D420 (Dual-Core)', cost:0,    hash:0  },
  { name:'Ryzor 5 5600X',          cost:300,  hash:5  },
  { name:'Ryzor 7 7800X3D',        cost:700,  hash:12 },
  { name:'Threadstorm PRO 64',     cost:2000, hash:30 },
];
const RAMS = [
  { name:'8 GB DDR4',  cost:0,    hash:0 },
  { name:'16 GB DDR4', cost:150,  hash:1 },
  { name:'32 GB DDR5', cost:400,  hash:3 },
  { name:'64 GB DDR5', cost:1000, hash:8 },
];
const PSUS = [
  { name:'450 W Bronze', cost:0,    watts:450  },
  { name:'750 W Gold',   cost:250,  watts:750  },
  { name:'1200 W Plat',  cost:600,  watts:1200 },
  { name:'2000 W Titan', cost:1500, watts:2000 },
];
const GPUS = [
  { name:'Keine',    cost:0,    hash:0,   watts:0   },
  { name:'GT 710',   cost:80,   hash:2,   watts:25  },
  { name:'GTX 1660', cost:450,  hash:32,  watts:120 },
  { name:'RTX 3070', cost:1200, hash:95,  watts:220 },
  { name:'RTX 4090', cost:2500, hash:280, watts:450 },
];
const BUILDINGS = {
  rack:      { name:'Server-Rack',          cost:15000,  hash:800,  power:3200,  sub:'48 HE, 8 GPUs, eigene Kühlung' },
  container: { name:'Datacenter-Container', cost:150000, hash:6000, power:24000, sub:'Immersion-Cooling, 20 GPUs' },
};
const GRID_UPGRADES = [
  { name:'Stromnetz Stufe 1 — billigerer Strom',    cost:25000 },
  { name:'Stromnetz Stufe 2 — Solardach',           cost:60000 },
  { name:'Stromnetz Stufe 3 — eigenes Kraftwerk',   cost:150000 },
];
const GRID_FACTOR = [1, 0.65, 0.4, 0.2];
const FEE = 0.005;
const INCOME_PER_MH = 0.02;
const POWER_COST_PER_W = 0.00015;
const GOAL_HASH = 100000;
const GOAL_WEALTH = 10000000;

/* ---------------- API-Layer (PHP-Backend) ---------------- */

const API = {
  url: 'server/api.php',
  online: false,
  user: null,
  async ping() {
    try {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), 3000);
      const r = await fetch(this.url + '?action=ping', { signal: ctl.signal, credentials:'same-origin' });
      clearTimeout(t);
      if (!r.ok) return false;
      const d = await r.json();
      this.online = !!(d && d.online);
      this.user = d.user || null;
      return this.online;
    } catch (e) { this.online = false; this.user = null; return false; }
  },
  async post(action, data) {
    const r = await fetch(this.url + '?action=' + action, {
      method:'POST', credentials:'same-origin',
      headers:{ 'Content-Type':'application/json' },
      body: JSON.stringify(data || {}),
    });
    return r.json();
  },
  async get(action) {
    const r = await fetch(this.url + '?action=' + action, { credentials:'same-origin' });
    return r.json();
  },
};

/* ---------------- Spielzustand ---------------- */

let state = null;
let market = null;   // Kurse: { sym: {price, hist[], trend, trendLeft} }

function freshMarket() {
  const m = {};
  for (const c of COINS) m[c.sym] = { price:c.base, hist:[c.base], trend:0, trendLeft:0 };
  return m;
}
function freshState() {
  return {
    money: 500, coins: {}, minedCoin: 'BTQ', gridLevel: 0, rigSeq: 1, playSeconds: 0,
    wallet: { addr:{}, txns: [] }, hw: false, tutorial: { step:0, claimed:false },
    garage: [], activeCar: -1, weapon: false, weaponLvl: 0, settings: { news:true, tut:true },
    bank: 0, penthouse: false, admin: false,
    employees: 0, houses: [], furniture: [],
    rigs: [ { id:0, name:'Starter-PC', starter:true,
      parts:{ cpu:0, ram:0, psu:0, gpu:1, count:1 }, hash:3, power:90 } ],
    buildings: [],
  };
}
function holdings(sym) {
  if (!state.coins[sym]) state.coins[sym] = { hold:0, avg:0 };
  return state.coins[sym];
}

/* ---------------- Wallet-System ---------------- */

function ensureWallet() {
  if (!state.wallet) state.wallet = { addr:{}, txns:[] };
  if (!state.wallet.addr) state.wallet.addr = {};
  if (!state.wallet.txns) state.wallet.txns = [];
}
function walletAddr(sym) {
  ensureWallet();
  if (!state.wallet.addr[sym]) {
    let hex = '';
    for (let i = 0; i < 12; i++) hex += '0123456789abcdef'[Math.floor(Math.random()*16)];
    state.wallet.addr[sym] = 'cx1' + hex;
  }
  return state.wallet.addr[sym];
}
function addTxn(type, sym, units, usd, price) {
  ensureWallet();
  state.wallet.txns.unshift({ t: Date.now(), type, sym, units:+units.toFixed(6), usd:+usd.toFixed(2), price:+price.toFixed(2) });
  if (state.wallet.txns.length > 40) state.wallet.txns.length = 40;
}
const TXN_ICON = { buy:'📈 Kauf', sell:'📉 Verkauf', mining:'⛏️ Mining', hack:'💀 Hack' };

/* ---------------- Tutorial ---------------- */

const TUT_STEPS = [
  'Öffne das Terminal an deinem Starter-PC (E)',
  'Kaufe deinen ersten Coin (Taste T oder an der Börse)',
  'Baue im TechMart einen Mining-PC (Taste B am Shop)',
  'Kaufe im Bauamt ein Server-Rack',
  'Kaufe die Hardware-Wallet im TechMart (Schutz vor Hacks)',
];
function ensureTut() {
  if (!state.tutorial) state.tutorial = { step:0, claimed:false };
}
function tutCheck() {
  ensureTut();
  const t = state.tutorial;
  if (t.claimed) return;
  const done = [
    true,                                  // Schritt 0: Terminal geöffnet (wird dort aufgerufen)
    state.wallet && state.wallet.txns.some(tx => tx.type === 'buy'),
    state.rigs.length > 1,
    state.buildings.length > 0,
    !!state.hw,
  ];
  while (t.step < TUT_STEPS.length && done[t.step]) {
    t.step++;
    if (t.step < TUT_STEPS.length) toast('✅ Tutorial: ' + TUT_STEPS[t.step], 'gold');
  }
  if (t.step >= TUT_STEPS.length && !t.claimed) {
    t.claimed = true;
    state.money += 1000;
    toast('🎓 Tutorial abgeschlossen! +$1.000 Belohnung', 'green');
  }
}
function tutRender() {
  ensureTut();
  if (state.settings && !state.settings.tut) { $('tutBox').classList.add('hidden'); return; }
  const t = state.tutorial;
  const box = $('tutBox');
  if (!box) return;
  if (t.claimed) { box.classList.add('hidden'); return; }
  box.classList.remove('hidden');
  let html = '<div class="tutTitle">🎓 Tutorial</div>';
  TUT_STEPS.forEach((s, i) => {
    html += '<div class="tutStep ' + (i < t.step ? 'done' : i === t.step ? 'cur' : '') + '">'
      + (i < t.step ? '✓ ' : '→ ') + s + '</div>';
  });
  box.innerHTML = html;
}

/* ---------------- Three.js Grundgerüst ---------------- */

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x2b3a5c);
scene.fog = new THREE.Fog(0x2b3a5c, 70, 380);
const camera = new THREE.PerspectiveCamera(72, innerWidth/innerHeight, 0.1, 700);
const renderer = new THREE.WebGLRenderer({ antialias:true });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.35;
renderer.domElement.id = 'gl';
document.body.prepend(renderer.domElement);
addEventListener('resize', () => {
  camera.aspect = innerWidth/innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
const hemi = new THREE.HemisphereLight(0xbfd6ff, 0x1a1a22, 0.7);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff2d8, 1.4);
sun.position.set(40, 80, 30);
scene.add(sun);

/* ---------------- Helfer ---------------- */

const $ = id => document.getElementById(id);
// Shim: Bei altem Browser-Cache fehlen evtl. neue HTML-Elemente —
// statt dass das ganze Skript abstürzt, gibt es dann unsichtbare Platzhalter.
const __realGetById = document.getElementById.bind(document);
document.getElementById = function (id) {
  const el = __realGetById(id);
  if (el) return el;
  const ph = document.createElement('div');
  ph.id = id; ph.style.display = 'none';
  document.body.appendChild(ph);
  return ph;
};
function fmtMoney(v) {
  const neg = v < 0; v = Math.abs(v);
  let s;
  if (v >= 1e9) s = (v/1e9).toFixed(2)+' Mrd';
  else if (v >= 1e6) s = (v/1e6).toFixed(2)+' Mio';
  else if (v >= 1e4) s = Math.round(v).toLocaleString('de-DE');
  else s = v.toLocaleString('de-DE', { minimumFractionDigits:2, maximumFractionDigits:2 });
  return (neg?'-':'') + '$' + s;
}
function fmtPrice(v) {
  if (v >= 1000) return '$'+Math.round(v).toLocaleString('de-DE');
  if (v >= 1) return '$'+v.toFixed(2);
  return '$'+v.toFixed(4);
}
function fmtHash(mh) {
  if (mh >= 1000) return (mh/1000).toFixed(1)+' GH/s';
  return mh.toFixed(1)+' MH/s';
}
function toast(txt, cls) {
  const box = $('toasts');
  const el = document.createElement('div');
  el.className = 'toast ' + (cls||'');
  el.textContent = txt;
  box.appendChild(el);
  setTimeout(() => { el.style.opacity='0'; el.style.transition='opacity .4s'; }, 3400);
  setTimeout(() => el.remove(), 3900);
  while (box.children.length > 4) box.firstChild.remove();
}
function setNews(txt) { $('newsItem').textContent = txt; }
function mat(color, opts) { return new THREE.MeshLambertMaterial(Object.assign({ color }, opts||{})); }
function box(w, h, d, m) { return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); }
function windowTexture(litColor) {
  const cv = document.createElement('canvas');
  cv.width = 128; cv.height = 256;
  const g = cv.getContext('2d');
  g.fillStyle = '#10131b'; g.fillRect(0, 0, 128, 256);
  for (let y = 6; y < 250; y += 18)
    for (let x = 8; x < 120; x += 22) {
      const lit = Math.random() < 0.45;
      g.fillStyle = lit ? (Math.random() < 0.5 ? litColor : '#fff3c4') : '#33405e';
      g.fillRect(x, y, 14, 10);
    }
  return new THREE.CanvasTexture(cv);
}
function signTexture(title, sub, color) {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 128;
  const g = cv.getContext('2d');
  g.fillStyle = '#05070c'; g.fillRect(0, 0, 512, 128);
  g.strokeStyle = color; g.lineWidth = 6; g.strokeRect(6, 6, 500, 116);
  g.fillStyle = color; g.font = 'bold 52px Arial'; g.textAlign = 'center';
  g.fillText(title, 256, 58);
  g.fillStyle = '#7d8798'; g.font = '24px Arial';
  g.fillText(sub, 256, 100);
  return new THREE.CanvasTexture(cv);
}

/* ---------------- Open World (groß) ---------------- */

const worldGroup = new THREE.Group();
scene.add(worldGroup);
const ledMats = [];
let boardCtx = null, boardTex = null;

/* Shop-Positionen — gleichmäßig über alle Stadtviertel verteilt */
const SHOP = {
  techmart: { x:-30, z:-38,  name:'TechMart',      color:'#4da3ff', tab:'build',  label:'Hardware kaufen (PC bauen)' },
  boerse:   { x: 90, z: 22,  name:'BÖRSE',         color:'#ffc94d', tab:'trade',  label:'Kryptowährungen handeln' },
  bauamt:   { x:-90, z: 22,  name:'BAUAMT',        color:'#2fd573', tab:'estate', label:'Racks, Container & Stromnetz kaufen' },
  autohaus: { x:150, z:-38,  name:'AUTOHAUS',      color:'#ff7d95', tab:'garage', label:'Autos kaufen & fahren' },
  bank:     { x: 90, z:142,  name:'BANK',          color:'#34d399', tab:'bank',   label:'Konto: Einzahlen, Zinsen kassieren' },
  waffen:   { x:150, z:142,  name:'WAFFENSHOP',    color:'#ff5d5d', tab:'weapons', label:'Waffen für Multiplayer-Duelle kaufen' },
};
const WEAPONS = [
  { name:'Paintball-Marker', cost:1500,  pay:50,  range:20, icon:'🎨', desc:'Einstiegsmodell — Treffer zahlt dir $50. Reichweite 20 m.' },
  { name:'Nerf-Blaster',     cost:5000,  pay:120, range:28, icon:'🔫', desc:'Mehr Schmerz, mehr Kasse — Treffer zahlt $120. Reichweite 28 m.' },
  { name:'Laser-Blaster',    cost:15000, pay:300, range:40, icon:'⚡', desc:'Profi-Ausrüstung — Treffer zahlt $300. Reichweite 40 m.' },
];
const PENTHOUSE_POS = { x:-30, z:142 };
const CARS = [
  { name:'Rostlaube 500',  cost:2000,  speed:10, color:0xb0a23a },
  { name:'Straßenblitz',   cost:8000,  speed:15, color:0x3a8ab0 },
  { name:'Hyperion GT',    cost:25000, speed:22, color:0xd03a6a },
];
const starterPCPos = new THREE.Vector3(-8, 0, -4);
const BOARD_POS = new THREE.Vector3(14, 0, 12);

/* ---------- Hitboxen / Kollision ---------- */
const colliders = [];
function addCollider(x, z, w, d) {
  colliders.push({ x0:x-w/2, x1:x+w/2, z0:z-d/2, z1:z+d/2 });
}
function resolveCollisions() {
  const R = 0.45;
  for (const c of colliders) {
    if (player.x > c.x0-R && player.x < c.x1+R && player.z > c.z0-R && player.z < c.z1+R) {
      const dxl = player.x - (c.x0-R), dxr = (c.x1+R) - player.x;
      const dzl = player.z - (c.z0-R), dzr = (c.z1+R) - player.z;
      const m = Math.min(dxl, dxr, dzl, dzr);
      if (m === dxl) player.x = c.x0 - R;
      else if (m === dxr) player.x = c.x1 + R;
      else if (m === dzl) player.z = c.z0 - R;
      else player.z = c.z1 + R;
    }
  }
}

/* Straßenraster (Modul-Scope: auch für NPCs) */
const ROADS_X = [-150, -90, -30, 30, 90, 150];
const ROADS_Z = [-98, -38, 22, 82, 142];

function buildWorld() {
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(800, 800), mat(0x455060));
  ground.rotation.x = -Math.PI/2;
  worldGroup.add(ground);

  /* Straßenraster */
  const roadM = mat(0x2e3542);
  for (const z of ROADS_Z) {
    const r = new THREE.Mesh(new THREE.PlaneGeometry(700, 10), roadM);
    r.rotation.x = -Math.PI/2; r.position.set(0, 0.02, z);
    worldGroup.add(r);
    for (let x = -330; x < 330; x += 12) {
      const l = box(6, 0.01, 0.35, mat(0x8a92a5)); l.position.set(x, 0.03, z); worldGroup.add(l);
    }
  }
  for (const x of ROADS_X) {
    const r = new THREE.Mesh(new THREE.PlaneGeometry(10, 700), roadM);
    r.rotation.x = -Math.PI/2; r.position.set(x, 0.02, 0);
    worldGroup.add(r);
  }

  /* Stadtkulisse: Blöcke zwischen den Straßen — fröhliche Pastellfarben */
  const bldColors = [0xf2a48c, 0x8fc3f2, 0x9fd89f, 0xf2d98c, 0xd0a4f2, 0x8fd8d2, 0xf2a4c4];
  const blockX = [-180, -120, -60, 60, 120, 180];
  const blockZ = [-168, -108, -68, -8, 52, 112, 172];
  for (const bx of blockX) {
    for (const bz of blockZ) {
      if (Math.abs(bx) < 45 && bz === -8) continue;      // Basis+Shops frei
      if (bx === -180 && bz === 52) { buildPark(bx, bz); continue; }  // Park
      // Freihalten der Shop-Grundstücke (keine Überlappung mit Ladenwänden)
      let nearShop = false;
      for (const key of Object.keys(SHOP)) {
        const s = SHOP[key];
        if (Math.abs(bx - s.x) < 55 && Math.abs(bz - (s.z + 5)) < 55) { nearShop = true; break; }
      }
      if (nearShop) continue;
      const n = 2 + Math.floor(Math.random()*3);
      for (let i = 0; i < n; i++) {
        const h = 10 + Math.random()*48;
        const w = 14 + Math.random()*18, d = 14 + Math.random()*18;
        const b = box(w, h, d, new THREE.MeshLambertMaterial({
          color: bldColors[Math.floor(Math.random()*bldColors.length)],
          map: windowTexture(Math.random()<0.5 ? '#ffd98a' : '#9adcff'),
        }));
        b.position.set(bx + (Math.random()-0.5)*26, h/2, bz + (Math.random()-0.5)*26);
        worldGroup.add(b);
        addCollider(b.position.x, b.position.z, w, d);   // Hitbox: Stadthaus
      }
    }
  }

  /* Basis (unverändert am Ursprung) */
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(30, 20), mat(0x4a5264));
  pad.rotation.x = -Math.PI/2; pad.position.set(0, 0.04, 0);
  worldGroup.add(pad);
  const fenceM = mat(0x5a6478);
  const addFence = (x, z, w, d) => { const f = box(w, 1.6, d, fenceM); f.position.set(x, 0.8, z); worldGroup.add(f); addCollider(x, z, w, d); };
  addFence(0, -10, 30, 0.3);
  addFence(-15, 0, 0.3, 20);
  addFence(15, 0, 0.3, 20);
  addFence(-9.5, 10, 11, 0.3);
  addFence(9.5, 10, 11, 0.3);

  /* Shops an der Nord-Straße */
  for (const key of Object.keys(SHOP)) buildShop(key);

  /* Parkende Autos für Leben */
  const carColors = [0xb03a3a, 0x3a6ab0, 0x3ab06a, 0xb0a23a, 0x8a8a92];
  for (let i = 0; i < 16; i++) {
    const alongX = Math.random() < 0.5;
    const road = alongX ? ROADS_Z[Math.floor(Math.random()*ROADS_Z.length)] : ROADS_X[Math.floor(Math.random()*ROADS_X.length)];
    const t = -260 + Math.random()*520;
    const car = new THREE.Group();
    const c = carColors[i % carColors.length];
    const bodyC = box(4.2, 0.9, 1.9, mat(c)); bodyC.position.y = 0.55;
    const cab = box(2.2, 0.7, 1.7, mat(0x101318)); cab.position.set(-0.2, 1.3, 0);
    car.add(bodyC, cab);
    if (alongX) { car.position.set(t, 0, road + 2.6); car.rotation.y = Math.PI/2; addCollider(t, road + 2.6, 1.9, 4.2); }
    else { car.position.set(road + 2.6, 0, t); addCollider(road + 2.6, t, 4.2, 1.9); }
    worldGroup.add(car);
  }

  /* Straßenlaternen */
  for (let x = -300; x <= 300; x += 40) {
    for (const z of [17.2, 26.8]) {
      const pole = box(0.15, 5, 0.15, mat(0x2a2d35)); pole.position.set(x, 2.5, z);
      const head = box(0.7, 0.15, 0.3, new THREE.MeshBasicMaterial({ color:0xffe9b0 }));
      head.position.set(x, 5, z);
      worldGroup.add(pole, head);
    }
  }

  buildStarterDesk();
  buildMarketBoard();
}

function buildPark(bx, bz) {
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(50, 50), mat(0x58b85c));
  grass.rotation.x = -Math.PI/2; grass.position.set(bx, 0.03, bz);
  worldGroup.add(grass);
  for (let i = 0; i < 14; i++) {
    const tx = bx + (Math.random()-0.5)*40, tz = bz + (Math.random()-0.5)*40;
    const trunk = box(0.4, 2.2, 0.4, mat(0x7a5c3a)); trunk.position.set(tx, 1.1, tz);
    const crown = new THREE.Mesh(new THREE.ConeGeometry(1.8, 4, 7), mat(0x3f9142));
    crown.position.set(tx, 4, tz);
    worldGroup.add(trunk, crown);
  }
}

function buildShop(key) {
  const s = SHOP[key];
  const g = new THREE.Group();
  const wallC = new THREE.Color(s.color).lerp(new THREE.Color(0xffffff), 0.45);
  const wallM = mat(wallC.getHex());
  const W = 14, D = 10, H = 8, T = 0.35;
  /* Begehbare Wände mit Türlücke vorne in der Mitte */
  const back  = box(W, H, T, wallM); back.position.set(0, H/2, -D/2);
  const left  = box(T, H, D, wallM); left.position.set(-W/2, H/2, 0);
  const right = box(T, H, D, wallM); right.position.set(W/2, H/2, 0);
  const gap = 3.2;
  const segW = (W - gap) / 2;
  const frontL = box(segW, H, T, wallM); frontL.position.set(-(gap/2 + segW/2), H/2, D/2);
  const frontR = box(segW, H, T, wallM); frontR.position.set(gap/2 + segW/2, H/2, D/2);
  const lintel = box(gap, H - 3.4, T, wallM); lintel.position.set(0, 3.4 + (H - 3.4)/2, D/2);
  const roof = box(W + 0.6, 0.4, D + 0.6, mat(0xf2f2f2)); roof.position.y = H + 0.2;
  const door = box(2.2, 3.2, 0.15, mat(0x0c0e14)); door.position.set(0, 1.6, D/2 + 0.1);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(10, 2.5),
    new THREE.MeshBasicMaterial({ map: signTexture(s.name, '— Einkaufen —', s.color) }));
  sign.position.set(0, 6.6, D/2 + 0.13);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.25),
    new THREE.MeshBasicMaterial({ color: s.color }));
  glow.position.set(0, 3.5, D/2 + 0.11);
  /* Innenraum: Boden, Theke, Regale, Deckenlicht, Kassierer */
  const floor = box(W - 0.7, 0.06, D - 0.7, mat(0x22262f)); floor.position.y = 0.05;
  const counter = box(5.5, 1.05, 1.1, mat(0x3c4250)); counter.position.set(-3, 0.55, -3);
  const counterTop = box(5.8, 0.1, 1.3, mat(s.color)); counterTop.position.set(-3, 1.12, -3);
  const shelf1 = box(4.5, 0.5, 1, mat(0x2a2f3a)); shelf1.position.set(4, 0.3, -4);
  const shelf2 = shelf1.clone(); shelf2.position.set(4, 0.9, -4);
  const shelf3 = box(1, 2.2, 4.5, mat(0x2a2f3a)); shelf3.position.set(6.2, 1.1, 1);
  const ceilGlow = new THREE.Mesh(new THREE.PlaneGeometry(W - 2, D - 2),
    new THREE.MeshBasicMaterial({ color: s.color, transparent: true, opacity: 0.08 }));
  ceilGlow.rotation.x = Math.PI/2; ceilGlow.position.y = H - 0.5;
  const cashier = buildWorkerMesh(0x2fa864);
  cashier.position.set(-3, 0, -4.2);
  g.add(back, left, right, frontL, frontR, lintel, roof, door, sign, glow,
        floor, counter, counterTop, shelf1, shelf2, shelf3, ceilGlow, cashier);
  g.position.set(s.x, 0, s.z + 5);
  worldGroup.add(g);
  /* Hitboxen: jede Wand einzeln, Türlücke bleibt frei — Laden ist begehbar! */
  const gx = s.x, gz = s.z + 5;
  addCollider(gx, gz - D/2, W, T);                    // Rückwand
  addCollider(gx - W/2, gz, T, D);                    // links
  addCollider(gx + W/2, gz, T, D);                    // rechts
  addCollider(gx - (gap/2 + segW/2), gz + D/2, segW, T);   // vorne links
  addCollider(gx + (gap/2 + segW/2), gz + D/2, segW, T);   // vorne rechts
  addCollider(gx - 3, gz - 3, 5.5, 1.1);              // Theke
  addCollider(gx + 4, gz - 4, 4.5, 1);                // Regal
  addCollider(gx + 6.2, gz + 1, 1, 4.5);              // Seitenregal
}

function buildStarterDesk() {
  const g = new THREE.Group();
  const desk = box(2.2, 0.08, 1.0, mat(0x5a4632)); desk.position.y = 0.75;
  const legL = box(0.08, 0.75, 0.9, mat(0x3a2e22)); legL.position.set(-1, 0.37, 0);
  const legR = legL.clone(); legR.position.x = 1;
  const mon = box(0.9, 0.55, 0.06, mat(0x101318)); mon.position.set(-0.3, 1.12, -0.25);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.47),
    new THREE.MeshBasicMaterial({ color:0x39d98a }));
  screen.position.set(-0.3, 1.12, -0.215);
  const tower = box(0.35, 0.8, 0.7, mat(0x181c24)); tower.position.set(0.6, 1.15, -0.1);
  const led = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.1),
    new THREE.MeshBasicMaterial({ color:0x4da3ff }));
  led.position.set(0.6, 1.35, 0.26);
  g.add(desk, legL, legR, mon, screen, tower, led);
  g.position.copy(starterPCPos);
  g.rotation.y = 0.5;
  worldGroup.add(g);
}

function buildMarketBoard() {
  const g = new THREE.Group();
  const postM = mat(0x2a2d35);
  const p1 = box(0.2, 3.4, 0.2, postM); p1.position.set(-1.8, 1.7, 0);
  const p2 = p1.clone(); p2.position.x = 1.8;
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 256;
  boardCtx = cv.getContext('2d');
  boardTex = new THREE.CanvasTexture(cv);
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 2.1),
    new THREE.MeshBasicMaterial({ map: boardTex }));
  panel.position.y = 3.2;
  const frame = box(4.4, 2.3, 0.15, mat(0x0c0e14));
  frame.position.set(0, 3.2, -0.06);
  g.add(p1, p2, frame, panel);
  g.position.copy(BOARD_POS);
  g.rotation.y = Math.PI;
  worldGroup.add(g);
  drawBoard();
}

function drawBoard() {
  if (!boardCtx || !market) return;
  const g = boardCtx;
  g.fillStyle = '#05070c'; g.fillRect(0, 0, 512, 256);
  g.fillStyle = '#ffc94d'; g.font = 'bold 26px monospace';
  g.fillText('CRYPTO EXCHANGE · 10 MARKTE', 16, 34);
  const colX = [16, 264];
  COINS.forEach((c, i) => {
    const m = market[c.sym];
    const col = Math.floor(i / 5), row = i % 5;
    const x = colX[col], y = 66 + row * 40;
    g.fillStyle = c.color; g.font = 'bold 20px monospace';
    g.fillText(c.sym, x, y);
    g.fillStyle = '#d7dce6'; g.font = '18px monospace';
    g.fillText(fmtPrice(m.price), x + 74, y);
    const h = m.hist;
    const chg = h.length > 60 ? (m.price / h[h.length-61] - 1) * 100 : 0;
    g.fillStyle = chg >= 0 ? '#2fd573' : '#ff5d5d'; g.font = 'bold 17px monospace';
    g.fillText((chg>=0?'▲+':'▼') + chg.toFixed(1) + '%', x, y + 20);
    // Mini-Sparkline
    const hh = h.slice(-40);
    if (hh.length > 1) {
      let mn = Math.min(...hh), mx = Math.max(...hh);
      if (mx - mn < mx * 0.001) mx = mn * 1.001 + 1e-9;
      g.strokeStyle = chg >= 0 ? '#2fd57399' : '#ff5d5d99';
      g.lineWidth = 1.5;
      g.beginPath();
      hh.forEach((v, j) => {
        const sx = x + 96 + (j / (hh.length - 1)) * 70;
        const sy = y + 18 - ((v - mn) / (mx - mn)) * 16;
        j === 0 ? g.moveTo(sx, sy) : g.lineTo(sx, sy);
      });
      g.stroke();
    }
  });
  boardTex.needsUpdate = true;
}

/* ---------------- Platzierung ---------------- */

function rigSlot(i) { return { x: -10.5 + (i % 7) * 3.3, z: -1.5 + Math.floor(i / 7) * 2.6, rot: 0 }; }
function rackSlot(i) { return { x: -12 + (i % 5) * 3.4, z: -15 - Math.floor(i / 5) * 3.4, rot: 0 }; }
function containerSlot(i) { return { x: 42 + (i % 3) * 9, z: -8 - Math.floor(i / 3) * 9, rot: Math.PI/2 }; }

function buildRigMesh(rig, slot) {
  const g = new THREE.Group();
  const nGpu = rig.parts.gpu > 0 ? rig.parts.count : 0;
  const chassis = box(1.5, 0.75, 0.75, mat(0x14181f)); chassis.position.y = 0.42;
  g.add(chassis);
  for (let i = 0; i < nGpu; i++) {
    const y = 0.28 + i * 0.13;
    const gpu = box(1.3, 0.09, 0.6, mat(0x22262f));
    gpu.position.set(0, y, 0.05);
    const stripe = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.05),
      new THREE.MeshBasicMaterial({ color: rig.parts.gpu >= 4 ? 0xff5db0 : 0x4da3ff }));
    stripe.position.set(0, y + 0.02, 0.36);
    g.add(gpu, stripe);
  }
  const ledM = new THREE.MeshBasicMaterial({ color:0x2fd573 });
  const led = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.09), ledM);
  led.position.set(0.6, 0.72, 0.39);
  g.add(led);
  ledMats.push({ m: ledM, off: Math.random()*10 });
  g.position.set(slot.x, 0, slot.z);
  g.rotation.y = slot.rot + (Math.random()-0.5)*0.08;
  worldGroup.add(g);
  return g;
}
function buildRackMesh(slot) {
  const g = new THREE.Group();
  const cab = box(0.9, 2.2, 1.2, mat(0x101318)); cab.position.y = 1.1;
  g.add(cab);
  for (let i = 0; i < 6; i++) {
    const ledM = new THREE.MeshBasicMaterial({ color: Math.random()<0.7 ? 0x2fd573 : 0xffc94d });
    const led = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.06), ledM);
    led.position.set(0, 0.5 + i*0.3, 0.62);
    g.add(led);
    ledMats.push({ m: ledM, off: Math.random()*10 });
  }
  g.position.set(slot.x, 0, slot.z);
  worldGroup.add(g);
  return g;
}
function buildContainerMesh(slot) {
  const g = new THREE.Group();
  const body = box(6, 2.6, 2.5, mat(0x2e4a3a)); body.position.y = 1.3;
  g.add(body);
  const door = box(0.1, 2.2, 2.1, mat(0x1b2e24)); door.position.set(3.0, 1.3, 0);
  g.add(door);
  for (let i = 0; i < 3; i++) {
    const ac = box(0.9, 0.4, 0.9, mat(0x3c4250));
    ac.position.set(-2 + i*2, 2.8, 0);
    g.add(ac);
  }
  const ledM = new THREE.MeshBasicMaterial({ color:0x2fd573 });
  const led = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.12), ledM);
  led.position.set(3.06, 2.0, 0.6);
  g.add(led);
  ledMats.push({ m: ledM, off: Math.random()*10 });
  g.position.set(slot.x, 0, slot.z);
  g.rotation.y = slot.rot;
  worldGroup.add(g);
  return g;
}

function rebuildAllMeshes() {
  for (const c of [...worldGroup.children]) {
    if (c.userData.dynamic) worldGroup.remove(c);
  }
  ledMats.length = 0;
  if (!rebuildAllMeshes._static) {
    rebuildAllMeshes._static = true;
    buildStarterDesk(); buildMarketBoard();
  }
  state.rigs.forEach((rig, i) => {
    if (rig.starter) return;
    rig.mesh = buildRigMesh(rig, rigSlot(i - 1));
    rig.mesh.userData.dynamic = true;
  });
  state.buildings.forEach((b, i) => {
    const slot = b.type === 'rack' ? rackSlot(i) : containerSlot(i);
    b.mesh = b.type === 'rack' ? buildRackMesh(slot) : buildContainerMesh(slot);
    b.mesh.userData.dynamic = true;
  });
  spawnHouseMeshes(false);
  spawnWorkers();
  if (state.penthouse) spawnPenthouseMesh();
}

/* ---------------- Spieler & Steuerung ---------------- */

const player = { x:0, z:6, yaw:Math.PI, pitch:0, y:1.65, vy:0, onGround:true };
function tryJump() {
  if (terminalOpen || player.onGround === false) return;
  player.vy = 6;
  player.onGround = false;
}
const keys = {};
let pointerLocked = false;
let terminalOpen = false;
let termFrom = 'pc';   // wo wurde das Terminal geöffnet

document.addEventListener('pointerlockchange', () => {
  pointerLocked = document.pointerLockElement === renderer.domElement;
});
addEventListener('keydown', e => {
  keys[e.code] = true;
  if ($('menu').classList.contains('hidden') === false) return;
  if (e.code === 'Space') { e.preventDefault(); tryJump(); }
  if (e.code === 'KeyE') tryInteract();
  if (e.code === 'KeyT') togglePhone();
  if (e.code === 'KeyB') tryShopKey();
  if (e.code === 'KeyM') toggleMap();
  if (e.code === 'KeyF') tryShoot();
  if (e.code === 'KeyL' && !terminalOpen && !$('phone').classList.contains('up')) openTerminal('mp', 'pc');
  if (e.code === 'Escape') {
    if (terminalOpen) closeTerminal();
    else if ($('phone').classList.contains('up')) $('phone').classList.remove('up');
    else if ($('mapOverlay').classList.contains('hidden') === false) $('mapOverlay').classList.add('hidden');
    else togglePause();
  }
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('mousemove', e => {
  if (!pointerLocked) return;
  player.yaw -= e.movementX * 0.0023;
  player.pitch -= e.movementY * 0.0023;
  player.pitch = Math.max(-1.45, Math.min(1.45, player.pitch));
});
renderer.domElement.addEventListener('click', () => {
  if (!terminalOpen && $('menu').classList.contains('hidden') && !IS_TOUCH) {
    renderer.domElement.requestPointerLock();
  }
});
function wantLock() { if (!IS_TOUCH) renderer.domElement.requestPointerLock(); }

/* ---------- Touch-Steuerung (Handy/Tablet) ---------- */
const IS_TOUCH = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
const joy = { active:false, id:null, dx:0, dy:0 };
let sprintToggle = false;
let lookTouchId = null, lastLook = null;

if (IS_TOUCH) {
  $('touchUI').classList.remove('hidden');
  const zone = $('joyZone'), knob = $('joyKnob');
  const joyMove = e => {
    for (const t of e.changedTouches) {
      if (t.identifier !== joy.id) continue;
      const r = zone.getBoundingClientRect();
      const cx = r.left + r.width/2, cy = r.top + r.height/2;
      let dx = t.clientX - cx, dy = t.clientY - cy;
      const max = r.width/2, len = Math.hypot(dx, dy) || 1;
      if (len > max) { dx = dx/len*max; dy = dy/len*max; }
      joy.dx = dx/max; joy.dy = dy/max;
      knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
    }
    e.preventDefault();
  };
  zone.addEventListener('touchstart', e => {
    joy.id = e.changedTouches[0].identifier; joy.active = true; joyMove(e);
  }, { passive:false });
  zone.addEventListener('touchmove', joyMove, { passive:false });
  const joyEnd = e => {
    for (const t of e.changedTouches) if (t.identifier === joy.id) {
      joy.active = false; joy.dx = joy.dy = 0;
      knob.style.transform = 'translate(0,0)';
    }
  };
  zone.addEventListener('touchend', joyEnd);
  zone.addEventListener('touchcancel', joyEnd);

  renderer.domElement.addEventListener('touchstart', e => {
    const t = e.changedTouches[0];
    lookTouchId = t.identifier;
    lastLook = { x:t.clientX, y:t.clientY };
  }, { passive:true });
  renderer.domElement.addEventListener('touchmove', e => {
    for (const t of e.changedTouches) {
      if (t.identifier !== lookTouchId) continue;
      player.yaw   -= (t.clientX - lastLook.x) * 0.006;
      player.pitch -= (t.clientY - lastLook.y) * 0.006;
      player.pitch = Math.max(-1.45, Math.min(1.45, player.pitch));
      lastLook = { x:t.clientX, y:t.clientY };
    }
  }, { passive:true });
  renderer.domElement.addEventListener('touchend', () => { lookTouchId = null; });

  $('btnJump').onclick = () => tryJump();
  $('btnE').onclick = () => { if (!terminalOpen) tryInteract(); };
  const bMap = $('btnMap');
  if (bMap) bMap.onclick = () => {
    if (!terminalOpen && $('menu').classList.contains('hidden') && !$('phone').classList.contains('up')) toggleMap();
  };
  const bShoot = $('btnShoot');
  if (bShoot) bShoot.onclick = () => { if (!terminalOpen && $('menu').classList.contains('hidden')) tryShoot(); };
  const bMp = $('btnMp');
  if (bMp) bMp.onclick = () => {
    if (!terminalOpen && $('menu').classList.contains('hidden') && !$('phone').classList.contains('up')) openTerminal('mp', 'pc');
  };
  $('btnT').onclick = () => togglePhone();
  $('btnB').onclick = () => tryShopKey();
  $('btnRun').onclick = () => {
    sprintToggle = !sprintToggle;
    $('btnRun').classList.toggle('on', sprintToggle);
  };
}

function updatePlayer(dt) {
  if (paused) return;
  if (terminalOpen || $('menu').classList.contains('hidden') === false) return;
  if (driving >= 0) { updateDriving(dt); return; }
  const sp = (keys['ShiftLeft'] || keys['ShiftRight'] || sprintToggle) ? 11 : 5.2;
  let dx = 0, dz = 0;
  if (keys['KeyW']) dz -= 1;
  if (keys['KeyS']) dz += 1;
  if (keys['KeyA']) dx -= 1;
  if (keys['KeyD']) dx += 1;
  if (joy.active) { dx += joy.dx; dz += joy.dy; }
  if (dx || dz) {
    const len = Math.hypot(dx, dz);
    dx /= len; dz /= len;
    const sin = Math.sin(player.yaw), cos = Math.cos(player.yaw);
    player.x += (dx * cos + dz * sin) * sp * dt;
    player.z += (dz * cos - dx * sin) * sp * dt;
  }
  player.x = Math.max(-340, Math.min(340, player.x));
  player.z = Math.max(-340, Math.min(340, player.z));
  resolveCollisions();
  // Sprung-Physik
  if (!player.onGround || player.y > 1.65) {
    player.vy -= 15 * dt;
    player.y += player.vy * dt;
    if (player.y <= 1.65) { player.y = 1.65; player.vy = 0; player.onGround = true; }
  }
  camera.position.set(player.x, player.y, player.z);
  camera.rotation.set(0, 0, 0);
  camera.rotateY(player.yaw);
  camera.rotateX(player.pitch);
}

/* ---------------- Interaktion ---------------- */

function shopPos(key) { return new THREE.Vector3(SHOP[key].x, 0, SHOP[key].z + 1); }
const interactables = [
  { pos: starterPCPos,            r: 3,   label: 'Terminal öffnen (Anlagen)', tab:'rigs',   from:'pc' },
  { pos: BOARD_POS,               r: 3.5, label: 'Börsen-Board ansehen',      tab:'trade',  from:'boerse' },
  { pos: shopPos('techmart'),     r: 5,   label: 'TechMart betreten',         tab:'build',  from:'techmart' },
  { pos: shopPos('boerse'),       r: 5,   label: 'Börse betreten',            tab:'trade',  from:'boerse' },
  { pos: shopPos('bauamt'),       r: 5,   label: 'Bauamt betreten',           tab:'estate', from:'bauamt' },
  { pos: shopPos('autohaus'),     r: 5,   label: 'Autohaus betreten',         tab:'garage', from:'autohaus' },
  { pos: shopPos('bank'),         r: 5,   label: 'Bank betreten',             tab:'bank',   from:'bank' },
];
function penthouseLiftPos() { return new THREE.Vector3(PENTHOUSE_POS.x, 0, PENTHOUSE_POS.z + 12); }
function nearestInteractable() {
  let best = null, bd = 1e9;
  for (const it of interactables) {
    const d = Math.hypot(player.x - it.pos.x, player.z - it.pos.z);
    if (d < it.r && d < bd) { best = it; bd = d; }
  }
  return best;
}
function tryInteract() {
  if (terminalOpen) return;
  // Auto: einsteigen / aussteigen
  if (driving >= 0) { exitCar(); return; }
  const car = nearestCar();
  if (car >= 0) { enterCar(car); return; }
  // Penthouse-Lift
  if (state.penthouse) {
    const lp = penthouseLiftPos();
    if (Math.hypot(player.x - lp.x, player.z - lp.z) < 4) { tryPenthouseLift(); return; }
  }
  const it = nearestInteractable();
  if (it) openTerminal(it.tab, it.from);
}
function tryShopKey() {
  if (terminalOpen) { closeTerminal(); return; }
  for (const key of ['techmart', 'bauamt', 'autohaus', 'bank', 'waffen']) {
    const p = shopPos(key);
    if (Math.hypot(player.x - p.x, player.z - p.z) < 7) {
      openTerminal(SHOP[key].tab, key);
      return;
    }
  }
  toast('🏬 Hardware gibt\'s im TechMart, Gebäude im Bauamt — beide an der Nord-Straße!');
}

/* ---------------- UI: Smartphone ---------------- */

function togglePhone() {
  if (terminalOpen) closeTerminal();
  const p = $('phone');
  p.classList.toggle('up');
  if (p.classList.contains('up')) updatePhone();
}
let phonePage = 'mkt';
$('phTabMkt').onclick = () => { phonePage = 'mkt'; updatePhone(); };
$('phTabWallet').onclick = () => { phonePage = 'wallet'; updatePhone(); };
const phTabMap = $('phTabMap');
if (phTabMap) phTabMap.onclick = () => { phonePage = 'map'; updatePhone(); };
$('phoneClose').onclick = () => $('phone').classList.remove('up');
$('phoneTrade').onclick = () => {
  $('phone').classList.remove('up');
  openTerminal('trade', 'phone');
};
function updatePhone() {
  ensureWallet();
  $('phTabMkt').classList.toggle('on', phonePage === 'mkt');
  $('phTabWallet').classList.toggle('on', phonePage === 'wallet');
  $('phoneMarket').classList.toggle('hidden', phonePage !== 'mkt');
  $('phoneWallet').classList.toggle('hidden', phonePage !== 'wallet');
  const phoneMapEl = $('phoneMap');
  if (phoneMapEl) $('phoneMapWrap').classList.toggle('hidden', phonePage !== 'map');
  if (phonePage === 'map' && phoneMapEl) drawMap(phoneMapEl);
  if (phonePage === 'wallet') {
    let total = 0, rows = '';
    for (const c of COINS) {
      const h = holdings(c.sym), m = market[c.sym];
      const val = h.hold * m.price;
      if (val < 0.0001 && h.hold <= 0) continue;
      total += val;
      rows += '<div class="wrow"><span class="psym" style="color:'+c.color+'">'+c.sym+'</span>'
        + '<span>'+h.hold.toFixed(4)+'</span><span class="gold">'+fmtMoney(val)+'</span></div>';
    }
    $('phoneWalletBody').innerHTML =
      '<div class="wrow" style="border:none"><span>Gesamt</span><b class="gold" style="font-size:14px">'+fmtMoney(total)+'</b></div>'
      + (rows || '<div class="hint">Wallet leer — gib\'s an der Börse!</div>')
      + '<div class="waddr" style="margin-top:8px">'+walletAddr(state.minedCoin)+'</div>';
  } else {
    let rows = '';
    for (const c of COINS) {
      const m = market[c.sym];
      const chg = m.hist.length > 60 ? (m.price / m.hist[m.hist.length-61] - 1) * 100 : 0;
      rows += '<div class="coinrow"><span class="psym" style="color:'+c.color+'">'+c.sym+'</span>'
        + '<span>'+fmtPrice(m.price)+'</span>'
        + '<span class="'+(chg>=0?'green':'red')+'">'+(chg>=0?'+':'')+chg.toFixed(1)+'%</span></div>';
    }
    $('phoneCoins').innerHTML = rows;
    $('phoneNews').innerHTML = newsLog.slice(0, 3).map((n, i) =>
      '<div class="wrow" style="padding:4px 2px"><span class="pnews-item'
      + (i === 0 ? ' fresh' : '') + '">' + n + '</span></div>').join('');
  }
  $('phoneClock').textContent = new Date().toLocaleTimeString('de-DE', { hour:'2-digit', minute:'2-digit' });
}
setInterval(() => { if ($('phone').classList.contains('up')) updatePhone(); }, 2000);

/* ---------------- UI: 3D-PC-Vorschau (visueller PC-Bau) ---------------- */

let pvRenderer = null, pvScene = null, pvCam = null, pvGroup = null;
const GPU_STRIPE = [0x555555, 0x4da3ff, 0x2fd573, 0xffc94d, 0xff5db0];

function initPCPreview(canvas) {
  if (!pvRenderer) {
    pvRenderer = new THREE.WebGLRenderer({ canvas, antialias:true, alpha:true });
    pvScene = new THREE.Scene();
    pvCam = new THREE.PerspectiveCamera(40, canvas.width/canvas.height, 0.1, 50);
    pvCam.position.set(2.4, 1.7, 3.4);
    pvCam.lookAt(0, 0.7, 0);
    pvScene.add(new THREE.HemisphereLight(0xbfd6ff, 0x202030, 1.1));
    const dl = new THREE.DirectionalLight(0xffffff, 0.9);
    dl.position.set(3, 5, 4);
    pvScene.add(dl);
    pvGroup = new THREE.Group();
    pvScene.add(pvGroup);
    pvGroup.rotation.y = 0.6;
  }
}
function pvAdd(mesh, x, y, z) { mesh.position.set(x, y, z); pvGroup.add(mesh); }
function updatePCPreview(parts) {
  if (!pvGroup) return;
  while (pvGroup.children.length) pvGroup.remove(pvGroup.children[0]);
  // Gehäuse: Boden, Rückwand, Front mit LED-Streifen
  pvAdd(box(1.7, 0.08, 1.0, mat(0x14181f)), 0, 0.04, 0);
  pvAdd(box(0.06, 1.05, 1.0, mat(0x1a1f28)), -0.82, 0.55, 0);
  pvAdd(box(0.06, 1.05, 1.0, mat(0x181c24)), 0.82, 0.55, 0);
  const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.05),
    new THREE.MeshBasicMaterial({ color: GPU_STRIPE[parts.gpu] }));
  pvAdd(stripe, 0.845, 0.95, 0);
  // Mainboard + CPU (+ Kühler)
  pvAdd(box(0.05, 0.85, 0.75, mat(0x1e3a2a)), -0.6, 0.6, 0);
  pvAdd(box(0.07, 0.2, 0.2, mat(0x8a8a92)), -0.56, 0.78, -0.1);
  pvAdd(box(0.09, 0.28, 0.28, mat(0x3c4250)), -0.56, 0.78, -0.1); // Kühler
  // RAM-Riegel (Anzahl nach Stufe)
  const nRam = 1 + parts.ram;
  for (let i = 0; i < nRam; i++) {
    pvAdd(box(0.03, 0.3, 0.07, mat(0x22262f)), -0.58, 0.75, 0.08 + i*0.11);
  }
  // GPUs (gestapelt, mit leuchtender Seitenkante)
  for (let i = 0; i < parts.count; i++) {
    const y = 0.32 + i*0.15;
    if (parts.gpu > 0) {
      pvAdd(box(1.35, 0.1, 0.4, mat(0x22262f)), 0.05, y, 0.12);
      const edge = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.06),
        new THREE.MeshBasicMaterial({ color: GPU_STRIPE[parts.gpu] }));
      pvAdd(edge, 0.05, y + 0.055, 0.12);
    }
  }
  // Netzteil (Größe nach Stufe)
  const psuW = 0.4 + PSUS[parts.psu].watts / 2000 * 0.25;
  pvAdd(box(psuW, 0.3, 0.65, mat(0x2a2d35)), -0.45, 0.2, 0.1);
}

/* ---------------- Marktsimulation ---------------- */

const NEWS_OFF = [
  [1, 'Institutionelle Investoren steigen ein — {C} im Höhenflug!'],
  [1, 'Großer Fonds kauft {C} — Analysten euphorisch.'],
  [1, 'Celeb-Tweet befeuert {C} — Kurs explodiert.'],
  [1, 'Netzwerk-Upgrade von {C} erfolgreicher als erwartet.'],
  [1, '{C}-ETF genehmigt! Wall Street jubelt.'],
  [1, 'Stromkonzern der Stadt akzeptiert jetzt {C} als Zahlungsmittel.'],
  [1, 'Hedgefonds-Chef: "{C} ist das Asset des Jahrzehnts."'],
  [1, 'Neue Mining-Rig-Generation macht {C} populärer denn je.'],
  [1, 'Städtische Kreditbank vergibt Kredite gegen {C}-Sicherheit.'],
  [-1, 'Hackerangriff auf Börse — {C} stürzt ab!', 'hack'],
  [-1, 'Regulierungsbehörde prüft {C} — Unsicherheit wächst.'],
  [-1, 'Whale wirft massive {C}-Menge auf den Markt.'],
  [-1, 'FUD-Welle: {C} unter Druck.'],
  [-1, 'Chef-Entwickler von {C} tritt überraschend zurück.'],
  [-1, 'Börsenaufsicht verhängt Strafe gegen {C}-Foundation.'],
  [-1, 'Gerücht: 51 %-Angriff auf {C}-Netzwerk?'],
  [-1, 'Krypto-YouTube-Kanal verkauft heimlich seine {C}-Position — Community empört.'],
  [-1, 'Strompreise steigen — Miner werfen {C}-Maschinen auf den Markt.'],
];
let newsLog = [];
function setNews(txt) {
  $('newsItem').textContent = txt;
  newsLog.unshift(txt);
  if (newsLog.length > 5) newsLog.length = 5;
}
function hackSteal() {
  if (state.hw) { toast('🔐 Deine Hardware-Wallet hat den Hack abgewehrt!', 'green'); return; }
  let stolenUsd = 0;
  for (const c of COINS) {
    const h = holdings(c.sym);
    const take = h.hold * 0.15;
    if (take > 1e-9) {
      h.hold -= take;
      stolenUsd += take * market[c.sym].price;
      addTxn('hack', c.sym, take, take * market[c.sym].price, market[c.sym].price);
    }
  }
  if (stolenUsd > 0.01) {
    toast('💀 HACKER haben 15 % deiner Coins gestohlen! Kauf dir eine Hardware-Wallet im TechMart!', 'red');
  }
}
let newsTimer = 30;

function randn() {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2*Math.log(u)) * Math.cos(2*Math.PI*v);
}
function localMarketTick() {   // Offline-Modus
  for (const c of COINS) {
    const m = market[c.sym];
    let drift = c.drift;
    if (m.trendLeft > 0) { drift += m.trend; m.trendLeft--; }
    m.price *= Math.exp(drift + c.vol * randn());
    // Seltene Extremereignisse: Pump & Dump (Memecoins öfter!)
    const pPump = c.cat === 'Meme' ? 0.0022 : c.cat === 'Growth' ? 0.0012 : 0.0006;
    if (Math.random() < pPump) {
      const up = Math.random() < 0.5;
      const mag = (0.06 + Math.random() * 0.14) * (up ? 1 : -1);   // ±6…20 % schlagartig
      m.price *= Math.exp(mag);
      m.trend = mag / 40; m.trendLeft = 40;   // Nachzieh-Effekt
      if (up) setNews('🚀 PLÖTZLICHER PUMP: ' + c.sym + ' schießt um ' + Math.round(mag*100) + '% nach oben!');
      else setNews('🔻 CRASH: ' + c.sym + ' stürzt um ' + Math.round(-mag*100) + '% ab!');
    }
    // Mean-Reversion: Kurse driften langsam zur Basis zurück (keine Endlos-Nullen)
    if (m.price > c.base * 4) m.price *= 1 - 0.0008;
    if (m.price < c.base * 0.25) m.price *= 1 + 0.0008;
    if (m.price < c.base * 0.02) m.price = c.base * 0.02;
    m.hist.push(m.price);
    if (m.hist.length > 240) m.hist.shift();
  }
  if (--newsTimer <= 0) {
    newsTimer = 35 + Math.random()*70;
    const c = COINS[Math.floor(Math.random()*COINS.length)];
    const ev = NEWS_OFF[Math.floor(Math.random()*NEWS_OFF.length)];
    const m = market[c.sym];
    m.trend = (0.0025 + Math.random()*0.004) * ev[0];
    m.trendLeft = 30 + Math.floor(Math.random()*30);
    setNews(ev[1].replace('{C}', c.sym + ' (' + c.name + ')'));
    if (ev[2] === 'hack') hackSteal();
  }
}
let pollBusy = false;
async function pollMarket() {   // Online-Modus: Kurse vom Server
  if (pollBusy) return;
  pollBusy = true;
  try {
    const d = await API.get('market');
    if (d.ok) {
      for (const c of COINS) {
        const m = market[c.sym];
        const p = d.coins[c.sym] ? d.coins[c.sym].price : m.price;
        m.price = p;
        m.hist.push(p);
        if (m.hist.length > 240) m.hist.shift();
      }
      setNews(d.news);
    }
  } catch (e) { /* Verbindung weg → weiter mit letzten Kursen */ }
  pollBusy = false;
}

/* ---------------- Mining / Ökonomie ---------------- */

function totalHash() {
  return state.rigs.reduce((a, r) => a + r.hash, 0) +
         state.buildings.reduce((a, b) => a + BUILDINGS[b.type].hash, 0) +
         (state.employees || 0) * EMPLOYEE.hash +
         (state.furniture || []).filter(id => id === 'pc').length;
}
function totalPower() {
  return state.rigs.reduce((a, r) => a + r.power, 0) +
         state.buildings.reduce((a, b) => a + BUILDINGS[b.type].power, 0);
}
function miningTick() {
  const hash = totalHash();
  const mined = COINS.find(c => c.sym === state.minedCoin);
  const pentBonus = state.penthouse ? 1.05 : 1;   // Penthouse: +5 % Statusbonus
  const income = hash * INCOME_PER_MH * mined.mineMult * pentBonus;
  const power = totalPower() * POWER_COST_PER_W * GRID_FACTOR[state.gridLevel];
  const wages = (state.employees || 0) * EMPLOYEE.wage;
  const rent = houseRent();
  state.money += income - power - wages + rent;
  bankTick();
  if (income > 0) {
    const h = holdings(state.minedCoin);
    const units = income / market[state.minedCoin].price;
    h.hold += units;
    miningAcc.units += units;
    miningAcc.usd += income;
  }
  return { income: income + rent, power: power + wages };
}
const miningAcc = { units:0, usd:0, next:60 };   // Mining-Erträge als Wallet-Buchung
setInterval(() => {
  if (!state) return;
  if (miningAcc.units > 0) {
    addTxn('mining', state.minedCoin, miningAcc.units, miningAcc.usd, market[state.minedCoin].price);
    miningAcc.units = 0; miningAcc.usd = 0;
  }
}, 60000);
function depotValue() {
  return COINS.reduce((a, c) => a + holdings(c.sym).hold * market[c.sym].price, 0);
}
function wealth() { return state.money + depotValue(); }

/* ---------------- Bauen (nur in Shops!) ---------------- */

function buildRig(parts) {
  const gpu = GPUS[parts.gpu], cpu = CPUS[parts.cpu], ram = RAMS[parts.ram], psu = PSUS[parts.psu];
  const gpuW = gpu.watts * parts.count;
  let hash = gpu.hash * parts.count + cpu.hash + ram.hash;
  const underpowered = psu.watts < gpuW * 1.2;
  if (underpowered) hash *= 0.5;
  const cost = gpu.cost * parts.count + cpu.cost + ram.cost + psu.cost;
  if (state.money < cost) { toast('❌ Nicht genug Geld!'); return null; }
  state.money -= cost;
  const rig = {
    id: state.rigSeq++, name: 'Rig #' + state.rigSeq, starter: false,
    parts: Object.assign({}, parts), hash: Math.round(hash*10)/10, power: gpuW + 60,
  };
  const slot = rigSlot(state.rigs.filter(r => !r.starter).length);
  rig.mesh = buildRigMesh(rig, slot);
  rig.mesh.userData.dynamic = true;
  state.rigs.push(rig);
  tutCheck();
  toast('🖥️ ' + rig.name + ' gebaut! (' + fmtHash(rig.hash) + ')', 'green');
  return rig;
}
function buyBuilding(type) {
  const def = BUILDINGS[type];
  if (state.money < def.cost) { toast('❌ Nicht genug Geld!'); return; }
  state.money -= def.cost;
  const entry = { type };
  const idx = state.buildings.filter(b => b.type === type).length;
  const slot = type === 'rack' ? rackSlot(idx) : containerSlot(idx);
  entry.mesh = type === 'rack' ? buildRackMesh(slot) : buildContainerMesh(slot);
  entry.mesh.userData.dynamic = true;
  state.buildings.push(entry);
  startConstruction(entry.mesh, type === 'rack' ? 3 : 5);   // Live-Bau!
  tutCheck();
  toast('🏗️ ' + def.name + ' wird gebaut — schau in den Hof, es wächst live!', 'green');
}
function buyGrid() {
  if (state.gridLevel >= GRID_UPGRADES.length) return;
  const up = GRID_UPGRADES[state.gridLevel];
  if (state.money < up.cost) { toast('❌ Nicht genug Geld!'); return; }
  state.money -= up.cost;
  state.gridLevel++;
  toast('⚡ ' + up.name + ' aktiv! Stromkosten gesenkt.', 'green');
}
function sellRig(id) {
  const i = state.rigs.findIndex(r => r.id === id);
  if (i < 0) return;
  const rig = state.rigs[i];
  if (rig.starter) { toast('❌ Der Starter-PC bleibt!'); return; }
  const p = rig.parts;
  const refund = Math.round((GPUS[p.gpu].cost*p.count + CPUS[p.cpu].cost + RAMS[p.ram].cost + PSUS[p.psu].cost) * 0.5);
  state.money += refund;
  if (rig.mesh) worldGroup.remove(rig.mesh);
  state.rigs.splice(i, 1);
  toast('💰 ' + rig.name + ' verkauft (+' + fmtMoney(refund) + ')');
}

/* ---------------- UI: HUD ---------------- */

let hudTimer = 0;
function updateHUD(inc, pow) {
  $('money').children[1].textContent = fmtMoney(state.money);
  $('depot').textContent = fmtMoney(depotValue());
  $('income').textContent = fmtMoney(inc) + '/s';
  $('power').textContent = '-' + fmtMoney(pow) + '/s';
  $('hash').textContent = fmtHash(totalHash());
}

/* ---------------- UI: Terminal ---------------- */

let activeTab = 'trade';
let selectedCoin = 'BTQ';

function toggleTerminal(tab, from) {
  if (terminalOpen && activeTab === tab) { closeTerminal(); return; }
  openTerminal(tab, from);
}
function openTerminal(tab, from) {
  terminalOpen = true;
  activeTab = tab || activeTab;
  termFrom = from || 'pc';
  const locNames = { pc:'Heim-PC', techmart:'TechMart', boerse:'Börse', bauamt:'Bauamt', bank:'Bank', autohaus:'Autohaus', waffen:'Waffenshop', phone:'Handy-App' };
  $('termTitle').textContent = 'CryptoOS 2.0 — ' + (locNames[termFrom] || 'Terminal')
    + (API.online ? ' · Online: ' + API.user : ' · Offline-Modus');
  $('terminal').classList.remove('hidden');
  document.exitPointerLock();
  tutCheck();      // Tutorial-Schritt 0 (Terminal öffnen)
  renderTab();
}
function closeTerminal() {
  terminalOpen = false;
  $('terminal').classList.add('hidden');
  wantLock();
}
$('closeTerm').onclick = closeTerminal;
document.querySelectorAll('.tab').forEach(t => {
  t.onclick = () => { activeTab = t.dataset.tab; renderTab(); };
});

function renderTab() {
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab === activeTab));
  const body = $('termBody');
  if (activeTab === 'trade') renderTrade(body);
  else if (activeTab === 'build') renderBuild(body);
  else if (activeTab === 'estate') renderEstate(body);
  else if (activeTab === 'rigs') renderRigs(body);
  else if (activeTab === 'wallet') renderWallet(body);
  else if (activeTab === 'garage') renderGarage(body);
  else if (activeTab === 'weapons') renderWeapons(body);
  else if (activeTab === 'mp') renderMP(body);
  else if (activeTab === 'bank') renderBank(body);
  else if (activeTab === 'console') renderConsole(body);
  else if (activeTab === 'home') renderHome(body);
  else if (activeTab === 'lb') renderLeaderboard(body);
  else renderHelp(body);
}
function lockedNotice(body, shopName, what) {
  body.innerHTML = '<div class="card" style="text-align:center;padding:40px">'
    + '<h3>🔒 Nur im ' + shopName + '</h3>'
    + '<div class="sub" style="margin:10px 0">' + what + ' kannst du nur dort kaufen.</div>'
    + '<div class="hint">Der ' + shopName + ' steht an der Nord-Straße, auf der anderen '
    + 'Seite deines Hofs — folge der Straße nach Norden.</div></div>';
}

/* --- Markt --- */
function renderTrade(body) {
  let rows = '';
  for (const c of COINS) {
    const m = market[c.sym];
    const h = holdings(c.sym);
    const chg = m.hist.length > 60 ? (m.price / m.hist[m.hist.length-61] - 1) * 100 : 0;
    const cls = chg >= 0 ? 'green' : 'red';
    rows += '<tr data-sym="'+c.sym+'" style="cursor:pointer" class="'+(c.sym===selectedCoin?'sel':'')+'">'
      + '<td><span class="sym" style="color:'+c.color+'">'+c.sym+'</span>'
      + '<span class="tag" style="font-size:9px;padding:1px 6px;margin-left:6px">'+c.cat+'</span><br><span class="name">'+c.name+'</span></td>'
      + '<td>'+fmtPrice(m.price)+'</td>'
      + '<td class="'+cls+'">'+(chg>=0?'+':'')+chg.toFixed(1)+'%</td>'
      + '<td>'+h.hold.toFixed(4)+'<br><span class="name">'+fmtMoney(h.hold*m.price)+'</span></td>'
      + '<td>'
      +   '<input class="amt" id="amt-'+c.sym+'" type="number" min="0" placeholder="$ Betrag">'
      +   '<button class="mini-btn" data-pct="'+c.sym+'|25">25%</button>'
      +   '<button class="mini-btn" data-pct="'+c.sym+'|50">50%</button>'
      +   '<button class="mini-btn" data-pct="'+c.sym+'|100">100%</button>'
      + '</td>'
      + '<td><button class="mini-btn buy" data-buy="'+c.sym+'">Kaufen</button>'
      +   '<button class="mini-btn sell" data-sell="'+c.sym+'">Verkaufen</button></td>'
      + '</tr>';
  }
  const selC = COINS.find(c=>c.sym===selectedCoin);
  body.innerHTML =
    (API.online ? '<div class="hint" style="margin:0 0 10px">🌐 <b class="green">Server-Markt</b> — alle Spieler sehen dieselben Kurse. Trades werden serverseitig geprüft.</div>' : '')
    + '<table class="mkt"><tr><th>Coin</th><th>Kurs</th><th>1h</th><th>Depot</th><th>Betrag ($)</th><th>Handel</th></tr>'
    + rows + '</table>'
    + '<div class="hint">Gebühr: 0,5 % · Zeile anklicken wechselt den Chart.</div>'
    + '<div id="chartWrap"><div id="chartTitle"><span><b style="color:'+selC.color+'">'
    +   selectedCoin+'</b> <span class="name">'+selC.name+'</span></span>'
    +   '<span class="p">'+fmtPrice(market[selectedCoin].price)+'</span></div>'
    +   '<canvas id="chart" width="880" height="220"></canvas></div>';
  body.querySelectorAll('tr[data-sym]').forEach(tr => {
    tr.onclick = e => {
      if (e.target.tagName === 'BUTTON' || e.target.tagName === 'INPUT') return;
      selectedCoin = tr.dataset.sym; renderTab();
    };
  });
  body.querySelectorAll('[data-buy]').forEach(b => b.onclick = () => doTrade(b.dataset.buy, 'buy'));
  body.querySelectorAll('[data-sell]').forEach(b => b.onclick = () => doTrade(b.dataset.sell, 'sell'));
  body.querySelectorAll('[data-pct]').forEach(b => b.onclick = () => {
    const [sym, pct] = b.dataset.pct.split('|');
    const h = holdings(sym);
    const maxVal = Math.max(state.money, h.hold * market[sym].price);
    const v = pct === '100' ? maxVal : maxVal * (+pct/100);
    $('amt-'+sym).value = Math.floor(v);
  });
  drawChart($('chart'), market[selectedCoin].hist, selC.color);
}

async function doTrade(sym, kind) {
  const inp = $('amt-'+sym);
  let amt = parseFloat(inp.value) || 0;
  if (amt <= 0) { toast('❌ Betrag eingeben!'); return; }
  if (API.online) {
    const d = await API.post('trade', { sym, side: kind, usd: amt });
    if (!d.ok) { toast('❌ ' + d.error); return; }
    applyServerState(d.state);
    // Transaktion lokal buchen (Server liefert Kurs zurück)
    const units = kind === 'buy' ? (amt * (1 - FEE)) / d.price : amt / d.price;
    addTxn(kind, sym, units, amt, d.price);
    tutCheck();
    toast((kind === 'buy' ? '📈 ' : '📉 ') + d.msg);
  } else {
    const m = market[sym], h = holdings(sym);
    if (kind === 'buy') {
      const val = Math.min(amt, state.money);
      if (val < 0.01) { toast('❌ Nicht genug Geld!'); return; }
      const units = (val * (1 - FEE)) / m.price;
      h.avg = (h.avg * h.hold + m.price * units) / (h.hold + units);
      h.hold += units;
      state.money -= val;
      addTxn('buy', sym, units, val, m.price);
      tutCheck();
      toast('📈 ' + units.toFixed(4) + ' ' + sym + ' gekauft für ' + fmtMoney(val));
    } else {
      const val = Math.min(amt, h.hold * m.price);
      if (val < 0.01) { toast('❌ Nichts zu verkaufen!'); return; }
      const units = val / m.price;
      h.hold -= units;
      state.money += val * (1 - FEE);
      addTxn('sell', sym, units, val, m.price);
      toast('📉 ' + units.toFixed(4) + ' ' + sym + ' verkauft: +' + fmtMoney(val * (1 - FEE)));
    }
  }
  renderTab();
}

function drawChart(canvas, hist, color) {
  if (!canvas) return;
  const g = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  g.fillStyle = '#0b0e14'; g.fillRect(0, 0, W, H);
  if (!hist || hist.length < 2) return;
  const data = hist.slice(-160);
  let min = Math.min(...data), max = Math.max(...data);
  if (max - min < max * 0.001) max = min * 1.001 + 0.0001;
  const pad = 12;
  const px = i => pad + (i / (data.length - 1)) * (W - pad*2);
  const py = v => H - pad - ((v - min) / (max - min)) * (H - pad*2);
  g.beginPath();
  g.moveTo(px(0), H);
  data.forEach((v, i) => g.lineTo(px(i), py(v)));
  g.lineTo(px(data.length-1), H);
  g.closePath();
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, color + '55'); grad.addColorStop(1, color + '00');
  g.fillStyle = grad; g.fill();
  g.beginPath();
  data.forEach((v, i) => i ? g.lineTo(px(i), py(v)) : g.moveTo(px(i), py(v)));
  g.strokeStyle = color; g.lineWidth = 2; g.stroke();
  g.fillStyle = color;
  g.beginPath(); g.arc(px(data.length-1), py(data[data.length-1]), 4, 0, 7); g.fill();
}

/* --- PC bauen (nur TechMart) --- */
function renderBuild(body) {
  if (termFrom !== 'techmart') { lockedNotice(body, 'TechMart', 'Hardware & neue PCs'); return; }
  const opt = (arr, sel) => arr.map((x, i) =>
    '<option value="'+i+'"'+(i===sel?' selected':'')+'>'+x.name+'</option>').join('');
  body.innerHTML =
    '<div class="card"><h3>🖥️ Neuen Mining-PC zusammenbauen</h3>'
    + '<div class="sub">Wähle Komponenten — mehr GPUs = mehr Hashrate. Das Netzteil muss reichen, sonst drosselt der PC auf 50 %!</div>'
    + '<div class="buildGrid"><div>'
    + '<div class="kv"><b>CPU</b></div><select id="selCpu">'+opt(CPUS, 0)+'</select>'
    + '<div class="kv"><b>RAM</b></div><select id="selRam">'+opt(RAMS, 0)+'</select>'
    + '<div class="kv"><b>Netzteil</b></div><select id="selPsu">'+opt(PSUS, 1)+'</select>'
    + '<div class="kv"><b>GPU-Modell</b></div><select id="selGpu">'+opt(GPUS, 2)+'</select>'
    + '<div class="kv"><b>Anzahl GPUs (0–4)</b></div><select id="selCount">'
    +   [0,1,2,3,4].map(n => '<option value="'+n+'"'+(n===2?' selected':'')+'>'+n+'</option>').join('')
    + '</select>'
    + '</div><div><div class="buildPreview" id="buildPrev"></div>'
    + '<div id="pcPrevWrap"><div class="sub" style="margin:0 0 6px">🔎 Live-Vorschau deines Baus (drehen automatisch)</div>'
    + '<canvas id="pcPrev" width="340" height="200"></canvas></div></div></div>'
    + '<div style="margin-top:12px"><button class="btn primary" id="btnBuild">PC zusammenbauen</button></div></div>'
    + '<div class="card goalbox"><h3>🎯 Ziel: Krypto-Imperium</h3><div class="sub">Erreiche '+fmtHash(GOAL_HASH)+' Hashrate und '+fmtMoney(GOAL_WEALTH)+' Gesamtvermögen.</div>'
    + goalBar('Hashrate', totalHash(), GOAL_HASH, fmtHash)
    + goalBar('Vermögen', wealth(), GOAL_WEALTH, fmtMoney) + '</div>'
    + (state.hw
        ? '<div class="card"><h3>🔐 Hardware-Wallet</h3><div class="sub" style="margin:0"><span class="tag on">AKTIV</span> Deine Coins sind vor Hackerangriffen geschützt.</div></div>'
        : '<div class="card" style="border-color:var(--gold)"><h3>🔐 Hardware-Wallet — Schutz vor Hacks</h3>'
        + '<div class="sub">Sichert alle deine Coins offline ab. Ohne sie können Hacker bei Crash-News 15 % deines Depots stehlen!</div>'
        + '<div class="rigRow"><span class="gold" style="font-size:20px;font-weight:700">$5.000</span>'
        + '<button class="btn primary" id="btnHW">Kaufen</button></div></div>')
    + (state.weapon
        ? '<div class="card"><h3>' + WEAPONS[Math.max(0,(state.weaponLvl||1)-1)].icon + ' ' + WEAPONS[Math.max(0,(state.weaponLvl||1)-1)].name + '</h3>'
        + '<div class="sub" style="margin:0"><span class="tag on">AKTIV</span> Bereit für Multiplayer-Duelle: Ziel anvisieren, <b>F</b> drücken. '
        + 'Upgrades gibt\'s im <b>WAFFENSHOP</b> (Süd-Ost-Ecke).</div></div>'
        : '<div class="card" style="border-color:var(--red)"><h3>🔫 Waffen — Multiplayer-Duelle</h3>'
        + '<div class="sub">Treffer im Multiplayer = Ziel zahlt dir Geld. Einstiegsmodell hier, größere Waffen im <b>WAFFENSHOP</b> (Süd-Ost-Ecke der Karte).</div>'
        + '<div class="rigRow"><span class="gold" style="font-size:20px;font-weight:700">$1.500</span>'
        + '<button class="btn primary" id="btnWeapon">Paintball kaufen</button></div></div>');
  const updatePrev = () => {
    const p = { cpu:+$('selCpu').value, ram:+$('selRam').value, psu:+$('selPsu').value, gpu:+$('selGpu').value, count:+$('selCount').value };
    const gpu = GPUS[p.gpu], cpu = CPUS[p.cpu], ram = RAMS[p.ram], psu = PSUS[p.psu];
    const gpuW = gpu.watts * p.count;
    let hash = gpu.hash*p.count + cpu.hash + ram.hash;
    const throttle = psu.watts < gpuW * 1.2;
    if (throttle) hash *= 0.5;
    const cost = gpu.cost*p.count + cpu.cost + ram.cost + psu.cost;
    const net = hash * INCOME_PER_MH * COINS.find(c=>c.sym===state.minedCoin).mineMult
              - (gpuW + 60) * POWER_COST_PER_W * GRID_FACTOR[state.gridLevel];
    $('buildPrev').innerHTML =
      '<div class="big gold">'+fmtMoney(cost)+'</div>'
      + '<div>⚙️ Hashrate: <b>'+fmtHash(hash)+'</b>'+(throttle?' <span class="red">⚠ Netzteil zu schwach!</span>':'')+'</div>'
      + '<div>⚡ Verbrauch: <b>'+(gpuW+60)+' W</b></div>'
      + '<div>📦 1 Rig-Slot im Hof</div>'
      + '<div class="'+(net>=0?'green':'red')+'">≈ '+fmtMoney(net)+'/s Gewinn</div>';
  };
  ['selCpu','selRam','selPsu','selGpu','selCount'].forEach(id => $(id).onchange = updatePrev);
  initPCPreview($('pcPrev'));
  const pvParts = () => ({ cpu:+$('selCpu').value, ram:+$('selRam').value, psu:+$('selPsu').value, gpu:+$('selGpu').value, count:+$('selCount').value });
  updatePrev();
  updatePCPreview(pvParts());
  const btnHW = $('btnHW');
  if (btnHW) btnHW.onclick = () => {
    if (state.money < 5000) { toast('❌ Hardware-Wallet kostet $5.000!'); return; }
    state.money -= 5000;
    state.hw = true;
    toast('🔐 Hardware-Wallet gekauft — dein Depot ist jetzt geschützt!', 'green');
    tutCheck();
    renderTab();
  };
  const btnWpn = $('btnWeapon');
  if (btnWpn) btnWpn.onclick = () => {
    if (state.money < 1500) { toast('❌ Paintball-Marker kostet $1.500!'); return; }
    state.money -= 1500;
    state.weaponLvl = Math.max(state.weaponLvl || 0, 1);
    state.weapon = true;
    toast('🎨 Paintball-Marker gekauft — bereit für Multiplayer-Duelle! (F zum Schießen)', 'green');
    renderTab();
  };
  ['selCpu','selRam','selPsu','selGpu','selCount'].forEach(id => {
    const old = $(id).onchange;
    $(id).onchange = () => { old(); updatePCPreview(pvParts()); };
  });
  $('btnBuild').onclick = () => {
    if (buildRig(pvParts())) renderTab();
  };
}

function goalBar(label, val, max, fmt) {
  const pct = Math.min(100, val/max*100);
  const done = val >= max;
  return '<div style="margin:8px 0"><div class="rigRow"><span>'+label+': <b class="'+(done?'green':'')+'">'+fmt(val)+' / '+fmt(max)+'</b></span>'
    + (done ? '<span class="tag on">✓ ERREICHT</span>' : '<span class="tag">'+pct.toFixed(0)+'%</span>')+'</div>'
    + '<div class="progress"><div style="width:'+pct+'%"></div></div></div>';
}

/* --- Ausbau (nur Bauamt) --- */
function renderEstate(body) {
  if (termFrom !== 'bauamt') { lockedNotice(body, 'Bauamt', 'Server-Racks, Datacenter-Container & Stromnetz'); return; }
  const nRack = state.buildings.filter(b => b.type==='rack').length;
  const nCont = state.buildings.filter(b => b.type==='container').length;
  let html = '<div class="hint" style="margin:0 0 12px">Racks & Container erscheinen direkt in deinem Hof!</div>';
  for (const key of ['rack','container']) {
    const d = BUILDINGS[key];
    const cnt = key === 'rack' ? nRack : nCont;
    const net = d.hash * INCOME_PER_MH * COINS.find(c=>c.sym===state.minedCoin).mineMult
              - d.power * POWER_COST_PER_W * GRID_FACTOR[state.gridLevel];
    html += '<div class="card"><div class="rigRow"><div><h3>🏗️ '+d.name+'</h3><div class="sub">'+d.sub+'</div>'
      + '<div class="kv"><span>⚙️ <b>'+fmtHash(d.hash)+'</b></span><span>⚡ <b>'+d.power+' W</b></span>'
      + '<span>📦 <b>'+cnt+'x gebaut</b></span></div>'
      + '<div class="'+(net>=0?'green':'red')+'">≈ '+fmtMoney(net)+'/s Gewinn</div></div>'
      + '<div style="text-align:right"><div class="gold" style="font-size:22px;font-weight:700">'+fmtMoney(d.cost)+'</div>'
      + '<button class="btn primary" data-bld="'+key+'" style="margin-top:8px">Bauen</button></div></div></div>';
  }
  html += '<div class="card"><div class="rigRow"><div><h3>⚡ Stromnetz</h3>'
    + '<div class="sub">Stufe '+state.gridLevel+' / '+GRID_UPGRADES.length+' — senkt alle Stromkosten.</div>'
    + '<div class="kv"><span>Aktueller Faktor: <b>x'+GRID_FACTOR[state.gridLevel]+'</b></span></div></div>'
    + (state.gridLevel < GRID_UPGRADES.length
        ? '<div style="text-align:right"><div class="gold" style="font-size:20px;font-weight:700">'+fmtMoney(GRID_UPGRADES[state.gridLevel].cost)+'</div>'
          + '<button class="btn primary" id="btnGrid" style="margin-top:8px">Ausbauen</button></div>'
        : '<span class="tag on">MAX</span>')
    + '</div></div>';
  html += (state.penthouse
    ? '<div class="card"><h3>🏙️ Penthouse</h3><div class="sub" style="margin:0"><span class="tag on">IM BESITZ</span> '
      + 'Dachterrasse mit Pool & Heliport am Turm (Lift per E). <b class="green">+5 % Mining-Einkommen</b> als Statusbonus.</div></div>'
    : '<div class="card" style="border-color:var(--gold)"><div class="rigRow"><div><h3>🏙️ Penthouse — Statussymbol</h3>'
      + '<div class="sub">Turm mit Dachterrasse, Pool & Heliport. Lift per E. Dauer-Bonus: <b class="green">+5 % Mining-Einkommen</b> für immer. Wächst live in der Skyline!</div></div>'
      + '<div style="text-align:right"><div class="gold" style="font-size:22px;font-weight:700">$250.000</div>'
      + '<button class="btn primary" id="btnPent" style="margin-top:8px">Kaufen</button></div></div></div>');

  /* --- Mitarbeiter --- */
  const nEmp = state.employees || 0;
  html += '<div class="card"><div class="rigRow"><div><h3>🧑‍🔧 Mitarbeiter</h3>'
    + '<div class="sub">Techniker warten deine Rigs: <b>+15 MH/s pro Kopf</b>, kosten aber Lohn ('
    + fmtMoney(EMPLOYEE.wage) + '/s pro Mann). Max. ' + EMPLOYEE.max + '.</div>'
    + '<div class="kv"><span>📦 <b>' + nEmp + ' / ' + EMPLOYEE.max + ' eingestellt</b></span>'
    + '<span>⚙️ <b>' + (nEmp * EMPLOYEE.hash) + ' MH/s</b></span>'
    + '<span>💸 <b>' + fmtMoney(nEmp * EMPLOYEE.wage) + '/s Lohn</b></span></div></div>'
    + '<div style="text-align:right"><div class="gold" style="font-size:20px;font-weight:700">' + fmtMoney(EMPLOYEE.hireCost) + '</div>'
    + '<div style="display:flex;gap:6px;margin-top:8px;justify-content:flex-end">'
    + '<button class="btn primary" id="btnHire">Einstellen</button>'
    + '<button class="mini-btn sell" id="btnFire" style="padding:10px 14px">Entlassen</button></div></div></div></div>';

  /* --- Immobilien --- */
  const nFree = HOUSE_SLOTS.length - (state.houses || []).length;
  html += '<div class="card"><h3>🏠 Immobilien — Mieteinnahmen</h3>'
    + '<div class="sub">Häuser entstehen <b>live an Bauplätzen in der Stadt</b>, sind <b>begehbar</b> und zahlen dauerhaft Miete. '
    + 'Im Terminal-Tab <b>🏠 Wohnsitz</b> kaufst du Möbel — Komfort erhöht die Miete! Noch <b>' + nFree + ' Bauplätze frei</b>.</div></div>';
  for (const t of HOUSE_TYPES) {
    const owned = (state.houses || []).filter(h => h.type === t.type).length;
    html += '<div class="card"><div class="rigRow"><div><h3>' + (t.type === 'haus' ? '🏡' : t.type === 'block' ? '🏢' : '🏰') + ' ' + t.name + '</h3>'
      + '<div class="sub">' + t.sub + '</div>'
      + '<div class="kv"><span>📈 <b>' + fmtMoney(t.rent) + '/s Miete</b></span><span>📦 <b>' + owned + 'x im Besitz</b></span></div></div>'
      + '<div style="text-align:right"><div class="gold" style="font-size:20px;font-weight:700">' + fmtMoney(t.cost) + '</div>'
      + '<button class="btn primary" data-house="' + t.type + '" style="margin-top:8px">Bauen</button></div></div></div>';
  }
  body.innerHTML = html;
  body.querySelectorAll('[data-bld]').forEach(b => b.onclick = () => { buyBuilding(b.dataset.bld); renderTab(); });
  const bg = $('btnGrid'); if (bg) bg.onclick = () => { buyGrid(); renderTab(); };
  const bp = $('btnPent'); if (bp) bp.onclick = () => { buyPenthouse(); renderTab(); };
  const bh = $('btnHire'); if (bh) bh.onclick = () => { hireEmployee(); renderTab(); };
  const bf = $('btnFire'); if (bf) bf.onclick = () => { fireEmployee(); renderTab(); };
  body.querySelectorAll('[data-house]').forEach(b => b.onclick = () => { buyHouse(b.dataset.house); renderTab(); });
}

/* --- Anlagen --- */
function renderRigs(body) {
  let html = '<div class="hint" style="margin:0 0 12px">Mining-Ziel: <b style="color:'+COINS.find(c=>c.sym===state.minedCoin).color+'">'+state.minedCoin+'</b> — Ertrag landet automatisch im Depot.</div>'
    + '<div class="card"><h3>⛏️ Mining-Coin wählen</h3><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">'
    + COINS.map(c => '<button class="mini-btn" data-mine="'+c.sym+'" style="padding:8px 16px;'
      + (state.minedCoin===c.sym?'border-color:'+c.color+';color:'+c.color:'')+'">'+c.sym+' <span class="name">x'+c.mineMult.toFixed(2)+'</span></button>').join('')
    + '</div></div>';
  html += '<div class="card"><h3>Deine Maschinen ('+(state.rigs.length + state.buildings.length)+')</h3>';
  for (const rig of state.rigs) {
    html += '<div class="rigRow" style="padding:8px 0;border-bottom:1px solid #1a2130"><div>'
      + '<span class="nm">'+rig.name+'</span> '+(rig.starter?'<span class="tag">Starter</span>':'')
      + '<div class="kv" style="margin:2px 0"><span>⚙️ <b>'+fmtHash(rig.hash)+'</b></span><span>⚡ <b>'+rig.power+' W</b></span>'
      + '<span>'+GPUS[rig.parts.gpu].name+(rig.parts.gpu>0?' x'+rig.parts.count:'')+'</span></div></div>'
      + (rig.starter ? '' : '<button class="mini-btn sell" data-sellrig="'+rig.id+'">Verkaufen</button>')
      + '</div>';
  }
  for (const b of state.buildings) {
    const d = BUILDINGS[b.type];
    html += '<div class="rigRow" style="padding:8px 0;border-bottom:1px solid #1a2130"><div>'
      + '<span class="nm">'+d.name+'</span>'
      + '<div class="kv" style="margin:2px 0"><span>⚙️ <b>'+fmtHash(d.hash)+'</b></span><span>⚡ <b>'+d.power+' W</b></span></div></div></div>';
  }
  html += '</div><div class="hint">🛒 Neue Hardware: TechMart (Nord-Straße) · 🏗️ Gebäude: Bauamt</div>';
  body.innerHTML = html;
  body.querySelectorAll('[data-mine]').forEach(b => b.onclick = () => {
    state.minedCoin = b.dataset.mine; renderTab();
    toast('⛏️ Es wird jetzt auf '+state.minedCoin+' gemined!');
  });
  body.querySelectorAll('[data-sellrig]').forEach(b => b.onclick = () => { sellRig(+b.dataset.sellrig); renderTab(); });
}

/* --- Wallet --- */
function renderWallet(body) {
  ensureWallet();
  let total = 0;
  let rows = '';
  for (const c of COINS) {
    const h = holdings(c.sym);
    const m = market[c.sym];
    const val = h.hold * m.price;
    total += val;
    const pl = h.avg > 0 ? (m.price / h.avg - 1) * 100 : 0;
    const plCls = pl >= 0 ? 'green' : 'red';
    rows += '<tr>'
      + '<td><span class="sym" style="color:'+c.color+'">'+c.sym+'</span><br>'
      +   '<span class="name waddr" style="color:var(--accent)">'+walletAddr(c.sym)+'</span></td>'
      + '<td>'+h.hold.toFixed(4)+'<br><span class="name">'+fmtMoney(val)+'</span></td>'
      + '<td>'+(h.avg>0?fmtPrice(h.avg):'—')+'</td>'
      + '<td class="'+plCls+'">'+(h.avg>0 ? (pl>=0?'+':'')+pl.toFixed(1)+'%' : '—')+'</td>'
      + '</tr>';
  }
  let txns = '';
  for (const tx of state.wallet.txns.slice(0, 14)) {
    const d = new Date(tx.t);
    const time = d.toLocaleTimeString('de-DE', { hour:'2-digit', minute:'2-digit' });
    txns += '<div class="wrow"><span>'+ (TXN_ICON[tx.type]||tx.type) +' <b style="color:'
      + (COINS.find(c=>c.sym===tx.sym)||{}).color +'">'+tx.sym+'</b></span>'
      + '<span>'+tx.units.toFixed(4)+' @ '+fmtPrice(tx.price)+'</span>'
      + '<span class="name">'+time+'</span></div>';
  }
  if (!txns) txns = '<div class="hint">Noch keine Transaktionen — kaufe deinen ersten Coin an der Börse!</div>';
  body.innerHTML =
    '<div class="card"><h3>👛 Deine Krypto-Wallet</h3>'
    + '<div class="sub">Gesamtbestand: <b class="gold" style="font-size:16px">'+fmtMoney(total)+'</b> · Adressen sind deine Spiel-Handles für zukünftige Spieler-zu-Spieler-Trades.</div>'
    + '<table class="mkt"><tr><th>Coin / Adresse</th><th>Bestand / Wert</th><th>Einstand</th><th>G/V</th></tr>'
    + rows + '</table></div>'
    + '<div class="card"><h3>🧾 Letzte Transaktionen</h3>' + txns + '</div>';
}

/* --- Rangliste --- */
async function renderLeaderboard(body) {
  if (!API.online) {
    body.innerHTML = '<div class="card" style="text-align:center;padding:40px"><h3>🏆 Rangliste — nur Online</h3>'
      + '<div class="sub" style="margin-top:10px">Für die globale Rangliste brauchst du einen Account auf einem '
      + 'PHP-Server (siehe HOSTING.md). Offline spielst du allein.</div></div>';
    return;
  }
  body.innerHTML = '<div class="card"><h3>🏆 Top 10 Krypto-Tycoons</h3><div class="sub">Gesamtvermögen (Bargeld + Depot)</div><div id="lbList">Lade…</div></div>';
  try {
    const d = await API.get('leaderboard');
    if (!d.ok) throw new Error();
    let html = '<table class="mkt"><tr><th>#</th><th>Spieler</th><th>Vermögen</th></tr>';
    d.list.forEach((row, i) => {
      const me = row.user === API.user;
      html += '<tr class="'+(me?'sel':'')+'"><td>'+(i+1)+'</td><td>'
        + (me ? '⭐ <b>' + row.user + ' (du)</b>' : row.user) + '</td><td class="gold">'+fmtMoney(row.wealth)+'</td></tr>';
    });
    html += '</table>';
    $('lbList').innerHTML = html || 'Noch niemand — sei der Erste!';
  } catch (e) { $('lbList').textContent = 'Fehler beim Laden.'; }
}

/* --- Hilfe --- */
function renderHelp(body) {
  body.innerHTML =
    '<div class="card"><h3>🗺️ Die Stadt</h3><div class="hint" style="margin-top:6px">'
    + 'Folge der Straße vor deinem Hof nach <b>Norden</b> — dort sind die drei Shops:<br>'
    + '🔵 <b>TechMart</b> — PC-Komponenten & neue Rigs bauen (Taste <b>B</b> im Laden)<br>'
    + '🟡 <b>Börse</b> — Coins handeln (auch am Board & per Taste <b>T</b> überall)<br>'
    + '🟢 <b>Bauamt</b> — Server-Racks, Datacenter-Container & Stromnetz<br><br>'
    + 'In der Stadt: Park im Westen, Hochhäuser, Autos — und deine Basis mit Starter-PC.</div></div>'
    + '<div class="card"><h3>🎯 So spielst du</h3><div class="hint" style="margin-top:6px">'
    + 'Start: <b>$500</b> + Starter-PC. 1) Coins handeln → Gewinn. 2) Im TechMart Mining-PCs bauen. '
    + '3) Im Bauamt auf Racks & Container skalieren. '
    + 'Ziel: '+fmtHash(GOAL_HASH)+' Hashrate + '+fmtMoney(GOAL_WEALTH)+' Vermögen!</div></div>'
    + '<div class="card"><h3>🎮 Steuerung</h3><div class="hint" style="margin-top:6px">'
    + '<b>WASD</b> bewegen · <b>Maus</b> umsehen · <b>Shift</b> sprinten · <b>E</b> interagieren<br>'
    + '<b>T</b> Markt (Handy) · <b>B</b> Shop (in der Nähe) · <b>Esc</b> schließen</div></div>'
    + '<div class="card"><h3>💾 Speichern</h3><div class="hint" style="margin-top:6px">'
    + (API.online
        ? '🌐 Online: Dein Spielstand liegt verschlüsselt-gesichert auf dem Server (alle 15 s synchronisiert) und ist von überall erreichbar.'
        : 'Offline: Autosave alle 10 s im Browser.')
    + '</div>'
    + '<button class="mini-btn sell" id="btnReset" style="margin-top:10px;padding:8px 16px">Lokalen Spielstand löschen</button></div>';
  $('btnReset').onclick = () => {
    localStorage.removeItem('cryptoEmpireSave');
    state = freshState();
    rebuildAllMeshes();
    closeTerminal();
    toast('🔄 Lokaler Spielstand gelöscht!');
  };
}

/* ---------------- Speichern / Laden ---------------- */

function serialize() {
  ensureWallet();
  return {
    money: state.money, coins: state.coins, minedCoin: state.minedCoin,
    gridLevel: state.gridLevel, rigSeq: state.rigSeq, playSeconds: state.playSeconds,
    wallet: state.wallet, hw: !!state.hw,
    garage: state.garage || [], weapon: !!state.weapon, weaponLvl: state.weaponLvl || 0,
    settings: state.settings || { news:true, tut:true },
    bank: state.bank || 0, penthouse: !!state.penthouse, admin: !!state.admin,
    employees: state.employees || 0, houses: state.houses || [], furniture: state.furniture || [],
    tutorial: state.tutorial || { step:0, claimed:false },
    rigs: state.rigs.map(r => ({ id:r.id, name:r.name, starter:r.starter, parts:r.parts, hash:r.hash, power:r.power })),
    buildings: state.buildings.map(b => ({ type:b.type })),
  };
}
function applyServerState(s) {
  if (!s) return;
  state.money = s.money ?? state.money;
  state.coins = s.coins ?? state.coins;
  state.minedCoin = s.minedCoin ?? state.minedCoin;
  state.gridLevel = s.gridLevel ?? state.gridLevel;
  state.playSeconds = s.playSeconds ?? state.playSeconds;
  if (s.wallet) state.wallet = s.wallet;
  state.hw = !!s.hw;
  state.garage = s.garage || [];
  state.weapon = !!s.weapon;
  state.weaponLvl = Math.max(0, Math.min(WEAPONS.length, (s.weaponLvl | 0) || (s.weapon ? 1 : 0)));
  state.weapon = state.weaponLvl > 0;
  state.settings = s.settings || { news:true, tut:true };
  state.bank = s.bank || 0;
  state.penthouse = !!s.penthouse;
  state.admin = !!s.admin;
  state.employees = s.employees || 0;
  state.houses = s.houses || [];
  state.furniture = s.furniture || [];
  state.tutorial = s.tutorial || state.tutorial;
  ensureWallet();
  ensureTut();
  const oldRigs = state.rigs, oldB = state.buildings;
  state.rigs = s.rigs ?? state.rigs;
  state.buildings = s.buildings ?? state.buildings;
  rebuildAllMeshes();
  spawnGarageMeshes();
  void oldRigs; void oldB;
}
function saveLocal() {
  try { localStorage.setItem('cryptoEmpireSave', JSON.stringify(serialize())); } catch (e) {}
}
function loadLocal() {
  try {
    const raw = localStorage.getItem('cryptoEmpireSave');
    if (!raw) return false;
    const d = JSON.parse(raw);
    if (!d || typeof d.money !== 'number') return false;
    state = freshState();
    Object.assign(state, {
      money:d.money, coins:d.coins||{}, minedCoin:d.minedCoin||'BTQ',
      gridLevel:d.gridLevel||0, rigSeq:d.rigSeq||1, playSeconds:d.playSeconds||0,
      rigs:d.rigs||[], buildings:d.buildings||[],
    });
    state.hw = !!d.hw;
    state.garage = d.garage || [];
    state.weapon = !!d.weapon;
    state.weaponLvl = Math.max(0, Math.min(WEAPONS.length, (d.weaponLvl | 0) || (d.weapon ? 1 : 0)));
    state.weapon = state.weaponLvl > 0;
    state.settings = d.settings || { news:true, tut:true };
    state.bank = d.bank || 0;
    state.penthouse = !!d.penthouse;
    state.admin = !!d.admin;
    state.employees = d.employees || 0;
    state.houses = d.houses || [];
    state.furniture = d.furniture || [];
    state.tutorial = d.tutorial || { step:0, claimed:false };
    ensureWallet();
    ensureTut();
    rebuildAllMeshes();
    spawnGarageMeshes();
    return true;
  } catch (e) { return false; }
}
let serverSaveTimer = 0;
async function saveServer() {
  if (!API.online || !API.user) return;
  try { await API.post('save', { state: serialize() }); } catch (e) {}
}
setInterval(() => {
  if (API.online && API.user && state) saveServer();
  else if (state) saveLocal();
}, 10000);

/* ---------------- Menü & Auth ---------------- */

function setMenuStatus() {
  const el = $('accStatus');
  const isGitHub = location.hostname.includes('github.io');
  if (API.online) {
    el.innerHTML = API.user
      ? '🌐 Server <b class="green">online</b> — angemeldet als <b>'+API.user+'</b>'
      : '🌐 Server <b class="green">online</b> — Account erstellen für globale Rangliste & Cloud-Speicher';
    $('authForm').classList.toggle('hidden', !!API.user);
    $('userInfo').classList.toggle('hidden', !API.user);
    if (API.user) $('accUser').textContent = API.user;
  } else if (isGitHub) {
    // Auf GitHub Pages ist Offline NORMAL — keine Fehlermeldung!
    el.innerHTML = '🎮 <b class="green">Bereit zum Spielen!</b> Du bist im Offline-Modus — '
      + 'dein Spielstand wird automatisch im Browser gespeichert.<br>'
      + '<span class="dlHint">🌐 Für Accounts &amp; Multiplayer: eigenen Server starten — '
      + 'IP unten eingeben oder ⬇️ herunterladen</span>';
    $('authForm').classList.add('hidden');
    $('userInfo').classList.add('hidden');
  } else {
    el.innerHTML = '📴 Kein Server erreichbar — <b>Offline-Modus</b> (Fortschritt im Browser)';
    $('authForm').classList.add('hidden');
    $('userInfo').classList.add('hidden');
  }
  $('btnPlay').textContent = API.user ? '🎮 Spielen (' + API.user + ')' : '🎮 Offline spielen';
  $('btnContinue').classList.toggle('hidden', !!API.user || !localStorage.getItem('cryptoEmpireSave'));
  const sc = $('serverConnect');
  if (sc) sc.classList.toggle('hidden', !!API.online); // nur zeigen, wenn kein Server da ist
}
/* Keine Leerzeichen: Eingabefelder filtern Leerzeichen live heraus
   (Handy-Keyboard autocorrect fügt sonst gerne welche ein) */
(function noSpaces() {
  const au = $('authUser');
  if (au) au.addEventListener('input', () => {
    const clean = au.value.replace(/\s+/g, '');
    if (clean !== au.value) au.value = clean;
  });
  const sa = $('srvAddr');
  if (sa) sa.addEventListener('input', () => {
    const clean = sa.value.replace(/\s+/g, '');
    if (clean !== sa.value) sa.value = clean;
  });
})();
$('btnLogin').onclick = async () => {
  $('authMsg').textContent = '';
  const d = await API.post('login', { user: $('authUser').value.trim(), pass: $('authPass').value });
  if (!d.ok) { $('authMsg').textContent = '❌ ' + d.error; $('authMsg').className = 'red'; return; }
  API.user = d.user;
  state = freshState();
  applyServerState(d.state);
  setMenuStatus();
  startGame();
};
$('btnRegister').onclick = async () => {
  $('authMsg').textContent = '';
  const d = await API.post('register', { user: $('authUser').value.trim(), pass: $('authPass').value });
  if (!d.ok) { $('authMsg').textContent = '❌ ' + d.error; $('authMsg').className = 'red'; return; }
  API.user = d.user;
  state = freshState();
  toast('✅ Account erstellt: ' + d.user, 'green');
  setMenuStatus();
  startGame();
};
$('btnLogout').onclick = async () => { await API.post('logout'); API.user = null; setMenuStatus(); };
$('btnPlay').onclick = async () => {
  if (API.user) {
    const d = await API.get('me');
    state = freshState();
    if (d.ok && d.state) applyServerState(d.state);
    startGame();
  } else {
    if (!loadLocal()) { state = freshState(); rebuildAllMeshes(); }
    startGame();
  }
};
$('btnContinue').onclick = () => { if (!loadLocal()) { state = freshState(); rebuildAllMeshes(); } startGame(); };

function startGame() {
  $('menu').classList.add('hidden');
  $('hud').classList.remove('hidden');
  applySettings();
  wantLock();
  if (API.online && !API._polling) {
    API._polling = true;
    pollMarket(); setInterval(pollMarket, 2000);
  }
  toast(API.user ? '🎮 Willkommen zurück, ' + API.user + '!' : '🎮 Viel Erfolg, Crypto-Tycoon!');
}

/* ============================================================
   v7: Autos & Fahren · Karte · Multiplayer · Pause/Einstellungen
   ============================================================ */

/* ---------------- Autos: kaufen & fahren ---------------- */

const carMeshes = [];   // parallel zu state.garage
function buildCarMesh(type) {
  const g = new THREE.Group();
  const body = box(4.2, 0.9, 1.9, mat(type.color)); body.position.y = 0.55;
  const cab = box(2.2, 0.7, 1.7, mat(0x141a24)); cab.position.set(-0.2, 1.3, 0);
  g.add(body, cab);
  for (const [wx, wz] of [[-1.4, 0.9], [-1.4, -0.9], [1.4, 0.9], [1.4, -0.9]]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.25, 10), mat(0x14161c));
    wheel.rotation.x = Math.PI/2;
    wheel.position.set(wx, 0.38, wz);
    g.add(wheel);
  }
  const ledM = new THREE.MeshBasicMaterial({ color:0xfff3c4 });
  for (const wz of [0.6, -0.6]) {
    const light = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.15), ledM);
    light.position.set(2.11, 0.65, wz);
    light.rotation.y = Math.PI/2;
    g.add(light);
  }
  return g;
}
function spawnGarageMeshes() {
  for (const m of carMeshes) worldGroup.remove(m);
  carMeshes.length = 0;
  state.garage.forEach((entry, i) => {
    const mesh = buildCarMesh(CARS[entry.type]);
    mesh.position.set(SHOP.autohaus.x - 12 + (i % 4) * 6, 0, SHOP.autohaus.z + 2);
    mesh.rotation.y = Math.PI/2;
    worldGroup.add(mesh);
    carMeshes.push(mesh);
  });
}
function buyCar(type) {
  const c = CARS[type];
  if (state.money < c.cost) { toast('❌ Nicht genug Geld!'); return; }
  state.money -= c.cost;
  state.garage.push({ type });
  spawnGarageMeshes();
  toast('🚗 ' + c.name + ' gekauft! Es wartet vor dem Autohaus. (E zum Einsteigen)', 'green');
}
let driving = -1, carSpeed = 0;
function nearestCar() {
  let best = -1, bd = 4;
  carMeshes.forEach((m, i) => {
    const d = Math.hypot(player.x - m.position.x, player.z - m.position.z);
    if (d < bd) { best = i; bd = d; }
  });
  return best;
}
function enterCar(i) {
  driving = i;
  carSpeed = 0;
  toast('🚗 ' + CARS[state.garage[i].type].name + ': W/S fahren · A/D lenken · E aussteigen');
}
function exitCar() {
  if (driving < 0) return;
  const m = carMeshes[driving];
  player.x = m.position.x + Math.cos(m.rotation.y) * 2.2;
  player.z = m.position.z + Math.sin(m.rotation.y) * 2.2;
  driving = -1; carSpeed = 0;
  player.y = 1.65; player.onGround = true;
}
function updateDriving(dt) {
  if (driving < 0) return;
  const m = carMeshes[driving];
  const type = CARS[state.garage[driving].type];
  const accel = (keys['KeyW'] ? 1 : 0) - (keys['KeyS'] ? 0.6 : 0) + (joy.active ? -joy.dy * 1.2 : 0);
  carSpeed += accel * type.speed * dt;
  carSpeed = Math.max(-type.speed*0.4, Math.min(type.speed, carSpeed));
  carSpeed *= (1 - 1.2*dt);   // Rollwiderstand
  const steer = (keys['KeyA'] ? 1 : 0) - (keys['KeyD'] ? 1 : 0) - (joy.active ? joy.dx : 0);
  m.rotation.y += steer * dt * 1.8 * Math.min(1, Math.abs(carSpeed)/6) * Math.sign(carSpeed || 1);
  m.position.x -= Math.sin(m.rotation.y) * carSpeed * dt;
  m.position.z -= Math.cos(m.rotation.y) * carSpeed * dt;
  m.position.x = Math.max(-340, Math.min(340, m.position.x));
  m.position.z = Math.max(-340, Math.min(340, m.position.z));
  player.x = m.position.x; player.z = m.position.z;
  // Kamera hinter dem Auto
  const back = 9;
  camera.position.set(
    m.position.x + Math.sin(m.rotation.y) * back,
    4.2,
    m.position.z + Math.cos(m.rotation.y) * back);
  camera.lookAt(m.position.x, 1, m.position.z);
}
function renderGarage(body) {
  if (termFrom !== 'autohaus') { lockedNotice(body, 'Autohaus', 'Autos'); return; }
  ensureGar();
  let html = '<div class="hint" style="margin:0 0 12px">Deine Autos parken vor dem Autohaus — <b>E</b> zum Einsteigen, dann W/S/A/D.</div>';
  CARS.forEach((c, i) => {
    const owned = state.garage.filter(g => g.type === i).length;
    html += '<div class="card"><div class="rigRow"><div><h3>🚗 ' + c.name + '</h3>'
      + '<div class="kv"><span>💨 <b>' + c.speed + ' m/s Topspeed</b></span><span>📦 <b>' + owned + 'x in Garage</b></span></div></div>'
      + '<div style="text-align:right"><div class="gold" style="font-size:20px;font-weight:700">' + fmtMoney(c.cost) + '</div>'
      + '<button class="btn primary" data-car="' + i + '" style="margin-top:8px">Kaufen</button></div></div></div>';
  });
  if (state.garage.length) html += '<div class="card"><h3>📍 Taschenhändler-Knopf</h3><div class="sub">Autos verkaufen? Wenn du auf dein geparktes Auto zeigst und <b>F</b> mit Paintball-Waffe drückst, passiert übrigens nichts. Autos sind endgültig — fahr schön!</div></div>';
  body.innerHTML = html;
  body.querySelectorAll('[data-car]').forEach(b => b.onclick = () => { buyCar(+b.dataset.car); renderTab(); });
}
function ensureGar() { if (!state.garage) state.garage = []; if (!state.settings) state.settings = { news:true, tut:true }; }

function renderWeapons(body) {
  let html = '<div class="hint" style="margin:0 0 12px">🔫 Waffen für <b>lokale Multiplayer-Duelle</b>: Ziel anvisieren, dann <b>F</b> (PC) oder 🔫-Button (Handy). '
    + 'Treffer = Ziel zahlt dir den Schadensbetrag. Höhere Stufe = mehr Geld pro Treffer & mehr Reichweite.</div>';
  WEAPONS.forEach((w, i) => {
    const lvl = i + 1;
    const owned = (state.weaponLvl || 0) >= lvl;
    const current = (state.weaponLvl || 0) === lvl;
    html += '<div class="card"' + (current ? ' style="border-color:var(--green)"' : '') + '>'
      + '<div class="rigRow"><div><h3>' + w.icon + ' ' + w.name + '</h3>'
      + '<div class="sub">' + w.desc + '</div>'
      + '<div class="kv" style="margin-top:6px"><span>💰 <b>$' + w.pay + ' pro Treffer</b></span><span>📏 <b>' + w.range + ' m Reichweite</b></span></div></div>'
      + '<div style="text-align:right">';
    if (current) html += '<span class="tag on">✓ AUSGERÜSTET</span>';
    else if (owned) html += '<span class="tag on">IM BESITZ</span>';
    else html += '<div class="gold" style="font-size:20px;font-weight:700">' + fmtMoney(w.cost) + '</div>'
      + '<button class="btn primary" data-wpn="' + lvl + '" style="margin-top:8px">'
      + ((state.weaponLvl || 0) < lvl ? (state.weaponLvl ? '⚡ Upgrade' : 'Kaufen') : '') + '</button>';
    html += '</div></div></div>';
  });
  html += '<div class="card"><h3>📦 So funktioniert ein Duell</h3><div class="sub">1. 🌐-Button → lokalen Multiplayer-Raum erstellen oder beitreten (Server nötig) · '
    + '2. Auf den anderen Spieler zulaufen und ihn im Blick behalten · 3. <b>F</b> drücken bzw. 🔫-Button — der Treffer wird serverseitig verbucht und das Geld umgebucht.</div></div>';
  body.innerHTML = html;
  body.querySelectorAll('[data-wpn]').forEach(b => b.onclick = () => {
    const lvl = +b.dataset.wpn, w = WEAPONS[lvl - 1];
    if (state.money < w.cost) { toast('❌ ' + w.name + ' kostet ' + fmtMoney(w.cost) + '!'); return; }
    state.money -= w.cost;
    state.weaponLvl = lvl;
    state.weapon = true;
    toast('' + w.icon + ' ' + w.name + ' gekauft — bereit für Duelle! (F zum Schießen)', 'green');
    tutCheck();
    renderTab();
  });
}

/* ---------------- Karte (M / Smartphone) ---------------- */

function drawMap(cv) {
  const g = cv.getContext('2d');
  const W = cv.width, H = cv.height;
  g.fillStyle = '#1c2438'; g.fillRect(0, 0, W, H);
  const S = W / 400;                 // Welt ±200
  const px = x => (x + 200) * S, pz = z => (z + 200) * S;
  // Straßen
  g.fillStyle = '#3a4258';
  const xs = [-150, -90, -30, 30, 90, 150], zs = [-98, -38, 22, 82, 142];
  for (const z of zs) g.fillRect(0, pz(z) - 5*S/2, W, 10*S);
  for (const x of xs) g.fillRect(px(x) - 5*S/2, 0, 10*S, H);
  // Park
  g.fillStyle = '#3f9142';
  g.fillRect(px(-180) - 25*S, pz(52) - 25*S, 50*S, 50*S);
  // Shops
  for (const key of Object.keys(SHOP)) {
    const s = SHOP[key];
    g.fillStyle = s.color;
    g.fillRect(px(s.x) - 5*S, pz(s.z + 5) - 5*S, 10*S, 10*S);
    g.fillStyle = '#0c101c'; g.font = 'bold ' + Math.max(9, 9*S) + 'px Arial';
    g.textAlign = 'center';
    g.fillText(s.name, px(s.x), pz(s.z + 5) - 8*S);
  }
  // Basis
  g.fillStyle = '#ffcb3d';
  g.fillRect(px(0) - 12*S, pz(0) - 8*S, 24*S, 16*S);
  g.fillStyle = '#0c101c'; g.font = 'bold ' + Math.max(9, 9*S) + 'px Arial';
  g.fillText('BASIS', px(0), pz(0));
  // Immobilien
  for (const h of (state.houses || [])) {
    const slot = HOUSE_SLOTS[h.slot];
    if (!slot) continue;
    g.fillStyle = '#e8a04d';
    g.beginPath(); g.arc(px(slot.x), pz(slot.z), 3.5*S, 0, 7); g.fill();
  }
  // Penthouse
  if (state.penthouse) {
    g.fillStyle = '#ffc94d';
    g.fillRect(px(PENTHOUSE_POS.x) - 4*S, pz(PENTHOUSE_POS.z + 5) - 4*S, 8*S, 8*S);
    g.fillStyle = '#0c101c'; g.fillText('PENT', px(PENTHOUSE_POS.x), pz(PENTHOUSE_POS.z + 5) + 12*S);
  }
  // Multiplayer-Spieler
  if (MP.active) {
    g.fillStyle = '#c77dff';
    for (const uid in MP.avatars) {
      const a = MP.avatars[uid];
      g.beginPath(); g.arc(px(a.x), pz(a.z), 4*S, 0, 7); g.fill();
    }
  }
  // Selbst (Pfeil)
  const mx = px(Math.max(-200, Math.min(200, player.x))), mz = pz(Math.max(-200, Math.min(200, player.z)));
  g.save();
  g.translate(mx, mz);
  g.rotate(-player.yaw);
  g.fillStyle = '#ff5d5d';
  g.beginPath();
  g.moveTo(0, -7*S); g.lineTo(5*S, 6*S); g.lineTo(-5*S, 6*S);
  g.closePath(); g.fill();
  g.restore();
  // Legende (unten)
  g.fillStyle = 'rgba(8,12,24,.75)';
  g.fillRect(0, H - 16*S, W, 16*S);
  g.font = Math.max(10, 8*S) + 'px Arial';
  const leg = [['#ff5d5d', 'Du'], ['#ffcb3d', 'Basis'], ['#4da3ff', 'Shops'], ['#e8a04d', 'Häuser'], ['#c77dff', 'Multiplayer']];
  let lx = 8*S;
  for (const [c, t2] of leg) {
    g.fillStyle = c;
    g.beginPath(); g.arc(lx, H - 8*S, 3.5*S, 0, 7); g.fill();
    g.fillStyle = '#d7dce6';
    g.fillText(t2, lx + 5*S, H - 5*S);
    lx += (t2.length * 5.5 + 16) * S;
  }
}
function toggleMap() {
  const ov = $('mapOverlay');
  if (ov.classList.contains('hidden')) {
    ov.classList.remove('hidden');
    drawMap($('mapBig'));
    if (!mapRefreshTimer) mapRefreshTimer = setInterval(() => {
      if (ov.classList.contains('hidden')) { clearInterval(mapRefreshTimer); mapRefreshTimer = null; return; }
      drawMap($('mapBig'));
    }, 800);
  } else {
    ov.classList.add('hidden');
  }
}
let mapRefreshTimer = null;
$('mapOverlay').onclick = () => $('mapOverlay').classList.add('hidden');

/* ---------------- Multiplayer (Einladungscode) ---------------- */

const MP = { active:false, code:null, avatars:{}, pollTimer:null, busy:false };
function nameSprite(name) {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 64;
  const g = cv.getContext('2d');
  g.fillStyle = 'rgba(10,14,26,.75)';
  if (g.roundRect) { g.beginPath(); g.roundRect(28, 8, 200, 48, 12); g.fill(); }
  else g.fillRect(28, 8, 200, 48);
  g.fillStyle = '#fff'; g.font = 'bold 30px Arial'; g.textAlign = 'center';
  g.fillText(name.slice(0, 14), 128, 42);
  const tex = new THREE.CanvasTexture(cv);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map:tex, transparent:true }));
  sp.scale.set(3, 0.75, 1);
  return sp;
}
function avatarColor(name) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return new THREE.Color().setHSL(h/360, 0.7, 0.55);
}
function syncAvatars(players) {
  const me = players.find(p => +p.uid === 0) ; // uid 0 nie; echte uid unbekannt clientseitig
  const seen = new Set();
  for (const p of players) {
    seen.add(p.name);
    if (p.name === API.user) continue;
    let a = MP.avatars[p.name];
    if (!a) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 1.3, 10),
        new THREE.MeshLambertMaterial({ color: avatarColor(p.name) }));
      body.position.y = 0.85;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), mat(0xe8c8a8));
      head.position.y = 1.8;
      const sp = nameSprite(p.name);
      sp.position.y = 2.5;
      g.add(body, head, sp);
      worldGroup.add(g);
      a = MP.avatars[p.name] = { mesh:g };
    }
    a.x = +p.x; a.z = +p.z;
    a.mesh.position.set(+p.x, 0, +p.z);
    a.mesh.rotation.y = +p.yaw;
  }
  for (const name in MP.avatars) {
    if (!seen.has(name)) {
      worldGroup.remove(MP.avatars[name].mesh);
      delete MP.avatars[name];
    }
  }
}
async function mpLoop() {
  if (!MP.active || MP.busy || !API.online) return;
  MP.busy = true;
  try {
    const d = await API.post('mp_state', {
      code: MP.code, x: player.x, z: player.z, yaw: player.yaw, weapon: state.weapon ? 1 : 0,
    });
    if (d.ok) {
      syncAvatars(d.players || []);
      for (const h of (d.hits || [])) {
        toast('💥 ' + h.by_name + ' hat dich getroffen! -$' + Math.round(h.amount), 'red');
      }
      if (activeTab === 'mp' && terminalOpen) renderMPList(d);
    }
  } catch (e) {}
  MP.busy = false;
}
function mpStart(code) { MP.active = true; MP.code = code; if (!MP.pollTimer) MP.pollTimer = setInterval(mpLoop, 1200); }
function mpStop() {
  MP.active = false; MP.code = null;
  for (const n in MP.avatars) { worldGroup.remove(MP.avatars[n].mesh); delete MP.avatars[n]; }
  if (MP.pollTimer) { clearInterval(MP.pollTimer); MP.pollTimer = null; }
}
async function renderMP(body) {
  if (!API.online) {
    body.innerHTML = '<div class="card" style="text-align:center;padding:40px"><h3>🌐 Multiplayer — nur Online</h3>'
      + '<div class="sub" style="margin-top:10px">Für Multiplayer brauchst du den PHP-Server (bplaced) und einen Account. '
      + 'Auf GitHub Pages spielst du offline.</div></div>';
    return;
  }
  if (!MP.active) {
    body.innerHTML = '<div class="card"><h3>🌐 Lokale Runde starten</h3>'
      + '<div class="sub">Erstelle einen Raum und teile den 4-stelligen Code mit deinen Freunden — alle treffen sich an deiner Basis.</div>'
      + '<button class="btn primary" id="mpCreate">🎮 Raum erstellen</button>'
      + '<div style="margin-top:14px;display:flex;gap:8px">'
      + '<input class="amt" id="mpCode" placeholder="Code" style="width:120px;text-align:center;font-size:16px">'
      + '<button class="btn" id="mpJoin">Beitreten</button></div>'
      + '<div class="hint">Die Einladung gilt pro Raum; wer drin ist, sieht alle anderen live laufen, kann chatten und (mit Paintball-Waffe) Duelle austragen.</div></div>';
    $('mpCreate').onclick = async () => {
      const d = await API.post('mp_create');
      if (d.ok) { mpStart(d.code); toast('🌐 Raum erstellt — Code: ' + d.code, 'gold'); renderTab(); }
      else toast('❌ ' + d.error);
    };
    $('mpJoin').onclick = async () => {
      const d = await API.post('mp_join', { code: $('mpCode').value.trim() });
      if (d.ok) { mpStart(d.code); toast('🌐 Raum ' + d.code + ' beigetreten!', 'green'); renderTab(); }
      else toast('❌ ' + d.error);
    };
    return;
  }
  body.innerHTML = '<div class="card"><div class="rigRow"><div><h3>🌐 Raum aktiv</h3>'
    + '<div style="font-size:34px;font-weight:700;letter-spacing:8px;color:var(--gold)">' + MP.code + '</div>'
    + '<div class="sub">Teile diesen Code zum Einladen.</div></div>'
    + '<button class="mini-btn sell" id="mpLeave" style="padding:8px 16px">Verlassen</button></div></div>'
    + '<div class="card"><h3>👥 In der Runde</h3><div id="mpList" class="hint">Lade…</div></div>'
    + '<div class="card"><h3>💬 Chat</h3><div id="mpChat" class="hint"></div>'
    + '<div style="display:flex;gap:8px;margin-top:8px">'
    + '<input class="amt" id="mpMsg" placeholder="Nachricht…" style="flex:1">'
    + '<button class="mini-btn" id="mpSend">Senden</button></div></div>'
    + (state.weapon
        ? '<div class="card" style="border-color:var(--red)"><h3>🔫 Paintball-Waffe aktiv</h3>'
        + '<div class="sub">Ziel anvisieren und <b>F</b> drücken (Handy: 🔫-Button). Treffer: Ziel zahlt dir $50. Max. 20 m Distanz.</div></div>'
        : '<div class="hint">🔫 Für Duelle: Paintball-Waffe im TechMart kaufen ($1.500).</div>');
  $('mpLeave').onclick = async () => { await API.post('mp_leave'); mpStop(); toast('👋 Raum verlassen'); renderTab(); };
  $('mpSend').onclick = async () => {
    const msg = $('mpMsg').value.trim();
    if (!msg) return;
    $('mpMsg').value = '';
    await API.post('mp_chat', { code: MP.code, msg });
    mpLoop();
  };
  mpLoop();
}
function renderMPList(d) {
  const list = $('mpList'), chat = $('mpChat');
  if (list) {
    list.innerHTML = (d.players || []).map(p =>
      '<div class="wrow"><span>' + (p.name === API.user ? '⭐ <b>' + p.name + ' (du)</b>' : '👤 ' + p.name)
      + '</span><span>' + (p.weapon ? '🔫' : '') + '</span></div>').join('');
  }
  if (chat) {
    chat.innerHTML = (d.chat || []).map(c =>
      '<div class="wrow"><span><b style="color:var(--accent)">' + c.name + ':</b> ' + c.msg + '</span></div>').join('');
  }
}
function tryShoot() {
  if (terminalOpen || !state.weapon) return;
  const wpn = WEAPONS[Math.max(0, (state.weaponLvl || 1) - 1)];
  if (!MP.active) { toast('🔫 Die ' + wpn.name + ' wirkt nur im Multiplayer-Raum!'); return; }
  // Nächstes Ziel: < Reichweite, im Sichtkegel
  let best = null, bd = wpn.range;
  for (const name in MP.avatars) {
    const a = MP.avatars[name];
    const dx = a.x - player.x, dz = a.z - player.z;
    const d = Math.hypot(dx, dz);
    if (d > bd || d < 0.5) continue;
    const ang = Math.atan2(-dx, -dz) - player.yaw;
    const norm = Math.atan2(Math.sin(ang), Math.cos(ang));
    if (Math.abs(norm) < 0.7) { best = name; bd = d; }
  }
  if (!best) { toast('🎯 Kein Ziel in Reichweite/Sichtlinie'); return; }
  API.post('mp_shoot', { code: MP.code, targetName: best, weaponLvl: state.weaponLvl || 1 }).then(d => {
    if (d.ok) toast('🎯 Treffer auf ' + best + '! +$' + Math.round(d.amount), 'green');
    else toast('❌ ' + d.error);
  });
}

/* ---------------- Pause-Menü (Esc) + Einstellungen ---------------- */

let paused = false;
function togglePause() {
  paused = !paused;
  $('pauseMenu').classList.toggle('hidden', !paused);
  if (paused) document.exitPointerLock();
  else wantLock();
  applySettings();
}
function applySettings() {
  if (!state.settings) state.settings = { news:true, tut:true };
  $('news').style.display = state.settings.news ? '' : 'none';
  if (!state.settings.tut) $('tutBox').classList.add('hidden');
}
$('pmResume').onclick = () => togglePause();
/* Pause-Button oben rechts (wichtig für Handy — dort gibt es kein Esc) */
if ($('btnPause')) $('btnPause').onclick = () => {
  if (terminalOpen) closeTerminal();
  else togglePause();
};
$('pmMp').onclick = () => {
  if (paused) { paused = false; $('pauseMenu').classList.add('hidden'); }
  openTerminal('mp', 'pc');
};
$('pmSave').onclick = () => { saveGame(); toast('💾 Gespeichert!', 'green'); };
$('pmQuit').onclick = () => location.reload();
$('setNews').onchange = () => { state.settings.news = $('setNews').checked; applySettings(); };
$('setTut').onchange = () => { state.settings.tut = $('setTut').checked; applySettings(); };

/* ---------------- Hardware: Paintball-Waffe im TechMart ---------------- */

/* ============================================================
   v8: Bank · Penthouse · Admin-Konsole · 10-Coin-Markt
   ============================================================ */

/* ---------------- Bank (Konto & Zinsen) ---------------- */

const BANK_RATE = 0.0000417;   // ≈ 2 % Zinsen pro Spieltag (480 s)
function bankTick() {
  if (state.bank > 0) state.bank *= 1 + BANK_RATE;
}
function renderBank(body) {
  if (termFrom !== 'bank') { lockedNotice(body, 'Bank', 'Konto & Zinsen'); return; }
  body.innerHTML =
    '<div class="card"><h3>🏦 Dein Konto</h3>'
    + '<div class="sub">Geld auf der Bank ist sicher und verzinst sich mit <b>2 % pro Spieltag</b> (automatisch). '
    + 'Bar auf der Hand kannst du sofort ausgeben — auf der Bank sammelt es Zinsen.</div>'
    + '<div class="rigRow" style="margin-top:10px">'
    +   '<div><div class="kv"><span>💰 Bargeld</span><b class="gold">' + fmtMoney(state.money) + '</b></div>'
    +   '<div class="kv"><span>🏦 Kontostand</span><b class="green">' + fmtMoney(state.bank) + '</b></div></div>'
    +   '<div style="text-align:right"><div class="sub">Zinsen aktuell</div><b class="green">+' + fmtMoney(state.bank * BANK_RATE) + '/s</b></div>'
    + '</div>'
    + '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">'
    +   '<input class="amt" id="bankAmt" type="number" min="0" placeholder="$ Betrag" style="width:150px">'
    +   '<button class="mini-btn buy" data-bank="in">Einzahlen</button>'
    +   '<button class="mini-btn sell" data-bank="out">Auszahlen</button>'
    +   '<button class="mini-btn" data-bank="allin">Alles einzahlen</button>'
    +   '<button class="mini-btn" data-bank="allout">Alles abheben</button>'
    + '</div></div>'
    + '<div class="card"><h3>💡 Tipp</h3><div class="sub">Nach einem großen Trade lohnt es sich, den Gewinn einzuzahlen — '
    + 'besonders über Nacht (Spiel laufen lassen). Bei Hackerangriffen bleibt dein Bankkonto unangetastet!</div></div>';
  body.querySelectorAll('[data-bank]').forEach(b => b.onclick = () => {
    const act = b.dataset.bank;
    if (act === 'in' || act === 'out') {
      const v = Math.floor(parseFloat($('bankAmt').value) || 0);
      if (v <= 0) { toast('❌ Betrag eingeben!'); return; }
      if (act === 'in') {
        const val = Math.min(v, state.money);
        state.money -= val; state.bank += val;
        toast('🏦 ' + fmtMoney(val) + ' eingezahlt.', 'green');
      } else {
        const val = Math.min(v, state.bank);
        state.bank -= val; state.money += val;
        toast('🏦 ' + fmtMoney(val) + ' abgehoben.');
      }
    } else if (act === 'allin') {
      if (state.money < 0.01) { toast('❌ Kein Bargeld!'); return; }
      state.bank += state.money; state.money = 0;
      toast('🏦 Alles eingezahlt!', 'green');
    } else {
      if (state.bank < 0.01) { toast('❌ Konto leer!'); return; }
      state.money += state.bank; state.bank = 0;
      toast('🏦 Alles abgehoben!');
    }
    saveLocal();
    renderTab();
  });
}

/* ---------------- Penthouse (im Bauamt kaufen) ---------------- */

let penthouseMesh = null;
function spawnPenthouseMesh(animate) {
  if (penthouseMesh) { worldGroup.remove(penthouseMesh); }
  clearCollidersNear(PENTHOUSE_POS.x, PENTHOUSE_POS.z + 5, 14);
  penthouseMesh = new THREE.Group();
  const tower = box(12, 38, 12, mat(0x1a2030));
  tower.position.y = 19;
  const winM = new THREE.MeshBasicMaterial({ color:0x4da3ff, transparent:true, opacity:0.85 });
  for (let f = 1; f <= 9; f++) {
    for (const side of [-1, 1]) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.2), winM);
      win.position.set(0, f * 3.8, side * 6.05);
      if (side < 0) win.rotation.y = Math.PI;
      penthouseMesh.add(win);
    }
  }
  const roof = box(13, 0.6, 13, mat(0x2a3040)); roof.position.y = 38.3;
  const pool = box(5, 0.5, 3.4, mat(0x2fa8d8)); pool.position.set(-3, 38.8, 3);
  const rail = box(13, 0.5, 0.3, mat(0xffc94d)); rail.position.set(0, 39.2, -6.4);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(9, 2),
    new THREE.MeshBasicMaterial({ map: signTexture('PENTHOUSE', '★ nur für Promis ★', '#ffc94d') }));
  sign.position.set(0, 34, 6.08);
  const helipad = new THREE.Mesh(new THREE.CircleGeometry(2.6, 20), mat(0x30384a));
  helipad.rotation.x = -Math.PI/2; helipad.position.set(3.4, 38.65, -3);
  penthouseMesh.add(tower, roof, pool, rail, sign, helipad);
  penthouseMesh.position.set(PENTHOUSE_POS.x, 0, PENTHOUSE_POS.z + 5);
  worldGroup.add(penthouseMesh);
  addCollider(PENTHOUSE_POS.x, PENTHOUSE_POS.z + 5, 12, 12);
  if (animate) startConstruction(penthouseMesh, 6);
}
function buyPenthouse() {
  if (state.penthouse) return;
  const cost = 250000;
  if (state.money < cost) { toast('❌ Penthouse kostet $250.000!'); return; }
  state.money -= cost;
  state.penthouse = true;
  spawnPenthouseMesh(true);
  toast('🏙️ PENTHOUSE IM BAU! Der Turm wächst live — danach Dachterrasse per Lift (E). +5 % Mining-Einkommen!', 'gold');
}
function tryPenthouseLift() {
  if (player.y > 5) {           // oben → runter
    player.x = PENTHOUSE_POS.x; player.z = PENTHOUSE_POS.z + 12;
    player.y = 1.65; player.vy = 0; player.onGround = true;
    toast('⬇️ Auf der Straße angekommen.');
  } else {                       // unten → rauf
    player.x = PENTHOUSE_POS.x + 2; player.z = PENTHOUSE_POS.z + 8;
    player.y = 38.6; player.vy = 0; player.onGround = true;
    toast('⬆️ Dachterrasse! Tolle Aussicht über die Stadt. E = runter');
  }
}

/* ---------------- Admin-Konsole (💻 Tab) ---------------- */

const conLog = [];
function conPrint(txt, cls) { conLog.unshift({ txt, cls: cls || '' }); if (conLog.length > 60) conLog.length = 60; }
function toggleAdmin() {
  state.admin = !state.admin;
  conPrint(state.admin ? '🔓 ADMIN-MODUS AN — Cheat-Befehle freigeschaltet.' : '🔒 Admin-Modus aus.', state.admin ? 'green' : 'dim');
  return state.admin;
}
function runCommand(raw) {
  const parts = raw.trim().split(/\s+/);
  const cmd = (parts[0] || '').toLowerCase();
  const arg = parts.slice(1);
  const needAdmin = ['geld', 'coin', 'kurs', 'tp', 'auto', 'waffe', 'penthouse', 'tag', 'nacht', 'haus', 'mitarbeiter'];
  if (cmd === '/hilfe') {
    conPrint('📖 Befehle: /admin · /geld X · /coin SYM X · /kurs SYM X · /tp X Z · /tag · /nacht · /auto 1-3 · /waffe 1-3 · /penthouse · /haus haus|block|villa · /mitarbeiter X · /clear', 'dim');
    return;
  }
  if (cmd === '/clear') { conLog.length = 0; return; }
  if (cmd === '/admin') { toggleAdmin(); return; }
  if (needAdmin.includes(cmd.slice(1)) && !state.admin) {
    conPrint('⛔ Zuerst /admin eingeben, um den Admin-Modus zu aktivieren.', 'red');
    return;
  }
  switch (cmd) {
    case '/geld': {
      const v = parseFloat(arg[0]) || 0;
      state.money = Math.max(0, state.money + v);
      conPrint('💰 ' + (v >= 0 ? '+' : '') + fmtMoney(v) + ' Bargeld.', 'green');
      break;
    }
    case '/coin': {
      const sym = (arg[0] || '').toUpperCase();
      const n = parseFloat(arg[1]) || 0;
      if (!COINS.find(c => c.sym === sym)) { conPrint('⛔ Unbekannter Coin (z. B. /coin DOGZ 100)', 'red'); break; }
      if (n < 0) { conPrint('⛔ Negativer Betrag geht nicht — nutze /geld fürs Entfernen.', 'red'); break; }
      holdings(sym).hold += n;
      conPrint('🪙 +' + n + ' ' + sym + ' ins Depot.', 'green');
      break;
    }
    case '/kurs': {
      const sym = (arg[0] || '').toUpperCase();
      const p = parseFloat(arg[1]);
      if (!market[sym] || !(p > 0)) { conPrint('⛔ Nutzung: /kurs BTQ 65000', 'red'); break; }
      market[sym].price = p;
      market[sym].hist.push(p);
      conPrint('📈 Kurs von ' + sym + ' auf ' + fmtPrice(p) + ' gesetzt.', 'green');
      drawBoard();
      break;
    }
    case '/tp': {
      const x = parseFloat(arg[0]), z = parseFloat(arg[1]);
      if (isNaN(x) || isNaN(z)) { conPrint('⛔ Nutzung: /tp 90 -98', 'red'); break; }
      if (driving >= 0) { exitCar(); }  // sonst schnappt das Auto den Spieler sofort zurück
      player.x = Math.max(-340, Math.min(340, x));
      player.z = Math.max(-340, Math.min(340, z));
      player.y = 1.65; player.vy = 0; player.onGround = true;
      conPrint('🌀 Teleport zu ' + player.x + ' / ' + player.z, 'green');
      break;
    }
    case '/tag': case '/nacht': {
      if (typeof setDayTime === 'function') setDayTime(cmd === '/tag' ? 0.35 : 0.85);
      conPrint(cmd === '/tag' ? '☀️ Es ist Tag.' : '🌙 Es ist Nacht.', 'green');
      break;
    }
    case '/auto': {
      ensureGar();
      const i = (parseInt(arg[0]) || 1) - 1;
      if (!CARS[i]) { conPrint('⛔ Nutzung: /auto 1-3', 'red'); break; }
      state.garage.push({ type: i });
      spawnGarageMeshes();
      conPrint('🚗 ' + CARS[i].name + ' in die Garage gestellt (beim Autohaus).', 'green');
      break;
    }
    case '/waffe': {
      const n = parseInt(arg[0]) || 0;
      if (n < 1 || n > WEAPONS.length) { conPrint('⛔ Nutzung: /waffe 1-' + WEAPONS.length + '  (1=Paintball, 2=Nerf, 3=Laser)', 'red'); break; }
      state.weaponLvl = n;
      state.weapon = true;
      conPrint(WEAPONS[n - 1].icon + ' ' + WEAPONS[n - 1].name + ' ausgerüstet (gratis, Admin).', 'green');
      break;
    }
    case '/penthouse': {
      if (state.penthouse) { conPrint('ℹ️ Du besitzt schon ein Penthouse.', 'dim'); break; }
      state.penthouse = true;
      spawnPenthouseMesh(true);
      conPrint('🏙️ Penthouse im Bau (gratis, Admin). Lift am Turm per E.', 'green');
      break;
    }
    case '/haus': {
      const type = (arg[0] || 'haus');
      if (!HOUSE_TYPES.find(t => t.type === type)) { conPrint('⛔ Nutzung: /haus haus|block|villa', 'red'); break; }
      if ((state.houses || []).length >= HOUSE_SLOTS.length) { conPrint('❌ Keine Bauplätze mehr frei — die Stadt ist voll!', 'red'); break; }
      buyHouse(type, true);
      conPrint('🏠 Baubefehl ausgeführt (gratis, Admin).', 'green');
      break;
    }
    case '/mitarbeiter': {
      ensureGar();
      const n = parseInt(arg[0]) || 1;
      state.employees = Math.max(0, Math.min(EMPLOYEE.max, (state.employees || 0) + n));
      spawnWorkers();
      conPrint('🧑‍🔧 ' + n + ' Mitarbeiter eingestellt (gratis, Admin).', 'green');
      break;
    }
    default:
      conPrint('❓ Unbekannter Befehl. /hilfe zeigt alle.', 'dim');
  }
}
function renderConsole(body) {
  body.innerHTML =
    '<div class="card"><h3>💻 Admin-Konsole</h3>'
    + '<div class="sub">Befehle mit <b>/</b> — Start: <b>/admin</b> zum Freischalten, <b>/hilfe</b> für alle Befehle. '
    + 'Cheats wie /geld oder /auto brauchen den Admin-Modus.</div>'
    + '<div style="display:flex;gap:8px;margin-top:10px">'
    + '<input class="amt" id="conIn" placeholder="/admin" style="flex:1" autocomplete="off">'
    + '<button class="mini-btn buy" id="conSend">Senden</button></div>'
    + '<div id="conOut" style="margin-top:10px;max-height:300px;overflow-y:auto;font-size:12px"></div></div>';
  const out = $('conOut');
  const paint = () => {
    out.innerHTML = conLog.map(l => '<div class="wrow" style="padding:3px 2px"><span class="' + l.cls + '">' + l.txt + '</span></div>').join('') || '<div class="hint">Noch keine Befehle — probier /hilfe!</div>';
  };
  paint();
  const send = () => {
    const v = $('conIn').value.trim();
    if (!v) return;
    conPrint('> ' + v, 'gold');
    runCommand(v);
    $('conIn').value = '';
    paint();
    saveLocal();
  };
  $('conSend').onclick = send;
  $('conIn').onkeydown = e => { if (e.key === 'Enter') send(); };
}

/* Geheim-Zugang zur Konsole: Tippe "cheat" im Spiel — oder tippe am Handy 5× auf "⏸ PAUSE" */
function unlockConsole() {
  const tc = $('tabConsole');
  if (tc && tc.classList.contains('hidden')) {
    tc.classList.remove('hidden');
    toast('💻 Geheim-Konsole freigeschaltet! (Terminal-Tab)', 'gold');
  } else if (tc) {
    toast('💻 Konsole bereits freigeschaltet');
  }
}
let secretBuf = '';
addEventListener('keydown', e => {
  if (!e.key || e.key.length !== 1) return;
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  secretBuf = (secretBuf + e.key.toLowerCase()).slice(-5);
  if (secretBuf === 'cheat') {
    secretBuf = '';
    unlockConsole();
  }
});
/* Handy: PAUSE-Titel 5× antippen (innerhalb 3 s) schaltet die Konsole frei */
let pmTaps = 0, pmTapT = 0;
const pmTitle = $('pmTitle');
if (pmTitle) pmTitle.addEventListener('click', () => {
  const now = Date.now();
  if (now - pmTapT > 3000) pmTaps = 0;
  pmTapT = now;
  if (++pmTaps >= 5) { pmTaps = 0; unlockConsole(); }
});

/* ---- Server-Connect (GitHub Pages → eigener PHP-Server) ---- */
(function initServerConnect() {
  const box = $('serverConnect'), inp = $('srvAddr'), go = $('btnSrvGo');
  if (!box || !inp || !go) return;
  inp.value = localStorage.getItem('ce_srvAddr') || '';
  const connect = () => {
    let a = (inp.value || '').trim().replace(/^https?:/, '').replace(/^\/+/, '').replace(/\/.*$/, '');
    if (!a) { inp.placeholder = 'Bitte IP eingeben, z.B. 192.168.0.55'; inp.focus(); return; }
    if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(a) && !/^[a-z0-9.-]+$/i.test(a)) {
      inp.value = ''; inp.placeholder = 'Ungültig — z.B. 192.168.0.55'; return;
    }
    localStorage.setItem('ce_srvAddr', a);
    location.href = 'http://' + a + ':8421/';
  };
  go.addEventListener('click', connect);
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') connect(); });
})();

/* ============================================================
   v8b: Live-Bau · Mitarbeiter · Immobilien (Häuser & Wohnblöcke)
   ============================================================ */

/* ---------------- Live-Bauanimation ---------------- */

const constructions = [];   // { mesh, t, dur }
function startConstruction(mesh, dur) {
  mesh.scale.y = 0.03;
  constructions.push({ mesh, t: 0, dur });
}
function updateConstructions(dt) {
  for (let i = constructions.length - 1; i >= 0; i--) {
    const c = constructions[i];
    c.t += dt;
    const p = Math.min(1, c.t / c.dur);
    // sanft hochwachsen, mit kleinem Über-/Zurückfedern am Ende
    const ease = p < 0.9 ? p / 0.9 : 1 + Math.sin((p - 0.9) / 0.1 * Math.PI) * 0.03;
    c.mesh.scale.y = 0.03 + (1 - 0.03) * ease;
    if (p >= 1) { c.mesh.scale.y = 1; constructions.splice(i, 1); }
  }
}
function clearCollidersNear(x, z, r) {
  for (let i = colliders.length - 1; i >= 0; i--) {
    const c = colliders[i];
    if (Math.abs((c.x0 + c.x1) / 2 - x) < r && Math.abs((c.z0 + c.z1) / 2 - z) < r) colliders.splice(i, 1);
  }
}

/* ---------------- Mitarbeiter ---------------- */

const EMPLOYEE = { hireCost: 8000, wage: 0.15, hash: 15, max: 12 };
let workerMeshes = [];      // kleine Bauarbeiter-/Techniker-Figuren
function buildWorkerMesh(color) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.9, 8),
    new THREE.MeshLambertMaterial({ color: color || 0xffc94d }));
  body.position.y = 0.75;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), mat(0xe8c8a8));
  head.position.y = 1.4;
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 8, 0, Math.PI*2, 0, Math.PI/2),
    new THREE.MeshLambertMaterial({ color: 0xff7d1a }));
  helmet.position.y = 1.45;
  g.add(body, head, helmet);
  return g;
}
function spawnWorkers() {
  for (const w of workerMeshes) worldGroup.remove(w);
  workerMeshes = [];
  for (let i = 0; i < (state.employees || 0); i++) {
    const m = buildWorkerMesh(i % 3 === 0 ? 0x4da3ff : 0xffc94d);
    m.position.set(-14 + Math.random() * 30, 0, -14 + Math.random() * 22);
    m.userData = { vx: 0, vz: 0, timer: 0 };
    worldGroup.add(m);
    workerMeshes.push(m);
  }
}
function updateWorkers(dt) {
  if (!workerMeshes.length) return;
  for (const w of workerMeshes) {
    w.userData.timer -= dt;
    if (w.userData.timer <= 0) {
      // Neues Ziel irgendwo auf dem Hof / zwischen den Racks
      w.userData.tx = -16 + Math.random() * 34;
      w.userData.tz = -16 + Math.random() * 24;
      w.userData.timer = 4 + Math.random() * 6;
      const dx = w.userData.tx - w.position.x, dz = w.userData.tz - w.position.z;
      const len = Math.hypot(dx, dz) || 1;
      w.userData.vx = dx / len * 1.4;
      w.userData.vz = dz / len * 1.4;
      w.rotation.y = Math.atan2(w.userData.vx, w.userData.vz);
    }
    w.position.x += w.userData.vx * dt;
    w.position.z += w.userData.vz * dt;
    w.position.y = Math.abs(Math.sin(w.userData.timer * 6)) * 0.04;   // leichtes Wippen
  }
}
function hireEmployee() {
  if ((state.employees || 0) >= EMPLOYEE.max) { toast('❌ Maximal ' + EMPLOYEE.max + ' Mitarbeiter!'); return; }
  if (state.money < EMPLOYEE.hireCost) { toast('❌ Einstellung kostet ' + fmtMoney(EMPLOYEE.hireCost) + '!'); return; }
  state.money -= EMPLOYEE.hireCost;
  state.employees = (state.employees || 0) + 1;
  spawnWorkers();
  toast('🧑‍🔧 Mitarbeiter eingestellt! +15 MH/s, Lohn ' + fmtMoney(EMPLOYEE.wage) + '/s', 'green');
}
function fireEmployee() {
  if (!(state.employees > 0)) { toast('❌ Keine Mitarbeiter!'); return; }
  state.employees--;
  spawnWorkers();
  toast('👋 Mitarbeiter entlassen (Lohn gespart).');
}

/* ---------------- Immobilien (Mieteinnahmen) ---------------- */

const HOUSE_TYPES = [
  { type:'haus',  name:'Einfamilienhaus', cost:50000,  rent:0.8,  w:9,  d:7, color:0xc98a5a, sub:'Gemütlich — +$0,80/s Miete' },
  { type:'block', name:'Wohnblock',       cost:200000, rent:4.0,  w:12, d:9, color:0x8a94a8, sub:'8 Wohnungen — +$4,00/s Miete' },
  { type:'villa', name:'Luxus-Villa',     cost:600000, rent:14.0, w:14, d:11, color:0xe8e2d0, sub:'Promi-Adresse — +$14,00/s Miete' },
];
const HOUSE_SLOTS = [
  { x:-90, z:82 }, { x:-30, z:-98 }, { x:30, z:-38 }, { x:150, z:22 },
  { x:-150, z:-38 }, { x:90, z:82 }, { x:30, z:142 }, { x:-90, z:142 },
];
const houseMeshes = [];
function buildHouseMesh(t) {
  const g = new THREE.Group();
  const wallH = t.type === 'block' ? 14 : t.type === 'villa' ? 5 : 3.6;
  const wallC = new THREE.Color(t.color).lerp(new THREE.Color(0xffffff), 0.35);
  const wallM = mat(wallC.getHex());
  const T = 0.3, gap = 2.4;
  /* Begehbare Wände mit Türlücke (Vorderseite +z) */
  const back  = box(t.w, wallH, T, wallM); back.position.set(0, wallH/2, -t.d/2);
  const left  = box(T, wallH, t.d, wallM); left.position.set(-t.w/2, wallH/2, 0);
  const right = box(T, wallH, t.d, wallM); right.position.set(t.w/2, wallH/2, 0);
  const segW = (t.w - gap) / 2;
  const frontL = box(segW, wallH, T, wallM); frontL.position.set(-(gap/2 + segW/2), wallH/2, t.d/2);
  const frontR = box(segW, wallH, T, wallM); frontR.position.set(gap/2 + segW/2, wallH/2, t.d/2);
  const lintel = box(gap, wallH - 2.6, T, wallM); lintel.position.set(0, 2.6 + (wallH - 2.6)/2, t.d/2);
  const roof = box(t.w + 1, 0.4, t.d + 1, mat(t.type === 'block' ? 0x4a505c : 0x7a4a2a));
  roof.position.y = wallH + 0.2;
  const floor = box(t.w - 0.6, 0.06, t.d - 0.6, mat(0x3a3430)); floor.position.y = 0.05;
  const door = box(1.4, 2.2, 0.12, mat(0x0c0e14)); door.position.set(0, 1.1, t.d/2 + 0.08);
  g.add(back, left, right, frontL, frontR, lintel, roof, floor, door);
  if (t.type === 'villa') {
    const wing = box(t.w * 0.5, 3.4, t.d * 0.6, mat(0xdcd4be)); wing.position.set(-t.w*0.42, 1.7, t.d*0.1);
    const pool = box(5, 0.4, 3, mat(0x2fa8d8)); pool.position.set(t.w*0.2, 0.25, t.d*0.85);
    g.add(wing, pool);
  }
  if (t.type === 'haus') {
    const chim = box(0.7, 1.6, 0.7, mat(0x6a4a3a)); chim.position.set(t.w*0.3, wallH + 0.9, -t.d*0.2);
    g.add(chim);
  }
  if (t.type === 'block') {
    const winM = new THREE.MeshBasicMaterial({ color:0xffe9a8 });
    for (let f2 = 1; f2 < 4; f2++) for (const side of [-1, 1]) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(t.w - 3, 1), winM);
      win.position.set(0, f2 * 3.2, side * (t.d/2 + 0.06));
      if (side < 0) win.rotation.y = Math.PI;
      g.add(win);
    }
  }
  /* Möbel im Innenraum platzieren */
  (state.furniture || []).forEach((id, i) => {
    const f = FURN.find(x => x.id === id);
    if (!f || i >= FURN_SLOTS.length) return;
    const m = buildFurnMesh(f, t.w, t.d);
    m.position.set(FURN_SLOTS[i][0] * t.w, 0.08, FURN_SLOTS[i][1] * t.d);
    if (f.id === 'kunst') m.position.set(0, 1.6, -t.d/2 + 0.5);
    m.rotation.y = FURN_SLOTS[i][1] < 0 ? 0 : Math.PI;
    g.add(m);
  });
  return g;
}
function spawnHouseMeshes(animate) {
  for (const h of houseMeshes) worldGroup.remove(h);
  houseMeshes.length = 0;
  (state.houses || []).forEach((h, i) => {
    const t = HOUSE_TYPES.find(x => x.type === h.type);
    if (!t) return;
    const slot = HOUSE_SLOTS[h.slot] || HOUSE_SLOTS[i % HOUSE_SLOTS.length];
    const mesh = buildHouseMesh(t);
    mesh.position.set(slot.x, 0, slot.z);
    mesh.rotation.y = (h.slot % 2) * Math.PI;
    worldGroup.add(mesh);
    houseMeshes.push(mesh);
    clearCollidersNear(slot.x, slot.z, 14);
    /* Hitboxen: Wände einzeln, Tür frei — Haus ist begehbar! (rot = 0 oder PI) */
    const T = 0.3, gap = 2.4, segW = (t.w - gap) / 2;
    const backSign = (h.slot % 2) === 0 ? -1 : 1;   // Rückwand: z − d/2 (rot 0) bzw. z + d/2 (rot PI)
    const frontZ = slot.z - backSign * t.d/2;
    addCollider(slot.x, slot.z + backSign * t.d/2, t.w, T);   // Rückwand
    addCollider(slot.x - t.w/2, slot.z, T, t.d);              // Seitenwand links
    addCollider(slot.x + t.w/2, slot.z, T, t.d);              // Seitenwand rechts
    addCollider(slot.x - (gap/2 + segW/2), frontZ, segW, T);  // Vorderwand links
    addCollider(slot.x + (gap/2 + segW/2), frontZ, segW, T);  // Vorderwand rechts
  });
}
function houseRent() {
  return (state.houses || []).reduce((a, h) => {
    const t = HOUSE_TYPES.find(x => x.type === h.type);
    return a + (t ? t.rent : 0);
  }, 0) * (1 + rentBonus());
}
function buyHouse(type, free) {
  const t = HOUSE_TYPES.find(x => x.type === type);
  if (!t) return;
  if (!free && state.money < t.cost) { toast('❌ ' + t.name + ' kostet ' + fmtMoney(t.cost) + '!'); return; }
  const used = (state.houses || []).map(h => h.slot);
  const slot = HOUSE_SLOTS.findIndex((_, i) => !used.includes(i));
  if (slot < 0) { toast('❌ Keine Bauplätze mehr frei — die Stadt ist voll!'); return; }
  if (!free) state.money -= t.cost;
  state.houses.push({ type, slot });
  spawnHouseMeshes(true);
  toast('🏗️ ' + t.name + ' wird gebaut… live am Bauplatz! Danach +$' + t.rent.toFixed(2) + '/s Miete.', 'gold');
}

/* ---------------- NPCs (Passanten in der Stadt) ---------------- */

const NPC_SHIRTS = [0xf2a48c, 0x8fc3f2, 0x9fd89f, 0xf2d98c, 0xd0a4f2, 0xff7d95, 0x7dd8c0, 0xf2f2f2];
const npcMeshes = [];
function spawnNPCs(n) {
  for (const m of npcMeshes) worldGroup.remove(m);
  npcMeshes.length = 0;
  for (let i = 0; i < n; i++) {
    const m = buildWorkerMesh(NPC_SHIRTS[i % NPC_SHIRTS.length]);
    const ix = Math.floor(Math.random() * ROADS_X.length);
    const iz = Math.floor(Math.random() * ROADS_Z.length);
    m.position.set(ROADS_X[ix], 0, ROADS_Z[iz]);
    m.userData = { ix, iz, speed: 1.6 + Math.random() * 1.2, tx: 0, tz: 0 };
    npcPickTarget(m);
    worldGroup.add(m);
    npcMeshes.push(m);
  }
}
function npcPickTarget(m) {
  // Nächste Kreuzung auf dem Raster: eine Kreuzung weiter auf derselben Straße
  const u = m.userData;
  const alongZ = Math.random() < 0.5;          // läuft entlang einer Nord-Süd-Straße?
  const side = Math.random() < 0.5 ? -6.2 : 6.2;   // Gehweg statt Fahrbahn
  const jitter = (Math.random() - 0.5) * 6;
  if (alongZ) {
    u.iz = Math.max(0, Math.min(ROADS_Z.length - 1, u.iz + (Math.random() < 0.5 ? 1 : -1)));
    u.tx = ROADS_X[u.ix] + side + jitter;
    u.tz = ROADS_Z[u.iz];
  } else {
    u.ix = Math.max(0, Math.min(ROADS_X.length - 1, u.ix + (Math.random() < 0.5 ? 1 : -1)));
    u.tx = ROADS_X[u.ix];
    u.tz = ROADS_Z[u.iz] + side + jitter;
  }
}
function updateNPCs(dt) {
  if (!npcMeshes.length) return;
  for (const m of npcMeshes) {
    const u = m.userData;
    const dx = u.tx - m.position.x, dz = u.tz - m.position.z;
    const d = Math.hypot(dx, dz);
    if (d < 1.2) { npcPickTarget(m); continue; }
    m.position.x += dx / d * u.speed * dt;
    m.position.z += dz / d * u.speed * dt;
    m.rotation.y = Math.atan2(dx, dz);
    m.position.y = Math.abs(Math.sin(performance.now() / 130 + m.position.x)) * 0.05;
  }
}

/* ---------------- Wohnsitz: Möbel & Komfort ---------------- */

const FURN = [
  { id:'sofa',    name:'🛋️ Designer-Sofa',    cost:2500,  comfort:3, color:0xd06a4a, sub:'Gemütliche Couch für die Ecke' },
  { id:'tv',      name:'📺 75-Zoll TV',        cost:1800,  comfort:2, color:0x101318, sub:'Börsenkurse im Wohnzimmer' },
  { id:'bett',    name:'🛏️ Boxspring-Bett',    cost:1200,  comfort:2, color:0x8a94a8, sub:'Schlafen nach Nachtschicht' },
  { id:'pc',      name:'🖥️ Gaming-Setup',      cost:6000,  comfort:4, color:0x4da3ff, sub:'RAM-Dual-Use: +1 MH/s Hashrate!' },
  { id:'pflanze', name:'🪴 Monstera',           cost:400,   comfort:1, color:0x2fd573, sub:'Grüne Augenweide' },
  { id:'kunst',   name:'🖼️ Original-Gemälde',  cost:12000, comfort:6, color:0xffc94d, sub:'Status für privilegierte Gäste' },
];
const FURN_SLOTS = [ [-0.62,-0.62], [0,-0.62], [0.62,-0.62], [-0.62,0.55], [0,0.05], [0.62,0.05] ];  // relativ zu w/d
function furnOwned(id) { return (state.furniture || []).includes(id); }
function comfortLevel() {
  return (state.furniture || []).reduce((a, id) => {
    const f = FURN.find(x => x.id === id);
    return a + (f ? f.comfort : 0);
  }, 0);
}
function rentBonus() { return Math.min(0.25, comfortLevel() * 0.015); }   // bis +25 % Miete
function buildFurnMesh(f, w, d) {
  const g = new THREE.Group();
  if (f.id === 'sofa') {
    const seat = box(1.6, 0.45, 0.8, mat(f.color)); seat.position.y = 0.25;
    const back = box(1.6, 0.6, 0.25, mat(f.color)); back.position.set(0, 0.7, -0.3);
    const arm1 = box(0.25, 0.35, 0.8, mat(f.color)); arm1.position.set(-0.9, 0.35, 0);
    const arm2 = arm1.clone(); arm2.position.x = 0.9;
    g.add(seat, back, arm1, arm2);
  } else if (f.id === 'tv') {
    const stand = box(0.8, 0.5, 0.4, mat(0x2a2f3a)); stand.position.y = 0.25;
    const frame = box(1.7, 1, 0.08, mat(0x0c0e14)); frame.position.y = 1.1;
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 0.85),
      new THREE.MeshBasicMaterial({ color:0x39d98a }));
    screen.position.set(0, 1.1, 0.05);
    g.add(stand, frame, screen);
  } else if (f.id === 'bett') {
    const frame = box(1.6, 0.4, 2.1, mat(0x5a4632)); frame.position.y = 0.2;
    const mat2 = box(1.5, 0.2, 1.9, mat(0xe8e2d0)); mat2.position.y = 0.5;
    const pillow = box(0.9, 0.15, 0.4, mat(0xffffff)); pillow.position.set(0, 0.62, -0.7);
    g.add(frame, mat2, pillow);
  } else if (f.id === 'pc') {
    const desk = box(1.7, 0.08, 0.8, mat(0x5a4632)); desk.position.y = 0.75;
    const leg1 = box(0.08, 0.75, 0.7, mat(0x3a2e22)); leg1.position.set(-0.8, 0.37, 0);
    const leg2 = leg1.clone(); leg2.position.x = 0.8;
    const mon = box(0.9, 0.5, 0.05, mat(0x101318)); mon.position.set(0, 1.15, -0.2);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.42),
      new THREE.MeshBasicMaterial({ color:0x4da3ff }));
    scr.position.set(0, 1.15, -0.16);
    const tower = box(0.3, 0.7, 0.6, mat(0x181c24)); tower.position.set(0.7, 0.4, 0);
    const led = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 0.08),
      new THREE.MeshBasicMaterial({ color:0x2fd573 }));
    led.position.set(0.7, 0.6, 0.31);
    g.add(desk, leg1, leg2, mon, scr, tower, led);
  } else if (f.id === 'pflanze') {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.4, 8), mat(0xa8683a));
    pot.position.y = 0.2;
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 6), mat(f.color));
    leaf.position.y = 0.85;
    leaf.scale.set(1, 1.4, 1);
    g.add(pot, leaf);
  } else if (f.id === 'kunst') {
    const frame = box(1.4, 1, 0.08, mat(0x8a6a2a));
    const canvas = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.8),
      new THREE.MeshBasicMaterial({ color:0xff9d5d }));
    canvas.position.z = 0.05;
    g.add(frame, canvas);
    g.position.y = 1.6;   // hängt an der Wand
  }
  return g;
}
function buyFurniture(id) {
  const f = FURN.find(x => x.id === id);
  if (!f || furnOwned(id)) return;
  if (state.money < f.cost) { toast('❌ ' + f.name + ' kostet ' + fmtMoney(f.cost) + '!'); return; }
  state.money -= f.cost;
  state.furniture.push(id);
  spawnHouseMeshes(false);   // Möbel erscheinen sofort in allen deinen Häusern
  toast('🛋️ ' + f.name + ' gekauft! Schau in deinem Haus vorbei — Komfort +' + f.comfort, 'green');
  saveLocal();
}
function renderHome(body) {
  const houses = state.houses || [];
  const comf = comfortLevel();
  const bonus = rentBonus();
  let html = '<div class="card"><h3>🏠 Dein Wohnsitz</h3>';
  if (!houses.length) {
    html += '<div class="sub">Du besitzt noch keine Immobilie — kauf ein Haus im <b>Bauamt</b> (Tab 🏗️ Ausbau) '
      + 'und richte es hier ein. Möbel erscheinen <b>sichtbar im Haus</b>!</div></div>';
  } else {
    html += '<div class="sub">Lauf durch die Tür deines Hauses — deine Möbel stehen wirklich drin! '
      + 'Komfort verbessert die Mieteinnahmen.</div>'
      + '<div class="kv" style="margin-top:8px"><span>🏡 <b>' + houses.length + ' Immobilie(n)</b></span>'
      + '<span>💰 <b>' + fmtMoney(houseRent()) + '/s Miete</b></span>'
      + '<span class="green"><b>+' + Math.round(bonus * 100) + '% Miet-Bonus</b></span></div>'
      + goalBar('Komfort', comf, 18, v => Math.round(v) + ' Pkt') + '</div>';
  }
  html += '<div class="card"><h3>🛋️ Möbel-Katalog</h3><div class="sub">Jedes Möbelstück bringt Komfort-Punkte: '
    + 'je <b>1 Punkt = +1,5 % Miete</b> (max. +25 %). Das Gaming-Setup gibt zusätzlich <b>+1 MH/s</b>.</div></div>';
  for (const f of FURN) {
    const owned = furnOwned(f.id);
    html += '<div class="card"><div class="rigRow"><div><h3>' + f.name + '</h3><div class="sub">' + f.sub + '</div>'
      + '<div class="kv"><span>✨ <b>+' + f.comfort + ' Komfort</b></span>'
      + (f.id === 'pc' ? '<span>⚙️ <b>+1 MH/s</b></span>' : '') + '</div></div>'
      + '<div style="text-align:right"><div class="gold" style="font-size:20px;font-weight:700">' + fmtMoney(f.cost) + '</div>'
      + (owned ? '<span class="tag on" style="margin-top:8px;display:inline-block">IM HAUS</span>'
               : '<button class="btn primary" data-furn="' + f.id + '" style="margin-top:8px">Kaufen</button>')
      + '</div></div></div>';
  }
  body.innerHTML = html;
  body.querySelectorAll('[data-furn]').forEach(b => b.onclick = () => { buyFurniture(b.dataset.furn); renderTab(); });
}

/* ---------------- Hauptschleife ---------------- */

state = freshState();
market = freshMarket();
buildWorld();
spawnNPCs(26);   // Passanten bevölkern die Stadt
if (location.hostname.includes('github.io')) setMenuStatus(); // GitHub Pages = sofort "Bereit zum Spielen"
API.ping().then(setMenuStatus);

let last = performance.now();
let marketAcc = 0, mineAcc = 0, lastInc = 0, lastPow = 0;
let dayT = 0.35;
function setDayTime(v) { dayT = ((v % 1) + 1) % 1; }

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  state.playSeconds += dt;

  marketAcc += dt; mineAcc += dt;
  if (marketAcc >= 2) {            // Offline: lokaler Tick (2 s), Online: Server-Poll
    marketAcc -= 2;
    if (!API.online) { localMarketTick(); drawBoard(); }
  }
  if (mineAcc >= 1) {
    mineAcc -= 1;
    const r = miningTick();
    lastInc = r.income; lastPow = r.power;
  }
  hudTimer += dt;
  if (hudTimer > 0.25) { hudTimer = 0; updateHUD(lastInc, lastPow); tutRender(); }

  // Tag/Nacht
  dayT = (dayT + dt / 480) % 1;
  const elev = Math.sin(dayT * Math.PI * 2);
  const dayF = Math.max(0, Math.min(1, elev * 2 + 0.3));
  const night = new THREE.Color(0x2b3a5c), dayC = new THREE.Color(0xa6d9ff);
  scene.background.copy(night).lerp(dayC, dayF);
  scene.fog.color.copy(scene.background);
  sun.position.set(Math.cos(dayT*Math.PI*2)*100, Math.max(5, elev*120), 40);
  sun.intensity = Math.max(0.3, elev) * 1.8;
  hemi.intensity = 0.55 + dayF * 0.7;

  // LEDs
  const t = now / 1000;
  for (let i = 0; i < ledMats.length; i++) {
    const l = ledMats[i];
    l.m.opacity = 0.5 + 0.5 * Math.sin(t*4 + l.off);
    l.m.transparent = true;
  }

  // 3D-PC-Vorschau rotieren (nur wenn sichtbar)
  if (terminalOpen && activeTab === 'build' && pvRenderer && pvGroup) {
    pvGroup.rotation.y += dt * 0.6;
    pvRenderer.render(pvScene, pvCam);
  }

  // Prompt
  if (!terminalOpen) {
    let lbl = null;
    if (driving >= 0) lbl = 'E — Aussteigen';
    else {
      const it = nearestInteractable();
      if (it) lbl = it.label;
      else if (nearestCar() >= 0) lbl = 'E — Einsteigen';
      else if (state.penthouse) {
        const lp = penthouseLiftPos();
        if (Math.hypot(player.x - lp.x, player.z - lp.z) < 4)
          lbl = player.y > 5 ? 'E — Lift runter' : 'E — Penthouse-Dachterrasse';
      }
    }
    if (lbl) { $('prompt').classList.remove('hidden'); $('promptTxt').textContent = lbl; }
    else $('prompt').classList.add('hidden');
  } else $('prompt').classList.add('hidden');

  updatePlayer(dt);
  updateConstructions(dt);   // Live-Bauanimationen
  updateWorkers(dt);         // Mitarbeiter laufen über den Hof
  updateNPCs(dt);            // Passanten in der Stadt
  renderer.render(scene, camera);
}
requestAnimationFrame(animate);
