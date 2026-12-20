import type {
  GameState,
  BundesratFraktion,
  LawLobbyFraktion,
  LobbyTradeoffOptions,
  KpiDelta,
  ContentBundle,
} from '../../types';
import { SPIELER_PARTEI_TO_PROFIL } from '../../../constants/bundeslaenderProfil';
import { withPause } from '../../eventPause';
import { PK_REPARATUR, BEREITSCHAFT_TRADEOFF_BONUS, EINSPRUCH_UEBERSTIMMUNG_PK } from '../../constants';
import { featureActive } from '../features';
import {
  BR_QUOREN_LAENDER,
  BR_QUOREN_STIMMEN,
  bewerteBundesratAbstimmung,
  isEinspruchsgesetz,
  istVerfassungsaendernd,
  kannEinspruchZurueckweisen,
  type BundesratErgebnis,
} from './gesetzgebungsverfahren';
import { bundesratRuftVermittlungAn } from '../legislation/vermittlung';
import { verfassungsKompromissBrBonus } from '../legislation/verfassungskompromiss';
import { addLog } from '../../engine';
import { scheduleEffects } from '../economics/economy';
import { applyMoodChange } from '../kabinett/characters';
import { applyMilieuEffekte } from '../medien/milieus';
import { setPolitikfeldBeschluss } from '../parliament/politikfeldDruck';
import { applyGesetzKosten } from '../economics/haushalt';
import { checkProaktiveErfuellung } from '../kabinett/ministerAgenden';
import { applyGesetzMedienAkteureNachBeschluss } from '../medien/medienEvents';
import { nextRandom } from '../../rng';
import { checkNormenkontrollKlage } from './verfassungsgericht';
import { pruefeAusfertigung } from './bundespraesident';

const PK_SCHICHT_1 = 15;
const PK_SCHICHT_1_REDUZIERT = 10; // bei Beziehung 60-79
const PK_BEZIEHUNGSPFLEGE = 10;
const PK_GEGENVORSCHLAG = 20;

const BEREITSCHAFT_PK_BONUS = 20;

/** Absolute Mehrheit der Stimmgewichte: 35 von 69 (Art. 52 Abs. 3 GG) */
const BR_MEHRHEIT_STIMMEN = BR_QUOREN_STIMMEN.mehrheit;
const BR_TOTAL_STIMMEN = 69;

/**
 * SMA-395 / #275: Länder-Profile geladen (Themen) — Stimmgewicht-Summe 69, Mehrheit ≥35.
 * Das 35/69-Gewichtsmodell ist ab Stufe 3 Standard; Stufe 1-2 bleiben beim vereinfachten
 * 9/16-Pfad, auch wenn Content bereits Länder-Themen liefert (Art. 51 GG erfordert die
 * Detailansicht, die erst ab Stufe 3 sichtbar ist).
 */
export function bundesratNutztLandgewichte(state: GameState): boolean {
  const complexity = state.complexity ?? 4;
  return complexity >= 3 && state.bundesrat.some(l => (l.themen?.length ?? 0) > 0);
}

function getLandBeziehung(state: GameState, landId: string): number {
  const b = state.landBeziehungen?.[landId];
  if (b != null) return Math.max(0, Math.min(100, b));
  return 50;
}

function lawPolitikfelder(law: { politikfeldId?: string | null; politikfeldSekundaer?: string[] }): string[] {
  const out: string[] = [];
  if (law.politikfeldId) out.push(law.politikfeldId);
  const sec = law.politikfeldSekundaer ?? [];
  for (const p of sec) {
    if (p && !out.includes(p)) out.push(p);
  }
  return out;
}

function countThemenMatches(landThemen: string[] | undefined, felder: string[]): number {
  if (!landThemen?.length || !felder.length) return 0;
  let n = 0;
  for (const p of felder) {
    if (landThemen.includes(p)) n++;
  }
  return n;
}

function spielerProfilPartei(state: GameState): string | undefined {
  const id = state.spielerPartei?.id;
  if (!id) return undefined;
  return SPIELER_PARTEI_TO_PROFIL[id] ?? id.toUpperCase();
}

/**
 * Gesetzbezogener Bereitschafts-Bonus aller BR-Fraktionen: Vorstufen-Boni (SMA-273) plus der
 * Bonus nach einer Einigung im Vermittlungsausschuss (der Einigungsvorschlag spiegelt die
 * Mehrheiten im Bundesrat, garantiert die Zustimmung aber nicht).
 */
function brBereitschaftsBonus(state: GameState, gesetzeId: string): number {
  const vorstufe = state.gesetzProjekte?.[gesetzeId]?.boni?.bundesratBonus ?? 0;
  const law = state.gesetze.find(g => g.id === gesetzeId);
  const vermittlung = law?.brVermittlungsBonus ?? 0;
  // #528: Länderanteil im Verfassungskompromiss — im Ländergewichte-Modell wirkt er direkt
  // auf die Ja-Wahrscheinlichkeit je Land (landJaWahrscheinlichkeit), hier nur im 16-Länder-Modell
  const kompromiss = bundesratNutztLandgewichte(state) ? 0 : verfassungsKompromissBrBonus(law);
  return vorstufe + vermittlung + kompromiss;
}

/** Fraktions-Bereitschaft 0–100 (gleiche Logik wie bisher, für Länder-Gewichtung) */
function computeFraktionBereitschaft(
  state: GameState,
  gesetzeId: string,
  f: BundesratFraktion,
  vorstufenBonus: number,
): number {
  const law = state.gesetze.find(g => g.id === gesetzeId);
  if (!law) return 0;
  const lobby: LawLobbyFraktion = law.lobbyFraktionen?.[f.id] ?? { pkInvestiert: false };
  const effMult = getLobbyEffektMultiplikator(f.beziehung);
  const reparaturAktiv = f.beziehung < 20 && (f.reparaturEndMonth == null || state.month < f.reparaturEndMonth);

  let bereitschaft = f.basisBereitschaft;

  if (f.beziehung >= 80 && !isIdeologisch(gesetzeId, f.id)) {
    bereitschaft = 100;
  } else if (reparaturAktiv) {
    bereitschaft = 0;
  } else {
    if (lobby.pkInvestiert) bereitschaft += BEREITSCHAFT_PK_BONUS * effMult;
    if (lobby.tradeoffAngenommen) bereitschaft += BEREITSCHAFT_TRADEOFF_BONUS * effMult;
    bereitschaft += Math.min(15, Math.floor(f.beziehung / 7));
    bereitschaft += vorstufenBonus;
  }
  return Math.min(100, Math.max(0, bereitschaft));
}

function landJaWahrscheinlichkeit(
  state: GameState,
  lawId: string,
  land: GameState['bundesrat'][0],
  fraktionBereitschaft: number,
): number {
  const law = state.gesetze.find(g => g.id === lawId);
  if (!law) return 0;
  const felder = lawPolitikfelder(law);
  const basis = getLandBeziehung(state, land.id) / 100;
  const themenBonus = countThemenMatches(land.themen, felder) * 0.1;
  const regPartei = land.regierungPartei ?? land.party;
  const parteiBonus = regPartei && regPartei === spielerProfilPartei(state) ? 0.2 : 0;
  const lobbyTilt = Math.max(-0.12, Math.min(0.12, (fraktionBereitschaft - 50) / 150));
  // Einigung im Vermittlungsausschuss: der Kompromiss ist auf die Länder zugeschnitten
  const vermittlungTilt = (law.brVermittlungsBonus ?? 0) / 100;
  // #528: Verfassungskompromiss mit Länderanteil — die Länder profitieren selbst
  const kompromissTilt = verfassungsKompromissBrBonus(law) / 100;
  return Math.min(0.98, Math.max(0.02, basis + themenBonus + parteiBonus + lobbyTilt + vermittlungTilt + kompromissTilt));
}

/** Grenzband um 50%, in dem eine gemischte Landeskoalition als uneinig gilt */
const KOALITIONSKLAUSEL_BAND = 0.08;

/** Land hat eine Regierungskoalition aus mehr als einer Partei (SMA-Bundesrat-Enthaltung) */
function hatGemischteKoalition(land: GameState['bundesrat'][0]): boolean {
  return (land.koalition?.length ?? 0) > 1;
}

/**
 * Koalitionsklausel: uneinige Landeskoalitionen enthalten sich, statt eindeutig zu stimmen.
 * Ausgelöst durch (a) eine abgelehnte Trade-off-Forderung der zuständigen Fraktion — sichtbares
 * Zeichen von Verhandlungsbruch — oder (b) ideologische Ambivalenz (Ja-Wahrscheinlichkeit nahe 50%).
 */
function koalitionIstUneinig(
  state: GameState,
  lawId: string,
  land: GameState['bundesrat'][0],
  p: number,
): boolean {
  if (!hatGemischteKoalition(land)) return false;
  const law = state.gesetze.find(g => g.id === lawId);
  const fraktion = findFraktionForLand(state, land.id);
  const lobby = fraktion ? law?.lobbyFraktionen?.[fraktion.id] : undefined;
  if (lobby?.tradeoffAblehnen) return true;
  return Math.abs(p - 0.5) <= KOALITIONSKLAUSEL_BAND;
}

/** Stimmverhalten eines Landes: Ja, Nein oder Enthaltung (Koalitionsklausel) */
function landVotum(
  state: GameState,
  lawId: string,
  land: GameState['bundesrat'][0],
  fraktionBereitschaft: number,
): 'ja' | 'nein' | 'enthaltung' {
  const p = landJaWahrscheinlichkeit(state, lawId, land, fraktionBereitschaft);
  // Deterministisch: UI (Felder) und executeBundesratVote müssen übereinstimmen
  if (koalitionIstUneinig(state, lawId, land, p)) return 'enthaltung';
  return p >= 0.5 ? 'ja' : 'nein';
}

function landStimmtJa(
  state: GameState,
  lawId: string,
  land: GameState['bundesrat'][0],
  fraktionBereitschaft: number,
): boolean {
  return landVotum(state, lawId, land, fraktionBereitschaft) === 'ja';
}

function findFraktionForLand(state: GameState, landId: string): BundesratFraktion | undefined {
  return state.bundesratFraktionen.find(f => f.laender.includes(landId));
}

/** Lobbying nur in den 3 Monaten VOR der geplanten BR-Abstimmung aktiv */
export function isLobbyingActive(state: GameState, gesetzeId: string): boolean {
  const law = state.gesetze.find(g => g.id === gesetzeId);
  if (!law || !law.brVoteMonth || law.status !== 'bt_passed') return false;
  const monateBisVote = law.brVoteMonth - state.month;
  return monateBisVote >= 1 && monateBisVote <= 3;
}

/** PK-Kosten für Schicht 1 abhängig von Beziehung (60-79: 10 PK) */
function getPkKostenSchicht1(beziehung: number): number {
  return beziehung >= 60 && beziehung <= 79 ? PK_SCHICHT_1_REDUZIERT : PK_SCHICHT_1;
}

/** Beziehung 0-19: Lobbying gesperrt bis Reparatur (25 PK, 1 Monat) */
function canLobby(fraktion: BundesratFraktion, state: GameState): boolean {
  if (fraktion.beziehung >= 20) return true;
  if (fraktion.beziehung < 0) return true; // Edge case
  // Reparatur läuft: prüfen ob abgeschlossen
  if (fraktion.reparaturEndMonth != null) {
    return state.month >= fraktion.reparaturEndMonth;
  }
  return false;
}

/** Effekt-Multiplikator bei Beziehung 20-39: halbiert */
function getLobbyEffektMultiplikator(beziehung: number): number {
  if (beziehung >= 40) return 1;
  if (beziehung >= 20) return 0.5;
  return 0; // 0-19: gesperrt (außer nach Reparatur)
}

/** Prüft ob Gesetz ideologisch ist (Konservativer Block / Ostblock lehnen ab) */
function isIdeologisch(gesetzeId: string, fraktionId: string): boolean {
  const ideologischFuer = {
    konservativer_block: ['ee', 'wb', 'bp'], // Huber gegen Rot-Grün
    ostblock: ['ee'], // Kohl gegen Klima
  };
  const gegen = ideologischFuer[fraktionId as keyof typeof ideologischFuer];
  return gegen?.includes(gesetzeId) ?? false;
}

/**
 * Berechnet die Bundesrat-Mehrheit für ein Gesetz.
 * Integriert: Basis, PK-Lobbying, Trade-off, Beziehungsbonus (3 Schichten).
 */
export function calcBundesratMehrheit(
  state: GameState,
  gesetzeId: string,
): { ja: number; nein: number; enthaltung: number; mehrheit: boolean; details: string[] } {
  const law = state.gesetze.find(g => g.id === gesetzeId);
  const details: string[] = [];
  if (!law) return { ja: 0, nein: 0, enthaltung: 0, mehrheit: false, details };

  let ja = 0;
  let nein = 0;
  let enthaltung = 0;

  const vorstufenBonus = brBereitschaftsBonus(state, gesetzeId);

  if (bundesratNutztLandgewichte(state)) {
    const gewicht = (l: GameState['bundesrat'][0]) => l.stimmgewicht ?? l.votes;
    for (const land of state.bundesrat) {
      const f = findFraktionForLand(state, land.id);
      if (!f) continue;
      const fb = computeFraktionBereitschaft(state, gesetzeId, f, vorstufenBonus);
      const votum = landVotum(state, gesetzeId, land, fb);
      const w = gewicht(land);
      if (votum === 'ja') ja += w;
      else if (votum === 'nein') nein += w;
      else enthaltung += w;
      const b = getLandBeziehung(state, land.id);
      const votumLabel = votum === 'ja' ? 'Ja' : votum === 'nein' ? 'Nein' : 'Enthaltung';
      let line = `${land.name}: ${votumLabel} (${w} St.) — Land-Bez. ${b}, Frakt.-Bereitschaft ${fb}%`;
      if (votum === 'enthaltung') line += ' — Koalitionsklausel: Landesregierung uneinig';
      details.push(line);
    }
    return {
      ja,
      nein,
      enthaltung,
      mehrheit: ja >= BR_MEHRHEIT_STIMMEN,
      details,
    };
  }

  for (const f of state.bundesratFraktionen) {
    const lobby: LawLobbyFraktion = law.lobbyFraktionen?.[f.id] ?? { pkInvestiert: false };
    const effMult = getLobbyEffektMultiplikator(f.beziehung);
    const reparaturAktiv = f.beziehung < 20 && (f.reparaturEndMonth == null || state.month < f.reparaturEndMonth);

    let bereitschaft = f.basisBereitschaft;

    // Schicht 3: Beziehung 80-100 + nicht-ideologisch => Auto-Ja
    if (f.beziehung >= 80 && !isIdeologisch(gesetzeId, f.id)) {
      bereitschaft = 100;
      details.push(`${f.name}: Auto-Ja (Beziehung ${f.beziehung})`);
    } else if (reparaturAktiv) {
      bereitschaft = 0;
      details.push(`${f.name}: Lobbying gesperrt (Beziehung ${f.beziehung}, Reparatur nötig)`);
    } else {
      // Schicht 1: PK-Investition
      if (lobby.pkInvestiert) {
        const bonus = BEREITSCHAFT_PK_BONUS * effMult;
        bereitschaft += bonus;
        details.push(`${f.name}: +${bonus}% PK-Lobbying`);
      }
      // Schicht 2: Trade-off angenommen
      if (lobby.tradeoffAngenommen) {
        const bonus = BEREITSCHAFT_TRADEOFF_BONUS * effMult;
        bereitschaft += bonus;
        details.push(`${f.name}: +${bonus}% Trade-off`);
      }
      // Beziehungsbonus (passiv): leichter Bonus aus Beziehung
      const beziehungsBonus = Math.min(15, Math.floor(f.beziehung / 7));
      bereitschaft += beziehungsBonus;
      if (vorstufenBonus > 0) {
        bereitschaft += vorstufenBonus;
        details.push(`${f.name}: +${vorstufenBonus}% Vorstufen-Bonus`);
      }
      details.push(`${f.name}: Basis ${f.basisBereitschaft} + Beziehung +${beziehungsBonus} → ${bereitschaft}%`);
    }

    const stimmtJa = bereitschaft > 50;
    const laenderCount = f.laender.length;

    if (stimmtJa) {
      ja += laenderCount;
    } else {
      nein += laenderCount;
    }
  }

  return {
    ja,
    nein,
    enthaltung,
    mehrheit: ja >= 9, // 9 von 16 Ländern
    details,
  };
}

/** Vote-Details pro Fraktion für UI (Abstimmungsbalken, Fraktionskarten) */
export function getBundesratVoteDetails(
  state: GameState,
  gesetzeId: string,
): { fraktionId: string; bereitschaft: number; stimmtJa: boolean; laender: string[] }[] {
  const law = state.gesetze.find(g => g.id === gesetzeId);
  if (!law) return [];

  const vorstufenBonus = brBereitschaftsBonus(state, gesetzeId);

  if (bundesratNutztLandgewichte(state)) {
    return state.bundesratFraktionen.map((f) => {
      const fb = computeFraktionBereitschaft(state, gesetzeId, f, vorstufenBonus);
      let jaW = 0;
      let neinW = 0;
      for (const lid of f.laender) {
        const land = state.bundesrat.find(l => l.id === lid);
        if (!land) continue;
        const w = land.stimmgewicht ?? land.votes;
        if (landStimmtJa(state, gesetzeId, land, fb)) jaW += w;
        else neinW += w;
      }
      const stimmtJa = jaW >= neinW;
      return {
        fraktionId: f.id,
        bereitschaft: fb,
        stimmtJa,
        laender: f.laender,
      };
    });
  }

  return state.bundesratFraktionen.map((f) => {
    const lobby: LawLobbyFraktion = law.lobbyFraktionen?.[f.id] ?? { pkInvestiert: false };
    const effMult = getLobbyEffektMultiplikator(f.beziehung);
    const reparaturAktiv = f.beziehung < 20 && (f.reparaturEndMonth == null || state.month < f.reparaturEndMonth);

    let bereitschaft = f.basisBereitschaft;

    if (f.beziehung >= 80 && !isIdeologisch(gesetzeId, f.id)) {
      bereitschaft = 100;
    } else if (reparaturAktiv) {
      bereitschaft = 0;
    } else {
      if (lobby.pkInvestiert) bereitschaft += BEREITSCHAFT_PK_BONUS * effMult;
      if (lobby.tradeoffAngenommen) bereitschaft += BEREITSCHAFT_TRADEOFF_BONUS * effMult;
      bereitschaft += Math.min(15, Math.floor(f.beziehung / 7));
      bereitschaft += vorstufenBonus;
    }

    return {
      fraktionId: f.id,
      bereitschaft: Math.min(100, Math.max(0, bereitschaft)),
      stimmtJa: bereitschaft > 50,
      laender: f.laender,
    };
  });
}

/** 16 Felder für Abstimmungsbalken: { landId, fraktionId, color, stimmtJa, votum } */
export function getBundesratAbstimmungsFelder(
  state: GameState,
  gesetzeId: string,
): { landId: string; fraktionId: string; color: string; stimmtJa: boolean; votum: 'ja' | 'nein' | 'enthaltung' }[] {
  const fraktionen = state.bundesratFraktionen;
  const vorstufenBonus = brBereitschaftsBonus(state, gesetzeId);

  if (bundesratNutztLandgewichte(state)) {
    const result: { landId: string; fraktionId: string; color: string; stimmtJa: boolean; votum: 'ja' | 'nein' | 'enthaltung' }[] = [];
    for (const land of state.bundesrat) {
      const f = findFraktionForLand(state, land.id);
      if (!f) continue;
      const fb = computeFraktionBereitschaft(state, gesetzeId, f, vorstufenBonus);
      const votum = landVotum(state, gesetzeId, land, fb);
      result.push({
        landId: land.id,
        fraktionId: f.id,
        color: f.sprecher.color,
        stimmtJa: votum === 'ja',
        votum,
      });
    }
    return result;
  }

  const details = getBundesratVoteDetails(state, gesetzeId);
  const result: { landId: string; fraktionId: string; color: string; stimmtJa: boolean; votum: 'ja' | 'nein' | 'enthaltung' }[] = [];

  for (const d of details) {
    const f = fraktionen.find(x => x.id === d.fraktionId);
    if (!f) continue;
    for (const landId of d.laender) {
      result.push({
        landId,
        fraktionId: f.id,
        color: f.sprecher.color,
        stimmtJa: d.stimmtJa,
        votum: d.stimmtJa ? 'ja' : 'nein',
      });
    }
  }
  return result;
}

/** SMA-291: Aggregierter Zustimmungs-Prozentwert für Stufe 2 (0–100) */
export function getAggregierteZustimmung(state: GameState, gesetzeId: string): number {
  const { ja } = calcBundesratMehrheit(state, gesetzeId);
  const denom = bundesratNutztLandgewichte(state) ? BR_TOTAL_STIMMEN : 16;
  return Math.round((ja / denom) * 100);
}

/** Vereinfachte Mehrheit für Kompatibilität (16 Länder, 9 Mehrheit) */
export function calcBundesratMehrheitSimple(
  fraktionen: BundesratFraktion[],
): { ja: number; nein: number; mehrheit: boolean } {
  // Fallback wenn kein State: alte Logik
  let ja = 0;
  let nein = 0;
  for (const f of fraktionen) {
    const effBereitschaft = f.basisBereitschaft + f.beziehung * 0.2;
    const stimmtJa = effBereitschaft > 50;
    const laenderCount = f.laender.length;
    if (stimmtJa) ja += laenderCount;
    else nein += laenderCount;
  }
  return { ja, nein, mehrheit: ja >= 9 };
}

function applyKpiDelta(state: GameState, delta: Partial<KpiDelta>): GameState {
  const newKpi = { ...state.kpi };
  for (const [k, v] of Object.entries(delta)) {
    if (v != null && ['hh', 'zf', 'gi', 'al'].includes(k)) {
      const key = k as keyof typeof newKpi;
      newKpi[key] = +Math.max(0, (newKpi[key] + v)).toFixed(2);
      if (key === 'zf') newKpi.zf = Math.min(100, newKpi.zf);
    }
  }
  return { ...state, kpi: newKpi };
}

function applyTradeoffEffects(state: GameState, tradeoff: { effect?: Partial<KpiDelta>; charMood?: Record<string, number> }): GameState {
  let s = state;
  if (tradeoff.effect && Object.keys(tradeoff.effect).length > 0) {
    s = applyKpiDelta(s, tradeoff.effect);
  }
  if (tradeoff.charMood && Object.keys(tradeoff.charMood).length > 0) {
    s = applyMoodChange(s, tradeoff.charMood);
  }
  return s;
}

/**
 * Hauptfunktion: Lobbying bei einer Bundesrat-Fraktion.
 * @param schicht 1 = PK-Investition, 2 = Trade-off, 'beziehungspflege' = außerhalb Fenster, 'reparatur' = Beziehung 0-19
 */
export function lobbyFraktion(
  state: GameState,
  fraktionId: string,
  gesetzeId: string,
  schicht: 1 | 2 | 'beziehungspflege' | 'reparatur',
  tradeoffOptions?: LobbyTradeoffOptions,
): GameState {
  const fraktion = state.bundesratFraktionen.find(f => f.id === fraktionId);
  const lawIdx = state.gesetze.findIndex(g => g.id === gesetzeId);
  if (!fraktion || lawIdx === -1) return state;

  const law = state.gesetze[lawIdx];
  const lobby: { pkInvestiert: boolean; tradeoffAngenommen?: boolean; tradeoffAblehnen?: boolean; tradeoffGegenvorschlag?: boolean } =
    law.lobbyFraktionen?.[fraktionId] ?? { pkInvestiert: false };
  const isActive = isLobbyingActive(state, gesetzeId);

  // --- Schicht: Beziehungspflege (außerhalb Zeitfenster) ---
  if (schicht === 'beziehungspflege') {
    if (isActive) return state; // Im Fenster: normales Lobbying
    if (state.pk < PK_BEZIEHUNGSPFLEGE) return state;

    const fraktionen = state.bundesratFraktionen.map(f =>
      f.id === fraktionId
        ? { ...f, beziehung: Math.min(100, f.beziehung + 3) }
        : f,
    );
    return addLog(
      { ...state, pk: state.pk - PK_BEZIEHUNGSPFLEGE, bundesratFraktionen: fraktionen },
      `Beziehungspflege bei ${fraktion.sprecher.name}: +3 Beziehung`,
      'g',
    );
  }

  // --- Schicht: Reparatur (Beziehung 0-19) ---
  if (schicht === 'reparatur') {
    if (fraktion.beziehung >= 20) return state;
    if (fraktion.reparaturEndMonth != null && state.month < fraktion.reparaturEndMonth) return state;
    if (state.pk < PK_REPARATUR) return state;

    const fraktionen = state.bundesratFraktionen.map(f =>
      f.id === fraktionId
        ? { ...f, beziehung: Math.min(25, f.beziehung + 10), reparaturEndMonth: state.month + 1 }
        : f,
    );
    return addLog(
      { ...state, pk: state.pk - PK_REPARATUR, bundesratFraktionen: fraktionen },
      `Beziehungsreparatur bei ${fraktion.sprecher.name}: 1 Monat Laufzeit`,
      'g',
    );
  }

  // --- Schicht 1: PK-Investition ---
  if (schicht === 1) {
    if (!isActive) return state;
    if (!canLobby(fraktion, state)) return state;
    if (lobby.pkInvestiert) return state;

    const cost = getPkKostenSchicht1(fraktion.beziehung);
    if (state.pk < cost) return state;

    const gesetze = state.gesetze.map((g, i) => {
      if (i !== lawIdx) return g;
      const lf = { ...(g.lobbyFraktionen ?? {}), [fraktionId]: { ...lobby, pkInvestiert: true } };
      return { ...g, lobbyFraktionen: lf };
    });

    return addLog(
      { ...state, pk: state.pk - cost, gesetze },
      `PK-Lobbying bei ${fraktion.sprecher.name} für ${law.kurz}: +${BEREITSCHAFT_PK_BONUS}% Bereitschaft`,
      'g',
    );
  }

  // --- Schicht 2: Trade-off ---
  if (schicht === 2 && tradeoffOptions) {
    if (!isActive) return state;
    if (!canLobby(fraktion, state)) return state;
    if (lobby.tradeoffAngenommen || lobby.tradeoffAblehnen || lobby.tradeoffGegenvorschlag) return state;

    const tradeoff = fraktion.tradeoffPool.find(t => t.id === tradeoffOptions.tradeoffId);
    if (!tradeoff) return state;

    if (tradeoffOptions.action === 'annehmen') {
      const newState = applyTradeoffEffects(state, tradeoff);
      const fraktionen = newState.bundesratFraktionen.map(f =>
        f.id === fraktionId ? { ...f, beziehung: Math.min(100, f.beziehung + 10) } : f,
      );
      const gesetze = newState.gesetze.map((g, i) => {
        if (i !== lawIdx) return g;
        const lf = { ...(g.lobbyFraktionen ?? {}), [fraktionId]: { ...lobby, tradeoffAngenommen: true } };
        return { ...g, lobbyFraktionen: lf };
      });
      return addLog(
        { ...newState, bundesratFraktionen: fraktionen, gesetze },
        `Trade-off angenommen: ${fraktion.sprecher.name} stimmt zu. Beziehung +10.`,
        'g',
      );
    }

    if (tradeoffOptions.action === 'ablehnen') {
      const fraktionen = state.bundesratFraktionen.map(f =>
        f.id === fraktionId ? { ...f, beziehung: Math.max(0, f.beziehung - 5) } : f,
      );
      const gesetze = state.gesetze.map((g, i) => {
        if (i !== lawIdx) return g;
        const lf = { ...(g.lobbyFraktionen ?? {}), [fraktionId]: { ...lobby, tradeoffAblehnen: true } };
        return { ...g, lobbyFraktionen: lf };
      });
      return addLog(
        { ...state, bundesratFraktionen: fraktionen, gesetze },
        `Trade-off abgelehnt: ${fraktion.sprecher.name} bei Basis-Bereitschaft. Beziehung -5.`,
        'r',
      );
    }

    if (tradeoffOptions.action === 'gegenvorschlag') {
      if (state.pk < PK_GEGENVORSCHLAG) return state;
      // Gegenvorschlag: günstigerer Effekt (halbe Werte)
      const abgeschwaecht = Object.fromEntries(
        Object.entries(tradeoff.effect ?? {}).map(([k, v]) => [k, (v as number) * 0.5]),
      ) as Partial<KpiDelta>;
      const newState = applyTradeoffEffects({ ...state, pk: state.pk - PK_GEGENVORSCHLAG }, { effect: abgeschwaecht });
      const fraktionen = newState.bundesratFraktionen.map(f =>
        f.id === fraktionId ? { ...f, beziehung: Math.min(100, f.beziehung + 5) } : f,
      );
      const gesetze = newState.gesetze.map((g, i) => {
        if (i !== lawIdx) return g;
        const lf = { ...(g.lobbyFraktionen ?? {}), [fraktionId]: { ...lobby, tradeoffGegenvorschlag: true } };
        return { ...g, lobbyFraktionen: lf };
      });
      return addLog(
        { ...newState, bundesratFraktionen: fraktionen, gesetze },
        `Gegenvorschlag bei ${fraktion.sprecher.name}: günstigere Alternative. Beziehung +5.`,
        'g',
      );
    }
  }

  return state;
}

const PK_BUNDESLAND_GESPRAECH = 10;
const BUNDESLAND_GESPRAECH_BEZIEHUNG = 10;

/** SMA-395: Bilaterales Gespräch — Land-Beziehung +10, leichter Fraktions-Bonus */
export function bundeslandGespraech(state: GameState, landId: string): GameState {
  if (state.pk < PK_BUNDESLAND_GESPRAECH) return state;
  const land = state.bundesrat.find(l => l.id === landId);
  if (!land) return state;

  const prev = getLandBeziehung(state, landId);
  const landBeziehungen = { ...(state.landBeziehungen ?? {}) };
  landBeziehungen[landId] = Math.min(100, prev + BUNDESLAND_GESPRAECH_BEZIEHUNG);

  let bundesratFraktionen = state.bundesratFraktionen;
  const f = findFraktionForLand(state, landId);
  if (f) {
    bundesratFraktionen = state.bundesratFraktionen.map(fr =>
      fr.id === f.id ? { ...fr, beziehung: Math.min(100, fr.beziehung + 2) } : fr,
    );
  }

  return addLog(
    {
      ...state,
      pk: state.pk - PK_BUNDESLAND_GESPRAECH,
      landBeziehungen,
      bundesratFraktionen,
    },
    `Bilaterales Gespräch mit ${land.name}: Beziehung +${BUNDESLAND_GESPRAECH_BEZIEHUNG}`,
    'g',
  );
}

/** Legacy: Länder-basiertes Lobbying (für Stufe 2 / vereinfachter Bundesrat) */
export function lobbyLand(state: GameState, landId: string): GameState {
  if (state.pk < 15) return state;

  const idx = state.bundesrat.findIndex(l => l.id === landId);
  if (idx === -1) return state;
  const land = state.bundesrat[idx];

  const moodGain = Math.floor(nextRandom() * 2) + 1;
  const bundesrat = state.bundesrat.map((l, i) =>
    i === idx ? { ...l, mood: Math.min(4, l.mood + moodGain) } : l,
  );

  return addLog(
    { ...state, pk: state.pk - 15, bundesrat },
    `Lobbying bei MP ${land.mp} (${land.name}): Stimmung +${moodGain}`,
    '',
  );
}

/**
 * Prüft Kohl-Sonderregel (GDD 3.7.1): Beziehung < 15 → Kohl ruft für das erste
 * Länder-Gesetz, das auf die Bundesratsabstimmung wartet, den Vermittlungsausschuss an
 * (#276, Auslösung in `checkBundesratEvents`). Jedes Gesetz nur einmal.
 */
export function checkKohlSabotage(state: GameState): { triggered: boolean; lawId?: string; fraktionId?: string } {
  const kohl = state.bundesratFraktionen.find(f => f.id === 'ostblock' && f.sonderregel === 'kohl_saboteur');
  if (!kohl || kohl.beziehung >= 15) return { triggered: false };

  const btPassedLaws = state.gesetze.filter(
    g => g.status === 'bt_passed' && g.tags.includes('land') && !g.kohlSabotageTriggered
      && !g.vermittlungAbgeschlossen && state.vermittlungAktiv?.[g.id] == null,
  );
  if (btPassedLaws.length === 0) return { triggered: false };

  const law = btPassedLaws[0];
  return { triggered: true, lawId: law.id, fraktionId: kohl.id };
}

export interface BundesratVoteContext {
  milieus: { id: string; ideologie: { wirtschaft: number; gesellschaft: number; staat: number }; min_complexity: number }[];
  complexity: number;
  /** SMA-312: Gesetz-Relationen für Synergie-Berechnung */
  gesetzRelationen?: Record<string, import('../../types').GesetzRelation[]>;
  /** SMA-390 */
  content?: ContentBundle;
}

/**
 * Prüft ob ein Gesetz ein Einspruchsgesetz ist (Art. 77 Abs. 3/4 GG) — Re-Export aus
 * `gesetzgebungsverfahren.ts` (Default-Ableitung, wenn der Content nichts vorgibt).
 */
export { isEinspruchsgesetz };

/**
 * Vorschau für die UI: Wie ginge die Bundesratsabstimmung aktuell aus — nach Gesetzestyp
 * (Einspruchsgesetz passiert ohne Nein-Mehrheit, Zustimmungsgesetz braucht Ja-Mehrheit,
 * Grundgesetzänderung 2/3)?
 */
export function prognoseBundesratErgebnis(state: GameState, lawId: string, complexity: number): BundesratErgebnis | null {
  const law = state.gesetze.find(g => g.id === lawId);
  if (!law) return null;
  const quoren = bundesratNutztLandgewichte(state) ? BR_QUOREN_STIMMEN : BR_QUOREN_LAENDER;
  return bewerteBundesratAbstimmung(law, calcBundesratMehrheit(state, lawId), quoren, complexity);
}

/** Beschluss nach erfolgreichem Bundesrats-Durchgang: Kosten, Effekte, Milieus, Medien */
function wendeBeschlussAn(
  state: GameState,
  idx: number,
  voteContext: BundesratVoteContext | undefined,
  opts: { ohneNormenkontrolle?: boolean } = {},
): GameState {
  const law = state.gesetze[idx];
  const gesetze = state.gesetze.map((g, i) =>
    i === idx ? { ...g, status: 'beschlossen' as const, blockiert: null, brVermittlungsBonus: undefined } : g,
  );
  let newState: GameState = { ...state, gesetze };
  newState = applyGesetzKosten(newState, law.id);
  newState = scheduleEffects(newState, {
    effekte: law.effekte as Record<string, number>,
    lag: law.lag,
    kurz: law.kurz,
    gesetzId: law.id,
  });
  if (voteContext?.milieus) {
    newState = applyMilieuEffekte(
      newState,
      law.id,
      voteContext.milieus,
      voteContext.complexity,
      voteContext.gesetzRelationen,
    );
  }
  if (law.politikfeldId) {
    newState = setPolitikfeldBeschluss(newState, law.politikfeldId);
  }
  // SMA-330: Proaktive Erfüllung bei Beschluss
  newState = checkProaktiveErfuellung(newState, law.id);
  if (voteContext?.content) {
    newState = applyGesetzMedienAkteureNachBeschluss(newState, law, voteContext.complexity, voteContext.content);
  }
  // Normenkontrolle (Art. 93 GG): wie beim Beschluss ohne Bundesrat — seit jedes Gesetz den
  // Bundesrat passiert, liefe die Klage-Prüfung ab Stufe 2 sonst ins Leere.
  if (!opts.ohneNormenkontrolle) {
    newState = checkNormenkontrollKlage(newState, law, voteContext?.complexity ?? 4);
  }
  return newState;
}

/**
 * #458: Nach Bundestag und Bundesrat legt die Regierung das Gesetz dem Bundespräsidenten vor
 * (Art. 82 GG). Verweigert er die Ausfertigung, tritt es nicht in Kraft (Status `ausfertigung`,
 * Event mit Reaktionen); sonst greift der Beschluss wie bisher. `verweigert` steuert das Log.
 */
function beschliessenOderVerweigern(
  state: GameState,
  idx: number,
  voteContext: BundesratVoteContext | undefined,
): { state: GameState; verweigert: boolean } {
  const verweigert = pruefeAusfertigung(state, state.gesetze[idx], voteContext?.complexity ?? 4);
  if (verweigert) return { state: verweigert, verweigert: true };
  return { state: wendeBeschlussAn(state, idx, voteContext), verweigert: false };
}

/**
 * #458: Fertigt ein Gesetz mit Status `ausfertigung` doch noch aus — nach Nachbesserung,
 * gewonnenem Organstreit oder Einlenken unter Druck. `wirkungFaktor` skaliert die Effekte
 * dauerhaft (Nachbesserung, Auflagen aus Karlsruhe). Mit `ohneNormenkontrolle` entfällt die
 * anschließende Klage-Prüfung (Karlsruhe hat bereits entschieden bzw. das Gesetz ist entschärft).
 */
export function fertigeGesetzAus(
  state: GameState,
  lawId: string,
  voteContext: BundesratVoteContext | undefined,
  opts: { wirkungFaktor?: number; ohneNormenkontrolle?: boolean } = {},
): GameState {
  const idx = state.gesetze.findIndex(g => g.id === lawId);
  if (idx === -1 || state.gesetze[idx].status !== 'ausfertigung') return state;
  const faktor = opts.wirkungFaktor ?? 1;
  let s = state;
  if (faktor !== 1) {
    const law = s.gesetze[idx];
    const effekte = Object.fromEntries(
      Object.entries(law.effekte).map(([k, v]) => [k, typeof v === 'number' ? +(v * faktor).toFixed(2) : v]),
    ) as typeof law.effekte;
    s = { ...s, gesetze: s.gesetze.map((g, i) => (i === idx ? { ...g, effekte } : g)) };
  }
  return wendeBeschlussAn(s, idx, voteContext, { ohneNormenkontrolle: opts.ohneNormenkontrolle });
}

/** BR-Fraktion mit der schlechtesten Beziehung — führt die Anrufung des Vermittlungsausschusses an */
function anrufendeFraktion(state: GameState): string {
  const sortiert = [...state.bundesratFraktionen].sort((a, b) => a.beziehung - b.beziehung);
  return sortiert[0]?.id ?? 'bundesrat';
}

/**
 * Führt die Bundesratsabstimmung durch und wendet das Ergebnis an (Art. 77/78/79 GG):
 * - Zustimmungsgesetz: Ja ≥ 35/69 (Grundgesetzänderung ≥ 46/69) → beschlossen, sonst Blockade
 *   (Vermittlungsausschuss durch die Regierung möglich).
 * - Einspruchsgesetz: beschlossen, solange keine Mehrheit (35/69) mit Nein stimmt. Will der
 *   Bundesrat Einspruch einlegen, ruft er zuerst den Vermittlungsausschuss an (Art. 77 Abs. 3);
 *   erst danach legt er Einspruch ein, den der Bundestag zurückweisen kann.
 */
export function executeBundesratVote(
  state: GameState,
  lawId: string,
  voteContext?: BundesratVoteContext,
): GameState {
  const result = calcBundesratMehrheit(state, lawId);
  const idx = state.gesetze.findIndex((g) => g.id === lawId);
  if (idx === -1) return state;
  const law = state.gesetze[idx];
  const complexity = voteContext?.complexity ?? 4;
  const quoren = bundesratNutztLandgewichte(state) ? BR_QUOREN_STIMMEN : BR_QUOREN_LAENDER;
  const ergebnis = bewerteBundesratAbstimmung(law, result, quoren, complexity);

  if (ergebnis === 'zustande') {
    const { state: newState, verweigert } = beschliessenOderVerweigern(state, idx, voteContext);
    if (verweigert) return newState;
    const text = isEinspruchsgesetz(law) && !result.mehrheit && featureActive(complexity, 'einspruch_vs_zustimmung')
      ? `${law.kurz}: Bundesrat legt keinen Einspruch ein (Einspruchsgesetz) — Wirkung in ${law.lag} Monaten`
      : `${law.kurz} im Bundesrat beschlossen — Wirkung in ${law.lag} Monaten`;
    return addLog(newState, text, 'g');
  }

  if (ergebnis === 'einspruch' || ergebnis === 'einspruch_qualifiziert') {
    // Art. 77 Abs. 3 GG: vor dem Einspruch muss der Bundesrat den Vermittlungsausschuss anrufen
    if (
      featureActive(complexity, 'vermittlungsausschuss')
      && !law.vermittlungAbgeschlossen
      && state.vermittlungAktiv?.[lawId] == null
    ) {
      return bundesratRuftVermittlungAn(state, lawId, anrufendeFraktion(state));
    }
    const qualifiziert = ergebnis === 'einspruch_qualifiziert';
    const gesetze = state.gesetze.map((g, i) =>
      i === idx
        ? {
            ...g,
            status: 'br_einspruch' as const,
            brEinspruchEingelegt: true,
            brEinspruchQualifiziert: qualifiziert,
            brVermittlungsBonus: undefined,
          }
        : g,
    );
    return addLog(
      { ...state, gesetze, ...withPause(state) },
      qualifiziert
        ? `${law.kurz}: Bundesrat legt mit Zweidrittelmehrheit Einspruch ein (Art. 77 Abs. 4 GG). Zurückweisung nur mit 2/3 im Bundestag.`
        : `${law.kurz}: Bundesrat legt Einspruch ein (Art. 77 GG). Bundestag kann mit absoluter Mehrheit zurückweisen.`,
      'r',
    );
  }

  // Zustimmung verweigert: Blockade — Vermittlungsausschuss oder Ebenenwechsel
  const gesetze = state.gesetze.map((g, i) =>
    i === idx
      ? { ...g, status: 'blockiert' as const, blockiert: 'bundesrat' as const, brVermittlungsBonus: undefined }
      : g,
  );
  return addLog(
    { ...state, gesetze, ...withPause(state) },
    istVerfassungsaendernd(law)
      ? `${law.kurz}: Zweidrittelmehrheit im Bundesrat verfehlt (Art. 79 Abs. 2 GG, ${result.ja} Ja)`
      : `${law.kurz}: Bundesrat verweigert die Zustimmung (Zustimmungsgesetz). Vermittlungsausschuss oder Ebenenwechsel möglich.`,
    'r',
  );
}

/**
 * Bundestag weist BR-Einspruch zurück (Art. 77 Abs. 4 GG).
 * Erfordert die absolute Mehrheit der Mitglieder des Bundestags (beim Einspruch mit 2/3 der
 * BR-Stimmen: 2/3) und 15 PK.
 */
export function ueberstimmeBReinspruch(
  state: GameState,
  lawId: string,
  voteContext?: BundesratVoteContext,
): GameState {
  const idx = state.gesetze.findIndex(g => g.id === lawId);
  if (idx === -1) return state;
  const law = state.gesetze[idx];
  if (law.status !== 'br_einspruch') return state;
  if (state.pk < EINSPRUCH_UEBERSTIMMUNG_PK) return state;

  // Art. 77 Abs. 4 GG: absolute Mehrheit der Mitglieder, beim 2/3-Einspruch 2/3
  if (!kannEinspruchZurueckweisen(law)) {
    return addLog(
      state,
      law.brEinspruchQualifiziert
        ? `${law.kurz}: Zweidrittelmehrheit im Bundestag verfehlt (${law.ja}%) — Einspruch bleibt bestehen.`
        : `${law.kurz}: Absolute Mehrheit im Bundestag verfehlt (${law.ja}%) — Einspruch bleibt bestehen.`,
      'r',
    );
  }

  // Zurückweisung erfolgreich
  const { state: newState, verweigert } = beschliessenOderVerweigern(
    { ...state, pk: state.pk - EINSPRUCH_UEBERSTIMMUNG_PK }, idx, voteContext,
  );
  if (verweigert) return newState;
  return addLog(newState, `${law.kurz}: Bundestag weist BR-Einspruch zurück (Art. 77 Abs. 4 GG) — Wirkung in ${law.lag} Monaten`, 'g');
}
