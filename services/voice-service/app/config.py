"""Server-only Voice provider settings shared by the API and agent worker."""

import os
from pathlib import Path
from urllib.parse import urlsplit

from dotenv import dotenv_values

ENV_FILE = Path(__file__).resolve().parents[1] / ".env"
AGENT = "axios-voice"
REQUIRED = (
    "LIVEKIT_URL",
    "LIVEKIT_API_KEY",
    "LIVEKIT_API_SECRET",
    "DEEPGRAM_API_KEY",
    "ELEVENLABS_API_KEY",
    "ELEVENLABS_VOICE_ID",
)
ROOM_PREFIX = "axios-voice-"
PARTICIPANT = "axios-caller"
MAX_ROOM_SECONDS = 900


def load():
    file_values = (
        dotenv_values(ENV_FILE, interpolate=False) if ENV_FILE.is_file() else {}
    )

    def read(name, default=""):
        return (os.getenv(name) or file_values.get(name) or default).strip()

    return {
        **{name: read(name) for name in REQUIRED},
        "DEEPGRAM_STT_MODEL": read("DEEPGRAM_STT_MODEL", "nova-3"),
        "ELEVENLABS_TTS_MODEL": read("ELEVENLABS_TTS_MODEL", "eleven_flash_v2_5"),
    }


def problems(values):
    missing = [name for name in REQUIRED if not values[name]]
    if not missing:
        try:
            url = urlsplit(values["LIVEKIT_URL"])
            secure = url.scheme == "wss" or (
                url.scheme == "ws" and url.hostname in {"localhost", "127.0.0.1", "::1"}
            )
            if (
                not secure
                or not url.hostname
                or url.username
                or url.password
                or url.query
                or url.fragment
            ):
                missing.append("LIVEKIT_URL (use wss or loopback ws)")
            _ = url.port
        except ValueError:
            missing.append("LIVEKIT_URL (invalid)")
    if len(os.getenv("AXIOS_SERVICE_KEY_VOICE", "")) < 32:
        missing.append("AXIOS_SERVICE_KEY_VOICE (backend only)")
    return missing
