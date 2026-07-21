@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion
cls

echo ==============================================
echo   frontend build:fast - zip - upload - unzip
echo   NVM: switch to highest Node if available
echo ==============================================
echo.

:: Config: detect project dir
:: 1) script dir  2) D:\WorkSpace\football-web  3) D:\vscode_ws\football-web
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
rem Vite output is dist - do NOT confuse with source folder build/
set "DIST_DIR=dist"
set "DIST_PATH=%LOCAL_PROJECT%\%DIST_DIR%"
set "ORIGINAL_NODE="
set "BEST_NODE="
set "DEPLOY_FAILED=0"

if not defined LOCAL_PROJECT (
    echo [ERROR] package.json not found
    echo Tried: script dir / D:\WorkSpace\football-web / D:\vscode_ws\football-web
    pause
    exit /b 1
)
if not exist "%LOCAL_PROJECT%" (
    echo [ERROR] project dir missing: %LOCAL_PROJECT%
    pause
    exit /b 1
)
echo [OK] project: %LOCAL_PROJECT%
echo.

where nvm >nul 2>&1
if %errorlevel% equ 0 (
    echo [NVM] detecting versions...
    for /f "delims=" %%i in ('nvm current') do set "ORIGINAL_NODE=%%i"
    for /f "skip=1 tokens=1" %%v in ('nvm ls') do (
        set "BEST_NODE=%%v"
        goto found_node
    )
)

:found_node
if defined BEST_NODE (
    echo [NVM] current: %ORIGINAL_NODE%
    echo [NVM] best: %BEST_NODE%
    echo [NVM] switching...
    nvm use %BEST_NODE%
    echo.
)

echo 1. cd project
cd /d "%LOCAL_PROJECT%"
if errorlevel 1 (
    echo [ERROR] cd failed: %LOCAL_PROJECT%
    set "DEPLOY_FAILED=1"
    goto cleanup
)

echo.
echo 2. npm run build:fast  output=%DIST_DIR%
call npm run build:fast
if errorlevel 1 (
    echo [ERROR] npm run build:fast failed
    set "DEPLOY_FAILED=1"
    goto cleanup
)

rem confirm dist/index.html exists - never treat source build/ as output
call :resolve_dist_path
if errorlevel 1 (
    echo [ERROR] dist\index.html not found after build
    echo Note: project build/ folder is Vite source config, not output
    set "DEPLOY_FAILED=1"
    goto cleanup
)
echo [OK] build output: %DIST_PATH%

echo.
echo 3. zip %DIST_DIR%
powershell -NoProfile -Command "Compress-Archive -Path '%DIST_PATH%\*' -DestinationPath 'dist.zip' -Force"
if not exist "dist.zip" (
    echo [ERROR] zip failed
    set "DEPLOY_FAILED=1"
    goto cleanup
)
echo [OK] dist.zip created

echo.
echo 4. upload
ssh %SSH_OPTS% %SERVER_USER%@%SERVER_IP% "mkdir -p %SERVER_PATH%"
if errorlevel 1 (
    echo [ERROR] ssh mkdir failed
    set "DEPLOY_FAILED=1"
    goto cleanup
)
scp %SSH_OPTS% dist.zip %SERVER_USER%@%SERVER_IP%:%SERVER_PATH%/
if errorlevel 1 (
    echo [ERROR] scp failed
    set "DEPLOY_FAILED=1"
    goto cleanup
)

echo.
echo 5. remote unzip
ssh %SSH_OPTS% %SERVER_USER%@%SERVER_IP% "cd %SERVER_PATH% && rm -rf assets/ index.html favicon.ico && unzip -o dist.zip && rm -f dist.zip"

echo.
echo ==============================================
echo   deploy done
echo ==============================================

:cleanup
if defined ORIGINAL_NODE (
    echo.
    echo [NVM] restore: %ORIGINAL_NODE%
    nvm use %ORIGINAL_NODE%
)

if "%DEPLOY_FAILED%"=="1" (
    pause
    endlocal
    exit /b 1
)

endlocal
exit /b 0

:resolve_dist_path
set "DIST_DIR=dist"
set "DIST_PATH=%LOCAL_PROJECT%\dist"
if exist "%DIST_PATH%\index.html" exit /b 0
exit /b 1
