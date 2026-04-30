Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$runDir = Join-Path $root "logs\run"
$backendPidFile = Join-Path $runDir "backend.pid"
$frontendPidFile = Join-Path $runDir "frontend.pid"
$backendDir = Join-Path $root "backend"
$frontendDir = Join-Path $root "frontend"

function Stop-TrackedProcess {
    param(
        [string]$PidFile,
        [string]$Name
    )

    if (-not (Test-Path $PidFile)) {
        Write-Host "[Rein Trading] No tracked $Name process found." -ForegroundColor DarkYellow
        return
    }

    $rawPid = Get-Content $PidFile -ErrorAction SilentlyContinue
    if (-not [string]::IsNullOrWhiteSpace($rawPid)) {
        $pidValue = [int]$rawPid
        $process = Get-Process -Id $pidValue -ErrorAction SilentlyContinue
        if ($null -ne $process) {
            Stop-Process -Id $pidValue -Force
            Write-Host "[Rein Trading] Stopped $Name ($pidValue)." -ForegroundColor Green
        } else {
            Write-Host "[Rein Trading] $Name process was already stopped." -ForegroundColor DarkYellow
        }
    }

    Remove-Item $PidFile -Force -ErrorAction SilentlyContinue
}

function Stop-AppProcessOnPort {
    param(
        [int]$Port,
        [string]$ExpectedPathFragment,
        [string]$ExpectedCommandFragment = "",
        [string]$Name
    )

    $connection = Get-NetTCPConnection -LocalPort $Port -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($null -eq $connection) {
        return
    }

    $processInfo = Get-CimInstance Win32_Process -Filter "ProcessId = $($connection.OwningProcess)"
    if ($null -eq $processInfo) {
        return
    }

    $commandLine = [string]$processInfo.CommandLine
    $matchesPath = (-not [string]::IsNullOrWhiteSpace($ExpectedPathFragment)) -and ($commandLine -like "*$ExpectedPathFragment*")
    $matchesCommand = (-not [string]::IsNullOrWhiteSpace($ExpectedCommandFragment)) -and ($commandLine -like "*$ExpectedCommandFragment*")
    if ($matchesPath -or $matchesCommand) {
        Stop-Process -Id $processInfo.ProcessId -Force
        Write-Host "[Rein Trading] Stopped $Name on port $Port ($($processInfo.ProcessId))." -ForegroundColor Green
    }
}

Stop-TrackedProcess -PidFile $backendPidFile -Name "backend"
Stop-TrackedProcess -PidFile $frontendPidFile -Name "frontend"
Stop-AppProcessOnPort -Port 8000 -ExpectedPathFragment $backendDir -ExpectedCommandFragment "uvicorn app.main:app" -Name "backend"
Stop-AppProcessOnPort -Port 3000 -ExpectedPathFragment $frontendDir -ExpectedCommandFragment "next dev --port 3000" -Name "frontend"
