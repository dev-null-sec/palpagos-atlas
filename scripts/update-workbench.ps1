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
    [string]$SaveDir = ''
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
        $totalBytes = [int64]$resp.ContentLength
        $inStream = $resp.GetResponseStream()
        $outStream = [System.IO.File]::Open($DestPath, [System.IO.FileMode]::Create, [System.IO.FileAccess]::Write, [System.IO.FileShare]::None)

        $buffer = New-Object byte[] 65536
        [int64]$loaded = 0
        $sw = [System.Diagnostics.Stopwatch]::StartNew()
        $lastReportMs = -500

        Write-UpdateProgress -Stage 'downloading' -Percent 15 -Running $true `
            -Message "正在从 $SourceName 下载更新包…" `
            -Source $SourceName -TargetVersion $TargetVersion `
            -LoadedBytes 0 -TotalBytes ([Math]::Max(0, $totalBytes))

        while (($read = $inStream.Read($buffer, 0, $buffer.Length)) -gt 0) {
            $outStream.Write($buffer, 0, $read)
            $loaded += $read
            if ($sw.ElapsedMilliseconds - $lastReportMs -ge 150) {
                $lastReportMs = $sw.ElapsedMilliseconds
                $pct = if ($totalBytes -gt 0) {
                    15 + [int][Math]::Floor(($loaded / [double]$totalBytes) * 59.0)
                } else {
                    45
                }
                Write-UpdateProgress -Stage 'downloading' -Percent ([Math]::Min(74, $pct)) -Running $true `
                    -Message "正在从 $SourceName 下载更新包…" `
                    -Source $SourceName -TargetVersion $TargetVersion `
                    -LoadedBytes $loaded -TotalBytes ([Math]::Max(0, $totalBytes))
            }
        }
        $outStream.Flush()
        Write-UpdateProgress -Stage 'downloading' -Percent 75 -Running $true `
            -Message "已从 $SourceName 下载完成，准备校验文件…" `
            -Source $SourceName -TargetVersion $TargetVersion `
            -LoadedBytes $loaded -TotalBytes ([Math]::Max($loaded, $totalBytes))
    } finally {
        if ($outStream) { $outStream.Dispose() }
        if ($inStream) { $inStream.Dispose() }
        if ($resp) { $resp.Close() }
    }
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

    # 1. 检查远端版本清单（CNB 国内镜像优先 -> GitHub Pages -> GitHub Raw）
    $manifestSources = @(
        @{ Name = 'CNB 国内镜像'; Url = 'https://cnb.cool/dev-null-sec/palpagos-atlas/-/git/raw/main/public/version.json' },
        @{ Name = 'GitHub Pages'; Url = 'https://dev-null-sec.github.io/palpagos-atlas/version.json' },
        @{ Name = 'GitHub Raw'; Url = 'https://raw.githubusercontent.com/dev-null-sec/palpagos-atlas/main/public/version.json' }
    )

    $manifest = $null
    $manifestSourceName = ''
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

    # 2. 下载最新 Windows 整合包（CNB 优先，GitHub 自动回退）
    $zipCandidates = @()
    if ($manifest.cnbZipUrl) {
        $zipCandidates += @{ Name = 'CNB 国内高速通道'; Url = [string]$manifest.cnbZipUrl }
    }
    if ($manifest.githubZipUrl) {
        $zipCandidates += @{ Name = 'GitHub Releases'; Url = [string]$manifest.githubZipUrl }
    }
    if ($zipCandidates.Count -eq 0) {
        throw '版本清单中未包含有效的安装包下载地址。'
    }

    New-Item -ItemType Directory -Force -Path $extractDir | Out-Null

    $downloadedFrom = ''
    $downloadedUrl = ''
    $lastDownloadErr = ''
    foreach ($cand in $zipCandidates) {
        Write-UiLog ''
        Write-UiLog "正在从 [$($cand.Name)] 下载整合包..." 'Cyan'
        Write-UiLog "  $($cand.Url)" 'DarkGray'
        try {
            Invoke-DownloadFileStream -Url $cand.Url -DestPath $zipPath -SourceName $cand.Name -TargetVersion $remoteVer -TimeoutMs 240000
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

    # 3. 若同源提供 .sha256 校验文件，执行 SHA-256 完整性核验
    Write-UpdateProgress -Stage 'verifying' -Percent 78 -Running $true `
        -Message '正在校验安装包 SHA-256 完整性…' `
        -Source $downloadedFrom -TargetVersion $remoteVer

    $actualHash = (Get-FileHash -Algorithm SHA256 -LiteralPath $zipPath).Hash.ToLowerInvariant()
    Write-UiLog "下载完成（来源：$downloadedFrom），本地 SHA-256：$($actualHash.Substring(0, 16))..." 'Green'
    $shaUrl = "$downloadedUrl.sha256"
    try {
        $shaText = Invoke-HttpGetText -Url $shaUrl -TimeoutMs 10000
        $expectedHash = (($shaText.Trim() -split '\s+')[0]).ToLowerInvariant()
        if ($expectedHash -match '^[0-9a-f]{64}$') {
            if ($expectedHash -ne $actualHash) {
                throw "SHA-256 校验失败！期望 $expectedHash，实际 $actualHash。已中止覆盖以保护文件安全。"
            }
            Write-UiLog 'SHA-256 完整性核验通过！' 'Green'
        }
    } catch {
        if ($_.Exception.Message -like '*SHA-256 校验失败*') {
            throw
        }
        Write-UiLog '（未找到 .sha256 伴生校验文件，继续按 ZIP 完整解压校验）' 'DarkGray'
    }

    # 4. 解压并校验新包内容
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

    # 5. 通知浏览器即将热重启，并关闭旧版 palpagos-atlas.exe
    Write-UpdateProgress -Stage 'restarting' -Percent 93 -Running $true `
        -Message '正在替换新版程序并热重启本机服务…' `
        -Source $downloadedFrom -TargetVersion $remoteVer
    if ($HotRestart) {
        # 给前端留出约 0.6s 轮询窗口以切入重连等待态
        Start-Sleep -Milliseconds 600
    }

    Write-UiLog ''
    Write-UiLog '正在关闭旧版 palpagos-atlas.exe 以完成文件替换...' 'Yellow'
    Stop-RunningBridgeProcesses -PrimaryPid $WaitPid -TargetExePath $exePath

    # 6. 原地替换（含 exe + web 备份与失败自动回滚）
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
        # 重试写入 exe，规避防毒软件或 OS 句柄瞬间未释放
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

    # 7. 启动新版服务并确认健康就绪
    Write-UiLog ''
    Write-UiLog "更新成功！《帕洛斯图志》已升级至 v$remoteVer。" 'Green'

    if ($HotRestart) {
        Start-BridgeExecutable -ExeFullPath $exePath -WorkDir $rootDir -SilentHotRestart $true -ListenPort $Port -TargetSaveDir $SaveDir
        $ready = Wait-ForBridgeHealth -ListenPort $Port -MaxWaitSec 10
        if (-not $ready) {
            throw '新版文件已替换，但自动热重启后 10 秒内未探测到本机服务，请手动双击 palpagos-atlas.exe 启动。'
        }
        Write-UpdateProgress -Stage 'done' -Percent 100 -Running $false `
            -Message "已更新至 v$remoteVer 并完成热重启，正在刷新页面…" `
            -Source $downloadedFrom -TargetVersion $remoteVer
    } elseif (-not $NoLaunch -and (Test-Path -LiteralPath $exePath)) {
        Write-UiLog '正在为您启动新版 palpagos-atlas.exe...' 'Cyan'
        Start-BridgeExecutable -ExeFullPath $exePath -WorkDir $rootDir -SilentHotRestart $false -ListenPort $Port -TargetSaveDir $SaveDir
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
