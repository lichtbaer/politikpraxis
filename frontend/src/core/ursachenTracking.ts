/**
 * #270: Ursachen-Zerlegung für Zustimmung, Koalitionsstabilität und Medienklima.
 *
 * Die Engine misst vor und nach jedem System des Monats-Ticks diese drei Werte und schreibt
 * die Differenz mit der Quelle des Systems mit (`MetrikLogEntry`). Die Monatszusammenfassung
 * fasst die Einträge je Quelle zusammen. Das ist reine Beobachtung: Es wird nichts am State
 * geändert und keine Zufallszahl gezogen.
 *
 * Zustimmung braucht eine Sonderbehandlung, weil die Engine `zust.g` erst im `zustimmungBlock`
 * aus KPIs bzw. Milieus neu berechnet. Bis dahin misst {@link prognoseRoh}, welchen Wert dieser
 * Block aus dem aktuellen Stand ergäbe. So landet z. B. ein Event, das ein Milieu verärgert,
 * bei „Ereignisse“ und nicht pauschal beim Neuberechnungs-Block.
 */
import type { ContentBundle, GameState } from './types';
import type { UrsacheQuelle } from './types/monatszusammenfassung';
import { recalcApproval } from './systems/economics/economy';
import { amtsabnutzung, berechneWahlprognoseRoh } from './systems/medien/wahlprognose';
import { featureActive } from './systems/features';

export type HighLevelMetrik = 'zustimmung' | 'koalition' | 'medienklima';

export interface MetrikLogEntry {
  quelle: UrsacheQuelle;
  metrik: HighLevelMetrik;
  delta: number;
}

/** Engine-System (ID aus `ENGINE_PIPELINE`) → Ursachen-Quelle. Unbekannte IDs → `sonstiges`. */
export const SYSTEM_QUELLE: Record<string, UrsacheQuelle> = {
  checkGameEndAndPendingEffects: 'gesetzwirkung',

  resolveEingebrachteGesetze: 'gesetzgebung',
  tickVermittlungsausschuss: 'gesetzgebung',
  advanceRoutes: 'gesetzgebung',
  advanceEURoute: 'gesetzgebung',
  tickGesetzVorstufen: 'gesetzgebung',
  processBundesratVotes: 'gesetzgebung',
  tickNormenkontrolle: 'gesetzgebung',
  tickAusfertigung: 'gesetzgebung',
  cleanupVerfassungsgericht: 'gesetzgebung',

  economyHaushaltBlock: 'wirtschaft',
  pkRegenBlock: 'wirtschaft',
  applyKPIDriftWithLog: 'wirtschaft',

  checkPolitikfeldDruck: 'gesellschaft',
  tickExtremismusDruck: 'gesellschaft',

  applyCharBonuses: 'kabinett',
  updateCoalitionStability: 'kabinett',
  checkMinisterialInitiativen: 'kabinett',
  checkMinisterAgenden: 'kabinett',
  checkUltimatums: 'kabinett',

  tickKoalitionspartner: 'koalitionspartner',
  checkKoalitionsbruch: 'koalitionspartner',

  checkVerbandsAktionen: 'verbaende',
  checkSachverstaendigenrat: 'verbaende',

  tickEUKlima: 'eu',
  checkEUEreignisse: 'eu',

  checkBundesratEvents: 'laender',
  checkBundesratLaenderEvents: 'laender',
  checkKommunalEvents: 'laender',
  checkKommunalLaenderEvents: 'laender',

  tickMedienKlima: 'medien',
  medienOpposition: 'opposition',
  medienSkandale: 'skandal',
  medienPositiveEreignisse: 'ereignisse',
  berechneMedianklima: 'medien',
  syncMediaStatePublic: 'medien',
  syncMediaStateElection: 'medien',

  checkSteuerEvents: 'ereignisse',
  checkFollowupEvents: 'ereignisse',
  checkHundertTageBilanz: 'ereignisse',
  checkHalbzeitbilanz: 'ereignisse',
  checkSommerloch: 'ereignisse',
  checkRandomEvents: 'ereignisse',

  wahlkampfBlock: 'wahlkampf',
  tickWahlkampfPrognoseFn: 'wahlkampf',
  triggerWahlnachtFn: 'wahlkampf',
};

/** System, in dem die Engine `zust.g` neu berechnet (engine.ts) */
export const ZUSTIMMUNG_SYSTEM_ID = 'zustimmungBlock';

/** Malus auf die Zustimmung während eines laufenden Verfahrens in Karlsruhe (engine.ts, zustimmungBlock) */
const VERFASSUNGSGERICHT_MALUS = 3;

/**
 * Zustimmung, die der `zustimmungBlock` aus dem aktuellen Stand berechnen würde — ungerundet,
 * ohne den Karlsruhe-Malus und ohne das Abklingen der Offsets (beides verbucht die Engine
 * beim Block selbst).
 */
export function prognoseRoh(state: GameState, content: ContentBundle, complexity: number): number {
  const cached = prognoseCache.get(state);
  if (cached && cached.content === content && cached.complexity === complexity) return cached.wert;
  const wert = prognoseRohBerechnen(state, content, complexity);
  prognoseCache.set(state, { content, complexity, wert });
  return wert;
}

/** Der „nachher“-State eines Systems ist der „vorher“-State des nächsten — nur einmal rechnen. */
const prognoseCache = new WeakMap<GameState, { content: ContentBundle; complexity: number; wert: number }>();

function prognoseRohBerechnen(state: GameState, content: ContentBundle, complexity: number): number {
  const zust = recalcApproval(state.kpi, state.zust, state.zustOffsets);
  if (!content.milieus || content.milieus.length === 0) return zust.g;
  if (featureActive(complexity, 'milieus_voll')) {
    return berechneWahlprognoseRoh({ ...state, zust }, content, complexity);
  }
  return Math.max(0, zust.g - amtsabnutzung(state.month, complexity));
}

/**
 * Ändert ein System nichts, was in die Zustimmung eingeht, ist ihr Delta 0 — Referenzvergleich
 * statt Neuberechnung (der Tick läuft in der Balance-Simulation zehntausendfach).
 */
function zustimmungsEingabenGleich(a: GameState, b: GameState): boolean {
  return (
    a.kpi === b.kpi &&
    a.zust === b.zust &&
    a.zustOffsets === b.zustOffsets &&
    a.milieuZustimmung === b.milieuZustimmung &&
    a.month === b.month
  );
}

function medienklima(state: GameState): number {
  return state.medienKlima ?? state.zust.g;
}

function push(log: MetrikLogEntry[], quelle: UrsacheQuelle, metrik: HighLevelMetrik, delta: number): void {
  if (Number.isFinite(delta) && Math.abs(delta) > 1e-9) log.push({ quelle, metrik, delta });
}

/**
 * Misst ein Engine-System. `zustimmungOffen` ist true, solange `zust.g` in diesem Tick noch
 * nicht neu berechnet wurde. Gibt den neuen Wert von `zustimmungOffen` zurück.
 */
export function messeSystem(
  log: MetrikLogEntry[],
  systemId: string,
  vorher: GameState,
  nachher: GameState,
  content: ContentBundle,
  complexity: number,
  zustimmungOffen: boolean,
): boolean {
  if (vorher === nachher) return zustimmungOffen;
  const quelle = SYSTEM_QUELLE[systemId] ?? 'sonstiges';
  push(log, quelle, 'koalition', nachher.coalition - vorher.coalition);
  push(log, quelle, 'medienklima', medienklima(nachher) - medienklima(vorher));
  if (!zustimmungOffen) return false;

  if (systemId === ZUSTIMMUNG_SYSTEM_ID) {
    // Ab hier gilt der tatsächlich gesetzte Wert; die Differenz zur Prognose ist Karlsruhe-Malus
    // plus Rundung bzw. abklingende Offsets.
    const differenz = nachher.zust.g - prognoseRoh(vorher, content, complexity);
    const karlsruhe =
      vorher.verfassungsgerichtAktiv && !vorher.verfassungsgerichtPausiert && content.milieus?.length && nachher.zust.g > 0
        ? -VERFASSUNGSGERICHT_MALUS
        : 0;
    push(log, 'verfassungsgericht', 'zustimmung', karlsruhe);
    push(log, 'sonstiges', 'zustimmung', differenz - karlsruhe);
    return false;
  }
  if (!zustimmungsEingabenGleich(vorher, nachher)) {
    push(log, quelle, 'zustimmung', prognoseRoh(nachher, content, complexity) - prognoseRoh(vorher, content, complexity));
  }
  return true;
}

/**
 * Tick-Start: Abstand zwischen der zuletzt gesetzten Zustimmung und der Prognose aus dem
 * aktuellen Stand. Er besteht aus der gewachsenen Amtsabnutzung (neuer Monat) und allem, was
 * seit der letzten Neuberechnung geschah: Entscheidungen des Spielers zwischen den Ticks und
 * die Milieu-Trends vom Ende des Vormonats.
 */
export function messeTickStart(
  log: MetrikLogEntry[],
  original: GameState,
  start: GameState,
  content: ContentBundle,
  complexity: number,
): void {
  const abnutzung = content.milieus?.length
    ? -(amtsabnutzung(start.month, complexity) - amtsabnutzung(original.month, complexity))
    : 0;
  const gesamt = prognoseRoh(start, content, complexity) - original.zust.g;
  push(log, 'amtsabnutzung', 'zustimmung', abnutzung);
  push(log, 'vormonat', 'zustimmung', gesamt - abnutzung);
}
