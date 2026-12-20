/**
 * Vorzeichen der Gesetzeskosten im echten Content (Migration 077).
 *
 * Die Engine liest `kosten_laufend` und `kosten_einmalig` positiv als Kosten
 * (`applyGesetzKosten`, `haushaltsWirkung`, `gegenfinanzierungsBedarf`, AgendaCard).
 * Bis Migration 076 waren 42 Gesetze negativ eingetragen und zählten dadurch als
 * Entlastung. Dieser Test hält den Content auf einem Vorzeichen.
 */
import { describe, it, expect } from 'vitest';
import { echterContent } from './echterContent';
import { haushaltsWirkung } from '../urteil';
import { gegenfinanzierungsBedarf } from '../systems/economics/gegenfinanzierung';

/** Gewollte Einsparungen bzw. Erlöse (negativer Kostenwert). */
const EINSPARUNGEN: Record<string, string> = {
  buerokratieabbau: 'laufende Einsparung durch weniger Verwaltungsaufwand',
  laenderkompetenz: 'laufende Einsparung durch Aufgabenübertragung',
  privatisierung_infrastruktur: 'einmaliger Verkaufserlös',
};

describe('Gesetzeskosten: ein Vorzeichen im Content', () => {
  const gesetze = echterContent().laws;

  it('negative Kosten nur bei ausgewiesenen Einsparungen', () => {
    const negativ = gesetze
      .filter((g) => (g.kosten_laufend ?? 0) < 0 || (g.kosten_einmalig ?? 0) < 0)
      .map((g) => g.id)
      .sort();
    expect(negativ).toEqual(Object.keys(EINSPARUNGEN).sort());
  });

  it('Förderprogramme belasten den Haushalt und verlangen Gegenfinanzierung', () => {
    for (const id of ['wasserstoffkernnetz_industrie', 'polizei_ausstattung', 'ee', 'pflegereform']) {
      const g = gesetze.find((x) => x.id === id);
      expect(g, id).toBeDefined();
      expect(haushaltsWirkung(g!), id).toBeLessThan(0);
      expect(gegenfinanzierungsBedarf(g!), id).toBeGreaterThan(0);
    }
  });

  it('Einsparungen entlasten und verlangen keine Gegenfinanzierung', () => {
    for (const id of Object.keys(EINSPARUNGEN)) {
      const g = gesetze.find((x) => x.id === id)!;
      expect(haushaltsWirkung(g), id).toBeGreaterThan(0);
      expect(gegenfinanzierungsBedarf(g), id).toBe(0);
    }
  });
});
