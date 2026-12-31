@echo off
title Crypto Empire - Lokaler Server
cd /d "%~dp0"
echo.
echo  ================================================
echo   CRYPTO EMPIRE laeuft jetzt!
echo   Browser oeffnen:  http://localhost:8420
echo  ================================================
echo   (Fenster offen lassen zum Spielen, schliessen = Stop)
echo.
start "" "http://localhost:8420"
python -m http.server 8420
