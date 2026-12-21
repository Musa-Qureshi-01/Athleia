# WebRTC voice sessions

The console uses HTTP for room access and LiveKit for signaling, WebRTC audio and data packets. Ordinary [assistant chat](/api-reference/send-message) returns a single JSON response. There is no separate public chat event stream or raw WebSocket contract.

## Establish a session

Check [voice availability](/api-reference/get-voice-status) first. A false result means voice is unavailable. [Open a room](/api-reference/open-room) with an empty object or an existing voice session ID. The room is bound to the current user and workspace.

```flow
The signaling URL and credential come from the room response. Audio stays on the media connection.
client|Console → gateway|HTTPS POST /api/v1/voice/rtc
200 with url, token, room_id and session_seconds
service|Console → LiveKit|Connect with the short-lived token
WebRTC microphone and remote audio tracks
external|Voice agent → participant|Reliable JSON data packets
disconnect or session deadline
client|Console → gateway|HTTPS DELETE /api/v1/voice/rtc/{room}
```

Join promptly. Token validity is capped at 120 seconds. The room binding lasts at most 900 seconds and cannot outlive the current session. Allow microphone access and handle browser playback restrictions. Keep room credentials in memory.

## Data packets

Decode UTF-8 JSON from the agent for the current room. The `axios.voice.turn` topic delivers a completed turn. This illustrative packet shows an answer without sources.

```json
{
  "question": "Where is the Juniper log?",
  "answer": "I did not find enough accessible evidence to answer that question.",
  "citations": [],
  "blocked": false,
  "reasoning_ms": 184
}
```

The two text fields are strings. `reasoning_ms` is elapsed processing time in milliseconds. Up to eight citations identify the document, version and chunk with `document_id`, `version_id` and `chunk_id`. They can include `source_title`, `page` and `snippet`. The boolean `blocked` signals an access failure that ends the turn and shuts down the agent.

A nonrecoverable provider failure publishes `axios.voice.provider` with a `stage` of `playback`, `transcription` or `voice`. For example, the client can keep the transcript visible after this packet.

```json
{"stage":"playback"}
```

## Reconnect and close

LiveKit reports `Reconnecting`, `Reconnected` and `Disconnected` to the console. Pause interaction during reconnection. There is no application event replay cursor. On final disconnect, blocked access, expiry or explicit stop, release microphone tracks, disconnect the media client and [close the room](/api-reference/close-room). Request a new room to start again.
