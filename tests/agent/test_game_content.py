"""Game content from the model: the forgiving half of the checks.

The agent keeps what fits and drops what does not, so one bad item does not
cost the teacher a whole game; the backend then checks the result strictly.
What matters most here: Миллионер's right answers are not all in one place,
Сөзл's words are letters only and of a playable length, and the prompt says
which language and which kind of content to write.
"""

import random
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
for _path in (REPO_ROOT / "agent", REPO_ROOT / "tests" / "stubs"):
    if str(_path) not in sys.path:
        sys.path.insert(0, str(_path))

from anyq import games  # noqa: E402

SPEC = {"kind": "wordle", "topic": "Жасуша", "subject": "biology", "grade": 7, "language": "kk", "count": 8}


def question(i, correct=0):
    return {"text": f"Сұрақ {i}?", "options": [f"дұрыс {i}", f"b{i}", f"c{i}", f"d{i}"],
            "correct": correct, "explanation": "Себебі"}


class TestMillionaire:
    def test_ten_shuffled_with_the_right_answer_kept(self):
        payload = {"questions": [question(i) for i in range(12)]}
        result = games.shape("millionaire", payload, {**SPEC, "count": 10}, random.Random(3))
        kept = result["content"]["questions"]
        assert len(kept) == 10
        for q in kept:
            assert q["options"][q["correct"]].startswith("дұрыс")
        assert len({q["correct"] for q in kept}) > 1

    def test_bad_questions_are_dropped_and_too_few_is_an_error(self):
        bad = [
            {**question(0), "options": ["a", "a", "b", "c"]},
            {**question(1), "options": ["a", "b", "c", "Барлығы дұрыс"]},
            {**question(2), "correct": 4},
            {**question(3), "correct": True},
            "not a question",
        ]
        result = games.shape("millionaire", {"questions": bad + [question(i) for i in range(5, 14)]},
                             {**SPEC, "count": 10})
        assert "error" in result


class TestWordle:
    def test_words_are_letters_of_a_playable_length(self):
        payload = {"words": [
            {"word": "жасуша", "hint": "Ең кіші бөлік"},
            {"word": "ДНҚ", "hint": "қысқа"},
            {"word": "жасуша-лар", "hint": "дефис"},
            {"word": "хлорофилл", "hint": "ұзын"},
            {"word": "Өсімдік", "hint": "Жасыл ағза"},
            {"word": "жасуша", "hint": "қайта"},
            {"word": "ядро", "hint": ""},
        ]}
        words = games.shape("wordle", payload, SPEC)["content"]["words"]
        assert [w["word"] for w in words] == ["ЖАСУША", "ӨСІМДІК"]

    def test_nothing_usable(self):
        assert "error" in games.shape("wordle", {"words": [{"word": "ой", "hint": "x"}]}, SPEC)


class TestOthers:
    def test_jeopardy_keeps_categories_of_five(self):
        full = {"name": "Бөлімдер", "clues": [{"q": f"q{i}", "a": f"a{i}"} for i in range(6)]}
        short = {"name": "Аз", "clues": [{"q": "q", "a": "a"}] * 4}
        content = games.shape("jeopardy", {"categories": [full, short, full, full]},
                              {**SPEC, "count": 5})["content"]
        assert len(content["categories"]) == 3
        assert all(len(c["clues"]) == 5 for c in content["categories"])

    def test_taboo_drops_the_term_from_its_own_forbidden_words(self):
        cards = [{"term": f"Термин {i}", "banned": [f"термин {i}", "a", "b", "c", "d", "e"]} for i in range(6)]
        kept = games.shape("taboo", {"cards": cards}, {**SPEC, "count": 18})["content"]["cards"]
        assert len(kept) == 6
        assert all(len(c["banned"]) == 5 and c["term"].casefold() not in
                   [b.casefold() for b in c["banned"]] for c in kept)

    def test_pictionary_dedupes(self):
        words = games.shape("pictionary", {"words": ["Күн", "күн", "Ай", "Бұлт", "Жаңбыр", "Қар"]},
                            {**SPEC, "count": 18})["content"]["words"]
        assert words == ["Күн", "Ай", "Бұлт", "Жаңбыр", "Қар"]

    def test_unknown_kind_and_non_objects(self):
        assert "error" in games.shape("poker", {}, SPEC)
        assert "error" in games.shape("taboo", ["list"], SPEC)


class TestPrompt:
    def test_names_the_language_kind_and_count(self):
        prompt = games._system_prompt("wordle", {**SPEC, "language": "ru"})
        assert "Russian" in prompt
        assert "8 key words" in prompt
        assert '"words"' in prompt and "{" in prompt
        kk = games._system_prompt("taboo", {**SPEC, "count": 18})
        assert "Kazakh" in kk and "18 cards" in kk
