@echo off
setlocal
title Stop WANG Studio
echo Stopping WANG Studio Server on port 4173...
powershell -NoProfile -Command "$conns = Get-NetTCPConnection -LocalPort 4173 -ErrorAction SilentlyContinue; if ($conns) { $pids = $conns | Select-Object -ExpandProperty OwningProcess -Unique; foreach ($id in $pids) { Stop-Process -Id $id -Force -ErrorAction SilentlyContinue; Write-Host ('Stopped server PID ' + $id) } } else { Write-Host 'WANG Studio server is not running.' }"
echo Done.
timeout /t 2 >nul
exit /b 0
