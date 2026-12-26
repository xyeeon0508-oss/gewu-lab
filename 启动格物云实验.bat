@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo 正在启动 格物云实验 (GeWu Lab)...
call npm.cmd run dev
pause
