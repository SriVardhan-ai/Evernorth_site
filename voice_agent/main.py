import asyncio

from dotenv import load_dotenv

from livekit import agents
from langchain_core.messages import ToolMessage
from livekit.agents import Agent, AgentServer, AgentSession, TurnHandlingOptions, inference, room_io
from livekit.plugins import langchain as lk_langchain

from config import settings
from common.member_data import member_by_auth_id
from common.rest import Rest
from langchain_agent import build_agent, qdrant, embedder

_ = load_dotenv()


def _is_tool_token(item: object) -> bool:
    """True for the (ToolMessage, metadata) pairs astream emits from the tools node."""
    return isinstance(item, tuple) and len(item) == 2 and isinstance(item[0], ToolMessage)


class SpeechOnlyGraph:
    """Wraps the graph so tool return values never reach TTS."""

    def __init__(self, graph: object) -> None:
        self._graph = graph

    def astream(self, *args: object, **kwargs: object):
        inner = self._graph.astream(*args, **kwargs)

        async def _filtered():
            async for item in inner:
                if not _is_tool_token(item):
                    yield item

        return _filtered()


class EvernorthAgent(Agent):

    def __init__(self, graph: object) -> None:
        super().__init__(
            instructions="You are the Evernorth Health Services support assistant.",
            llm=lk_langchain.LLMAdapter(graph=SpeechOnlyGraph(graph)),
        )


server = AgentServer()


@server.rtc_session()
async def entrypoint(ctx: agents.JobContext):
    def _warm_up() -> None:
        embedder.encode("warm up")
        qdrant.get_collection(settings.collection_name)

    # load the embedding model + open Qdrant in the background so the first question is fast
    asyncio.create_task(asyncio.to_thread(_warm_up))

    # Who is calling? Our token endpoint signs the LiveKit identity as the verified Supabase user id (or "visitor-...").
    await ctx.connect()
    participant = await ctx.wait_for_participant()
    patient, rest = None, None
    if settings.supabase_url and not participant.identity.startswith("visitor-"):
        try:
            rest = Rest()
            patient = member_by_auth_id(rest, participant.identity)
        except Exception as e:   # database unreachable: fall back to the public assistant instead of failing the call
            print("member lookup failed, continuing as guest:", e)
    graph = build_agent(rest, patient)
    first_name = patient["full_name"].split()[0] if patient else None

    session = AgentSession(
        stt=inference.STT(model="deepgram/nova-3", language="multi"),
        tts=inference.TTS(
            model="inworld/inworld-tts-2",
            voice="Ashley",
        ),
        turn_handling=TurnHandlingOptions(
            turn_detection=inference.TurnDetector(),
            endpointing={
                "mode": "fixed",
                "min_delay": 0.5,
                "max_delay": 6.0,
            },
        ),
    )

    await session.start(
        agent=EvernorthAgent(graph),
        room=ctx.room,
        # show text as soon as the LLM produces it instead of pacing it to the audio.
        # Text typed in the website chat box (topic "lk.chat") is on by default.
        room_options=room_io.RoomOptions(
            text_output=room_io.TextOutputOptions(sync_transcription=False),
        ),
    )

    await session.generate_reply(instructions=(
        f"Greet {first_name} by first name, say you are the Evernorth assistant, and ask how you can help. One short sentence."
        if first_name else "Welcome the visitor to Evernorth Health Services, say you are the assistant, and ask how you can help. One short sentence."))


if __name__ == "__main__":
    agents.cli.run_app(server)
