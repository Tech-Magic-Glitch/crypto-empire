/* ============================================================
   CRYPTO EMPIRE — Vom Keller-PC zum Rechenzentrum
   Ein WebGL-Spiel (Three.js). Komplett offline spielbar.
   ============================================================ */
'use strict';

/* ---------------- Kataloge ---------------- */

const COINS = [
  { sym:'BTQ',  name:'Bitquartz',  price:60000, vol:0.004, drift:0.00025, mineMult:1.00, color:'#f7931a' },
  { sym:'ETR',  name:'Etherium',   price:3500,  vol:0.006, drift:0.00030, mineMult:1.12, color:'#8fa7ff' },
  { sym:'SOLR', name:'Solarana',   price:120,   vol:0.011, drift:0.00040, mineMult:1.30, color:'#20e3b2' },
  { sym:'DOGZ', name:'DogeZilla',  price:0.08,  vol:0.020, drift:0.00020, mineMult:1.75, color:'#ffc94d' },
];

const CPUS = [
  { name:'Alter D420 (Dual-Core)',  cost:0,    hash:0  },
  { name:'Ryzor 5 5600X',           cost:300,  hash:5  },
  { name:'Ryzor 7 7800X3D',         cost:700,  hash:12 },
  { name:'Threadstorm PRO 64',      cost:2000, hash:30 },
];
const RAMS = [
  { name:'8 GB DDR4',   cost:0,    hash:0 },
  { name:'16 GB DDR4',  cost:150,  hash:1 },
  { name:'32 GB DDR5',  cost:400,  hash:3 },
  { name:'64 GB DDR5',  cost:1000, hash:8 },
];
const PSUS = [
  { name:'450 W Bronze', cost:0,    watts:450  },
  { name:'750 W Gold',   cost:250,  watts:750  },
  { name:'1200 W Plat',  cost:600,  watts:1200 },
  { name:'2000 W Titan', cost:1500, watts:2000 },
];
const GPUS = [
  { name:'Keine',        cost:0,    hash:0,   watts:0   },
  { name:'GT 710',       cost:80,   hash:2,   watts:25  },
  { name:'GTX 1660',     cost:450,  hash:32,  watts:120 },
  { name:'RTX 3070',     cost:1200, hash:95,  watts:220 },
  { name:'RTX 4090',     cost:2500, hash:280, watts:450 },
];

const BUILDINGS = {
  rack:      { name:'Server-Rack',           cost:15000,   hash:800,   power:3200,   sub:'48 HE, 8 GPUs, eigene Kühlung' },
  container: { name:'Datacenter-Container',  cost:150000,  hash:6000,  power:24000,  sub:'Immersion-Cooling, 20 GPUs' },
};
const GRID_UPGRADES = [
  { name:'Stromnetz Stufe 1 —.billiger Strom', cost:25000 },
  { name:'Stromnetz Stufe 2 — Solardach',      cost:60000 },
  { name:'Stromnetz Stufe 3 — Eigenes Kraftwerk', cost:150000 },
];
const GRID_FACTOR = [1, 0.65, 0.4, 0.2];   // Stromkosten-Multiplikator
const FEE = 0.005;                          // 0.5 % Handelsgebühr
const INCOME_PER_MH = 0.02;                 // $ pro Sekunde pro MH/s (x mineMult)
const POWER_COST_PER_W = 0.00015;           // $ pro Sekunde pro Watt
const GOAL_HASH = 100000;                   // Ziel: 100.000 MH/s
const GOAL_WEALTH = 10000000;               // Ziel: $10 Mio Gesamtvermögen

/* ---------------- Spielzustand ---------------- */

let state = null;
const MARKET_HIST = 240;

function freshCoinState() {
  const o = {};
  for (const c of COINS) {
    o[c.sym] = { price:c.price, hold:0, avg:0, hist:[c.price], trend:0, trendLeft:0 };
  }
  return o;
}

function freshState() {
  return {
    money: 500,
    coins: freshCoinState(),
    minedCoin: 'BTQ',
    gridLevel: 0,
    rigSeq: 1,
    rigs: [
      { id:0, name:'Starter-PC', starter:true,
        parts:{ cpu:0, ram:0, psu:0, gpu:1, count:1 }, hash:3, power:90 }
    ],
    buildings: [],            // { type }
    newsTime: 0,
    player: { x:0, z:6, yaw:Math.PI },
    playSeconds: 0,
  };
}

/* ---------------- Three.js Grundgerüst ---------------- */

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0a0d18);
scene.fog = new THREE.Fog(0x0a0d18, 60, 320);

const camera = new THREE.PerspectiveCamera(72, innerWidth/innerHeight, 0.1, 600);
const renderer = new THREE.WebGLRenderer({ antialias:true });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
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

/* ---------------- Hilfsfunktionen ---------------- */

const $ = id => document.getElementById(id);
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
function randn() { // Box-Muller
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2*Math.log(u)) * Math.cos(2*Math.PI*v);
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

/* ---------------- Textur-Helfer ---------------- */

function windowTexture(w, h, litColor) {
  const cv = document.createElement('canvas');
  cv.width = 128; cv.height = 256;
  const g = cv.getContext('2d');
  g.fillStyle = '#10131b'; g.fillRect(0, 0, 128, 256);
  for (let y = 6; y < 250; y += 18) {
    for (let x = 8; x < 120; x += 22) {
      const lit = Math.random() < 0.35;
      g.fillStyle = lit ? litColor : '#181c26';
      g.fillRect(x, y, 14, 10);
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  return tex;
}

/* ---------------- Welt bauen ---------------- */

const worldGroup = new THREE.Group();
scene.add(worldGroup);
const ledMats = [];          // blinkende LEDs
let boardCtx = null, boardTex = null;   // Börsen-Board

function mat(color, opts) { return new THREE.MeshLambertMaterial(Object.assign({ color }, opts||{})); }
function box(w, h, d, m) { return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); }

function buildWorld() {
  // Boden
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), mat(0x15171d));
  ground.rotation.x = -Math.PI/2;
  worldGroup.add(ground);

  // Straßen (Kreuz)
  const roadM = mat(0x0d0e12);
  const r1 = new THREE.Mesh(new THREE.PlaneGeometry(600, 10), roadM);
  r1.rotation.x = -Math.PI/2; r1.position.set(0, 0.02, 22);
  const r2 = new THREE.Mesh(new THREE.PlaneGeometry(10, 600), roadM);
  r2.rotation.x = -Math.PI/2; r2.position.set(30, 0.02, 0);
  worldGroup.add(r1, r2);
  // Mittellinien
  const lineM = mat(0x3a3f4a);
  for (let x = -280; x < 280; x += 12) {
    const l = box(6, 0.01, 0.35, lineM); l.position.set(x, 0.03, 22); worldGroup.add(l);
  }

  // Stadtkulisse
  const bldColors = [0x1c2230, 0x232a3a, 0x1a2030, 0x20283a];
  for (let gx = -3; gx <= 3; gx++) {
    for (let gz = -3; gz <= 3; gz++) {
      const cx = gx*70 + 30, cz = gz*70 + 22;
      if (Math.abs(cx) < 45 && cz > -40 && cz < 40) continue; // Basis-Bereich frei
      const n = 2 + Math.floor(Math.random()*3);
      for (let i = 0; i < n; i++) {
        const h = 10 + Math.random()*42;
        const w = 12 + Math.random()*16, d = 12 + Math.random()*16;
        const b = box(w, h, d, new THREE.MeshLambertMaterial({
          color: bldColors[Math.floor(Math.random()*bldColors.length)],
          map: windowTexture(128, 256, Math.random()<0.5 ? '#ffd98a' : '#9adcff'),
          emissive: 0x222222, emissiveMap: null
        }));
        b.position.set(cx + (Math.random()-0.5)*30, h/2, cz + (Math.random()-0.5)*30);
        worldGroup.add(b);
      }
    }
  }

  // Basis: Betonplatte + Zaun mit Tor
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(30, 20), mat(0x2a2d35));
  pad.rotation.x = -Math.PI/2; pad.position.set(0, 0.04, 0);
  worldGroup.add(pad);

  const fenceM = mat(0x3c4250);
  const addFence = (x, z, w, d) => { const f = box(w, 1.6, d, fenceM); f.position.set(x, 0.8, z); worldGroup.add(f); };
  addFence(0, -10, 30, 0.3);         // hinten
  addFence(-15, 0, 0.3, 20);         // links
  addFence(15, 0, 0.3, 20);          // rechts
  addFence(-9.5, 10, 11, 0.3);       // vorne links (Tor in der Mitte)
  addFence(9.5, 10, 11, 0.3);        // vorne rechts

  buildStarterDesk();
  buildMarketBoard();
}

/* Starter-PC mit Schreibtisch */
let starterPCPos = new THREE.Vector3(-8, 0, -4);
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

/* Börsen-Board an der Straße */
const BOARD_POS = new THREE.Vector3(14, 0, 12);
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
  g.rotation.y = Math.PI; // zur Straße zeigend
  worldGroup.add(g);
  drawBoard();
}

function drawBoard() {
  if (!boardCtx) return;
  const g = boardCtx;
  g.fillStyle = '#05070c'; g.fillRect(0, 0, 512, 256);
  g.fillStyle = '#ffc94d'; g.font = 'bold 30px monospace';
  g.fillText('CRYPTO EXCHANGE', 20, 44);
  COINS.forEach((c, i) => {
    const s = state.coins[c.sym];
    const y = 96 + i*42;
    g.fillStyle = c.color; g.font = 'bold 26px monospace';
    g.fillText(c.sym, 20, y);
    g.fillStyle = '#d7dce6';
    g.fillText(fmtPrice(s.price), 150, y);
    // Trendpfeil
    const h = s.hist;
    const change = h.length > 60 ? (s.price / h[h.length-61] - 1) * 100 : 0;
    g.fillStyle = change >= 0 ? '#2fd573' : '#ff5d5d';
    g.fillText((change>=0?'▲ +':'▼ ') + change.toFixed(1) + '%', 320, y);
  });
  boardTex.needsUpdate = true;
}

/* ---------------- Platzierung: Rigs / Racks / Container ---------------- */

function rigSlot(i) {
  return { x: -10.5 + (i % 7) * 3.3, z: -1.5 + Math.floor(i / 7) * 2.6, rot: 0 };
}
function rackSlot(i) {
  return { x: -12 + (i % 5) * 3.4, z: -15 - Math.floor(i / 5) * 3.4, rot: 0 };
}
function containerSlot(i) {
  return { x: 42 + (i % 3) * 9, z: -8 - Math.floor(i / 3) * 9, rot: Math.PI/2 };
}

function buildRigMesh(rig, slot) {
  const g = new THREE.Group();
  const nGpu = rig.parts.gpu > 0 ? rig.parts.count : 0;
  const caseM = mat(0x14181f);
  const chassis = box(1.5, 0.75, 0.75, caseM); chassis.position.y = 0.42;
  g.add(chassis);
  // GPU-Slabs mit leuchtenden Streifen
  for (let i = 0; i < nGpu; i++) {
    const y = 0.28 + i * 0.13;
    const gpu = box(1.3, 0.09, 0.6, mat(0x22262f));
    gpu.position.set(0, y, 0.05);
    const stripe = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.05),
      new THREE.MeshBasicMaterial({ color: rig.parts.gpu >= 4 ? 0xff5db0 : 0x4da3ff }));
    stripe.position.set(0, y + 0.02, 0.36);
    g.add(gpu, stripe);
  }
  // Status-LED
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
  for (let i = 0; i < 3; i++) {   // Klimaanlagen auf dem Dach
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

/* Alle Gebäude-Meshes neu aufbauen (nach Laden) */
function rebuildAllMeshes() {
  for (const c of [...worldGroup.children]) {
    if (c.userData.dynamic) { worldGroup.remove(c); }
  }
  ledMats.length = 0;
  // Schreibtisch & Börsen-Board bleiben erhalten (statisch)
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
}

/* ---------------- Spieler & Steuerung ---------------- */

const player = {
  x: 0, z: 6, yaw: Math.PI, pitch: 0,
  vy: 0, y: 1.65,
};
const keys = {};
let pointerLocked = false;
let terminalOpen = false;

document.addEventListener('pointerlockchange', () => {
  pointerLocked = document.pointerLockElement === renderer.domElement;
});
addEventListener('keydown', e => {
  keys[e.code] = true;
  if (e.code === 'KeyE') tryInteract();
  if (e.code === 'KeyB') { toggleTerminal('build'); }
  if (e.code === 'KeyT') { toggleTerminal('trade'); }
  if (e.code === 'Escape' && terminalOpen) closeTerminal();
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('mousemove', e => {
  if (!pointerLocked) return;
  player.yaw -= e.movementX * 0.0023;
  player.pitch -= e.movementY * 0.0023;
  player.pitch = Math.max(-1.45, Math.min(1.45, player.pitch));
});
renderer.domElement.addEventListener('click', () => {
  if (!terminalOpen && $('menu').classList.contains('hidden')) {
    renderer.domElement.requestPointerLock();
  }
});

function updatePlayer(dt) {
  if (terminalOpen || $('menu').classList.contains('hidden') === false) return;
  const sp = (keys['ShiftLeft'] || keys['ShiftRight']) ? 11 : 5.2;
  let dx = 0, dz = 0;
  if (keys['KeyW']) dz -= 1;
  if (keys['KeyS']) dz += 1;
  if (keys['KeyA']) dx -= 1;
  if (keys['KeyD']) dx += 1;
  if (dx || dz) {
    const len = Math.hypot(dx, dz);
    dx /= len; dz /= len;
    const sin = Math.sin(player.yaw), cos = Math.cos(player.yaw);
    // vorwärts = (-sin, -cos) bei Kamera-Yaw; rechts = (cos, -sin)
    player.x += (dx * cos + dz * sin) * sp * dt;
    player.z += (dz * cos - dx * sin) * sp * dt;
  }
  player.x = Math.max(-280, Math.min(280, player.x));
  player.z = Math.max(-280, Math.min(280, player.z));
  camera.position.set(player.x, player.y, player.z);
  camera.rotation.set(0, 0, 0);
  camera.rotateY(player.yaw);
  camera.rotateX(player.pitch);
}

/* ---------------- Interaktion ---------------- */

const interactables = [
  { pos: starterPCPos, r: 3, label: 'Terminal öffnen', act: () => toggleTerminal('trade') },
  { pos: BOARD_POS,    r: 3.5, label: 'Börsen-Board ansehen', act: () => toggleTerminal('trade') },
];

function nearestInteractable() {
  let best = null, bd = 1e9;
  for (const it of interactables) {
    const d = Math.hypot(player.x - it.pos.x, player.z - it.pos.z);
    if (d < it.r && d < bd) { best = it; bd = d; }
  }
  return best;
}
function tryInteract() {
  if (terminalOpen || $('menu').classList.contains('hidden') === false) return;
  const it = nearestInteractable();
  if (it) it.act();
}

/* ---------------- Marktsimulation ---------------- */

const NEWS_POOL = [
  { txt:'Institutionelle Investoren steigen ein — {C} im Höhenflug!', dir:+1 },
  { txt:'Großer Fonds kauft {C} — Analysten euphorisch.', dir:+1 },
  { txt:'Celeb-Tweet befeuert {C} — Kurs explodiert.', dir:+1 },
  { txt:'Netzwerk-Upgrade von {C} erfolgreicher als erwartet.', dir:+1 },
  { txt:'Hackerangriff auf Börse — {C} stürzt ab!', dir:-1 },
  { txt:'Regulierungsbehörde prüft {C} — Unsicherheit wächst.', dir:-1 },
  { txt:'Whale wirft massive {C}-Menge auf den Markt.', dir:-1 },
  { txt:'FUD-Welle: {C} unter Druck.', dir:-1 },
];

let newsTimer = 30;

function marketTick() {
  for (const c of COINS) {
    const s = state.coins[c.sym];
    let drift = c.drift;
    if (s.trendLeft > 0) { drift += s.trend; s.trendLeft--; }
    s.price *= Math.exp(drift + c.vol * randn());
    if (s.price < c.price * 0.02) s.price = c.price * 0.02; // nie komplett wertlos
    s.hist.push(s.price);
    if (s.hist.length > MARKET_HIST) s.hist.shift();
  }
  newsTimer--;
  if (newsTimer <= 0) {
    newsTimer = 35 + Math.random()*70;
    const c = COINS[Math.floor(Math.random()*COINS.length)];
    const ev = NEWS_POOL[Math.floor(Math.random()*NEWS_POOL.length)];
    const strength = (0.0025 + Math.random()*0.004) * ev.dir;
    const s = state.coins[c.sym];
    s.trend = strength; s.trendLeft = 30 + Math.floor(Math.random()*30);
    setNews(ev.txt.replace('{C}', c.sym + ' (' + c.name + ')'));
    drawBoard();
  }
}

/* ---------------- Mining / Ökonomie ---------------- */

function totalHash() {
  return state.rigs.reduce((a, r) => a + r.hash, 0) +
         state.buildings.reduce((a, b) => a + BUILDINGS[b.type].hash, 0);
}
function totalPower() {
  return state.rigs.reduce((a, r) => a + r.power, 0) +
         state.buildings.reduce((a, b) => a + BUILDINGS[b.type].power, 0);
}
function miningTick() {
  const hash = totalHash();
  const mined = COINS.find(c => c.sym === state.minedCoin);
  const income = hash * INCOME_PER_MH * mined.mineMult;
  const power = totalPower() * POWER_COST_PER_W * GRID_FACTOR[state.gridLevel];
  state.money += income - power;
  // Mining-Ertrag in Coins gutschreiben (zum aktuellen Kurs in $ bewertet)
  if (income > 0) {
    const s = state.coins[state.minedCoin];
    const units = income / s.price;
    s.hold += units;
    s.avg = s.avg > 0 ? (s.avg + s.price) / 2 : s.price; // näherung
  }
  return { income, power };
}

function depotValue() {
  return COINS.reduce((a, c) => a + state.coins[c.sym].hold * state.coins[c.sym].price, 0);
}
function wealth() { return state.money + depotValue(); }

/* ---------------- Bauen ---------------- */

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
    id: state.rigSeq++,
    name: 'Rig #' + state.rigSeq,
    starter: false,
    parts: Object.assign({}, parts),
    hash: Math.round(hash*10)/10,
    power: gpuW + 60,
  };
  const slot = rigSlot(state.rigs.filter(r => !r.starter).length);
  rig.mesh = buildRigMesh(rig, slot);
  rig.mesh.userData.dynamic = true;
  state.rigs.push(rig);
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
  toast('🏗️ ' + def.name + ' errichtet!', 'green');
}

function buyGrid() {
  if (state.gridLevel >= GRID_UPGRADES.length) return;
  const up = GRID_UPGRADES[state.gridLevel];
  if (state.money < up.cost) { toast('❌ Nicht genug Geld!'); return; }
  state.money -= up.cost;
  state.gridLevel++;
  toast('⚡ ' + up.name.replace('—', '–') + ' aktiv! Stromkosten gesenkt.', 'green');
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
  $('pow' + 'er').textContent = '-' + fmtMoney(pow) + '/s';
  $('hash').textContent = fmtHash(totalHash());
}

/* ---------------- UI: Terminal ---------------- */

let activeTab = 'trade';
let selectedCoin = 'BTQ';

function toggleTerminal(tab) {
  if (terminalOpen && activeTab === tab) { closeTerminal(); return; }
  openTerminal(tab);
}
function openTerminal(tab) {
  terminalOpen = true;
  activeTab = tab || activeTab;
  $('terminal').classList.remove('hidden');
  document.exitPointerLock();
  renderTab();
}
function closeTerminal() {
  terminalOpen = false;
  $('terminal').classList.add('hidden');
  renderer.domElement.requestPointerLock();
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
  else renderHelp(body);
}

/* --- Markt-Tab --- */
function renderTrade(body) {
  const sel = state.coins[selectedCoin];
  let rows = '';
  for (const c of COINS) {
    const s = state.coins[c.sym];
    const h = s.hist;
    const chg = h.length > 60 ? (s.price / h[h.length-61] - 1) * 100 : 0;
    const cls = chg >= 0 ? 'green' : 'red';
    const value = s.hold * s.price;
    rows += '<tr data-sym="'+c.sym+'" style="cursor:pointer" class="'+(c.sym===selectedCoin?'sel':'')+'">'
      + '<td><span class="sym" style="color:'+c.color+'">'+c.sym+'</span><br><span class="name">'+c.name+'</span></td>'
      + '<td>'+fmtPrice(s.price)+'</td>'
      + '<td class="'+cls+'">'+(chg>=0?'+':'')+chg.toFixed(1)+'%</td>'
      + '<td>'+s.hold.toFixed(4)+'<br><span class="name">'+fmtMoney(value)+'</span></td>'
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
  body.innerHTML =
    '<table class="mkt"><tr><th>Coin</th><th>Kurs</th><th>1h</th><th>Depot</th><th>Betrag ($)</th><th>Handel</th></tr>'
    + rows + '</table>'
    + '<div class="hint">Gebühr: 0,5 % pro Trade · Klicke eine Zeile an, um den Chart unten zu wechseln.</div>'
    + '<div id="chartWrap"><div id="chartTitle"><span><b style="color:'+COINS.find(c=>c.sym===selectedCoin).color+'">'
    +   selectedCoin+'</b> <span class="name">'+COINS.find(c=>c.sym===selectedCoin).name+'</span></span>'
    +   '<span class="p">'+fmtPrice(sel.price)+'</span></div>'
    +   '<canvas id="chart" width="880" height="220"></canvas></div>';

  body.querySelectorAll('tr[data-sym]').forEach(tr => {
    tr.onclick = e => {
      if (e.target.tagName === 'BUTTON' || e.target.tagName === 'INPUT') return;
      selectedCoin = tr.dataset.sym; renderTab();
    };
  });
  body.querySelectorAll('[data-buy]').forEach(b => b.onclick = () => trade(b.dataset.buy, 'buy'));
  body.querySelectorAll('[data-sell]').forEach(b => b.onclick = () => trade(b.dataset.sell, 'sell'));
  body.querySelectorAll('[data-pct]').forEach(b => b.onclick = () => {
    const [sym, pct] = b.dataset.pct.split('|');
    const v = pct === '100' ? state.money : state.money * (+pct/100);
    $('amt-'+sym).value = Math.floor(v);
  });
  drawChart($('chart'), sel.hist, COINS.find(c=>c.sym===selectedCoin).color);
}

function trade(sym, kind) {
  const c = COINS.find(x => x.sym === sym);
  const s = state.coins[sym];
  const inp = $('amt-'+sym);
  let amt = parseFloat(inp.value) || 0;
  if (kind === 'sell') {
    const maxVal = s.hold * s.price;
    if (amt <= 0) { toast('❌ Betrag eingeben!'); return; }
    const val = Math.min(amt, maxVal);
    const units = val / s.price;
    const proceeds = val * (1 - FEE);
    // Durchschnittspreis anpassen
    s.hold -= units;
    state.money += proceeds;
    toast('📉 '+units.toFixed(4)+' '+sym+' verkauft: +'+fmtMoney(proceeds));
  } else {
    if (amt <= 0) { toast('❌ Betrag eingeben!'); return; }
    const val = Math.min(amt, state.money);
    const units = (val * (1 - FEE)) / s.price;
    s.avg = (s.avg * s.hold + s.price * units) / (s.hold + units);
    s.hold += units;
    state.money -= val;
    toast('📈 '+units.toFixed(4)+' '+sym+' gekauft für '+fmtMoney(val));
  }
  renderTab();
}

function drawChart(canvas, hist, color) {
  if (!canvas) return;
  const g = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  g.fillStyle = '#0b0e14'; g.fillRect(0, 0, W, H);
  if (hist.length < 2) return;
  const data = hist.slice(-160);
  let min = Math.min(...data), max = Math.max(...data);
  if (max - min < max * 0.001) max = min * 1.001 + 0.0001;
  const pad = 12;
  const px = i => pad + (i / (data.length - 1)) * (W - pad*2);
  const py = v => H - pad - ((v - min) / (max - min)) * (H - pad*2);
  // Fläche
  g.beginPath();
  g.moveTo(px(0), H);
  data.forEach((v, i) => g.lineTo(px(i), py(v)));
  g.lineTo(px(data.length-1), H);
  g.closePath();
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, color + '55'); grad.addColorStop(1, color + '00');
  g.fillStyle = grad; g.fill();
  // Linie
  g.beginPath();
  data.forEach((v, i) => i ? g.lineTo(px(i), py(v)) : g.moveTo(px(i), py(v)));
  g.strokeStyle = color; g.lineWidth = 2; g.stroke();
  // Akteller Wert
  g.fillStyle = color;
  g.beginPath(); g.arc(px(data.length-1), py(data[data.length-1]), 4, 0, 7); g.fill();
}

/* --- Bau-Tab --- */
function renderBuild(body) {
  const opt = (arr, sel) => arr.map((x, i) =>
    '<option value="'+i+'"'+(i===sel?' selected':'')+'>'+x.name+'</option>').join('');
  let html =
    '<div class="card"><h3>🖥️ Neuen Mining-PC zusammenbauen</h3>'
    + '<div class="sub">Wähle Komponenten — mehr GPUs = mehr Hashrate. Achtung: Das Netzteil muss reichen, sonst drosselt der PC auf 50 %!</div>'
    + '<div class="buildGrid"><div>'
    + '<div class="kv"><b>CPU</b></div><select id="selCpu">'+opt(CPUS, 0)+'</select>'
    + '<div class="kv"><b>RAM</b></div><select id="selRam">'+opt(RAMS, 0)+'</select>'
    + '<div class="kv"><b>Netzteil</b></div><select id="selPsu">'+opt(PSUS, 1)+'</select>'
    + '<div class="kv"><b>GPU-Modell</b></div><select id="selGpu">'+opt(GPUS, 2)+'</select>'
    + '<div class="kv"><b>Anzahl GPUs (0–4)</b></div><select id="selCount">'
    +   [0,1,2,3,4].map(n => '<option value="'+n+'"'+(n===2?' selected':'')+'>'+n+'</option>').join('')
    + '</select>'
    + '</div><div class="buildPreview" id="buildPrev"></div></div>'
    + '<div style="margin-top:12px"><button class="btn primary" id="btnBuild">PC zusammenbauen</button></div></div>';

  if (state.rigs.length + state.buildings.length > 0) {
    html += '<div class="card goalbox"><h3>🎯 Ziel: Krypto-Imperium</h3><div class="sub">Erreiche '+fmtHash(GOAL_HASH)+' Hashrate und '+fmtMoney(GOAL_WEALTH)+' Gesamtvermögen.</div>'
      + goalBar('Hashrate', totalHash(), GOAL_HASH, fmtHash)
      + goalBar('Vermögen', wealth(), GOAL_WEALTH, fmtMoney) + '</div>';
  }
  body.innerHTML = html;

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
      + '<div>📦 Platzbedarf: 1 Rig-Slot im Hof</div>'
      + '<div class="'+(net>=0?'green':'red')+'">≈ '+fmtMoney(net)+'/s Gewinn</div>';
  };
  ['selCpu','selRam','selPsu','selGpu','selCount'].forEach(id => $(id).onchange = updatePrev);
  updatePrev();
  $('btnBuild').onclick = () => {
    const p = { cpu:+$('selCpu').value, ram:+$('selRam').value, psu:+$('selPsu').value, gpu:+$('selGpu').value, count:+$('selCount').value };
    if (buildRig(p)) { renderTab(); }
  };
}

function goalBar(label, val, max, fmt) {
  const pct = Math.min(100, val/max*100);
  const done = val >= max;
  return '<div style="margin:8px 0"><div class="rigRow"><span>'+label+': <b class="'+(done?'green':'')+'">'+fmt(val)+' / '+fmt(max)+'</b></span>'
    + (done ? '<span class="tag on">✓ ERREICHT</span>' : '<span class="tag">'+pct.toFixed(0)+'%</span>')+'</div>'
    + '<div class="progress"><div style="width:'+pct+'%"></div></div></div>';
}

/* --- Ausbau-Tab --- */
function renderEstate(body) {
  const nRack = state.buildings.filter(b => b.type==='rack').length;
  const nCont = state.buildings.filter(b => b.type==='container').length;
  let html = '<div class="hint" style="margin:0 0 12px">Erweitere deinen Hof: Racks und Container erscheinen direkt in deiner Welt!</div>';
  for (const key of ['rack','container']) {
    const d = BUILDINGS[key];
    const cnt = key === 'rack' ? nRack : nCont;
    const net = d.hash * INCOME_PER_MH * COINS.find(c=>c.sym===state.minedCoin).mineMult
              - d.power * POWER_COST_PER_W * GRID_FACTOR[state.gridLevel];
    html += '<div class="card"><div class="rigRow"><div><h3>🏗️ '+d.name+'</h3><div class="sub">'+d.sub+'</div>'
      + '<div class="kv"><span>⚙️ <b>'+fmtHash(d.hash)+'</b></span><span>⚡ <b>'+d.power+' W</b></span>'
      + '<span>📦 <b>'+cnt+'x gebaut</b></span></div>'
      + '<div class="'+(net>=0?'green':'red')+'">≈ '+fmtMoney(net)+'/s Gewinn (vor Stromnetz-Bonus)</div></div>'
      + '<div style="text-align:right"><div class="big gold" style="font-size:22px;font-weight:700">'+fmtMoney(d.cost)+'</div>'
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
  body.innerHTML = html;
  body.querySelectorAll('[data-bld]').forEach(b => b.onclick = () => { buyBuilding(b.dataset.bld); renderTab(); });
  const bg = $('btnGrid'); if (bg) bg.onclick = () => { buyGrid(); renderTab(); };
}

/* --- Anlagen-Tab --- */
function renderRigs(body) {
  let html = '<div class="hint" style="margin:0 0 12px">Mining-Ziel: <b style="color:'+COINS.find(c=>c.sym===state.minedCoin).color+'">'+state.minedCoin+'</b> — die gemünzten Coins landen automatisch im Depot.</div>'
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
  html += '</div>';
  body.innerHTML = html;
  body.querySelectorAll('[data-mine]').forEach(b => b.onclick = () => {
    state.minedCoin = b.dataset.mine; renderTab();
    toast('⛏️ Es wird jetzt auf '+state.minedCoin+' gemined!');
  });
  body.querySelectorAll('[data-sellrig]').forEach(b => b.onclick = () => { sellRig(+b.dataset.sellrig); renderTab(); });
}

/* --- Hilfe-Tab --- */
function renderHelp(body) {
  body.innerHTML =
    '<div class="card"><h3>🎯 So spielst du</h3><div class="hint" style="margin-top:6px">'
    + 'Du startest mit <b>$500</b> und einem alten Starter-PC im Hof deiner Basis.<br><br>'
    + '<b>1. Handeln:</b> Kaufe Coins günstig am Börsen-Board (Taste <b>T</b>) und verkaufe teuer. Die Kurse bewegen sich live — News-Events sorgen für Crashes und Hypes!<br>'
    + '<b>2. Bauen:</b> Mit <b>B</b> kaufst du Komponenten und baust Mining-PCs. Jeder PC erscheint als 3D-Modell in deinem Hof.<br>'
    + '<b>3. Skalieren:</b> Ersetze Rigs durch Server-Racks und Datacenter-Container. Das Stromnetz-Upgrade senkt deine Stromkosten.<br>'
    + '<b>4. Ziel:</b> '+fmtHash(GOAL_HASH)+' Hashrate + '+fmtMoney(GOAL_WEALTH)+' Gesamtvermögen!</div></div>'
    + '<div class="card"><h3>🎮 Steuerung</h3><div class="hint" style="margin-top:6px">'
    + '<b>WASD</b> — bewegen · <b>Maus</b> — umsehen · <b>Shift</b> — sprinten<br>'
    + '<b>E</b> — interagieren (am PC / Board) · <b>T</b> — Markt · <b>B</b> — Bauen · <b>Esc</b> — schließen</div></div>'
    + '<div class="card"><h3>💾 Speichern</h3><div class="hint" style="margin-top:6px">Das Spiel speichert alle 10 Sekunden automatisch im Browser. Button unten setzt zurück.</div>'
    + '<button class="mini-btn sell" id="btnReset" style="margin-top:10px;padding:8px 16px">Spielstand löschen &amp; neu starten</button></div>';
  $('btnReset').onclick = () => {
    localStorage.removeItem('cryptoEmpireSave');
    state = freshState();
    rebuildAllMeshes();
    closeTerminal();
    toast('🔄 Neues Spiel gestartet!');
  };
}

/* ---------------- Speichern / Laden ---------------- */

function serialize() {
  return JSON.stringify({
    money: state.money,
    coins: state.coins,
    minedCoin: state.minedCoin,
    gridLevel: state.gridLevel,
    rigSeq: state.rigSeq,
    rigs: state.rigs.map(r => ({ id:r.id, name:r.name, starter:r.starter, parts:r.parts, hash:r.hash, power:r.power })),
    buildings: state.buildings.map(b => ({ type:b.type })),
    player: { x:player.x, z:player.z, yaw:player.yaw },
    playSeconds: state.playSeconds,
  });
}
function saveGame() {
  try { localStorage.setItem('cryptoEmpireSave', serialize()); } catch (e) {}
}
function loadGame() {
  try {
    const raw = localStorage.getItem('cryptoEmpireSave');
    if (!raw) return false;
    const d = JSON.parse(raw);
    if (!d || typeof d.money !== 'number') return false;
    state = freshState();
    Object.assign(state, {
      money: d.money, coins: d.coins, minedCoin: d.minedCoin,
      gridLevel: d.gridLevel||0, rigSeq: d.rigSeq||1,
      rigs: d.rigs || [], buildings: d.buildings || [],
      playSeconds: d.playSeconds||0,
    });
    if (d.player) { player.x = d.player.x; player.z = d.player.z; player.yaw = d.player.yaw; }
    rebuildAllMeshes();
    return true;
  } catch (e) { return false; }
}
setInterval(saveGame, 10000);

/* ---------------- Start ---------------- */

function startGame(cont) {
  const loaded = cont && loadGame();
  if (!loaded) {
    state = freshState();
    rebuildAllMeshes();
    setNews('Willkommen! Dein Starter-PC läuft. Drücke B, um zu bauen — oder T für den Markt.');
  } else {
    setNews('Spielstand geladen. Willkommen zurück!');
  }
  $('menu').classList.add('hidden');
  $('hud').classList.remove('hidden');
  renderer.domElement.requestPointerLock();
  toast(loaded ? '💾 Spielstand geladen!' : '🎮 Viel Erfolg, Crypto-Tycoon!');
}
$('btnNew').onclick = () => startGame(false);
$('btnContinue').onclick = () => startGame(true);
if (!localStorage.getItem('cryptoEmpireSave')) $('btnContinue').disabled = true;

state = freshState();   // zuerst: Spielzustand (Board zeichnet beim Bau schon Kurse)
buildWorld();

/* ---------------- Hauptschleife ---------------- */

let last = performance.now();
let marketAcc = 0, mineAcc = 0, lastInc = 0, lastPow = 0;
let dayT = 0.35; // Tageszeit 0..1

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  state.playSeconds += dt;

  // Markt & Mining: 1 Tick pro Sekunde
  marketAcc += dt; mineAcc += dt;
  if (marketAcc >= 1) {
    marketAcc -= 1;
    marketTick();
    if (!terminalOpen) drawBoard();
  }
  if (mineAcc >= 1) {
    mineAcc -= 1;
    const r = miningTick();
    lastInc = r.income; lastPow = r.power;
  }

  hudTimer += dt;
  if (hudTimer > 0.25) { hudTimer = 0; updateHUD(lastInc, lastPow); }

  // Tag/Nacht
  dayT = (dayT + dt / 240) % 1;
  const elev = Math.sin(dayT * Math.PI * 2);
  const dayF = Math.max(0, Math.min(1, elev * 2 + 0.3));
  const night = new THREE.Color(0x0a0d18), dayC = new THREE.Color(0x87b5e8);
  scene.background.copy(night).lerp(dayC, dayF);
  scene.fog.color.copy(scene.background);
  sun.position.set(Math.cos(dayT*Math.PI*2)*100, Math.max(5, elev*120), 40);
  sun.intensity = Math.max(0, elev) * 1.5;
  hemi.intensity = 0.15 + dayF * 0.6;

  // LEDs blinken
  const t = now / 1000;
  for (let i = 0; i < ledMats.length; i++) {
    const l = ledMats[i];
    l.m.opacity = 0.5 + 0.5 * Math.sin(t*4 + l.off);
    l.m.transparent = true;
  }

  // Interaktions-Prompt
  if (!terminalOpen) {
    const it = nearestInteractable();
    if (it) { $('prompt').classList.remove('hidden'); $('promptTxt').textContent = it.label; }
    else $('prompt').classList.add('hidden');
  } else {
    $('prompt').classList.add('hidden');
  }

  updatePlayer(dt);
  renderer.render(scene, camera);
}
requestAnimationFrame(animate);
