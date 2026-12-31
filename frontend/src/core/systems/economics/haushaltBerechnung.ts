/**
 * Reine Haushaltsberechnungen (ohne Seiteneffekte) — SMA-404: von wirtschaft.ts nutzbar ohne Zyklus zu haushalt.ts.
 */
import type { GameState, Haushalt } from '../../types';
import { featureActive } from '../features';
import { haushaltsposten, istHaushaltswirksam } from '../../gesetzHaushalt';
import {
  EINNAHMEN_BASIS,
  PFLICHTAUSGABEN_BASIS,
  EINNAHMEN_AL_REFERENZ,
  EINNAHMEN_AL_KOEFFIZIENT,
  EINNAHMEN_KONJUNKTUR_KOEFFIZIENT,
} from '../../constants';

export function berechneEinnahmen(state: GameState): number {
  const haushalt = state.haushalt;
  if (!haushalt) return EINNAHMEN_BASIS;

  const alFaktor = 1 - (state.kpi.al - EINNAHMEN_AL_REFERENZ) * EINNAHMEN_AL_KOEFFIZIENT;
  const wirtFaktor = 1 + haushalt.konjunkturIndex * EINNAHMEN_KONJUNKTUR_KOEFFIZIENT;
  const steuerpolitikFaktor = haushalt.steuerpolitikModifikator;

  return Math.round(EINNAHMEN_BASIS * alFaktor * wirtFaktor * steuerpolitikFaktor);
}

export function berechnePflichtausgaben(state: GameState): number {
  let basis = PFLICHTAUSGABEN_BASIS;
  if (state.kpi.al > 6) {
    basis += (state.kpi.al - 6) * 2;
  }
  for (const g of state.gesetze) {
    if (g.pflichtausgaben_delta && istHaushaltswirksam(state, g)) basis += haushaltsposten(g).pflichtausgaben;
  }
  basis += zinslastFuerPflichtausgaben(state);
  return Math.round(basis);
}

// #526: Zinslast auf neue Schulden (Erläuterung in defizitFolgen.ts)
/**
 * Zinssatz für neue Bundesschulden: Rendite der 10-jährigen Bundesanleihe, Dezember 2026 rund
 * 3,3 % (Bundesbank, Kapitalmarktstatistik). Kein Risikoaufschlag nach Defizithöhe: Bundesanleihen
 * gelten als sicherer Hafen, ein Aufschlag in spielrelevanter Größe wäre nicht realistisch.
 */
export const ZINSSATZ_NEUVERSCHULDUNG = 0.033;

/**
 * Jährliche Zinsen auf die seit Legislaturbeginn aufgelaufenen neuen Schulden in Mrd.
 * Grundlage ist der kumulierte Saldo (wird jährlich fortgeschrieben). Die Zinsen auf den
 * Altbestand stecken bereits in PFLICHTAUSGABEN_BASIS.
 */
export function zinsenNeuverschuldung(haushalt: Pick<Haushalt, 'saldoKumulativ'> | undefined): number {
  if (!haushalt) return 0;
  const neueSchulden = Math.max(0, -(haushalt.saldoKumulativ ?? 0));
  return Math.round(neueSchulden * ZINSSATZ_NEUVERSCHULDUNG * 10) / 10;
}

/** Zinslast, die in die Pflichtausgaben eingeht (ab Stufe 2, sonst 0). */
export function zinslastFuerPflichtausgaben(state: GameState): number {
  const complexity = state.complexity ?? 4;
  if (!featureActive(complexity, 'defizit_folgen')) return 0;
  return zinsenNeuverschuldung(state.haushalt);
}
