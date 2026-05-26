@echo off
chcp 65001
cls

:: ====================== 你只需要改这里 ======================
set "USER=root"
set "HOST=172.245.156.199"
set "PORT=22"
set "LOCAL=D:\WorkSpace\football\target\football-1.0-SNAPSHOT.jar"
set "REMOTE=/root/.openclaw/workspace/app/football-server/"
:: ==========================================================

echo 正在上传 %LOCAL% 到 %USER%@%HOST%:%REMOTE%
scp -P %PORT% "%LOCAL%" %USER%@%HOST%:%REMOTE%

echo.
echo 上传完成！

:: 容器名（这里不能加注释！）
set "CONTAINER=football-server"

echo 正在重启服务器容器：%CONTAINER%
ssh %USER%@%HOST% "docker restart %CONTAINER%"

echo.
echo 重启完成！ 上传部署全部完成！