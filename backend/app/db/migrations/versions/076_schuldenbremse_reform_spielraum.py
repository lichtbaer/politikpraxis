"""#528: Reform der Schuldenbremse schafft Kreditspielraum statt Steuereinnahmen.

Bisher wirkte ``schuldenbremse_reform`` mit ``einnahmeeffekt = 20``: Die Engine
verbuchte das als dauerhafte Mehreinnahme von 20 Mrd. pro Jahr. Eine Lockerung der
Schuldenbremse bringt aber keine Einnahmen, sie erlaubt mehr Kredite. Die Engine
erhöht jetzt bei Beschluss den Schuldenbremsen-Spielraum um 20 Mrd.
(``SCHULDENBREMSE_SPIELRAUM_DURCH_GESETZ`` im Frontend, skaliert mit Kompromiss und
Vermittlungsausschuss). Der Einnahmeeffekt entfällt.

Die Beschreibung nennt außerdem die neue Hürde: Als Grundgesetzänderung braucht die
Reform 2/3 in Bundestag und Bundesrat und damit einen Kompromiss mit der Opposition.

Revision ID: 076_schuldenbremse_reform_spielraum
Revises: 075_urteil_perspektiven
"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "076_schuldenbremse_reform_spielraum"
down_revision: Union[str, Sequence[str], None] = "075_urteil_perspektiven"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

GESETZ_ID = "schuldenbremse_reform"

DESC_NEU = {
    "de": (
        "Flexibilisierung der Schuldenbremse: +20 Mrd. Kreditspielraum. "
        "Grundgesetzänderung, braucht 2/3 in Bundestag und Bundesrat und damit einen "
        "Kompromiss mit der Opposition. Löst Lehmann-Ultimatum aus."
    ),
    "en": (
        "Flexibilisation of the debt brake: +20 bn borrowing room. Constitutional "
        "amendment, needs 2/3 in Bundestag and Bundesrat and therefore a compromise "
        "with the opposition. Triggers Lehmann ultimatum."
    ),
}

DESC_ALT = {
    "de": "Flexibilisierung der Schuldenbremse. Löst Lehmann-Ultimatum aus. Spielraum-Effekt +20 Mrd.",
    "en": "Flexibilisation of the debt brake. Triggers Lehmann ultimatum. Fiscal space effect +20 bn.",
}


def _set(einnahmeeffekt: float, desc: dict[str, str]) -> None:
    conn = op.get_bind()
    conn.execute(
        sa.text("UPDATE gesetze SET einnahmeeffekt = :e WHERE id = :id"),
        {"e": einnahmeeffekt, "id": GESETZ_ID},
    )
    for locale, text in desc.items():
        conn.execute(
            sa.text(
                'UPDATE gesetze_i18n SET "desc" = :d WHERE gesetz_id = :id AND locale = :l'
            ),
            {"d": text, "id": GESETZ_ID, "l": locale},
        )


def upgrade() -> None:
    _set(0.0, DESC_NEU)


def downgrade() -> None:
    _set(20.0, DESC_ALT)
