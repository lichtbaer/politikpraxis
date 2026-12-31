/**
 * Zentrale Spielkonstanten.
 * Magic Numbers aus Engine, Haushalt, Kongruenz, Milieus, Bundesrat etc.
 * Alle spielrelevanten Schwellenwerte, Wahrscheinlichkeiten und Formelfaktoren
 * sollen hier definiert werden statt inline als Magic Numbers.
 */

import type { RouteType } from './types';

// --- Utility ---
/** Begrenzt einen Wert auf [min, max] */
export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** Hängt einen Wert an ein Array an und begrenzt auf maxLength (neueste behalten) */
export function trimHistory<T>(arr: T[], value: T, maxLength: number): T[] {
  const next = [...arr, value];
  return next.length > maxLength ? next.slice(-maxLength) : next;
}

// --- PK (Politik-Kapital) ---
/**
 * PK-Regen: Basis je Komplexitätsstufe (gilt bei Zustimmung ≈ Referenz 40).
 * Die alte Formel max(min, floor(zust/divisor)) wurde auf allen Stufen vom
 * Minimum dominiert (selbst zust=95 → floor(95/25)=3 < min 6) — der Regen
 * war konstant und Zustimmung wirkungslos. GDD: +1–6 PK/Monat zustimmungsabhängig.
 */
export const PK_REGEN_BASE: Record<number, number> = { 1: 5, 2: 4, 3: 3, 4: 3 };
/** PK-Regen: Obergrenze je Komplexitätsstufe */
export const PK_REGEN_CAP: Record<number, number> = { 1: 8, 2: 7, 3: 6, 4: 6 };
/** Zustimmungs-Referenzpunkt: darüber/darunter ±1 PK je Schritt */
export const PK_REGEN_ZUST_REFERENZ = 40;
/** Zustimmungs-Schrittweite in Punkten für ±1 PK-Regen */
export const PK_REGEN_ZUST_SCHRITT = 10;
/** Absolutes Minimum — verhindert völlige Handlungsunfähigkeit */
export const PK_REGEN_FLOOR = 1;

/**
 * Monatlicher PK-Regen: Basis(Stufe) + 1 je 15 Zustimmungspunkte über 40
 * (bzw. −1 je 15 darunter), begrenzt auf [Floor, Cap(Stufe)].
 * Einzige Quelle der Wahrheit — Engine (tick) und UI (Header) nutzen sie.
 */
export function berechnePkRegen(zustG: number, complexity: number): number {
  const base = PK_REGEN_BASE[complexity] ?? PK_REGEN_BASE[4];
  const cap = PK_REGEN_CAP[complexity] ?? PK_REGEN_CAP[4];
  const zustMod = Math.floor((zustG - PK_REGEN_ZUST_REFERENZ) / PK_REGEN_ZUST_SCHRITT);
  return clamp(base + zustMod, PK_REGEN_FLOOR, cap);
}

/** Maximale PK-Kapazität */
export const PK_MAX = 150;

// --- Kongruenz / Ideologie ---
/** Kongruenz-Gewichtung: Wirtschaft 40%, Gesellschaft 35%, Staat 25% */
export const KONGRUENZ_GEWICHT = { wirtschaft: 0.4, gesellschaft: 0.35, staat: 0.25 };
/** PK-Modifikator-Grenzen: Score ≥80: -3, ≥40: 0, ≥20: +8, <20: +12 */
export const KONGRUENZ_PK_SCHWELLEN = [80, 40, 20] as const;
export const KONGRUENZ_PK_MODS = [-3, 0, 8, 12] as const;

// --- Milieu-Zustimmung ---
/** Milieu-Delta-Grenzen: Score ≥85: +4, ≥70: +2, ≥55: +1, ≥35: -1, ≥20: -2, <20: -4 */
export const MILIEU_SCORE_SCHWELLEN = [85, 70, 55, 35, 20] as const;
export const MILIEU_DELTAS = [4, 2, 1, -1, -2, -4] as const;
/**
 * Zentrales Mapping Milieu-ID → Zustimmungssegment (einzige Quelle der Wahrheit).
 * Wird von Init (state.ts), Drift (milieus.ts), Prognose (wahlprognose.ts),
 * Koalition (koalition.ts) und UI verwendet.
 */
export const MILIEU_TO_ZUST: Record<string, 'arbeit' | 'mitte' | 'prog'> = {
  postmaterielle: 'prog',
  soziale_mitte: 'arbeit',
  prekaere: 'arbeit',
  buergerliche_mitte: 'mitte',
  leistungstraeger: 'mitte',
  etablierte: 'mitte',
  traditionelle: 'mitte',
};

// --- Gesetz-Vorstufen / Boni ---
/** Max. BT-Stimmen-Bonus in % */
export const MAX_BT_STIMMEN_BONUS = 25;
/** Max. PK-Kosten-Rabatt */
export const MAX_PK_KOSTEN_RABATT = 18;
/** Max. Kofinanzierung (0–1) */
export const MAX_KOFINANZIERUNG = 0.35;
/** Max. Bundesrat-Bonus in % */
export const MAX_BUNDESRAT_BONUS = 35;

// --- Haushalt ---
/** Basis-Einnahmen (jährlich) */
export const EINNAHMEN_BASIS = 350;
/** Basis-Pflichtausgaben (SMA-310: 370 — strukturelles Startdefizit, Einnahmen < Ausgaben) */
export const PFLICHTAUSGABEN_BASIS = 370;
/** Defizit-Grenze für milde Schuldenbremse (ab -18: stark) */
export const SCHULDENBREMSE_DEFIZIT_MILD = -18;
/** SMA-335: Schuldenbremse-Spielraum in Mrd./Jahr (~13) */
export const SCHULDENBREMSE_SPIELRAUM_BASIS = 13;
/** SMA-397: Verbrauch (Mrd.) bis zu dem die Ampel „grenzwertig“ bleibt (exkl. 0 = ausgeglichen) */
export const SCHULDENBREMSE_VERBRAUCH_GRENZWERTIG_BIS = 5;

// --- Bundestag / Sitzverteilung (SMA-322) ---
/** Sitzanteil Koalition (Spieler + Partner) — typisch ~53%, nicht Koalitionsstabilität */
export const KOALITION_SITZANTEIL = 53;
/**
 * Bundestag-Sitze gesamt (für Sitzverteilung Stufe 2+): 630 seit der Wahlrechtsreform 2023
 * (§ 1 Abs. 1 BWahlG, keine Überhang-/Ausgleichsmandate mehr). Nur Anzeige — Abstimmungen
 * rechnen mit Prozentanteilen.
 */
export const BUNDESTAG_SITZE = 630;

// --- Wahl / Spielende ---
/** Wahlhürde in % je Komplexitätsstufe (1 = Einstieg … 4 = Vollständig) */
export const ELECTION_THRESHOLDS_BY_COMPLEXITY: Record<number, number> = {
  1: 36,
  2: 42,
  3: 43,
  4: 44,
};
/**
 * Amtsabnutzung: Abschlag auf die Wahlprognose in Prozentpunkten, der linear über die
 * Legislatur von 0 (Monat 0) bis zum hier angegebenen Wert (Monat LEGISLATUR_MONATE) wächst.
 * Regierungen verlieren mit der Zeit an Zustimmung — wer nichts tut, rutscht unter die Hürde.
 * Kalibriert mit dem Balance-Report (docs/entwicklung/balance-report.md).
 */
export const AMTSABNUTZUNG_MAX_BY_COMPLEXITY: Record<number, number> = {
  1: 9,
  2: 17,
  3: 12,
  4: 11,
};
/** Standard-Wahlhürde in % — Fallback wenn keine Stufe bekannt ist (z. B. alte Spielstände) */
export const DEFAULT_ELECTION_THRESHOLD = 40;
/** Min. Koalitionsstärke für Spielfortsetzung */
export const MIN_KOALITION_FORTGANG = 15;
/** Legislaturperiode in Monaten */
export const LEGISLATUR_MONATE = 48;

// --- Bundesrat ---
/** PK für Reparatur (Beziehung 0–19) */
export const PK_REPARATUR = 25;
/** Beziehung ab der Lobbying voll wirkt */
export const BEREITSCHAFT_TRADEOFF_BONUS = 40;
/** Beziehung ab der Verbandskonflikt-Malus greift (Partner reagiert) */
export const VERBAND_KONFLIKT_BEZIEHUNG = 40;
/** Beziehung unter der "Konflikt-Partner aktiv" angezeigt wird (SMA-315) */
export const VERBAND_KONFLIKT_SCHWELLE = 30;

// --- Zeit / Wahlkampf (Platzhalter für zukünftige Features) ---
/** Wahlkampf startet typischerweise Monat 43 */
export const WAHLKAMPF_START_MONAT = 43;
/** TV-Duell typischerweise Monat 45 */
export const TV_DUELL_MONAT = 45;
/** Zeitdruck-Warnung ab Monat 45 (Vorstufe endet) */
export const ZEITDRUCK_WARNUNG_MONAT = 45;

// --- Event-Wahrscheinlichkeiten ---
/** Chance pro Monat auf ein zufälliges Event */
export const RANDOM_EVENT_CHANCE = 0.22;
/** Chance auf Bundesrat-Landtagswahl (ab Monat 10) */
export const BR_LANDTAGSWAHL_CHANCE = 0.15;
/** Chance auf Bundesrat-Sprecher-Wechsel (ab Monat 24) */
export const BR_SPRECHER_WECHSEL_CHANCE = 0.2;
/** Chance auf Bundesrat-Initiative (ab Monat 18) */
export const BR_INITIATIVE_CHANCE = 0.25;
/** Chance auf Skandal-Event */
export const SKANDAL_CHANCE = 0.08;
/** Skandal-Chance-Faktor wenn Innenminister sehr zufrieden ist (Mood ≥ 4) */
export const INNEN_SKANDAL_SCHUTZ_FAKTOR = 0.5;
/** Chance auf positives Medien-Event */
export const POSITIV_MEDIEN_CHANCE = 0.1;
/** Chance auf KPI-Drift (Arbeitslosigkeit) */
export const KPI_DRIFT_CHANCE = 0.30;

// --- KPI-Drift Parameter (vorher Magic Numbers in economy.ts) ---
/** AL-Drift: Bias (random − Bias, > 0.5 = Aufwärtstrend) und Magnitude */
export const KPI_AL_DRIFT_BIAS = 0.60;
export const KPI_AL_DRIFT_MAGNITUDE = 0.3;
/** HH-Drift: Chance, Bias, Magnitude */
export const KPI_HH_DRIFT_CHANCE = 0.12;
export const KPI_HH_DRIFT_BIAS = 0.52;
export const KPI_HH_DRIFT_MAGNITUDE = 0.2;
/** GI-Drift: Chance, Bias (< 0.5 = Aufwärtstrend bei Ungleichheit), Magnitude */
export const KPI_GI_DRIFT_CHANCE = 0.15;
export const KPI_GI_DRIFT_BIAS = 0.45;
export const KPI_GI_DRIFT_MAGNITUDE = 0.15;
/** ZF-Drift: Chance, Bias, Magnitude */
export const KPI_ZF_DRIFT_CHANCE = 0.22;
export const KPI_ZF_DRIFT_BIAS = 0.55;
export const KPI_ZF_DRIFT_MAGNITUDE = 0.3;
/**
 * Natürlicher ZF-Verfall pro Monat ohne aktive Politik.
 * Vorher -0.38/Monat (≈ -18 über 48 Monate) — erzeugte eine Abwärtsspirale,
 * die das Spätspiel mechanisch immer schwerer machte. Kalibriert per
 * Monte-Carlo-Sim: -0.25 differenziert aktive von passiven Strategien,
 * ohne in die Spirale zu kippen; dazu milde Erholung bei sehr niedriger ZF.
 */
export const KPI_ZF_VERFALL = 0.25;
/** Unter dieser ZF-Schwelle greift eine milde natürliche Erholung */
export const KPI_ZF_ERHOLUNG_SCHWELLE = 35;
/** Erholungsrate pro Monat wenn ZF < Schwelle (Bevölkerung gewöhnt sich an Krisen) */
export const KPI_ZF_ERHOLUNG = 0.15;

// --- KPI-Drift Clamp-Grenzen ---
/** AL-Drift: [min, max] — Arbeitslosigkeit kann nicht unter 2% fallen */
export const KPI_AL_BOUNDS: [number, number] = [2, 15];
/** HH-Drift: [min, max] — Haushaltslage */
export const KPI_HH_BOUNDS: [number, number] = [-10, 10];
/** GI-Drift: [min, max] — Gini-Koeffizient */
export const KPI_GI_BOUNDS: [number, number] = [10, 60];
/** ZF-Drift: [min, max] — Zufriedenheit */
export const KPI_ZF_BOUNDS: [number, number] = [20, 80];

// --- Konjunktur-Index Grenzen ---
export const KONJUNKTUR_INDEX_MIN = -3;
export const KONJUNKTUR_INDEX_MAX = 3;

// --- History-Limits ---
/** Max. History-Länge in Monaten (4 Jahre) */
export const HISTORY_MAX_MONTHS = 48;
/** Max. KPI-/Haushalt-History für Trendanzeige (1 Jahr) */
export const KPI_HISTORY_MAX_MONTHS = 12;
/** Max. Log-Einträge */
export const MAX_LOG_ENTRIES = 60;

// --- Misstrauensvotum (Art. 67 GG) ---
/** Monate mit realer Mehrheitsbasis der Opposition bis zum Sturz (Fallback ohne Feature) */
export const MISSTRAUENSVOTUM_MONATE = 6;
/** Monate mit realer Mehrheitsbasis der Opposition bis Misstrauensvotum-Event ausgelöst wird */
export const MISSTRAUENSVOTUM_EVENT_MONATE = 4;
/** PK-Kosten für Vertrauensfrage als Verteidigung gegen Misstrauensvotum */
export const MISSTRAUENSVOTUM_VERTRAUENSFRAGE_PK = 25;
/** PK-Kosten für Koalitionsrunde als Verteidigung */
export const MISSTRAUENSVOTUM_KOALITIONSRUNDE_PK = 20;
/** Oppositions-Sitzanteil (Bundestag, %), ab dem eine reale Mehrheitschance besteht (SMA-277) */
export const MISSTRAUENSVOTUM_OPPOSITION_SCHWELLE = 45;
/** Koalitionsstabilität, unterhalb derer genug Abgeordnete abweichen könnten (SMA-277) */
export const MISSTRAUENSVOTUM_KOALITION_SCHWELLE = 35;

// --- Einspruch vs. Zustimmung (Art. 77 GG) ---
/** PK-Kosten für Bundestag-Überstimmung eines Bundesrats-Einspruchs */
export const EINSPRUCH_UEBERSTIMMUNG_PK = 15;
// Quoren (absolute Mehrheit / 2/3) siehe core/systems/institutions/gesetzgebungsverfahren.ts

// --- Charakter-Boni (Minister mit Mood ≥ Schwelle geben monatliche KPI-Boni) ---
/** Mood-Schwelle ab der Minister-Boni greifen */
export const CHAR_BONUS_MOOD_MIN = 4;
/**
 * Monatlicher KPI-Bonus eines zufriedenen Ministers (kumuliert über die Legislatur).
 * Einheitlich für Finanzen (HH), Wirtschaft (AL) und Umwelt (ZF) —
 * vorher inkonsistent: teils zufallsbasiert, teils wirkungslos (prog wurde
 * von recalcApproval im selben Tick überschrieben).
 */
export const CHAR_KPI_BONUS = 0.05;

// --- Medienklima ---
/** Startwert und Migrations-Fallback für medienKlima (neutrale Stimmung) */
export const MEDIEN_KLIMA_DEFAULT = 55;

// --- Agenda-/Bilanz-Tracking (SMA-502, passiv) ---
/** Medienklima unter diesem Index zählt als „unter Schwelle“ für Tracker */
export const AGENDA_TRACKING_MEDIENKLIMA_SCHWELLE = 45;
/** Char-Mood ≤ dieser Stufe (0–4) erhöht den Monatszähler in charMoodHistory */
export const AGENDA_TRACKING_CHAR_MOOD_MAX = 1;

// --- State-Array-Bounds (Schutz vor localStorage-Manipulation) ---
/** Max. Einträge in firedEvents, firedCharEvents, ausgeloesteEvents etc. */
export const MAX_FIRED_EVENTS = 200;
/** #560: Max. protokollierte Ereignis-Entscheidungen (die neuesten bleiben) */
export const MAX_EVENT_ENTSCHEIDUNGEN = 200;
/** Max. ausstehende PendingEffects */
export const MAX_PENDING = 100;
/** Max. Einträge im Validierungs-Log (großzügiger als Engine MAX_LOG_ENTRIES=60) */
export const MAX_LOG_ENTRIES_VALIDATION = 500;

// --- Zustimmung/Approval ---
/**
 * Monatlicher Abklingfaktor für persistente Segment-Offsets (zustOffsets).
 * 0.85 ≈ Halbwertszeit von ~4 Monaten — eine Medienkampagne wirkt spürbar
 * über mehrere Monate, dominiert aber nicht die KPI-basierte Grundformel.
 */
export const ZUST_OFFSET_DECAY = 0.85;
/** Betrags-Obergrenze je Segment-Offset (verhindert Stacking durch Spam) */
export const ZUST_OFFSET_MAX = 15;
/** Offsets unter diesem Betrag werden auf 0 gesetzt (Floating-Point-Hygiene) */
export const ZUST_OFFSET_EPSILON = 0.5;
/** Untere Grenze für allgemeine Zustimmung */
export const APPROVAL_MIN = 15;
/** Obere Grenze für allgemeine Zustimmung */
export const APPROVAL_MAX = 95;
/** Untere Grenze für Segment-Zustimmung (arbeit, mitte, prog) */
export const SEGMENT_APPROVAL_MIN = 10;

// --- Approval-Formel-Koeffizienten ---
/**
 * Basiswert der Zustimmungsformel.
 * w = APPROVAL_BASE + (10 - AL) × AL_FAKTOR + HH × HH_FAKTOR
 *   + (50 - GI) × GI_FAKTOR + (ZF - 50) × ZF_FAKTOR
 */
export const APPROVAL_BASE = 30;
/** Gewicht von Arbeitslosigkeit in der Zustimmungsformel (invers: niedrigere AL = höhere Zustimmung) */
export const APPROVAL_AL_FAKTOR = 1.3;
/** Gewicht des Haushalts in der Zustimmungsformel */
export const APPROVAL_HH_FAKTOR = 2.5;
/** Gewicht der Gini-Ungleichheit in der Zustimmungsformel */
export const APPROVAL_GI_FAKTOR = 0.25;
/** Gewicht der Zufriedenheit in der Zustimmungsformel */
export const APPROVAL_ZF_FAKTOR = 0.4;

// --- Segment-Zustimmungs-Faktoren (arbeit/mitte/prog relativ zur Basis g) ---
/** arbeit: profitiert von niedriger AL, leidet unter Ungleichheit */
export const SEGMENT_ARBEIT_AL_FAKTOR = 1.5;
export const SEGMENT_ARBEIT_GI_FAKTOR = 0.4;
/**
 * mitte: Haushalts-Sensitivität. Vorher 3.0 — zusammen mit APPROVAL_HH_FAKTOR 2.5
 * dominierte Fiskalpolitik die Zustimmung ~5x stärker als Sozialpolitik.
 */
export const SEGMENT_MITTE_HH_FAKTOR = 1.0;
/** prog: leidet unter Ungleichheit, profitiert von Zufriedenheit (vorher 0.15 — kaum spürbar) */
export const SEGMENT_PROG_GI_FAKTOR = 0.5;
export const SEGMENT_PROG_ZF_FAKTOR = 0.3;
/** Gemeinsame GI-Baseline für Segmente (vorher inkonsistent 28 vs. 30) */
export const SEGMENT_GI_BASELINE = 30;

// --- Wahlkampf PK-Kosten ---
/** PK für Wahlkampf-Rede (Milieu-Boost) */
export const PK_WAHLKAMPF_REDE = 8;
/** PK für Wahlkampf-Koalition (Partner-Kernmilieus) */
export const PK_WAHLKAMPF_KOALITION = 12;
/** PK für Wahlkampf-Medienoffensive (einmalig) */
export const PK_WAHLKAMPF_MEDIENOFFENSIVE = 15;
/** PK für TV-Duell-Vorbereitung */
export const PK_TV_DUELL_VORBEREITUNG = 15;

// --- Multilevel-Routen PK-Kosten ---
/** PK für EU-Route (Gesamtkosten) */
export const PK_EU_ROUTE = 28;
/** PK für Länder-Pilot-Route */
export const PK_LAENDER_ROUTE = 18;
/** PK für Kommunal-Pilot-Route */
export const PK_KOMMUNAL_ROUTE = 10;
/** PK für EU-Lobbying-Runde */
export const PK_EU_LOBBYING = 8;
/** PK für EU-Kompromiss */
export const PK_EU_KOMPROMISS = 5;

// --- Einnahmen-Formel ---
/** AL-Referenzwert für Einnahmen-Berechnung (neutral bei AL = 5%) */
export const EINNAHMEN_AL_REFERENZ = 5;
/** AL-Koeffizient für Einnahmen (pro 1% über Referenz: -1.5% Einnahmen) */
export const EINNAHMEN_AL_KOEFFIZIENT = 0.015;
/** Konjunktur-Koeffizient für Einnahmen */
export const EINNAHMEN_KONJUNKTUR_KOEFFIZIENT = 0.02;

// --- Aufmerksamkeits-Aggregat "Braucht Aufmerksamkeit" (Issue #270) ---
/**
 * PK-Stand, unterhalb dessen gar keine Aktion mehr bezahlbar ist: die günstigste
 * Aktion im Spiel kostet 5 PK (`getEinbringenPkKosten` klemmt auf min. 5).
 */
export const ALERT_PK_KRITISCH = 5;
/**
 * PK-Stand, unterhalb dessen kein Gesetz mehr eingebracht werden kann
 * (BASE_PK_EINBRINGEN = 20) — der Spieler ist handlungsfähig, aber nicht mehr
 * gesetzgebungsfähig.
 */
export const ALERT_PK_WARNUNG = 20;
/**
 * Koalitionsstabilität, ab der der Bruch unmittelbar bevorsteht. Bewusst über
 * MIN_KOALITION_FORTGANG (15, = Game Over), damit noch Zeit zum Gegensteuern bleibt.
 */
export const ALERT_KOALITION_KRITISCH = 25;
/** Ja-Prognose (%), ab der ein eingebrachtes Gesetz die Mehrheit (>50) sicher verfehlt */
export const ALERT_JA_PROGNOSE_KRITISCH = 50;
/** Ja-Prognose (%), ab der die Mehrheit nur noch knapp erreicht wird */
export const ALERT_JA_PROGNOSE_WARNUNG = 55;
/** Max. gleichzeitig angezeigte Alerts je Komplexitätsstufe (Stufe 1/2 bewusst ruhiger) */
export const ALERT_MAX_ANZAHL: Record<number, number> = { 1: 2, 2: 3, 3: 4, 4: 4 };

// --- Ebenenwechsel ---
/**
 * Anteil der Gesetzeseffekte (`effekte`), der pro Route tatsächlich wirkt.
 * EU: 1.0 bei unverändert beschlossener Richtlinie; bei Kompromiss gilt
 * `EU_ROUTE_EFFEKT_VERWAESSERT` (levels.ts).
 */
export const ROUTE_EFFEKT_ANTEIL: Record<RouteType, number> = {
  eu: 1.0,
  land: 0.7,
  kommune: 0.45,
};

/**
 * Anteil des Bundes an den Kosten und Einnahmen eines über die Route umgesetzten Gesetzes.
 * - Land: hälftig wie beim Digitalpakt 2.0 (Bund und Länder je 2,5 Mrd. €).
 * - Kommune: ein Drittel wie in der Städtebauförderung (Bund, Land, Kommune).
 * - EU: Umsetzung ist Sache des Mitgliedstaats, davon geht die EU-Kofinanzierung ab (eu.ts).
 */
export const ROUTE_BUNDESANTEIL: Record<RouteType, number> = {
  eu: 1,
  land: 1 / 2,
  kommune: 1 / 3,
};
