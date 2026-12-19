/**
 * #456: „Erster Durchgang“ (Art. 76 Abs. 2 GG). Bringt die Bundesregierung ein
 * zustimmungspflichtiges Gesetz ein, gibt der Bundesrat eine Stellungnahme ab. Im Spiel ist sie
 * ein Frühwarn-Signal: eine grobe Tendenz, abgeleitet aus derselben Mehrheitsberechnung wie die
 * spätere Abstimmung (`calcBundesratMehrheit`), aber mit Unschärfe. Bis zur Abstimmung kann der
 * Spieler die Lage noch drehen (Lobbying, Trade-offs, Ländergespräche).
 */
import type { GameState, Law } from '../../types';
import { addLog } from '../../log';
import { calcBundesratMehrheit, bundesratNutztLandgewichte } from './bundesrat';
import { BR_QUOREN_LAENDER, BR_QUOREN_STIMMEN, istVerfassungsaendernd } from './gesetzgebungsverfahren';

export type BundesratStellungnahmeTendenz = 'wohlwollend' | 'kritisch' | 'ablehnend';

/** Maximale Unschärfe auf den Ja-Anteil (± Anteil der Gesamtstimmen) */
export const STELLUNGNAHME_UNSCHAERFE = 0.08;
/** Abstand zum Quorum, ab dem die Stellungnahme eindeutig ausfällt (wohlwollend bzw. ablehnend) */
export const STELLUNGNAHME_BAND = 0.06;

/** Gesamtstimmen im Bundesrat (69 nach Landgewichten, sonst 16 Länder) */
function gesamtStimmen(state: GameState): number {
  return bundesratNutztLandgewichte(state)
    ? state.bundesrat.reduce((s, l) => s + (l.stimmgewicht ?? l.votes), 0) || 69
    : 16;
}

/**
 * Deterministische Unschärfe −1…1 je Gesetz und Partie (FNV-1a über Gesetz-ID und Seed).
 * Bewusst ohne `nextRandom`: Die Stellungnahme verändert so den Zufallsstrom der Engine nicht,
 * und dieselbe Partie liefert reproduzierbar dieselbe Stellungnahme.
 */
export function stellungnahmeRauschen(lawId: string, seed: number): number {
  let h = 0x811c9dc5 ^ (seed >>> 0);
  const s = `${lawId}#${seed}`;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return (h / 0xffffffff) * 2 - 1;
}

/** Ordnet einen (verrauschten) Ja-Anteil gegenüber dem Quorum einer Tendenz zu. */
export function tendenzAusAnteil(jaAnteil: number, quorumAnteil: number): BundesratStellungnahmeTendenz {
  if (jaAnteil >= quorumAnteil + STELLUNGNAHME_BAND) return 'wohlwollend';
  if (jaAnteil >= quorumAnteil - STELLUNGNAHME_BAND) return 'kritisch';
  return 'ablehnend';
}

/** Tendenz der Stellungnahme für ein Gesetz im aktuellen Stand (ohne den State zu ändern). */
export function berechneBundesratStellungnahme(state: GameState, lawId: string): BundesratStellungnahmeTendenz | null {
  const law = state.gesetze.find((g) => g.id === lawId);
  if (!law) return null;
  const gesamt = gesamtStimmen(state);
  const quoren = bundesratNutztLandgewichte(state) ? BR_QUOREN_STIMMEN : BR_QUOREN_LAENDER;
  const quorum = istVerfassungsaendernd(law) ? quoren.zweiDrittel : quoren.mehrheit;
  const { ja } = calcBundesratMehrheit(state, lawId);
  const anteil = ja / gesamt + stellungnahmeRauschen(lawId, state.rngSeed ?? 0) * STELLUNGNAHME_UNSCHAERFE;
  return tendenzAusAnteil(anteil, quorum / gesamt);
}

const LOG_KEY: Record<BundesratStellungnahmeTendenz, string> = {
  wohlwollend: 'game:bundesrat.logStellungnahmeWohlwollend',
  kritisch: 'game:bundesrat.logStellungnahmeKritisch',
  ablehnend: 'game:bundesrat.logStellungnahmeAblehnend',
};
const LOG_TYP: Record<BundesratStellungnahmeTendenz, string> = { wohlwollend: 'g', kritisch: 'warn', ablehnend: 'r' };

/** Hält die Stellungnahme am Gesetz fest und schreibt sie ins Log. */
export function gibBundesratStellungnahmeAb(state: GameState, law: Law): GameState {
  const tendenz = berechneBundesratStellungnahme(state, law.id);
  if (!tendenz) return state;
  const gesetze = state.gesetze.map((g) =>
    g.id === law.id ? { ...g, brStellungnahme: { tendenz, monat: state.month } } : g,
  );
  return addLog({ ...state, gesetze }, LOG_KEY[tendenz], LOG_TYP[tendenz], {
    kurz: law.kurz,
  });
}
