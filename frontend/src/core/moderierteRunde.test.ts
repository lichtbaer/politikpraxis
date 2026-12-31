import { describe, it, expect } from 'vitest';
import type { GameState } from './types';
import {
  beendeHalbzeitStopp,
  mitRunde,
  pruefeHalbzeitStopp,
  rundeAusLink,
  rundenPfad,
  RUNDEN_START_MAX,
  type ModerierteRunde,
} from './moderierteRunde';

const runde: ModerierteRunde = { stufe: 3, start: 4711, halbzeit: true };
const ausPfad = (pfad: string) => rundeAusLink(new URL(pfad, 'https://x.test').searchParams);
const state = (teil: Partial<GameState>) =>
  ({ month: 25, speed: 2, gameOver: false, activeEvent: null, moderierteRunde: runde, ...teil }) as GameState;

describe('Rundenlink (#563)', () => {
  it('übersteht Hin- und Rückweg', () => {
    for (const r of [runde, { ...runde, halbzeit: false }]) expect(ausPfad(rundenPfad(r))).toEqual(r);
  });

  it.each([
    '/runde',
    '/runde?stufe=2',
    '/runde?start=5',
    '/runde?stufe=5&start=5',
    '/runde?stufe=0&start=5',
    '/runde?stufe=2&start=0',
    `/runde?stufe=2&start=${RUNDEN_START_MAX + 1}`,
    '/runde?stufe=2&start=1.5',
    '/runde?stufe=2&start=abc',
  ])('weist %s zurück', (pfad) => {
    expect(ausPfad(pfad)).toBeNull();
  });
});

describe('Halbzeit-Stopp', () => {
  it('hält genau einmal nach Monat 24 an und setzt danach fort', () => {
    expect(pruefeHalbzeitStopp(state({ month: 24 })).speed).toBe(2);
    const halt = pruefeHalbzeitStopp(state({}));
    expect(halt).toMatchObject({ speed: 0, speedBeforePause: 2, moderierteRunde: { halbzeitStopp: 'aktiv' } });
    const weiter = beendeHalbzeitStopp(halt);
    expect(weiter).toMatchObject({ speed: 2, moderierteRunde: { halbzeitStopp: 'erledigt' } });
    const spaeter = { ...weiter, month: 26 };
    expect(pruefeHalbzeitStopp(spaeter)).toBe(spaeter);
  });

  it('bleibt pausiert, solange ein Ereignis auf Antwort wartet', () => {
    const halt = pruefeHalbzeitStopp(
      state({ speed: 0, speedBeforePause: 1, activeEvent: { id: 'e' } as GameState['activeEvent'] }),
    );
    expect(beendeHalbzeitStopp(halt)).toMatchObject({ speed: 0, speedBeforePause: 1 });
  });

  it('entfällt ohne Einstellung, ohne Runde und nach Spielende', () => {
    for (const s of [
      state({ moderierteRunde: { ...runde, halbzeit: false } }),
      state({ moderierteRunde: undefined }),
      state({ gameOver: true }),
    ]) expect(pruefeHalbzeitStopp(s)).toBe(s);
  });
});

describe('Spielstand', () => {
  it('legt Zufallsstart und Ratsvorsitz fest', () => {
    const eu = { ratsvorsitzStartMonat: 6 } as GameState['eu'];
    const s = mitRunde(state({ eu, moderierteRunde: undefined }), runde);
    expect(s).toMatchObject({ rngSeed: 4711, eu: { ratsvorsitzStartMonat: 30 }, moderierteRunde: runde });
  });
});

