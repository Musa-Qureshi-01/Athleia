"""Bounded live provider probes. Only synthetic text/audio goes to speech APIs."""

import json
from pathlib import Path
import re
from time import perf_counter

from dotenv import dotenv_values
import httpx


def run():
    identity = dotenv_values(".env", interpolate=False)
    voice = dotenv_values("services/voice-service/.env", interpolate=False)
    result = {}
    with httpx.Client(timeout=12, trust_env=False, follow_redirects=False) as client:
        for name in ("ORGANIZATIONAL", "EVOLUTION"):
            key = identity.get(f"WORKOS_{name}_CLIENT_ID") or ""
            if not re.fullmatch(r"client_[A-Za-z0-9]+", key):
                result[f"workos_{name.lower()}"] = {"configuration": "missing"}
                continue
            try:
                reply = client.get(f"https://api.workos.com/user_management/{key}/.well-known/openid-configuration")
                result[f"workos_{name.lower()}"] = {"status": reply.status_code,
                                                    "secure_jwks": reply.is_success and reply.json().get("jwks_uri", "").startswith("https://")}
            except (httpx.HTTPError, ValueError) as error:
                result[f"workos_{name.lower()}"] = {"error": type(error).__name__}
        result["distinct_workos_clients"] = bool(identity.get("WORKOS_ORGANIZATIONAL_CLIENT_ID")) and (
            identity.get("WORKOS_ORGANIZATIONAL_CLIENT_ID") != identity.get("WORKOS_EVOLUTION_CLIENT_ID")
        )
        token = voice.get("ELEVENLABS_API_KEY")
        voice_id = voice.get("ELEVENLABS_VOICE_ID") or ""
        speech_key = voice.get("DEEPGRAM_API_KEY")
        if token and re.fullmatch(r"[A-Za-z0-9]+", voice_id):
            headers = {"xi-api-key": token}
            first = None
            audio = bytearray()
            try:
                started = perf_counter()
                with client.stream(
                    "POST", f"https://api.elevenlabs.io/v1/text-to-speech/{voice_id}/stream",
                    params={"output_format": "mp3_44100_128"}, headers=headers,
                    json={"text": "In this test, inspect pump P one oh one.", "model_id": voice.get("ELEVENLABS_TTS_MODEL") or "eleven_flash_v2_5"},
                ) as reply:
                    status = reply.status_code
                    if reply.is_success:
                        for chunk in reply.iter_bytes():
                            if first is None:
                                first = round((perf_counter() - started) * 1000, 1)
                            audio.extend(chunk)
                            if len(audio) > 1_000_000:
                                break
                    result["elevenlabs_tts"] = {"status": status, "bytes": len(audio),
                                                "first_audio_ms": first, "total_ms": round((perf_counter() - started) * 1000, 1)}
            except httpx.HTTPError as error:
                result["elevenlabs_tts"] = {"error": type(error).__name__}
            try:
                subscription = client.get("https://api.elevenlabs.io/v1/user/subscription", headers=headers)
                result["elevenlabs_subscription"] = {"status": subscription.status_code}
                if subscription.is_success:
                    result["elevenlabs_subscription"]["tier"] = subscription.json().get("tier")
            except (httpx.HTTPError, ValueError) as error:
                result["elevenlabs_subscription"] = {"error": type(error).__name__}
            if audio and speech_key:
                try:
                    started = perf_counter()
                    reply = client.post(
                        "https://api.deepgram.com/v1/listen", params={"model": voice.get("DEEPGRAM_STT_MODEL") or "nova-3"},
                        headers={"Authorization": "Token " + speech_key, "Content-Type": "audio/mpeg"}, content=bytes(audio),
                    )
                    result["deepgram_stt"] = {"status": reply.status_code, "total_ms": round((perf_counter() - started) * 1000, 1)}
                    if reply.is_success:
                        transcript = reply.json()["results"]["channels"][0]["alternatives"][0]["transcript"]
                        result["deepgram_stt"]["transcript"] = transcript
                except (httpx.HTTPError, KeyError, ValueError) as error:
                    result["deepgram_stt"] = {"error": type(error).__name__}
    Path("tmp/task14a/providers.json").write_text(json.dumps(result, indent=2), encoding="utf-8")
    print(json.dumps(result))


if __name__ == "__main__":
    run()
