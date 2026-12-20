/** Feature-Flags abhängig von Komplexitätsstufe (1–4) */
const FEATURES: Record<string, { minLevel: number }> = {
  /** SMA-291: Stufe 1 unsichtbar, Stufe 2+ Tab sichtbar */
  bundesrat_sichtbar: { minLevel: 2 },
  /** SMA-291: Stufe 2 aggregierter Balken, Stufe 3+ 4 Fraktionen mit Lobbying */
  bundesrat_detail: { minLevel: 3 },
  /** SMA-395: Länderliste mit Beziehungsbalken im Bundesrat-Tab */
  bundeslaender_detail: { minLevel: 3 },
  /** SMA-395: Bilaterale Gespräche mit einzelnen Ländern */
  bundeslaender_aktionen: { minLevel: 3 },
  /** Legacy-Aliase für Kompatibilität */
  bundesrat_simple: { minLevel: 2 },
  bundesrat_full: { minLevel: 3 },
  lobbying: { minLevel: 3 },
  tradeoff: { minLevel: 3 },
  br_events: { minLevel: 3 },
  eu_events: { minLevel: 4 },
  /** Folge-Events und Story-Arcs (#267: ab Stufe 2 — vorher endeten Arc-Einstiege auf Stufe 1–3 als Sackgasse) */
  followup_events: { minLevel: 2 },
  media_agenda: { minLevel: 4 },
  konjunktur_cycles: { minLevel: 4 },
  /** SMA-404/SMA-405: Sektoren + Makroindikatoren, BIP-gekoppelte Einnahmen (Dashboard ab Stufe 2) */
  wirtschaftssektoren: { minLevel: 2 },
  /** SMA-405: Indikatoren-Verlauf-Charts im Haushalt (letzte 12 Monate) */
  wirtschaft_indikatoren_charts: { minLevel: 3 },
  /** SMA-405: Letzte Wirtschaftsreaktion je Verband (Verbände-Tab + Sektor-Karten) */
  wirtschaft_verbandsreaktion_hinweis: { minLevel: 4 },
  budget_explicit: { minLevel: 4 },
  milieu_progressiv: { minLevel: 2 },
  char_ultimatums: { minLevel: 2 },
  coalition_stability: { minLevel: 2 },
  /** Schulze + Neumann ab Stufe 3 */
  kabinett_erweiterung: { minLevel: 3 },
  /** + Becker ab Stufe 4 */
  kabinett_voll: { minLevel: 4 },
  /** SMA-261: Kongruenz modifiziert PK-Kosten beim Einbringen */
  kongruenz_effekte: { minLevel: 2 },
  /** Char-Mood bei ideologisch gegensätzlichem Gesetz */
  char_ideologie: { minLevel: 3 },
  /** Vollständige Milieu-Zustimmung (Stufe 1: nur aggregiert) */
  milieus_voll: { minLevel: 2 },
  /** SMA-292: Medien-Screen Stufe 2 — 4 wichtigste Milieus sichtbar */
  milieus_4: { minLevel: 2 },
  /** SMA-292: Medien-Screen Stufe 3 — alle 7 Milieus sichtbar */
  milieus_7: { minLevel: 3 },
  /** SMA-292: Medien-Screen Stufe 4 — Milieu-Drift (Trend-Pfeile) */
  milieu_drift: { minLevel: 4 },
  /** Politikfeld-Druck-System */
  politikfeld_druck: { minLevel: 3 },
  /** Verbands-Lobbying, Trade-offs, Konflikt-Mechanik */
  verbands_lobbying: { minLevel: 3 },
  /** Koalitionspartner als eigenständiger Akteur ab Stufe 2 */
  koalitionspartner: { minLevel: 2 },
  /** #283: Wahl zwischen alternativen Koalitionskonstellationen im Onboarding ab Stufe 3 */
  koalitions_konstellation_wahl: { minLevel: 3 },
  /** Koalitionsvertrag-Score (Kongruenz-Tracking) ab Stufe 4 */
  koalitionsvertrag_score: { minLevel: 4 },
  /** Koalitionsvertrag-Tracker: Schlüsselthemen-Erfüllung sichtbar ab Stufe 2 */
  koalitionsvertrag_tracker: { minLevel: 2 },
  /** Vermittlungsausschuss bei Bundesrat-Blockade ab Stufe 2 */
  vermittlungsausschuss: { minLevel: 2 },
  /** #528: GG-Änderungen brauchen einen Kompromiss mit der Opposition (Art. 79 Abs. 2 GG) */
  verfassungskompromiss: { minLevel: 2 },
  /** Regierungserklärung & Vertrauensfrage ab Stufe 2 */
  regierungserklaerung: { minLevel: 2 },
  vertrauensfrage: { minLevel: 3 },
  /** Ministerial-Initiativen (Minister bringen eigene Gesetze ein) */
  ministerial_initiativen: { minLevel: 3 },
  /** SMA-268: Haushaltsdebatte als jährliches Strukturevent */
  haushaltsdebatte: { minLevel: 2 },
  /** SMA-268: Schuldenbremsen-Check und Lehmann-Reaktionen */
  schuldenbremse: { minLevel: 3 },
  /** SMA-336: Schuldenbremse-Widget mit Spielraum-Balken (Stufe 2+) */
  schuldenbremse_widget: { minLevel: 2 },
  /** SMA-268: Konjunkturindex sichtbar und in Einnahmen */
  konjunkturindex: { minLevel: 3 },
  /** SMA-323: Konjunktur-Anzeige im Haushalt-Tab (Stufe 2+) */
  konjunktur_anzeige: { minLevel: 2 },
  /** SMA-268: Steuerquote/Steuerpolitik-Modifikator */
  steuerquote: { minLevel: 3 },
  /** SMA-268: Gegenfinanzierung bei Gesetzen */
  gegenfinanzierung: { minLevel: 2 },
  /** #526: Reale Folgen von Defiziten (Zinslast, Haushaltskritik, Stabilitätsrat) */
  defizit_folgen: { minLevel: 2 },
  /** SMA-336: Steuer-Dashboard im Haushalt-Tab (Stufe 3+) */
  steuern_dashboard: { minLevel: 3 },
  /** SMA-269: EU-Ausweichroute (3 Phasen) */
  eu_route: { minLevel: 2 },
  /** EU-Klima-System (sichtbar, Drift) */
  eu_klima: { minLevel: 3 },
  /** Reaktive EU-Richtlinien (Europawahl, Ratsvorsitz, Random) */
  eu_reaktiv: { minLevel: 3 },
  /** Alle 6 EU-Events */
  eu_events_voll: { minLevel: 4 },
  /** Ratsvorsitz-Boni */
  eu_ratsvorsitz: { minLevel: 4 },
  /** SMA-273: Kommunal-Pilot als Vorstufe */
  kommunal_pilot: { minLevel: 2 },
  /** SMA-273: Länder-Pilot als Vorstufe */
  laender_pilot: { minLevel: 2 },
  /** SMA-273: Agenda-Tab sichtbar */
  gesetz_agenda: { minLevel: 3 },
  /** SMA-273: Parallele Vorstufen möglich */
  parallele_vorstufen: { minLevel: 3 },
  /** SMA-278: Wahlkampf ab Monat 43 */
  wahlkampf: { minLevel: 1 },
  /** #274: Feste Dramaturgie-Anker (100-Tage-Bilanz, Sommerloch, Halbzeitbilanz) */
  dramaturgie_anker: { minLevel: 1 },
  /** Legislatur-Bilanz-Berechnung */
  legislatur_bilanz: { minLevel: 2 },
  /** Bilanz-Kommunikation im Wahlkampf */
  bilanz_kommunikation: { minLevel: 2 },
  /** TV-Duell in Monat 45/46 */
  tv_duell: { minLevel: 2 },
  /** Koalitionspartner-Alleingang (20% bei Beziehung < 50) */
  koalitionspartner_alleingang: { minLevel: 4 },
  /** Wahlnacht-Analyse (detaillierte Ergebnisanzeige) */
  wahlnacht_analyse: { minLevel: 3 },
  /** SMA-277: Medienklima-Index sichtbar und Drift */
  medienklima: { minLevel: 2 },
  /** SMA-390: 3 Medienakteure (öffentlich, Boulevard, Social) */
  medien_akteure_2: { minLevel: 2 },
  /** SMA-390: alle 6 Akteure + differenzierte Reaktionen */
  medien_akteure_3: { minLevel: 3 },
  /** SMA-390: Reichweiten-Dynamik, Alternativ-Wachstum */
  medien_akteure_4: { minLevel: 4 },
  /** SMA-277: Framing beim Gesetz-Einbringen */
  framing: { minLevel: 2 },
  /** SMA-277: Skandal-Events mit Cooldown */
  skandale: { minLevel: 2 },
  /** SMA-277: Pressemitteilung-Aktion (1× pro Monat, 5 PK) */
  pressemitteilung: { minLevel: 3 },
  /** SMA-277: Opposition als abstrakter Akteur */
  opposition: { minLevel: 3 },
  /** SMA-280: Extremismus-Eskalation (Koalitionspartner-Warnung, Verfassungsgericht) */
  extremismus_eskalation: { minLevel: 2 },
  /** SMA-344: Bundestag — Fraktionstabelle mit Sitzzahlen */
  bundestag_detail: { minLevel: 2 },
  /** Sachverständigenrat: Jahresgutachten alle 12 Monate */
  sachverstaendigenrat: { minLevel: 2 },
  /** Fraktionsdisziplin: Abweichler-Risiko bei Bundestag-Abstimmungen */
  fraktionsdisziplin: { minLevel: 2 },
  /** SMA-403: Ideologie-Abstand Koalition ↔ Gesetz mindert BT-Ja */
  ideologie_bt_malus: { minLevel: 2 },
  /** SMA-403: Partner-Hinweis / Widerstand / Veto vor Einbringen */
  partner_widerstand: { minLevel: 3 },
  /** Normenkontrolle: BVerfG kann Gesetze nach Beschluss prüfen */
  normenkontrolle: { minLevel: 3 },
  /** #458: Bundespräsident kann die Ausfertigung verweigern (Art. 82 GG) */
  bundespraesident: { minLevel: 4 },
  /** Art. 77 GG: Einspruchsgesetz vs. Zustimmungsgesetz (Bundestag kann BR-Einspruch überstimmen) */
  einspruch_vs_zustimmung: { minLevel: 2 },
  /** Art. 67 GG: Konstruktives Misstrauensvotum als interaktives Event */
  konstruktives_misstrauensvotum: { minLevel: 2 },
};

export function featureActive(complexity: number, key: string): boolean {
  return (FEATURES[key]?.minLevel ?? 1) <= complexity;
}
