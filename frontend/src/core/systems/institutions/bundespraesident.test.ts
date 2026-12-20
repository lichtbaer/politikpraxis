import { describe, it, expect, vi, afterEach } from 'vitest';
import type { BundesratFraktion, GameState, Law } from '../../types';
import * as rng from '../../rng';
import { createInitialState } from '../../state';
import { DEFAULT_CONTENT } from '../../../data/defaults/scenarios';
import {
  AUSFERTIGUNG_MAX,
  NACHBESSERN_MONATE,
  NACHBESSERN_PK,
  NACHBESSERN_WIRKUNG,
  berechneEinlenkWahrscheinlichkeit,
  ausfertigungsWurf,
  berechneVerweigerungsWahrscheinlichkeit,
  pruefeAusfertigung,
} from './bundespraesident';
import { tickAusfertigung, wendeAusfertigungsReaktionAn } from './ausfertigung';
import { executeBundesratVote } from './bundesrat';
import { resolveEvent } from '../events/events';

function makeState(overrides: Partial<GameState> = {}): GameState {
  const base = createInitialState(DEFAULT_CONTENT, 4);
  return { ...base, pk: 50, month: 10, activeEvent: null, ...overrides };
}

function makeLaw(overrides: Partial<Law> = {}): Law {
  return {
    id: 'bp_law',
    titel: 'Strittiges Gesetz',
    kurz: 'SG',
    desc: '',
    tags: ['bund'],
    status: 'bt_passed',
    ja: 55,
    nein: 45,
    effekte: { zf: 2, hh: -1 },
    lag: 3,
    expanded: false,
    route: null,
    rprog: 0,
    rdur: 0,
    blockiert: null,
    brVoteMonth: 10,
    zustimmungspflichtig: false,
    ideologie: { wirtschaft: 0, gesellschaft: 90, staat: 0 },
    ...overrides,
  };
}

function makeFraktion(id: string, laender: string[]): BundesratFraktion {
  return {
    id,
    name: id,
    sprecher: { name: 'S', partei: 'P', land: laender[0], initials: 'S', color: '#000', bio: '' },
    laender,
    basisBereitschaft: 95,
    beziehung: 90,
    tradeoffPool: [],
  };
}

const ZUSTIMMENDE_FRAKTIONEN = [
  makeFraktion('a', ['NW', 'NI', 'HH', 'HB', 'SH']),
  makeFraktion('b', ['RP', 'SL', 'BE', 'HE', 'TH', 'SN']),
  makeFraktion('c', ['BY', 'BW', 'ST']),
  makeFraktion('d', ['BB', 'MV']),
];

/** Gesetz mit Status `ausfertigung` (Bundespräsident hat verweigert) */
function verweigerterState(overrides: Partial<GameState> = {}, law: Partial<Law> = {}): GameState {
  return makeState({ gesetze: [makeLaw({ status: 'ausfertigung', ...law })], ...overrides });
}

/** Partie-Seed, bei dem der Ausfertigungs-Wurf für bp_law in Monat 10 unter / über `schwelle` liegt */
function seedMitWurf(unter: boolean, schwelle = 0.05): number {
  for (let seed = 1; seed < 100_000; seed++) {
    const w = ausfertigungsWurf('bp_law', 10, seed);
    if (unter ? w < schwelle : w > 0.95) return seed;
  }
  throw new Error('kein Seed gefunden');
}
const SEED_VERWEIGERT = seedMitWurf(true);
const SEED_UNTERSCHREIBT = seedMitWurf(false);

afterEach(() => vi.restoreAllMocks());

describe('berechneVerweigerungsWahrscheinlichkeit', () => {
  it('ist 0 bis zur Schwelle (normale Gesetze werden nie gestoppt)', () => {
    expect(berechneVerweigerungsWahrscheinlichkeit(makeLaw({ ideologie: { wirtschaft: 30, gesellschaft: 0, staat: 0 } }))).toBe(0);
    expect(berechneVerweigerungsWahrscheinlichkeit(makeLaw({ ideologie: { wirtschaft: 60, gesellschaft: 0, staat: 0 } }))).toBe(0);
  });

  it('steigt quadratisch mit dem Verfassungsrisiko bis AUSFERTIGUNG_MAX', () => {
    const p = (x: number) => berechneVerweigerungsWahrscheinlichkeit(makeLaw({ ideologie: { wirtschaft: 0, gesellschaft: x, staat: 0 } }));
    expect(p(70)).toBeCloseTo(AUSFERTIGUNG_MAX * 0.0625);
    expect(p(80)).toBeCloseTo(AUSFERTIGUNG_MAX * 0.25);
    expect(p(100)).toBeCloseTo(AUSFERTIGUNG_MAX);
    expect(p(80)).toBeGreaterThan(p(70));
  });

  it('Grundgesetzänderungen sind gedämpft (Art. 79 Abs. 3 GG als Maßstab)', () => {
    const law = makeLaw({ verfassungsaendernd: true, ideologie: { wirtschaft: 0, gesellschaft: 100, staat: 0 } });
    expect(berechneVerweigerungsWahrscheinlichkeit(law)).toBe(0);
  });
});

describe('pruefeAusfertigung', () => {
  it('ist erst ab Stufe 4 aktiv', () => {
    const law = makeLaw();
    expect(pruefeAusfertigung(makeState({ gesetze: [law], rngSeed: SEED_VERWEIGERT }), law, 3)).toBeNull();
  });

  it('verbraucht keinen Engine-Zufall (Zufallsstrom bleibt unverändert)', () => {
    const spy = vi.spyOn(rng, 'nextRandom');
    const law = makeLaw();
    pruefeAusfertigung(makeState({ gesetze: [law], rngSeed: SEED_VERWEIGERT }), law, 4);
    pruefeAusfertigung(makeState({ gesetze: [law], rngSeed: SEED_UNTERSCHREIBT }), law, 4);
    expect(spy).not.toHaveBeenCalled();
  });

  it('unstrittige Gesetze werden auch bei niedrigstem Wurf ausgefertigt', () => {
    const law = makeLaw({ ideologie: { wirtschaft: 20, gesellschaft: 0, staat: 0 } });
    expect(pruefeAusfertigung(makeState({ gesetze: [law], rngSeed: SEED_VERWEIGERT }), law, 4)).toBeNull();
  });

  it('der Wurf ist deterministisch je Gesetz, Monat und Partie', () => {
    expect(ausfertigungsWurf('a', 5, 1)).toBe(ausfertigungsWurf('a', 5, 1));
    expect(ausfertigungsWurf('a', 5, 1)).not.toBe(ausfertigungsWurf('a', 6, 1));
    const w = ausfertigungsWurf('a', 5, 1);
    expect(w).toBeGreaterThanOrEqual(0);
    expect(w).toBeLessThan(1);
  });

  it('löst nicht aus, solange schon ein Event offen ist', () => {
    const law = makeLaw();
    const state = makeState({ gesetze: [law], rngSeed: SEED_VERWEIGERT, activeEvent: { id: 'x' } as GameState['activeEvent'] });
    expect(pruefeAusfertigung(state, law, 4)).toBeNull();
  });

  it('verweigert bei Wurf unter p: Status ausfertigung, Event mit drei Reaktionen', () => {
    const law = makeLaw();
    const s = pruefeAusfertigung(makeState({ gesetze: [law], rngSeed: SEED_VERWEIGERT }), law, 4)!;
    expect(s.gesetze[0].status).toBe('ausfertigung');
    expect(s.activeEvent?.id).toBe('bundespraesident_ausfertigung_bp_law');
    expect(s.activeEvent?.lawId).toBe('bp_law');
    expect(s.activeEvent?.choices.map(c => c.key)).toEqual(['nachbessern', 'organstreit', 'druck']);
    expect(s.activeEvent?.title).toContain('SG');
  });
});

describe('executeBundesratVote mit Bundespräsident', () => {
  it('verweigerte Ausfertigung: keine Wirkung, keine Haushaltskosten, kein Beschluss', () => {
    const state = makeState({ gesetze: [makeLaw({ kosten_laufend: 5 })], rngSeed: SEED_VERWEIGERT, bundesratFraktionen: ZUSTIMMENDE_FRAKTIONEN });
    const result = executeBundesratVote(state, 'bp_law', { milieus: [], complexity: 4 });
    expect(result.gesetze[0].status).toBe('ausfertigung');
    expect(result.pending.filter(p => p.gesetzId === 'bp_law')).toHaveLength(0);
    expect(result.haushalt?.laufendeAusgaben).toBe(state.haushalt?.laufendeAusgaben);
    expect(result.normenkontrollVerfahren ?? []).toHaveLength(0);
  });

  it('ohne Verweigerung tritt das Gesetz wie bisher in Kraft', () => {
    const state = makeState({ gesetze: [makeLaw()], rngSeed: SEED_UNTERSCHREIBT, bundesratFraktionen: ZUSTIMMENDE_FRAKTIONEN });
    const result = executeBundesratVote(state, 'bp_law', { milieus: [], complexity: 4 });
    expect(result.gesetze[0].status).toBe('beschlossen');
    expect(result.pending.some(p => p.gesetzId === 'bp_law')).toBe(true);
  });
});

describe('Reaktion: nachbessern', () => {
  it('kostet PK und fertigt nach NACHBESSERN_MONATE mit reduzierter Wirkung aus', () => {
    const law = makeLaw();
    const verweigert = pruefeAusfertigung(makeState({ gesetze: [law], rngSeed: SEED_VERWEIGERT }), law, 4)!;
    const event = verweigert.activeEvent!;
    const choice = event.choices.find(c => c.key === 'nachbessern')!;
    let s = resolveEvent(verweigert, event, choice, { complexity: 4 });
    expect(s.activeEvent).toBeNull();
    expect(s.pk).toBe(verweigert.pk - NACHBESSERN_PK);
    expect(s.ausfertigungsVerfahren).toEqual([{ gesetzId: 'bp_law', art: 'nachbesserung', bisMonat: 10 + NACHBESSERN_MONATE }]);

    // Vor Ablauf: noch nichts
    s = tickAusfertigung({ ...s, month: 12 }, 4);
    expect(s.gesetze[0].status).toBe('ausfertigung');

    s = tickAusfertigung({ ...s, month: 13 }, 4);
    expect(s.gesetze[0].status).toBe('beschlossen');
    expect(s.gesetze[0].effekte.zf).toBeCloseTo(2 * NACHBESSERN_WIRKUNG);
    expect(s.pending.find(p => p.gesetzId === 'bp_law' && p.key === 'zf')?.delta).toBeCloseTo(2 * NACHBESSERN_WIRKUNG);
    expect(s.ausfertigungsVerfahren).toEqual([]);
    // Nachgebessert: keine anschließende Normenkontrolle
    expect(s.normenkontrollVerfahren ?? []).toHaveLength(0);
  });
});

describe('Reaktion: Karlsruhe entscheiden lassen (Organstreit)', () => {
  it('Verfahren dauert 4–8 Monate', () => {
    vi.spyOn(rng, 'nextRandom').mockReturnValue(0.5);
    const s = wendeAusfertigungsReaktionAn(verweigerterState(), 'bp_law', 'organstreit', 4);
    expect(s.ausfertigungsVerfahren).toEqual([{ gesetzId: 'bp_law', art: 'organstreit', bisMonat: 16 }]);
  });

  it('gewonnen: Gesetz tritt voll in Kraft, Urteil „konform“ wird festgehalten', () => {
    vi.spyOn(rng, 'nextRandom').mockReturnValue(0);
    const start = verweigerterState({ month: 16, ausfertigungsVerfahren: [{ gesetzId: 'bp_law', art: 'organstreit', bisMonat: 16 }] });
    const s = tickAusfertigung(start, 4);
    expect(s.gesetze[0].status).toBe('beschlossen');
    expect(s.gesetze[0].effekte.zf).toBe(2);
    expect(s.normenkontrollUrteile?.bp_law).toBe('konform');
    expect(s.ausfertigungsVerfahren).toEqual([]);
  });

  it('verloren: Gesetz scheitert und ist wieder ein Entwurf', () => {
    vi.spyOn(rng, 'nextRandom').mockReturnValue(0.999);
    const start = verweigerterState({ month: 16, ausfertigungsVerfahren: [{ gesetzId: 'bp_law', art: 'organstreit', bisMonat: 16 }] });
    const s = tickAusfertigung(start, 4);
    expect(s.gesetze[0].status).toBe('entwurf');
    expect(s.pending.filter(p => p.gesetzId === 'bp_law')).toHaveLength(0);
    expect(s.normenkontrollUrteile?.bp_law).toBeUndefined();
  });
});

describe('Reaktion: öffentlich Druck machen', () => {
  it('Einlenk-Chance ist 1 − Verfassungsrisiko', () => {
    expect(berechneEinlenkWahrscheinlichkeit(makeLaw())).toBeCloseTo(0.1);
  });

  it('kostet Ansehen bei ordnungsorientierten Milieus und Medienklima', () => {
    const law = makeLaw();
    const verweigert = pruefeAusfertigung(
      makeState({ gesetze: [law], rngSeed: SEED_VERWEIGERT, milieuZustimmung: { traditionelle: 50, etablierte: 50, buergerliche_mitte: 50 }, medienKlima: 60 }),
      law,
      4,
    )!;
    const event = verweigert.activeEvent!;
    vi.spyOn(rng, 'nextRandom').mockReturnValue(0.99); // lenkt nicht ein
    const s = resolveEvent(verweigert, event, event.choices.find(c => c.key === 'druck')!, { complexity: 4 });
    expect(s.milieuZustimmung?.traditionelle).toBe(47);
    expect(s.milieuZustimmung?.etablierte).toBe(48);
    expect(s.medienKlima).toBeLessThan(60);
    expect(s.gesetze[0].status).toBe('entwurf');
  });

  it('lenkt er ein, tritt das Gesetz voll in Kraft', () => {
    vi.spyOn(rng, 'nextRandom').mockReturnValue(0.01);
    const s = wendeAusfertigungsReaktionAn(verweigerterState(), 'bp_law', 'druck', 4);
    expect(s.gesetze[0].status).toBe('beschlossen');
    expect(s.pending.some(p => p.gesetzId === 'bp_law')).toBe(true);
  });
});

describe('tickAusfertigung', () => {
  it('ist unterhalb Stufe 4 wirkungslos', () => {
    const start = verweigerterState({ month: 20, ausfertigungsVerfahren: [{ gesetzId: 'bp_law', art: 'nachbesserung', bisMonat: 13 }] });
    expect(tickAusfertigung(start, 3)).toBe(start);
  });
});
