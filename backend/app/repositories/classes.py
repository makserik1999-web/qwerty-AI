"""A teacher's classes: a name and the students in it, «Аты Т.» each.

What a class is for: the teacher's own tools on the board - picking a student,
splitting into groups, the teams of a game. Nothing here is ever sent to a
model; the lists stay between this collection and the teacher's screen.

Each student has an id of their own, so a rename does not lose who is away
today or who has already been in a group with whom.

"Бүгін жоқ" is kept with its date and means nothing on any other day: a
teacher who marked three students absent on Monday does not find them still
missing on Tuesday.
"""

import secrets
from datetime import datetime, timezone
from typing import Any, Dict, Iterable, List, Optional

from bson import ObjectId

from app.db import db
from app.services.roster import clean_student_name, local_today

MAX_CLASSES = 30
MAX_STUDENTS = 45
CLASS_NAME_MAX = 20
# Splits into groups remembered, so the next one can avoid the same pairs.
GROUPS_KEPT = 5


def _iso(value: Any) -> Optional[str]:
    return value.isoformat() if isinstance(value, datetime) else None


def _public(doc: Dict[str, Any]) -> Dict[str, Any]:
    students = [{"id": s["id"], "name": s["name"]} for s in doc.get("students") or []]
    absent = doc.get("absent") or {}
    present_ids = {s["id"] for s in students}
    away = (absent.get("ids") or []) if absent.get("date") == local_today() else []
    return {
        "id": str(doc["_id"]),
        "name": doc.get("name", ""),
        "students": students,
        "absent": [i for i in away if i in present_ids],
        # Newest last. Ids of students since taken off the list stay in here
        # and mean nothing; the splitter only looks at pairs it can make.
        "recentGroups": [entry.get("groups") or [] for entry in doc.get("recent_groups") or []],
        "createdAt": _iso(doc.get("created_at")),
        "updatedAt": _iso(doc.get("updated_at")),
    }


def _new_id(taken: set) -> str:
    while True:
        candidate = secrets.token_hex(4)
        if candidate not in taken:
            taken.add(candidate)
            return candidate


def build_students(incoming: Iterable[Dict[str, Any]], existing: List[Dict[str, Any]]) -> List[Dict[str, str]]:
    """The new list, cleaned, keeping the ids of students who were there.

    An id the class did not have is replaced: ids are this server's, not
    something a request can choose.
    """
    known = {s["id"] for s in existing}
    taken: set = set()
    result = []
    for item in incoming:
        name = clean_student_name(item.get("name", ""))
        if not name:
            continue
        wanted = item.get("id")
        if isinstance(wanted, str) and wanted in known and wanted not in taken:
            taken.add(wanted)
            sid = wanted
        else:
            sid = _new_id(taken | known)
            taken.add(sid)
        result.append({"id": sid, "name": name})
    return result


async def list_for(user_id: str) -> List[Dict[str, Any]]:
    cursor = db.db.classes.find({"user_id": user_id}).sort("name", 1).limit(MAX_CLASSES)
    return [_public(doc) async for doc in cursor]


async def count_for(user_id: str) -> int:
    return await db.db.classes.count_documents({"user_id": user_id})


async def name_taken(user_id: str, name: str, except_id: Optional[ObjectId] = None) -> bool:
    query: Dict[str, Any] = {"user_id": user_id, "name_key": name.casefold()}
    if except_id is not None:
        query["_id"] = {"$ne": except_id}
    return await db.db.classes.find_one(query, {"_id": 1}) is not None


async def create(user_id: str, name: str, students: List[Dict[str, str]]) -> Dict[str, Any]:
    now = datetime.now(timezone.utc)
    doc = {
        "user_id": user_id,
        "name": name,
        "name_key": name.casefold(),
        "students": students,
        "absent": {},
        "created_at": now,
        "updated_at": now,
    }
    result = await db.db.classes.insert_one(doc)
    doc["_id"] = result.inserted_id
    return _public(doc)


async def _owned(class_id: str, user_id: str) -> Optional[Dict[str, Any]]:
    """Owned by this teacher, or nothing: a guessed id finds nobody's class."""
    if not ObjectId.is_valid(class_id):
        return None
    return await db.db.classes.find_one({"_id": ObjectId(class_id), "user_id": user_id})


async def get(class_id: str, user_id: str) -> Optional[Dict[str, Any]]:
    doc = await _owned(class_id, user_id)
    return _public(doc) if doc else None


async def raw(class_id: str, user_id: str) -> Optional[Dict[str, Any]]:
    return await _owned(class_id, user_id)


async def update(class_id: str, user_id: str, changes: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    if not ObjectId.is_valid(class_id):
        return None
    changes = {**changes, "updated_at": datetime.now(timezone.utc)}
    if "name" in changes:
        changes["name_key"] = changes["name"].casefold()
    result = await db.db.classes.find_one_and_update(
        {"_id": ObjectId(class_id), "user_id": user_id},
        {"$set": changes},
        return_document=True,
    )
    return _public(result) if result else None


async def set_absent(class_id: str, user_id: str, ids: List[str]) -> Optional[Dict[str, Any]]:
    doc = await _owned(class_id, user_id)
    if not doc:
        return None
    known = {s["id"] for s in doc.get("students") or []}
    away = [i for i in dict.fromkeys(ids) if i in known]
    return await update(class_id, user_id, {"absent": {"date": local_today(), "ids": away}})


async def record_groups(class_id: str, user_id: str, groups: List[List[str]]) -> Optional[Dict[str, Any]]:
    """Remember a split the teacher used. Ids not in the class are dropped,
    a student is in one group at most, and only the last few splits are kept."""
    doc = await _owned(class_id, user_id)
    if not doc:
        return None
    known = {s["id"] for s in doc.get("students") or []}
    seen: set = set()
    clean: List[List[str]] = []
    for group in groups[:MAX_STUDENTS]:
        members = []
        for sid in group[:MAX_STUDENTS]:
            if isinstance(sid, str) and sid in known and sid not in seen:
                seen.add(sid)
                members.append(sid)
        if members:
            clean.append(members)
    if not clean:
        return _public(doc)
    entry = {"at": datetime.now(timezone.utc), "groups": clean}
    result = await db.db.classes.find_one_and_update(
        {"_id": doc["_id"], "user_id": user_id},
        {"$push": {"recent_groups": {"$each": [entry], "$slice": -GROUPS_KEPT}}},
        return_document=True,
    )
    return _public(result) if result else None


async def delete(class_id: str, user_id: str) -> bool:
    """Gone from the database, not marked as gone."""
    if not ObjectId.is_valid(class_id):
        return False
    result = await db.db.classes.delete_one({"_id": ObjectId(class_id), "user_id": user_id})
    return result.deleted_count > 0
