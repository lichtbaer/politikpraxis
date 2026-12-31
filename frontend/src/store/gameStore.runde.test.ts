import { describe, it, expect, beforeEach } from 'vitest';
import { useGameStore } from './gameStore';
import { gemerkteRunde } from '../services/rundenSession';
import { validateGameState } from '../core/state';
import type { GameState } from '../core/types';
import type { ModerierteRunde } from '../core/moderierteRunde';

const RUNDE: ModerierteRunde = { stufe: 4, start: 4711, halbzeit: false };
const store = () => useGameStore.getState();

function starte(runde: ModerierteRunde | null) {
  store().resetGame();
  store().setComplexity(4);
  store().setRunde(runde);
  store().init();
  store().startGame();
}

/** Spielt ohne Eingaben; Ereignisse werden mit der ersten Option beantwortet. */
function spiele(monate: number): GameState {
  for (let i = 0; i < monate; i++) {
    const { activeEvent } = store().state;
    if (activeEvent) store().doResolveEvent(activeEvent, activeEvent.choices[0]);
    store().setSpeed(1);
    store().gameTick();
  }
  return store().state;
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

describe('Moderierte Runde im Store (#563)', () => {
  it('gleicher Link und gleiche Entscheidungen ergeben dieselbe Partie', () => {
    starte(RUNDE);
    const pool = store().state.activeEventPool;
    const a = spiele(20);
    starte({ ...RUNDE, start: 99 });
    const anders = spiele(20);
    starte(RUNDE);
    expect(store().state.activeEventPool).toEqual(pool);
    const b = spiele(20);
    expect(b).toEqual(a);
    expect(anders.kpi).not.toEqual(a.kpi);
  });

  it('hält nach Monat 24 an und geht per Knopf weiter', () => {
    starte({ ...RUNDE, halbzeit: true });
    while (store().state.moderierteRunde?.halbzeitStopp !== 'aktiv' && store().state.month < 30) spiele(1);
    expect(store().state).toMatchObject({ month: 25, speed: 0 });
    store().doHalbzeitWeiter();
    expect(store().state.moderierteRunde?.halbzeitStopp).toBe('erledigt');
  });

  it('übersteht Speichern und Laden, ungültige Werte entfallen', () => {
    starte(RUNDE);
    const roh = JSON.parse(JSON.stringify(store().state));
    expect(validateGameState(roh).moderierteRunde).toEqual(RUNDE);
    expect(validateGameState({ ...roh, moderierteRunde: { stufe: 9 } }).moderierteRunde).toBeUndefined();
  });

  it('merkt die Runde für ein Neuladen und vergisst sie mit dem Zurücksetzen', () => {
    starte(RUNDE);
    expect(gemerkteRunde()).toEqual(RUNDE);
    store().resetGame();
    expect(gemerkteRunde()).toBeNull();
    starte(null);
    expect(store().state.moderierteRunde).toBeUndefined();
  });
});
