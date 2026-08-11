@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion
cls

:: ====================== 配置区（按需修改）======================
set "PROJECT_DIR=D:\WorkSpace\football"
set "USER=root"
set "HOST=172.245.156.199"
set "PORT=22"
set "LOCAL=D:\WorkSpace\football\target\football-1.0-SNAPSHOT.jar"
set "REMOTE=/root/.openclaw/workspace/app/football-server/"
set "CONTAINER=football-server"
rem BatchMode=yes: 密钥失败立刻退出，绝不卡在密码/口令提示
rem GSSAPIAuthentication=no: 避免 Windows OpenSSH 在 GSSAPI 上长时间卡住
set "SSH_OPTS=-o BatchMode=yes -o PreferredAuthentications=publickey -o PubkeyAuthentication=yes -o PasswordAuthentication=no -o KbdInteractiveAuthentication=no -o GSSAPIAuthentication=no -o StrictHostKeyChecking=accept-new -o ConnectTimeout=15 -o ServerAliveInterval=5 -o ServerAliveCountMax=3 -o IdentitiesOnly=yes -o IdentityFile=%USERPROFILE%\.ssh\id_ed25519 -o KexAlgorithms=curve25519-sha256,ecdh-sha2-nistp256,ecdh-sha2-nistp384,ecdh-sha2-nistp521,diffie-hellman-group-exchange-sha256,diffie-hellman-group16-sha512"
set "SSH_RETRY_MAX=3"
set "SSH_RETRY_WAIT=5"
:: ===============================================================

if not exist "%USERPROFILE%\.ssh\id_ed25519" (
    echo.
    echo ❌ 缺少 SSH 密钥: %USERPROFILE%\.ssh\id_ed25519
    echo    请先运行同目录下的 setup_ssh_key.bat（只需一次）
    echo.
    pause
    endlocal
    exit /b 1
)

if not exist "%USERPROFILE%\.ssh" mkdir "%USERPROFILE%\.ssh"

echo ========== 开始编译 + 打包 ==========
if not exist "%PROJECT_DIR%" (
    echo 错误：项目目录不存在！
    pause
    endlocal
    exit /b 1
)
cd /d "%PROJECT_DIR%"

:: 先编译 → 再打包，不会因为 clean 丢失文件
call mvn compile
if errorlevel 1 (
    echo.
    echo ❌ 编译失败
    pause
    endlocal
    exit /b 1
)

call mvn package -DskipTests
if errorlevel 1 (
    echo.
    echo ❌ 打包失败
    pause
    endlocal
    exit /b 1
)

echo.
echo ✅ 打包成功！开始上传文件...

echo 正在检测 SSH 连接 %USER%@%HOST% ... (最多重试 %SSH_RETRY_MAX% 次)
set _SSH_RETRY_CMD=ssh %SSH_OPTS% -p %PORT% %USER%@%HOST% "echo ok"
call :ssh_retry
if errorlevel 1 (
    echo.
    echo ❌ SSH 连接/鉴权失败（已重试 %SSH_RETRY_MAX% 次，仅公钥，不会提示密码）
    echo    可手动试: ssh %SSH_OPTS% -p %PORT% %USER%@%HOST%
    echo    或: ssh-add %USERPROFILE%\.ssh\id_ed25519
    pause
    endlocal
    exit /b 1
)
echo ✅ SSH 连接正常

echo 正在上传 jar ... (最多重试 %SSH_RETRY_MAX% 次)
set _SSH_RETRY_CMD=scp %SSH_OPTS% -P %PORT% "%LOCAL%" %USER%@%HOST%:%REMOTE%
call :ssh_retry
if errorlevel 1 (
    echo ❌ 上传失败（已重试 %SSH_RETRY_MAX% 次）
    echo.
    echo 若提示 Host key / KEX 相关错误，请先手动连一次：
    echo   ssh -p %PORT% %USER%@%HOST%
    pause
    endlocal
    exit /b 1
)

echo.
echo ✅ 文件上传完成！开始重启容器... (最多重试 %SSH_RETRY_MAX% 次)

set _SSH_RETRY_CMD=ssh %SSH_OPTS% -p %PORT% %USER%@%HOST% "docker restart %CONTAINER%"
call :ssh_retry
if errorlevel 1 (
    echo ❌ 容器重启失败（已重试 %SSH_RETRY_MAX% 次）
    pause
    endlocal
    exit /b 1
)

echo.
echo ======================================
echo ✅ 全部执行完成！打包、上传、重启成功
echo ======================================
endlocal
exit /b 0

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
