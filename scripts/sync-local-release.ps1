<#
.SYNOPSIS
    将最新前端 dist/ 与 release 编译的 pal-save-cli.exe 组装为与线上 Release 玩家视角完全一致的本地便携目录（target\release\），
    包含 palpagos-atlas.exe、web/（含 update-manifest.json）、scripts/update-workbench.ps1、一键更新工作台.bat、README.md 与 LICENSE。
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$ExeSourcePath,
    [string]$RepoRoot = '',
    [string]$TargetDir = ''
)

$ErrorActionPreference = 'Stop'
if ([string]::IsNullOrWhiteSpace($RepoRoot)) {
    $RepoRoot = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
}
if ([string]::IsNullOrWhiteSpace($TargetDir)) {
    $TargetDir = Join-Path $RepoRoot 'target\release'
}

$distDir = Join-Path $RepoRoot 'dist'
if (-not (Test-Path -LiteralPath $ExeSourcePath)) { throw "找不到主程序：$ExeSourcePath" }
if (-not (Test-Path -LiteralPath (Join-Path $distDir 'index.html'))) { throw "找不到构建产物 dist/index.html，请先运行 npm run build" }

$vJson = Get-Content -Raw -Encoding UTF8 (Join-Path $RepoRoot 'public\version.json') | ConvertFrom-Json
$ver = [string]$vJson.version
$minCli = if ($vJson.minCliVersion) { [string]$vJson.minCliVersion } else { $ver }
$relAt = if ($vJson.releasedAt) { [string]$vJson.releasedAt } else { [DateTime]::UtcNow.ToString('yyyy-MM-dd') }
$tag = "v$ver"

# 1. 先在临时 stage 目录按 CI 完全一致的结构拼装，并生成真实 SHA-256 的 update-manifest.json
$tempBase = Join-Path ([System.IO.Path]::GetTempPath()) ("palpagos-local-release-" + [Guid]::NewGuid().ToString('N').Substring(0, 8))
$stageDir = Join-Path $tempBase 'stage'
$packOutDir = Join-Path $tempBase 'out'
try {
    New-Item -ItemType Directory -Force -Path (Join-Path $stageDir 'scripts') | Out-Null
    New-Item -ItemType Directory -Force -Path (Join-Path $stageDir 'web') | Out-Null
    Copy-Item (Join-Path $distDir '*') (Join-Path $stageDir 'web') -Recurse -Force
    Copy-Item -LiteralPath $ExeSourcePath -Destination (Join-Path $stageDir 'palpagos-atlas.exe') -Force
    Copy-Item -LiteralPath (Join-Path $RepoRoot 'scripts\update-workbench.ps1') -Destination (Join-Path $stageDir 'scripts\update-workbench.ps1') -Force
    Copy-Item -LiteralPath (Join-Path $RepoRoot 'scripts\launch-updater.bat') -Destination (Join-Path $stageDir '一键更新工作台.bat') -Force
    if (Test-Path -LiteralPath (Join-Path $RepoRoot 'README.md')) {
        Copy-Item -LiteralPath (Join-Path $RepoRoot 'README.md') -Destination (Join-Path $stageDir 'README.md') -Force
    }
    if (Test-Path -LiteralPath (Join-Path $RepoRoot 'LICENSE')) {
        Copy-Item -LiteralPath (Join-Path $RepoRoot 'LICENSE') -Destination (Join-Path $stageDir 'LICENSE') -Force
    }

    & (Join-Path $RepoRoot 'scripts\build-incremental-packs.ps1') `
        -StageDir $stageDir `
        -RepoRoot $RepoRoot `
        -OutDir $packOutDir `
        -Version $ver `
        -Tag $tag `
        -ReleasedAt $relAt `
        -MinCliVersion $minCli `
        -RepoSlug 'dev-null-sec/palpagos-atlas' `
        -FeedBranch 'update-feed' `
        -FeedPath 'latest' | Out-Null

    # 2. 安全停掉运行在 TargetDir 下的旧 palpagos-atlas.exe（轮询等待彻底释放句柄，不误伤其他实例）
    $targetExeFull = [System.IO.Path]::GetFullPath((Join-Path $TargetDir 'palpagos-atlas.exe'))
    $stoppedPids = @()
    Get-CimInstance Win32_Process -Filter "Name='palpagos-atlas.exe'" -ErrorAction SilentlyContinue |
        Where-Object {
            $_.ExecutablePath -and
            ([System.IO.Path]::GetFullPath($_.ExecutablePath).Equals($targetExeFull, [System.StringComparison]::OrdinalIgnoreCase))
        } |
        ForEach-Object {
            $stoppedPids += [int]$_.ProcessId
            Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
        }
    if ($stoppedPids.Count -gt 0) {
        for ($w = 0; $w -lt 25; $w++) {
            $alive = $false
            foreach ($spid in $stoppedPids) {
                if (Get-Process -Id $spid -ErrorAction SilentlyContinue) { $alive = $true; break }
            }
            if (-not $alive) { break }
            Start-Sleep -Milliseconds 150
        }
    }

    # 3. 同步至 target\release（保留玩家已记住的 save-root.txt 等个人配置文件）
    New-Item -ItemType Directory -Force -Path $TargetDir | Out-Null
    $targetWeb = Join-Path $TargetDir 'web'
    if (Test-Path -LiteralPath $targetWeb) { Remove-Item -LiteralPath $targetWeb -Recurse -Force }
    Copy-Item -LiteralPath (Join-Path $stageDir 'web') -Destination $targetWeb -Recurse -Force
    $targetScripts = Join-Path $TargetDir 'scripts'
    if (Test-Path -LiteralPath $targetScripts) { Remove-Item -LiteralPath $targetScripts -Recurse -Force }
    Copy-Item -LiteralPath (Join-Path $stageDir 'scripts') -Destination $targetScripts -Recurse -Force
    Copy-Item -LiteralPath (Join-Path $stageDir 'palpagos-atlas.exe') -Destination $targetExeFull -Force
    Copy-Item -LiteralPath (Join-Path $stageDir '一键更新工作台.bat') -Destination (Join-Path $TargetDir '一键更新工作台.bat') -Force
    if (Test-Path -LiteralPath (Join-Path $stageDir 'README.md')) {
        Copy-Item -LiteralPath (Join-Path $stageDir 'README.md') -Destination (Join-Path $TargetDir 'README.md') -Force
    }
    if (Test-Path -LiteralPath (Join-Path $stageDir 'LICENSE')) {
        Copy-Item -LiteralPath (Join-Path $stageDir 'LICENSE') -Destination (Join-Path $TargetDir 'LICENSE') -Force
    }

    Write-Host "[sync-local-release] OK: $TargetDir (v$ver player-identical bundle)"
    Get-ChildItem -LiteralPath $TargetDir | Select-Object Name,Length,LastWriteTime | Format-Table -AutoSize
} finally {
    if (Test-Path -LiteralPath $tempBase) {
        Remove-Item -LiteralPath $tempBase -Recurse -Force -ErrorAction SilentlyContinue
    }
}
