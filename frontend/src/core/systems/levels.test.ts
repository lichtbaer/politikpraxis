import { describe, it, expect, vi, beforeEach } from 'vitest';

const rngMock = vi.hoisted(() => ({ value: 0.5 }));
vi.mock('../rng', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../rng')>();
  return { ...actual, nextRandom: () => rngMock.value };
});

import {
  startRoute,
  advanceRoutes,
  routeLabel,
  ROUTE_INFO,
  ROUTE_EFFEKT_ANTEIL,
  EU_ROUTE_EFFEKT_VERWAESSERT,
  KOMMUNAL_ROUTE_TAGS,
  KOMMUNAL_ROUTE_POLITIKFELDER,
  kommunalRouteSperrgrund,
  routeSperrgrund,
  empfohleneAusweichroute,
  routeKostenUndDauer,
  befreundeteLaenderAnteil,
  laenderRouteErfolgschance,
  LAENDER_ROUTE_ERFOLG_BASIS,
  LAENDER_ROUTE_ERFOLG_MAX,
  skaliereEffekte,
} from './levels';
import { createInitialState } from '../state';
import { DEFAULT_CONTENT } from '../../data/defaults/scenarios';
import type { GameState, Law, BundesratLand } from '../types';

function makeState(overrides: Partial<GameState> = {}): GameState {
  const base = createInitialState(DEFAULT_CONTENT, 4);
  return { ...base, pk: 50, month: 10, ...overrides };
}

function makeLaw(overrides: Partial<Law> = {}): Law {
  return {
    id: 'test_law',
    titel: 'Test',
    kurz: 'TL',
    desc: '',
    tags: ['bund', 'land', 'kommunen'],
    politikfeldId: 'digital_infrastruktur',
    status: 'blockiert',
    ja: 55,
    nein: 45,
    effekte: { zf: 2 },
    lag: 3,
    expanded: false,
    route: null,
    rprog: 0,
    rdur: 0,
    blockiert: 'bundestag',
    ...overrides,
  };
}

describe('routeLabel', () => {
  it('gibt korrekte Labels', () => {
    expect(routeLabel('eu')).toBe('EU-Ebene');
    expect(routeLabel('land')).toBe('Länder-Pilot');
    expect(routeLabel('kommune')).toBe('Städtebündnis');
  });
});

describe('ROUTE_INFO', () => {
  it('hat korrekte Kosten und Dauer', () => {
    expect(ROUTE_INFO.eu).toEqual({ cost: 28, dur: 8 });
    expect(ROUTE_INFO.land).toEqual({ cost: 18, dur: 5 });
    expect(ROUTE_INFO.kommune).toEqual({ cost: 10, dur: 4 });
  });
});

describe('startRoute', () => {
  it('startet Kommunal-Route mit korrekten Kosten', () => {
    const state = makeState({ gesetze: [makeLaw()] });
    const result = startRoute(state, 'test_law', 'kommune');
    expect(result.pk).toBe(40); // 50 - 10
    const law = result.gesetze.find(g => g.id === 'test_law')!;
    expect(law.status).toBe('ausweich');
    expect(law.route).toBe('kommune');
    expect(law.rdur).toBe(4);
    expect(law.rprog).toBe(0);
    expect(law.blockiert).toBeNull();
  });

  it('startet Land-Route mit korrekten Kosten', () => {
    const state = makeState({ gesetze: [makeLaw()] });
    const result = startRoute(state, 'test_law', 'land');
    expect(result.pk).toBe(32); // 50 - 18
  });

  it('startet EU-Route mit korrekten Kosten', () => {
    const state = makeState({ gesetze: [makeLaw()] });
    const result = startRoute(state, 'test_law', 'eu');
    expect(result.pk).toBe(22); // 50 - 28
  });

  it('nicht möglich bei zu wenig PK', () => {
    const state = makeState({ pk: 5, gesetze: [makeLaw()] });
    const result = startRoute(state, 'test_law', 'eu');
    expect(result).toBe(state);
  });

  it('nicht möglich bei unbekanntem Gesetz', () => {
    const state = makeState({ gesetze: [] });
    const result = startRoute(state, 'nonexistent', 'kommune');
    expect(result).toBe(state);
  });

  it('nutzt costOverride wenn angegeben', () => {
    const state = makeState({ gesetze: [makeLaw()] });
    const result = startRoute(state, 'test_law', 'kommune', { costOverride: 8 });
    expect(result.pk).toBe(42); // 50 - 8
  });

  it('nutzt route_overrides vom Gesetz', () => {
    const law = makeLaw({ route_overrides: { kommune: { cost: 5, dur: 2 } } });
    const state = makeState({ gesetze: [law] });
    const result = startRoute(state, 'test_law', 'kommune');
    expect(result.pk).toBe(45); // 50 - 5
    expect(result.gesetze.find(g => g.id === 'test_law')!.rdur).toBe(2);
  });
});

describe('advanceRoutes', () => {
  it('erhöht rprog um 1', () => {
    const law = makeLaw({ status: 'ausweich', route: 'kommune', rprog: 1, rdur: 4 });
    const state = makeState({ gesetze: [law] });
    const { state: result } = advanceRoutes(state);
    expect(result.gesetze[0].rprog).toBe(2);
  });

  it('setzt Status auf beschlossen wenn rprog >= rdur', () => {
    const law = makeLaw({ status: 'ausweich', route: 'kommune', rprog: 3, rdur: 4 });
    const state = makeState({ gesetze: [law] });
    const { state: result } = advanceRoutes(state);
    expect(result.gesetze[0].status).toBe('beschlossen');
    expect(result.gesetze[0].rprog).toBe(4);
  });

  it('lässt EU-Route unverändert wenn EU aktiv', () => {
    const law = makeLaw({ status: 'ausweich', route: 'eu', rprog: 1, rdur: 8 });
    const state = makeState({
      gesetze: [law],
      eu: {
        klima: {}, klimaSperre: {}, ratsvorsitz: false, ratsvorsitzStartMonat: 0,
        ratsvorsitzPrioritaeten: [], umsetzungsfristen: [], foerdermittelBeantragt: [],
        aktiveRoute: { gesetzId: 'test_law', phase: 1, startMonat: 5, dauer: 8, erfolgschance: 60, verwässert: false },
      },
    });
    const { state: result } = advanceRoutes(state);
    expect(result.gesetze[0].rprog).toBe(1); // Nicht erhöht (EU verwaltet eigene Route)
  });

  it('gibt completedVorstufe zurück bei abgeschlossener Nicht-EU-Route', () => {
    const law = makeLaw({ status: 'ausweich', route: 'kommune', rprog: 3, rdur: 4 });
    const state = makeState({ gesetze: [law] });
    const { completedVorstufe } = advanceRoutes(state);
    expect(completedVorstufe).toBeDefined();
    expect(completedVorstufe!.lawId).toBe('test_law');
    expect(completedVorstufe!.route).toBe('kommune');
  });

  it('lässt Gesetze mit anderem Status unverändert', () => {
    const law = makeLaw({ status: 'entwurf', route: null, rprog: 0, rdur: 0 });
    const state = makeState({ gesetze: [law] });
    const { state: result } = advanceRoutes(state);
    expect(result.gesetze[0].status).toBe('entwurf');
    expect(result.gesetze[0].rprog).toBe(0);
  });
});

function land(id: string, votes: number, overrides: Partial<BundesratLand> = {}): BundesratLand {
  return {
    id, name: id, mp: 'MP', party: 'SDP', alignment: 'neutral', mood: 2,
    interests: [], votes, ...overrides,
  };
}

function pendingDelta(state: GameState, key: string): number {
  return state.pending.filter(p => p.key === key && p.gesetzId === 'test_law')
    .reduce((sum, p) => sum + p.delta, 0);
}

describe('Ebenenwechsel: Konstanten', () => {
  it('Effektanteile staffeln sich nach Kosten/Risiko (Kommune < Land < EU)', () => {
    expect(ROUTE_EFFEKT_ANTEIL.kommune).toBeLessThan(ROUTE_EFFEKT_ANTEIL.land);
    expect(ROUTE_EFFEKT_ANTEIL.land).toBeLessThan(EU_ROUTE_EFFEKT_VERWAESSERT);
    expect(EU_ROUTE_EFFEKT_VERWAESSERT).toBeLessThan(ROUTE_EFFEKT_ANTEIL.eu);
    expect(ROUTE_EFFEKT_ANTEIL.eu).toBe(1);
  });

  it('skaliereEffekte multipliziert alle KPI-Effekte', () => {
    expect(skaliereEffekte({ zf: 2, al: -1 }, 0.5)).toEqual({ zf: 1, al: -0.5 });
  });
});

describe('Städtebündnis: Verfügbarkeit', () => {
  it('Whitelist-Konstanten sind dokumentiert befüllt', () => {
    expect(KOMMUNAL_ROUTE_TAGS).toContain('kommunen');
    expect(KOMMUNAL_ROUTE_POLITIKFELDER).not.toContain('wirtschaft_finanzen');
    expect(KOMMUNAL_ROUTE_POLITIKFELDER).not.toContain('innere_sicherheit');
  });

  it('verfügbar bei kommunalem Tag und kommunalem Politikfeld', () => {
    expect(kommunalRouteSperrgrund({ tags: ['bund', 'kommunen'], politikfeldId: 'digital_infrastruktur' })).toBeNull();
  });

  it('gesperrt ohne kommunalen Tag', () => {
    expect(kommunalRouteSperrgrund({ tags: ['bund', 'eu'], politikfeldId: 'umwelt_energie' })).toBe('keinKommunalBezug');
  });

  it('gesperrt bei nicht-kommunalem Politikfeld trotz Tag', () => {
    expect(kommunalRouteSperrgrund({ tags: ['bund', 'kommunen'], politikfeldId: 'wirtschaft_finanzen' })).toBe('politikfeldNichtKommunal');
  });

  it('Vorrang-Tag "kommune" schlägt Politikfeld', () => {
    expect(kommunalRouteSperrgrund({ tags: ['bund', 'kommune'], politikfeldId: 'wirtschaft_finanzen' })).toBeNull();
  });

  it('Land- und EU-Route sind nie durch die Kommunal-Whitelist gesperrt', () => {
    const law = { tags: ['bund'] as Law['tags'], politikfeldId: 'wirtschaft_finanzen' };
    expect(routeSperrgrund(law, 'land')).toBeNull();
    expect(routeSperrgrund(law, 'eu')).toBeNull();
    expect(routeSperrgrund(law, 'kommune')).toBe('keinKommunalBezug');
  });

  it('startRoute verweigert das Städtebündnis für unpassende Gesetze (keine PK-Kosten)', () => {
    const state = makeState({ gesetze: [makeLaw({ tags: ['bund'], politikfeldId: 'wirtschaft_finanzen' })] });
    const result = startRoute(state, 'test_law', 'kommune');
    expect(result).toBe(state);
    // Länder-Route bleibt möglich
    expect(startRoute(state, 'test_law', 'land').pk).toBe(32);
  });
});

describe('Städtebündnis: Teilwirkung', () => {
  it('plant nur den Kommunal-Anteil der Gesetzeseffekte ein', () => {
    const law = makeLaw({ status: 'ausweich', route: 'kommune', rprog: 3, rdur: 4, effekte: { zf: 2, al: -1 } });
    const state = makeState({ gesetze: [law], pending: [] });
    const { state: result } = advanceRoutes(state);
    expect(pendingDelta(result, 'zf')).toBeCloseTo(2 * ROUTE_EFFEKT_ANTEIL.kommune);
    expect(pendingDelta(result, 'al')).toBeCloseTo(-1 * ROUTE_EFFEKT_ANTEIL.kommune);
  });

  it('gelingt immer (unabhängig vom Zufall)', () => {
    rngMock.value = 0.999;
    const law = makeLaw({ status: 'ausweich', route: 'kommune', rprog: 3, rdur: 4 });
    const { state: result } = advanceRoutes(makeState({ gesetze: [law] }));
    expect(result.gesetze[0].status).toBe('beschlossen');
    rngMock.value = 0.5;
  });
});

describe('Länder-Pilot: Erfolgschance', () => {
  it('Anteil befreundeter Länder nach Stimmgewicht über landBeziehungen', () => {
    const state = {
      bundesrat: [land('A', 6), land('B', 4), land('C', 10)],
      landBeziehungen: { A: 70, B: 50, C: 20 },
    };
    expect(befreundeteLaenderAnteil(state)).toBeCloseTo(0.5);
  });

  it('ohne landBeziehungen: Alignment "koalition" oder hohe MP-Stimmung', () => {
    const state = {
      bundesrat: [
        land('A', 5, { alignment: 'koalition' }),
        land('B', 5, { mood: 3 }),
        land('C', 10, { alignment: 'opposition', mood: 1 }),
      ],
    };
    expect(befreundeteLaenderAnteil(state)).toBeCloseTo(0.5);
  });

  it('Basis ohne Freunde, gedeckelt bei allen Freunden', () => {
    expect(laenderRouteErfolgschance({ bundesrat: [land('A', 5, { mood: 0 })] })).toBeCloseTo(LAENDER_ROUTE_ERFOLG_BASIS);
    expect(laenderRouteErfolgschance({ bundesrat: [land('A', 5, { alignment: 'koalition' })] })).toBeCloseTo(LAENDER_ROUTE_ERFOLG_MAX);
    expect(laenderRouteErfolgschance({ bundesrat: [] })).toBeCloseTo(LAENDER_ROUTE_ERFOLG_BASIS);
  });
});

describe('Länder-Pilot: Abschluss', () => {
  beforeEach(() => { rngMock.value = 0.5; });

  const halbFreundlich = {
    bundesrat: [land('A', 5, { alignment: 'koalition' }), land('B', 5, { alignment: 'opposition', mood: 0 })],
    landBeziehungen: undefined,
  };
  // Chance = 0.3 + 0.6 * 0.5 = 0.6

  it('Erfolg: plant den Länder-Anteil der Effekte ein und meldet Vorstufe', () => {
    rngMock.value = 0.59;
    const law = makeLaw({ status: 'ausweich', route: 'land', rprog: 4, rdur: 5, effekte: { zf: 2 } });
    const { state: result, completedVorstufe, failedRoutes } = advanceRoutes(
      makeState({ gesetze: [law], pending: [], ...halbFreundlich }),
    );
    expect(result.gesetze[0].status).toBe('beschlossen');
    expect(pendingDelta(result, 'zf')).toBeCloseTo(2 * ROUTE_EFFEKT_ANTEIL.land);
    expect(completedVorstufe).toEqual({ lawId: 'test_law', route: 'land' });
    expect(failedRoutes).toBeUndefined();
  });

  it('Scheitern: zurück zur Bundesrats-Blockade, keine Effekte, kein Vorstufen-Event', () => {
    rngMock.value = 0.61;
    const law = makeLaw({ status: 'ausweich', route: 'land', rprog: 4, rdur: 5, effekte: { zf: 2 } });
    const { state: result, completedVorstufe, failedRoutes } = advanceRoutes(
      makeState({ gesetze: [law], pending: [], ...halbFreundlich }),
    );
    const g = result.gesetze[0];
    expect(g.status).toBe('blockiert');
    expect(g.blockiert).toBe('bundesrat');
    expect(g.route).toBeNull();
    expect(pendingDelta(result, 'zf')).toBe(0);
    expect(completedVorstufe).toBeUndefined();
    expect(failedRoutes).toEqual(['test_law']);
  });

  it('nach Scheitern ist ein neuer Routenversuch möglich', () => {
    rngMock.value = 0.99;
    const law = makeLaw({ status: 'ausweich', route: 'land', rprog: 4, rdur: 5 });
    const { state: failed } = advanceRoutes(makeState({ gesetze: [law], ...halbFreundlich }));
    const retry = startRoute(failed, 'test_law', 'kommune');
    expect(retry.gesetze[0].status).toBe('ausweich');
    expect(retry.gesetze[0].route).toBe('kommune');
  });
});

describe('#281 empfohleneAusweichroute (Berater-Memo zur ersten Blockade)', () => {
  const kommunal: Pick<Law, 'tags' | 'politikfeldId'> = { tags: ['bund', 'kommunen'], politikfeldId: 'digital_infrastruktur' };
  const ohneKommunalBezug: Pick<Law, 'tags' | 'politikfeldId'> = { tags: ['bund'], politikfeldId: null };

  it('empfiehlt das Städtebündnis, wenn es offen und bezahlbar ist', () => {
    expect(empfohleneAusweichroute(kommunal, 100)).toBe('kommune');
    expect(empfohleneAusweichroute(kommunal, ROUTE_INFO.kommune.cost)).toBe('kommune');
  });

  it('weicht auf Länder-Pilot bzw. EU aus, wenn das Städtebündnis gesperrt ist', () => {
    expect(routeSperrgrund(ohneKommunalBezug, 'kommune')).not.toBeNull();
    expect(empfohleneAusweichroute(ohneKommunalBezug, 100)).toBe('land');
    expect(empfohleneAusweichroute(ohneKommunalBezug, ROUTE_INFO.land.cost - 1)).toBe('land');
  });

  it('nennt bei zu wenig PK die günstigste offene Route', () => {
    expect(empfohleneAusweichroute(kommunal, 0)).toBe('kommune');
    expect(empfohleneAusweichroute(ohneKommunalBezug, 0)).toBe('land');
  });

  it('berücksichtigt Kosten-Overrides aus dem Content', () => {
    const teuresBuendnis = { ...kommunal, route_overrides: { kommune: { cost: 50 } } };
    expect(empfohleneAusweichroute(teuresBuendnis, 30)).toBe('land');
    expect(routeKostenUndDauer(teuresBuendnis, 'kommune')).toEqual({ cost: 50, dur: ROUTE_INFO.kommune.dur });
  });
});
