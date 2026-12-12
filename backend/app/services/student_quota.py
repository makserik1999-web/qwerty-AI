"""How many written answers a student may still ask for.

A student does not make videos - that is a paid render, and a teacher's plan
pays for it. A new question from a student is answered in writing instead:
the step-by-step explanation with its formulas, one model call. That is cheap
but not free, so it is counted: STUDENT_ANSWERS_PER_DAY in any 24 hours.

Answers the library already has are not counted, here or anywhere: they cost
a couple of reads, and they are what a student is mostly meant to get.

The count lives on the user's own document as the list of recent answers,
each with the reference of the request that took it - the same shape as the
games count (game_quota). Taking one is a single conditional update, so two
questions sent at the same moment cannot both take the last one; a question
that never got its answer gives its entry back.
"""

from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from app import config
from app.db import db
from app.services import plans

WINDOW = timedelta(hours=24)
FIELD = "student_answers"


class StudentLimitReached(Exception):
    """The day's written answers are used up. `next_at` is when one comes back."""

    def __init__(self, next_at: Optional[datetime]):
        super().__init__("student_limit")
        self.next_at = next_at


def _now() -> datetime:
    return datetime.now(timezone.utc).replace(microsecond=0)


def _aware(value: Any) -> Optional[datetime]:
    if not isinstance(value, datetime):
        return None
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value


def _recent(entries: Any, since: datetime) -> List[datetime]:
    moments = []
    for entry in entries if isinstance(entries, list) else []:
        at = _aware(entry.get("at")) if isinstance(entry, dict) else None
        if at and at >= since:
            moments.append(at)
    return sorted(moments)


def enabled() -> bool:
    return config.STUDENT_ANSWERS_PER_DAY > 0


async def paid(user: Dict[str, Any]) -> bool:
    """On the «Оқушы» plan: a running subscription to a student's plan. Only looks."""
    ent = await plans.resolve(user, activate=False)
    return ent.kind == plans.ON_USTAZ and plans.audience_of(ent.plan) == plans.AUDIENCE_STUDENT


async def _limit(user: Dict[str, Any]) -> int:
    if await paid(user):
        return max(0, config.STUDENT_PAID_ANSWERS_PER_DAY)
    return max(0, config.STUDENT_ANSWERS_PER_DAY)


async def allowance(user: Dict[str, Any]) -> Dict[str, Any]:
    """What the interface shows a student: how many are left, and when one is back."""
    limit = await _limit(user)
    now = _now()
    fresh = await db.db.users.find_one({"_id": user["_id"]}, {FIELD: 1}) or {}
    asked = _recent(fresh.get(FIELD), now - WINDOW)
    left = max(0, limit - len(asked))
    # The oldest answer in the window is the next to stop counting.
    back = asked[0] + WINDOW if asked and left == 0 else None
    return {
        "limit": limit,
        "used": len(asked),
        "left": left,
        "nextAt": back.isoformat() if back else None,
        # On the paid plan the count is a fair-use ceiling, not the offer:
        # the page says "no daily limit" rather than "100 left".
        "paid": await paid(user),
    }


async def reserve(user: Dict[str, Any], ref: str) -> None:
    """Take one answer for the request `ref`, or raise StudentLimitReached."""
    limit = await _limit(user)
    now = _now()
    user_id = user["_id"]
    # What has left the window first, so the list's length is the count.
    await db.db.users.update_one(
        {"_id": user_id}, {"$pull": {FIELD: {"at": {"$lt": now - WINDOW}}}})
    taken = False
    if limit > 0:
        result = await db.db.users.update_one(
            {"_id": user_id, f"{FIELD}.{limit - 1}": {"$exists": False}},
            {"$push": {FIELD: {"ref": ref, "at": now}}},
        )
        taken = result.modified_count == 1
    if not taken:
        fresh = await db.db.users.find_one({"_id": user_id}, {FIELD: 1}) or {}
        asked = _recent(fresh.get(FIELD), now - WINDOW)
        raise StudentLimitReached(asked[0] + WINDOW if asked else None)


async def release(ref: str) -> None:
    """The answer never came: its entry goes back. Safe to call for any request,
    a teacher's included, and safe to call twice."""
    if not ref:
        return
    await db.db.users.update_one({f"{FIELD}.ref": ref}, {"$pull": {FIELD: {"ref": ref}}})
