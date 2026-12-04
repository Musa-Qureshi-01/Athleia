"""Private, stateless generation over evidence already authorized at the gateway."""

import os
from typing import Literal
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from app.core.config import settings
from app.llm.providers.gemini import GeminiProvider
from app.llm.providers.groq import GroqProvider
from app.llm.providers.openrouter import OpenRouterProvider

router = APIRouter()


class Message(BaseModel):
    role: Literal["system", "user", "assistant"]
    content: str = Field(max_length=24000)


class Prompt(BaseModel):
    messages: list[Message] = Field(min_length=1, max_length=8)
    model: str


@router.post("/internal/knowledge/generate", include_in_schema=False)
async def generate(prompt: Prompt):
    model = os.getenv("AXIOS_KNOWLEDGE_MODEL")
    providers = {
        "groq": (GroqProvider, settings.GROQ_API_KEY),
        "gemini": (GeminiProvider, settings.GEMINI_API_KEY),
        "openrouter": (
            OpenRouterProvider,
            settings.OPENROUTER_API_KEY_1 or settings.OPENROUTER_API_KEY_2,
        ),
    }
    provider, credential = providers.get(
        os.getenv("AXIOS_KNOWLEDGE_PROVIDER"), (None, None)
    )
    if not credential or not provider or model != prompt.model:
        raise HTTPException(503, "Inference unavailable")
    try:
        result = await provider(model).generate(
            [m.model_dump() for m in prompt.messages]
        )
        if not result.text.strip():
            raise ValueError()
        usage = {
            field: amount
            for field, amount in {
                "input_tokens": result.prompt_tokens,
                "output_tokens": result.completion_tokens,
            }.items()
            if type(amount) is int and amount > 0
        }
        return {"message": {"content": result.text}, "usage": usage}
    except Exception:
        raise HTTPException(503, "Inference unavailable") from None
