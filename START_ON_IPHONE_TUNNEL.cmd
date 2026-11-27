@echo off
title PatrolAssist AI - iPhone preview
cd /d "%~dp0mobile"
where node >nul 2>nul || (echo Node.js is not installed. Get the LTS version from https://nodejs.org then run this again. & pause & exit /b 1)
if not exist node_modules (echo First run: installing packages, this takes a few minutes... & call npm install)
echo.
echo Scan the QR code with your iPhone Camera (Expo Go must be installed).
echo Tunnel mode: works from any network. Close this window to stop.
echo.
call npx expo start --tunnel
pause
