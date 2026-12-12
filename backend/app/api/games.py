"""Games for the classroom board: written by the agent, kept per teacher.

A game is made once - that is the generation, and it counts (game_quota) - and
then played as often as the teacher likes. Editing and replaying are free.

What goes to the model is the kind, the topic, the subject, the grade, the
language and how many items: `_spec` lists them, and nothing else is added.
The class list never leaves the teacher's screen - teams and knights are made
there, after the content has come back.

Three games are quiz questions on a board (Жарыс, Арқан тарту, Қамал), so they
ask the quiz generator the editor already uses. The rest have prompts of their
own in the agent, behind the "game" feature: an agent from before it answers
"unavailable", and the page says so.
"""

import uuid
from typing import Any, Dict

from fastapi import APIRouter, Request, Response

from app.api.plan import refusal
from app.config import (
    GAME_GRADES,
    GAME_LANGUAGES,
    GAME_SUBJECTS,
    GAME_TOPIC_MAX_LEN,
    GAMES_MAX_PER_HOUR,
    GAMES_TIMEOUT_SEC,
)
from app.errors import HTTPExceptionJson
from app.models import GameGenerateRequest, GameUpdateRequest
from app.repositories import games
from app.security.ratelimit import LoginLimiter, _client_ip
from app.security.roles import require_teacher
from app.security.verified import require_may_generate
from app.services import free_budget, game_content, game_quota, jobs, plans, usage_log
from app.ws.manager import agent_manager

router = APIRouter()

limiter = LoginLimiter(GAMES_MAX_PER_HOUR, 3600)

# Not worth asking again: the agent is down, or already took its time.
_FAILURES = {
    "agent_unavailable": (503, "The generator is unavailable. Please try again shortly."),
    "timeout": (504, "The generator took too long. Please try again."),
}
ATTEMPTS = 2


def _not_found() -> HTTPExceptionJson:
    return HTTPExceptionJson(404, "Game not found", code="game_not_found")


def _spec(body: GameGenerateRequest, topic: str) -> Dict[str, Any]:
    """Everything the model is told. A closed list, on purpose."""
    return {
        "kind": body.kind,
        "topic": topic,
        "subject": body.subject,
        "grade": body.grade,
        "language": body.lang,
        "count": game_content.COUNTS[body.kind],
    }


async def _ask(spec: Dict[str, Any]) -> Dict[str, Any]:
    if spec["kind"] in game_content.QUIZ_KINDS:
        return await agent_manager.request_quiz({
            "subject": spec["subject"], "grade": spec["grade"], "topic": spec["topic"],
            "language": spec["language"], "count": spec["count"],
            "mix": "choice", "difficulty": "medium", "avoid": [],
        }, GAMES_TIMEOUT_SEC)
    return await agent_manager.request_game(spec, GAMES_TIMEOUT_SEC)


async def _write(spec: Dict[str, Any]) -> Dict[str, Any]:
    """The content, checked - asked for twice at most, then a clear refusal."""
    kind = spec["kind"]
    for attempt in range(ATTEMPTS):
        result = await _ask(spec)
        error = str(result.get("error") or "")
        if error in _FAILURES:
            status, message = _FAILURES[error]
            raise HTTPExceptionJson(status, message, code="generator_unavailable")
        raw = game_content.from_quiz(result.get("questions")) if kind in game_content.QUIZ_KINDS \
            else result.get("content")
        try:
            return game_content.clean(kind, raw)
        except game_content.GameContentError as exc:
            print(f"[games] unusable {kind} reply, attempt {attempt + 1}: {error or exc}")
    raise HTTPExceptionJson(502, "Could not write this game. Please try again.", code="game_unusable")


@router.get("/api/games")
async def list_games(request: Request):
    user = await require_teacher(request)
    return {
        "games": await games.list_for(str(user["_id"])),
        "allowance": await game_quota.allowance(user),
    }


@router.post("/api/games/generate")
async def generate(body: GameGenerateRequest, request: Request, response: Response):
    """A new game. `Prefer: respond-async` makes it a job to poll, like a quiz
    draft: two attempts can outlast Cloudflare's 100 seconds."""
    user = await require_teacher(request)
    require_may_generate(user)

    topic = " ".join((body.topic or "").split())
    if body.kind not in game_content.KINDS:
        raise HTTPExceptionJson(400, "Unknown game")
    if not topic:
        raise HTTPExceptionJson(400, "Topic is required")
    if len(topic) > GAME_TOPIC_MAX_LEN:
        raise HTTPExceptionJson(400, f"Topic must be under {GAME_TOPIC_MAX_LEN} characters")
    if body.subject not in GAME_SUBJECTS:
        raise HTTPExceptionJson(400, "Unknown subject")
    if body.grade not in GAME_GRADES:
        raise HTTPExceptionJson(400, "Unsupported grade")
    if body.lang not in GAME_LANGUAGES:
        raise HTTPExceptionJson(400, "Unsupported language")

    user_id = str(user["_id"])
    if not limiter.allow(f"games:{user_id}"):
        raise HTTPExceptionJson(429, f"That is {GAMES_MAX_PER_HOUR} games this hour. Try again later.")

    ref = f"game:{uuid.uuid4().hex}"
    try:
        await game_quota.reserve(user, ref)
    except plans.PlanRefusal as exc:
        raise refusal(exc) from None
    # A teacher with no plan at all - no trial, no Ұстаз - pays nothing and
    # can be one of many accounts: the game also counts against the free tier
    # across accounts. The trial is tied to a confirmed phone, Ұстаз to a
    # payment; neither is counted here.
    if (await plans.resolve(user, activate=False)).kind == plans.FREE:
        try:
            await free_budget.take(free_budget.FREE, _client_ip(request), ref)
        except free_budget.FreeLimitReached as busy:
            await game_quota.release(user["_id"], ref)
            raise HTTPExceptionJson(
                429, "Free games are used up for now", code="free_busy",
                next_at=busy.next_at.isoformat() if busy.next_at else None) from None

    spec = _spec(body, topic)
    job_id = await jobs.start("game", user_id, ref, spec={
        "kind": body.kind, "topic": topic, "subject": body.subject, "grade": body.grade,
        "lang": body.lang})
    if job_id and jobs.wants_background(request):
        jobs.spawn(_produce(user, spec, ref))
        response.status_code = 202
        return {"job_id": job_id, "status": "queued"}
    game = await _produce(user, spec, ref)
    response.status_code = 201
    return game


async def _produce(user: Dict[str, Any], spec: Dict[str, Any], ref: str) -> Dict[str, Any]:
    user_id = str(user["_id"])
    await jobs.running(ref)
    try:
        content = await _write(spec)
        game = await games.create(
            user_id, kind=spec["kind"], topic=spec["topic"], subject=spec["subject"],
            grade=spec["grade"], lang=spec["language"], content=content)
    except BaseException as exc:
        await game_quota.release(user["_id"], ref)
        await free_budget.release(ref)
        await jobs.failed(ref, exc)
        raise
    await usage_log.log(user_id, "game")
    # The page collecting a background job reads the game by this id.
    await jobs.finish(ref, ok=True, output_id=game["id"])
    return game


@router.get("/api/games/{game_id}")
async def get_game(game_id: str, request: Request):
    user = await require_teacher(request)
    game = await games.get(str(user["_id"]), game_id)
    if not game:
        raise _not_found()
    return game


@router.put("/api/games/{game_id}")
async def update_game(game_id: str, body: GameUpdateRequest, request: Request):
    """The teacher's edits. Checked like the model's reply: the board trusts
    neither."""
    user = await require_teacher(request)
    user_id = str(user["_id"])
    existing = await games.raw(user_id, game_id)
    if not existing:
        raise _not_found()
    fields: Dict[str, Any] = {}
    if body.title is not None:
        title = games.clean_title(body.title)
        if not title:
            raise HTTPExceptionJson(400, "Title is required", code="game_title_required")
        fields["title"] = title
    if body.content is not None:
        try:
            fields["content"] = game_content.clean(existing["kind"], body.content)
        except game_content.GameContentError as exc:
            raise HTTPExceptionJson(400, f"The game does not fit: {exc}", code="game_invalid") from None
    if not fields:
        return await games.get(user_id, game_id)
    return await games.update(user_id, game_id, fields)


@router.post("/api/games/{game_id}/played")
async def mark_played(game_id: str, request: Request):
    """Started on the board. Free: only for sorting the saved games."""
    user = await require_teacher(request)
    if not await games.played(str(user["_id"]), game_id):
        raise _not_found()
    return {"ok": True}


@router.delete("/api/games/{game_id}")
async def delete_game(game_id: str, request: Request):
    user = await require_teacher(request)
    if not await games.delete(str(user["_id"]), game_id):
        raise _not_found()
    return {"ok": True}
