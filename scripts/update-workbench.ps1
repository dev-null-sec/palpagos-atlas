<#
.SYNOPSIS
    《帕洛斯图志》Windows 便携版一键在线更新脚本（CNB 国内高速优先，GitHub 自动回退，支持 SHA-256 校验与失败回滚）。
.PARAMETER Force
    即使当前已是最新版，也强制重新下载并覆盖安装。
.PARAMETER NoLaunch
    更新完成后不自动重新启动 palpagos-atlas.exe。
#>
[CmdletBinding()]
param(
    [switch]$Force,
    [switch]$NoLaunch
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
} catch {
    # PowerShell Core / 已默认启用 TLS 1.2+
}

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$rootDir = Split-Path -Parent $scriptDir
if (-not (Test-Path -LiteralPath (Join-Path $rootDir 'palpagos-atlas.exe'))) {
    if (Test-Path -LiteralPath (Join-Path $scriptDir 'palpagos-atlas.exe')) {
        $rootDir = $scriptDir
    }
}

$exePath = Join-Path $rootDir 'palpagos-atlas.exe'
$webDir = Join-Path $rootDir 'web'
$localVersionPath = Join-Path $webDir 'version.json'

Write-Host ''
Write-Host '============================================================' -ForegroundColor Cyan
Write-Host '   《帕洛斯图志》Palpagos Atlas · Windows 便携版在线更新' -ForegroundColor Cyan
Write-Host '============================================================' -ForegroundColor Cyan
Write-Host "工作目录：$rootDir" -ForegroundColor DarkGray

function Compare-SemVer {
    param([string]$A, [string]$B)
    $pa = ($A -replace '^[vV]', '').Split('.')
    $pb = ($B -replace '^[vV]', '').Split('.')
    for ($i = 0; $i -lt 3; $i++) {
        $na = if ($i -lt $pa.Count) { [int]($pa[$i] -replace '[^0-9].*$', '') } else { 0 }
        $nb = if ($i -lt $pb.Count) { [int]($pb[$i] -replace '[^0-9].*$', '') } else { 0 }
        if ($na -ne $nb) { return [Math]::Sign($na - $nb) }
    }
    return 0
}

function Get-LocalVersion {
    if (Test-Path -LiteralPath $localVersionPath) {
        try {
            $json = Get-Content -LiteralPath $localVersionPath -Raw -Encoding UTF8 | ConvertFrom-Json
            if ($json.version) { return [string]$json.version }
        } catch {}
    }
    return '0.0.0'
}

function Invoke-FetchJson {
    param([string]$Url, [int]$TimeoutSec = 12)
    $resp = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec $TimeoutSec -Headers @{
        'User-Agent'    = 'palpagos-atlas-updater/1.0'
        'Cache-Control' = 'no-cache'
    }
    return ($resp.Content | ConvertFrom-Json)
}

function Invoke-DownloadFile {
    param([string]$Url, [string]$DestPath, [int]$TimeoutSec = 180)
    Invoke-WebRequest -Uri $Url -OutFile $DestPath -UseBasicParsing -TimeoutSec $TimeoutSec -Headers @{
        'User-Agent' = 'palpagos-atlas-updater/1.0'
    }
}

$localVer = Get-LocalVersion
Write-Host "当前本地版本：v$localVer" -ForegroundColor Gray

# 1. 检查远端版本清单（CNB 国内镜像优先 -> GitHub Pages -> GitHub Raw）
$manifestSources = @(
    @{ Name = 'CNB 国内镜像'; Url = 'https://cnb.cool/dev-null-sec/palpagos-atlas/-/git/raw/main/public/version.json' },
    @{ Name = 'GitHub Pages'; Url = 'https://dev-null-sec.github.io/palpagos-atlas/version.json' },
    @{ Name = 'GitHub Raw'; Url = 'https://raw.githubusercontent.com/dev-null-sec/palpagos-atlas/main/public/version.json' }
)

$manifest = $null
$manifestSourceName = ''
foreach ($src in $manifestSources) {
    Write-Host "正在检查更新源 [$($src.Name)]..." -ForegroundColor DarkGray
    try {
        $candidate = Invoke-FetchJson -Url $src.Url -TimeoutSec 10
        if ($candidate -and $candidate.version) {
            $manifest = $candidate
            $manifestSourceName = $src.Name
            break
        }
    } catch {
        Write-Host "  - $($src.Name) 暂不可达，自动尝试下一线路..." -ForegroundColor DarkYellow
    }
}

if (-not $manifest) {
    Write-Host ''
    Write-Host '无法连接更新服务器（CNB 与 GitHub 均不可达），请检查网络或稍后重试。' -ForegroundColor Red
    exit 1
}

$remoteVer = [string]$manifest.version
Write-Host "远端最新版本：v$remoteVer（来源：$manifestSourceName · 发布日期：$($manifest.releasedAt)）" -ForegroundColor Green
if ($manifest.title) {
    Write-Host "更新主题：$($manifest.title)" -ForegroundColor White
}

if (-not $Force -and (Compare-SemVer $remoteVer $localVer) -le 0) {
    Write-Host ''
    Write-Host "当前已是最新版本（v$localVer），无需更新。如需强制重新覆盖可附带 -Force 参数运行。" -ForegroundColor Green
    exit 0
}

# 2. 下载最新 Windows 整合包（CNB 优先，GitHub 自动回退）
$zipCandidates = @()
if ($manifest.cnbZipUrl) {
    $zipCandidates += @{ Name = 'CNB 国内高速通道'; Url = [string]$manifest.cnbZipUrl }
}
if ($manifest.githubZipUrl) {
    $zipCandidates += @{ Name = 'GitHub Releases'; Url = [string]$manifest.githubZipUrl }
}
if ($zipCandidates.Count -eq 0) {
    Write-Host '版本清单中未包含有效的安装包下载地址。' -ForegroundColor Red
    exit 1
}

$tempBase = Join-Path ([System.IO.Path]::GetTempPath()) ("palpagos-atlas-update-" + [Guid]::NewGuid().ToString('N').Substring(0, 8))
$zipPath = Join-Path $tempBase 'update.zip'
$extractDir = Join-Path $tempBase 'extracted'
New-Item -ItemType Directory -Force -Path $extractDir | Out-Null

$downloadedFrom = ''
$downloadedUrl = ''
try {
    foreach ($cand in $zipCandidates) {
        Write-Host ''
        Write-Host "正在从 [$($cand.Name)] 下载整合包..." -ForegroundColor Cyan
        Write-Host "  $($cand.Url)" -ForegroundColor DarkGray
        try {
            Invoke-DownloadFile -Url $cand.Url -DestPath $zipPath -TimeoutSec 240
            if ((Test-Path -LiteralPath $zipPath) -and ((Get-Item -LiteralPath $zipPath).Length -gt 102400)) {
                $downloadedFrom = $cand.Name
                $downloadedUrl = $cand.Url
                break
            }
        } catch {
            Write-Host "  - $($cand.Name) 下载失败：$($_.Exception.Message)" -ForegroundColor Yellow
            if (Test-Path -LiteralPath $zipPath) { Remove-Item -LiteralPath $zipPath -Force }
        }
    }

    if (-not $downloadedFrom) {
        Write-Host ''
        Write-Host '所有下载线路均失败，未改动您本地的任何文件。' -ForegroundColor Red
        exit 1
    }

    # 3. 若同源提供 .sha256 校验文件，执行 SHA-256 完整性核验
    $actualHash = (Get-FileHash -Algorithm SHA256 -LiteralPath $zipPath).Hash.ToLowerInvariant()
    Write-Host "下载完成（来源：$downloadedFrom），本地 SHA-256：$($actualHash.Substring(0, 16))..." -ForegroundColor Green
    $shaUrl = "$downloadedUrl.sha256"
    try {
        $shaResp = Invoke-WebRequest -Uri $shaUrl -UseBasicParsing -TimeoutSec 10 -Headers @{ 'User-Agent' = 'palpagos-atlas-updater/1.0' }
        $expectedHash = (([string]$shaResp.Content).Trim().Split(' ')[0]).ToLowerInvariant()
        if ($expectedHash -match '^[0-9a-f]{64}$') {
            if ($expectedHash -ne $actualHash) {
                throw "SHA-256 校验失败！期望 $expectedHash，实际 $actualHash。已中止覆盖以保护文件安全。"
            }
            Write-Host 'SHA-256 完整性核验通过！' -ForegroundColor Green
        }
    } catch {
        if ($_.Exception.Message -like '*SHA-256 校验失败*') {
            throw
        }
        Write-Host '（未找到 .sha256 伴生校验文件，继续按 ZIP 完整解压校验）' -ForegroundColor DarkGray
    }

    # 4. 解压并校验新包内容
    Write-Host '正在解压更新包...' -ForegroundColor Cyan
    Expand-Archive -LiteralPath $zipPath -DestinationPath $extractDir -Force
    $newExe = Join-Path $extractDir 'palpagos-atlas.exe'
    $newWeb = Join-Path $extractDir 'web'
    if (-not (Test-Path -LiteralPath $newExe)) {
        throw '更新包结构异常（缺少 palpagos-atlas.exe），已中止更新。'
    }

    # 5. 检查并优雅关闭运行中的 palpagos-atlas.exe
    $running = Get-Process -Name 'palpagos-atlas' -ErrorAction SilentlyContinue
    if ($running) {
        Write-Host ''
        Write-Host '检测到 palpagos-atlas.exe 正在运行，正在温和关闭以完成文件替换...' -ForegroundColor Yellow
        $running | Stop-Process -Force -ErrorAction SilentlyContinue
        Start-Sleep -Milliseconds 800
    }

    # 6. 原地替换（含 palpagos-atlas.exe 备份与失败自动回滚）
    $exeBackup = "$exePath.bak"
    if (Test-Path -LiteralPath $exePath) {
        Copy-Item -LiteralPath $exePath -Destination $exeBackup -Force
    }
    try {
        Copy-Item -LiteralPath $newExe -Destination $exePath -Force

        if (Test-Path -LiteralPath $newWeb) {
            if (Test-Path -LiteralPath $webDir) {
                Remove-Item -LiteralPath $webDir -Recurse -Force
            }
            Copy-Item -LiteralPath $newWeb -Destination $webDir -Recurse -Force
        }

        $newBat = Join-Path $extractDir '一键更新工作台.bat'
        if (Test-Path -LiteralPath $newBat) {
            Copy-Item -LiteralPath $newBat -Destination (Join-Path $rootDir '一键更新工作台.bat') -Force
        }
        $newReadme = Join-Path $extractDir 'README.md'
        if (Test-Path -LiteralPath $newReadme) {
            Copy-Item -LiteralPath $newReadme -Destination (Join-Path $rootDir 'README.md') -Force
        }
        $newSelfScript = Join-Path $extractDir 'scripts\update-workbench.ps1'
        if (Test-Path -LiteralPath $newSelfScript) {
            New-Item -ItemType Directory -Force -Path (Join-Path $rootDir 'scripts') | Out-Null
            Copy-Item -LiteralPath $newSelfScript -Destination (Join-Path $rootDir 'scripts\update-workbench.ps1') -Force
        }

        if (Test-Path -LiteralPath $exeBackup) {
            Remove-Item -LiteralPath $exeBackup -Force -ErrorAction SilentlyContinue
        }
    } catch {
        Write-Host '覆盖替换过程中出现异常，正在回滚至原版程序...' -ForegroundColor Red
        if (Test-Path -LiteralPath $exeBackup) {
            Copy-Item -LiteralPath $exeBackup -Destination $exePath -Force -ErrorAction SilentlyContinue
        }
        throw
    }

    Write-Host ''
    Write-Host "更新成功！《帕洛斯图志》已升级至 v$remoteVer。" -ForegroundColor Green
    if (-not $NoLaunch -and (Test-Path -LiteralPath $exePath)) {
        Write-Host '正在为您启动新版 palpagos-atlas.exe...' -ForegroundColor Cyan
        Start-Process -FilePath $exePath -WorkingDirectory $rootDir
    }
} finally {
    if (Test-Path -LiteralPath $tempBase) {
        Remove-Item -LiteralPath $tempBase -Recurse -Force -ErrorAction SilentlyContinue
    }
}
