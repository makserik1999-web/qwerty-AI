"""A student's new question is answered in writing, a few times a day.

A video is a paid render and a teacher's plan pays for it; a student used to
get nothing at all for a question the library had no answer to. Now the
agent is asked for the explanation alone - one model call - counted per
account over any 24 hours (STUDENT_ANSWERS_PER_DAY). A teacher's path does
not change, and with written answers off a student is refused as before
(test_teacher_only_generation.py).
"""

import asyncio
import uuid
from datetime import datetime, timedelta, timezone

import pytest
from bson import ObjectId


def run_db(coro):
    return asyncio.run(coro)


def ask(client, question, frames_expected=1):
    with client.websocket_connect("/ws") as ws:
        ws.send_json({"type": "create_chat", "data": {"title": "t"}})
        chat_id = ws.receive_json()["data"]["id"]
        ws.send_json({"type": "user_message", "data": {"chat_id": chat_id, "prompt": question}})
        return chat_id, [ws.receive_json() for _ in range(frames_expected)]


@pytest.fixture
def agent(backend, monkeypatch):
    """An agent that can answer in writing; records what it was sent."""
    from app.ws.manager import agent_manager

    sent = []

    async def fake_send(**kwargs):
        sent.append(kwargs)

    monkeypatch.setattr(agent_manager, "send_to_agent", fake_send)
    monkeypatch.setattr(agent_manager, "agent_connection", object())
    monkeypatch.setattr(agent_manager, "agent_features", {"text_only", "ack"})
    yield sent
    agent_manager.pending_requests.clear()


def _entries(backend, user_id):
    doc = run_db(backend.db.db.users.find_one({"_id": ObjectId(user_id)})) or {}
    return doc.get("student_answers") or []


class TestAStudentsQuestion:
    def test_goes_to_the_agent_as_text_only(self, backend, client, new_user, agent):
        student = new_user(role="student")

        _, frames = ask(client, f"неге аспан көк {uuid.uuid4().hex[:6]}")

        assert frames[0]["type"] == "message_received"
        [call] = agent
        assert call["text_only"] is True
        assert call["watermark"] is None
        # Counted on the student's own list, not on a plan.
        assert len(_entries(backend, student["id"])) == 1
        from app.ws.manager import agent_manager

        info = agent_manager.pending_requests[_entries(backend, student["id"])[0]["ref"]]
        assert info["text_only"] is True

    def test_a_teacher_still_asks_for_a_video(self, backend, client, new_user, agent):
        teacher = new_user(role="teacher")

        ask(client, f"неге аспан көк {uuid.uuid4().hex[:6]}")

        [call] = agent
        assert call["text_only"] is False
        assert _entries(backend, teacher["id"]) == []

    def test_is_refused_once_the_day_is_used_up(self, backend, client, new_user, agent, monkeypatch):
        monkeypatch.setattr(backend.config, "STUDENT_ANSWERS_PER_DAY", 2)
        student = new_user(role="student")
        now = datetime.now(timezone.utc)
        run_db(backend.db.db.users.update_one({"_id": ObjectId(student["id"])}, {"$set": {
            "student_answers": [{"ref": "a", "at": now - timedelta(hours=3)},
                                {"ref": "b", "at": now - timedelta(hours=1)}]}}))

        chat_id, [frame] = ask(client, f"сұрақ {uuid.uuid4().hex[:6]}")

        assert frame["type"] == "error"
        assert frame["data"]["code"] == "student_limit"
        assert frame["data"]["chat_id"] == chat_id
        # The oldest answer is the next to stop counting.
        back = datetime.fromisoformat(frame["data"]["next_at"])
        assert abs((back - (now + timedelta(hours=21))).total_seconds()) < 5
        assert agent == []
        assert run_db(backend.db.db.messages.count_documents({"chat_id": chat_id})) == 0

    def test_answers_older_than_a_day_do_not_count(self, backend, client, new_user, agent, monkeypatch):
        monkeypatch.setattr(backend.config, "STUDENT_ANSWERS_PER_DAY", 1)
        student = new_user(role="student")
        old = datetime.now(timezone.utc) - timedelta(hours=25)
        run_db(backend.db.db.users.update_one({"_id": ObjectId(student["id"])}, {"$set": {
            "student_answers": [{"ref": "old", "at": old}]}}))

        _, frames = ask(client, f"сұрақ {uuid.uuid4().hex[:6]}")

        assert frames[0]["type"] == "message_received"
        assert [e["ref"] for e in _entries(backend, student["id"])] != ["old"]

    def test_switched_off_means_the_library_only(self, backend, client, new_user, agent, monkeypatch):
        monkeypatch.setattr(backend.config, "STUDENT_ANSWERS_PER_DAY", 0)
        new_user(role="student")

        _, [frame] = ask(client, f"сұрақ {uuid.uuid4().hex[:6]}")

        assert frame["data"]["code"] == "teacher_only"
        assert agent == []

    def test_an_older_agent_is_never_asked(self, backend, client, new_user, agent, monkeypatch):
        """One that cannot skip the video would render it: refused instead."""
        from app.ws.manager import agent_manager

        monkeypatch.setattr(agent_manager, "agent_features", {"ack"})
        new_user(role="student")

        _, [frame] = ask(client, f"сұрақ {uuid.uuid4().hex[:6]}")

        assert frame["data"]["code"] == "teacher_only"
        assert agent == []


class TestTheCount:
    def test_a_failed_answer_gives_its_entry_back(self, backend, new_user):
        from app.services import student_quota

        student = new_user(role="student")
        user = {"_id": ObjectId(student["id"])}
        run_db(student_quota.reserve(user, "req-1"))
        run_db(student_quota.reserve(user, "req-2"))

        run_db(student_quota.release("req-1"))
        run_db(student_quota.release("req-1"))  # twice is harmless

        assert [e["ref"] for e in _entries(backend, student["id"])] == ["req-2"]

    def test_allowance_says_what_is_left(self, backend, new_user, monkeypatch):
        from app.services import student_quota

        monkeypatch.setattr(backend.config, "STUDENT_ANSWERS_PER_DAY", 2)
        student = new_user(role="student")
        user = {"_id": ObjectId(student["id"])}

        assert run_db(student_quota.allowance(user))["left"] == 2
        run_db(student_quota.reserve(user, "x"))
        run_db(student_quota.reserve(user, "y"))
        allowance = run_db(student_quota.allowance(user))
        assert allowance["left"] == 0 and allowance["used"] == 2 and allowance["nextAt"]
        with pytest.raises(student_quota.StudentLimitReached):
            run_db(student_quota.reserve(user, "z"))

    def test_the_plan_page_carries_it_for_a_student_only(self, client, new_user):
        new_user(role="student")
        body = client.get("/api/plan").json()
        assert body["student_answers"]["limit"] >= 1

        new_user(role="teacher")
        assert "student_answers" not in client.get("/api/plan").json()


class TestTheAnswer:
    def test_is_saved_and_sent_as_written(self, backend, new_user):
        """The interface must not offer to retry an animation nobody asked for."""
        from app.repositories.chats import create_chat
        from app.repositories.messages import get_chat_messages, save_message

        student = new_user(role="student")
        chat = run_db(create_chat(student["id"], "t"))
        run_db(save_message(chat["id"], "assistant", "Жауап", text_only=True))
        run_db(save_message(chat["id"], "assistant", "Видеосыз", video_url=None))

        written, other = run_db(get_chat_messages(chat["id"]))
        assert written["text_only"] is True
        assert "text_only" not in other


class TestARoundTrip:
    """Through the real agent channel: what the student gets back, and the count."""

    def _ask(self, client, agent_secret, reply):
        with client.websocket_connect("/ws/agent") as agent:
            agent.send_json({"type": "auth", "token": agent_secret, "features": ["text_only"]})
            assert agent.receive_json().get("type") == "auth_ok"
            with client.websocket_connect("/ws") as ws:
                ws.send_json({"type": "create_chat", "data": {"title": "t"}})
                chat_id = ws.receive_json()["data"]["id"]
                ws.send_json({"type": "user_message", "data": {
                    "chat_id": chat_id, "prompt": f"сұрақ {uuid.uuid4().hex[:8]}"}})
                assert ws.receive_json()["type"] == "message_received"
                sent = agent.receive_json()
                agent.send_json({"request_id": sent["request_id"], **reply})
                return ws.receive_json(), sent

    def test_the_written_answer_arrives_marked_and_stays_counted(self, backend, client, new_user, agent_secret):
        student = new_user(role="student")

        frame, sent = self._ask(client, agent_secret,
                                {"status": "complete", "text": "Қадамдық түсіндірме", "video_path": ""})

        assert sent["text_only"] is True
        assert frame["type"] == "ai_response"
        assert frame["data"]["text_only"] is True
        assert frame["data"]["video_url"] is None
        assert len(_entries(backend, student["id"])) == 1

    def test_a_failed_answer_is_not_counted(self, backend, client, new_user, agent_secret):
        student = new_user(role="student")

        frame, _ = self._ask(client, agent_secret, {"status": "error", "error": "model down"})

        assert frame["type"] == "error"
        assert _entries(backend, student["id"]) == []


@pytest.fixture(autouse=True)
def _forget_agent_features(backend):
    """The handshake above leaves `text_only` declared; later tests expect none."""
    from app.ws.manager import agent_manager

    before = set(agent_manager.agent_features)
    yield
    agent_manager.agent_features = before
    agent_manager.pending_requests.clear()
