import { create } from 'zustand';
import { logger } from '../utils/logger';
import i18n from '../i18n';
import { apiFetch } from '../services/api';
import type {
  AgendaZielApi,
  CharApi,
  ContentVersionApi,
  GesetzApi,
  EventApi,
  EuEventApi,
  BundesratFraktionApi,
  BundeslandApi,
  MilieuApi,
  PolitikfeldApi,
  VerbandApi,
  MedienAkteurApi,
  KoalitionsZielApi,
} from '../types/content';
import type {
  ContentBundle,
  Character,
  Law,
  GameEvent,
  EventChoice,
  BundesratFraktion,
  BundesratLand,
  BundeslandContent,
  Milieu,
  Politikfeld,
  GesetzRelation,
  AgendaZielContent,
  KoalitionsZielContent,
  UrteilPerspektive,
} from '../core/types';
import { URTEIL_HALTUNGEN, URTEIL_STIMMEN } from '../core/types';
import { DEFAULT_VERBAENDE, DEFAULT_MINISTERIAL_INITIATIVEN } from '../data/defaults/scenarios';
import { DEFAULT_BUNDESRAT, DEFAULT_SCENARIO, DEFAULT_CONTENT } from '../data/defaults/scenarios';
import {
  FALLBACK_CHARS,
  FALLBACK_LAWS,
  FALLBACK_EVENTS,
  FALLBACK_BUNDESRAT_FRAKTIONEN,
} from '../data/defaults/fallbackContent';
import {
  BUNDESRAT_EVENTS,
  SPRECHER_ERSATZ,
  LANDTAGSWAHL_TRANSITIONS,
} from '../data/defaults/bundesratEvents';
import {
  GRUENE,
  KOALITIONSBRUCH_EVENT,
  KOALITIONSKRISE_ULTIMATUM_EVENT,
} from '../data/defaults/koalitionspartner';
import {
  WAHLKAMPF_BEGINN_EVENT,
  TV_DUELL_EVENT,
  KOALITIONSPARTNER_ALLEINGANG_EVENT,
  WAHLKAMPF_THEMA_WAHL_EVENT,
  WAHLKAMPF_VERSPRECHEN_EVENT,
  WAHLKAMPF_ZWISCHENBILANZ_EVENT,
} from '../data/defaults/wahlkampfEvents';
import { HUNDERT_TAGE_BILANZ_EVENT, SOMMERLOCH_EVENTS, HALBZEITBILANZ_EVENT } from '../data/defaults/dramaturgieEvents';
import { getMedienEventsForLocale } from '../data/defaults/medienEvents';
import { DEFAULT_MEDIEN_AKTEURE, type MedienAkteurContent, type MedienAkteurTyp } from '../data/defaults/medienAkteure';

/** Leichtgewichtige Laufzeit-Guard für API-Rohdaten.
 *  Warnt bei unerwarteter Struktur und gibt einen sicheren Fallback zurück. */
function guardString(val: unknown, path: string, fallback = ''): string {
  if (typeof val === 'string') return val;
  logger.warn(`ContentGuard: ${path} ist kein String (${typeof val}), Fallback: "${fallback}"`);
  return fallback;
}

function guardNumber(val: unknown, path: string, fallback = 0): number {
  if (typeof val === 'number' && isFinite(val)) return val;
  const n = Number(val);
  if (!isNaN(n) && isFinite(n)) return n;
  logger.warn(`ContentGuard: ${path} ist keine gültige Zahl (${String(val)}), Fallback: ${fallback}`);
  return fallback;
}

function guardArray<T>(val: unknown, path: string): T[] {
  if (Array.isArray(val)) return val as T[];
  logger.warn(`ContentGuard: ${path} ist kein Array (${typeof val}), Fallback: []`);
  return [];
}

function guardObject<T extends object>(val: unknown, path: string, fallback: T): T {
  if (val !== null && typeof val === 'object' && !Array.isArray(val)) return val as T;
  logger.warn(`ContentGuard: ${path} ist kein Objekt (${typeof val}), Fallback: {}`);
  return fallback;
}

const EVENT_TYPE_ICON_KEYS: Record<string, string> = {
  danger: 'danger',
  warn: 'warn',
  good: 'good',
  info: 'info',
  random: 'random',
  char_ultimatum: 'char_ultimatum',
  bundesrat: 'bundesrat',
  kommunal_initiative: 'kommunal_initiative',
  vorstufe_erfolg: 'vorstufe_erfolg',
  dynamic: 'random',
};

/** Event-Kategorien mit eigener Auslöse-Logik — nie Teil des Zufalls-Pools. */
const NICHT_ZUFALLS_KATEGORIEN = new Set([
  'bundesrat',
  'char_ultimatum',
  'conditional',
  'dynamic',
  'kommunal_initiative',
  'vorstufe_erfolg',
]);

const EVENT_TYPE_MAP: Record<string, 'danger' | 'warn' | 'good' | 'info'> = {
  danger: 'danger',
  warn: 'warn',
  good: 'good',
  info: 'info',
  random: 'info',
  char_ultimatum: 'danger',
  bundesrat: 'warn',
  kommunal_initiative: 'warn',
  vorstufe_erfolg: 'good',
  dynamic: 'warn',
};

function transformChar(api: CharApi): Character {
  const char: Character = {
    id: api.id,
    name: api.name,
    role: api.role,
    initials: api.initials,
    color: api.color,
    mood: api.mood_start,
    loyalty: api.loyalty_start,
    bio: api.bio,
    interests: api.interests ?? [],
    tag: api.keyword ?? undefined,
    min_complexity: api.min_complexity ?? 1,
    ideologie: api.ideologie,
    bonus: {
      trigger: api.bonus_trigger ?? 'mood>=3',
      desc: api.bonus_desc ?? '',
      applies: api.bonus_applies ?? '',
    },
    ultimatum: {
      moodThresh: api.ultimatum_mood_thresh ?? -1,
      event: api.ultimatum_event_id ?? '',
    },
  };
  if (api.eingangszitat) char.eingangszitat = api.eingangszitat;
  if (api.partei_kuerzel) char.partei_kuerzel = api.partei_kuerzel;
  if (api.partei_farbe) char.partei_farbe = api.partei_farbe;
  if (api.pool_partei) char.pool_partei = api.pool_partei;
  if (api.ressort) char.ressort = api.ressort;
  if (api.ressort_partner) char.ressort_partner = api.ressort_partner;
  if (api.agenda) char.agenda = api.agenda;
  if (api.ist_kanzler) char.ist_kanzler = api.ist_kanzler;
  if (api.ist_partner_minister) char.ist_partner_minister = api.ist_partner_minister;
  if (api.agenda_stufe_aktuell != null) char.agenda_stufe_aktuell = api.agenda_stufe_aktuell;
  if (api.agenda_ablehnungen != null) char.agenda_ablehnungen = api.agenda_ablehnungen;
  if (api.relationships) char.relationships = api.relationships as Character['relationships'];
  return char;
}

function transformGesetz(api: GesetzApi): Law {
  const id = guardString(api.id, 'Gesetz.id', '_unknown_');
  const tags = guardArray<'bund' | 'eu' | 'land' | 'kommune'>(api.tags, `Gesetz[${id}].tags`);
  const btJa = guardNumber(api.bt_stimmen_ja, `Gesetz[${id}].bt_stimmen_ja`, 50);
  const law: Law = {
    id,
    titel: guardString(api.titel, `Gesetz[${id}].titel`, id),
    kurz: guardString(api.kurz, `Gesetz[${id}].kurz`, ''),
    desc: guardString(api.desc, `Gesetz[${id}].desc`, ''),
    tags,
    status: 'entwurf',
    ja: btJa,
    nein: 100 - btJa,
    effekte: api.effekte,
    lag: api.effekt_lag,
    expanded: false,
    route: null,
    rprog: 0,
    rdur: 0,
    blockiert: null,
    ideologie: api.ideologie,
    ideologie_wert: api.ideologie_wert ?? null,
    politikfeldId: api.politikfeld_id ?? null,
    politikfeldSekundaer: api.politikfeld_sekundaer ?? [],
    kosten_einmalig: api.kosten_einmalig,
    kosten_laufend: api.kosten_laufend,
    einnahmeeffekt: api.einnahmeeffekt,
    pflichtausgaben_delta: api.pflichtausgaben_delta,
    investiv: (api as { investiv?: boolean }).investiv,
    kommunal_pilot_moeglich: api.kommunal_pilot_moeglich ?? true,
    laender_pilot_moeglich: api.laender_pilot_moeglich ?? true,
    eu_initiative_moeglich: api.eu_initiative_moeglich ?? true,
    // JSON-Felder werden im OpenAPI-Schema als lose dict[str, Any] generiert → präzise casten.
    framing_optionen: (api.framing_optionen ?? []) as unknown as Law['framing_optionen'],
    lobby_mood_effekte: api.lobby_mood_effekte ?? {},
    lobby_pk_kosten: api.lobby_pk_kosten ?? 12,
    lobby_gain_range: (api.lobby_gain_range as { min: number; max: number }) ?? { min: 2, max: 6 },
    route_overrides: (api.route_overrides ?? {}) as Record<string, { cost?: number; dur?: number }>,
    min_complexity: api.min_complexity ?? 1,
    steuer_id: api.steuer_id ?? null,
    steuer_delta: api.steuer_delta ?? null,
    konjunktur_effekt: api.konjunktur_effekt ?? 0,
    konjunktur_lag: api.konjunktur_lag ?? 0,
    sektor_effekte: (api.sektor_effekte ?? []) as unknown as Law['sektor_effekte'],
    // Art. 77 GG: Einspruchsgesetz vs. Zustimmungsgesetz. Nur explizite Content-Werte übernehmen —
    // den Default (land-Tag, Länder-Steuern, Grundgesetzänderung) leitet die Engine ab
    // (`istZustimmungsgesetz` in core/systems/institutions/gesetzgebungsverfahren.ts).
    zustimmungspflichtig: api.zustimmungspflichtig ?? undefined,
  };
  if (api.locked_until_event) {
    law.locked_until_event = api.locked_until_event;
  }
  if (api.langzeit_score != null) {
    law.langzeit_score = guardNumber(api.langzeit_score, `Gesetz[${id}].langzeit_score`, 0);
  }
  const lzPos = (api as { langzeitwirkung_positiv?: string[] }).langzeitwirkung_positiv;
  if (lzPos && lzPos.length) law.langzeitwirkung_positiv = lzPos;
  const lzNeg = (api as { langzeitwirkung_negativ?: string[] }).langzeitwirkung_negativ;
  if (lzNeg && lzNeg.length) law.langzeitwirkung_negativ = lzNeg;
  const perspektiven = transformPerspektiven(api.urteil_perspektiven, id);
  if (perspektiven.length > 0) law.urteil_perspektiven = perspektiven;
  return law;
}

/** Mehrperspektiven-Urteil: nur gültige Stimmen/Haltungen mit Text übernehmen (nur Anzeige). */
export function transformPerspektiven(raw: unknown, gesetzId: string): UrteilPerspektive[] {
  if (!Array.isArray(raw)) return [];
  const out: UrteilPerspektive[] = [];
  for (const p of raw) {
    const e = p as Partial<UrteilPerspektive> | null;
    if (
      e &&
      (URTEIL_STIMMEN as readonly string[]).includes(e.stimme as string) &&
      (URTEIL_HALTUNGEN as readonly string[]).includes(e.haltung as string) &&
      typeof e.text === 'string' &&
      e.text.trim() !== ''
    ) {
      out.push({ stimme: e.stimme!, haltung: e.haltung!, text: e.text.trim() });
    } else {
      logger.warn(`Gesetz[${gesetzId}].urteil_perspektiven: ungültiger Eintrag verworfen`);
    }
  }
  return out;
}

function transformAgendaZiel(api: AgendaZielApi): AgendaZielContent {
  const id = guardString(api.id, 'AgendaZiel.id', '_ag_');
  return {
    id,
    kategorie: guardString(api.kategorie, `AgendaZiel[${id}].kategorie`, ''),
    schwierigkeit: guardNumber(api.schwierigkeit, `AgendaZiel[${id}].schwierigkeit`, 1),
    partei_filter: Array.isArray(api.partei_filter) ? api.partei_filter : null,
    min_complexity: guardNumber(api.min_complexity, `AgendaZiel[${id}].min_complexity`, 1),
    bedingung_typ: guardString(api.bedingung_typ, `AgendaZiel[${id}].bedingung_typ`, ''),
    bedingung_param: guardObject(api.bedingung_param, `AgendaZiel[${id}].bedingung_param`, {}),
    titel: guardString(api.titel, `AgendaZiel[${id}].titel`, id),
    beschreibung: guardString(api.beschreibung, `AgendaZiel[${id}].beschreibung`, ''),
  };
}

function transformKoalitionsZiel(api: KoalitionsZielApi): KoalitionsZielContent {
  const id = guardString(api.id, 'KoalitionsZiel.id', '_kz_');
  return {
    id,
    partner_profil: guardString(api.partner_profil, `KoalitionsZiel[${id}].partner_profil`, ''),
    kategorie: guardString(api.kategorie, `KoalitionsZiel[${id}].kategorie`, ''),
    min_complexity: guardNumber(api.min_complexity, `KoalitionsZiel[${id}].min_complexity`, 1),
    bedingung_typ: guardString(api.bedingung_typ, `KoalitionsZiel[${id}].bedingung_typ`, ''),
    bedingung_param: guardObject(api.bedingung_param, `KoalitionsZiel[${id}].bedingung_param`, {}),
    beziehung_malus: guardNumber(api.beziehung_malus, `KoalitionsZiel[${id}].beziehung_malus`, 0),
    titel: guardString(api.titel, `KoalitionsZiel[${id}].titel`, id),
    beschreibung: guardString(api.beschreibung, `KoalitionsZiel[${id}].beschreibung`, ''),
  };
}

function transformEventChoice(api: {
  key: string;
  type: string;
  cost_pk: number;
  effekte: { al?: number; hh?: number; gi?: number; zf?: number };
  char_mood: Record<string, number>;
  label: string;
  desc: string;
  log_msg: string;
  loyalty?: Record<string, number>;
  koalitionspartner_beziehung_delta?: number;
  medienklima_delta?: number;
  verfahren_dauer_monate?: number;
  bundesrat_bonus?: number;
  milieu_delta?: Record<string, number>;
  schuldenbremse_spielraum_delta?: number;
  steuerpolitik_modifikator_delta?: number;
  konjunktur_index_delta?: number;
  br_relation_json?: Record<string, number>;
  verband_delta?: Record<string, number>;
  sektor_delta?: Record<string, number>;
  haushalt_saldo_delta_mrd?: number;
  followup_event_id?: string;
  followup_delay?: number;
  unlocks_laws?: string[];
}): EventChoice {
  const choiceKey = guardString(api.key, 'EventChoice.key', '_choice_');
  const type = (['primary', 'danger', 'safe'].includes(api.type)
    ? api.type
    : 'safe') as 'primary' | 'danger' | 'safe';
  const choice: EventChoice = {
    label: guardString(api.label, `EventChoice[${choiceKey}].label`, choiceKey),
    desc: guardString(api.desc, `EventChoice[${choiceKey}].desc`, ''),
    cost: guardNumber(api.cost_pk, `EventChoice[${choiceKey}].cost_pk`, 0),
    type,
    effect: guardObject(api.effekte, `EventChoice[${choiceKey}].effekte`, {}),
    charMood: guardObject(api.char_mood, `EventChoice[${choiceKey}].char_mood`, {}),
    loyalty: api.loyalty,
    log: guardString(api.log_msg, `EventChoice[${choiceKey}].log_msg`, ''),
    key: choiceKey,
  };
  if (api.koalitionspartner_beziehung_delta != null) {
    choice.koalitionspartnerBeziehung = api.koalitionspartner_beziehung_delta;
  }
  if (api.medienklima_delta != null) {
    choice.medienklima_delta = api.medienklima_delta;
  }
  if (api.verfahren_dauer_monate != null) {
    choice.verfahrenDauerMonate = api.verfahren_dauer_monate;
  }
  if (api.bundesrat_bonus != null) {
    choice.bundesratBonusAll = api.bundesrat_bonus;
  }
  if (api.milieu_delta && Object.keys(api.milieu_delta).length) {
    choice.milieuDelta = api.milieu_delta;
  }
  if (api.schuldenbremse_spielraum_delta != null) {
    choice.schuldenbremseSpielraumDelta = api.schuldenbremse_spielraum_delta;
  }
  if (api.steuerpolitik_modifikator_delta != null) {
    choice.steuerpolitikModifikatorDelta = api.steuerpolitik_modifikator_delta;
  }
  if (api.konjunktur_index_delta != null) {
    choice.konjunkturIndexDelta = api.konjunktur_index_delta;
  }
  if (api.br_relation_json && Object.keys(api.br_relation_json).length) {
    choice.brRelationJson = api.br_relation_json;
  }
  if (api.verband_delta && Object.keys(api.verband_delta).length) {
    choice.verbandDelta = api.verband_delta;
  }
  if (api.sektor_delta && Object.keys(api.sektor_delta).length) {
    choice.sektorDelta = api.sektor_delta;
  }
  if (api.haushalt_saldo_delta_mrd != null) {
    choice.haushaltSaldoDeltaMrd = api.haushalt_saldo_delta_mrd;
  }
  if (api.followup_event_id) {
    choice.followup_event_id = api.followup_event_id;
  }
  if (api.followup_delay != null) {
    choice.followup_delay = api.followup_delay;
  }
  if (api.unlocks_laws?.length) {
    choice.unlocks_laws = api.unlocks_laws;
  }
  return choice;
}

function transformEvent(api: EventApi): GameEvent {
  const id = guardString(api.id, 'Event.id', '_unknown_event_');
  const eventType = EVENT_TYPE_MAP[api.event_type] ?? 'info';
  const icon = EVENT_TYPE_ICON_KEYS[api.event_type] ?? 'random';
  const choices = guardArray<Parameters<typeof transformEventChoice>[0]>(api.choices, `Event[${id}].choices`);
  const ev: GameEvent = {
    id,
    type: eventType,
    icon,
    typeLabel: guardString(api.type_label, `Event[${id}].type_label`, ''),
    title: guardString(api.title, `Event[${id}].title`, id),
    quote: api.quote,
    context: api.context,
    ticker: api.ticker,
    choices: choices.map(transformEventChoice),
  };
  if (api.politikfeld_id) ev.politikfeldId = api.politikfeld_id;
  if (api.trigger_druck_min != null) ev.triggerDruckMin = api.trigger_druck_min;
  if (api.trigger_milieu_key) ev.triggerMilieuKey = api.trigger_milieu_key;
  if (api.trigger_milieu_op) ev.triggerMilieuOp = api.trigger_milieu_op;
  if (api.trigger_milieu_val != null) ev.triggerMilieuVal = api.trigger_milieu_val;
  if (api.gesetz_ref?.length) ev.gesetzRef = api.gesetz_ref;
  if (api.min_complexity != null) ev.min_complexity = api.min_complexity;
  if (api.trigger_typ) {
    ev.triggerTyp = api.trigger_typ as import('../core/types').DynamicEventTriggerTyp;
  }
  if (api.trigger_params) {
    ev.triggerParams = api.trigger_params as import('../core/types').DynamicEventTriggerParams;
  }
  if (api.einmalig != null) ev.einmalig = api.einmalig;
  if (api.repeatable) ev.repeatable = api.repeatable;
  if (api.cooldown_months != null) ev.cooldownMonths = api.cooldown_months;
  if (api.arc_id) ev.arcId = api.arc_id;
  if (api.arc_stage != null) ev.arcStage = api.arc_stage;
  return ev;
}

/** Richtlinien-Klage und Gegenposition sind die konfrontativen Optionen. */
const EU_DANGER_KEYS = new Set(['klagen', 'gegenposition']);

/** EU-Ereignis aus der API → Pool-Eintrag inkl. spielbarem GameEvent. */
export function transformEuEvent(api: EuEventApi): import('../core/types').EUEventContent {
  const id = guardString(api.id, 'EuEvent.id', '_unknown_eu_event_');
  const choices = guardArray<EuEventApi['choices'][number]>(api.choices, `EuEvent[${id}].choices`);
  const event: GameEvent = {
    id,
    type: 'info',
    icon: 'eu',
    typeLabel: i18n.t('game:euEreignis.typeLabel'),
    title: guardString(api.title, `EuEvent[${id}].title`, id),
    quote: api.quote,
    context: api.context,
    ticker: api.ticker,
    choices: choices.map((c, index) => {
      const choice: EventChoice = {
        key: c.key,
        label: c.label,
        desc: c.desc,
        cost: c.cost_pk ?? 0,
        type: EU_DANGER_KEYS.has(c.key) ? 'danger' : index === 0 ? 'primary' : 'safe',
        effect: { al: c.effekte?.al ?? 0, hh: c.effekte?.hh ?? 0, gi: c.effekte?.gi ?? 0, zf: c.effekte?.zf ?? 0 },
        log: c.log_msg,
      };
      if (c.eu_klima_delta && api.politikfeld_id) {
        choice.euKlima = { feldId: api.politikfeld_id, delta: c.eu_klima_delta };
      }
      if (c.kofinanzierung) choice.kofinanzierung = c.kofinanzierung;
      return choice;
    }),
  };
  return {
    id,
    politikfeld_id: api.politikfeld_id ?? null,
    trigger_klima_min: api.trigger_klima_min ?? null,
    min_complexity: api.min_complexity ?? 1,
    event_type: api.event_type,
    event,
  };
}

function transformBundesratFraktion(api: BundesratFraktionApi): BundesratFraktion {
  return {
    id: api.id,
    name: api.name,
    sprecher: {
      name: api.sprecher_name,
      partei: api.sprecher_partei,
      land: api.sprecher_land,
      initials: api.sprecher_initials,
      color: api.sprecher_color,
      bio: api.sprecher_bio,
    },
    laender: api.laender ?? [],
    basisBereitschaft: api.basis_bereitschaft,
    beziehung: api.beziehung_start,
    tradeoffPool: (api.tradeoffs ?? []).map((t) => ({
      id: t.key,
      label: t.label,
      desc: t.desc,
      effect: t.effekte,
      charMood: t.char_mood,
    })),
    sonderregel: api.sonderregel ?? undefined,
  };
}

const MILIEU_DEFAULTS: Record<string, { gewicht: number; basisbeteiligung: number; kurz: string }> = {
  postmaterielle: { gewicht: 12, basisbeteiligung: 85, kurz: 'Postmat.' },
  soziale_mitte: { gewicht: 18, basisbeteiligung: 72, kurz: 'Soz. Mitte' },
  prekaere: { gewicht: 14, basisbeteiligung: 55, kurz: 'Prekär' },
  buergerliche_mitte: { gewicht: 22, basisbeteiligung: 78, kurz: 'Bürg. Mitte' },
  leistungstraeger: { gewicht: 16, basisbeteiligung: 68, kurz: 'Leistung' },
  etablierte: { gewicht: 10, basisbeteiligung: 88, kurz: 'Etabliert' },
  traditionelle: { gewicht: 8, basisbeteiligung: 62, kurz: 'Tradition' },
};

function transformMilieu(api: MilieuApi): Milieu {
  const def = MILIEU_DEFAULTS[api.id];
  return {
    id: api.id,
    ideologie: api.ideologie,
    min_complexity: api.min_complexity,
    gewicht: api.gewicht ?? def?.gewicht ?? 14,
    basisbeteiligung: api.basisbeteiligung ?? def?.basisbeteiligung ?? 70,
    kurz: api.kurzcharakter ?? def?.kurz ?? api.id,
    beschreibung: api.beschreibung,
  };
}

function transformPolitikfeld(api: PolitikfeldApi, verbaende: VerbandApi[]): Politikfeld {
  const verband = verbaende.find((v) => v.politikfeld_id === api.id);
  return {
    id: api.id,
    verbandId: api.verband_id ?? verband?.id ?? null,
    druckEventId: api.druck_event_id ?? null,
  };
}

function transformVerband(api: VerbandApi): import('../core/types').Verband {
  return {
    id: api.id,
    kurz: api.kurz,
    name: api.name,
    politikfeld_id: api.politikfeld_id,
    beziehung_start: api.beziehung_start,
    staerke: api.staerke,
    staerke_eu: api.staerke?.eu,
    tradeoffs: (api.tradeoffs ?? []).map((t) => ({
      key: t.key,
      cost_pk: t.cost_pk ?? 0,
      effekte: t.effekte ?? {},
      feld_druck_delta: t.feld_druck_delta ?? 0,
      medienklima_delta: t.medienklima_delta ?? 0,
      verband_effekte: t.verband_effekte ?? {},
      label: t.label,
      desc: t.desc,
    })),
  };
}

/** SMA-312: API-Format für Gesetz-Relation */
export interface GesetzRelationApi {
  gesetz_a_id: string;
  gesetz_b_id: string;
  relation_typ: 'requires' | 'excludes' | 'enhances';
  beschreibung?: string | null;
  enhances_faktor?: number | null;
}

export interface ContentStore {
  chars: Character[];
  gesetze: Law[];
  events: GameEvent[];
  charEvents: Record<string, GameEvent>;
  bundesratEvents: GameEvent[];
  kommunalEvents: GameEvent[];
  vorstufenEvents: GameEvent[];
  extremismusEvents: GameEvent[];
  kommunalLaenderEvents: GameEvent[];
  steuerEvents: GameEvent[];
  bundesrat: BundesratLand[];
  bundeslaender: BundeslandContent[];
  bundesratFraktionen: BundesratFraktion[];
  milieus: Milieu[];
  politikfelder: Politikfeld[];
  verbaende: import('../core/types').Verband[];
  ministerialInitiativen: import('../core/types').MinisterialInitiative[];
  euKlimaStartwerte: { politikfeld_id: string; startwert: number }[];
  euEvents: import('../core/types').EUEventContent[];
  /** SMA-312: Gesetz-Abhängigkeiten — gesetzId -> Relationen */
  gesetzRelationen: Record<string, GesetzRelation[]>;
  medienAkteureContent: ContentBundle['medienAkteureContent'];
  dynamicEvents: GameEvent[];
  agendaZiele: AgendaZielContent[];
  koalitionsZiele: KoalitionsZielContent[];
  scenario: ContentBundle['scenario'];
  loading: boolean;
  loaded: boolean;
  /** true wenn das Backend nicht erreichbar war und der gebündelte Fallback-Content läuft */
  offline: boolean;
  /**
   * #244: Version des geladenen Contents (`GET /content/version`). `null` wenn der
   * Endpoint nicht antwortete, `'offline'` beim gebündelten Fallback-Content.
   * Wird bei Spielstart in den GameState übernommen (Spielstand-Kompatibilität).
   */
  contentVersion: string | null;
  error: string | null;
  load: (locale: string) => Promise<void>;
}

function transformBundesland(api: BundeslandApi): BundeslandContent {
  return {
    id: api.id,
    name: api.name,
    partei: api.partei ?? null,
    koalition: api.koalition ?? [],
    bundesrat_fraktion: api.bundesrat_fraktion as BundeslandContent['bundesrat_fraktion'],
    wirtschaft_typ: api.wirtschaft_typ as BundeslandContent['wirtschaft_typ'],
    themen: api.themen ?? [],
    beziehung_start: api.beziehung_start,
    stimmgewicht: api.stimmgewicht,
    min_complexity: api.min_complexity,
  };
}

function transformMedienAkteur(api: MedienAkteurApi): MedienAkteurContent {
  return {
    id: api.id,
    name: api.name,
    typ: api.typ as MedienAkteurTyp,
    reichweite: api.reichweite,
    stimmung_start: api.stimmung_start,
    min_complexity: api.min_complexity,
  };
}

function buildGesetzRelationen(api: GesetzRelationApi[]): Record<string, GesetzRelation[]> {
  const out: Record<string, GesetzRelation[]> = {};
  for (const r of api) {
    const rel: GesetzRelation = {
      typ: r.relation_typ,
      targetId: r.gesetz_b_id,
      beschreibung: r.beschreibung ?? undefined,
      enhancesFaktor: r.enhances_faktor ?? undefined,
    };
    if (!out[r.gesetz_a_id]) out[r.gesetz_a_id] = [];
    out[r.gesetz_a_id].push(rel);
  }
  return out;
}

/**
 * Titel/Beschreibung der gebündelten Fallback-Ziele lokalisieren.
 *
 * Content aus der API liefert bereits übersetzte Texte; die Offline-Defaults in
 * `scenarios.ts` tragen nur deutsche Platzhalter. Hier greift `game:fallbackZiele.*`,
 * damit englische Spieler im Offline-Modus keine deutschen Zieltexte sehen.
 * `load()` läuft bei jedem Sprachwechsel erneut (App-Effekt auf `i18n.language`),
 * deshalb ist die Auflösung an dieser Stelle korrekt.
 */
function localizeFallbackZiel<T extends { id: string; titel: string; beschreibung: string }>(z: T): T {
  return {
    ...z,
    titel: i18n.t(`game:fallbackZiele.${z.id}.titel`, { defaultValue: z.titel }),
    beschreibung: i18n.t(`game:fallbackZiele.${z.id}.beschreibung`, {
      defaultValue: z.beschreibung,
    }),
  };
}

/**
 * Wandelt die Rohantworten der Content-API in Store-Daten um (rein, ohne Netz).
 * Genutzt von `load` und von der Balance-Simulation (Content-Snapshot).
 */
export function contentDatenAusApi(a: ContentApiAntworten): Omit<ContentDaten, 'bundesrat' | 'euKlimaStartwerte' | 'scenario'> {
  const events = a.events.map(transformEvent);

  // Kategorisiere Events in einem Durchlauf statt 8 separater .filter()-Aufrufe
  const eventTypeById = new Map(a.events.map((e) => [e.id, e.event_type]));
  const byType: Record<string, GameEvent[]> = {};
  const charEventsMap: Record<string, GameEvent> = {};
  const SPECIAL_IDS: Record<string, string> = {
    koalitionspartner_extremismus_warnung: 'extremismus',
    verfassungsgericht_klage: 'extremismus',
    kommunal_haushaltskrise: 'kommunal_laender',
    kommunal_buergerprotest: 'kommunal_laender',
    laender_koalitionskrise: 'kommunal_laender',
    steuerstreit_koalition: 'steuer',
    steuereinnahmen_einbruch: 'steuer',
    haushaltsstreit_opposition: 'steuer',
  };
  for (const ev of events) {
    const type = eventTypeById.get(ev.id) ?? 'random';
    if (ev.id in SPECIAL_IDS) {
      const cat = SPECIAL_IDS[ev.id];
      (byType[cat] ??= []).push(ev);
    }
    (byType[type] ??= []).push(ev);
    if (type === 'char_ultimatum') charEventsMap[ev.id] = ev;
  }
  const dynamicEventsList = byType['dynamic'] ?? [];
  // Zufalls-Pool: alles außer den Spezialkategorien. `event_type` trägt bei den
  // Story-Arcs und den nachgeseedeten Events (Migration 070) den Anzeigetyp
  // (danger/warn/…) statt 'random' — ein Filter auf 'random' allein ließ sie
  // nie in den Pool und Follow-ups liefen ins Leere. Fortsetzungen werden in
  // checkRandomEvents nicht eigenständig gezogen.
  const randomEvents = events.filter(
    (e) => !NICHT_ZUFALLS_KATEGORIEN.has(eventTypeById.get(e.id) ?? 'random'),
  );
  const brEventsList = byType['bundesrat'] ?? [];
  const kommunalEventsList = byType['kommunal_initiative'] ?? [];
  const vorstufenEventsList = byType['vorstufe_erfolg'] ?? [];
  const extremismusEventsList = byType['extremismus'] ?? [];
  const kommunalLaenderEventsList = byType['kommunal_laender'] ?? [];
  const steuerEventsList = byType['steuer'] ?? [];

  const bundesratEventsResolved =
    brEventsList.length > 0 ? brEventsList : BUNDESRAT_EVENTS;

  const milieus = a.milieus.map(transformMilieu);
  const verbaende = a.verbaende.length > 0
    ? a.verbaende.map(transformVerband)
    : DEFAULT_VERBAENDE;
  const politikfelder = a.politikfelder.map((p) => transformPolitikfeld(p, a.verbaende));

  const medienAkteureContent =
    a.medienAkteure.length > 0
      ? a.medienAkteure.map(transformMedienAkteur)
      : DEFAULT_MEDIEN_AKTEURE;

  return {
    chars: a.chars.map(transformChar),
    gesetze: a.gesetze.map(transformGesetz),
    events: randomEvents.length > 0 ? randomEvents : events,
    charEvents: charEventsMap,
    bundesratEvents: bundesratEventsResolved,
    kommunalEvents: kommunalEventsList,
    vorstufenEvents: vorstufenEventsList,
    extremismusEvents: extremismusEventsList,
    kommunalLaenderEvents: kommunalLaenderEventsList,
    steuerEvents: steuerEventsList,
    bundesratFraktionen: a.bundesrat.map(transformBundesratFraktion),
    bundeslaender: a.bundeslaender.map(transformBundesland),
    milieus,
    politikfelder,
    verbaende,
    ministerialInitiativen: DEFAULT_MINISTERIAL_INITIATIVEN,
    gesetzRelationen: buildGesetzRelationen(a.gesetzRelationen),
    medienAkteureContent,
    dynamicEvents: dynamicEventsList,
    agendaZiele: a.agendaZiele.map(transformAgendaZiel),
    koalitionsZiele: a.koalitionsZiele.map(transformKoalitionsZiel),
    euEvents: a.euEvents.map(transformEuEvent),
  };
}

/** Rohantworten der Content-API in der Form, in der `load` sie abruft. Der
 *  Balance-Snapshot (core/simulation) hat dieselbe Form — beide laufen durch
 *  `contentDatenAusApi`, damit die Simulation genau den Content des Spiels sieht. */
export interface ContentApiAntworten {
  chars: CharApi[];
  gesetze: GesetzApi[];
  events: EventApi[];
  bundesrat: BundesratFraktionApi[];
  milieus: MilieuApi[];
  politikfelder: PolitikfeldApi[];
  verbaende: VerbandApi[];
  gesetzRelationen: GesetzRelationApi[];
  medienAkteure: MedienAkteurApi[];
  bundeslaender: BundeslandApi[];
  agendaZiele: AgendaZielApi[];
  koalitionsZiele: KoalitionsZielApi[];
  euEvents: EuEventApi[];
}

/** Daten-Teil des Stores (ohne Ladezustand und Aktionen). */
export type ContentDaten = Omit<
  ContentStore,
  'load' | 'loading' | 'loaded' | 'offline' | 'error' | 'contentVersion'
>;

/** #244: Content-Version des gebündelten Offline-Fallbacks. */
export const OFFLINE_CONTENT_VERSION = 'offline';

/**
 * #244: Wurde ein Spielstand mit anderem Content gespielt als dem aktuell geladenen?
 * Nur echte Versionen werden verglichen — fehlt eine Seite (alter Spielstand ohne
 * Feld, Endpoint nicht erreichbar) oder läuft der Offline-Fallback, gibt es keine
 * belastbare Aussage und damit keine Warnung.
 */
export function istContentVersionAbweichend(
  gespeichert: string | null | undefined,
  aktuell: string | null | undefined,
): boolean {
  if (!gespeichert || !aktuell) return false;
  if (gespeichert === OFFLINE_CONTENT_VERSION || aktuell === OFFLINE_CONTENT_VERSION) return false;
  return gespeichert !== aktuell;
}

function contentVersionAusAntwort(res: ContentVersionApi | null): string | null {
  const v = res?.content_version;
  return typeof v === 'string' && v.length > 0 ? v : null;
}

/** Startwerte vor dem ersten Laden — Felder, die `load` nicht setzt, behalten sie. */
export const INITIAL_CONTENT_DATEN: ContentDaten = {
  chars: [],
  gesetze: [],
  events: [],
  charEvents: {},
  bundesratEvents: [],
  kommunalEvents: [],
  vorstufenEvents: [],
  extremismusEvents: [],
  kommunalLaenderEvents: [],
  steuerEvents: [],
  bundesrat: DEFAULT_BUNDESRAT,
  bundeslaender: [],
  bundesratFraktionen: [],
  milieus: [],
  politikfelder: [],
  verbaende: DEFAULT_VERBAENDE,
  ministerialInitiativen: DEFAULT_MINISTERIAL_INITIATIVEN,
  euKlimaStartwerte: [],
  euEvents: [],
  gesetzRelationen: {},
  medienAkteureContent: undefined,
  dynamicEvents: [],
  agendaZiele: [],
  koalitionsZiele: [],
  scenario: DEFAULT_SCENARIO,
};

export const useContentStore = create<ContentStore>((set) => ({
  ...INITIAL_CONTENT_DATEN,
  loading: false,
  loaded: false,
  offline: false,
  contentVersion: null,
  error: null,

  load: async (locale: string) => {
    set({ error: null, loaded: false, loading: true, offline: false });
    try {
      const [
        chars,
        gesetze,
        eventsAll,
        bundesratFraktionen,
        milieusRaw,
        politikfelderRaw,
        verbaendeRaw,
        gesetzRelationenRaw,
        medienAkteureRaw,
        bundeslaenderRaw,
        agendaZieleRaw,
        koalitionsZieleRaw,
        euEventsRaw,
        contentVersionRaw,
      ] =
        await Promise.all([
          // Kritische Endpoints: einzeln catchen, damit „Backend komplett weg“
          // vom Teilausfall unterscheidbar ist (→ Offline-Fallback statt Fehlerscreen)
          apiFetch<CharApi[]>(`/content/chars?locale=${locale}`).catch(() => null),
          apiFetch<GesetzApi[]>(`/content/gesetze?locale=${locale}`).catch(() => null),
          apiFetch<EventApi[]>(`/content/events?locale=${locale}`).catch(() => null),
          apiFetch<BundesratFraktionApi[]>(`/content/bundesrat?locale=${locale}`).catch(() => null),
          apiFetch<MilieuApi[]>(`/content/milieus?locale=${locale}`).catch(() => []),
          apiFetch<PolitikfeldApi[]>(`/content/politikfelder?locale=${locale}`).catch(() => []),
          apiFetch<VerbandApi[]>(`/content/verbaende?locale=${locale}`).catch(() => []),
          apiFetch<GesetzRelationApi[]>(`/content/gesetz-relationen?locale=${locale}`).catch(() => []),
          apiFetch<MedienAkteurApi[]>(`/content/medien-akteure?locale=${locale}`).catch(() => []),
          apiFetch<BundeslandApi[]>(`/content/bundeslaender?locale=${locale}`).catch(() => []),
          apiFetch<AgendaZielApi[]>(`/content/agenda-ziele?locale=${locale}`).catch(() => []),
          apiFetch<KoalitionsZielApi[]>(`/content/koalitions-ziele?locale=${locale}`).catch(() => []),
          apiFetch<EuEventApi[]>(`/content/eu-events?locale=${locale}`).catch(() => []),
          // #244: Nicht kritisch — ohne Version läuft das Spiel normal, nur die
          // Kompatibilitätswarnung beim Laden von Spielständen entfällt. Bewusst
          // ohne locale: die Version ist sprachunabhängig (Sprachwechsel ≠ anderer Content).
          apiFetch<ContentVersionApi>('/content/version').catch(() => null),
        ]);

      if (chars == null && gesetze == null && eventsAll == null && bundesratFraktionen == null) {
        // Backend nicht erreichbar → Spiel mit gebündeltem Fallback-Content starten
        logger.warn('Content-API nicht erreichbar — starte Offline-Modus mit Fallback-Content');
        set({
          chars: FALLBACK_CHARS,
          gesetze: FALLBACK_LAWS,
          events: FALLBACK_EVENTS,
          charEvents: {},
          bundesratEvents: BUNDESRAT_EVENTS,
          kommunalEvents: [],
          vorstufenEvents: [],
          extremismusEvents: [],
          kommunalLaenderEvents: [],
          steuerEvents: [],
          bundesratFraktionen: FALLBACK_BUNDESRAT_FRAKTIONEN,
          bundeslaender: [],
          milieus: DEFAULT_CONTENT.milieus,
          politikfelder: DEFAULT_CONTENT.politikfelder,
          verbaende: DEFAULT_VERBAENDE,
          ministerialInitiativen: DEFAULT_MINISTERIAL_INITIATIVEN,
          gesetzRelationen: {},
          medienAkteureContent: DEFAULT_MEDIEN_AKTEURE,
          dynamicEvents: [],
          agendaZiele: (DEFAULT_CONTENT.agendaZiele ?? []).map(localizeFallbackZiel),
          koalitionsZiele: (DEFAULT_CONTENT.koalitionsZiele ?? []).map(localizeFallbackZiel),
          loading: false,
          loaded: true,
          offline: true,
          contentVersion: OFFLINE_CONTENT_VERSION,
          error: null,
        });
        return;
      }
      if (chars == null || gesetze == null || eventsAll == null || bundesratFraktionen == null) {
        // Teilausfall: inkonsistenter Mischzustand wäre schlimmer als ein Fehlerscreen
        throw new Error('Content-API: Teilausfall kritischer Endpoints');
      }

      set({
        ...contentDatenAusApi({
          chars,
          gesetze,
          events: eventsAll,
          bundesrat: bundesratFraktionen,
          milieus: milieusRaw ?? [],
          politikfelder: politikfelderRaw ?? [],
          verbaende: verbaendeRaw ?? [],
          gesetzRelationen: gesetzRelationenRaw ?? [],
          medienAkteure: medienAkteureRaw ?? [],
          bundeslaender: bundeslaenderRaw ?? [],
          agendaZiele: agendaZieleRaw ?? [],
          koalitionsZiele: koalitionsZieleRaw ?? [],
          euEvents: euEventsRaw ?? [],
        }),
        contentVersion: contentVersionAusAntwort(contentVersionRaw),
        loading: false,
        loaded: true,
        error: null,
      });
    } catch {
      set({
        error: i18n.t('contentError'),
        loading: false,
        loaded: false,
      });
    }
  },
}));

/** Koalitions-Events (immer verfügbar für Koalitionspartner-System) */
const KOALITION_CHAR_EVENTS: Record<string, GameEvent> = {
  koalitionsbruch: KOALITIONSBRUCH_EVENT,
  koalitionskrise_ultimatum: KOALITIONSKRISE_ULTIMATUM_EVENT,
};

/** Erstellt ContentBundle aus dem aktuellen Store-Zustand.
 *  Warnt wenn kritische Daten fehlen (z.B. vor vollständigem Laden). */
export function getContentBundle(): ContentBundle {
  const s = useContentStore.getState();
  if (!s.chars.length || !s.gesetze.length) {
    logger.warn('ContentBundle: Kritische Daten fehlen — Content noch nicht vollständig geladen');
  }
  return bundleAusContentDaten(s);
}

/** ContentBundle aus Store-Daten — so, wie das Spiel es an createInitialState/tick gibt. */
export function bundleAusContentDaten(s: ContentDaten): ContentBundle {
  const wahlkampfEvents = [
    WAHLKAMPF_BEGINN_EVENT,
    TV_DUELL_EVENT,
    KOALITIONSPARTNER_ALLEINGANG_EVENT,
    WAHLKAMPF_THEMA_WAHL_EVENT,
    WAHLKAMPF_VERSPRECHEN_EVENT,
    WAHLKAMPF_ZWISCHENBILANZ_EVENT,
  ];
  /** #274: Feste Dramaturgie-Anker (100-Tage-Bilanz, Sommerloch, Halbzeitbilanz) */
  const dramaturgieEvents = [HUNDERT_TAGE_BILANZ_EVENT, ...SOMMERLOCH_EVENTS, HALBZEITBILANZ_EVENT];
  return {
    characters: s.chars,
    laws: s.gesetze,
    agendaZiele: s.agendaZiele,
    koalitionsZiele: s.koalitionsZiele,
    events: [...wahlkampfEvents, ...dramaturgieEvents, ...s.events],
    charEvents: { ...KOALITION_CHAR_EVENTS, ...s.charEvents },
    bundesratEvents: s.bundesratEvents,
    kommunalEvents: s.kommunalEvents ?? [],
    vorstufenEvents: s.vorstufenEvents ?? [],
    extremismusEvents: s.extremismusEvents ?? [],
    kommunalLaenderEvents: s.kommunalLaenderEvents ?? [],
    steuerEvents: s.steuerEvents ?? [],
    dynamicEvents: s.dynamicEvents ?? [],
    bundesrat: s.bundesrat,
    bundeslaender: s.bundeslaender?.length ? s.bundeslaender : undefined,
    bundesratFraktionen: s.bundesratFraktionen,
    koalitionspartner: GRUENE,
    milieus: s.milieus,
    politikfelder: s.politikfelder,
    verbaende: s.verbaende?.length ? s.verbaende : DEFAULT_VERBAENDE,
    ministerialInitiativen: s.ministerialInitiativen?.length ? s.ministerialInitiativen : DEFAULT_MINISTERIAL_INITIATIVEN,
    euKlimaStartwerte: s.euKlimaStartwerte ?? [],
    euEvents: s.euEvents ?? [],
    gesetzRelationen: s.gesetzRelationen,
    medienEvents: getMedienEventsForLocale(i18n.language),
    medienAkteureContent:
      s.medienAkteureContent && s.medienAkteureContent.length > 0
        ? s.medienAkteureContent
        : DEFAULT_MEDIEN_AKTEURE,
    scenario: s.scenario,
  };
}

export { SPRECHER_ERSATZ, LANDTAGSWAHL_TRANSITIONS };
