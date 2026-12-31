from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator

# Von berechneTitel() in frontend/src/core/auswertung.ts vergebene Titel
TITEL = frozenset(
    {
        "Die Klimakanzlerin / Der Klimakanzler",
        "Die Sparkommissarin / Der Sparkommissar",
        "Die Koalitionsprofi / Der Koalitionsprofi",
        "Die Gesetzgebungsmaschine",
        "Die Vollbeschäftigung / Der Vollbeschäftigte",
        "Medienliebling / Medienliebling",
        "Überlebenskünstler:in",
        "Gesellschaftsreformer:in",
        "Der Pragmatiker / Die Pragmatikerin",
    }
)
MAX_ANZAHL = 100_000


class GameStatCreateRequest(BaseModel):
    session_id: str = Field(..., min_length=8, max_length=128)
    partei: Literal["sdp", "cdp", "gp", "ldp", "lp"]
    complexity: int = Field(..., ge=1, le=4)
    gewonnen: bool
    wahlprognose: float = Field(..., ge=0, le=100)
    monate_gespielt: int = Field(..., ge=1, le=48)
    gesetze_beschlossen: int | None = Field(None, ge=0, le=MAX_ANZAHL)
    gesetze_gescheitert: int | None = Field(None, ge=0, le=MAX_ANZAHL)
    koalitionsbruch: bool = False
    saldo_final: float | None = Field(None, ge=-99_999, le=99_999, allow_inf_nan=False)
    gini_final: float | None = Field(None, ge=0, le=100)
    arbeitslosigkeit_final: float | None = Field(None, ge=0, le=100)
    medienklima_final: int | None = Field(None, ge=0, le=100)
    skandale_gesamt: int | None = Field(None, ge=0, le=MAX_ANZAHL)
    pk_verbraucht: int | None = Field(None, ge=0, le=MAX_ANZAHL)
    top_politikfeld: str | None = Field(None, max_length=64, pattern=r"^[a-z0-9_]*$")
    bewertung_gesamt: str | None = Field(None, max_length=1)
    titel: str | None = Field(None, max_length=128)
    opt_in_community: bool = False

    @field_validator("partei", mode="before")
    @classmethod
    def normalize_partei(cls, v: object) -> object:
        return v.strip().lower() if isinstance(v, str) else v

    @field_validator("titel")
    @classmethod
    def known_titel(cls, v: str | None) -> str | None:
        # Verwerfen statt ablehnen: ein neuer Titel soll keine Statistik kosten
        return v if v in TITEL else None


class GameStatCreateResponse(BaseModel):
    id: str
    recorded: bool = True


class NachParteiRow(BaseModel):
    partei: str
    anzahl: int
    gewinnrate: float
    wahlprognose_avg: float


class PolitikfeldCount(BaseModel):
    feld: str
    anzahl: int


class TitelCount(BaseModel):
    titel: str
    anzahl: int


class CommunityStatsResponse(BaseModel):
    gesamt: int
    gewinnrate: float
    wahlprognose_avg: float
    nach_partei: list[NachParteiRow]
    top_politikfelder: list[PolitikfeldCount]
    titel_verteilung: list[TitelCount]


class MeStatItem(BaseModel):
    id: str
    partei: str
    complexity: int
    gewonnen: bool
    wahlprognose: float
    monate_gespielt: int
    bewertung_gesamt: str | None
    titel: str | None
    created_at: datetime


class HighscoreItem(BaseModel):
    titel: str | None
    partei: str
    wahlprognose: float
    gesetze_beschlossen: int | None
    saldo_final: float | None
    complexity: int
    created_at: datetime


class HighscoresResponse(BaseModel):
    items: list[HighscoreItem]
