import type { GameState, GameEvent, EventChoice, ContentBundle, Law, LandtagswahlTransition } from '../../types';
import { instanziiereGesetz } from '../legislation/gesetzInstanz';
import { getEventNamespace } from '../../eventNamespaces';
import { addLog } from '../../engine';
import { withPause, getAutoPauseLevel } from '../../eventPause';
import { applyMoodChange } from '../kabinett/characters';
import { gegenfinanzierungFuerInitiative, resolveMinisterialInitiative } from '../legislation/ministerialInitiativen';
import { resolveMinisterAgenda, AGENDA_EVENT_PREFIX } from '../kabinett/ministerAgenden';
import { resolveMisstrauensvotum } from '../election/election';
import { startKommunalPilot } from '../legislation/gesetzLebenszyklus';
import { applyVorbildBonus } from '../legislation/gesetzLebenszyklus';
import { resolveTVDuell, applyWahlkampfThema, applyWahlkampfZwischenbilanz } from '../election/wahlkampf';
import { setNormenkontrollReaktion } from '../institutions/verfassungsgericht';
import { AUSFERTIGUNG_EVENT_PREFIX, type AusfertigungsReaktion } from '../institutions/bundespraesident';
import { wendeAusfertigungsReaktionAn } from '../institutions/ausfertigung';
import { checkKohlSabotage } from '../institutions/bundesrat';
import { bundesratRuftVermittlungAn } from '../legislation/vermittlung';
import { applyMedienChoiceDelta } from '../medien/medienEvents';
import { adjustMedienKlimaGlobal } from '../medien/medienAkteure';
import { applyMilieuDelta } from './dynamischeEvents';
import { resolveDynamicEvent } from './dynamischeEvents';
import { protokolliereEntscheidung } from './entscheidungsprotokoll';
import { featureActive } from '../features';
import {
  clamp,
  BR_LANDTAGSWAHL_CHANCE, BR_SPRECHER_WECHSEL_CHANCE, BR_INITIATIVE_CHANCE,
} from '../../constants';
import i18n from '../../../i18n';

/**
 * Landtagswahl: Land von Fraktion A zu B verschieben, verlierende Fraktion Beziehung -20.
 * #275: Die neue Landesregierung (Regierungspartei + Koalition) wird übernommen — sie
 * entscheidet, ob die Koalitionsklausel (Enthaltung) im Bundesrat künftig greifen kann.
 */
function applyLandtagswahlEffect(state: GameState, event: GameEvent): GameState {
  const { fraktionId, landId, landtagswahlToFraktion } = event;
  if (!fraktionId || !landId || !landtagswahlToFraktion) return state;

  const fraktionen = state.bundesratFraktionen.map(f => {
    if (f.id === fraktionId) {
      const laender = f.laender.filter(l => l !== landId);
      const beziehung = Math.max(0, f.beziehung - 20);
      return { ...f, laender, beziehung };
    }
    if (f.id === landtagswahlToFraktion) {
      const laender = [...f.laender, landId];
      return { ...f, laender };
    }
    return f;
  });
  return applyLandtagswahlKoalition({ ...state, bundesratFraktionen: fraktionen }, event);
}

/**
 * #275: Neue Landeskoalition setzen. Nur wenn das Länderprofil (SMA-395) geladen ist —
 * ohne Koalitionsdaten (vereinfachter 9/16-Pfad) gibt es keine Koalitionsklausel.
 */
function applyLandtagswahlKoalition(state: GameState, event: GameEvent): GameState {
  const koalition = event.landtagswahlKoalition;
  const land = state.bundesrat.find(l => l.id === event.landId);
  if (!koalition?.length || !land || land.koalition == null) return state;

  const regierungPartei = event.landtagswahlRegierungPartei ?? koalition[0];
  const bundesrat = state.bundesrat.map(l =>
    l.id === land.id ? { ...l, regierungPartei, koalition: [...koalition] } : l,
  );
  const s = { ...state, bundesrat };
  return koalition.length > 1
    ? addLog(s, 'game:bundesrat.logLandtagswahlKoalition', '', {
      land: land.name,
      koalition: koalition.join(' + '),
    })
    : addLog(s, 'game:bundesrat.logLandtagswahlAlleinregierung', '', {
      land: land.name,
      partei: regierungPartei,
    });
}

/**
 * #276: Beziehungs-Deltas der Reaktion auf Kohls Vermittlungsantrag (Choice-Key → Delta für die
 * anrufende Fraktion). Die Optionen versprechen „Beziehung Kohl verbessern" / „sinkt weiter",
 * der DB-Content trägt dafür aber kein `br_relation_json`. Weil die Beziehung jetzt den Ausgang
 * des vom Bundesrat angerufenen Vermittlungsausschusses mitbestimmt, gelten die Werte des
 * Fallback-Contents (bundesratEvents.ts) — nur wenn die Option selbst kein Delta mitbringt.
 */
const KOHL_REAKTION_BEZIEHUNG = new Map<string, number>([
  ['kooperieren', 8],
  ['oeffentlich_kritisieren_kohl', -10],
]);

function applyKohlReaktion(state: GameState, event: GameEvent, choice: EventChoice): GameState {
  const fraktionId = event.fraktionId ?? 'ostblock';
  if (choice.brRelation?.[fraktionId] != null || choice.brRelationJson?.[fraktionId] != null) return state;
  const delta = choice.key != null ? KOHL_REAKTION_BEZIEHUNG.get(choice.key) : undefined;
  if (delta == null) return state;
  return {
    ...state,
    bundesratFraktionen: state.bundesratFraktionen.map(f =>
      f.id === fraktionId ? { ...f, beziehung: clamp(f.beziehung + delta, 0, 100) } : f,
    ),
  };
}

/** Sprecher-Wechsel: Neuen Sprecher einsetzen, Beziehung -15 */
function applySprecherWechselEffect(state: GameState, event: GameEvent): GameState {
  const { fraktionId, sprecherErsatz } = event;
  if (!fraktionId || !sprecherErsatz) return state;

  const fraktionen = state.bundesratFraktionen.map(f => {
    if (f.id === fraktionId) {
      const beziehung = Math.max(0, f.beziehung - 15);
      return {
        ...f,
        sprecher: { ...sprecherErsatz },
        beziehung,
      };
    }
    return f;
  });
  return { ...state, bundesratFraktionen: fraktionen };
}

/** Wahlkampf-Events werden nie zufällig getriggert; nur durch dedizierte Check-Funktionen (Monat 43–48) */
const WAHLKAMPF_EVENT_IDS = new Set([
  'wahlkampf_beginn', 'tv_duell', 'koalitionspartner_alleingang',
  'wahlkampf_thema_wahl', 'wahlkampf_versprechen', 'wahlkampf_zwischenbilanz',
]);

export { isOnCooldown, isEventAvailable, recordEventFired } from './eventUtils';
import { isEventAvailable, recordEventFired, fortsetzungsZiele, istEigenstaendigesEvent } from './eventUtils';
import { nextRandom } from '../../rng';

export function checkRandomEvents(state: GameState, eventPool: GameEvent[], complexity: number = 4): GameState {
  if (state.activeEvent) return state;

  // Dynamische Event-Wahrscheinlichkeit statt flacher 22%
  let prob = 0.20;

  // Eskalation: +1% pro Monat ab Monat 24 (Endgame wird spannender)
  if (state.month > 24) prob += (state.month - 24) * 0.01;

  // Dürreschutz: +8% wenn 3+ Monate kein zufälliges Event
  const letzterEvent = state.lastRandomEventMonth ?? 0;
  if (state.month - letzterEvent >= 3) prob += 0.08;

  // Niedrige Koalition erhöht Chance um 5% (instabile Regierung → mehr Druck)
  if (state.coalition < 40) prob += 0.05;

  prob = Math.min(0.50, prob);

  if (nextRandom() >= prob) return state;

  const firedSet = new Set(state.firedEvents);
  const fortsetzungen = fortsetzungsZiele(eventPool);
  const available = eventPool
    .filter(e => !WAHLKAMPF_EVENT_IDS.has(e.id))
    // #274: Dramaturgie-Anker (100-Tage-Bilanz, Sommerloch, Halbzeitbilanz)
    // sind fest getaktet, nie eigenständig zufällig auslösbar.
    .filter(e => !e.dramaturgieAnker)
    // #272: Arc-Fortsetzungen (Stage >= 2) und andere Follow-up-Ziele sind keine
    // eigenständigen Zufallsereignisse — sie werden ausschließlich über den
    // geplanten Follow-up der Vorstufe erreicht (siehe applyUnlocksAndFollowups).
    .filter(e => istEigenstaendigesEvent(e, fortsetzungen))
    // Ohne Folge-Events (Stufe 1) keine Arc-Einstiege — ihre Fortsetzung käme nie.
    .filter(e => !e.arcId || featureActive(complexity, 'followup_events'))
    .filter(e => (e.min_complexity ?? 1) <= complexity)
    .filter(e => isEventAvailable(state, e, firedSet));
  if (!available.length) return state;

  const ev = available[Math.floor(nextRandom() * available.length)];
  return {
    ...state,
    ...recordEventFired(state, ev),
    activeEvent: ev,
    lastRandomEventMonth: state.month,
    ...withPause(state, getAutoPauseLevel(ev)),
  };
}

export interface BundesratEventContext {
  bundesratEvents: GameEvent[];
  sprecherErsatz: Record<string, { name: string; partei: string; land: string; initials: string; color: string; bio: string; quote?: string }>;
  landtagswahlTransitions: LandtagswahlTransition[];
}

/** Prüft Bundesrat-spezifische Events: fix (12/18 Mo.), konditionell (Kohl, Initiative), zufällig (Landtagswahl, Sprecher-Wechsel) */
export function checkBundesratEvents(
  state: GameState,
  ctx: BundesratEventContext,
): GameState {
  if (state.activeEvent) return state;

  const fired = state.firedBundesratEvents ?? [];
  const { bundesratEvents, sprecherErsatz, landtagswahlTransitions } = ctx;

  // 1. Fix: Länderfinanzausgleich (alle 12 Monate: 12, 24, 36, 48) — wiederkehrend, nicht in fired
  if (state.month >= 12 && state.month % 12 === 0) {
    const ev = bundesratEvents.find(e => e.id === 'laenderfinanzausgleich');
    if (ev) {
      return {
        ...state,
        activeEvent: ev,
        ...withPause(state, getAutoPauseLevel(ev)),
      };
    }
  }

  // 2. Fix: Föderalismusgipfel (alle 18 Monate: 18, 36, 48)
  if (state.month >= 18 && state.month % 18 === 0) {
    const ev = bundesratEvents.find(e => e.id === 'foederalismusgipfel');
    if (ev) {
      return {
        ...state,
        activeEvent: ev,
        ...withPause(state, getAutoPauseLevel(ev)),
      };
    }
  }

  // 3. Konditionell: Kohl eskaliert (Beziehung < 15, laufendes Gesetz) — der Bundesrat
  //    ruft den Vermittlungsausschuss an (#276 AC3); die Abstimmung verschiebt sich um 2 Monate.
  const kohl = checkKohlSabotage(state);
  if (kohl.triggered && kohl.lawId && kohl.fraktionId) {
    const ev = bundesratEvents.find(e => e.id === 'kohl_eskaliert');
    if (ev) {
      const lawId = kohl.lawId;
      const mitVermittlung = bundesratRuftVermittlungAn(state, lawId, kohl.fraktionId);
      const gesetze = mitVermittlung.gesetze.map(g =>
        g.id === lawId ? { ...g, kohlSabotageTriggered: true } : g,
      );
      return {
        ...mitVermittlung,
        gesetze,
        firedBundesratEvents: [...fired, 'kohl_eskaliert'],
        activeEvent: { ...ev, lawId, fraktionId: kohl.fraktionId },
        ...withPause(state, getAutoPauseLevel(ev)),
      };
    }
  }

  // 4. Zufällig: Landtagswahl (ab Monat 10)
  if (state.month >= 10 && nextRandom() < BR_LANDTAGSWAHL_CHANCE && !fired.includes('landtagswahl')) {
    const ev = bundesratEvents.find(e => e.id === 'landtagswahl');
    if (ev && landtagswahlTransitions.length > 0) {
      const t = landtagswahlTransitions[Math.floor(nextRandom() * landtagswahlTransitions.length)];
      const fromFraktion = state.bundesratFraktionen.find(f => f.id === t.fromFraktion);
      if (fromFraktion?.laender.includes(t.landId)) {
        // #275: Regierungsbildung beim Auslösen ziehen (seeded Engine-RNG), damit das
        // Ergebnis beim Auflösen deterministisch feststeht.
        const optionen = t.koalitionsOptionen;
        const koalition = optionen.length > 1
          ? optionen[Math.floor(nextRandom() * optionen.length)]
          : optionen[0];
        return {
          ...state,
          firedBundesratEvents: [...fired, 'landtagswahl'],
          activeEvent: {
            ...ev,
            fraktionId: t.fromFraktion,
            landId: t.landId,
            landName: t.landName,
            landtagswahlToFraktion: t.toFraktion,
            ...(koalition?.length
              ? { landtagswahlKoalition: [...koalition], landtagswahlRegierungPartei: t.neueRegierungPartei }
              : {}),
            ticker: `${t.landName}: ${t.newParty} gewinnt Landtagswahl`,
          },
          ...withPause(state, getAutoPauseLevel(ev)),
        };
      }
    }
  }

  // 5. Zufällig: Sprecher-Wechsel (nach Monat 24)
  if (state.month >= 24 && nextRandom() < BR_SPRECHER_WECHSEL_CHANCE && !fired.includes('sprecher_wechsel')) {
    const ev = bundesratEvents.find(e => e.id === 'sprecher_wechsel');
    if (ev) {
      const fraktionen = state.bundesratFraktionen.filter(f => sprecherErsatz[f.id]);
      if (fraktionen.length > 0) {
        const f = fraktionen[Math.floor(nextRandom() * fraktionen.length)];
        const ersatz = sprecherErsatz[f.id];
        return {
          ...state,
          firedBundesratEvents: [...fired, 'sprecher_wechsel'],
          activeEvent: {
            ...ev,
            fraktionId: f.id,
            sprecherErsatz: ersatz,
            ticker: `${f.name}: Neuer Sprecher ${ersatz.name}`,
          },
          ...withPause(state, getAutoPauseLevel(ev)),
        };
      }
    }
  }

  // 6. Konditionell: Bundesrat-Initiative (Fraktion 3 oder 4, ab Monat 18)
  if (state.month >= 18 && nextRandom() < BR_INITIATIVE_CHANCE && !fired.includes('bundesrat_initiative')) {
    const ev = bundesratEvents.find(e => e.id === 'bundesrat_initiative');
    if (ev) {
      const initiatoren = ['konservativer_block', 'ostblock'];
      const fraktionId = initiatoren[Math.floor(nextRandom() * initiatoren.length)];
      return {
        ...state,
        firedBundesratEvents: [...fired, 'bundesrat_initiative'],
        activeEvent: { ...ev, fraktionId },
        ...withPause(state, getAutoPauseLevel(ev)),
      };
    }
  }

  return state;
}

/** SMA-298: Prüft Kommunal/Länder conditional Events */
export function checkKommunalLaenderEvents(
  state: GameState,
  events: GameEvent[],
  complexity: number,
): GameState {
  if (state.activeEvent) return state;
  if (!events.length) return state;

  const haushaltSaldo = state.haushalt?.saldo ?? 0;
  const politikfeldDruck = state.politikfeldDruck ?? {};
  const minBrBeziehung = state.bundesratFraktionen?.length
    ? Math.min(...state.bundesratFraktionen.map(f => f.beziehung))
    : 100;

  for (const ev of events) {
    if (!isEventAvailable(state, ev)) continue;
    const evMinC = (ev as GameEvent & { min_complexity?: number }).min_complexity;
    if (evMinC != null && evMinC > complexity) continue;

    let trigger = false;
    if (ev.id === 'kommunal_haushaltskrise') {
      trigger = haushaltSaldo < -20 && state.month > 12;
    } else if (ev.id === 'kommunal_buergerprotest') {
      trigger = (politikfeldDruck['umwelt_energie'] ?? 0) > 70;
    } else if (ev.id === 'laender_koalitionskrise') {
      trigger = minBrBeziehung < 30;
    }
    if (!trigger) continue;

    return {
      ...state,
      ...recordEventFired(state, ev),
      activeEvent: ev,
      ...withPause(state, getAutoPauseLevel(ev)),
    };
  }
  return state;
}

/** SMA-309: Prüft Steuer-Events (conditional) */
export function checkSteuerEvents(
  state: GameState,
  events: GameEvent[],
  complexity: number,
  content?: ContentBundle,
): GameState {
  if (state.activeEvent) return state;
  if (!events.length) return state;
  if (complexity < 2) return state;

  const haushaltSaldo = state.haushalt?.saldo ?? 0;
  const konjunkturIndex = state.haushalt?.konjunkturIndex ?? 0;

  for (const ev of events) {
    if (!isEventAvailable(state, ev)) continue;
    const evMinC = (ev as GameEvent & { min_complexity?: number }).min_complexity;
    if (evMinC != null && evMinC > complexity) continue;

    let trigger = false;
    if (ev.id === 'steuereinnahmen_einbruch') {
      trigger = konjunkturIndex < -1.5;
    } else if (ev.id === 'haushaltsstreit_opposition') {
      trigger = haushaltSaldo < -20 && state.month > 6;
    }
    if (!trigger) continue;

    let newState: GameState = {
      ...state,
      ...recordEventFired(state, ev),
      activeEvent: ev,
      ...withPause(state, getAutoPauseLevel(ev)),
    };

    if (ev.id === 'steuereinnahmen_einbruch' && newState.haushalt) {
      const neueEinnahmen = Math.max(0, newState.haushalt.einnahmen - 15);
      newState = {
        ...newState,
        haushalt: {
          ...newState.haushalt,
          einnahmen: neueEinnahmen,
          saldo: neueEinnahmen - newState.haushalt.pflichtausgaben - newState.haushalt.laufendeAusgaben,
        },
      };
    }

    if (ev.id === 'haushaltsstreit_opposition' && (newState.medienKlima ?? 55) > 0) {
      newState = adjustMedienKlimaGlobal(newState, -4, complexity, content);
    }

    return newState;
  }
  return state;
}

export interface KommunalEventContext {
  kommunalEvents: GameEvent[];
}

/** Prüft Kommunal-Initiative Events (SMA-275): Trigger bei politikfeldDruck + Milieu-Zustimmung */
export function checkKommunalEvents(
  state: GameState,
  ctx: KommunalEventContext,
  complexity: number,
): GameState {
  if (state.activeEvent) return state;

  const fired = state.firedKommunalEvents ?? [];
  const { kommunalEvents } = ctx;
  if (!kommunalEvents.length) return state;

  const milieuZustimmung = state.milieuZustimmung ?? {};
  const politikfeldDruck = state.politikfeldDruck ?? {};

  for (const ev of kommunalEvents) {
    if (fired.includes(ev.id)) continue;
    const evMinC = (ev as GameEvent & { min_complexity?: number }).min_complexity;
    if (evMinC != null && evMinC > complexity) continue;

    const pfId = ev.politikfeldId;
    let druckMin = ev.triggerDruckMin ?? 0;
    if (state.staedtebuendnisBisMonat != null && state.month <= state.staedtebuendnisBisMonat) {
      druckMin = Math.max(0, druckMin - 10);
    }
    const milieuKey = ev.triggerMilieuKey;
    const milieuOp = ev.triggerMilieuOp;
    const milieuVal = ev.triggerMilieuVal ?? 0;

    const druck = pfId ? (politikfeldDruck[pfId] ?? 0) : 0;
    if (druck <= druckMin) continue;

    const milieuZust = milieuKey ? (milieuZustimmung[milieuKey] ?? 50) : 50;
    const milieuOk = milieuOp === '>'
      ? milieuZust > milieuVal
      : milieuOp === '<'
        ? milieuZust < milieuVal
        : true;
    if (!milieuOk) continue;

    // Gesetz-Referenz: passendes Gesetz für Pilot (bei koordinieren)
    const gesetzRef = ev.gesetzRef ?? [];
    const passendesGesetz = state.gesetze.find(
      g => gesetzRef.includes(g.id) && (g.status === 'entwurf' || g.status === 'aktiv' || g.status === 'eingebracht') &&
           g.kommunal_pilot_moeglich !== false,
    );
    if (!passendesGesetz && gesetzRef.length > 0) continue;

    return {
      ...state,
      firedKommunalEvents: [...fired, ev.id],
      activeEvent: passendesGesetz ? { ...ev, lawId: passendesGesetz.id } : ev,
      ...withPause(state, getAutoPauseLevel(ev)),
    };
  }

  return state;
}

export interface ResolveEventOptions {
  complexity?: number;
  /** Content für resolveMinisterAgenda (charEvents) */
  content?: { charEvents?: Record<string, import('../../types').GameEvent> };
  /** SMA-390: volles Bundle für Medienakteur-Verteilung bei medienklima_delta */
  contentBundle?: ContentBundle;
}

/** Prüft ob der Spieler genug PK hat */
function canAfford(state: GameState, choice: EventChoice): boolean {
  return state.pk >= (choice.cost || 0);
}

/** Zieht PK-Kosten ab */
function deductPk(state: GameState, choice: EventChoice): GameState {
  return { ...state, pk: state.pk - (choice.cost || 0) };
}

/** Wendet KPI-Effekte aus choice.effect an (Rundung erfolgt zentral am Tick-Ende) */
function applyKpiEffects(state: GameState, choice: EventChoice): GameState {
  if (!choice.effect) return state;
  const kpi = { ...state.kpi };
  for (const [k, v] of Object.entries(choice.effect)) {
    const key = k as keyof typeof kpi;
    if (key in kpi) {
      kpi[key] = Math.max(0, kpi[key] + v);
      if (key === 'zf') kpi.zf = Math.min(100, kpi.zf);
    }
  }
  return { ...state, kpi };
}

/** Wendet Koalitionspartner-Beziehungsänderung an */
function applyKoalitionspartnerDelta(state: GameState, choice: EventChoice): GameState {
  if (choice.koalitionspartnerBeziehung == null || !state.koalitionspartner) return state;
  return {
    ...state,
    koalitionspartner: {
      ...state.koalitionspartner,
      beziehung: clamp(state.koalitionspartner.beziehung + choice.koalitionspartnerBeziehung, 0, 100),
    },
    koalitionsbruchSeitMonat: undefined,
  };
}

/** Wendet Bundesrat-Bonus auf alle Fraktionen an */
function applyBundesratBonusAll(state: GameState, choice: EventChoice): GameState {
  if (choice.bundesratBonusAll == null || !state.bundesratFraktionen) return state;
  return {
    ...state,
    bundesratFraktionen: state.bundesratFraktionen.map(f =>
      ({ ...f, beziehung: clamp(f.beziehung + choice.bundesratBonusAll!, 0, 100) }),
    ),
  };
}

/** Schreibt Log + Ticker und setzt activeEvent auf null */
function finalizeEvent(state: GameState, event: GameEvent, choice: EventChoice, logMsg?: string): GameState {
  const logType = choice.type === 'danger' ? 'r' : 'g';
  const ns = getEventNamespace(event);
  const choiceIdx = event.choices.indexOf(choice);

  let msg = logMsg;
  if (!msg) {
    const logKey = `game:${ns}.${event.id}.choices.${choiceIdx}.log`;
    msg = i18n.exists(logKey) ? i18n.t(logKey) : (choice.log || logKey);
  }

  const s = addLog(state, msg, logType);
  const tickerKey = `game:${ns}.${event.id}.ticker`;
  s.ticker = i18n.exists(tickerKey) ? i18n.t(tickerKey) : event.ticker;
  s.activeEvent = null;
  return s;
}

const KOMMUNAL_INITIATIVE_IDS = new Set([
  'kommunal_klima_initiative',
  'kommunal_sozial_initiative',
  'kommunal_sicherheit_initiative',
  'kommunal_agrar_initiative',
]);
const STEUER_IDS = new Set(['steuereinnahmen_einbruch', 'haushaltsstreit_opposition', 'steuerstreit_koalition']);
const KOMMUNAL_LAENDER_IDS = new Set(['kommunal_haushaltskrise', 'kommunal_buergerprotest', 'laender_koalitionskrise']);
const EXTREMISMUS_IDS = new Set(['koalitionspartner_extremismus_warnung', 'verfassungsgericht_klage']);
const BUNDESRAT_LAND_EVENT_IDS = new Set([
  'bayern_umwelt_konflikt',
  'nrw_strukturwandel',
  'ostlaender_abhaengung',
]);

/** Wendet die gewählte Option an und hält die Entscheidung im Protokoll fest (#560). */
export function resolveEvent(
  state: GameState,
  event: GameEvent,
  choice: EventChoice,
  options?: ResolveEventOptions,
): GameState {
  const next = wendeEventOptionAn(state, event, choice, options);
  // Unveränderter State heißt: Option abgelehnt (z. B. zu wenig PK)
  return next === state ? state : protokolliereEntscheidung(next, event, choice, state.month);
}

function wendeEventOptionAn(
  state: GameState,
  event: GameEvent,
  choice: EventChoice,
  options?: ResolveEventOptions,
): GameState {
  const complexity = options?.complexity ?? 4;
  const medienContent = options?.contentBundle;

  // Ministerial-Initiative: eigene Auflösung
  if (choice.ministerialAction && state.aktiveMinisterialInitiative && event.id.startsWith('mi_')) {
    if (choice.ministerialAction === 'unterstuetzen' && medienContent) {
      const mitAuswahl = gegenfinanzierungFuerInitiative(state, medienContent, complexity);
      if (mitAuswahl) return mitAuswahl;
    }
    return resolveMinisterialInitiative(state, choice.ministerialAction);
  }

  // SMA-330: Minister-Agenda: eigene Auflösung
  if (choice.agendaAction && state.aktiveMinisterAgenda && event.id.startsWith(AGENDA_EVENT_PREFIX)) {
    return resolveMinisterAgenda(state, choice.agendaAction, options?.content ?? {}, {
      contentBundle: options?.contentBundle,
      complexity,
    });
  }

  // Wahlkampf-Beginn, Koalitionspartner-Alleingang, 100-Tage-Bilanz,
  // Sommerloch, Halbzeitbilanz: einfaches Bestätigen — Effekte (falls
  // vorhanden) sind bereits in der jeweiligen Check-Funktion angewendet worden.
  if (
    event.id === 'wahlkampf_beginn'
    || event.id === 'koalitionspartner_alleingang'
    || event.id === 'hundert_tage_bilanz'
    || event.id === 'halbzeitbilanz'
    || event.id.startsWith('sommerloch_')
  ) {
    return { ...state, activeEvent: null };
  }

  // Art. 67 GG: Konstruktives Misstrauensvotum
  if (event.id === 'konstruktives_misstrauensvotum') {
    if (!canAfford(state, choice)) return state;
    let s = deductPk(state, choice);
    s = resolveMisstrauensvotum(s, choice.key ?? 'ruecktritt');
    if (s.gameOver) {
      return finalizeEvent(s, event, choice, choice.log);
    }
    s = applyKpiEffects(s, choice);
    s = applyKoalitionspartnerDelta(s, choice);
    if (choice.charMood) {
      s = applyMoodChange(s, choice.charMood, choice.loyalty);
    }
    return finalizeEvent(s, event, choice, choice.log);
  }

  // Kommunal-Initiative: als_vorbild (SMA-274)
  if (KOMMUNAL_INITIATIVE_IDS.has(event.id) && choice.key === 'als_vorbild' && event.lawId) {
    if (!canAfford(state, choice)) return state;
    const s = applyVorbildBonus(deductPk(state, choice), event.lawId);
    return finalizeEvent(s, event, choice);
  }

  // Kommunal-Initiative: koordinieren (SMA-274)
  if (KOMMUNAL_INITIATIVE_IDS.has(event.id) && choice.key === 'koordinieren' && event.lawId) {
    if (!canAfford(state, choice)) return state;
    const stadttyp = (event as GameEvent & { stadttyp?: 'progressiv' | 'konservativ' | 'industrie' }).stadttyp ?? 'progressiv';
    const s = startKommunalPilot(state, event.lawId, stadttyp, undefined, complexity);
    return finalizeEvent(s, event, choice);
  }

  // SMA-394: dynamische Events (DB event_type dynamic)
  if (event.id.startsWith('dyn_')) {
    return resolveDynamicEvent(state, event, choice, {
      complexity,
      contentBundle: medienContent,
    });
  }

  // Medien-Events (SMA-277)
  if (event.id.startsWith('medien_')) {
    if (!canAfford(state, choice)) return state;
    let s = applyMedienChoiceDelta(deductPk(state, choice), choice, complexity, medienContent);
    if (choice.charMood) s = applyMoodChange(s, choice.charMood, choice.loyalty);
    return finalizeEvent(s, event, choice, choice.log);
  }

  // TV-Duell (SMA-278)
  if (event.id === 'tv_duell') {
    const vorbereitet = choice.key === 'vorbereiten';
    if (vorbereitet && !canAfford(state, choice)) return state;
    let s = vorbereitet ? deductPk(state, choice) : state;
    s = resolveTVDuell(s, vorbereitet);
    return finalizeEvent(s, event, choice, choice.log);
  }

  // Wahlkampf-Themenwahl (SMA-278)
  if (event.id === 'wahlkampf_thema_wahl') {
    if (!canAfford(state, choice)) return state;
    const s = applyWahlkampfThema(deductPk(state, choice), choice.key ?? '');
    return finalizeEvent(s, event, choice, choice.log);
  }

  // Wahlkampf-Zwischenbilanz (Monat 45)
  if (event.id === 'wahlkampf_zwischenbilanz') {
    if (!canAfford(state, choice)) return state;
    const s = applyWahlkampfZwischenbilanz(deductPk(state, choice), choice.key ?? '');
    return finalizeEvent(s, event, choice, choice.log);
  }

  // Steuer-Events (SMA-309)
  if (STEUER_IDS.has(event.id)) {
    if (!canAfford(state, choice)) return state;
    let s = applyMedienChoiceDelta(deductPk(state, choice), choice, complexity, medienContent);
    s = applyKoalitionspartnerDelta(s, choice);
    if (event.id === 'steuereinnahmen_einbruch' && s.haushalt && choice.effect?.hh != null) {
      const hhDelta = choice.effect.hh;
      if (choice.key === 'sparen' && hhDelta > 0) {
        s = { ...s, haushalt: { ...s.haushalt,
          laufendeAusgaben: Math.max(0, s.haushalt.laufendeAusgaben - hhDelta),
          saldo: s.haushalt.einnahmen - s.haushalt.pflichtausgaben - Math.max(0, s.haushalt.laufendeAusgaben - hhDelta),
        }};
      } else if (choice.key === 'steuer' && hhDelta > 0) {
        s = { ...s, haushalt: { ...s.haushalt,
          einnahmen: s.haushalt.einnahmen + hhDelta,
          saldo: s.haushalt.einnahmen + hhDelta - s.haushalt.pflichtausgaben - s.haushalt.laufendeAusgaben,
        }};
      }
    }
    return finalizeEvent(s, event, choice, choice.log);
  }

  // Kommunal/Länder conditional Events (SMA-298)
  if (KOMMUNAL_LAENDER_IDS.has(event.id)) {
    if (!canAfford(state, choice)) return state;
    let s = applyKpiEffects(applyMedienChoiceDelta(deductPk(state, choice), choice, complexity, medienContent), choice);
    s = applyBundesratBonusAll(s, choice);
    return finalizeEvent(s, event, choice, choice.log);
  }

  // Extremismus-Events (SMA-280)
  if (EXTREMISMUS_IDS.has(event.id)) {
    if (!canAfford(state, choice)) return state;
    let s = applyMedienChoiceDelta(deductPk(state, choice), choice, complexity, medienContent);
    s = applyKoalitionspartnerDelta(s, choice);
    if (event.id === 'verfassungsgericht_klage' && choice.verfahrenDauerMonate != null) {
      s = choice.verfahrenDauerMonate === 0
        ? { ...s, verfassungsgerichtPausiert: true, verfassungsgerichtVerfahrenBisMonat: undefined }
        : { ...s, verfassungsgerichtVerfahrenBisMonat: s.month + choice.verfahrenDauerMonate, verfassungsgerichtPausiert: false };
    }
    return finalizeEvent(s, event, choice, choice.log);
  }

  // SMA-395: Länderspezifische Bundesrat-Events
  if (BUNDESRAT_LAND_EVENT_IDS.has(event.id)) {
    if (!canAfford(state, choice)) return state;
    let s = applyKpiEffects(deductPk(state, choice), choice);
    if (choice.charMood) s = applyMoodChange(s, choice.charMood, choice.loyalty);
    const brJson = choice.brRelationJson;
    if (brJson && Object.keys(brJson).length && s.bundesratFraktionen) {
      s = {
        ...s,
        bundesratFraktionen: s.bundesratFraktionen.map(f => {
          const d = brJson[f.id];
          if (d == null) return f;
          return { ...f, beziehung: clamp(f.beziehung + d, 0, 100) };
        }),
      };
    }
    s = applyBundesratBonusAll(s, choice);
    s = applyKoalitionspartnerDelta(s, choice);
    if (choice.medienklima_delta != null && choice.medienklima_delta !== 0) {
      s = applyMedienChoiceDelta(s, choice, complexity, medienContent);
    }
    if (choice.milieuDelta && Object.keys(choice.milieuDelta).length) {
      s = applyMilieuDelta(s, choice.milieuDelta);
    }
    if (event.id === 'bayern_umwelt_konflikt' && choice.key === 'kompromiss' && event.lawId) {
      const lawId = event.lawId;
      const gesetze = s.gesetze.map(g => {
        if (g.id !== lawId) return g;
        const eff = { ...g.effekte };
        for (const k of ['hh', 'zf', 'gi', 'al'] as const) {
          if (eff[k] != null) eff[k] = +(eff[k]! * 0.85).toFixed(2);
        }
        return { ...g, effekte: eff };
      });
      s = { ...s, gesetze };
    }
    return finalizeEvent(s, event, choice);
  }

  // #458: Bundespräsident verweigert Ausfertigung (Art. 82 GG) — Reaktion anwenden
  if (event.id.startsWith(AUSFERTIGUNG_EVENT_PREFIX) && event.lawId) {
    if (!canAfford(state, choice)) return state;
    const reaktion: AusfertigungsReaktion =
      choice.key === 'nachbessern' || choice.key === 'druck' ? choice.key : 'organstreit';
    let s = applyMedienChoiceDelta(deductPk(state, choice), choice, complexity, medienContent);
    // Erst schließen: Lenkt der Bundespräsident unter Druck ein, kann direkt eine Normenkontrolle folgen.
    s = finalizeEvent(s, event, choice, choice.log);
    return wendeAusfertigungsReaktionAn(s, event.lawId, reaktion, complexity, medienContent);
  }

  // Normenkontrolle: Spieler-Reaktion auf BVerfG-Klage speichern
  if (event.id.startsWith('normenkontrolle_') && event.lawId) {
    if (!canAfford(state, choice)) return state;
    const reaktionMap: Record<string, 'nachbesserung' | 'akzeptieren' | 'kritisieren'> = {
      svr_reform: 'nachbesserung', // fallback
      normenkontrolle_nachbesserung: 'nachbesserung',
      normenkontrolle_akzeptieren: 'akzeptieren',
      normenkontrolle_kritisieren: 'kritisieren',
    };
    const reaktion = reaktionMap[choice.key ?? ''] ?? 'akzeptieren';
    let s = applyMedienChoiceDelta(deductPk(state, choice), choice, complexity, medienContent);
    s = setNormenkontrollReaktion(s, event.lawId, reaktion);
    return finalizeEvent(s, event, choice, choice.log);
  }

  // Standard-Event: vollständige Effekt-Kette
  if (!canAfford(state, choice)) return state;

  let s = applyKpiEffects(deductPk(state, choice), choice);

  if (choice.charMood) {
    s = applyMoodChange(s, choice.charMood, choice.loyalty);
  }

  const brJson = choice.brRelationJson;
  if (brJson && Object.keys(brJson).length && s.bundesratFraktionen) {
    s = {
      ...s,
      bundesratFraktionen: s.bundesratFraktionen.map(f => {
        const delta = brJson[f.id];
        if (delta == null) return f;
        return { ...f, beziehung: clamp(f.beziehung + delta, 0, 100) };
      }),
    };
  }
  if (choice.brRelation && s.bundesratFraktionen) {
    s = {
      ...s,
      bundesratFraktionen: s.bundesratFraktionen.map(f => {
        const delta = choice.brRelation![f.id];
        if (delta == null) return f;
        return { ...f, beziehung: clamp(f.beziehung + delta, 0, 100) };
      }),
    };
  }
  s = applyBundesratBonusAll(s, choice);

  if (choice.brRelationInitiator != null && event.fraktionId && s.bundesratFraktionen) {
    s = {
      ...s,
      bundesratFraktionen: s.bundesratFraktionen.map(f =>
        f.id === event.fraktionId
          ? { ...f, beziehung: clamp(f.beziehung + choice.brRelationInitiator!, 0, 100) }
          : f,
      ),
    };
  }

  // Bundesrat-spezifische Effekte
  if (event.id === 'landtagswahl' && event.fraktionId && event.landId && event.landtagswahlToFraktion) {
    s = applyLandtagswahlEffect(s, event);
  }
  if (event.id === 'sprecher_wechsel' && event.fraktionId && event.sprecherErsatz) {
    s = applySprecherWechselEffect(s, event);
  }
  if (event.id === 'kohl_eskaliert') {
    s = applyKohlReaktion(s, event, choice);
  }

  s = applyKoalitionspartnerDelta(s, choice);

  if (choice.medienklima_delta != null && choice.medienklima_delta !== 0) {
    s = applyMedienChoiceDelta(s, choice, complexity, medienContent);
  }
  if (choice.milieuDelta && Object.keys(choice.milieuDelta).length) {
    s = applyMilieuDelta(s, choice.milieuDelta);
  }

  // Gesetze freischalten + Follow-up Events planen
  s = applyUnlocksAndFollowups(s, choice, options);

  return finalizeEvent(s, event, choice);
}

/** Schaltet Gesetze frei und plant Follow-up Events */
function applyUnlocksAndFollowups(
  state: GameState,
  choice: EventChoice,
  options?: ResolveEventOptions,
): GameState {
  let s = state;

  // Gesetze freischalten: gesperrte Gesetze (locked_until_event) sind beim Spielstart
  // nicht in state.gesetze — erst hier kommen sie aus dem Content dazu.
  if (choice.unlocks_laws?.length) {
    const unlockedLaws = [...(s.unlockedLaws ?? [])];
    const neueGesetze: Law[] = [];
    for (const lawId of choice.unlocks_laws) {
      if (!unlockedLaws.includes(lawId)) {
        unlockedLaws.push(lawId);
      }
      if (s.gesetze.some(g => g.id === lawId)) continue;
      const law = options?.contentBundle?.laws.find(g => g.id === lawId);
      if (!law) continue;
      neueGesetze.push(instanziiereGesetz(law, s.gesetzBTStimmen?.[lawId] ?? law.ja));
    }
    s = { ...s, unlockedLaws };
    if (neueGesetze.length) {
      s = { ...s, gesetze: [...s.gesetze, ...neueGesetze] };
      for (const law of neueGesetze) {
        s = addLog(s, `Neue Gesetzesinitiative möglich: ${law.titel}`, 'g');
      }
    }
  }

  // EU-Ereignisse: Auswirkung auf das EU-Klima im betroffenen Politikfeld
  if (choice.euKlima && s.eu) {
    const { feldId, delta } = choice.euKlima;
    const klima = { ...s.eu.klima, [feldId]: Math.max(0, Math.min(100, (s.eu.klima[feldId] ?? 50) + delta)) };
    s = { ...s, eu: { ...s.eu, klima } };
  }
  if (choice.kofinanzierung) {
    s = addLog(s, `EU-Kofinanzierung: ${(choice.kofinanzierung * 100).toFixed(0)}%`, 'g');
  }

  // Follow-up Events planen (Feature followup_events, ab Stufe 2)
  const complexity = options?.complexity ?? 4;
  if (choice.followup_event_id && featureActive(complexity, 'followup_events')) {
    const delay = choice.followup_delay ?? 2;
    const pendingFollowups = [...(s.pendingFollowups ?? [])];
    pendingFollowups.push({
      eventId: choice.followup_event_id,
      triggerMonth: s.month + delay,
    });
    s = { ...s, pendingFollowups };
  }

  return s;
}

/** Prüft ob ein geplanter Follow-up Event fällig ist */
export function checkFollowupEvents(state: GameState, allEvents: GameEvent[]): GameState {
  if (state.activeEvent) return state;
  const pending = state.pendingFollowups ?? [];
  if (!pending.length) return state;

  const dueIdx = pending.findIndex(p => state.month >= p.triggerMonth);
  if (dueIdx === -1) return state;

  const due = pending[dueIdx];
  const ev = allEvents.find(e => e.id === due.eventId);
  if (!ev) {
    // Event nicht gefunden — entfernen und weiter
    return { ...state, pendingFollowups: pending.filter((_, i) => i !== dueIdx) };
  }

  return {
    ...state,
    pendingFollowups: pending.filter((_, i) => i !== dueIdx),
    activeEvent: ev,
    ...withPause(state, getAutoPauseLevel(ev)),
  };
}

