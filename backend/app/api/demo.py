"""The landing page's "try it": a question from somebody who has not signed up.

Answered in writing - the explanation without the video - so a visitor can
see what the answers are like before making an account. Only that: no chat is
saved, nothing is cached, there is nobody to send it to later. The request
waits for the answer (ten to thirty seconds for a written one, under
Cloudflare's hundred).

What it may cost is bounded by free_budget: GUEST_PER_IP_PER_DAY questions
per address, GUEST_PER_DAY for every visitor together, both inside the free
tier's own ceiling. One question at a time per address. An answer the library
already has is handed out first and costs nothing to make.
"""

import asyncio
import time
import uuid
from typing import Any, Dict

from fastapi import APIRouter, Request
from pydantic import BaseModel

from app import config
from app.errors import HTTPExceptionJson
from app.security.ratelimit import _client_ip
from app.services import cache_service, free_budget
from app.ws.manager import agent_manager

router = APIRouter()

LANGUAGES = ("kk", "ru", "en")


class DemoQuestion(BaseModel):
    question: str
    language: str = ""


def _ready() -> bool:
    """An agent is there and can skip the video. An older one would render it."""
    return bool(agent_manager.agent_connection) and "text_only" in agent_manager.agent_features


@router.get("/api/demo")
async def demo_status(request: Request) -> Dict[str, Any]:
    """Whether the landing page may offer the box, and how many questions are left."""
    left = await free_budget.left_for(free_budget.GUEST, _client_ip(request))
    return {"enabled": _ready() and config.GUEST_PER_IP_PER_DAY > 0,
            "left": left, "limit": config.GUEST_PER_IP_PER_DAY}


@router.post("/api/demo/explain")
async def demo_explain(body: DemoQuestion, request: Request) -> Dict[str, Any]:
    question = " ".join((body.question or "").split())
    if not question or len(question) > config.GUEST_QUESTION_MAX_LEN:
        raise HTTPExceptionJson(400, "Ask a question of up to 300 characters", code="demo_invalid")
    language = body.language if body.language in LANGUAGES else ""
    ip = _client_ip(request)
    key = free_budget.ip_key(ip)

    if any(info.get("guest") and info.get("ip") == key
           for info in agent_manager.pending_requests.values()):
        raise HTTPExceptionJson(429, "One question at a time", code="demo_busy")

    ref = str(uuid.uuid4())
    try:
        await free_budget.take(free_budget.GUEST, ip, ref)
    except free_budget.FreeLimitReached as limit:
        raise HTTPExceptionJson(
            429, "No more questions without an account today",
            code="guest_limit", scope=limit.scope,
            next_at=limit.next_at.isoformat() if limit.next_at else None,
        ) from None

    # The library first: an answer somebody already paid for costs nothing.
    cached = None
    if config.CACHE_ENABLED and not language:
        try:
            cached = await cache_service.lookup(question, [], cache_service.render_variant(
                config.NARRATION_DEFAULT, config.NARRATION_VOICE_DEFAULT, config.VIDEO_LENGTH_DEFAULT,
                config.EFFORT_DEFAULT, "", config.VIDEO_ORIENTATION_DEFAULT))
        except Exception as e:  # noqa: BLE001 - a cache that fails is a miss
            print(f"demo cache lookup failed: {type(e).__name__}: {e}")
    if cached and (cached.get("educator_text") or "").strip():
        return {"text": cached["educator_text"], "fromLibrary": True,
                "left": await free_budget.left_for(free_budget.GUEST, ip)}

    if not _ready():
        await free_budget.release(ref)
        raise HTTPExceptionJson(503, "Trying it out is not available right now", code="demo_unavailable")

    future: asyncio.Future = asyncio.get_running_loop().create_future()
    agent_manager.pending_requests[ref] = {
        "user_id": "", "chat_id": "", "guest": True, "future": future, "ip": key,
        "created_at": time.monotonic(), "prompt": question, "text_only": True,
    }
    try:
        await agent_manager.send_to_agent(
            request_id=ref, user_id="", chat_id="", text=question, screenshots=[],
            narration=False, output_language=language, text_only=True,
        )
        result = await asyncio.wait_for(future, config.GUEST_TIMEOUT_SEC)
    except asyncio.TimeoutError:
        agent_manager.pending_requests.pop(ref, None)
        await free_budget.release(ref)
        raise HTTPExceptionJson(504, "The answer took too long", code="demo_timeout") from None
    except Exception as e:  # noqa: BLE001 - delivery failed: nothing was made
        agent_manager.pending_requests.pop(ref, None)
        await free_budget.release(ref)
        print(f"demo request failed: {type(e).__name__}: {e}")
        raise HTTPExceptionJson(503, "Trying it out is not available right now", code="demo_unavailable") from None
    finally:
        # The agent's answer normally clears it; whatever happened, this
        # visitor's question is no longer in flight.
        agent_manager.pending_requests.pop(ref, None)

    text = (result.get("text") or "").strip()
    if result.get("status") != "complete" or not text:
        await free_budget.release(ref)
        raise HTTPExceptionJson(502, "No answer this time", code="demo_failed")
    return {"text": text, "fromLibrary": False,
            "left": await free_budget.left_for(free_budget.GUEST, ip)}
