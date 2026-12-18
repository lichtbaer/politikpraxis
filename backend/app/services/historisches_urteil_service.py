"""
SMA-507: Historisches Urteil + Kanzler-Archetyp (serverseitig, Stufe 4).

Mehrperspektiven-Urteil („Wirkung statt Gesinnung“): Die maßgebliche Berechnung des
Urteils (Wirksamkeit, Solidität, Legitimation, Kohärenz — je 0–25) liegt im Frontend
(``frontend/src/core/urteil.ts``); das Frontend ist führend für die Siegwertung und legt
das Ergebnis in ``gameState.spielziel`` ab (``urteilPunkte``, ``urteilTeilpunkte``).
Dieser Service dient nur Anzeige/Statistik (``/agenda-eval``, ``/spielende``) und
übernimmt deshalb die Frontend-Werte. Für Spielstände ohne ``spielziel`` (alte bzw.
nicht regulär beendete Spiele) gibt es eine dokumentierte Vereinfachung: ohne
beschlossenes Gesetz ``URTEIL_OHNE_GESETZE`` (13), sonst neutral ``URTEIL_FALLBACK`` (50).

Der Content-Wert ``langzeit_score`` und die Texte ``langzeitwirkung_*`` sind deprecated
und fließen nicht mehr ein; die Felder ``langzeitwirkungenPositiv/Negativ`` bleiben aus
Abwärtskompatibilität im Ergebnis, sind aber immer leer.
Note mit denselben Schwellen wie Legislatur-Bilanz (80/60/40/20).
"""

from __future__ import annotations

from typing import Any

# Wie frontend/src/core/systems/wahlkampf.ts noteFromPunkte
_NOTE_THRESHOLDS = (
    (80, "A"),
    (60, "B"),
    (40, "C"),
    (20, "D"),
)


def _num(raw: Any, fallback: float = 0.0) -> float:
    if isinstance(raw, bool):
        return float(fallback)
    if isinstance(raw, (int, float)):
        return float(raw)
    try:
        return float(raw)
    except (TypeError, ValueError):
        return fallback


def _bool(raw: Any) -> bool:
    return raw is True


def _beschlossene_gesetz_ids(gs: dict[str, Any]) -> list[str]:
    out: list[str] = []
    for g in gs.get("gesetze") or []:
        if not isinstance(g, dict):
            continue
        if g.get("status") != "beschlossen":
            continue
        gid = g.get("id")
        if isinstance(gid, str) and gid:
            out.append(gid)
    return out


# Wie frontend/src/core/urteil.ts URTEIL_OHNE_GESETZE
URTEIL_OHNE_GESETZE = 13
# Vereinfachung für Spielstände ohne vom Frontend berechnetes Urteil
URTEIL_FALLBACK = 50
_TEILPUNKTE_KEYS = ("wirksamkeit", "soliditaet", "legitimation", "kohaerenz")


def _frontend_urteil(gs: dict[str, Any]) -> tuple[int, dict[str, float] | None] | None:
    """Vom Frontend berechnetes Urteil aus gameState.spielziel (falls vorhanden)."""
    sz = gs.get("spielziel")
    if not isinstance(sz, dict):
        return None
    raw = sz.get("urteilPunkte")
    if isinstance(raw, bool) or not isinstance(raw, (int, float)):
        return None
    punkte = int(max(0, min(100, round(float(raw)))))
    tp_raw = sz.get("urteilTeilpunkte")
    teilpunkte: dict[str, float] | None = None
    if isinstance(tp_raw, dict):
        teilpunkte = {
            k: float(max(0.0, min(25.0, _num(tp_raw.get(k))))) for k in _TEILPUNKTE_KEYS
        }
    return punkte, teilpunkte


def _milieu_spread(gs: dict[str, Any]) -> float:
    """Spread max−min Milieu-Zustimmung (History-Ø bevorzugt, sonst Snapshot)."""
    mh = gs.get("milieuHistory")
    avgs: list[float] = []
    if isinstance(mh, dict) and mh:
        for _mid, cur in mh.items():
            if isinstance(cur, dict):
                months = int(_num(cur.get("months")))
                if months > 0:
                    avgs.append(_num(cur.get("sum")) / months)
    if len(avgs) >= 2:
        return max(avgs) - min(avgs)
    z = gs.get("milieuZustimmung")
    if isinstance(z, dict):
        vals = [_num(v) for v in z.values() if isinstance(v, (int, float))]
        if len(vals) >= 2:
            return max(vals) - min(vals)
    return 0.0


def _note_from_punkte(punkte: int) -> str:
    for thresh, note in _NOTE_THRESHOLDS:
        if punkte >= thresh:
            return note
    return "F"


def berechne_historisches_urteil(
    game_state: dict[str, Any],
    gesetze_content: list[dict[str, Any]],
) -> dict[str, Any]:
    """
    Liefert Auswertungs-Dict (ohne GameState zu mutieren).

    Punkte = vom Frontend berechnetes Urteil (``spielziel.urteilPunkte``), sonst
    Vereinfachung (13 ohne Gesetze / 50 neutral). ``gesetze_content`` wird nicht mehr
    ausgewertet (früher: Summe ``langzeit_score``) und bleibt nur für die Signatur.
    """
    del gesetze_content  # deprecated: langzeit_score fließt nicht mehr ein
    ids = _beschlossene_gesetz_ids(game_state)
    fe = _frontend_urteil(game_state)
    if fe is not None:
        punkte, teilpunkte = fe
        quelle = "frontend"
    else:
        punkte = URTEIL_OHNE_GESETZE if not ids else URTEIL_FALLBACK
        teilpunkte = None
        quelle = "fallback"

    detail: dict[str, Any] = {
        "quelle": quelle,
        "beschlosseneGesetze": len(ids),
        "milieuSpread": round(_milieu_spread(game_state), 2),
    }
    if teilpunkte is not None:
        detail["teilpunkte"] = teilpunkte

    return {
        "historischesUrteilPunkte": punkte,
        "historischesUrteilNote": _note_from_punkte(punkte),
        "historischesUrteilRohscore": punkte,
        "historischesUrteilDetail": detail,
        # Deprecated: früher generische Langzeit-Texte, jetzt immer leer
        "langzeitwirkungenPositiv": [],
        "langzeitwirkungenNegativ": [],
    }


def _bilanz_qualitativ(gs: dict[str, Any], key: str) -> str | None:
    b = gs.get("legislaturBilanz")
    if not isinstance(b, dict):
        return None
    v = b.get(key)
    return v if isinstance(v, str) else None


def ermittle_kanzler_archetyp(
    game_state: dict[str, Any],
    urteil_note: str,
) -> str | None:
    """
    Kanzler-Label nur für Komplexität ≥ 4. Priorisierte Heuristik aus Note + Spielverlauf.
    """
    complexity = int(_num(game_state.get("complexity"), 1))
    if complexity < 4:
        return None

    stab = _bilanz_qualitativ(game_state, "stabilitaet") or "stabil"
    reform = _bilanz_qualitativ(game_state, "reformTiefe") or "mittel"
    medien = _bilanz_qualitativ(game_state, "medienbilanz") or "gemischt"

    gesetze_n = sum(
        1
        for g in (game_state.get("gesetze") or [])
        if isinstance(g, dict) and g.get("status") == "beschlossen"
    )
    spread = _milieu_spread(game_state)
    bruch = game_state.get("koalitionsbruchSeitMonat") is not None
    skandale = int(_num(game_state.get("skandaleGesamt")))

    if urteil_note == "F":
        return "Gescheitert"
    if bruch or stab == "krise":
        return "Krisenkanzler/in"
    if spread >= 40:
        return "Polarisierer/in"
    if medien == "schlecht" and (
        _bool(game_state.get("extremismusWarnung")) or skandale >= 3
    ):
        return "Populist/in"
    if urteil_note in ("A", "B") and reform == "tief":
        return "Reformkanzler/in"
    if urteil_note in ("A", "B") and gesetze_n >= 7:
        return "Gestaltungskanzler/in"
    if urteil_note in ("A", "B", "C") and stab == "stabil" and spread < 25:
        return "Stabilitätskanzler/in"
    if urteil_note in ("C", "D") and gesetze_n <= 5:
        return "Verwalter/in"
    if urteil_note in ("A", "B"):
        return "Gestaltungskanzler/in"
    if urteil_note == "C":
        return "Stabilitätskanzler/in"
    return "Verwalter/in"


def apply_historisches_urteil_zu_bilanz(
    game_state: dict[str, Any],
    gesetze_content: list[dict[str, Any]],
) -> dict[str, Any]:
    """Mutiert game_state['legislaturBilanz'] um historisches Urteil + Archetyp."""
    gs = game_state
    raw_bilanz = gs.get("legislaturBilanz")
    bilanz: dict[str, Any] = (
        {}
        if raw_bilanz is None or not isinstance(raw_bilanz, dict)
        else dict(raw_bilanz)
    )

    urteil = berechne_historisches_urteil(gs, gesetze_content)
    archetyp = ermittle_kanzler_archetyp(gs, urteil["historischesUrteilNote"])

    bilanz["historischesUrteilPunkte"] = urteil["historischesUrteilPunkte"]
    bilanz["historischesUrteilNote"] = urteil["historischesUrteilNote"]
    bilanz["historischesUrteilRohscore"] = urteil["historischesUrteilRohscore"]
    bilanz["historischesUrteilDetail"] = urteil["historischesUrteilDetail"]
    bilanz["langzeitwirkungenPositiv"] = urteil["langzeitwirkungenPositiv"]
    bilanz["langzeitwirkungenNegativ"] = urteil["langzeitwirkungenNegativ"]
    bilanz["kanzlerArchetypLabel"] = archetyp

    gs["legislaturBilanz"] = bilanz
    return gs
