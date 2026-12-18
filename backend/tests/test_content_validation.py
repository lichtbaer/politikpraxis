"""Kreuzvalidierung der YAML-Spieldaten (scripts/validate_content.py).

Läuft rein dateibasiert — keine DB nötig, daher kein _db_available-Skip.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

import validate_content  # noqa: E402


def test_event_ids_eindeutig():
    events = validate_content.load_events()
    assert validate_content.validate_event_ids_unique(events) == []


def test_charmood_referenzen_existieren():
    events = validate_content.load_events()
    char_ids = validate_content.load_char_ids()
    assert validate_content.validate_char_references(events, char_ids) == []


def test_event_referenzen_existieren():
    events = validate_content.load_events()
    char_ids = validate_content.load_char_ids()
    assert validate_content.validate_event_references(events, char_ids) == []


def test_gesetz_referenzen_existieren():
    events = validate_content.load_events()
    assert validate_content.validate_law_references(events) == []


def test_choice_struktur_vollstaendig():
    events = validate_content.load_events()
    assert validate_content.validate_choice_structure(events) == []


def test_bundesrat_konsistent():
    assert validate_content.validate_bundesrat() == []


def test_szenarien_konsistent():
    assert validate_content.validate_scenarios() == []


def test_urteil_perspektiven_datei_gueltig():
    assert validate_content.validate_urteil_perspektiven() == []


def test_urteil_perspektiven_regeln():
    from app.services.urteil_perspektiven import validate_perspektiven

    p = {"stimme": "oekonomie", "haltung": "positiv", "text": "a"}
    k = {"stimme": "arbeitgeber", "haltung": "kritisch", "text": "b"}
    g = {"stimme": "umwelt", "haltung": "gemischt", "text": "c"}
    ok = {"x": {"de": [p, k, g], "en": [p, k, g]}}
    assert validate_perspektiven(ok) == []
    # ohne kritische Stimme
    nur_pos = {
        "x": {"de": [p, dict(g, haltung="positiv"), dict(k, haltung="gemischt")]}
    }
    fehler = validate_perspektiven(nur_pos)
    assert any("kritische" in f for f in fehler)
    assert any("fehlen" in f for f in fehler)  # en fehlt
    # en anders aufgebaut als de
    vertauscht = {"x": {"de": [p, k, g], "en": [k, p, g]}}
    assert any("dieselbe Folge" in f for f in validate_perspektiven(vertauscht))
    # unbekannte Stimme / Haltung, zu lang, zu wenige
    kaputt = {
        "x": {
            "de": [dict(p, stimme="partei"), dict(k, haltung="super")],
            "en": [p, k, dict(g, text="x" * 400)],
        }
    }
    msgs = " ".join(validate_perspektiven(kaputt))
    assert "unbekannte stimme" in msgs
    assert "unbekannte haltung" in msgs
    assert "zu lang" in msgs
    assert "2 Stimmen" in msgs


def test_urteil_perspektiven_eintraege_fuer_locale():
    from app.services.urteil_perspektiven import eintraege_fuer_locale

    p = {"stimme": "oekonomie", "haltung": "positiv", "text": " a "}
    k = {"stimme": "arbeitgeber", "haltung": "kritisch", "text": "b"}
    g = {"stimme": "umwelt", "haltung": "gemischt", "text": "c"}
    assert eintraege_fuer_locale({"de": [p, k, g]}, "de") == [
        {"stimme": "oekonomie", "haltung": "positiv", "text": "a"},
        k,
        g,
    ]
    assert eintraege_fuer_locale({"de": [p, k, g]}, "en") is None
    assert eintraege_fuer_locale({"de": [p]}, "de") is None
    assert eintraege_fuer_locale("kaputt", "de") is None
