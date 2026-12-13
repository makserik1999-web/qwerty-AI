"""The launch price: a plan cheaper for its first buyers, held for a year.

A plan carries it as `promo`: {"price": 2990, "slots": 100, "lock_days": 365}
on «Ұстаз · ай». While places are left, a teacher who orders the plan pays
the promo price, and when the team confirms the payment the price is theirs
for `lock_days` - every extension in that year is at the same price. When
the places are gone the offer is gone: the landing page stops showing it and
new orders are at the plan's own price again. Nothing to switch off by hand.

A place is taken by a confirmed payment (`promo_claims`, one per account and
plan) and held by an open order at the promo price, so a hundred orders in
flight are a hundred places and the hundred-and-first teacher is not shown a
price the team then cannot honour.
"""

from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional, Tuple

from app.db import db

OPEN = ("awaiting", "submitted")


def _now() -> datetime:
    return datetime.now(timezone.utc).replace(microsecond=0)


def _aware(value: Any) -> Optional[datetime]:
    if not isinstance(value, datetime):
        return None
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value


def terms(plan: Optional[Dict[str, Any]]) -> Optional[Dict[str, int]]:
    """The plan's promo, if it has a usable one."""
    promo = (plan or {}).get("promo") or {}
    try:
        price, slots = int(promo["price"]), int(promo["slots"])
    except (KeyError, TypeError, ValueError):
        return None
    if price <= 0 or slots <= 0 or price >= int((plan or {}).get("price") or 0):
        return None
    return {"price": price, "slots": slots, "lock_days": int(promo.get("lock_days") or 365)}


async def taken(plan_id: str) -> int:
    """Places gone: accounts that paid the promo price, and those with an order at it open."""
    claimed = await db.db.promo_claims.distinct("user_id", {"plan_id": plan_id})
    pending = await db.db.payments.distinct(
        "user_id", {"plan_id": plan_id, "promo": True, "status": {"$in": list(OPEN)}})
    return len(set(claimed) | set(pending))


async def left(plan: Optional[Dict[str, Any]]) -> int:
    offer = terms(plan)
    if not offer:
        return 0
    return max(0, offer["slots"] - await taken(plan["_id"]))


async def lock_of(user: Dict[str, Any], plan_id: str) -> Optional[Dict[str, Any]]:
    """This account's held price for the plan, while it holds."""
    claim = await db.db.promo_claims.find_one({"user_id": str(user["_id"]), "plan_id": plan_id})
    until = _aware((claim or {}).get("until"))
    if claim and until and until > _now():
        return {"price": int(claim["price"]), "until": until}
    return None


async def price_for(user: Optional[Dict[str, Any]], plan: Dict[str, Any]) -> Tuple[int, Optional[int]]:
    """What this account pays for the plan now, and the plain price if that is less.

    `user` None is a visitor: the price anybody would get today.
    """
    plain = int(plan.get("price") or 0)
    offer = terms(plan)
    if not offer:
        return plain, None
    if user is not None:
        lock = await lock_of(user, plan["_id"])
        if lock:
            return lock["price"], plain
        # Somebody whose year at the promo price has run out pays the plan's
        # price; the places are for newcomers.
        if await db.db.promo_claims.find_one({"user_id": str(user["_id"]), "plan_id": plan["_id"]}):
            return plain, None
        # An order of their own already holds a place.
        if await db.db.payments.find_one({"user_id": str(user["_id"]), "plan_id": plan["_id"],
                                          "promo": True, "status": {"$in": list(OPEN)}}):
            return offer["price"], plain
    if await left(plan) > 0:
        return offer["price"], plain
    return plain, None


async def claim(payment: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    """A confirmed payment at the promo price: the price is the account's for a year."""
    if not payment.get("promo"):
        return None
    from app.services import plans

    plan = await plans.get_plan(payment["plan_id"]) or {}
    offer = terms(plan) or {"lock_days": 365}
    now = _now()
    found = await db.db.promo_claims.find_one({"user_id": payment["user_id"], "plan_id": payment["plan_id"]})
    if found:
        return found
    doc = {"user_id": payment["user_id"], "plan_id": payment["plan_id"], "price": int(payment["amount"]),
           "at": now, "until": now + timedelta(days=offer["lock_days"]), "payment": payment.get("code")}
    await db.db.promo_claims.insert_one(doc)
    return doc


async def public(plan: Optional[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    """What the landing page shows of the offer, or None once it is over."""
    offer = terms(plan)
    if not offer:
        return None
    places = await left(plan)
    if places <= 0:
        return None
    return {"plan_id": plan["_id"], "price": offer["price"], "old_price": int(plan.get("price") or 0),
            "slots": offer["slots"], "left": places, "lock_days": offer["lock_days"]}
