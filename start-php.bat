@echo off
title Crypto Empire - PHP Server (Online-Modus)
cd /d "%~dp0"
echo.
echo  ================================================================
echo   CRYPTO EMPIRE - Online-Modus mit Account-System
echo   Browser:  http://localhost:8421
echo  ================================================================
echo.
where php >nul 2>nul
if %errorlevel%==0 (
    start "" "http://localhost:8421"
    php -S 127.0.0.1:8421 -t .
) else if exist "dev\php\php.exe" (
    start "" "http://localhost:8421"
    dev\php\php.exe -S 127.0.0.1:8421 -t .
) else (
    echo  [!] Kein PHP gefunden.
    echo      - Entweder PHP installieren (windows.php.net)
    echo      - oder "start.bat" fuer den Offline-Modus nutzen.
    pause
)
