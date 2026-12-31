from datetime import UTC, datetime, timedelta
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import case, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.analytics import AnalyticsEvent
from app.models.save import GameSave

MAX_EVENTS_PER_DAY = 5000


async def record_events(
    db: AsyncSession,
    user_id: UUID,
    events: list[dict],
) -> int:
    recent = await db.scalar(
        select(func.count())
        .select_from(AnalyticsEvent)
        .where(
            AnalyticsEvent.user_id == user_id,
            AnalyticsEvent.created_at > datetime.now(UTC) - timedelta(days=1),
        )
    )
    if (recent or 0) + len(events) > MAX_EVENTS_PER_DAY:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Tageslimit für Analytics-Events erreicht",
        )

    # Nur eigene Spielstände verknüpfen; Slots gibt es höchstens drei.
    own_saves = set(
        await db.scalars(select(GameSave.id).where(GameSave.user_id == user_id))
    )
    for ev in events:
        save_id = ev.get("save_id")
        db.add(
            AnalyticsEvent(
                user_id=user_id,
                save_id=save_id if save_id in own_saves else None,
                event_type=ev["event_type"],
                payload=ev.get("payload", {}),
                game_month=ev.get("game_month", 0),
            )
        )
    await db.flush()
    return len(events)


async def get_summary(db: AsyncSession) -> dict:
    total_result = await db.execute(
        select(func.count()).select_from(
            select(AnalyticsEvent.save_id)
            .where(AnalyticsEvent.event_type == "game_end")
            .distinct()
            .subquery()
        )
    )
    total_games = total_result.scalar() or 0

    # CASE statt WHERE: Postgres darf Bedingungen umsortieren und würde sonst auch
    # nicht-numerische Werte umwandeln.
    approval = case(
        (
            func.jsonb_typeof(AnalyticsEvent.payload["approval"]) == "number",
            AnalyticsEvent.payload["approval"].as_float(),
        ),
        else_=None,
    )
    avg_result = await db.execute(
        select(func.avg(approval)).where(
            AnalyticsEvent.event_type == "game_end", approval.between(0, 100)
        )
    )
    avg_approval = avg_result.scalar() or 0

    return {
        "total_games": total_games,
        "avg_approval": round(float(avg_approval), 1),
    }
