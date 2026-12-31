/** Law-related types. */

import type { Ideologie } from './common';
import type { SektorEffekt } from './wirtschaft';

export interface LawEffects {
  hh?: number;
  zf?: number;
  gi?: number;
  al?: number;
}

/** Wie viel eines Gesetzes über eine Ausweichroute im Bundeshaushalt ankommt (Anteile 0–1) */
export interface HaushaltsWeg {
  /** Umgesetzter Teil des Gesetzes (gleicher Anteil wie bei den Gesetzeseffekten) */
  wirkung: number;
  /** Anteil des Bundes an Kosten und Einnahmen, der Rest liegt bei Ländern/Kommunen */
  bund: number;
  /** Von der EU übernommener Anteil der Ausgaben */
  kofinanzierung: number;
}

export type LawStatus = 'entwurf' | 'eingebracht' | 'aktiv' | 'blockiert' | 'beschlossen' | 'ausweich' | 'bt_passed' | 'br_einspruch'
  /** #458: Bundespräsident hat die Ausfertigung verweigert (Art. 82 GG) — Gesetz noch nicht in Kraft */
  | 'ausfertigung';

/** Klassifizierung eines Gesetzes nach Koalitionsvertrag-Kongruenz */
export type KoalitionsStanz = 'priorisiert' | 'moeglich' | 'abgelehnt';

/** SMA-304: Eingebrachtes Gesetz in Ausschussphase (lag_months bis Abstimmung) */
export interface EingebrachteGesetz {
  gesetzId: string;
  eingebrachtMonat: number;
  abstimmungMonat: number;
  lagMonths: number;
  /** Fraktionssitzung abgehalten — Abweichler-Risiko halbiert */
  fraktionssitzungGehalten?: boolean;
}
export type RouteType = 'eu' | 'land' | 'kommune';
export type LawTag = 'bund' | 'eu' | 'land' | 'kommune' | 'kommunen';

/** Lobby-Status pro Fraktion pro Gesetz */
export interface LawLobbyFraktion {
  pkInvestiert: boolean;
  tradeoffAngenommen?: boolean;
  tradeoffAblehnen?: boolean;
  tradeoffGegenvorschlag?: boolean;
}

/** Framing-Option für Gesetz-Einbringen (SMA-303: label, slogan) */
export interface FramingOption {
  key: string;
  /** Anzeigename (z.B. "Sozialer Ausgleich") */
  label?: string;
  /** Kurzer Slogan/Satz (z.B. "Faire Löhne stärken den gesellschaftlichen Zusammenhalt") */
  slogan?: string;
  milieu_effekte: Record<string, number>;
  verband_effekte?: Record<string, number>;
  medienklima_delta: number;
  /** Optionaler kleiner KPI-Modifier — wird bei Einbringen auf law.effekte addiert */
  effekte?: Partial<LawEffects>;
}

export interface Law {
  id: string;
  titel: string;
  kurz: string;
  desc: string;
  tags: LawTag[];
  status: LawStatus;
  ja: number;
  nein: number;
  effekte: LawEffects;
  lag: number;
  expanded: boolean;
  route: RouteType | null;
  rprog: number;
  rdur: number;
  blockiert: 'bundestag' | 'bundesrat' | null;
  brVoteMonth?: number;
  lobbyFraktionen?: Record<string, LawLobbyFraktion>;
  kohlSabotageTriggered?: boolean;
  ideologie?: Ideologie;
  /** SMA-403: Skalare Links/Rechts-Lage (−100 … +100) für BT-Malus / Partner-Widerstand */
  ideologie_wert?: number | null;
  politikfeldId?: string | null;
  /** SMA-395: sekundäre Politikfelder für Themen-Match */
  politikfeldSekundaer?: string[];
  wirkungFaktor?: number;
  kosten_einmalig?: number;
  kosten_laufend?: number;
  einnahmeeffekt?: number;
  pflichtausgaben_delta?: number;
  /**
   * Haushaltsanteile eines über eine Ausweichroute beschlossenen Gesetzes, beim Beschluss
   * festgelegt (siehe `core/gesetzHaushalt.ts`). Fehlt der Wert (regulärer Weg, Altstände),
   * trägt der Bund die vollen Beträge.
   */
  haushaltsWeg?: HaushaltsWeg;
  investiv?: boolean;
  einbringungsLag?: number;
  kommunal_pilot_moeglich?: boolean;
  laender_pilot_moeglich?: boolean;
  eu_initiative_moeglich?: boolean;
  framing_optionen?: FramingOption[];
  lobby_mood_effekte?: Record<string, number>;
  lobby_pk_kosten?: number;
  lobby_gain_range?: { min: number; max: number };
  route_overrides?: Record<string, { cost?: number; dur?: number }>;
  min_complexity?: number;
  locked_until_event?: string;
  konjunktur_effekt?: number;
  konjunktur_lag?: number;
  /** SMA-404: verzögerte Effekte auf Wirtschaftssektoren */
  sektor_effekte?: SektorEffekt[];
  steuer_id?: string | null;
  steuer_delta?: number | null;
  /**
   * Art. 77/78 GG: true = Zustimmungsgesetz, false = Einspruchsgesetz. Fehlt der Wert
   * (Content meist leer), leitet `istZustimmungsgesetz` (gesetzgebungsverfahren.ts) einen
   * Default ab.
   */
  zustimmungspflichtig?: boolean;
  /** Art. 79 Abs. 2 GG: Grundgesetzänderung — 2/3 in Bundestag und Bundesrat (Default: ID-Liste) */
  verfassungsaendernd?: boolean;
  brEinspruchEingelegt?: boolean;
  /** Art. 77 Abs. 4 S. 2 GG: Einspruch mit 2/3 der BR-Stimmen — Zurückweisung braucht 2/3 im BT */
  brEinspruchQualifiziert?: boolean;
  /** #456: Stellungnahme des Bundesrats im ersten Durchgang (Art. 76 Abs. 2 GG) — Frühwarn-Tendenz */
  brStellungnahme?: { tendenz: 'wohlwollend' | 'kritisch' | 'ablehnend'; monat: number };
  /** Die Bundesregierung hat den Vermittlungsausschuss für dieses Gesetz bereits angerufen (einmal je Organ) */
  vermittlungDurchRegierung?: boolean;
  /** Ein Vermittlungsverfahren ist abgeschlossen — der Bundesrat ruft für dasselbe Gesetz nicht erneut an */
  vermittlungAbgeschlossen?: boolean;
  /** Bereitschafts-Bonus der BR-Abstimmung nach einer Einigung im Vermittlungsausschuss */
  brVermittlungsBonus?: number;
  /** #528: Mit der Opposition ausgehandelter Verfassungskompromiss (nur GG-Änderungen) */
  verfassungsKompromiss?: 'abstriche' | 'laenderanteil' | 'gegengeschaeft';
  /**
   * @deprecated Mehrperspektiven-Urteil: fließt nicht mehr ins historische Urteil ein
   * (siehe `core/urteil.ts`); nur noch aus Abwärtskompatibilität im Content.
   */
  langzeit_score?: number;
  /** @deprecated Ersetzt durch `urteil_perspektiven` (wird nicht mehr angezeigt). */
  langzeitwirkung_positiv?: string[];
  /** @deprecated Ersetzt durch `urteil_perspektiven` (wird nicht mehr angezeigt). */
  langzeitwirkung_negativ?: string[];
  /**
   * Mehrperspektiven-Urteil: typische Erwartungen gesellschaftlicher Gruppen an die
   * Langzeitwirkung (nur Anzeige, NICHT punktwirksam). Locale-abhängig aus der API.
   */
  urteil_perspektiven?: UrteilPerspektive[];
}

/** Gesellschaftliche Stimme einer Urteils-Perspektive */
export type UrteilStimme =
  | 'oekonomie'
  | 'arbeitnehmer'
  | 'arbeitgeber'
  | 'umwelt'
  | 'buergerrechte'
  | 'sicherheit'
  | 'kommunen'
  | 'recht'
  | 'landwirtschaft'
  | 'wissenschaft'
  | 'gesundheit';

export const URTEIL_STIMMEN: readonly UrteilStimme[] = [
  'oekonomie', 'arbeitnehmer', 'arbeitgeber', 'umwelt', 'buergerrechte', 'sicherheit',
  'kommunen', 'recht', 'landwirtschaft', 'wissenschaft', 'gesundheit',
];

export type UrteilHaltung = 'positiv' | 'gemischt' | 'kritisch';

export const URTEIL_HALTUNGEN: readonly UrteilHaltung[] = ['positiv', 'gemischt', 'kritisch'];

export interface UrteilPerspektive {
  stimme: UrteilStimme;
  haltung: UrteilHaltung;
  text: string;
}

/** Vorstufen-Boni (SMA-273): Akkumuliert aus erfolgreichen Vorstufen */
export interface VorstufenBoni {
  btStimmenBonus: number;
  pkKostenRabatt: number;
  kofinanzierung: number;
  bundesratBonus: number;
  medienRueckhalt: number;
}

/** Aktive Vorstufe (Kommunal, Länder, EU) — läuft bis fortschritt 100 */
export interface AktiveVorstufe {
  typ: 'kommunal' | 'laender' | 'eu';
  startMonat: number;
  dauerMonate: number;
  fortschritt: number;
  erfolgschance: number;
  abgeschlossen: boolean;
  ergebnis?: 'erfolg' | 'scheitern';
  stadttyp?: 'progressiv' | 'konservativ' | 'industrie';
  stadtname?: string;
  fraktionId?: string;
}

/** Gesetz-Projekt mit Vorstufen und akkumulierten Boni (SMA-273) */
export interface GesetzProjekt {
  gesetzId: string;
  status: 'vorbereitung' | 'bundesebene' | 'beschlossen' | 'gescheitert';
  aktiveVorstufen: AktiveVorstufe[];
  boni: VorstufenBoni;
}

/** SMA-312: Gesetz-Relation (requires, excludes, enhances) */
export interface GesetzRelation {
  typ: 'requires' | 'excludes' | 'enhances';
  targetId: string;
  beschreibung?: string;
  enhancesFaktor?: number;
}

/** SMA-336: Steuer-Content für Dashboard (aus SMA-335 Engine/DB) */
export interface SteuerContent {
  id: string;
  name_de: string;
  typ: 'direkt' | 'indirekt';
  aktueller_satz: number;
  einnahmen_basis: number;
  satz_delta?: number;
}
