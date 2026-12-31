"""Login-Lockout: Zähler in der DB, auch bei parallelen Anfragen (requires_db)."""

import asyncio
import uuid
from datetime import UTC, datetime, timedelta

import pytest
from app.auth.security import hash_password
from app.db.database import async_session, engine
from app.models.user import User
from app.services.auth_service import _LOGIN_LOCKOUT_THRESHOLD, authenticate_user
from fastapi import HTTPException
from sqlalchemy import select, update
from tests.conftest import requires_db

pytestmark = [pytest.mark.asyncio, requires_db]

PASSWORT = "richtig-Passwort-123"


@pytest.fixture(autouse=True)
async def _fresh_engine_pool():
    await engine.dispose()
    yield
    await engine.dispose()


@pytest.fixture
async def email() -> str:
    adresse = f"lockout-{uuid.uuid4().hex[:16]}@example.org"
    async with async_session() as db:
        db.add(User(email=adresse, password_hash=hash_password(PASSWORT)))
        await db.commit()
    return adresse


async def _login(email: str, password: str) -> int:
    """Wie get_db(): Commit bei Erfolg, Rollback bei Exception."""
    async with async_session() as db:
        try:
            await authenticate_user(db, email, password)
            await db.commit()
            return 200
        except HTTPException as exc:
            await db.rollback()
            return exc.status_code


async def _user(email: str) -> User:
    async with async_session() as db:
        return (await db.execute(select(User).where(User.email == email))).scalar_one()


async def test_fehlversuch_wird_trotz_rollback_gezaehlt(email: str):
    assert await _login(email, "falsch") == 401
    assert (await _user(email)).failed_login_attempts == 1


async def test_sperre_ab_schwelle_und_erfolg_setzt_zurueck(email: str):
    for _ in range(_LOGIN_LOCKOUT_THRESHOLD - 1):
        assert await _login(email, "falsch") == 401
    assert await _login(email, PASSWORT) == 200
    user = await _user(email)
    assert (user.failed_login_attempts, user.locked_until) == (0, None)
    assert user.last_login is not None

    for _ in range(_LOGIN_LOCKOUT_THRESHOLD):
        assert await _login(email, "falsch") == 401
    assert await _login(email, PASSWORT) == 429


async def test_nach_ablauf_beginnt_der_zaehler_neu(email: str):
    async with async_session() as db:
        await db.execute(
            update(User)
            .where(User.email == email)
            .values(
                failed_login_attempts=_LOGIN_LOCKOUT_THRESHOLD,
                locked_until=datetime.now(UTC) - timedelta(seconds=1),
            )
        )
        await db.commit()
    assert await _login(email, "falsch") == 401
    user = await _user(email)
    assert (user.failed_login_attempts, user.locked_until) == (1, None)
    assert await _login(email, PASSWORT) == 200


async def test_parallele_versuche_zaehlen_einzeln(email: str):
    codes = await asyncio.gather(*(_login(email, "falsch") for _ in range(15)))
    assert codes.count(401) == _LOGIN_LOCKOUT_THRESHOLD
    assert codes.count(429) == 15 - _LOGIN_LOCKOUT_THRESHOLD


async def test_unbekannte_adresse_401():
    assert await _login("niemand@example.org", "falsch") == 401
    assert await _login("niemand@example.org", "ü" * 60) == 401
