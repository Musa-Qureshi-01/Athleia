# Task 11 Voice verification

## Local runtime and provider checks

Task 12 selected Bella as the local development voice. The unavailable Library voice below describes the earlier provider test. Staging and production can select their own permitted voice.

- The LiveKit transport and Docker worker use the same locally generated signing credentials. LiveKit 1.13.9 and the named agent registered in the local Axios stack. The signing key and provider keys are stored in ignored environment files. The previous Cloud configuration is preserved separately and was not used to deploy anything.
- The Chrome localhost transport smoke test published a synthetic microphone track and subscribed to it from a second participant. The previous run verified token grants, cross-account room denial, replay protection and cleanup in the database-backed gateway suite.
- Deepgram accepted a synthetic fixture with Nova-3 and transcribed “Inspect pump p 101 for seal leakage.” The direct HTTP request took **1,818 ms**. This measurement is for the provider control request, separate from realtime speech endpointing.
- ElevenLabs voice metadata returned HTTP 400 with `voice_not_found` for the requested ID. The actual Flash v2.5 streaming synthesis endpoint returned **HTTP 402 `paid_plan_required`** with the message “Free users cannot use library voices via the API. Please upgrade your subscription to use this voice.”
- The same key and model synthesized a short phrase using **Bella – Professional, Bright, Warm** (`hpp4J3VqNfWAUOO0d1Us`), a female default voice. The test yielded 25,121 bytes. The first chunk arrived at **1,889 ms** and the stream finished at **1,921 ms**. These are direct provider timings and exclude microphone, transport and reasoning.
- Corrected Voice configuration loading so a running loopback API reads later changes to its `.env` without permanently caching blank values. The launcher prioritizes the designated provider file over inherited settings and checks that the local LiveKit server accepts a token from the running Axios issuer. The selected voice ID remains the user's choice.

## Complete realtime test with the verified default voice

The browser published synthetic speech as a microphone track to the existing Docker LiveKit transport, using separate disposable organizational and personal workspace identities. The agent ran Nova-3, Axios hybrid retrieval and scoped reasoning, then ElevenLabs Flash v2.5 with Bella. Axios used its authorized text-excerpt fallback for this fixture. No physical microphone, customer document or separate generative model was used.

| Test turn | Final transcript after speech | Axios answer request | First browser audio after speech | Completed playout after speech |
| --- | ---: | ---: | ---: | ---: |
| Organizational inspection interval | 595 ms | 93 ms | 1,182 ms | 18,680 ms |
| Organizational follow-up on discharge pressure | 589 ms | 55 ms | 1,045 ms | Interrupted |
| Personal account asks the same inspection question | 643 ms | 64 ms | 1,183 ms | 4,296 ms |

Timing starts at the last audible sample in the synthetic question. The answer-request duration is measured by the agent and includes gateway admission, scoped retrieval and answer assembly. First audio uses energy detected on the subscribed browser track. Completed playout is the LiveKit playback event. These are individual local measurements, not a latency SLA.

- The organizational turn retrieved the synthetic pump manual and returned the correct page 7 citation. The follow-up referred to the previous pump and retrieved its 15 bar limit. The agent reported an interrupted conversation item when new speech arrived during playback.
- Both rooms were open concurrently. The personal account received no excerpt or citation from the organizational workspace. Closing both rooms removed their Redis bindings. A separate Chrome smoke test verified the Console rendered the document-version citation link and a maintenance-linked issue draft.
- The scope regression verifies unauthorized delegation, turn replay denial, request rejection after room closure and the real PostgreSQL query quota.
- A separate realtime test used the selected, unavailable Library voice. The live playback failure produced an agent playback-error event and preserved the grounded answer and citation in the transcript. The Console can show that failure while the user reads the answer. [ElevenLabs voice plan restrictions](https://elevenlabs.io/docs/overview/capabilities/voices)
