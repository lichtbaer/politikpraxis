/**
 * Mehrperspektiven-Urteil, Teil B: „Wirkung statt Gesinnung“.
 *
 * Das historische Urteil (0–100, 35 % der Siegwertung) bewertet NICHT die Richtung der
 * Politik, sondern wie wirksam und solide regiert wurde. Vier Kriterien, je 0–25 Punkte:
 *
 * 1. Wirksamkeit  — Anteil der beschlossenen Gesetze, deren Wirkung (lag) bis zum
 *                   Legislaturende eingetreten ist.
 * 2. Solidität    — Finanzierung der Gesetze (0–12), Schuldenbremse (0–8), Verfassungsfestigkeit (0–5).
 * 3. Legitimation — ohne Umweg beschlossen (Vermittlung/Ebenenwechsel leicht negativ, überstimmter
 *                   Einspruch deutlich), wiederholte Blockaden, breite Bundestagsmehrheit.
 * 4. Kohärenz     — Gesetze passen zur eigenen Agenda bzw. zum Koalitionsvertrag.
 *
 * Kriterien 2–4 sind Durchschnitte je Gesetz und werden bei weniger als
 * AUSSAGEKRAFT_VOLL_AB_GESETZE Gesetzen gedämpft (siehe `aussagekraft`).
 *
 * Die inhaltlichen Perspektiven (`Law.urteil_perspektiven`) sind reine Anzeige und fließen
 * hier bewusst NICHT ein. Der frühere Content-Wert `langzeit_score` ist deprecated.
 *
 * Keine Engine-Imports (election.ts → spielziel.ts → urteil.ts), sonst entstehen Zyklen.
 */

import type {
  ContentBundle,
  GameState,
  Law,
  UrteilDetail,
  UrteilGesetzVerlauf,
  UrteilTeilpunkte,
} from './types';
import { clamp, ROUTE_EFFEKT_ANTEIL, SCHULDENBREMSE_SPIELRAUM_BASIS } from './constants';
import { featureActive } from './systems/features';
import { getKoalitionsStanz } from './gesetzAgenda';
import { berechneKongruenz } from './ideologie';
import { wertungsBeschlosseneGesetze } from './gesetz';
import { haushaltsposten } from './gesetzHaushalt';

const NEUTRAL = { wirtschaft: 0, gesellschaft: 0, staat: 0 };
import { buildKoalitionspartnerContent } from '../data/defaults/koalitionspartner';

/** Maximale Punkte je Kriterium (vier Kriterien ⇒ 0–100) */
export const URTEIL_KRITERIUM_MAX = 25;

/**
 * Historisches Urteil wenn kein einziges Gesetz beschlossen wurde.
 * Eine Regierung ohne ein einziges Gesetz hinterlässt historisch ein schlechtes Urteil
 * (vorher neutral 50 — komplette Passivität erreichte so fast die Erfolgsschwelle).
 * Entspricht einer Kriterien-Summe von 25 nach der Staffelung (urteilKurve(25) ≈ 13), damit
 * schon ein einziges beschlossenes Gesetz besser bewertet wird als gar keins.
 */
export const URTEIL_OHNE_GESETZE = 13;

// ─── Wirksamkeit ─────────────────────────────────────────────────────────────

/** Ab so vielen Monaten eingetretener Wirkung zählt ein Gesetz bis Legislaturende als voll wirksam */
export const WIRKSAMKEIT_VOLL_MONATE = 12;
/**
 * Volumen-Ziel: so viele voll wirksame Gesetze ergeben die volle Volumen-Hälfte. Ohne
 * Volumenanteil erreichte eine Regierung mit einem einzigen frühen Gesetz volle Wirksamkeit.
 */
export const WIRKSAMKEIT_ZIEL_GESETZE = 5;
/** Gewicht des Zeit-Anteils (Ø Wirkdauer je Gesetz); der Rest ist der Volumenanteil */
export const WIRKSAMKEIT_GEWICHT_ANTEIL = 0.4;

// ─── Solidität ───────────────────────────────────────────────────────────────

/**
 * Teilpunkte der Solidität (Σ 25):
 * - Finanzierung: Haushaltswirkung der beschlossenen Gesetze nach Gegenfinanzierung,
 * - Schuldenbremse: verbleibender Spielraum am Ende,
 * - Verfassungsfestigkeit: keine vom BVerfG gekippten Gesetze.
 * Bewusst NICHT der absolute Saldo am Ende — der hängt an Konjunktur und strukturellem
 * Startdefizit (auch passive Regierungen enden im Sim bei −15 … −30 Mrd.).
 */
export const SOLIDITAET_FINANZIERUNG_MAX = 12;
export const SOLIDITAET_SCHULDENBREMSE_MAX = 8;
export const SOLIDITAET_VERFASSUNG_MAX = 5;

/**
 * Nicht solide gedeckte jährliche Netto-Belastung durch beschlossene Gesetze (Mrd./Jahr), ab
 * der die Finanzierungspunkte 0 sind (linear ab 0 Belastung = volle Punkte). Gesetze mit
 * gewählter Kürzung, Steuer-Kopplung oder Überschuss-Finanzierung gelten als gedeckt;
 * Schulden decken nicht (sie belasten die Schuldenbremse).
 */
export const FINANZIERUNG_BELASTUNG_SPANNE = 10;

/** Abzug von den Verfassungspunkten je vom BVerfG gekipptem Gesetz */
export const VERFASSUNG_ABZUG_WIDRIG = 3;
export const VERFASSUNG_ABZUG_TEILWEISE = 1.5;

// ─── Legitimation ────────────────────────────────────────────────────────────

export type LegitimationsWeg = 'glatt' | 'vermittlung' | 'ebene' | 'einspruch_ueberstimmt';

/**
 * Faktor nach Gesetzgebungsweg. Vermittlung und Ebenenwechsel sind legitime Zwischenstufen
 * (leicht negativ), ein vom Bundestag überstimmter Bundesrats-Einspruch deutlich.
 */
export const LEGITIMATION_WEG_FAKTOR: Record<LegitimationsWeg, number> = {
  glatt: 1,
  vermittlung: 0.85,
  ebene: 0.75,
  einspruch_ueberstimmt: 0.5,
};
/** Abzug je weiterer Blockade-Episode (die erste, per Vermittlung/Ebene gelöste, zählt nicht doppelt) */
export const LEGITIMATION_BLOCKADE_ABZUG = 0.15;
export const LEGITIMATION_MIN_FAKTOR = 0.2;
/** Anteil der Bundestags-Breite (Ja-Anteil) an der Legitimation je Gesetz */
export const LEGITIMATION_BREITE_ANTEIL = 0.4;
/** Ja-Anteil im Bundestag: ab Basis zählt Breite, ab Basis + Spanne voll */
export const LEGITIMATION_JA_BASIS = 55;
export const LEGITIMATION_JA_SPANNE = 15;

// ─── Kohärenz ────────────────────────────────────────────────────────────────

/**
 * Passung je Gesetz. `agenda`: dient einem eigenen Agenda- oder Koalitionsziel bzw. einem
 * Schlüsselthema des Koalitionsvertrags. Sonst stufenlos nach Kongruenz mit dem
 * Koalitionsvertrags-Profil: ab KOHAERENZ_KONGRUENZ_MIN `vertragMin`, ab
 * KOHAERENZ_KONGRUENZ_MIN + KOHAERENZ_KONGRUENZ_SPANNE `vertragMax`. `ohne_vertrag`: kein
 * Koalitionsvertrag (Stufe 1) — nichts, wogegen verstoßen würde.
 * Gemessen wird nur die Passung zu den eigenen Zusagen, nie eine „richtige“ Richtung.
 */
export const KOHAERENZ_FAKTOR = {
  agenda: 1,
  vertragMax: 0.7,
  vertragMin: 0.1,
  ohne_vertrag: 0.5,
} as const;
export const KOHAERENZ_KONGRUENZ_MIN = 60;
export const KOHAERENZ_KONGRUENZ_SPANNE = 35;

// ─── Aussagekraft ────────────────────────────────────────────────────────────

/**
 * Solidität, Legitimation und Kohärenz sind Durchschnitte je Gesetz — bei ein, zwei Gesetzen
 * wenig aussagekräftig (sonst stünde eine kaum gestaltende Regierung „solider“ da als eine,
 * die viel bewegt). Unter AUSSAGEKRAFT_VOLL_AB_GESETZE werden diese drei Kriterien linear
 * bis auf AUSSAGEKRAFT_MIN skaliert.
 */
export const AUSSAGEKRAFT_VOLL_AB_GESETZE = 4;
export const AUSSAGEKRAFT_MIN = 0.5;

/** Aussagekraft-Faktor AUSSAGEKRAFT_MIN … 1 nach Anzahl beschlossener Gesetze */
export function aussagekraft(anzahl: number): number {
  if (anzahl <= 0) return 0;
  const t = clamp((anzahl - 1) / Math.max(1, AUSSAGEKRAFT_VOLL_AB_GESETZE - 1), 0, 1);
  return AUSSAGEKRAFT_MIN + (1 - AUSSAGEKRAFT_MIN) * t;
}

// ─── Verlauf (wird im Engine-Tick gepflegt) ──────────────────────────────────

/**
 * Pflegt `state.urteilVerlauf`: Beschlussmonat (erstmals als beschlossen beobachtet) und
 * Blockade-Episoden je Gesetz. Wird zu Beginn jedes Ticks (für Beschlüsse per Spieleraktion,
 * mit dem Monat vor dem Tick) und am Ende jedes Ticks aufgerufen. Liefert dasselbe Objekt
 * zurück, wenn sich nichts geändert hat.
 */
export function aktualisiereUrteilVerlauf(state: GameState, monat: number): GameState {
  const alt = state.urteilVerlauf ?? {};
  let neu: Record<string, UrteilGesetzVerlauf> | null = null;
  const setze = (id: string, v: UrteilGesetzVerlauf) => {
    if (!neu) neu = { ...alt };
    neu[id] = v;
  };

  for (const g of state.gesetze) {
    if (state.normenkontrollUrteile?.[g.id] != null && alt[g.id]?.verfassungsurteilMonat == null) {
      setze(g.id, { ...(alt[g.id] ?? { blockaden: 0 }), verfassungsurteilMonat: monat });
    }
    const eintrag = (neu ?? alt)[g.id];
    const blockiert = g.status === 'blockiert';
    if (g.status === 'beschlossen') {
      if (eintrag?.beschlossenMonat == null) {
        const { blockiert: _blockiert, ...rest } = eintrag ?? { blockaden: 0 };
        setze(g.id, { ...rest, beschlossenMonat: monat });
      }
      continue;
    }
    if (blockiert && !eintrag?.blockiert) {
      setze(g.id, { ...eintrag, blockaden: (eintrag?.blockaden ?? 0) + 1, blockiert: true, letzteBlockadeMonat: monat });
    } else if (!blockiert && eintrag?.blockiert) {
      setze(g.id, { ...eintrag, blockiert: false });
    }
  }
  return neu ? { ...state, urteilVerlauf: neu } : state;
}

// ─── Kriterien ───────────────────────────────────────────────────────────────

function beschlusMonat(state: GameState, law: Law): number | undefined {
  return state.urteilVerlauf?.[law.id]?.beschlossenMonat ?? state.gesetzBeschlossenMonat?.[law.id];
}

/**
 * Wirkdauer-Anteil 0–1: Monate eingetretener Wirkung bis jetzt / WIRKSAMKEIT_VOLL_MONATE.
 * 0 = Wirkung noch ausstehend (lag nicht abgelaufen).
 */
export function wirkdauerAnteil(state: GameState, law: Law): number {
  const monat = beschlusMonat(state, law);
  if (monat != null) {
    const wirkMonate = state.month - (monat + Math.max(0, law.lag ?? 0));
    if (wirkMonate < 0) return 0;
    return clamp((wirkMonate + 1) / WIRKSAMKEIT_VOLL_MONATE, 0, 1);
  }
  // Altstände ohne Beschlussmonat: ausstehende Gesetzeswirkung in der Pending-Queue?
  const ausstehend = state.pending.some(
    (p) => p.gesetzId === law.id && p.month > state.month && !p.label.startsWith('BVerfG'),
  );
  return ausstehend ? 0 : 1;
}

/** Ist die Wirkung des Gesetzes bis zum aktuellen Monat eingetreten? */
export function wirkungEingetreten(state: GameState, law: Law): boolean {
  return wirkdauerAnteil(state, law) > 0;
}

/** Anteil der Gesetzeswirkung, der über den Gesetzgebungsweg ankommt (Ebenenwechsel: weniger) */
function wegWirkung(law: Law): number {
  return law.route != null ? ROUTE_EFFEKT_ANTEIL[law.route] : 1;
}

/**
 * 1. Wirksamkeit 0–25 = Zeit-Anteil (Ø Wirkdauer-Anteil je Gesetz) und Volumen
 * (Σ Wirkdauer-Anteil × Wege-Wirkung / WIRKSAMKEIT_ZIEL_GESETZE, gedeckelt).
 */
export function berechneWirksamkeit(state: GameState, beschlossen: Law[]): { punkte: number; eingetreten: number } {
  if (beschlossen.length === 0) return { punkte: 0, eingetreten: 0 };
  const anteile = beschlossen.map((g) => wirkdauerAnteil(state, g));
  const zeit = anteile.reduce((a, b) => a + b, 0) / beschlossen.length;
  const volumen = clamp(
    beschlossen.reduce((s, g, i) => s + anteile[i] * wegWirkung(g), 0) / WIRKSAMKEIT_ZIEL_GESETZE,
    0,
    1,
  );
  const faktor = WIRKSAMKEIT_GEWICHT_ANTEIL * zeit + (1 - WIRKSAMKEIT_GEWICHT_ANTEIL) * volumen;
  return { punkte: faktor * URTEIL_KRITERIUM_MAX, eingetreten: anteile.filter((a) => a > 0).length };
}

/**
 * Jährliche Haushaltswirkung eines Gesetzes in Mrd. (negativ = Belastung), mit denselben
 * Vorzeichen wie `applyGesetzKosten`: `kosten_laufend` erhöht die laufenden Ausgaben,
 * `kosten_einmalig` mindert den kumulierten Saldo (hier mit einem Zehntel pro Jahr),
 * `einnahmeeffekt` erhöht die Einnahmen, `pflichtausgaben_delta` die Pflichtausgaben.
 * Auf Ausweichrouten zählt nur der Anteil des Bundes (`haushaltsposten`).
 */
export function haushaltsWirkung(law: Law): number {
  const p = haushaltsposten(law);
  return -p.laufend + p.einnahmen - p.pflichtausgaben - p.einmalig / 10;
}

/** Solide gedeckte Gegenfinanzierung (Kürzung, Steuer-Kopplung, Überschuss — nicht Schulden) */
function solideGedeckt(state: GameState, law: Law): boolean {
  const wahl = state.gegenfinanzierungWahl?.[law.id];
  return wahl != null && wahl !== 'schulden';
}

/**
 * Finanzierung 0–SOLIDITAET_FINANZIERUNG_MAX: Netto-Haushaltswirkung der beschlossenen Gesetze
 * (Entlastungen gleichen Belastungen aus), solide gegenfinanzierte Gesetze zählen als gedeckt.
 * Ohne Haushalts-/Gegenfinanzierungs-Mechanik (Stufe 1) neutral voll.
 */
export function berechneFinanzierung(state: GameState, beschlossen: Law[]): number {
  const complexity = state.complexity ?? 4;
  if (!featureActive(complexity, 'gegenfinanzierung')) return SOLIDITAET_FINANZIERUNG_MAX;
  const netto = nettoHaushaltswirkung(state, beschlossen);
  return clamp(1 + netto / FINANZIERUNG_BELASTUNG_SPANNE, 0, 1) * SOLIDITAET_FINANZIERUNG_MAX;
}

/**
 * #526: Netto-Haushaltswirkung der beschlossenen Gesetze in Mrd./Jahr (negativ = Belastung).
 * Entlastungen gleichen Belastungen aus; solide gegenfinanzierte Belastungen zählen als gedeckt,
 * schuldenfinanzierte nicht. Misst nur, was die Regierung selbst beschlossen hat — Konjunktur
 * und strukturelles Startdefizit bleiben außen vor. Ohne `beschlossen` alle beschlossenen
 * Gesetze des States.
 */
export function nettoHaushaltswirkung(state: GameState, beschlossen?: Law[]): number {
  const liste = beschlossen ?? wertungsBeschlosseneGesetze(state);
  let netto = 0;
  for (const g of liste) {
    const w = haushaltsWirkung(g);
    netto += w < 0 && solideGedeckt(state, g) ? 0 : w;
  }
  return netto;
}

/** Schuldenbremse 0–SOLIDITAET_SCHULDENBREMSE_MAX: verbleibender Spielraum (ohne Haushalt: voll) */
export function berechneSchuldenbremse(state: GameState): number {
  const rest = state.haushalt?.schuldenbremseSpielraum ?? SCHULDENBREMSE_SPIELRAUM_BASIS;
  return clamp(rest / SCHULDENBREMSE_SPIELRAUM_BASIS, 0, 1) * SOLIDITAET_SCHULDENBREMSE_MAX;
}

/*
 * #526: Kein Haushaltsfaktor mehr. Der Faktor aus dem Saldo am Legislaturende wirkte wie
 * ein Defizit-Malus und traf vor allem Konjunkturdrift, die die Spielerin nicht verursacht.
 * Die selbst verursachte Belastung bewertet das Kriterium Finanzierung; Defizite haben
 * ihre Folgen im Spiel (Zinsen, Kritik, Institutionen, siehe economics/defizitFolgen.ts).
 */

/** Verfassungsfestigkeit 0–SOLIDITAET_VERFASSUNG_MAX: Abzüge für vom BVerfG gekippte Gesetze */
export function berechneVerfassung(state: GameState, beschlossen: Law[]): { punkte: number; gekippt: number } {
  let abzug = 0;
  let gekippt = 0;
  for (const g of beschlossen) {
    const u = state.normenkontrollUrteile?.[g.id];
    if (u === 'widrig') {
      abzug += VERFASSUNG_ABZUG_WIDRIG;
      gekippt++;
    } else if (u === 'teilweise') {
      abzug += VERFASSUNG_ABZUG_TEILWEISE;
      gekippt++;
    }
  }
  return { punkte: clamp(SOLIDITAET_VERFASSUNG_MAX - abzug, 0, SOLIDITAET_VERFASSUNG_MAX), gekippt };
}

/** Gesetzgebungsweg eines beschlossenen Gesetzes */
export function legitimationsWeg(law: Law): LegitimationsWeg {
  if (law.brEinspruchEingelegt) return 'einspruch_ueberstimmt';
  if (law.route != null) return 'ebene';
  if (law.vermittlungAbgeschlossen || law.vermittlungDurchRegierung) return 'vermittlung';
  return 'glatt';
}

/** Legitimation eines Gesetzes 0–1 */
export function legitimationGesetz(state: GameState, law: Law): number {
  const weg = legitimationsWeg(law);
  const blockaden = state.urteilVerlauf?.[law.id]?.blockaden ?? 0;
  const zusaetzlich = Math.max(0, blockaden - (weg === 'glatt' ? 0 : 1));
  const wegFaktor = Math.max(
    LEGITIMATION_MIN_FAKTOR,
    LEGITIMATION_WEG_FAKTOR[weg] - zusaetzlich * LEGITIMATION_BLOCKADE_ABZUG,
  );
  const breite = clamp((law.ja - LEGITIMATION_JA_BASIS) / LEGITIMATION_JA_SPANNE, 0, 1);
  return wegFaktor * (1 - LEGITIMATION_BREITE_ANTEIL + LEGITIMATION_BREITE_ANTEIL * breite);
}

/** 3. Legitimation: Mittelwert je Gesetz × 25 */
export function berechneLegitimation(state: GameState, beschlossen: Law[]): { punkte: number; glatt: number } {
  if (beschlossen.length === 0) return { punkte: 0, glatt: 0 };
  const summe = beschlossen.reduce((s, g) => s + legitimationGesetz(state, g), 0);
  const glatt = beschlossen.filter(
    (g) => legitimationsWeg(g) === 'glatt' && (state.urteilVerlauf?.[g.id]?.blockaden ?? 0) === 0,
  ).length;
  return { punkte: (summe / beschlossen.length) * URTEIL_KRITERIUM_MAX, glatt };
}

type ZielLike = { bedingung_typ: string; bedingung_param: Record<string, unknown> };

function aktiveZiele(state: GameState, content: ContentBundle): ZielLike[] {
  const spieler = new Set(state.spielerAgenda ?? []);
  const koalition = new Set(state.koalitionsAgenda ?? []);
  return [
    ...(content.agendaZiele ?? []).filter((z) => spieler.has(z.id)),
    ...(content.koalitionsZiele ?? []).filter((z) => koalition.has(z.id)),
  ];
}

function dientZiel(law: Law, z: ZielLike): boolean {
  if (z.bedingung_typ === 'gesetz_politikfeld') {
    return law.politikfeldId != null && z.bedingung_param.politikfeld_id === law.politikfeldId;
  }
  if (z.bedingung_typ === 'gesetz_investiv_beschlossen') return law.investiv === true;
  return false;
}

function schluesselthemen(state: GameState, content: ContentBundle): string[] {
  if (!state.koalitionspartner) return [];
  if (state.spielerPartei?.id) {
    return buildKoalitionspartnerContent(state.koalitionspartner.id, state.spielerPartei.id).schluesselthemen ?? [];
  }
  return content.koalitionspartner?.schluesselthemen ?? [];
}

/** Dient das Gesetz einem aktiven Spieler- oder Koalitions-Agendaziel? (auch für Sim-Strategien) */
export function dientAktivemZiel(state: GameState, content: ContentBundle, law: Law): boolean {
  return aktiveZiele(state, content).some((z) => dientZiel(law, z));
}

/** Kohärenz eines Gesetzes 0–1 */
export function kohaerenzGesetz(
  state: GameState,
  law: Law,
  ziele: ZielLike[],
  themen: string[],
): number {
  if (ziele.some((z) => dientZiel(law, z))) return KOHAERENZ_FAKTOR.agenda;
  if (!state.koalitionsvertragProfil) return KOHAERENZ_FAKTOR.ohne_vertrag;
  const stanz = getKoalitionsStanz(law, state.koalitionsvertragProfil, themen);
  if (stanz === 'priorisiert') return KOHAERENZ_FAKTOR.agenda;
  const kongruenz = berechneKongruenz(state.koalitionsvertragProfil, law.ideologie ?? NEUTRAL);
  const t = clamp((kongruenz - KOHAERENZ_KONGRUENZ_MIN) / KOHAERENZ_KONGRUENZ_SPANNE, 0, 1);
  return KOHAERENZ_FAKTOR.vertragMin + (KOHAERENZ_FAKTOR.vertragMax - KOHAERENZ_FAKTOR.vertragMin) * t;
}

/** 4. Kohärenz: Mittelwert je Gesetz × 25 */
export function berechneKohaerenz(
  state: GameState,
  content: ContentBundle,
  beschlossen: Law[],
): { punkte: number; agendaTreu: number } {
  if (beschlossen.length === 0) return { punkte: 0, agendaTreu: 0 };
  const ziele = aktiveZiele(state, content);
  const themen = schluesselthemen(state, content);
  const werte = beschlossen.map((g) => kohaerenzGesetz(state, g, ziele, themen));
  const summe = werte.reduce((a, b) => a + b, 0);
  return {
    punkte: (summe / beschlossen.length) * URTEIL_KRITERIUM_MAX,
    agendaTreu: werte.filter((w) => w >= KOHAERENZ_FAKTOR.agenda).length,
  };
}

export interface HistorischesUrteilErgebnis {
  punkte: number;
  anzahl: number;
  teilpunkte: UrteilTeilpunkte | null;
  detail: UrteilDetail | null;
}

const r1 = (x: number) => Math.round(x * 10) / 10;

/**
 * Staffelung des Gesamturteils: Die Summe der Teilpunkte wird überproportional gewertet
 * (100 · (summe/100)^URTEIL_KURVE_EXPONENT). Mittelmaß fällt so deutlicher ab als
 * Spitzenleistung — ohne Staffelung lagen Zufallsspiel (≈57) und gutes Spiel (≈80) zu nah beieinander.
 */
export const URTEIL_KURVE_EXPONENT = 1.5;
export function urteilKurve(summe: number): number {
  const x = clamp(summe, 0, 100) / 100;
  return 100 * Math.pow(x, URTEIL_KURVE_EXPONENT);
}

/**
 * Historisches Urteil 0–100 = gestaffelte Summe der vier Kriterien (je 0–25, eine
 * Nachkommastelle) über urteilKurve: Spitzenwerte bleiben erreichbar, Mittelmaß zählt weniger.
 * Ohne beschlossene Gesetze: URTEIL_OHNE_GESETZE, keine Teilpunkte.
 */
export function berechneHistorischesUrteil(state: GameState, content: ContentBundle): HistorischesUrteilErgebnis {
  const beschlossen = wertungsBeschlosseneGesetze(state);
  if (beschlossen.length === 0) {
    return { punkte: URTEIL_OHNE_GESETZE, anzahl: 0, teilpunkte: null, detail: null };
  }

  const w = berechneWirksamkeit(state, beschlossen);
  const finanzierung = berechneFinanzierung(state, beschlossen);
  const schuldenbremse = berechneSchuldenbremse(state);
  const verfassung = berechneVerfassung(state, beschlossen);
  const l = berechneLegitimation(state, beschlossen);
  const k = berechneKohaerenz(state, content, beschlossen);

  const a = aussagekraft(beschlossen.length);
  const teilpunkte: UrteilTeilpunkte = {
    wirksamkeit: r1(w.punkte),
    soliditaet: r1((finanzierung + schuldenbremse + verfassung.punkte) * a),
    legitimation: r1(l.punkte * a),
    kohaerenz: r1(k.punkte * a),
  };
  const summe =
    teilpunkte.wirksamkeit + teilpunkte.soliditaet + teilpunkte.legitimation + teilpunkte.kohaerenz;

  return {
    punkte: clamp(Math.round(urteilKurve(summe)), 0, 100),
    anzahl: beschlossen.length,
    teilpunkte,
    detail: {
      wirksamEingetreten: w.eingetreten,
      gesetze: beschlossen.length,
      finanzierung: r1(finanzierung),
      schuldenbremse: r1(schuldenbremse),
      verfassung: r1(verfassung.punkte),
      gekippt: verfassung.gekippt,
      glattBeschlossen: l.glatt,
      agendaTreu: k.agendaTreu,
      aussagekraft: Math.round(a * 100) / 100,
      summe: r1(summe),
    },
  };
}
