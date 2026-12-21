# Speech providers

Recorded transcription uses a local model. Realtime calls require a LiveKit server, a voice agent and provider credentials.

## Prepare recorded speech

Install the Voice API dependencies from `services/voice-service/requirements.txt` in an isolated environment. Set `AXIOS_VOICE_MODEL_DIR` to a compatible faster-whisper directory containing `model.bin`. Match `AXIOS_SERVICE_KEY_VOICE` with the gateway. Enable the optional API with `AXIOS_ENABLE_VOICE` set to `1` and `AXIOS_VOICE_PYTHON` pointing to that interpreter.

Test a short recording in [Voice](/docs/voice). An API process can be running while its transcription model is unavailable.

## Start realtime voice locally

On Windows, prepare the local stack, Docker and uv. The launcher can create `.venv-voice` and install the RTC dependencies. Fill the ignored `services/voice-service/.env` using its example. Set `LIVEKIT_URL` to `ws://localhost:7880` for the local server. Configure matching `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET`, plus `DEEPGRAM_API_KEY`, `ELEVENLABS_API_KEY` and `ELEVENLABS_VOICE_ID`.

```powershell
.\infra\start-voice.ps1
docker compose --env-file services/voice-service/.env -f infra/compose.voice.yml ps
```

The launcher can create the gateway's voice credential if missing. Restart an existing gateway after that change. Confirm the server and agent are up, then start a session. Check microphone permission, agent availability and provider credentials independently. [Voice architecture](/docs/speech) shows which providers receive audio and text.
