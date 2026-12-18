import { describe, it, expect } from 'vitest';
import {
  isEinspruchsgesetz,
  executeBundesratVote,
  ueberstimmeBReinspruch,
} from './bundesrat';
import type { GameState, BundesratFraktion, Law } from '../../types';
import { createInitialState } from '../../state';
import { DEFAULT_CONTENT } from '../../../data/defaults/scenarios';
import { SIM_CONTENT } from '../../simulation/testContent';

function makeState(overrides: Partial<GameState> = {}): GameState {
  const base = createInitialState(DEFAULT_CONTENT, 4);
  return { ...base, pk: 50, month: 10, ...overrides };
}

function makeFraktion(overrides: Partial<BundesratFraktion> = {}): BundesratFraktion {
  return {
    id: 'koalitionstreue',
    name: 'Koalitionstreue',
    sprecher: { name: 'Sprecher', partei: 'P', land: 'NW', initials: 'SP', color: '#000', bio: 'bio' },
    laender: ['NW', 'BW', 'NI', 'HH', 'HB'],
    basisBereitschaft: 45,
    beziehung: 50,
    tradeoffPool: [{ id: 't1', label: 'T1', desc: 'D', effect: { hh: -0.1 }, charMood: {} }],
    ...overrides,
  };
}

function makeLaw(overrides: Partial<Law> = {}): Law {
  return {
    id: 'test_law',
    titel: 'Test',
    kurz: 'TL',
    desc: '',
    tags: ['bund', 'land'],
    status: 'bt_passed',
    ja: 55,
    nein: 45,
    effekte: { hh: -0.2 },
    lag: 4,
    expanded: false,
    route: null,
    rprog: 0,
    rdur: 0,
    blockiert: null,
    ...overrides,
  };
}

describe('isEinspruchsgesetz', () => {
  it('gibt true zurück wenn zustimmungspflichtig === false', () => {
    expect(isEinspruchsgesetz({ zustimmungspflichtig: false })).toBe(true);
  });

  it('gibt false zurück wenn zustimmungspflichtig === true', () => {
    expect(isEinspruchsgesetz({ zustimmungspflichtig: true })).toBe(false);
  });

  it('ohne Angabe: land-Gesetz → Zustimmungsgesetz, reines Bundesgesetz → Einspruchsgesetz (Art. 77 GG)', () => {
    expect(isEinspruchsgesetz({ tags: ['bund', 'land'] })).toBe(false);
    expect(isEinspruchsgesetz({ tags: ['bund'] })).toBe(true);
    expect(isEinspruchsgesetz({})).toBe(true);
  });
});

describe('executeBundesratVote — Einspruch vs. Zustimmung', () => {
  // Blockade-Szenario: alle Fraktionen lehnen ab (niedrige Bereitschaft)
  const lowFraktionen: BundesratFraktion[] = [
    makeFraktion({ id: 'koalitionstreue', basisBereitschaft: 10, laender: ['NW', 'NI', 'HH', 'HB', 'SH'] }),
    makeFraktion({ id: 'pragmatische_mitte', basisBereitschaft: 10, laender: ['RP', 'SL', 'BE', 'HE', 'TH', 'SN'] }),
    makeFraktion({ id: 'konservativer_block', basisBereitschaft: 10, laender: ['BY', 'BW', 'ST'] }),
    makeFraktion({ id: 'ostblock', basisBereitschaft: 10, laender: ['BB', 'MV'] }),
  ];

  it('Zustimmungsgesetz: Blockade setzt status auf blockiert', () => {
    const law = makeLaw({ zustimmungspflichtig: true });
    const state = makeState({
      gesetze: [law],
      bundesratFraktionen: lowFraktionen,
    });
    const result = executeBundesratVote(state, 'test_law', { milieus: [], complexity: 4 });
    const resultLaw = result.gesetze.find(g => g.id === 'test_law');
    expect(resultLaw?.status).toBe('blockiert');
    expect(resultLaw?.blockiert).toBe('bundesrat');
  });

  it('Einspruchsgesetz: Nein-Mehrheit → Bundesrat ruft zuerst den Vermittlungsausschuss an (Art. 77 Abs. 3 GG)', () => {
    const law = makeLaw({ zustimmungspflichtig: false });
    const state = makeState({
      gesetze: [law],
      bundesratFraktionen: lowFraktionen,
    });
    const result = executeBundesratVote(state, 'test_law', { milieus: [], complexity: 4 });
    const resultLaw = result.gesetze.find(g => g.id === 'test_law');
    expect(resultLaw?.status).toBe('bt_passed');
    expect(result.vermittlungAktiv?.test_law).toBeGreaterThan(state.month);
    expect(result.vermittlungAnrufer?.test_law).toBeDefined();
  });

  it('Einspruchsgesetz: nach abgeschlossenem Vermittlungsverfahren setzt Nein-Mehrheit status auf br_einspruch', () => {
    const law = makeLaw({ zustimmungspflichtig: false, vermittlungAbgeschlossen: true });
    const state = makeState({
      gesetze: [law],
      bundesratFraktionen: lowFraktionen,
    });
    const result = executeBundesratVote(state, 'test_law', { milieus: [], complexity: 4 });
    const resultLaw = result.gesetze.find(g => g.id === 'test_law');
    expect(resultLaw?.status).toBe('br_einspruch');
    expect(resultLaw?.brEinspruchEingelegt).toBe(true);
    // 16/16 Länder dagegen ≥ 11 → Einspruch mit Zweidrittelmehrheit
    expect(resultLaw?.brEinspruchQualifiziert).toBe(true);
  });

  it('Einspruchsgesetz: knappe Nein-Mehrheit (9 von 16) → einfacher Einspruch', () => {
    const fraktionen: BundesratFraktion[] = [
      makeFraktion({ id: 'koalitionstreue', basisBereitschaft: 90, laender: ['NW', 'NI', 'HH', 'HB', 'SH', 'RP', 'SL'] }),
      makeFraktion({ id: 'pragmatische_mitte', basisBereitschaft: 10, laender: ['BE', 'HE', 'TH', 'SN'] }),
      makeFraktion({ id: 'konservativer_block', basisBereitschaft: 10, laender: ['BY', 'BW', 'ST'] }),
      makeFraktion({ id: 'ostblock', basisBereitschaft: 10, laender: ['BB', 'MV'] }),
    ];
    const law = makeLaw({ zustimmungspflichtig: false, vermittlungAbgeschlossen: true });
    const state = makeState({ gesetze: [law], bundesratFraktionen: fraktionen });
    const result = executeBundesratVote(state, 'test_law', { milieus: [], complexity: 4 });
    const resultLaw = result.gesetze.find(g => g.id === 'test_law');
    expect(resultLaw?.status).toBe('br_einspruch');
    expect(resultLaw?.brEinspruchQualifiziert).toBe(false);
  });

  it('Einspruchsgesetz: 8:8 — keine Mehrheit für den Einspruch → Gesetz kommt zustande', () => {
    const fraktionen: BundesratFraktion[] = [
      makeFraktion({ id: 'koalitionstreue', basisBereitschaft: 90, laender: ['NW', 'NI', 'HH', 'HB', 'SH', 'RP', 'SL', 'BE'] }),
      makeFraktion({ id: 'pragmatische_mitte', basisBereitschaft: 10, laender: ['HE', 'TH', 'SN'] }),
      makeFraktion({ id: 'konservativer_block', basisBereitschaft: 10, laender: ['BY', 'BW', 'ST'] }),
      makeFraktion({ id: 'ostblock', basisBereitschaft: 10, laender: ['BB', 'MV'] }),
    ];
    const einspruch = makeLaw({ zustimmungspflichtig: false });
    const resultE = executeBundesratVote(
      makeState({ gesetze: [einspruch], bundesratFraktionen: fraktionen }), 'test_law', { milieus: [], complexity: 4 },
    );
    expect(resultE.gesetze[0].status).toBe('beschlossen');
    // Dasselbe Ergebnis verfehlt beim Zustimmungsgesetz die nötigen 9 Ja-Stimmen
    const zustimmung = makeLaw({ zustimmungspflichtig: true });
    const resultZ = executeBundesratVote(
      makeState({ gesetze: [zustimmung], bundesratFraktionen: fraktionen }), 'test_law', { milieus: [], complexity: 4 },
    );
    expect(resultZ.gesetze[0].status).toBe('blockiert');
  });

  it('Einspruch nur aktiv bei Feature einspruch_vs_zustimmung (Stufe 2+)', () => {
    const law = makeLaw({ zustimmungspflichtig: false });
    const state = makeState({
      gesetze: [law],
      bundesratFraktionen: lowFraktionen,
    });
    // Stufe 1: Feature nicht aktiv → blockiert statt br_einspruch
    const result = executeBundesratVote(state, 'test_law', { milieus: [], complexity: 1 });
    const resultLaw = result.gesetze.find(g => g.id === 'test_law');
    expect(resultLaw?.status).toBe('blockiert');
  });

  it('Mehrheit im Bundesrat → beschlossen (egal ob Einspruch oder Zustimmung)', () => {
    const highFraktionen: BundesratFraktion[] = [
      makeFraktion({ id: 'koalitionstreue', basisBereitschaft: 90, laender: ['NW', 'NI', 'HH', 'HB', 'SH'] }),
      makeFraktion({ id: 'pragmatische_mitte', basisBereitschaft: 90, laender: ['RP', 'SL', 'BE', 'HE', 'TH', 'SN'] }),
      makeFraktion({ id: 'konservativer_block', basisBereitschaft: 10, laender: ['BY', 'BW', 'ST'] }),
      makeFraktion({ id: 'ostblock', basisBereitschaft: 10, laender: ['BB', 'MV'] }),
    ];
    const law = makeLaw({ zustimmungspflichtig: false });
    const state = makeState({
      gesetze: [law],
      bundesratFraktionen: highFraktionen,
    });
    const result = executeBundesratVote(state, 'test_law', { milieus: [], complexity: 4 });
    const resultLaw = result.gesetze.find(g => g.id === 'test_law');
    expect(resultLaw?.status).toBe('beschlossen');
  });
});

describe('ueberstimmeBReinspruch', () => {
  it('überstimmt bei br_einspruch + ausreichend PK + ja > 50%', () => {
    const law = makeLaw({ status: 'br_einspruch', ja: 55, zustimmungspflichtig: false });
    const state = makeState({
      gesetze: [law],
      pk: 30,
    });
    const result = ueberstimmeBReinspruch(state, 'test_law');
    const resultLaw = result.gesetze.find(g => g.id === 'test_law');
    expect(resultLaw?.status).toBe('beschlossen');
    expect(result.pk).toBe(30 - 15); // EINSPRUCH_UEBERSTIMMUNG_PK
  });

  it('scheitert bei ja <= 50%', () => {
    const law = makeLaw({ status: 'br_einspruch', ja: 48, zustimmungspflichtig: false });
    const state = makeState({
      gesetze: [law],
      pk: 30,
    });
    const result = ueberstimmeBReinspruch(state, 'test_law');
    const resultLaw = result.gesetze.find(g => g.id === 'test_law');
    expect(resultLaw?.status).toBe('br_einspruch'); // unchanged
    expect(result.pk).toBe(30); // PK not deducted
  });

  it('qualifizierter Einspruch (2/3 im BR): Zurückweisung braucht 2/3 im Bundestag', () => {
    const knapp = makeLaw({ status: 'br_einspruch', ja: 60, zustimmungspflichtig: false, brEinspruchQualifiziert: true });
    const r1 = ueberstimmeBReinspruch(makeState({ gesetze: [knapp], pk: 30 }), 'test_law');
    expect(r1.gesetze[0].status).toBe('br_einspruch');
    expect(r1.pk).toBe(30);
    const breit = makeLaw({ status: 'br_einspruch', ja: 68, zustimmungspflichtig: false, brEinspruchQualifiziert: true });
    const r2 = ueberstimmeBReinspruch(makeState({ gesetze: [breit], pk: 30 }), 'test_law');
    expect(r2.gesetze[0].status).toBe('beschlossen');
  });

  it('scheitert bei zu wenig PK', () => {
    const law = makeLaw({ status: 'br_einspruch', ja: 55, zustimmungspflichtig: false });
    const state = makeState({
      gesetze: [law],
      pk: 5,
    });
    const result = ueberstimmeBReinspruch(state, 'test_law');
    expect(result.pk).toBe(5); // unchanged
  });

  it('nur bei br_einspruch status (nicht bei blockiert)', () => {
    const law = makeLaw({ status: 'blockiert', ja: 55, blockiert: 'bundesrat' });
    const state = makeState({
      gesetze: [law],
      pk: 30,
    });
    const result = ueberstimmeBReinspruch(state, 'test_law');
    expect(result).toBe(state); // unchanged
  });
});

describe('#278: Einspruchsgesetze im echten Content-Katalog erreichbar', () => {
  const findLaw = (id: string) => {
    const law = SIM_CONTENT.laws.find((l) => l.id === id);
    if (!law) throw new Error(`Testfixture-Gesetz "${id}" nicht gefunden`);
    return law;
  };

  it('mietrecht und katastrophenschutz sind Einspruchsgesetze (land-Tag, zustimmungspflichtig: false)', () => {
    expect(findLaw('mietrecht').tags).toContain('land');
    expect(isEinspruchsgesetz(findLaw('mietrecht'))).toBe(true);
    expect(findLaw('katastrophenschutz').tags).toContain('land');
    expect(isEinspruchsgesetz(findLaw('katastrophenschutz'))).toBe(true);
  });

  it('wb und bp bleiben Zustimmungsgesetze (echte Blockade, kein Überstimmungspfad)', () => {
    expect(findLaw('wb').tags).toContain('land');
    expect(isEinspruchsgesetz(findLaw('wb'))).toBe(false);
    expect(findLaw('bp').tags).toContain('land');
    expect(isEinspruchsgesetz(findLaw('bp'))).toBe(false);
  });

  it('Blockade eines Einspruchsgesetzes aus dem echten Katalog führt zu br_einspruch statt endgültiger Blockade', () => {
    const law = { ...findLaw('mietrecht'), status: 'bt_passed' as const, ja: 55, nein: 45, vermittlungAbgeschlossen: true };
    const lowFraktionen: BundesratFraktion[] = [
      makeFraktion({ id: 'koalitionstreue', basisBereitschaft: 5, laender: ['NW', 'NI', 'HH', 'HB', 'SH'] }),
      makeFraktion({ id: 'pragmatische_mitte', basisBereitschaft: 5, laender: ['RP', 'SL', 'BE', 'HE', 'TH', 'SN'] }),
      makeFraktion({ id: 'konservativer_block', basisBereitschaft: 5, laender: ['BY', 'BW', 'ST'] }),
      makeFraktion({ id: 'ostblock', basisBereitschaft: 5, laender: ['BB', 'MV'] }),
    ];
    const state = makeState({ gesetze: [law], bundesratFraktionen: lowFraktionen });
    const result = executeBundesratVote(state, law.id, { milieus: [], complexity: 4 });
    const resultLaw = result.gesetze.find((g) => g.id === law.id);
    expect(resultLaw?.status).toBe('br_einspruch');
  });
});
