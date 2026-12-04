param(
    [Parameter(Mandatory)][string]$FixtureRoot,
    [Parameter(Mandatory)][string]$OpenMetadataEnvironment,
    [Parameter(Mandatory)][string]$OpenMetadataWorkflow,
    [Parameter(Mandatory)][string]$WorkerPython,
    [switch]$ControlledRepeat
)

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath $FixtureRoot).Path
$catalogEnv = (Resolve-Path -LiteralPath $OpenMetadataEnvironment).Path
$workflow = (Resolve-Path -LiteralPath $OpenMetadataWorkflow).Path
if (!(Test-Path "$root/seed-ready")) { throw 'Run the disposable capacity fixture preparation first.' }
$testDb = docker inspect --format '{{index .Config.Labels "com.docker.compose.project"}}/{{index .Config.Labels "com.docker.compose.service"}}' axios-verify-postgres-1
if ($testDb -ne 'axios/verify-postgres') { throw 'The run requires the disposable database.' }
$actor = @(Get-Content "$root/actors.json" -Raw | ConvertFrom-Json)[0]
if ($actor.realm -ne 'organizational' -or $actor.tenant -notmatch '^[a-f0-9-]{36}$') { throw 'Expected a fixture organization UUID.' }
$env:AXIOS_METADATA_ORIGINS = ConvertTo-Json -InputObject @{$actor.tenant='http://om-server:8585'} -Compress
$env:COMPOSE_IGNORE_ORPHANS = '1'
$catalog = @('-p','axios','--env-file',$catalogEnv,'-f','infra/compose.data-intelligence.yml','--profile','data-intelligence')
$configured = Get-Content -LiteralPath "$root/gateway.env"
$disabled = @($configured | Where-Object { $_ -notmatch '^AXIOS_(METADATA_SERVICE_URL|SERVICE_KEY_METADATA)=' })
$credential = Get-Content -LiteralPath $catalogEnv | Where-Object { $_ -like 'AXIOS_SERVICE_KEY_METADATA=*' }
$enabled = $disabled + @($credential, 'AXIOS_METADATA_SERVICE_URL=http://host.docker.internal:5854')
$image = 'axios-task14a-gateway:verify'
$gate = @{}

function Check([string]$step) {
    if ($LASTEXITCODE -ne 0) { throw "$step failed ($LASTEXITCODE)." }
}

function Set-Catalog([bool]$active) {
    if ($active) {
        $enabled | Set-Content -LiteralPath "$root/gateway.env"
        docker compose @catalog up -d --no-build --wait --wait-timeout 110 *> "$root/catalog-ready.log"
        Check 'Start the optional verification catalog'
        $sql = "insert into access.application_entitlements values('$($actor.tenant)','data-intelligence') on conflict do nothing"
    } else {
        $disabled | Set-Content -LiteralPath "$root/gateway.env"
        docker compose @catalog stop data-intelligence om-server om-search om-db *> "$root/catalog-stop.log"
        Check 'Stop the optional verification catalog'
        $sql = "delete from access.application_entitlements where tenant_id='$($actor.tenant)' and application='data-intelligence'"
    }
    docker exec axios-verify-postgres-1 psql -U postgres -d capacity_seed -v ON_ERROR_STOP=1 -qc $sql
    Check 'Apply the fixture entitlement toggle'
}

function Invoke-CapacityStage([string]$mode,[string]$profile,[string]$label) {
    # Docker reports CPU as a percentage of one logical core.
    docker stats --no-stream --format '{{.Name}}|{{.CPUPerc}}|{{.MemUsage}}|{{.BlockIO}}' > "$root/results/$label-host-before.txt"
    $options = @{}
    if ($ControlledRepeat) { $options.Warmup = $true }
    if ($mode -eq 'active') { $options.OpenMetadataSyncPath = $workflow }
    if ($profile -eq 'soak') {
        $options.WorkerPython = $WorkerPython
        $env:AXIOS_SOAK_DURATION = '3m'
    }
    & "$PSScriptRoot/../compare_capacity.ps1" -FixtureRoot $root -Arms @("$label=$image") -Profile $profile @options | Out-Host
    $last = Get-Content -LiteralPath "$root/results/comparison-status.log" -Tail 1
    $gate[$label] = $last -eq "$label exit=0" -and
        (Get-Content "$root/results/$label.json" -Raw | ConvertFrom-Json).metrics.axios_unexpected.passes -eq 0
}

try {
    Set-Catalog $false
    if ($ControlledRepeat) {
        Invoke-CapacityStage 'disabled' 'average' 'disabled-20'
        if ($gate['disabled-20']) { Invoke-CapacityStage 'disabled' 'peak' 'disabled-40' }
        Set-Catalog $true
        Invoke-CapacityStage 'active' 'average' 'active-20'
        if ($gate['active-20']) {
            Invoke-CapacityStage 'active' 'peak' 'active-40'
            Invoke-CapacityStage 'active' 'peak' 'active-repeat-40'
        }
        Set-Catalog $false
        if ($gate['disabled-20']) { Invoke-CapacityStage 'disabled' 'peak' 'disabled-repeat-40' }
        return
    }
    foreach ($mode in @('disabled','idle','active')) {
        if ($mode -eq 'idle') { Set-Catalog $true }
        Invoke-CapacityStage $mode 'average' "$mode-20"
        if ($gate["$mode-20"]) { Invoke-CapacityStage $mode 'peak' "$mode-40" }
    }
    if ($gate['disabled-40'] -and $gate['idle-40'] -and $gate['active-40']) {
        Invoke-CapacityStage 'active' 'step60' 'active-60'
        if ($gate['active-60']) { Invoke-CapacityStage 'active' 'step100' 'active-100' }
    }
    if ($gate['disabled-20']) {
        Set-Catalog $false
        Invoke-CapacityStage 'disabled' 'soak' 'disabled-soak-20'
    }
} finally {
    $configured | Set-Content -LiteralPath "$root/gateway.env"
}


