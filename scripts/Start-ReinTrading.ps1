Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$backendDir = Join-Path $root "backend"
$frontendDir = Join-Path $root "frontend"
$logsDir = Join-Path $root "logs"
$runDir = Join-Path $logsDir "run"
$backendPidFile = Join-Path $runDir "backend.pid"
$frontendPidFile = Join-Path $runDir "frontend.pid"
$backendOutLog = Join-Path $logsDir "backend.out.log"
$backendErrLog = Join-Path $logsDir "backend.err.log"
$frontendOutLog = Join-Path $logsDir "frontend.out.log"
$frontendErrLog = Join-Path $logsDir "frontend.err.log"
$backendPython = Join-Path $backendDir ".venv\Scripts\python.exe"
$backendEnv = Join-Path $backendDir ".env"
$backendEnvExample = Join-Path $backendDir ".env.example"
$frontendEnv = Join-Path $frontendDir ".env.local"
$frontendEnvExample = Join-Path $frontendDir ".env.local.example"

function Write-Info {
    param([string]$Message)
    Write-Host "[Rein Trading] $Message" -ForegroundColor Cyan
}

function Write-Good {
    param([string]$Message)
    Write-Host "[Rein Trading] $Message" -ForegroundColor Green
}

function Test-PortInUse {
    param([int]$Port)
    $connection = Get-NetTCPConnection -LocalPort $Port -ErrorAction SilentlyContinue | Select-Object -First 1
    return $null -ne $connection
}

function Get-ListeningProcess {
    param([int]$Port)

    $connection = Get-NetTCPConnection -LocalPort $Port -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($null -eq $connection) {
        return $null
    }

    return Get-CimInstance Win32_Process -Filter "ProcessId = $($connection.OwningProcess)"
}

function Stop-AppProcessOnPort {
    param(
        [int]$Port,
        [string]$ExpectedPathFragment,
        [string]$ExpectedCommandFragment = ""
    )

    $processInfo = Get-ListeningProcess -Port $Port
    if ($null -eq $processInfo) {
        return
    }

    $commandLine = [string]$processInfo.CommandLine
    $matchesPath = (-not [string]::IsNullOrWhiteSpace($ExpectedPathFragment)) -and ($commandLine -like "*$ExpectedPathFragment*")
    $matchesCommand = (-not [string]::IsNullOrWhiteSpace($ExpectedCommandFragment)) -and ($commandLine -like "*$ExpectedCommandFragment*")
    if ($matchesPath -or $matchesCommand) {
        Write-Info "Stopping existing app process on port $Port (PID $($processInfo.ProcessId))..."
        Stop-Process -Id $processInfo.ProcessId -Force
        Start-Sleep -Seconds 2
        return
    }

    throw "Port $Port is already in use by another process: $commandLine"
}

function Stop-TrackedProcess {
    param(
        [string]$PidFile,
        [string]$Name
    )

    if (-not (Test-Path $PidFile)) {
        return
    }

    $rawPid = Get-Content $PidFile -ErrorAction SilentlyContinue
    if ([string]::IsNullOrWhiteSpace($rawPid)) {
        Remove-Item $PidFile -Force -ErrorAction SilentlyContinue
        return
    }

    $pidValue = [int]$rawPid
    $process = Get-Process -Id $pidValue -ErrorAction SilentlyContinue
    if ($null -ne $process) {
        Write-Info "Stopping previous $Name process ($pidValue)..."
        Stop-Process -Id $pidValue -Force
        Start-Sleep -Seconds 2
    }

    Remove-Item $PidFile -Force -ErrorAction SilentlyContinue
}

function Wait-ForHttp {
    param(
        [string]$Url,
        [int]$TimeoutSeconds,
        [string]$DisplayName
    )

    $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
    do {
        try {
            $response = Invoke-WebRequest -UseBasicParsing $Url -TimeoutSec 30
            if ($response.StatusCode -ge 200 -and $response.StatusCode -lt 500) {
                Write-Good "$DisplayName is responding at $Url"
                return
            }
        } catch {
            Start-Sleep -Seconds 2
        }
    } while ((Get-Date) -lt $deadline)

    throw "$DisplayName did not respond in time. Check logs in $logsDir"
}

function Ensure-Prerequisite {
    param([string]$CommandName)

    if (-not (Get-Command $CommandName -ErrorAction SilentlyContinue)) {
        throw "Required command '$CommandName' was not found in PATH."
    }
}

function Ensure-BackendReady {
    Ensure-Prerequisite -CommandName "python"

    if (-not (Test-Path $backendDir)) {
        throw "Backend directory not found: $backendDir"
    }

    if (-not (Test-Path $backendPython)) {
        Write-Info "Creating backend virtual environment..."
        Push-Location $backendDir
        try {
            python -m venv .venv
        } finally {
            Pop-Location
        }
    }

    if (-not (Test-Path $backendEnv)) {
        Write-Info "Creating backend .env from template..."
        Copy-Item $backendEnvExample $backendEnv -Force
    }

    Write-Info "Checking backend dependencies..."
    $probe = & $backendPython -c "import fastapi, pandas, sklearn, yfinance, ccxt" 2>$null
    if ($LASTEXITCODE -ne 0) {
        Write-Info "Installing backend dependencies..."
        Push-Location $backendDir
        try {
            & $backendPython -m pip install --upgrade pip
            & $backendPython -m pip install -r requirements.txt
        } finally {
            Pop-Location
        }
    }
}

function Ensure-FrontendReady {
    Ensure-Prerequisite -CommandName "node"
    Ensure-Prerequisite -CommandName "npm"

    if (-not (Test-Path $frontendDir)) {
        throw "Frontend directory not found: $frontendDir"
    }

    if (-not (Test-Path $frontendEnv)) {
        Write-Info "Creating frontend .env.local from template..."
        Copy-Item $frontendEnvExample $frontendEnv -Force
    }

    if (-not (Test-Path (Join-Path $frontendDir "node_modules\next"))) {
        Write-Info "Installing frontend dependencies..."
        Push-Location $frontendDir
        try {
            npm install
        } finally {
            Pop-Location
        }
    }

    $nextBuildCache = Join-Path $frontendDir ".next"
    if (Test-Path $nextBuildCache) {
        Write-Info "Refreshing frontend runtime cache..."
        Remove-Item $nextBuildCache -Recurse -Force -ErrorAction SilentlyContinue
    }
}

New-Item -ItemType Directory -Force $logsDir | Out-Null
New-Item -ItemType Directory -Force $runDir | Out-Null

Stop-TrackedProcess -PidFile $backendPidFile -Name "backend"
Stop-TrackedProcess -PidFile $frontendPidFile -Name "frontend"

Stop-AppProcessOnPort -Port 8000 -ExpectedPathFragment $backendDir -ExpectedCommandFragment "uvicorn app.main:app"
Stop-AppProcessOnPort -Port 3000 -ExpectedPathFragment $frontendDir -ExpectedCommandFragment "next dev --port 3000"

Ensure-BackendReady
Ensure-FrontendReady

Write-Info "Starting backend..."
$backendProcess = Start-Process `
    -FilePath $backendPython `
    -ArgumentList "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000" `
    -WorkingDirectory $backendDir `
    -RedirectStandardOutput $backendOutLog `
    -RedirectStandardError $backendErrLog `
    -WindowStyle Hidden `
    -PassThru
$backendProcess.Id | Set-Content $backendPidFile

Write-Info "Starting frontend..."
$frontendProcess = Start-Process `
    -FilePath "npm.cmd" `
    -ArgumentList "run", "dev" `
    -WorkingDirectory $frontendDir `
    -RedirectStandardOutput $frontendOutLog `
    -RedirectStandardError $frontendErrLog `
    -WindowStyle Hidden `
    -PassThru
$frontendProcess.Id | Set-Content $frontendPidFile

Wait-ForHttp -Url "http://127.0.0.1:8000/api/v1/health" -TimeoutSeconds 120 -DisplayName "Backend"
Wait-ForHttp -Url "http://127.0.0.1:3000" -TimeoutSeconds 180 -DisplayName "Frontend"

Start-Process "http://127.0.0.1:3000"

Write-Good "Everything is running."
Write-Host ""
Write-Host "Dashboard: http://127.0.0.1:3000" -ForegroundColor Yellow
Write-Host "API Docs:   http://127.0.0.1:8000/docs" -ForegroundColor Yellow
Write-Host ""
Write-Host "To stop everything later, double-click stop-rein-trading.bat" -ForegroundColor Yellow
