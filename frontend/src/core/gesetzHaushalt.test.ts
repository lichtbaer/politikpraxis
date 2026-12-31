import { describe, it, expect } from 'vitest';
import { haushaltsposten, haushaltsWegFuerRoute, istHaushaltswirksam } from './gesetzHaushalt';
import { haushaltsWirkung } from './urteil';
import { advanceRoutes } from './systems/levels';
import { advanceEURoute, berechneKofinanzierung, resolveEURoute, umsetzenRichtlinie } from './systems/eu';
import { applyGesetzKosten, berechnePflichtausgaben } from './systems/economics/haushalt';
import { makeLaw, makeState } from './test-helpers';
import type { EURechtsform, GameState, Law } from './types';

const teuer = (overrides: Partial<Law> = {}): Law =>
  makeLaw({ kosten_laufend: 4, kosten_einmalig: 10, politikfeldId: 'umwelt_energie', tags: ['kommunen'], ...overrides });

describe('haushaltsposten', () => {
  it('ohne Ausweichroute zahlt der Bund voll', () => {
    expect(haushaltsposten(teuer({ einnahmeeffekt: 2, pflichtausgaben_delta: -3 }))).toEqual({
      einmalig: 10, laufend: 4, einnahmen: 2, pflichtausgaben: -3,
    });
  });

  it('Land und Kommune: nur Bundesanteil am umgesetzten Teil', () => {
    expect(haushaltsposten(teuer(), haushaltsWegFuerRoute('land')).laufend).toBeCloseTo(4 * 0.7 * 0.5);
    expect(haushaltsposten(teuer(), haushaltsWegFuerRoute('kommune')).laufend).toBeCloseTo(4 * 0.45 / 3);
  });

  it('EU-Kofinanzierung senkt Ausgaben, nicht Einsparungen und Steueränderungen', () => {
    const weg = { wirkung: 1, bund: 1, kofinanzierung: 0.4 };
    const p = haushaltsposten(teuer({ einnahmeeffekt: -12, pflichtausgaben_delta: -3 }), weg);
    expect(p.laufend).toBeCloseTo(2.4);
    expect(p.einnahmen).toBe(-12);
    expect(p.pflichtausgaben).toBe(-3);
    expect(haushaltsWirkung(teuer({ haushaltsWeg: weg }))).toBeCloseTo(-2.4 - 0.6);
  });
});

describe('Ausweichrouten buchen in den Bundeshaushalt', () => {
  const laufend = (s: GameState) => s.haushalt!.laufendeAusgaben;

  it('Städtebündnis: Kosten erst mit Abschluss der Route', () => {
    const start = makeState({ gesetze: [teuer({ status: 'ausweich', route: 'kommune', rprog: 2, rdur: 4 })] });
    const unterwegs = advanceRoutes(start).state;
    expect(laufend(unterwegs)).toBe(laufend(start));
    const fertig = advanceRoutes(unterwegs).state;
    expect(laufend(fertig) - laufend(start)).toBeCloseTo(0.6);
    expect(fertig.haushalt!.saldo).toBeLessThan(fertig.haushalt!.spielraum);
    expect(fertig.haushalt!.saldoKumulativ - start.haushalt!.saldoKumulativ).toBeCloseTo(-1.5);
    expect(fertig.log.some((l) => l.msg.startsWith('Bundeshaushalt:'))).toBe(true);
  });

  it('gescheiterter Länder-Pilot kostet nichts', () => {
    let gescheitert = 0;
    for (let i = 0; i < 40; i++) {
      const start = makeState({
        bundesrat: [], gesetze: [teuer({ status: 'ausweich', route: 'land', rprog: 4, rdur: 5 })],
      });
      const s = advanceRoutes(start).state;
      const erwartet = s.gesetze[0].status === 'beschlossen' ? 1.4 : 0;
      if (erwartet === 0) gescheitert++;
      expect(laufend(s) - laufend(start)).toBeCloseTo(erwartet);
    }
    expect(gescheitert).toBeGreaterThan(0);
  });

  function euRoute(rechtsform: EURechtsform, complexity: number, law = teuer()): GameState {
    const basis = makeState({ month: 10, pk: 100, complexity });
    return {
      ...basis,
      gesetze: [{ ...law, status: 'ausweich', route: 'eu', rprog: 0, rdur: 8 }],
      eu: {
        klima: { umwelt_energie: 50 }, klimaSperre: {}, ratsvorsitz: false, ratsvorsitzStartMonat: 0,
        ratsvorsitzPrioritaeten: [], umsetzungsfristen: [], foerdermittelBeantragt: [],
        aktiveRoute: {
          gesetzId: law.id, phase: 2, startMonat: 2, dauer: 8, erfolgschance: 1, verwässert: false, rechtsform,
        },
      },
    };
  }

  it('Verordnung: sofort, abzüglich Kofinanzierung', () => {
    const start = euRoute('verordnung', 4);
    const kofi = berechneKofinanzierung('umwelt_energie', start);
    expect(kofi).toBeCloseTo(0.3);
    const s = resolveEURoute(start, undefined, 4);
    expect(laufend(s) - laufend(start)).toBeCloseTo(4 * (1 - kofi));
  });

  it('Richtlinie ab Stufe 3: erst mit der nationalen Umsetzung, genau einmal', () => {
    const start = euRoute('richtlinie', 4, teuer({ pflichtausgaben_delta: 10 }));
    const pflicht = berechnePflichtausgaben(start);
    const beschlossen = resolveEURoute(start, undefined, 4);
    expect(beschlossen.gesetze[0].status).toBe('beschlossen');
    expect(istHaushaltswirksam(beschlossen, beschlossen.gesetze[0])).toBe(false);
    expect(laufend(beschlossen)).toBe(laufend(start));
    expect(berechnePflichtausgaben(beschlossen)).toBe(pflicht);

    const umgesetzt = umsetzenRichtlinie(beschlossen, 'test_law');
    expect(laufend(umgesetzt) - laufend(start)).toBeCloseTo(2.8);
    expect(berechnePflichtausgaben(umgesetzt)).toBe(pflicht + 7);
    const danach = advanceEURoute({ ...umgesetzt, month: 40 }, undefined, 4);
    expect(laufend(danach)).toBe(laufend(umgesetzt));
  });

  it('Richtlinie auf Stufe 2: Buchung bei automatischer Umsetzung, genau einmal', () => {
    const start = euRoute('richtlinie', 2);
    const beschlossen = resolveEURoute(start, undefined, 2);
    expect(laufend(advanceEURoute({ ...beschlossen, month: 13 }, undefined, 2))).toBe(laufend(start));
    const umgesetzt = advanceEURoute({ ...beschlossen, month: 14 }, undefined, 2);
    expect(laufend(umgesetzt) - laufend(start)).toBeCloseTo(2.8);
    expect(laufend(advanceEURoute({ ...umgesetzt, month: 15 }, undefined, 2))).toBe(laufend(umgesetzt));
  });

  it('Ausweichroute schafft keinen Kreditspielraum (GG-Änderung)', () => {
    const law = makeLaw({ id: 'schuldenbremse_reform', status: 'beschlossen', haushaltsWeg: haushaltsWegFuerRoute('land') });
    const s = makeState({ gesetze: [law] });
    expect(applyGesetzKosten(s, law.id).haushalt!.schuldenbremseSpielraum).toBe(s.haushalt!.schuldenbremseSpielraum);
  });
});
