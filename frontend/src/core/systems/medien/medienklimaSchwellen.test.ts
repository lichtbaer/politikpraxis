import { describe, it, expect } from 'vitest';
import { MEDIENKLIMA_SCHWELLEN, medienklimaZone } from './medienklimaSchwellen';
import { getMedienPkZusatzkosten } from './medienAkteure';
import { MK_SCHWELLE_KRITISCH, MK_SCHWELLE_POSITIV } from '../../../ui/lib/chartTheme';

describe('Medienklima-Schwellen', () => {
  it('Engine-Werte bleiben wie vor der Zusammenführung (keine Balance-Änderung)', () => {
    expect(MEDIENKLIMA_SCHWELLEN).toEqual({
      pkAufschlag: 20,
      wahlMalus: 25,
      kritisch: 30,
      regierungserklaerungErfolg: 50,
      positiv: 65,
      milieuVerstaerkung: 75,
    });
  });

  it('Anzeige nutzt dieselben Grenzen wie die Engine', () => {
    expect(MK_SCHWELLE_KRITISCH).toBe(MEDIENKLIMA_SCHWELLEN.kritisch);
    expect(MK_SCHWELLE_POSITIV).toBe(MEDIENKLIMA_SCHWELLEN.positiv);
  });

  it('Zonen: kritisch unter 30, positiv über 65', () => {
    expect(medienklimaZone(29)).toBe('kritisch');
    expect(medienklimaZone(30)).toBe('neutral');
    expect(medienklimaZone(65)).toBe('neutral');
    expect(medienklimaZone(66)).toBe('positiv');
  });

  it('PK-Aufschlag greift unter 20', () => {
    expect(getMedienPkZusatzkosten(19)).toBe(3);
    expect(getMedienPkZusatzkosten(20)).toBe(0);
  });
});
