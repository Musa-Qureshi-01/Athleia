"""Ten isolated LiveKit media rooms with in-memory synthetic microphone frames."""

import asyncio
import os
from statistics import median
from time import monotonic
from uuid import uuid4

from livekit import api, rtc


async def measure(index):
    name = f"capacity-{index}-{uuid4()}"
    sender, listener = rtc.Room(), rtc.Room()
    received = asyncio.Event()

    def token(participant):
        return (
            api.AccessToken(
                os.environ["LIVEKIT_API_KEY"], os.environ["LIVEKIT_API_SECRET"]
            )
            .with_identity(participant)
            .with_grants(api.VideoGrants(room_join=True, room=name))
            .to_jwt()
        )

    audio_tasks = []

    @listener.on("track_subscribed")
    def subscribed(track, publication, participant):
        async def read_frame():
            stream = rtc.AudioStream(track)
            try:
                async for frame in stream:
                    if frame.frame.samples_per_channel:
                        received.set()
                        break
            finally:
                await stream.aclose()

        audio_tasks.append(asyncio.create_task(read_frame()))

    now = monotonic()
    url = os.environ["LIVEKIT_URL"]
    try:
        async with asyncio.timeout(15):
            await asyncio.gather(
                sender.connect(url, token("sender")),
                listener.connect(url, token("listener")),
            )
            connected = monotonic()
            source = rtc.AudioSource(48000, 1)
            track = rtc.LocalAudioTrack.create_audio_track("fixture-mic", source)
            await sender.local_participant.publish_track(track)
            while not received.is_set():
                await source.capture_frame(rtc.AudioFrame.create(48000, 1, 480))
                await asyncio.sleep(0.01)
            if (
                len(listener.remote_participants) != 1
                or "sender" not in listener.remote_participants
            ):
                raise RuntimeError("Unexpected participant in private media room")
            return (connected - now) * 1000, (monotonic() - connected) * 1000
    finally:
        await asyncio.gather(sender.disconnect(), listener.disconnect())
        await asyncio.gather(*audio_tasks)


async def main():
    results = await asyncio.gather(*(measure(index) for index in range(10)))
    joins, audio = zip(*results, strict=True)
    print(
        f"10 rooms joined and received synthetic media; pair join median={median(joins):.1f}ms max={max(joins):.1f}ms; first frame median={median(audio):.1f}ms max={max(audio):.1f}ms"
    )


if __name__ == "__main__":
    asyncio.run(main())
