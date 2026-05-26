@echo off
chcp 65001
cls

echo ========== 开始执行第一个脚本 ==========
call "package.bat"   :: 这里改成你的第一个bat文件名

echo.
echo ========== 第一个执行完毕，开始执行第二个 ==========
call "D:\WorkSpace\football-web\upload.bat"   :: 这里改成你的第二个bat文件名

echo.
echo ========== 全部执行完成！ ==========