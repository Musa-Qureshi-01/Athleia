import os
import sys
import time
import signal
import socket
import subprocess
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent

# Load .env file
env_file = ROOT_DIR / ".env"
if env_file.exists():
    with open(env_file, "r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                key, val = line.split("=", 1)
                os.environ[key.strip()] = val.strip()

# Ensure Database URLs are propagated if not specifically set
db_url = os.environ.get("DATABASE_URL", "")
if db_url:
    os.environ.setdefault("AUTH_DATABASE_URL", db_url)
    os.environ.setdefault("NOTIFICATION_DATABASE_URL", db_url)
    os.environ.setdefault("ASSISTANT_DATABASE_URL", db_url)

PYTHON_EXE = os.environ.get("AXIOS_PYTHON") or sys.executable

SERVICES = [
    {
        "name": "Retrieval & Semantic Search Service",
        "dir": ROOT_DIR / "services" / "retrievel-service",
        "port": 8001,
    },
    {
        "name": "Industrial AI Reasoning Service",
        "dir": ROOT_DIR / "services" / "reasoning-service",
        "port": 8002,
    },
    {
        "name": "Document Ingestion Intelligence Service",
        "dir": ROOT_DIR / "services" / "Ingestion-service",
        "port": 8003,
    },
    {
        "name": "Knowledge Graph & Asset Service",
        "dir": ROOT_DIR / "services" / "knowledge-service",
        "port": 8005,
    },
    {
        "name": "Safety Compliance & Audit Service",
        "dir": ROOT_DIR / "services" / "compliance-service",
        "port": 8006,
    },
    {
        "name": "Predictive Maintenance Service",
        "dir": ROOT_DIR / "services" / "maintenance-service",
        "port": 8007,
    },
    {
        "name": "Identity & Access Auth Service (WorkOS Dual Auth)",
        "dir": ROOT_DIR / "shared" / "auth",
        "port": 8008,
    },
    {
        "name": "Workforce AI Assistant Service",
        "dir": ROOT_DIR / "services" / "assistant-service",
        "port": 8010,
    },
    {
        "name": "Central API Gateway (Integrations, Issues and Notifications)",
        "dir": ROOT_DIR / "gateway",
        "port": 8000,
    },
]

if os.getenv("AXIOS_ENABLE_MCP") == "1":
    SERVICES.append({"name": "Axios MCP Gateway", "dir": ROOT_DIR / "services" / "mcp-service", "port": 8011})
if os.getenv("AXIOS_ENABLE_VOICE") == "1":
    SERVICES.append({"name": "Axios Voice Transcription", "dir": ROOT_DIR / "services" / "voice-service", "port": 8012})

def service_environment(directory):
    env = os.environ.copy()
    name = {"retrievel-service":"retrieval","Ingestion-service":"ingestion"}.get(
        directory.name, directory.name.removesuffix("-service"))
    if name in {"mcp","voice"}:
        safe = {"SYSTEMROOT","WINDIR","COMSPEC","PATH","PATHEXT","TEMP","TMP","USERPROFILE",
                "LOCALAPPDATA","APPDATA","SSL_CERT_FILE","REQUESTS_CA_BUNDLE"}
        prefix = "AXIOS_MCP_" if name=="mcp" else "AXIOS_VOICE_"
        env = {k:v for k,v in env.items() if k.upper() in safe or k.startswith(prefix)
               or name=="voice" and k=="AXIOS_SERVICE_KEY_VOICE"}
        env["PYTHONPATH"] = str(directory)
        return env
    if name == "knowledge-worker":
        allowed = {"AXIOS_WORKER_DSN","AXIOS_OBJECT_BACKEND","AXIOS_OBJECT_BUCKET","AXIOS_PRIVATE_OBJECT_ROOT","AXIOS_NOTIFICATION_EMAIL_ENABLED",
                   "SYSTEMROOT","WINDIR","COMSPEC","PATH","PATHEXT","TEMP","TMP","HOME","USERPROFILE",
                   "LOCALAPPDATA","APPDATA","SSL_CERT_FILE","REQUESTS_CA_BUNDLE","ENVIRONMENT"}
        env = {k:v for k,v in env.items() if k.upper() in allowed or k.startswith(("AWS_","AXIOS_EMBEDDING_","AXIOS_PARSER_","AXIOS_INDEX_","AXIOS_SMTP_","DOCKER_"))}
        env["PYTHONPATH"] = str(ROOT_DIR)
        return env
    for key in list(env):
        if key.startswith("AXIOS_SMTP_"):
            env.pop(key)
            continue
        if name != "gateway" and key.startswith("AXIOS_CONNECT_"):
            env.pop(key)
            continue
        if name != "knowledge" and (key.startswith("AXIOS_NEO4J_") or key in {"AXIOS_GRAPH_DSN","AXIOS_GRAPH_OLLAMA_MODEL"}):
            env.pop(key)
            continue
        if name=="client" and (key.startswith("AWS_") or key.startswith("AXIOS_KNOWLEDGE_")):
            env.pop(key)
            continue
        if key in {"AXIOS_MIGRATION_DSN", "AXIOS_WORKER_DSN"} or (name != "gateway" and (key.startswith("AXIOS_OBJECT_") or key in {"AXIOS_PRIVATE_OBJECT_ROOT","AXIOS_KNOWLEDGE_MONITOR_DSN"})):
            env.pop(key)
        elif name != "gateway" and (key.startswith("WORKOS_") or key in {"AXIOS_OPERATOR_KEY","AXIOS_RUNTIME_DSN","AXIOS_REDIS_URL"}):
            env.pop(key)
        elif name != "gateway" and key.startswith("AXIOS_SERVICE_KEY_") and key != "AXIOS_SERVICE_KEY_"+name.upper():
            env.pop(key)
    env["PYTHONPATH"] = os.pathsep.join((str(ROOT_DIR), str(directory), env.get("PYTHONPATH", "")))
    return env


def is_port_open(port: int, host: str = "127.0.0.1") -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.settimeout(0.5)
        return s.connect_ex((host, port)) == 0

def main():
    print("=" * 70)
    print("  Axios.ai — Microservice Orchestration Manager")
    print("=" * 70)

    processes = []

    def shutdown(signum=None, frame=None):
        print("\nStopping all services...")
        for p, svc in processes:
            try:
                p.terminate()
            except Exception:
                pass
        time.sleep(1)
        for p, svc in processes:
            try:
                p.kill()
            except Exception:
                pass
        print("All services stopped.")
        sys.exit(0)

    signal.signal(signal.SIGINT, shutdown)
    signal.signal(signal.SIGTERM, shutdown)

    logs_dir = ROOT_DIR / "logs"
    logs_dir.mkdir(exist_ok=True)

    # Launch each backend microservice
    for svc in SERVICES:
        name = svc["name"]
        cwd = svc["dir"]
        port = svc["port"]
        slug = f"port_{port}"
        svc["log_file"] = logs_dir / f"{slug}.log"

        if is_port_open(port):
            print(f"[*] Port {port} ({name}) is already listening.")
            continue

        print(f"[+] Starting {name} on port {port}...")
        cmd = [
            os.getenv({"mcp-service":"AXIOS_MCP_PYTHON","voice-service":"AXIOS_VOICE_PYTHON"}.get(cwd.name,"AXIOS_PYTHON")) or PYTHON_EXE,
            "-m",
            "uvicorn",
            "app.main:app",
            "--host",
            "0.0.0.0" if svc["dir"].name=="gateway" else "127.0.0.1",
            "--port",
            str(port),
        ]
        
        log_f = open(svc["log_file"], "w", encoding="utf-8")
        svc_env = service_environment(cwd)
        proc = subprocess.Popen(
            cmd,
            cwd=str(cwd),
            env=svc_env,
            stdout=log_f,
            stderr=log_f,
        )
        processes.append((proc, svc))

    if os.getenv("AXIOS_WORKER_DSN"):
        log_path = logs_dir / "knowledge_worker.log"
        worker_dir = ROOT_DIR / "knowledge-worker"
        cmd = [PYTHON_EXE, "-m", "shared.knowledge.worker"]
        with log_path.open("a",encoding="utf-8") as worker_log:
            proc = subprocess.Popen(cmd,cwd=ROOT_DIR,env=service_environment(worker_dir),stdout=worker_log,stderr=worker_log)
        processes.append((proc, {"name":"Knowledge worker","dir":ROOT_DIR,"port":"worker",
                                 "worker":True,"log_file":log_path}))

    # Check & launch frontend on port 3000
    if not is_port_open(3000):
        print("[+] Starting Web Client Frontend on port 3000...")
        client_dir = ROOT_DIR / "client"
        client_log = open(logs_dir / "port_3000.log", "w", encoding="utf-8")
        client_proc = subprocess.Popen(
            "npm run dev",
            cwd=str(client_dir),
            shell=True,
            env=service_environment(client_dir),
            stdout=client_log,
            stderr=client_log,
        )
        processes.append((client_proc, {"name": "Web Client Frontend", "dir": client_dir, "port": 3000, "is_npm": True, "log_file": logs_dir / "port_3000.log"}))
    else:
        print("[*] Port 3000 (Web Client Frontend) is already listening.")

    # Wait for services to initialize
    print("\nWaiting for services to initialize...")
    for _ in range(15):
        all_ready = all(is_port_open(svc["port"]) for svc in SERVICES)
        if all_ready:
            break
        time.sleep(1)

    # Check status
    print("\n" + "=" * 70)
    print(f"{'PORT':<8} {'SERVICE NAME':<45} {'STATUS'}")
    print("-" * 70)
    
    # Also check frontend on port 3000
    client_status = "ONLINE (Listening)" if is_port_open(3000) else "OFFLINE"
    print(f"{'3000':<8} {'Web Client Frontend':<45} {client_status}")

    for svc in SERVICES:
        port = svc["port"]
        name = svc["name"]
        status = "ONLINE (Listening)" if is_port_open(port) else "STARTING / OFFLINE"
        print(f"{port:<8} {name:<45} {status}")

    print("=" * 70)
    print("All backend services and API Gateway are running in background.")
    print("Press Ctrl+C to stop all services.")

    # Keep alive and monitor (with crash-loop protection)
    restart_history: dict[str, list[float]] = {}
    while True:
        time.sleep(5)
        now = time.monotonic()
        for p, svc in list(processes):
            poll = p.poll()
            if poll is not None:
                key = f"{svc['name']}:{svc['port']}"
                history = [t for t in restart_history.get(key, []) if now - t < 60]
                if len(history) >= 3:
                    print(f"[!] Error: {svc['name']} (Port {svc['port']}) crashed {len(history)} times in 60s (last code {poll}). Stopping restarts.")
                    processes.remove((p, svc))
                    continue
                history.append(now)
                restart_history[key] = history
                print(f"[!] Warning: {svc['name']} (Port {svc['port']}) exited with code {poll}. Restarting...")
                if svc.get("worker"):
                    cmd = [PYTHON_EXE, "-m", "shared.knowledge.worker"]
                    shell = False
                elif svc.get("is_npm"):
                    cmd = "npm run dev"
                    shell = True
                else:
                    cmd = [
                        PYTHON_EXE,
                        "-m",
                        "uvicorn",
                        "app.main:app",
                        "--host",
                        "0.0.0.0" if svc["dir"].name=="gateway" else "127.0.0.1",
                        "--port",
                        str(svc["port"]),
                    ]
                    shell = False
                log_f = open(svc.get("log_file", logs_dir / f"port_{svc['port']}.log"), "a", encoding="utf-8")
                svc_env = service_environment(ROOT_DIR / "knowledge-worker" if svc.get("worker") else svc["dir"])
                new_p = subprocess.Popen(
                    cmd,
                    cwd=str(svc["dir"]),
                    shell=shell,
                    env=svc_env,
                    stdout=log_f,
                    stderr=log_f,
                )
                processes.remove((p, svc))
                processes.append((new_p, svc))

if __name__ == "__main__":
    main()
