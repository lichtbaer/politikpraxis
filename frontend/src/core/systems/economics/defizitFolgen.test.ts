import { describe, it, expect } from 'vitest';
import { makeState, makeLaw } from '../../test-helpers';
import type { GameState, Haushalt } from '../../types';
import {
  ZINSSATZ_NEUVERSCHULDUNG,
  zinsenNeuverschuldung,
  zinslastFuerPflichtausgaben,
  haushaltskritikStufe,
  HAUSHALTSKRITIK_SCHWELLEN,
  HAUSHALTSKRITIK_MONAT_IM_JAHR,
  checkHaushaltskritik,
  checkStabilitaetsrat,
  STABILITAETSRAT_MONAT_IM_JAHR,
  gesamtstaatlicheDefizitquote,
  checkEUDefizitverfahren,
  EU_DEFIZITPRUEFUNG_MONAT_IM_JAHR,
  eigeneHaushaltsbelastung,
} from './defizitFolgen';
import { berechnePflichtausgaben } from './haushaltBerechnung';

function mitHaushalt(state: GameState, h: Partial<Haushalt>): GameState {
  return { ...state, haushalt: { ...state.haushalt!, ...h } };
}

/** State mit beschlossenen, nicht gegenfinanzierten Gesetzen der angegebenen laufenden Kosten */
function mitBelastung(mrd: number, overrides: Partial<GameState> = {}): GameState {
  const s = makeState(overrides);
  const law = makeLaw({ id: 'teuer', status: 'beschlossen', kosten_laufend: mrd });
  return { ...s, gesetze: [law] };
}

describe('Zinslast auf neue Schulden', () => {
  it('3,3 % auf den negativen kumulierten Saldo, Überschüsse ohne Zinsen', () => {
    expect(zinsenNeuverschuldung({ saldoKumulativ: -100 })).toBeCloseTo(100 * ZINSSATZ_NEUVERSCHULDUNG, 5);
    expect(zinsenNeuverschuldung({ saldoKumulativ: 40 })).toBe(0);
    expect(zinsenNeuverschuldung(undefined)).toBe(0);
  });

  it('erhöht die Pflichtausgaben ab Stufe 2, Stufe 1 unverändert', () => {
    const s4 = mitHaushalt(makeState({ complexity: 4 }), { saldoKumulativ: -100 });
    const ohne = mitHaushalt(s4, { saldoKumulativ: 0 });
    expect(berechnePflichtausgaben(s4) - berechnePflichtausgaben(ohne)).toBe(3);
    const s1 = { ...s4, complexity: 1 };
    expect(zinslastFuerPflichtausgaben(s1)).toBe(0);
  });
});

describe('Haushaltskritik (Bundesrechnungshof, Sachverständigenrat)', () => {
  it('Stufen nach selbst verursachter Belastung', () => {
    expect(haushaltskritikStufe(0)).toBe('keine');
    expect(haushaltskritikStufe(HAUSHALTSKRITIK_SCHWELLEN.mahnend + 1)).toBe('mahnend');
    expect(haushaltskritikStufe(HAUSHALTSKRITIK_SCHWELLEN.deutlich + 1)).toBe('deutlich');
    expect(haushaltskritikStufe(HAUSHALTSKRITIK_SCHWELLEN.scharf + 1)).toBe('scharf');
  });

  it('solide gegenfinanzierte Gesetze zählen nicht als Belastung', () => {
    const s = mitBelastung(20);
    expect(eigeneHaushaltsbelastung(s)).toBe(20);
    expect(eigeneHaushaltsbelastung({ ...s, gegenfinanzierungWahl: { teuer: 'ministerium_kuerzen' } })).toBe(0);
  });

  it('greift nur im Herbst und nur einmal je Jahr', () => {
    const s = mitBelastung(20, { month: HAUSHALTSKRITIK_MONAT_IM_JAHR - 1, medienKlima: 50 });
    expect(checkHaushaltskritik(s, 4)).toBe(s);
    const herbst = { ...s, month: HAUSHALTSKRITIK_MONAT_IM_JAHR };
    const nach = checkHaushaltskritik(herbst, 4);
    expect(nach.medienKlima).toBeLessThan(50);
    expect(nach.defizitFolgen?.letzteKritikStufe).toBe('deutlich');
    expect(checkHaushaltskritik(nach, 4)).toBe(nach);
  });

  it('Konjunkturdefizit ohne eigene Belastung löst keine Kritik aus', () => {
    const s = mitHaushalt(makeState({ month: HAUSHALTSKRITIK_MONAT_IM_JAHR, medienKlima: 50 }), { saldo: -40 });
    const nach = checkHaushaltskritik(s, 4);
    expect(nach.medienKlima).toBe(50);
    expect(nach.defizitFolgen?.letzteKritikStufe).toBe('keine');
  });

  it('senkt Milieus nur, wenn es sie auf der Stufe gibt', () => {
    const s = mitBelastung(20, {
      month: HAUSHALTSKRITIK_MONAT_IM_JAHR,
      milieuZustimmung: { buergerliche_mitte: 50 },
    });
    const nach = checkHaushaltskritik(s, 4);
    expect(nach.milieuZustimmung).toEqual({ buergerliche_mitte: 48 });
  });

  it('auf Stufe 1 inaktiv', () => {
    const s = mitBelastung(30, { month: HAUSHALTSKRITIK_MONAT_IM_JAHR });
    expect(checkHaushaltskritik(s, 1)).toBe(s);
  });
});

describe('Stabilitätsrat', () => {
  it('meldet im Dezember nur strukturelle Überschreitung', () => {
    const ok = mitBelastung(5, { month: STABILITAETSRAT_MONAT_IM_JAHR, medienKlima: 50 });
    expect(checkStabilitaetsrat(ok, 4).medienKlima).toBe(50);
    const ueber = mitBelastung(20, { month: STABILITAETSRAT_MONAT_IM_JAHR, medienKlima: 50 });
    expect(checkStabilitaetsrat(ueber, 4).medienKlima).toBe(49);
  });
});

describe('EU-Defizitverfahren', () => {
  it('Defizitquote: Bund plus übrige Ebenen, 3 % bei Bundessaldo um −65 Mrd.', () => {
    expect(gesamtstaatlicheDefizitquote({ saldo: -20 })).toBeCloseTo(2, 1);
    expect(gesamtstaatlicheDefizitquote({ saldo: -65 })).toBeCloseTo(3, 1);
  });

  it('eröffnet, verschärft und stellt ein', () => {
    const mai = 12 + EU_DEFIZITPRUEFUNG_MONAT_IM_JAHR;
    const s = mitHaushalt(makeState({ month: mai, medienKlima: 50 }), { saldo: -80 });
    const eroeffnet = checkEUDefizitverfahren(s, 4);
    expect(eroeffnet.defizitFolgen?.euDefizitverfahrenStufe).toBe(1);
    expect(eroeffnet.medienKlima).toBeLessThan(50);

    const verschaerft = checkEUDefizitverfahren({ ...eroeffnet, month: mai + 12 }, 4);
    expect(verschaerft.defizitFolgen?.euDefizitverfahrenStufe).toBe(2);

    const korrigiert = mitHaushalt({ ...verschaerft, month: mai + 24 }, { saldo: -30 });
    expect(checkEUDefizitverfahren(korrigiert, 4).defizitFolgen?.euDefizitverfahrenStufe).toBe(0);
  });

  it('nicht im ersten Jahr und nicht unter Stufe 3', () => {
    const s = mitHaushalt(makeState({ month: EU_DEFIZITPRUEFUNG_MONAT_IM_JAHR }), { saldo: -80 });
    expect(checkEUDefizitverfahren(s, 4)).toBe(s);
    const s2 = { ...s, month: 12 + EU_DEFIZITPRUEFUNG_MONAT_IM_JAHR };
    expect(checkEUDefizitverfahren(s2, 2)).toBe(s2);
  });
});
