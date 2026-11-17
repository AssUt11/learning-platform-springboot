param([ValidateSet('llamafactory','ollama')][string]$Provider)
$ErrorActionPreference = 'Stop'
if ($Provider -eq 'llamafactory') {
    if (Get-NetTCPConnection -LocalPort 8000 -State Listen -ErrorAction SilentlyContinue) { Write-Output 'LLaMA-Factory service is already listening.'; exit 0 }
    $pidFile = Join-Path $PSScriptRoot '../.runtime/llamafactory/server.pid'
    if (Test-Path -LiteralPath $pidFile) {
        $modelProcessId = 0
        if ([int]::TryParse((Get-Content -LiteralPath $pidFile -Raw).Trim(), [ref]$modelProcessId)) {
            $modelProcess = Get-CimInstance Win32_Process -Filter "ProcessId=$modelProcessId" -ErrorAction SilentlyContinue
            if ($modelProcess -and $modelProcess.Name -eq 'python.exe' -and $modelProcess.CommandLine -match 'llamafactory\.cli\s+api') {
                Write-Output 'LLaMA-Factory model is already loading.'
                exit 0
            }
        }
    }
    & (Join-Path $PSScriptRoot 'start-llamafactory.ps1')
} else {
    if (Get-NetTCPConnection -LocalPort 11434 -State Listen -ErrorAction SilentlyContinue) { Write-Output 'Ollama service is already listening.'; exit 0 }
    $ollamaExe = Join-Path $env:LOCALAPPDATA 'Programs/Ollama/ollama.exe'
    if (-not (Test-Path -LiteralPath $ollamaExe)) { throw 'The preinstalled Ollama executable was not found.' }
    $runtimePath = Join-Path $PSScriptRoot '../.runtime/model-start'
    New-Item -ItemType Directory -Path $runtimePath -Force | Out-Null
    $env:OLLAMA_HOST = '127.0.0.1:11434'
    Start-Process -FilePath $ollamaExe -ArgumentList @('serve') -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $runtimePath 'ollama.stdout.log') -RedirectStandardError (Join-Path $runtimePath 'ollama.stderr.log') | Select-Object Id
}
