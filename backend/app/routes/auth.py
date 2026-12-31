import logging
from urllib.parse import urlencode

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Cookie,
    Depends,
    HTTPException,
    Request,
    Response,
    status,
)
from fastapi.responses import JSONResponse, RedirectResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.db.database import get_db
from app.limiter import limiter
from app.models.user import User
from app.schemas.auth import (
    AccessTokenResponse,
    LoginRequest,
    MagicLinkEmailRequest,
    MessageResponse,
    PasswordResetConfirmRequest,
    PasswordResetRequestBody,
    RegisterRequest,
    UserResponse,
)
from app.services.auth_service import (
    authenticate_user,
    consume_magic_link_token,
    consume_password_reset_token,
    create_access_token,
    create_magic_link_token,
    create_password_reset_token,
    create_refresh_session,
    delete_user_account,
    get_current_user,
    get_or_create_user_for_magic_link,
    get_user_for_password_reset,
    purge_expired_refresh_tokens,
    register_user,
    revoke_all_refresh_tokens,
    revoke_refresh_cookie,
    validate_refresh_cookie,
)
from app.services.email_service import (
    deliver_in_background,
    ensure_mail_configured,
    send_magic_link_email,
    send_password_reset_email,
)

logger = logging.getLogger(__name__)
router = APIRouter()
settings = get_settings()


def attach_refresh_cookie(response: Response, raw_token: str) -> None:
    max_age = settings.refresh_token_expire_days * 86400
    response.set_cookie(
        key="refresh_token",
        value=raw_token,
        max_age=max_age,
        httponly=True,
        secure=settings.effective_cookie_secure,
        samesite="strict",
        path="/",
    )


def clear_refresh_cookie(response: Response) -> None:
    response.delete_cookie(
        key="refresh_token",
        path="/",
        samesite="strict",
        httponly=True,
        secure=settings.effective_cookie_secure,
    )


@router.post("/magic-link", response_model=MessageResponse)
@limiter.limit("3 per 10 minutes")
async def request_magic_link(
    request: Request,
    req: MagicLinkEmailRequest,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
):
    """Sendet Magic Link — immer 200 (keine User-Enumeration)."""
    ensure_mail_configured()
    user = await get_or_create_user_for_magic_link(db, req.email.lower().strip())
    raw = await create_magic_link_token(db, user)
    verify_url = (
        f"{settings.public_api_base_url.rstrip('/')}/auth/magic-link/verify?token={raw}"
    )
    # Vor dem Versand committen: gibt die DB-Verbindung frei, und der Link ist
    # gültig, sobald die Mail ankommt.
    await db.commit()
    background_tasks.add_task(
        deliver_in_background, send_magic_link_email, req.email, verify_url
    )
    logger.info("Magic link requested for user %s", user.id)
    return MessageResponse(detail="ok")


@router.get("/magic-link/verify")
@limiter.limit("20 per minute")
async def verify_magic_link(
    request: Request,
    token: str,
    db: AsyncSession = Depends(get_db),
):
    """Einmal-Link; setzt Refresh-Cookie und leitet ins Frontend."""
    result = await consume_magic_link_token(db, token)
    if not result:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid or expired token"
        )
    user, password_dropped = result

    await revoke_all_refresh_tokens(db, user.id)
    raw = await create_refresh_session(db, user)

    cb = f"{settings.frontend_base_url.rstrip('/')}/auth/callback"
    params = {"magic": "success"}
    if password_dropped:
        params["password"] = "reset"
    url = f"{cb}?{urlencode(params)}"
    response = RedirectResponse(url=url, status_code=302)
    attach_refresh_cookie(response, raw)
    return response


@router.post("/password-reset/request", response_model=MessageResponse)
@limiter.limit("3 per hour")
async def password_reset_request(
    request: Request,
    req: PasswordResetRequestBody,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
):
    """Immer 200 — keine User-Enumeration. Mail nur wenn ein aktives Konto existiert."""
    ensure_mail_configured()
    user = await get_user_for_password_reset(db, req.email)
    if user:
        raw = await create_password_reset_token(db, user)
        reset_url = (
            f"{settings.frontend_base_url.rstrip('/')}/passwort-reset?token={raw}"
        )
        await db.commit()
        background_tasks.add_task(
            deliver_in_background, send_password_reset_email, req.email, reset_url
        )
    return MessageResponse(detail="ok")


@router.post("/password-reset/confirm", response_model=AccessTokenResponse)
@limiter.limit("10/minute")
async def password_reset_confirm(
    request: Request,
    req: PasswordResetConfirmRequest,
    db: AsyncSession = Depends(get_db),
):
    user = await consume_password_reset_token(db, req.token.strip(), req.new_password)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Ungültiger oder abgelaufener Link",
        )
    access = create_access_token(str(user.id))
    raw = await create_refresh_session(db, user)
    response = JSONResponse(
        content=AccessTokenResponse(access_token=access).model_dump()
    )
    attach_refresh_cookie(response, raw)
    return response


@router.post("/register", response_model=AccessTokenResponse)
@limiter.limit("10/hour")
@limiter.limit("3/minute")
async def register(
    request: Request,
    req: RegisterRequest,
    db: AsyncSession = Depends(get_db),
):
    user = await register_user(db, req.email.lower().strip(), req.password)
    access = create_access_token(str(user.id))
    raw = await create_refresh_session(db, user)
    response = JSONResponse(
        content=AccessTokenResponse(access_token=access).model_dump()
    )
    attach_refresh_cookie(response, raw)
    logger.info("User registered: %s", user.id)
    return response


@router.post("/login", response_model=AccessTokenResponse)
@limiter.limit("20/hour")
@limiter.limit("5/minute")
async def login(
    request: Request,
    req: LoginRequest,
    db: AsyncSession = Depends(get_db),
):
    user = await authenticate_user(db, req.email.lower().strip(), req.password)
    access = create_access_token(str(user.id))
    await revoke_all_refresh_tokens(db, user.id)
    raw = await create_refresh_session(db, user)
    response = JSONResponse(
        content=AccessTokenResponse(access_token=access).model_dump()
    )
    attach_refresh_cookie(response, raw)
    logger.info("User login: %s", user.id)
    return response


@router.post("/refresh", response_model=AccessTokenResponse)
@limiter.limit("30/minute")
async def refresh_token(
    request: Request,
    response: Response,
    refresh_cookie: str | None = Cookie(None, alias="refresh_token"),
    db: AsyncSession = Depends(get_db),
):
    await purge_expired_refresh_tokens(db)
    user = await validate_refresh_cookie(db, refresh_cookie)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid refresh token"
        )
    # Token-Rotation: alten Token widerrufen, neuen ausstellen
    await revoke_refresh_cookie(db, refresh_cookie)
    new_raw = await create_refresh_session(db, user)
    access = create_access_token(str(user.id))
    attach_refresh_cookie(response, new_raw)
    return AccessTokenResponse(access_token=access)


@router.post("/logout", response_model=MessageResponse)
@limiter.limit("10/minute")
async def logout(
    request: Request,
    response: Response,
    refresh_cookie: str | None = Cookie(None, alias="refresh_token"),
    db: AsyncSession = Depends(get_db),
):
    await revoke_refresh_cookie(db, refresh_cookie)
    clear_refresh_cookie(response)
    return MessageResponse(detail="ok")


@router.delete("/account", response_model=MessageResponse)
async def delete_account(
    response: Response,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await revoke_all_refresh_tokens(db, user.id)
    user_id = user.id
    await delete_user_account(db, user)
    # Erst bestätigen, wenn die Löschung wirklich gespeichert ist
    await db.commit()
    clear_refresh_cookie(response)
    logger.info("Account deleted: %s", user_id)
    return MessageResponse(detail="ok")


@router.get("/me", response_model=UserResponse)
async def me(user: User = Depends(get_current_user)):
    return UserResponse(id=str(user.id), email=user.email)
