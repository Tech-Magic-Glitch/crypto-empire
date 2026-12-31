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
