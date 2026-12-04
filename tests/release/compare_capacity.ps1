param(
    [Parameter(Mandatory)][string]$FixtureRoot,
    [Parameter(Mandatory)][string[]]$Arms,
    [ValidateSet('average', 'peak', 'step60', 'step100', 'soak')][string]$Profile = 'peak',
    [string]$WorkerPython,
    [string]$OpenMetadataSyncPath,
    [switch]$Warmup
)

$ErrorActionPreference = 'Continue'
$root = (Resolve-Path -LiteralPath $FixtureRoot).Path
if (!(Test-Path -LiteralPath "$root/seed-ready") -or !(Test-Path -LiteralPath "$root/actors.json")) {
    throw 'Create the dedicated verification seed before running the comparison.'
}
$fixturePostgres = 'axios-verify-postgres-1'
$fixtureRedis = 'axios-verify-redis-1'
foreach ($service in @('verify-postgres', 'verify-redis')) {
    $actual = docker inspect --format '{{index .Config.Labels \"com.docker.compose.project\"}}/{{index .Config.Labels \"com.docker.compose.service\"}}' "axios-$service-1"
    if ($LASTEXITCODE -or $actual -ne "axios/$service") { throw 'Disposable verification services are required.' }
}

# Preflight resource and contention checks (WSL2 MemAvailable, Windows host RAM, conflicting local gateway, OM JWT expiry)
$minWslKb = if ($OpenMetadataSyncPath) { 3000000 } else { 2000000 }
$wslMemKb = [int](docker exec $fixturePostgres sh -c "awk '/MemAvailable/ {print `$2}' /proc/meminfo")
if ($LASTEXITCODE -or $wslMemKb -lt $minWslKb) {
    throw "Insufficient WSL2 MemAvailable ($([math]::Round($wslMemKb / 1024)) MiB < $([math]::Round($minWslKb / 1024)) MiB). Stop idle non-benchmark containers before benchmarking."
}
$winFreeKb = (Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory
if ($winFreeKb -lt 512000) {
    throw "Insufficient Windows FreePhysicalMemory ($([math]::Round($winFreeKb / 1024)) MiB < 500 MiB). Close competing host processes before benchmarking."
}
if ($OpenMetadataSyncPath) {
    $omCheck = & .venv-task03/Scripts/python.exe -c "import yaml,jwt,time,sys; cfg=yaml.safe_load(open(sys.argv[1])); tok=cfg['workflowConfig']['openMetadataServerConfig']['securityConfig']['jwtToken']; exp=jwt.decode(tok,options={'verify_signature':False})['exp']; rem=exp-time.time(); print(int(rem)); sys.exit(0 if rem>300 else 2)" $OpenMetadataSyncPath
    if ($LASTEXITCODE -ne 0) {
        throw "OpenMetadata JWT in $OpenMetadataSyncPath is expired or expires within 5 minutes (remaining=${omCheck}s). Renew before benchmarking."
    }
}
$localGw = Get-NetTCPConnection -LocalPort 8000 -State Listen -ErrorAction SilentlyContinue
if ($localGw) {
    Write-Warning "Local process listening on port 8000 (PID $($localGw.OwningProcess -join ',')). Ensure it is not crash-looping or competing for CPU/DBs."
}

$env:COMPOSE_IGNORE_ORPHANS = '1'
$env:AXIOS_CAPACITY_ROOT = $root
$env:AXIOS_GATEWAY_ENV_FILE = "$root/gateway.env"
$env:AXIOS_OPERATOR_SECRET_FILE = "$root/metrics-operator"
$env:AXIOS_GRAFANA_PASSWORD_FILE = "$root/grafana-password"
$env:AXIOS_EDGE_PORT = '58081'
$env:AXIOS_GRAFANA_PORT = '58301'
$env:AXIOS_CONSOLE_IMAGE = 'axios-task13-console:verify'
$compose = @('-p', 'axios', '-f', 'infra/compose.release.yml', '-f', 'infra/compose.observability.yml', '-f', 'tests/release/compose.capacity.yml')

function Assert-Native([string]$step) {
    if ($LASTEXITCODE -ne 0) { throw "$step failed ($LASTEXITCODE)." }
}

foreach ($arm in $Arms) {
    $label, $image = $arm.Split('=', 2)
    if ($label -notmatch '^[a-z0-9-]+$' -or $image -notmatch '^axios-task[0-9a-z-]+-gateway:[a-z0-9-]+$') {
        throw 'Name each arm with label=local-task-image:tag.'
    }
    $env:AXIOS_GATEWAY_IMAGE = $image
    docker compose @compose stop edge gateway | Out-Null
    Assert-Native 'Stop the verification gateway'
    docker exec $fixturePostgres dropdb -U postgres --force axios_capacity
    Assert-Native 'Reset the verification database'
    docker exec $fixturePostgres createdb -U postgres -T capacity_seed axios_capacity
    Assert-Native 'Restore the identical seed'
    docker exec $fixtureRedis redis-cli -n 0 FLUSHDB | Out-Null
    Assert-Native 'Reset disposable rate windows'
    docker compose @compose up -d --no-build --scale gateway=2 --wait --wait-timeout 65 *> "$root/results/$label-compose.log"
    Assert-Native 'Wait for identical healthy replicas'

    docker inspect --format '{{.Image}} {{.HostConfig.NanoCpus}} {{.HostConfig.Memory}}' axios-gateway-1 axios-gateway-2 > "$root/results/$label-runtime.txt"
    Assert-Native 'Record runtime settings'
    docker compose @compose exec -T edge nginx -t *> "$root/results/$label-edge-check.log"
    Assert-Native 'Validate edge configuration'
    if ($Warmup) {
        docker compose @compose -f tests/release/compose.capacity-load.yml run --rm --no-deps `
            -e AXIOS_CAPACITY_PROFILE=probe -e AXIOS_CAPACITY_OPERATION=notifications `
            verify-load run --quiet /workload.js *> "$root/results/$label-warmup.log"
        Assert-Native 'Complete identical signed warm-up'
    }

    $worker = $null
    $syncContainer = $null
    try {
        if ($WorkerPython) {
            $env:AXIOS_WORKER_DSN = (Get-Content -LiteralPath "$root/worker-dsn" -Raw).Trim()
            if ($env:AXIOS_WORKER_DSN -notmatch '^postgresql://capacity_worker:[a-f0-9]+@127\.0\.0\.1:56423/axios_capacity$') {
                throw 'Expected the disposable worker DSN.'
            }
            $env:PYTHONPATH = $PWD.Path
            $env:ENVIRONMENT = 'staging'
            $env:AXIOS_INDEX_CONCURRENCY = '2'
            $env:AXIOS_OBJECT_BACKEND = 'local'
            $env:AXIOS_OBJECT_BUCKET = 'capacity'
            $env:AXIOS_PRIVATE_OBJECT_ROOT = "$root/objects"
            $worker = Start-Process -FilePath (Resolve-Path -LiteralPath $WorkerPython).Path `
                -ArgumentList '-m', 'shared.knowledge.worker' -WindowStyle Hidden -PassThru `
                -RedirectStandardError "$root/results/$label-worker.log"
        }
        if ($OpenMetadataSyncPath) {
            $workflow = (Resolve-Path -LiteralPath $OpenMetadataSyncPath).Path
            $sync = @('run','-d','--name',"axios-verify-sync-$label",
                '--label','com.docker.compose.project=axios','--label','com.docker.compose.service=verify-active-sync',
                '--network','axios_om-private','--memory','1400m','--cpus','1.5',
                '-v',"${workflow}:/fixture/sync.yaml:ro",'--entrypoint','/bin/sh',
                'docker.getcollate.io/openmetadata/ingestion:2.0.10@sha256:9e9786c1a9be31f5a9814fa786c0b6d116a2d0bb735656f86eb7ba69734319c6',
                '-c','for n in 1 2 3; do timeout -k 5s 60s metadata ingest -c /fixture/sync.yaml || exit $?; echo verification_sync_completed; done')
            $syncContainer = docker @sync
            Assert-Native 'Start the overlapping metadata connector'
        }
        $startedAt = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
        docker compose @compose -f tests/release/compose.capacity-load.yml run --rm --no-deps `
            -e "AXIOS_CAPACITY_PROFILE=$Profile" -e AXIOS_CAPACITY_PREALLOCATED_VUS -e AXIOS_SOAK_DURATION `
            verify-load run --quiet --summary-export "/results/$label.json" `
            --out "json=/results/$label.ndjson.gz" /workload.js *> "$root/results/$label.log"
        $benchmarkStatus = $LASTEXITCODE
        @{start = $startedAt; end = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()} |
            ConvertTo-Json -Compress | Set-Content -Path "$root/results/$label-window.json" -Encoding utf8
    } finally {
        if ($worker -and !$worker.HasExited) { Stop-Process -Id $worker.Id }
        if ($syncContainer) {
            $syncState = docker inspect --format '{{.State.Running}} {{.State.ExitCode}}' $syncContainer 2>$null
            docker stop -t 8 $syncContainer | Out-Null
            docker logs -t $syncContainer *> "$root/results/$label-metadata-worker.log"
            docker rm $syncContainer | Out-Null
            $syncLog = Get-Content "$root/results/$label-metadata-worker.log" -Raw
            if ($syncLog -match 'Expired token!|Syntax error:') {
                throw "Metadata sync worker failed during $label. Check $root/results/$label-metadata-worker.log"
            }
            if ($syncState -match '^false ' -and $syncLog -notmatch 'verification_sync_completed') {
                throw "Metadata sync worker exited prematurely during $label ($syncState) without completing a sync."
            }
        }
    }

    foreach ($replica in 1, 2) {
        $probe = 'import json, pathlib, urllib.request; root=pathlib.Path(\"/sys/fs/cgroup\"); metrics={n:(root/n).read_text().strip() for n in (\"cpu.stat\",\"memory.current\",\"memory.peak\",\"io.stat\") if (root/n).exists()}; metrics[\"loop\"]=json.load(urllib.request.urlopen(\"http://127.0.0.1:18089/fixture/lag\",timeout=3)); print(json.dumps(metrics))'
        (docker exec "axios-gateway-$replica" python -c $probe) | Set-Content -Path "$root/results/$label-replica-$replica.json" -Encoding utf8
        Assert-Native 'Capture event-loop, resource and I/O counters'
    }
    "$label exit=$benchmarkStatus" | Add-Content -Path "$root/results/comparison-status.log" -Encoding utf8
    Write-Output "$label exit=$benchmarkStatus"
}
