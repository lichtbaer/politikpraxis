/** GameState, ContentBundle, and related compound types. */

import type { Approval, EngineDiagnosticEntry, Ideologie, KPI, LogEntry, PendingEffect, SpeedLevel, TickLogEntry, ViewName, ZustOffsets } from './common';
import type { AgendaZielContent, KoalitionsZielContent } from './agenda';
import type { AgendaStatus, Character, MinisterAgendaState } from './character';
import type { EingebrachteGesetz, GesetzProjekt, GesetzRelation, Law, SteuerContent } from './law';
import type { EventNamespace, GameEvent, MedienEventContent } from './event';
import type {
  BundesratFraktion,
  BundesratLand,
  EUEventContent,
  KoalitionspartnerContent,
  KoalitionspartnerParteiId,
  KoalitionspartnerState,
  Milieu,
  MinisterialInitiative,
  OppositionState,
  Politikfeld,
  SpielerParteiState,
  Verband,
  BundeslandContent,
} from './politics';
import type { MedienAkteurContent } from '../../data/defaults/medienAkteure';
import type { MonatsDiff } from './monatszusammenfassung';
import type { WirtschaftsState } from './wirtschaft';
import type { ModerierteRundeState } from '../moderierteRunde';

/** #462: Rechtsform einer EU-Route — Richtlinie (mit Umsetzungsfrist) oder Verordnung (unmittelbar) */
export type EURechtsform = 'richtlinie' | 'verordnung';

/** EU-Substate (SMA-269): Klima, Ratsvorsitz, Ausweichroute, Umsetzungsfristen */
export interface EUState {
  klima: Record<string, number>;
  klimaSperre: Record<string, number>;
  ratsvorsitz: boolean;
  ratsvorsitzStartMonat: number;
  ratsvorsitzPrioritaeten: string[];
  umsetzungsfristen: {
    gesetzId: string;
    feldId: string;
    fristMonat: number;
    umgesetzt: boolean;
    /**
     * #539: Umsetzung ist Spieleraktion (ab Stufe 3, `eu_reaktiv`). Die Wirkung ist dann
     * noch nicht eingeplant, sondern wird erst mit `umsetzenRichtlinie` geplant.
     * Fehlt in Altständen und auf Stufe 2 (dort automatische Umsetzung).
     */
    manuell?: boolean;
    /** #539: Anteil der Gesetzeswirkung (Ebenenwechsel, ggf. verwässert), geplant bei Umsetzung */
    effektAnteil?: number;
    /** #539: Monat der Umsetzung */
    umgesetztMonat?: number;
    /**
     * #539: Stufe des Vertragsverletzungsverfahrens: 0 = keins, 1 = Mahnschreiben,
     * 2 = begründete Stellungnahme, 3 = EuGH-Urteil mit Zwangsgeld bis zur Umsetzung.
     */
    verfahrensStufe?: 0 | 1 | 2 | 3;
  }[];
  foerdermittelBeantragt: string[];
  aktiveRoute: {
    gesetzId: string;
    phase: 1 | 2 | 3;
    startMonat: number;
    dauer: number;
    erfolgschance: number;
    verwässert: boolean;
    /** Fehlt in Spielständen vor #462 → Richtlinie */
    rechtsform?: EURechtsform;
  } | null;
}

/** Schuldenbremsen-Status */
export type SchuldenbremsenStatus = 'inaktiv' | 'ausgeglichen' | 'grenzwertig' | 'verletzt_mild' | 'verletzt_stark';

/** Haushalt-Objekt im GameState (SMA-268) */
export interface Haushalt {
  einnahmen: number;
  pflichtausgaben: number;
  laufendeAusgaben: number;
  spielraum: number;
  saldo: number;
  saldoKumulativ: number;
  konjunkturIndex: number;
  steuerpolitikModifikator: number;
  investitionsquote: number;
  schuldenbremseAktiv: boolean;
  haushaltsplanMonat: number;
  haushaltsplanBeschlossen: boolean;
  planPrioritaeten: string[];
  schuldenbremseSpielraum?: number;
  einnahmen_basis?: number;
}

/** Aktives Strukturevent (z.B. Haushaltsdebatte) */
export interface AktivesStrukturEvent {
  type: 'haushaltsdebatte';
  ausgangslage: 'ueberschuss' | 'ausgeglichen' | 'defizit';
  phase: number;
  verfuegbarePrioritaeten: string[];
  gewaehlePrioritaeten: string[];
}

/** SMA-390: Laufender Zustand eines Medienakteurs */
export interface MedienAkteurState {
  stimmung: number;
  reichweite: number;
}

/** SMA-392: Temporärer Stimmungs-Buff (z. B. Boulevard/Social-Aktion), bis einschließlich bisMonat */
export interface MedienAkteurBuffState {
  stimmung: number;
  bisMonat: number;
}

/**
 * MediaState — Issue #223 Phase 1.
 * Alle neuen Medienklima/Akteure-Felder kommen hierher, nicht flach in GameState.
 * Befüllt durch createInitialMedia() und migrateGameState().
 * Flache GameState-Felder (medienKlima, medienAkteure, …) bleiben für die Adapter-Phase
 * erhalten und sind als @deprecated markiert.
 */
export interface MediaState {
  /** Globaler Medienklima-Index 0–100 (SMA-277) */
  klima: number;
  /** Plurales Medienökosystem (SMA-390, Stufe 2+) */
  akteure?: Record<string, MedienAkteurState>;
  /** Letzter Monat je Medien-Aktion für Cooldown (SMA-390/392) */
  aktionenGenutzt?: Record<string, number>;
  /** Additive Stimmungs-Buffs mit Ablaufmonat (SMA-392) */
  akteurBuffs?: Record<string, MedienAkteurBuffState>;
  /** Verlauf des Medienklima-Index (ein Wert pro Monat) */
  klimaHistory?: number[];
  /** Monat des letzten Skandals */
  letzterSkandal?: number;
  /** Letzter Monat mit Pressemitteilung (1×/Monat-Limit) */
  letztesPressemitteilungMonat?: number;
  /** SMA-278/Wahlkampf: Medienoffensive einmalig genutzt */
  offensiveGenutzt?: boolean;
  /** SMA-502: Monate mit Medienklima unter Agenda-Schwelle */
  klimaBelowMonths?: number;
}

/** SMA-502: Laufende Milieu-Zustimmung über die Legislatur (min/max/Ø) */
export interface MilieuHistoryStats {
  min: number;
  max: number;
  sum: number;
  months: number;
}

/**
 * #475: Werte bei Spielbeginn — Bezug für Agenda-Ziele „… steigern“
 * (`milieu_zustimmung_steigern`, `verband_beziehung_steigern`).
 */
export interface AgendaStartwerte {
  milieus: Record<string, number>;
  verbaende: Record<string, number>;
}

/** SMA-502: Kumulierte Koalitionspartner-Beziehung (Summe/Monate → Ø = sum/months) */
export interface KoalitionsbeziehungLegislaturStats {
  sum: number;
  months: number;
}

/** SMA-505: Gesamtnote der Legislatur-Bilanz (100 Punkte, Schwellen wie Ticket) */
export type LegislaturBilanzNote = 'A' | 'B' | 'C' | 'D' | 'F';

/** Legislatur-Bilanz (SMA-278) — berechnet ab Monat 43 für Wahlkampf */
export interface LegislaturBilanz {
  gesetzeBeschlossen: number;
  politikfelderAbgedeckt: number;
  haushaltsaldo: number;
  koalitionsvertragErfuellt: number;
  reformStaerke: 'stark' | 'moderat' | 'schwach';
  stabilitaet: 'stabil' | 'turbulent' | 'krise';
  wirtschaftsBilanz: 'positiv' | 'neutral' | 'negativ';
  medienbilanz: 'gut' | 'gemischt' | 'schlecht';
  kernthemen: string[];
  schwachstellen: string[];
  glaubwuerdigkeitsBonus: number;
  /** SMA-505: Reform-Tiefe aus History (Milieu-Impact, Gesetze) */
  reformTiefe?: 'tief' | 'mittel' | 'flach';
  /** SMA-505: Koalitionslage aus Verlauf (Ø-Beziehung, Vertrag) */
  koalitionsBilanz?: 'harmonisch' | 'angespannt' | 'kritisch';
  /** SMA-505: nur bei Spielende (Monat 48) gesetzt */
  bilanzPunkte?: number;
  bilanzNote?: LegislaturBilanzNote;
  /** SMA-505: optional Aufschlüsselung für Analytics/UI */
  bilanzPunkteDetail?: {
    gesetze: number;
    politikfelder: number;
    haushalt: number;
    stabilitaet: number;
    koalition: number;
    zusammenhalt: number;
    reformTiefe: number;
  };
}

/**
 * #560: Eine Entscheidung bei einem Ereignis mit mindestens zwei Optionen. Titel und Option sind
 * Momentaufnahmen, weil dynamische Ereignisse (z. B. Initiativen zu einem Gesetz) später nicht
 * mehr rekonstruierbar sind. Sind sie leer, liegt der Text in der Übersetzung unter
 * `<namespace>.<eventId>`.
 */
export interface EventEntscheidung {
  monat: number;
  eventId: string;
  namespace: EventNamespace;
  titel: string;
  /** Position der gewählten Option in `GameEvent.choices` */
  optionIndex: number;
  optionKey?: string;
  option: string;
  lawId?: string;
}

/**
 * Mehrperspektiven-Urteil: Verlauf je Gesetz, den das historische Urteil auswertet
 * (gepflegt von `aktualisiereUrteilVerlauf` in `core/urteil.ts`).
 */
export interface UrteilGesetzVerlauf {
  /** Monat, in dem das Gesetz erstmals als beschlossen beobachtet wurde */
  beschlossenMonat?: number;
  /** Blockade-Episoden vor dem Beschluss (Bundestag/Bundesrat verfehlt, BR-Einspruch) */
  blockaden: number;
  /** Interner Merker für die Episodenzählung: war beim letzten Blick blockiert */
  blockiert?: boolean;
  /** #562: Beginn der letzten Blockade-Episode (nur für die Nachbesprechung) */
  letzteBlockadeMonat?: number;
  /** #562: Monat, in dem ein BVerfG-Urteil erstmals beobachtet wurde (nur für die Nachbesprechung) */
  verfassungsurteilMonat?: number;
}

/** Ergebnis einer Normenkontrolle (BVerfG); `teilweise_nachgebessert` = rechtzeitig repariert */
export type NormenkontrollUrteil = 'konform' | 'teilweise' | 'teilweise_nachgebessert' | 'widrig';

/** Gewählte Gegenfinanzierung eines Gesetzes (Schlüssel wie `GegenfinanzierungsOption.key`) */
export type GegenfinanzierungsWahl = 'ministerium_kuerzen' | 'schulden' | 'steuergesetz' | 'ueberschuss';

/** Die vier Kriterien des historischen Urteils, je 0–25 Punkte (Summe = urteilPunkte) */
export interface UrteilTeilpunkte {
  wirksamkeit: number;
  soliditaet: number;
  legitimation: number;
  kohaerenz: number;
}

/** Zahlen hinter den Teilpunkten — für kurze Erklärtexte in der Auswertung */
export interface UrteilDetail {
  /** Beschlossene Gesetze, deren Wirkung bis Legislaturende eingetreten ist */
  wirksamEingetreten: number;
  gesetze: number;
  /** Teilwerte der Solidität vor Aussagekraft-Dämpfung (Finanzierung 0–12, Schuldenbremse 0–8, Verfassung 0–5) */
  finanzierung: number;
  schuldenbremse: number;
  verfassung: number;
  /** Vom BVerfG ganz oder teilweise gekippte Gesetze (ohne Nachbesserung) */
  gekippt: number;
  /** Gesetze ohne Umweg beschlossen (kein Vermittlungsausschuss, Ebenenwechsel, Einspruch, Blockade) */
  glattBeschlossen: number;
  /** Gesetze, die zur eigenen Agenda oder zum Koalitionsvertrag passen */
  agendaTreu: number;
  /** Dämpfung von Solidität/Legitimation/Kohärenz bei wenigen Gesetzen (0.5–1) */
  aussagekraft: number;
  /** @deprecated #526: nur in Altständen (Dämpfung durch Defizit am Legislaturende), wird nicht mehr berechnet oder angezeigt */
  haushaltsFaktor?: number;
  /** Rohsumme der Teilpunkte vor der Staffelung (urteilKurve); fehlt in Altständen */
  summe?: number;
}

/** SMA-499: Gesamtbewertung aus Bilanz, Agenda, Urteil (± Wahl-Bonus/Malus) */
export interface SpielzielSnapshot {
  gesamtpunkte: number;
  gesamtnote: LegislaturBilanzNote;
  bilanzPunkte: number;
  agendaPunkte: number;
  urteilPunkte: number;
  /** Wahl-Bonus (positiv) bzw. -Malus (negativ), siehe `berechneWahlbonus` */
  wahlbonus: number;
}

export interface SpielzielErgebnis extends SpielzielSnapshot {
  agendaSpielerErfuellt: number;
  agendaSpielerGesamt: number;
  agendaKoalitionErfuellt: number;
  agendaKoalitionGesamt: number;
  beschlosseneGesetzeUrteil: number;
  /** Mehrperspektiven-Urteil: Teilpunkte je Kriterium (fehlt bei älteren Spielständen / ohne Gesetze) */
  urteilTeilpunkte?: UrteilTeilpunkte | null;
  urteilDetail?: UrteilDetail | null;
}

/**
 * #482: Grund für das Spielende.
 * - `legislatur`: reguläres Legislaturende mit Wahl (Monat 48)
 * - `koalitionsbruch`: Koalitionsstabilität unter MIN_KOALITION_FORTGANG
 * - `partner_kuendigt`: Koalitionspartner kündigt (Beziehung < 15 über 3 Monate)
 * - `misstrauensvotum`: konstruktives Misstrauensvotum (Art. 67 GG) erfolgreich
 * - `vertrauensfrage`: Vertrauensfrage (Art. 68 GG) verloren
 * - `ruecktritt`: Rücktritt angesichts eines Misstrauensvotums
 * - `vorgezogene_neuwahl`: Vertrauensfrage gescheitert, Bundestag aufgelöst (Art. 68 GG) —
 *   wie `legislatur` ein Ende mit Wahl und regulärer Auswertung, nur vorzeitig (#459)
 */
export type SpielendeGrund =
  | 'legislatur'
  | 'koalitionsbruch'
  | 'partner_kuendigt'
  | 'misstrauensvotum'
  | 'vertrauensfrage'
  | 'ruecktritt'
  | 'vorgezogene_neuwahl';

export interface GameState {
  month: number;
  speed: SpeedLevel;
  speedBeforePause?: SpeedLevel;
  pk: number;
  pkVerbrauchtGesamt?: number;
  skandaleGesamt?: number;
  view: ViewName;

  kpi: KPI;
  kpiStart?: KPI;
  kpiPrev: KPI | null;
  tickLog: TickLogEntry[];
  /** Strukturierte Engine-Diagnostik — abgefangene Systemfehler mit Monat, Phase und Systemname */
  engineDiagnostics?: EngineDiagnosticEntry[];
  zust: Approval;
  /** Persistente Segment-Offsets (Medienkampagne, Start-Ausrichtung) — klingen monatlich ab */
  zustOffsets?: ZustOffsets;
  coalition: number;
  /**
   * SMA-268: Zähler für Gesetze, die in Folge eingebracht wurden, ohne dass seither eine
   * Pflege-Aktion (Koalitionsrunde, Kabinettsgespräch, Verbandsgespräch, Prioritätsgespräch,
   * Ländergipfel) stattfand. Ab GESETZESSTAU_SCHWELLE greift ein Koalitions-/Kabinetts-Malus
   * beim Einbringen ("Gesetzesstau") — reines Durchpeitschen ohne Systempflege wird so teurer.
   */
  gesetzeSeitLetzterPflege?: number;

  chars: Character[];
  /** SMA-500: vom Spieler gewählte Agenda-Ziel-IDs (Content-Referenzen) */
  spielerAgenda?: string[];
  /** SMA-500: aktive Koalitions-Ziel-IDs */
  koalitionsAgenda?: string[];
  /** #475: Milieu-/Verbandswerte bei Spielbeginn (Bezug der „steigern“-Ziele) */
  agendaStartwerte?: AgendaStartwerte;
  gesetze: Law[];
  eingebrachteGesetze?: EingebrachteGesetz[];
  bundesrat: BundesratLand[];
  bundesratFraktionen: BundesratFraktion[];
  /** SMA-395: Beziehung 0–100 je Land-ID (BY, NW, …) */
  landBeziehungen?: Record<string, number>;
  /** SMA-395: Nach BR-Beschluss einmalig zu prüfendes Land-Event */
  pendingBundesratLandEvent?: string;

  activeEvent: GameEvent | null;
  /** #560: Entscheidungen des Spielers bei Ereignissen, älteste zuerst (für die Nachbesprechung) */
  eventEntscheidungen?: EventEntscheidung[];
  firedEvents: string[];
  /** SMA-394: IDs dynamisch ausgelöster Events (zusätzlich zu firedEvents für Kompatibilität) */
  ausgeloesteEvents?: string[];
  firedCharEvents: string[];
  firedBundesratEvents: string[];
  firedKommunalEvents?: string[];
  eventCooldowns?: Record<string, number>;

  pending: PendingEffect[];

  log: LogEntry[];
  ticker: string;

  /** Seed für den deterministischen PRNG (Mulberry32). Einmalig bei Spielstart gesetzt. */
  rngSeed: number;
  /** #563: Einstellungen der moderierten Runde; fehlt in normalen Partien. */
  moderierteRunde?: ModerierteRundeState;
  /**
   * #244: Content-Version (`GET /api/content/version`), mit der das Spiel begonnen
   * wurde — `'offline'` beim gebündelten Fallback-Content. Einmalig bei Spielstart
   * gesetzt; weicht sie beim Laden vom aktuellen Content ab, warnt das Spiel.
   * Fehlt bei älteren Spielständen.
   */
  contentVersion?: string;

  gameOver: boolean;
  won: boolean;
  /**
   * #482: Warum das Spiel endete — wird an jeder Stelle gesetzt, die `gameOver` setzt.
   * `'legislatur'` = reguläres Ende mit Wahl (Monat 48), `'vorgezogene_neuwahl'` = vorzeitige
   * Wahl nach gescheiterter Vertrauensfrage (#459); alle anderen Werte = Regierung
   * vorzeitig gestürzt (keine Wahl). Fehlt bei laufenden Spielen und älteren Spielständen.
   */
  spielendeGrund?: SpielendeGrund;
  /** SMA-499: Erfolg nach dreistufigem Spielziel (unabhängig von reiner Wahlhürde) */
  legislaturErfolg?: boolean;
  /** Wahlergebnis hat die konfigurierte Hürde überschritten (für Achievements / Text) */
  wahlUeberHuerde?: boolean;
  /** SMA-499: Auswertung Bilanz / Agenda / Urteil / Wahlbonus */
  spielziel?: SpielzielErgebnis | null;
  electionThreshold?: number;
  lowApprovalMonths?: number;
  misstrauensvotumAbgewendet?: boolean;
  complexity?: number;
  koalitionspartner?: KoalitionspartnerState;
  koalitionsvertragProfil?: Ideologie;
  milieuZustimmung?: Record<string, number>;
  milieuZustimmungHistory?: Record<string, number[]>;
  /** SMA-502: Aggregierte Zustimmung je Milieu über die Legislatur */
  milieuHistory?: Record<string, MilieuHistoryStats>;
  milieuGesetzReaktionen?: Record<string, { gesetzId: string; delta: number }[]>;
  verbandsBeziehungen?: Record<string, number>;
  /** SMA-405: zuletzt aus Wirtschaftssektor ausgelöste Verbands-Anpassung (Anzeige Verbände-Tab) */
  verbandsLetzteWirtschaftsReaktion?: Record<
    string,
    {
      sektor_id: string;
      sektor_name_de: string;
      zustand: number;
      monat: number;
      /** z. B. Haushaltssaldo statt Sektorzustand 0–100 */
      kontext_de?: string;
    }
  >;
  partnerPrioGesetz?: { gesetzId: string; bisMonat: number };
  /** SMA-403: Nach Koalitionsverhandlung (15 PK) darf ein veto-pflichtiges Gesetz einmal eingebracht werden */
  partnerWiderstandVetoFreigabeGesetzId?: string;
  /** SMA-403: UI-Modal für Partner-Widerstand vor Einbringen */
  pendingPartnerWiderstand?: {
    lawId: string;
    framingKey?: string | null;
    intensitaet: 'hinweis' | 'widerstand' | 'veto';
    koalitionsMalus: number;
    partnerId: KoalitionspartnerParteiId;
  };
  btStimmenBonus?: { pct: number; bisMonat: number };
  koalitionsbruchSeitMonat?: number;
  politikfeldDruck?: Record<string, number>;
  politikfeldLetzterBeschluss?: Record<string, number>;
  ministerialCooldowns?: Record<string, number>;
  aktiveMinisterialInitiative?: { initId: string; charId: string; gesetzId: string } | null;
  ministerAgenden?: Record<string, MinisterAgendaState>;
  aktiveMinisterAgenda?: { charId: string; status: AgendaStatus } | null;
  eu?: EUState;
  /**
   * Konvention: Neue domänenspezifische Felder kommen in den zugehörigen Substate
   * (media, politics, economy, …), nicht flach in GameState.
   * Flache Felder werden schrittweise deprecated (#223).
   */
  media?: MediaState;
  haushalt?: Haushalt;
  lehmannUltimatumBeschleunigt?: boolean;
  lehmannSparvorschlagAktiv?: boolean;
  aktivesStrukturEvent?: AktivesStrukturEvent | null;
  gesetzProjekte?: Record<string, GesetzProjekt>;
  staedtebuendnisBisMonat?: number;
  kommunalKonferenzJahr?: number;
  vorstufeBonusMonate?: Record<string, number>;
  wahlkampfAktiv?: boolean;
  wahlkampfAktionenGenutzt?: number;
  lastRandomEventMonth?: number;
  legislaturBilanz?: LegislaturBilanz | null;
  /** #274: Halbzeitbilanz (Monat 24) — dieselbe Bilanz-Struktur wie am Legislaturende, für die Midterm-Auswertung. */
  halbzeitBilanz?: LegislaturBilanz | null;
  wahlkampfBotschaften?: string[];
  tvDuellAbgehalten?: boolean;
  tvDuellGewonnen?: boolean | null;
  /** @deprecated use state.media.klima */
  medienKlima?: number;
  /** @deprecated use state.media.akteure — SMA-390: plurales Medienökosystem (Stufe 2+) */
  medienAkteure?: Record<string, MedienAkteurState>;
  /** @deprecated use state.media.aktionenGenutzt — SMA-390/392: letzter Monat je Medien-Aktion (Cooldown 3 Monate) */
  medienAktionenGenutzt?: Record<string, number>;
  /** @deprecated use state.media.akteurBuffs — SMA-392: additive Stimmungs-Buffs mit Ablaufmonat */
  medienAkteurBuffs?: Record<string, MedienAkteurBuffState>;
  /** @deprecated use state.media.klimaHistory */
  medienKlimaHistory?: number[];
  /** @deprecated use state.media.klimaBelowMonths — SMA-502: Anzahl Monate mit Medienklima unter Agenda-Schwelle */
  medienklimaBelowMonths?: number;
  /** @deprecated use state.media.letzterSkandal */
  letzterSkandal?: number;
  /** @deprecated use state.media.letztesPressemitteilungMonat */
  letztesPressemitteilungMonat?: number;
  opposition?: OppositionState;
  bundestagTabHinweisGezeigt?: boolean;
  extremismusWarnung?: boolean;
  bverfgVorwarnung?: boolean;
  verfassungsgerichtAktiv?: boolean;
  verfassungsgerichtVerfahrenBisMonat?: number;
  verfassungsgerichtPolitikfeldIds?: string[];
  verfassungsgerichtPausiert?: boolean;
  gesetzBTStimmen?: Record<string, number>;
  spielerPartei?: SpielerParteiState;
  kanzlerName?: string;
  kanzlerGeschlecht?: 'sie' | 'er' | 'they';
  wahlprognose?: number;
  /** @deprecated use state.media.offensiveGenutzt */
  medienoffensiveGenutzt?: boolean;
  steuerquoteAktionJahr?: number;
  gekoppelteGesetze?: Record<string, string[]>;
  gesetzBeschlossenMonat?: Record<string, number>;
  konjunkturBereitsAngewendet?: Record<string, true>;
  pendingGegenfinanzierung?: {
    gesetzId: string;
    optionen: Array<{
      key: string;
      label_de: string;
      verfuegbar: boolean;
      verfuegbar_grund?: string;
      suboptionen?: Array<{ ressort?: string; gesetzId?: string; kosten_einsparung?: number; einnahmeeffekt?: number }>;
    }>;
    kosten: number;
    pkKosten: number;
    framingKey?: string;
    /** SMA-403: Nach „Trotzdem einbringen“ im Partner-Widerstand-Modal */
    partnerWiderstandConfirmed?: boolean;
    partnerWiderstandKoalitionsMalus?: number;
    /** Unterstützte Ministerial-Initiative: Die Auswahl schließt deren Ereignis ab */
    ministerialInitiative?: boolean;
  };
  wahlergebnis?: number;
  charGespraechCooldowns?: Record<string, number>;
  /** SMA-502: Zähler je Char-ID — Monate mit Mood ≤ Schwellenwert */
  charMoodHistory?: Record<string, number>;
  /** SMA-502: Kumulierte Partner-Beziehung (Ø = sum/months) */
  koalitionsbeziehungLegislatur?: KoalitionsbeziehungLegislaturStats;
  approvalHistory?: number[];
  kpiHistory?: { al: number[]; hh: number[]; gi: number[]; zf: number[] };
  haushaltSaldoHistory?: number[];
  /** SMA-394: letzte Monatswerte Konjunkturindex (Haushalt) für Boom-Trigger */
  konjunkturIndexHistory?: number[];
  activeEventPool?: string[];
  unlockedLaws?: string[];
  pendingFollowups?: Array<{ eventId: string; triggerMonth: number }>;
  vermittlungAktiv?: Record<string, number>;
  /** Vorab ermittelter Ausgang je Gesetz-ID (SMA-276); fehlt ein Eintrag (z.B. alte Spielstände), gilt 'kompromiss' als Default */
  vermittlungAusgang?: Record<string, 'erfolg' | 'kompromiss' | 'scheitern'>;
  /**
   * #276: Vom Bundesrat angerufene Vermittlungsverfahren — Gesetz-ID → ID der anrufenden
   * BR-Fraktion. Für diese Verfahren wird der Ausgang erst bei Fristende ausgewürfelt.
   */
  vermittlungAnrufer?: Record<string, string>;
  letzteRegierungserklaerungMonat?: number;
  vertrauensfrageGestellt?: boolean;
  /**
   * #459: Vertrauensfrage gescheitert, der Bundespräsident hat den Bundestag aufgelöst.
   * Der nächste `checkGameEnd` mit Content führt die vorgezogene Wahl durch.
   */
  vorgezogeneNeuwahl?: boolean;
  /** #526: Stand der realen Defizit-Folgen (Kritik, Stabilitätsrat, EU-Defizitverfahren) */
  defizitFolgen?: {
    letzteKritikMonat?: number;
    letzteKritikStufe?: 'keine' | 'mahnend' | 'deutlich' | 'scharf';
    letzterStabilitaetsratMonat?: number;
    letzteEUPruefungMonat?: number;
    /** 0 = kein Verfahren, 1 = eröffnet, 2 = verschärft */
    euDefizitverfahrenStufe?: number;
  };
  sachverstaendigenrat?: {
    naechstesGutachtenMonat: number;
    letztesErgebnis?: 'A' | 'B' | 'C' | 'D' | 'F';
    letzterMonat?: number;
  };
  letzteFraktionssitzungMonat?: number;
  /** Mehrperspektiven-Urteil: Verlauf je Gesetz-ID (Beschlussmonat, Blockaden) */
  urteilVerlauf?: Record<string, UrteilGesetzVerlauf>;
  /** Mehrperspektiven-Urteil: gewählte Gegenfinanzierung je Gesetz-ID (letzte Einbringung) */
  gegenfinanzierungWahl?: Record<string, GegenfinanzierungsWahl>;
  /** Mehrperspektiven-Urteil: Ausgang abgeschlossener Normenkontrollen je Gesetz-ID */
  normenkontrollUrteile?: Record<string, NormenkontrollUrteil>;
  normenkontrollVerfahren?: Array<{
    gesetzId: string;
    klagemonat: number;
    urteilMonat: number;
    spielerReaktion?: 'nachbesserung' | 'akzeptieren' | 'kritisieren';
  }>;
  /**
   * #458: Laufende Verfahren nach verweigerter Ausfertigung (Art. 82 GG): Nachbesserung
   * (Ausfertigung ab `bisMonat`) oder Organstreit vor dem BVerfG (Urteil in `bisMonat`).
   */
  ausfertigungsVerfahren?: Array<{
    gesetzId: string;
    art: 'nachbesserung' | 'organstreit';
    bisMonat: number;
  }>;
  /** SMA-396: Zusammenfassung des letzten abgeschlossenen Monats */
  letzterMonatsDiff?: MonatsDiff | null;
  /** SMA-404/405: Sektoren + Makroindikatoren (ab Komplexität 2) */
  wirtschaft?: WirtschaftsState;
}

export interface ContentBundle {
  characters: Character[];
  events: GameEvent[];
  charEvents: Record<string, GameEvent>;
  bundesratEvents?: GameEvent[];
  kommunalEvents?: GameEvent[];
  vorstufenEvents?: GameEvent[];
  laws: Law[];
  /** SMA-501: kuratierter Pool Spieler-Agenda-Ziele */
  agendaZiele?: AgendaZielContent[];
  /** SMA-501: Koalitionspartner-Ziele je Profil */
  koalitionsZiele?: KoalitionsZielContent[];
  bundesrat: BundesratLand[];
  bundesratFraktionen?: BundesratFraktion[];
  landBeziehungen?: Record<string, number>;
  /** SMA-395: optional für Merge in createInitialState */
  bundeslaender?: BundeslandContent[];
  koalitionspartner?: KoalitionspartnerContent;
  milieus?: Milieu[];
  politikfelder?: Politikfeld[];
  verbaende?: Verband[];
  ministerialInitiativen?: MinisterialInitiative[];
  euKlimaStartwerte?: { politikfeld_id: string; startwert: number }[];
  euEvents?: EUEventContent[];
  medienEvents?: MedienEventContent[];
  /** SMA-390: optional aus API; Fallback DEFAULT_MEDIEN_AKTEURE */
  medienAkteureContent?: MedienAkteurContent[];
  extremismusEvents?: GameEvent[];
  kommunalLaenderEvents?: GameEvent[];
  steuerEvents?: GameEvent[];
  gesetzRelationen?: Record<string, GesetzRelation[]>;
  steuern?: SteuerContent[];
  /** SMA-394: zustandsabhängige Events (nicht im Zufallspool) */
  dynamicEvents?: GameEvent[];
  scenario: {
    id: string;
    name: string;
    startMonth: number;
    startPK: number;
    startKPI: KPI;
    startCoalition: number;
  };
}
