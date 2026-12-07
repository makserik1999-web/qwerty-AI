"""«Менің сыныптарым»: a teacher's class lists, for the tools and games.

Teachers only, and each teacher only ever sees their own: every query carries
the account's id, and a class that is not theirs is "not found" - the same
answer as one that does not exist, so ids cannot be probed.

The lists are stored as «Аты Т.» whatever was pasted (services/roster.py),
and never leave for a model: nothing in the generation paths reads this
collection.
"""

from fastapi import APIRouter, Request, Response
from pymongo.errors import DuplicateKeyError

from app.errors import HTTPExceptionJson
from app.models import AbsentUpdate, ClassCreate, ClassUpdate, GroupsRecord
from app.repositories import classes as repo
from app.security.roles import require_teacher
from app.services.roster import clean_class_name

router = APIRouter()


def _name(raw: str) -> str:
    name = clean_class_name(raw, repo.CLASS_NAME_MAX)
    if not name:
        raise HTTPExceptionJson(400, "The class needs a name", code="class_name_required")
    return name


def _check_size(count: int) -> None:
    if count > repo.MAX_STUDENTS:
        raise HTTPExceptionJson(
            400, f"At most {repo.MAX_STUDENTS} students in a class",
            code="too_many_students", limit=repo.MAX_STUDENTS)


def _not_found() -> HTTPExceptionJson:
    return HTTPExceptionJson(404, "Class not found", code="class_not_found")


def _exists() -> HTTPExceptionJson:
    return HTTPExceptionJson(409, "There is a class with this name already", code="class_exists")


@router.get("/api/classes")
async def list_classes(request: Request):
    user = await require_teacher(request)
    return {"items": await repo.list_for(str(user["_id"]))}


@router.post("/api/classes", status_code=201)
async def create_class(body: ClassCreate, request: Request):
    user = await require_teacher(request)
    user_id = str(user["_id"])
    name = _name(body.name)
    _check_size(len(body.students))
    if await repo.count_for(user_id) >= repo.MAX_CLASSES:
        raise HTTPExceptionJson(
            400, f"At most {repo.MAX_CLASSES} classes", code="too_many_classes", limit=repo.MAX_CLASSES)
    if await repo.name_taken(user_id, name):
        raise _exists()
    students = repo.build_students((s.model_dump() for s in body.students), [])
    try:
        return await repo.create(user_id, name, students)
    except DuplicateKeyError:
        # The same name from two tabs at once: the index decides.
        raise _exists() from None


@router.get("/api/classes/{class_id}")
async def get_class(class_id: str, request: Request):
    user = await require_teacher(request)
    found = await repo.get(class_id, str(user["_id"]))
    if not found:
        raise _not_found()
    return found


@router.patch("/api/classes/{class_id}")
async def update_class(class_id: str, body: ClassUpdate, request: Request):
    user = await require_teacher(request)
    user_id = str(user["_id"])
    current = await repo.raw(class_id, user_id)
    if not current:
        raise _not_found()

    changes: dict = {}
    if body.name is not None:
        name = _name(body.name)
        if await repo.name_taken(user_id, name, except_id=current["_id"]):
            raise _exists()
        changes["name"] = name
    if body.students is not None:
        _check_size(len(body.students))
        changes["students"] = repo.build_students(
            (s.model_dump() for s in body.students), current.get("students") or [])
    if not changes:
        return await repo.get(class_id, user_id)
    try:
        updated = await repo.update(class_id, user_id, changes)
    except DuplicateKeyError:
        raise _exists() from None
    if not updated:
        raise _not_found()
    return updated


@router.put("/api/classes/{class_id}/absent")
async def set_absent(class_id: str, body: AbsentUpdate, request: Request):
    """Who is away today. Tomorrow the list reads as empty again."""
    user = await require_teacher(request)
    updated = await repo.set_absent(class_id, str(user["_id"]), body.ids[: repo.MAX_STUDENTS])
    if not updated:
        raise _not_found()
    return updated


@router.post("/api/classes/{class_id}/groups")
async def record_groups(class_id: str, body: GroupsRecord, request: Request):
    """A split the teacher kept, remembered so the next avoids the same pairs."""
    user = await require_teacher(request)
    updated = await repo.record_groups(class_id, str(user["_id"]), body.groups)
    if not updated:
        raise _not_found()
    return updated


@router.delete("/api/classes/{class_id}", status_code=204)
async def delete_class(class_id: str, request: Request):
    user = await require_teacher(request)
    if not await repo.delete(class_id, str(user["_id"])):
        raise _not_found()
    return Response(status_code=204)
