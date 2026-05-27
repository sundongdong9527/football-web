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
set "LOCAL_PROJECT=D:\vscode_ws\football-web"
set "SERVER_IP=172.245.156.199"
set "SERVER_USER=root"
set "SERVER_PATH=/root/.openclaw/workspace/app/football-web"
:: ==========================================================

set "ORIGINAL_NODE="
set "BEST_NODE="

:: 检查 NVM 是否存在
where nvm >nul 2>&1
if %errorlevel% equ 0 (
    echo 🔍 检测到 NVM，正在获取版本信息...
    
    :: 获取当前正在使用的 Node 版本
    for /f "delims=" %%i in ('nvm current') do set "ORIGINAL_NODE=%%i"

    :: 获取已安装的最高版本 Node
    for /f "skip=1 tokens=1" %%v in ('nvm ls') do (
        set "BEST_NODE=%%v"
        goto found_node
    )
)

:found_node

:: 切换到最高版本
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
echo 2. 执行 npm run build 打包
call npm run build
if not exist "dist" (
    echo.
    echo ❌ 打包失败！dist 文件夹不存在
    goto restore
)
echo ✅ 打包成功！

echo.
echo 3. 压缩 dist 为 zip
powershell -Command "Compress-Archive -Path '.\dist\*' -DestinationPath 'dist.zip' -Force"
if not exist "dist.zip" (
    echo ❌ 压缩失败！
    goto restore
)
echo ✅ 压缩成功！

echo.
echo 4. 上传 zip 到服务器
scp dist.zip %SERVER_USER%@%SERVER_IP%:%SERVER_PATH%/

echo.
echo 5. 服务器解压并清理
ssh %SERVER_USER%@%SERVER_IP% "cd %SERVER_PATH% && rm -rf assets/ index.html favicon.ico && unzip -o dist.zip && rm -f dist.zip"

echo.
echo ==============================================
echo                 🎉 部署全部完成！
echo ==============================================

:: ===================== 恢复原始版本 =====================
:restore
if defined ORIGINAL_NODE (
    echo.
    echo 🔄 正在恢复原始 Node 版本：%ORIGINAL_NODE%
    nvm use %ORIGINAL_NODE%
    echo ✅ 已恢复完成！
)