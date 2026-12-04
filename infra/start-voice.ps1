[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$voice = Join-Path $project 'services/voice-service'
$providers = Join-Path $voice '.env'
$gatewayEnv = Join-Path $project 'gateway/.env'
$voicePython = Join-Path $project '.venv-voice/Scripts/python.exe'

function Read-Value($file, $name) {
    if (Test-Path -LiteralPath $file) {
        $line = Get-Content -LiteralPath $file | Where-Object { $_ -match ('^\s*' + $name + '\s*=') } | Select-Object -Last 1
        if ($line) { return ($line -split '=', 2)[1].Trim().Trim('"').Trim("'") }
    }
    return ''
}

$required = @('LIVEKIT_URL', 'LIVEKIT_API_KEY', 'LIVEKIT_API_SECRET', 'DEEPGRAM_API_KEY', 'ELEVENLABS_API_KEY', 'ELEVENLABS_VOICE_ID')
$missing = @($required | Where-Object { -not (Read-Value $providers $_) })
if ($missing.Count) {
    throw "Fill these settings in $providers before starting Voice: $($missing -join ', ')"
}
$url = Read-Value $providers 'LIVEKIT_URL'
if ($url -notin @('ws://127.0.0.1:7880', 'ws://localhost:7880')) {
    throw 'The local Voice stack uses ws://127.0.0.1:7880 or ws://localhost:7880 for LIVEKIT_URL.'
}
if ((Read-Value $providers 'LIVEKIT_API_KEY') -notmatch '^[A-Za-z0-9_-]+$' -or
    (Read-Value $providers 'LIVEKIT_API_SECRET') -notmatch '^[A-Za-z0-9_-]{32,}$') {
    throw 'Use a local LiveKit API key with letters, digits, underscores or dashes and a secret of at least 32 such characters.'
}

$existingKey = Read-Value $gatewayEnv 'AXIOS_SERVICE_KEY_VOICE'
if ($existingKey.Length -lt 32) {
    if ($existingKey) { throw 'The existing Axios Voice service credential must be at least 32 characters.' }
    $existingKey = (New-Guid).ToString('N') + (New-Guid).ToString('N')
    Add-Content -LiteralPath $gatewayEnv -Value ("`nAXIOS_SERVICE_KEY_VOICE=" + $existingKey)
    Write-Host 'Created the backend Voice credential. Restart the Axios gateway to load it before using Voice.'
}
$env:AXIOS_SERVICE_KEY_VOICE = $existingKey

# Compose otherwise gives inherited environment variables priority over the provider file.
foreach ($name in ($required + @('DEEPGRAM_STT_MODEL', 'ELEVENLABS_TTS_MODEL'))) {
    $value = Read-Value $providers $name
    if ($value) { Set-Item -Path ("Env:" + $name) -Value $value }
}

if (-not (Test-Path -LiteralPath $voicePython)) {
    uv venv (Join-Path $project '.venv-voice') --python 3.12
    if ($LASTEXITCODE) { throw 'Could not create the Axios Voice Python environment.' }
}
& $voicePython -c "from dotenv import load_dotenv; from livekit import api; import faster_whisper"
if ($LASTEXITCODE) {
    uv pip install --python $voicePython -r (Join-Path $voice 'requirements-rtc.txt')
    if ($LASTEXITCODE) { throw 'Could not install the Axios Voice dependencies.' }
}

$check = @{ 'x-axios-service' = $existingKey }
try {
    $null = Invoke-RestMethod http://127.0.0.1:8012/rtc/status -Headers $check -TimeoutSec 2
} catch {
    if (Get-NetTCPConnection -State Listen -LocalPort 8012 -ErrorAction SilentlyContinue) {
        throw 'Port 8012 is running an earlier or separately configured Voice service. Stop that Voice process, then rerun this script.'
    }
    $logs = Join-Path $project 'logs'
    New-Item -Path $logs -ItemType Directory -Force | Out-Null
    $model = Join-Path $project 'tmp/task11/model'
    if (-not $env:AXIOS_VOICE_MODEL_DIR -and (Test-Path -LiteralPath (Join-Path $model 'model.bin'))) {
        $env:AXIOS_VOICE_MODEL_DIR = $model
    }
    Start-Process -FilePath $voicePython -ArgumentList '-m uvicorn app.main:app --host 127.0.0.1 --port 8012' `
        -WorkingDirectory $voice -WindowStyle Hidden -RedirectStandardError (Join-Path $logs 'voice-error.log') `
        -RedirectStandardOutput (Join-Path $logs 'voice-output.log')
}

docker.exe compose --env-file $providers -f (Join-Path $PSScriptRoot 'compose.voice.yml') up -d --build
if ($LASTEXITCODE) { throw 'Could not start the local LiveKit and Axios Voice worker containers.' }
$ready = $false
for ($attempt = 0; $attempt -lt 20 -and -not $ready; $attempt++) {
    try { $ready = (Invoke-RestMethod http://127.0.0.1:8012/rtc/status -Headers $check -TimeoutSec 2).ready }
    catch { $ready = $false }
    if (-not $ready) { Start-Sleep -Seconds 1 }
}
if (-not $ready) { throw 'Voice is starting or unavailable. Check the voice-agent container logs and logs/voice-error.log.' }
try {
    $probeBody = @{ room = (New-Guid).ToString(); lifetime = 30 } | ConvertTo-Json -Compress
    $probe = Invoke-RestMethod http://127.0.0.1:8012/rtc/token -Method Post -Headers $check -ContentType 'application/json' -Body $probeBody -TimeoutSec 3
    $signalUrl = $url -replace '^ws://','http://'
    $null = Invoke-WebRequest "$signalUrl/rtc/validate" -UseBasicParsing -Headers @{ Authorization = ('Bearer ' + $probe.token) } -TimeoutSec 3
} catch {
    throw 'The local LiveKit server rejected the Voice API signing check. Verify that the issuer and Docker stack use the same provider file.'
}
Write-Host 'Axios Voice is ready. Open http://localhost:3000/workspace/voice in a signed-in workspace.'
