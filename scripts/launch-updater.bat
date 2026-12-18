@echo off
chcp 65001 >nul
title 帕洛斯图志 - 一键在线更新
cd /d "%~dp0"
if exist "%~dp0scripts\update-workbench.ps1" (
    powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\update-workbench.ps1" %*
) else (
    echo 未找到 scripts\update-workbench.ps1，请确认解压完整后重试。
)
echo.
pause
