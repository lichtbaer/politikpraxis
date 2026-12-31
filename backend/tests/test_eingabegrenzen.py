"""Grenzen für Eingaben: Analytics, Statistik, Kontakt, CSV-Export, Mailversand."""

import re
import uuid
from pathlib import Path

import pytest
from app.auth.security import verify_secret
from app.config import get_settings
from app.db.database import engine
from app.routes import auth as auth_routes
from app.routes.usertest_feedback import _csv_text
from app.schemas.analytics import (
    MAX_EVENTS_PER_BATCH,
    AnalyticsBatchRequest,
    AnalyticsEventRequest,
)
from app.schemas.stats import TITEL, GameStatCreateRequest
from httpx import AsyncClient
from pydantic import ValidationError
from tests.conftest import requires_db

STAT = {
    "session_id": "abcdefgh12",
    "partei": "sdp",
    "complexity": 1,
    "gewonnen": True,
    "wahlprognose": 40,
    "monate_gespielt": 48,
}


@pytest.fixture(autouse=True)
async def _fresh_engine_pool():
    await engine.dispose()
    yield
    await engine.dispose()


def _headers(token: str | None = None) -> dict[str, str]:
    raw = uuid.uuid4().int
    headers = {"X-Real-IP": f"10.{raw % 250}.{raw // 250 % 250}.{raw // 62500 % 250}"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    return headers


async def _token(client: AsyncClient) -> str:
    r = await client.post(
        "/api/auth/register",
        json={
            "email": f"grenzen-{uuid.uuid4().hex[:16]}@example.com",
            "password": "supersecret123",
        },
        headers=_headers(),
    )
    client.cookies.clear()
    return r.json()["access_token"]


# --- Analytics ---


def test_analytics_schema_grenzen():
    with pytest.raises(ValidationError):
        AnalyticsEventRequest(event_type="x", game_month=1, payload={"a": "x" * 3000})
    event = {"event_type": "x", "game_month": 1}
    AnalyticsBatchRequest(events=[event] * MAX_EVENTS_PER_BATCH)
    with pytest.raises(ValidationError):
        AnalyticsBatchRequest(events=[event] * (MAX_EVENTS_PER_BATCH + 1))


@requires_db
async def test_analytics_summary_ignoriert_nichtnumerische_werte(client: AsyncClient):
    token = await _token(client)
    events = [
        {"event_type": "game_end", "game_month": 48, "payload": {"approval": wert}}
        for wert in ("x", 1e300, 42, None)
    ]
    r = await client.post(
        "/api/analytics/batch", json={"events": events}, headers=_headers(token)
    )
    assert r.status_code == 200
    r = await client.get("/api/analytics/summary", headers=_headers(token))
    assert r.status_code == 200
    assert 0 <= r.json()["avg_approval"] <= 100


@requires_db
async def test_analytics_tageslimit_und_fremder_spielstand(
    client: AsyncClient, monkeypatch
):
    from app.db.database import async_session
    from app.models.analytics import AnalyticsEvent
    from sqlalchemy import select

    a, b = await _token(client), await _token(client)
    r = await client.post(
        "/api/saves/1", json={"game_state": {"month": 1}}, headers=_headers(a)
    )
    event = {"event_type": "x", "game_month": 1, "save_id": r.json()["id"]}
    monkeypatch.setattr("app.services.analytics_service.MAX_EVENTS_PER_DAY", 1)
    for token in (a, b):
        r = await client.post(
            "/api/analytics/batch", json={"events": [event]}, headers=_headers(token)
        )
        assert r.status_code == 200
    r = await client.post(
        "/api/analytics/batch", json={"events": [event]}, headers=_headers(b)
    )
    assert r.status_code == 429
    async with async_session() as db:
        rows = await db.scalars(
            select(AnalyticsEvent).where(
                AnalyticsEvent.save_id == uuid.UUID(event["save_id"])
            )
        )
        assert len(rows.all()) == 1


# --- Statistik ---


def test_titel_entsprechen_dem_frontend():
    quelle = Path(__file__).parents[2] / "frontend/src/core/auswertung.ts"
    text = quelle.read_text(encoding="utf-8")
    funktion = text.split("export function berechneTitel")[1].split("\n}\n")[0]
    assert set(re.findall(r"return '([^']+)'", funktion)) == TITEL


def test_statistik_schema_grenzen():
    assert GameStatCreateRequest(**STAT, titel="Freitext").titel is None
    assert GameStatCreateRequest(**{**STAT, "partei": " SDP "}).partei == "sdp"
    for extra in (
        {"partei": "xyz"},
        {"saldo_final": float("nan")},
        {"saldo_final": 1e9},
        {"pk_verbraucht": 10**12},
        {"top_politikfeld": "Freier Text"},
    ):
        with pytest.raises(ValidationError):
            GameStatCreateRequest(**{**STAT, **extra})


# --- Nicht speicherbare Werte: 422 statt 500 ---


@requires_db
async def test_nicht_speicherbare_werte_422(client: AsyncClient):
    token = await _token(client)
    headers = {**_headers(token), "Content-Type": "application/json"}
    for zustand in (
        '{"month":1,"a":"\\u0000"}',
        '{"month":1,"a":NaN}',
        '{"month":NaN}',
        '{"month":1,"a":' + "[" * 500 + "]" * 500 + "}",
    ):
        r = await client.post(
            "/api/saves/2",
            content=f'{{"game_state":{zustand}}}'.encode(),
            headers=headers,
        )
        assert r.status_code == 422, zustand[:40]
        assert len(r.content) < 1000


async def test_kontakt_ungueltiger_betreff_422(client: AsyncClient):
    body = {
        "name": "A",
        "email": "a@example.com",
        "betreff": "Unbekannt",
        "nachricht": "n" * 30,
    }
    r = await client.post("/api/kontakt", json=body, headers=_headers())
    assert r.status_code == 422
    r = await client.post("/api/kontakt", json={**body, "website": 5})
    assert r.status_code == 200


def test_zu_langes_secret_passt_nie():
    assert verify_secret("a" * 100, "egal") is False


# --- CSV-Export ---


@pytest.mark.parametrize("wert", ["=1+1", "+1", "-1", "@x", " =1", "\t=1"])
def test_csv_text_bleibt_text(wert: str):
    assert _csv_text(wert) == f"'{wert}"


def test_csv_text_unveraendert():
    assert _csv_text("Gutes Spiel") == "Gutes Spiel"
    assert _csv_text(None) == ""


# --- Mailversand im Hintergrund ---


@requires_db
@pytest.mark.parametrize(
    ("pfad", "sender"),
    [
        ("/api/auth/magic-link", "send_magic_link_email"),
        ("/api/auth/password-reset/request", "send_password_reset_email"),
    ],
)
async def test_mailversand_haelt_keine_db_verbindung(
    client: AsyncClient, monkeypatch, pfad: str, sender: str
):
    email = f"mail-{uuid.uuid4().hex[:16]}@example.com"
    await client.post(
        "/api/auth/register",
        json={"email": email, "password": "supersecret123"},
        headers=_headers(),
    )
    monkeypatch.setattr(get_settings(), "smtp_host", "smtp.example.com")
    belegt: list[int] = []

    async def _senden(_to: str, _url: str) -> None:
        belegt.append(engine.pool.checkedout())

    monkeypatch.setattr(auth_routes, sender, _senden)
    r = await client.post(pfad, json={"email": email}, headers=_headers())
    assert r.status_code == 200
    assert belegt == [0]


async def test_mailversand_nicht_konfiguriert_503(client: AsyncClient, monkeypatch):
    monkeypatch.setattr(get_settings(), "smtp_host", "")
    for pfad in ("magic-link", "password-reset/request"):
        r = await client.post(
            f"/api/auth/{pfad}",
            json={"email": "unbekannt@example.com"},
            headers=_headers(),
        )
        assert r.status_code == 503
