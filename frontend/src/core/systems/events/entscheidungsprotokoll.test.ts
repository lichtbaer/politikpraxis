import { describe, it, expect } from 'vitest';
import { createInitialState, migrateGameState, validateGameState } from '../../state';
import { DEFAULT_CONTENT } from '../../../data/defaults/scenarios';
import { MAX_EVENT_ENTSCHEIDUNGEN } from '../../constants';
import type { EventChoice, GameEvent, GameState } from '../../types';
import { resolveEvent } from './events';
import { validiereEntscheidungen } from './entscheidungsprotokoll';

const option = (over: Partial<EventChoice> = {}): EventChoice => ({
  label: 'Option', desc: '', cost: 0, type: 'safe', effect: {}, log: '', ...over,
});
const ereignis = (over: Partial<GameEvent> = {}): GameEvent => ({
  id: 'test_ereignis', type: 'info', icon: 'info', typeLabel: '', title: 'Streit im Kabinett',
  quote: '', context: '', ticker: '', choices: [option({ label: 'A' }), option({ label: 'B', key: 'b' })],
  ...over,
});
const start = (event: GameEvent, over: Partial<GameState> = {}): GameState => ({
  ...createInitialState(DEFAULT_CONTENT, 4), month: 14, activeEvent: event, ...over,
});

describe('Entscheidungsprotokoll (#560)', () => {
  it('hält Monat, Ereignis und gewählte Option fest', () => {
    const ev = ereignis({ lawId: 'mietpreis' });
    const s = resolveEvent(start(ev), ev, ev.choices[1]);
    expect(s.eventEntscheidungen).toEqual([{
      monat: 14, eventId: 'test_ereignis', namespace: 'events', titel: 'Streit im Kabinett',
      optionIndex: 1, optionKey: 'b', option: 'B', lawId: 'mietpreis',
    }]);
  });

  it('ordnet Ereignisse mit Übersetzungstexten dem richtigen Bereich zu', () => {
    const ev = ereignis({ title: '', charId: 'fm' });
    const s = resolveEvent(start(ev), ev, ev.choices[0]);
    expect(s.eventEntscheidungen?.[0]).toMatchObject({ namespace: 'charEvents', titel: '', optionIndex: 0 });
  });

  it('protokolliert nichts, wenn die Option nicht bezahlbar ist', () => {
    const ev = ereignis({ choices: [option({ cost: 50 }), option()] });
    const vorher = start(ev, { pk: 5 });
    expect(resolveEvent(vorher, ev, ev.choices[0])).toBe(vorher);
  });

  it('protokolliert reine Bestätigungen nicht', () => {
    const ev = ereignis({ id: 'hundert_tage_bilanz', choices: [option()] });
    const s = resolveEvent(start(ev), ev, ev.choices[0]);
    expect(s.activeEvent).toBeNull();
    expect(s.eventEntscheidungen ?? []).toEqual([]);
  });

  it('erfasst auch Ereignisse mit eigener Auflösung (Misstrauensvotum)', () => {
    const ev = ereignis({
      id: 'konstruktives_misstrauensvotum',
      choices: [option({ key: 'stabilisieren' }), option({ key: 'ruecktritt' })],
    });
    const s = resolveEvent(start(ev), ev, ev.choices[1]);
    expect(s.gameOver).toBe(true);
    expect(s.eventEntscheidungen?.[0]?.optionKey).toBe('ruecktritt');
  });

  it('behält bei Überlänge die neuesten Einträge', () => {
    const ev = ereignis();
    const alt = resolveEvent(start(ev), ev, ev.choices[0]).eventEntscheidungen![0];
    const voll = Array.from({ length: MAX_EVENT_ENTSCHEIDUNGEN }, () => ({ ...alt, monat: 1 }));
    const s = resolveEvent(start(ev, { eventEntscheidungen: voll }), ev, ev.choices[0]);
    expect(s.eventEntscheidungen).toHaveLength(MAX_EVENT_ENTSCHEIDUNGEN);
    expect(s.eventEntscheidungen?.at(-1)?.monat).toBe(14);
  });

  it('übersteht Speichern und Laden', () => {
    const ev = ereignis();
    const s = resolveEvent(start(ev), ev, ev.choices[1]);
    const geladen = migrateGameState(JSON.parse(JSON.stringify(s)));
    expect(geladen.eventEntscheidungen).toEqual(s.eventEntscheidungen);
  });

  it('lädt alte Spielstände mit leerem Protokoll', () => {
    const { eventEntscheidungen: _weg, ...alt } = start(ereignis());
    expect(validateGameState(alt).eventEntscheidungen).toEqual([]);
  });

  it('verwirft unbrauchbare Einträge', () => {
    expect(validiereEntscheidungen('x')).toEqual([]);
    expect(validiereEntscheidungen([null, 5, { eventId: 'a' }, { eventId: 'a', monat: 3, namespace: 'boese' }])).toEqual([]);
  });
});
