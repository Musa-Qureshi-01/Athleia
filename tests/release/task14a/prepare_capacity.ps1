param(
    [Parameter(Mandatory)][string]$Python,
    [Parameter(Mandatory)][string]$FixtureRoot,
    [Parameter(Mandatory)][string]$VerificationEnvironment
)

$ErrorActionPreference = 'Stop'
$pythonPath = (Resolve-Path -LiteralPath $Python).Path
$verification = (Resolve-Path -LiteralPath $VerificationEnvironment).Path
$root = (New-Item -Path $FixtureRoot -ItemType Directory -Force).FullName
if (Test-Path -LiteralPath "$root/seed-ready") { throw 'Fixture already prepared.' }
New-Item -ItemType Directory -Force "$root/results", "$root/objects" | Out-Null
function Check([string]$step) {
    if ($LASTEXITCODE -ne 0) { throw "$step failed ($LASTEXITCODE)." }
}

$env:COMPOSE_IGNORE_ORPHANS = '1'
$verifyArgs = @('-p','axios','-f','infra/compose.verification.yml','--profile','verify','--env-file',$verification)
docker compose @verifyArgs up -d --wait --wait-timeout 65 *> "$root/verify.log"
Check 'Start the disposable databases'
$identity = docker inspect --format '{{index .Config.Labels "com.docker.compose.project"}}/{{index .Config.Labels "com.docker.compose.service"}}' axios-verify-postgres-1
if ($identity -ne 'axios/verify-postgres') { throw 'Disposable database label mismatch.' }
$line = Get-Content -LiteralPath $verification | Where-Object {$_ -like 'AXIOS_VERIFY_POSTGRES_PASSWORD=*'}
$password = $line.Substring('AXIOS_VERIFY_POSTGRES_PASSWORD='.Length)
if ($password -notmatch '^[a-f0-9]{32,}$') { throw 'Expected the generated disposable database password.' }
$env:AXIOS_MIGRATION_DSN = "postgresql://postgres:${password}@127.0.0.1:56423/axios_capacity"
Set-Content -LiteralPath "$root/admin-dsn" -Value $env:AXIOS_MIGRATION_DSN -NoNewline
$latest = (Get-ChildItem database/migrations -Filter '*.sql' | Sort-Object Name | Select-Object -Last 1).Name
& $pythonPath database/release_migrate.py --through $latest *> "$root/migrations.log"
Check 'Apply release migrations'
& $pythonPath database/release_migrate.py --through $latest *> "$root/migration-replay.log"
Check 'Replay release migrations'

$env:AXIOS_CAPACITY_ROOT = $root
& $pythonPath tests/release/capacity_fixture.py prepare *> "$root/prepare.log"
Check 'Generate the signed disposable identities'
$env:AXIOS_GATEWAY_ENV_FILE = "$root/gateway.env"
$env:AXIOS_OPERATOR_SECRET_FILE = "$root/metrics-operator"
$env:AXIOS_GRAFANA_PASSWORD_FILE = "$root/grafana-password"
$env:AXIOS_EDGE_PORT = '58081'
$env:AXIOS_GRAFANA_PORT = '58301'
$env:AXIOS_CONSOLE_IMAGE = 'axios-task13-console:verify'
$env:AXIOS_GATEWAY_IMAGE = 'axios-task14a-gateway:verify'
$compose = @('-p','axios','-f','infra/compose.release.yml','-f','infra/compose.observability.yml','-f','tests/release/compose.capacity.yml')
docker compose @compose up -d --scale gateway=2 --no-build --wait --wait-timeout 85 *> "$root/gateway.log"
Check 'Start the fixture gateway'
$env:AXIOS_WORKER_DSN = (Get-Content -LiteralPath "$root/worker-dsn" -Raw).Trim()
if ($env:AXIOS_WORKER_DSN -notmatch '^postgresql://capacity_worker:[a-f0-9]+@127\.0\.0\.1:56423/axios_capacity$') {
    throw 'Expected the disposable worker credential.'
}
$env:PYTHONPATH = $PWD.Path
$env:ENVIRONMENT = 'staging'
$env:AXIOS_INDEX_CONCURRENCY = '2'
$env:AXIOS_OBJECT_BACKEND = 'local'
$env:AXIOS_OBJECT_BUCKET = 'capacity'
$env:AXIOS_PRIVATE_OBJECT_ROOT = "$root/objects"
$worker = Start-Process -FilePath $pythonPath -ArgumentList '-m','shared.knowledge.worker' -WindowStyle Hidden -PassThru -RedirectStandardError "$root/seed-worker.log"
try {
    & $pythonPath tests/release/capacity_fixture.py seed *> "$root/documents.log"
    Check 'Upload the fixture documents'
    for ($i=0; $i -lt 90; $i++) {
        $count = docker exec axios-verify-postgres-1 psql -U postgres -d axios_capacity -Atqc @'
select count(*) from knowledge.documents d
join knowledge.versions v on v.id=d.active_version
where d.lifecycle='active' and v.state='indexed' and exists (
    select from knowledge.chunks c
    where c.version_id=v.id and c.generation=v.active_generation
)
'@
        if ($count -eq '120') { break }
        Start-Sleep -Seconds 2
    }
    if ($count -ne '120') { throw "Expected 120 indexed fixture documents, saw $count." }
} finally {
    if (!$worker.HasExited) { Stop-Process -Id $worker.Id }
}
docker compose @compose stop edge gateway *> "$root/seed-stop.log"
Check 'Stop the fixture gateway'
docker exec axios-verify-postgres-1 createdb -U postgres -T axios_capacity capacity_seed
Check 'Snapshot the indexed fixture'
New-Item -Path "$root/seed-ready" -ItemType File | Out-Null
