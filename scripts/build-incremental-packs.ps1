<#
.SYNOPSIS
    生成《帕洛斯图志》增量更新分包（core / wasm / media / exe）与 SHA-256 文件清单 update-manifest.json，同时构建带本地清单的完整便携包 ZIP。
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$StageDir,
    [Parameter(Mandatory = $true)][string]$RepoRoot,
    [Parameter(Mandatory = $true)][string]$OutDir,
    [Parameter(Mandatory = $true)][string]$Version,
    [string]$Tag = '',
    [string]$ReleasedAt = '',
    [string]$MinCliVersion = '1.0.0',
    [string]$RepoSlug = 'dev-null-sec/palpagos-atlas',
    [string]$FeedBranch = 'update-feed',
    [string]$FeedPath = 'latest'
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$stageFull = (Resolve-Path -LiteralPath $StageDir).Path.TrimEnd('\', '/')
$repoFull = (Resolve-Path -LiteralPath $RepoRoot).Path.TrimEnd('\', '/')
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
$outFull = (Resolve-Path -LiteralPath $OutDir).Path.TrimEnd('\', '/')

if ([string]::IsNullOrWhiteSpace($Tag)) { $Tag = "v$Version" }
if ([string]::IsNullOrWhiteSpace($ReleasedAt)) { $ReleasedAt = [DateTime]::UtcNow.ToString('yyyy-MM-dd') }

$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

function Get-Sha256HexFile([string]$Path) {
    return (Get-FileHash -Algorithm SHA256 -LiteralPath $Path).Hash.ToLowerInvariant()
}

function Get-Sha256HexString([string]$Text) {
    $bytes = $utf8NoBom.GetBytes($Text)
    $sha = [System.Security.Cryptography.SHA256]::Create()
    try {
        $hash = $sha.ComputeHash($bytes)
        return ([System.BitConverter]::ToString($hash)).Replace('-', '').ToLowerInvariant()
    } finally {
        $sha.Dispose()
    }
}

function Get-PackName([string]$RelPath) {
    if ($RelPath -eq 'palpagos-atlas.exe') { return 'exe' }
    if ($RelPath -like 'web/wasm/*') { return 'wasm' }
    if ($RelPath -like 'web/data/game/tiles/*' -or
        $RelPath -like 'web/icons/*' -or
        $RelPath -like 'web/brand/*' -or
        $RelPath -match '^web/data/game/[^/]+\.webp$') {
        return 'media'
    }
    return 'core'
}

function New-ZipFromEntries([string]$ZipPath, [array]$Entries) {
    if (Test-Path -LiteralPath $ZipPath) {
        Remove-Item -LiteralPath $ZipPath -Force
    }
    $zip = [System.IO.Compression.ZipFile]::Open($ZipPath, [System.IO.Compression.ZipArchiveMode]::Create)
    try {
        foreach ($item in $Entries) {
            [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
                $zip,
                $item.fullPath,
                $item.path,
                [System.IO.Compression.CompressionLevel]::Optimal
            ) | Out-Null
        }
    } finally {
        $zip.Dispose()
    }
}

# 1. 计算 Rust 引擎源码指纹（包含 crates/**、Cargo.toml、Cargo.lock 以及编译期内嵌的更新脚本与托盘图标）
$engineInputs = New-Object System.Collections.Generic.List[string]
foreach ($topFile in @('Cargo.toml', 'Cargo.lock', 'scripts\update-workbench.ps1', 'public\brand\favicon.png')) {
    $p = Join-Path $repoFull $topFile
    if (Test-Path -LiteralPath $p) { $engineInputs.Add($p) }
}
$cratesDir = Join-Path $repoFull 'crates'
if (Test-Path -LiteralPath $cratesDir) {
    Get-ChildItem -LiteralPath $cratesDir -Recurse -File | ForEach-Object {
        $rel = $_.FullName.Substring($repoFull.Length + 1).Replace('\', '/')
        if ($rel -notmatch '/target/' -and ($_.Extension -in @('.rs', '.toml') -or $_.Name -eq 'build.rs')) {
            $engineInputs.Add($_.FullName)
        }
    }
}
$engineLines = @()
foreach ($fp in ($engineInputs | Sort-Object -Unique)) {
    $rel = $fp.Substring($repoFull.Length + 1).Replace('\', '/')
    $engineLines += "$rel`:$(Get-Sha256HexFile $fp)"
}
$engineSourceHash = Get-Sha256HexString ($engineLines -join "`n")

# 2. 扫描 stage 目录所有文件并分组计算 SHA-256（跳过 web/update-manifest.json 以防自引用循环）
$allEntries = @()
Get-ChildItem -LiteralPath $stageFull -Recurse -File | Sort-Object FullName | ForEach-Object {
    $rel = $_.FullName.Substring($stageFull.Length + 1).Replace('\', '/')
    if ($rel -eq 'web/update-manifest.json') { return }
    $pack = Get-PackName $rel
    $allEntries += [ordered]@{
        path     = $rel
        pack     = $pack
        size     = [int64]$_.Length
        sha256   = (Get-Sha256HexFile $_.FullName)
        fullPath = $_.FullName
    }
}

$cnbReleaseBase = "https://cnb.cool/$RepoSlug/-/releases/download/$Tag"
$ghReleaseBase = "https://github.com/$RepoSlug/releases/download/$Tag"
$cnbFeedBase = "https://cnb.cool/$RepoSlug/-/git/raw/$FeedBranch/$FeedPath"
$ghFeedBase = "https://raw.githubusercontent.com/$RepoSlug/$FeedBranch/$FeedPath"
$packOrder = @('core', 'wasm', 'media', 'exe')
$packsMeta = [ordered]@{}

foreach ($packKey in $packOrder) {
    $groupItems = @($allEntries | Where-Object { $_.pack -eq $packKey } | Sort-Object { $_.path })
    if ($groupItems.Count -eq 0) { continue }

    $contentLines = @($groupItems | ForEach-Object { "$($_.path):$($_.size):$($_.sha256)" })
    $contentHash = Get-Sha256HexString ($contentLines -join "`n")

    $packZipName = "palpagos-atlas-$Tag-patch-$packKey.zip"
    $packZipPath = Join-Path $outFull $packZipName
    New-ZipFromEntries -ZipPath $packZipPath -Entries $groupItems

    $packsMeta[$packKey] = [ordered]@{
        name        = $packZipName
        size        = [int64](Get-Item -LiteralPath $packZipPath).Length
        sha256      = (Get-Sha256HexFile $packZipPath)
        contentHash = $contentHash
        fileCount   = $groupItems.Count
        cnbUrl      = "$cnbFeedBase/$packZipName"
        githubUrl   = "$ghFeedBase/$packZipName"
    }
}

$publicFilesList = @($allEntries | ForEach-Object {
    [ordered]@{
        path   = $_.path
        pack   = $_.pack
        size   = $_.size
        sha256 = $_.sha256
    }
})

# 3. 先将不含 fullZip 自哈希的清单写入 stage/web/update-manifest.json，再打完整便携包
$localManifest = [ordered]@{
    schemaVersion    = 1
    version          = $Version
    tag              = $Tag
    releasedAt       = $ReleasedAt
    minCliVersion    = $MinCliVersion
    engineSourceHash = $engineSourceHash
    packs            = $packsMeta
    fullZip          = $null
    files            = $publicFilesList
}
$stageWebDir = Join-Path $stageFull 'web'
New-Item -ItemType Directory -Force -Path $stageWebDir | Out-Null
$stageManifestPath = Join-Path $stageWebDir 'update-manifest.json'
[System.IO.File]::WriteAllText($stageManifestPath, ($localManifest | ConvertTo-Json -Compress -Depth 6), $utf8NoBom)

$fullZipName = "palpagos-atlas-$Tag-windows-x64.zip"
$fullZipPath = Join-Path $outFull $fullZipName
$fullShaName = "$fullZipName.sha256"
$fullShaPath = Join-Path $outFull $fullShaName

$fullEntries = @()
Get-ChildItem -LiteralPath $stageFull -Recurse -File | Sort-Object FullName | ForEach-Object {
    $rel = $_.FullName.Substring($stageFull.Length + 1).Replace('\', '/')
    $fullEntries += [ordered]@{
        path     = $rel
        fullPath = $_.FullName
    }
}
New-ZipFromEntries -ZipPath $fullZipPath -Entries $fullEntries
$fullHash = Get-Sha256HexFile $fullZipPath
[System.IO.File]::WriteAllText($fullShaPath, "$fullHash  $fullZipName", [System.Text.Encoding]::ASCII)

# 4. 生成对外发布的完整 update-manifest.json（含 fullZip 元数据供旧版/无清单用户自动回退）
$remoteManifest = [ordered]@{
    schemaVersion    = 1
    version          = $Version
    tag              = $Tag
    releasedAt       = $ReleasedAt
    minCliVersion    = $MinCliVersion
    engineSourceHash = $engineSourceHash
    packs            = $packsMeta
    fullZip          = [ordered]@{
        name      = $fullZipName
        size      = [int64](Get-Item -LiteralPath $fullZipPath).Length
        sha256    = $fullHash
        cnbUrl    = "$cnbReleaseBase/$fullZipName"
        githubUrl = "$ghReleaseBase/$fullZipName"
    }
    files            = $publicFilesList
}
$outManifestPath = Join-Path $outFull 'update-manifest.json'
[System.IO.File]::WriteAllText($outManifestPath, ($remoteManifest | ConvertTo-Json -Compress -Depth 6), $utf8NoBom)

Write-Host "[incremental-packs] OK tag=$Tag engine=$($engineSourceHash.Substring(0,12)) fullZip=$([math]::Round((Get-Item $fullZipPath).Length / 1MB, 2))MB"
foreach ($k in $packsMeta.Keys) {
    $pm = $packsMeta[$k]
    Write-Host "  - $k`: $($pm.name) ($([math]::Round($pm.size / 1MB, 2)) MB, $($pm.fileCount) files, content=$($pm.contentHash.Substring(0,10)))"
}
