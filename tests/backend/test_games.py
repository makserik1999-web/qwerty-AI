"""Games for the classroom board.

What has to hold:
- only a teacher makes and sees games, and only their own;
- the model is told the kind, topic, subject, grade, language and a count -
  never a name from the class list;
- a reply that does not make a game is asked for once more, then refused,
  and a game that was not made does not count;
- making a game counts (two a week without Ұстаз), playing it again does not;
- whatever the teacher edits is checked like the model's reply.
"""

import asyncio
import copy
import time
import uuid
from datetime import timedelta
from typing import Any, Dict

import pytest

BODY: Dict[str, Any] = {"kind": "wordle", "topic": "Жасуша", "subject": "biology", "grade": 7, "lang": "kk"}

WORDLE = {"words": [
    {"word": "жасуша", "hint": "Тірі ағзаның ең кіші бөлігі"},
    {"word": "ядро", "hint": "Жасушаның орталығы"},
]}
QUESTION = {"text": "Жасушаның қабығы?", "options": ["мембрана", "ядро", "рибосома", "вакуоль"],
            "correct": 0, "explanation": "Мембрана жасушаны қоршайды."}
QUIZ_REPLY = [
    {"type": "choice", "text": f"Сұрақ {i}?",
     "options": [{"text": f"a{i}", "note": ""}, {"text": f"b{i}", "note": "x"},
                 {"text": f"c{i}", "note": "y"}, {"text": f"d{i}", "note": "z"}],
     "correct": 1, "explanation": "", "topic": ""}
    for i in range(8)
]
BACKGROUND = {"Prefer": "respond-async"}


def run_db(coro):
    return asyncio.run(coro)


@pytest.fixture(autouse=True)
def _fresh_limits(backend):
    from app.api.games import limiter

    limiter._attempts.clear()
    yield
    limiter._attempts.clear()


@pytest.fixture
def agent(backend):
    """A fake agent. `replies` is what it answers, in turn; the last repeats."""
    from app.ws.manager import agent_manager

    state: Dict[str, Any] = {"frames": [], "replies": [{"content": WORDLE}]}

    class _Socket:
        async def send_json(self, payload):
            state["frames"].append(payload)
            replies = state["replies"]
            reply = replies.pop(0) if len(replies) > 1 else replies[0]
            if payload["type"] == "quiz" and "questions" not in reply and "error" not in reply:
                reply = {"questions": QUIZ_REPLY, "requested": payload["spec"]["count"]}
            agent_manager.resolve_assessment(payload["request_id"], copy.deepcopy(reply))

        async def close(self, code=1000, reason=""):
            pass

    agent_manager.agent_connection = _Socket()
    agent_manager.agent_features = {"quiz", "game", "ack"}
    yield state
    agent_manager.agent_connection = None
    agent_manager.agent_features = set()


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
            "email": f"g{uuid.uuid4().hex[:10]}@school.kz", "password": "password123",
            "name": "Мұғалім", "role": role})
        assert response.status_code == 201, response.text
        return client, response.json()["user"]

    yield _make
    for client in opened:
        client.__exit__(None, None, None)


def make_game(client, **fields):
    response = client.post("/api/games/generate", json={**BODY, **fields})
    assert response.status_code == 201, response.text
    return response.json()


# ------------------------------------------------------------ who may --


class TestOnlyTheTeacherAndOnlyTheirOwn:
    def test_signed_out(self, anon_client):
        assert anon_client.get("/api/games").status_code == 401
        assert anon_client.post("/api/games/generate", json=BODY).status_code == 401

    def test_a_student(self, signup, agent):
        client, _ = signup("student")
        assert client.get("/api/games").status_code == 403
        assert client.post("/api/games/generate", json=BODY).status_code == 403
        assert not agent["frames"]

    def test_another_teachers_game_does_not_exist(self, signup, agent):
        owner, _ = signup()
        other, _ = signup()
        game = make_game(owner)
        gid = game["id"]
        assert other.get(f"/api/games/{gid}").status_code == 404
        assert other.put(f"/api/games/{gid}", json={"title": "Менікі"}).status_code == 404
        assert other.post(f"/api/games/{gid}/played").status_code == 404
        assert other.delete(f"/api/games/{gid}").status_code == 404
        assert other.get("/api/games").json()["games"] == []
        assert owner.get(f"/api/games/{gid}").json()["title"] == "Жасуша"

    def test_a_malformed_id_is_not_found(self, signup):
        client, _ = signup()
        assert client.get("/api/games/not-an-id").status_code == 404


# ------------------------------------------------- what reaches the model --


class TestWhatTheModelIsTold:
    @pytest.mark.parametrize("field,bad", [
        ("kind", "poker"), ("subject", "astrology"), ("lang", "fr"), ("grade", 0),
        ("grade", 12), ("topic", "   "), ("topic", "x" * 300),
    ])
    def test_values_outside_their_set(self, signup, agent, field, bad):
        client, _ = signup()
        assert client.post("/api/games/generate", json={**BODY, field: bad}).status_code == 400
        assert not agent["frames"]

    def test_a_game_of_its_own_gets_exactly_these_fields(self, signup, agent):
        client, _ = signup()
        make_game(client, topic="  Жасуша   құрылысы ", subject="history", grade=3)
        frame = agent["frames"][0]
        assert frame["type"] == "game"
        assert frame["spec"] == {"kind": "wordle", "topic": "Жасуша құрылысы", "subject": "history",
                                 "grade": 3, "language": "kk", "count": 8}

    def test_a_quiz_game_asks_the_quiz_generator_for_choice_questions(self, signup, agent):
        client, _ = signup()
        game = make_game(client, kind="castle")
        frame = agent["frames"][0]
        assert frame["type"] == "quiz"
        assert frame["spec"]["mix"] == "choice"
        assert frame["spec"]["count"] == 15
        first = game["content"]["questions"][0]
        # The notes on wrong options are the quiz editor's; the board gets text.
        assert first == {"text": "Сұрақ 0?", "options": ["a0", "b0", "c0", "d0"], "correct": 1,
                         "explanation": ""}

    def test_no_student_name_ever_reaches_the_agent(self, signup, agent):
        client, _ = signup()
        names = ["Нұрлан А.", "Айгүл С.", "Әли Ғ."]
        response = client.post("/api/classes", json={"name": "7А", "students": [{"name": n} for n in names]})
        assert response.status_code == 201
        for kind in ("race", "wordle", "castle"):
            make_game(client, kind=kind)
        sent = repr(agent["frames"])
        for name in names + ["Нұрлан", "Айгүл", "7А"]:
            assert name not in sent


# --------------------------------------------- a reply that is not a game --


class TestAReplyThatDoesNotFit:
    def test_asked_once_more_then_kept(self, signup, agent):
        client, _ = signup()
        agent["replies"] = [{"content": {"words": [{"word": "a1", "hint": "x"}]}}, {"content": WORDLE}]
        game = make_game(client)
        assert len(agent["frames"]) == 2
        assert [w["word"] for w in game["content"]["words"]] == ["ЖАСУША", "ЯДРО"]

    def test_twice_unusable_is_refused_and_not_counted(self, signup, agent, monkeypatch):
        from app import config

        monkeypatch.setattr(config, "GAMES_FAIR_USE", 1)
        client, _ = signup()
        agent["replies"] = [{"content": {"nonsense": True}}]
        response = client.post("/api/games/generate", json=BODY)
        assert response.status_code == 502
        assert response.json()["code"] == "game_unusable"
        assert len(agent["frames"]) == 2
        assert client.get("/api/games").json()["allowance"]["left"] == 1
        assert client.get("/api/games").json()["games"] == []

    def test_an_agent_without_games_says_unavailable_and_does_not_count(self, signup, agent, monkeypatch):
        from app import config
        from app.ws.manager import agent_manager

        monkeypatch.setattr(config, "GAMES_FAIR_USE", 1)
        agent_manager.agent_features = {"quiz", "ack"}
        client, _ = signup()
        response = client.post("/api/games/generate", json=BODY)
        assert response.status_code == 503
        assert response.json()["code"] == "generator_unavailable"
        assert not agent["frames"]
        assert client.get("/api/games").json()["allowance"]["left"] == 1
        # The quiz games still work with that agent.
        assert client.post("/api/games/generate", json={**BODY, "kind": "race"}).status_code == 201

    def test_in_the_background(self, signup, agent):
        client, _ = signup()
        response = client.post("/api/games/generate", json=BODY, headers=BACKGROUND)
        assert response.status_code == 202, response.text
        job_id = response.json()["job_id"]
        deadline = time.monotonic() + 5
        while time.monotonic() < deadline:
            job = client.get(f"/api/jobs/{job_id}").json()
            if job["status"] in ("done", "failed"):
                break
            time.sleep(0.05)
        assert job["status"] == "done", job
        assert job["game"]["kind"] == "wordle"
        assert job["game"]["content"]["words"][0]["word"] == "ЖАСУША"


# -------------------------------------------------------- saved games --


class TestSavedGames:
    def test_list_edit_play_delete(self, signup, agent):
        client, _ = signup()
        game = make_game(client)
        listed = client.get("/api/games").json()["games"]
        assert [g["id"] for g in listed] == [game["id"]]
        assert listed[0]["size"] == 2
        assert "content" not in listed[0]

        edited = {"words": [{"word": "Митоз", "hint": "Жасушаның бөлінуі"}]}
        response = client.put(f"/api/games/{game['id']}", json={"title": "  7А  жасуша ", "content": edited})
        assert response.status_code == 200, response.text
        assert response.json()["title"] == "7А жасуша"
        assert response.json()["content"]["words"] == [{"word": "МИТОЗ", "hint": "Жасушаның бөлінуі"}]

        assert client.post(f"/api/games/{game['id']}/played").status_code == 200
        assert client.get(f"/api/games/{game['id']}").json()["lastPlayedAt"]
        assert client.delete(f"/api/games/{game['id']}").status_code == 200
        assert client.get(f"/api/games/{game['id']}").status_code == 404

    @pytest.mark.parametrize("content", [
        {"words": [{"word": "жасуша 2", "hint": "x"}]},
        {"words": [{"word": "абв", "hint": "x"}]},
        {"words": [{"word": "жасуша", "hint": ""}]},
        {"words": []},
        "not an object",
    ])
    def test_an_edit_that_is_not_a_game_is_refused(self, signup, agent, content):
        client, _ = signup()
        game = make_game(client)
        response = client.put(f"/api/games/{game['id']}", json={"content": content})
        assert response.status_code in (400, 422)
        assert client.get(f"/api/games/{game['id']}").json()["content"]["words"][0]["word"] == "ЖАСУША"

    def test_the_account_going_takes_its_games(self, signup, agent, backend):
        from app.db import db

        client, user = signup()
        make_game(client)
        assert client.delete("/api/auth/account").status_code == 200
        assert run_db(db.db.games.count_documents({"user_id": user["id"]})) == 0


# ------------------------------------------------------------ the limit --


@pytest.mark.real_plans
class TestTwoAWeekWithoutUstaz:
    def test_the_third_is_refused_and_replays_are_free(self, signup, agent):
        client, _ = signup()
        first = make_game(client)
        make_game(client, kind="race")
        response = client.post("/api/games/generate", json=BODY)
        assert response.status_code == 403
        assert response.json()["code"] == "plan_exhausted"
        assert response.json()["resource"] == "games"
        allowance = client.get("/api/games").json()["allowance"]
        assert allowance["left"] == 0 and allowance["limit"] == 2 and allowance["windowDays"] == 7
        assert allowance["nextAt"]
        # Playing and editing what was made costs nothing.
        for _ in range(3):
            assert client.post(f"/api/games/{first['id']}/played").status_code == 200
        assert client.put(f"/api/games/{first['id']}", json={"title": "Тағы"}).status_code == 200

    def test_a_week_later_there_are_two_again(self, signup, agent, monkeypatch):
        from app.services import game_quota

        client, _ = signup()
        make_game(client)
        make_game(client)
        later = game_quota._now() + timedelta(days=7, minutes=1)
        monkeypatch.setattr(game_quota, "_now", lambda: later)
        assert client.get("/api/games").json()["allowance"]["left"] == 2
        assert client.post("/api/games/generate", json=BODY).status_code == 201


class TestUstazFairUse:
    def test_unlimited_up_to_the_ceiling(self, signup, agent, monkeypatch):
        from app import config

        monkeypatch.setattr(config, "GAMES_FAIR_USE", 2)
        client, _ = signup()
        make_game(client)
        make_game(client)
        response = client.post("/api/games/generate", json=BODY)
        assert response.status_code == 403
        assert response.json()["code"] == "fair_use_reached"
        assert client.get("/api/games").json()["allowance"]["windowDays"] == 30


# --------------------------------------------------------- the content --


class TestContentChecks:
    def check(self, kind, content):
        from app.services import game_content

        return game_content.clean(kind, content)

    def bad(self, kind, content):
        from app.services import game_content

        with pytest.raises(game_content.GameContentError):
            game_content.clean(kind, content)

    def test_questions(self):
        assert self.check("race", {"questions": [QUESTION] * 5})["questions"][0]["correct"] == 0
        self.bad("race", {"questions": [QUESTION] * 4})
        self.bad("race", {"questions": [{**QUESTION, "options": ["a", "A ", "b", "c"]}] * 5})
        self.bad("race", {"questions": [{**QUESTION, "correct": 4}] * 5})
        self.bad("race", {"questions": [{**QUESTION, "correct": "1"}] * 5})
        self.bad("race", {"questions": [{**QUESTION, "options": ["a", "b", "c"]}] * 5})

    def test_millionaire_is_ten_steps(self):
        assert len(self.check("millionaire", {"questions": [QUESTION] * 10})["questions"]) == 10
        self.bad("millionaire", {"questions": [QUESTION] * 9})

    def test_jeopardy_is_five_clues_a_topic(self):
        category = {"name": "Жасуша", "clues": [{"q": f"q{i}", "a": f"a{i}"} for i in range(5)]}
        assert len(self.check("jeopardy", {"categories": [category] * 3})["categories"]) == 3
        self.bad("jeopardy", {"categories": [{**category, "clues": category["clues"][:4]}] * 3})
        self.bad("jeopardy", {"categories": [category] * 2})

    def test_wordle_takes_kazakh_letters_only(self):
        kept = self.check("wordle", {"words": [{"word": "өнер", "hint": "x"}, {"word": "Ғылым", "hint": "y"}]})
        assert [w["word"] for w in kept["words"]] == ["ӨНЕР", "ҒЫЛЫМ"]
        self.bad("wordle", {"words": [{"word": "ой", "hint": "x"}]})
        self.bad("wordle", {"words": [{"word": "жасушалар", "hint": "x"}]})
        self.bad("wordle", {"words": [{"word": "өнер", "hint": "x"}, {"word": "ӨНЕР", "hint": "y"}]})

    def test_taboo_forbidden_words(self):
        card = {"term": "Фотосинтез", "banned": ["жарық", "жапырақ", "хлорофилл"]}
        assert self.check("taboo", {"cards": [card] * 5})["cards"][0]["banned"] == card["banned"]
        self.bad("taboo", {"cards": [{**card, "banned": ["жарық", "жапырақ"]}] * 5})
        self.bad("taboo", {"cards": [{**card, "banned": ["фотосинтез", "жарық", "жапырақ"]}] * 5})

    def test_pictionary_words_are_distinct(self):
        assert len(self.check("pictionary", {"words": ["күн", "ай", "жұлдыз", "бұлт", "жаңбыр"]})["words"]) == 5
        self.bad("pictionary", {"words": ["күн", "Күн", "ай", "бұлт", "жаңбыр"]})
