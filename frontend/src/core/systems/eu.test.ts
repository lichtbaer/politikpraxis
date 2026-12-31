import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  bewerteEURoute,
  resolveEURoute,
  startEURoute,
  advanceEURoute,
  EU_RECHTSFORM_PARAMETER,
  tickEUKlima,
  checkEUEreignisse,
  getRatsvorsitzModifikator,
  initEUKlima,
  umsetzenRichtlinie,
  offeneUmsetzungen,
  EU_UMSETZUNGSFRIST_MONATE,
  EU_UMSETZUNG_PK,
  EU_VERFAHRENSSTUFEN,
} from './eu';
import { seedRng, nextRandom } from '../rng';
import { ROUTE_EFFEKT_ANTEIL, EU_ROUTE_EFFEKT_VERWAESSERT } from './levels';
import type { GameState, Law, ContentBundle, Verband, EUEventContent, EURechtsform } from '../types';

function createMockState(overrides: Partial<GameState> = {}): GameState {
  const gesetz: Law = {
    id: 'ee',
    titel: 'Energiewende',
    kurz: 'EE',
    desc: '',
    tags: ['bund'],
    status: 'entwurf',
    ja: 60,
    nein: 40,
    effekte: {},
    lag: 2,
    expanded: false,
    route: null,
    rprog: 0,
    rdur: 0,
    blockiert: null,
    politikfeldId: 'umwelt_energie',
  };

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
    gesetze: [gesetz],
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
    eu: {
      klima: { umwelt_energie: 70, wirtschaft_finanzen: 50 },
      klimaSperre: {},
      ratsvorsitz: false,
      ratsvorsitzStartMonat: 0,
      ratsvorsitzPrioritaeten: [],
      umsetzungsfristen: [],
      foerdermittelBeantragt: [],
      aktiveRoute: null,
    },
    ...overrides,
  } as GameState;
}

const verbaende: Verband[] = [
  { id: 'uvb', kurz: 'UVB', politikfeld_id: 'umwelt_energie', beziehung_start: 50, staerke_eu: 4, tradeoffs: [] },
];

describe('bewerteEURoute', () => {
  it('PK-Kosten mit EU-Klima-Modifikator: höheres Klima → höhere Erfolgschance', () => {
    const stateLow = createMockState({ eu: { ...createMockState().eu!, klima: { umwelt_energie: 30 } } });
    const stateHigh = createMockState({ eu: { ...createMockState().eu!, klima: { umwelt_energie: 90 } } });
    const resultLow = bewerteEURoute(stateLow, 'ee', verbaende, 3);
    const resultHigh = bewerteEURoute(stateHigh, 'ee', verbaende, 3);
    expect(resultHigh.erfolgschance).toBeGreaterThan(resultLow.erfolgschance);
  });

  it('gibt Default-Werte wenn Gesetz nicht gefunden', () => {
    const state = createMockState();
    const result = bewerteEURoute(state, 'unknown', verbaende, 3);
    expect(result.pkKosten).toBe(28);
    expect(result.dauer).toBe(8);
    expect(result.erfolgschance).toBe(0.5);
  });

  it('Erfolgschance steigt mit Klima (0.4 + klima/100 * 0.35, Richtlinie +0.05)', () => {
    const state = createMockState({ eu: { ...createMockState().eu!, klima: { umwelt_energie: 100 } } });
    const result = bewerteEURoute(state, 'ee', verbaende, 3);
    expect(result.erfolgschance).toBeCloseTo(0.8, 2);
  });
});

describe('resolveEURoute', () => {
  afterEach(() => vi.restoreAllMocks());

  it('Kofinanzierung korrekt angewendet bei Erfolg', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.1); // Erfolg

    const state = createMockState({
      eu: {
        klima: { umwelt_energie: 70 },
        klimaSperre: {},
        ratsvorsitz: false,
        ratsvorsitzStartMonat: 0,
        ratsvorsitzPrioritaeten: [],
        umsetzungsfristen: [],
        foerdermittelBeantragt: [],
        aktiveRoute: {
          gesetzId: 'ee',
          phase: 2,
          startMonat: 1,
          dauer: 8,
          erfolgschance: 0.8,
          verwässert: false,
        },
      },
      gesetze: [{
        id: 'ee',
        titel: 'EE',
        kurz: 'EE',
        desc: '',
        tags: ['bund'],
        status: 'ausweich',
        ja: 60,
        nein: 40,
        effekte: { gi: 2 },
        lag: 2,
        expanded: false,
        route: 'eu',
        rprog: 8,
        rdur: 8,
        blockiert: null,
        politikfeldId: 'umwelt_energie',
      }],
    });

    const result = resolveEURoute(state);
    expect(result.eu?.aktiveRoute).toBeNull();
    expect(result.gesetze.find(g => g.id === 'ee')?.status).toBe('beschlossen');
    expect(result.log.some(l => l.msg.includes('Kofinanzierung'))).toBe(true);
  });
});

describe('resolveEURoute: Effektanteil (Ebenenwechsel)', () => {
  function euState(verwässert: boolean): GameState {
    return createMockState({
      pending: [],
      eu: {
        klima: { umwelt_energie: 50 }, klimaSperre: {}, ratsvorsitz: false, ratsvorsitzStartMonat: 0,
        ratsvorsitzPrioritaeten: [], umsetzungsfristen: [], foerdermittelBeantragt: [],
        // erfolgschance 1 → nextRandom() < 1 gilt immer
        aktiveRoute: { gesetzId: 'ee', phase: 2, startMonat: 1, dauer: 8, erfolgschance: 1, verwässert },
      },
      gesetze: [{
        ...createMockState().gesetze[0], status: 'ausweich', route: 'eu', rprog: 8, rdur: 8,
        effekte: { zf: 2 },
      }],
    });
  }
  const zfDelta = (s: GameState) => s.pending.filter(p => p.key === 'zf').reduce((a, p) => a + p.delta, 0);

  // Stufe 2: automatische Umsetzung, Wirkung wird beim Beschluss eingeplant
  it('volle Wirkung bei unverwässerter Richtlinie', () => {
    expect(zfDelta(resolveEURoute(euState(false), undefined, 2))).toBeCloseTo(2 * ROUTE_EFFEKT_ANTEIL.eu);
    expect(ROUTE_EFFEKT_ANTEIL.eu).toBe(1);
  });

  it('fast volle Wirkung bei Kompromiss (verwässert)', () => {
    expect(zfDelta(resolveEURoute(euState(true), undefined, 2))).toBeCloseTo(2 * EU_ROUTE_EFFEKT_VERWAESSERT);
  });

  it('ab Stufe 3 bleibt der Effektanteil bis zur Umsetzung erhalten (#539)', () => {
    const beschlossen = resolveEURoute(euState(true), undefined, 3);
    expect(zfDelta(beschlossen)).toBe(0);
    expect(zfDelta(umsetzenRichtlinie(beschlossen, 'ee'))).toBeCloseTo(2 * EU_ROUTE_EFFEKT_VERWAESSERT);
  });

  it('EU wirkt stärker als Länder-Pilot und Städtebündnis', () => {
    expect(EU_ROUTE_EFFEKT_VERWAESSERT).toBeGreaterThan(ROUTE_EFFEKT_ANTEIL.land);
    expect(ROUTE_EFFEKT_ANTEIL.land).toBeGreaterThan(ROUTE_EFFEKT_ANTEIL.kommune);
  });
});

describe('tickEUKlima', () => {
  it('Verbands-Rückkopplung bei Stärke >= 4 und Beziehung > 70', () => {
    const state = createMockState({
      verbandsBeziehungen: { uvb: 75 },
      eu: { ...createMockState().eu!, klima: { umwelt_energie: 50 } },
    });
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const result = tickEUKlima(state, verbaende, 3);
    expect(result.eu?.klima?.umwelt_energie).toBeDefined();
    vi.restoreAllMocks();
  });

  it('ändert nichts bei complexity < 3', () => {
    const state = createMockState();
    const result = tickEUKlima(state, verbaende, 2);
    expect(result).toBe(state);
  });
});

describe('checkEUEreignisse', () => {
  it('läuft durch bei eu_reaktiv (complexity 3+)', () => {
    const state = createMockState({ month: 5 });
    const content: ContentBundle = {
      characters: [],
      events: [],
      charEvents: {},
      bundesratEvents: [],
      laws: [],
      bundesrat: [],
      bundesratFraktionen: [],
      milieus: [],
      politikfelder: [],
      verbaende: [],
      scenario: { id: 's1', name: 'Test', startMonth: 1, startPK: 100, startKPI: { al: 5, hh: 0, gi: 50, zf: 50 }, startCoalition: 70 },
    };
    const result = checkEUEreignisse(state, content, 3);
    expect(result.eu).toBeDefined();
  });

  it('ändert nichts bei complexity < 3', () => {
    const state = createMockState();
    const content: ContentBundle = {
      characters: [],
      events: [],
      charEvents: {},
      bundesratEvents: [],
      laws: [],
      bundesrat: [],
      bundesratFraktionen: [],
      milieus: [],
      politikfelder: [],
      verbaende: [],
      scenario: { id: 's1', name: 'Test', startMonth: 1, startPK: 100, startKPI: { al: 5, hh: 0, gi: 50, zf: 50 }, startCoalition: 70 },
    };
    const result = checkEUEreignisse(state, content, 2);
    expect(result).toBe(state);
  });
});

describe('getRatsvorsitzModifikator', () => {
  it('gibt PK-Rabatt und Dauer-Bonus bei Ratsvorsitz', () => {
    const state = createMockState({
      eu: { ...createMockState().eu!, ratsvorsitz: true },
    });
    const result = getRatsvorsitzModifikator(state, 4);
    expect(result.pkRabatt).toBe(0.3);
    expect(result.dauerBonus).toBe(-2);
  });

  it('gibt 0 bei complexity < 4', () => {
    const state = createMockState({
      eu: { ...createMockState().eu!, ratsvorsitz: true },
    });
    const result = getRatsvorsitzModifikator(state, 3);
    expect(result.pkRabatt).toBe(0);
    expect(result.dauerBonus).toBe(0);
  });
});

describe('initEUKlima', () => {
  it('initialisiert Klima aus Content oder Defaults', () => {
    const state = createMockState({ eu: undefined });
    const content: ContentBundle = {
      characters: [],
      events: [],
      charEvents: {},
      bundesratEvents: [],
      laws: [],
      bundesrat: [],
      bundesratFraktionen: [],
      milieus: [],
      politikfelder: [{ id: 'umwelt_energie', verbandId: null }, { id: 'wirtschaft_finanzen', verbandId: null }],
      verbaende: [],
      scenario: { id: 's1', name: 'Test', startMonth: 1, startPK: 100, startKPI: { al: 5, hh: 0, gi: 50, zf: 50 }, startCoalition: 70 },
    };
    const result = initEUKlima(state, content, 3);
    expect(result.eu?.klima).toBeDefined();
    expect(Object.keys(result.eu!.klima).length).toBeGreaterThan(0);
  });
});

describe('checkEUEreignisse mit geladenen EU-Events', () => {
  const baseContent: ContentBundle = {
    characters: [],
    events: [],
    charEvents: {},
    bundesratEvents: [],
    laws: [],
    bundesrat: [],
    bundesratFraktionen: [],
    milieus: [],
    politikfelder: [],
    verbaende: [],
    scenario: { id: 's1', name: 'Test', startMonth: 1, startPK: 100, startKPI: { al: 5, hh: 0, gi: 50, zf: 50 }, startCoalition: 70 },
  };

  function euEvent(id: string, event_type: string): EUEventContent {
    return {
      id,
      politikfeld_id: 'umwelt_energie',
      trigger_klima_min: null,
      min_complexity: 3,
      event_type,
      event: {
        id,
        type: 'info',
        icon: 'eu',
        typeLabel: 'Europäische Union',
        title: `Titel ${id}`,
        quote: '',
        context: '',
        ticker: '',
        choices: [{ label: 'OK', desc: '', cost: 0, type: 'primary', effect: {}, log: 'ok' }],
      },
    };
  }

  /** Erster Seed, dessen erster nextRandom()-Wert unter `grenze` liegt. */
  function seedMitErstemWertUnter(grenze: number): number {
    for (let seed = 1; seed < 10_000; seed++) {
      seedRng(seed);
      if (nextRandom() < grenze) return seed;
    }
    throw new Error('kein passender Seed');
  }

  const content: ContentBundle = {
    ...baseContent,
    euEvents: [euEvent('europawahl', 'fix'), euEvent('eu_rl_klima', 'reaktiv_richtlinie')],
  };

  it('Europawahl wird in Monat 12 ein echtes Ereignis statt eines Protokolleintrags', () => {
    const result = checkEUEreignisse(createMockState({ month: 12 }), content, 4);
    expect(result.activeEvent?.id).toBe('europawahl');
    expect(result.firedEvents).toContain('europawahl');
  });

  it('verschiebt die Europawahl, solange ein anderes Ereignis offen ist', () => {
    const offen = { id: 'anderes', type: 'info' as const, icon: 'info', typeLabel: '', title: '', quote: '', context: '', ticker: '', choices: [] };
    const blockiert = checkEUEreignisse(createMockState({ month: 12, activeEvent: offen }), content, 4);
    expect(blockiert.activeEvent?.id).toBe('anderes');
    expect(blockiert.firedEvents).not.toContain('europawahl');

    const spaeter = checkEUEreignisse({ ...blockiert, month: 13, activeEvent: null }, content, 4);
    expect(spaeter.activeEvent?.id).toBe('europawahl');
  });

  it('zieht fest getaktete Events (Europawahl) nie zufällig', () => {
    seedRng(seedMitErstemWertUnter(0.08)); // Zufalls-EU-Event feuert
    const result = checkEUEreignisse(createMockState({ month: 5 }), content, 4);
    expect(result.activeEvent?.id).toBe('eu_rl_klima');
    expect(result.firedEvents).not.toContain('europawahl');
  });

  it('bleibt ohne spielbares Event beim Protokolleintrag', () => {
    const result = checkEUEreignisse(createMockState({ month: 12 }), baseContent, 4);
    expect(result.activeEvent).toBeNull();
    expect(result.firedEvents).toContain('europawahl');
  });
});

describe('EU-Rechtsform: Richtlinie vs. Verordnung (#462)', () => {
  afterEach(() => vi.restoreAllMocks());

  const content = { verbaende: [] } as unknown as ContentBundle;

  function blockierterEntwurf(): GameState {
    return createMockState({
      month: 10,
      gesetze: [{ ...createMockState().gesetze[0], status: 'entwurf', effekte: { zf: 2 }, lag: 2 }],
    });
  }

  /** Startet die Route mit der Rechtsform und lässt den Rat sicher zustimmen */
  function beschliesse(rechtsform: EURechtsform, complexity = 3): GameState {
    const gestartet = startEURoute(blockierterEntwurf(), 'ee', 'direkt', content, complexity, rechtsform);
    // erfolgschance 1 → nextRandom() < 1 gilt immer
    const route = { ...gestartet.eu!.aktiveRoute!, erfolgschance: 1 };
    return advanceEURoute(
      { ...gestartet, month: route.startMonat + route.dauer, eu: { ...gestartet.eu!, aktiveRoute: route } },
      content,
      complexity,
    );
  }

  it('Verordnung ist im Rat schwerer durchzusetzen als die Richtlinie', () => {
    const state = createMockState();
    const rl = bewerteEURoute(state, 'ee', verbaende, 3, 'richtlinie');
    const vo = bewerteEURoute(state, 'ee', verbaende, 3, 'verordnung');
    expect(vo.erfolgschance).toBeLessThan(rl.erfolgschance);
    expect(rl.erfolgschance - vo.erfolgschance).toBeCloseTo(
      EU_RECHTSFORM_PARAMETER.richtlinie.erfolgschanceMod - EU_RECHTSFORM_PARAMETER.verordnung.erfolgschanceMod,
    );
  });

  it('nur die Richtlinie braucht nationale Umsetzung', () => {
    const state = createMockState();
    expect(bewerteEURoute(state, 'ee', verbaende, 3, 'richtlinie').umsetzungsMonate).toBeGreaterThan(0);
    expect(bewerteEURoute(state, 'ee', verbaende, 3, 'verordnung').umsetzungsMonate).toBe(0);
  });

  it('Erfolgschance bleibt in den Grenzen 0,05–0,85', () => {
    const hoch = createMockState({ eu: { ...createMockState().eu!, klima: { umwelt_energie: 100 } } });
    const tief = createMockState({ eu: { ...createMockState().eu!, klima: { umwelt_energie: 0 } } });
    expect(bewerteEURoute(hoch, 'ee', verbaende, 3, 'richtlinie').erfolgschance).toBeLessThanOrEqual(0.85);
    expect(bewerteEURoute(tief, 'ee', verbaende, 3, 'verordnung').erfolgschance).toBeGreaterThanOrEqual(0.05);
  });

  it('startEURoute merkt sich die gewählte Rechtsform, Standard ist die Richtlinie', () => {
    const vo = startEURoute(blockierterEntwurf(), 'ee', 'direkt', content, 3, 'verordnung');
    expect(vo.eu?.aktiveRoute?.rechtsform).toBe('verordnung');
    expect(vo.eu?.aktiveRoute?.erfolgschance).toBeCloseTo(bewerteEURoute(blockierterEntwurf(), 'ee', [], 3, 'verordnung').erfolgschance);
    const standard = startEURoute(blockierterEntwurf(), 'ee', 'direkt', content, 3);
    expect(standard.eu?.aktiveRoute?.rechtsform).toBe('richtlinie');
  });

  it('Richtlinie ab Stufe 3: Frist entsteht, Wirkung erst nach Umsetzung durch den Spieler (#539)', () => {
    const s = beschliesse('richtlinie');
    expect(s.gesetze[0].status).toBe('beschlossen');
    expect(s.eu?.umsetzungsfristen).toEqual([
      {
        gesetzId: 'ee', feldId: 'umwelt_energie', fristMonat: s.month + EU_UMSETZUNGSFRIST_MONATE,
        umgesetzt: false, manuell: true, effektAnteil: ROUTE_EFFEKT_ANTEIL.eu, verfahrensStufe: 0,
      },
    ]);
    expect(s.pending.filter(p => p.key === 'zf')).toHaveLength(0);
    expect(s.log.some(l => l.msg.includes('nationale Umsetzung nötig'))).toBe(true);
  });

  it('Richtlinie auf Stufe 2: automatische Umsetzung, Wirkung nach Lag + Umsetzung', () => {
    const s = beschliesse('richtlinie', 2);
    const umsetzung = EU_RECHTSFORM_PARAMETER.richtlinie.umsetzungsMonate;
    expect(s.gesetze[0].status).toBe('beschlossen');
    expect(s.eu?.umsetzungsfristen).toEqual([
      { gesetzId: 'ee', feldId: 'umwelt_energie', fristMonat: s.month + umsetzung, umgesetzt: false },
    ]);
    const wirkung = s.pending.filter(p => p.key === 'zf');
    expect(wirkung).toHaveLength(1);
    expect(wirkung[0].month).toBe(s.month + 2 + umsetzung);
    expect(s.log.some(l => l.msg.includes('EU-Richtlinie beschlossen'))).toBe(true);
  });

  it('Verordnung: keine Umsetzungsfrist, Wirkung nach dem normalen Lag', () => {
    const s = beschliesse('verordnung');
    expect(s.gesetze[0].status).toBe('beschlossen');
    expect(s.eu?.umsetzungsfristen).toEqual([]);
    const wirkung = s.pending.filter(p => p.key === 'zf');
    expect(wirkung).toHaveLength(1);
    expect(wirkung[0].month).toBe(s.month + 2);
    expect(s.log.some(l => l.msg.includes('EU-Verordnung beschlossen'))).toBe(true);
  });

  it('Spielstand ohne Rechtsform (vor #462) wird als Richtlinie aufgelöst', () => {
    const state = createMockState({
      eu: {
        ...createMockState().eu!,
        aktiveRoute: { gesetzId: 'ee', phase: 2, startMonat: 1, dauer: 8, erfolgschance: 1, verwässert: false },
      },
      gesetze: [{ ...createMockState().gesetze[0], status: 'ausweich', route: 'eu', effekte: { zf: 1 } }],
    });
    const s = resolveEURoute(state);
    expect(s.eu?.umsetzungsfristen).toHaveLength(1);
  });
});

describe('Umsetzung und Vertragsverletzungsverfahren (#539)', () => {
  /** Richtlinie beschlossen in Monat 10, Frist in Monat 22, noch nicht umgesetzt */
  function offen(overrides: Partial<GameState> = {}): GameState {
    const basis = createMockState();
    return createMockState({
      month: 10,
      medienKlima: 50,
      haushalt: { laufendeAusgaben: 0, saldo: 10 } as GameState['haushalt'],
      gesetze: [{ ...basis.gesetze[0], status: 'beschlossen', route: 'eu', effekte: { zf: 2 }, lag: 2 }],
      eu: {
        ...basis.eu!,
        klima: { umwelt_energie: 60 },
        umsetzungsfristen: [{
          gesetzId: 'ee', feldId: 'umwelt_energie', fristMonat: 22, umgesetzt: false,
          manuell: true, effektAnteil: 1, verfahrensStufe: 0,
        }],
      },
      ...overrides,
    });
  }
  const leererContent = { euEvents: [] } as unknown as ContentBundle;
  /** Monatlicher EU-Check ohne Zufallsereignisse (Stufe 3) */
  function monat(s: GameState, month: number): GameState {
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    const r = checkEUEreignisse({ ...s, month, firedEvents: ['europawahl'] }, leererContent, 3);
    vi.restoreAllMocks();
    return r;
  }

  it('Umsetzung kostet PK und plant die Wirkung mit dem normalen Lag ein', () => {
    const s = umsetzenRichtlinie(offen(), 'ee');
    expect(s.pk).toBe(100 - EU_UMSETZUNG_PK);
    const wirkung = s.pending.filter(p => p.key === 'zf');
    expect(wirkung).toEqual([expect.objectContaining({ month: 12, delta: 2, gesetzId: 'ee' })]);
    expect(s.eu?.umsetzungsfristen[0]).toMatchObject({ umgesetzt: true, umgesetztMonat: 10 });
    expect(offeneUmsetzungen(s)).toHaveLength(0);
  });

  it('ohne genug PK passiert nichts', () => {
    const state = offen({ pk: EU_UMSETZUNG_PK - 1 });
    expect(umsetzenRichtlinie(state, 'ee')).toBe(state);
  });

  it('bis zum Fristende kein Verfahren, die Frist wird nicht automatisch erledigt', () => {
    const s = monat(offen(), 22);
    expect(s.eu?.umsetzungsfristen[0]).toMatchObject({ umgesetzt: false, verfahrensStufe: 0 });
    expect(s.eu?.klima.umwelt_energie).toBe(60);
  });

  it('verpasste Frist eskaliert: Mahnschreiben, Stellungnahme, EuGH mit Zwangsgeld', () => {
    const [m, st, eugh] = EU_VERFAHRENSSTUFEN;
    let s = monat(offen(), 22 + m.abMonatenNachFrist);
    expect(s.eu?.umsetzungsfristen[0].verfahrensStufe).toBe(1);
    expect(s.eu?.klima.umwelt_energie).toBe(60 + m.euKlima);
    expect(s.log.some(l => l.msg.includes('Mahnschreiben'))).toBe(true);

    s = monat(s, 22 + st.abMonatenNachFrist);
    expect(s.eu?.umsetzungsfristen[0].verfahrensStufe).toBe(2);
    expect(s.medienKlima).toBe(50 + st.medienKlima);

    s = monat(s, 22 + eugh.abMonatenNachFrist);
    expect(s.eu?.umsetzungsfristen[0].verfahrensStufe).toBe(3);
    expect(s.haushalt?.laufendeAusgaben).toBe(eugh.zwangsgeldMrd);
    expect(s.eu?.klima.umwelt_energie).toBe(60 + m.euKlima + st.euKlima + eugh.euKlima);

    // Keine doppelte Strafe in Folgemonaten
    const danach = monat(s, 22 + eugh.abMonatenNachFrist + 1);
    expect(danach.haushalt?.laufendeAusgaben).toBe(eugh.zwangsgeldMrd);
    expect(danach.eu?.klima.umwelt_energie).toBe(s.eu?.klima.umwelt_energie);
  });

  it('übersprungene Monate holen alle fälligen Stufen nach', () => {
    const s = monat(offen(), 22 + EU_VERFAHRENSSTUFEN[2].abMonatenNachFrist);
    expect(s.eu?.umsetzungsfristen[0].verfahrensStufe).toBe(3);
  });

  it('Umsetzung während des Verfahrens beendet es und streicht das Zwangsgeld', () => {
    const imVerfahren = monat(offen(), 22 + EU_VERFAHRENSSTUFEN[2].abMonatenNachFrist);
    const s = umsetzenRichtlinie({ ...imVerfahren, pk: 100 }, 'ee');
    expect(s.haushalt?.laufendeAusgaben).toBe(0);
    expect(s.log.some(l => l.msg.includes('verspätet umgesetzt'))).toBe(true);
    const spaeter = monat(s, 40);
    expect(spaeter.eu?.umsetzungsfristen[0].verfahrensStufe).toBe(3);
    expect(spaeter.haushalt?.laufendeAusgaben).toBe(0);
  });

  it('Altstände ohne manuell-Flag werden weiter automatisch umgesetzt', () => {
    const basis = offen();
    const alt = { ...basis, eu: { ...basis.eu!, umsetzungsfristen: [
      { gesetzId: 'ee', feldId: 'umwelt_energie', fristMonat: 22, umgesetzt: false },
    ] } };
    const s = advanceEURoute({ ...alt, month: 30 }, undefined, 3);
    expect(s.eu?.umsetzungsfristen[0].umgesetzt).toBe(true);
    expect(s.log.some(l => l.msg.includes('Vertragsverletzung'))).toBe(false);
  });
});

describe('startEURoute als Ausweichroute nach Bundesrats-Blockade', () => {
  const content = { verbaende: [] } as unknown as ContentBundle;
  const mitStatus = (patch: Partial<GameState['gesetze'][number]>): GameState =>
    createMockState({ month: 10, pk: 100, gesetze: [{ ...createMockState().gesetze[0], ...patch }] });

  it('startet die EU-Route für ein im Bundesrat blockiertes Gesetz (Routentabelle)', () => {
    const s = startEURoute(mitStatus({ status: 'blockiert', blockiert: 'bundesrat' }), 'ee', 'direkt', content, 4, 'richtlinie');
    const law = s.gesetze.find(g => g.id === 'ee')!;
    expect(law.status).toBe('ausweich');
    expect(law.blockiert).toBeNull();
    expect(s.eu?.aktiveRoute?.gesetzId).toBe('ee');
    expect(s.eu?.aktiveRoute?.rechtsform).toBe('richtlinie');
  });

  it('startet nicht für ein im Bundestag gescheitertes Gesetz', () => {
    const start = mitStatus({ status: 'blockiert', blockiert: 'bundestag' });
    const s = startEURoute(start, 'ee', 'direkt', content, 4);
    expect(s.eu?.aktiveRoute ?? null).toBeNull();
    expect(s.pk).toBe(start.pk);
  });
});
