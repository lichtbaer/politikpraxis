"""Tests SMA-507 historisches_urteil_service (ohne DB)."""

from app.services.historisches_urteil_service import (
    URTEIL_FALLBACK,
    URTEIL_OHNE_GESETZE,
    berechne_historisches_urteil,
    ermittle_kanzler_archetyp,
)


def _content() -> list[dict]:
    return [
        {
            "id": "g1",
            "langzeit_score": 10,
            "langzeitwirkung_positiv": ["A", "B", "A"],
            "langzeitwirkung_negativ": ["X"],
        },
        {
            "id": "g2",
            "langzeit_score": 5,
            "langzeitwirkung_positiv": ["C"],
            "langzeitwirkung_negativ": ["Y", "X"],
        },
    ]


def test_urteil_kommt_aus_frontend_spielziel():
    gs = {
        "gesetze": [{"id": "g1", "status": "beschlossen"}],
        "spielziel": {
            "urteilPunkte": 72.4,
            "urteilTeilpunkte": {
                "wirksamkeit": 20,
                "soliditaet": 18.5,
                "legitimation": 19,
                "kohaerenz": 15,
            },
        },
    }
    r = berechne_historisches_urteil(gs, _content())
    assert r["historischesUrteilPunkte"] == 72
    assert r["historischesUrteilNote"] == "B"
    assert r["historischesUrteilDetail"]["quelle"] == "frontend"
    assert r["historischesUrteilDetail"]["teilpunkte"]["soliditaet"] == 18.5
    # Deprecated-Felder bleiben, sind aber leer
    assert r["langzeitwirkungenPositiv"] == []
    assert r["langzeitwirkungenNegativ"] == []


def test_langzeit_score_fliesst_nicht_mehr_ein():
    gs = {"gesetze": [{"id": "g1", "status": "beschlossen"}]}
    hoch = berechne_historisches_urteil(gs, [{"id": "g1", "langzeit_score": 10}])
    tief = berechne_historisches_urteil(gs, [{"id": "g1", "langzeit_score": 0}])
    assert hoch["historischesUrteilPunkte"] == tief["historischesUrteilPunkte"]


def test_fallback_ohne_spielziel():
    ohne = berechne_historisches_urteil({"gesetze": []}, [])
    assert ohne["historischesUrteilPunkte"] == URTEIL_OHNE_GESETZE
    assert ohne["historischesUrteilDetail"]["quelle"] == "fallback"
    mit = berechne_historisches_urteil(
        {"gesetze": [{"id": "g1", "status": "beschlossen"}]}, []
    )
    assert mit["historischesUrteilPunkte"] == URTEIL_FALLBACK
    assert mit["historischesUrteilNote"] == "C"


def test_ungueltiges_spielziel_faellt_zurueck():
    gs = {"gesetze": [], "spielziel": {"urteilPunkte": "viel"}}
    r = berechne_historisches_urteil(gs, [])
    assert r["historischesUrteilDetail"]["quelle"] == "fallback"
    gs2 = {"gesetze": [], "spielziel": {"urteilPunkte": 250}}
    assert berechne_historisches_urteil(gs2, [])["historischesUrteilPunkte"] == 100


def test_archetyp_stufe4_nur():
    gs = {
        "complexity": 3,
        "gesetze": [{"id": "g1", "status": "beschlossen"}],
        "legislaturBilanz": {
            "stabilitaet": "stabil",
            "reformTiefe": "tief",
            "medienbilanz": "gut",
        },
    }
    assert ermittle_kanzler_archetyp(gs, "A") is None


def test_archetyp_gescheitert():
    gs = {
        "complexity": 4,
        "gesetze": [],
        "legislaturBilanz": {},
        "milieuZustimmung": {"a": 50, "b": 55},
    }
    assert ermittle_kanzler_archetyp(gs, "F") == "Gescheitert"


def test_archetyp_reformkanzler():
    gs = {
        "complexity": 4,
        "gesetze": [{"id": "g1", "status": "beschlossen"}] * 8,
        "legislaturBilanz": {
            "stabilitaet": "stabil",
            "reformTiefe": "tief",
            "medienbilanz": "gut",
        },
        "milieuZustimmung": {"a": 50, "b": 55},
    }
    assert ermittle_kanzler_archetyp(gs, "A") == "Reformkanzler/in"
