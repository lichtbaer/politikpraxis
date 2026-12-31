import type { GameState, LogEntry } from './types';

/** Zeitangabe im Ereignisprotokoll — einheitlich, weil das Protokoll danach gruppiert. */
export function logZeit(month: number): string {
  return `Monat ${month}`;
}

export function addLog(
  state: GameState,
  msg: string,
  type: string,
  params?: Record<string, string | number>,
): GameState {
  const time = logZeit(state.month);
  const entry: LogEntry = params ? { time, msg, type, params } : { time, msg, type };
  const log = [entry, ...state.log].slice(0, 60);
  return { ...state, log };
}
