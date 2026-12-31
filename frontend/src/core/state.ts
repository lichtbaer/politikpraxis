import type { GameState, ContentBundle, SpielerParteiState, BundeslandContent, SpeedLevel, KoalitionspartnerParteiId } from './types';
import type { MilieuHistoryStats, MediaState, SpielendeGrund } from './types/state';
import type { Approval } from './types';
import { featureActive } from './systems/features';
import { berechneKoalitionspartnerKandidaten, berechneKoalitionsvertragProfil } from './systems/koalition';
import { buildKoalitionspartnerContent } from '../data/defaults/koalitionspartner';
import { initEUKlima } from './systems/eu';
import { createInitialHaushalt } from './systems/economics/haushalt';
import { createInitialWirtschaft } from './systems/economics/wirtschaft';
import type { Ausrichtung } from './systems/ausrichtung';
import { recalcApproval } from './systems/economics/economy';
import { berechneKongruenz } from './ideologie';
import { berechneEffektiveBTStimmen } from './systems/parliament/parliament';
import {
  PARTEI_VERBANDS_BONUS,
  SPIELBARE_PARTEIEN,
  type SpielerParteiId,
} from '../data/defaults/parteien';
import {
  AGENDA_TRACKING_CHAR_MOOD_MAX,
  AGENDA_TRACKING_MEDIENKLIMA_SCHWELLE,
  MEDIEN_KLIMA_DEFAULT,
  MAX_FIRED_EVENTS,
  MAX_PENDING,
  MAX_LOG_ENTRIES_VALIDATION,
  MILIEU_TO_ZUST,
  DEFAULT_ELECTION_THRESHOLD,
  ZUST_OFFSET_MAX,
} from './constants';
import { validiereEntscheidungen } from './systems/events/entscheidungsprotokoll';
import { selectEventPool, eigenstaendigeEvents } from './systems/events/eventPoolSelection';
import { instanziiereGesetz } from './systems/legislation/gesetzInstanz';
import {
  berechneMedianklima,
  initMedienAkteureFromContent,
  kalibriereMedienAkteureZuIndex,
  roundMedienKlimaIndex,
} from './systems/medien/medienAkteure';
import { DEFAULT_MEDIEN_AKTEURE } from '../data/defaults/medienAkteure';
import { bildeKabinett, waehleMinisterAusPool } from './kabinett';
import { MINISTER_AGENDEN_CONFIG } from '../data/defaults/ministerAgenden';
import { withInitialKoalitionsAgenda } from './onboardingAgenda';
import { validiereRunde } from './moderierteRunde';


/** Baut MediaState aus den flachen GameState-Feldern (Adapter-Periode). */
function buildMediaState(s: GameState): MediaState {
  return {
    klima: s.medienKlima ?? MEDIEN_KLIMA_DEFAULT,
    akteure: s.medienAkteure,
    aktionenGenutzt: s.medienAktionenGenutzt,
    akteurBuffs: s.medienAkteurBuffs,
    klimaHistory: s.medienKlimaHistory,
    letzterSkandal: s.letzterSkandal,
    letztesPressemitteilungMonat: s.letztesPressemitteilungMonat,
    offensiveGenutzt: s.medienoffensiveGenutzt,
    klimaBelowMonths: s.medienklimaBelowMonths,
  };
}

/**
 * Synchronisiert state.media aus den flachen Feldern (Adapter-Periode, Issue #223).
 * Nur aktiv wenn state.media bereits existiert; no-op für States ohne Substate.
 */
export function syncMediaState(s: GameState): GameState {
  if (!s.media) return s;
  return {
    ...s,
    media: buildMediaState(s),
  };
}

/** SMA-327: Kanzler-Rolle je nach Geschlecht */
const KANZLER_ROLLE: Record<'sie' | 'er' | 'they', string> = {
  sie: 'Kanzlerin',
  er: 'Kanzler',
  they: 'Kanzler*in',
};

/** SMA-395: DB-Profile in Karten-Länder + Start-Beziehungen */
function mergeBundeslaenderProfile(
  bundesrat: GameState['bundesrat'],
  profiles: BundeslandContent[] | undefined,
  complexity: number,
): { bundesrat: GameState['bundesrat']; landBeziehungen: Record<string, number> } {
  if (!profiles?.length) return { bundesrat, landBeziehungen: {} };
  const byId = Object.fromEntries(profiles.map((p) => [p.id, p]));
  const landBeziehungen: Record<string, number> = {};
  const merged = bundesrat.map((land) => {
    const p = byId[land.id];
    if (!p || p.min_complexity > complexity) return land;
    landBeziehungen[land.id] = Math.max(0, Math.min(100, p.beziehung_start));
    return {
      ...land,
      name: p.name ?? land.name,
      votes: p.stimmgewicht,
      stimmgewicht: p.stimmgewicht,
      regierungPartei: p.partei ?? land.party,
      koalition: p.koalition,
      bundesratFraktion: p.bundesrat_fraktion,
      wirtschaft: p.wirtschaft_typ,
      themen: p.themen,
      profilMinComplexity: p.min_complexity,
    };
  });
  return { bundesrat: merged, landBeziehungen };
}

/**
 * Erstellt den initialen Spielzustand.
 * @param content Content-Bundle (Chars, Gesetze, Events, …)
 * @param complexity Komplexitätsstufe (1–4). Chars mit min_complexity > complexity werden ausgeblendet.
 * @param ausrichtung Optionale Spieler-Ausrichtung für Koalitionsvertrag-Profil (bei init)
 * @param spielerPartei SMA-289: Gewählte Partei (Stufe 1: SDP default)
 * @param kanzlerName SMA-327: Spieler-Name für Kanzler (überschreibt Content)
 * @param kanzlerGeschlecht SMA-327: Geschlecht für Pronomen/Anrede (sie/er/they)
 * @param koalitionspartnerOverride #283: Vom Spieler gewählte Koalitionskonstellation (Stufe 3+);
 *   nur wirksam wenn es ein gültiger Kandidat für die Ideologie-Distanz-Berechnung ist, sonst
 *   Fallback auf den automatisch nächsten Partner.
 */
export function createInitialState(
  content: ContentBundle,
  complexity: number = 4,
  ausrichtung?: Ausrichtung,
  spielerPartei?: SpielerParteiState,
  kanzlerName?: string,
  kanzlerGeschlecht: 'sie' | 'er' | 'they' = 'sie',
  koalitionspartnerOverride?: KoalitionspartnerParteiId,
): GameState {
  const fraktionen = content.bundesratFraktionen ?? [];
  const allChars = content.characters.filter(
    (c) => (c.min_complexity ?? 1) <= complexity
  );

  const parteiId: SpielerParteiId = spielerPartei?.id ?? 'sdp';
  const ideologie = ausrichtung ?? { wirtschaft: 0, gesellschaft: 0, staat: 0 };
  const koalitionsKandidaten = featureActive(complexity, 'koalitionspartner')
    ? berechneKoalitionspartnerKandidaten(parteiId, ideologie)
    : [];
  const partnerParteiId =
    koalitionspartnerOverride && koalitionsKandidaten.some((k) => k.parteiId === koalitionspartnerOverride)
      ? koalitionspartnerOverride
      : (koalitionsKandidaten[0]?.parteiId ?? null);
  const partner = partnerParteiId
    ? buildKoalitionspartnerContent(partnerParteiId, parteiId)
    : null;
  const hasKoalition = !!partner;
  const parteiInfo = SPIELBARE_PARTEIEN.find((p) => p.id === parteiId);
  const spielerParteiState: SpielerParteiState | undefined = parteiInfo
    ? { id: parteiId, kuerzel: parteiInfo.kuerzel, farbe: parteiInfo.farbe, name: parteiInfo.name }
    : undefined;

  // SMA-337: Pool-Filter — nur Chars der Spieler-Partei + Koalitionspartner
  const relevantParteien = new Set<string>([parteiId]);
  if (partnerParteiId) relevantParteien.add(partnerParteiId);
  const relevanteChars = allChars.filter(
    (c) => c.pool_partei != null && relevantParteien.has(c.pool_partei)
  );

  // SMA-327/328: Dynamisches Kabinett — automatisch aus Pool bilden
  // Synthetischen Kanzler vorab erstellen — wird als Fallback benötigt auch wenn kein Pool vorhanden
  const kanzlerNameDisplay = kanzlerName?.trim() || 'Kanzler/in';
  const kanzlerChar = relevanteChars.find((c) => c.id === 'kanzler' || c.ist_kanzler);
  const kanzlerBase = kanzlerChar ?? relevanteChars[0] ?? null;
  const kanzlerSynthetic = {
    ...(kanzlerBase ?? {
      bio: '',
      quote: '',
      ressort: null,
      min_complexity: 1,
    }),
    id: 'kanzler',
    name: kanzlerNameDisplay,
    role: KANZLER_ROLLE[kanzlerGeschlecht],
    ist_kanzler: true,
    pool_partei: parteiId,
    partei_kuerzel: spielerParteiState?.kuerzel,
    partei_farbe: spielerParteiState?.farbe,
    mood: kanzlerBase?.mood ?? 3,
    loyalty: kanzlerBase?.loyalty ?? 5,
    initials: kanzlerNameDisplay.slice(0, 2).toUpperCase() || '??',
    color: spielerParteiState?.farbe ?? '#8a7030',
  } as typeof relevanteChars[0];

  const hasPoolChars = relevanteChars.some((c) => c.pool_partei && !c.ist_kanzler);
  let activeChars: typeof relevanteChars;
  if (hasPoolChars) {
    // #481: Ressorts ohne Pool-Minister überspringen, damit die Kabinettsgröße der Stufe erreicht wird
    const config = bildeKabinett(
      parteiId,
      partnerParteiId,
      complexity,
      (partei, ressort) => waehleMinisterAusPool(relevanteChars, partei, ressort) != null,
    );
    const usedIds = new Set<string>();
    const selected: typeof relevanteChars = [];
    selected.push(kanzlerSynthetic);
    usedIds.add('kanzler');
    for (const ressort of config.spielerRessorts) {
      const m = waehleMinisterAusPool(relevanteChars, parteiId, ressort);
      if (m && !usedIds.has(m.id)) {
        const c = relevanteChars.find((x) => x.id === m.id);
        if (c) {
          selected.push(c);
          usedIds.add(m.id);
        }
      }
    }
    for (const ressort of config.partnerRessorts) {
      if (partnerParteiId) {
        const m = waehleMinisterAusPool(relevanteChars, partnerParteiId, ressort);
        if (m && !usedIds.has(m.id)) {
          const c = relevanteChars.find((x) => x.id === m.id);
          if (c) {
            selected.push(c);
            usedIds.add(m.id);
          }
        }
      }
    }
    if (selected.length <= 1) {
      console.warn('[state] Kabinett-Pool leer — prüfe pool_partei in der DB für Partei:', parteiId, partnerParteiId);
    }
    // SMA-337: Fallback nur auf synthetischen Kanzler, nie auf ungefilterte Liste
    activeChars = selected.length > 0 ? selected : [kanzlerSynthetic];
  } else {
    // Kein Pool vorhanden (fehlende DB-Daten) — zeige mindestens den synthetischen Kanzler
    console.warn('[state] Keine Pool-Chars für Partei', parteiId, '— Fallback auf synthetischen Kanzler');
    activeChars = [kanzlerSynthetic];
  }

  const charsWithPartei = activeChars.map((c) => {
    const char = { ...c };
    if (c.id === 'kanzler') {
      if (spielerParteiState) {
        char.partei_kuerzel = spielerParteiState.kuerzel;
        char.partei_farbe = spielerParteiState.farbe;
      }
      if (kanzlerName) char.name = kanzlerName;
      char.role = KANZLER_ROLLE[kanzlerGeschlecht];
    }
    return char;
  });

  const partnerIdeologie = partner?.ideologie ?? null;
  const gesetzBTStimmen: Record<string, number> = {};
  // Auch für gesperrte Gesetze: Die Ideologie steht nur hier zur Verfügung, die
  // Freischaltung per Event (applyUnlocksAndFollowups) greift auf diesen Wert zurück.
  for (const g of content.laws) {
    gesetzBTStimmen[g.id] = berechneEffektiveBTStimmen(g, g.ja, ideologie, partnerIdeologie);
  }
  // Gesperrte Gesetze (locked_until_event) werden nicht in den initialen State aufgenommen
  const gesetze = content.laws
    .filter(g => !g.locked_until_event)
    .map(g => instanziiereGesetz(g, gesetzBTStimmen[g.id]));

  // SMA-330: Minister-Agenden init (Stufe 2+)
  const ministerAgenden: Record<string, { status: 'wartend'; letzte_forderung_monat: number; ablehnungen_count: number }> = {};
  if (featureActive(complexity, 'char_ultimatums')) {
    for (const c of charsWithPartei) {
      const hasConfig =
        MINISTER_AGENDEN_CONFIG[c.id] ||
        (c.ressort === 'umwelt' && c.pool_partei === 'gp') ||
        (c.ressort === 'finanzen' && c.pool_partei === 'cdp');
      if (hasConfig) {
        ministerAgenden[c.id] = { status: 'wartend', letzte_forderung_monat: 0, ablehnungen_count: 0 };
      }
    }
  }

  const brMerged = mergeBundeslaenderProfile(
    content.bundesrat.map((b) => ({ ...b })),
    content.bundeslaender,
    complexity,
  );

  let base: GameState = {
    month: content.scenario.startMonth,
    speed: 0,
    pk: content.scenario.startPK,
    pkVerbrauchtGesamt: 0,
    skandaleGesamt: 0,
    view: 'agenda',

    kpi: { ...content.scenario.startKPI },
    kpiStart: { ...content.scenario.startKPI },
    kpiPrev: null,
    tickLog: [],
    zust: { g: 52, arbeit: 58, mitte: 54, prog: 44 },
    coalition: content.scenario.startCoalition,

    chars: charsWithPartei,
    spielerAgenda: [],
    koalitionsAgenda: [],
    gesetze,
    gesetzBTStimmen,
    bundesrat: brMerged.bundesrat,
    bundesratFraktionen: fraktionen.map(f => ({
      ...f,
      tradeoffPool: f.tradeoffPool.map(t => ({ ...t })),
    })),

    activeEvent: null,
    firedEvents: [],
    ausgeloesteEvents: [],
    firedCharEvents: [],
    firedBundesratEvents: [],
    firedKommunalEvents: [],
    activeEventPool: selectEventPool(eigenstaendigeEvents(content.events)),
    unlockedLaws: [],
    pendingFollowups: [],

    pending: [],

    log: [],
    ticker: 'Neue Legislaturperiode. Koalitionsvertrag unterzeichnet.',

    rngSeed: Math.floor(Math.random() * 0xffffffff) + 1,

    gameOver: false,
    won: false,
    complexity,

    milieuZustimmung: {},
    verbandsBeziehungen: (() => {
      const bez: Record<string, number> = {};
      const bonus = PARTEI_VERBANDS_BONUS[parteiId] ?? {};
      for (const v of content.verbaende ?? []) {
        const base = v.beziehung_start;
        const b = bonus[v.id] ?? 0;
        bez[v.id] = Math.max(0, Math.min(100, base + b));
      }
      return bez;
    })(),
    politikfeldDruck: {},
    politikfeldLetzterBeschluss: {},
    medienKlima: MEDIEN_KLIMA_DEFAULT,
    opposition: { staerke: 40, aktivesThema: null, letzterAngriff: 0 },
    ...(spielerParteiState && { spielerPartei: spielerParteiState }),
    kanzlerGeschlecht,
    ...(kanzlerName && { kanzlerName }),
    ...(Object.keys(ministerAgenden).length > 0 && { ministerAgenden }),
    ...(Object.keys(brMerged.landBeziehungen).length > 0 && {
      landBeziehungen: brMerged.landBeziehungen,
    }),
  };

  if (featureActive(complexity, 'milieus_voll') && (content.milieus?.length ?? 0) > 0) {
    const zust = recalcApproval(content.scenario.startKPI, base.zust);
    const spielerIdeologie = ausrichtung ?? { wirtschaft: 0, gesellschaft: 0, staat: 0 };
    const milieuZustimmung: Record<string, number> = {};
    for (const m of content.milieus!) {
      if (m.min_complexity <= complexity) {
        const basis = zust[MILIEU_TO_ZUST[m.id] ?? 'mitte'] ?? 50;
        const kongruenz = berechneKongruenz(spielerIdeologie, m.ideologie ?? { wirtschaft: 0, gesellschaft: 0, staat: 0 });
        const delta = Math.round((kongruenz - 50) / 12.5);
        const clampedDelta = Math.max(-5, Math.min(5, delta));
        milieuZustimmung[m.id] = Math.max(0, Math.min(100, basis + clampedDelta));
      }
    }
    base.milieuZustimmung = milieuZustimmung;
  }

  function applyEUKlimaAndRatsvorsitz(result: GameState): GameState {
    let r = initEUKlima(result, content, complexity);
    if (r.eu && featureActive(complexity, 'eu_ratsvorsitz')) {
      r = {
        ...r,
        eu: { ...r.eu, ratsvorsitzStartMonat: Math.random() < 0.5 ? 6 : 30 },
      };
    }
    return r;
  }

  const beziehungStart = partner?.beziehung_start ?? 50;

  function withMedienAkteureIfNeeded(s: GameState): GameState {
    if (!featureActive(complexity, 'medien_akteure_2')) return s;
    let medienAkteure = initMedienAkteureFromContent(content, complexity);
    medienAkteure = kalibriereMedienAkteureZuIndex(medienAkteure, content, complexity, s.medienKlima ?? MEDIEN_KLIMA_DEFAULT);
    const next = { ...s, medienAkteure };
    const withKlima = { ...next, medienKlima: berechneMedianklima(next) };
    return { ...withKlima, media: buildMediaState(withKlima) };
  }

  /** SMA-412: Startwert für Verlauf-Chart (ein Punkt vor erstem Tick) */
  function withMedienKlimaHistorySeed(s: GameState): GameState {
    const r = withMedienAkteureIfNeeded(s);
    const withHistory = r.medienKlimaHistory?.length
      ? r
      : { ...r, medienKlimaHistory: [r.medienKlima ?? MEDIEN_KLIMA_DEFAULT] };
    return { ...withHistory, media: buildMediaState(withHistory) };
  }

  function seedKoalitionsAgenda(s: GameState): GameState {
    return withInitialKoalitionsAgenda(s, content, complexity);
  }

  /** Letzter Schritt jedes Startpfads: Medienklima-Verlauf + Startwerte der Agenda-Ziele (#475) */
  function abschluss(s: GameState): GameState {
    return withAgendaStartwerte(withMedienKlimaHistorySeed(s));
  }

  if (featureActive(complexity, 'haushaltsdebatte')) {
    let withHaushalt: GameState = { ...base, haushalt: createInitialHaushalt(base) };
    if (featureActive(complexity, 'wirtschaftssektoren')) {
      withHaushalt = { ...withHaushalt, wirtschaft: createInitialWirtschaft() };
    }
    if (hasKoalition && partner) {
      return abschluss(
        seedKoalitionsAgenda(
          applyEUKlimaAndRatsvorsitz({
            ...withHaushalt,
            koalitionspartner: {
              id: partner.id,
              beziehung: beziehungStart,
              koalitionsvertragScore: 0,
              schluesselthemenErfuellt: [],
            },
            koalitionsvertragProfil: berechneKoalitionsvertragProfil(ideologie, partner),
            verbandsBeziehungen: { uvb: 50, bvd: 50, ...withHaushalt.verbandsBeziehungen },
          }),
        ),
      );
    }
    return abschluss(applyEUKlimaAndRatsvorsitz(withHaushalt));
  }

  if (featureActive(complexity, 'wirtschaftssektoren')) {
    base = { ...base, wirtschaft: createInitialWirtschaft() };
  }

  if (hasKoalition && partner) {
    const verbandsBeziehungen = { ...base.verbandsBeziehungen };
    verbandsBeziehungen['uvb'] = 50;
    verbandsBeziehungen['bvd'] = 50;
    return abschluss(
      seedKoalitionsAgenda(
        applyEUKlimaAndRatsvorsitz({
          ...base,
          koalitionspartner: {
            id: partner.id,
            beziehung: beziehungStart,
            koalitionsvertragScore: 0,
            schluesselthemenErfuellt: [],
          },
          koalitionsvertragProfil: berechneKoalitionsvertragProfil(ideologie, partner),
          verbandsBeziehungen,
        }),
      ),
    );
  }

  return abschluss(applyEUKlimaAndRatsvorsitz(base));
}

/**
 * #475: Startwerte für Agenda-Ziele „… steigern“ festhalten (Milieu-Zustimmung und
 * Verbandsbeziehungen bei Spielbeginn). Die Ziele messen am Legislaturende gegen
 * Startwert + `min_delta` — so ist kein Halte-Ziel schon zum Start erfüllt, und das
 * Ziel ist für jede Partei/Ausrichtung gleich weit entfernt.
 */
export function withAgendaStartwerte(state: GameState): GameState {
  return {
    ...state,
    agendaStartwerte: {
      milieus: { ...(state.milieuZustimmung ?? {}) },
      verbaende: { ...(state.verbandsBeziehungen ?? {}) },
    },
  };
}

/** Maximale Array-Längen für GameState (Schutz vor localStorage-Manipulation) */
const MAX_LOG_ENTRIES = MAX_LOG_ENTRIES_VALIDATION;

/** Erlaubte View- und Speed-Werte */
/** SMA-320: 10 Tabs */
const VALID_VIEWS = new Set<string>([
  'agenda', 'bundestag', 'kabinett', 'haushalt', 'medien', 'verbaende', 'bundesrat', 'laender', 'kommunen', 'eu', 'wahlkampf',
]);
const VALID_SPEEDS = new Set<number>([0, 1, 2]);
/**
 * #482: Erlaubte Spielende-Gründe. Als Record typisiert, damit ein neuer Wert im
 * Union-Typ `SpielendeGrund` hier ohne Ergänzung einen Compile-Fehler auslöst.
 */
const SPIELENDE_GRUENDE: Record<SpielendeGrund, true> = {
  legislatur: true,
  koalitionsbruch: true,
  partner_kuendigt: true,
  misstrauensvotum: true,
  vertrauensfrage: true,
  ruecktritt: true,
  vorgezogene_neuwahl: true,
};
const VALID_SPIELENDE_GRUENDE = new Set<string>(Object.keys(SPIELENDE_GRUENDE));

/** Clampt Zahl auf Bereich [min, max] */
function clamp(n: number, min: number, max: number): number {
  if (typeof n !== 'number' || !Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

/** Clampt Record<string, number> Werte auf 0–100 */
function clampRecord0_100(rec: Record<string, number> | null | undefined): Record<string, number> {
  if (!rec || typeof rec !== 'object' || Array.isArray(rec)) return {};
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(rec)) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
    if (typeof v === 'number' && Number.isFinite(v)) {
      out[k] = clamp(v, 0, 100);
    }
  }
  return out;
}

const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const VERMITTLUNG_AUSGAENGE = new Set<string>(['erfolg', 'kompromiss', 'scheitern']);

/** vermittlungAktiv: Gesetz-ID → Frist-Monat (endliche Zahl, auf Spielmonate begrenzt) */
function sanitizeVermittlungAktiv(raw: unknown): Record<string, number> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (UNSAFE_KEYS.has(k) || typeof v !== 'number' || !Number.isFinite(v)) continue;
    out[k] = clamp(Math.round(v), 1, 60);
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/** vermittlungAusgang: nur gültige Ausgänge für Gesetze mit laufendem Verfahren */
function sanitizeVermittlungAusgang(
  raw: unknown,
  aktiv: Record<string, number>,
): NonNullable<GameState['vermittlungAusgang']> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: NonNullable<GameState['vermittlungAusgang']> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (UNSAFE_KEYS.has(k) || !Object.hasOwn(aktiv, k) || typeof v !== 'string' || !VERMITTLUNG_AUSGAENGE.has(v)) continue;
    out[k] = v as 'erfolg' | 'kompromiss' | 'scheitern';
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/** vermittlungAnrufer (#276): anrufende BR-Fraktion je Gesetz — nur für Gesetze mit laufendem Verfahren */
function sanitizeVermittlungAnrufer(
  raw: unknown,
  aktiv: Record<string, number>,
): Record<string, string> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (UNSAFE_KEYS.has(k) || !Object.hasOwn(aktiv, k) || typeof v !== 'string' || v.length === 0 || v.length > 64) continue;
    out[k] = v;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/**
 * Validiert und sanitized GameState beim Laden aus localStorage.
 * Schützt vor Manipulation: clampt numerische Werte, validiert Enums, begrenzt Arrays,
 * filtert Prototype-Pollution-Keys.
 */
export function validateGameState(raw: unknown): GameState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Invalid GameState: expected object');
  }
  const s = raw as Record<string, unknown>;

  // Prototype-Pollution-Schutz: nur erwartete Keys kopieren
  const get = (key: string, def: unknown) => {
    if (!(key in s)) return def;
    const v = s[key];
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') return def;
    return v;
  };

  const month = clamp(Number(get('month', 1)), 1, 60);
  const speedVal = Number(get('speed', 0));
  const speed = VALID_SPEEDS.has(speedVal) ? (speedVal as SpeedLevel) : 0;
  const speedBeforePauseRaw = get('speedBeforePause', undefined);
  const speedBeforePauseVal = speedBeforePauseRaw !== undefined ? Number(speedBeforePauseRaw) : NaN;
  const speedBeforePause = VALID_SPEEDS.has(speedBeforePauseVal) ? (speedBeforePauseVal as SpeedLevel) : undefined;
  const pk = clamp(Number(get('pk', 100)), 0, 999);
  const viewVal = String(get('view', 'agenda'));
  const view = VALID_VIEWS.has(viewVal) ? (viewVal as GameState['view']) : 'agenda';

  const kpiRaw = get('kpi', { al: 50, hh: 50, gi: 50, zf: 50 }) as Record<string, number>;
  const kpi = {
    al: clamp(Number(kpiRaw?.al ?? 50), 0, 100),
    hh: clamp(Number(kpiRaw?.hh ?? 50), 0, 100),
    gi: clamp(Number(kpiRaw?.gi ?? 50), 0, 100),
    zf: clamp(Number(kpiRaw?.zf ?? 50), 0, 100),
  };

  const zustRaw = get('zust', { g: 52, arbeit: 58, mitte: 54, prog: 44 }) as Record<string, number>;
  const zust: Approval = {
    g: clamp(Number(zustRaw?.g ?? 52), 0, 100),
    arbeit: clamp(Number(zustRaw?.arbeit ?? 58), 0, 100),
    mitte: clamp(Number(zustRaw?.mitte ?? 54), 0, 100),
    prog: clamp(Number(zustRaw?.prog ?? 44), 0, 100),
  };

  // Segment-Offsets: nur übernehmen wenn vorhanden, Werte hart begrenzen
  // (Schutz vor localStorage-Manipulation, analog zu zust)
  const zustOffsetsRaw = get('zustOffsets', undefined) as Record<string, number> | undefined;
  const zustOffsets =
    zustOffsetsRaw && typeof zustOffsetsRaw === 'object'
      ? {
          arbeit: clamp(Number(zustOffsetsRaw.arbeit ?? 0) || 0, -ZUST_OFFSET_MAX, ZUST_OFFSET_MAX),
          mitte: clamp(Number(zustOffsetsRaw.mitte ?? 0) || 0, -ZUST_OFFSET_MAX, ZUST_OFFSET_MAX),
          prog: clamp(Number(zustOffsetsRaw.prog ?? 0) || 0, -ZUST_OFFSET_MAX, ZUST_OFFSET_MAX),
        }
      : undefined;

  const coalition = clamp(Number(get('coalition', 50)), 0, 100);
  const gameOver = Boolean(get('gameOver', false));
  const won = Boolean(get('won', false));

  const logRaw = Array.isArray(get('log', [])) ? (get('log', []) as unknown[]) : [];
  const log = logRaw.slice(0, MAX_LOG_ENTRIES).filter((e) => e && typeof e === 'object');

  const firedEvents = Array.isArray(get('firedEvents', [])) ? (get('firedEvents', []) as string[]).slice(0, MAX_FIRED_EVENTS) : [];
  const ausgeloesteEventsRaw = Array.isArray(get('ausgeloesteEvents', []))
    ? (get('ausgeloesteEvents', []) as string[]).slice(0, MAX_FIRED_EVENTS)
    : [];
  const firedCharEvents = Array.isArray(get('firedCharEvents', [])) ? (get('firedCharEvents', []) as string[]).slice(0, MAX_FIRED_EVENTS) : [];
  const firedBundesratEvents = Array.isArray(get('firedBundesratEvents', [])) ? (get('firedBundesratEvents', []) as string[]).slice(0, MAX_FIRED_EVENTS) : [];
  const firedKommunalEvents = Array.isArray(get('firedKommunalEvents', [])) ? (get('firedKommunalEvents', []) as string[]).slice(0, MAX_FIRED_EVENTS) : [];

  const pendingRaw = Array.isArray(get('pending', [])) ? (get('pending', []) as unknown[]) : [];
  const pending = pendingRaw.slice(0, MAX_PENDING).filter((e): e is GameState['pending'][number] => e != null && typeof e === 'object');

  const electionThreshold = clamp(Number(get('electionThreshold', DEFAULT_ELECTION_THRESHOLD)), 30, 50);
  const wahlprognoseVal = get('wahlprognose', undefined);
  const wahlprognose = wahlprognoseVal != null ? clamp(Number(wahlprognoseVal), 0, 100) : undefined;
  const wahlergebnisVal = get('wahlergebnis', undefined);
  const wahlergebnis = wahlergebnisVal != null ? clamp(Number(wahlergebnisVal), 0, 100) : undefined;
  const medienKlimaVal = get('medienKlima', undefined);
  const medienKlima =
    medienKlimaVal != null ? roundMedienKlimaIndex(clamp(Number(medienKlimaVal), 0, 100)) : MEDIEN_KLIMA_DEFAULT;

  const rngSeedRaw = get('rngSeed', undefined);
  const rngSeedParsed = Number(rngSeedRaw);
  const rngSeed =
    Number.isFinite(rngSeedParsed) && rngSeedParsed > 0
      ? Math.max(1, Math.min(0xffffffff, Math.floor(Math.abs(rngSeedParsed))))
      : Math.floor(Math.random() * 0xffffffff) + 1;

  const validated: GameState = {
    month,
    speed,
    pk,
    view,
    kpi,
    kpiPrev: get('kpiPrev', null) as GameState['kpiPrev'],
    tickLog: [],
    zust,
    ...(zustOffsets ? { zustOffsets } : {}),
    coalition,
    chars: Array.isArray(get('chars', [])) ? (get('chars', []) as GameState['chars']) : [],
    gesetze: Array.isArray(get('gesetze', [])) ? (get('gesetze', []) as GameState['gesetze']) : [],
    bundesrat: Array.isArray(get('bundesrat', [])) ? (get('bundesrat', []) as GameState['bundesrat']) : [],
    bundesratFraktionen: Array.isArray(get('bundesratFraktionen', [])) ? (get('bundesratFraktionen', []) as GameState['bundesratFraktionen']) : [],
    activeEvent: get('activeEvent', null) as GameState['activeEvent'],
    eventEntscheidungen: validiereEntscheidungen(get('eventEntscheidungen', [])),
    firedEvents,
    ausgeloesteEvents: ausgeloesteEventsRaw.length ? ausgeloesteEventsRaw : undefined,
    firedCharEvents,
    firedBundesratEvents,
    firedKommunalEvents,
    pending,
    log: log as GameState['log'],
    ticker: String(get('ticker', '')),
    rngSeed,
    gameOver,
    won,
    electionThreshold,
    milieuZustimmung: clampRecord0_100(get('milieuZustimmung', {}) as Record<string, number>),
    verbandsBeziehungen: clampRecord0_100(get('verbandsBeziehungen', {}) as Record<string, number>),
    politikfeldDruck: clampRecord0_100(get('politikfeldDruck', {}) as Record<string, number>),
    politikfeldLetzterBeschluss: (get('politikfeldLetzterBeschluss', {}) as Record<string, number>) || {},
    medienKlima,
    wahlprognose,
    wahlergebnis,
  };

  if (speedBeforePause !== undefined) validated.speedBeforePause = speedBeforePause;

  // Optionale Felder durchreichen (werden von migrateGameState weitergegeben)
  const optionalKeys = [
    'gesetzBTStimmen', 'spielerPartei', 'kanzlerName', 'kanzlerGeschlecht', 'eingebrachteGesetze',
    'koalitionspartner', 'koalitionsvertragProfil', 'milieuZustimmungHistory', 'milieuGesetzReaktionen', 'partnerPrioGesetz',
    'partnerWiderstandVetoFreigabeGesetzId',
    'milieuHistory',
    'medienklimaBelowMonths',
    'charMoodHistory',
    'koalitionsbeziehungLegislatur',
    'pendingPartnerWiderstand',
    'btStimmenBonus', 'koalitionsbruchSeitMonat', 'ministerialCooldowns', 'aktiveMinisterialInitiative', 'ministerAgenden', 'aktiveMinisterAgenda',
    'eu', 'haushalt', 'lehmannUltimatumBeschleunigt', 'lehmannSparvorschlagAktiv', 'aktivesStrukturEvent',
    'gesetzProjekte', 'wahlkampfAktiv', 'wahlkampfAktionenGenutzt', 'legislaturBilanz', 'wahlkampfBotschaften',
    'tvDuellAbgehalten', 'tvDuellGewonnen', 'medienKlimaHistory', 'letzterSkandal', 'letztesPressemitteilungMonat',
    'pkVerbrauchtGesamt', 'skandaleGesamt',
    'opposition', 'medienoffensiveGenutzt',
    'staedtebuendnisBisMonat', 'kommunalKonferenzJahr', 'vorstufeBonusMonate', 'lowApprovalMonths',
    'activeEventPool', 'unlockedLaws', 'pendingFollowups', 'lastRandomEventMonth',
    'medienAkteure', 'medienAktionenGenutzt', 'medienAkteurBuffs',
    'ausgeloesteEvents',
    'konjunkturIndexHistory',
    'landBeziehungen',
    'pendingBundesratLandEvent',
    'letzterMonatsDiff',
    'wirtschaft',
    'verbandsLetzteWirtschaftsReaktion',
    'legislaturErfolg',
    'wahlUeberHuerde',
    'spielziel',
    'media',
    'gesetzeSeitLetzterPflege',
    // Laufende Verfahren und Fristen: gingen beim Laden bisher verloren (Verfahren
    // hing danach dauerhaft bzw. war ohne Folgen beendet).
    'normenkontrollVerfahren', 'ausfertigungsVerfahren',
    // Mehrperspektiven-Urteil: Verlauf, Gegenfinanzierung, BVerfG-Ausgänge
    'urteilVerlauf', 'gegenfinanzierungWahl', 'normenkontrollUrteile',
    'verfassungsgerichtAktiv', 'verfassungsgerichtVerfahrenBisMonat', 'verfassungsgerichtPolitikfeldIds', 'verfassungsgerichtPausiert',
    'sachverstaendigenrat', 'halbzeitBilanz',
    // Einmal-Flags und Cooldowns: ohne Persistenz per Neuladen zurücksetzbar
    'vertrauensfrageGestellt', 'vorgezogeneNeuwahl', 'misstrauensvotumAbgewendet', 'letzteRegierungserklaerungMonat', 'letzteFraktionssitzungMonat',
    'extremismusWarnung', 'bverfgVorwarnung',
    'charGespraechCooldowns', 'eventCooldowns', 'steuerquoteAktionJahr',
    // Haushalt: Konjunktur-Lag beschlossener Gesetze und Gegenfinanzierungs-Kopplungen
    'gesetzBeschlossenMonat', 'konjunkturBereitsAngewendet', 'gekoppelteGesetze',
    // Verläufe (Wahlkampf, SVR-Gutachten, dynamische Events, Agenda-Tracking, Charts)
    'approvalHistory', 'kpiHistory', 'haushaltSaldoHistory',
  ] as const;
  for (const key of optionalKeys) {
    const v = get(key, undefined);
    if (v !== undefined && v !== null) {
      (validated as unknown as Record<string, unknown>)[key] = v;
    }
  }

  const MAX_AGENDA_IDS = 12;
  const MAX_ID_LEN = 80;
  const sanitizeAgendaIds = (raw: unknown): string[] | undefined => {
    if (!Array.isArray(raw)) return undefined;
    const out: string[] = [];
    for (const x of raw) {
      if (typeof x !== 'string' || x.length === 0 || x.length > MAX_ID_LEN) continue;
      if (x === '__proto__' || x === 'constructor' || x === 'prototype') continue;
      out.push(x);
      if (out.length >= MAX_AGENDA_IDS) break;
    }
    return out.length ? out : undefined;
  };
  const sa = sanitizeAgendaIds(get('spielerAgenda', undefined));
  const ka = sanitizeAgendaIds(get('koalitionsAgenda', undefined));
  if (sa) (validated as GameState).spielerAgenda = sa;
  if (ka) (validated as GameState).koalitionsAgenda = ka;

  // Komplexitätsstufe des Spielstands (steuert u. a. migrateGameState, Bundesrat-Gewichtung,
  // Misstrauensvotum) — fehlte sie, galt nach dem Laden stets Stufe 4.
  const complexityRaw = Number(get('complexity', undefined));
  if (Number.isFinite(complexityRaw)) validated.complexity = clamp(Math.round(complexityRaw), 1, 4);

  // Laufender Vermittlungsausschuss (Frist-Monat, vorab gewürfelter Ausgang bzw. anrufende
  // BR-Fraktion je Gesetz-ID, #276) — nur geprüft übernehmen, nicht über optionalKeys
  const vermittlungAktiv = sanitizeVermittlungAktiv(get('vermittlungAktiv', undefined));
  if (vermittlungAktiv) {
    validated.vermittlungAktiv = vermittlungAktiv;
    const vermittlungAusgang = sanitizeVermittlungAusgang(get('vermittlungAusgang', undefined), vermittlungAktiv);
    if (vermittlungAusgang) validated.vermittlungAusgang = vermittlungAusgang;
    const vermittlungAnrufer = sanitizeVermittlungAnrufer(get('vermittlungAnrufer', undefined), vermittlungAktiv);
    if (vermittlungAnrufer) validated.vermittlungAnrufer = vermittlungAnrufer;
  }

  // #475: Startwerte der „steigern“-Ziele — nur geprüft übernehmen (Werte 0–100)
  const startwerteRaw = get('agendaStartwerte', undefined) as
    | { milieus?: Record<string, number>; verbaende?: Record<string, number> }
    | undefined;
  if (startwerteRaw && typeof startwerteRaw === 'object' && !Array.isArray(startwerteRaw)) {
    validated.agendaStartwerte = {
      milieus: clampRecord0_100(startwerteRaw.milieus),
      verbaende: clampRecord0_100(startwerteRaw.verbaende),
    };
  }

  // #244: Content-Version des Spielstands — nur kurze Strings übernehmen
  // (Hex-Hash oder 'offline'), alles andere gilt als „unbekannt“.
  const contentVersion = get('contentVersion', undefined);
  if (typeof contentVersion === 'string' && contentVersion.length > 0 && contentVersion.length <= 64) {
    validated.contentVersion = contentVersion;
  }

  const moderierteRunde = validiereRunde(get('moderierteRunde', undefined));
  if (moderierteRunde) validated.moderierteRunde = moderierteRunde;

  // #482: Grund des Spielendes — nur bekannte Werte übernehmen (Whitelist),
  // fehlender/ungültiger Wert = altes Verhalten (Wahlnacht-Ansicht).
  const spielendeGrund = get('spielendeGrund', undefined);
  if (typeof spielendeGrund === 'string' && VALID_SPIELENDE_GRUENDE.has(spielendeGrund)) {
    validated.spielendeGrund = spielendeGrund as SpielendeGrund;
  }

  return validated as GameState;
}

/**
 * Migriert ältere Spielstände: zust.arbeit/mitte/prog → milieuZustimmung.
 * arbeit → soziale_mitte, prekaere; mitte → buergerliche_mitte, leistungstraeger; prog → postmaterielle
 */
export function migrateGameState(state: GameState): GameState {
  let result = state;
  if (!state.milieuZustimmung || Object.keys(state.milieuZustimmung).length === 0) {
    const zust = state.zust;
    const milieuZustimmung: Record<string, number> = {};
    milieuZustimmung['soziale_mitte'] = zust.arbeit;
    milieuZustimmung['prekaere'] = zust.arbeit;
    milieuZustimmung['buergerliche_mitte'] = zust.mitte;
    milieuZustimmung['leistungstraeger'] = zust.mitte;
    milieuZustimmung['postmaterielle'] = zust.prog;
    milieuZustimmung['etablierte'] = zust.mitte;
    milieuZustimmung['traditionelle'] = zust.mitte;
    result = {
      ...state,
      milieuZustimmung,
      verbandsBeziehungen: state.verbandsBeziehungen ?? {},
      politikfeldDruck: state.politikfeldDruck ?? {},
      politikfeldLetzterBeschluss: state.politikfeldLetzterBeschluss ?? {},
      ministerialCooldowns: state.ministerialCooldowns ?? {},
      aktiveMinisterialInitiative: state.aktiveMinisterialInitiative ?? null,
      eu: state.eu ?? undefined,
    };
  }
  if (!result.haushalt) {
    result = { ...result, haushalt: createInitialHaushalt(result) };
  }
  const cxM = result.complexity ?? 4;
  if (featureActive(cxM, 'wirtschaftssektoren') && !result.wirtschaft) {
    result = { ...result, wirtschaft: createInitialWirtschaft() };
  }
  if (result.medienKlima == null) {
    result = { ...result, medienKlima: MEDIEN_KLIMA_DEFAULT };
  }
  // SMA-390: fehlende Akteure anlegen, Index an gespeichertes medienKlima anbinden
  const cx = result.complexity ?? 4;
  if (featureActive(cx, 'medien_akteure_2') && (!result.medienAkteure || Object.keys(result.medienAkteure).length === 0)) {
    const bundle = { medienAkteureContent: DEFAULT_MEDIEN_AKTEURE } as ContentBundle;
    let ma = initMedienAkteureFromContent(bundle, cx);
    ma = kalibriereMedienAkteureZuIndex(ma, bundle, cx, result.medienKlima ?? MEDIEN_KLIMA_DEFAULT);
    result = { ...result, medienAkteure: ma, medienKlima: berechneMedianklima({ ...result, medienAkteure: ma }) };
  }
  // SMA-412: alte Spielstände ohne Verlauf — Startpunkt für Chart (nach finalem medienKlima)
  if (!result.medienKlimaHistory?.length) {
    result = { ...result, medienKlimaHistory: [result.medienKlima ?? MEDIEN_KLIMA_DEFAULT] };
  }
  // SMA-409: bestehende Verläufe normalisieren (Floats aus älteren Saves)
  if (result.medienKlimaHistory?.length) {
    result = {
      ...result,
      medienKlimaHistory: result.medienKlimaHistory.map((v) => roundMedienKlimaIndex(v)),
    };
  }
  if (!result.opposition) {
    result = { ...result, opposition: { staerke: 40, aktivesThema: null, letzterAngriff: 0 } };
  }
  if (!result.spielerPartei) {
    const sdp = SPIELBARE_PARTEIEN.find((p) => p.id === 'sdp');
    if (sdp) {
      result = {
        ...result,
        spielerPartei: { id: sdp.id, kuerzel: sdp.kuerzel, farbe: sdp.farbe, name: sdp.name },
      };
    }
  }
  // Grüne: Schlüsselthemen sind Politikfelder statt der Gesetz-IDs 'ee'/'bp' — erfüllte
  // Themen alter Spielstände übertragen.
  if (result.koalitionspartner?.id === 'gp' || (result.koalitionspartner?.id as string) === 'gruene') {
    const alt: Record<string, string> = { ee: 'umwelt_energie', bp: 'bildung_forschung' };
    const erfuellt = result.koalitionspartner!.schluesselthemenErfuellt ?? [];
    if (erfuellt.some((t) => t in alt)) {
      result = {
        ...result,
        koalitionspartner: {
          ...result.koalitionspartner!,
          schluesselthemenErfuellt: [...new Set(erfuellt.map((t) => alt[t] ?? t))],
        },
      };
    }
  }
  if ((result.koalitionspartner?.id as string) === 'gruene') {
    const kp = result.koalitionspartner!;
    result = {
      ...result,
      koalitionspartner: {
        id: 'gp',
        beziehung: kp.beziehung ?? 50,
        // #483: Score ist eine Abweichung (0 = vertragstreu)
        koalitionsvertragScore: kp.koalitionsvertragScore ?? 0,
        schluesselthemenErfuellt: kp.schluesselthemenErfuellt ?? [],
      },
    };
  }
  // #475: Spielstände vor den „steigern“-Zielen kennen ihre Startwerte nicht — Bezug ist
  // dann der Stand beim Laden (sonst wäre das Ziel gegen 0 schon erfüllt).
  if (!result.agendaStartwerte) {
    result = withAgendaStartwerte(result);
  }
  // SMA-320: View-Migration land->laender, kommune->kommunen
  const viewMap: Record<string, 'laender' | 'kommunen'> = { land: 'laender', kommune: 'kommunen' };
  if (result.view && viewMap[result.view as string]) {
    result = { ...result, view: viewMap[result.view as string] };
  }
  if (!VALID_VIEWS.has(result.view)) {
    result = { ...result, view: 'agenda' };
  }
  if (!result.kanzlerGeschlecht) {
    result = { ...result, kanzlerGeschlecht: 'sie' as const };
  }

  // SMA-502: ältere/fehlerhafte Serialisierungen (Arrays statt Aggregate/Zähler)
  result = migrateAgendaHistoryFields(result);

  // Issue #223 Phase 1: MediaState aus flachen Feldern ableiten (idempotent)
  if (!result.media) {
    result = { ...result, media: buildMediaState(result) };
  }

  return result;
}

function migrateAgendaHistoryFields(state: GameState): GameState {
  let s = state;

  const rawMilieu = s.milieuHistory as unknown;
  if (rawMilieu && typeof rawMilieu === 'object' && !Array.isArray(rawMilieu)) {
    const out: Record<string, MilieuHistoryStats> = {};
    for (const [k, v] of Object.entries(rawMilieu as Record<string, unknown>)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      if (Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === 'number' && Number.isFinite(x))) {
        const arr = v as number[];
        out[k] = {
          min: Math.min(...arr),
          max: Math.max(...arr),
          sum: arr.reduce((a, b) => a + b, 0),
          months: arr.length,
        };
      } else if (
        v &&
        typeof v === 'object' &&
        !Array.isArray(v) &&
        typeof (v as { min?: unknown }).min === 'number' &&
        typeof (v as { max?: unknown }).max === 'number' &&
        typeof (v as { sum?: unknown }).sum === 'number' &&
        typeof (v as { months?: unknown }).months === 'number'
      ) {
        const o = v as MilieuHistoryStats;
        out[k] = {
          min: Math.max(0, Math.min(100, o.min)),
          max: Math.max(0, Math.min(100, o.max)),
          sum: o.sum,
          months: Math.max(0, Math.floor(o.months)),
        };
      }
    }
    if (Object.keys(out).length > 0) {
      s = { ...s, milieuHistory: out };
    }
  }

  const mb = s.medienklimaBelowMonths as unknown;
  if (Array.isArray(mb)) {
    const nums = mb.filter((x): x is number => typeof x === 'number' && Number.isFinite(x));
    let count = 0;
    if (nums.length === mb.length && nums.length > 0) {
      const onlyFlags = nums.every((x) => x === 0 || x === 1);
      if (onlyFlags) {
        count = nums.reduce<number>((acc, x) => acc + x, 0);
      } else {
        count = nums.filter((x) => x < AGENDA_TRACKING_MEDIENKLIMA_SCHWELLE).length;
      }
    }
    s = { ...s, medienklimaBelowMonths: count };
  }

  const cmh = s.charMoodHistory as unknown;
  if (cmh && typeof cmh === 'object' && !Array.isArray(cmh)) {
    const out: Record<string, number> = {};
    for (const [id, v] of Object.entries(cmh as Record<string, unknown>)) {
      if (id === '__proto__' || id === 'constructor' || id === 'prototype') continue;
      if (Array.isArray(v)) {
        const moods = v.filter((x): x is number => typeof x === 'number' && Number.isFinite(x));
        out[id] = moods.filter((m) => m <= AGENDA_TRACKING_CHAR_MOOD_MAX).length;
      } else if (typeof v === 'number' && Number.isFinite(v)) {
        out[id] = Math.max(0, Math.floor(v));
      }
    }
    if (Object.keys(out).length > 0) {
      s = { ...s, charMoodHistory: out };
    }
  }

  const kbl = s.koalitionsbeziehungLegislatur as unknown;
  if (kbl && typeof kbl === 'object' && !Array.isArray(kbl)) {
    const sum = Number((kbl as { sum?: unknown }).sum);
    const months = Number((kbl as { months?: unknown }).months);
    if (Number.isFinite(sum) && Number.isFinite(months)) {
      s = {
        ...s,
        koalitionsbeziehungLegislatur: {
          sum: Math.max(0, sum),
          months: Math.max(0, Math.floor(months)),
        },
      };
    }
  }

  return s;
}
