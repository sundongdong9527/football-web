@echo off
chcp 65001
cls

:: ====================== 配置区（按需修改）======================
set "PROJECT_DIR=D:\WorkSpace\football"
set "USER=root"
set "HOST=172.245.156.199"
set "PORT=22"
set "LOCAL=D:\WorkSpace\football\target\football-1.0-SNAPSHOT.jar"
set "REMOTE=/root/.openclaw/workspace/app/football-server/"
set "CONTAINER=football-server"
:: ===============================================================

echo ========== 开始编译 + 打包 ==========
cd /d "%PROJECT_DIR%"

if not exist "%PROJECT_DIR%" (
    echo 错误：项目目录不存在！
    pause
    exit /b 1
)

:: ====================== 核心修复 ======================
:: 先编译 → 再打包，不会因为clean丢失文件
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

scp -P %PORT% "%LOCAL%" %USER%@%HOST%:%REMOTE%
if errorlevel 1 (
    echo ❌ 上传失败
    pause
    exit /b 1
)

echo.
echo ✅ 文件上传完成！开始重启容器...

ssh %USER%@%HOST% "docker restart %CONTAINER%"
if errorlevel 1 (
    echo ❌ 容器重启失败
    pause
    exit /b 1
)

echo.
echo ======================================
echo ✅ 全部执行完成！打包、上传、重启成功
echo ======================================