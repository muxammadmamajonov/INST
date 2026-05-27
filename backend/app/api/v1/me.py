"""Per-user endpoints — referral page is the first user."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException

from app.api.deps import Principal, bearer, get_principal
from app.core.security import decode_token
from app.services import referral_service

router = APIRouter(prefix="/me", tags=["me"])


@router.get("/referral")
async def my_referral(principal: Principal = Depends(get_principal), creds=Depends(bearer)) -> dict:
    """Personal referral dashboard: link, counts, rewards."""
    try:
        data = decode_token(creds.credentials)
    except Exception:
        raise HTTPException(status_code=401, detail="invalid token")
    tg = data.get("tg")
    if not tg:
        raise HTTPException(status_code=400, detail="referral requires a Telegram-linked account")
    summary = await referral_service.user_summary(int(tg))
    if not summary["code"]:
        # Lazy-create on first request.
        code = await referral_service.get_or_create_code(int(tg))
        summary["code"] = code
        # Link generation needs the bot username; the platform setting holds it.
        from app.services import settings_service
        from app.db.session import session_scope
        async with session_scope() as session:
            uname = await settings_service.get_setting(session, "constructor_bot_username", "")
        if uname:
            summary["link"] = referral_service.referral_link(uname, code)
    return summary
