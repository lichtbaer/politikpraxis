import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { ContentBundle, GameState } from './types';
import type { MetrikLogEntry } from './ursachenTracking';

/** Fängt jeden Aufruf der Monatszusammenfassung samt metrikLog ab (echte Implementierung läuft weiter). */
const aufrufe: Array<{ vor: GameState; nach: GameState; log: MetrikLogEntry[] }> = [];
vi.mock('./monatszusammenfassung', async (importOriginal) => {
  const orig = await importOriginal<typeof import('./monatszusammenfassung')>();
  return {
    ...orig,
    berechneMonatsDiff: (vor: GameState, nach: GameState, content: ContentBundle, log?: MetrikLogEntry[]) => {
      aufrufe.push({ vor, nach, log: log ?? [] });
      return orig.berechneMonatsDiff(vor, nach, content, log);
    },
  };
});

const { runSingleSim } = await import('./simulation/balanceSim');
const { strategieImmerEinbringen, strategieRandom } = await import('./simulation/strategien');
const { echterContent } = await import('./simulation/echterContent');
const { berechneTopUrsachen } = await import('./monatszusammenfassung');
const { SYSTEM_QUELLE } = await import('./ursachenTracking');
const { ENGINE_PIPELINE } = await import('./engine');

const content = echterContent();

function summe(log: MetrikLogEntry[], metrik: MetrikLogEntry['metrik']): number {
  return log.filter((e) => e.metrik === metrik).reduce((s, e) => s + e.delta, 0);
}

describe('#270 Ursachen-Zerlegung Zustimmung/Koalition/Medienklima', () => {
  beforeEach(() => {
    aufrufe.length = 0;
  });

  it.each([1, 2, 3, 4])('Stufe %i: die Quellen summieren sich exakt zum Monats-Delta', (stufe) => {
    runSingleSim(content, strategieImmerEinbringen, stufe);
    runSingleSim(content, strategieRandom, stufe);
    expect(aufrufe.length).toBeGreaterThan(40);
    for (const { vor, nach, log } of aufrufe) {
      expect(summe(log, 'koalition')).toBeCloseTo(nach.coalition - vor.coalition, 6);
      expect(summe(log, 'medienklima')).toBeCloseTo(
        (nach.medienKlima ?? nach.zust.g) - (vor.medienKlima ?? vor.zust.g),
        6,
      );
      expect(summe(log, 'zustimmung')).toBeCloseTo(nach.zust.g - vor.zust.g, 6);
    }
  });

  it('verteilt Zustimmung auf mehrere Quellen statt pauschal auf die Neuberechnung', () => {
    runSingleSim(content, strategieImmerEinbringen, 4);
    const quellen = new Set(aufrufe.flatMap(({ log }) => log.filter((e) => e.metrik === 'zustimmung').map((e) => e.quelle)));
    expect(quellen.has('amtsabnutzung')).toBe(true);
    expect(quellen.size).toBeGreaterThanOrEqual(4);
    // Die Neuberechnung selbst trägt nur Rundung bzw. Karlsruhe-Malus bei
    for (const { log } of aufrufe) {
      const rest = log.filter((e) => e.metrik === 'zustimmung' && e.quelle === 'sonstiges');
      for (const e of rest) expect(Math.abs(e.delta)).toBeLessThanOrEqual(0.5 + 1e-9);
    }
  });

  it('jede System-ID der Engine ist einer Quelle zugeordnet oder bewusst „sonstiges“', () => {
    const ohneWirkung = new Set([
      'pruneExpiredCooldowns', 'trackUrteilVerlaufPre', 'roundKpi', 'zustimmungBlock', 'trackApprovalHistory',
      'trackKPIAndSaldoHistory', 'trackMilieuHistory', 'trackUrteilVerlauf', 'misstrauensvotumWarnung',
      'attachTickLogAndDiagnostics', 'berechneMonatsDiffFn', 'trackMedienKlimaHistoryAndSync', 'logSlowTick',
    ]);
    const ids = ENGINE_PIPELINE.flatMap((p) => p.systems.map((s) => s.id));
    const unbekannt = ids.filter((id) => !(id in SYSTEM_QUELLE) && !ohneWirkung.has(id));
    expect(unbekannt).toEqual([]);
  });

  it('berechneTopUrsachen zeigt Quellen statt des Aggregats, wenn ein metrikLog vorliegt', () => {
    const nach = { tickLog: [] } as unknown as GameState;
    const diff = {
      wahlprognose_delta: -3, medienklima_delta: 0, koalition_delta: 4, pk_delta: 0, saldo_delta: 0,
      events_ausgeloest: [],
    } as unknown as Parameters<typeof berechneTopUrsachen>[1];
    const log: MetrikLogEntry[] = [
      { quelle: 'koalitionspartner', metrik: 'koalition', delta: 3 },
      { quelle: 'kabinett', metrik: 'koalition', delta: 1.2 },
      { quelle: 'ereignisse', metrik: 'zustimmung', delta: -2.4 },
      { quelle: 'amtsabnutzung', metrik: 'zustimmung', delta: -0.3 },
      { quelle: 'vormonat', metrik: 'zustimmung', delta: -0.4 },
    ];
    const u = berechneTopUrsachen(nach, diff, undefined, log);
    expect(u).toEqual([
      { kategorie: 'koalition', art: 'zahl', quelle: 'koalitionspartner', delta: 3, gewicht: 3 },
      { kategorie: 'zustimmung', art: 'zahl', quelle: 'ereignisse', delta: -2.4, gewicht: 2.4 },
      { kategorie: 'koalition', art: 'zahl', quelle: 'kabinett', delta: 1.2, gewicht: 1.2 },
    ]);
    // Ohne metrikLog: altes Aggregat
    const alt = berechneTopUrsachen(nach, diff);
    expect(alt.map((x) => [x.kategorie, x.quelle, x.delta])).toEqual([
      ['koalition', undefined, 4],
      ['zustimmung', undefined, -3],
    ]);
  });

  it('fällt aufs Aggregat zurück, wenn keine einzelne Quelle die Schwelle erreicht', () => {
    const nach = { tickLog: [] } as unknown as GameState;
    const diff = {
      wahlprognose_delta: 2, medienklima_delta: 0, koalition_delta: 0, pk_delta: 0, saldo_delta: 0,
      events_ausgeloest: [],
    } as unknown as Parameters<typeof berechneTopUrsachen>[1];
    const log: MetrikLogEntry[] = [
      { quelle: 'ereignisse', metrik: 'zustimmung', delta: 0.8 },
      { quelle: 'gesetzwirkung', metrik: 'zustimmung', delta: 0.7 },
      { quelle: 'vormonat', metrik: 'zustimmung', delta: 0.6 },
    ];
    expect(berechneTopUrsachen(nach, diff, undefined, log)).toEqual([
      { kategorie: 'zustimmung', art: 'zahl', delta: 2, gewicht: 2 },
    ]);
  });
});
