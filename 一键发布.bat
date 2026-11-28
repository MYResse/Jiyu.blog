@echo off
chcp 65001 >nul
cd /d "%~dp0"
set "NODE=C:\Users\波波\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe"
if not exist "%NODE%" set "NODE=node"
"%NODE%" "tools\publish.mjs"
echo.
echo ——发布流程结束，按任意键关闭窗口——
pause >nul
