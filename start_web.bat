@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion
cls

echo ========== 前端构建 + 上传部署 ==========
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
set "SSH_RETRY_MAX=3"
set "SSH_RETRY_WAIT=5"

if not defined LOCAL_PROJECT (
    echo ❌ 未找到 package.json
    echo    已尝试: 脚本目录 / D:\WorkSpace\football-web / D:\vscode_ws\football-web
    pause
    exit /b 1
)
if not exist "%LOCAL_PROJECT%" (
    echo ❌ 项目目录不存在: %LOCAL_PROJECT%
    pause
    exit /b 1
)
echo ✅ 项目目录: %LOCAL_PROJECT%
echo.

where nvm >nul 2>&1
if %errorlevel% equ 0 (
    echo [NVM] 检测 Node 版本...
    for /f "delims=" %%i in ('nvm current') do set "ORIGINAL_NODE=%%i"
    for /f "skip=1 tokens=1" %%v in ('nvm ls') do (
        set "BEST_NODE=%%v"
        goto found_node
    )
)

:found_node
if defined BEST_NODE (
    echo [NVM] 当前: %ORIGINAL_NODE%
    echo [NVM] 切换到: %BEST_NODE%
    nvm use %BEST_NODE%
    echo.
)

echo ---------- 1. 进入项目目录 ----------
cd /d "%LOCAL_PROJECT%"
if errorlevel 1 (
    echo ❌ 切换目录失败: %LOCAL_PROJECT%
    set "DEPLOY_FAILED=1"
    goto cleanup
)
echo ✅ 已进入项目目录

echo.
echo ---------- 2. 构建前端 npm run build:fast ----------
call npm run build:fast
if errorlevel 1 (
    echo.
    echo ❌ 构建失败
    set "DEPLOY_FAILED=1"
    goto cleanup
)

rem confirm dist/index.html exists - never treat source build/ as output
call :resolve_dist_path
if errorlevel 1 (
    echo.
    echo ❌ 构建产物缺失: dist\index.html
    echo    说明: 项目里的 build/ 是 Vite 源码配置目录，不是输出目录
    set "DEPLOY_FAILED=1"
    goto cleanup
)
echo ✅ 构建成功: %DIST_PATH%

echo.
echo ---------- 3. 打包 dist.zip ----------
if exist "dist.zip" del /f /q "dist.zip" >nul 2>&1
rem Prefer tar (Win10+): POSIX paths, Linux unzip friendly.
rem Avoid bare "python" - often WindowsApps Store stub that creates nothing.
set "ZIP_OK=0"
where tar >nul 2>&1
if %errorlevel% equ 0 (
    tar -a -cf dist.zip -C "%DIST_PATH%" .
    if exist "dist.zip" set "ZIP_OK=1"
)
if "%ZIP_OK%"=="0" (
    where py >nul 2>&1
    if %errorlevel% equ 0 (
        py -3 -c "import zipfile, pathlib; root=pathlib.Path(r'%DIST_PATH%'); z=zipfile.ZipFile('dist.zip','w',zipfile.ZIP_DEFLATED); [z.write(p, p.relative_to(root).as_posix()) for p in root.rglob('*') if p.is_file()]; z.close()"
        if exist "dist.zip" set "ZIP_OK=1"
    )
)
if "%ZIP_OK%"=="0" (
    rem Last resort: PowerShell Compress-Archive (backslash paths; Linux unzip may warn with exit 1)
    powershell -NoProfile -Command "Compress-Archive -Path (Join-Path '%DIST_PATH%' '*') -DestinationPath 'dist.zip' -Force"
    if exist "dist.zip" set "ZIP_OK=1"
)
if "%ZIP_OK%"=="0" (
    echo.
    echo ❌ 打包失败
    echo    已尝试: tar / py -3 / Compress-Archive
    echo    提示: 安装 Python，或确认 tar.exe 在 PATH 中
    set "DEPLOY_FAILED=1"
    goto cleanup
)
for %%A in (dist.zip) do echo ✅ 打包成功！dist.zip 大小: %%~zA bytes

echo.
echo ---------- 4. 上传到服务器 ----------
if not exist "%USERPROFILE%\.ssh\id_ed25519" (
    echo.
    echo ❌ 缺少 SSH 密钥: %USERPROFILE%\.ssh\id_ed25519
    echo    请先运行同目录 setup_ssh_key.bat（只需一次）
    set "DEPLOY_FAILED=1"
    goto cleanup
)

echo 正在检测 SSH 连接 %SERVER_USER%@%SERVER_IP% ... (最多重试 %SSH_RETRY_MAX% 次)
set _SSH_RETRY_CMD=ssh %SSH_OPTS% %SERVER_USER%@%SERVER_IP% "echo ok"
call :ssh_retry
if errorlevel 1 (
    echo.
    echo ❌ SSH 连接/鉴权失败（已重试 %SSH_RETRY_MAX% 次，仅公钥，不会提示密码）
    echo    可手动试: ssh %SSH_OPTS% %SERVER_USER%@%SERVER_IP%
    echo    或: ssh-add %USERPROFILE%\.ssh\id_ed25519
    set "DEPLOY_FAILED=1"
    goto cleanup
)
echo ✅ SSH 连接正常

set _SSH_RETRY_CMD=ssh %SSH_OPTS% %SERVER_USER%@%SERVER_IP% "mkdir -p %SERVER_PATH%"
call :ssh_retry
if errorlevel 1 (
    echo.
    echo ❌ 远端创建目录失败（已重试 %SSH_RETRY_MAX% 次）
    set "DEPLOY_FAILED=1"
    goto cleanup
)

echo 正在上传 dist.zip ... (最多重试 %SSH_RETRY_MAX% 次)
set _SSH_RETRY_CMD=scp %SSH_OPTS% dist.zip %SERVER_USER%@%SERVER_IP%:%SERVER_PATH%/
call :ssh_retry
if errorlevel 1 (
    echo.
    echo ❌ 上传失败（已重试 %SSH_RETRY_MAX% 次）
    set "DEPLOY_FAILED=1"
    goto cleanup
)
echo ✅ 文件上传完成！开始远端解压...

echo.
echo ---------- 5. 远端解压 ----------
rem unzip 退出码1=仅警告（如反斜杠路径），仍视为成功；需存在 index.html
set _SSH_RETRY_CMD=ssh %SSH_OPTS% %SERVER_USER%@%SERVER_IP% "cd %SERVER_PATH% && rm -rf assets/ index.html favicon.ico && unzip -o dist.zip; ec=$?; rm -f dist.zip; if [ $ec -gt 1 ]; then exit $ec; fi; test -f index.html"
call :ssh_retry
if errorlevel 1 (
    echo.
    echo ❌ 远端解压失败（已重试 %SSH_RETRY_MAX% 次）
    set "DEPLOY_FAILED=1"
    goto cleanup
)
echo ✅ 远端解压完成

echo.
echo ======================================
echo ✅ 全部执行完成！构建、打包、上传、解压成功
echo ======================================

:cleanup
if defined ORIGINAL_NODE (
    echo.
    echo [NVM] 恢复: %ORIGINAL_NODE%
    nvm use %ORIGINAL_NODE%
)

if "%DEPLOY_FAILED%"=="1" (
    echo.
    echo ======================================
    echo ❌ 部署未完成，请检查上方错误信息
    echo ======================================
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

rem Retry helper: set _SSH_RETRY_CMD then call :ssh_retry
rem Execute via expansion (not CALL args) to keep commas in KexAlgorithms intact
:ssh_retry
set "SSH_TRY=1"
:ssh_retry_loop
echo    [尝试 !SSH_TRY!/%SSH_RETRY_MAX%]
!_SSH_RETRY_CMD!
if not errorlevel 1 exit /b 0
if !SSH_TRY! geq %SSH_RETRY_MAX% goto ssh_retry_fail
echo    失败，%SSH_RETRY_WAIT% 秒后重试...
timeout /t %SSH_RETRY_WAIT% /nobreak >nul
set /a SSH_TRY+=1
goto ssh_retry_loop
:ssh_retry_fail
echo    已达最大重试次数 %SSH_RETRY_MAX%，放弃
exit /b 1
