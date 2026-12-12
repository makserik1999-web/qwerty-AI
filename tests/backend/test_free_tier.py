"""The free tier, the landing page's question, and the student's own plan.

- free_budget: what the free tier may cost across accounts - per address and
  for everybody - so a thousand e-mail addresses bring no thousand days.
- /api/demo: a visitor's question, answered in writing, a couple a day.
- /api/plans/public: the prices, for somebody who has not signed up.
- «Оқушы»: a student's plan, bought like a teacher's, offered to students only.
"""

import asyncio
import uuid
from datetime import datetime, timedelta, timezone

import pytest
from bson import ObjectId


def run_db(coro):
    return asyncio.run(coro)


@pytest.fixture(autouse=True)
def _fresh(backend):
    """Every test starts with nothing used: the whole suite is one address."""
    from app.ws.manager import agent_manager

    run_db(backend.db.db.free_usage.delete_many({}))
    features = set(agent_manager.agent_features)
    yield
    run_db(backend.db.db.free_usage.delete_many({}))
    agent_manager.agent_features = features
    agent_manager.pending_requests.clear()


@pytest.fixture
def agent(backend, monkeypatch):
    """An agent that answers in writing at once, through the real result path's shape."""
    from app.ws.manager import agent_manager

    sent = []

    async def fake_send(**kwargs):
        sent.append(kwargs)
        info = agent_manager.pending_requests.get(kwargs["request_id"]) or {}
        future = info.get("future")
        if future is not None and not future.done():
            future.set_result({"status": "complete", "text": "Жауап: $c^{2} = a^{2} + b^{2}$"})

    monkeypatch.setattr(agent_manager, "send_to_agent", fake_send)
    monkeypatch.setattr(agent_manager, "agent_connection", object())
    monkeypatch.setattr(agent_manager, "agent_features", {"text_only"})
    return sent


# ------------------------------------------------------------ free budget --


class TestTheFreeBudget:
    def test_an_address_gets_its_share_and_no_more(self, backend, monkeypatch):
        from app.services import free_budget

        monkeypatch.setattr(backend.config, "FREE_PER_IP_PER_DAY", 2)
        run_db(free_budget.take(free_budget.FREE, "1.1.1.1", "a"))
        run_db(free_budget.take(free_budget.FREE, "1.1.1.1", "b"))
        with pytest.raises(free_budget.FreeLimitReached) as caught:
            run_db(free_budget.take(free_budget.FREE, "1.1.1.1", "c"))
        assert caught.value.scope == "ip" and caught.value.next_at
        # Another address is not this one's problem.
        run_db(free_budget.take(free_budget.FREE, "2.2.2.2", "d"))

    def test_the_whole_service_has_a_ceiling(self, backend, monkeypatch):
        from app.services import free_budget

        monkeypatch.setattr(backend.config, "FREE_PER_DAY", 3)
        for n in range(3):
            run_db(free_budget.take(free_budget.FREE, f"10.0.0.{n}", f"r{n}"))
        with pytest.raises(free_budget.FreeLimitReached) as caught:
            run_db(free_budget.take(free_budget.FREE, "10.0.0.9", "r9"))
        assert caught.value.scope == "all"

    def test_guests_count_against_the_free_ceiling_too(self, backend, monkeypatch):
        from app.services import free_budget

        monkeypatch.setattr(backend.config, "FREE_PER_DAY", 1)
        run_db(free_budget.take(free_budget.GUEST, "3.3.3.3", "g"))
        with pytest.raises(free_budget.FreeLimitReached):
            run_db(free_budget.take(free_budget.FREE, "4.4.4.4", "f"))

    def test_work_that_never_finished_gives_its_use_back(self, backend, monkeypatch):
        from app.services import free_budget

        monkeypatch.setattr(backend.config, "FREE_PER_IP_PER_DAY", 1)
        run_db(free_budget.take(free_budget.FREE, "5.5.5.5", "x"))
        run_db(free_budget.release("x"))
        run_db(free_budget.release("x"))
        run_db(free_budget.take(free_budget.FREE, "5.5.5.5", "y"))

    def test_a_day_later_it_no_longer_counts(self, backend, monkeypatch):
        from app.services import free_budget

        monkeypatch.setattr(backend.config, "FREE_PER_IP_PER_DAY", 1)
        run_db(backend.db.db.free_usage.insert_one({
            "ref": "old", "pool": "free", "ip": free_budget.ip_key("6.6.6.6"),
            "at": datetime.now(timezone.utc) - timedelta(hours=25)}))
        run_db(free_budget.take(free_budget.FREE, "6.6.6.6", "new"))

    def test_the_address_itself_is_never_stored(self, backend):
        from app.services import free_budget

        run_db(free_budget.take(free_budget.FREE, "7.7.7.7", "z"))
        stored = run_db(backend.db.db.free_usage.find_one({"ref": "z"}))
        assert "7.7.7.7" not in str(stored)


# ------------------------------------------------------------- the guest --


class TestAVisitorsQuestion:
    def test_is_answered_in_writing_without_an_account(self, anon_client, agent):
        status = anon_client.get("/api/demo").json()
        assert status == {"enabled": True, "left": 2, "limit": 2}

        response = anon_client.post("/api/demo/explain", json={"question": "Пифагор теоремасы деген не?"})

        assert response.status_code == 200, response.text
        body = response.json()
        assert "c^{2}" in body["text"] and body["fromLibrary"] is False and body["left"] == 1
        [call] = agent
        assert call["text_only"] is True and call["user_id"] == "" and call["narration"] is False

    def test_a_couple_a_day_then_sign_up(self, anon_client, agent):
        for _ in range(2):
            assert anon_client.post("/api/demo/explain", json={"question": "сұрақ"}).status_code == 200

        third = anon_client.post("/api/demo/explain", json={"question": "сұрақ"})

        assert third.status_code == 429
        assert third.json()["code"] == "guest_limit" and third.json()["scope"] == "ip"
        assert len(agent) == 2

    def test_a_failed_answer_is_not_counted(self, backend, anon_client, monkeypatch):
        from app.ws.manager import agent_manager

        async def failing(**kwargs):
            future = agent_manager.pending_requests[kwargs["request_id"]]["future"]
            future.set_result({"status": "error", "text": ""})

        monkeypatch.setattr(agent_manager, "send_to_agent", failing)
        monkeypatch.setattr(agent_manager, "agent_connection", object())
        monkeypatch.setattr(agent_manager, "agent_features", {"text_only"})

        response = anon_client.post("/api/demo/explain", json={"question": "сұрақ"})

        assert response.status_code == 502 and response.json()["code"] == "demo_failed"
        assert anon_client.get("/api/demo").json()["left"] == 2

    def test_an_older_agent_is_never_asked(self, anon_client, agent, monkeypatch):
        from app.ws.manager import agent_manager

        monkeypatch.setattr(agent_manager, "agent_features", set())

        response = anon_client.post("/api/demo/explain", json={"question": "сұрақ"})

        assert response.status_code == 503 and response.json()["code"] == "demo_unavailable"
        assert agent == []
        assert anon_client.get("/api/demo").json()["enabled"] is False

    def test_a_question_must_be_a_question(self, anon_client, agent):
        assert anon_client.post("/api/demo/explain", json={"question": "  "}).status_code == 400
        assert anon_client.post("/api/demo/explain", json={"question": "а" * 301}).status_code == 400
        assert agent == []

    def test_the_library_answers_first_for_free(self, anon_client, agent, monkeypatch):
        from app.services import cache_service

        async def hit(prompt, screenshots, variant=""):
            return {"educator_text": "Дайын жауап", "video_url": "/media/rendered_1.mp4"}

        monkeypatch.setattr(cache_service, "lookup", hit)

        body = anon_client.post("/api/demo/explain", json={"question": "Пифагор"}).json()

        assert body["text"] == "Дайын жауап" and body["fromLibrary"] is True
        assert agent == []


# -------------------------------------------------------------- the prices --


class TestThePrices:
    def test_are_public_and_include_the_students_plan(self, anon_client):
        body = anon_client.get("/api/plans/public").json()

        by_id = {o["_id"]: o for o in body["offers"]}
        assert by_id["oqushy_month"]["price"] == 1990
        assert by_id["oqushy_month"]["audience"] == "student"
        assert by_id["oqushy_month"]["limits"]["videos"] == 8
        assert by_id["ustaz_month"]["audience"] == "teacher"
        assert body["trial_limits"]["videos"] >= 1
        assert body["free"]["student_answers_per_day"] == 15
        assert body["free"]["guest_questions"] == 2

    def test_each_account_is_offered_its_own(self, client, new_user):
        new_user(role="student")
        assert [o["_id"] for o in client.get("/api/plan").json()["offers"]] == ["oqushy_month"]

        new_user(role="teacher")
        ids = [o["_id"] for o in client.get("/api/plan").json()["offers"]]
        assert "oqushy_month" not in ids and "ustaz_month" in ids


class TestBuyingIt:
    @pytest.fixture(autouse=True)
    def kaspi(self, backend, monkeypatch):
        monkeypatch.setattr(backend.config, "KASPI_PAY_PHONE", "+7 707 000 00 00")
        monkeypatch.setattr(backend.config, "KASPI_PAY_NAME", "Иса Ә.")

    def test_a_student_orders_oqushy_and_not_ustaz(self, client, new_user):
        new_user(role="student")
        assert client.post("/api/payments", json={"plan_id": "oqushy_month"}).status_code == 201
        refused = client.post("/api/payments", json={"plan_id": "ustaz_month"})
        assert refused.status_code == 403 and refused.json()["code"] == "teacher_only"

    def test_a_teacher_does_not_order_the_students_plan(self, client, new_user):
        new_user(role="teacher")
        refused = client.post("/api/payments", json={"plan_id": "oqushy_month"})
        assert refused.status_code == 403 and refused.json()["code"] == "student_only"

    def test_a_students_payment_earns_no_referral_month(self, backend, new_user):
        from app.services import referrals

        inviter = new_user(role="teacher")
        student = new_user(role="student")
        run_db(backend.db.db.users.update_one({"_id": ObjectId(student["id"])},
                                              {"$set": {"referred_by": inviter["id"]}}))

        reward = run_db(referrals.on_payment_confirmed(
            {"kind": "subscription", "user_id": student["id"], "code": "X"}))

        assert reward is None


# ------------------------------------------------------- a paying student --


def ask(client, question, **extra):
    with client.websocket_connect("/ws") as ws:
        ws.send_json({"type": "create_chat", "data": {"title": "t"}})
        chat_id = ws.receive_json()["data"]["id"]
        ws.send_json({"type": "user_message", "data": {"chat_id": chat_id, "prompt": question, **extra}})
        return ws.receive_json()


class TestAPayingStudent:
    @pytest.fixture
    def paid(self, backend, client, new_user):
        from app.services import plans

        student = new_user(role="student")
        doc = run_db(backend.db.db.users.find_one({"_id": ObjectId(student["id"])}))
        run_db(plans.grant(doc, plans.OQUSHY_MONTH))
        return student

    def test_asks_for_the_animation_and_gets_a_video(self, backend, client, paid, agent):
        frame = ask(client, f"сұрақ {uuid.uuid4().hex[:6]}", want_video=True)

        assert frame["type"] == "message_received"
        [call] = agent
        assert call["text_only"] is False
        doc = run_db(backend.db.db.users.find_one({"_id": ObjectId(paid["id"])}))
        assert doc["period"]["used"]["videos"] == 1

    def test_without_asking_the_answer_is_written_and_not_free_tier(self, backend, client, paid, agent):
        frame = ask(client, f"сұрақ {uuid.uuid4().hex[:6]}")

        assert frame["type"] == "message_received"
        [call] = agent
        assert call["text_only"] is True
        # Paid for: not counted against the free tier.
        assert run_db(backend.db.db.free_usage.count_documents({})) == 0

    def test_has_no_daily_fifteen(self, backend, client, paid):
        allowance = client.get("/api/plan").json()["student_answers"]
        assert allowance["paid"] is True and allowance["limit"] == backend.config.STUDENT_PAID_ANSWERS_PER_DAY


class TestAFreeStudent:
    def test_a_written_answer_counts_against_the_free_tier(self, backend, client, new_user, agent):
        new_user(role="student")

        frame = ask(client, f"сұрақ {uuid.uuid4().hex[:6]}")

        assert frame["type"] == "message_received"
        assert run_db(backend.db.db.free_usage.count_documents({"pool": "free"})) == 1

    def test_cannot_ask_for_a_video(self, client, new_user, agent):
        new_user(role="student")
        ask(client, f"сұрақ {uuid.uuid4().hex[:6]}", want_video=True)
        [call] = agent
        assert call["text_only"] is True

    def test_is_told_when_the_free_tier_is_full(self, backend, client, new_user, agent, monkeypatch):
        monkeypatch.setattr(backend.config, "FREE_PER_IP_PER_DAY", 0)
        student = new_user(role="student")

        frame = ask(client, f"сұрақ {uuid.uuid4().hex[:6]}")

        assert frame["type"] == "error" and frame["data"]["code"] == "free_busy"
        assert agent == []
        # The student's own count is given back: the day was not theirs to lose.
        doc = run_db(backend.db.db.users.find_one({"_id": ObjectId(student["id"])}))
        assert not doc.get("student_answers")
