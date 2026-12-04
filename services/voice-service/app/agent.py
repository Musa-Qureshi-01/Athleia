"""LiveKit media agent backed exclusively by the existing Axios answer service."""

import asyncio
from contextlib import suppress
import json
import logging
import os
from time import perf_counter
from uuid import UUID, uuid4

import httpx
from livekit.rtc.participant import PublishDataError
from livekit.agents import (
    Agent,
    AgentServer,
    AgentSession,
    AutoSubscribe,
    JobContext,
    cli,
    llm,
)
from livekit.agents.types import DEFAULT_API_CONNECT_OPTIONS
from livekit.agents.voice.room_io import RoomOptions
from livekit.plugins import deepgram, elevenlabs, silero

from . import config

log = logging.getLogger("axios.voice")


class AxiosReasoning(llm.LLM):
    def __init__(self, ctx, room):
        super().__init__()
        self.ctx = ctx
        self.room = room
        self.client = httpx.AsyncClient(
            timeout=httpx.Timeout(45, connect=2), trust_env=False
        )

    @property
    def provider(self):
        return "Axios"

    @property
    def model(self):
        return "axios-authorized-reasoning"

    def chat(
        self,
        *,
        chat_ctx,
        tools=None,
        conn_options=DEFAULT_API_CONNECT_OPTIONS,
        **kwargs,
    ):
        return AxiosTurn(self, chat_ctx=chat_ctx, tools=[], conn_options=conn_options)

    async def aclose(self):
        await self.client.aclose()


class AxiosTurn(llm.LLMStream):
    async def _run(self):
        backend = self._llm
        questions = [
            entry.text_content
            for entry in self._chat_ctx.messages()
            if entry.role == "user" and entry.text_content
        ]
        if not questions or len(questions[-1].strip()) < 2:
            return
        turn = str(uuid4())
        question = questions[-1][:2000]
        citations = []
        blocked = False
        started = perf_counter()
        try:
            response = await backend.client.post(
                f"{os.getenv('AXIOS_VOICE_GATEWAY_URL', 'http://127.0.0.1:8000')}/api/v1/voice/rtc/{backend.room}/turn",
                headers={"x-axios-service": os.environ["AXIOS_SERVICE_KEY_VOICE"]},
                json={
                    "message": question,
                    "turn_id": turn,
                    "previous_question": questions[-2][:500]
                    if len(questions) > 1
                    else "",
                },
            )
            blocked = response.status_code in (401, 403, 404, 410)
            response.raise_for_status()
            payload = response.json()
            answer = str(payload["answer"])[:6000]
            citations = payload.get("citations", [])[:8]
        except (httpx.HTTPError, KeyError, TypeError, ValueError):
            answer = (
                "This voice session has ended. Start a new session to continue."
                if blocked
                else "I could not reach Axios knowledge for that question. Try again or use the text workspace."
            )
        data = {
            "question": question,
            "answer": answer,
            "citations": citations,
            "blocked": blocked,
            "reasoning_ms": round((perf_counter() - started) * 1000),
        }
        await backend.ctx.room.local_participant.publish_data(
            json.dumps(data),
            reliable=True,
            topic="axios.voice.turn",
            destination_identities=[config.PARTICIPANT],
        )
        if blocked:
            backend.ctx.shutdown(reason="Axios access ended")
            return
        self._event_ch.send_nowait(
            llm.ChatChunk(
                id=turn, delta=llm.ChoiceDelta(role="assistant", content=answer)
            )
        )


def warm(job):
    job.userdata["vad"] = silero.VAD.load(
        min_speech_duration=0.12, min_silence_duration=0.45
    )


def providers(values):
    return (
        deepgram.STT(
            api_key=values["DEEPGRAM_API_KEY"],
            model=values["DEEPGRAM_STT_MODEL"],
            smart_format=True,
            punctuate=True,
            language="en",
        ),
        elevenlabs.TTS(
            api_key=values["ELEVENLABS_API_KEY"],
            voice_id=values["ELEVENLABS_VOICE_ID"],
            model=values["ELEVENLABS_TTS_MODEL"],
        ),
    )


async def entrypoint(ctx: JobContext):
    try:
        room = UUID(ctx.job.metadata)
        if ctx.job.room.name != config.ROOM_PREFIX + str(room):
            raise ValueError()
    except ValueError:
        ctx.shutdown(reason="Invalid Axios room binding")
        return
    await ctx.connect(auto_subscribe=AutoSubscribe.AUDIO_ONLY)
    try:
        await asyncio.wait_for(
            ctx.wait_for_participant(identity=config.PARTICIPANT), timeout=12
        )
    except asyncio.TimeoutError:
        ctx.shutdown(reason="Axios participant unavailable")
        return

    backend = AxiosReasoning(ctx, room)
    ctx.add_shutdown_callback(backend.aclose)
    expires = asyncio.get_running_loop().call_later(
        config.MAX_ROOM_SECONDS, ctx.shutdown, "Axios voice time limit"
    )

    async def cancel_timer():
        expires.cancel()

    ctx.add_shutdown_callback(cancel_timer)
    stt, tts = providers(config.load())
    session = AgentSession(
        stt=stt,
        tts=tts,
        vad=ctx.proc.userdata["vad"],
        llm=backend,
        turn_detection="vad",
        allow_interruptions=True,
        min_interruption_duration=0.35,
        resume_false_interruption=True,
        min_endpointing_delay=0.4,
        max_endpointing_delay=1.8,
    )

    async def publish_event(topic, data):
        if ctx.room.isconnected():
            with suppress(PublishDataError):
                await ctx.room.local_participant.publish_data(
                    json.dumps(data),
                    reliable=True,
                    topic=topic,
                    destination_identities=[config.PARTICIPANT],
                )

    @session.on("error")
    def report_provider_failure(event):
        if getattr(event.error, "recoverable", False):
            return
        stage = (
            "playback"
            if event.source is tts
            else "transcription"
            if event.source is stt
            else "voice"
        )
        asyncio.create_task(publish_event("axios.voice.provider", {"stage": stage}))

    @session.on("metrics_collected")
    def record_voice_metrics(event):
        metrics = event.metrics
        if metrics.type == "tts_metrics":
            log.info("voice_tts first_chunk_seconds=%.3f duration_seconds=%.3f characters=%d cancelled=%s",
                     metrics.ttfb, metrics.duration, metrics.characters_count, metrics.cancelled)
        elif metrics.type == "stt_metrics":
            log.info("voice_stt audio_seconds=%.3f streamed=%s", metrics.audio_duration, metrics.streamed)

    if os.getenv("AXIOS_VOICE_MEASURE") == "1":

        def publish_measurement(data):
            asyncio.create_task(publish_event("axios.voice.measure", data))

        @session.on("user_input_transcribed")
        def measure_transcript(event):
            if event.is_final:
                publish_measurement({"event": "final_transcript"})

        @session.on("conversation_item_added")
        def measure_playout(event):
            if getattr(event.item, "role", None) == "assistant":
                publish_measurement(
                    {"event": "playout", "interrupted": event.item.interrupted}
                )

    await session.start(
        Agent(
            instructions="Use the authorized Axios answer provided for each spoken question."
        ),
        room=ctx.room,
        record=False,
        room_options=RoomOptions(
            text_input=False, video_input=False, participant_identity=config.PARTICIPANT
        ),
    )


def main():
    values = config.load()
    blocked = config.problems(values)
    if blocked:
        raise SystemExit("Voice agent configuration required: " + ", ".join(blocked))
    server = AgentServer(
        ws_url=values["LIVEKIT_URL"],
        api_key=values["LIVEKIT_API_KEY"],
        api_secret=values["LIVEKIT_API_SECRET"],
        host=os.getenv("AXIOS_VOICE_AGENT_HOST", "127.0.0.1"),
        port=int(os.getenv("AXIOS_VOICE_AGENT_PORT", "8013")),
        num_idle_processes=0,
        setup_fnc=warm,
        drain_timeout=15,
        max_retry=3,
    )
    server.rtc_session(
        entrypoint, agent_name=os.getenv("AXIOS_VOICE_AGENT_NAME", config.AGENT)
    )
    cli.run_app(server)


if __name__ == "__main__":
    main()
