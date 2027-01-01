# Crypto Empire — Hosting-Anleitung

## Modi

| Modus | Wann | Features |
|---|---|---|
| **Offline** | Kein PHP-Server erreichbar | Spielen sofort, Spielstand im Browser (localStorage) |
| **Online** | PHP-Backend erreichbar | Accounts, Cloud-Spielstand, **geteilte Marktkurse für alle Spieler**, serverseitig geprüfte Trades, globale Rangliste |

Das Spiel erkennt automatisch, ob `server/api.php` erreichbar ist.

## Variante A: GitHub Pages (läuft schon, rein statisch)

- URL: https://tech-magic-glitch.github.io/crypto-empire/
- → **Offline-Modus** (GitHub Pages kann kein PHP)
- Updates: Dateien ändern → `git add -A && git commit -m "..." && git push`

## Variante B: Voller Online-Modus (PHP-Host)

Das Spiel + `server/`-Ordner auf einen PHP-Host legen (PHP 7.4+, `pdo_sqlite` — Standard bei fast allen Hostern).

1. **InfinityFree / bplaced / 000webhost** (kostenlos):
   - Account erstellen → FTP-Zugangsdaten notieren
   - Kompletten Projektordner per FileZilla in `htdocs/` hochladen
   - Fertig — `index.html` + `server/api.php` liegen nebeneinander
2. **Eigener Webspace (IONOS, Strato, All-Inkl…)**: gleiches Vorgehen per FTP.
3. **Lokal testen**: `start-php.bat` doppelklicken (braucht PHP in PATH oder den Ordner `dev/php`).

Die SQLite-Datenbank (`server/data.sqlite`) wird beim ersten Request automatisch angelegt.
Vor dem Hochladen ggf. löschen, um Testdaten zu entfernen.

## Variante C: Server auf dem eigenen PC (für Multiplayer mit Freunden)

1. **`SERVER-STARTEN.bat` doppelklicken** (im Projektordner).
2. Beim ersten Start lädt das Skript automatisch PHP 8.3 herunter (`dev/php/`) — einmalig, ~8 MB.
3. Danach läuft der Server auf `http://localhost:8421` und der Browser öffnet sich von selbst.
4. **Freunde / Handy im selben WLAN**: das Fenster zeigt deine WLAN-Adresse an,
   z. B. `http://192.168.1.50:8421` — diese im Handy-Browser öffnen.
5. Im Spiel: Account erstellen → **Taste L** bzw. Pause-Menü → „🌐 Lokaler Multiplayer starten" → Raum erstellen → Code teilen.

Hinweise:
- Das Fenster muss **offen bleiben**, solange gespielt wird (Strg+C oder Fenster schließen = Server aus).
- Windows-Firewall: beim ersten Start auf „Zulassen" klicken, sonst kommen Handys nicht rein.
- Spielstände liegen in `server/data.sqlite` — Backup = Datei kopieren.
- Server ist nur im Heimnetz erreichbar (kein Port-Forwarding). Für Internet-Multiplayer: Variante B (PHP-Host).

## API-Endpunkte (server/api.php?action=…)

| Action | Methode | Beschreibung |
|---|---|---|
| `ping` | GET | Erreichbarkeit + angemeldeter Nutzer |
| `register` | POST `{user, pass}` | Account anlegen + Auto-Login |
| `login` / `logout` | POST / GET | Session-Login |
| `me` | GET | Nutzer + Spielstand |
| `market` | GET | Geteilte Kurse (alle 2 s getickt) + News |
| `trade` | POST `{sym, side, usd}` | Kauf/Verkauf — **serverseitig validiert** (Gebühr 0,5 %) |
| `save` / `load` | POST / GET | Spielstand in SQLite |
| `leaderboard` | GET | Top 10 nach Gesamtvermögen |
