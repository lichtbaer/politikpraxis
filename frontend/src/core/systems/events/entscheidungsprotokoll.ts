/**
 * #560: Protokoll der Spieler-Entscheidungen bei Ereignissen. Reine Aufzeichnung für die
 * Nachbesprechung, ohne Einfluss auf den Spielverlauf.
 */
import type { EventChoice, EventEntscheidung, EventNamespace, GameEvent, GameState } from '../../types';
import { MAX_EVENT_ENTSCHEIDUNGEN } from '../../constants';
import { getEventNamespace } from '../../eventNamespaces';

const MAX_TEXT = 300;
const NAMESPACES: ReadonlySet<string> = new Set<EventNamespace>([
  'events', 'charEvents', 'bundesratEvents', 'kommunalEvents', 'vorstufenEvents',
]);

/** Hängt eine Entscheidung an. Ereignisse mit nur einer Option sind keine Entscheidung. */
export function protokolliereEntscheidung(
  state: GameState,
  event: GameEvent,
  choice: EventChoice,
  monat: number,
): GameState {
  if ((event.choices?.length ?? 0) < 2) return state;
  const eintrag: EventEntscheidung = {
    monat,
    eventId: event.id,
    namespace: getEventNamespace(event),
    titel: event.title ?? '',
    optionIndex: event.choices.indexOf(choice),
    ...(choice.key != null ? { optionKey: choice.key } : {}),
    option: choice.label ?? '',
    ...(event.lawId != null ? { lawId: event.lawId } : {}),
  };
  return {
    ...state,
    eventEntscheidungen: [...(state.eventEntscheidungen ?? []), eintrag].slice(-MAX_EVENT_ENTSCHEIDUNGEN),
  };
}

/** Prüft das Protokoll eines geladenen Spielstands; unbrauchbare Einträge entfallen. */
export function validiereEntscheidungen(roh: unknown): EventEntscheidung[] {
  if (!Array.isArray(roh)) return [];
  const text = (v: unknown) => (typeof v === 'string' ? v.slice(0, MAX_TEXT) : '');
  const gueltig: EventEntscheidung[] = [];
  for (const e of roh.slice(-MAX_EVENT_ENTSCHEIDUNGEN) as Partial<EventEntscheidung>[]) {
    if (!e || typeof e.eventId !== 'string' || !Number.isFinite(e.monat)) continue;
    if (typeof e.namespace !== 'string' || !NAMESPACES.has(e.namespace)) continue;
    gueltig.push({
      monat: e.monat as number,
      eventId: text(e.eventId),
      namespace: e.namespace,
      titel: text(e.titel),
      optionIndex: Number.isInteger(e.optionIndex) ? (e.optionIndex as number) : -1,
      ...(typeof e.optionKey === 'string' ? { optionKey: text(e.optionKey) } : {}),
      option: text(e.option),
      ...(typeof e.lawId === 'string' ? { lawId: text(e.lawId) } : {}),
    });
  }
  return gueltig;
}
