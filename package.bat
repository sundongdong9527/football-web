@echo off
chcp 65001
echo ==============================================
echo          自动Maven打包脚本
echo ==============================================

set "PROJECT_DIR=D:\WorkSpace\football"
rem Spring Boot 3 需要 JDK 17+（系统默认 JAVA_HOME 若为 8 会导致 --release 17 编译失败）
set "JAVA_HOME=D:\Program Files\Java\jdk-17.0.18.8-hotspot"
set "PATH=%JAVA_HOME%\bin;%PATH%"

echo 使用 Java:
java -version 2>&1
echo JAVA_HOME=%JAVA_HOME%
echo.

rem 打包前校验：Spring Boot 3 必须用 JDK 17+，否则会出现「无效的目标发行版: --release」
for /f "tokens=3" %%v in ('java -version 2^>^&1 ^| findstr /i "version"') do set "_JAVA_VER=%%v"
set "_JAVA_VER=%_JAVA_VER:"=%"
if not "%_JAVA_VER:~0,2%"=="17" if not "%_JAVA_VER:~0,2%"=="18" if not "%_JAVA_VER:~0,2%"=="19" if not "%_JAVA_VER:~0,2%"=="20" if not "%_JAVA_VER:~0,2%"=="21" if not "%_JAVA_VER:~0,2%"=="22" if not "%_JAVA_VER:~0,2%"=="23" if not "%_JAVA_VER:~0,2%"=="24" if not "%_JAVA_VER:~0,2%"=="25" (
    echo.
    echo [错误] 当前 java 版本为 %_JAVA_VER%，需要 JDK 17 或更高。
    echo.
    echo 常见原因：
    echo   1. 改完环境变量后，旧的 CMD/终端窗口未关闭重开（旧窗口仍用改之前的 JDK 8）
    echo   2. Cursor/IDEA 等 IDE 未完全重启，内置终端仍缓存旧环境
    echo   3. 只改了 JAVA_HOME，但 Path 里仍有 jdk1.8 的路径且排在前面
    echo.
    echo 请关闭所有 CMD 窗口后重新双击本脚本，或注销/重启后再试。
    pause
    exit /b 1
)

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