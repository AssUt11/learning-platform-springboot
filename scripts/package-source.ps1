param(
    [string]$OutputDirectory = 'output/源码交付',
    [ValidatePattern('^\d{8}$')][string]$PackageDate = (Get-Date -Format 'yyyyMMdd')
)

$ErrorActionPreference = 'Stop'
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$outputRoot = [IO.Path]::GetFullPath((Join-Path $projectRoot $OutputDirectory))
if (!$outputRoot.StartsWith($projectRoot + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) {
    throw 'OutputDirectory must be inside this project.'
}
$packageName = "知度课堂_作品源码_Neomind_$PackageDate"
$packageRoot = Join-Path $outputRoot $packageName
$zipPath = Join-Path $outputRoot ($packageName + '.zip')
if ((Test-Path -LiteralPath $packageRoot) -or (Test-Path -LiteralPath $zipPath)) {
    throw 'This delivery already exists. Use another OutputDirectory to preserve the previous delivery.'
}
$utf8 = New-Object Text.UTF8Encoding($false)
$sourceFolders = @('backend', 'frontend', 'database', 'deploy', 'docs', 'evaluations', 'scripts', '.github')
$rootFiles = @('README.md', 'CHANGELOG.md', 'docker-compose.yml', 'mvnw.cmd', '.env.example', '.gitignore', '.editorconfig', '.prettierrc.json')
$excludedFolders = @('.git', '.idea', '.vscode', '.run', '.runtime', '.tools', '.workbuddy', 'node_modules', 'target', 'dist', 'uploads', 'reports', 'backups', 'playwright-report', 'test-results', 'coverage', '.cache', '.venv', 'venv', '__pycache__', 'results')
$excludedHistoricalRecords = @('database/teacher_ownership_candidates_20260804.md', 'database/database_table_audit_20260806.md')
$files = New-Object 'System.Collections.Generic.List[System.IO.FileInfo]'

function Add-SourceDirectory([string]$Directory) {
    foreach ($item in Get-ChildItem -LiteralPath $Directory -Force) {
        if (($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) { continue }
        $relative = $item.FullName.Substring($projectRoot.Length + 1).Replace('\', '/')
        if ($item.PSIsContainer) {
            if ($item.Name -in $excludedFolders -or $relative -eq 'backend/src/main/resources/static') { continue }
            Add-SourceDirectory $item.FullName
        } else {
            if ($relative -in $excludedHistoricalRecords) { continue }
            if ($item.Name -ne '.env.example' -and ($item.Name -eq '.env' -or $item.Name -like '.env.*' -or $item.Name -like '*.local')) { continue }
            if ($item.Extension.ToLowerInvariant() -in @('.log', '.tmp', '.bak', '.class', '.jar', '.zip', '.7z', '.mp4', '.mov', '.wmv', '.mp3', '.wav', '.pem', '.key', '.p12', '.pfx', '.pyc', '.docx', '.doc', '.pdf', '.pptx', '.ppt')) { continue }
            if ($item.Name -in @('.DS_Store', 'Thumbs.db', 'desktop.ini')) { continue }
            $files.Add($item)
        }
    }
}
foreach ($folder in $sourceFolders) {
    $path = Join-Path $projectRoot $folder
    if (Test-Path -LiteralPath $path -PathType Container) { Add-SourceDirectory $path }
}
foreach ($name in $rootFiles) {
    $path = Join-Path $projectRoot $name
    if (Test-Path -LiteralPath $path -PathType Leaf) { $files.Add((Get-Item -LiteralPath $path)) }
}

# Compare with known local credentials without printing or copying their values.
$privateValues = New-Object 'System.Collections.Generic.List[string]'
function Find-PrivateValues($Value) {
    if ($null -eq $Value -or $Value -is [string] -or $Value -is [datetime] -or $Value -is [datetimeoffset] -or $Value -is [decimal] -or $Value.GetType().IsPrimitive) { return }
    if ($Value -is [System.Collections.IEnumerable] -and !($Value -is [pscustomobject])) {
        foreach ($entry in $Value) { Find-PrivateValues $entry }
        return
    }
    foreach ($property in $Value.PSObject.Properties) {
        if ($property.Name -match '(?i)^(password|token|apiKey|secret)$' -and $property.Value -is [string] -and $property.Value.Length -ge 8) {
            $privateValues.Add($property.Value)
        } else { Find-PrivateValues $property.Value }
    }
}
foreach ($privateFile in @('.runtime/feature-demo-manifest.json', '.runtime/demo-login-accounts.json')) {
    $path = Join-Path $projectRoot $privateFile
    if (Test-Path -LiteralPath $path) { Find-PrivateValues (Get-Content -LiteralPath $path -Raw -Encoding UTF8 | ConvertFrom-Json) }
}
$textExtensions = @('.java', '.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx', '.json', '.yml', '.yaml', '.md', '.sql', '.ps1', '.cmd', '.properties', '.example', '.xml', '.txt', '.csv', '.html', '.css')
$tokenPattern = '(?m)-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|\bgh[pousr]_[A-Za-z0-9]{30,}\b|\bgithub_pat_[A-Za-z0-9_]{50,}\b|\bsk-(?:proj-)?[A-Za-z0-9_-]{40,}\b'
foreach ($file in $files) {
    if ($file.Extension.ToLowerInvariant() -notin $textExtensions -and $file.Name -ne 'Dockerfile') { continue }
    $content = [IO.File]::ReadAllText($file.FullName)
    $relative = $file.FullName.Substring($projectRoot.Length + 1)
    if ($content -match $tokenPattern) { throw "Potential private key or access token in $relative. No delivery was created." }
    foreach ($value in $privateValues) {
        if ($content.Contains($value)) { throw "A local credential was found in $relative. No delivery was created." }
    }
}

New-Item -ItemType Directory -Path $packageRoot -Force | Out-Null
foreach ($file in $files) {
    $relative = $file.FullName.Substring($projectRoot.Length + 1)
    $destination = Join-Path $packageRoot $relative
    New-Item -ItemType Directory -Path (Split-Path $destination -Parent) -Force | Out-Null
    Copy-Item -LiteralPath $file.FullName -Destination $destination
}
[IO.File]::WriteAllText((Join-Path $packageRoot '先读我.md'), @'
# 知度课堂作品源码

团队 Neomind；作者 项目组；大连东软信息学院。

请先阅读 `docs/源码交付与运行说明.md`，再按实际环境设置数据库、文件目录和模型。
`README.md` 为项目总览。本包仅交付源码及配套运行说明，不含 Word 或 PDF 作品文档。

该包包含当前工作区的最新源码、测试、课程内容种子、第三方素材许可与说明，不是原电脑运行环境的复制品。
依赖、编译产物、登录私密配置、个人学习数据库、上传视频、个人报告与模型权重另行准备。
`database` 内历史初始化和维护 SQL 不可批量执行；20261117 追加种子的编号和素材路径必须先按新环境核对。

`文件清单_SHA256.csv` 用于核对每个交付文件；`交付清单.json` 说明本次快照与排除范围。
此包未上传网盘或发布到 GitHub。
'@, $utf8)

$manifest = @(Get-ChildItem -LiteralPath $packageRoot -File -Recurse | ForEach-Object {
    [pscustomobject]@{
        Path = $_.FullName.Substring($packageRoot.Length + 1).Replace('\', '/')
        Bytes = $_.Length
        SHA256 = (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
    }
} | Sort-Object Path)
$manifest | Export-Csv -LiteralPath (Join-Path $packageRoot '文件清单_SHA256.csv') -NoTypeInformation -Encoding UTF8
[xml]$pom = Get-Content -LiteralPath (Join-Path $packageRoot 'backend/pom.xml') -Raw
$description = [ordered]@{
    product = '知度课堂'; team = 'Neomind'; author = '项目组'; snapshotDate = $PackageDate
    projectVersion = $pom.project.version; source = 'Current workspace files, including uncommitted changes'
    payloadFileCount = $manifest.Count; payloadBytes = ($manifest | Measure-Object Bytes -Sum).Sum
    generatedMetadata = @('文件清单_SHA256.csv', '交付清单.json')
    excluded = @('Private local settings and credentials', 'Personal learning databases and reports', 'Uploaded media and model weights', 'Git and editor workspace metadata', 'Dependencies and compiled artifacts', 'Historical local account audit records')
    validation = @('Known local credential and private-key checks', 'Per-file SHA-256 manifest', 'ZIP entry and decompressed-content verification')
}
[IO.File]::WriteAllText((Join-Path $packageRoot '交付清单.json'), ($description | ConvertTo-Json -Depth 6), $utf8)

Add-Type -AssemblyName System.IO.Compression.FileSystem
Add-Type -AssemblyName System.IO.Compression
$temporaryZip = $zipPath + '.' + [guid]::NewGuid().ToString('N') + '.tmp'
$zipStream = [IO.File]::Open($temporaryZip, [IO.FileMode]::CreateNew)
$creatingZip = [IO.Compression.ZipArchive]::new($zipStream, [IO.Compression.ZipArchiveMode]::Create, $false, [Text.Encoding]::UTF8)
try {
    # Explicit forward slashes also keep ZIPs created by Windows PowerShell 5 portable.
    foreach ($file in Get-ChildItem -LiteralPath $packageRoot -File -Recurse) {
        $name = $packageName + '/' + $file.FullName.Substring($packageRoot.Length + 1).Replace('\', '/')
        $entry = $creatingZip.CreateEntry($name, [IO.Compression.CompressionLevel]::Optimal)
        $inputStream = [IO.File]::OpenRead($file.FullName)
        $entryStream = $entry.Open()
        try { $inputStream.CopyTo($entryStream) }
        finally { $inputStream.Dispose(); $entryStream.Dispose() }
    }
} finally { $creatingZip.Dispose(); $zipStream.Dispose() }
$zip = [IO.Compression.ZipFile]::OpenRead($temporaryZip)
try {
    $expected = @{}
    foreach ($file in Get-ChildItem -LiteralPath $packageRoot -File -Recurse) {
        $name = $packageName + '/' + $file.FullName.Substring($packageRoot.Length + 1).Replace('\', '/')
        $expected[$name] = (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash
    }
    if ($zip.Entries.Count -ne $expected.Count) { throw 'ZIP entry count mismatch.' }
    foreach ($entry in $zip.Entries) {
        if (!$expected.ContainsKey($entry.FullName)) { throw 'Unexpected ZIP entry.' }
        $stream = $entry.Open(); $hasher = [Security.Cryptography.SHA256]::Create()
        try { $hash = [BitConverter]::ToString($hasher.ComputeHash($stream)).Replace('-', '') }
        finally { $stream.Dispose(); $hasher.Dispose() }
        if ($hash -ne $expected[$entry.FullName]) { throw "ZIP content mismatch: $($entry.FullName)" }
    }
} finally { $zip.Dispose() }
Move-Item -LiteralPath $temporaryZip -Destination $zipPath
$zipHash = (Get-FileHash -LiteralPath $zipPath -Algorithm SHA256).Hash.ToLowerInvariant()
[IO.File]::WriteAllText(($zipPath + '.sha256.txt'), ($zipHash + '  ' + (Split-Path $zipPath -Leaf) + "`n"), $utf8)
[pscustomobject]@{ Zip = $zipPath; Directory = $packageRoot; PayloadFiles = $manifest.Count; ZipBytes = (Get-Item -LiteralPath $zipPath).Length; SHA256 = $zipHash } | ConvertTo-Json
