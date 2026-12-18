import { describe, expect, it } from 'vitest';
import {
  AUSSAGEKRAFT_MIN,
  AUSSAGEKRAFT_VOLL_AB_GESETZE,
  FINANZIERUNG_BELASTUNG_SPANNE,
  KOHAERENZ_FAKTOR,
  LEGITIMATION_BLOCKADE_ABZUG,
  LEGITIMATION_WEG_FAKTOR,
  SOLIDITAET_FINANZIERUNG_MAX,
  SOLIDITAET_SCHULDENBREMSE_MAX,
  SOLIDITAET_VERFASSUNG_MAX,
  URTEIL_KRITERIUM_MAX,
  URTEIL_OHNE_GESETZE,
  HAUSHALT_FAKTOR_MIN,
  HAUSHALT_SALDO_SPANNE,
  URTEIL_KURVE_EXPONENT,
  VERFASSUNG_ABZUG_TEILWEISE,
  VERFASSUNG_ABZUG_WIDRIG,
  WIRKSAMKEIT_VOLL_MONATE,
  WIRKSAMKEIT_ZIEL_GESETZE,
  aktualisiereUrteilVerlauf,
  aussagekraft,
  berechneFinanzierung,
  berechneHistorischesUrteil,
  berechneKohaerenz,
  berechneLegitimation,
  berechneSchuldenbremse,
  berechneVerfassung,
  berechneWirksamkeit,
  haushaltsFaktor,
  haushaltsWirkung,
  legitimationGesetz,
  legitimationsWeg,
  urteilKurve,
  wirkdauerAnteil,
} from './urteil';
import { SCHULDENBREMSE_SPIELRAUM_BASIS, ROUTE_EFFEKT_ANTEIL } from './constants';
import type { ContentBundle, GameState, Haushalt, Law } from './types';

function law(over: Partial<Law> = {}): Law {
  return {
    id: 'g1',
    titel: 'Testgesetz',
    kurz: 'TG',
    desc: '',
    tags: ['bund'],
    status: 'beschlossen',
    ja: 70,
    nein: 30,
    effekte: { al: -0.5 },
    lag: 4,
    expanded: false,
    route: null,
    rprog: 0,
    rdur: 0,
    blockiert: null,
    ...over,
  };
}

function state(over: Partial<GameState> = {}): GameState {
  return {
    month: 48,
    speed: 0,
    pk: 50,
    view: 'agenda',
    kpi: { al: 5, hh: 0, gi: 32, zf: 50 },
    kpiPrev: null,
    tickLog: [],
    zust: { g: 50, arbeit: 50, mitte: 50, prog: 50 },
    coalition: 60,
    chars: [],
    gesetze: [],
    bundesrat: [],
    bundesratFraktionen: [],
    activeEvent: null,
    firedEvents: [],
    firedCharEvents: [],
    firedBundesratEvents: [],
    pending: [],
    log: [],
    ticker: '',
    rngSeed: 1,
    gameOver: true,
    won: false,
    complexity: 4,
    ...over,
  } as GameState;
}

const leer = { agendaZiele: [], koalitionsZiele: [] } as unknown as ContentBundle;

function haushalt(over: Partial<Haushalt> = {}): Haushalt {
  return {
    einnahmen: 400,
    pflichtausgaben: 380,
    laufendeAusgaben: 0,
    spielraum: 20,
    saldo: 0,
    saldoKumulativ: 0,
    konjunkturIndex: 0,
    steuerpolitikModifikator: 1,
    investitionsquote: 0,
    schuldenbremseAktiv: true,
    haushaltsplanMonat: 10,
    haushaltsplanBeschlossen: false,
    planPrioritaeten: [],
    schuldenbremseSpielraum: SCHULDENBREMSE_SPIELRAUM_BASIS,
    ...over,
  };
}

describe('aktualisiereUrteilVerlauf', () => {
  it('hält den Beschlussmonat beim ersten Beobachten fest und überschreibt ihn nicht', () => {
    const s1 = aktualisiereUrteilVerlauf(state({ gesetze: [law()] }), 10);
    expect(s1.urteilVerlauf?.g1).toEqual({ blockaden: 0, beschlossenMonat: 10 });
    const s2 = aktualisiereUrteilVerlauf(s1, 20);
    expect(s2.urteilVerlauf?.g1.beschlossenMonat).toBe(10);
    expect(s2).toBe(s1); // keine Änderung ⇒ gleiches Objekt
  });

  it('zählt Blockade-Episoden, nicht Monate', () => {
    let s = state({ gesetze: [law({ status: 'blockiert', blockiert: 'bundesrat' })] });
    s = aktualisiereUrteilVerlauf(s, 5);
    s = aktualisiereUrteilVerlauf(s, 6);
    expect(s.urteilVerlauf?.g1.blockaden).toBe(1);
    s = aktualisiereUrteilVerlauf({ ...s, gesetze: [law({ status: 'eingebracht' })] }, 7);
    s = aktualisiereUrteilVerlauf({ ...s, gesetze: [law({ status: 'blockiert', blockiert: 'bundestag' })] }, 8);
    expect(s.urteilVerlauf?.g1.blockaden).toBe(2);
    s = aktualisiereUrteilVerlauf({ ...s, gesetze: [law()] }, 12);
    expect(s.urteilVerlauf?.g1).toMatchObject({ blockaden: 2, beschlossenMonat: 12 });
  });

  it('Entwürfe ohne Blockade erzeugen keinen Eintrag', () => {
    const s = state({ gesetze: [law({ status: 'entwurf' })] });
    expect(aktualisiereUrteilVerlauf(s, 3)).toBe(s);
  });
});

describe('1. Wirksamkeit', () => {
  it('Wirkdauer-Anteil: 0 vor Ablauf des lag, voll ab WIRKSAMKEIT_VOLL_MONATE', () => {
    const g = law({ lag: 4 });
    const mit = (monat: number) => state({ urteilVerlauf: { g1: { beschlossenMonat: monat, blockaden: 0 } } });
    expect(wirkdauerAnteil(mit(45), g)).toBe(0); // 45 + 4 = 49 > 48
    expect(wirkdauerAnteil(mit(44), g)).toBeCloseTo(1 / WIRKSAMKEIT_VOLL_MONATE, 5); // Wirkung im Monat 48
    expect(wirkdauerAnteil(mit(10), g)).toBe(1);
  });

  it('Altstände ohne Beschlussmonat: ausstehende Pending-Wirkung ⇒ 0, BVerfG-Rücknahmen zählen nicht', () => {
    const g = law();
    expect(
      wirkdauerAnteil(state({ pending: [{ month: 50, key: 'al', delta: -1, label: 'TG', gesetzId: 'g1' }] }), g),
    ).toBe(0);
    expect(
      wirkdauerAnteil(
        state({ pending: [{ month: 49, key: 'al', delta: 1, label: 'BVerfG: TG aufgehoben', gesetzId: 'g1' }] }),
        g,
      ),
    ).toBe(1);
  });

  it('volle Punkte erst mit WIRKSAMKEIT_ZIEL_GESETZE früh wirksamen Gesetzen', () => {
    const ids = Array.from({ length: WIRKSAMKEIT_ZIEL_GESETZE }, (_, i) => `g${i}`);
    const gesetze = ids.map((id) => law({ id }));
    const verlauf = Object.fromEntries(ids.map((id) => [id, { beschlossenMonat: 5, blockaden: 0 }]));
    const s = state({ gesetze, urteilVerlauf: verlauf });
    expect(berechneWirksamkeit(s, gesetze).punkte).toBe(URTEIL_KRITERIUM_MAX);
    // Ein einzelnes frühes Gesetz: voller Zeit-Anteil, aber nur 1/ZIEL Volumen
    const eins = berechneWirksamkeit(s, gesetze.slice(0, 1)).punkte;
    expect(eins).toBeLessThan(URTEIL_KRITERIUM_MAX * 0.6);
    expect(eins).toBeGreaterThan(URTEIL_KRITERIUM_MAX * 0.4);
  });

  it('zu spät beschlossene Gesetze senken die Wirksamkeit', () => {
    const gesetze = [law({ id: 'a' }), law({ id: 'b' })];
    const frueh = state({ urteilVerlauf: { a: { beschlossenMonat: 5, blockaden: 0 }, b: { beschlossenMonat: 6, blockaden: 0 } } });
    const spaet = state({ urteilVerlauf: { a: { beschlossenMonat: 5, blockaden: 0 }, b: { beschlossenMonat: 46, blockaden: 0 } } });
    const wf = berechneWirksamkeit(frueh, gesetze);
    const ws = berechneWirksamkeit(spaet, gesetze);
    expect(ws.punkte).toBeLessThan(wf.punkte);
    expect(ws.eingetreten).toBe(1);
    expect(wf.eingetreten).toBe(2);
  });

  it('Ebenenwechsel: nur der Routen-Anteil der Wirkung zählt fürs Volumen', () => {
    const ids = Array.from({ length: WIRKSAMKEIT_ZIEL_GESETZE }, (_, i) => `g${i}`);
    const verlauf = Object.fromEntries(ids.map((id) => [id, { beschlossenMonat: 5, blockaden: 0 }]));
    const bund = ids.map((id) => law({ id }));
    const kommune = ids.map((id) => law({ id, route: 'kommune' }));
    const s = state({ urteilVerlauf: verlauf });
    const diff = berechneWirksamkeit(s, bund).punkte - berechneWirksamkeit(s, kommune).punkte;
    expect(diff).toBeCloseTo(URTEIL_KRITERIUM_MAX * 0.6 * (1 - ROUTE_EFFEKT_ANTEIL.kommune), 5);
  });
});

describe('2. Solidität', () => {
  it('Haushaltswirkung mit den Vorzeichen von applyGesetzKosten', () => {
    expect(haushaltsWirkung(law({ kosten_laufend: 4, kosten_einmalig: 5 }))).toBeCloseTo(-4.5, 5);
    expect(haushaltsWirkung(law({ einnahmeeffekt: 3, pflichtausgaben_delta: 1 }))).toBeCloseTo(2, 5);
    expect(haushaltsWirkung(law({ kosten_laufend: -2 }))).toBeCloseTo(2, 5);
  });

  it('Finanzierung: ungedeckte Belastung linear bis FINANZIERUNG_BELASTUNG_SPANNE', () => {
    const teuer = law({ kosten_laufend: FINANZIERUNG_BELASTUNG_SPANNE / 2 });
    expect(berechneFinanzierung(state(), [teuer])).toBeCloseTo(SOLIDITAET_FINANZIERUNG_MAX / 2, 5);
    expect(berechneFinanzierung(state(), [law({ kosten_laufend: 50 })])).toBe(0);
    expect(berechneFinanzierung(state(), [law()])).toBe(SOLIDITAET_FINANZIERUNG_MAX);
  });

  it('Finanzierung: solide Gegenfinanzierung deckt, Schulden nicht; Entlastungen gleichen aus', () => {
    const teuer = law({ kosten_laufend: 10 });
    expect(berechneFinanzierung(state({ gegenfinanzierungWahl: { g1: 'ministerium_kuerzen' } }), [teuer])).toBe(
      SOLIDITAET_FINANZIERUNG_MAX,
    );
    expect(berechneFinanzierung(state({ gegenfinanzierungWahl: { g1: 'schulden' } }), [teuer])).toBe(0);
    const spar = law({ id: 'g2', kosten_laufend: -10 });
    expect(berechneFinanzierung(state(), [teuer, spar])).toBe(SOLIDITAET_FINANZIERUNG_MAX);
  });

  it('Finanzierung ist richtungsneutral: Ausgabenprogramm und Steuersenkung gleich behandelt', () => {
    const ausgaben = law({ kosten_laufend: 6 });
    const steuersenkung = law({ einnahmeeffekt: -6 });
    expect(berechneFinanzierung(state(), [ausgaben])).toBeCloseTo(berechneFinanzierung(state(), [steuersenkung]), 5);
  });

  it('Finanzierung auf Stufe 1 (keine Gegenfinanzierung) neutral voll', () => {
    expect(berechneFinanzierung(state({ complexity: 1 }), [law({ kosten_laufend: 50 })])).toBe(
      SOLIDITAET_FINANZIERUNG_MAX,
    );
  });

  it('Schuldenbremse: verbleibender Spielraum', () => {
    expect(berechneSchuldenbremse(state({ haushalt: haushalt() }))).toBe(SOLIDITAET_SCHULDENBREMSE_MAX);
    expect(
      berechneSchuldenbremse(state({ haushalt: haushalt({ schuldenbremseSpielraum: SCHULDENBREMSE_SPIELRAUM_BASIS / 2 }) })),
    ).toBeCloseTo(SOLIDITAET_SCHULDENBREMSE_MAX / 2, 5);
    expect(berechneSchuldenbremse(state({ haushalt: haushalt({ schuldenbremseSpielraum: 0 }) }))).toBe(0);
    expect(berechneSchuldenbremse(state())).toBe(SOLIDITAET_SCHULDENBREMSE_MAX);
  });

  it('Verfassung: Abzüge für gekippte Gesetze, Nachbesserung/konform ohne Abzug', () => {
    const gesetze = [law({ id: 'a' }), law({ id: 'b' }), law({ id: 'c' })];
    expect(berechneVerfassung(state(), gesetze)).toEqual({ punkte: SOLIDITAET_VERFASSUNG_MAX, gekippt: 0 });
    const s = state({ normenkontrollUrteile: { a: 'teilweise', b: 'konform', c: 'teilweise_nachgebessert' } });
    expect(berechneVerfassung(s, gesetze)).toEqual({
      punkte: SOLIDITAET_VERFASSUNG_MAX - VERFASSUNG_ABZUG_TEILWEISE,
      gekippt: 1,
    });
    const w = state({ normenkontrollUrteile: { a: 'widrig', b: 'widrig' } });
    expect(berechneVerfassung(w, gesetze).punkte).toBe(Math.max(0, SOLIDITAET_VERFASSUNG_MAX - 2 * VERFASSUNG_ABZUG_WIDRIG));
  });
});

describe('2b. Haushaltslage', () => {
  it('ausgeglichener oder positiver Saldo ⇒ 1', () => {
    expect(haushaltsFaktor(state({ haushalt: haushalt({ saldo: 0 }) }))).toBe(1);
    expect(haushaltsFaktor(state({ haushalt: haushalt({ saldo: 25 }) }))).toBe(1);
  });

  it('Defizit senkt linear bis HAUSHALT_FAKTOR_MIN', () => {
    expect(haushaltsFaktor(state({ haushalt: haushalt({ saldo: -HAUSHALT_SALDO_SPANNE / 2 }) }))).toBeCloseTo(0.5);
    expect(haushaltsFaktor(state({ haushalt: haushalt({ saldo: -1000 }) }))).toBe(HAUSHALT_FAKTOR_MIN);
  });

  it('ohne Haushalt oder auf Stufe 1 neutral', () => {
    expect(haushaltsFaktor(state())).toBe(1);
    expect(haushaltsFaktor(state({ complexity: 1, haushalt: haushalt({ saldo: -50 }) }))).toBe(1);
  });

  it('Defizit drückt die Solidität im Gesamturteil', () => {
    const ids = ['a', 'b', 'c', 'd'];
    const verlauf = Object.fromEntries(ids.map((id) => [id, { beschlossenMonat: 3, blockaden: 0 }]));
    const basis = { gesetze: ids.map((id) => law({ id })), urteilVerlauf: verlauf };
    const solide = berechneHistorischesUrteil(state({ ...basis, haushalt: haushalt() }), leer);
    const defizit = berechneHistorischesUrteil(state({ ...basis, haushalt: haushalt({ saldo: -30 }) }), leer);
    expect(defizit.teilpunkte!.soliditaet).toBeCloseTo(solide.teilpunkte!.soliditaet * 0.5, 0);
    expect(defizit.detail!.haushaltsFaktor).toBe(0.5);
    expect(defizit.punkte).toBeLessThan(solide.punkte);
  });
});

describe('3. Legitimation', () => {
  it('Gesetzgebungsweg', () => {
    expect(legitimationsWeg(law())).toBe('glatt');
    expect(legitimationsWeg(law({ vermittlungAbgeschlossen: true }))).toBe('vermittlung');
    expect(legitimationsWeg(law({ route: 'land' }))).toBe('ebene');
    expect(legitimationsWeg(law({ brEinspruchEingelegt: true, vermittlungAbgeschlossen: true }))).toBe(
      'einspruch_ueberstimmt',
    );
  });

  it('breite Mehrheit (ja ≥ 70) glatt beschlossen ⇒ 1; Vermittlung leicht, Einspruch deutlich negativ', () => {
    const s = state();
    expect(legitimationGesetz(s, law())).toBe(1);
    expect(legitimationGesetz(s, law({ vermittlungAbgeschlossen: true }))).toBeCloseTo(LEGITIMATION_WEG_FAKTOR.vermittlung, 5);
    expect(legitimationGesetz(s, law({ brEinspruchEingelegt: true }))).toBeCloseTo(
      LEGITIMATION_WEG_FAKTOR.einspruch_ueberstimmt,
      5,
    );
  });

  it('knappe Mehrheit senkt die Legitimation', () => {
    expect(legitimationGesetz(state(), law({ ja: 51 }))).toBeLessThan(legitimationGesetz(state(), law({ ja: 65 })));
  });

  it('die per Vermittlung gelöste Blockade zählt nicht doppelt, weitere schon', () => {
    const verm = law({ vermittlungAbgeschlossen: true });
    const eine = state({ urteilVerlauf: { g1: { blockaden: 1, beschlossenMonat: 10 } } });
    const zwei = state({ urteilVerlauf: { g1: { blockaden: 2, beschlossenMonat: 10 } } });
    expect(legitimationGesetz(eine, verm)).toBeCloseTo(LEGITIMATION_WEG_FAKTOR.vermittlung, 5);
    expect(legitimationGesetz(zwei, verm)).toBeCloseTo(LEGITIMATION_WEG_FAKTOR.vermittlung - LEGITIMATION_BLOCKADE_ABZUG, 5);
    // Glatt, aber nach einer Blockade erneut eingebracht
    expect(legitimationGesetz(eine, law())).toBeCloseTo(1 - LEGITIMATION_BLOCKADE_ABZUG, 5);
  });

  it('Punkte = Mittelwert × 25, glatt beschlossene werden gezählt', () => {
    const gesetze = [law({ id: 'a' }), law({ id: 'b', brEinspruchEingelegt: true })];
    const r = berechneLegitimation(state(), gesetze);
    expect(r.punkte).toBeCloseTo(((1 + LEGITIMATION_WEG_FAKTOR.einspruch_ueberstimmt) / 2) * URTEIL_KRITERIUM_MAX, 5);
    expect(r.glatt).toBe(1);
  });
});

describe('4. Kohärenz', () => {
  const content = {
    agendaZiele: [
      { id: 'ag_klima', bedingung_typ: 'gesetz_politikfeld', bedingung_param: { politikfeld_id: 'umwelt_energie', min_beschlossen: 2 } },
      { id: 'ag_inv', bedingung_typ: 'gesetz_investiv_beschlossen', bedingung_param: { min_beschlossen: 2 } },
    ],
    koalitionsZiele: [
      { id: 'kz_digital', bedingung_typ: 'gesetz_politikfeld', bedingung_param: { politikfeld_id: 'digitales', min_beschlossen: 1 } },
    ],
  } as unknown as ContentBundle;

  it('Gesetze für aktive Agenda-/Koalitionsziele zählen voll', () => {
    const s = state({ spielerAgenda: ['ag_klima', 'ag_inv'], koalitionsAgenda: ['kz_digital'] });
    const gesetze = [
      law({ id: 'a', politikfeldId: 'umwelt_energie' }),
      law({ id: 'b', investiv: true }),
      law({ id: 'c', politikfeldId: 'digitales' }),
    ];
    const r = berechneKohaerenz(s, content, gesetze);
    expect(r.punkte).toBe(URTEIL_KRITERIUM_MAX);
    expect(r.agendaTreu).toBe(3);
  });

  it('nicht gewählte Ziele zählen nicht; ohne Koalitionsvertrag neutral', () => {
    const s = state({ spielerAgenda: [] });
    const r = berechneKohaerenz(s, content, [law({ politikfeldId: 'umwelt_energie' })]);
    expect(r.punkte).toBeCloseTo(KOHAERENZ_FAKTOR.ohne_vertrag * URTEIL_KRITERIUM_MAX, 5);
  });

  it('Koalitionsvertrag: passendes Gesetz besser als widersprechendes — gleich für links und rechts', () => {
    const profilLinks = { wirtschaft: -40, gesellschaft: -40, staat: 0 };
    const profilRechts = { wirtschaft: 40, gesellschaft: 40, staat: 0 };
    const links = law({ id: 'l', ideologie: { wirtschaft: -40, gesellschaft: -40, staat: 0 } });
    const rechts = law({ id: 'r', ideologie: { wirtschaft: 40, gesellschaft: 40, staat: 0 } });
    const sL = state({ koalitionsvertragProfil: profilLinks });
    const sR = state({ koalitionsvertragProfil: profilRechts });
    const kLinksPassend = berechneKohaerenz(sL, leer, [links]).punkte;
    const kLinksFremd = berechneKohaerenz(sL, leer, [rechts]).punkte;
    expect(kLinksPassend).toBeGreaterThan(kLinksFremd);
    // Symmetrie: spiegelbildliche Konstellation ergibt dieselben Punkte
    expect(berechneKohaerenz(sR, leer, [rechts]).punkte).toBeCloseTo(kLinksPassend, 5);
    expect(berechneKohaerenz(sR, leer, [links]).punkte).toBeCloseTo(kLinksFremd, 5);
    expect(kLinksPassend).toBeCloseTo(KOHAERENZ_FAKTOR.vertragMax * URTEIL_KRITERIUM_MAX, 5);
  });
});

describe('Gesamt-Urteil', () => {
  it('ohne Gesetze: URTEIL_OHNE_GESETZE', () => {
    expect(berechneHistorischesUrteil(state(), leer)).toEqual({
      punkte: URTEIL_OHNE_GESETZE,
      anzahl: 0,
      teilpunkte: null,
      detail: null,
    });
  });

  it('Aussagekraft: linear von AUSSAGEKRAFT_MIN (1 Gesetz) bis 1', () => {
    expect(aussagekraft(0)).toBe(0);
    expect(aussagekraft(1)).toBe(AUSSAGEKRAFT_MIN);
    expect(aussagekraft(AUSSAGEKRAFT_VOLL_AB_GESETZE)).toBe(1);
    expect(aussagekraft(AUSSAGEKRAFT_VOLL_AB_GESETZE + 5)).toBe(1);
  });

  it('URTEIL_OHNE_GESETZE entspricht gestaffelter Summe 25 und liegt unter einem einzigen Gesetz', () => {
    expect(URTEIL_OHNE_GESETZE).toBe(Math.round(urteilKurve(25)));
    const eins = berechneHistorischesUrteil(
      state({ gesetze: [law({ id: 'a' })], urteilVerlauf: { a: { beschlossenMonat: 3, blockaden: 0 } } }),
      leer,
    );
    expect(eins.punkte).toBeGreaterThan(URTEIL_OHNE_GESETZE);
  });

  it('Staffelung: 0 und 100 bleiben fix, Mittelmaß fällt überproportional ab', () => {
    expect(urteilKurve(0)).toBe(0);
    expect(urteilKurve(100)).toBe(100);
    expect(urteilKurve(50)).toBeCloseTo(100 * Math.pow(0.5, URTEIL_KURVE_EXPONENT));
    expect(urteilKurve(50)).toBeLessThan(40);
    expect(urteilKurve(-5)).toBe(0);
    expect(urteilKurve(130)).toBe(100);
    for (let x = 0; x < 100; x += 10) expect(urteilKurve(x + 10)).toBeGreaterThan(urteilKurve(x));
  });

  it('Urteil = gestaffelte Summe der Teilpunkte', () => {
    const ids = ['a', 'b'];
    const verlauf = Object.fromEntries(ids.map((id) => [id, { beschlossenMonat: 3, blockaden: 0 }]));
    const r = berechneHistorischesUrteil(state({ gesetze: ids.map((id) => law({ id })), urteilVerlauf: verlauf }), leer);
    const t = r.teilpunkte!;
    const summe = t.wirksamkeit + t.soliditaet + t.legitimation + t.kohaerenz;
    expect(r.detail!.summe).toBeCloseTo(summe, 1);
    expect(r.punkte).toBe(Math.round(urteilKurve(summe)));
    expect(r.punkte).toBeLessThan(summe);
  });

  it('vorbildliche Legislatur: alle Teilpunkte voll, Urteil 100', () => {
    const ids = ['a', 'b', 'c', 'd', 'e'];
    const content = {
      agendaZiele: [{ id: 'z', bedingung_typ: 'gesetz_politikfeld', bedingung_param: { politikfeld_id: 'bildung' } }],
      koalitionsZiele: [],
    } as unknown as ContentBundle;
    const s = state({
      gesetze: ids.map((id) => law({ id, politikfeldId: 'bildung' })),
      spielerAgenda: ['z'],
      haushalt: haushalt(),
      urteilVerlauf: Object.fromEntries(ids.map((id) => [id, { beschlossenMonat: 3, blockaden: 0 }])),
    });
    const r = berechneHistorischesUrteil(s, content);
    expect(r.teilpunkte).toEqual({ wirksamkeit: 25, soliditaet: 25, legitimation: 25, kohaerenz: 25 });
    expect(r.punkte).toBe(100);
    expect(r.detail).toMatchObject({ gesetze: 5, wirksamEingetreten: 5, glattBeschlossen: 5, agendaTreu: 5, gekippt: 0 });
  });

  it('wenig gestaltende Regierung (1 Gesetz) liegt klar unter einer aktiven, soliden', () => {
    const ids = ['a', 'b', 'c', 'd', 'e'];
    const verlauf = Object.fromEntries(ids.map((id) => [id, { beschlossenMonat: 3, blockaden: 0 }]));
    const aktiv = state({ gesetze: ids.map((id) => law({ id })), urteilVerlauf: verlauf, haushalt: haushalt() });
    const passiv = state({ gesetze: [law({ id: 'a' })], urteilVerlauf: verlauf, haushalt: haushalt() });
    expect(berechneHistorischesUrteil(aktiv, leer).punkte).toBeGreaterThan(berechneHistorischesUrteil(passiv, leer).punkte + 20);
  });

  it('Schuldenfinanzierte, umwegreiche Legislatur liegt unter der soliden', () => {
    const ids = ['a', 'b', 'c', 'd'];
    const verlauf = Object.fromEntries(ids.map((id) => [id, { beschlossenMonat: 3, blockaden: 0 }]));
    const solide = state({ gesetze: ids.map((id) => law({ id })), urteilVerlauf: verlauf, haushalt: haushalt() });
    const schuldig = state({
      gesetze: ids.map((id) => law({ id, kosten_laufend: 4, brEinspruchEingelegt: true })),
      urteilVerlauf: verlauf,
      haushalt: haushalt({ schuldenbremseSpielraum: 0 }),
      gegenfinanzierungWahl: Object.fromEntries(ids.map((id) => [id, 'schulden' as const])),
    });
    const a = berechneHistorischesUrteil(solide, leer);
    const b = berechneHistorischesUrteil(schuldig, leer);
    expect(b.teilpunkte!.soliditaet).toBeLessThan(a.teilpunkte!.soliditaet);
    expect(b.teilpunkte!.legitimation).toBeLessThan(a.teilpunkte!.legitimation);
    expect(b.punkte).toBeLessThan(a.punkte);
  });

  it('Perspektiven fließen nicht ein', () => {
    const ids = ['a', 'b'];
    const verlauf = Object.fromEntries(ids.map((id) => [id, { beschlossenMonat: 3, blockaden: 0 }]));
    const ohne = state({ gesetze: ids.map((id) => law({ id })), urteilVerlauf: verlauf });
    const mit = state({
      gesetze: ids.map((id) =>
        law({ id, urteil_perspektiven: [{ stimme: 'oekonomie', haltung: 'kritisch', text: 'x' }] }),
      ),
      urteilVerlauf: verlauf,
    });
    expect(berechneHistorischesUrteil(mit, leer)).toEqual(berechneHistorischesUrteil(ohne, leer));
  });
});
