/**
 * #526: Reale Folgen von Defiziten statt Wertungs-Malus.
 *
 * Defizite werden nicht in der Wertung bestraft, sondern haben Folgen im Spiel, wie in der
 * Realität:
 * 1. Zinslast: Neue Schulden seit Legislaturbeginn kosten Zinsen, die als Pflichtausgaben
 *    künftige Haushalte einengen.
 * 2. Öffentliche Kritik: Bundesrechnungshof und Sachverständigenrat bewerten im Herbst die
 *    selbst verursachte Belastung des Haushalts. Das kostet Medienklima und Zustimmung in
 *    haushaltspolitisch sensiblen Milieus.
 * 3. Institutionen: Der Stabilitätsrat meldet Überschreitungen (gegenüber dem Bund ohne
 *    Sanktion). Die EU-Kommission eröffnet ein Defizitverfahren, wenn das gesamtstaatliche
 *    Defizit 3 % des BIP übersteigt.
 *
 * Alle Prüfungen sind deterministisch (kein RNG), damit sie den Zufallsstrom nicht verschieben.
 */
import type { GameState, ContentBundle, Haushalt } from '../../types';
import { addLog } from '../../engine';
import { clamp } from '../../constants';
import { featureActive } from '../features';
import { adjustMedienKlimaGlobal } from '../medien/medienAkteure';
import { nettoHaushaltswirkung } from '../../urteil';

// ─── 1. Zinslast ────────────────────────────────────────────────────────────────

// Berechnung in haushaltBerechnung.ts (zyklenfrei, fließt in berechnePflichtausgaben ein)
export { ZINSSATZ_NEUVERSCHULDUNG, zinsenNeuverschuldung, zinslastFuerPflichtausgaben } from './haushaltBerechnung';

// ─── 2. Öffentliche Kritik ───────────────────────────────────────────────────────

/** Monat im Jahr der Haushaltskritik: Jahresgutachten des SVR und Bemerkungen des BRH im Herbst */
export const HAUSHALTSKRITIK_MONAT_IM_JAHR = 11;

export type HaushaltskritikStufe = 'keine' | 'mahnend' | 'deutlich' | 'scharf';

/**
 * Schwellen der selbst verursachten Belastung (Mrd./Jahr, nach Gegenfinanzierung). Bezug ist der
 * Kreditspielraum der Schuldenbremse von rund 13 Mrd. (0,35 % des BIP). Kredite innerhalb dieses
 * Spielraums sind der rechtlich vorgesehene Weg und lösen real kaum öffentliche Kritik aus. Der
 * Bundesrechnungshof mahnt, wenn er fast ausgeschöpft ist; deutliche Kritik folgt, wenn eigene
 * Maßnahmen ihn überschreiten. Konjunkturbedingte Defizite lösen keine Kritik aus
 * (Konjunkturkomponente der Schuldenbremse).
 */
export const HAUSHALTSKRITIK_SCHWELLEN: Record<Exclude<HaushaltskritikStufe, 'keine'>, number> = {
  mahnend: 10,
  deutlich: 13,
  scharf: 25,
};

/**
 * Wirkung je Stufe: Medienklima und Zustimmung haushaltspolitisch sensibler Milieus. Bemerkungen
 * des Rechnungshofs haben real geringe Reichweite; erst die gemeinsame Kritik mit dem
 * Sachverständigenrat bei Verstoß gegen die Schuldenbremse wird zum Medienthema.
 */
export const HAUSHALTSKRITIK_WIRKUNG: Record<Exclude<HaushaltskritikStufe, 'keine'>, {
  medienklima: number;
  milieus: Record<string, number>;
}> = {
  mahnend: { medienklima: -1, milieus: {} },
  deutlich: { medienklima: -3, milieus: { buergerliche_mitte: -2, leistungstraeger: -2, etablierte: -1 } },
  scharf: { medienklima: -6, milieus: { buergerliche_mitte: -3, leistungstraeger: -4, etablierte: -2, traditionelle: -1 } },
};

/** Selbst verursachte strukturelle Belastung in Mrd./Jahr (positiv = Belastung) */
export function eigeneHaushaltsbelastung(state: GameState): number {
  return Math.max(0, -nettoHaushaltswirkung(state));
}

export function haushaltskritikStufe(belastung: number): HaushaltskritikStufe {
  if (belastung > HAUSHALTSKRITIK_SCHWELLEN.scharf) return 'scharf';
  if (belastung > HAUSHALTSKRITIK_SCHWELLEN.deutlich) return 'deutlich';
  if (belastung > HAUSHALTSKRITIK_SCHWELLEN.mahnend) return 'mahnend';
  return 'keine';
}

const KRITIK_TEXT: Record<Exclude<HaushaltskritikStufe, 'keine'>, string> = {
  mahnend: 'Bundesrechnungshof mahnt: Neue Ausgaben sind nur teilweise gegenfinanziert',
  deutlich: 'Bundesrechnungshof und Sachverständigenrat kritisieren: Regierung überschreitet mit eigenen Maßnahmen den Spielraum der Schuldenbremse',
  scharf: 'Scharfe Kritik von Bundesrechnungshof und Sachverständigenrat: Haushalt strukturell nicht tragfähig',
};

function wendeMilieuDeltasAn(state: GameState, deltas: Record<string, number>): GameState {
  if (Object.keys(deltas).length === 0 || !state.milieuZustimmung) return state;
  const milieuZustimmung = { ...state.milieuZustimmung };
  for (const [id, d] of Object.entries(deltas)) {
    // Nur Milieus, die auf dieser Stufe existieren
    if (milieuZustimmung[id] === undefined) continue;
    milieuZustimmung[id] = clamp(milieuZustimmung[id] + d, 0, 100);
  }
  return { ...state, milieuZustimmung };
}

/** Jährliche Haushaltskritik im Herbst (Stufe 2+) */
export function checkHaushaltskritik(state: GameState, complexity: number, content?: ContentBundle): GameState {
  if (!featureActive(complexity, 'defizit_folgen') || !state.haushalt) return state;
  if (((state.month - 1) % 12) + 1 !== HAUSHALTSKRITIK_MONAT_IM_JAHR) return state;
  if (state.defizitFolgen?.letzteKritikMonat === state.month) return state;

  const belastung = eigeneHaushaltsbelastung(state);
  const stufe = haushaltskritikStufe(belastung);
  let s: GameState = {
    ...state,
    defizitFolgen: { ...(state.defizitFolgen ?? {}), letzteKritikMonat: state.month, letzteKritikStufe: stufe },
  };
  if (stufe === 'keine') return s;

  const wirkung = HAUSHALTSKRITIK_WIRKUNG[stufe];
  s = adjustMedienKlimaGlobal(s, wirkung.medienklima, complexity, content);
  s = wendeMilieuDeltasAn(s, wirkung.milieus);
  return addLog(
    s,
    `${KRITIK_TEXT[stufe]} (eigene Belastung ${belastung.toFixed(1)} Mrd./Jahr)`,
    'r',
  );
}

// ─── 3. Institutionen ────────────────────────────────────────────────────────────

/** Stabilitätsrat: Herbstsitzung im Dezember */
export const STABILITAETSRAT_MONAT_IM_JAHR = 12;

/**
 * Der Stabilitätsrat überwacht seit 2020 die Einhaltung der Schuldenbremse durch den Bund.
 * Gegenüber dem Bund hat er keine Sanktionsmittel; seine Feststellung ist eine öffentliche
 * Mahnung mit geringer Medienwirkung.
 */
export function checkStabilitaetsrat(state: GameState, complexity: number, content?: ContentBundle): GameState {
  if (!featureActive(complexity, 'defizit_folgen') || !state.haushalt) return state;
  if (((state.month - 1) % 12) + 1 !== STABILITAETSRAT_MONAT_IM_JAHR) return state;
  if (state.defizitFolgen?.letzterStabilitaetsratMonat === state.month) return state;

  let s: GameState = {
    ...state,
    defizitFolgen: { ...(state.defizitFolgen ?? {}), letzterStabilitaetsratMonat: state.month },
  };
  const belastung = eigeneHaushaltsbelastung(state);
  if (belastung <= HAUSHALTSKRITIK_SCHWELLEN.deutlich) return s;
  s = adjustMedienKlimaGlobal(s, -1, complexity, content);
  return addLog(
    s,
    'Stabilitätsrat stellt fest: Der Bund hält die Vorgaben der Schuldenbremse strukturell nicht ein',
    'r',
  );
}

/** Nominales BIP in Mrd. (Deutschland 2026 rund 4.500 Mrd.) */
export const BIP_MRD = 4500;
/** Defizit von Ländern, Kommunen und Sozialversicherungen in Mrd. (Annahme, konstant) */
export const DEFIZIT_UEBRIGE_EBENEN_MRD = 70;
/** Referenzwert des Stabilitäts- und Wachstumspakts (Art. 126 AEUV): 3 % des BIP */
export const EU_DEFIZIT_REFERENZWERT = 3;
/** Frühjahrsprognose der Kommission im Mai: dann Prüfung des Vorjahresdefizits */
export const EU_DEFIZITPRUEFUNG_MONAT_IM_JAHR = 5;

/** Geschätzte gesamtstaatliche Defizitquote in % des BIP (positiv = Defizit) */
export function gesamtstaatlicheDefizitquote(haushalt: Pick<Haushalt, 'saldo'>): number {
  return ((-haushalt.saldo + DEFIZIT_UEBRIGE_EBENEN_MRD) / BIP_MRD) * 100;
}

/**
 * EU-Defizitverfahren (Stufe 3+): Eröffnung, Verschärfung bei fortbestehender Überschreitung,
 * Einstellung bei Korrektur. Geldbußen sieht der Vertrag vor, die Kommission hat sie aber nie
 * verhängt; daher wirken die Stufen über Medienklima und die Haltung der Kommission (EU-Klima).
 */
export function checkEUDefizitverfahren(state: GameState, complexity: number, content?: ContentBundle): GameState {
  if (!featureActive(complexity, 'eu_klima') || !state.haushalt) return state;
  if (((state.month - 1) % 12) + 1 !== EU_DEFIZITPRUEFUNG_MONAT_IM_JAHR) return state;
  if (state.month < 12) return state; // erst nach dem ersten vollen Haushaltsjahr
  const df = state.defizitFolgen ?? {};
  if (df.letzteEUPruefungMonat === state.month) return state;

  const quote = gesamtstaatlicheDefizitquote(state.haushalt);
  const ueber = quote > EU_DEFIZIT_REFERENZWERT;
  const stufe = df.euDefizitverfahrenStufe ?? 0;
  let s: GameState = { ...state, defizitFolgen: { ...df, letzteEUPruefungMonat: state.month } };
  const q = quote.toFixed(1).replace('.', ',');

  if (ueber) {
    const neueStufe = Math.min(2, stufe + 1);
    s = { ...s, defizitFolgen: { ...s.defizitFolgen, euDefizitverfahrenStufe: neueStufe } };
    s = adjustMedienKlimaGlobal(s, neueStufe === 1 ? -4 : -5, complexity, content);
    s = verschlechtereEUKlima(s, neueStufe === 1 ? 5 : 8);
    return addLog(
      s,
      neueStufe === 1
        ? `EU-Kommission eröffnet Defizitverfahren gegen Deutschland (Defizit ${q} % des BIP, Referenzwert 3 %)`
        : `EU-Defizitverfahren verschärft: Deutschland hat das Defizit nicht korrigiert (${q} % des BIP)`,
      'r',
    );
  }
  if (stufe > 0) {
    s = { ...s, defizitFolgen: { ...s.defizitFolgen, euDefizitverfahrenStufe: 0 } };
    s = adjustMedienKlimaGlobal(s, 2, complexity, content);
    return addLog(s, `EU-Kommission stellt Defizitverfahren ein (Defizit ${q} % des BIP)`, 'g');
  }
  return s;
}

/** Senkt das EU-Klima in allen Politikfeldern (Haltung der Kommission gegenüber der Regierung) */
function verschlechtereEUKlima(state: GameState, delta: number): GameState {
  const eu = state.eu;
  if (!eu?.klima || Object.keys(eu.klima).length === 0) return state;
  const klima: Record<string, number> = {};
  for (const [feld, wert] of Object.entries(eu.klima)) klima[feld] = clamp(wert - delta, 0, 100);
  return { ...state, eu: { ...eu, klima } };
}

/** Alle Defizit-Folgen eines Monats (Kritik, Stabilitätsrat, EU) */
export function tickDefizitFolgen(state: GameState, complexity: number, content?: ContentBundle): GameState {
  let s = checkHaushaltskritik(state, complexity, content);
  s = checkStabilitaetsrat(s, complexity, content);
  s = checkEUDefizitverfahren(s, complexity, content);
  return s;
}
