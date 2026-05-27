@echo off
chcp 65001
cls

:: ====================== 配置区（按需修改）======================
:: Maven项目目录
set "PROJECT_DIR=D:\WorkSpace\football"
:: SSH上传配置
set "USER=root"
set "HOST=172.245.156.199"
set "PORT=22"
set "LOCAL=D:\WorkSpace\football\target\football-1.0-SNAPSHOT.jar"
set "REMOTE=/root/.openclaw/workspace/app/football-server/"
:: 容器名
set "CONTAINER=football-server"
:: ===============================================================

echo ========== 开始执行Maven打包 ==========
:: 进入项目目录
echo 正在进入项目目录：%PROJECT_DIR%
cd /d "%PROJECT_DIR%"

:: 检查目录是否存在
if not exist "%PROJECT_DIR%" (
    echo 错误：项目目录不存在！
    pause
    exit /b 1
)
:: 执行打包（强制捕获错误）
call mvn clean package -DskipTests
if errorlevel 1 (
    echo.
    echo ❌ 打包失败
    pause
    exit /b 1
)

echo.
echo ✅ 打包成功！开始上传文件...
echo ======================================

:: 上传文件
scp -P %PORT% "%LOCAL%" %USER%@%HOST%:%REMOTE%
if errorlevel 1 (
    echo.
    echo ❌ 上传失败
    pause
    exit /b 1
)

echo.
echo ✅ 文件上传完成！开始重启容器...
echo ======================================

:: 重启容器
ssh %USER%@%HOST% "docker restart %CONTAINER%"
if errorlevel 1 (
    echo.
    echo ❌ 容器重启失败
    pause
    exit /b 1
)

echo.
echo ======================================
echo ✅ 全部执行完成！打包、上传、重启成功
echo ======================================