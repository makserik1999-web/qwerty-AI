"""How many games an account may still make.

Games are counted apart from the plan's monthly resources, because their
window is different: a free or trial account gets GAMES_FREE_PER_WEEK in any
seven days, not per month, and Ұстаз is unlimited up to GAMES_FAIR_USE in any
thirty. Which of the two applies is the plan's call (plans.resolve); this
only counts.

Only making a game counts. Playing a saved one again, editing it, deleting
it - none of that is a generation, so none of it is here.

The count is the list of recent games on the user's own document, one entry
each with the reference of the work that took it. Taking one is a single
conditional update - "push, if the list is still shorter than the limit" -
so two games asked for at the same moment cannot both take the last one; and
a game that was never made gives its entry back.
"""

from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple

from app import config
from app.db import db
from app.services import plans

FREE_WINDOW = timedelta(days=7)
USTAZ_WINDOW = timedelta(days=30)
RESOURCE = "games"


def _now() -> datetime:
    return datetime.now(timezone.utc).replace(microsecond=0)


def _aware(value: Any) -> Optional[datetime]:
    if not isinstance(value, datetime):
        return None
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value


async def _terms(user: Dict[str, Any]) -> Tuple[int, timedelta, str]:
    """The limit, its window, and which footing it comes from. Only looks:
    asking for a game must not start a trial that waits for a real paper."""
    ent = await plans.resolve(user, activate=False)
    if ent.kind == plans.ON_USTAZ:
        return config.GAMES_FAIR_USE, USTAZ_WINDOW, plans.ON_USTAZ
    return config.GAMES_FREE_PER_WEEK, FREE_WINDOW, ent.kind


def _recent(entries: Any, since: datetime) -> List[datetime]:
    moments = []
    for entry in entries if isinstance(entries, list) else []:
        at = _aware(entry.get("at")) if isinstance(entry, dict) else None
        if at and at >= since:
            moments.append(at)
    return sorted(moments)


async def allowance(user: Dict[str, Any]) -> Dict[str, Any]:
    """What the games page shows: how many are left, and when one comes back."""
    limit, window, footing = await _terms(user)
    now = _now()
    fresh = await db.db.users.find_one({"_id": user["_id"]}, {"games_made": 1}) or {}
    made = _recent(fresh.get("games_made"), now - window)
    left = max(0, limit - len(made))
    # The oldest game in the window is the next to stop counting.
    back = made[0] + window if made and left == 0 else None
    return {
        "plan": footing,
        "limit": limit,
        "used": len(made),
        "left": left,
        "windowDays": window.days,
        "nextAt": back.isoformat() if back else None,
    }


async def reserve(user: Dict[str, Any], ref: str) -> None:
    """Take one game for the work `ref` names, or raise plans.PlanRefusal."""
    limit, window, footing = await _terms(user)
    now = _now()
    user_id = user["_id"]
    # What has left the window first, so the list's length is the count.
    await db.db.users.update_one(
        {"_id": user_id}, {"$pull": {"games_made": {"at": {"$lt": now - window}}}})
    taken = False
    if limit > 0:
        result = await db.db.users.update_one(
            {"_id": user_id, f"games_made.{limit - 1}": {"$exists": False}},
            {"$push": {"games_made": {"ref": ref, "at": now}}},
        )
        taken = result.modified_count == 1
    if not taken:
        code = "fair_use_reached" if footing == plans.ON_USTAZ else "plan_exhausted"
        raise plans.PlanRefusal(code, RESOURCE)


async def release(user_id: Any, ref: str) -> None:
    """The game was not made: its entry goes back. Safe to call twice."""
    await db.db.users.update_one({"_id": user_id}, {"$pull": {"games_made": {"ref": ref}}})
