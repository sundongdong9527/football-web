@echo off
chcp 65001
cls

echo ==============================================
echo   配置 SSH 密钥免密登录（只需运行一次）
echo ==============================================
echo.
echo 运行过程中会要求输入一次服务器 root 密码，完成后 start_server.bat 不再询问密码。
echo.

set "USER=root"
set "HOST=172.245.156.199"
set "PORT=22"
set "KEY_FILE=%USERPROFILE%\.ssh\id_ed25519"
set "PUB_FILE=%USERPROFILE%\.ssh\id_ed25519.pub"
set "SSH_OPTS=-o StrictHostKeyChecking=accept-new -o ConnectTimeout=15 -o KexAlgorithms=curve25519-sha256,ecdh-sha2-nistp256,ecdh-sha2-nistp384,ecdh-sha2-nistp521,diffie-hellman-group-exchange-sha256,diffie-hellman-group16-sha512"

if not exist "%USERPROFILE%\.ssh" mkdir "%USERPROFILE%\.ssh"

if not exist "%KEY_FILE%" (
    echo [1/3] 生成本机密钥 %KEY_FILE% ...
    ssh-keygen -t ed25519 -f "%KEY_FILE%" -N "" -C "football-deploy"
    if errorlevel 1 (
        echo ❌ 密钥生成失败
        pause
        exit /b 1
    )
) else (
    echo [1/3] 已存在密钥，跳过生成：%KEY_FILE%
)

echo.
echo [2/3] 上传公钥到服务器（请输入 root 密码，最后一次）...
type "%PUB_FILE%" | ssh %SSH_OPTS% -p %PORT% %USER%@%HOST% "mkdir -p ~/.ssh && chmod 700 ~/.ssh && cat >> ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys"
if errorlevel 1 (
    echo.
    echo ❌ 公钥上传失败，请检查密码与网络
    pause
    exit /b 1
)

echo.
echo [3/3] 测试免密登录...
ssh %SSH_OPTS% -o BatchMode=yes -o IdentitiesOnly=yes -i "%KEY_FILE%" -p %PORT% %USER%@%HOST% "echo SSH key login OK"
if errorlevel 1 (
    echo.
    echo ❌ 免密登录测试失败。请确认服务器 /root/.ssh/authorized_keys 权限为 600
    pause
    exit /b 1
)

echo.
echo ==============================================
echo ✅ 配置完成！现在可运行 start_server.bat 全自动部署
echo ==============================================
pause
