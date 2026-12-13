"""The launch price: 2 990 ₸ a month for the first 32 teachers, held a year.

What matters is that the price on the page is the price of the order, that
the places are counted for real, and that the offer is gone - from the page
and from new orders - once they are.
"""

import asyncio
import uuid
from datetime import datetime, timedelta, timezone

import pytest
from bson import ObjectId


def run_db(coro):
    return asyncio.run(coro)


@pytest.fixture(autouse=True)
def kaspi(backend, monkeypatch):
    monkeypatch.setattr(backend.config, "KASPI_PAY_PHONE", "+7 707 000 00 00")
    monkeypatch.setattr(backend.config, "KASPI_PAY_NAME", "Иса Ә.")


@pytest.fixture(autouse=True)
def _clean(backend):
    """Every test starts with all 32 places free: none taken, none held."""
    def wipe():
        run_db(backend.db.db.promo_claims.delete_many({}))
        run_db(backend.db.db.payments.update_many({"promo": True, "status": {"$in": ["awaiting", "submitted"]}},
                                                  {"$set": {"status": "expired"}}))
        run_db(backend.db.db.plans.delete_one({"_id": "ustaz_month"}))
    wipe()
    yield
    wipe()


@pytest.fixture
def account(backend):
    from fastapi.testclient import TestClient

    opened = []

    def _make(role="teacher", staff=None):
        client = TestClient(backend.app)
        client.__enter__()
        opened.append(client)
        response = client.post("/api/auth/signup", json={
            "email": f"promo{uuid.uuid4().hex[:10]}@school.kz", "password": "password123",
            "name": "Тест", "role": role})
        assert response.status_code == 201, response.text
        client.user = response.json()["user"]
        if staff:
            run_db(backend.db.db.users.update_one({"_id": ObjectId(client.user["id"])},
                                                  {"$set": {"staff_role": staff}}))
        return client

    yield _make
    for client in opened:
        client.__exit__(None, None, None)


def order(client, plan_id="ustaz_month"):
    response = client.post("/api/payments", json={"plan_id": plan_id})
    assert response.status_code == 201, response.text
    return response.json()


def paid(admin, teacher, plan_id="ustaz_month"):
    made = order(teacher, plan_id)
    assert admin.post(f"/api/admin/payments/{made['id']}/confirm", json={}).status_code == 200
    return made


def places(backend, slots):
    """The offer with `slots` places, the rest of the plan as seeded."""
    from app.services import plans

    stored = dict(next(p for p in plans.DEFAULT_PLANS if p["_id"] == "ustaz_month"))
    stored["promo"] = {**stored["promo"], "slots": slots}
    run_db(backend.db.db.plans.replace_one({"_id": "ustaz_month"}, stored, upsert=True))


class TestThePage:
    def test_shows_the_old_price_struck_and_the_places(self, anon_client):
        body = anon_client.get("/api/plans/public").json()

        month = next(o for o in body["offers"] if o["_id"] == "ustaz_month")
        assert month["price"] == 2990 and month["old_price"] == 4990
        assert body["promo"] == {"plan_id": "ustaz_month", "price": 2990, "old_price": 4990,
                                 "slots": 32, "left": 32, "lock_days": 365}

    def test_only_the_monthly_ustaz_is_on_offer(self, anon_client):
        offers = {o["_id"]: o for o in anon_client.get("/api/plans/public").json()["offers"]}
        assert "old_price" not in offers["ustaz_year"] and offers["ustaz_year"]["price"] == 29900
        assert "old_price" not in offers["oqushy_month"] and offers["oqushy_month"]["price"] == 1990


class TestOrdering:
    def test_the_order_is_at_the_launch_price_and_holds_a_place(self, account, anon_client):
        made = order(account())

        assert made["amount"] == 2990
        assert anon_client.get("/api/plans/public").json()["promo"]["left"] == 31

    def test_the_teacher_sees_the_price_they_will_pay(self, account):
        offers = {o["_id"]: o for o in account().get("/api/plan").json()["offers"]}
        assert offers["ustaz_month"]["price"] == 2990 and offers["ustaz_month"]["old_price"] == 4990

    def test_a_paid_teacher_keeps_the_price_for_a_year(self, backend, account):
        admin = account(staff="admin")
        teacher = account()
        paid(admin, teacher)

        reply = teacher.get("/api/plan").json()
        lock = reply["price_lock"]
        assert lock["plan_id"] == "ustaz_month" and lock["price"] == 2990
        until = datetime.fromisoformat(lock["until"])
        assert timedelta(days=364) < until - datetime.now(timezone.utc) <= timedelta(days=365)
        # Extending is at the same price, even with the places gone.
        places(backend, 1)
        assert order(teacher)["amount"] == 2990

    def test_confirming_twice_is_one_place(self, backend, account):
        admin = account(staff="admin")
        teacher = account()
        paid(admin, teacher)
        paid(admin, teacher)
        assert run_db(backend.db.db.promo_claims.count_documents({"user_id": teacher.user["id"]})) == 1


class TestWhenThePlacesAreGone:
    def test_the_next_teacher_pays_the_plain_price_and_the_page_drops_it(self, backend, account, anon_client):
        places(backend, 1)
        first = account()
        assert order(first)["amount"] == 2990

        second = account()
        assert order(second)["amount"] == 4990
        body = anon_client.get("/api/plans/public").json()
        assert body["promo"] is None
        month = next(o for o in body["offers"] if o["_id"] == "ustaz_month")
        assert month["price"] == 4990 and "old_price" not in month

    def test_an_order_left_unpaid_gives_its_place_back(self, backend, account):
        places(backend, 1)
        first = account()
        made = order(first)
        run_db(backend.db.db.payments.update_one(
            {"_id": ObjectId(made["id"])},
            {"$set": {"created_at": datetime.now(timezone.utc) - timedelta(days=5)}}))

        assert order(account())["amount"] == 2990

    def test_a_year_later_the_teacher_pays_the_plain_price(self, backend, account):
        admin = account(staff="admin")
        teacher = account()
        paid(admin, teacher)
        run_db(backend.db.db.promo_claims.update_one(
            {"user_id": teacher.user["id"]},
            {"$set": {"until": datetime.now(timezone.utc) - timedelta(days=1)}}))

        assert order(teacher)["amount"] == 4990
        assert "price_lock" not in teacher.get("/api/plan").json()


class TestTurningItOff:
    def test_a_plan_without_a_promo_is_its_plain_price(self, backend, account, anon_client):
        from app.services import plans

        stored = {k: v for k, v in next(p for p in plans.DEFAULT_PLANS if p["_id"] == "ustaz_month").items()
                  if k != "promo"}
        run_db(backend.db.db.plans.replace_one({"_id": "ustaz_month"}, stored, upsert=True))

        assert order(account())["amount"] == 4990
        assert anon_client.get("/api/plans/public").json()["promo"] is None


class TestTheDatabaseFollows:
    def test_an_offer_stored_at_the_old_hundred_becomes_thirty_two(self, backend):
        from app.services import plans

        stored = dict(next(p for p in plans.DEFAULT_PLANS if p["_id"] == "ustaz_month"))
        stored["promo"] = {"price": 2990, "slots": 100, "lock_days": 365}
        run_db(backend.db.db.plans.replace_one({"_id": "ustaz_month"}, stored, upsert=True))

        run_db(plans.seed_plans())

        assert run_db(plans.get_plan("ustaz_month"))["promo"]["slots"] == 32

    def test_an_offer_somebody_changed_is_left_alone(self, backend):
        from app.services import plans

        stored = dict(next(p for p in plans.DEFAULT_PLANS if p["_id"] == "ustaz_month"))
        stored["promo"] = {"price": 2490, "slots": 50, "lock_days": 365}
        run_db(backend.db.db.plans.replace_one({"_id": "ustaz_month"}, stored, upsert=True))

        run_db(plans.seed_plans())

        assert run_db(plans.get_plan("ustaz_month"))["promo"] == {"price": 2490, "slots": 50, "lock_days": 365}
