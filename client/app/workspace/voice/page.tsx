"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { PageTitle, State } from "@/components/workspace/ConsoleUI";
import { useConsole } from "@/components/workspace/ConsoleContext";
import { evaluationKey, setEvaluationQuery } from "@/lib/evaluation";
import { VoiceDesk } from "@/components/workspace/VoiceDesk";
export default function Voice() {
  const { identity } = useConsole();
  return identity.local ? <VoicePreview /> : <VoiceDesk />;
}
function VoicePreview() {
  const { identity } = useConsole();
  const draftKey = evaluationKey("transcript");
  const [draft, setDraft] = useState(() =>
    identity.local ? (sessionStorage.getItem(draftKey) ?? "") : "",
  );
  const [playing, setPlaying] = useState(false);
  const [notice, setNotice] = useState("");
  const supported =
    typeof window !== "undefined" && "speechSynthesis" in window;
  useEffect(
    () => () => {
      window.speechSynthesis?.cancel();
    },
    [],
  );
  function play() {
    if (playing) {
      speechSynthesis.cancel();
      setPlaying(false);
      return;
    }
    const speech = new SpeechSynthesisUtterance(draft);
    if (identity.local) {
      const voice =
        speechSynthesis
          .getVoices()
          .find((item) => item.localService && item.default) ??
        speechSynthesis.getVoices().find((item) => item.localService);
      if (!voice) {
        setNotice("No offline voice is available on this device.");
        return;
      }
      speech.voice = voice;
    }
    setNotice("");
    speech.onend = speech.onerror = () => setPlaying(false);
    setPlaying(true);
    speechSynthesis.speak(speech);
  }
  return (
    <div className="ax-page">
      <PageTitle />
      <div className="ax-split">
        <section className="ax-panel ax-form">
          <h2>Transcript workspace</h2>
          <label>
            Transcript
            <textarea
              rows={7}
              placeholder="Enter a transcript to review or read aloud…"
              value={draft}
              maxLength={12000}
              onChange={(e) => {
                setDraft(e.target.value);
                if (identity.local) {
                  try {
                    sessionStorage.setItem(draftKey, e.target.value);
                    setNotice("");
                  } catch {
                    setNotice(
                      "Tab storage is full. Free space to keep this transcript during your evaluation.",
                    );
                  }
                }
              }}
            />
          </label>
          <div className="ax-toolbar">
            <button
              className="ax-btn"
              disabled={!supported || !draft.trim()}
              onClick={play}
            >
              {playing ? "Stop playback" : "Read aloud"}
            </button>
            {draft.trim() && (
              <Link
                className="ax-text-link"
                href={
                  identity.local
                    ? "/workspace/assistant"
                    : "/workspace/assistant?q=" + encodeURIComponent(draft)
                }
                onClick={() => {
                  if (identity.local) setEvaluationQuery("assistant", draft);
                }}
              >
                Open in Assistant →
              </Link>
            )}
          </div>
          {notice && <p role="status">{notice}</p>}
        </section>
        <aside className="ax-panel">
          <h2>Voice input</h2>
          <State title="Transcription unavailable">
            Microphone transcription requires a connected voice service.
          </State>
          <p>Playback uses the speech engine on this device.</p>
        </aside>
      </div>
    </div>
  );
}
