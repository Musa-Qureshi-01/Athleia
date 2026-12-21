# Voice service and agent

The Voice API handles recorded transcription and room setup. A separate LiveKit agent runs the realtime conversation.

## Trace a realtime turn

```flow
One spoken turn after room setup. The agent also sends citation data through the room.
client|Browser|Microphone track
WebRTC · LiveKit room
service|Voice agent|Silero voice activity detection
Deepgram STT · streaming audio
external|Deepgram|Speech recognition
Transcript · final utterance
service|Voice agent|Room and turn identifiers
HTTP · delegated question
module|Gateway|Authorize, retrieve and answer
HTTP · answer and citations
service|Voice agent|Request speech synthesis
ElevenLabs TTS · answer text
external|ElevenLabs|Synthesized audio
Audio stream · agent publishes to LiveKit
client|Browser|WebRTC playback
```

The gateway requests a room token from the Voice API and keeps a short-lived binding in Redis. On each agent turn it verifies the binding and rechecks authorization. Ended rooms and expired sessions cannot continue.

## Compare recorded questions

For a recording, the gateway forwards audio over HTTP to the private Voice API. It checks the audio and runs a local faster-whisper model. The user reviews the transcript before sending it. No LiveKit room is required for this path.

Temporary questions use authorized search. Saved turns use the conversation path. Voice can fall back to related excerpts when inference returns an unavailable response. Check [speech providers](/docs/voice-setup) and [retention settings](/docs/voice) separately.
