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

## Variante C: Server auf dem eigenen PC / Mac / Linux (Multiplayer im eigenen Netz)

1. Auf der Hauptseite **„⬇️ Spiel + Server-Software herunterladen"** klicken und ZIP entpacken.
2. Server starten:
   - **Windows**: `SERVER-STARTEN.bat` doppelklicken (lädt PHP beim ersten Start automatisch)
   - **macOS / Linux**: im Terminal `bash server-starten.sh` (PHP vorher installieren — der Befehl wird angezeigt, z. B. `sudo apt install php-cli php-sqlite3` oder `brew install php`)
3. Der Server läuft auf `http://localhost:8421` und öffnet den Browser von selbst.
4. **Freunde / Handy im selben WLAN**: das Fenster/Terminal zeigt die WLAN-Adresse an,
   z. B. `http://192.168.1.50:8421` — diese im Handy-Browser öffnen.
5. Im Spiel: Account erstellen → **Taste L** bzw. Pause-Menü → „🌐 Lokaler Multiplayer starten" → Raum erstellen → Code teilen.

Hinweise:
- Das Fenster/Terminal muss **offen bleiben**, solange gespielt wird (Strg+C = Server aus).
- Windows-Firewall: beim ersten Start auf „Zulassen" klicken, sonst kommen Handys nicht rein.
- macOS: ggf. Systemeinstellungen → Sicherheit → eingehende Verbindungen erlauben.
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
