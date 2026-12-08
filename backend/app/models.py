"""Request bodies accepted by the HTTP endpoints."""

from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field


class ChatCreate(BaseModel):
    title: Optional[str] = None


class SignupRequest(BaseModel):
    """Both identifiers are optional, but at least one has to be there.

    The interface asks for a name, an email and a role, and never for a
    username - so one is derived from the email. The field stays because it is
    the account's stable handle: chats, sessions and the admin allowlist are
    all keyed on it, and a person changing their email must not change who they
    are. Requests that do carry a username still work, which is what keeps the
    existing tests and the old sign-in screen honest.
    """

    username: Optional[str] = None
    email: Optional[str] = None
    password: str
    name: Optional[str] = None
    role: Optional[str] = None
    # A colleague's invite code from the link, and the browser's random id.
    ref: Optional[str] = None
    device: Optional[str] = None
    # The box "I accept the privacy policy" was ticked. Recorded with the
    # policy's version and the time; without it the app asks again inside.
    consent: bool = False


class LoginRequest(BaseModel):
    """Sign in with either identifier; the new interface sends the email."""

    username: Optional[str] = None
    email: Optional[str] = None
    password: str
    device: Optional[str] = None


class ProfileRequest(BaseModel):
    """A partial update: only the fields present are touched."""

    name: Optional[str] = None
    email: Optional[str] = None
    # Interface preferences kept with the account, so they follow the
    # teacher from the school's computer to their own.
    mascot: Optional[bool] = None


class ExportRequest(BaseModel):
    """What to export, and from which message.

    `params` is left loose here and validated per type in the endpoint: a gif
    needs a time range, a frame needs a timestamp, and a shared pydantic model
    for both would have to make every field optional anyway.
    """

    type: str
    message_id: str
    params: Dict[str, Any] = Field(default_factory=dict)


class AssessmentRequest(BaseModel):
    """What paper to write. Every field is checked against a closed set in the
    endpoint before it goes anywhere near a prompt - the topic is the only free
    text, and it is wrapped as untrusted data in the agent."""

    subject: str
    grade: int
    topic: str
    type: str
    difficulty: str
    lang: str
    count: int = 5
    # 2: the same paper twice, 1-нұсқа and 2-нұсқа, for one generation.
    variants: int = 1


class QuizDraftRequest(BaseModel):
    """Which questions to write. The topic is the only free text; `avoid` is
    the questions already in the quiz, passed as data so "add more" does not
    hand back the same ones."""

    subject: str
    grade: int
    topic: str
    lang: str
    count: int = 8
    mix: str = "mixed"
    difficulty: str = "medium"
    avoid: List[str] = []
    # "new" drafts a quiz and counts against the plan's quizzes; "edit" adds
    # or replaces a few questions in one that exists, and does not.
    purpose: str = "new"


class LessonPlanRequest(BaseModel):
    """Which lesson to plan. Checked against closed sets in the endpoint the
    same way an assessment request is - the topic and the section are the only
    free text, and both are wrapped as untrusted data in the agent."""

    subject: str
    grade: int
    topic: str
    lang: str
    duration: int = 40
    # Бөлім. Optional: left empty, the model names the section itself, which
    # is usually right and always editable.
    section: str = ""


class PlanUpdate(BaseModel):
    """The plan as the teacher edited it - rewritten stages, fixed minutes,
    the objective code they looked up."""

    plan: Dict[str, Any]


class QuestionsUpdate(BaseModel):
    """The paper as the teacher edited it: reworded, reordered or shortened."""

    questions: List[Dict[str, Any]]
    # Which variant this is: 1-нұсқа, or 2-нұсқа when the paper has one.
    variant: int = 1


class SaveRequest(BaseModel):
    """Save an answer to my library, addressed by the message that carried it.

    `question`, `subject` and `lang` are labels for the card. The body of the
    explanation is never taken from here - it is read from the message, so a
    saved answer is a record of what the agent replied rather than of what a
    browser said it replied.
    """

    message_id: str
    question: Optional[str] = None
    subject: Optional[str] = None
    lang: Optional[str] = None


class RenameRequest(BaseModel):
    question: str


class TokenRequest(BaseModel):
    """A one-time token from an emailed link."""

    token: str


class ForgotPasswordRequest(BaseModel):
    email: str


class ResetPasswordRequest(BaseModel):
    token: str
    password: str


class PhoneStartRequest(BaseModel):
    phone: str


class PhoneVerifyRequest(BaseModel):
    phone: str
    code: str


class StudentIn(BaseModel):
    """One student as the interface sends it: an id it was given, or none."""

    id: Optional[str] = None
    name: str = ""


class ClassCreate(BaseModel):
    name: str = ""
    students: List[StudentIn] = Field(default_factory=list)


class ClassUpdate(BaseModel):
    """A partial update: only the fields present are touched."""

    name: Optional[str] = None
    students: Optional[List[StudentIn]] = None


class GameGenerateRequest(BaseModel):
    """Which game to write. Only these fields reach the model - never a name
    from the class list, which this request has no field for."""

    kind: str
    topic: str
    subject: str
    grade: int
    lang: str


class GameUpdateRequest(BaseModel):
    """The teacher's edits to a saved game: its title, or its content whole."""

    title: Optional[str] = None
    content: Optional[Dict[str, Any]] = None


class GroupsRecord(BaseModel):
    """A split into groups the teacher used: lists of student ids."""

    groups: List[List[str]] = Field(default_factory=list)


class AbsentUpdate(BaseModel):
    """Who is away today, by student id. The whole list, not a change to it."""

    ids: List[str] = Field(default_factory=list)
