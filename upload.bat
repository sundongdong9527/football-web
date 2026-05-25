@echo off
chcp 65001
cls

:: ====================== 你只需要改这里 ======================
set "USER=root"           :: 服务器用户名
set "HOST=172.245.156.199"  :: 服务器IP
set "PORT=22"             :: SSH端口（默认22）
set "LOCAL=D:\WorkSpace\football\target\football-1.0-SNAPSHOT.jar" :: 你要上传的本地文件
set "REMOTE=/root/.openclaw/workspace/app/football-server/"       :: 上传到服务器的哪个目录
:: ==========================================================

echo 正在上传 %LOCAL% 到 %USER%@%HOST%:%REMOTE%
scp -P %PORT% "%LOCAL%" %USER%@%HOST%:%REMOTE%

echo.
echo 上传完成！