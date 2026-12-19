import { describe, it, expect } from 'vitest';
import {
  GEGENGESCHAEFT_KOALITION_MALUS,
  KOMPROMISS_WIRKUNG,
  LAENDERANTEIL_BR_BONUS,
  OPPOSITIONS_ZUSAGE_PROZENT,
  PK_VERFASSUNGSKOMPROMISS,
  kannVerfassungskompromissVerhandeln,
  schuldenbremseSpielraumDurchGesetz,
  verfassungsKompromissBrBonus,
  verfassungsKompromissBtModifikator,
  verfassungsKompromissSperre,
  verhandleVerfassungskompromiss,
} from './verfassungskompromiss';
import { berechneJaBreakdown, resolveEingebrachteAbstimmung } from '../parliament/parliament';
import { applyGesetzKosten, createInitialHaushalt } from '../economics/haushalt';
import { KOALITION_SITZANTEIL } from '../../constants';
import { makeState, makeLaw } from '../../test-helpers';
import type { Law } from '../../types';

const NEUTRAL = { wirtschaft: 0, gesellschaft: 0, staat: 0 };

function reform(overrides: Partial<Law> = {}): Law {
  return makeLaw({
    id: 'schuldenbremse_reform',
    kurz: 'SBR',
    tags: ['bund'],
    status: 'entwurf',
    ja: 60,
    nein: 40,
    effekte: { zf: 3, al: -0.3 },
    ideologie: NEUTRAL,
    ...overrides,
  });
}

describe('verfassungsKompromissBtModifikator — Art. 79 Abs. 2 GG', () => {
  it('ohne Kompromiss: Ja-Quote auf den Sitzanteil der Koalition gedeckelt', () => {
    expect(verfassungsKompromissBtModifikator(reform(), 75, 3)).toBe(KOALITION_SITZANTEIL - 75);
    expect(verfassungsKompromissBtModifikator(reform(), 50, 3)).toBe(0);
  });

  it('mit Kompromiss: Opposition stimmt mit', () => {
    expect(
      verfassungsKompromissBtModifikator(reform({ verfassungsKompromiss: 'abstriche' }), 60, 3),
    ).toBe(OPPOSITIONS_ZUSAGE_PROZENT);
  });

  it('keine GG-Änderung oder Stufe 1: kein Einfluss', () => {
    expect(verfassungsKompromissBtModifikator(makeLaw({ id: 'mindestlohn' }), 80, 4)).toBe(0);
    expect(verfassungsKompromissBtModifikator(reform(), 80, 1)).toBe(0);
  });
});

describe('verhandleVerfassungskompromiss', () => {
  it('kostet PK, setzt den Kompromiss und skaliert die Wirkung (Abstriche)', () => {
    const state = makeState({ gesetze: [reform()], pk: 50 });
    const next = verhandleVerfassungskompromiss(state, 'schuldenbremse_reform', 'abstriche', 3);
    const law = next.gesetze[0];
    expect(next.pk).toBe(50 - PK_VERFASSUNGSKOMPROMISS);
    expect(law.verfassungsKompromiss).toBe('abstriche');
    expect(law.wirkungFaktor).toBe(KOMPROMISS_WIRKUNG.abstriche);
    expect(law.effekte.zf).toBeCloseTo(3 * KOMPROMISS_WIRKUNG.abstriche);
    expect(next.log.some((l) => l.msg === 'game:verfassungskompromiss.log.abstriche')).toBe(true);
  });

  it('Gegengeschäft: volle Wirkung, Koalition leidet', () => {
    const state = makeState({ gesetze: [reform()], pk: 50, coalition: 70 });
    const next = verhandleVerfassungskompromiss(state, 'schuldenbremse_reform', 'gegengeschaeft', 3);
    expect(next.gesetze[0].effekte.zf).toBe(3);
    expect(next.gesetze[0].wirkungFaktor).toBeUndefined();
    expect(next.coalition).toBe(70 - GEGENGESCHAEFT_KOALITION_MALUS);
  });

  it('Länderanteil: Bundesrats-Bonus', () => {
    expect(verfassungsKompromissBrBonus(reform({ verfassungsKompromiss: 'laenderanteil' }))).toBe(LAENDERANTEIL_BR_BONUS);
    expect(verfassungsKompromissBrBonus(reform({ verfassungsKompromiss: 'abstriche' }))).toBe(0);
  });

  it('nur einmal, nur GG-Änderungen, nur vor der BT-Abstimmung, nur mit PK, nicht auf Stufe 1', () => {
    const base = makeState({ gesetze: [reform(), makeLaw({ id: 'mindestlohn' })], pk: 50 });
    expect(kannVerfassungskompromissVerhandeln(base, 'schuldenbremse_reform', 3)).toBe(true);
    expect(verfassungsKompromissSperre(base, 'schuldenbremse_reform', 1)).toBe('feature');
    expect(verfassungsKompromissSperre(base, 'mindestlohn', 3)).toBe('keine_gg_aenderung');
    expect(verfassungsKompromissSperre({ ...base, pk: 5 }, 'schuldenbremse_reform', 3)).toBe('pk');
    const passed = makeState({ gesetze: [reform({ status: 'bt_passed' })], pk: 50 });
    expect(verfassungsKompromissSperre(passed, 'schuldenbremse_reform', 3)).toBe('status');
    const einmal = verhandleVerfassungskompromiss(base, 'schuldenbremse_reform', 'abstriche', 3);
    expect(verfassungsKompromissSperre(einmal, 'schuldenbremse_reform', 3)).toBe('bereits_verhandelt');
    expect(verhandleVerfassungskompromiss(einmal, 'schuldenbremse_reform', 'gegengeschaeft', 3)).toBe(einmal);
  });
});

describe('Bundestagsabstimmung über eine GG-Änderung', () => {
  function eingebracht(law: Law) {
    return makeState({
      gesetze: [law],
      eingebrachteGesetze: [{ gesetzId: law.id, abstimmungMonat: 5, eingebrachtMonat: 3, lagMonths: 2 }],
      month: 5,
    });
  }

  it('Lobbying allein reicht nicht: 80 % Basis-Ja scheitern ohne Opposition', () => {
    const state = eingebracht(reform({ status: 'eingebracht', ja: 80 }));
    const { effectiveJa, modifikatoren } = berechneJaBreakdown(state, state.gesetze[0], 'schuldenbremse_reform', 3);
    expect(effectiveJa).toBe(KOALITION_SITZANTEIL);
    expect(modifikatoren.some((m) => m.key === 'ohneOppositionsKompromiss')).toBe(true);
    const result = resolveEingebrachteAbstimmung(state, { gesetzId: 'schuldenbremse_reform' }, { complexity: 2, milieus: [] });
    expect(result.gesetze[0].status).toBe('blockiert');
    expect(result.gesetze[0].blockiert).toBe('bundestag');
  });

  it('mit Kompromiss reicht die Basis-Quote für 2/3', () => {
    const state = eingebracht(reform({ status: 'eingebracht', ja: 60, verfassungsKompromiss: 'abstriche' }));
    const result = resolveEingebrachteAbstimmung(state, { gesetzId: 'schuldenbremse_reform' }, { complexity: 2, milieus: [] });
    expect(result.gesetze[0].status).toBe('bt_passed');
  });
});

describe('Schuldenbremse-Reform schafft Kreditspielraum', () => {
  it('+20 Mrd. Spielraum, mit Kompromiss/Vermittlung skaliert', () => {
    expect(schuldenbremseSpielraumDurchGesetz({ id: 'schuldenbremse_reform' })).toBe(20);
    expect(schuldenbremseSpielraumDurchGesetz({ id: 'schuldenbremse_reform', wirkungFaktor: 0.7 })).toBe(14);
    expect(schuldenbremseSpielraumDurchGesetz({ id: 'mindestlohn' })).toBe(0);
  });

  it('applyGesetzKosten erhöht den Spielraum, nicht die Einnahmen', () => {
    const base = makeState({ gesetze: [reform({ status: 'beschlossen', einnahmeeffekt: 0 })] });
    const state = { ...base, haushalt: { ...createInitialHaushalt(base), schuldenbremseSpielraum: 5 } };
    const next = applyGesetzKosten(state, 'schuldenbremse_reform');
    expect(next.haushalt?.schuldenbremseSpielraum).toBe(25);
    expect(next.haushalt?.steuerpolitikModifikator).toBe(state.haushalt.steuerpolitikModifikator);
  });
});
