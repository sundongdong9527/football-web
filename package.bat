@echo off
chcp 65001
echo ==============================================
echo          自动Maven打包脚本
echo ==============================================

set "PROJECT_DIR=D:\WorkSpace\football"

echo 正在进入项目目录：%PROJECT_DIR%
cd /d "%PROJECT_DIR%"

if not exist "%PROJECT_DIR%" (
    echo 错误：目录不存在！
    pause
    exit /b 1
)

echo 开始执行Maven打包...
mvn clean package -DskipTests

echo.
echo ==============================================
if %errorlevel% equ 0 (
    echo ✅ 打包成功！
) else (
    echo ❌ 打包失败！
)
echo ==============================================

pause