"""Mehrperspektiven-Urteil (Teil A): Perspektiven-Daten laden und prüfen.

Format der Datendatei ``app/db/migrations/data/urteil_perspektiven.json``
(Schlüssel = Gesetz-ID)::

    {
      "mindestlohn": {
        "de": [{"stimme": "arbeitnehmer", "haltung": "positiv", "text": "…"}, …],
        "en": [… gleiche Reihenfolge, gleiche stimme/haltung, englischer Text …]
      }
    }

Regeln (siehe Spezifikation): 3–4 Stimmen je Gesetz und Sprache, mindestens eine
positive UND eine kritische Haltung, ``de``/``en`` mit identischer Folge von
stimme/haltung, Texte nicht leer und knapp. Die Perspektiven sind reine Anzeige und
fließen nicht in die Punktwertung ein.

Genutzt von Migration 075 (Einspielen) und ``scripts/validate_content.py`` (CI-Prüfung).
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any, Final

DATA_PATH: Final = (
    Path(__file__).resolve().parents[1]
    / "db"
    / "migrations"
    / "data"
    / "urteil_perspektiven.json"
)

STIMMEN: Final = (
    "oekonomie",
    "arbeitnehmer",
    "arbeitgeber",
    "umwelt",
    "buergerrechte",
    "sicherheit",
    "kommunen",
    "recht",
    "landwirtschaft",
    "wissenschaft",
    "gesundheit",
)
HALTUNGEN: Final = ("positiv", "gemischt", "kritisch")
LOCALES: Final = ("de", "en")

MIN_STIMMEN: Final = 3
MAX_STIMMEN: Final = 4
# Richtwert der Spezifikation ~220 Zeichen; harte Grenze mit etwas Luft
MAX_TEXT_LEN: Final = 260


def load_perspektiven(path: Path = DATA_PATH) -> dict[str, Any]:
    """Lädt die Perspektiven-Datei (leeres Dict, wenn sie fehlt)."""
    if not path.exists():
        return {}
    with open(path, encoding="utf-8") as f:
        data = json.load(f)
    if not isinstance(data, dict):
        raise ValueError(
            f"{path}: Top-Level muss ein Objekt (Gesetz-ID → Einträge) sein"
        )
    return data


def _validate_liste(gid: str, loc: str, liste: Any) -> list[str]:
    errors: list[str] = []
    if not isinstance(liste, list):
        return [f"{gid}/{loc}: Liste erwartet"]
    if not MIN_STIMMEN <= len(liste) <= MAX_STIMMEN:
        errors.append(
            f"{gid}/{loc}: {len(liste)} Stimmen (erlaubt {MIN_STIMMEN}–{MAX_STIMMEN})"
        )
    stimmen_gesehen: set[str] = set()
    for i, p in enumerate(liste):
        if not isinstance(p, dict):
            errors.append(f"{gid}/{loc}[{i}]: Objekt erwartet")
            continue
        stimme, haltung, text = p.get("stimme"), p.get("haltung"), p.get("text")
        if stimme not in STIMMEN:
            errors.append(f"{gid}/{loc}[{i}]: unbekannte stimme {stimme!r}")
        elif stimme in stimmen_gesehen:
            errors.append(f"{gid}/{loc}[{i}]: stimme {stimme!r} doppelt")
        else:
            stimmen_gesehen.add(stimme)
        if haltung not in HALTUNGEN:
            errors.append(f"{gid}/{loc}[{i}]: unbekannte haltung {haltung!r}")
        if not isinstance(text, str) or not text.strip():
            errors.append(f"{gid}/{loc}[{i}]: text fehlt")
        elif len(text) > MAX_TEXT_LEN:
            errors.append(
                f"{gid}/{loc}[{i}]: text zu lang ({len(text)} > {MAX_TEXT_LEN} Zeichen)"
            )
        extra = set(p) - {"stimme", "haltung", "text"}
        if extra:
            errors.append(f"{gid}/{loc}[{i}]: unbekannte Felder {sorted(extra)}")
    haltungen = {p.get("haltung") for p in liste if isinstance(p, dict)}
    if "positiv" not in haltungen or "kritisch" not in haltungen:
        errors.append(
            f"{gid}/{loc}: mindestens eine positive UND eine kritische Stimme nötig"
        )
    return errors


def validate_perspektiven(data: dict[str, Any]) -> list[str]:
    """Strukturprüfung — liefert Fehlermeldungen (leer = gültig)."""
    errors: list[str] = []
    for gid, eintrag in data.items():
        if not isinstance(eintrag, dict):
            errors.append(f"{gid}: Objekt mit 'de'/'en' erwartet")
            continue
        fehlend = [loc for loc in LOCALES if loc not in eintrag]
        if fehlend:
            errors.append(f"{gid}: Sprache(n) fehlen: {fehlend}")
        unbekannt = set(eintrag) - set(LOCALES)
        if unbekannt:
            errors.append(f"{gid}: unbekannte Sprache(n) {sorted(unbekannt)}")
        for loc in LOCALES:
            if loc in eintrag:
                errors.extend(_validate_liste(gid, loc, eintrag[loc]))
        de, en = eintrag.get("de"), eintrag.get("en")
        if isinstance(de, list) and isinstance(en, list):
            sig_de = [
                (p.get("stimme"), p.get("haltung")) for p in de if isinstance(p, dict)
            ]
            sig_en = [
                (p.get("stimme"), p.get("haltung")) for p in en if isinstance(p, dict)
            ]
            if sig_de != sig_en:
                errors.append(
                    f"{gid}: de/en müssen dieselbe Folge von stimme/haltung haben"
                )
    return errors


def eintraege_fuer_locale(eintrag: Any, locale: str) -> list[dict[str, str]] | None:
    """Gültige Liste für eine Locale (nur stimme/haltung/text) oder None."""
    if not isinstance(eintrag, dict):
        return None
    liste = eintrag.get(locale)
    if not isinstance(liste, list) or _validate_liste("_", locale, liste):
        return None
    return [
        {"stimme": p["stimme"], "haltung": p["haltung"], "text": p["text"].strip()}
        for p in liste
    ]
