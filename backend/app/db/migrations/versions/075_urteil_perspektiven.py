"""Mehrperspektiven-Urteil: Perspektiven je Gesetz (sprachabhängig) einspielen.

Neue JSONB-Spalte ``gesetze_i18n.urteil_perspektiven`` (Liste von
``{stimme, haltung, text}``) — sprachabhängig wie titel/kurz/desc, deshalb auf der
i18n-Tabelle und nicht wie die (deprecated) ``langzeitwirkung_*_de``-Spalten auf
``gesetze``. Die Daten kommen aus ``app/db/migrations/data/urteil_perspektiven.json``
(Schlüssel = Gesetz-ID, je ``de``/``en``; Format und Regeln siehe
``app/services/urteil_perspektiven.py``).

Robust gegenüber beliebig vielen Einträgen: unbekannte Gesetz-IDs, fehlende
Locale-Zeilen und ungültige Einträge werden mit Warnung übersprungen. Die
Perspektiven sind reine Anzeige; ``langzeit_score`` bleibt (deprecated) erhalten, wird
aber nicht mehr für das historische Urteil genutzt.

Revision ID: 075_urteil_perspektiven
Revises: 074_agenda_ziele_relativ
"""

from __future__ import annotations

import json
import logging
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

from app.services.urteil_perspektiven import (
    LOCALES,
    eintraege_fuer_locale,
    load_perspektiven,
)

revision: str = "075_urteil_perspektiven"
down_revision: Union[str, Sequence[str], None] = "074_agenda_ziele_relativ"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

log = logging.getLogger("alembic.runtime.migration")


def spiele_perspektiven_ein(conn: sa.engine.Connection) -> int:
    """Schreibt alle gültigen Einträge der Datendatei; liefert Anzahl Zeilen.

    Wiederverwendbar für eine spätere Migration, falls die Datei nach dem Deploy
    dieser Migration ergänzt wird (Update ist idempotent).
    """
    data = load_perspektiven()
    bekannte = {r[0] for r in conn.execute(sa.text("SELECT id FROM gesetze"))}
    geschrieben = 0
    for gid, eintrag in data.items():
        if gid not in bekannte:
            log.warning(
                "urteil_perspektiven: unbekannte Gesetz-ID %r übersprungen", gid
            )
            continue
        for loc in LOCALES:
            liste = eintraege_fuer_locale(eintrag, loc)
            if liste is None:
                log.warning(
                    "urteil_perspektiven: %s/%s fehlt oder ungültig — übersprungen",
                    gid,
                    loc,
                )
                continue
            res = conn.execute(
                sa.text(
                    "UPDATE gesetze_i18n SET urteil_perspektiven = "
                    "CAST(:val AS jsonb) WHERE gesetz_id = :id "
                    "AND locale = CAST(:loc AS content_locale)"
                ),
                {"val": json.dumps(liste, ensure_ascii=False), "id": gid, "loc": loc},
            )
            if res.rowcount == 0:
                log.warning(
                    "urteil_perspektiven: keine i18n-Zeile für %s/%s — übersprungen",
                    gid,
                    loc,
                )
            geschrieben += res.rowcount
    return geschrieben


def upgrade() -> None:
    op.add_column(
        "gesetze_i18n",
        sa.Column(
            "urteil_perspektiven",
            JSONB(),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
    )
    n = spiele_perspektiven_ein(op.get_bind())
    log.info("urteil_perspektiven: %d Zeilen eingespielt", n)


def downgrade() -> None:
    op.drop_column("gesetze_i18n", "urteil_perspektiven")
