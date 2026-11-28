@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo 正在与云端对齐……
git fetch origin main
git reset --hard origin/main
echo.
echo 本地仓库已与云端对齐！现在可以正常双击「一键发布.bat」发布了。
pause
