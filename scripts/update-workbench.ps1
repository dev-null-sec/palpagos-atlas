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
    [string]$SaveDir = '',
    [string]$LocalFeedDir = ''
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
    $rootDir = $InstallDir.Trim().TrimEnd('\', '/')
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
    $payload = [ordered]@{
        stage         = $Stage
        percent       = [Math]::Max(0, [Math]::Min(100, $Percent))
        running       = $Running
        message       = $Message
        source        = if ($Source) { $Source } else { $null }
        targetVersion = if ($TargetVersion) { $TargetVersion } else { $null }
        loadedBytes   = $LoadedBytes
        totalBytes    = $TotalBytes
        error         = if ($ErrorText) { $ErrorText } else { $null }
        updatedAtMs   = [int64][DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
    }
    $json = ($payload | ConvertTo-Json -Compress -Depth 4)
    $tmpPath = "$ProgressFile.tmp.$PID"
    for ($attempt = 0; $attempt -lt 4; $attempt++) {
        try {
            [System.IO.File]::WriteAllText($tmpPath, $json, $utf8NoBom)
            [System.IO.File]::Copy($tmpPath, $ProgressFile, $true)
            Remove-Item -LiteralPath $tmpPath -Force -ErrorAction SilentlyContinue
            return
        } catch {
            Start-Sleep -Milliseconds 30
        }
    }
}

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
    if (-not [string]::IsNullOrWhiteSpace($proxyUrl)) {
        $Request.Proxy = New-Object System.Net.WebProxy($proxyUrl)
    } else {
        $Request.Proxy = [System.Net.WebRequest]::DefaultWebProxy
    }
    if ($Request.Proxy) {
        $Request.Proxy.Credentials = [System.Net.CredentialCache]::DefaultNetworkCredentials
    }
}

function Invoke-HttpGetText {
    param(
        [string]$Url,
        [int]$TimeoutMs = 10000,
        [switch]$NoProxy
    )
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
    if ($RelPath.Contains('..') -or $RelPath.Contains(':') -or $RelPath.StartsWith('/') -or $RelPath.StartsWith('\')) {
        return $false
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
            if (-not [string]::IsNullOrWhiteSpace($ExpectedSha256)) {
                $actual = Get-Sha256HexFile $DestPath
                if ($actual -ne $ExpectedSha256.ToLowerInvariant()) {
                    throw "SHA-256 校验不匹配（期望 $($ExpectedSha256.Substring(0,12))，实际 $($actual.Substring(0,12))）"
                }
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
    if (-not (Test-Path -LiteralPath $ExeFullPath)) { return }
    if ($SilentHotRestart) {
        $argLine = "serve --port $ListenPort --no-browser"
        if (-not [string]::IsNullOrWhiteSpace($TargetSaveDir) -and (Test-Path -LiteralPath $TargetSaveDir)) {
            $escapedSaveDir = $TargetSaveDir.TrimEnd('\') -replace '"', '\"'
            $argLine = "$argLine --dir `"$escapedSaveDir`""
        }
        Start-Process -FilePath $ExeFullPath -ArgumentList $argLine -WorkingDirectory $WorkDir -WindowStyle Hidden
    } else {
        Start-Process -FilePath $ExeFullPath -WorkingDirectory $WorkDir
    }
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
            # 若无权限读取 MainModule 且非精准 PID 场景，按进程名兜底关闭同工具进程
            if ($PrimaryPid -le 0) { $matched = $true }
        }
        if ($matched) {
            [void]$pidsToStop.Add($p.Id)
        }
    }

    foreach ($targetPid in $pidsToStop) {
        try {
            Stop-Process -Id $targetPid -Force -ErrorAction SilentlyContinue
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
            $body = Invoke-HttpGetText -Url $healthUrl -TimeoutMs 1500 -NoProxy
            if ($body -and $body.Contains('"ok":true')) {
                return $true
            }
        } catch {}
        Start-Sleep -Milliseconds 300
    }
    return $false
}

$tempBase = Join-Path ([System.IO.Path]::GetTempPath()) ("palpagos-atlas-update-" + [Guid]::NewGuid().ToString('N').Substring(0, 8))
$zipPath = Join-Path $tempBase 'update.zip'
$extractDir = Join-Path $tempBase 'extracted'

try {
    Write-UiLog ''
    Write-UiLog '============================================================' 'Cyan'
    Write-UiLog '   《帕洛斯图志》Palpagos Atlas · Windows 便携版在线更新' 'Cyan'
    Write-UiLog '============================================================' 'Cyan'
    Write-UiLog "工作目录：$rootDir" 'DarkGray'

    $localVer = Get-LocalVersion
    Write-UiLog "当前本地版本：v$localVer" 'Gray'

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
    Write-UiLog "远端最新版本：v$remoteVer（来源：$manifestSourceName · 发布日期：$($manifest.releasedAt)）" 'Green'
    if ($manifest.title) {
        Write-UiLog "更新主题：$($manifest.title)" 'White'
    }

    if (-not $Force -and (Compare-SemVer $remoteVer $localVer) -le 0) {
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
                        if ([string]$umObj.version -eq $remoteVer -or $Force) {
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
        $needExe = ($localPatchManifest.engineSourceHash -ne $remotePatchManifest.engineSourceHash) -or ((Compare-SemVer $remoteMinCli $localVer) -gt 0) -or (-not (Test-Path -LiteralPath $exePath))

        foreach ($pk in @('core', 'wasm', 'media', 'exe')) {
            $rMeta = $remotePatchManifest.packs.$pk
            if (-not $rMeta) { continue }
            $lMeta = $localPatchManifest.packs.$pk
            $add = $false
            if ($pk -eq 'exe') {
                $add = $needExe
            } elseif ($pk -eq 'media') {
                $mediaSampleOk = (Test-Path -LiteralPath (Join-Path $webDir 'icons')) -and (Test-Path -LiteralPath (Join-Path $webDir 'data\game\world_map.webp'))
                $add = (-not $lMeta) -or ($lMeta.contentHash -ne $rMeta.contentHash) -or (-not $mediaSampleOk)
            } else {
                $add = $Force -or (-not $lMeta) -or ($lMeta.contentHash -ne $rMeta.contentHash)
            }
            if ($add) { $neededPacks.Add($pk) }
        }

        if ($neededPacks.Count -eq 0) {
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

        # 若所需分包合计体积达到完整包 85% 以上，直接走整包更省请求
        $worthIncremental = ($fullZipBytes -le 0) -or ($neededBytes -lt [int64]($fullZipBytes * 0.85))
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
                    Expand-Archive -LiteralPath $pkZipPath -DestinationPath $patchStageDir -Force
                } catch {
                    Write-UiLog "  - 分包 [$pk] 解压失败（$($_.Exception.Message)），自动回退完整便携包..." 'Yellow'
                    $patchFailed = $true
                    break
                }
            }

            if (-not $patchFailed) {
                Write-UpdateProgress -Stage 'verifying' -Percent 79 -Running $true `
                    -Message '正在逐文件校验增量补丁 SHA-256 完整性…' `
                    -Source $usedSource -TargetVersion $remoteVer `
                    -LoadedBytes $downloadedTotal -TotalBytes $neededBytes

                # 校验所有被更新分包中每一个解包文件的 SHA-256
                foreach ($fEntry in $remotePatchManifest.files) {
                    if ($neededPacks -notcontains [string]$fEntry.pack) { continue }
                    $relP = [string]$fEntry.path
                    if (-not (Test-SafeRelativePath $relP)) {
                        Write-UiLog "  - 检测到异常路径 $relP，回退完整便携包..." 'Yellow'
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
                    if ($actualFileHash -ne ([string]$fEntry.sha256).ToLowerInvariant()) {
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
                    Stop-RunningBridgeProcesses -PrimaryPid $WaitPid -TargetExePath $exePath
                } else {
                    Write-UpdateProgress -Stage 'applying' -Percent 89 -Running $true `
                        -Message '正在应用增量补丁（无需重启主程序）…' `
                        -Source $usedSource -TargetVersion $remoteVer `
                        -LoadedBytes $downloadedTotal -TotalBytes $neededBytes
                }

                # 备份即将覆盖或删除的文件以支持原子回滚
                $backupDir = Join-Path $tempBase 'rollback-backup'
                New-Item -ItemType Directory -Force -Path $backupDir | Out-Null
                $backedUpPaths = New-Object System.Collections.Generic.List[string]
                $createdPaths = New-Object System.Collections.Generic.List[string]

                # 收集待删除的陈旧文件（仅限本次更新的分包内，旧清单有而新清单已移除）
                $newPackPathsSet = New-Object 'System.Collections.Generic.HashSet[string]' ([System.StringComparer]::OrdinalIgnoreCase)
                foreach ($fe in $remotePatchManifest.files) {
                    if ($neededPacks -contains [string]$fe.pack) { [void]$newPackPathsSet.Add([string]$fe.path) }
                }
                $staleRelPaths = New-Object System.Collections.Generic.List[string]
                foreach ($oldFe in $localPatchManifest.files) {
                    $oldPack = [string]$oldFe.pack
                    $oldRel = [string]$oldFe.path
                    if (($neededPacks -contains $oldPack) -and (Test-SafeRelativePath $oldRel) -and (-not $newPackPathsSet.Contains($oldRel))) {
                        $staleRelPaths.Add($oldRel)
                    }
                }

                try {
                    foreach ($fEntry in $remotePatchManifest.files) {
                        if ($neededPacks -notcontains [string]$fEntry.pack) { continue }
                        $relP = [string]$fEntry.path
                        $srcFile = Join-Path $patchStageDir ($relP.Replace('/', '\'))
                        $dstFile = Join-Path $rootDir ($relP.Replace('/', '\'))
                        $dstParent = Split-Path -Parent $dstFile
                        if (-not (Test-Path -LiteralPath $dstParent)) {
                            New-Item -ItemType Directory -Force -Path $dstParent | Out-Null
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
                } catch {
                    Write-UiLog '应用增量补丁失败，正在自动回滚至原文件...' 'Red'
                    foreach ($cp in $createdPaths) {
                        Remove-Item -LiteralPath (Join-Path $rootDir ($cp.Replace('/', '\'))) -Force -ErrorAction SilentlyContinue
                    }
                    foreach ($bp in $backedUpPaths) {
                        $bakSrc = Join-Path $backupDir ($bp.Replace('/', '\'))
                        $bakDst = Join-Path $rootDir ($bp.Replace('/', '\'))
                        if (Test-Path -LiteralPath $bakSrc) {
                            New-Item -ItemType Directory -Force -Path (Split-Path -Parent $bakDst) | Out-Null
                            Copy-Item -LiteralPath $bakSrc -Destination $bakDst -Force -ErrorAction SilentlyContinue
                        }
                    }
                    if ($willRestartExe -and $HotRestart -and (Test-Path -LiteralPath $exePath)) {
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
                        Start-BridgeExecutable -ExeFullPath $exePath -WorkDir $rootDir -SilentHotRestart $true -ListenPort $Port -TargetSaveDir $SaveDir
                        $ready = Wait-ForBridgeHealth -ListenPort $Port -MaxWaitSec 10
                        if (-not $ready) {
                            throw '新版文件已替换，但自动热重启后 10 秒内未探测到本机服务，请手动双击 palpagos-atlas.exe 启动。'
                        }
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
        $zipCandidates = Resolve-FileDownloadCandidates -LocalFeed $LocalFeedDir `
            -FileName "palpagos-atlas-v$remoteVer-windows-x64.zip" `
            -CnbUrl ([string]$manifest.cnbZipUrl) -GithubUrl ([string]$manifest.githubZipUrl)
        if ($zipCandidates.Count -eq 0) {
            throw '版本清单中未包含有效的安装包下载地址。'
        }

        New-Item -ItemType Directory -Force -Path $extractDir | Out-Null

        $downloadedFrom = ''
        $downloadedUrl = ''
        [int64]$downloadedFullBytes = 0
        $lastDownloadErr = ''
        foreach ($cand in $zipCandidates) {
            Write-UiLog ''
            Write-UiLog "正在从 [$($cand.Name)] 下载完整整合包..." 'Cyan'
            if ($cand.Url) { Write-UiLog "  $($cand.Url)" 'DarkGray' }
            try {
                if (-not [string]::IsNullOrWhiteSpace($cand.LocalPath)) {
                    Copy-Item -LiteralPath $cand.LocalPath -Destination $zipPath -Force
                    $downloadedFullBytes = [int64](Get-Item -LiteralPath $zipPath).Length
                } else {
                    $downloadedFullBytes = [int64](Invoke-DownloadFileStream -Url $cand.Url -DestPath $zipPath -SourceName $cand.Name -TargetVersion $remoteVer -Label '完整便携包' -TimeoutMs 240000)
                }
                if ((Test-Path -LiteralPath $zipPath) -and ((Get-Item -LiteralPath $zipPath).Length -gt 102400)) {
                    $downloadedFrom = $cand.Name
                    $downloadedUrl = $cand.Url
                    break
                }
                $lastDownloadErr = '下载的安装包体积异常'
            } catch {
                $lastDownloadErr = $_.Exception.Message
                Write-UiLog "  - $($cand.Name) 下载失败：$lastDownloadErr" 'Yellow'
                if (Test-Path -LiteralPath $zipPath) { Remove-Item -LiteralPath $zipPath -Force -ErrorAction SilentlyContinue }
            }
        }

        if (-not $downloadedFrom) {
            throw "所有下载线路均失败（$lastDownloadErr），未改动本地任何文件。"
        }

        # 若同源提供 .sha256 校验文件，执行 SHA-256 完整性核验
        Write-UpdateProgress -Stage 'verifying' -Percent 78 -Running $true `
            -Message '正在校验安装包 SHA-256 完整性…' `
            -Source $downloadedFrom -TargetVersion $remoteVer

        $actualHash = Get-Sha256HexFile $zipPath
        Write-UiLog "下载完成（来源：$downloadedFrom），本地 SHA-256：$($actualHash.Substring(0, 16))..." 'Green'
        $expectedFullHash = ''
        if ($remotePatchManifest -and $remotePatchManifest.fullZip -and $remotePatchManifest.fullZip.sha256) {
            $expectedFullHash = ([string]$remotePatchManifest.fullZip.sha256).Trim().ToLowerInvariant()
        }
        if (-not ($expectedFullHash -match '^[0-9a-f]{64}$')) {
            $shaFileName = "palpagos-atlas-v$remoteVer-windows-x64.zip.sha256"
            $shaCandidates = @()
            $cnbFeedDir = Get-UrlDirectory $cnbFeedManifestUrl
            $ghFeedDir = Get-UrlDirectory $ghFeedManifestUrl
            if ($cnbFeedDir) { $shaCandidates += "$cnbFeedDir/$shaFileName" }
            if ($ghFeedDir) { $shaCandidates += "$ghFeedDir/$shaFileName" }
            if ($downloadedUrl) { $shaCandidates += "$downloadedUrl.sha256" }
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
        if ($expectedFullHash -match '^[0-9a-f]{64}$') {
            if ($expectedFullHash -ne $actualHash) {
                throw "SHA-256 校验失败！期望 $expectedFullHash，实际 $actualHash。已中止覆盖以保护文件安全。"
            }
            Write-UiLog 'SHA-256 完整性核验通过！' 'Green'
        } else {
            Write-UiLog '（未获取到伴生 SHA-256 校验值，继续按 ZIP 完整解压校验）' 'DarkGray'
        }

        Write-UpdateProgress -Stage 'extracting' -Percent 85 -Running $true `
            -Message '正在解压并校验新版文件…' `
            -Source $downloadedFrom -TargetVersion $remoteVer
        Write-UiLog '正在解压更新包...' 'Cyan'
        Expand-Archive -LiteralPath $zipPath -DestinationPath $extractDir -Force

        $newExe = Join-Path $extractDir 'palpagos-atlas.exe'
        $newWeb = Join-Path $extractDir 'web'
        if (-not (Test-Path -LiteralPath $newExe)) {
            throw '更新包结构异常（缺少 palpagos-atlas.exe），已中止更新。'
        }

        Write-UpdateProgress -Stage 'restarting' -Percent 93 -Running $true `
            -Message '正在替换新版程序并热重启本机服务…' `
            -Source $downloadedFrom -TargetVersion $remoteVer
        if ($HotRestart) {
            Start-Sleep -Milliseconds 600
        }

        Write-UiLog ''
        Write-UiLog '正在关闭旧版 palpagos-atlas.exe 以完成文件替换...' 'Yellow'
        Stop-RunningBridgeProcesses -PrimaryPid $WaitPid -TargetExePath $exePath

        $exeBackup = "$exePath.bak"
        $webBackup = "$webDir.bak"
        if (Test-Path -LiteralPath $exeBackup) { Remove-Item -LiteralPath $exeBackup -Force -ErrorAction SilentlyContinue }
        if (Test-Path -LiteralPath $webBackup) { Remove-Item -LiteralPath $webBackup -Recurse -Force -ErrorAction SilentlyContinue }

        if (Test-Path -LiteralPath $exePath) {
            Copy-Item -LiteralPath $exePath -Destination $exeBackup -Force
        }
        if (Test-Path -LiteralPath $webDir) {
            Move-Item -LiteralPath $webDir -Destination $webBackup -Force
        }

        try {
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

            if (Test-Path -LiteralPath $newWeb) {
                Copy-Item -LiteralPath $newWeb -Destination $webDir -Recurse -Force
            } elseif (Test-Path -LiteralPath $webBackup) {
                Move-Item -LiteralPath $webBackup -Destination $webDir -Force
            }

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

            if (Test-Path -LiteralPath $exeBackup) { Remove-Item -LiteralPath $exeBackup -Force -ErrorAction SilentlyContinue }
            if (Test-Path -LiteralPath $webBackup) { Remove-Item -LiteralPath $webBackup -Recurse -Force -ErrorAction SilentlyContinue }
        } catch {
            Write-UiLog '覆盖替换过程中出现异常，正在回滚至原版程序...' 'Red'
            if (Test-Path -LiteralPath $exeBackup) {
                Copy-Item -LiteralPath $exeBackup -Destination $exePath -Force -ErrorAction SilentlyContinue
            }
            if (Test-Path -LiteralPath $webBackup) {
                if (Test-Path -LiteralPath $webDir) { Remove-Item -LiteralPath $webDir -Recurse -Force -ErrorAction SilentlyContinue }
                Move-Item -LiteralPath $webBackup -Destination $webDir -Force -ErrorAction SilentlyContinue
            }
            if ($HotRestart -and (Test-Path -LiteralPath $exePath)) {
                Start-BridgeExecutable -ExeFullPath $exePath -WorkDir $rootDir -SilentHotRestart $true -ListenPort $Port -TargetSaveDir $SaveDir
            }
            throw
        }

        Write-UiLog ''
        Write-UiLog "更新成功！《帕洛斯图志》已升级至 v$remoteVer（完整便携包，后续将自动启用增量更新）。" 'Green'

        if ($HotRestart) {
            Start-BridgeExecutable -ExeFullPath $exePath -WorkDir $rootDir -SilentHotRestart $true -ListenPort $Port -TargetSaveDir $SaveDir
            $ready = Wait-ForBridgeHealth -ListenPort $Port -MaxWaitSec 10
            if (-not $ready) {
                throw '新版文件已替换，但自动热重启后 10 秒内未探测到本机服务，请手动双击 palpagos-atlas.exe 启动。'
            }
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
    $errMsg = $_.Exception.Message
    Write-UiLog ''
    Write-UiLog "更新失败：$errMsg" 'Red'
    Write-UpdateProgress -Stage 'error' -Percent 0 -Running $false `
        -Message "更新失败：$errMsg" -ErrorText $errMsg
    exit 1
} finally {
    if (Test-Path -LiteralPath $tempBase) {
        Remove-Item -LiteralPath $tempBase -Recurse -Force -ErrorAction SilentlyContinue
    }
    if ($HotRestart -and $selfScriptPath) {
        $tempRoot = [System.IO.Path]::GetTempPath().TrimEnd('\')
        if ($selfScriptPath.StartsWith($tempRoot, [System.StringComparison]::OrdinalIgnoreCase) -and
            ([System.IO.Path]::GetFileName($selfScriptPath) -like 'palpagos-atlas-updater-*.ps1')) {
            Remove-Item -LiteralPath $selfScriptPath -Force -ErrorAction SilentlyContinue
        }
    }
}
