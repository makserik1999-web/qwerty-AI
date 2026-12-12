"""What the free tier may cost, across accounts.

Every free account already has its own count - a student's written answers
for the day (student_quota), a teacher's games for the week (game_quota) -
but an account costs nothing to make. A script with a thousand e-mail
addresses would get a thousand counts. These limits hold regardless of the
account: per address (hashed - the address itself is never stored) and for
the whole service, over any 24 hours.

Two pools:

    guest   a visitor who has not signed up, asking the landing page for a
            written answer: GUEST_PER_IP_PER_DAY each, GUEST_PER_DAY in all.
    free    a signed-up account that pays nothing - a student's written
            answer, a game from a teacher with no plan: FREE_PER_IP_PER_DAY
            per address, FREE_PER_DAY in all, guests included.

Generous per address on purpose: a school's computer room is one address for
thirty students. The ceiling for the whole service is what actually bounds
the bill. Paid plans and the trial (once per confirmed phone number) are not
counted here - they have their own limits and somebody's name on them.

Each use is a document with the reference of the work that took it, so work
that never finished gives its entry back, and a TTL index forgets the rest.
"""

import hashlib
import hmac
from datetime import datetime, timedelta, timezone
from typing import Optional

from app import config
from app.db import db

WINDOW = timedelta(hours=24)
GUEST, FREE = "guest", "free"


class FreeLimitReached(Exception):
    """`scope` is "ip" (this address is done for the day) or "all" (everybody is)."""

    def __init__(self, pool: str, scope: str, next_at: Optional[datetime] = None):
        super().__init__(f"{pool}_{scope}")
        self.pool = pool
        self.scope = scope
        self.next_at = next_at


def _now() -> datetime:
    return datetime.now(timezone.utc).replace(microsecond=0)


def _aware(value) -> Optional[datetime]:
    if not isinstance(value, datetime):
        return None
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value


def ip_key(ip: str) -> str:
    """The address as a keyed hash: enough to count by, useless to anyone reading the database."""
    secret = config.PHONE_HASH_SECRET or hashlib.sha256(
        f"{config.AGENT_SECRET}:free-budget".encode()).hexdigest()
    return hmac.new(secret.encode(), (ip or "unknown").encode(), hashlib.sha256).hexdigest()[:32]


def _limits(pool: str):
    if pool == GUEST:
        return config.GUEST_PER_IP_PER_DAY, config.GUEST_PER_DAY
    return config.FREE_PER_IP_PER_DAY, config.FREE_PER_DAY


async def _oldest(query: dict) -> Optional[datetime]:
    found = await db.db.free_usage.find_one(query, sort=[("at", 1)])
    at = _aware((found or {}).get("at"))
    return at + WINDOW if at else None


async def left_for(pool: str, ip: str) -> int:
    """How many this address may still take from the pool today."""
    per_ip, per_all = _limits(pool)
    since = _now() - WINDOW
    mine = await db.db.free_usage.count_documents({"pool": pool, "ip": ip_key(ip), "at": {"$gte": since}})
    in_pool = await db.db.free_usage.count_documents({"pool": pool, "at": {"$gte": since}})
    everyone = await db.db.free_usage.count_documents({"at": {"$gte": since}})
    return max(0, min(per_ip - mine, per_all - in_pool, config.FREE_PER_DAY - everyone))


async def take(pool: str, ip: str, ref: str) -> None:
    """Count one use for the work `ref` names, or raise FreeLimitReached.

    Counted, then written: two requests at the same instant can both pass,
    which overshoots by one, not by a thousand. Not worth a lock.
    """
    per_ip, per_all = _limits(pool)
    now = _now()
    since = now - WINDOW
    key = ip_key(ip)
    mine = {"pool": pool, "ip": key, "at": {"$gte": since}}
    if per_ip <= 0 or await db.db.free_usage.count_documents(mine) >= per_ip:
        raise FreeLimitReached(pool, "ip", await _oldest(mine))
    pool_query = {"pool": pool, "at": {"$gte": since}}
    if per_all <= 0 or await db.db.free_usage.count_documents(pool_query) >= per_all:
        raise FreeLimitReached(pool, "all")
    # Guests are free use too: the service-wide ceiling counts both pools.
    if await db.db.free_usage.count_documents({"at": {"$gte": since}}) >= config.FREE_PER_DAY:
        raise FreeLimitReached(pool, "all")
    await db.db.free_usage.insert_one({"ref": ref, "pool": pool, "ip": key, "at": now})


async def release(ref: str) -> None:
    """The work never finished: its use goes back. Safe for any ref, and twice."""
    if ref:
        await db.db.free_usage.delete_one({"ref": ref})
