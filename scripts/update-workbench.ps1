<#
.SYNOPSIS
    《帕洛斯图志》Windows 便携版一键在线更新脚本（CNB 国内高速优先，GitHub 自动回退，支持流式进度、SHA-256 校验、静默热重启与失败回滚）。
.PARAMETER Force
    即使当前已是最新版，也强制重新下载并覆盖安装。
.PARAMETER NoLaunch
    独立运行时，更新完成后不自动重新启动 palpagos-atlas.exe。
.PARAMETER HotRestart
    由 palpagos-atlas.exe 网页端「立即在线更新」触发的静默热重启模式：写实时进度 JSON、静默替换并以 --no-browser 原端口重启。
.PARAMETER InstallDir
    安装根目录（含 palpagos-atlas.exe 与 web/），热重启模式下由调用方显式传入。
.PARAMETER ProgressFile
    进度状态 JSON 文件路径，供 pal-save-cli 的 GET /api/update/status 实时读取。
.PARAMETER WaitPid
    热重启前需要等待关闭的旧 palpagos-atlas.exe 进程 PID。
.PARAMETER Port
    热重启后重新监听的本机回环端口（默认 17865）。
.PARAMETER SaveDir
    热重启后沿用的存档根目录（留空则由程序自动探测）。
.PARAMETER AllowUnverified
    应急兼容开关：仅当远端旧版全量包确实未附带 .sha256 与 update-manifest.json 时，允许跳过缺失的 SHA-256 校验继续安装（若提供了校验值但不匹配仍强制中止）。
#>
[CmdletBinding()]
param(
    [switch]$Force,
    [switch]$NoLaunch,
    [switch]$HotRestart,
    [string]$InstallDir = '',
    [string]$ProgressFile = '',
    [int]$WaitPid = 0,
    [int]$Port = 17865,
    [string]$CurrentBridgeVersion = '',
    [string]$SaveDir = '',
    [string]$LocalFeedDir = '',
    [switch]$AllowUnverified
)

$ErrorActionPreference = 'Stop'
try {
    [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
} catch {
    # 无控制台隐藏窗口模式下忽略
}

try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
    try {
        [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor ([Net.SecurityProtocolType]12288)
    } catch {}
} catch {
    # PowerShell Core / 已默认启用 TLS 1.2+
}

$selfScriptPath = $MyInvocation.MyCommand.Path
if (-not [string]::IsNullOrWhiteSpace($InstallDir)) {
    $trimmedInstall = $InstallDir.Trim()
    if ($trimmedInstall -match '^[A-Za-z]:[\\/]*$') {
        $rootDir = $trimmedInstall.Substring(0, 2) + '\'
    } else {
        $rootDir = $trimmedInstall.TrimEnd('\', '/')
    }
} else {
    $scriptDir = Split-Path -Parent $selfScriptPath
    $rootDir = Split-Path -Parent $scriptDir
    if (-not (Test-Path -LiteralPath (Join-Path $rootDir 'palpagos-atlas.exe'))) {
        if (Test-Path -LiteralPath (Join-Path $scriptDir 'palpagos-atlas.exe')) {
            $rootDir = $scriptDir
        }
    }
}

$exePath = Join-Path $rootDir 'palpagos-atlas.exe'
$webDir = Join-Path $rootDir 'web'
$localVersionPath = Join-Path $webDir 'version.json'
$localManifestPath = Join-Path $webDir 'update-manifest.json'
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

function Write-UiLog {
    param(
        [string]$Text,
        [string]$Color = 'Gray'
    )
    if (-not $HotRestart) {
        Write-Host $Text -ForegroundColor $Color
    }
}

$AllowedDownloadHosts = @(
    'cnb.cool',
    'github.com',
    'objects.githubusercontent.com',
    'release-assets.githubusercontent.com',
    'raw.githubusercontent.com',
    'dev-null-sec.github.io'
)

function Sanitize-ErrorText([string]$Text) {
    if ([string]::IsNullOrEmpty($Text)) { return '' }
    $s = $Text
    foreach ($known in @($script:rootDir, $script:tempBase, $env:USERPROFILE, $env:LOCALAPPDATA, $env:TEMP)) {
        if (-not [string]::IsNullOrWhiteSpace($known)) {
            $trimmed = $known.TrimEnd('\', '/')
            if ($trimmed.Length -ge 3) {
                $s = [regex]::Replace($s, [regex]::Escape($trimmed), '<本机路径>', [System.Text.RegularExpressions.RegexOptions]::IgnoreCase)
            }
        }
    }
    $s = [regex]::Replace($s, '[A-Za-z]:[\\/][^\s"'',;）)】>]+', '<本机路径>')
    $s = [regex]::Replace($s, '\\\\[^\s"'',;）)】>]+', '<本机路径>')
    return $s
}

function Test-AllowedDownloadUrl([string]$Url) {
    if ([string]::IsNullOrWhiteSpace($Url)) { return $false }
    $uri = $null
    if (-not [System.Uri]::TryCreate($Url.Trim(), [System.UriKind]::Absolute, [ref]$uri)) {
        return $false
    }
    if ($uri.Scheme -ne 'https') { return $false }
    $hostLower = $uri.Host.ToLowerInvariant()
    foreach ($allowed in $AllowedDownloadHosts) {
        if ($hostLower -eq $allowed) { return $true }
    }
    return $false
}

function Test-ZipEntriesSafe {
    param(
        [string]$ZipFilePath,
        [string]$DestDir
    )
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $destFull = [System.IO.Path]::GetFullPath($DestDir)
    $destPrefix = if ($destFull.EndsWith('\')) { $destFull } else { $destFull + '\' }
    $archive = [System.IO.Compression.ZipFile]::OpenRead($ZipFilePath)
    try {
        foreach ($entry in $archive.Entries) {
            $rawName = [string]$entry.FullName
            if ([string]::IsNullOrEmpty($rawName)) { continue }
            if ($rawName.Contains([char]0) -or $rawName.Contains(':') -or $rawName.StartsWith('/') -or $rawName.StartsWith('\')) {
                throw "压缩包包含非法绝对路径条目：$rawName"
            }
            $normRel = $rawName.Replace('/', '\')
            $segments = $normRel.Split('\', [System.StringSplitOptions]::RemoveEmptyEntries)
            foreach ($seg in $segments) {
                if ($seg -eq '..') {
                    throw "压缩包包含路径穿越条目：$rawName"
                }
            }
            $candidateFull = [System.IO.Path]::GetFullPath((Join-Path $destFull $normRel))
            if (-not ($candidateFull.Equals($destFull, [System.StringComparison]::OrdinalIgnoreCase) -or
                      $candidateFull.StartsWith($destPrefix, [System.StringComparison]::OrdinalIgnoreCase))) {
                throw "压缩包条目越出解压目录边界：$rawName"
            }
        }
    } finally {
        $archive.Dispose()
    }
}

function Write-UpdateProgress {
    param(
        [string]$Stage,
        [int]$Percent,
        [bool]$Running,
        [string]$Message,
        [string]$Source = '',
        [string]$TargetVersion = '',
        [int64]$LoadedBytes = 0,
        [int64]$TotalBytes = 0,
        [string]$ErrorText = ''
    )
    if ([string]::IsNullOrWhiteSpace($ProgressFile)) { return }
    $safeError = Sanitize-ErrorText $ErrorText
    $safeMessage = if ($Stage -eq 'error') { Sanitize-ErrorText $Message } else { $Message }
    $payload = [ordered]@{
        stage         = $Stage
        percent       = [Math]::Max(0, [Math]::Min(100, $Percent))
        running       = $Running
        message       = $safeMessage
        source        = if ($Source) { $Source } else { $null }
        targetVersion = if ($TargetVersion) { $TargetVersion } else { $null }
        loadedBytes   = $LoadedBytes
        totalBytes    = $TotalBytes
        error         = if ($safeError) { $safeError } else { $null }
        updaterPid    = $PID
        updatedAtMs   = [int64][DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
    }
    $json = ($payload | ConvertTo-Json -Compress -Depth 4)
    $tmpPath = "$ProgressFile.tmp.$PID"
    for ($attempt = 0; $attempt -lt 4; $attempt++) {
        try {
            [System.IO.File]::WriteAllText($tmpPath, $json, $utf8NoBom)
            if (Test-Path -LiteralPath $ProgressFile) {
                try {
                    [System.IO.File]::Replace($tmpPath, $ProgressFile, $null, $true)
                } catch {
                    [System.IO.File]::Copy($tmpPath, $ProgressFile, $true)
                    Remove-Item -LiteralPath $tmpPath -Force -ErrorAction SilentlyContinue
                }
            } else {
                [System.IO.File]::Move($tmpPath, $ProgressFile)
            }
            return
        } catch {
            Remove-Item -LiteralPath $tmpPath -Force -ErrorAction SilentlyContinue
            Start-Sleep -Milliseconds 30
        }
    }
}

function Compare-SemVer {
    param([string]$A, [string]$B)
    $cleanA = if ($A) { ($A.Trim() -replace '^[vV]', '') -replace '\+.*$', '' } else { '0.0.0' }
    $cleanB = if ($B) { ($B.Trim() -replace '^[vV]', '') -replace '\+.*$', '' } else { '0.0.0' }
    $splitA = $cleanA.Split('-', 2)
    $splitB = $cleanB.Split('-', 2)
    $pa = $splitA[0].Split('.')
    $pb = $splitB[0].Split('.')
    $maxLen = [Math]::Max(3, [Math]::Max($pa.Count, $pb.Count))
    for ($i = 0; $i -lt $maxLen; $i++) {
        [int64]$na = 0
        [int64]$nb = 0
        if ($i -lt $pa.Count) {
            $digitsA = $pa[$i] -replace '[^0-9].*$', ''
            if ($digitsA) { [void][int64]::TryParse($digitsA, [ref]$na) }
        }
        if ($i -lt $pb.Count) {
            $digitsB = $pb[$i] -replace '[^0-9].*$', ''
            if ($digitsB) { [void][int64]::TryParse($digitsB, [ref]$nb) }
        }
        if ($na -ne $nb) { return [Math]::Sign($na - $nb) }
    }
    $preA = if ($splitA.Count -gt 1) { $splitA[1] } else { '' }
    $preB = if ($splitB.Count -gt 1) { $splitB[1] } else { '' }
    if (-not $preA -and $preB) { return 1 }
    if ($preA -and -not $preB) { return -1 }
    if ($preA -ne $preB) {
        return [Math]::Sign([string]::Compare($preA, $preB, [System.StringComparison]::OrdinalIgnoreCase))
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
    # 单文件便携 exe（旁边无 web/ 目录）时使用运行中主程序版本，避免误判 0.0.0 反复拉整包
    if (-not (Test-Path -LiteralPath $webDir) -and -not [string]::IsNullOrWhiteSpace($CurrentBridgeVersion)) {
        return $CurrentBridgeVersion.Trim()
    }
    return '0.0.0'
}

function Set-RequestProxy {
    param([System.Net.HttpWebRequest]$Request)
    $proxyUrl = if ($env:HTTPS_PROXY) {
        $env:HTTPS_PROXY
    } elseif ($env:https_proxy) {
        $env:https_proxy
    } elseif ($env:HTTP_PROXY) {
        $env:HTTP_PROXY
    } elseif ($env:http_proxy) {
        $env:http_proxy
    } else {
        ''
    }
    $usedCustom = $false
    if (-not [string]::IsNullOrWhiteSpace($proxyUrl)) {
        try {
            $pUri = [System.Uri]$proxyUrl.Trim()
            if ($pUri.Scheme -in @('http', 'https')) {
                $Request.Proxy = New-Object System.Net.WebProxy($pUri)
                $usedCustom = $true
            }
        } catch {
            # 忽略 socks5:// 等不受 System.Net.WebProxy 支持的环境变量格式，回退系统默认代理
        }
    }
    if (-not $usedCustom) {
        $Request.Proxy = [System.Net.WebRequest]::DefaultWebProxy
        if ($Request.Proxy) {
            $Request.Proxy.Credentials = [System.Net.CredentialCache]::DefaultNetworkCredentials
        }
    }
}

function Invoke-HttpGetText {
    param(
        [string]$Url,
        [int]$TimeoutMs = 10000,
        [switch]$NoProxy,
        [switch]$AllowLoopback
    )
    if (-not $AllowLoopback -and -not (Test-AllowedDownloadUrl $Url)) {
        throw '拒绝访问未在受信白名单中的更新源地址。'
    }
    $req = [System.Net.HttpWebRequest]::Create($Url)
    $req.Method = 'GET'
    $req.UserAgent = 'palpagos-atlas-updater/1.0'
    $req.AllowAutoRedirect = $true
    $req.Timeout = $TimeoutMs
    $req.ReadWriteTimeout = $TimeoutMs
    $req.Headers['Cache-Control'] = 'no-cache'
    if ($NoProxy) {
        $req.Proxy = $null
    } else {
        Set-RequestProxy -Request $req
    }

    $resp = $null
    $stream = $null
    $reader = $null
    try {
        $resp = $req.GetResponse()
        if (-not $AllowLoopback -and $resp.ResponseUri -and $resp.ResponseUri.Scheme -ne 'https') {
            throw '拒绝降级至非 HTTPS 的更新源重定向。'
        }
        $stream = $resp.GetResponseStream()
        $reader = New-Object System.IO.StreamReader($stream, [System.Text.Encoding]::UTF8)
        return $reader.ReadToEnd()
    } finally {
        if ($reader) { $reader.Dispose() }
        if ($stream) { $stream.Dispose() }
        if ($resp) { $resp.Close() }
    }
}

function Invoke-DownloadFileStream {
    param(
        [string]$Url,
        [string]$DestPath,
        [string]$SourceName,
        [string]$TargetVersion,
        [string]$Label = '更新包',
        [int64]$BaseLoadedBytes = 0,
        [int64]$AggregateTotalBytes = 0,
        [int]$TimeoutMs = 240000
    )
    if (-not (Test-AllowedDownloadUrl $Url)) {
        throw '拒绝从非受信白名单域名下载更新包。'
    }
    $req = [System.Net.HttpWebRequest]::Create($Url)
    $req.Method = 'GET'
    $req.UserAgent = 'palpagos-atlas-updater/1.0'
    $req.AllowAutoRedirect = $true
    $req.Timeout = 30000
    $req.ReadWriteTimeout = $TimeoutMs
    Set-RequestProxy -Request $req

    $resp = $null
    $inStream = $null
    $outStream = $null
    try {
        $resp = $req.GetResponse()
        if ($resp.ResponseUri -and $resp.ResponseUri.Scheme -ne 'https') {
            throw '拒绝从降级后的非 HTTPS 重定向地址下载更新包。'
        }
        $fileTotalBytes = [int64]$resp.ContentLength
        $displayTotal = if ($AggregateTotalBytes -gt 0) { $AggregateTotalBytes } else { [Math]::Max(0, $fileTotalBytes) }
        $inStream = $resp.GetResponseStream()
        $outStream = [System.IO.File]::Open($DestPath, [System.IO.FileMode]::Create, [System.IO.FileAccess]::Write, [System.IO.FileShare]::None)

        $buffer = New-Object byte[] 65536
        [int64]$loaded = 0
        $sw = [System.Diagnostics.Stopwatch]::StartNew()
        $lastReportMs = -500

        $startPct = if ($displayTotal -gt 0) { 15 + [int][Math]::Floor(($BaseLoadedBytes / [double]$displayTotal) * 59.0) } else { 15 }
        Write-UpdateProgress -Stage 'downloading' -Percent ([Math]::Min(74, $startPct)) -Running $true `
            -Message "正在从 $SourceName 下载$Label…" `
            -Source $SourceName -TargetVersion $TargetVersion `
            -LoadedBytes $BaseLoadedBytes -TotalBytes $displayTotal

        while (($read = $inStream.Read($buffer, 0, $buffer.Length)) -gt 0) {
            $outStream.Write($buffer, 0, $read)
            $loaded += $read
            if ($sw.ElapsedMilliseconds - $lastReportMs -ge 150) {
                $lastReportMs = $sw.ElapsedMilliseconds
                $aggLoaded = $BaseLoadedBytes + $loaded
                $pct = if ($displayTotal -gt 0) {
                    15 + [int][Math]::Floor(($aggLoaded / [double]$displayTotal) * 59.0)
                } else {
                    45
                }
                Write-UpdateProgress -Stage 'downloading' -Percent ([Math]::Min(74, $pct)) -Running $true `
                    -Message "正在从 $SourceName 下载$Label…" `
                    -Source $SourceName -TargetVersion $TargetVersion `
                    -LoadedBytes $aggLoaded -TotalBytes $displayTotal
            }
        }
        $outStream.Flush()
        return $loaded
    } finally {
        if ($outStream) { $outStream.Dispose() }
        if ($inStream) { $inStream.Dispose() }
        if ($resp) { $resp.Close() }
    }
}

function Test-SafeRelativePath([string]$RelPath) {
    if ([string]::IsNullOrWhiteSpace($RelPath)) { return $false }
    if ($RelPath.Contains([char]0) -or $RelPath.Contains(':') -or $RelPath.StartsWith('/') -or $RelPath.StartsWith('\')) {
        return $false
    }
    $segments = $RelPath.Replace('\', '/').Split('/')
    foreach ($seg in $segments) {
        if ([string]::IsNullOrEmpty($seg) -or $seg -eq '..' -or $seg -eq '.') {
            return $false
        }
    }
    return $true
}

function Get-Sha256HexFile([string]$FilePath) {
    return (Get-FileHash -Algorithm SHA256 -LiteralPath $FilePath).Hash.ToLowerInvariant()
}

function Get-UrlDirectory([string]$Url) {
    if ([string]::IsNullOrWhiteSpace($Url)) { return '' }
    $idx = $Url.LastIndexOf('/')
    if ($idx -le 8) { return '' }
    return $Url.Substring(0, $idx)
}

function Get-LocalUpdateManifest {
    if (-not (Test-Path -LiteralPath $localManifestPath)) { return $null }
    try {
        $obj = Get-Content -LiteralPath $localManifestPath -Raw -Encoding UTF8 | ConvertFrom-Json
        if ($obj -and $obj.schemaVersion -eq 1 -and $obj.packs -and $obj.engineSourceHash) {
            return $obj
        }
    } catch {}
    return $null
}

function Save-LocalUpdateManifest([object]$RemoteManifestObj) {
    $localObj = [ordered]@{
        schemaVersion    = [int]$RemoteManifestObj.schemaVersion
        version          = [string]$RemoteManifestObj.version
        tag              = [string]$RemoteManifestObj.tag
        releasedAt       = [string]$RemoteManifestObj.releasedAt
        minCliVersion    = [string]$RemoteManifestObj.minCliVersion
        engineSourceHash = [string]$RemoteManifestObj.engineSourceHash
        packs            = $RemoteManifestObj.packs
        fullZip          = $null
        files            = $RemoteManifestObj.files
    }
    New-Item -ItemType Directory -Force -Path $webDir | Out-Null
    $tmp = "$localManifestPath.tmp.$PID"
    [System.IO.File]::WriteAllText($tmp, ($localObj | ConvertTo-Json -Compress -Depth 6), $utf8NoBom)
    [System.IO.File]::Copy($tmp, $localManifestPath, $true)
    Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue
}

function Format-SizeLabel([int64]$Bytes) {
    $mb = $Bytes / 1MB
    if ($mb -ge 10) { return ('{0:F1} MB' -f $mb) }
    if ($mb -ge 0.1) { return ('{0:F2} MB' -f $mb) }
    return ('{0:F0} KB' -f [Math]::Max(1, $Bytes / 1KB))
}

function Resolve-FileDownloadCandidates([string]$LocalFeed, [string]$FileName, [string]$CnbUrl, [string]$GithubUrl) {
    $list = @()
    if (-not [string]::IsNullOrWhiteSpace($LocalFeed)) {
        $feedPath = Join-Path $LocalFeed $FileName
        $list += @{ Name = '本地测试源'; Url = ''; LocalPath = $feedPath }
        return $list
    }
    if (-not [string]::IsNullOrWhiteSpace($CnbUrl)) {
        $list += @{ Name = 'CNB 国内高速通道'; Url = $CnbUrl; LocalPath = '' }
    }
    if (-not [string]::IsNullOrWhiteSpace($GithubUrl)) {
        $list += @{ Name = 'GitHub Releases'; Url = $GithubUrl; LocalPath = '' }
    }
    return $list
}

function Download-VerifiedPack {
    param(
        [array]$Candidates,
        [string]$DestPath,
        [string]$ExpectedSha256,
        [string]$Label,
        [string]$TargetVersion,
        [int64]$BaseLoadedBytes,
        [int64]$AggregateTotalBytes
    )
    if ([string]::IsNullOrWhiteSpace($ExpectedSha256) -or ($ExpectedSha256.Trim() -notmatch '^[0-9a-fA-F]{64}$')) {
        return @{ Ok = $false; Error = '分包清单缺少合法的 64 位 SHA-256 校验值，已拒绝安装' }
    }
    $normalizedExpected = $ExpectedSha256.Trim().ToLowerInvariant()
    $lastErr = ''
    foreach ($cand in $Candidates) {
        try {
            if (-not [string]::IsNullOrWhiteSpace($cand.LocalPath)) {
                if (-not (Test-Path -LiteralPath $cand.LocalPath)) { throw "找不到本地源包：$($cand.LocalPath)" }
                Copy-Item -LiteralPath $cand.LocalPath -Destination $DestPath -Force
                $loaded = [int64](Get-Item -LiteralPath $DestPath).Length
            } else {
                $loaded = Invoke-DownloadFileStream -Url $cand.Url -DestPath $DestPath `
                    -SourceName $cand.Name -TargetVersion $TargetVersion -Label $Label `
                    -BaseLoadedBytes $BaseLoadedBytes -AggregateTotalBytes $AggregateTotalBytes `
                    -TimeoutMs 240000
            }
            if (-not (Test-Path -LiteralPath $DestPath) -or (Get-Item -LiteralPath $DestPath).Length -le 0) {
                throw '下载的文件为空'
            }
            $actual = Get-Sha256HexFile $DestPath
            if ($actual -ne $normalizedExpected) {
                throw "SHA-256 校验不匹配（期望 $($normalizedExpected.Substring(0,12))，实际 $($actual.Substring(0,12))）"
            }
            return @{ Ok = $true; Source = $cand.Name; Url = $cand.Url; LoadedBytes = $loaded }
        } catch {
            $lastErr = $_.Exception.Message
            if (Test-Path -LiteralPath $DestPath) { Remove-Item -LiteralPath $DestPath -Force -ErrorAction SilentlyContinue }
        }
    }
    return @{ Ok = $false; Error = $lastErr }
}

function Start-BridgeExecutable {
    param(
        [string]$ExeFullPath,
        [string]$WorkDir,
        [bool]$SilentHotRestart,
        [int]$ListenPort,
        [string]$TargetSaveDir
    )
    if (-not (Test-Path -LiteralPath $ExeFullPath)) { return 0 }
    if ($SilentHotRestart) {
        $argLine = "serve --port $ListenPort --no-browser"
        if (-not [string]::IsNullOrWhiteSpace($TargetSaveDir) -and (Test-Path -LiteralPath $TargetSaveDir)) {
            $cleanSaveDir = $TargetSaveDir.Trim()
            if ($cleanSaveDir -match '^[A-Za-z]:[\\/]*$') {
                $cleanSaveDir = $cleanSaveDir.Substring(0, 2) + '\'
            } else {
                $cleanSaveDir = $cleanSaveDir.TrimEnd('\')
            }
            $escapedSaveDir = $cleanSaveDir -replace '"', '\"'
            if ($escapedSaveDir.EndsWith('\')) {
                $escapedSaveDir = "$escapedSaveDir\"
            }
            $argLine = "$argLine --dir `"$escapedSaveDir`""
        }
        $proc = Start-Process -FilePath $ExeFullPath -ArgumentList $argLine -WorkingDirectory $WorkDir -WindowStyle Hidden -PassThru
        if ($proc) { return [int]$proc.Id }
        return 0
    } else {
        $proc = Start-Process -FilePath $ExeFullPath -WorkingDirectory $WorkDir -PassThru
        if ($proc) { return [int]$proc.Id }
        return 0
    }
}

function Request-GracefulTrayClose {
    param([int[]]$TargetPids)
    if (-not $TargetPids -or $TargetPids.Count -eq 0) { return }
    try {
        if (-not ('PalpagosTrayCloser' -as [type])) {
            Add-Type -TypeDefinition @"
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
public static class PalpagosTrayCloser {
    public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
    [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassNameW(IntPtr hWnd, StringBuilder lpClassName, int nMaxCount);
    [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);
    [DllImport("user32.dll")] public static extern bool PostMessageW(IntPtr hWnd, uint Msg, IntPtr wParam, IntPtr lParam);
    public static void CloseForPids(int[] pids) {
        var set = new HashSet<uint>();
        foreach (var p in pids) if (p > 0) set.Add((uint)p);
        EnumWindows((h, lp) => {
            var sb = new StringBuilder(128);
            GetClassNameW(h, sb, 128);
            if (sb.ToString() == "PalpagosAtlasTrayWindow") {
                uint wpid = 0;
                GetWindowThreadProcessId(h, out wpid);
                if (set.Contains(wpid)) {
                    PostMessageW(h, 0x0010, IntPtr.Zero, IntPtr.Zero);
                }
            }
            return true;
        }, IntPtr.Zero);
    }
}
"@ -ErrorAction SilentlyContinue
        }
        if ('PalpagosTrayCloser' -as [type]) {
            [PalpagosTrayCloser]::CloseForPids($TargetPids)
        }
    } catch {}
}

function Stop-RunningBridgeProcesses {
    param(
        [int]$PrimaryPid,
        [string]$TargetExePath
    )
    $pidsToStop = New-Object System.Collections.Generic.HashSet[int]
    if ($PrimaryPid -gt 0 -and $PrimaryPid -ne $PID) {
        [void]$pidsToStop.Add($PrimaryPid)
    }

    $normalizedTarget = ''
    try {
        $normalizedTarget = [System.IO.Path]::GetFullPath($TargetExePath).ToLowerInvariant()
    } catch {
        $normalizedTarget = $TargetExePath.ToLowerInvariant()
    }

    $procs = Get-Process -Name 'palpagos-atlas' -ErrorAction SilentlyContinue
    foreach ($p in $procs) {
        if ($p.Id -eq $PID) { continue }
        $matched = $false
        try {
            $mp = $p.MainModule.FileName
            if ($mp -and ([System.IO.Path]::GetFullPath($mp).ToLowerInvariant() -eq $normalizedTarget)) {
                $matched = $true
            }
        } catch {
            # 无法确认 MainModule 路径时绝不按进程名盲杀，防止误伤其他实例
            $matched = $false
        }
        if ($matched) {
            [void]$pidsToStop.Add($p.Id)
        }
    }

    # 先发 WM_CLOSE 通知托盘窗口干净卸载图标，避免热重启后残留幽灵托盘图标
    if ($pidsToStop.Count -gt 0) {
        Request-GracefulTrayClose -TargetPids ([int[]]$pidsToStop)
        for ($g = 0; $g -lt 10; $g++) {
            $anyAlive = $false
            foreach ($targetPid in $pidsToStop) {
                if (Get-Process -Id $targetPid -ErrorAction SilentlyContinue) { $anyAlive = $true; break }
            }
            if (-not $anyAlive) { break }
            Start-Sleep -Milliseconds 120
        }
    }

    foreach ($targetPid in $pidsToStop) {
        try {
            if (Get-Process -Id $targetPid -ErrorAction SilentlyContinue) {
                Stop-Process -Id $targetPid -Force -ErrorAction SilentlyContinue
            }
        } catch {}
    }

    # 等待进程完全退出并释放 exe 句柄（最多 6 秒）
    for ($i = 0; $i -lt 30; $i++) {
        $stillAlive = $false
        foreach ($targetPid in $pidsToStop) {
            if (Get-Process -Id $targetPid -ErrorAction SilentlyContinue) {
                $stillAlive = $true
                break
            }
        }
        if (-not $stillAlive) { break }
        Start-Sleep -Milliseconds 200
    }
    Start-Sleep -Milliseconds 300
}

function Wait-ForBridgeHealth {
    param([int]$ListenPort, [int]$MaxWaitSec = 10)
    $healthUrl = "http://127.0.0.1:$ListenPort/api/health"
    $deadline = [DateTime]::UtcNow.AddSeconds($MaxWaitSec)
    while ([DateTime]::UtcNow -lt $deadline) {
        try {
            $body = Invoke-HttpGetText -Url $healthUrl -TimeoutMs 1500 -NoProxy -AllowLoopback
            if ($body) {
                $obj = $body | ConvertFrom-Json
                if ($obj -and ($obj.ok -eq $true)) {
                    return $true
                }
            }
        } catch {}
        Start-Sleep -Milliseconds 300
    }
    return $false
}

$tempBase = Join-Path ([System.IO.Path]::GetTempPath()) ("palpagos-atlas-update-" + [Guid]::NewGuid().ToString('N').Substring(0, 8))
$zipPath = Join-Path $tempBase 'update.zip'
$extractDir = Join-Path $tempBase 'extracted'
$errorProgressWritten = $false

try {
    Write-UiLog ''
    Write-UiLog '============================================================' 'Cyan'
    Write-UiLog '   《帕洛斯图志》Palpagos Atlas · Windows 便携版在线更新' 'Cyan'
    Write-UiLog '============================================================' 'Cyan'
    Write-UiLog "工作目录：$rootDir" 'DarkGray'

    $localVer = Get-LocalVersion
    $bridgeCheckVer = if (-not [string]::IsNullOrWhiteSpace($CurrentBridgeVersion)) { $CurrentBridgeVersion.Trim() } else { $localVer }
    Write-UiLog "当前本地版本：v$localVer$(if ($bridgeCheckVer -ne $localVer) { "（运行中主程序 v$bridgeCheckVer）" } else { '' })" 'Gray'

    Write-UpdateProgress -Stage 'checking' -Percent 8 -Running $true -Message '正在检查 CNB / GitHub 最新版本清单…'

    # 1. 检查远端版本清单（本地测试源优先；常规按 CNB 国内镜像 -> GitHub Pages -> GitHub Raw）
    $manifest = $null
    $manifestSourceName = ''
    if (-not [string]::IsNullOrWhiteSpace($LocalFeedDir)) {
        $localFeedVerPath = Join-Path $LocalFeedDir 'version.json'
        if (Test-Path -LiteralPath $localFeedVerPath) {
            $manifest = Get-Content -LiteralPath $localFeedVerPath -Raw -Encoding UTF8 | ConvertFrom-Json
            $manifestSourceName = '本地测试源'
        }
    } else {
        $manifestSources = @(
            @{ Name = 'CNB 国内镜像'; Url = 'https://cnb.cool/dev-null-sec/palpagos-atlas/-/git/raw/main/public/version.json' },
            @{ Name = 'GitHub Pages'; Url = 'https://dev-null-sec.github.io/palpagos-atlas/version.json' },
            @{ Name = 'GitHub Raw'; Url = 'https://raw.githubusercontent.com/dev-null-sec/palpagos-atlas/main/public/version.json' }
        )
        foreach ($src in $manifestSources) {
            Write-UiLog "正在检查更新源 [$($src.Name)]..." 'DarkGray'
            try {
                $rawJson = Invoke-HttpGetText -Url $src.Url -TimeoutMs 10000
                $candidate = $rawJson | ConvertFrom-Json
                if ($candidate -and $candidate.version) {
                    $manifest = $candidate
                    $manifestSourceName = $src.Name
                    break
                }
            } catch {
                Write-UiLog "  - $($src.Name) 暂不可达，自动尝试下一线路..." 'DarkYellow'
            }
        }
    }

    if (-not $manifest) {
        throw '无法连接更新服务器（CNB 与 GitHub 均不可达），请检查网络或代理设置后重试。'
    }

    $remoteVer = [string]$manifest.version
    $remoteMinCliVer = if ($manifest.PSObject.Properties['minCliVersion'] -and $manifest.minCliVersion) { [string]$manifest.minCliVersion } else { $remoteVer }
    Write-UiLog "远端最新版本：v$remoteVer（来源：$manifestSourceName · 发布日期：$($manifest.releasedAt)）" 'Green'
    if ($manifest.title) {
        Write-UiLog "更新主题：$($manifest.title)" 'White'
    }

    $webUpToDate = (Compare-SemVer $remoteVer $localVer) -le 0
    $bridgeUpToDate = [string]::IsNullOrWhiteSpace($CurrentBridgeVersion) -or ((Compare-SemVer $remoteMinCliVer $bridgeCheckVer) -le 0)
    if (-not $Force -and $webUpToDate -and $bridgeUpToDate) {
        Write-UiLog ''
        Write-UiLog "当前已是最新版本（v$localVer），无需更新。如需强制重新覆盖可附带 -Force 参数运行。" 'Green'
        Write-UpdateProgress -Stage 'up_to_date' -Percent 100 -Running $false `
            -Message "当前已是最新版本（v$localVer），无需更新。" `
            -Source $manifestSourceName -TargetVersion $remoteVer
        exit 0
    }

    # 2. 尝试拉取增量文件清单 update-manifest.json（独立 update-feed 通道优先，CNB 国内直连 -> GitHub Raw）
    $localPatchManifest = Get-LocalUpdateManifest
    $remotePatchManifest = $null
    $canTryIncremental = ($null -ne $localPatchManifest) -and (Test-Path -LiteralPath $webDir) -and (Test-Path -LiteralPath $exePath)
    $defaultCnbFeedUrl = 'https://cnb.cool/dev-null-sec/palpagos-atlas/-/git/raw/update-feed/latest/update-manifest.json'
    $defaultGhFeedUrl = 'https://raw.githubusercontent.com/dev-null-sec/palpagos-atlas/update-feed/latest/update-manifest.json'
    $cnbFeedManifestUrl = if ($manifest.PSObject.Properties['cnbUpdateManifestUrl'] -and $manifest.cnbUpdateManifestUrl) { [string]$manifest.cnbUpdateManifestUrl } else { $defaultCnbFeedUrl }
    $ghFeedManifestUrl = if ($manifest.PSObject.Properties['githubUpdateManifestUrl'] -and $manifest.githubUpdateManifestUrl) { [string]$manifest.githubUpdateManifestUrl } else { $defaultGhFeedUrl }
    if ($canTryIncremental) {
        Write-UpdateProgress -Stage 'checking' -Percent 12 -Running $true -Message '正在比对本地与远端增量清单…' -Source $manifestSourceName -TargetVersion $remoteVer
        if (-not [string]::IsNullOrWhiteSpace($LocalFeedDir)) {
            $localUmPath = Join-Path $LocalFeedDir 'update-manifest.json'
            if (Test-Path -LiteralPath $localUmPath) {
                $remotePatchManifest = Get-Content -LiteralPath $localUmPath -Raw -Encoding UTF8 | ConvertFrom-Json
            }
        } else {
            $umUrls = @()
            if ($cnbFeedManifestUrl) { $umUrls += @{ Name = 'CNB 增量通道'; Url = $cnbFeedManifestUrl } }
            if ($ghFeedManifestUrl) { $umUrls += @{ Name = 'GitHub 增量通道'; Url = $ghFeedManifestUrl } }
            foreach ($u in $umUrls) {
                try {
                    $umRaw = Invoke-HttpGetText -Url $u.Url -TimeoutMs 10000
                    $umObj = $umRaw | ConvertFrom-Json
                    if ($umObj -and $umObj.schemaVersion -eq 1 -and $umObj.packs -and $umObj.files -and $umObj.engineSourceHash) {
                        if ([string]$umObj.version -eq $remoteVer) {
                            $remotePatchManifest = $umObj
                            break
                        }
                    }
                } catch {
                    Write-UiLog "  - 未从 $($u.Name) 获取到增量清单，尝试下一线路..." 'DarkYellow'
                }
            }
        }
    }

    $didIncremental = $false
    $packLabelMap = @{
        core  = '核心界面与数据补丁'
        wasm  = '解析引擎 WASM 补丁'
        media = '图标与地图资源包'
        exe   = '本地主程序更新包'
    }

    if ($canTryIncremental -and $remotePatchManifest) {
        $neededPacks = New-Object System.Collections.Generic.List[string]
        $remoteMinCli = if ($remotePatchManifest.minCliVersion) { [string]$remotePatchManifest.minCliVersion } else { '1.0.0' }
        $needExe = $Force -or ($localPatchManifest.engineSourceHash -ne $remotePatchManifest.engineSourceHash) -or ((Compare-SemVer $remoteMinCli $bridgeCheckVer) -gt 0) -or (-not (Test-Path -LiteralPath $exePath))

        foreach ($pk in @('core', 'wasm', 'media', 'exe')) {
            $rMeta = $remotePatchManifest.packs.$pk
            if (-not $rMeta) { continue }
            $lMeta = $localPatchManifest.packs.$pk
            $add = $false
            if ($pk -eq 'exe') {
                $add = $needExe
            } elseif ($pk -eq 'media') {
                $mediaSampleOk = (Test-Path -LiteralPath (Join-Path $webDir 'icons')) -and (Test-Path -LiteralPath (Join-Path $webDir 'data\game\world_map.webp'))
                $add = $Force -or (-not $lMeta) -or ($lMeta.contentHash -ne $rMeta.contentHash) -or (-not $mediaSampleOk)
            } else {
                $add = $Force -or (-not $lMeta) -or ($lMeta.contentHash -ne $rMeta.contentHash)
            }
            if ($add) { $neededPacks.Add($pk) }
        }

        $localCoreIntact = (Test-Path -LiteralPath (Join-Path $webDir 'index.html')) -and (Test-Path -LiteralPath $localVersionPath) -and (Test-Path -LiteralPath $exePath)
        if ($neededPacks.Count -eq 0 -and $localCoreIntact) {
            Save-LocalUpdateManifest -RemoteManifestObj $remotePatchManifest
            Write-UiLog "所有本地分包指纹已与 v$remoteVer 一致，无需下载任何文件。" 'Green'
            Write-UpdateProgress -Stage 'done' -Percent 100 -Running $false `
                -Message "已核对 v$remoteVer（所有文件均已最新，下载 0 KB），正在刷新页面…" `
                -Source $manifestSourceName -TargetVersion $remoteVer
            exit 0
        }

        [int64]$neededBytes = 0
        foreach ($pk in $neededPacks) { $neededBytes += [int64]$remotePatchManifest.packs.$pk.size }
        [int64]$fullZipBytes = if ($remotePatchManifest.fullZip -and $remotePatchManifest.fullZip.size) { [int64]$remotePatchManifest.fullZip.size } else { 0 }

        # 若本地核心文件残缺或所需分包合计体积达到完整包 85% 以上，直接走整包更稳妥
        $worthIncremental = ($neededPacks.Count -gt 0) -and (($fullZipBytes -le 0) -or ($neededBytes -lt [int64]($fullZipBytes * 0.85)))
        if ($worthIncremental) {
            $skippedBytes = if ($fullZipBytes -gt $neededBytes) { $fullZipBytes - $neededBytes } else { 0 }
            Write-UiLog ''
            Write-UiLog ("启用增量更新模式：需更新 [{0}]（共 {1}，跳过未变更 {2}）" -f ($neededPacks -join ', '), (Format-SizeLabel $neededBytes), (Format-SizeLabel $skippedBytes)) 'Cyan'

            $patchStageDir = Join-Path $tempBase 'patch-stage'
            New-Item -ItemType Directory -Force -Path $patchStageDir | Out-Null
            [int64]$downloadedTotal = 0
            $usedSource = ''
            $patchFailed = $false

            foreach ($pk in $neededPacks) {
                $rMeta = $remotePatchManifest.packs.$pk
                $pkZipPath = Join-Path $tempBase "patch-$pk.zip"
                $cands = Resolve-FileDownloadCandidates -LocalFeed $LocalFeedDir -FileName ([string]$rMeta.name) -CnbUrl ([string]$rMeta.cnbUrl) -GithubUrl ([string]$rMeta.githubUrl)
                $dl = Download-VerifiedPack -Candidates $cands -DestPath $pkZipPath -ExpectedSha256 ([string]$rMeta.sha256) `
                    -Label $packLabelMap[$pk] -TargetVersion $remoteVer `
                    -BaseLoadedBytes $downloadedTotal -AggregateTotalBytes $neededBytes
                if (-not $dl.Ok) {
                    Write-UiLog "  - 分包 [$pk] 增量下载/校验失败（$($dl.Error)），自动回退完整便携包..." 'Yellow'
                    $patchFailed = $true
                    break
                }
                $usedSource = $dl.Source
                $downloadedTotal += [int64]$dl.LoadedBytes
                try {
                    Test-ZipEntriesSafe -ZipFilePath $pkZipPath -DestDir $patchStageDir
                    Expand-Archive -LiteralPath $pkZipPath -DestinationPath $patchStageDir -Force
                } catch {
                    Write-UiLog "  - 分包 [$pk] 解压校验失败（$($_.Exception.Message)），自动回退完整便携包..." 'Yellow'
                    $patchFailed = $true
                    break
                }
            }

            if (-not $patchFailed) {
                Write-UpdateProgress -Stage 'verifying' -Percent 79 -Running $true `
                    -Message '正在逐文件校验增量补丁 SHA-256 完整性…' `
                    -Source $usedSource -TargetVersion $remoteVer `
                    -LoadedBytes $downloadedTotal -TotalBytes $neededBytes

                # 校验所有被更新分包中每一个解包文件的 SHA-256（缺哈希直接拒绝）
                foreach ($fEntry in $remotePatchManifest.files) {
                    if ($neededPacks -notcontains [string]$fEntry.pack) { continue }
                    $relP = [string]$fEntry.path
                    if (-not (Test-SafeRelativePath $relP)) {
                        Write-UiLog "  - 检测到异常路径 $relP，回退完整便携包..." 'Yellow'
                        $patchFailed = $true
                        break
                    }
                    $expectedEntrySha = [string]$fEntry.sha256
                    if ($expectedEntrySha -notmatch '^[0-9a-fA-F]{64}$') {
                        Write-UiLog "  - 分包文件 $relP 缺少合法 SHA-256，回退完整便携包..." 'Yellow'
                        $patchFailed = $true
                        break
                    }
                    $stagedFile = Join-Path $patchStageDir ($relP.Replace('/', '\'))
                    if (-not (Test-Path -LiteralPath $stagedFile)) {
                        Write-UiLog "  - 分包缺少文件 $relP，回退完整便携包..." 'Yellow'
                        $patchFailed = $true
                        break
                    }
                    $actualFileHash = Get-Sha256HexFile $stagedFile
                    if ($actualFileHash -ne $expectedEntrySha.ToLowerInvariant()) {
                        Write-UiLog "  - 文件校验不匹配 $relP，回退完整便携包..." 'Yellow'
                        $patchFailed = $true
                        break
                    }
                }
            }

            if (-not $patchFailed) {
                $willRestartExe = ($neededPacks -contains 'exe')
                if ($willRestartExe) {
                    Write-UpdateProgress -Stage 'restarting' -Percent 92 -Running $true `
                        -Message '正在替换主程序与增量文件并热重启服务…' `
                        -Source $usedSource -TargetVersion $remoteVer `
                        -LoadedBytes $downloadedTotal -TotalBytes $neededBytes
                    if ($HotRestart) { Start-Sleep -Milliseconds 600 }
                } else {
                    Write-UpdateProgress -Stage 'applying' -Percent 89 -Running $true `
                        -Message '正在应用增量补丁（无需重启主程序）…' `
                        -Source $usedSource -TargetVersion $remoteVer `
                        -LoadedBytes $downloadedTotal -TotalBytes $neededBytes
                }

                # 备份即将覆盖或删除的文件以支持原子回滚（停服、替换、热重启健康检查均纳入同一事务）
                $backupDir = Join-Path $tempBase 'rollback-backup'
                New-Item -ItemType Directory -Force -Path $backupDir | Out-Null
                $backedUpPaths = New-Object System.Collections.Generic.List[string]
                $createdPaths = New-Object System.Collections.Generic.List[string]
                $createdDirs = New-Object System.Collections.Generic.List[string]

                # 收集待删除的陈旧文件（对全量新清单比对，防止文件跨分包迁移时被误删）
                $newPackPathsSet = New-Object 'System.Collections.Generic.HashSet[string]' ([System.StringComparer]::OrdinalIgnoreCase)
                foreach ($fe in $remotePatchManifest.files) {
                    [void]$newPackPathsSet.Add([string]$fe.path)
                }
                $staleRelPaths = New-Object System.Collections.Generic.List[string]
                foreach ($oldFe in $localPatchManifest.files) {
                    $oldPack = [string]$oldFe.pack
                    $oldRel = [string]$oldFe.path
                    if (($neededPacks -contains $oldPack) -and (Test-SafeRelativePath $oldRel) -and (-not $newPackPathsSet.Contains($oldRel))) {
                        $staleRelPaths.Add($oldRel)
                    }
                }

                $spawnedNewPid = 0
                try {
                    if ($willRestartExe) {
                        Stop-RunningBridgeProcesses -PrimaryPid $WaitPid -TargetExePath $exePath
                    }

                    foreach ($fEntry in $remotePatchManifest.files) {
                        if ($neededPacks -notcontains [string]$fEntry.pack) { continue }
                        $relP = [string]$fEntry.path
                        $srcFile = Join-Path $patchStageDir ($relP.Replace('/', '\'))
                        $dstFile = Join-Path $rootDir ($relP.Replace('/', '\'))
                        $dstParent = Split-Path -Parent $dstFile
                        if (-not (Test-Path -LiteralPath $dstParent)) {
                            $probeDir = $dstParent
                            $missingChain = New-Object System.Collections.Generic.List[string]
                            while ($probeDir -and -not (Test-Path -LiteralPath $probeDir)) {
                                $missingChain.Add($probeDir)
                                $probeDir = Split-Path -Parent $probeDir
                            }
                            New-Item -ItemType Directory -Force -Path $dstParent | Out-Null
                            foreach ($md in $missingChain) { $createdDirs.Add($md) }
                        }
                        if (Test-Path -LiteralPath $dstFile) {
                            $bakFile = Join-Path $backupDir ($relP.Replace('/', '\'))
                            New-Item -ItemType Directory -Force -Path (Split-Path -Parent $bakFile) | Out-Null
                            Copy-Item -LiteralPath $dstFile -Destination $bakFile -Force
                            $backedUpPaths.Add($relP)
                        } else {
                            $createdPaths.Add($relP)
                        }
                        $copied = $false
                        $lastCopyErr = $null
                        for ($retry = 0; $retry -lt 6; $retry++) {
                            try {
                                Copy-Item -LiteralPath $srcFile -Destination $dstFile -Force
                                $copied = $true
                                break
                            } catch {
                                $lastCopyErr = $_
                                Start-Sleep -Milliseconds 300
                            }
                        }
                        if (-not $copied) { throw $lastCopyErr }
                    }

                    foreach ($staleRel in $staleRelPaths) {
                        $staleDst = Join-Path $rootDir ($staleRel.Replace('/', '\'))
                        if (Test-Path -LiteralPath $staleDst) {
                            $bakFile = Join-Path $backupDir ($staleRel.Replace('/', '\'))
                            New-Item -ItemType Directory -Force -Path (Split-Path -Parent $bakFile) | Out-Null
                            Copy-Item -LiteralPath $staleDst -Destination $bakFile -Force
                            $backedUpPaths.Add($staleRel)
                            Remove-Item -LiteralPath $staleDst -Force -ErrorAction SilentlyContinue
                        }
                    }

                    if (Test-Path -LiteralPath $localManifestPath) {
                        $bakMan = Join-Path $backupDir 'web\update-manifest.json'
                        New-Item -ItemType Directory -Force -Path (Split-Path -Parent $bakMan) | Out-Null
                        Copy-Item -LiteralPath $localManifestPath -Destination $bakMan -Force
                        $backedUpPaths.Add('web/update-manifest.json')
                    }
                    Save-LocalUpdateManifest -RemoteManifestObj $remotePatchManifest

                    if ($willRestartExe -and $HotRestart) {
                        $spawnedNewPid = Start-BridgeExecutable -ExeFullPath $exePath -WorkDir $rootDir -SilentHotRestart $true -ListenPort $Port -TargetSaveDir $SaveDir
                        $ready = Wait-ForBridgeHealth -ListenPort $Port -MaxWaitSec 10
                        if (-not $ready) {
                            Stop-RunningBridgeProcesses -PrimaryPid $spawnedNewPid -TargetExePath $exePath
                            throw '新版主程序启动后 10 秒内未通过健康检测，已自动回滚至原版。'
                        }
                    }
                } catch {
                    $txErrMsg = Sanitize-ErrorText $_.Exception.Message
                    Write-UiLog '应用增量补丁或热重启失败，正在自动回滚至原文件...' 'Red'
                    if ($willRestartExe) {
                        Stop-RunningBridgeProcesses -PrimaryPid $spawnedNewPid -TargetExePath $exePath
                    }
                    $restoreOk = $true
                    foreach ($cp in $createdPaths) {
                        Remove-Item -LiteralPath (Join-Path $rootDir ($cp.Replace('/', '\'))) -Force -ErrorAction SilentlyContinue
                    }
                    foreach ($bp in $backedUpPaths) {
                        $bakSrc = Join-Path $backupDir ($bp.Replace('/', '\'))
                        $bakDst = Join-Path $rootDir ($bp.Replace('/', '\'))
                        if (Test-Path -LiteralPath $bakSrc) {
                            try {
                                New-Item -ItemType Directory -Force -Path (Split-Path -Parent $bakDst) | Out-Null
                                $restoredOne = $false
                                for ($rTry = 0; $rTry -lt 4; $rTry++) {
                                    try {
                                        Copy-Item -LiteralPath $bakSrc -Destination $bakDst -Force
                                        $restoredOne = $true
                                        break
                                    } catch {
                                        Start-Sleep -Milliseconds 250
                                    }
                                }
                                if (-not $restoredOne) { $restoreOk = $false }
                            } catch {
                                $restoreOk = $false
                            }
                        }
                    }
                    # 仅删除本次新建的空目录（自深向浅）
                    $createdDirsSorted = $createdDirs | Sort-Object Length -Descending | Select-Object -Unique
                    foreach ($cd in $createdDirsSorted) {
                        if (Test-Path -LiteralPath $cd) {
                            $hasItems = @(Get-ChildItem -LiteralPath $cd -Force -ErrorAction SilentlyContinue).Count -gt 0
                            if (-not $hasItems) {
                                Remove-Item -LiteralPath $cd -Force -ErrorAction SilentlyContinue
                            }
                        }
                    }
                    # 先原子落盘 error 状态再重启旧进程，避免前端重连后误判更新成功
                    Write-UpdateProgress -Stage 'error' -Percent 0 -Running $false `
                        -Message "更新失败：$txErrMsg" -ErrorText $txErrMsg
                    $errorProgressWritten = $true
                    if ($willRestartExe -and $HotRestart -and $restoreOk -and (Test-Path -LiteralPath $exePath)) {
                        Start-BridgeExecutable -ExeFullPath $exePath -WorkDir $rootDir -SilentHotRestart $true -ListenPort $Port -TargetSaveDir $SaveDir
                    }
                    throw
                }

                $dlLabel = Format-SizeLabel $downloadedTotal
                $skipSuffix = if ($skippedBytes -gt 0) { "，跳过 $(Format-SizeLabel $skippedBytes) 未变更资源" } else { '' }
                $staleSuffix = if ($staleRelPaths.Count -gt 0) { "，已清理 $($staleRelPaths.Count) 个旧资源" } else { '' }

                if ($willRestartExe) {
                    Write-UiLog ''
                    Write-UiLog "增量更新成功！已升级至 v$remoteVer（下载 $dlLabel$skipSuffix$staleSuffix）。" 'Green'
                    if ($HotRestart) {
                        Write-UpdateProgress -Stage 'done' -Percent 100 -Running $false `
                            -Message "已增量更新至 v$remoteVer（下载 $dlLabel$skipSuffix）并完成热重启，正在刷新页面…" `
                            -Source $usedSource -TargetVersion $remoteVer `
                            -LoadedBytes $downloadedTotal -TotalBytes $downloadedTotal
                    } else {
                        Write-UpdateProgress -Stage 'done' -Percent 100 -Running $false `
                            -Message "已增量更新至 v$remoteVer（下载 $dlLabel$skipSuffix）。" `
                            -Source $usedSource -TargetVersion $remoteVer `
                            -LoadedBytes $downloadedTotal -TotalBytes $downloadedTotal
                        if (-not $NoLaunch -and (Test-Path -LiteralPath $exePath)) {
                            Start-BridgeExecutable -ExeFullPath $exePath -WorkDir $rootDir -SilentHotRestart $false -ListenPort $Port -TargetSaveDir $SaveDir
                        }
                    }
                } else {
                    Write-UiLog ''
                    Write-UiLog "增量更新成功！已升级至 v$remoteVer（仅下载 $dlLabel$skipSuffix$staleSuffix，主程序无需重启）。" 'Green'
                    Write-UpdateProgress -Stage 'done' -Percent 100 -Running $false `
                        -Message "已增量更新至 v$remoteVer（仅下载 $dlLabel$skipSuffix），正在刷新页面…" `
                        -Source $usedSource -TargetVersion $remoteVer `
                        -LoadedBytes $downloadedTotal -TotalBytes $downloadedTotal
                    if (-not $HotRestart -and -not $NoLaunch -and (Test-Path -LiteralPath $exePath)) {
                        Write-UiLog '正在为您启动新版工作台...' 'Cyan'
                        Start-BridgeExecutable -ExeFullPath $exePath -WorkDir $rootDir -SilentHotRestart $false -ListenPort $Port -TargetSaveDir $SaveDir
                    }
                }

                $didIncremental = $true
            }
        }
    }

    if (-not $didIncremental) {
        # 3. 回退全量便携包模式（首次从旧版升级、无本地增量清单、缺少 web/ 目录或分包校验失败时自动启用）
        if (-not $canTryIncremental) {
            Write-UiLog '未检测到本地增量清单，本次使用完整便携包升级（升级后将自动启用增量更新）。' 'Yellow'
        }
        $zipCandidates = @(Resolve-FileDownloadCandidates -LocalFeed $LocalFeedDir `
            -FileName "palpagos-atlas-v$remoteVer-windows-x64.zip" `
            -CnbUrl ([string]$manifest.cnbZipUrl) -GithubUrl ([string]$manifest.githubZipUrl))
        if ($zipCandidates.Count -eq 0) {
            throw '版本清单中未包含有效的安装包下载地址。'
        }

        New-Item -ItemType Directory -Force -Path $extractDir | Out-Null

        # 先解析远端期望 SHA-256，以便在下载循环内部即刻验签并在损坏/截断时自动切换备用镜像
        $expectedFullHash = ''
        if ($remotePatchManifest -and $remotePatchManifest.fullZip -and $remotePatchManifest.fullZip.sha256) {
            $candManifestHash = ([string]$remotePatchManifest.fullZip.sha256).Trim().ToLowerInvariant()
            if ($candManifestHash -match '^[0-9a-f]{64}$') {
                $expectedFullHash = $candManifestHash
            }
        }
        if (-not $expectedFullHash -and -not [string]::IsNullOrWhiteSpace($LocalFeedDir)) {
            $localUmFallback = Join-Path $LocalFeedDir 'update-manifest.json'
            if (Test-Path -LiteralPath $localUmFallback) {
                try {
                    $umTmp = Get-Content -LiteralPath $localUmFallback -Raw -Encoding UTF8 | ConvertFrom-Json
                    if ($umTmp -and $umTmp.fullZip -and $umTmp.fullZip.sha256) {
                        $candLocalUmHash = ([string]$umTmp.fullZip.sha256).Trim().ToLowerInvariant()
                        if ($candLocalUmHash -match '^[0-9a-f]{64}$') {
                            $expectedFullHash = $candLocalUmHash
                        }
                    }
                } catch {}
            }
        }
        if (-not $expectedFullHash -and [string]::IsNullOrWhiteSpace($LocalFeedDir)) {
            $remoteTag = if ($manifest -and $manifest.PSObject.Properties['tag'] -and -not [string]::IsNullOrWhiteSpace([string]$manifest.tag)) {
                [string]$manifest.tag
            } else {
                "v$remoteVer"
            }
            $shaFileName = "palpagos-atlas-$remoteTag-windows-x64.zip.sha256"
            $shaCandidates = @()
            $cnbFeedDir = Get-UrlDirectory $cnbFeedManifestUrl
            $ghFeedDir = Get-UrlDirectory $ghFeedManifestUrl
            if ($cnbFeedDir) { $shaCandidates += "$cnbFeedDir/$shaFileName" }
            if ($ghFeedDir) { $shaCandidates += "$ghFeedDir/$shaFileName" }
            foreach ($shaUrl in $shaCandidates) {
                try {
                    $shaText = Invoke-HttpGetText -Url $shaUrl -TimeoutMs 8000
                    $candHash = (($shaText.Trim() -split '\s+')[0]).ToLowerInvariant()
                    if ($candHash -match '^[0-9a-f]{64}$') {
                        $expectedFullHash = $candHash
                        break
                    }
                } catch {}
            }
        }

        $downloadedFrom = ''
        $downloadedUrl = ''
        $downloadedLocalPath = ''
        [int64]$downloadedFullBytes = 0
        $lastDownloadErr = ''
        foreach ($cand in $zipCandidates) {
            Write-UiLog ''
            Write-UiLog "正在从 [$($cand.Name)] 下载完整整合包..." 'Cyan'
            if ($cand.Url) { Write-UiLog "  $($cand.Url)" 'DarkGray' }
            try {
                if (-not [string]::IsNullOrWhiteSpace($cand.LocalPath)) {
                    if (-not (Test-Path -LiteralPath $cand.LocalPath)) { throw "找不到本地完整包：$($cand.LocalPath)" }
                    Copy-Item -LiteralPath $cand.LocalPath -Destination $zipPath -Force
                    $downloadedFullBytes = [int64](Get-Item -LiteralPath $zipPath).Length
                    if ($downloadedFullBytes -le 0) { throw '本地完整包体积为 0' }
                    if (-not $expectedFullHash) {
                        $localShaPath = "$($cand.LocalPath).sha256"
                        if (Test-Path -LiteralPath $localShaPath) {
                            $shaRaw = (Get-Content -LiteralPath $localShaPath -Raw -Encoding UTF8).Trim()
                            $candHash = (($shaRaw -split '\s+')[0]).ToLowerInvariant()
                            if ($candHash -match '^[0-9a-f]{64}$') { $expectedFullHash = $candHash }
                        }
                    }
                } else {
                    $downloadedFullBytes = [int64](Invoke-DownloadFileStream -Url $cand.Url -DestPath $zipPath -SourceName $cand.Name -TargetVersion $remoteVer -Label '完整便携包' -TimeoutMs 240000)
                    if (-not ((Test-Path -LiteralPath $zipPath) -and ((Get-Item -LiteralPath $zipPath).Length -gt 102400))) {
                        throw '下载的安装包体积异常'
                    }
                    if (-not $expectedFullHash) {
                        try {
                            $shaText = Invoke-HttpGetText -Url "$($cand.Url).sha256" -TimeoutMs 8000
                            $candHash = (($shaText.Trim() -split '\s+')[0]).ToLowerInvariant()
                            if ($candHash -match '^[0-9a-f]{64}$') { $expectedFullHash = $candHash }
                        } catch {}
                    }
                }

                Write-UpdateProgress -Stage 'verifying' -Percent 78 -Running $true `
                    -Message '正在校验安装包 SHA-256 完整性…' `
                    -Source $cand.Name -TargetVersion $remoteVer
                $actualHash = Get-Sha256HexFile $zipPath
                if ($expectedFullHash -match '^[0-9a-f]{64}$') {
                    if ($expectedFullHash -ne $actualHash) {
                        throw "SHA-256 校验失败（期望 $($expectedFullHash.Substring(0, 12))...，实际 $($actualHash.Substring(0, 12))...）"
                    }
                    Write-UiLog "下载并校验通过（来源：$($cand.Name)，SHA-256：$($actualHash.Substring(0, 16))...）" 'Green'
                } elseif ($AllowUnverified) {
                    Write-UiLog '警告：未获取到远端 SHA-256 校验值，已按显式 -AllowUnverified 参数继续安装。' 'Yellow'
                } else {
                    throw '未获取到完整安装包的 SHA-256 校验值，已中止更新以防文件被篡改或截断（如确需从无校验旧版包升级，请手动附带 -AllowUnverified 参数运行）。'
                }

                $downloadedFrom = $cand.Name
                $downloadedUrl = $cand.Url
                $downloadedLocalPath = $cand.LocalPath
                break
            } catch {
                $lastDownloadErr = $_.Exception.Message
                Write-UiLog "  - $($cand.Name) 下载或校验失败：$lastDownloadErr" 'Yellow'
                if (Test-Path -LiteralPath $zipPath) { Remove-Item -LiteralPath $zipPath -Force -ErrorAction SilentlyContinue }
            }
        }

        if (-not $downloadedFrom) {
            throw "所有下载线路均失败（$lastDownloadErr），未改动本地任何文件。"
        }

        Write-UpdateProgress -Stage 'extracting' -Percent 85 -Running $true `
            -Message '正在解压并校验新版文件…' `
            -Source $downloadedFrom -TargetVersion $remoteVer
        Write-UiLog '正在解压更新包...' 'Cyan'
        Test-ZipEntriesSafe -ZipFilePath $zipPath -DestDir $extractDir
        Expand-Archive -LiteralPath $zipPath -DestinationPath $extractDir -Force

        $newExe = Join-Path $extractDir 'palpagos-atlas.exe'
        $newWeb = Join-Path $extractDir 'web'
        if (-not (Test-Path -LiteralPath $newExe)) {
            throw '更新包结构异常（缺少 palpagos-atlas.exe），已中止更新。'
        }
        if (-not (Test-Path -LiteralPath (Join-Path $newWeb 'index.html'))) {
            throw '更新包结构异常（缺少 web/index.html），已中止更新以防新旧前后端混装。'
        }

        Write-UpdateProgress -Stage 'restarting' -Percent 93 -Running $true `
            -Message '正在替换新版程序并热重启本机服务…' `
            -Source $downloadedFrom -TargetVersion $remoteVer
        if ($HotRestart) {
            Start-Sleep -Milliseconds 600
        }

        $exeBackup = "$exePath.bak"
        $webBackup = "$webDir.bak"
        $scriptBackupDir = Join-Path $tempBase 'rollback-scripts'
        $origBatPath = Join-Path $rootDir '一键更新工作台.bat'
        $origSelfScriptPath = Join-Path $rootDir 'scripts\update-workbench.ps1'
        $batBackup = Join-Path $scriptBackupDir '一键更新工作台.bat'
        $selfScriptBackup = Join-Path $scriptBackupDir 'update-workbench.ps1'

        try {
            Write-UiLog ''
            Write-UiLog '正在关闭旧版 palpagos-atlas.exe 以完成文件替换...' 'Yellow'
            Stop-RunningBridgeProcesses -PrimaryPid $WaitPid -TargetExePath $exePath

            if (Test-Path -LiteralPath $exeBackup) { Remove-Item -LiteralPath $exeBackup -Force -ErrorAction SilentlyContinue }
            if (Test-Path -LiteralPath $webBackup) { Remove-Item -LiteralPath $webBackup -Recurse -Force -ErrorAction SilentlyContinue }
            if (Test-Path -LiteralPath $scriptBackupDir) { Remove-Item -LiteralPath $scriptBackupDir -Recurse -Force -ErrorAction SilentlyContinue }
            New-Item -ItemType Directory -Force -Path $scriptBackupDir | Out-Null

            # 必须在 Move-Item 移走 $webDir 之前判定是否为单 EXE 精简安装，否则缺少 scripts/ 的便携版会误删 web/
            $isStandaloneExeInstall = (-not (Test-Path -LiteralPath $webDir)) -and (-not (Test-Path -LiteralPath (Join-Path $rootDir 'scripts')))

            if (Test-Path -LiteralPath $exePath) {
                Copy-Item -LiteralPath $exePath -Destination $exeBackup -Force
            }
            if (Test-Path -LiteralPath $webDir) {
                Move-Item -LiteralPath $webDir -Destination $webBackup -Force
            }
            if (Test-Path -LiteralPath $origBatPath) {
                Copy-Item -LiteralPath $origBatPath -Destination $batBackup -Force
            }
            if (Test-Path -LiteralPath $origSelfScriptPath) {
                Copy-Item -LiteralPath $origSelfScriptPath -Destination $selfScriptBackup -Force
            }

            $spawnedFullPid = 0

            $copiedExe = $false
            $lastCopyErr = $null
            for ($retry = 0; $retry -lt 6; $retry++) {
                try {
                    Copy-Item -LiteralPath $newExe -Destination $exePath -Force
                    $copiedExe = $true
                    break
                } catch {
                    $lastCopyErr = $_
                    Start-Sleep -Milliseconds 350
                }
            }
            if (-not $copiedExe) { throw $lastCopyErr }

            if (-not $isStandaloneExeInstall) {
                Copy-Item -LiteralPath $newWeb -Destination $webDir -Recurse -Force

                $newBat = Join-Path $extractDir '一键更新工作台.bat'
                if (Test-Path -LiteralPath $newBat) {
                    Copy-Item -LiteralPath $newBat -Destination (Join-Path $rootDir '一键更新工作台.bat') -Force
                }
                $newReadme = Join-Path $extractDir 'README.md'
                if (Test-Path -LiteralPath $newReadme) {
                    Copy-Item -LiteralPath $newReadme -Destination (Join-Path $rootDir 'README.md') -Force
                }
                $newLicense = Join-Path $extractDir 'LICENSE'
                if (Test-Path -LiteralPath $newLicense) {
                    Copy-Item -LiteralPath $newLicense -Destination (Join-Path $rootDir 'LICENSE') -Force
                }
                $newSelfScript = Join-Path $extractDir 'scripts\update-workbench.ps1'
                if (Test-Path -LiteralPath $newSelfScript) {
                    New-Item -ItemType Directory -Force -Path (Join-Path $rootDir 'scripts') | Out-Null
                    Copy-Item -LiteralPath $newSelfScript -Destination (Join-Path $rootDir 'scripts\update-workbench.ps1') -Force
                }
            }

            if ($HotRestart) {
                $spawnedFullPid = Start-BridgeExecutable -ExeFullPath $exePath -WorkDir $rootDir -SilentHotRestart $true -ListenPort $Port -TargetSaveDir $SaveDir
                $ready = Wait-ForBridgeHealth -ListenPort $Port -MaxWaitSec 10
                if (-not $ready) {
                    Stop-RunningBridgeProcesses -PrimaryPid $spawnedFullPid -TargetExePath $exePath
                    throw '新版程序热重启后 10 秒内未通过健康检测，已自动回滚至原版。'
                }
            }

            # 仅在替换与热重启健康检测全部通过后再清理备份
            if (Test-Path -LiteralPath $exeBackup) { Remove-Item -LiteralPath $exeBackup -Force -ErrorAction SilentlyContinue }
            if (Test-Path -LiteralPath $webBackup) { Remove-Item -LiteralPath $webBackup -Recurse -Force -ErrorAction SilentlyContinue }
        } catch {
            $txErrMsg = Sanitize-ErrorText $_.Exception.Message
            Write-UiLog '覆盖替换或热重启过程中出现异常，正在回滚至原版程序...' 'Red'
            Stop-RunningBridgeProcesses -PrimaryPid $spawnedFullPid -TargetExePath $exePath
            $restoreOk = $true
            if (Test-Path -LiteralPath $exeBackup) {
                $restoredExe = $false
                for ($rTry = 0; $rTry -lt 4; $rTry++) {
                    try {
                        Copy-Item -LiteralPath $exeBackup -Destination $exePath -Force
                        $restoredExe = $true
                        break
                    } catch {
                        Start-Sleep -Milliseconds 300
                    }
                }
                if (-not $restoredExe) { $restoreOk = $false }
            }
            if (Test-Path -LiteralPath $webBackup) {
                try {
                    if (Test-Path -LiteralPath $webDir) { Remove-Item -LiteralPath $webDir -Recurse -Force }
                    Move-Item -LiteralPath $webBackup -Destination $webDir -Force
                } catch {
                    $restoreOk = $false
                }
            }
            if (Test-Path -LiteralPath $batBackup) {
                try {
                    Copy-Item -LiteralPath $batBackup -Destination $origBatPath -Force
                } catch {}
            }
            if (Test-Path -LiteralPath $selfScriptBackup) {
                try {
                    New-Item -ItemType Directory -Force -Path (Join-Path $rootDir 'scripts') | Out-Null
                    Copy-Item -LiteralPath $selfScriptBackup -Destination $origSelfScriptPath -Force
                } catch {}
            }
            if ($restoreOk -and (Test-Path -LiteralPath $exeBackup)) {
                Remove-Item -LiteralPath $exeBackup -Force -ErrorAction SilentlyContinue
            }
            # 先写 error 进度再拉起旧进程，防止前端重连后误判升级成功
            Write-UpdateProgress -Stage 'error' -Percent 0 -Running $false `
                -Message "更新失败：$txErrMsg" -ErrorText $txErrMsg
            $errorProgressWritten = $true
            if ($HotRestart -and $restoreOk -and (Test-Path -LiteralPath $exePath)) {
                Start-BridgeExecutable -ExeFullPath $exePath -WorkDir $rootDir -SilentHotRestart $true -ListenPort $Port -TargetSaveDir $SaveDir
            }
            throw
        }

        Write-UiLog ''
        Write-UiLog "更新成功！《帕洛斯图志》已升级至 v$remoteVer（完整便携包，后续将自动启用增量更新）。" 'Green'

        if ($HotRestart) {
            Write-UpdateProgress -Stage 'done' -Percent 100 -Running $false `
                -Message "已更新至 v$remoteVer 并完成热重启，正在刷新页面…" `
                -Source $downloadedFrom -TargetVersion $remoteVer
        } else {
            Write-UpdateProgress -Stage 'done' -Percent 100 -Running $false `
                -Message "已更新至 v$remoteVer（完整便携包，后续将自动启用增量更新）。" `
                -Source $downloadedFrom -TargetVersion $remoteVer `
                -LoadedBytes $downloadedFullBytes -TotalBytes $downloadedFullBytes
            if (-not $NoLaunch -and (Test-Path -LiteralPath $exePath)) {
                Write-UiLog '正在为您启动新版 palpagos-atlas.exe...' 'Cyan'
                Start-BridgeExecutable -ExeFullPath $exePath -WorkDir $rootDir -SilentHotRestart $false -ListenPort $Port -TargetSaveDir $SaveDir
            }
        }
    }
} catch {
    $errMsg = Sanitize-ErrorText $_.Exception.Message
    Write-UiLog ''
    Write-UiLog "更新失败：$errMsg" 'Red'
    if (-not $errorProgressWritten) {
        Write-UpdateProgress -Stage 'error' -Percent 0 -Running $false `
            -Message "更新失败：$errMsg" -ErrorText $errMsg
    }
    exit 1
} finally {
    if (Test-Path -LiteralPath $tempBase) {
        Remove-Item -LiteralPath $tempBase -Recurse -Force -ErrorAction SilentlyContinue
    }
    if ($HotRestart -and $selfScriptPath) {
        $tempPrefix = [System.IO.Path]::GetTempPath().TrimEnd('\') + '\'
        if ($selfScriptPath.StartsWith($tempPrefix, [System.StringComparison]::OrdinalIgnoreCase) -and
            ([System.IO.Path]::GetFileName($selfScriptPath) -like 'palpagos-atlas-updater-*.ps1')) {
            Remove-Item -LiteralPath $selfScriptPath -Force -ErrorAction SilentlyContinue
        }
    }
}
