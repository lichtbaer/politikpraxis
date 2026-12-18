"""Login-Lockout: Fehlversuche müssen trotz Rollback in get_db() persistiert werden.

Ohne DB: AsyncSession wird gemockt. Geprüft wird, dass authenticate_user vor dem
401 committet — get_db() rollt bei jeder Exception zurück, ein reines flush()
würde den Zähler verwerfen und die Sperre nie greifen lassen.
"""

from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest
from app.auth.security import hash_password
from app.services.auth_service import _LOGIN_LOCKOUT_THRESHOLD, authenticate_user
from fastapi import HTTPException


def _db_with_user(user: SimpleNamespace) -> MagicMock:
    result = MagicMock()
    result.scalar_one_or_none.return_value = user
    db = MagicMock()
    db.execute = AsyncMock(return_value=result)
    db.flush = AsyncMock()
    db.commit = AsyncMock()
    return db


def _user(attempts: int = 0) -> SimpleNamespace:
    return SimpleNamespace(
        id="u1",
        email="a@example.org",
        password_hash=hash_password("richtig-Passwort-123"),
        failed_login_attempts=attempts,
        locked_until=None,
        last_login=None,
    )


@pytest.mark.anyio
async def test_failed_login_commits_counter_before_raising():
    user = _user()
    db = _db_with_user(user)
    with pytest.raises(HTTPException) as exc:
        await authenticate_user(db, "a@example.org", "falsch")
    assert exc.value.status_code == 401
    assert user.failed_login_attempts == 1
    db.commit.assert_awaited_once()


@pytest.mark.anyio
async def test_threshold_reached_sets_lock_and_commits():
    user = _user(attempts=_LOGIN_LOCKOUT_THRESHOLD - 1)
    db = _db_with_user(user)
    with pytest.raises(HTTPException):
        await authenticate_user(db, "a@example.org", "falsch")
    assert user.locked_until is not None
    db.commit.assert_awaited_once()

    with pytest.raises(HTTPException) as exc:
        await authenticate_user(db, "a@example.org", "richtig-Passwort-123")
    assert exc.value.status_code == 429
