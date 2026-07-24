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
rem BatchMode=yes: 密钥失败立刻退出，绝不卡在密码/口令提示
rem GSSAPIAuthentication=no: 避免 Windows OpenSSH 在 GSSAPI 上长时间卡住
set "SSH_OPTS=-o BatchMode=yes -o PreferredAuthentications=publickey -o PubkeyAuthentication=yes -o PasswordAuthentication=no -o KbdInteractiveAuthentication=no -o GSSAPIAuthentication=no -o StrictHostKeyChecking=accept-new -o ConnectTimeout=15 -o ServerAliveInterval=5 -o ServerAliveCountMax=3 -o IdentitiesOnly=yes -o IdentityFile=%USERPROFILE%\.ssh\id_ed25519 -o KexAlgorithms=curve25519-sha256,ecdh-sha2-nistp256,ecdh-sha2-nistp384,ecdh-sha2-nistp521,diffie-hellman-group-exchange-sha256,diffie-hellman-group16-sha512"
rem Vite output is dist - do NOT confuse with source folder build/
set "DIST_DIR=dist"
set "DIST_PATH=%LOCAL_PROJECT%\%DIST_DIR%"
set "ORIGINAL_NODE="
set "BEST_NODE="
set "DEPLOY_FAILED=0"

if not defined LOCAL_PROJECT (
    echo [ERROR] package.json not found
    echo Tried: script dir / D:\WorkSpace\football-web / D:\vscode_ws\football-web
    exit /b 1
)
if not exist "%LOCAL_PROJECT%" (
    echo [ERROR] project dir missing: %LOCAL_PROJECT%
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
if exist "dist.zip" del /f /q "dist.zip" >nul 2>&1
rem Compress-Archive 会写入反斜杠路径，Linux unzip 警告并以退出码1结束（实际已解压成功）
python -c "import zipfile, pathlib; root=pathlib.Path(r'%DIST_PATH%'); z=zipfile.ZipFile('dist.zip','w',zipfile.ZIP_DEFLATED); [z.write(p, p.relative_to(root).as_posix()) for p in root.rglob('*') if p.is_file()]; z.close()"
if not exist "dist.zip" (
    echo [ERROR] zip failed
    set "DEPLOY_FAILED=1"
    goto cleanup
)
echo [OK] dist.zip created
for %%A in (dist.zip) do echo [OK] zip size: %%~zA bytes

echo.
echo 4. upload
if not exist "%USERPROFILE%\.ssh\id_ed25519" (
    echo [ERROR] missing SSH key: %USERPROFILE%\.ssh\id_ed25519
    echo        run setup_ssh_key.bat once, or remove BatchMode to allow password
    set "DEPLOY_FAILED=1"
    goto cleanup
)

echo [..] ssh preflight %SERVER_USER%@%SERVER_IP% ...
ssh %SSH_OPTS% %SERVER_USER%@%SERVER_IP% "echo ok"
if errorlevel 1 (
    echo [ERROR] ssh auth/connect failed ^(no password prompt; key-only^)
    echo        try: ssh %SSH_OPTS% %SERVER_USER%@%SERVER_IP%
    echo        or:  ssh-add %USERPROFILE%\.ssh\id_ed25519
    set "DEPLOY_FAILED=1"
    goto cleanup
)
echo [OK] ssh connected

echo [..] mkdir -p %SERVER_PATH%
ssh %SSH_OPTS% %SERVER_USER%@%SERVER_IP% "mkdir -p %SERVER_PATH%"
if errorlevel 1 (
    echo [ERROR] ssh mkdir failed
    set "DEPLOY_FAILED=1"
    goto cleanup
)

echo [..] scp dist.zip ...
scp %SSH_OPTS% dist.zip %SERVER_USER%@%SERVER_IP%:%SERVER_PATH%/
if errorlevel 1 (
    echo [ERROR] scp failed
    set "DEPLOY_FAILED=1"
    goto cleanup
)
echo [OK] upload done

echo.
echo 5. remote unzip
rem unzip 退出码1=仅警告（如反斜杠路径），仍视为成功；需存在 index.html
ssh %SSH_OPTS% %SERVER_USER%@%SERVER_IP% "cd %SERVER_PATH% && rm -rf assets/ index.html favicon.ico && unzip -o dist.zip; ec=$?; rm -f dist.zip; if [ $ec -gt 1 ]; then exit $ec; fi; test -f index.html"
if errorlevel 1 (
    echo [ERROR] remote unzip failed
    set "DEPLOY_FAILED=1"
    goto cleanup
)
echo [OK] remote unzip done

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
