@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion
cls

echo ==============================================
echo        前端打包 → 压缩ZIP → 上传 → 解压
echo         【智能NVM：自动切换最高版Node】
echo ==============================================
echo.

:: ===================== 【你的配置】=====================
:: 前端目录自动探测：1) 本脚本所在目录  2) D:\WorkSpace\football-web  3) D:\vscode_ws\football-web
set "LOCAL_PROJECT="
set "CANDIDATE=%~dp0"
if "%CANDIDATE:~-1%"=="\" set "CANDIDATE=%CANDIDATE:~0,-1%"
if exist "%CANDIDATE%\package.json" set "LOCAL_PROJECT=%CANDIDATE%"
if not defined LOCAL_PROJECT if exist "D:\WorkSpace\football-web\package.json" set "LOCAL_PROJECT=D:\WorkSpace\football-web"
if not defined LOCAL_PROJECT if exist "D:\vscode_ws\football-web\package.json" set "LOCAL_PROJECT=D:\vscode_ws\football-web"

set "SERVER_IP=172.245.156.199"
set "SERVER_USER=root"
set "SERVER_PATH=/root/.openclaw/workspace/app/football-web"
set "SSH_OPTS=-o StrictHostKeyChecking=accept-new -o ConnectTimeout=15 -o IdentitiesOnly=yes -o IdentityFile=%USERPROFILE%\.ssh\id_ed25519 -o KexAlgorithms=curve25519-sha256,ecdh-sha2-nistp256,ecdh-sha2-nistp384,ecdh-sha2-nistp521,diffie-hellman-group-exchange-sha256,diffie-hellman-group16-sha512"
rem Vite 默认输出 dist（勿与项目源码目录 build/ 混淆）
set "DIST_DIR=dist"
set "DIST_PATH=%LOCAL_PROJECT%\%DIST_DIR%"
:: ==========================================================

set "ORIGINAL_NODE="
set "BEST_NODE="
set "DEPLOY_FAILED=0"

if not defined LOCAL_PROJECT (
    echo ❌ 未找到前端项目目录（需含 package.json）
    echo    已尝试：本脚本目录 / D:\WorkSpace\football-web / D:\vscode_ws\football-web
    pause
    exit /b 1
)
if not exist "%LOCAL_PROJECT%" (
    echo ❌ 项目目录不存在：%LOCAL_PROJECT%
    pause
    exit /b 1
)
echo 📁 使用前端目录：%LOCAL_PROJECT%
echo.

:: 检查 NVM 是否存在
where nvm >nul 2>&1
if %errorlevel% equ 0 (
    echo 🔍 检测到 NVM，正在获取版本信息...

    for /f "delims=" %%i in ('nvm current') do set "ORIGINAL_NODE=%%i"

    for /f "skip=1 tokens=1" %%v in ('nvm ls') do (
        set "BEST_NODE=%%v"
        goto found_node
    )
)

:found_node

if defined BEST_NODE (
    echo.
    echo 📌 原始版本 ：%ORIGINAL_NODE%
    echo 🚀 最高版本 ：%BEST_NODE%
    echo 🔄 正在切换到最高版本 Node...
    nvm use %BEST_NODE%
    echo.
)

:: ===================== 打包流程 =====================
echo 1. 进入项目目录
cd /d "%LOCAL_PROJECT%"

echo.
echo 2. 执行 npm run build 打包（Vite 输出：%DIST_DIR%）
call npm run build
if errorlevel 1 (
    echo.
    echo ❌ npm run build 执行失败
    set "DEPLOY_FAILED=1"
    goto cleanup
)

rem 打包完成后以 index.html 为准确认输出目录（避免误把源码 build/ 当成产物）
call :resolve_dist_path
if errorlevel 1 (
    echo.
    echo ❌ 打包失败！未在 dist 中找到 index.html
    echo    说明：本项目 build/ 是 Vite 配置源码，不是打包输出目录
    set "DEPLOY_FAILED=1"
    goto cleanup
)
echo ✅ 打包成功！(%DIST_PATH%)

echo.
echo 3. 压缩 %DIST_DIR% 为 zip
powershell -Command "Compress-Archive -Path '%DIST_PATH%\*' -DestinationPath 'dist.zip' -Force"
if not exist "dist.zip" (
    echo ❌ 压缩失败！
    set "DEPLOY_FAILED=1"
    goto cleanup
)
echo ✅ 压缩成功！

echo.
echo 4. 确保服务器目录存在并上传 zip
ssh %SSH_OPTS% %SERVER_USER%@%SERVER_IP% "mkdir -p %SERVER_PATH%"
if errorlevel 1 (
    echo ❌ 无法连接服务器或创建远程目录
    set "DEPLOY_FAILED=1"
    goto cleanup
)
scp %SSH_OPTS% dist.zip %SERVER_USER%@%SERVER_IP%:%SERVER_PATH%/
if errorlevel 1 (
    echo ❌ 上传失败
    set "DEPLOY_FAILED=1"
    goto cleanup
)

echo.
echo 5. 服务器解压并清理
ssh %SSH_OPTS% %SERVER_USER%@%SERVER_IP% "cd %SERVER_PATH% && rm -rf assets/ index.html favicon.ico && unzip -o dist.zip && rm -f dist.zip"

echo.
echo ==============================================
echo                 🎉 部署全部完成！
echo ==============================================

:cleanup
if defined ORIGINAL_NODE (
    echo.
    echo 🔄 正在恢复原始 Node 版本：%ORIGINAL_NODE%
    nvm use %ORIGINAL_NODE%
    echo ✅ 已恢复完成！
)

if "%DEPLOY_FAILED%"=="1" (
    pause
    endlocal
    exit /b 1
)

endlocal
exit /b 0

rem 根据 index.html 定位 Vite 产物目录
:resolve_dist_path
set "DIST_DIR=dist"
set "DIST_PATH=%LOCAL_PROJECT%\dist"
if exist "%DIST_PATH%\index.html" exit /b 0
rem 若 vite.config 自定义了 outDir，可在此扩展；勿检测源码目录 build/
exit /b 1
