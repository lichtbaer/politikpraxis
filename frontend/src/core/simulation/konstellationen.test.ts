/**
 * #466: Konstellationen in der Balance-Sim und die Strategie `ebenenwechsler`
 * (Ausweichrouten nach Bundesrats-Blockade). Schnelle Unit-Tests — die Monte-Carlo-Läufe
 * über alle Konstellationen liegen in balanceSim.test.ts (`npm run test:balance`).
 */
import { describe, it, expect } from 'vitest';
import {
  runSingleSim,
  waehlbareKonstellationen,
  konstellationLabel,
} from './balanceSim';
import {
  bewerteAusweichrouten,
  strategieEbenenwechsler,
  strategiePkHorten,
  strategieMusterschueler,
  setzeSimIdeologie,
  ROUTE_PK_GEWICHT,
} from './strategien';
import { echterContent } from './echterContent';
import { createInitialState } from '../state';
import { berechneKoalitionspartnerKandidaten } from '../systems/koalition';
import { kommunalRouteSperrgrund } from '../systems/levels';
import { PARTEI_STARTPUNKTE } from '../../data/defaults/parteien';
import type { GameState, Law } from '../types';

describe('waehlbareKonstellationen (#466)', () => {
  it('Stufe 1: keine Parteiwahl, kein Partner', () => {
    expect(waehlbareKonstellationen(1)).toEqual([{ partei: 'sdp', partner: null }]);
  });

  it('Stufe 2: jede Partei mit dem nächsten Partner (keine Partnerwahl im Onboarding)', () => {
    const k = waehlbareKonstellationen(2);
    expect(k).toHaveLength(5);
    for (const { partei, partner } of k) {
      expect(partner).toBe(berechneKoalitionspartnerKandidaten(partei, PARTEI_STARTPUNKTE[partei])[0].parteiId);
    }
  });

  it('Stufe 3 und 4: jede Partei mit den zwei Partnern, die das Onboarding anbietet', () => {
    for (const stufe of [3, 4]) {
      const k = waehlbareKonstellationen(stufe);
      expect(k).toHaveLength(10);
      expect(new Set(k.map(konstellationLabel)).size).toBe(10);
      for (const { partei, partner } of k) {
        expect(partner).not.toBe(partei);
        const top2 = berechneKoalitionspartnerKandidaten(partei, PARTEI_STARTPUNKTE[partei])
          .slice(0, 2)
          .map((c) => c.parteiId);
        expect(top2).toContain(partner);
      }
    }
  });

  it('Label nennt Partei und Partner', () => {
    expect(konstellationLabel({ partei: 'cdp', partner: 'sdp' })).toBe('CDP + SDP');
    expect(konstellationLabel({ partei: 'sdp', partner: null })).toBe('SDP');
  });
});

describe('runSingleSim mit Konstellation (#466)', () => {
  const content = echterContent();

  it('startet die gewählte Konstellation ohne Crash', () => {
    const r = runSingleSim(content, strategiePkHorten, 4, undefined, { partei: 'cdp', partner: 'sdp' });
    expect(r.crash).toBe(false);
    expect(r.monat).toBeGreaterThan(0);
  });

  it('eine nicht startbare Konstellation scheitert laut statt still eine andere zu messen', () => {
    const r = runSingleSim(content, strategiePkHorten, 4, undefined, { partei: 'sdp', partner: 'sdp' });
    expect(r.crash).toBe(true);
    expect(r.error).toContain('nicht startbar');
  });

  it('setzt die Auswahl-Ideologie nach dem Lauf zurück (Standardpartie bleibt unberührt)', () => {
    const state = { ...createInitialState(content, 4), pk: 100 };
    const vorher = strategieMusterschueler(state, content, 4);
    runSingleSim(content, strategiePkHorten, 4, undefined, { partei: 'ldp', partner: 'cdp' });
    expect(strategieMusterschueler(state, content, 4)).toEqual(vorher);
  });

  it('CDP-Regierung wählt Gesetze nach ihrem Koalitionsvertrag, nicht das linkeste', () => {
    const links = strategieMusterschueler({ ...createInitialState(content, 4), pk: 100 }, content, 4);
    const cdpState = {
      ...createInitialState(content, 4, PARTEI_STARTPUNKTE.cdp, undefined, undefined, 'sie', 'ldp'),
      pk: 100,
    };
    setzeSimIdeologie(PARTEI_STARTPUNKTE.cdp);
    try {
      const cdp = strategieMusterschueler(cdpState, content, 4);
      expect(cdp.typ).toBe('einbringen');
      expect(cdp).not.toEqual(links);
      const law = cdpState.gesetze.find((g) => 'gesetzId' in cdp && g.id === cdp.gesetzId);
      expect(law?.ideologie?.wirtschaft ?? 0).toBeGreaterThan(0);
    } finally {
      setzeSimIdeologie(null);
    }
  });
});

describe('Ausweichrouten (#466, Routen aus #520/#521)', () => {
  const content = echterContent();
  const basis = createInitialState(content, 4);
  const kommunal = basis.gesetze.find((g) => kommunalRouteSperrgrund(g) === null)!;
  const nichtKommunal = basis.gesetze.find((g) => kommunalRouteSperrgrund(g) !== null)!;

  const blockiere = (state: GameState, law: Law, over: Partial<GameState> = {}): GameState => ({
    ...state,
    ...over,
    gesetze: state.gesetze.map((g) =>
      g.id === law.id ? { ...g, status: 'blockiert' as const, blockiert: 'bundesrat' as const } : g,
    ),
  });

  it('Städtebündnis nur für Gesetze mit kommunalem Bezug', () => {
    const s = blockiere(basis, nichtKommunal, { pk: 100, month: 10 });
    const law = s.gesetze.find((g) => g.id === nichtKommunal.id)!;
    expect(bewerteAusweichrouten(s, law, 4).map((b) => b.route)).not.toContain('kommune');

    const s2 = blockiere(basis, kommunal, { pk: 100, month: 10 });
    const law2 = s2.gesetze.find((g) => g.id === kommunal.id)!;
    expect(bewerteAusweichrouten(s2, law2, 4).map((b) => b.route)).toContain('kommune');
  });

  it('lässt Routen aus, die das PK nicht hergibt oder die nach Legislaturende enden', () => {
    const arm = blockiere(basis, kommunal, { pk: 12, month: 10 });
    expect(bewerteAusweichrouten(arm, arm.gesetze.find((g) => g.id === kommunal.id)!, 4).map((b) => b.route))
      .toEqual(['kommune']);
    const spaet = blockiere(basis, kommunal, { pk: 100, month: 45 });
    expect(bewerteAusweichrouten(spaet, spaet.gesetze.find((g) => g.id === kommunal.id)!, 4)).toEqual([]);
  });

  it('Wert = Wirkungsanteil × Erfolgschance − PK-Preis', () => {
    const s = blockiere(basis, kommunal, { pk: 100, month: 10 });
    const kom = bewerteAusweichrouten(s, s.gesetze.find((g) => g.id === kommunal.id)!, 4).find((b) => b.route === 'kommune')!;
    expect(kom.chance).toBe(1);
    expect(kom.wert).toBeCloseTo(0.45 - ROUTE_PK_GEWICHT * kom.kosten);
  });

  it('ebenenwechsler: Vermittlungsausschuss vor Ausweichroute, sonst die beste Route', () => {
    const s = blockiere(basis, kommunal, { pk: 100, month: 10 });
    const a = strategieEbenenwechsler(s, content, 4);
    // Zustimmungsgesetz → Vermittlungsausschuss, Einspruchsgesetz → keine VA durch die Regierung
    expect(['vermittlungsausschuss', 'ausweichroute']).toContain(a.typ);

    const nachVa = {
      ...s,
      gesetze: s.gesetze.map((g) => (g.id === kommunal.id ? { ...g, vermittlungDurchRegierung: true } : g)),
    };
    const b = strategieEbenenwechsler(nachVa, content, 4);
    expect(b).toEqual({ typ: 'ausweichroute', gesetzId: kommunal.id, route: expect.any(String) });
  });

  it('ebenenwechsler ohne Blockade spielt wie musterschueler', () => {
    const s = { ...basis, pk: 100 };
    expect(strategieEbenenwechsler(s, content, 4)).toEqual(strategieMusterschueler(s, content, 4));
  });
});
