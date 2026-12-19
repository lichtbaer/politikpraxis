import { describe, it, expect } from 'vitest';
import {
  berechneKoalitionspartner,
  berechneKoalitionspartnerKandidaten,
  berechneKoalitionsvertragProfil,
  tickKoalitionspartner,
  checkKoalitionsbruch,
  updateKoalitionsvertragScore,
  kvAbweichungDelta,
  koalitionsvertragErfuellung,
  KV_ABWEICHUNG_ABBAU_MONAT,
  SCHLUESSELTHEMEN_MALUS_MAX,
  koalitionsZugestaendnis,
  ZUGESTAENDNIS_PK,
} from './koalition';
import { GRUENE } from '../../data/defaults/koalitionspartner';
import type { GameState } from '../types';

describe('berechneKoalitionspartner', () => {
  it('SDP mit W<-55 bekommt LP als Partner', () => {
    const ideologie = { wirtschaft: -60, gesellschaft: -20, staat: -40 };
    expect(berechneKoalitionspartner('sdp', ideologie)).toBe('lp');
  });

  it('CDP mit progressiver Ausrichtung bekommt GP als Partner', () => {
    const ideologie = { wirtschaft: -45, gesellschaft: -60, staat: -25 };
    expect(berechneKoalitionspartner('cdp', ideologie)).toBe('gp');
  });

  it('GP-Spieler bekommt SDP als Partner', () => {
    const ideologie = { wirtschaft: -50, gesellschaft: -70, staat: -20 };
    expect(berechneKoalitionspartner('gp', ideologie)).toBe('sdp');
  });

  it('LP-Spieler bekommt SDP als Partner', () => {
    const ideologie = { wirtschaft: -65, gesellschaft: -40, staat: -60 };
    expect(berechneKoalitionspartner('lp', ideologie)).toBe('sdp');
  });

  it('LDP-Spieler bekommt CDP als Partner', () => {
    const ideologie = { wirtschaft: 60, gesellschaft: -10, staat: 60 };
    expect(berechneKoalitionspartner('ldp', ideologie)).toBe('cdp');
  });
});

describe('berechneKoalitionspartnerKandidaten (#283)', () => {
  it('liefert alle 4 Nicht-Spieler-Parteien, sortiert nach Distanz aufsteigend', () => {
    const ideologie = { wirtschaft: -60, gesellschaft: -20, staat: -40 };
    const kandidaten = berechneKoalitionspartnerKandidaten('sdp', ideologie);
    expect(kandidaten).toHaveLength(4);
    expect(kandidaten.map((k) => k.parteiId)).not.toContain('sdp');
    for (let i = 1; i < kandidaten.length; i++) {
      expect(kandidaten[i].distanz).toBeGreaterThanOrEqual(kandidaten[i - 1].distanz);
    }
  });

  it('erster Kandidat stimmt mit berechneKoalitionspartner überein', () => {
    const ideologie = { wirtschaft: -45, gesellschaft: -60, staat: -25 };
    const kandidaten = berechneKoalitionspartnerKandidaten('cdp', ideologie);
    expect(kandidaten[0].parteiId).toBe(berechneKoalitionspartner('cdp', ideologie));
  });
});

function createMockState(overrides: Partial<GameState> = {}): GameState {
  return {
    month: 1,
    speed: 0,
    pk: 100,
    view: 'agenda',
    kpi: { al: 5, hh: 0, gi: 50, zf: 50 },
    kpiPrev: null,
    zust: { g: 52, arbeit: 58, mitte: 54, prog: 44 },
    coalition: 70,
    chars: [],
    gesetze: [],
    bundesrat: [],
    bundesratFraktionen: [],
    activeEvent: null,
    firedEvents: [],
    firedCharEvents: [],
    firedBundesratEvents: [],
    pending: [],
    log: [],
    ticker: '',
    gameOver: false,
    won: false,
    koalitionspartner: {
      id: 'gp',
      beziehung: 50,
      koalitionsvertragScore: 60,
      schluesselthemenErfuellt: [],
    },
    spielerPartei: { id: 'sdp', kuerzel: 'SDP', farbe: '#e3000f', name: 'Sozialdemokratische Partei' },
    ...overrides,
  } as GameState;
}

describe('berechneKoalitionsvertragProfil', () => {
  it('60/40 Gewichtung Spieler vs Partner', () => {
    const spieler = { wirtschaft: 30, gesellschaft: -60, staat: -20 };
    const partner = GRUENE;
    const result = berechneKoalitionsvertragProfil(spieler, partner);
    expect(result.wirtschaft).toBe(Math.round(30 * 0.6 + partner.ideologie.wirtschaft * 0.4));
    expect(result.gesellschaft).toBe(Math.round(-60 * 0.6 + partner.ideologie.gesellschaft * 0.4));
    expect(result.staat).toBe(Math.round(-20 * 0.6 + partner.ideologie.staat * 0.4));
  });
});

describe('tickKoalitionspartner', () => {
  it('KV-Abweichung baut sich um KV_ABWEICHUNG_ABBAU_MONAT pro Monat ab (Stufe 4)', () => {
    const state = createMockState({
      koalitionspartner: {
        id: 'gp',
        beziehung: 50,
        koalitionsvertragScore: 70,
        schluesselthemenErfuellt: [],
      },
    });
    const result = tickKoalitionspartner(state, { koalitionspartner: GRUENE }, 4);
    expect(result.koalitionspartner?.koalitionsvertragScore).toBe(70 - KV_ABWEICHUNG_ABBAU_MONAT);
  });
});

describe('Schlüsselthemen-Druck', () => {
  const kp = { id: 'gp' as const, beziehung: 80, koalitionsvertragScore: 0, schluesselthemenErfuellt: [] };

  it('zieht ab Monat 24 monatlich ab, insgesamt höchstens SCHLUESSELTHEMEN_MALUS_MAX', () => {
    let s = createMockState({ koalitionspartner: { ...kp } });
    for (let m = 24; m < 40; m++) {
      s = tickKoalitionspartner({ ...s, month: m }, { koalitionspartner: GRUENE }, 2);
    }
    expect(s.koalitionspartner?.schluesselthemenMalus).toBe(SCHLUESSELTHEMEN_MALUS_MAX);
    // Gedeckelt: ein weiterer Monat ab 24 wirkt wie ein Monat davor (kein Themen-Druck)
    const ab24 = tickKoalitionspartner({ ...s, month: 40 }, { koalitionspartner: GRUENE }, 2);
    const vor24 = tickKoalitionspartner({ ...s, month: 23 }, { koalitionspartner: GRUENE }, 2);
    expect(ab24.koalitionspartner?.beziehung).toBe(vor24.koalitionspartner?.beziehung);
  });

  it('kein Abzug bei mindestens 50 % erfüllten Themen', () => {
    const s = createMockState({
      month: 30,
      koalitionspartner: { ...kp, schluesselthemenErfuellt: ['umwelt_energie'] },
    });
    const next = tickKoalitionspartner(s, { koalitionspartner: GRUENE }, 2);
    expect(next.koalitionspartner?.schluesselthemenMalus ?? 0).toBe(0);
  });

  it('Grüne: ein Gesetz im Politikfeld Umwelt/Energie erfüllt ein Schlüsselthema', () => {
    const s = createMockState({
      koalitionspartner: { ...kp },
      gesetze: [{ id: 'klimaschutz', politikfeldId: 'umwelt_energie' } as GameState['gesetze'][number]],
    });
    const next = updateKoalitionsvertragScore(s, 'klimaschutz', { koalitionspartner: GRUENE }, 2);
    expect(next.koalitionspartner?.schluesselthemenErfuellt).toContain('umwelt_energie');
  });
});

describe('checkKoalitionsbruch', () => {
  it('triggert bei Beziehung < 15', () => {
    const state = createMockState({
      koalitionspartner: {
        id: 'gp',
        beziehung: 10,
        koalitionsvertragScore: 50,
        schluesselthemenErfuellt: [],
      },
      koalitionsbruchSeitMonat: undefined,
      activeEvent: null,
    });
    const result = checkKoalitionsbruch(state, {
      charEvents: {
        koalitionsbruch: {
          id: 'koalitionsbruch',
          type: 'danger',
          icon: 'danger',
          typeLabel: 'Krise',
          title: 'Koalitionsbruch',
          quote: '',
          context: '',
          ticker: '',
          choices: [],
        },
      },
    }, 4);
    expect(result.koalitionsbruchSeitMonat).toBe(state.month);
    expect(result.activeEvent?.id).toBe('koalitionsbruch');
  });

  it('triggert nicht bei Beziehung >= 15', () => {
    const state = createMockState({
      koalitionspartner: {
        id: 'gp',
        beziehung: 20,
        koalitionsvertragScore: 50,
        schluesselthemenErfuellt: [],
      },
    });
    const result = checkKoalitionsbruch(state, {}, 4);
    expect(result).toBe(state);
  });

  it('Partner kündigt nach 3 Monaten mit Beziehung < 15 → Spielende (#482, Pfad I)', () => {
    const state = createMockState({
      month: 20,
      koalitionspartner: {
        id: 'gp',
        beziehung: 10,
        koalitionsvertragScore: 50,
        schluesselthemenErfuellt: [],
      },
      koalitionsbruchSeitMonat: 17,
      activeEvent: null,
    });
    const result = checkKoalitionsbruch(state, {}, 4);
    expect(result.gameOver).toBe(true);
    expect(result.won).toBe(false);
    expect(result.speed).toBe(0);
    expect(result.spielendeGrund).toBe('partner_kuendigt');
  });

  it('weniger als 3 Monate seit Koalitionsbruch-Event: noch kein Spielende', () => {
    const state = createMockState({
      month: 19,
      koalitionspartner: {
        id: 'gp',
        beziehung: 10,
        koalitionsvertragScore: 50,
        schluesselthemenErfuellt: [],
      },
      koalitionsbruchSeitMonat: 17,
      activeEvent: null,
    });
    const result = checkKoalitionsbruch(state, {}, 4);
    expect(result.gameOver).toBe(false);
    expect(result.spielendeGrund).toBeUndefined();
  });
});

describe('koalitionsZugestaendnis', () => {
  const content = { koalitionspartner: GRUENE };
  const forderungId = GRUENE.forderungen?.[0]?.id ?? 'ee_prioritaet';

  it('kostet PK und erhöht die Beziehung um 15', () => {
    const s = createMockState({ pk: 30 });
    const next = koalitionsZugestaendnis(s, forderungId, content, 4);
    expect(next.pk).toBe(30 - ZUGESTAENDNIS_PK);
    expect(next.koalitionspartner?.beziehung).toBe(65);
    expect(next.koalitionspartner?.erfuellteForderungen).toEqual([forderungId]);
  });

  it('ist je Forderung nur einmal möglich (kein Klick-Spam)', () => {
    const s = createMockState({ pk: 100 });
    const einmal = koalitionsZugestaendnis(s, forderungId, content, 4);
    const zweimal = koalitionsZugestaendnis(einmal, forderungId, content, 4);
    expect(zweimal).toBe(einmal);
  });

  it('scheitert ohne ausreichend PK', () => {
    const s = createMockState({ pk: ZUGESTAENDNIS_PK - 1 });
    expect(koalitionsZugestaendnis(s, forderungId, content, 4)).toBe(s);
  });

  it('behält den Schlüsselthemen-Malus bei', () => {
    const s = createMockState({
      pk: 100,
      koalitionspartner: { id: 'gp', beziehung: 50, koalitionsvertragScore: 60, schluesselthemenErfuellt: [], schluesselthemenMalus: 6 },
    });
    expect(koalitionsZugestaendnis(s, forderungId, content, 4).koalitionspartner?.schluesselthemenMalus).toBe(6);
  });
});

describe('Koalitionsvertrag-Abweichung und -Erfüllung (#483)', () => {
  it('kvAbweichungDelta: nur Gesetze mit spürbarer Abweichung treiben die Abweichung hoch', () => {
    expect(kvAbweichungDelta(82)).toBe(10);
    expect(kvAbweichungDelta(86)).toBe(5);
    expect(kvAbweichungDelta(90)).toBe(0);
    expect(kvAbweichungDelta(95)).toBe(-3);
  });

  it('Erfüllung = Schlüsselthemen-Quote × (1 − Abweichung/100); hoher Score heißt NICHT erfüllt', () => {
    const mit = (koalitionsvertragScore: number, schluesselthemenErfuellt: string[]) =>
      koalitionsvertragErfuellung({
        koalitionspartner: { id: 'gp', beziehung: 50, koalitionsvertragScore, schluesselthemenErfuellt },
      });
    const themen = GRUENE.schluesselthemen;
    expect(mit(0, themen)).toBe(1);
    expect(mit(40, themen)).toBeCloseTo(0.6);
    expect(mit(0, [themen[0]])).toBeCloseTo(0.5);
    expect(mit(0, [])).toBe(0);
    expect(mit(100, themen)).toBe(0);
  });

  it('ohne Koalitionspartner gilt der Vertrag als erfüllt', () => {
    expect(koalitionsvertragErfuellung({})).toBe(1);
  });
});
