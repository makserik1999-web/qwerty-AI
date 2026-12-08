"""What a game is made of, checked before it is kept.

Eight games, five shapes of content. The model writes it, the teacher may
edit it, and both go through the same checks here: a game that reaches the
board has four distinct options with one right one, a Сөзл word made of
letters only, a Тыйым сөз card whose forbidden words are not the term itself.
A reply that does not fit is not repaired - it is refused, and the caller asks
the model once more.

Nothing in a game names a student. Teams and knights are put together on the
teacher's screen from the class list, which never comes here.
"""

import unicodedata
from typing import Any, Dict, List

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StrictInt,
    ValidationError,
    field_validator,
    model_validator,
)

KINDS = ("race", "millionaire", "jeopardy", "wordle", "taboo", "pictionary", "tug", "castle")
# Written by the quiz generator the editor already uses: plain questions with
# four options. The rest need a prompt of their own (agent/anyq/games.py).
QUIZ_KINDS = ("race", "tug", "castle")
# How much each kind asks the model for.
COUNTS = {
    "race": 12, "tug": 12, "castle": 15, "millionaire": 10,
    "jeopardy": 5, "wordle": 8, "taboo": 18, "pictionary": 18,
}
MILLIONAIRE_STEPS = 10
JEOPARDY_CLUES = 5
WORD_MIN, WORD_MAX = 4, 7


class GameContentError(ValueError):
    """The content does not make a game. The message is for logs, not people."""


def _squash(value: str) -> str:
    return " ".join(unicodedata.normalize("NFC", value).split())


def _key(value: str) -> str:
    return _squash(value).casefold()


class _Strict(BaseModel):
    # Unknown fields are dropped rather than refused: the model adds them, and
    # none of them reaches the board anyway.
    model_config = ConfigDict(extra="ignore", str_strip_whitespace=True)


class Question(_Strict):
    text: str = Field(min_length=1, max_length=400)
    options: List[str] = Field(min_length=4, max_length=4)
    correct: StrictInt = Field(ge=0, le=3)
    explanation: str = Field(default="", max_length=400)

    @field_validator("text", "explanation")
    @classmethod
    def _text(cls, value: str) -> str:
        return _squash(value)

    @field_validator("options")
    @classmethod
    def _options(cls, value: List[str]) -> List[str]:
        cleaned = [_squash(str(option)) for option in value]
        if not all(0 < len(option) <= 120 for option in cleaned):
            raise ValueError("an option is empty or too long")
        if len({_key(option) for option in cleaned}) != 4:
            raise ValueError("options repeat")
        return cleaned


class QuizContent(_Strict):
    questions: List[Question] = Field(min_length=5, max_length=30)


class MillionaireContent(_Strict):
    questions: List[Question] = Field(min_length=MILLIONAIRE_STEPS, max_length=MILLIONAIRE_STEPS)


class Clue(_Strict):
    q: str = Field(min_length=1, max_length=300)
    a: str = Field(min_length=1, max_length=120)


class Category(_Strict):
    name: str = Field(min_length=1, max_length=40)
    clues: List[Clue] = Field(min_length=JEOPARDY_CLUES, max_length=JEOPARDY_CLUES)


class JeopardyContent(_Strict):
    categories: List[Category] = Field(min_length=3, max_length=6)


class Word(_Strict):
    word: str
    hint: str = Field(min_length=1, max_length=200)

    @field_validator("word")
    @classmethod
    def _word(cls, value: str) -> str:
        word = unicodedata.normalize("NFC", value).strip().upper()
        if not WORD_MIN <= len(word) <= WORD_MAX or not word.isalpha():
            raise ValueError(f"a word is {WORD_MIN} to {WORD_MAX} letters, nothing else")
        return word


class WordleContent(_Strict):
    words: List[Word] = Field(min_length=1, max_length=12)

    @model_validator(mode="after")
    def _distinct(self) -> "WordleContent":
        if len({w.word for w in self.words}) != len(self.words):
            raise ValueError("words repeat")
        return self


class Card(_Strict):
    term: str = Field(min_length=1, max_length=60)
    banned: List[str] = Field(min_length=3, max_length=5)

    @model_validator(mode="after")
    def _banned(self) -> "Card":
        self.term = _squash(self.term)
        self.banned = [_squash(str(b)) for b in self.banned]
        if not all(0 < len(b) <= 40 for b in self.banned):
            raise ValueError("a forbidden word is empty or too long")
        keys = [_key(b) for b in self.banned]
        if len(set(keys)) != len(keys) or _key(self.term) in keys:
            raise ValueError("forbidden words repeat, or repeat the term")
        return self


class TabooContent(_Strict):
    cards: List[Card] = Field(min_length=5, max_length=30)


class PictionaryContent(_Strict):
    words: List[str] = Field(min_length=5, max_length=40)

    @field_validator("words")
    @classmethod
    def _words(cls, value: List[str]) -> List[str]:
        cleaned = [_squash(str(w)) for w in value]
        if not all(0 < len(w) <= 40 for w in cleaned):
            raise ValueError("a word is empty or too long")
        if len({_key(w) for w in cleaned}) != len(cleaned):
            raise ValueError("words repeat")
        return cleaned


_SHAPES = {
    "race": QuizContent, "tug": QuizContent, "castle": QuizContent,
    "millionaire": MillionaireContent, "jeopardy": JeopardyContent,
    "wordle": WordleContent, "taboo": TabooContent, "pictionary": PictionaryContent,
}


def clean(kind: str, raw: Any) -> Dict[str, Any]:
    """The content, checked and tidied, or GameContentError."""
    shape = _SHAPES.get(kind)
    if shape is None:
        raise GameContentError(f"unknown kind {kind!r}")
    if not isinstance(raw, dict):
        raise GameContentError("content is not an object")
    try:
        return shape.model_validate(raw).model_dump()
    except ValidationError as exc:
        first = exc.errors()[0] if exc.errors() else {}
        where = ".".join(str(part) for part in first.get("loc", ()))
        raise GameContentError(f"{where}: {first.get('msg', 'invalid')}"[:200]) from None


def from_quiz(questions: Any) -> Dict[str, Any]:
    """The quiz generator's questions as a game's: choice questions only, the
    options as plain text. Its notes on wrong answers are for a teacher reading
    results afterwards; a board game has no use for them."""
    kept = []
    for item in questions if isinstance(questions, list) else []:
        if not isinstance(item, dict) or item.get("type", "choice") != "choice":
            continue
        options = [o.get("text") if isinstance(o, dict) else o for o in item.get("options") or []]
        kept.append({
            "text": item.get("text"),
            "options": options,
            "correct": item.get("correct"),
            "explanation": item.get("explanation") or "",
        })
    return {"questions": kept}


def size(kind: str, content: Dict[str, Any]) -> int:
    """How many questions, words or cards - shown on the saved game's card."""
    if kind == "jeopardy":
        return sum(len(c.get("clues") or []) for c in content.get("categories") or [])
    for field in ("questions", "words", "cards"):
        if isinstance(content.get(field), list):
            return len(content[field])
    return 0
