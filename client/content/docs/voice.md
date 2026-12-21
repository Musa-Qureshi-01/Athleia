# Voice conversations

Voice supports typed questions, recorded questions and an optional live audio session. The local evaluation screen only lets you edit a transcript and play it with the browser speech engine.

## Ask from a recording

With Assistant and query access, open **Voice** on a desktop. Select **Record question**, allow microphone access, then choose **Transcribe recording**. Correct equipment tags in the transcript before choosing **Ask Axios**. Review the citations even when playback succeeds.

If recording is unavailable, type the question. Local transcription needs a provisioned [speech model](/docs/voice-setup).

## Speak in real time

Choose **Start realtime session** when the operator has enabled LiveKit. Allow audio capture and select **Enable playback** if prompted. Pause after the question to let the agent detect the end of the turn. End the session when finished.

## Choose retention

For a saved exchange, set **Transcript retention** to 7 or 30 days and choose **Start saved conversation**. Keep retention **Off** for a temporary conversation. Review [voice processing](/docs/speech) before sending audio to external speech providers.
