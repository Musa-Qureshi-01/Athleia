"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Mic, Square, Volume2 } from "lucide-react";
import {
  consoleRequest,
  message,
  type AssistantMessage,
  type AssistantReply,
} from "@/lib/api";
import { PageTitle } from "./ConsoleUI";
import { RealtimeVoice } from "./RealtimeVoice";

type Session = { id: string; expires_at: string };
type Phase =
  | "idle"
  | "connecting"
  | "recording"
  | "transcribing"
  | "answering"
  | "speaking";
const STATUS: Record<Phase, string> = {
  idle: "",
  connecting: "Waiting for microphone…",
  recording: "Recording · up to 30 seconds",
  transcribing: "Transcribing…",
  answering: "Looking up workspace sources…",
  speaking: "Reading the answer aloud…",
};

export function VoiceDesk() {
  const [available, setAvailable] = useState(false);
  const [draft, setDraft] = useState("");
  const [turns, setTurns] = useState<AssistantMessage[]>([]);
  const [phase, setPhase] = useState<Phase>("idle");
  const [notice, setNotice] = useState("");
  const [sessions, setSessions] = useState<Session[]>([]);
  const [retention, setRetention] = useState<number>();
  const [selected, setSelected] = useState("");
  const [managing, setManaging] = useState(false);
  const [readAloud, setReadAloud] = useState(false);
  const [realtime, setRealtime] = useState(false);
  const active = useRef<AbortController | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const micTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const speech = useRef<SpeechSynthesisUtterance | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    consoleRequest<{ transcription: boolean }>("voice/status", options)
      .then((result) => setAvailable(result.transcription))
      .catch(() => {});
    Promise.all([
      consoleRequest<{ retain_days: number }>("voice/preferences", options),
      consoleRequest<Session[]>("voice/sessions", options),
    ])
      .then(([prefs, saved]) => {
        if (!controller.signal.aborted) {
          setRetention(prefs.retain_days);
          setSessions(saved);
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) setNotice(message(error));
      });
    return () => {
      controller.abort();
      active.current?.abort();
      if (micTimer.current) clearTimeout(micTimer.current);
      if (recorder.current?.state === "recording") recorder.current.stop();
      recorder.current?.stream.getTracks().forEach((track) => track.stop());
      if (speech.current) {
        speech.current.onend = speech.current.onerror = null;
        window.speechSynthesis?.cancel();
      }
    };
  }, []);

  function stop() {
    active.current?.abort();
    if (recorder.current?.state === "recording") recorder.current.stop();
    if (speech.current) {
      speech.current.onend = speech.current.onerror = null;
      speech.current = null;
      window.speechSynthesis?.cancel();
    }
    setPhase("idle");
  }

  function speak(content: string) {
    stop();
    const browser = window.speechSynthesis;
    const voices =
      browser?.getVoices().filter((voice) => voice.localService) ?? [];
    const voice =
      voices.find((item) => item.default && item.lang.startsWith("en")) ??
      voices.find((item) => item.lang.startsWith("en"));
    if (!voice) {
      setNotice("An English playback voice is unavailable on this device.");
      return;
    }
    const segments = content.match(/[^.!?]+(?:[.!?]+|$)/g) ?? [content];
    let index = 0;
    function next() {
      if (index >= segments.length) {
        speech.current = null;
        setPhase("idle");
        return;
      }
      const utterance = new SpeechSynthesisUtterance(segments[index++].trim());
      utterance.voice = voice!;
      utterance.onend = next;
      utterance.onerror = () => {
        speech.current = null;
        setPhase("idle");
        setNotice("Playback was interrupted.");
      };
      speech.current = utterance;
      browser.speak(utterance);
    }
    setPhase("speaking");
    next();
  }

  async function record() {
    stop();
    setNotice("");
    if (
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setNotice(
        "Microphone capture is unavailable in this browser. You can type a question.",
      );
      return;
    }
    const task = new AbortController();
    active.current = task;
    setPhase("connecting");
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (task.signal.aborted) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const mimeType = [
        "audio/webm;codecs=opus",
        "audio/ogg;codecs=opus",
        "audio/mp4",
      ].find((type) => MediaRecorder.isTypeSupported(type));
      if (!mimeType)
        throw new Error(
          "This browser offers no supported microphone recording format.",
        );
      const capture = new MediaRecorder(stream, { mimeType });
      recorder.current = capture;
      const audio: Blob[] = [];
      capture.ondataavailable = (event) => {
        if (event.data.size) audio.push(event.data);
      };
      capture.onerror = () => {
        stop();
        setNotice("Microphone recording failed.");
      };
      capture.onstop = async () => {
        if (micTimer.current) clearTimeout(micTimer.current);
        capture.stream.getTracks().forEach((track) => track.stop());
        recorder.current = null;
        if (task.signal.aborted) return;
        setPhase("transcribing");
        try {
          const type = mimeType.split(";")[0];
          const result = await consoleRequest<{ text: string }>(
            "voice/transcribe",
            {
              method: "POST",
              headers: { "Content-Type": type },
              body: new Blob(audio, { type }),
              signal: task.signal,
            },
          );
          if (task.signal.aborted) return;
          if (result.text) setDraft(result.text);
          else
            setNotice(
              "No speech detected. Record again or type your question.",
            );
        } catch (error) {
          if (!task.signal.aborted) setNotice(message(error));
        } finally {
          if (!task.signal.aborted) setPhase("idle");
        }
      };
      capture.start();
      setPhase("recording");
      micTimer.current = setTimeout(() => {
        if (capture.state === "recording") capture.stop();
      }, 30_000);
    } catch (error) {
      stream?.getTracks().forEach((track) => track.stop());
      if (!task.signal.aborted) {
        setPhase("idle");
        setNotice(
          error instanceof DOMException
            ? "Microphone unavailable. Check browser permissions or type your question."
            : message(error),
        );
      }
    }
  }

  async function ask() {
    const question = draft.trim();
    if (question.length < 2 || managing) return;
    stop();
    const task = new AbortController();
    active.current = task;
    setNotice("");
    setPhase("answering");
    try {
      const lastQuestion = turns
        .filter((turn) => turn.role === "user")
        .at(-1)
        ?.content.slice(0, 500);
      const reply = await consoleRequest<AssistantReply>("voice/answer", {
        method: "POST",
        signal: task.signal,
        headers: { "Idempotency-Key": crypto.randomUUID() },
        body: JSON.stringify({
          message: question,
          session_id: selected || undefined,
          previous_question: lastQuestion,
        }),
      });
      if (task.signal.aborted) return;
      setTurns((previous) => [
        ...previous,
        { role: "user", content: question },
        { ...reply, role: "assistant", content: reply.answer },
      ]);
      setDraft("");
      setPhase("idle");
      if (readAloud) speak(reply.answer);
    } catch (error) {
      if (!task.signal.aborted) {
        setNotice(message(error));
        setPhase("idle");
      }
    }
  }

  async function manage(action: () => Promise<void>) {
    stop();
    setManaging(true);
    setNotice("");
    try {
      await action();
    } catch (error) {
      setNotice(message(error));
    } finally {
      setManaging(false);
    }
  }
  const busy = realtime || (phase !== "idle" && phase !== "speaking");
  return (
    <div className="ax-page">
      <PageTitle description="Ask about workspace knowledge by voice and review the sources behind each answer." />
      <RealtimeVoice
        sessionId={selected}
        disabled={phase !== "idle" || managing}
        onActive={setRealtime}
        onTurn={(turn) =>
          setTurns((previous) => [
            ...previous,
            { role: "user", content: turn.question },
            {
              role: "assistant",
              content: turn.answer,
              citations: turn.citations,
            },
          ])
        }
      />
      <div className="ax-split">
        <section className="ax-panel ax-form" aria-label="Voice conversation">
          <h2>{selected ? "Saved conversation" : "Temporary conversation"}</h2>
          <div className="ax-form" aria-live="polite">
            {turns.map((turn, index) => (
              <article className="ax-panel" key={turn.message_id || index}>
                <h3>{turn.role === "user" ? "You" : "Axios"}</h3>
                <p>{turn.content}</p>
                {turn.citations?.map((citation, rank) => (
                  <p key={rank}>
                    <Link
                      href={`/workspace/documents?doc=${citation.document_id}&version=${citation.version_id}`}
                    >
                      {citation.source_title}
                      {citation.page ? ` · Page ${citation.page}` : ""}
                    </Link>{" "}
                    {citation.snippet}
                  </p>
                ))}
                {turn.role === "assistant" && (
                  <button
                    className="ax-btn"
                    type="button"
                    disabled={busy}
                    onClick={() => speak(turn.content)}
                  >
                    <Volume2 size={16} /> Read answer aloud
                  </button>
                )}
              </article>
            ))}
          </div>
          <form
            className="ax-form"
            onSubmit={(event) => {
              event.preventDefault();
              void ask();
            }}
          >
            <label>
              Question or transcript
              <textarea
                rows={4}
                maxLength={2000}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                disabled={busy || managing}
              />
            </label>
            <div className="ax-toolbar">
              {phase === "recording" ? (
                <button
                  type="button"
                  className="ax-btn"
                  onClick={() => recorder.current?.stop()}
                >
                  <Square size={16} /> Transcribe recording
                </button>
              ) : (
                <button
                  type="button"
                  className="ax-btn"
                  disabled={!available || busy || managing}
                  onClick={() => void record()}
                >
                  <Mic size={16} /> Record question
                </button>
              )}
              <button
                className="ax-btn primary"
                disabled={busy || managing || draft.trim().length < 2}
              >
                Ask Axios
              </button>
              {phase !== "idle" && (
                <button type="button" className="ax-btn" onClick={stop}>
                  {phase === "speaking" ? "Stop playback" : "Cancel"}
                </button>
              )}
            </div>
            <label>
              <input
                type="checkbox"
                checked={readAloud}
                onChange={(event) => setReadAloud(event.target.checked)}
              />{" "}
              Read answers aloud
            </label>
          </form>
          <p role="status">
            {notice ||
              STATUS[phase] ||
              (!available
                ? "Microphone transcription is currently unavailable. You can type a question."
                : "")}
          </p>
        </section>
        <aside className="ax-panel ax-form">
          <h2>Transcript retention</h2>
          <p>
            Microphone audio is discarded after transcription. Choose a
            retention period to start saving transcripts and citations.
          </p>
          <label>
            Retention for new sessions
            <select
              value={retention ?? 0}
              disabled={retention === undefined || managing || busy}
              onChange={(event) => {
                const days = Number(event.target.value);
                void manage(async () => {
                  const result = await consoleRequest<{ retain_days: number }>(
                    "voice/preferences",
                    {
                      method: "PUT",
                      body: JSON.stringify({ retain_days: days }),
                    },
                  );
                  setRetention(result.retain_days);
                  if (days === 0) {
                    setSelected("");
                    setTurns([]);
                  }
                });
              }}
            >
              <option value={0}>Off</option>
              <option value={7}>7 days</option>
              <option value={30}>30 days</option>
            </select>
          </label>
          <button
            className="ax-btn"
            disabled={!retention || managing || busy}
            onClick={() =>
              void manage(async () => {
                const session = await consoleRequest<Session>(
                  "voice/sessions",
                  { method: "POST" },
                );
                setSessions((all) => [session, ...all]);
                setSelected(session.id);
                setTurns([]);
                setDraft("");
              })
            }
          >
            Start saved conversation
          </button>
          {sessions.length > 0 && (
            <label>
              Open a session
              <select
                value={selected}
                disabled={managing || busy}
                onChange={(event) => {
                  const id = event.target.value;
                  void manage(async () => {
                    const result = id
                      ? await consoleRequest<{ messages: AssistantMessage[] }>(
                          "voice/sessions/" + id,
                        )
                      : { messages: [] };
                    setSelected(id);
                    setTurns(result.messages);
                    setDraft("");
                  });
                }}
              >
                <option value="">Temporary conversation</option>
                {sessions.map((session) => (
                  <option key={session.id} value={session.id}>
                    Expires {new Date(session.expires_at).toLocaleString()}
                  </option>
                ))}
              </select>
            </label>
          )}
          {selected && (
            <button
              className="ax-btn"
              disabled={managing || busy}
              onClick={() =>
                void manage(async () => {
                  await consoleRequest("voice/sessions/" + selected, {
                    method: "DELETE",
                  });
                  setSessions((all) =>
                    all.filter((session) => session.id !== selected),
                  );
                  setSelected("");
                  setDraft("");
                  setTurns([]);
                })
              }
            >
              Delete this transcript
            </button>
          )}
        </aside>
      </div>
    </div>
  );
}
