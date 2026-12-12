"""The plan page: what this account is on, what is left, and the summer pause."""

from fastapi import APIRouter, Request

from app import config
from app.config import USER_ROLE_DEFAULT
from app.errors import HTTPExceptionJson
from app.security.cookies import _cookie_token
from app.security.sessions import _user_from_token
from app.services import plans, student_quota

router = APIRouter()

REFUSAL_MESSAGES = {
    "plan_required": "Generating needs the trial or the Ұстаз plan.",
    "plan_exhausted": "This plan's allowance for that is used up.",
    "fair_use_reached": "That is this month's fair-use ceiling for that; it opens again next month.",
    "no_subscription": "There is no running subscription.",
    "pause_month_only": "Only the monthly plan pauses; the school year one already skips the summer.",
    "pause_summer_only": "The pause is for the summer: from 15 May to the end of August.",
}


def refusal(exc: plans.PlanRefusal) -> HTTPExceptionJson:
    """The HTTP shape of a PlanRefusal, with a code the interface translates."""
    return HTTPExceptionJson(403, REFUSAL_MESSAGES.get(exc.code, exc.code), code=exc.code,
                             resource=exc.resource)


async def _signed_in(request: Request):
    user = await _user_from_token(_cookie_token(request))
    if not user:
        raise HTTPExceptionJson(401, "Not authenticated")
    return user


def _offer(plan):
    out = {k: plan.get(k) for k in ("_id", "kind", "title", "price", "period", "limits", "videos",
                                    "carryover_caps", "fair_use", "max_effort", "watermark")}
    out["audience"] = plans.audience_of(plan)
    return out


@router.get("/api/plans/public")
async def public_plans():
    """The prices, for the landing page: no account needed, nothing personal.

    Read from the same `plans` collection the plan page uses, so a price
    changed in the admin panel is the price a visitor sees.
    """
    offers = [_offer(p) for p in await plans.list_plans() if p and p.get("kind") in ("subscription", "addon")]
    trial = await plans.get_plan(plans.TRIAL)
    return {
        "offers": offers,
        "trial_limits": (trial or {}).get("limits"),
        "free": {
            "student_answers_per_day": max(0, config.STUDENT_ANSWERS_PER_DAY),
            "student_paid_answers_per_day": max(0, config.STUDENT_PAID_ANSWERS_PER_DAY),
            "games_per_week": max(0, config.GAMES_FREE_PER_WEEK),
            "guest_questions": max(0, config.GUEST_PER_IP_PER_DAY),
        },
    }


@router.get("/api/plan")
async def my_plan(request: Request):
    user = await _signed_in(request)
    # Each account is offered its own plans: a teacher the Ұстаз ones, a
    # student «Оқушы». Neither can buy the other's (payments.create checks).
    role = user.get("role") or USER_ROLE_DEFAULT
    offers = [_offer(p) for p in await plans.list_plans()
              if p and p.get("kind") != "trial" and plans.audience_of(p) == role]
    trial = await plans.get_plan(plans.TRIAL)
    reply = {"plan": await plans.summary(user), "offers": offers,
             "trial_limits": (trial or {}).get("limits")}
    # A student's written answers for the day: the only thing a student has
    # a count of, and the Explain page says how many are left.
    if (user.get("role") or USER_ROLE_DEFAULT) != "teacher" and student_quota.enabled():
        reply["student_answers"] = await student_quota.allowance(user)
    return reply


@router.post("/api/plan/pause")
async def pause(request: Request):
    user = await _signed_in(request)
    try:
        user = await plans.pause(user)
    except plans.PlanRefusal as exc:
        raise refusal(exc) from None
    return {"plan": await plans.summary(user)}


@router.post("/api/plan/resume")
async def resume(request: Request):
    user = await _signed_in(request)
    user = await plans.resume(user)
    return {"plan": await plans.summary(user)}
