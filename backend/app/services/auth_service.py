from __future__ import annotations

import hashlib
import logging
import time
from datetime import UTC, datetime, timedelta
from functools import lru_cache
from typing import Any
from uuid import UUID

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import case, delete, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.security import (
    generate_secure_token,
    hash_password,
    hash_secret,
    verify_password,
    verify_secret,
)
from app.config import get_settings
from app.db.database import get_db
from app.models.magic_link import MagicLink
from app.models.password_reset_token import PasswordResetToken
from app.models.refresh_token import RefreshToken
from app.models.user import User

logger = logging.getLogger(__name__)
settings = get_settings()
security = HTTPBearer()

MAGIC_LINK_EXPIRE_MINUTES = 15
PASSWORD_RESET_EXPIRE_MINUTES = 30


def _hash_magic_token(raw: str) -> str:
    """SHA-256-Hash des rohen Magic-Link-Tokens für sichere DB-Speicherung."""
    return hashlib.sha256(raw.encode()).hexdigest()


def create_access_token(user_id: str) -> str:
    now = int(time.time())
    exp = now + settings.access_token_expire_minutes * 60
    return jwt.encode(
        {"sub": user_id, "exp": exp, "iat": now},
        settings.secret_key,
        algorithm=settings.algorithm,
    )


def _decode_claims(token: str) -> dict[str, Any] | None:
    try:
        return jwt.decode(token, settings.secret_key, algorithms=[settings.algorithm])
    except jwt.PyJWTError:
        return None


def decode_token(token: str) -> str | None:
    claims = _decode_claims(token)
    return claims.get("sub") if claims else None


async def get_user_for_token(db: AsyncSession, token: str) -> User | None:
    """Aktiver User zum Access-Token, sonst None.

    Tokens von vor der E-Mail-Bestätigung gelten nicht mehr: Mit der Bestätigung
    beginnen alle Sitzungen des Kontos neu.
    """
    claims = _decode_claims(token)
    if not claims or not claims.get("sub"):
        return None
    try:
        user_uuid = UUID(claims["sub"])
    except ValueError:
        return None
    result = await db.execute(select(User).where(User.id == user_uuid))
    user = result.scalar_one_or_none()
    if not user or not user.is_active:
        return None
    # iat hat Sekundenauflösung, daher auf ganze Sekunden abrunden
    if user.email_verified_at and claims.get("iat", 0) < int(
        user.email_verified_at.timestamp()
    ):
        return None
    return user


async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: AsyncSession = Depends(get_db),
) -> User:
    user = await get_user_for_token(db, credentials.credentials)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token"
        )
    return user


BCRYPT_MAX_PASSWORD_BYTES = 72


def _validate_bcrypt_byte_length(password: str) -> None:
    """bcrypt schneidet nach 72 Byte ab; neuere Versionen werfen darüber ValueError."""
    if len(password.encode("utf-8")) > BCRYPT_MAX_PASSWORD_BYTES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Passwort darf höchstens {BCRYPT_MAX_PASSWORD_BYTES} Byte lang sein",
        )


def validate_password_strength(password: str) -> None:
    """Mindestlänge 8, max. 72 Byte (bcrypt-Grenze) — weitere Regeln absichtlich nicht."""
    if len(password) < 8:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Passwort muss mindestens 8 Zeichen haben",
        )
    _validate_bcrypt_byte_length(password)


async def purge_expired_password_reset_tokens(db: AsyncSession) -> None:
    await db.execute(
        delete(PasswordResetToken).where(
            PasswordResetToken.expires_at < datetime.now(UTC)
        )
    )


async def get_user_for_password_reset(db: AsyncSession, email: str) -> User | None:
    """Aktives Konto zur Adresse — auch ohne Passwort, um erstmals eins zu setzen."""
    email = email.lower().strip()
    result = await db.execute(select(User).where(User.email == email))
    user = result.scalar_one_or_none()
    if not user or not user.is_active:
        return None
    return user


async def create_password_reset_token(db: AsyncSession, user: User) -> str:
    await purge_expired_password_reset_tokens(db)
    raw = generate_secure_token()
    token_hash = _hash_magic_token(raw)  # Store only the hash, never the raw token
    expires = datetime.now(UTC) + timedelta(minutes=PASSWORD_RESET_EXPIRE_MINUTES)
    row = PasswordResetToken(
        user_id=user.id, token=token_hash, expires_at=expires, used=False
    )
    db.add(row)
    await db.flush()
    return raw  # Return raw token for email link only


async def consume_password_reset_token(
    db: AsyncSession, token: str, new_password: str
) -> User | None:
    """Setzt neues Passwort, markiert Token als used, löscht übrige Reset-Tokens des Users."""
    validate_password_strength(new_password)
    await purge_expired_password_reset_tokens(db)
    token_hash = _hash_magic_token(token)  # Hash incoming token before DB lookup
    result = await db.execute(
        select(PasswordResetToken).where(PasswordResetToken.token == token_hash)
    )
    row = result.scalar_one_or_none()
    if not row or row.used or row.expires_at < datetime.now(UTC):
        logger.warning("Invalid or expired password reset token")
        return None
    uresult = await db.execute(select(User).where(User.id == row.user_id))
    user = uresult.scalar_one_or_none()
    if not user or not user.is_active:
        logger.warning("Password reset: user not found or inactive")
        return None
    now = datetime.now(UTC)
    user.password_hash = hash_password(new_password)
    user.last_login = now
    if user.email_verified_at is None:
        user.email_verified_at = now
    row.used = True
    await db.execute(
        delete(PasswordResetToken).where(
            PasswordResetToken.user_id == user.id,
            PasswordResetToken.id != row.id,
        )
    )
    await revoke_all_refresh_tokens(db, user.id)
    await db.flush()
    return user


async def register_user(db: AsyncSession, email: str, password: str) -> User:
    email = email.lower().strip()
    result = await db.execute(select(User).where(User.email == email))
    if result.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="Email already registered")

    validate_password_strength(password)
    user = User(email=email, password_hash=hash_password(password))
    db.add(user)
    await db.flush()
    return user


_LOGIN_LOCKOUT_THRESHOLD = 10  # Fehlversuche bis zur Sperre
_LOGIN_LOCKOUT_MINUTES = 15  # Sperrdauer in Minuten


@lru_cache
def _dummy_password_hash() -> str:
    """Vergleichswert für unbekannte Konten, damit die Antwortzeit gleich bleibt."""
    return hash_password(generate_secure_token())


async def _reserve_login_attempt(db: AsyncSession, user_id: UUID) -> None:
    """Zählt den Versuch atomar, bevor das Passwort geprüft wird.

    Eine einzige UPDATE-Anweisung, damit parallele Anfragen jede für sich zählen.
    Ist die Sperre abgelaufen, beginnt der Zähler von vorn. Wird sofort committet,
    weil get_db() bei der HTTPException eines Fehlversuchs zurückrollt.
    """
    now = datetime.now(UTC)
    attempts = case((User.locked_until <= now, 1), else_=User.failed_login_attempts + 1)
    result = await db.execute(
        update(User)
        .where(
            User.id == user_id,
            or_(User.locked_until.is_(None), User.locked_until <= now),
        )
        .values(
            failed_login_attempts=attempts,
            locked_until=case(
                (
                    attempts >= _LOGIN_LOCKOUT_THRESHOLD,
                    now + timedelta(minutes=_LOGIN_LOCKOUT_MINUTES),
                ),
                else_=None,
            ),
        )
        .returning(User.failed_login_attempts)
        .execution_options(synchronize_session=False)
    )
    count = result.scalar_one_or_none()
    await db.commit()
    if count is None:
        logger.warning("Login blocked — account locked: %s", user_id)
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=(
                "Account vorübergehend gesperrt. Bitte warte bis zu "
                f"{_LOGIN_LOCKOUT_MINUTES} Minuten oder nutze einen Magic Link."
            ),
        )
    if count >= _LOGIN_LOCKOUT_THRESHOLD:
        logger.warning("Login attempt limit reached (%d): %s", count, user_id)


async def authenticate_user(db: AsyncSession, email: str, password: str) -> User:
    email = email.lower().strip()
    result = await db.execute(select(User).where(User.email == email))
    user = result.scalar_one_or_none()
    if not user or not user.password_hash:
        verify_password(password, _dummy_password_hash())
        logger.warning("Authentication failed: user not found or no password")
        raise HTTPException(status_code=401, detail="Invalid credentials")

    await _reserve_login_attempt(db, user.id)
    if not verify_password(password, user.password_hash):
        logger.warning("Authentication failed: wrong password")
        raise HTTPException(status_code=401, detail="Invalid credentials")

    # Direkt in SQL: das geladene Objekt kennt den neuen Zählerstand nicht.
    await db.execute(
        update(User)
        .where(User.id == user.id)
        .values(
            failed_login_attempts=0, locked_until=None, last_login=datetime.now(UTC)
        )
        .execution_options(synchronize_session=False)
    )
    return user


def _refresh_cookie_value(rt_id: UUID, secret: str) -> str:
    return f"{rt_id}.{secret}"


def _parse_refresh_cookie(raw: str | None) -> tuple[UUID, str] | None:
    if not raw or "." not in raw:
        return None
    left, _, right = raw.partition(".")
    try:
        return UUID(left), right
    except ValueError:
        return None


async def create_refresh_session(db: AsyncSession, user: User) -> str:
    """Legt Refresh-Token in DB an, gibt Cookie-Rohwert zurück."""
    secret = generate_secure_token()
    expires = datetime.now(UTC) + timedelta(days=settings.refresh_token_expire_days)
    rt = RefreshToken(
        user_id=user.id,
        token_hash=hash_secret(secret),
        expires_at=expires,
    )
    db.add(rt)
    await db.flush()
    return _refresh_cookie_value(rt.id, secret)


async def validate_refresh_cookie(
    db: AsyncSession, raw_cookie: str | None
) -> User | None:
    parsed = _parse_refresh_cookie(raw_cookie)
    if not parsed:
        return None
    rt_id, secret = parsed
    result = await db.execute(select(RefreshToken).where(RefreshToken.id == rt_id))
    rt = result.scalar_one_or_none()
    if not rt or rt.expires_at < datetime.now(UTC):
        return None
    if not verify_secret(secret, rt.token_hash):
        return None
    uresult = await db.execute(select(User).where(User.id == rt.user_id))
    user = uresult.scalar_one_or_none()
    if not user or not user.is_active:
        return None
    return user


async def revoke_refresh_cookie(db: AsyncSession, raw_cookie: str | None) -> None:
    parsed = _parse_refresh_cookie(raw_cookie)
    if not parsed:
        return
    rt_id, secret = parsed
    result = await db.execute(select(RefreshToken).where(RefreshToken.id == rt_id))
    rt = result.scalar_one_or_none()
    if rt and verify_secret(secret, rt.token_hash):
        await db.delete(rt)


async def revoke_all_refresh_tokens(db: AsyncSession, user_id: UUID) -> None:
    await db.execute(delete(RefreshToken).where(RefreshToken.user_id == user_id))


async def delete_user_account(db: AsyncSession, user: User) -> None:
    await db.delete(user)


async def purge_expired_magic_links(db: AsyncSession) -> None:
    await db.execute(delete(MagicLink).where(MagicLink.expires_at < datetime.now(UTC)))


_last_refresh_token_purge: float = 0.0
_REFRESH_TOKEN_PURGE_INTERVAL_SECONDS = 600  # alle 10 Minuten statt bei jedem /refresh


async def purge_expired_refresh_tokens(db: AsyncSession) -> None:
    """Lazy/intervallbasiert statt bei jedem /refresh: löscht abgelaufene
    Refresh-Tokens höchstens alle _REFRESH_TOKEN_PURGE_INTERVAL_SECONDS."""
    global _last_refresh_token_purge
    now = time.time()
    if now - _last_refresh_token_purge < _REFRESH_TOKEN_PURGE_INTERVAL_SECONDS:
        return
    _last_refresh_token_purge = now
    await db.execute(
        delete(RefreshToken).where(RefreshToken.expires_at < datetime.now(UTC))
    )


async def get_or_create_user_for_magic_link(db: AsyncSession, email: str) -> User:
    """Sucht existierenden User oder legt neuen als inaktiv an.

    Neue User-Accounts bleiben is_active=False bis der Magic-Link geklickt wird.
    So können keine aktiven Accounts für fremde E-Mail-Adressen angelegt werden.
    """
    email = email.lower().strip()
    result = await db.execute(select(User).where(User.email == email))
    user = result.scalar_one_or_none()
    if user:
        return user
    user = User(email=email, password_hash=None, is_active=False)
    db.add(user)
    await db.flush()
    return user


async def create_magic_link_token(db: AsyncSession, user: User) -> str:
    await purge_expired_magic_links(db)
    raw = generate_secure_token()
    expires = datetime.now(UTC) + timedelta(minutes=MAGIC_LINK_EXPIRE_MINUTES)
    # Token als SHA-256-Hash speichern — roher Token wird nur per E-Mail übermittelt
    row = MagicLink(
        user_id=user.id, token=_hash_magic_token(raw), expires_at=expires, used=False
    )
    db.add(row)
    await db.flush()
    return raw


async def consume_magic_link_token(
    db: AsyncSession, token: str
) -> tuple[User, bool] | None:
    """Löst den Link ein. Gibt (User, Passwort verworfen?) zurück.

    Beim ersten Nachweis der Adresse übernimmt der Postfach-Inhaber das Konto: Ein
    vorher gesetztes, unbestätigtes Passwort gilt danach nicht mehr. Ein neues lässt
    sich über den Passwort-Reset setzen.
    """
    await purge_expired_magic_links(db)
    result = await db.execute(
        select(MagicLink).where(MagicLink.token == _hash_magic_token(token))
    )
    row = result.scalar_one_or_none()
    if not row or row.used or row.expires_at < datetime.now(UTC):
        logger.warning("Invalid or expired magic link token")
        return None
    uresult = await db.execute(select(User).where(User.id == row.user_id))
    user = uresult.scalar_one_or_none()
    if not user:
        logger.warning("Magic link: user not found")
        return None
    now = datetime.now(UTC)
    password_dropped = False
    if user.email_verified_at is None:
        password_dropped = user.password_hash is not None
        user.password_hash = None
        user.email_verified_at = now
        user.is_active = True
    elif not user.is_active:
        logger.warning("Magic link: account is deactivated")
        return None
    row.used = True
    user.last_login = now
    await db.flush()
    return user, password_dropped
