<?php
/**
 * CRYPTO EMPIRE — PHP-Backend (eine Datei, SQLite, keine Abhängigkeiten)
 * Endpunkte (?action=...): ping, register, login, logout, me, market, trade, save, load, leaderboard
 * Deploy: ganzen server/-Ordner auf einen PHP-Host legen (PHP 7.4+, pdo_sqlite). Fertig.
 */
declare(strict_types=1);
session_start();
header('Content-Type: application/json; charset=utf-8');

const TICK_INTERVAL = 2;        // Sekunden pro Markt-Tick
const MAX_TICKS_PER_CALL = 300; // Sicherheitsbremse beim Aufholen
const FEE = 0.005;
const DB_FILE = __DIR__ . '/data.sqlite';

$COINS = [
  // Blue Chips
  'BTQ'  => ['base' => 60000,   'vol' => 0.004,  'drift' => 0.00025, 'name' => 'Bitquartz',  'cat' => 'Blue Chip'],
  'ETR'  => ['base' => 3500,    'vol' => 0.006,  'drift' => 0.00030, 'name' => 'Etherium',   'cat' => 'Blue Chip'],
  'STBL' => ['base' => 1,       'vol' => 0.0006, 'drift' => 0,       'name' => 'StableCoin', 'cat' => 'Stable'],
  // Growth
  'SOLR' => ['base' => 120,     'vol' => 0.011,  'drift' => 0.00040, 'name' => 'Solarana',   'cat' => 'Growth'],
  'AXLR' => ['base' => 42,      'vol' => 0.013,  'drift' => 0.00045, 'name' => 'Axelarion',  'cat' => 'Growth'],
  'RNKR' => ['base' => 8.5,     'vol' => 0.015,  'drift' => 0.00035, 'name' => 'Ronkoin',    'cat' => 'Growth'],
  'LNKW' => ['base' => 15,      'vol' => 0.010,  'drift' => 0.00028, 'name' => 'LinkWave',   'cat' => 'Growth'],
  // Memecoins
  'DOGZ' => ['base' => 0.08,    'vol' => 0.020,  'drift' => 0.00020, 'name' => 'DogeZilla',  'cat' => 'Meme'],
  'PEPZ' => ['base' => 0.0031,  'vol' => 0.028,  'drift' => 0.00018, 'name' => 'PepeZap',    'cat' => 'Meme'],
  'FROG' => ['base' => 0.00042, 'vol' => 0.034,  'drift' => 0.00015, 'name' => 'FrogCoin',   'cat' => 'Meme'],
];

$NEWS = [
  [+1, 'Institutionelle Investoren steigen ein — {C} im Höhenflug!'],
  [+1, 'Großer Fonds kauft {C} — Analysten euphorisch.'],
  [+1, 'Celeb-Tweet befeuert {C} — Kurs explodiert.'],
  [+1, 'Netzwerk-Upgrade von {C} erfolgreicher als erwartet.'],
  [+1, '{C}ETF genehmigt! Wall Street jubelt.'],
  [+1, 'Städtischer Stromkonzern akzeptiert jetzt {C} als Zahlungsmittel.'],
  [+1, 'Auserwählter Validator-Pool verdoppelt {C}-Staking-Rendite.'],
  [+1, 'Hedgefonds-Chef: "{C} ist das Asset des Jahrzehnts."'],
  [+1, 'Neue Mining-Rig-Generation macht {C} populärer denn je.'],
  [-1, 'Hackerangriff auf Börse — {C} stürzt ab!'],
  [-1, 'Regulierungsbehörde prüft {C} — Unsicherheit wächst.'],
  [-1, 'Whale wirft massive {C}-Menge auf den Markt.'],
  [-1, 'FUD-Welle: {C} unter Druck.'],
  [-1, 'Chef-Entwickler von {C} tritt überraschend zurück.'],
  [-1, 'Börsenaufsicht verhängt Strafe gegen {C}-Foundation.'],
  [-1, 'Gerücht: 51 %-Angriff auf {C}-Netzwerk?'],
  [-1, 'Krypto-YouTube-Kanal verkauft heimlich seine {C}-Position — Community empört.'],
  [-1, 'Strompreise steigen — Miner werfen {C}-Maschinen auf den Markt.'],
];

/* ---------- DB ---------- */
$db = new PDO('sqlite:' . DB_FILE);
$db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$db->exec('CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  pass TEXT NOT NULL,
  created INTEGER NOT NULL)');
$db->exec('CREATE TABLE IF NOT EXISTS states(
  user_id INTEGER PRIMARY KEY,
  data TEXT NOT NULL,
  updated INTEGER NOT NULL)');
$db->exec('CREATE TABLE IF NOT EXISTS market(
  sym TEXT PRIMARY KEY, price REAL NOT NULL, hist TEXT NOT NULL,
  trend REAL NOT NULL DEFAULT 0, trend_left INTEGER NOT NULL DEFAULT 0)');
$db->exec('CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY, v TEXT)');
$db->exec('CREATE TABLE IF NOT EXISTS news(t INTEGER NOT NULL, txt TEXT NOT NULL)');
$db->exec('CREATE TABLE IF NOT EXISTS mp_rooms(
  code TEXT PRIMARY KEY, host_uid INTEGER NOT NULL, created INTEGER NOT NULL)');
$db->exec('CREATE TABLE IF NOT EXISTS mp_members(
  code TEXT NOT NULL, uid INTEGER NOT NULL, name TEXT NOT NULL,
  x REAL NOT NULL DEFAULT 0, z REAL NOT NULL DEFAULT 0, yaw REAL NOT NULL DEFAULT 0,
  weapon INTEGER NOT NULL DEFAULT 0, updated INTEGER NOT NULL,
  PRIMARY KEY(code, uid))');
$db->exec('CREATE TABLE IF NOT EXISTS mp_chat(
  id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT NOT NULL,
  name TEXT NOT NULL, msg TEXT NOT NULL, t INTEGER NOT NULL)');
$db->exec('CREATE TABLE IF NOT EXISTS mp_hits(
  id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT NOT NULL,
  target_uid INTEGER NOT NULL, by_name TEXT NOT NULL, amount REAL NOT NULL, t INTEGER NOT NULL)');

/* ---------- Helpers ---------- */
function out(array $a): never { echo json_encode($a, JSON_UNESCAPED_UNICODE); exit; }
function fail(string $msg): never { out(['ok' => false, 'error' => $msg]); }
function body(): array {
  $raw = file_get_contents('php://input');
  $j = json_decode($raw ?: '[]', true);
  return is_array($j) ? $j : [];
}
function currentUser(): ?array {
  if (empty($_SESSION['uid'])) return null;
  global $db;
  $st = $db->prepare('SELECT id, username FROM users WHERE id = ?');
  $st->execute([$_SESSION['uid']]);
  $u = $st->fetch(PDO::FETCH_ASSOC);
  return $u ?: null;
}
function freshState(): array {
  $coins = [];
  foreach ($GLOBALS['COINS'] as $sym => $c) $coins[$sym] = ['hold' => 0, 'avg' => 0];
  return [
    'money' => 500, 'minedCoin' => 'BTQ', 'gridLevel' => 0, 'playSeconds' => 0,
    'coins' => $coins,
    'rigs' => [], 'buildings' => [],
  ];
}
function getState(int $uid): array {
  global $db;
  $st = $db->prepare('SELECT data FROM states WHERE user_id = ?');
  $st->execute([$uid]);
  $row = $st->fetch(PDO::FETCH_ASSOC);
  if (!$row) { $s = freshState(); saveState($uid, $s); return $s; }
  $s = json_decode($row['data'], true) ?: freshState();
  // Neu hinzugekommene Coins nachträglich in alte Spielstände einfügen
  if (!isset($s['coins']) || !is_array($s['coins'])) $s['coins'] = [];
  foreach ($GLOBALS['COINS'] as $sym => $c) {
    if (!isset($s['coins'][$sym]) || !is_array($s['coins'][$sym])) $s['coins'][$sym] = ['hold' => 0, 'avg' => 0];
  }
  return $s;
}
function saveState(int $uid, array $s): void {
  global $db;
  // Grund-Validierung: keine negativen Werte durch Manipulation
  $s['money'] = max(0.0, (float)($s['money'] ?? 0));
  $s['bank'] = max(0.0, (float)($s['bank'] ?? 0));
  foreach (($s['coins'] ?? []) as $k => $c) {
    if (!is_array($c)) unset($s['coins'][$k]);
    else $s['coins'][$k]['hold'] = max(0.0, (float)($c['hold'] ?? 0));
  }
  $st = $db->prepare('INSERT INTO states(user_id, data, updated) VALUES(?,?,?)
      ON CONFLICT(user_id) DO UPDATE SET data=excluded.data, updated=excluded.updated');
  $st->execute([$uid, json_encode($s), time()]);
}
function marketTickNews(): void {
  global $db, $NEWS, $COINS;
  if (mt_rand(1, 60) !== 1) return;
  $syms = array_keys($COINS);
  $sym = $syms[mt_rand(0, count($syms) - 1)];
  $ev = $NEWS[mt_rand(0, count($NEWS) - 1)];
  $trend = (0.0025 + mt_rand() / mt_getrandmax() * 0.004) * $ev[0];
  $st = $db->prepare('UPDATE market SET trend = ?, trend_left = ? WHERE sym = ?');
  $st->execute([$trend, 30 + mt_rand(0, 30), $sym]);
  $db->prepare('INSERT INTO news(t, txt) VALUES(?,?)')
     ->execute([time(), str_replace('{C}', $sym, $ev[1])]);
}
/** Markt deterministisch aufholen (Server =单 Quelle der Wahrheit) */
function advanceMarket(): void {
  global $db, $COINS;
  $st = $db->prepare("SELECT v FROM meta WHERE k='last_tick'");
  $st->execute();
  $last = (int)($st->fetchColumn() ?: 0);
  $now = (int)floor(time() / TICK_INTERVAL);
  if ($last === 0) { // Initialisierung
    foreach ($COINS as $sym => $c) {
      $db->prepare('INSERT OR IGNORE INTO market(sym, price, hist, trend, trend_left) VALUES(?,?,?,?,0)')
         ->execute([$sym, $c['base'], json_encode([$c['base']]), 0]);
    }
    $db->prepare("INSERT OR REPLACE INTO meta(k,v) VALUES('last_tick',?)")->execute([(string)$now]);
    return;
  }
  $ticks = min(MAX_TICKS_PER_CALL, max(0, $now - $last));
  if ($ticks <= 0) { // trotzdem fehlende Coins (nach Update) anlegen
    foreach ($COINS as $sym => $c) {
      $db->prepare('INSERT OR IGNORE INTO market(sym, price, hist, trend, trend_left) VALUES(?,?,?,?,0)')
         ->execute([$sym, $c['base'], json_encode([$c['base']]), 0]);
    }
    return;
  }
  foreach ($COINS as $sym => $c) {
    $db->prepare('INSERT OR IGNORE INTO market(sym, price, hist, trend, trend_left) VALUES(?,?,?,?,0)')
       ->execute([$sym, $c['base'], json_encode([$c['base']]), 0]);
  }
  $rows = $db->query('SELECT * FROM market')->fetchAll(PDO::FETCH_ASSOC);
  foreach ($rows as $r) {
    $price = (float)$r['price'];
    $hist = json_decode($r['hist'], true) ?: [];
    $trend = (float)$r['trend']; $trendLeft = (int)$r['trend_left'];
    $vol = $COINS[$r['sym']]['vol']; $drift = $COINS[$r['sym']]['drift'];
    $cat = $COINS[$r['sym']]['cat'] ?? 'Growth';
    $base = $COINS[$r['sym']]['base'];
    for ($i = 0; $i < $ticks; $i++) {
      $d = $drift + ($trendLeft > 0 ? $trend : 0);
      if ($trendLeft > 0) $trendLeft--;
      $price *= exp($d + $vol * (mt_rand() / mt_getrandmax() * 2 - 1) * 1.7);
      // Seltene Pump-/Crash-Events (Memecoins häufiger)
      $pPump = $cat === 'Meme' ? 0.0022 : ($cat === 'Growth' ? 0.0012 : 0.0006);
      if (mt_rand() / mt_getrandmax() < $pPump) {
        $up = mt_rand(0, 1) === 1;
        $mag = 0.06 + mt_rand() / mt_getrandmax() * 0.14;
        $price *= exp($up ? $mag : -$mag);
        $trend = ($up ? 1 : -1) * $mag / 40;
        $trendLeft = 40;
      }
      // Mean-Reversion zur Basis
      if ($price > $base * 4) $price *= 1 - 0.0008;
      if ($price < $base * 0.25) $price *= 1 + 0.0008;
      $price = max($price, $base * 0.02);
      $hist[] = $price;
    }
    if (count($hist) > 300) $hist = array_slice($hist, -300);
    $db->prepare('UPDATE market SET price=?, hist=?, trend_left=? WHERE sym=?')
       ->execute([$price, json_encode($hist), $trendLeft, $r['sym']]);
  }
  marketTickNews();
  $db->prepare("UPDATE meta SET v=? WHERE k='last_tick'")->execute([(string)$now]);
}
function marketData(): array {
  global $db, $COINS;
  $rows = $db->query('SELECT * FROM market')->fetchAll(PDO::FETCH_ASSOC);
  $coins = [];
  foreach ($rows as $r) {
    $hist = json_decode($r['hist'], true) ?: [];
    $chg = count($hist) > 30 ? ((end($hist) / $hist[count($hist)-31]) - 1) * 100 : 0;
    $coins[$r['sym']] = ['price' => (float)$r['price'], 'chg' => round($chg, 2)];
  }
  $n = $db->query('SELECT txt FROM news ORDER BY t DESC LIMIT 1')->fetchColumn();
  return ['coins' => $coins, 'news' => $n ?: 'Markt startet…', 'time' => time()];
}

/* ---------- Routing ---------- */
$action = $_GET['action'] ?? '';
$body = body();

switch ($action) {
  case 'ping': {
    advanceMarket();
    $n = (int)$db->query('SELECT COUNT(*) FROM users')->fetchColumn();
    out(['ok' => true, 'online' => true, 'users' => $n, 'user' => currentUser()['username'] ?? null]);
  }

  case 'register': {
    $u = trim((string)($body['user'] ?? ''));
    $p = (string)($body['pass'] ?? '');
    if (!preg_match('/^[A-Za-z0-9_\-]{3,20}$/', $u)) fail('Name: 3–20 Zeichen (a-z, 0-9, _ -)');
    if (strlen($p) < 6) fail('Passwort: mindestens 6 Zeichen');
    $st = $db->prepare('SELECT id FROM users WHERE username = ?');
    $st->execute([$u]);
    if ($st->fetch()) fail('Name schon vergeben!');
    $db->prepare('INSERT INTO users(username, pass, created) VALUES(?,?,?)')
       ->execute([$u, password_hash($p, PASSWORD_DEFAULT), time()]);
    $_SESSION['uid'] = (int)$db->lastInsertId();
    saveState($_SESSION['uid'], freshState());
    out(['ok' => true, 'user' => $u, 'state' => freshState()]);
  }

  case 'login': {
    $u = trim((string)($body['user'] ?? ''));
    $p = (string)($body['pass'] ?? '');
    $st = $db->prepare('SELECT id, pass FROM users WHERE username = ?');
    $st->execute([$u]);
    $row = $st->fetch(PDO::FETCH_ASSOC);
    if (!$row || !password_verify($p, $row['pass'])) fail('Name oder Passwort falsch');
    $_SESSION['uid'] = (int)$row['id'];
    session_regenerate_id(true);
    out(['ok' => true, 'user' => $u, 'state' => getState((int)$row['id'])]);
  }

  case 'logout': { session_destroy(); out(['ok' => true]); }

  case 'me': {
    $u = currentUser();
    if (!$u) out(['ok' => true, 'user' => null]);
    out(['ok' => true, 'user' => $u['username'], 'state' => getState((int)$u['id'])]);
  }

  case 'market': {
    advanceMarket();
    out(['ok' => true] + marketData());
  }

  case 'trade': {
    $u = currentUser();
    if (!$u) fail('Nicht eingeloggt');
    $sym = (string)($body['sym'] ?? '');
    $side = (string)($body['side'] ?? '');
    $usd = (float)($body['usd'] ?? 0);
    global $COINS;
    if (!isset($COINS[$sym])) fail('Unbekannter Coin');
    if (!in_array($side, ['buy', 'sell'], true)) fail('Unbekannte Seite');
    if ($usd <= 0) fail('Betrag muss positiv sein');
    advanceMarket();
    $st = $db->prepare('SELECT price FROM market WHERE sym = ?');
    $st->execute([$sym]);
    $price = (float)$st->fetchColumn();
    $s = getState((int)$u['id']);
    $co = $s['coins'][$sym] ?? ['hold' => 0, 'avg' => 0];
    $msg = '';
    if ($side === 'buy') {
      $val = min($usd, $s['money']);
      if ($val < 0.01) fail('Nicht genug Geld');
      $units = ($val * (1 - FEE)) / $price;
      $co['avg'] = $co['hold'] + $units > 0
        ? ($co['avg'] * $co['hold'] + $price * $units) / ($co['hold'] + $units) : $price;
      $co['hold'] += $units;
      $s['money'] -= $val;
      $msg = 'Kaufe ' . round($units, 6) . " $sym";
    } else {
      $holdVal = $co['hold'] * $price;
      $val = min($usd, $holdVal);
      if ($val < 0.01) fail('Nichts zu verkaufen');
      $units = $val / $price;
      $co['hold'] -= $units;
      $s['money'] += $val * (1 - FEE);
      $msg = 'Verkaufe ' . round($units, 6) . " $sym";
    }
    $s['coins'][$sym] = $co;
    saveState((int)$u['id'], $s);
    out(['ok' => true, 'msg' => $msg, 'state' => $s, 'price' => $price]);
  }

  case 'save': {
    $u = currentUser();
    if (!$u) fail('Nicht eingeloggt');
    $s = $body['state'] ?? null;
    if (!is_array($s)) fail('Kein Zustand');
    saveState((int)$u['id'], $s);
    out(['ok' => true]);
  }

  case 'load': {
    $u = currentUser();
    if (!$u) fail('Nicht eingeloggt');
    out(['ok' => true, 'state' => getState((int)$u['id'])]);
  }

  case 'leaderboard': {
    advanceMarket();
    $prices = [];
    foreach ($db->query('SELECT sym, price FROM market') as $r) $prices[$r['sym']] = (float)$r['price'];
    $rows = $db->query('SELECT s.user_id, s.data, u.username FROM states s JOIN users u ON u.id = s.user_id')->fetchAll(PDO::FETCH_ASSOC);
    $lb = [];
    foreach ($rows as $r) {
      $s = json_decode($r['data'], true);
      if (!is_array($s)) continue;
      $wealth = (float)($s['money'] ?? 0);
      foreach (($s['coins'] ?? []) as $sym => $c) {
        if (isset($prices[$sym])) $wealth += (float)($c['hold'] ?? 0) * $prices[$sym];
      }
      $lb[] = ['user' => $r['username'], 'wealth' => round($wealth, 2)];
    }
    usort($lb, fn($a, $b) => $b['wealth'] <=> $a['wealth']);
    out(['ok' => true, 'list' => array_slice($lb, 0, 10)]);
  }

  /* ---------- Multiplayer (lokale Runde per Einladungscode) ---------- */

  case 'mp_create': {
    $u = currentUser(); if (!$u) fail('Nicht eingeloggt');
    $code = str_pad((string)mt_rand(1000, 9999), 4);
    $db->prepare('INSERT OR REPLACE INTO mp_rooms(code, host_uid, created) VALUES(?,?,?)')
       ->execute([$code, (int)$u['id'], time()]);
    $db->prepare('INSERT OR REPLACE INTO mp_members(code, uid, name, x, z, yaw, weapon, updated) VALUES(?,?,?,?,?,0,0,?)')
       ->execute([$code, (int)$u['id'], $u['username'], 0, 6, time()]);
    out(['ok' => true, 'code' => $code]);
  }

  case 'mp_join': {
    $u = currentUser(); if (!$u) fail('Nicht eingeloggt');
    $code = trim((string)($body['code'] ?? ''));
    $st = $db->prepare('SELECT code FROM mp_rooms WHERE code = ?');
    $st->execute([$code]);
    if (!$st->fetch()) fail('Raum nicht gefunden');
    $db->prepare('INSERT OR REPLACE INTO mp_members(code, uid, name, x, z, yaw, weapon, updated) VALUES(?,?,?,?,?,0,0,?)')
       ->execute([$code, (int)$u['id'], $u['username'], 8, 6, time()]);
    $db->prepare('INSERT INTO mp_chat(code, name, msg, t) VALUES(?,?,?,?)')
       ->execute([$code, 'System', $u['username'] . ' ist beigetreten!', time()]);
    out(['ok' => true, 'code' => $code]);
  }

  case 'mp_leave': {
    $u = currentUser(); if (!$u) fail('Nicht eingeloggt');
    $db->prepare('DELETE FROM mp_members WHERE uid = ?')->execute([(int)$u['id']]);
    out(['ok' => true]);
  }

  case 'mp_state': {
    $u = currentUser(); if (!$u) fail('Nicht eingeloggt');
    $code = trim((string)($body['code'] ?? ''));
    $x = (float)($body['x'] ?? 0); $z = (float)($body['z'] ?? 0);
    $yaw = (float)($body['yaw'] ?? 0); $weapon = !empty($body['weapon']) ? 1 : 0;
    $db->prepare('UPDATE mp_members SET x=?, z=?, yaw=?, weapon=?, updated=? WHERE code=? AND uid=?')
       ->execute([$x, $z, $yaw, $weapon, time(), $code, (int)$u['id']]);
    // Alte Mitglieder (30 s inaktiv) entfernen
    $db->prepare('DELETE FROM mp_members WHERE code = ? AND updated < ?')
       ->execute([$code, time() - 30]);
    $st = $db->prepare('SELECT uid, name, x, z, yaw, weapon FROM mp_members WHERE code = ?');
    $st->execute([$code]);
    $players = $st->fetchAll(PDO::FETCH_ASSOC);
    // Neue Treffer seit letztem Poll abholen
    $st = $db->prepare('SELECT by_name, amount, t FROM mp_hits WHERE code = ? AND target_uid = ? AND t > ?');
    $st->execute([$code, (int)$u['id'], time() - 10]);
    $hits = $st->fetchAll(PDO::FETCH_ASSOC);
    $st = $db->prepare('SELECT name, msg, t FROM mp_chat WHERE code = ? ORDER BY id DESC LIMIT 8');
    $st->execute([$code]);
    $chat = array_reverse($st->fetchAll(PDO::FETCH_ASSOC));
    out(['ok' => true, 'players' => $players, 'hits' => $hits, 'chat' => $chat]);
  }

  case 'mp_shoot': {
    $u = currentUser(); if (!$u) fail('Nicht eingeloggt');
    $code = trim((string)($body['code'] ?? ''));
    // Ziel per Name (Client kennt nur Namen) ODER uid
    $targetUid = 0; $targetName = trim((string)($body['targetName'] ?? ''));
    if ($targetName !== '') {
      $st = $db->prepare('SELECT uid FROM mp_members WHERE code = ? AND name = ?');
      $st->execute([$code, $targetName]);
      $row = $st->fetch(PDO::FETCH_ASSOC);
      if ($row) $targetUid = (int)$row['uid'];
    } else {
      $targetUid = (int)($body['target'] ?? 0);
    }
    if (!$targetUid) fail('Spieler nicht im Raum');
    if ($targetUid === (int)$u['id']) fail('Selbstschuss? Nette Idee, aber nein.');
    $st = $db->prepare('SELECT x, z FROM mp_members WHERE code = ? AND uid = ?');
    $st->execute([$code, (int)$u['id']]);
    $me = $st->fetch(PDO::FETCH_ASSOC);
    $st = $db->prepare('SELECT x, z, name FROM mp_members WHERE code = ? AND uid = ?');
    $st->execute([$code, $targetUid]);
    $t = $st->fetch(PDO::FETCH_ASSOC);
    if (!$me || !$t) fail('Spieler nicht im Raum');
    $dist = sqrt(($me['x'] - $t['x'])**2 + ($me['z'] - $t['z'])**2);
    if ($dist > 20) fail('Ziel zu weit weg (' . round($dist) . ' m)');
    // Waffen-Stufe des Schützen: 1=Paintball, 2=Nerf, 3=Laser (Betrag + Reichweite)
    $WLVL = [1 => ['pay' => 50.0,  'range' => 20],
             2 => ['pay' => 120.0, 'range' => 28],
             3 => ['pay' => 300.0, 'range' => 40]];
    $lvl = max(1, min(3, (int)($body['weaponLvl'] ?? 1)));
    if ($dist > $WLVL[$lvl]['range']) fail('Ziel zu weit weg (' . round($dist) . ' m — max ' . $WLVL[$lvl]['range'] . ' m)');
    $amount = $WLVL[$lvl]['pay'];
    $ts = getState($targetUid); $ms = getState((int)$u['id']);
    // Cheat-Schutz: Schütze muss die Waffen-Stufe wirklich besitzen
    $owned = max(0, min(3, (int)($ms['weaponLvl'] ?? (isset($ms['weapon']) && $ms['weapon'] ? 1 : 0))));
    if ($lvl > max(1, $owned)) $lvl = max(1, $owned);
    if ($dist > $WLVL[$lvl]['range']) fail('Ziel zu weit weg (' . round($dist) . ' m — max ' . $WLVL[$lvl]['range'] . ' m)');
    $amount = $WLVL[$lvl]['pay'];
    if ($ts['money'] < $amount) { $amount = $ts['money']; }
    if ($amount < 1) fail('Ziel hat kein Geld');
    $ts['money'] -= $amount; $ms['money'] += $amount;
    saveState($targetUid, $ts); saveState((int)$u['id'], $ms);
    $db->prepare('INSERT INTO mp_hits(code, target_uid, by_name, amount, t) VALUES(?,?,?,?,?)')
       ->execute([$code, $targetUid, $u['username'], $amount, time()]);
    $db->prepare('INSERT INTO mp_chat(code, name, msg, t) VALUES(?,?,?,?)')
       ->execute([$code, 'System', $u['username'] . ' hat ' . $t['name'] . ' getroffen (-$' . round($amount) . ')', time()]);
    out(['ok' => true, 'amount' => $amount]);
  }

  case 'mp_chat': {
    $u = currentUser(); if (!$u) fail('Nicht eingeloggt');
    $code = trim((string)($body['code'] ?? ''));
    $msg = trim(function_exists('mb_substr') ? mb_substr((string)($body['msg'] ?? ''), 0, 120) : substr((string)($body['msg'] ?? ''), 0, 120));
    if ($msg === '') fail('Leere Nachricht');
    $db->prepare('INSERT INTO mp_chat(code, name, msg, t) VALUES(?,?,?,?)')
       ->execute([$code, $u['username'], $msg, time()]);
    out(['ok' => true]);
  }

  default:
    fail('Unbekannte Aktion');
}
