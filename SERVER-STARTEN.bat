@echo off
chcp 65001 >nul
title Crypto Empire - Eigener Server
cd /d "%~dp0"

set PORT=8421
set PHP=dev\php\php.exe

echo.
echo  ================================================================
echo    CRYPTO EMPIRE - Server auf deinem PC
echo  ================================================================
echo.

rem ---- PHP suchen (dev-Ordner oder System) ----
if exist "%PHP%" goto :run
where php >nul 2>nul
if %errorlevel%==0 (
    set PHP=php
    goto :run
)

rem ---- PHP nicht gefunden: automatisch herunterladen ----
echo  [i] Kein PHP gefunden - wird jetzt einmalig automatisch geladen...
powershell -NoProfile -Command "[Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12; New-Item -ItemType Directory -Force dev\php | Out-Null; Invoke-WebRequest -UseBasicParsing -Uri 'https://windows.php.net/downloads/releases/latest/php-8.3-nts-Win32-vs16-x64-latest.zip' -OutFile 'dev\php.zip'"
if errorlevel 1 (
    echo  [!] Download fehlgeschlagen. Internet pruefen oder PHP manuell
    echo      von windows.php.net laden und nach dev\php\ entpacken.
    pause
    exit /b 1
)
echo  [i] Entpacken...
powershell -NoProfile -Command "Expand-Archive -Path 'dev\php.zip' -DestinationPath 'dev\php' -Force"
del dev\php.zip 2>nul
if not exist "%PHP%" (
    echo  [!] PHP konnte nicht entpackt werden.
    pause
    exit /b 1
)
rem ---- php.ini mit SQLite vorbereiten ----
copy /y dev\php\php.ini-development dev\php\php.ini >nul
echo extension_dir="ext">>dev\php\php.ini
echo extension=pdo_sqlite>>dev\php\php.ini
echo extension=sqlite3>>dev\php\php.ini
echo extension=mbstring>>dev\php\php.ini
echo  [OK] PHP 8.3 installiert (dev\php)

:run
rem ---- Eigene IP-Adressen anzeigen (fuer Handy/Freunde im WLAN) ----
echo.
echo  ================================================================
echo    SPIELEN:
echo     Dieser PC :  http://localhost:%PORT%
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /i "IPv4"') do (
    for /f "tokens=* delims= " %%b in ("%%a") do echo     Im WLAN   :  http://%%b:%PORT%
)
echo  ---------------------------------------------------------------
echo    Multiplayer: Spieler oeffnen die WLAN-Adresse im Browser,
echo    Account erstellen, im Spiel Taste L bzw. "Raum erstellen".
echo  ================================================================
echo.
echo  [i] Server startet... Fenster OFFEN lassen zum Spielen!
echo  [i] Beenden: Fenster schliessen oder Strg+C
echo.

start "" "http://localhost:%PORT%"
"%PHP%" -S 0.0.0.0:%PORT% -t .
pause
