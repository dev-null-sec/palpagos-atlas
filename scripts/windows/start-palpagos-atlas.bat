@echo off
chcp 65001 >nul
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-palpagos-atlas.ps1" %*
if errorlevel 1 (
  echo.
  pause
)
