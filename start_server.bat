@echo off
chcp 65001
cls

:: ====================== 配置区（按需修改）======================
set "PROJECT_DIR=D:\WorkSpace\football"
rem Spring Boot 3 需要 JDK 17+（系统默认 JAVA_HOME 若为 8 会导致 --release 17 编译失败）
set "JAVA_HOME=D:\Program Files\Java\jdk-17.0.18.8-hotspot"
set "PATH=%JAVA_HOME%\bin;%PATH%"
set "USER=root"
set "HOST=172.245.156.199"
set "PORT=22"
set "LOCAL=D:\WorkSpace\football\target\football-1.0-SNAPSHOT.jar"
set "REMOTE=/root/.openclaw/workspace/app/football-server/"
set "CONTAINER=football-server"
rem 首次连接自动信任主机指纹；指定 KEX 算法以兼容 Ubuntu OpenSSH 9.6（避免 sntrup761 不被 Windows 支持）
set "SSH_OPTS=-o StrictHostKeyChecking=accept-new -o ConnectTimeout=15 -o IdentitiesOnly=yes -o IdentityFile=%USERPROFILE%\.ssh\id_ed25519 -o KexAlgorithms=curve25519-sha256,ecdh-sha2-nistp256,ecdh-sha2-nistp384,ecdh-sha2-nistp521,diffie-hellman-group-exchange-sha256,diffie-hellman-group16-sha512"
:: ===============================================================

if not exist "%USERPROFILE%\.ssh\id_ed25519" (
    echo.
    echo [提示] 尚未配置 SSH 密钥，部署时会反复要求输入密码。
    echo        请先运行同目录下的 setup_ssh_key.bat（只需一次）。
    echo.
    pause
)

if not exist "%USERPROFILE%\.ssh" mkdir "%USERPROFILE%\.ssh"

echo ========== 开始编译 + 打包 ==========
cd /d "%PROJECT_DIR%"

if not exist "%PROJECT_DIR%" (
    echo 错误：项目目录不存在！
    pause
    exit /b 1
)

:: 先编译 → 再打包，不会因为 clean 丢失文件
call mvn compile
if errorlevel 1 (
    echo.
    echo ❌ 编译失败
    pause
    exit /b 1
)

call mvn package -DskipTests
:: ======================================================

if errorlevel 1 (
    echo.
    echo ❌ 打包失败
    pause
    exit /b 1
)

echo.
echo ✅ 打包成功！开始上传文件...

scp %SSH_OPTS% -P %PORT% "%LOCAL%" %USER%@%HOST%:%REMOTE%
if errorlevel 1 (
    echo ❌ 上传失败
    echo.
    echo 若提示 Host key / KEX 相关错误，请先手动连一次（输入 yes 和密码）：
    echo   ssh -p %PORT% %USER%@%HOST%
    echo 不要用 ssh-keyscan（Windows 版与 Ubuntu 9.6 算法不兼容）。
    pause
    exit /b 1
)

echo.
echo ✅ 文件上传完成！开始重启容器...

ssh %SSH_OPTS% -p %PORT% %USER%@%HOST% "docker restart %CONTAINER%"
if errorlevel 1 (
    echo ❌ 容器重启失败
    pause
    exit /b 1
)

echo.
echo ======================================
echo ✅ 全部执行完成！打包、上传、重启成功
echo ======================================