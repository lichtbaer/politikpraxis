import json
from typing import Any
from uuid import UUID

from pydantic import BaseModel, Field, field_validator

# Entspricht dem Puffer im Frontend (MAX_BUFFER_SIZE in services/analytics.ts)
MAX_EVENTS_PER_BATCH = 1000
MAX_PAYLOAD_BYTES = 2048


class AnalyticsEventRequest(BaseModel):
    event_type: str = Field(min_length=1, max_length=100)
    payload: dict[str, Any] = {}
    game_month: int = Field(ge=0, le=48)
    save_id: UUID | None = None

    @field_validator("payload")
    @classmethod
    def check_payload_size(cls, v: dict[str, Any]) -> dict[str, Any]:
        if len(json.dumps(v, separators=(",", ":")).encode()) > MAX_PAYLOAD_BYTES:
            raise ValueError(f"payload darf maximal {MAX_PAYLOAD_BYTES} Byte groß sein")
        return v


class AnalyticsBatchRequest(BaseModel):
    events: list[AnalyticsEventRequest] = Field(max_length=MAX_EVENTS_PER_BATCH)


class AnalyticsSummaryResponse(BaseModel):
    total_games: int
    avg_approval: float
