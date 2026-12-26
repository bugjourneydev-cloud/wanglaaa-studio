@echo off
setlocal
title WANG Studio Launcher
cd /d "%~dp0" || goto :failed
set "PORT=4173"
set "URL=http://127.0.0.1:%PORT%/"
if not exist "server.js" goto :failed
node -e "process.exit(parseInt(process.versions.node,10)>=24?0:1)" >nul 2>&1
if errorlevel 1 (
  echo Node.js 24 or newer is required. Please install Node.js and try again.
  goto :failed
)
call :ready 1
if errorlevel 2 goto :occupied
if not errorlevel 1 goto :open
echo Starting WANG Studio...
ver >nul
start "WANG Studio Server" /min node.exe --env-file-if-exists=.env server.js
if errorlevel 1 goto :failed
call :ready 40
if errorlevel 2 goto :occupied
if errorlevel 1 goto :failed

:open
echo WANG Studio is ready at %URL%
if /i "%~1"=="--no-browser" exit /b 0
set "CHROME=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not exist "%CHROME%" set "CHROME=%LocalAppData%\Google\Chrome\Application\chrome.exe"
if not exist "%CHROME%" set "CHROME=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
if not exist "%CHROME%" (
  echo Chrome was not found. Open %URL% in Chrome Profile 3.
  goto :failed
)
start "" "%CHROME%" --profile-directory="Profile 3" "%URL%"
if errorlevel 1 goto :failed
exit /b 0

:ready
node -e "const wait=ms=>new Promise(r=>setTimeout(r,ms));(async()=>{for(let i=0;i<%1;i++){let r;try{r=await fetch('%URL%api/state',{signal:AbortSignal.timeout(1500),redirect:'manual'})}catch(e){await wait(250);continue}const s=await r.json().catch(()=>null);process.exit(r.ok && Array.isArray(s?.jobs) && Array.isArray(s?.channels) && Array.isArray(s?.imports) && typeof s.demo==='boolean'?0:2)}process.exit(1)})()"
exit /b %errorlevel%

:occupied
echo Another application is using port 4173. WANG Studio was not opened.
:failed
echo Check the project folder and the WANG Studio Server window.
if /i not "%~1"=="--no-browser" pause
exit /b 1
