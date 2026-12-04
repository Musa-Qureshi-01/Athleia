# Run realtime Axios Voice locally

Put provider settings in `services/voice-service/.env`. This backend-only file is ignored by Git. Keep the credentials in that file. The committed `.env.example` lists the variable names and model defaults.

| Variable | Local value |
| --- | --- |
| `LIVEKIT_URL` | `ws://localhost:7880` |
| `LIVEKIT_API_KEY` | Your local LiveKit signing key identifier |
| `LIVEKIT_API_SECRET` | A private local signing secret of at least 32 characters |
| `DEEPGRAM_API_KEY` | Your Deepgram credential |
| `DEEPGRAM_STT_MODEL` | `nova-3` |
| `ELEVENLABS_API_KEY` | Your ElevenLabs credential |
| `ELEVENLABS_VOICE_ID` | The ElevenLabs voice ID available to that credential |
| `ELEVENLABS_TTS_MODEL` | `eleven_flash_v2_5` |

For the local server, you choose the LiveKit key and secret. The same values are supplied to the local server, token issuer, and agent. Starting these services requires Docker Desktop, the Axios PostgreSQL and Redis stack, and the Axios gateway and Console. The gateway reads its independent `AXIOS_SERVICE_KEY_VOICE` from `gateway/.env`. The launcher creates a value when it is missing. Restart a pre-existing gateway after that one-time creation so it loads the credential.

From the repository root in PowerShell, with the existing Axios runtime running:

```powershell
.\infra\start-voice.ps1
```

The launcher validates the required values, starts the loopback Voice API, and starts LiveKit and the agent worker in Docker. It checks the worker health through the private Voice API. It does not deploy to LiveKit Cloud. On hosts that allow the native LiveKit Agents libraries, the worker can also run inside the Voice Python environment from `services/voice-service` with `python -m app.agent start`. Windows Application Control blocked native BlingFire loading on this workstation, so use the Linux Docker worker here.

Open `http://localhost:3000/workspace/voice` in a signed-in Axios workspace. Select **Start realtime session**, grant microphone access, and ask about an indexed document you can read. Check the transcript and cited version. Speak while Axios is answering to exercise Silero interruption, then mute and end the session. With transcript retention off, reopening Voice starts a temporary conversation. To retain transcripts, select a retention period and start a saved conversation before entering realtime mode.

```powershell
docker compose --env-file services/voice-service/.env -f infra/compose.voice.yml ps
docker compose --env-file services/voice-service/.env -f infra/compose.voice.yml logs --tail 60 voice-agent
curl.exe -sS -o NUL -w '%{http_code}' http://127.0.0.1:8000/api/v1/voice/rtc/status
```

The status endpoint returns HTTP 401 without an Axios session. A signed-in caller with Assistant query permission receives an availability flag. LiveKit signaling and media are published only on localhost. The standalone Loopback API uses port 8012. The agent health port is 8013 and is not used by browsers.

The agent uses LiveKit Agents 1.4.6 and the matching Deepgram, ElevenLabs and Silero plugin releases. The browser uses LiveKit Client 2.26.2. Microphone audio is sent to Deepgram and spoken answer text to ElevenLabs for the selected realtime session. LiveKit session recording is disabled. Review each provider's data handling requirements before using sensitive material. [LiveKit Agents](https://docs.livekit.io/agents/) · [Deepgram plugin](https://docs.livekit.io/agents/models/stt/deepgram/) · [Self-hosted agents](https://docs.livekit.io/deploy/custom/deployments/)

## Authorization and lifecycle

`POST /api/v1/voice/rtc` checks the Assistant entitlement, query permission, scope and optional saved-session ownership. It issues a room-scoped, microphone-only participant token with a lifetime of at most 120 seconds. Room names are random. Redis holds an opaque room binding to the verified Axios session and workspace for at most 15 minutes. The agent sends recognized questions to the Voice service bridge using its private credential. Every turn revalidates the Axios identity, workspace, permissions, entitlement and quota before it can retrieve evidence. The bridge uses the existing Voice answer path, which reuses the authorized Assistant and read-only MCP search. It never issues agent-side write grants.

Answers and citations are sent only to the authorized room participant. The agent uses VAD to interrupt playback, and ElevenLabs streams the resulting audio. Axios reasoning returns the completed answer before synthesis starts. Ending the session disconnects the microphone and attempts to erase the Redis binding immediately. Its short TTL and the agent's 15-minute limit cover disconnects where the browser cannot reach the gateway. A revoked account is checked before processing the next turn.

## Verification on this workstation

- Docker built the Python agent and ran LiveKit 1.13.9. The worker registered as `axios-voice` and reached the local Axios gateway through Docker Desktop.
- Two Chrome participants connected from the localhost Console origin. A synthetic microphone track published by one participant was received by the other.
- The token signer issued a verifiable room-scoped microphone grant with the named agent dispatch. Gateway tests covered viewer denial, missing service authentication, replay, cross-account room deletion, and use after room closure.
- Silero, Deepgram and ElevenLabs adapters initialized with fixture configuration. Provider transcription, synthesis and spoken interruption need a live run with the actual credentials.
