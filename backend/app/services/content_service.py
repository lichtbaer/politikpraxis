import os
import re
from functools import lru_cache
from pathlib import Path
from typing import TYPE_CHECKING, Any

import yaml

from app.config import get_settings

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

settings = get_settings()


def _load_yaml(filepath: str) -> Any:
    with open(filepath, encoding="utf-8") as f:
        return yaml.safe_load(f)


def _content_path(*parts: str) -> str:
    return os.path.join(settings.content_dir, *parts)


@lru_cache
def load_characters() -> list[dict]:
    return _load_yaml(_content_path("characters", "default.yaml"))


def load_bundesrat_mps() -> list[dict]:
    path = _content_path("characters", "bundesrat_mps.yaml")
    if os.path.exists(path):
        return _load_yaml(path)
    return []


@lru_cache
def load_events() -> list[dict]:
    return _load_yaml(_content_path("events", "random.yaml"))


def load_char_events() -> dict[str, dict]:
    path = _content_path("events", "char_ultimatums.yaml")
    if os.path.exists(path):
        data = _load_yaml(path)
        return {ev["id"]: ev for ev in data} if data else {}
    return {}


_SAFE_SCENARIO_ID = re.compile(r"^[a-zA-Z0-9_-]{1,64}$")


def load_scenario(scenario_id: str = "standard") -> dict:
    # Validate scenario_id to prevent path traversal
    if not _SAFE_SCENARIO_ID.match(scenario_id):
        scenario_id = "standard"
    path = _content_path("scenarios", f"{scenario_id}.yaml")
    # Ensure resolved path stays within content_dir (defense-in-depth)
    base = Path(settings.content_dir).resolve()
    resolved = Path(path).resolve()
    if not resolved.is_relative_to(base) or not os.path.exists(path):
        path = _content_path("scenarios", "standard.yaml")
    return _load_yaml(path)


def load_all_scenarios() -> list[dict]:
    scenario_dir = Path(_content_path("scenarios"))
    scenarios = []
    if scenario_dir.exists():
        for f in scenario_dir.glob("*.yaml"):
            scenarios.append(_load_yaml(str(f)))
    return scenarios


def _gesetz_row_to_bundle_law(d: dict[str, Any]) -> dict[str, Any]:
    """YAML-kompatibles Gesetz-Dict aus fetch_gesetze-Zeile (für Legacy-/bundle)."""
    ja = int(d["bt_stimmen_ja"])
    out: dict[str, Any] = {
        "id": d["id"],
        "titel": d["titel"],
        "kurz": d["kurz"],
        "desc": d["desc"],
        "tags": d["tags"],
        "status": "entwurf",
        "ja": ja,
        "nein": 100 - ja,
        "effekte": d["effekte"],
        "lag": d["effekt_lag"],
    }
    if d.get("locked_until_event"):
        out["locked_until_event"] = d["locked_until_event"]
    if "langzeit_score" in d:
        out["langzeit_score"] = int(d["langzeit_score"] or 0)
    if d.get("langzeitwirkung_positiv"):
        out["langzeitwirkung_positiv"] = d["langzeitwirkung_positiv"]
    if d.get("langzeitwirkung_negativ"):
        out["langzeitwirkung_negativ"] = d["langzeitwirkung_negativ"]
    if d.get("urteil_perspektiven"):
        out["urteil_perspektiven"] = d["urteil_perspektiven"]
    if d.get("pflichtausgaben_delta"):
        out["pflichtausgaben_delta"] = float(d["pflichtausgaben_delta"])
    return out


async def get_content_bundle_from_db(
    db: "AsyncSession", locale: str, scenario_id: str = "standard"
) -> dict[str, Any]:
    """Content-Bundle mit Gesetzen ausschließlich aus der DB (Single Source of Truth)."""
    from app.services.content_db_service import (
        fetch_agenda_ziele,
        fetch_gesetze,
        fetch_koalitions_ziele,
    )

    scenario = load_scenario(scenario_id)
    laws_raw = await fetch_gesetze(db, locale)
    agenda_ziele = await fetch_agenda_ziele(db, locale)
    koalitions_ziele = await fetch_koalitions_ziele(db, locale)
    return {
        "characters": load_characters(),
        "events": load_events(),
        "charEvents": load_char_events(),
        "laws": [_gesetz_row_to_bundle_law(x) for x in laws_raw],
        "agendaZiele": agenda_ziele,
        "koalitionsZiele": koalitions_ziele,
        "bundesrat": load_bundesrat_mps(),
        "scenario": scenario,
        "scenarios": load_all_scenarios(),
    }


def get_content_bundle(scenario_id: str = "standard") -> dict:
    """Synchrones Bundle ohne DB — nur für Tests/CLI; Gesetze sind leer."""
    scenario = load_scenario(scenario_id)
    return {
        "characters": load_characters(),
        "events": load_events(),
        "charEvents": load_char_events(),
        "laws": [],
        "bundesrat": load_bundesrat_mps(),
        "scenario": scenario,
        "scenarios": load_all_scenarios(),
    }
