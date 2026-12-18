import { describe, it, expect } from 'vitest';
import {
  BR_QUOREN_LAENDER,
  BR_QUOREN_STIMMEN,
  bewerteBundesratAbstimmung,
  brAbstimmungsMonat,
  brauchtBundesrat,
  erreichtBundestagsQuorum,
  istLaenderSteuerGesetz,
  istVerfassungsaendernd,
  istZustimmungsgesetz,
  kannEinspruchZurueckweisen,
} from './gesetzgebungsverfahren';
import { resolveEingebrachteAbstimmung } from '../parliament/parliament';
import { executeBundesratVote } from './bundesrat';
import { makeState, makeLaw, makeFraktion } from '../../test-helpers';
import type { Law } from '../../types';

describe('istZustimmungsgesetz — Default-Ableitung (Art. 77/78/79/105 GG)', () => {
  it('expliziter Content-Wert hat Vorrang', () => {
    expect(istZustimmungsgesetz({ tags: ['bund', 'land'], zustimmungspflichtig: false })).toBe(false);
    expect(istZustimmungsgesetz({ tags: ['bund'], zustimmungspflichtig: true })).toBe(true);
  });

  it('land-Tag → Zustimmungsgesetz', () => {
    expect(istZustimmungsgesetz({ id: 'x', tags: ['bund', 'land'] })).toBe(true);
  });

  it('reines Bundesgesetz ohne Länderbezug → Einspruchsgesetz (Regelfall)', () => {
    expect(istZustimmungsgesetz({ id: 'mindestlohn', tags: ['bund', 'kommunen'] })).toBe(false);
    expect(istZustimmungsgesetz({ id: 'co2_plus_25', tags: ['bund', 'eu'], steuer_id: 'co2_steuer' })).toBe(false);
  });

  it('Steuern mit Länder-/Gemeindeaufkommen → Zustimmungsgesetz (Art. 105 Abs. 3)', () => {
    expect(istLaenderSteuerGesetz({ id: 'est_plus_2', steuer_id: 'einkommensteuer' })).toBe(true);
    expect(istZustimmungsgesetz({ id: 'koerp_minus_3', tags: ['bund'] })).toBe(true);
    expect(istZustimmungsgesetz({ id: 'mwst_plus_1', tags: ['bund'] })).toBe(true);
    expect(istZustimmungsgesetz({ id: 'vermoegensteuer_einfuehren', tags: ['bund'], steuer_id: 'vermoegensteuer' })).toBe(true);
    expect(istZustimmungsgesetz({ id: 'erbschaftssteuer', tags: ['bund'] })).toBe(true);
    // Digitalsteuer steht dem Bund zu (keine Gemeinschaftsteuer)
    expect(istZustimmungsgesetz({ id: 'digitalsteuer_einfuehren', tags: ['bund', 'eu'], steuer_id: 'digitalsteuer' })).toBe(false);
  });

  it('Grundgesetzänderungen sind zustimmungsbedürftig', () => {
    expect(istVerfassungsaendernd({ id: 'schuldenbremse_reform' })).toBe(true);
    expect(istVerfassungsaendernd({ id: 'verfassungsreform' })).toBe(true);
    expect(istVerfassungsaendernd({ id: 'mindestlohn' })).toBe(false);
    expect(istVerfassungsaendernd({ id: 'mindestlohn', verfassungsaendernd: true })).toBe(true);
    expect(istZustimmungsgesetz({ id: 'schuldenbremse_reform', tags: ['bund'] })).toBe(true);
  });
});

describe('Bundestag-Quorum', () => {
  it('einfaches Gesetz: > 50 %', () => {
    expect(erreichtBundestagsQuorum({ id: 'x' }, 51)).toBe(true);
    expect(erreichtBundestagsQuorum({ id: 'x' }, 50)).toBe(false);
  });

  it('Grundgesetzänderung: 2/3 der Mitglieder (Art. 79 Abs. 2)', () => {
    expect(erreichtBundestagsQuorum({ id: 'schuldenbremse_reform' }, 60)).toBe(false);
    expect(erreichtBundestagsQuorum({ id: 'schuldenbremse_reform' }, 67)).toBe(true);
  });
});

describe('bewerteBundesratAbstimmung', () => {
  const einspruch = { id: 'x', tags: ['bund' as const] };
  const zustimmung = { id: 'y', tags: ['bund' as const, 'land' as const] };

  it('Einspruchsgesetz: Enthaltungen lassen das Gesetz passieren', () => {
    // 30 Ja, 20 Nein, 19 Enthaltung: keine Mehrheit für, aber auch keine gegen das Gesetz
    expect(bewerteBundesratAbstimmung(einspruch, { ja: 30, nein: 20 }, BR_QUOREN_STIMMEN, 4)).toBe('zustande');
    expect(bewerteBundesratAbstimmung(zustimmung, { ja: 30, nein: 20 }, BR_QUOREN_STIMMEN, 4)).toBe('zustimmung_verweigert');
  });

  it('Einspruchsgesetz: Einspruch braucht 35/69, qualifiziert 46/69', () => {
    expect(bewerteBundesratAbstimmung(einspruch, { ja: 20, nein: 34 }, BR_QUOREN_STIMMEN, 4)).toBe('zustande');
    expect(bewerteBundesratAbstimmung(einspruch, { ja: 20, nein: 35 }, BR_QUOREN_STIMMEN, 4)).toBe('einspruch');
    expect(bewerteBundesratAbstimmung(einspruch, { ja: 0, nein: 46 }, BR_QUOREN_STIMMEN, 4)).toBe('einspruch_qualifiziert');
  });

  it('Zustimmungsgesetz: Ja ≥ 35/69', () => {
    expect(bewerteBundesratAbstimmung(zustimmung, { ja: 35, nein: 34 }, BR_QUOREN_STIMMEN, 4)).toBe('zustande');
  });

  it('Grundgesetzänderung: 46/69 Ja nötig', () => {
    const gg = { id: 'schuldenbremse_reform', tags: ['bund' as const] };
    expect(bewerteBundesratAbstimmung(gg, { ja: 45, nein: 24 }, BR_QUOREN_STIMMEN, 4)).toBe('zustimmung_verweigert');
    expect(bewerteBundesratAbstimmung(gg, { ja: 46, nein: 23 }, BR_QUOREN_STIMMEN, 4)).toBe('zustande');
    // vereinfachtes 16-Länder-Modell: 11 von 16
    expect(bewerteBundesratAbstimmung(gg, { ja: 10, nein: 6 }, BR_QUOREN_LAENDER, 2)).toBe('zustimmung_verweigert');
    expect(bewerteBundesratAbstimmung(gg, { ja: 11, nein: 5 }, BR_QUOREN_LAENDER, 2)).toBe('zustande');
  });

  it('ohne Feature einspruch_vs_zustimmung wird jedes Gesetz wie ein Zustimmungsgesetz gewertet', () => {
    expect(bewerteBundesratAbstimmung(einspruch, { ja: 30, nein: 20 }, BR_QUOREN_STIMMEN, 1)).toBe('zustimmung_verweigert');
  });
});

describe('kannEinspruchZurueckweisen (Art. 77 Abs. 4 GG)', () => {
  it('einfacher Einspruch: absolute Mehrheit', () => {
    expect(kannEinspruchZurueckweisen({ ja: 51 })).toBe(true);
    expect(kannEinspruchZurueckweisen({ ja: 50 })).toBe(false);
  });
  it('2/3-Einspruch: 2/3 im Bundestag', () => {
    expect(kannEinspruchZurueckweisen({ ja: 60, brEinspruchQualifiziert: true })).toBe(false);
    expect(kannEinspruchZurueckweisen({ ja: 67, brEinspruchQualifiziert: true })).toBe(true);
  });
});

describe('Weg in den Bundesrat', () => {
  it('Bundesrat ab Stufe 2 für jedes Gesetz, Stufe 1 ohne', () => {
    expect(brauchtBundesrat(1)).toBe(false);
    expect(brauchtBundesrat(2)).toBe(true);
  });

  it('Einspruchsgesetz: zweiter Durchgang nach 1 Monat, Zustimmungsgesetz nach 3 Monaten', () => {
    expect(brAbstimmungsMonat({ id: 'x', tags: ['bund'] }, 10, 4)).toBe(11);
    expect(brAbstimmungsMonat({ id: 'x', tags: ['bund', 'land'] }, 10, 4)).toBe(13);
  });

  function eingebracht(overrides: Partial<Law>): ReturnType<typeof makeState> {
    const law = makeLaw({ id: 'g', status: 'eingebracht', ja: 60, nein: 40, ideologie: { wirtschaft: 0, gesellschaft: 0, staat: 0 }, ...overrides });
    return makeState({
      gesetze: [law],
      eingebrachteGesetze: [{ gesetzId: 'g', abstimmungMonat: 5, eingebrachtMonat: 3, lagMonths: 2 }],
      month: 5,
    });
  }

  it('reines Bundesgesetz geht ab Stufe 2 in den Bundesrat (vorher nur land-Gesetze)', () => {
    const result = resolveEingebrachteAbstimmung(eingebracht({ tags: ['bund'] }), { gesetzId: 'g' }, { complexity: 2, milieus: [] });
    expect(result.gesetze[0].status).toBe('bt_passed');
    expect(result.gesetze[0].brVoteMonth).toBe(6);
  });

  it('Stufe 1: kein Bundesrat, direkt beschlossen', () => {
    const result = resolveEingebrachteAbstimmung(eingebracht({ tags: ['bund', 'land'] }), { gesetzId: 'g' }, { complexity: 1, milieus: [] });
    expect(result.gesetze[0].status).toBe('beschlossen');
  });

  it('Grundgesetzänderung: 60 % Ja reichen im Bundestag nicht, 70 % schon (Art. 79 Abs. 2)', () => {
    const knapp = resolveEingebrachteAbstimmung(
      eingebracht({ id: 'schuldenbremse_reform', tags: ['bund'], ja: 60 }),
      { gesetzId: 'schuldenbremse_reform' },
      { complexity: 1, milieus: [] },
    );
    expect(knapp.gesetze[0].status).toBe('blockiert');
    expect(knapp.gesetze[0].blockiert).toBe('bundestag');
    expect(knapp.log.some((l) => l.msg.includes('Zweidrittelmehrheit'))).toBe(true);

    const breit = resolveEingebrachteAbstimmung(
      eingebracht({ id: 'schuldenbremse_reform', tags: ['bund'], ja: 70 }),
      { gesetzId: 'schuldenbremse_reform' },
      { complexity: 1, milieus: [] },
    );
    expect(breit.gesetze[0].status).toBe('beschlossen');
  });
});

describe('executeBundesratVote — Grundgesetzänderung im Bundesrat', () => {
  function stateMitJaLaendern(anzahl: number, law: Law) {
    const alle = ['BW', 'BY', 'BE', 'BB', 'HB', 'HH', 'HE', 'MV', 'NI', 'NW', 'RP', 'SL', 'SN', 'ST', 'SH', 'TH'];
    return makeState({
      month: 10,
      gesetze: [law],
      bundesratFraktionen: [
        makeFraktion({ id: 'ja', basisBereitschaft: 90, laender: alle.slice(0, anzahl) }),
        makeFraktion({ id: 'nein', basisBereitschaft: 5, laender: alle.slice(anzahl) }),
      ],
    });
  }
  const gg = makeLaw({ id: 'schuldenbremse_reform', tags: ['bund'], status: 'bt_passed', ja: 70, nein: 30 });

  it('10 von 16 Ländern reichen nicht (2/3 = 11)', () => {
    const result = executeBundesratVote(stateMitJaLaendern(10, gg), gg.id, { milieus: [], complexity: 2 });
    expect(result.gesetze[0].status).toBe('blockiert');
    expect(result.gesetze[0].blockiert).toBe('bundesrat');
  });

  it('11 von 16 Ländern → beschlossen', () => {
    const result = executeBundesratVote(stateMitJaLaendern(11, gg), gg.id, { milieus: [], complexity: 2 });
    expect(result.gesetze[0].status).toBe('beschlossen');
  });
});

describe('Erneute Bundesratsabstimmung nach Einigung im Vermittlungsausschuss', () => {
  it('Vermittlungs-Bonus kann die Zustimmung drehen — garantiert sie aber nicht', () => {
    const alle = ['BW', 'BY', 'BE', 'BB', 'HB', 'HH', 'HE', 'MV', 'NI', 'NW', 'RP', 'SL', 'SN', 'ST', 'SH', 'TH'];
    const fraktionen = [makeFraktion({ id: 'mitte', basisBereitschaft: 30, beziehung: 20, laender: alle })];
    const ohne = makeLaw({ id: 'z', tags: ['bund', 'land'], status: 'bt_passed' });
    const r1 = executeBundesratVote(makeState({ month: 10, complexity: 2, gesetze: [ohne], bundesratFraktionen: fraktionen }), 'z', { milieus: [], complexity: 2 });
    expect(r1.gesetze[0].status).toBe('blockiert');

    const mit = { ...ohne, brVermittlungsBonus: 25, vermittlungAbgeschlossen: true };
    const r2 = executeBundesratVote(makeState({ month: 10, complexity: 2, gesetze: [mit], bundesratFraktionen: fraktionen }), 'z', { milieus: [], complexity: 2 });
    expect(r2.gesetze[0].status).toBe('beschlossen');
    expect(r2.gesetze[0].brVermittlungsBonus).toBeUndefined();

    const zuWeit = [makeFraktion({ id: 'mitte', basisBereitschaft: 10, beziehung: 20, laender: alle })];
    const r3 = executeBundesratVote(makeState({ month: 10, complexity: 2, gesetze: [mit], bundesratFraktionen: zuWeit }), 'z', { milieus: [], complexity: 2 });
    expect(r3.gesetze[0].status).toBe('blockiert');
  });
});
