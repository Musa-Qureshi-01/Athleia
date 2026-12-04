"""Loopback transcription worker using an explicitly provisioned faster-whisper model."""

from contextlib import asynccontextmanager
import hashlib
import hmac
from io import BytesIO
import os
from pathlib import Path
from threading import BoundedSemaphore

import av
from faster_whisper import WhisperModel
import numpy as np
from starlette.applications import Starlette
from starlette.concurrency import run_in_threadpool
from starlette.responses import JSONResponse
from starlette.routing import Route
from . import rtc

SLOTS = BoundedSemaphore(2)
MAX_BYTES = 3 * 1024 * 1024
SAMPLE_RATE = 16000
MAX_SAMPLES = 35 * SAMPLE_RATE
FORMAT = {
    "audio/webm": "matroska",
    "audio/wav": "wav",
    "audio/ogg": "ogg",
    "audio/mp4": "mov",
}


def decode_audio(payload, media_type):
    arrays, count = [], 0
    with av.open(
        BytesIO(payload),
        mode="r",
        format=FORMAT[media_type],
        options={"probesize": "65536"},
    ) as audio:
        if not audio.streams.audio or audio.streams.video:
            raise ValueError("Audio stream required")
        resampler = av.AudioResampler(format="s16", layout="mono", rate=SAMPLE_RATE)
        for frame in audio.decode(audio=0):
            for output in resampler.resample(frame):
                count += output.samples
                if count > MAX_SAMPLES:
                    raise ValueError("Audio recording too long")
                arrays.append(output.to_ndarray().reshape(-1))
    if count < SAMPLE_RATE // 4:
        raise ValueError("Audio recording too short")
    return np.concatenate(arrays).astype(np.float32) / 32768


def recognize(payload, kind, model):
    samples = decode_audio(payload, kind)
    segments, _ = model.transcribe(
        samples,
        language="en",
        beam_size=1,
        vad_filter=True,
        condition_on_previous_text=False,
        max_new_tokens=128,
    )
    return " ".join(segment.text.strip() for segment in segments).strip()[:2000]


@asynccontextmanager
async def lifespan(app):
    app.state.model = None
    path = os.getenv("AXIOS_VOICE_MODEL_DIR")
    if path and Path(path).joinpath("model.bin").is_file():
        app.state.model = await run_in_threadpool(
            lambda: WhisperModel(
                path,
                device="cpu",
                compute_type="int8",
                local_files_only=True,
                cpu_threads=2,
                num_workers=2,
            )
        )
        with Path(path).joinpath("model.bin").open("rb") as weights:
            app.state.version = (
                Path(path).name
                + "-"
                + hashlib.file_digest(weights, "sha256").hexdigest()[:12]
            )
    yield


async def health(request):
    available = request.app.state.model is not None
    return JSONResponse(
        {"status": "ready" if available else "unavailable"}, 200 if available else 503
    )


async def transcribe(request):
    expected = os.getenv("AXIOS_SERVICE_KEY_VOICE", "")
    actual = request.headers.get("x-axios-service", "")
    if len(expected) < 32 or not hmac.compare_digest(
        expected.encode(), actual.encode()
    ):
        return JSONResponse({"detail": "Gateway credential required"}, 403)
    model = request.app.state.model
    if model is None:
        return JSONResponse({"detail": "Speech model unavailable"}, 503)
    kind = request.headers.get("content-type")
    if kind not in FORMAT:
        return JSONResponse({"detail": "Unsupported audio format"}, 415)
    body = bytearray()
    async for chunks in request.stream():
        if len(body) + len(chunks) > MAX_BYTES:
            return JSONResponse({"detail": "Audio recording too large"}, 413)
        body.extend(chunks)
    if not SLOTS.acquire(blocking=False):
        return JSONResponse({"detail": "Transcription capacity unavailable"}, 503)
    try:
        text = await run_in_threadpool(recognize, bytes(body), kind, model)
        return JSONResponse({"text": text, "model": request.app.state.version})
    except (ValueError, av.FFmpegError):
        return JSONResponse({"detail": "Invalid or unsupported audio recording"}, 422)
    except RuntimeError:
        return JSONResponse({"detail": "Speech model unavailable"}, 503)
    finally:
        SLOTS.release()


app = Starlette(
    routes=[
        Route("/health", health),
        Route("/transcribe", transcribe, methods=["POST"]),
        Route("/rtc/status", rtc.status),
        Route("/rtc/token", rtc.token, methods=["POST"]),
    ],
    lifespan=lifespan,
)
