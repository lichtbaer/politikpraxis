/**
 * #563: Moderierte Runde (Schule, Workshop, Hochschule). Alle Einstellungen stecken im Link;
 * es braucht weder Konto noch Klassencode noch Backend. Konzept: `docs/game-design/didaktik.md`.
 */
import type { GameState, SpeedLevel } from './types';

export interface ModerierteRunde {
  /** Komplexitätsstufe 1–4 */
  stufe: number;
  /** Zufallsstart (`rngSeed`): gleich für alle, damit Partien vergleichbar sind */
  start: number;
  /** Spiel hält nach Monat 24 für ein gemeinsames Zwischengespräch an */
  halbzeit: boolean;
}

export type ModerierteRundeState = ModerierteRunde & { halbzeitStopp?: 'aktiv' | 'erledigt' };

/** Bewusst kurz, damit sich die Zahl auch vorlesen und abtippen lässt */
export const RUNDEN_START_MAX = 999_999;
export const HALBZEIT_MONAT = 24;

const STUFEN = [1, 2, 3, 4];

/** Prüft Werte aus Link, Spielstand oder sessionStorage; `null` bei allem, was nicht passt. */
export function validiereRunde(raw: unknown): ModerierteRundeState | null {
  if (!raw || typeof raw !== 'object') return null;
  const { stufe, start, halbzeit, halbzeitStopp } = raw as Record<string, unknown>;
  if (typeof stufe !== 'number' || !STUFEN.includes(stufe)) return null;
  if (typeof start !== 'number' || !Number.isInteger(start) || start < 1 || start > RUNDEN_START_MAX) return null;
  return {
    stufe,
    start,
    halbzeit: halbzeit === true,
    ...((halbzeitStopp === 'aktiv' || halbzeitStopp === 'erledigt') && { halbzeitStopp }),
  };
}

const ganzzahl = (wert: string | null) => (wert && /^\d+$/.test(wert) ? Number(wert) : null);

export function rundeAusLink(params: URLSearchParams): ModerierteRunde | null {
  return validiereRunde({
    stufe: ganzzahl(params.get('stufe')),
    start: ganzzahl(params.get('start')),
    halbzeit: params.get('halbzeit') === '1',
  });
}

export function rundenPfad({ stufe, start, halbzeit }: ModerierteRunde): string {
  return `/runde?stufe=${stufe}&start=${start}${halbzeit ? '&halbzeit=1' : ''}`;
}

export function istGleicheRunde(a: ModerierteRunde, b: ModerierteRunde): boolean {
  return rundenPfad(a) === rundenPfad(b);
}

/**
 * Trägt die Runde in einen frischen Spielstand ein. Der Beginn der Ratspräsidentschaft wird
 * sonst mit `Math.random` gelost und hängt hier deshalb am Zufallsstart.
 */
export function mitRunde(state: GameState, { stufe, start, halbzeit }: ModerierteRunde): GameState {
  return {
    ...state,
    rngSeed: start,
    ...(state.eu?.ratsvorsitzStartMonat != null && {
      eu: { ...state.eu, ratsvorsitzStartMonat: start % 2 === 0 ? 6 : 30 },
    }),
    moderierteRunde: { stufe, start, halbzeit },
  };
}

/** Hält das Spiel einmalig an, sobald Monat 24 vorbei ist. Sonst unveränderter State. */
export function pruefeHalbzeitStopp(state: GameState): GameState {
  const runde = state.moderierteRunde;
  if (!runde?.halbzeit || runde.halbzeitStopp || state.gameOver || state.month <= HALBZEIT_MONAT) return state;
  return {
    ...state,
    moderierteRunde: { ...runde, halbzeitStopp: 'aktiv' },
    ...(state.speed !== 0 && { speed: 0 as SpeedLevel, speedBeforePause: state.speed }),
  };
}

/** Wartet noch ein Ereignis auf eine Antwort, bleibt das Spiel angehalten; dessen Auflösung setzt es fort. */
export function beendeHalbzeitStopp(state: GameState): GameState {
  if (state.moderierteRunde?.halbzeitStopp !== 'aktiv') return state;
  const wartet = state.activeEvent != null || state.aktivesStrukturEvent != null;
  return {
    ...state,
    moderierteRunde: { ...state.moderierteRunde, halbzeitStopp: 'erledigt' },
    ...(!wartet && { speed: state.speedBeforePause ?? 1, speedBeforePause: undefined }),
  };
}
