"""A teacher's saved games: what the model wrote, as the teacher left it.

Kept so a game can be played again - next lesson, the parallel class - without
being written again and without counting against the plan. Only the owner
ever reads one: every query here carries the user id, and someone else's game
is the same "not found" as one that does not exist.
"""

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from bson import ObjectId

from app.config import GAMES_KEPT
from app.db import db
from app.services import game_content

TITLE_MAX = 80


def _iso(value: Any) -> Optional[str]:
    return value.isoformat() if isinstance(value, datetime) else None


def _oid(game_id: str) -> Optional[ObjectId]:
    return ObjectId(game_id) if ObjectId.is_valid(game_id or "") else None


def _summary(doc: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "id": str(doc["_id"]),
        "kind": doc.get("kind", ""),
        "title": doc.get("title", ""),
        "topic": doc.get("topic", ""),
        "subject": doc.get("subject", ""),
        "grade": doc.get("grade"),
        "lang": doc.get("lang", ""),
        "size": game_content.size(doc.get("kind", ""), doc.get("content") or {}),
        "createdAt": _iso(doc.get("created_at")),
        "lastPlayedAt": _iso(doc.get("last_played_at")),
    }


def _public(doc: Dict[str, Any]) -> Dict[str, Any]:
    return {**_summary(doc), "content": doc.get("content") or {}}


def clean_title(value: Any) -> str:
    return " ".join(str(value or "").split())[:TITLE_MAX]


async def count_for(user_id: str) -> int:
    return await db.db.games.count_documents({"user_id": user_id})


async def create(user_id: str, *, kind: str, topic: str, subject: str, grade: int, lang: str,
                 content: Dict[str, Any]) -> Dict[str, Any]:
    now = datetime.now(timezone.utc)
    doc = {
        "user_id": user_id, "kind": kind, "title": clean_title(topic), "topic": topic,
        "subject": subject, "grade": grade, "lang": lang, "content": content,
        "created_at": now, "updated_at": now, "last_played_at": None,
    }
    result = await db.db.games.insert_one(doc)
    doc["_id"] = result.inserted_id
    # Past the cap the oldest go: a teacher who has made hundreds is not
    # looking for the first. Never the one just made.
    extra = await count_for(user_id) - GAMES_KEPT
    if extra > 0:
        old = db.db.games.find({"user_id": user_id, "_id": {"$ne": doc["_id"]}}, {"_id": 1}).sort(
            "created_at", 1).limit(extra)
        await db.db.games.delete_many({"_id": {"$in": [g["_id"] async for g in old]}})
    return _public(doc)


async def list_for(user_id: str) -> List[Dict[str, Any]]:
    cursor = db.db.games.find({"user_id": user_id}).sort("created_at", -1).limit(GAMES_KEPT)
    return [_summary(doc) async for doc in cursor]


async def get(user_id: str, game_id: str) -> Optional[Dict[str, Any]]:
    oid = _oid(game_id)
    if not oid:
        return None
    doc = await db.db.games.find_one({"_id": oid, "user_id": user_id})
    return _public(doc) if doc else None


async def raw(user_id: str, game_id: str) -> Optional[Dict[str, Any]]:
    oid = _oid(game_id)
    return await db.db.games.find_one({"_id": oid, "user_id": user_id}) if oid else None


async def update(user_id: str, game_id: str, fields: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    oid = _oid(game_id)
    if not oid:
        return None
    fields = {**fields, "updated_at": datetime.now(timezone.utc)}
    await db.db.games.update_one({"_id": oid, "user_id": user_id}, {"$set": fields})
    return await get(user_id, game_id)


async def played(user_id: str, game_id: str) -> bool:
    oid = _oid(game_id)
    if not oid:
        return False
    result = await db.db.games.update_one(
        {"_id": oid, "user_id": user_id}, {"$set": {"last_played_at": datetime.now(timezone.utc)}})
    return result.matched_count == 1


async def delete(user_id: str, game_id: str) -> bool:
    oid = _oid(game_id)
    if not oid:
        return False
    result = await db.db.games.delete_one({"_id": oid, "user_id": user_id})
    return result.deleted_count == 1
