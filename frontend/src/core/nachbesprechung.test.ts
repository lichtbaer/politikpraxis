import { describe, it, expect } from 'vitest';
import type { EventEntscheidung, GameState, Law } from './types';
import {
  ENTSCHEIDUNGEN_MAX,
  erlebteModellgrenzen,
  praegendesGesetzMitStimmen,
  SCHLUESSELMOMENTE_MAX,
  waehleEntscheidungen,
  waehleSchluesselmomente,
} from './nachbesprechung';
import { aktualisiereUrteilVerlauf } from './urteil';

function law(id: string, over: Partial<Law> = {}): Law {
  return {
    id, titel: `Gesetz ${id}`, kurz: id, desc: '', tags: ['bund'], status: 'beschlossen', ja: 60, nein: 40,
    effekte: {}, lag: 1, expanded: false, route: null, rprog: 0, rdur: 0, blockiert: null, ...over,
  };
}

function entscheidung(eventId: string, monat: number, over: Partial<EventEntscheidung> = {}): EventEntscheidung {
  return { monat, eventId, namespace: 'events', titel: eventId, optionIndex: 0, option: 'A', ...over };
}

function state(over: Partial<GameState> = {}): GameState {
  return { month: 48, gesetze: [], spielendeGrund: 'legislatur', pending: [], ...over } as unknown as GameState;
}

const verlauf = (monate: Record<string, number>) =>
  Object.fromEntries(Object.entries(monate).map(([id, m]) => [id, { blockaden: 0, beschlossenMonat: m }]));

describe('waehleSchluesselmomente', () => {
  it('leere Partie: keine Momente', () => {
    expect(waehleSchluesselmomente(state())).toEqual([]);
  });

  it('nennt je Gesetz nur einen Moment, chronologisch und höchstens sechs', () => {
    const s = state({
      spielendeGrund: 'koalitionsbruch',
      month: 40,
      gesetze: [
        law('a'), law('b'), law('c', { route: 'land' }), law('d'),
        law('e', { status: 'blockiert', blockiert: 'bundesrat' }),
      ],
      milieuGesetzReaktionen: { m: [{ gesetzId: 'a', delta: 9 }, { gesetzId: 'b', delta: -2 }] },
      urteilVerlauf: {
        ...verlauf({ a: 5, b: 10, c: 20, d: 25 }),
        b: { blockaden: 0, beschlossenMonat: 10, verfassungsurteilMonat: 18 },
        e: { blockaden: 1, letzteBlockadeMonat: 30 },
      },
      normenkontrollUrteile: { a: 'konform', b: 'widrig' },
      gegenfinanzierungWahl: { a: 'schulden', d: 'schulden' },
      eventEntscheidungen: [entscheidung('fm_ultimatum', 14, { namespace: 'charEvents' })],
    });
    const m = waehleSchluesselmomente(s);
    expect(m).toHaveLength(SCHLUESSELMOMENTE_MAX);
    expect(m.map((x) => [x.monat, x.art])).toEqual([
      [5, 'praegend'], [14, 'entscheidung'], [18, 'verfassung'], [20, 'umweg'], [30, 'gescheitert'], [40, 'sturz'],
    ]);
  });

  it('stellt das Ende hinter die Entscheidung desselben Monats', () => {
    const s = state({
      spielendeGrund: 'ruecktritt', month: 30,
      eventEntscheidungen: [entscheidung('konstruktives_misstrauensvotum', 30)],
    });
    expect(waehleSchluesselmomente(s).map((x) => x.art)).toEqual(['entscheidung', 'sturz']);
  });

  it('füllt ruhige Partien mit Entscheidungen und Gesetzen auf vier auf', () => {
    const s = state({
      gesetze: ['a', 'b', 'c', 'd', 'e'].map((id) => law(id)),
      urteilVerlauf: verlauf({ a: 3, b: 6, c: 9, d: 12, e: 15 }),
      eventEntscheidungen: [entscheidung('x', 20)],
    });
    expect(waehleSchluesselmomente(s).map((x) => x.art)).toEqual(['gesetz', 'gesetz', 'gesetz', 'entscheidung']);
  });

  it('lässt Gesetze ohne bekannten Monat weg (alter Spielstand)', () => {
    expect(waehleSchluesselmomente(state({ gesetze: [law('a')] }))).toEqual([]);
  });

  it('findet den stärksten Umschwung und ordnet ihn dem richtigen Monat zu', () => {
    const approvalHistory = [50, 50, 50, 50, 50, 50, 50, 49, 47, 44, 41, 38, 36, 36, 36, 36];
    const [m] = waehleSchluesselmomente(state({ month: 17, approvalHistory }));
    expect(m).toMatchObject({ art: 'umschwung', von: 50, bis: 36, monat: 14, monate: 6 });
  });

  it('kleine Schwankungen sind kein Umschwung', () => {
    expect(waehleSchluesselmomente(state({ approvalHistory: [50, 51, 52, 53, 54, 55, 55, 55] }))).toEqual([]);
  });
});

describe('waehleEntscheidungen', () => {
  it('zieht Krisen vor, verteilt über die Partie und bleibt chronologisch', () => {
    const s = state({
      eventEntscheidungen: [
        entscheidung('routine1', 2), entscheidung('routine2', 4),
        entscheidung('fm_ultimatum', 20, { namespace: 'charEvents' }),
        entscheidung('wolf_ultimatum', 22, { namespace: 'charEvents' }),
        entscheidung('konstruktives_misstrauensvotum', 40),
      ],
    });
    expect(waehleEntscheidungen(s).map((e) => e.eventId)).toEqual([
      'routine1', 'fm_ultimatum', 'konstruktives_misstrauensvotum',
    ]);
  });

  it('nimmt nahe Entscheidungen, wenn sonst zu wenige da sind, aber kein Ereignis doppelt', () => {
    const s = state({ eventEntscheidungen: [entscheidung('a', 5), entscheidung('b', 6), entscheidung('a', 30)] });
    const ids = waehleEntscheidungen(s).map((e) => e.eventId);
    expect(ids).toEqual(['a', 'b']);
    expect(ids.length).toBeLessThanOrEqual(ENTSCHEIDUNGEN_MAX);
  });

  it('alter Spielstand ohne Protokoll: leer', () => {
    expect(waehleEntscheidungen(state())).toEqual([]);
  });
});

describe('erlebteModellgrenzen', () => {
  it('zeigt nur Erlebtes, Seltenes zuerst, höchstens drei', () => {
    const s = state({
      wahlergebnis: 40,
      gesetze: [law('a', { vermittlungAbgeschlossen: true }), law('b', { route: 'eu' })],
      normenkontrollUrteile: { a: 'konform' },
    });
    expect(erlebteModellgrenzen(s)).toEqual(['bverfg', 'vermittlung', 'eu_route']);
  });

  it('passive Partie: nur die Wahl', () => {
    expect(erlebteModellgrenzen(state({ wahlergebnis: 30 }))).toEqual(['wahlhuerde']);
  });

  it('ein nur geplanter Ebenenwechsel zählt nicht', () => {
    expect(erlebteModellgrenzen(state({ gesetze: [law('a', { status: 'entwurf', route: 'land' })] }))).toEqual([]);
  });
});

describe('praegendesGesetzMitStimmen', () => {
  const stimmen = [{ stimme: 'umwelt' as const, haltung: 'positiv' as const, text: 'x' }];
  it('nimmt das wirkungsstärkste Gesetz, zu dem es Stimmen gibt', () => {
    const s = state({
      gesetze: [law('a'), law('b', { urteil_perspektiven: stimmen }), law('c', { urteil_perspektiven: stimmen })],
      milieuGesetzReaktionen: { m: [{ gesetzId: 'a', delta: 9 }, { gesetzId: 'c', delta: 5 }, { gesetzId: 'b', delta: 1 }] },
    });
    expect(praegendesGesetzMitStimmen(s)?.id).toBe('c');
  });
  it('ohne beschlossenes Gesetz: null', () => {
    expect(praegendesGesetzMitStimmen(state({ gesetze: [law('a', { status: 'entwurf', urteil_perspektiven: stimmen })] }))).toBeNull();
  });
});

describe('Verlauf hält Monate für die Nachbesprechung fest', () => {
  it('Blockade und BVerfG-Urteil, auch über den Beschluss hinweg', () => {
    let s = state({ gesetze: [law('a', { status: 'blockiert', blockiert: 'bundesrat' })] });
    s = aktualisiereUrteilVerlauf(s, 5);
    s = aktualisiereUrteilVerlauf({ ...s, gesetze: [law('a')] }, 9);
    s = aktualisiereUrteilVerlauf({ ...s, normenkontrollUrteile: { a: 'widrig' } }, 15);
    const fertig = s;
    s = aktualisiereUrteilVerlauf(s, 20);
    expect(s).toBe(fertig);
    expect(s.urteilVerlauf?.a).toEqual({
      blockaden: 1, letzteBlockadeMonat: 5, beschlossenMonat: 9, verfassungsurteilMonat: 15,
    });
  });
});
