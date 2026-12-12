"""Every environment read and shared constant for the backend.

Moved verbatim out of main.py. Other modules import these names instead of
calling os.getenv themselves, mirroring how agent/anyq/config.py works.
"""

import os
import re
from datetime import timedelta
from pathlib import Path

MONGO_URL = os.getenv("MONGO_URL", "mongodb://mongo:27017")
DATABASE_NAME = os.getenv("DATABASE_NAME", "anyq_db")

# Agent channel secret: both backend and agent must share it. When it is empty
# the backend refuses every agent connection (fail closed).
AGENT_SECRET = os.getenv("AGENT_SECRET", "")

# Cookie: HttpOnly + SameSite=Lax; Secure is added behind TLS.
#
# HTTPS_TERMINATED is the same switch the frontend uses to decide whether to
# serve TLS at all, so turning HTTPS on cannot leave the cookie without its
# Secure flag - which is the failure that would be invisible, because
# everything keeps working and the cookie is simply sent in clear text on any
# plain-HTTP request. COOKIE_SECURE still overrides it explicitly, for a
# deployment where TLS is terminated further out by something this stack
# knows nothing about.
#
# The comment here used to claim compose already did this. It did not: nothing
# anywhere set HTTPS_TERMINATED, and COOKIE_SECURE had to be remembered
# separately.
#
# EITHER may switch it on and NEITHER may switch it off. Written first as
# "COOKIE_SECURE if set, else HTTPS_TERMINATED", which read sensibly and was
# wrong: every .env in existence already carries COOKIE_SECURE=0 from before
# this, so turning HTTPS on left the cookie travelling in clear text - the
# exact failure the single switch was meant to remove. Caught on the running
# stack, by looking at the Set-Cookie header rather than at this line.
#
# There is no deployment that wants TLS and an insecure cookie, so refusing to
# be talked down costs nothing.
COOKIE_SECURE = (
    os.getenv("COOKIE_SECURE") == "1" or os.getenv("HTTPS_TERMINATED") == "1"
)
SESSION_TTL_HOURS = int(os.getenv("SESSION_TTL_HOURS", "720"))
SESSION_TTL = timedelta(hours=SESSION_TTL_HOURS)
COOKIE_NAME = "anyq_session"

# CORS allowlist (comma separated). Credentials are allowed, so origins must be
# explicit - never "*".
CORS_ORIGINS = [
    o.strip()
    for o in os.getenv(
        "CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000"
    ).split(",")
    if o.strip()
]

# Media directory: the shared volume where the agent drops rendered videos.
MEDIA_DIR = Path(os.getenv("MEDIA_DIR", "/app/media"))
MEDIA_DIR.mkdir(parents=True, exist_ok=True)

# Payload limits
MAX_PROMPT_LEN = int(os.getenv("MAX_PROMPT_LEN", "4000"))
MAX_TITLE_LEN = int(os.getenv("MAX_TITLE_LEN", "100"))
MAX_SCREENSHOTS = int(os.getenv("MAX_SCREENSHOTS", "3"))
MAX_SCREENSHOT_BYTES = int(os.getenv("MAX_SCREENSHOT_BYTES", str(2 * 1024 * 1024)))
MAX_SCREENSHOT_B64_LEN = MAX_SCREENSHOT_BYTES * 4 // 3 + 16

# Login rate limiting (in-memory; single-process uvicorn)
LOGIN_MAX_ATTEMPTS = int(os.getenv("LOGIN_MAX_ATTEMPTS", "5"))
LOGIN_WINDOW_SEC = int(os.getenv("LOGIN_WINDOW_SEC", "900"))  # 15 min
# Failed sign-ins per IP per window. Much looser than the per-account limit
# above, for the same reason signups are: a school computer room is one
# address, and thirty students mistyping on the first day of term must not
# lock the room out. The per-account limit is what protects one password;
# this one only has to make spraying many accounts slow.
LOGIN_IP_MAX_FAILURES = int(os.getenv("LOGIN_IP_MAX_FAILURES", "50"))

# Agent channel
AGENT_HANDSHAKE_TIMEOUT_SEC = float(os.getenv("AGENT_HANDSHAKE_TIMEOUT_SEC", "10"))
# How long to wait for the agent to confirm it has a request before declaring
# the send lost. The agent replies the moment the frame comes off the wire and
# queues the work separately, so this measures the socket, not the render -
# seconds of margin, not minutes. Too short and a busy event loop looks like a
# dead socket; too long and the person watches an indicator for nothing.
AGENT_ACK_TIMEOUT_SEC = float(os.getenv("AGENT_ACK_TIMEOUT_SEC", "20"))
PENDING_REQUESTS_TTL_SEC = int(os.getenv("PENDING_REQUESTS_TTL_SEC", "1800"))
PENDING_SWEEP_INTERVAL_SEC = int(os.getenv("PENDING_SWEEP_INTERVAL_SEC", "60"))

_OBJECT_ID_RE = re.compile(r"^[0-9a-fA-F]{24}$")
_SAFE_MEDIA_RE = re.compile(r"^[A-Za-z0-9_\-]+\.(mp4|webm|mov|m4v)$")
_MEDIA_TYPES = {
    ".mp4": "video/mp4",
    ".webm": "video/webm",
    ".mov": "video/quicktime",
    ".m4v": "video/mp4",
}

# ============== Auth validation ==============
_USERNAME_RE = re.compile(r"^[A-Za-z0-9_]{3,30}$")
_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")

# What a person is called on screen. Free text, because names are, so the only
# rule is a length that cannot be used to push anything else off the page.
NAME_MAX_LEN = 80

# Which interface a person gets. A closed set for the same reason the narration
# voices are one: this value is chosen by the client, and anything outside the
# set has to fall back rather than be stored. The default is deliberately the
# lesser of the two - a request with no role, or with a role we do not
# recognise, must never come out the other side as a teacher.
USER_ROLES = ("student", "teacher")
USER_ROLE_DEFAULT = "student"

# Who runs the service, as opposed to who uses it. A separate field from
# `role`, because `role` is chosen by the person at signup and this must never
# be: it is written only by `python -m app.staff` on the server.
#   admin   - everything
#   support - users, the library and generation jobs; no payments, no limits
STAFF_ROLES = ("admin", "support")

# Which calendar day an event belongs to in the admin statistics. Kazakhstan
# has been on a single UTC+5 since March 2024; a fixed offset avoids needing
# tzdata in the image.
STATS_UTC_OFFSET_HOURS = int(os.getenv("STATS_UTC_OFFSET_HOURS", "5"))

# The privacy policy a person agreed to, by the date it was published. Bump it
# when the policy changes in substance: everyone is then asked again, once, the
# next time they open the app. Keep it equal to PRIVACY_VERSION in
# frontend/src/content/privacy.ts.
PRIVACY_POLICY_VERSION = "2026-12-07"

# Azure's free speech tier, in characters a month. The metrics page measures
# narration against it; change it if the subscription changes.
AZURE_TTS_FREE_CHARS = int(os.getenv("AZURE_TTS_FREE_CHARS", "500000"))

# ============== Accounts: email, Google, phone ==============
# Where people reach the site. Links in emails and the Google redirect are
# built from it, so it must be exactly what the browser sees.
PUBLIC_BASE_URL = (os.getenv("PUBLIC_BASE_URL", "http://localhost:3000") or "").strip().rstrip("/")

# How mail leaves: "log" prints it to the backend log (development, and a
# server with no mail account yet), "smtp" sends it. Any provider with SMTP
# works - the standard library speaks it, so no dependency is needed.
MAIL_TRANSPORT = (os.getenv("MAIL_TRANSPORT", "log") or "log").strip().lower()
SMTP_HOST = os.getenv("SMTP_HOST", "").strip()
SMTP_PORT = int(os.getenv("SMTP_PORT", "587") or "587")
SMTP_USER = os.getenv("SMTP_USER", "").strip()
SMTP_PASSWORD = os.getenv("SMTP_PASSWORD", "")
# starttls (587), ssl (465) or none.
SMTP_SECURITY = (os.getenv("SMTP_SECURITY", "starttls") or "starttls").strip().lower()
SMTP_FROM = os.getenv("SMTP_FROM", "Akron <no-reply@localhost>").strip()

# Off until mail actually goes out: switched on before that, every account
# would be locked out of generating with no way to get the link.
REQUIRE_VERIFIED_EMAIL = os.getenv("REQUIRE_VERIFIED_EMAIL", "0") == "1"
EMAIL_VERIFY_TTL_HOURS = int(os.getenv("EMAIL_VERIFY_TTL_HOURS", "48"))
PASSWORD_RESET_TTL_MINUTES = int(os.getenv("PASSWORD_RESET_TTL_MINUTES", "60"))

# Google sign-in. Both empty means the button is not offered.
GOOGLE_CLIENT_ID = os.getenv("GOOGLE_CLIENT_ID", "").strip()
GOOGLE_CLIENT_SECRET = os.getenv("GOOGLE_CLIENT_SECRET", "").strip()

# Text messages for confirming a phone: "log" (prints the code), "smsc"
# (smsc.kz) or "mobizon" (mobizon.kz).
SMS_PROVIDER = (os.getenv("SMS_PROVIDER", "log") or "log").strip().lower()
SMSC_LOGIN = os.getenv("SMSC_LOGIN", "").strip()
SMSC_PASSWORD = os.getenv("SMSC_PASSWORD", "")
MOBIZON_API_KEY = os.getenv("MOBIZON_API_KEY", "").strip()
# Alphanumeric sender name, if the provider has approved one. Empty uses the
# provider's default.
SMS_SENDER = os.getenv("SMS_SENDER", "").strip()
# Every message costs money, and an open "send me a code" button is a classic
# way to run up a bill. Past this many in 24 hours, sending stops for everyone.
SMS_DAILY_MAX = int(os.getenv("SMS_DAILY_MAX", "200"))

# ============== Plans ==============
# Keys the record of which phone numbers have had a trial. The record keeps
# an HMAC of the number, never the number, and outlives the account - that is
# what makes "one trial per number" survive deleting the account and signing
# up again. Set once and never change it: a new secret makes every number
# look unused. Empty falls back to a key derived from AGENT_SECRET.
PHONE_HASH_SECRET = os.getenv("PHONE_HASH_SECRET", "").strip()

# Days before a subscription ends that its owner is emailed.
PLAN_REMINDER_DAYS = int(os.getenv("PLAN_REMINDER_DAYS", "3"))

# ============== Payments (Kaspi, confirmed by hand) ==============
# Where a teacher sends the money. Payment is offered only when at least the
# phone or the link is set; until then the plan page shows the team's contact.
KASPI_PAY_PHONE = os.getenv("KASPI_PAY_PHONE", "").strip()
KASPI_PAY_NAME = os.getenv("KASPI_PAY_NAME", "").strip()
# A Kaspi Pay link or the page with the shop's Kaspi QR, if there is one.
KASPI_PAY_LINK = os.getenv("KASPI_PAY_LINK", "").strip()
# Free text shown under the details (e.g. "ИП Иса Ә., БИН ...").
KASPI_PAY_NOTE = os.getenv("KASPI_PAY_NOTE", "").strip()
# Who is emailed when a teacher says they have paid. Comma separated.
# Telegram: the bot deploy/monitor.sh already uses. A payment waiting to be
# checked is sent to PAYMENT_TELEGRAM_CHAT_ID, or to TELEGRAM_CHAT_ID if that
# is empty. Both empty: no messages.
TELEGRAM_BOT_TOKEN = os.getenv("TELEGRAM_BOT_TOKEN", "").strip()
TELEGRAM_CHAT_ID = os.getenv("TELEGRAM_CHAT_ID", "").strip()
PAYMENT_TELEGRAM_CHAT_ID = os.getenv("PAYMENT_TELEGRAM_CHAT_ID", "").strip()

PAYMENT_NOTIFY_EMAILS = [
    e.strip() for e in os.getenv("PAYMENT_NOTIFY_EMAILS", "").split(",") if e.strip()
]
# An order nobody paid for is closed after this many days.
PAYMENT_REQUEST_TTL_DAYS = int(os.getenv("PAYMENT_REQUEST_TTL_DAYS", "3"))

# ============== Topic video cache ==============
# A general question on a topic that already has a video gets that video
# instead of a render. Deciding "general, and which topic" is one short
# model call before the render; past this many seconds it is skipped and
# the question is simply rendered.
TOPIC_CACHE_ENABLED = os.getenv("TOPIC_CACHE_ENABLED", "1") == "1"
CLASSIFY_TIMEOUT_SEC = float(os.getenv("CLASSIFY_TIMEOUT_SEC", "20"))


# ============== Assessments ==============
# Closed sets, because every one of these reaches a prompt. Free text there is
# somebody else's instructions with extra steps, and the interface only ever
# offers these values anyway.
# The subjects and content languages the product knows, wherever it labels
# something. Assessments named them first; the aliases below keep that code
# reading as it did.
CONTENT_SUBJECTS = ("math", "geometry", "physics", "chemistry", "biology", "informatics")
CONTENT_LANGUAGES = ("kk", "ru")
# What an explanation may be asked to be in. English too: schools such as
# НЗМ/NIS teach some subjects in it. Empty means "the question's language".
EXPLANATION_LANGUAGES = ("kk", "ru", "en")

ASSESSMENT_SUBJECTS = CONTENT_SUBJECTS
ASSESSMENT_TYPES = ("sor", "soch", "quiz")
ASSESSMENT_DIFFICULTIES = ("easy", "medium", "hard")
ASSESSMENT_LANGUAGES = CONTENT_LANGUAGES
ASSESSMENT_GRADES = tuple(range(5, 12))
ASSESSMENT_MAX_QUESTIONS = 20
ASSESSMENT_TOPIC_MAX_LEN = 200
# Writing a paper is one text call, so this is generous next to the video
# quota - but not unbounded: it still costs tokens, and a loop in somebody's
# script should not be able to spend the month's budget in an afternoon.
ASSESSMENT_MAX_PER_HOUR = int(os.getenv("ASSESSMENT_MAX_PER_HOUR", "40"))
ASSESSMENT_TIMEOUT_SEC = float(os.getenv("ASSESSMENT_TIMEOUT_SEC", "90"))


# ============== Quiz drafts ==============
# Questions for the quiz service, written by the agent. The quiz service holds
# no model key and never talks to one: the editor asks for a draft here and
# saves the result there, so generation stays where every other generated
# document is made. Same closed-set reasoning as the documents above - every
# field reaches a prompt.
QUIZ_DRAFT_SUBJECTS = CONTENT_SUBJECTS
QUIZ_DRAFT_LANGUAGES = CONTENT_LANGUAGES
QUIZ_DRAFT_GRADES = ASSESSMENT_GRADES
QUIZ_DRAFT_MIXES = ("choice", "mixed", "short")
QUIZ_DRAFT_DIFFICULTIES = ASSESSMENT_DIFFICULTIES
QUIZ_DRAFT_MAX_COUNT = 20
QUIZ_DRAFT_TOPIC_MAX_LEN = 200
# What "add more" sends so the new questions are different ones.
QUIZ_DRAFT_MAX_AVOID = 40
QUIZ_DRAFT_MAX_PER_HOUR = int(os.getenv("QUIZ_DRAFT_MAX_PER_HOUR", "60"))
QUIZ_DRAFT_TIMEOUT_SEC = float(os.getenv("QUIZ_DRAFT_TIMEOUT_SEC", "120"))


# ============== Games on the classroom board ==============
# Written by the same agent, kept per teacher and replayed for free. Every
# field of the request reaches a prompt, so the sets are closed - wider than
# the documents' ones, because a game suits a history or a language lesson as
# well as a physics one, and the younger grades too.
GAME_SUBJECTS = CONTENT_SUBJECTS + (
    "kazakh", "russian", "english", "literature", "history", "geography", "other")
GAME_LANGUAGES = CONTENT_LANGUAGES
GAME_GRADES = tuple(range(1, 12))
GAME_TOPIC_MAX_LEN = 200
# Making a game counts; playing a saved one does not. Free and trial accounts
# get a few a week, Ұстаз is unlimited up to a fair-use ceiling a month.
GAMES_FREE_PER_WEEK = int(os.getenv("GAMES_FREE_PER_WEEK", "2"))
GAMES_FAIR_USE = int(os.getenv("GAMES_FAIR_USE", "100"))
GAMES_MAX_PER_HOUR = int(os.getenv("GAMES_MAX_PER_HOUR", "20"))
# Per attempt; a reply that fails the checks is asked for once more.
GAMES_TIMEOUT_SEC = float(os.getenv("GAMES_TIMEOUT_SEC", "120"))
GAMES_KEPT = 300

# A student's new question is answered in writing - one model call, no render
# - this many times in any 24 hours. Videos stay a teacher's (paid) thing; the
# library's ready ones are open to everybody. 0 turns written answers off and
# a student is back to the library only.
STUDENT_ANSWERS_PER_DAY = int(os.getenv("STUDENT_ANSWERS_PER_DAY", "15"))
# On the paid «Оқушы» plan written answers have no daily count, only this
# fair-use ceiling - far above one student, there so one paid account shared
# by a whole class is not unlimited for all of them.
STUDENT_PAID_ANSWERS_PER_DAY = int(os.getenv("STUDENT_PAID_ANSWERS_PER_DAY", "100"))

# What the free tier may cost, whoever asks. Every free account has its own
# count, but accounts are free to make: these hold across accounts, per
# address and for the whole service, so a script with a thousand e-mail
# addresses still spends no more than this. Generous per address on purpose -
# a school's computer room is one address for thirty students.
FREE_PER_IP_PER_DAY = int(os.getenv("FREE_PER_IP_PER_DAY", "150"))
FREE_PER_DAY = int(os.getenv("FREE_PER_DAY", "3000"))
# A visitor who has not signed up may ask the landing page this many questions
# a day - a written answer, no video - and all visitors together this many.
GUEST_PER_IP_PER_DAY = int(os.getenv("GUEST_PER_IP_PER_DAY", "2"))
GUEST_PER_DAY = int(os.getenv("GUEST_PER_DAY", "300"))
GUEST_QUESTION_MAX_LEN = 300
# Under Cloudflare's 100 s; a written answer takes ten to thirty.
GUEST_TIMEOUT_SEC = float(os.getenv("GUEST_TIMEOUT_SEC", "85"))


# ============== Lesson plans (Қысқа мерзімді жоспар) ==============
# The short-term plan a teacher submits for every lesson. The subjects,
# languages and grades are the assessment ones - same curriculum, same
# closed-set reasoning: every one of these reaches a prompt.
#
# The agent owns the document's structure and the checks on it - the minutes
# adding up, an objective code belonging to the grade it claims. The backend
# validates the REQUEST and keeps the result; it does not re-judge the plan.
LESSON_PLAN_SUBJECTS = CONTENT_SUBJECTS
LESSON_PLAN_LANGUAGES = CONTENT_LANGUAGES
LESSON_PLAN_GRADES = ASSESSMENT_GRADES
# Any lesson length a teacher names, in whole minutes: 40 and 45 are the
# usual, but a double lesson, a lab or a training day are lessons too. Up to
# eight hours, and no shorter than four stages can share. Keep in step with
# MIN_DURATION and MAX_DURATION in agent/anyq/lesson_plans.py.
LESSON_PLAN_MIN_MINUTES = 10
LESSON_PLAN_MAX_MINUTES = 480
LESSON_PLAN_TOPIC_MAX_LEN = 200
LESSON_PLAN_SECTION_MAX_LEN = 200
# Writing a plan is one text call, like a paper, so the ceiling is the same
# kind of comfort limit rather than the thing that bounds cost.
LESSON_PLAN_MAX_PER_HOUR = int(os.getenv("LESSON_PLAN_MAX_PER_HOUR", "40"))
# Longer than an assessment's: a plan is a much bigger document, and the
# measured calls run two to three times the length of a paper.
LESSON_PLAN_TIMEOUT_SEC = float(os.getenv("LESSON_PLAN_TIMEOUT_SEC", "150"))


# ============== Narration ==============
# The speech itself is synthesised in the agent, which holds the Azure key;
# the backend only records what was asked for, so it can key the cache on
# it and pass it along.
NARRATION_DEFAULT = os.getenv("NARRATION_DEFAULT", "1") != "0"
NARRATION_VOICES = ("aigul", "daulet")
NARRATION_VOICE_DEFAULT = os.getenv("NARRATION_VOICE", "aigul")
if NARRATION_VOICE_DEFAULT not in NARRATION_VOICES:
    NARRATION_VOICE_DEFAULT = "aigul"

# ============== Video length ==============
# How long the asked-for video runs. A closed set for the same reason the
# voices are one: it reaches a cache key, and free text there would let one
# client mint unlimited entries for a single question.
#
# The agent owns the character budgets these map to - it is the side that can
# measure what a script will say. The backend only needs to know which names
# are real, and to keep this list in step with agent/anyq/config.py.
VIDEO_LENGTHS = ("short", "medium", "long")
VIDEO_LENGTH_DEFAULT = (os.getenv("VIDEO_LENGTH_DEFAULT", "medium") or "").strip().lower()
if VIDEO_LENGTH_DEFAULT not in VIDEO_LENGTHS:
    VIDEO_LENGTH_DEFAULT = "medium"

# ============== Orientation ==============
# Landscape for a classroom screen, portrait (9:16) for a phone, a status or a
# Reels-style post. A closed set: it reaches the cache key and the topic
# library, where a portrait video is not an answer to somebody who asked for
# a landscape one.
VIDEO_ORIENTATIONS = ("landscape", "portrait")
VIDEO_ORIENTATION_DEFAULT = "landscape"

# ============== Effort ==============
# How much is spent making the video. The agent owns what each level means -
# a manim quality profile and a repair budget; the backend validates the name
# and puts it in the cache key, because a stored 480p answer is the wrong
# answer to somebody who asked for 1080p. Keep this list in step with
# agent/anyq/config.py.
EFFORT_LEVELS = ("low", "medium", "high")
EFFORT_DEFAULT = (os.getenv("EFFORT_DEFAULT", "medium") or "").strip().lower()
if EFFORT_DEFAULT not in EFFORT_LEVELS:
    EFFORT_DEFAULT = "medium"


# ============== Answer cache ==============
# Bump PIPELINE_VERSION whenever the prompts, the model or the renderer change:
# it is part of every cache key, so raising it retires every stored answer at
# once instead of serving output the current pipeline would no longer produce.
# v2: narration. Every stored answer before this was rendered silent, and
# the pipeline now speaks by default, so serving them would hand people a
# mute video for a question they asked with the voice on.
# v3: the model default moved from gemini-3.7-flash to gemini-3.8-flash. A
# cached answer is a recording of what one model wrote; keeping it would mean
# the switch quietly did not apply to exactly the questions asked most often.
PIPELINE_VERSION = os.getenv("PIPELINE_VERSION", "v2")

# Questions longer than this are somebody's specific problem, not a topic that
# repeats, so they are never cached.
CACHE_MAX_QUESTION_LEN = int(os.getenv("CACHE_MAX_QUESTION_LEN", "200"))

# A fresh answer is kept briefly; it only earns the long tier once the same
# question actually comes back this many times.
CACHE_EPHEMERAL_TTL_HOURS = int(os.getenv("CACHE_EPHEMERAL_TTL_HOURS", "48"))
CACHE_WARM_TTL_DAYS = int(os.getenv("CACHE_WARM_TTL_DAYS", "30"))
CACHE_WARM_PROMOTION_HITS = int(os.getenv("CACHE_WARM_PROMOTION_HITS", "3"))

# Master switch, so the cache can be turned off without a redeploy.
CACHE_ENABLED = os.getenv("CACHE_ENABLED", "1") == "1"

# ============== Media retention ==============
# Disk budget for rendered videos. Collection only starts above the high-water
# mark and stops at the low-water one, so it runs rarely and in bulk instead of
# deleting a file every few minutes.
MEDIA_MAX_BYTES = int(os.getenv("MEDIA_MAX_BYTES", str(20 * 1024 * 1024 * 1024)))
MEDIA_GC_HIGH_WATER = float(os.getenv("MEDIA_GC_HIGH_WATER", "0.9"))
MEDIA_GC_LOW_WATER = float(os.getenv("MEDIA_GC_LOW_WATER", "0.75"))
# A video must survive at least this long: someone may be watching it.
MEDIA_MIN_AGE_HOURS = int(os.getenv("MEDIA_MIN_AGE_HOURS", "24"))
MEDIA_GC_INTERVAL_SEC = int(os.getenv("MEDIA_GC_INTERVAL_SEC", "3600"))



# ============== Export jobs ==============
# Where finished exports land. A separate directory from MEDIA_DIR because
# these are derived, disposable files: they are swept on a fixed TTL rather
# than by the value-based scoring that protects rendered videos.
EXPORT_DIR = Path(os.getenv("EXPORT_DIR", "/app/media/exports"))

# Export results are not videos. Reusing _SAFE_MEDIA_RE here would 404 every
# gif, png and pptx on download while letting mp4 clips through - so exports
# get their own allowlist, with the same no-separator, no-traversal shape.
_SAFE_EXPORT_RE = re.compile(r"^[A-Za-z0-9_\-]+\.(gif|mp4|webm|png|pptx|pdf)$")
EXPORT_TTL_HOURS = int(os.getenv("EXPORT_TTL_HOURS", "24"))

# Encoding is CPU-heavy and runs on the same box as Manim, so a user cannot
# queue an unbounded amount of it.
EXPORT_MAX_PER_HOUR = int(os.getenv("EXPORT_MAX_PER_HOUR", "5"))

# A GIF grows with the square of its dimensions and linearly with length; past
# ~15 seconds it stops being a GIF and becomes a bad video.
EXPORT_MAX_CLIP_SEC = float(os.getenv("EXPORT_MAX_CLIP_SEC", "15"))
EXPORT_MAX_OUTPUT_BYTES = int(os.getenv("EXPORT_MAX_OUTPUT_BYTES", str(20 * 1024 * 1024)))

# A job that is still "running" after this long is presumed dead: the worker
# was killed mid-encode, and nothing else would ever move it out of the state.
EXPORT_JOB_TIMEOUT_SEC = int(os.getenv("EXPORT_JOB_TIMEOUT_SEC", "600"))


# ============== Generation quotas ==============
# Authorisation alone does not bound load: signup is open, and rendering is the
# most expensive thing the system does. These are what make "logged-in only"
# actually mean something.
#
# The binding limit is CONCURRENT, not the hourly one. A generation occupies
# the single agent for about a minute and a half, so one user with one slot
# cannot queue work faster than it drains - the per-hour and per-day numbers
# are comfort limits on top of that, deliberately generous.
GENERATION_MAX_CONCURRENT = int(os.getenv("GENERATION_MAX_CONCURRENT", "1"))
GENERATION_MAX_PER_HOUR = int(os.getenv("GENERATION_MAX_PER_HOUR", "15"))
GENERATION_MAX_PER_DAY = int(os.getenv("GENERATION_MAX_PER_DAY", "50"))

# With one agent, a queue longer than this is not a queue, it is a lie about
# how soon anyone will be served.
GENERATION_QUEUE_MAX = int(os.getenv("GENERATION_QUEUE_MAX", "20"))

# Per IP, per hour. Deliberately loose, for two reasons.
#
# A school computer room shares one address: 30 students signing up together
# is a normal Tuesday, and a tight limit would lock out the back half of the
# class. And this is not the limit that bounds cost - the per-user generation
# quota is, and behind it the single agent caps total output at roughly 40
# videos an hour however many accounts exist. So this one only has to make
# mass account farming inconvenient, not impossible.
#
# It is in-memory, so restarting the backend clears it. That is the intended
# escape hatch when a test run exhausts it.
SIGNUP_MAX_PER_HOUR = int(os.getenv("SIGNUP_MAX_PER_HOUR", "100"))


# ============== Semantic cache layer (L2) ==============
# Exact matching only catches the same wording. This layer catches the same
# question asked differently - but it is the layer that can hand someone an
# answer to a question they did not ask, so it is tuned conservatively.
#
# The threshold was measured, not guessed. On labelled pairs of this
# product's own questions, genuinely different questions reach 0.797 and
# paraphrases of the same question start at 0.701 - the bands overlap, so no
# threshold is perfect. 0.85 sits above every observed different-question
# pair with margin, catching about half the paraphrases and none of the
# collisions. Raise it if a wrong answer ever appears; lower it only with
# fresh measurements.
# Off by default since the topic layer arrived: similar wording is not the
# same lesson ("Pythagoras" and "the converse of Pythagoras" are close
# vectors and two topics). Topics come from a fixed list instead.
CACHE_SEMANTIC_ENABLED = os.getenv("CACHE_SEMANTIC_ENABLED", "0") == "1"
CACHE_SEMANTIC_THRESHOLD = float(os.getenv("CACHE_SEMANTIC_THRESHOLD", "0.85"))

# Matching NEVER crosses languages. A Kazakh and a Russian phrasing of the
# same question score 0.92 - above any usable threshold - so without this a
# Kazakh student would be handed a Russian video. This is not a tuning knob.
CACHE_SEMANTIC_SAME_LANGUAGE_ONLY = True

# The agent owns the embedding key, so a lookup costs a round trip. Short:
# the fallback is a normal generation, and waiting seconds to maybe avoid one
# is a bad trade.
CACHE_EMBED_TIMEOUT_SEC = float(os.getenv("CACHE_EMBED_TIMEOUT_SEC", "4"))

# Above this many stored vectors, the in-process scan below stops being
# cheap and the search belongs in a vector index instead.
CACHE_SEMANTIC_MAX_CANDIDATES = int(os.getenv("CACHE_SEMANTIC_MAX_CANDIDATES", "5000"))
