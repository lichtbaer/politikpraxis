/**
 * Regeln im Code verweisen per ID auf Milieus und Verbände aus der Datenbank. Eine falsche ID
 * fällt sonst nicht auf: Der Effekt landet still auf einem Eintrag, den es im Spiel nicht gibt.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import * as rng from '../rng';
import { createInitialState } from '../state';
import { tick, addLog } from '../engine';
import { wendeGegenfinanzierungAn, berechneOptionen } from '../systems/economics/gegenfinanzierung';
import { applyPendingEffects } from '../systems/economics/economy';
import { bewerteEURoute, startEURoute } from '../systems/eu';
import { medienkampagne } from '../systems/medien/media';
import { makeLaw } from '../test-helpers';
import { echterContent } from './echterContent';

const content = echterContent();
const milieuIds = new Set(content.milieus!.map((m) => m.id));
const verbandIds = new Set(content.verbaende!.map((v) => v.id));

afterEach(() => vi.restoreAllMocks());

describe('Gegenfinanzierung: Ressortkürzung', () => {
  const law = makeLaw({ id: 'teuer', kosten_laufend: 2 });

  function kuerze(stufe: number, ressort: string) {
    const vorher = createInitialState(content, stufe);
    const option = berechneOptionen(vorher, law, content, stufe).find((o) => o.key === 'ministerium_kuerzen')!;
    return { vorher, nachher: wendeGegenfinanzierungAn(vorher, law, option, ressort, stufe, content) };
  }

  it.each([2, 3, 4])('trifft auf Stufe %i nur vorhandene Milieus und Verbände', (stufe) => {
    const start = createInitialState(content, stufe);
    const option = berechneOptionen(start, law, content, stufe).find((o) => o.key === 'ministerium_kuerzen')!;
    expect(option.suboptionen!.length).toBe(6);
    for (const sub of option.suboptionen!) {
      const { vorher, nachher } = kuerze(stufe, (sub as { ressort: string }).ressort);
      expect(Object.keys(nachher.milieuZustimmung!)).toEqual(Object.keys(vorher.milieuZustimmung!));
      for (const id of Object.keys(nachher.verbandsBeziehungen ?? {})) expect(verbandIds).toContain(id);
      expect(nachher.milieuZustimmung).not.toEqual(vorher.milieuZustimmung);
    }
  });

  it.each([
    ['bildung', 'bvd', -5], ['gesundheit', 'pvd', -8], ['arbeit', 'gbd', -10],
    ['umwelt', 'uvb', -5], ['wirtschaft', 'bdi', -8],
  ])('%s: genau der Fachverband %s reagiert', (ressort, verband, delta) => {
    const { vorher, nachher } = kuerze(4, ressort);
    const geaendert = Object.entries(nachher.verbandsBeziehungen!)
      .map(([id, wert]) => [id, wert - vorher.verbandsBeziehungen![id]] as const)
      .filter(([, d]) => d !== 0);
    expect(geaendert).toEqual([[verband, delta]]);
  });

  it('Arbeit: Gewerkschaftsbund und Arbeitsmilieus reagieren', () => {
    const { vorher, nachher } = kuerze(4, 'arbeit');
    const bez = (s: typeof vorher) => s.verbandsBeziehungen?.gbd ?? 50;
    expect(bez(nachher) - bez(vorher)).toBe(-10);
    expect(nachher.milieuZustimmung!.prekaere - vorher.milieuZustimmung!.prekaere).toBe(-4);
    expect(nachher.milieuZustimmung!.etablierte - vorher.milieuZustimmung!.etablierte).toBe(-2);
    expect(nachher.milieuZustimmung!.postmaterielle - vorher.milieuZustimmung!.postmaterielle).toBe(-1);
  });
});

describe('Medienkampagne', () => {
  it.each(['arbeit', 'mitte', 'prog'] as const)('%s: legt keine unbekannten Milieus an', (segment) => {
    for (const stufe of [2, 4]) {
      const s = { ...createInitialState(content, stufe), pk: 50 };
      const nachher = medienkampagne(s, segment).milieuZustimmung!;
      expect(Object.keys(nachher)).toEqual(Object.keys(s.milieuZustimmung!));
      for (const id of Object.keys(nachher)) expect(milieuIds).toContain(id);
    }
  });

  it('arbeit: das Hauptmilieu bekommt den vollen Zuwachs', () => {
    vi.spyOn(rng, 'nextRandom').mockReturnValue(0.5);
    const s = { ...createInitialState(content, 4), pk: 50 };
    const n = medienkampagne(s, 'arbeit');
    expect(n.milieuZustimmung!.soziale_mitte - s.milieuZustimmung!.soziale_mitte).toBe(n.zust.arbeit - s.zust.arbeit);
  });
});

describe('Verbände: Einfluss aus der Datenbank', () => {
  it('kommt je Ebene im Spiel an', () => {
    const v = Object.fromEntries(content.verbaende!.map((x) => [x.id, x]));
    expect(v.bdi.staerke?.bund).toBe(5);
    expect(v.bvd.staerke?.bund).toBe(2);
    expect(v.uvb.staerke_eu).toBe(5);
  });

  it('EU-Route über einen EU-starken Verband kostet 5 PK weniger', () => {
    const s0 = createInitialState(content, 4);
    const gesetz = s0.gesetze.find((g) => g.politikfeldId === 'umwelt_energie')!;
    const s = { ...s0, pk: 100, gesetze: s0.gesetze.map((g) => (g === gesetz ? { ...g, status: 'entwurf' as const } : g)) };
    const { pkKosten } = bewerteEURoute(s, gesetz.id, content.verbaende!, 4);
    expect(100 - startEURoute(s, gesetz.id, 'direkt', content, 4).pk).toBe(pkKosten);
    expect(100 - startEURoute(s, gesetz.id, 'verband', content, 4).pk).toBe(pkKosten - 5);
  });
});

describe('Ereignisprotokoll', () => {
  it('Warnung vor dem Misstrauensvotum ist übersetzbar und steht unter demselben Monat', () => {
    const s = {
      ...createInitialState(content, 4),
      month: 12, speed: 1 as const, coalition: 20, lowApprovalMonths: 3, misstrauensvotumAbgewendet: true,
      opposition: { staerke: 60, aktivesThema: null, letzterAngriff: 0 },
    };
    const nach = tick(s, content, 4);
    const eintrag = nach.log.find((e) => e.msg === 'game:logs.misstrauensvotumDroht');
    expect(eintrag?.time).toBe(`Monat ${nach.month}`);
    expect(eintrag?.params?.count).toBe(6 - nach.lowApprovalMonths!);
  });

  it('eintretende Gesetzeswirkungen nutzen dieselbe Zeitangabe wie addLog', () => {
    const s = { ...createInitialState(content, 4), month: 7, pending: [{ month: 7, key: 'zf' as const, delta: 1, label: 'X' }] };
    expect(applyPendingEffects(s).log[0].time).toBe(addLog(s, 'y', 'g').log[0].time);
  });
});
