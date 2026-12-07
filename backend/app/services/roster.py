"""What is kept of a student's name: the first name and one letter.

Class lists arrive pasted from Excel or a WhatsApp chat, often as full names,
sometimes with a patronymic, a date of birth or an ИИН in the same row. The
interface already shortens them, and shows the teacher what will be kept;
this is the same rule again on the server, so that a request that skipped the
interface still cannot store more than «Аты Т.».

The order of the words is the interface's business (Kazakh school lists put
the surname first, so it asks); by the time a name gets here the first word is
the first name. The one exception is decided here as well: a name that starts
with a bare initial ("А. Нұрлан") is the initial of the other word.
"""

import re
from datetime import datetime, timedelta, timezone

from app import config

NAME_MAX = 40

# A word: letters, possibly joined by a hyphen or an apostrophe, possibly
# ending in a dot (an initial). Digits, dates, ИИН, punctuation are not words.
_WORD = re.compile(r"[^\W\d_]+(?:[-'’][^\W\d_]+)*\.?")


def _proper(word: str) -> str:
    """"НҰРЛАН" and "нұрлан" are both «Нұрлан»; "МакКей" stays as written."""
    word = word.rstrip(".")
    if not word:
        return ""
    rest = word[1:].lower() if word.isupper() else word[1:]
    return word[0].upper() + rest


def _is_initial(word: str) -> bool:
    return len(word.rstrip(".")) == 1


def clean_student_name(raw: str) -> str:
    """«Аты Т.», «Аты», or "" when there is no name in it at all."""
    words = _WORD.findall(str(raw or "")[:200])
    if not words:
        return ""
    if len(words) > 1 and _is_initial(words[0]) and not _is_initial(words[1]):
        words[0], words[1] = words[1], words[0]
    given = _proper(words[0])
    if len(words) == 1 or not given:
        return given[:NAME_MAX]
    initial = _proper(words[1])[:1]
    return f"{given[:NAME_MAX - 3]} {initial}."


def clean_class_name(raw: str, limit: int) -> str:
    """"8С", "10 А", "Физика 7Б" - collapsed spaces, nothing else touched."""
    return " ".join(str(raw or "").split())[:limit]


def local_today(now: datetime | None = None) -> str:
    """Today where the school is: "бүгін жоқ" ends at local midnight."""
    moment = now or datetime.now(timezone.utc)
    return (moment + timedelta(hours=config.STATS_UTC_OFFSET_HOURS)).date().isoformat()
