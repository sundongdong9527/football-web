@echo off
chcp 65001 >nul
echo ==============================================
echo        前端打包 → 压缩ZIP → 上传 → 解压
echo ==============================================
echo.

:: ===================== 【你的配置】=====================
set "LOCAL_PROJECT=D:\WorkSpace\football-web"
set "SERVER_IP=172.245.156.199"
set "SERVER_USER=root"
set "SERVER_PATH=/root/.openclaw/workspace/app/football-web"
:: ==========================================================

echo 1. 进入项目目录
cd /d "%LOCAL_PROJECT%"

echo.
echo 2. 执行 npm run build 打包
cmd /c npm run build
if not exist dist (
    echo 打包失败！dist 文件夹不存在
    pause
    exit /b 1
)
echo ✅ 打包成功！

echo.
echo 3. 压缩 dist 为 zip
powershell -Command "Compress-Archive -Path '.\dist\*' -DestinationPath 'dist.zip' -Force"
if not exist dist.zip (
    echo zip 压缩失败！
    pause
    exit /b 1
)
echo ✅ 压缩成功！

echo.
echo 4. 上传 zip 到服务器
scp dist.zip %SERVER_USER%@%SERVER_IP%:%SERVER_PATH%/

echo.
echo 5. 服务器删除旧文件 + 解压新文件
ssh %SERVER_USER%@%SERVER_IP% "cd %SERVER_PATH% && rm -rf assets/ index.html favicon.ico && unzip -o dist.zip && rm -f dist.zip"

echo.
echo ==============================================
echo                 🎉 部署全部完成！
echo ==============================================