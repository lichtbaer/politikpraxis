"""Gesetzeskosten: ein Vorzeichen für ``kosten_laufend`` und ``kosten_einmalig``.

Die Engine liest beide Felder als Kosten mit positivem Vorzeichen: ``applyGesetzKosten``
erhöht die laufenden Ausgaben um ``kosten_laufend`` und mindert den kumulierten Saldo um
``kosten_einmalig``, ``haushaltsWirkung`` im Urteil und die AgendaCard ebenso. So sind
die ersten Gesetze (Migration 008) angelegt.

Ab Migration 028/029 und in 049/050/052 wurden Kosten dagegen negativ eingetragen
(„Haushaltswirkung“). Die Engine verbuchte diese Programme deshalb als Entlastung:
Ein Gesetz mit ``kosten_laufend = -2`` senkte die Ausgaben um 2 Mrd. pro Jahr, das
Urteil zählte es als solide Finanzierung. Gleichzeitig las nur
``gegenfinanzierungsBedarf`` negativ als Kosten, sodass die alten, positiv
eingetragenen teuren Gesetze nie eine Gegenfinanzierung verlangten.

Diese Migration dreht die Vorzeichen der negativ eingetragenen Gesetze um; das Frontend
liest Kosten jetzt überall positiv. Nicht gedreht werden:

- ``buerokratieabbau`` und ``laenderkompetenz`` (008): negative laufende Kosten sind dort
  gewollte Einsparungen, die einmaligen Kosten sind bereits positiv.
- ``privatisierung_infrastruktur``: ``kosten_einmalig = -15`` bleibt ein einmaliger
  Verkaufserlös, passend zu ``effekte.hh = +0.2``.

Revision ID: 077_gesetzeskosten_vorzeichen
Revises: 076_schuldenbremse_reform_spielraum
"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "077_gesetzeskosten_vorzeichen"
down_revision: Union[str, Sequence[str], None] = "076_schuldenbremse_reform_spielraum"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

# Gesetze, deren Kosten negativ eingetragen waren (Stand Migration 076).
GESETZ_IDS: tuple[str, ...] = (
    "agrar_importtransparenz_gesetz",
    "agrar_oekologie_programm",
    "agrar_premium_ausbau",
    "agrar_tierhaltung_upgrade",
    "arbeit_qualifizierung_bafoeg",
    "arbeit_tarifbindung_staerkung",
    "berufsausbildung_digitalisierung_gesetz",
    "cyber_abwehr_kritische_infrastruktur",
    "digitale_maerkte_wettbewerbsgesetz",
    "effizienzprogramm_bund",
    "energie_agrar_pv_rahmen",
    "epa_gesundheitsdaten_gesetz",
    "familienpolitik_klassisch",
    "finanzaufsicht_krypto_markets_gesetz",
    "forschungsfoerderung_ki",
    "gesundheit_krankenhaus_notlage",
    "gesundheit_praevention_gesetz",
    "gkv_beitragsstabilisierung_gesetz",
    "grenzkontrolle_grenzregion_ausbau",
    "grundeinkommen_modell",
    "hochschulfinanzierung_fl_perspektive",
    "industrie_klimaschutz_contracts",
    "kreislaufwirtschaft_verpackung_2",
    "mietpreisbremse_verschaerfung",
    "migrationsbegrenzung",
    "naturschutz_renaturierung",
    "oepnv_finanzsicherung_bundeslaender",
    "offshore_wind_genehmigungspaket",
    "parlament_auslandseinsaetze_gesetz",
    "pflegepersonal_mindestbesetzung_gesetz",
    "polizei_ausstattung",
    "schengen_grenzmanagement_modernisierung",
    "schulgeld_abschaffung",
    "stromnetz_ausbau_beschleunigung",
    "tierschutzgesetz_reform",
    "verbraucherschutz_digital",
    "verkehr_digital_ausbau",
    "viertagewoche",
    "waermewende_gebaeude_beschleunigung",
    "wagniskapital_fondsfoerderprogramm",
    "wasserstoffkernnetz_industrie",
    "wohnraumfoerderung_bund_programm",
)


def _vorzeichen_drehen() -> None:
    op.get_bind().execute(
        sa.text(
            "UPDATE gesetze SET kosten_laufend = -kosten_laufend, "
            "kosten_einmalig = -kosten_einmalig WHERE id IN :ids"
        ).bindparams(sa.bindparam("ids", expanding=True)),
        {"ids": list(GESETZ_IDS)},
    )


def upgrade() -> None:
    _vorzeichen_drehen()


def downgrade() -> None:
    # Vorzeichenwechsel ist seine eigene Umkehrung.
    _vorzeichen_drehen()
