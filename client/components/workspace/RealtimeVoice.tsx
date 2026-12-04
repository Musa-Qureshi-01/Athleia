"use client";

import { useEffect, useRef, useState } from "react";
import type { Room } from "livekit-client";
import { consoleRequest, message, type AssistantMessage } from "@/lib/api";

type Grant = {
  url: string;
  token: string;
  room_id: string;
  session_seconds: number;
};
type Turn = {
  question: string;
  answer: string;
  citations: AssistantMessage["citations"];
  blocked: boolean;
};
type Connection = {
  controller: AbortController;
  room?: Room;
  id?: string;
  timer?: number;
  providerError?: string;
};

function disconnect(connection: Connection | null) {
  if (!connection) return;
  connection.controller.abort();
  clearTimeout(connection.timer);
  void connection.room?.disconnect();
  if (connection.id)
    void consoleRequest("voice/rtc/" + connection.id, {
      method: "DELETE",
    }).catch(() => {});
}

export function RealtimeVoice({
  sessionId,
  disabled,
  onActive,
  onTurn,
}: {
  sessionId: string;
  disabled: boolean;
  onActive: (active: boolean) => void;
  onTurn: (turn: Turn) => void;
}) {
  const [available, setAvailable] = useState(false);
  const [active, setActive] = useState(false);
  const [connected, setConnected] = useState(false);
  const [state, setState] = useState("");
  const [muted, setMuted] = useState(false);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const connection = useRef<Connection | null>(null);
  const output = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    consoleRequest<{ available: boolean }>("voice/rtc/status", {
      signal: controller.signal,
    })
      .then((result) => {
        if (!controller.signal.aborted) setAvailable(result.available);
      })
      .catch(() => {});
    return () => {
      controller.abort();
      const current = connection.current;
      connection.current = null;
      disconnect(current);
    };
  }, []);

  function finish(note: string) {
    const current = connection.current;
    connection.current = null;
    disconnect(current);
    output.current?.replaceChildren();
    setMuted(false);
    setAudioBlocked(false);
    setActive(false);
    setConnected(false);
    onActive(false);
    setState(note);
  }

  async function start() {
    if (connection.current) return;
    const current: Connection = { controller: new AbortController() };
    connection.current = current;
    setActive(true);
    onActive(true);
    setState("Connecting to Axios Voice…");
    try {
      const { Room, RoomEvent, Track, ParticipantKind } = await import(
        "livekit-client"
      );
      const grant = await consoleRequest<Grant>("voice/rtc", {
        method: "POST",
        body: JSON.stringify({ session_id: sessionId || undefined }),
        signal: current.controller.signal,
      });
      current.id = grant.room_id;
      if (connection.current !== current) {
        disconnect(current);
        return;
      }
      const room = new Room();
      current.room = room;
      room.on(RoomEvent.TrackSubscribed, (track, _, participant) => {
        if (
          participant.kind === ParticipantKind.AGENT &&
          track.kind === Track.Kind.Audio
        )
          output.current?.appendChild(track.attach());
      });
      room.on(RoomEvent.TrackUnsubscribed, (track) =>
        track.detach().forEach((element) => element.remove()),
      );
      room.on(RoomEvent.AudioPlaybackStatusChanged, () =>
        setAudioBlocked(!room.canPlaybackAudio),
      );
      room.on(RoomEvent.DataReceived, (data, participant, _, topic) => {
        if (
          connection.current !== current ||
          participant?.kind !== ParticipantKind.AGENT
        )
          return;
        try {
          const payload = JSON.parse(new TextDecoder().decode(data));
          if (topic === "axios.voice.provider") {
            current.providerError =
              payload.stage === "playback"
                ? "Voice playback is unavailable. Read the answer and citations in the transcript."
                : payload.stage === "transcription"
                  ? "Live transcription is unavailable. You can type your question."
                  : "The voice provider is unavailable.";
            setState(current.providerError);
            return;
          }
          if (topic !== "axios.voice.turn") return;
          const turn = payload as Turn;
          if (
            typeof turn.question !== "string" ||
            typeof turn.answer !== "string"
          )
            return;
          onTurn(turn);
          current.providerError = undefined;
          if (turn.blocked) finish(turn.answer);
        } catch {
          /* Ignore malformed data from the room. */
        }
      });
      room.on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
        if (connection.current !== current || current.providerError) return;
        setState(
          speakers.some((speaker) => speaker === room.localParticipant)
            ? "Hearing your question…"
            : speakers.some((speaker) => speaker.kind === ParticipantKind.AGENT)
              ? "Axios is speaking…"
              : "Connected",
        );
      });
      room.on(RoomEvent.Reconnecting, () => setState("Reconnecting…"));
      room.on(RoomEvent.Reconnected, () => setState("Connected"));
      room.on(RoomEvent.Disconnected, () => {
        if (connection.current === current)
          finish(current.providerError || "Realtime session ended.");
      });
      await room.connect(grant.url, grant.token);
      if (connection.current !== current) {
        await room.disconnect();
        return;
      }
      await room.localParticipant.setMicrophoneEnabled(true);
      if (connection.current !== current) {
        await room.disconnect();
        return;
      }
      setConnected(true);
      setState("Connected. Ask a question when ready.");
      setAudioBlocked(!room.canPlaybackAudio);
      current.timer = window.setTimeout(
        () => finish("Realtime session ended."),
        grant.session_seconds * 1000,
      );
    } catch (error) {
      if (connection.current === current) finish(message(error));
    }
  }

  async function toggleMic() {
    const room = connection.current?.room;
    if (!room) return;
    try {
      await room.localParticipant.setMicrophoneEnabled(muted);
      setMuted(!muted);
    } catch (error) {
      setState(message(error));
    }
  }

  if (!available && !active) return null;
  return (
    <section className="ax-panel ax-form" aria-label="Realtime voice">
      <h2>Realtime voice</h2>
      {!active && (
        <p>
          In realtime sessions, Deepgram transcribes your microphone and
          ElevenLabs reads Axios answers aloud.
        </p>
      )}
      <div className="ax-toolbar">
        {active ? (
          <>
            <button
              className="ax-btn"
              type="button"
              disabled={!connected}
              onClick={() => void toggleMic()}
            >
              {muted ? "Unmute microphone" : "Mute microphone"}
            </button>
            <button
              className="ax-btn"
              type="button"
              onClick={() => finish("Realtime session ended.")}
            >
              End realtime session
            </button>
            {audioBlocked && (
              <button
                className="ax-btn"
                type="button"
                onClick={() =>
                  void connection.current?.room
                    ?.startAudio()
                    .catch(() =>
                      setState("Audio playback is blocked by this browser."),
                    )
                }
              >
                Enable playback
              </button>
            )}
          </>
        ) : (
          <button
            className="ax-btn primary"
            type="button"
            disabled={disabled}
            onClick={() => void start()}
          >
            Start realtime session
          </button>
        )}
      </div>
      {state && <p role="status">{state}</p>}
      <div ref={output} />
    </section>
  );
}
