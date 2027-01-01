#!/usr/bin/env bash
# ============================================================
#  CRYPTO EMPIRE — Server für macOS & Linux
#  Starten:   bash server-starten.sh     (oder ./server-starten.sh)
#  Beenden:   Strg+C im Terminal
# ============================================================
cd "$(dirname "$0")" || exit 1
PORT=8421

# PHP suchen
PHP=""
if command -v php >/dev/null 2>&1; then
  PHP="php"
elif [ -x "dev/php/php" ]; then
  PHP="dev/php/php"
fi

if [ -z "$PHP" ]; then
  echo ""
  echo "  [!] PHP wurde nicht gefunden."
  echo "      Installiere es einmalig mit einer dieser Befehle:"
  if command -v apt >/dev/null 2>&1; then
    echo "        sudo apt update && sudo apt install php-cli php-sqlite3"
  elif command -v dnf >/dev/null 2>&1; then
    echo "        sudo dnf install php-cli php-pdo"
  elif command -v pacman >/dev/null 2>&1; then
    echo "        sudo pacman -S php"
  elif command -v zypper >/dev/null 2>&1; then
    echo "        sudo zypper install php8-cli"
  elif command -v brew >/dev/null 2>&1; then
    echo "        brew install php"
  else
    echo "        (Paketmanager: php-cli + pdo_sqlite, oder php.net)"
  fi
  echo ""
  exit 1
fi

echo ""
echo "  ================================================================"
echo "    CRYPTO EMPIRE — Server läuft auf deinem $(uname -s)-Rechner"
echo "  ================================================================"
echo "    Dieser PC : http://localhost:$PORT"
# LAN-IPs anzeigen (Handy/Freunde im gleichen Netzwerk)
if command -v ip >/dev/null 2>&1; then
  ip -4 addr show 2>/dev/null | grep -o 'inet [0-9.]*' | grep -v '127.0.0.1' | \
    awk -v p=$PORT '{print "    Im WLAN   : http://" $2 ":" p}'
elif command -v ifconfig >/dev/null 2>&1; then
  ifconfig 2>/dev/null | grep 'inet ' | grep -v '127.0.0.1' | \
    awk -v p=$PORT '{print "    Im WLAN   : http://" $2 ":" p}'
fi
echo "  ---------------------------------------------------------------"
echo "    Handy/Freunde: Adresse oben im Handy-Browser öffnen ODER"
echo "    auf der GitHub-Seite die IP eingeben („Server verbinden")."
echo "    Wichtig: Handy und PC müssen im GLEICHEN WLAN/Netz sein!"
echo "    Klappt es nicht? Firewall Port $PORT freigeben:"
echo "      Linux: sudo ufw allow $PORT   ·   macOS: Systemeinst. → Netzwerk → Firewall"
echo "    Multiplayer: im Spiel Taste L bzw. Pause-Menü → Multiplayer"
echo "    Beenden    : Strg+C  (Fenster offen lassen, solange gespielt wird)"
echo "  ================================================================"
echo ""

# Browser öffnen (macOS: open, Linux: xdg-open) — Fehler sind okay
( open "http://localhost:$PORT" 2>/dev/null || xdg-open "http://localhost:$PORT" 2>/dev/null ) &

"$PHP" -S 0.0.0.0:$PORT -t .
