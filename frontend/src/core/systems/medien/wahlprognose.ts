import type { GameState, ContentBundle } from '../../types';
import { featureActive } from '../features';
import { AMTSABNUTZUNG_MAX_BY_COMPLEXITY, LEGISLATUR_MONATE, MILIEU_TO_ZUST } from '../../constants';

/**
 * Amtsabnutzung in Prozentpunkten für einen Monat: wächst linear von 0 auf
 * AMTSABNUTZUNG_MAX_BY_COMPLEXITY[stufe] bis zum Legislaturende (gerundet auf 0,1).
 */
export function amtsabnutzung(month: number, complexity: number): number {
  const max = AMTSABNUTZUNG_MAX_BY_COMPLEXITY[complexity] ?? 0;
  if (max <= 0 || !Number.isFinite(month)) return 0;
  const anteil = Math.max(0, Math.min(1, month / LEGISLATUR_MONATE));
  return Math.round(max * anteil * 10) / 10;
}

/**
 * Berechnet Wahlprognose (zust.g) aus gewichteter Milieu-Zustimmung.
 * Stufe 1: alte Formel (zust.arbeit/mitte/prog) — wird von recalcApproval geliefert.
 * Stufe 2+: gewichtete Milieu-Zustimmung mit Gewicht × Basisbeteiligung, abzüglich
 *   Amtsabnutzung (`amtsabnutzung`). Auf Stufe 1 zieht die Engine die Amtsabnutzung direkt
 *   von zust.g ab (siehe engine.ts, zustimmungBlock) — hier also kein zweiter Abzug.
 */
export function berechneWahlprognose(
  state: GameState,
  content: ContentBundle,
  complexity: number,
): number {
  return Math.round(berechneWahlprognoseRoh(state, content, complexity));
}

/**
 * #270: Wie {@link berechneWahlprognose}, aber ungerundet — für die Ursachen-Zerlegung der
 * Monatszusammenfassung, damit Rundungsrauschen keine Scheinursachen erzeugt.
 */
export function berechneWahlprognoseRoh(
  state: GameState,
  content: ContentBundle,
  complexity: number,
): number {
  const milieus = content.milieus ?? [];
  if (!featureActive(complexity, 'milieus_voll') || milieus.length === 0) {
    return state.zust.g;
  }

  const visibleMilieus = milieus.filter((m) => m.min_complexity <= complexity);
  if (visibleMilieus.length === 0) return state.zust.g;

  let summe = 0;
  let gewichtGesamt = 0;

  for (const m of visibleMilieus) {
    const zustimmung = state.milieuZustimmung?.[m.id] ?? state.zust[MILIEU_TO_ZUST[m.id] ?? 'mitte'] ?? 50;
    const gewicht = (m.gewicht ?? 14) / 100;
    const mobilisierung = (m.basisbeteiligung ?? 70) / 100;
    const w = gewicht * mobilisierung;
    summe += zustimmung * w;
    gewichtGesamt += w;
  }

  if (gewichtGesamt <= 0) return state.zust.g;
  const roh = summe / gewichtGesamt - amtsabnutzung(state.month, complexity);
  return Math.max(0, Math.min(100, roh));
}
