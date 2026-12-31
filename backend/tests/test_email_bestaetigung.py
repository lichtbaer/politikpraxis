"""E-Mail-Bestätigung per Magic-Link bzw. Passwort-Reset (Spalte email_verified_at)."""

import time
import uuid

import jwt
import pytest
from app.config import get_settings
from app.db.database import async_session, engine
from app.models.user import User
from app.services.auth_service import (
    create_magic_link_token,
    create_password_reset_token,
    get_or_create_user_for_magic_link,
    get_user_for_password_reset,
)
from httpx import AsyncClient
from sqlalchemy import select
from tests.conftest import requires_db

pytestmark = [pytest.mark.asyncio, requires_db]

PASSWORT = "altes-passwort-1"


@pytest.fixture(autouse=True)
async def _fresh_engine_pool():
    """asyncpg-Connections hängen an der Event-Loop des jeweiligen Tests."""
    await engine.dispose()
    yield
    await engine.dispose()


def _headers(token: str | None = None) -> dict[str, str]:
    raw = uuid.uuid4().int
    headers = {"X-Real-IP": f"10.{raw % 250}.{raw // 250 % 250}.{raw // 62500 % 250}"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    return headers


def _email() -> str:
    return f"bestaetigung-{uuid.uuid4().hex[:16]}@example.com"


async def _register(client: AsyncClient, email: str) -> tuple[str, str]:
    r = await client.post(
        "/api/auth/register",
        json={"email": email, "password": PASSWORT},
        headers=_headers(),
    )
    assert r.status_code == 200, r.text
    cookie = r.cookies["refresh_token"]
    client.cookies.clear()
    return r.json()["access_token"], cookie


async def _login_status(client: AsyncClient, email: str, password: str) -> int:
    r = await client.post(
        "/api/auth/login",
        json={"email": email, "password": password},
        headers=_headers(),
    )
    client.cookies.clear()
    return r.status_code


async def _magic_login(client: AsyncClient, email: str):
    async with async_session() as db:
        user = await get_or_create_user_for_magic_link(db, email)
        raw = await create_magic_link_token(db, user)
        await db.commit()
    r = await client.get(
        "/api/auth/magic-link/verify", params={"token": raw}, headers=_headers()
    )
    client.cookies.clear()
    return r


async def _user(email: str) -> User:
    async with async_session() as db:
        return (await db.execute(select(User).where(User.email == email))).scalar_one()


async def test_erster_magic_link_ersetzt_passwort_und_sitzungen(client: AsyncClient):
    email = _email()
    _, alter_cookie = await _register(client, email)
    user_id = str((await _user(email)).id)

    r = await _magic_login(client, email)
    assert r.status_code == 302
    assert r.headers["location"].endswith("magic=success&password=reset")
    assert (await _user(email)).email_verified_at is not None

    assert await _login_status(client, email, PASSWORT) == 401
    r_alt = await client.post(
        "/api/auth/refresh", cookies={"refresh_token": alter_cookie}, headers=_headers()
    )
    assert r_alt.status_code == 401

    # Access-Token von vor der Bestätigung
    settings = get_settings()
    now = int(time.time())
    vorher = jwt.encode(
        {"sub": user_id, "iat": now - 60, "exp": now + 600},
        settings.secret_key,
        algorithm=settings.algorithm,
    )
    r_me = await client.get("/api/auth/me", headers=_headers(vorher))
    assert r_me.status_code == 401

    # Neue Sitzung aus dem Magic-Link funktioniert
    client.cookies.clear()
    neu = await client.post(
        "/api/auth/refresh",
        cookies={"refresh_token": r.cookies["refresh_token"]},
        headers=_headers(),
    )
    assert neu.status_code == 200
    me = await client.get("/api/auth/me", headers=_headers(neu.json()["access_token"]))
    assert me.status_code == 200


async def test_passwort_nach_bestaetigung_bleibt_erhalten(client: AsyncClient):
    """Passwort-Reset bestätigt die Adresse; spätere Magic-Links ändern nichts."""
    email = _email()
    await _register(client, email)
    async with async_session() as db:
        user = await get_user_for_password_reset(db, email)
        assert user is not None
        raw = await create_password_reset_token(db, user)
        await db.commit()
    r = await client.post(
        "/api/auth/password-reset/confirm",
        json={"token": raw, "new_password": "neues-passwort-1"},
        headers=_headers(),
    )
    assert r.status_code == 200
    me = await client.get("/api/auth/me", headers=_headers(r.json()["access_token"]))
    assert me.status_code == 200
    client.cookies.clear()

    r = await _magic_login(client, email)
    assert r.headers["location"].endswith("?magic=success")
    assert await _login_status(client, email, "neues-passwort-1") == 200


async def test_magic_link_konto_kann_passwort_setzen(client: AsyncClient):
    email = _email()
    assert (await _magic_login(client, email)).status_code == 302
    async with async_session() as db:
        user = await get_user_for_password_reset(db, email)
        assert user is not None
        raw = await create_password_reset_token(db, user)
        await db.commit()
    r = await client.post(
        "/api/auth/password-reset/confirm",
        json={"token": raw, "new_password": "erstes-passwort-1"},
        headers=_headers(),
    )
    assert r.status_code == 200
    client.cookies.clear()
    assert await _login_status(client, email, "erstes-passwort-1") == 200


async def test_deaktiviertes_konto_bleibt_deaktiviert(client: AsyncClient):
    email = _email()
    assert (await _magic_login(client, email)).status_code == 302
    async with async_session() as db:
        user = (await db.execute(select(User).where(User.email == email))).scalar_one()
        user.is_active = False
        await db.commit()
    assert (await _magic_login(client, email)).status_code == 400
    assert not (await _user(email)).is_active
