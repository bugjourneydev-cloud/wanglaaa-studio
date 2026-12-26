@echo off
cd /d "%~dp0"
node -e "fetch('http://127.0.0.1:4173/api/state').then(r=>r.json()).then(s=>process.exit(Array.isArray(s.jobs)?0:1)).catch(()=>process.exit(1))"
if errorlevel 1 (
  start "WANG Studio" /min node --env-file-if-exists=.env server.js
  timeout /t 2 /nobreak >nul
)
start "" "%ProgramFiles%\Google\Chrome\Application\chrome.exe" --profile-directory="Profile 3" http://127.0.0.1:4173/
