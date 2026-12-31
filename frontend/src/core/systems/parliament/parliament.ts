import type { GameState, Ideologie, Law, ContentBundle } from '../../types';
import type { GesetzRelation } from '../../types';
import { withPause } from '../../eventPause';
import { scheduleEffects } from '../economics/economy';
import { addLog } from '../../engine';
import { applyKongruenzEffekte, getEinbringenPkKosten } from './kongruenz';
import { applyMoodChange } from '../kabinett/characters';
import { applyMilieuEffekte } from '../medien/milieus';
import { setPolitikfeldBeschluss } from './politikfeldDruck';
import { applyGesetzKosten } from '../economics/haushalt';
import { checkProaktiveErfuellung } from '../kabinett/ministerAgenden';
import { getVorstufenBoni } from '../legislation/gesetzLebenszyklus';
import { featureActive } from '../features';
import {
  brauchtBundesrat,
  brAbstimmungsMonat,
  erreichtBundestagsQuorum,
  istEinspruchsverfahren,
  istVerfassungsaendernd,
  istZustimmungsgesetz,
} from '../institutions/gesetzgebungsverfahren';
import { applyEUKofinanzierung } from '../eu';
import { applyFraming } from '../medien/framing';
import { getMedienPkZusatzkosten, adjustMedienKlimaGlobal } from '../medien/medienAkteure';
import { applyGesetzMedienAkteureNachBeschluss } from '../medien/medienEvents';
import { berechneKongruenz } from '../../ideologie';
import { getGesetzIdeologie, getKoalitionspartner } from '../koalition';
import { kannGesetzEingebracht } from '../../gesetz';
import { getKoalitionsStanz } from '../../gesetzAgenda';
import { getNfBundestagBtModifikator, getNfBundestagMedienDelta } from './bundestagNf';
import { nextRandom } from '../../rng';
import { checkNormenkontrollKlage } from '../institutions/verfassungsgericht';
import { getIdeologieMalusFuerBt, pruefePartnerWiderstand } from './ideologiePartner';
import { registerGesetzEinbringung } from './gesetzesstau';
import { gibBundesratStellungnahmeAb } from '../institutions/bundesratStellungnahme';
import { verfassungsKompromissBtModifikator } from '../legislation/verfassungskompromiss';

/**
 * Berechnet das Abweichler-Risiko (0–30%) für ein Gesetz.
 * Basiert auf ideologischer Distanz Gesetz ↔ Koalitionsprofil.
 * Art. 38 GG: Freies Mandat — Abgeordnete können bei kontroversen Themen abweichen.
 */
export function berechneAbweichlerRisiko(
  gesetz: Law,
  spielerIdeologie: Ideologie,
  partnerIdeologie: Ideologie | null,
): number {
  const gesetzIdeologie = getGesetzIdeologie(gesetz);
  const kongruenz = berechneKongruenz(spielerIdeologie, gesetzIdeologie);

  // Basis: (100 - Kongruenz) / 4 → 0-25%
  let risiko = Math.max(0, (100 - kongruenz) / 4);

  // Partner-Malus: +5% wenn Partner-Kongruenz < 40
  if (partnerIdeologie) {
    const partnerKongruenz = berechneKongruenz(partnerIdeologie, gesetzIdeologie);
    if (partnerKongruenz < 40) risiko += 5;
  }

  return Math.min(30, Math.round(risiko));
}

/**
 * Fraktionssitzung einberufen: Abweichler-Risiko halbiert für ein Gesetz.
 * Kosten: 8 PK, Cooldown: 1 pro Monat.
 */
export function fraktionssitzung(state: GameState, gesetzId: string): GameState {
  const PK_KOSTEN = 8;
  if (state.pk < PK_KOSTEN) return state;
  if (state.letzteFraktionssitzungMonat === state.month) return state;

  const eg = (state.eingebrachteGesetze ?? []).find(e => e.gesetzId === gesetzId);
  if (!eg) return state;
  if (eg.fraktionssitzungGehalten) return state;

  const eingebrachteGesetze = (state.eingebrachteGesetze ?? []).map(e =>
    e.gesetzId === gesetzId ? { ...e, fraktionssitzungGehalten: true } : e,
  );

  const law = state.gesetze.find(g => g.id === gesetzId);
  let s: GameState = {
    ...state,
    pk: state.pk - PK_KOSTEN,
    eingebrachteGesetze,
    letzteFraktionssitzungMonat: state.month,
  };
  s = addLog(s, `Fraktionssitzung zu ${law?.kurz ?? gesetzId}: Abweichler-Risiko halbiert`, 'b');
  return s;
}

/** SMA-307: Berechnet effektive BT-Stimmen aus Koalitions-Kongruenz (dynamisch statt statisch). */
export function berechneEffektiveBTStimmen(
  gesetz: Law,
  basis: number,
  spielerIdeologie: Ideologie,
  koalitionspartnerIdeologie: Ideologie | null,
): number {
  const gesetzIdeologie = getGesetzIdeologie(gesetz);

  const spielerKongruenz = berechneKongruenz(spielerIdeologie, gesetzIdeologie);
  const spielerBonus = (spielerKongruenz - 50) / 5;

  const partnerBonus = koalitionspartnerIdeologie
    ? (berechneKongruenz(koalitionspartnerIdeologie, gesetzIdeologie) - 50) / 12
    : 0;

  return Math.max(20, Math.min(90, Math.round(basis + spielerBonus + partnerBonus)));
}

export interface EinbringenContext {
  ausrichtung: Ideologie;
  complexity: number;
  /** Optional: Framing-Key beim Einbringen (SMA-277) */
  framingKey?: string | null;
  /** SMA-312: Gesetz-Relationen für requires/excludes-Prüfung */
  gesetzRelationen?: Record<string, GesetzRelation[]>;
  /** SMA-390: für Medienakteur-Verteilung bei Framing */
  content?: ContentBundle;
  /** SMA-403: Nach Bestätigung im Partner-Widerstand-Modal */
  skipPartnerWiderstandCheck?: boolean;
  /** SMA-403: Bei hinweis/widerstand: Beziehungs-Malus beim Einbringen */
  partnerWiderstandKoalitionsMalus?: number;
  /** SMA-403: Modal bereits bestätigt — pendingPartnerWiderstand nicht erneut setzen */
  fromPartnerWiderstandConfirm?: boolean;
}

export interface GesetzBeschlussContext {
  milieus: { id: string; ideologie: { wirtschaft: number; gesellschaft: number; staat: number }; min_complexity: number }[];
  complexity: number;
  /** SMA-312: Gesetz-Relationen für Synergie-Berechnung */
  gesetzRelationen?: Record<string, GesetzRelation[]>;
  /** SMA-390: Medienakteure bei Beschluss */
  content?: ContentBundle;
}

export type EinbringenOptions = EinbringenContext | { pkRabatt?: number };

function isEinbringenContext(opts: EinbringenOptions | undefined): opts is EinbringenContext {
  return opts != null && 'ausrichtung' in opts && 'complexity' in opts;
}

/** SMA-344: Medienklima-Malus + Log wenn Gesetz NF-Positionen sehr nahekommt */
function applyNfBundestagMedienNachBeschluss(
  state: GameState,
  law: Law,
  complexity: number,
  content?: ContentBundle,
): GameState {
  const delta = getNfBundestagMedienDelta(law);
  if (delta >= 0) return state;
  const s = adjustMedienKlimaGlobal(state, delta, complexity, content);
  return addLog(s, 'game:bundestag.logNfMedienkritik', 'r');
}

/** SMA-280: Prüft ob Einbringen durch Verfassungsgericht-Verfahren blockiert ist */
export function isVerfassungsgerichtBlockiert(state: GameState, law: { politikfeldId?: string | null }): boolean {
  return !!(
    state.verfassungsgerichtAktiv &&
    !state.verfassungsgerichtPausiert &&
    state.verfassungsgerichtPolitikfeldIds?.length &&
    law.politikfeldId &&
    state.verfassungsgerichtPolitikfeldIds.includes(law.politikfeldId)
  );
}

export function einbringen(
  state: GameState,
  lawId: string,
  options?: EinbringenOptions,
): GameState {
  const idx = state.gesetze.findIndex((g) => g.id === lawId);
  if (idx === -1) return state;
  const law = state.gesetze[idx];
  if (law.status !== 'entwurf') return state;

  let baseState = state;
  if (isEinbringenContext(options) && options.fromPartnerWiderstandConfirm) {
    baseState = { ...state, pendingPartnerWiderstand: undefined };
  }

  // SMA-312: requires/excludes blockieren Einbringen
  const relationen = isEinbringenContext(options) ? options.gesetzRelationen : undefined;
  if (!kannGesetzEingebracht(baseState, lawId, relationen)) {
    return state;
  }

  // SMA-280: Verfassungsgericht-Verfahren blockiert Einbringen in betroffenen Politikfeldern
  if (isVerfassungsgerichtBlockiert(baseState, law)) {
    return state;
  }

  let workState = baseState;
  if (
    isEinbringenContext(options) &&
    featureActive(options.complexity, 'koalitionspartner') &&
    featureActive(options.complexity, 'partner_widerstand') &&
    workState.koalitionspartner?.id
  ) {
    const widerstand = pruefePartnerWiderstand(law, workState.koalitionspartner.id, options.complexity, {
      vetoErlaubt: options.complexity >= 4,
    });
    if (widerstand && workState.partnerWiderstandVetoFreigabeGesetzId === lawId) {
      // Koalitionsrunde hat das Gesetz freigegeben (Veto oder Widerstand) — einmalig, ohne Malus
      workState = { ...workState, partnerWiderstandVetoFreigabeGesetzId: undefined };
    } else if (widerstand) {
      const skipModal = options.skipPartnerWiderstandCheck === true;
      if (widerstand.intensitaet === 'veto') {
        if (!skipModal) {
          return {
            ...baseState,
            pendingPartnerWiderstand: {
              lawId,
              framingKey: options.framingKey ?? null,
              intensitaet: 'veto',
              koalitionsMalus: 0,
              partnerId: widerstand.partnerId,
            },
          };
        } else {
          return baseState;
        }
      } else if (!skipModal) {
        return {
          ...baseState,
          pendingPartnerWiderstand: {
            lawId,
            framingKey: options.framingKey ?? null,
            intensitaet: widerstand.intensitaet,
            koalitionsMalus: widerstand.koalitionsMalus,
            partnerId: widerstand.partnerId,
          },
        };
      } else if (options.partnerWiderstandKoalitionsMalus != null) {
        const kp = workState.koalitionspartner;
        workState = {
          ...workState,
          koalitionspartner: {
            ...kp,
            beziehung: Math.max(0, kp.beziehung + options.partnerWiderstandKoalitionsMalus),
          },
        };
      }
    }
  }

  let pkKosten: number;
  let charEffekte: Record<string, number> = {};
  const complexity = isEinbringenContext(options) ? options.complexity : 4;
  const boni = (featureActive(complexity, 'kommunal_pilot') || featureActive(complexity, 'laender_pilot'))
    ? getVorstufenBoni(state, lawId)
    : { pkKostenRabatt: 0, btStimmenBonus: 0, bundesratBonus: 0, kofinanzierung: 0 };

  if (isEinbringenContext(options)) {
    const kongruenz = applyKongruenzEffekte(state, lawId, options.ausrichtung, options.complexity);
    const basePk = getEinbringenPkKosten(kongruenz.pkModifikator);
    const medienZusatz = featureActive(options.complexity, 'medienklima')
      ? getMedienPkZusatzkosten(state.medienKlima ?? 55)
      : 0;
    pkKosten = Math.max(2, basePk - boni.pkKostenRabatt + medienZusatz);
    charEffekte = kongruenz.charEffekte;
  } else {
    const baseCost = 20;
    const rabatt = options?.pkRabatt ?? 0;
    pkKosten = Math.max(2, Math.round(baseCost * (1 - rabatt)) - boni.pkKostenRabatt);
  }

  if (workState.pk < pkKosten) return state;

  // SMA-304: Einbringungs-Lag — Stufe 1: 1 Monat fix, Stufe 2+: law.einbringungsLag oder abgeleitet
  const lagMonths =
    complexity === 1
      ? 1
      : (law.einbringungsLag ?? Math.min(6, Math.max(1, Math.ceil(law.lag / 2))));
  const abstimmungMonat = workState.month + lagMonths;

  const gesetze = workState.gesetze.map((g, i) =>
    i === idx ? { ...g, status: 'eingebracht' as const } : g,
  );
  const eingebrachteGesetze = [...(workState.eingebrachteGesetze ?? []), {
    gesetzId: lawId,
    eingebrachtMonat: workState.month,
    abstimmungMonat,
    lagMonths,
  }];
  let newState: GameState = {
    ...workState,
    pk: workState.pk - pkKosten,
    gesetze,
    eingebrachteGesetze,
  };

  if (workState.gesetzProjekte?.[lawId]) {
    const projekte = newState.gesetzProjekte ?? {};
    newState = {
      ...newState,
      gesetzProjekte: {
        ...projekte,
        [lawId]: { ...projekte[lawId], status: 'bundesebene' },
      },
    };
  }

  if (Object.keys(charEffekte).length > 0) {
    newState = applyMoodChange(newState, charEffekte);
  }

  if (boni.kofinanzierung > 0) {
    newState = applyEUKofinanzierung(newState, boni.kofinanzierung);
  }

  if (isEinbringenContext(options) && options.framingKey) {
    newState = applyFraming(newState, lawId, options.framingKey, options.complexity, options.content);
  }

  // SMA-330: Proaktive Erfüllung — Gesetz passt zu Minister-Agenda
  newState = checkProaktiveErfuellung(newState, lawId);

  // SMA-268: Gesetzesstau — Kosten für Einbringen ohne Koalitions-/Kabinettspflege
  newState = registerGesetzEinbringung(newState);

  // #456: Erster Durchgang — Stellungnahme des Bundesrats als Frühwarnung (Zustimmungsgesetze, ab Stufe 3)
  if (
    isEinbringenContext(options) &&
    featureActive(options.complexity, 'bundesrat_full') &&
    istZustimmungsgesetz(law)
  ) {
    const eingebracht = newState.gesetze.find((g) => g.id === lawId);
    if (eingebracht) newState = gibBundesratStellungnahmeAb(newState, eingebracht);
  }

  const logMsg =
    isEinbringenContext(options) &&
    options.skipPartnerWiderstandCheck &&
    options.partnerWiderstandKoalitionsMalus != null
      ? `${law.kurz} in Bundestag eingebracht — Koalition ${options.partnerWiderstandKoalitionsMalus}`
      : `${law.kurz} in Bundestag eingebracht`;
  return addLog(newState, logMsg, 'hi');
}

export function lobbying(state: GameState, lawId: string): GameState {
  const idx = state.gesetze.findIndex(g => g.id === lawId);
  if (idx === -1) return state;
  const law = state.gesetze[idx];
  const lobbyPkKosten = law.lobby_pk_kosten ?? 12;
  if (state.pk < lobbyPkKosten) return state;
  // SMA-304: Lobbying auch während Ausschussphase (eingebracht)
  if (law.status !== 'entwurf' && law.status !== 'aktiv' && law.status !== 'eingebracht') return state;

  const range = law.lobby_gain_range ?? { min: 2, max: 6 };
  const gain = Math.floor(nextRandom() * (range.max - range.min + 1)) + range.min;
  const gesetze = state.gesetze.map((g, i) => {
    if (i !== idx) return g;
    const ja = Math.min(90, g.ja + gain);
    return { ...g, ja, nein: 100 - ja };
  });

  let newState: GameState = { ...state, pk: state.pk - lobbyPkKosten, gesetze };

  const lobbyMoodEffekte = law.lobby_mood_effekte ?? {};
  if (Object.keys(lobbyMoodEffekte).length > 0) {
    const chars = newState.chars.map(c => {
      const delta = lobbyMoodEffekte[c.id];
      if (delta != null && c.mood > 0) return { ...c, mood: c.mood + delta };
      return c;
    });
    newState = { ...newState, chars };
  }

  return addLog(newState, `Lobbying ${gesetze[idx].kurz}: Zustimmung steigt +${gain}%`, '');
}

/**
 * SMA-270: Ein einzelner, benannter Beitrag zur Bundestags-Ja-Quote — Basis für die
 * Ja-%-Herkunfts-Aufschlüsselung im UI (Issue #270). `key` ist stabil und dient als
 * i18n-Label-Schlüssel (`game:bundestag.jaBreakdown.<key>`).
 */
export interface JaModifikator {
  key:
    | 'koalitionsPrioritaet'
    | 'btStimmenBonus'
    | 'vorstufenBoni'
    | 'nfEffekt'
    | 'ideologieAbstand'
    | 'koalitionsvertragStanz'
    | 'oppositionsKompromiss'
    | 'ohneOppositionsKompromiss';
  delta: number;
}

interface JaModifikatorenErgebnis {
  /** Basis-Ja-Wert des Gesetzes (`law.ja`), inkl. bereits eingepreistem Lobbying. */
  basis: number;
  /** Nur die aktiven (von 0 verschiedenen) Modifikatoren, für die UI-Anzeige. */
  modifikatoren: JaModifikator[];
  /** Basis + Summe aller Modifikatoren, UNGEKLAMMERT (Aufrufer klammern auf max. 95). */
  rohSumme: number;
  /** Ideologie-Abstand-Malus als Rohwert (auch wenn 0) — für den bestehenden Murren-Log. */
  ideologieMalus: number;
}

/**
 * Gemeinsame Berechnung der deterministischen Ja-%-Modifikatoren (Koalitions-Priorität,
 * BT-Stimmen-Bonus, Vorstufen-Boni, NF-Effekt, Ideologie-Abstand, Koalitionsvertrag-Stanz).
 * Das Fraktionsdisziplin-Abweichlerrisiko ist bewusst NICHT enthalten, da es einen
 * Würfelwurf beinhaltet und je Aufrufer unterschiedlich gehandhabt wird (siehe
 * `resolveEingebrachteAbstimmung` und `berechneJaBreakdown`).
 */
function berechneJaModifikatoren(
  state: GameState,
  law: Law,
  lawId: string,
  complexity: number,
  beschlussContext?: GesetzBeschlussContext,
): JaModifikatorenErgebnis {
  const partnerBonus =
    state.koalitionspartner &&
    state.partnerPrioGesetz?.gesetzId === lawId &&
    state.month <= state.partnerPrioGesetz.bisMonat
      ? 5
      : 0;
  const btBonus =
    state.btStimmenBonus && state.month <= state.btStimmenBonus.bisMonat
      ? state.btStimmenBonus.pct
      : 0;
  const vorstufenBtBonus = state.gesetzProjekte?.[lawId]?.boni?.btStimmenBonus ?? 0;
  const nfBtMod = getNfBundestagBtModifikator(law);
  const ideologieMalus =
    featureActive(complexity, 'ideologie_bt_malus')
      ? getIdeologieMalusFuerBt(law, state.spielerPartei?.id, state.koalitionspartner?.id)
      : 0;
  let koalitionStanzMalus = 0;
  if (featureActive(complexity, 'ideologie_bt_malus') && state.koalitionsvertragProfil && state.koalitionspartner) {
    const bundle = beschlussContext?.content;
    const partner = getKoalitionspartner(bundle, state);
    const schluesselthemen = partner.schluesselthemen ?? [];
    const stanz = getKoalitionsStanz(law, state.koalitionsvertragProfil, schluesselthemen);
    if (stanz === 'abgelehnt') {
      const kongruenz = berechneKongruenz(
        state.koalitionsvertragProfil,
        law.ideologie ?? { wirtschaft: 0, gesellschaft: 0, staat: 0 },
      );
      koalitionStanzMalus = kongruenz < 40 ? -25 : -15;
    }
  }

  const modifikatoren: JaModifikator[] = [];
  if (partnerBonus !== 0) modifikatoren.push({ key: 'koalitionsPrioritaet', delta: partnerBonus });
  if (btBonus !== 0) modifikatoren.push({ key: 'btStimmenBonus', delta: btBonus });
  if (vorstufenBtBonus !== 0) modifikatoren.push({ key: 'vorstufenBoni', delta: vorstufenBtBonus });
  if (nfBtMod !== 0) modifikatoren.push({ key: 'nfEffekt', delta: nfBtMod });
  if (ideologieMalus !== 0) modifikatoren.push({ key: 'ideologieAbstand', delta: ideologieMalus });
  if (koalitionStanzMalus !== 0) modifikatoren.push({ key: 'koalitionsvertragStanz', delta: koalitionStanzMalus });

  const rohOhneKompromiss =
    law.ja + partnerBonus + btBonus + vorstufenBtBonus + nfBtMod + ideologieMalus + koalitionStanzMalus;
  // #528 / Art. 79 Abs. 2 GG: GG-Änderungen brauchen Stimmen der Opposition
  const kompromissMod = verfassungsKompromissBtModifikator(law, rohOhneKompromiss, complexity);
  if (kompromissMod > 0) modifikatoren.push({ key: 'oppositionsKompromiss', delta: kompromissMod });
  if (kompromissMod < 0) modifikatoren.push({ key: 'ohneOppositionsKompromiss', delta: kompromissMod });
  const rohSumme = rohOhneKompromiss + kompromissMod;

  return { basis: law.ja, modifikatoren, rohSumme, ideologieMalus };
}

/**
 * SMA-270 (Issue #270): Ja-%-Herkunfts-Aufschlüsselung für die UI — Basis + jeder aktive
 * Modifikator als eigene Zeile, plus das Fraktionsdisziplin-Abweichlerrisiko (0–30%, siehe
 * `berechneAbweichlerRisiko`). Der Würfelwurf selbst passiert erst beim tatsächlichen
 * Beschluss (`resolveEingebrachteAbstimmung`) — hier wird nur das Risiko angezeigt, kein
 * garantierter Abzug.
 */
export function berechneJaBreakdown(
  state: GameState,
  law: Law,
  lawId: string,
  complexity: number,
  beschlussContext?: GesetzBeschlussContext,
): { basis: number; modifikatoren: JaModifikator[]; effectiveJa: number; abweichlerRisiko: number } {
  const { basis, modifikatoren, rohSumme } = berechneJaModifikatoren(state, law, lawId, complexity, beschlussContext);

  let abweichlerRisiko = 0;
  if (featureActive(complexity, 'fraktionsdisziplin')) {
    const spielerIdeologie = state.koalitionsvertragProfil ?? { wirtschaft: 0, gesellschaft: 0, staat: 0 };
    const partnerIdeologie = state.koalitionspartner ? (state.koalitionsvertragProfil ?? null) : null;
    let risiko = berechneAbweichlerRisiko(law, spielerIdeologie, partnerIdeologie);
    const egEntry = (state.eingebrachteGesetze ?? []).find((e) => e.gesetzId === lawId);
    if (egEntry?.fraktionssitzungGehalten) risiko = Math.round(risiko / 2);
    abweichlerRisiko = risiko;
  }

  return { basis, modifikatoren, effectiveJa: Math.min(95, rohSumme), abweichlerRisiko };
}

/** Log nach Bundestagsbeschluss: Verweis auf den zweiten Durchgang im Bundesrat (Art. 77 GG) */
function btPassedLog(law: Law, monate: number, complexity: number): string {
  if (istEinspruchsverfahren(law, complexity) && !istVerfassungsaendernd(law)) {
    return `${law.kurz} durch Bundestag — Einspruchsgesetz: Bundesrat berät in ${monate} Monat(en), Einspruch nur mit eigener Mehrheit.`;
  }
  const quorum = istVerfassungsaendernd(law) ? ' (Grundgesetzänderung: 2/3 nötig)' : '';
  return `${law.kurz} durch Bundestag — Bundesratsabstimmung in ${monate} Monaten${quorum}. Lobbying möglich.`;
}

/**
 * Log bei verfehltem Bundestags-Quorum. `ja` ist das Abstimmungsergebnis nach allen Boni und
 * Abweichlern, nicht der Basiswert `law.ja`. Abgerundet, damit knapp verfehlte 66,4 % nicht
 * als erreichte Schwelle erscheinen.
 */
function btVerfehltLog(law: Law, ja: number): string {
  const ergebnis = Math.max(0, Math.floor(ja));
  return istVerfassungsaendernd(law)
    ? `${law.kurz}: Zweidrittelmehrheit im Bundestag verfehlt (Art. 79 Abs. 2 GG, ${ergebnis}%)`
    : `${law.kurz}: Bundestag-Mehrheit verfehlt (${ergebnis}%)`;
}

export function abstimmen(
  state: GameState,
  lawId: string,
  beschlussContext?: GesetzBeschlussContext,
): GameState {
  const idx = state.gesetze.findIndex((g) => g.id === lawId);
  if (idx === -1) return state;
  const law = state.gesetze[idx];
  if (law.status !== 'aktiv') return state;

  const complexityBt = beschlussContext?.complexity ?? 4;
  const { rohSumme } = berechneJaModifikatoren(state, law, lawId, complexityBt, beschlussContext);
  const effectiveJa = Math.min(95, rohSumme);

  if (erreichtBundestagsQuorum(law, effectiveJa)) {
    const complexity = complexityBt;
    const bundle = beschlussContext?.content;
    // Art. 77 Abs. 1 GG: jedes Bundesgesetz geht an den Bundesrat (sofern auf der Stufe modelliert)
    const needsBundesrat = brauchtBundesrat(complexity);

    if (!needsBundesrat) {
      // Kein Bundesrat (Stufe 1): direkt beschlossen
      const gesetze = state.gesetze.map((g, i) =>
        i === idx ? { ...g, status: 'beschlossen' as const } : g,
      );
      let newState: GameState = { ...state, gesetze };
      newState = applyGesetzKosten(newState, lawId);
      const lawForEffects = {
        effekte: law.effekte as Record<string, number>,
        lag: law.lag,
        kurz: law.kurz,
        gesetzId: law.id,
      };
      newState = scheduleEffects(newState, lawForEffects);

      if (beschlussContext?.milieus) {
        newState = applyMilieuEffekte(
          newState,
          lawId,
          beschlussContext.milieus,
          beschlussContext.complexity,
          beschlussContext.gesetzRelationen,
        );
      }
      if (law.politikfeldId) {
        newState = setPolitikfeldBeschluss(newState, law.politikfeldId);
      }
      // SMA-330: Proaktive Erfüllung bei Beschluss
      newState = checkProaktiveErfuellung(newState, lawId);
      newState = applyNfBundestagMedienNachBeschluss(newState, law, complexity, bundle);
      if (bundle) {
        newState = applyGesetzMedienAkteureNachBeschluss(newState, law, complexity, bundle);
      }

      return addLog(newState, `${law.kurz} beschlossen — Wirkung in ${law.lag} Monaten`, 'g');
    }
    // Bundesrat aktiv: BT passed → zweiter Durchgang im Bundesrat (Zustimmungsgesetz mit Lobbying-Fenster)
    const brVoteMonth = brAbstimmungsMonat(law, state.month, complexity);
    const gesetze = state.gesetze.map((g, i) =>
      i === idx
        ? { ...g, status: 'bt_passed' as const, brVoteMonth }
        : g,
    );
    let brState: GameState = { ...state, gesetze };
    brState = applyNfBundestagMedienNachBeschluss(brState, law, complexity, bundle);
    return addLog(brState, btPassedLog(law, brVoteMonth - state.month, complexity), 'g');
  } else {
    const gesetze = state.gesetze.map((g, i) =>
      i === idx ? { ...g, status: 'blockiert' as const, blockiert: 'bundestag' as const } : g,
    );
    return addLog(
      { ...state, gesetze, ...withPause(state) },
      btVerfehltLog(law, effectiveJa),
      'r',
    );
  }
}

/** SMA-304: Führt Abstimmung für eingebrachtes Gesetz durch (aufgerufen im Tick) */
export function resolveEingebrachteAbstimmung(
  state: GameState,
  eg: { gesetzId: string },
  beschlussContext?: GesetzBeschlussContext,
): GameState {
  if (!eg.gesetzId) return state;
  const idx = state.gesetze.findIndex((g) => g.id === eg.gesetzId);
  if (idx === -1) {
    // Gesetz existiert nicht (mehr) — eingebrachten Eintrag entfernen
    const eingebrachteGesetze = (state.eingebrachteGesetze ?? []).filter(
      (e) => e.gesetzId !== eg.gesetzId,
    );
    return { ...state, eingebrachteGesetze };
  }
  const law = state.gesetze[idx];
  if (law.status !== 'eingebracht') return state;

  const complexity = beschlussContext?.complexity ?? 4;
  const bundle = beschlussContext?.content;
  const { rohSumme, ideologieMalus: ideologieMalusResolve } = berechneJaModifikatoren(
    state,
    law,
    eg.gesetzId,
    complexity,
    beschlussContext,
  );

  // Fraktionsdisziplin: Abweichler-Risiko (Art. 38 GG)
  let abweichlerMalus = 0;
  if (featureActive(complexity, 'fraktionsdisziplin')) {
    const spielerIdeologie = state.koalitionsvertragProfil ?? { wirtschaft: 0, gesellschaft: 0, staat: 0 };
    const partnerIdeologie = state.koalitionspartner
      ? (state.koalitionsvertragProfil ?? null)
      : null;
    let risiko = berechneAbweichlerRisiko(law, spielerIdeologie, partnerIdeologie);
    // Fraktionssitzung halbiert das Risiko
    const egEntry = (state.eingebrachteGesetze ?? []).find(e => e.gesetzId === eg.gesetzId);
    if (egEntry?.fraktionssitzungGehalten) risiko = Math.round(risiko / 2);
    // Würfelwurf gegen Risiko
    if (risiko > 0 && nextRandom() * 100 < risiko) {
      abweichlerMalus = Math.floor(5 + nextRandom() * 8); // -5 bis -12
    }
  }

  const effectiveJa = Math.min(95, rohSumme - abweichlerMalus);
  // Art. 77 Abs. 1 GG: jedes Bundesgesetz geht an den Bundesrat (sofern auf der Stufe modelliert)
  const needsBundesrat = brauchtBundesrat(complexity);
  // Art. 79 Abs. 2 GG: Grundgesetzänderungen brauchen 2/3 der Mitglieder
  const btAngenommen = erreichtBundestagsQuorum(law, effectiveJa);
  const brVoteMonth = brAbstimmungsMonat(law, state.month, complexity);

  const gesetze = state.gesetze.map((g, i) => {
    if (i !== idx) return g;
    if (btAngenommen) {
      if (!needsBundesrat) {
        return { ...g, status: 'beschlossen' as const };
      }
      return {
        ...g,
        status: 'bt_passed' as const,
        brVoteMonth,
      };
    }
    return { ...g, status: 'blockiert' as const, blockiert: 'bundestag' as const };
  });

  const eingebrachteGesetze = (state.eingebrachteGesetze ?? []).filter(
    (e) => e.gesetzId !== eg.gesetzId,
  );
  let newState: GameState = { ...state, gesetze, eingebrachteGesetze };

  // Abweichler-Log wenn Malus getriggert wurde
  if (abweichlerMalus > 0) {
    newState = addLog(newState, `Abweichler in der Fraktion: ${abweichlerMalus} Stimmen verloren bei ${law.kurz}`, 'r');
  }

  // Ideologie-Malus sichtbar machen (ab Stufe 2 aktiv, sonst scheitern Gesetze „aus dem Nichts“)
  if (ideologieMalusResolve <= -15) {
    newState = addLog(
      newState,
      `Koalitionsfraktionen murren: ideologischer Abstand kostet ${Math.abs(ideologieMalusResolve)}% Ja-Stimmen bei ${law.kurz}`,
      'r',
    );
  }

  if (btAngenommen) {
    if (!needsBundesrat) {
      newState = applyGesetzKosten(newState, eg.gesetzId);
      const lawForEffects = {
        effekte: law.effekte as Record<string, number>,
        lag: law.lag,
        kurz: law.kurz,
        gesetzId: law.id,
      };
      newState = scheduleEffects(newState, lawForEffects);
      if (beschlussContext?.milieus) {
        newState = applyMilieuEffekte(
          newState,
          eg.gesetzId,
          beschlussContext.milieus,
          beschlussContext.complexity,
          beschlussContext.gesetzRelationen,
        );
      }
      if (law.politikfeldId) {
        newState = setPolitikfeldBeschluss(newState, law.politikfeldId);
      }
      // SMA-330: Proaktive Erfüllung bei Beschluss
      newState = checkProaktiveErfuellung(newState, eg.gesetzId);
      newState = applyNfBundestagMedienNachBeschluss(newState, law, complexity, bundle);
      if (bundle) {
        newState = applyGesetzMedienAkteureNachBeschluss(newState, law, complexity, bundle);
      }
      // Normenkontrolle: BVerfG-Klage prüfen (Art. 94 GG)
      newState = checkNormenkontrollKlage(newState, law, complexity);
      return addLog(newState, `${law.kurz} beschlossen — Wirkung in ${law.lag} Monaten`, 'g');
    }
    newState = applyNfBundestagMedienNachBeschluss(newState, law, complexity, bundle);
    return addLog(newState, btPassedLog(law, brVoteMonth - state.month, complexity), 'g');
  }
  return addLog(
    { ...newState, ...withPause(state) },
    btVerfehltLog(law, effectiveJa),
    'r',
  );
}
