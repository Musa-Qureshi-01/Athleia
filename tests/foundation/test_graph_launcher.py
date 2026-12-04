"""Exercise startup credential boundaries without launching the service stack."""

import os
import runpy
import shutil
import subprocess
from pathlib import Path

import pytest


ROOT = Path(__file__).resolve().parents[2]


def test_graph_secrets_reach_only_knowledge(tmp_path, monkeypatch):
    launcher = tmp_path / "run_services.py"
    shutil.copyfile(ROOT / "run_services.py", launcher)
    private = {"AXIOS_GRAPH_DSN", "AXIOS_NEO4J_URI", "AXIOS_NEO4J_PASSWORD"}
    for key in private:
        monkeypatch.setenv(key, "dummy-graph-setting")
    config = runpy.run_path(str(launcher))
    directories = [svc["dir"] for svc in config["SERVICES"]]
    directories.extend([tmp_path / "client", tmp_path / "knowledge-worker"])
    for directory in directories:
        env = config["service_environment"](directory)
        assert private.intersection(env) == (
            private if directory.name == "knowledge-service" else set()
        )


def test_importing_auth_does_not_export_graph_credentials(tmp_path, monkeypatch):
    import dotenv

    config = tmp_path / ".env"
    config.write_text(
        "AXIOS_NEO4J_PASSWORD=graph-only\nAUTH_PORT=18008\n", encoding="utf8"
    )
    monkeypatch.setattr(dotenv, "find_dotenv", lambda: str(config))
    monkeypatch.delenv("AXIOS_NEO4J_PASSWORD", raising=False)
    monkeypatch.delenv("AUTH_PORT", raising=False)
    auth = runpy.run_path(str(ROOT / "shared/auth/config.py"))["settings"]
    assert auth.PORT == 18008
    assert "AXIOS_NEO4J_PASSWORD" not in os.environ


@pytest.mark.skipif(os.name != "nt", reason="Windows launcher")
def test_windows_launcher_delegates_to_supervisor():
    script = """
    $env:AXIOS_PYTHON = 'fixture-python'
    function Start-Process($FilePath, $ArgumentList, $WorkingDirectory, $WindowStyle, [switch]$PassThru) {
        if ($FilePath -ne 'fixture-python' -or $WindowStyle -ne 'Hidden') { throw 'Unexpected process' }
        $target = Join-Path (Get-Location) 'run_services.py'
        if ($ArgumentList.Trim('"') -ne $target -or $WorkingDirectory -ne (Get-Location).Path) {
            throw 'Unexpected supervisor or working directory'
        }
        [pscustomobject]@{Id = 42}
    }
    & ./start-services.ps1
    """
    result = subprocess.run(
        ["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", script],
        cwd=ROOT,
        capture_output=True,
        text=True,
    )
    assert result.returncode == 0, result.stderr
    assert "PID 42" in result.stdout
