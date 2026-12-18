import { describe, it, expect } from 'vitest';
import { recalcApproval, applyPendingEffects, applyKPIDrift, scheduleEffects, decayZustOffsets, addZustOffset } from './economy';
import { makeState } from '../../test-helpers';
import { ZUST_OFFSET_MAX, ZUST_OFFSET_DECAY, KPI_AL_BOUNDS, KPI_HH_BOUNDS } from '../../constants';
import type { KPI, Approval } from '../../types';

function makeKpi(overrides: Partial<KPI> = {}): KPI {
  return { al: 5, hh: 1, gi: 30, zf: 55, ...overrides };
}

function makeApproval(overrides: Partial<Approval> = {}): Approval {
  return { g: 52, arbeit: 58, mitte: 54, prog: 44, ...overrides };
}

describe('recalcApproval', () => {
  it('gibt alle vier Zustimmungswerte zurück', () => {
    const result = recalcApproval(makeKpi(), makeApproval());
    expect(result).toHaveProperty('g');
    expect(result).toHaveProperty('arbeit');
    expect(result).toHaveProperty('mitte');
    expect(result).toHaveProperty('prog');
  });

  it('niedrige Arbeitslosigkeit erhöht Gesamtzustimmung', () => {
    const lowAl = recalcApproval(makeKpi({ al: 3 }), makeApproval());
    const highAl = recalcApproval(makeKpi({ al: 12 }), makeApproval());
    expect(lowAl.g).toBeGreaterThan(highAl.g);
  });

  it('hoher Haushaltssaldo erhöht mitte-Segment', () => {
    const goodHh = recalcApproval(makeKpi({ hh: 5 }), makeApproval());
    const badHh = recalcApproval(makeKpi({ hh: -5 }), makeApproval());
    expect(goodHh.mitte).toBeGreaterThan(badHh.mitte);
  });

  it('hohe Ungleichheit senkt Gesamtzustimmung', () => {
    const lowGi = recalcApproval(makeKpi({ gi: 20 }), makeApproval());
    const highGi = recalcApproval(makeKpi({ gi: 55 }), makeApproval());
    expect(lowGi.g).toBeGreaterThan(highGi.g);
  });

  it('Werte werden auf gültige Bereiche geclampt', () => {
    const extreme = recalcApproval(makeKpi({ al: 0, hh: 10, gi: 10, zf: 100 }), makeApproval());
    expect(extreme.g).toBeLessThanOrEqual(100);
    expect(extreme.g).toBeGreaterThanOrEqual(0);
    expect(extreme.arbeit).toBeGreaterThanOrEqual(0);
    expect(extreme.mitte).toBeGreaterThanOrEqual(0);
    expect(extreme.prog).toBeGreaterThanOrEqual(0);
  });

  it('zustOffsets werden additiv auf die Segmente angewendet', () => {
    const ohne = recalcApproval(makeKpi(), makeApproval());
    const mit = recalcApproval(makeKpi(), makeApproval(), { arbeit: 5, mitte: -3, prog: 0 });
    expect(mit.arbeit).toBe(ohne.arbeit + 5);
    expect(mit.mitte).toBe(ohne.mitte - 3);
    expect(mit.prog).toBe(ohne.prog);
    expect(mit.g).toBe(ohne.g);
  });
});

describe('zustOffsets (Decay & Clamp)', () => {
  it('addZustOffset clampt auf ±ZUST_OFFSET_MAX', () => {
    let o = addZustOffset(undefined, 'arbeit', 10);
    o = addZustOffset(o, 'arbeit', 10);
    expect(o.arbeit).toBe(ZUST_OFFSET_MAX);
    let n = addZustOffset(undefined, 'prog', -20);
    expect(n.prog).toBe(-ZUST_OFFSET_MAX);
    n = addZustOffset(n, 'mitte', 4);
    expect(n.mitte).toBe(4);
    expect(n.prog).toBe(-ZUST_OFFSET_MAX);
  });

  it('decayZustOffsets lässt Offsets monatlich abklingen', () => {
    const decayed = decayZustOffsets({ arbeit: 10, mitte: 0, prog: -10 });
    expect(decayed?.arbeit).toBeCloseTo(10 * ZUST_OFFSET_DECAY, 2);
    expect(decayed?.prog).toBeCloseTo(-10 * ZUST_OFFSET_DECAY, 2);
    expect(decayed?.mitte).toBe(0);
  });

  it('decayZustOffsets gibt undefined zurück wenn alles abgeklungen ist', () => {
    expect(decayZustOffsets(undefined)).toBeUndefined();
    expect(decayZustOffsets({ arbeit: 0.4, mitte: 0, prog: -0.3 })).toBeUndefined();
  });
});

describe('applyPendingEffects', () => {
  it('wendet fällige Effekte an und entfernt sie aus pending', () => {
    const state = makeState({
      month: 5,
      kpi: makeKpi({ al: 6 }),
      pending: [
        { month: 5, key: 'al', delta: -1, label: 'Arbeitsmarktreform' },
        { month: 8, key: 'hh', delta: 2, label: 'Sparpaket' },
      ],
    });
    const result = applyPendingEffects(state);
    expect(result.kpi.al).toBeCloseTo(5, 1);
    expect(result.pending).toHaveLength(1);
    expect(result.pending[0].key).toBe('hh');
  });

  it('wendet keine zukünftigen Effekte an', () => {
    const state = makeState({
      month: 3,
      kpi: makeKpi(),
      pending: [{ month: 5, key: 'al', delta: -1, label: 'Test' }],
    });
    const result = applyPendingEffects(state);
    expect(result.kpi.al).toBe(state.kpi.al);
    expect(result.pending).toHaveLength(1);
  });

  it('clampt AL auf die Untergrenze aus KPI_AL_BOUNDS', () => {
    const state = makeState({
      month: 5,
      kpi: makeKpi({ al: 2.5 }),
      pending: [{ month: 5, key: 'al', delta: -2, label: 'Test' }],
    });
    const result = applyPendingEffects(state);
    expect(result.kpi.al).toBe(KPI_AL_BOUNDS[0]);
  });

  it('lässt den Haushaltssaldo durch Ausgabengesetze ins Minus fallen', () => {
    const state = makeState({
      month: 5,
      kpi: makeKpi({ hh: 0.2 }),
      pending: [{ month: 5, key: 'hh', delta: -0.5, label: 'Ausgabengesetz' }],
    });
    const result = applyPendingEffects(state);
    expect(result.kpi.hh).toBeCloseTo(-0.3, 5);
  });

  it('clampt HH auf KPI_HH_BOUNDS', () => {
    const state = makeState({
      month: 5,
      kpi: makeKpi({ hh: KPI_HH_BOUNDS[0] + 0.5 }),
      pending: [{ month: 5, key: 'hh', delta: -3, label: 'Test' }],
    });
    expect(applyPendingEffects(state).kpi.hh).toBe(KPI_HH_BOUNDS[0]);
  });

  it('clampt ZF auf maximum 100', () => {
    const state = makeState({
      month: 5,
      kpi: makeKpi({ zf: 99 }),
      pending: [{ month: 5, key: 'zf', delta: 5, label: 'Test' }],
    });
    const result = applyPendingEffects(state);
    expect(result.kpi.zf).toBeLessThanOrEqual(100);
  });

  it('erzeugt Log-Einträge für angewandte Effekte', () => {
    const state = makeState({
      month: 5,
      kpi: makeKpi(),
      pending: [{ month: 5, key: 'al', delta: -1, label: 'Reform' }],
      log: [],
    });
    const result = applyPendingEffects(state);
    expect(result.log.length).toBeGreaterThan(0);
    expect(result.log[0].msg).toContain('Reform');
  });
});

describe('applyKPIDrift', () => {
  it('gibt ein neues KPI-Objekt zurück', () => {
    const kpi = makeKpi();
    const result = applyKPIDrift(kpi);
    expect(result).not.toBe(kpi);
  });

  it('ändert KPI-Werte nur innerhalb der Bounds', () => {
    // Wiederholte Aufrufe sollten nie Out-of-Bounds gehen
    let kpi = makeKpi({ al: 2, hh: -10, gi: 10, zf: 20 });
    for (let i = 0; i < 100; i++) {
      kpi = applyKPIDrift(kpi);
    }
    expect(kpi.al).toBeGreaterThanOrEqual(2);
    expect(kpi.al).toBeLessThanOrEqual(15);
    expect(kpi.hh).toBeGreaterThanOrEqual(-10);
    expect(kpi.hh).toBeLessThanOrEqual(10);
    expect(kpi.gi).toBeGreaterThanOrEqual(10);
    expect(kpi.gi).toBeLessThanOrEqual(60);
    expect(kpi.zf).toBeGreaterThanOrEqual(20);
    expect(kpi.zf).toBeLessThanOrEqual(80);
  });
});

describe('scheduleEffects', () => {
  it('fügt neue pending-Einträge hinzu', () => {
    const state = makeState({ month: 3, pending: [] });
    const law = { effekte: { al: -1, hh: 0.5 }, lag: 3, kurz: 'Testgesetz', gesetzId: 'g1' };
    const result = scheduleEffects(state, law);
    expect(result.pending).toHaveLength(2);
    expect(result.pending[0]).toEqual({
      month: 6,
      key: 'al',
      delta: -1,
      label: 'Testgesetz',
      gesetzId: 'g1',
    });
    expect(result.pending[1]).toEqual({
      month: 6,
      key: 'hh',
      delta: 0.5,
      label: 'Testgesetz',
      gesetzId: 'g1',
    });
  });

  it('erhält bestehende pending-Einträge', () => {
    const existing = { month: 10, key: 'zf' as const, delta: 2, label: 'Alt' };
    const state = makeState({ month: 3, pending: [existing] });
    const law = { effekte: { al: -1 }, lag: 2, kurz: 'Neu' };
    const result = scheduleEffects(state, law);
    expect(result.pending).toHaveLength(2);
    expect(result.pending[0]).toEqual(existing);
  });
});
