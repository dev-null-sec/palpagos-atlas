param(
  [string]$SaveDir = "",
  [int]$Port = 17865,
  [switch]$NoBrowser
)

$ErrorActionPreference = "Stop"

$scriptDir = $PSScriptRoot
$repoRoot = Resolve-Path (Join-Path $scriptDir "..\..") -ErrorAction SilentlyContinue
$cliCandidates = @(
  (Join-Path $scriptDir "pal-save-cli.exe")
)
if ($repoRoot) {
  $cliCandidates += (Join-Path $repoRoot.Path "target\release\pal-save-cli.exe")
  $cliCandidates += (Join-Path $repoRoot.Path "target\debug\pal-save-cli.exe")
}

$cliExe = $cliCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1

if (-not $NoBrowser) {
  $targetUrl = "https://dev-null-sec.github.io/palpagos-atlas/"
  try {
    $resp = Invoke-WebRequest -Uri "http://127.0.0.1:5173/" -Method Head -TimeoutSec 1 -UseBasicParsing -ErrorAction Stop
    if ($resp.StatusCode -eq 200) {
      $targetUrl = "http://127.0.0.1:5173/"
    }
  } catch {
    # 本机未开预览站时默认打开线上 GitHub Pages 版（同样可直连 127.0.0.1:17865）
  }
  Write-Host "正在打开工作台页面: $targetUrl" -ForegroundColor Cyan
  Start-Process $targetUrl
}

$serveArgs = @("serve", "--port", "$Port")
if ($SaveDir) {
  $serveArgs += @("--dir", $SaveDir)
}

if ($cliExe) {
  Write-Host "启动本机只读存档跟进服务: $cliExe" -ForegroundColor Green
  & $cliExe @serveArgs
  exit $LASTEXITCODE
}

if ($repoRoot -and (Get-Command cargo -ErrorAction SilentlyContinue)) {
  Write-Host "未找到预编译 pal-save-cli.exe，尝试使用 cargo 运行..." -ForegroundColor Yellow
  Push-Location $repoRoot.Path
  try {
    cargo run --release -p pal-save-cli -- @serveArgs
    exit $LASTEXITCODE
  } finally {
    Pop-Location
  }
}

Write-Host ""
Write-Host "[未找到 pal-save-cli.exe 且本机未安装 Rust/Cargo]" -ForegroundColor Red
Write-Host "请从 GitHub Releases 下载 Windows 便携包（内含预编译 pal-save-cli.exe 与本脚本）："
Write-Host "  https://github.com/dev-null-sec/palpagos-atlas/releases"
Write-Host "或者在网页版直接将世界存档文件夹拖入浏览器即可零安装使用。"
exit 1
