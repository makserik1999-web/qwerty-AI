"""Content for the classroom games that are not plain quiz questions.

Жарыс, Арқан тарту and Қамал are four-option questions on a board, so the
backend asks generate_quiz for those. The other five have a shape of their
own, and a prompt of their own here:

    millionaire   ten questions, easiest first - the ladder is the game
    jeopardy      «Өз ойыным»: five sub-topics, five clues each, 100 to 500
    wordle        «Сөзл»: key words of four to seven letters, with a hint
    taboo         «Тыйым сөз»: a term and the words you may not say for it
    pictionary    «Сурет сал, тап»: terms that can actually be drawn

Text, not video, so like the other documents this skips the graph. What is
done here is the forgiving half of the checking - dropping the items that do
not fit and keeping the rest, shuffling options the model always puts first.
The backend checks the result again, strictly, before anything is saved, and
asks once more if it does not fit.

The request carries the kind, topic, subject, grade, language and a count.
It never carries a student's name: the class list stays on the teacher's
screen.
"""

from __future__ import annotations

import random
import re
import unicodedata
from typing import Any, Callable, Dict, List, Optional

from spoon_ai.schema import Message

from anyq import telemetry
from anyq.language import _language_name
from anyq.llm_client import _llm_chat
from anyq.nodes import USER_CONTENT_NOTICE, _wrap
from anyq.quizzes import _BANNED_OPTION
from anyq.script_guard import _safe_json_loads

KINDS = ("millionaire", "jeopardy", "wordle", "taboo", "pictionary")
MAX_TOPIC_CHARS = 200
WORD_MIN, WORD_MAX = 4, 7

_COMMON = (
    "You write content for a classroom game in Kazakhstan, played on one "
    "screen - the interactive board - with the class split into teams. The "
    "teacher reads, the class answers aloud. Keep everything short enough to "
    "read from the back of the room.\n\n"
    "SUBJECT: {subject}\nGRADE: {grade}\n\n"
)
_LANGUAGE = (
    "\n\nLANGUAGE: write everything in {language}, natural and fluent, as a "
    "teacher of this grade would say it. Keep symbols, units and formulas in "
    "standard notation (H₂O, м/с²).\n\nReturn ONLY a JSON object, no markdown:\n"
)

_PROMPTS = {
    "millionaire": (
        "WRITE: exactly {count} multiple-choice questions on the topic, ordered "
        "from very easy (the first, which nearly everyone gets) to hard (the "
        "last, which only the best student gets). Each has exactly four short "
        "options and exactly one right one. Wrong options are answers a real "
        "student would give. Never 'all of the above' or anything that refers "
        "to other options. Add a one-sentence explanation of the right answer.",
        '{{"questions": [{{"text": "...", "options": ["...", "...", "...", "..."], '
        '"correct": 0, "explanation": "..."}}]}}\n`correct` is the index of the right option.',
    ),
    "jeopardy": (
        "WRITE: {count} categories - sub-topics of the topic, each named in one "
        "to three words - with exactly five clues each, from the easiest (worth "
        "100) to the hardest (worth 500). A clue is one sentence the teacher "
        "reads aloud; its answer is one to five words, so the teacher can check "
        "it at once. No clue gives away another's answer.",
        '{{"categories": [{{"name": "...", "clues": [{{"q": "...", "a": "..."}}]}}]}}',
    ),
    "wordle": (
        "WRITE: {count} key words of the topic for a word-guessing game (guess "
        "the word in six tries, letter by letter). Each word is ONE word of "
        "4 to 7 letters - no spaces, hyphens, digits or abbreviations - in its "
        "dictionary form, and one the class has met in this topic. In Kazakh "
        "use the Kazakh letters (ә ғ қ ң ө ұ ү һ і) wherever the word has them. "
        "Give each a one-sentence hint that does not contain the word or its root.",
        '{{"words": [{{"word": "...", "hint": "..."}}]}}',
    ),
    "taboo": (
        "WRITE: {count} cards for a game where one student explains a term and "
        "their team guesses it. Each card has the term (one to three words) and "
        "three to five forbidden words: the words a student would reach for "
        "first to explain it. Forbidden words are single words or short "
        "phrases, never the term itself or a part of it.",
        '{{"cards": [{{"term": "...", "banned": ["...", "...", "..."]}}]}}',
    ),
    "pictionary": (
        "WRITE: {count} terms of the topic that a student can draw on the board "
        "in a minute for the class to guess: objects, apparatus, organisms, "
        "processes with a clear picture. One to three words each. Nothing "
        "abstract that cannot be drawn, no two terms that would be the same drawing.",
        '{{"words": ["...", "..."]}}',
    ),
}


def _text(value: Any, limit: int) -> str:
    return re.sub(r"\s+", " ", unicodedata.normalize("NFC", str(value or ""))).strip()[:limit]


def _key(value: str) -> str:
    return value.casefold()


def _count(spec: Dict[str, Any], default: int) -> int:
    try:
        return max(1, min(30, int(spec.get("count"))))
    except (TypeError, ValueError):
        return default


def _system_prompt(kind: str, spec: Dict[str, Any]) -> str:
    rules, shape = _PROMPTS[kind]
    count = _count(spec, 10)
    return (
        _COMMON.format(subject=spec.get("subject") or "any", grade=spec.get("grade") or "any")
        + rules.format(count=count)
        + _LANGUAGE.format(language=_language_name(str(spec.get("language") or "kk")))
        + shape.format()
    )


# --------------------------------------------------------- forgiving checks --


def _question(raw: Any, rng: random.Random) -> Optional[Dict[str, Any]]:
    if not isinstance(raw, dict):
        return None
    text = _text(raw.get("text"), 400)
    options = [_text(o, 120) for o in (raw.get("options") or [])[:4]] \
        if isinstance(raw.get("options"), list) else []
    correct = raw.get("correct")
    if not text or len(options) != 4 or not all(options) \
            or len({_key(o) for o in options}) != 4 \
            or any(_BANNED_OPTION.search(o) for o in options) \
            or isinstance(correct, bool) or not isinstance(correct, int) or not 0 <= correct < 4:
        return None
    # Models put the right answer first; a ladder where it always is, is no game.
    order = list(range(4))
    rng.shuffle(order)
    return {
        "text": text,
        "options": [options[i] for i in order],
        "correct": order.index(correct),
        "explanation": _text(raw.get("explanation"), 400),
    }


def _millionaire(payload: Dict[str, Any], count: int, rng: random.Random) -> Dict[str, Any]:
    kept = [q for q in (_question(raw, rng) for raw in payload.get("questions") or []) if q]
    if len(kept) < count:
        raise ValueError(f"only {len(kept)} usable questions of {count}")
    return {"questions": kept[:count]}


def _jeopardy(payload: Dict[str, Any], count: int, rng: random.Random) -> Dict[str, Any]:
    categories = []
    for raw in payload.get("categories") or []:
        if not isinstance(raw, dict):
            continue
        name = _text(raw.get("name"), 40)
        clues = [{"q": _text(c.get("q"), 300), "a": _text(c.get("a"), 120)}
                 for c in raw.get("clues") or [] if isinstance(c, dict)]
        clues = [c for c in clues if c["q"] and c["a"]]
        if name and len(clues) >= 5:
            categories.append({"name": name, "clues": clues[:5]})
    if len(categories) < 3:
        raise ValueError(f"only {len(categories)} usable categories")
    return {"categories": categories[:min(count, 6)]}


def _wordle(payload: Dict[str, Any], count: int, rng: random.Random) -> Dict[str, Any]:
    words, seen = [], set()
    for raw in payload.get("words") or []:
        if not isinstance(raw, dict):
            continue
        word = _text(raw.get("word"), 20).upper()
        hint = _text(raw.get("hint"), 200)
        if WORD_MIN <= len(word) <= WORD_MAX and word.isalpha() and hint and word not in seen:
            seen.add(word)
            words.append({"word": word, "hint": hint})
    if not words:
        raise ValueError("no usable words")
    return {"words": words[:min(count, 12)]}


def _taboo(payload: Dict[str, Any], count: int, rng: random.Random) -> Dict[str, Any]:
    cards, seen = [], set()
    for raw in payload.get("cards") or []:
        if not isinstance(raw, dict):
            continue
        term = _text(raw.get("term"), 60)
        banned: List[str] = []
        for item in raw.get("banned") or []:
            word = _text(item, 40)
            if word and _key(word) != _key(term) and _key(word) not in {_key(b) for b in banned}:
                banned.append(word)
        if term and _key(term) not in seen and len(banned) >= 3:
            seen.add(_key(term))
            cards.append({"term": term, "banned": banned[:5]})
    if len(cards) < 5:
        raise ValueError(f"only {len(cards)} usable cards")
    return {"cards": cards[:min(count, 30)]}


def _pictionary(payload: Dict[str, Any], count: int, rng: random.Random) -> Dict[str, Any]:
    words, seen = [], set()
    for raw in payload.get("words") or []:
        word = _text(raw, 40)
        if word and _key(word) not in seen:
            seen.add(_key(word))
            words.append(word)
    if len(words) < 5:
        raise ValueError(f"only {len(words)} usable words")
    return {"words": words[:min(count, 40)]}


_SHAPERS: Dict[str, Callable[[Dict[str, Any], int, random.Random], Dict[str, Any]]] = {
    "millionaire": _millionaire, "jeopardy": _jeopardy, "wordle": _wordle,
    "taboo": _taboo, "pictionary": _pictionary,
}


def shape(kind: str, payload: Any, spec: Dict[str, Any],
          rng: Optional[random.Random] = None) -> Dict[str, Any]:
    """{"content": ...} from whatever the model returned, or {"error": ...}."""
    if kind not in _SHAPERS:
        return {"error": f"unknown game {kind!r}"}
    if not isinstance(payload, dict):
        return {"error": "model did not return an object"}
    try:
        return {"content": _SHAPERS[kind](payload, _count(spec, 10), rng or random.Random())}
    except ValueError as exc:
        return {"error": str(exc)[:200]}


async def generate_game(spec: Dict[str, Any]) -> Dict[str, Any]:
    """A game's content, or {"error": ...}. Never raises - see lesson_plans."""
    kind = str(spec.get("kind") or "")
    topic = _text(spec.get("topic"), MAX_TOPIC_CHARS)
    if kind not in KINDS:
        telemetry.record(error_type="unknown_game")
        return {"error": f"unknown game {kind!r}"}
    if not topic:
        telemetry.record(error_type="no_topic")
        return {"error": "topic is required"}
    telemetry.record(subject=_text(spec.get("subject"), 40), language=_text(spec.get("language"), 8),
                     items_requested=_count(spec, 10))

    user = USER_CONTENT_NOTICE + "\n\nWrite the game on this topic:\n" + _wrap("topic", topic)
    try:
        response = await _llm_chat([
            Message(role="system", content=_system_prompt(kind, spec)),
            Message(role="user", content=user),
        ])
    except Exception as exc:  # noqa: BLE001 - reported, never raised at a socket
        telemetry.record(error_type=type(exc).__name__)
        return {"error": f"{type(exc).__name__}"}

    result = shape(kind, _safe_json_loads(response.content), spec)
    if result.get("error"):
        telemetry.record(error_type=str(result["error"])[:60])
        print(f"[game] unusable {kind} reply: {result['error']} | "
              f"content={len(response.content or '')} chars", flush=True)
    else:
        telemetry.record(status="complete")
    return result
