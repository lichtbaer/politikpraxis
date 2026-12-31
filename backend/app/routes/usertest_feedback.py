"""User-Test-Feedback: internes Sammelsystem ohne externe Services."""

from __future__ import annotations

import csv
import io
import logging

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    HTTPException,
    Query,
    Request,
    status,
)
from fastapi.responses import StreamingResponse
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.database import get_db
from app.dependencies import client_ip, get_optional_user
from app.models.user import User
from app.models.usertest_feedback import UserTestFeedback
from app.schemas.usertest_feedback import (
    UserTestFeedbackCreate,
    UserTestFeedbackResponse,
)
from app.services.email_service import send_feedback_notification_email
from app.services.rate_limit import check_and_record

logger = logging.getLogger(__name__)
router = APIRouter()
# Admin-Endpunkte hängen am Admin-Router (app.routes.admin), der Basic-Auth,
# das DB-gestützte Admin-Rate-Limit und das Audit-Log als Dependencies mitbringt.
# Vorher hingen sie mit nur `verify_admin` am öffentlichen Router und umgingen
# damit Brute-Force-Bremse und Audit-Log.
admin_router = APIRouter()


@router.post(
    "/usertest-feedback",
    response_model=UserTestFeedbackResponse,
    status_code=status.HTTP_201_CREATED,
)
async def submit_feedback(
    req: UserTestFeedbackCreate,
    request: Request,
    background_tasks: BackgroundTasks,
    user: User | None = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
) -> UserTestFeedbackResponse:
    ip = client_ip(request)
    if not check_and_record(ip, max_requests=5, window_seconds=3600):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Zu viele Anfragen. Bitte später erneut versuchen.",
        )

    entry = UserTestFeedback(
        session_id=req.session_id,
        user_id=user.id if user else None,
        game_stat_id=req.game_stat_id,
        kontext=req.kontext,
        bewertung_gesamt=req.bewertung_gesamt,
        verstaendlichkeit=req.verstaendlichkeit,
        fehler_gemeldet=req.fehler_gemeldet,
        fehler_beschreibung=req.fehler_beschreibung or None,
        positives=req.positives or None,
        verbesserungen=req.verbesserungen or None,
        sonstiges=req.sonstiges or None,
    )
    db.add(entry)
    await db.flush()
    await db.refresh(entry)
    # Verbindung vor dem Mailversand im Hintergrund freigeben
    await db.commit()

    background_tasks.add_task(
        send_feedback_notification_email,
        {
            "id": str(entry.id),
            "kontext": entry.kontext,
            "bewertung_gesamt": entry.bewertung_gesamt,
            "verstaendlichkeit": entry.verstaendlichkeit,
            "fehler_gemeldet": entry.fehler_gemeldet,
            "fehler_beschreibung": entry.fehler_beschreibung,
            "positives": entry.positives,
            "verbesserungen": entry.verbesserungen,
            "sonstiges": entry.sonstiges,
            "created_at": entry.created_at.isoformat(),
        },
    )

    return UserTestFeedbackResponse(
        id=str(entry.id),
        created_at=entry.created_at.isoformat(),
    )


def _csv_text(value: str | None) -> str:
    """Freitext für Tabellenprogramme: nie als Formel interpretieren lassen."""
    if value and value.lstrip(" ").startswith(("=", "+", "-", "@", "\t", "\r", "\n")):
        return f"'{value}"
    return value or ""


# --- Admin-geschützte Endpoints ---


@admin_router.get("/usertest-feedback")
async def list_feedback(
    kontext: str | None = Query(None),
    limit: int = Query(50, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: AsyncSession = Depends(get_db),
) -> dict:
    q = select(UserTestFeedback).order_by(UserTestFeedback.created_at.desc())
    if kontext:
        q = q.where(UserTestFeedback.kontext == kontext)
    q = q.limit(limit).offset(offset)
    result = await db.execute(q)
    rows = result.scalars().all()

    count_q = select(func.count()).select_from(UserTestFeedback)
    if kontext:
        count_q = count_q.where(UserTestFeedback.kontext == kontext)
    total_result = await db.execute(count_q)
    total = total_result.scalar_one()

    return {
        "total": total,
        "items": [
            {
                "id": str(r.id),
                "kontext": r.kontext,
                "bewertung_gesamt": r.bewertung_gesamt,
                "verstaendlichkeit": r.verstaendlichkeit,
                "fehler_gemeldet": r.fehler_gemeldet,
                "fehler_beschreibung": r.fehler_beschreibung,
                "positives": r.positives,
                "verbesserungen": r.verbesserungen,
                "sonstiges": r.sonstiges,
                "game_stat_id": str(r.game_stat_id) if r.game_stat_id else None,
                "created_at": r.created_at.isoformat(),
            }
            for r in rows
        ],
    }


@admin_router.get("/usertest-feedback/export")
async def export_feedback_csv(db: AsyncSession = Depends(get_db)) -> StreamingResponse:
    result = await db.execute(
        select(UserTestFeedback).order_by(UserTestFeedback.created_at.desc())
    )
    rows = result.scalars().all()

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(
        [
            "id",
            "kontext",
            "bewertung_gesamt",
            "verstaendlichkeit",
            "fehler_gemeldet",
            "fehler_beschreibung",
            "positives",
            "verbesserungen",
            "sonstiges",
            "game_stat_id",
            "created_at",
        ]
    )
    for r in rows:
        writer.writerow(
            [
                str(r.id),
                r.kontext,
                r.bewertung_gesamt,
                r.verstaendlichkeit,
                r.fehler_gemeldet,
                _csv_text(r.fehler_beschreibung),
                _csv_text(r.positives),
                _csv_text(r.verbesserungen),
                _csv_text(r.sonstiges),
                str(r.game_stat_id) if r.game_stat_id else "",
                r.created_at.isoformat(),
            ]
        )

    output.seek(0)
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=usertest_feedback.csv"},
    )
