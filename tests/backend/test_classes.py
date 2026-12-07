"""«Менің сыныптарым»: class lists for the teacher's tools.

What has to hold:
- only «Аты Т.» is ever stored, whatever was pasted or sent;
- a teacher sees, changes and deletes only their own classes;
- "бүгін жоқ" is for today only;
- deleting a class or the account removes the list from the database.
"""

import asyncio
import uuid
from datetime import datetime, timedelta, timezone

import pytest
from bson import ObjectId


def run_db(coro):
    return asyncio.run(coro)


@pytest.fixture
def signup(backend, monkeypatch):
    from app.services import mailer
    from fastapi.testclient import TestClient

    monkeypatch.setattr(mailer, "send_later", lambda *args, **kwargs: None)
    opened = []

    def _make(role="teacher"):
        client = TestClient(backend.app)
        client.__enter__()
        opened.append(client)
        response = client.post("/api/auth/signup", json={
            "email": f"c{uuid.uuid4().hex[:10]}@school.kz", "password": "password123",
            "name": "Мұғалім", "role": role})
        assert response.status_code == 201, response.text
        return client, response.json()["user"]

    yield _make
    for client in opened:
        client.__exit__(None, None, None)


def names(cls):
    return [s["name"] for s in cls["students"]]


def make_class(client, name="8С", students=("Нұрлан А.", "Айгүл С.", "Дана")):
    response = client.post("/api/classes", json={
        "name": name, "students": [{"name": n} for n in students]})
    assert response.status_code == 201, response.text
    return response.json()


# ----------------------------------------------------------------- names --


class TestOnlyTheFirstNameAndALetter:
    @pytest.mark.parametrize("raw, kept", [
        ("Нұрлан Ахметов", "Нұрлан А."),
        ("Нұрлан Ахметов Серікұлы", "Нұрлан А."),
        ("  Айгүл   Серікова  ", "Айгүл С."),
        ("НҰРЛАН АХМЕТОВ", "Нұрлан А."),
        ("нұрлан ахметов", "Нұрлан А."),
        ("Дана", "Дана"),
        ("Нұрлан А.", "Нұрлан А."),
        ("А. Нұрлан", "Нұрлан А."),
        ("Нұрлан 030512500123", "Нұрлан"),
        ("12. Әли 12.05.2012 Ғабитов", "Әли Ғ."),
        ("Анна-Мария Ли", "Анна-Мария Л."),
        ("123 456", ""),
        ("", ""),
    ])
    def test_the_rule(self, raw, kept):
        from app.services.roster import clean_student_name

        assert clean_student_name(raw) == kept

    def test_a_request_that_skipped_the_interface_still_cannot_store_more(self, signup, backend):
        client, user = signup()
        cls = make_class(client, students=("Нұрлан Ахметов Серікұлы 030512500123", "  ", "Айгүл"))

        assert names(cls) == ["Нұрлан А.", "Айгүл"]
        stored = run_db(backend.db.db.classes.find_one({"_id": ObjectId(cls["id"])}))
        assert "Ахметов" not in str(stored) and "030512500123" not in str(stored)


# ------------------------------------------------------------- ownership --


class TestOwnClassesOnly:
    def test_a_student_account_is_refused(self, signup):
        client, _ = signup(role="student")
        assert client.get("/api/classes").status_code == 403
        assert client.post("/api/classes", json={"name": "8С"}).status_code == 403

    def test_signed_out_is_refused(self, anon_client):
        assert anon_client.get("/api/classes").status_code == 401

    def test_another_teacher_cannot_see_change_or_delete_it(self, signup):
        mine, _ = signup()
        theirs, _ = signup()
        cls = make_class(mine)
        path = f"/api/classes/{cls['id']}"

        assert theirs.get("/api/classes").json()["items"] == []
        assert theirs.get(path).status_code == 404
        assert theirs.patch(path, json={"name": "Менікі"}).status_code == 404
        assert theirs.put(f"{path}/absent", json={"ids": []}).status_code == 404
        assert theirs.delete(path).status_code == 404
        assert mine.get(path).json()["name"] == "8С"

    def test_a_made_up_id_is_not_found(self, signup):
        client, _ = signup()
        assert client.get("/api/classes/not-an-id").status_code == 404
        assert client.get(f"/api/classes/{ObjectId()}").status_code == 404


# --------------------------------------------------------------- editing --


class TestEditing:
    def test_listing_is_by_name(self, signup):
        client, _ = signup()
        make_class(client, "9А")
        make_class(client, "8С")
        assert [c["name"] for c in client.get("/api/classes").json()["items"]] == ["8С", "9А"]

    def test_a_class_needs_a_name(self, signup):
        client, _ = signup()
        response = client.post("/api/classes", json={"name": "   "})
        assert response.status_code == 400 and response.json()["code"] == "class_name_required"

    def test_one_name_once(self, signup):
        client, _ = signup()
        make_class(client, "8С")
        assert client.post("/api/classes", json={"name": "8с"}).json()["code"] == "class_exists"
        other = make_class(client, "9А")
        renamed = client.patch(f"/api/classes/{other['id']}", json={"name": "8С"})
        assert renamed.status_code == 409

    def test_ids_survive_an_edit_of_the_list(self, signup):
        client, _ = signup()
        cls = make_class(client)
        nurlan, aigul, dana = cls["students"]

        edited = client.patch(f"/api/classes/{cls['id']}", json={"students": [
            {"id": aigul["id"], "name": "Айгүл С."},
            {"id": nurlan["id"], "name": "Нұрлан Ахметов"},
            {"name": "Ерлан Б."},
        ]}).json()

        assert names(edited) == ["Айгүл С.", "Нұрлан А.", "Ерлан Б."]
        assert [s["id"] for s in edited["students"][:2]] == [aigul["id"], nurlan["id"]]
        assert edited["students"][2]["id"] not in {nurlan["id"], aigul["id"], dana["id"]}

    def test_an_id_the_class_did_not_have_is_replaced(self, signup):
        client, _ = signup()
        cls = make_class(client)
        edited = client.patch(f"/api/classes/{cls['id']}", json={"students": [
            {"id": "chosen", "name": "Ерлан"}]}).json()
        assert edited["students"][0]["id"] != "chosen"

    def test_limits(self, signup, backend):
        from app.repositories import classes

        client, _ = signup()
        too_many = [{"name": f"Оқушы{i}"} for i in range(classes.MAX_STUDENTS + 1)]
        response = client.post("/api/classes", json={"name": "8С", "students": too_many})
        assert response.json()["code"] == "too_many_students"

        for i in range(classes.MAX_CLASSES):
            make_class(client, f"Сынып {i}", students=())
        response = client.post("/api/classes", json={"name": "Тағы бір"})
        assert response.json()["code"] == "too_many_classes"


# ---------------------------------------------------------------- absent --


class TestAwayToday:
    def test_marked_away_today(self, signup):
        client, _ = signup()
        cls = make_class(client)
        nurlan = cls["students"][0]["id"]

        marked = client.put(f"/api/classes/{cls['id']}/absent", json={"ids": [nurlan, "nobody"]}).json()

        assert marked["absent"] == [nurlan]
        assert client.get(f"/api/classes/{cls['id']}").json()["absent"] == [nurlan]

    def test_tomorrow_everyone_is_back(self, signup, monkeypatch):
        from app.services import roster

        client, _ = signup()
        cls = make_class(client)
        client.put(f"/api/classes/{cls['id']}/absent", json={"ids": [cls["students"][0]["id"]]})

        tomorrow = datetime.now(timezone.utc) + timedelta(days=1)
        monkeypatch.setattr(roster, "datetime", type("D", (), {"now": staticmethod(lambda tz=None: tomorrow)}))

        assert client.get(f"/api/classes/{cls['id']}").json()["absent"] == []

    def test_a_student_taken_off_the_list_is_not_away(self, signup):
        client, _ = signup()
        cls = make_class(client)
        nurlan, aigul, _dana = cls["students"]
        client.put(f"/api/classes/{cls['id']}/absent", json={"ids": [nurlan["id"]]})

        edited = client.patch(f"/api/classes/{cls['id']}", json={"students": [aigul]}).json()

        assert edited["absent"] == []


# -------------------------------------------------------------- deletion --


class TestDeletion:
    def test_deleting_a_class_removes_it(self, signup, backend):
        client, _ = signup()
        cls = make_class(client)

        assert client.delete(f"/api/classes/{cls['id']}").status_code == 204
        assert run_db(backend.db.db.classes.find_one({"_id": ObjectId(cls["id"])})) is None
        assert client.get("/api/classes").json()["items"] == []

    def test_deleting_the_account_removes_its_classes(self, signup, backend):
        client, user = signup()
        make_class(client)
        make_class(client, "9А")

        assert client.delete("/api/auth/account").status_code == 200
        assert run_db(backend.db.db.classes.count_documents({"user_id": user["id"]})) == 0


# ---------------------------------------------------------------- groups --


class TestGroupsRemembered:
    def test_a_used_split_is_remembered_cleaned(self, signup):
        client, _ = signup()
        cls = make_class(client)
        a, b, c = (s["id"] for s in cls["students"])

        saved = client.post(f"/api/classes/{cls['id']}/groups", json={
            "groups": [[a, b, "stranger"], [c, a], []]}).json()

        assert saved["recentGroups"] == [[[a, b], [c]]]

    def test_only_the_last_five(self, signup):
        client, _ = signup()
        cls = make_class(client)
        a, b, c = (s["id"] for s in cls["students"])
        for i in range(7):
            pair = [[a, b], [c]] if i % 2 else [[a, c], [b]]
            last = client.post(f"/api/classes/{cls['id']}/groups", json={"groups": pair}).json()

        assert len(last["recentGroups"]) == 5
        assert last["recentGroups"][-1] == [[a, c], [b]]

    def test_not_for_another_teacher(self, signup):
        mine, _ = signup()
        theirs, _ = signup()
        cls = make_class(mine)
        ids = [s["id"] for s in cls["students"]]

        assert theirs.post(f"/api/classes/{cls['id']}/groups", json={"groups": [ids]}).status_code == 404
        assert mine.get(f"/api/classes/{cls['id']}").json()["recentGroups"] == []
