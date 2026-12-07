"""The mascot switch in Settings is kept with the account.

On the school's computer and on the teacher's own phone it is the same
choice, so it lives on the server - and it is a preference, so turning the
mascot off must not touch anything else on the profile.
"""

import uuid

import pytest


@pytest.fixture
def teacher(backend, monkeypatch):
    from app.services import mailer
    from fastapi.testclient import TestClient

    monkeypatch.setattr(mailer, "send_later", lambda *args, **kwargs: None)
    client = TestClient(backend.app)
    client.__enter__()
    response = client.post("/api/auth/signup", json={
        "email": f"m{uuid.uuid4().hex[:10]}@school.kz", "password": "password123",
        "name": "Мұғалім", "role": "teacher"})
    assert response.status_code == 201, response.text
    yield client, response.json()["user"]
    client.__exit__(None, None, None)


def test_a_new_account_has_the_mascot_on(teacher):
    _, user = teacher
    assert user["prefs"] == {"mascot": True}


def test_turning_it_off_is_remembered(teacher):
    client, user = teacher

    changed = client.patch("/api/auth/profile", json={"mascot": False})

    assert changed.status_code == 200
    assert changed.json()["user"]["prefs"]["mascot"] is False
    me = client.get("/api/auth/me").json()["user"]
    assert me["prefs"]["mascot"] is False
    assert me["name"] == user["name"] and me["email"] == user["email"]


def test_and_back_on(teacher):
    client, _ = teacher
    client.patch("/api/auth/profile", json={"mascot": False})
    client.patch("/api/auth/profile", json={"mascot": True})

    assert client.get("/api/auth/me").json()["user"]["prefs"]["mascot"] is True


def test_changing_the_name_leaves_the_switch_alone(teacher):
    client, _ = teacher
    client.patch("/api/auth/profile", json={"mascot": False})
    client.patch("/api/auth/profile", json={"name": "Жаңа есім"})

    me = client.get("/api/auth/me").json()["user"]
    assert me["prefs"]["mascot"] is False and me["name"] == "Жаңа есім"


def test_it_needs_a_session(anon_client):
    assert anon_client.patch("/api/auth/profile", json={"mascot": False}).status_code == 401
