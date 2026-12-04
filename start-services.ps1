# Start the shared supervisor in the background, preserving the Windows launcher's
# detached behavior and the per-service credential boundaries used on other hosts.
$ErrorActionPreference = "Stop"
$python = if ($env:AXIOS_PYTHON) { $env:AXIOS_PYTHON } else { (Get-Command python -CommandType Application | Select-Object -First 1).Source }
$supervisor = Join-Path $PSScriptRoot "run_services.py"
$process = Start-Process -FilePath $python -ArgumentList ('"' + $supervisor + '"') -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -PassThru
Write-Host "Axios supervisor started (PID $($process.Id)). Service logs are in $(Join-Path $PSScriptRoot 'logs')."
