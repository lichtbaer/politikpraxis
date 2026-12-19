import type { GameState, Ideologie, KoalitionspartnerContent, KoalitionspartnerParteiId, SpielerParteiState } from '../types';
import { addLog } from '../engine';
import { withPause, getAutoPauseLevel } from '../eventPause';
import { verbrauchePK } from '../pk';
import { featureActive } from './features';
import { applyMoodChange } from './kabinett/characters';
import { scheduleEffects } from './economics/economy';
import { berechneKongruenz } from '../ideologie';
import { MILIEU_TO_ZUST } from '../constants';
import {
  ALLE_PARTEIEN,
  GRUENE,
  MILIEU_NAMES,
  VERBAND_KURZ,
  buildKoalitionspartnerContent,
} from '../../data/defaults/koalitionspartner';
import type { SpielerParteiId } from '../../data/defaults/parteien';
import { resetGesetzesstau } from './parliament/gesetzesstau';

/** Schlüsselthemen-Druck: Beziehungsabzug pro Monat und insgesamt (Stufe 2+, ab Monat 24). */
export const SCHLUESSELTHEMEN_MALUS_MONAT = 2;
export const SCHLUESSELTHEMEN_MALUS_MAX = 20;

/** #283: Alle möglichen Koalitionspartner sortiert nach Ideologie-Distanz (nächster zuerst) */
export function berechneKoalitionspartnerKandidaten(
  spielerParteiId: SpielerParteiId,
  spielerIdeologie: Ideologie,
): { parteiId: KoalitionspartnerParteiId; distanz: number }[] {
  const kandidaten = ALLE_PARTEIEN.filter((p) => p.id !== spielerParteiId);
  const mitDistanz = kandidaten.map((p) => ({
    parteiId: p.id,
    distanz: 100 - berechneKongruenz(spielerIdeologie, p.ideologie),
  }));
  mitDistanz.sort((a, b) => a.distanz - b.distanz);
  return mitDistanz;
}

/** SMA-299: Berechnet Koalitionspartner aus Ideologie-Distanz (niedrigste Distanz = nächster Partner) */
export function berechneKoalitionspartner(
  spielerParteiId: SpielerParteiId,
  spielerIdeologie: Ideologie,
): KoalitionspartnerParteiId {
  return berechneKoalitionspartnerKandidaten(spielerParteiId, spielerIdeologie)[0].parteiId;
}


/** Holt Koalitionspartner-Content (SMA-299: dynamisch aus State wenn vorhanden) */
export function getKoalitionspartner(
  content?: { koalitionspartner?: KoalitionspartnerContent },
  state?: { koalitionspartner?: { id: KoalitionspartnerParteiId }; spielerPartei?: SpielerParteiState },
): KoalitionspartnerContent {
  if (state?.koalitionspartner?.id && state?.spielerPartei?.id) {
    return buildKoalitionspartnerContent(state.koalitionspartner.id, state.spielerPartei.id);
  }
  return content?.koalitionspartner ?? GRUENE;
}

/** Holt Milieu-Zustimmung aus State (aus zust abgeleitet wenn milieuZustimmung fehlt) */
function getMilieuZustimmung(state: GameState, milieuId: string): number {
  const explicit = state.milieuZustimmung?.[milieuId];
  if (explicit != null) return explicit;
  const zustKey = MILIEU_TO_ZUST[milieuId];
  if (zustKey && state.zust) return state.zust[zustKey] ?? 50;
  return 50;
}

/** Holt Verbands-Beziehung */
function getVerbandsBeziehung(state: GameState, verbandId: string): number {
  return state.verbandsBeziehungen?.[verbandId] ?? 50;
}

/** Holt Milieu-Namen für Log */
function getMilieuName(milieuId: string): string {
  return MILIEU_NAMES[milieuId] ?? milieuId;
}

/** Holt Verband-Kurzbezeichnung */
function getVerbandKurz(verbandId: string): string {
  return VERBAND_KURZ[verbandId] ?? verbandId;
}

/** Berechnet Koalitionsvertrag-Profil (60% Spieler, 40% Partner) */
export function berechneKoalitionsvertragProfil(
  spielerAusrichtung: Ideologie,
  partner: KoalitionspartnerContent,
): Ideologie {
  return {
    wirtschaft: Math.round(spielerAusrichtung.wirtschaft * 0.6 + partner.ideologie.wirtschaft * 0.4),
    gesellschaft: Math.round(spielerAusrichtung.gesellschaft * 0.6 + partner.ideologie.gesellschaft * 0.4),
    staat: Math.round(spielerAusrichtung.staat * 0.6 + partner.ideologie.staat * 0.4),
  };
}

/** Default-Ideologie für Gesetze ohne explizite ideologie (ee, bp, wb etc.) */
const GESETZ_IDEOLOGIE: Record<string, Ideologie> = {
  ee: { wirtschaft: -30, gesellschaft: -60, staat: -20 },
  bp: { wirtschaft: -50, gesellschaft: -40, staat: -30 },
  wb: { wirtschaft: -45, gesellschaft: -35, staat: -25 },
};

/** SMA-307: Exportiert für dynamische BT-Stimmen-Berechnung */
export function getGesetzIdeologie(law: { id: string; ideologie?: Ideologie }): Ideologie {
  return law.ideologie ?? GESETZ_IDEOLOGIE[law.id] ?? { wirtschaft: 0, gesellschaft: 0, staat: 0 };
}

/**
 * #483: `koalitionsvertragScore` misst die Abweichung vom Koalitionsvertrag (0 = vertragstreu,
 * 100 = offener Bruch). Bisher stieg er nur bei Kongruenz < 30. Die kommt bei realem Content nie
 * vor: Alle Gesetze liegen bei 55–98, und tatsächlich beschlossen werden praktisch nur Gesetze ab
 * ca. 82, weil ideologisch fernere im Bundestag scheitern. Der Score blieb deshalb immer 0.
 * Die Stufen unten sind auf die Spannweite beschlossener Gesetze kalibriert.
 */
export const KV_ABWEICHUNG_STUFEN: ReadonlyArray<{ unter: number; delta: number }> = [
  { unter: 84, delta: 10 },
  { unter: 88, delta: 5 },
];
/** Ab dieser Kongruenz zahlt ein Gesetz auf die Vertragstreue ein (Abweichung sinkt). */
export const KV_KONGRUENZ_TREU = 94;
export const KV_TREUE_DELTA = -3;
/** Monatlicher Abbau der Abweichung (Stufe 4) */
export const KV_ABWEICHUNG_ABBAU_MONAT = 1;

/** Änderung der KV-Abweichung durch ein beschlossenes Gesetz mit dieser Kongruenz zum Vertragsprofil. */
export function kvAbweichungDelta(kongruenz: number): number {
  for (const stufe of KV_ABWEICHUNG_STUFEN) {
    if (kongruenz < stufe.unter) return stufe.delta;
  }
  return kongruenz >= KV_KONGRUENZ_TREU ? KV_TREUE_DELTA : 0;
}

/**
 * Koalitionsvertrag-Erfüllung 0–1 für Bilanz, Wahl und Auswertung (#483):
 * Anteil erfüllter Schlüsselthemen des Partners (Stufe 2+) × (1 − Abweichung/100, nur Stufe 4).
 * Ohne Koalitionspartner gilt der Vertrag als erfüllt. Bis #483 wurde der Abweichungs-Score hier
 * direkt als Erfüllung gelesen — dadurch galt jeder Vertrag als zu 0 % erfüllt.
 */
export function koalitionsvertragErfuellung(
  state: Pick<GameState, 'koalitionspartner' | 'spielerPartei'>,
): number {
  const kp = state.koalitionspartner;
  if (!kp) return 1;
  const themen = getKoalitionspartner(undefined, state).schluesselthemen ?? [];
  const erfuellt = (kp.schluesselthemenErfuellt ?? []).filter((t) => themen.includes(t)).length;
  const quote = themen.length > 0 ? erfuellt / themen.length : 1;
  const treue = 1 - (kp.koalitionsvertragScore ?? 0) / 100;
  return Math.max(0, Math.min(1, quote * treue));
}

/** Koalitionsvertrag-Score nach Gesetzesbeschluss aktualisieren (Stufe 4) */
export function updateKoalitionsvertragScore(
  state: GameState,
  gesetzId: string,
  content: { koalitionspartner?: KoalitionspartnerContent },
  complexity: number,
): GameState {
  if (!state.koalitionspartner) return state;

  let kp = { ...state.koalitionspartner };
  let next = state;

  // Schlüsselthemen-Tracker (Stufe 2+): prüfe ob beschlossenes Gesetz ein Schlüsselthema erfüllt
  if (featureActive(complexity, 'koalitionsvertrag_tracker')) {
    const partner = getKoalitionspartner(content, state);
    const law = state.gesetze.find(g => g.id === gesetzId);
    if (law && partner.schluesselthemen?.length) {
      const erfuellt = kp.schluesselthemenErfuellt ?? [];
      for (const thema of partner.schluesselthemen) {
        if (erfuellt.includes(thema)) continue;
        // Thema erfüllt wenn: Gesetz-ID = Thema ODER Gesetz-Politikfeld = Thema
        if (gesetzId === thema || law.politikfeldId === thema) {
          kp = {
            ...kp,
            schluesselthemenErfuellt: [...erfuellt, thema],
            beziehung: Math.min(100, kp.beziehung + 5),
          };
          next = addLog(
            next,
            `Koalitionsvertrag: Schlüsselthema „${thema}" erfüllt — Beziehung +5`,
            'g',
          );
        }
      }
    }
  }

  // Kongruenz-Score (Stufe 4)
  if (featureActive(complexity, 'koalitionsvertrag_score') && state.koalitionsvertragProfil) {
    const law = state.gesetze.find(g => g.id === gesetzId);
    if (law) {
      const gesetzIdeologie = getGesetzIdeologie(law);
      const kongruenz = berechneKongruenz(state.koalitionsvertragProfil, gesetzIdeologie);
      const delta = kvAbweichungDelta(kongruenz);
      if (delta !== 0) {
        kp = { ...kp, koalitionsvertragScore: Math.max(0, Math.min(100, kp.koalitionsvertragScore + delta)) };
      }
    }
  }

  // Koalitions-Stanz-Malus: abgelehnte Gesetze belasten Koalitionsbeziehung (Stufe 2+)
  if (featureActive(complexity, 'koalitionsvertrag_tracker') && state.koalitionsvertragProfil) {
    const partner = getKoalitionspartner(content, state);
    const law = state.gesetze.find(g => g.id === gesetzId);
    if (law) {
      const gesetzIdeologie = getGesetzIdeologie(law);
      const kongruenz = berechneKongruenz(state.koalitionsvertragProfil, gesetzIdeologie);
      const imVertrag = partner.schluesselthemen?.some(
        (t) => t === gesetzId || t === law.politikfeldId,
      );
      if (!imVertrag && kongruenz < 50) {
        kp = { ...kp, beziehung: Math.max(0, kp.beziehung - 5) };
        next = addLog(
          next,
          `Koalitionskritisches Gesetz beschlossen — Beziehung −5`,
          'r',
        );
      }
    }
  }

  return { ...next, koalitionspartner: kp };
}

/** Koalitionspartner-Tick (monatlich) */
export function tickKoalitionspartner(
  state: GameState,
  content: { koalitionspartner?: KoalitionspartnerContent; charEvents?: Record<string, import('../types').GameEvent> },
  complexity: number,
): GameState {
  if (!featureActive(complexity, 'koalitionspartner')) return state;
  const kp = state.koalitionspartner;
  if (!kp) return state;

  const partner = getKoalitionspartner(content, state);
  let next: GameState = { ...state, koalitionspartner: { ...kp } };

  // Abweichung baut sich langsam ab (Stufe 4)
  if (featureActive(complexity, 'koalitionsvertrag_score')) {
    next.koalitionspartner!.koalitionsvertragScore = Math.max(
      0,
      next.koalitionspartner!.koalitionsvertragScore - KV_ABWEICHUNG_ABBAU_MONAT,
    );
  }

  // Milieu-Alarm: Kernmilieus des Partners prüfen
  for (const milieuId of partner.kernmilieus) {
    const zustimmung = getMilieuZustimmung(state, milieuId);
    const eventKey = `milieu_alarm_${milieuId}`;
    if (zustimmung < 35 && !state.firedEvents.includes(eventKey)) {
      const kpNext = next.koalitionspartner!;
      next = {
        ...next,
        koalitionspartner: { ...kpNext, beziehung: Math.max(0, kpNext.beziehung - 8) },
        firedEvents: [...next.firedEvents, eventKey],
      };
      next = addLog(
        next,
        `${partner.name}: Unzufriedenheit bei ${getMilieuName(milieuId)} wächst.`,
        'r',
      );
    }
  }

  // Verbands-Veto: Kernverbände prüfen
  for (const verbandId of partner.kernverbaende) {
    const bez = getVerbandsBeziehung(state, verbandId);
    if (bez < 20) {
      const kpNext = next.koalitionspartner!;
      next = {
        ...next,
        koalitionspartner: { ...kpNext, beziehung: Math.max(0, kpNext.beziehung - 8) },
      };
      next = addLog(
        next,
        `${partner.name}: ${getVerbandKurz(verbandId)}-Konflikt belastet Koalition.`,
        'r',
      );
    }
  }

  // Koalitionsvertrag-Schlüsselthemen Druck (Stufe 2+, ab Monat 24): unter 50 % Erfüllung
  // monatlich −2 Beziehung, insgesamt höchstens SCHLUESSELTHEMEN_MALUS_MAX. Ungedeckelt summierte
  // sich das bis Monat 48 auf −50 und beendete viele Legislaturen kurz vor der Wahl.
  if (
    featureActive(complexity, 'koalitionsvertrag_tracker') &&
    state.month >= 24
  ) {
    const themen = partner.schluesselthemen ?? [];
    const erfuellt = (next.koalitionspartner?.schluesselthemenErfuellt ?? []).filter(t => themen.includes(t));
    const gesamt = themen.length;
    const erfuellungsQuote = gesamt > 0 ? erfuellt.length / gesamt : 1;
    const bisher = next.koalitionspartner?.schluesselthemenMalus ?? 0;
    if (erfuellungsQuote < 0.5 && next.koalitionspartner && bisher < SCHLUESSELTHEMEN_MALUS_MAX) {
      const kpNext = next.koalitionspartner;
      const abzug = Math.min(SCHLUESSELTHEMEN_MALUS_MONAT, SCHLUESSELTHEMEN_MALUS_MAX - bisher);
      next = {
        ...next,
        koalitionspartner: {
          ...kpNext,
          beziehung: Math.max(0, kpNext.beziehung - abzug),
          schluesselthemenMalus: bisher + abzug,
        },
      };
      // Warnung nur alle 6 Monate
      if (state.month % 6 === 0) {
        next = addLog(
          next,
          `${partner.name}: Koalitionsvertrag wird nicht eingehalten (${erfuellt.length}/${gesamt} Themen)`,
          'r',
        );
      }
    }
  }

  // Koalitionsvertrag-Score Eskalation (Stufe 4)
  const kvScore = next.koalitionspartner?.koalitionsvertragScore ?? 0;
  if (
    featureActive(complexity, 'koalitionsvertrag_score') &&
    kvScore >= 70 &&
    !state.firedEvents.includes('koalitionskrise_warning')
  ) {
    const ev = content.charEvents?.['koalitionskrise_ultimatum'] as import('../types').GameEvent | undefined;
    if (ev) {
      next = {
        ...next,
        activeEvent: ev,
        ...withPause(next, getAutoPauseLevel(ev)),
        firedEvents: [...next.firedEvents, 'koalitionskrise_warning'],
      };
    }
  }

  return next;
}

/** Prüft Koalitionsbruch (Beziehung < 15) und triggert Event oder Spielende */
export function checkKoalitionsbruch(
  state: GameState,
  content: { charEvents?: Record<string, import('../types').GameEvent> },
  complexity: number,
): GameState {
  if (!featureActive(complexity, 'koalitionspartner')) return state;
  if (!state.koalitionspartner || state.activeEvent || state.gameOver) return state;
  if (state.koalitionspartner.beziehung >= 15) {
    if (state.koalitionsbruchSeitMonat != null) {
      return { ...state, koalitionsbruchSeitMonat: undefined };
    }
    return state;
  }

  const seitMonat = state.koalitionsbruchSeitMonat;
  if (seitMonat != null && state.month >= seitMonat + 3) {
    // #482: Partner kündigt die Koalition — eigener Grund neben dem Stabilitäts-Bruch
    return { ...state, gameOver: true, won: false, speed: 0, spielendeGrund: 'partner_kuendigt' };
  }

  if (seitMonat == null) {
    const ev = content.charEvents?.['koalitionsbruch'];
    if (ev) {
      return {
        ...state,
        koalitionsbruchSeitMonat: state.month,
        activeEvent: ev,
        ...withPause(state, getAutoPauseLevel(ev)),
        firedEvents: [...state.firedEvents, 'koalitionsbruch'],
      };
    }
  }

  return state;
}

// --- Spieler-Aktionen ---

/** Koalitionsrunde: 15 PK → +8 Beziehung, Chars mit Partner-Nähe +1 Mood */
export function koalitionsrunde(
  state: GameState,
  _content: { koalitionspartner?: KoalitionspartnerContent },
  complexity: number,
): GameState {
  if (!featureActive(complexity, 'koalitionspartner')) return state;
  const kp = state.koalitionspartner;
  if (!kp) return state;

  const next = verbrauchePK(state, 15);
  if (!next) return state;

  const newBeziehung = Math.min(100, kp.beziehung + 8);
  let result: GameState = {
    ...next,
    koalitionspartner: { ...kp, beziehung: newBeziehung },
  };

  // Chars mit Partner-Nähe (Kongruenz > 60) +1 Mood — vereinfacht: alle Chars +1 wenn mood < 4
  const charMood: Record<string, number> = {};
  for (const c of result.chars) {
    if (c.mood < 4) charMood[c.id] = 1;
  }
  if (Object.keys(charMood).length > 0) {
    result = applyMoodChange(result, charMood);
  }

  result = resetGesetzesstau(result);
  return addLog(result, 'Koalitionsrunde — Beziehung +8', 'g');
}

/** Prioritätsgespräch: 20 PK → Partner priorisiert Gesetz für 3 Monate */
export function prioritaetsgespraech(state: GameState, gesetzId: string, complexity: number): GameState {
  if (!featureActive(complexity, 'koalitionspartner')) return state;
  if (!state.koalitionspartner) return state;

  const next = verbrauchePK(state, 20);
  if (!next) return state;

  return addLog(
    resetGesetzesstau({
      ...next,
      partnerPrioGesetz: { gesetzId, bisMonat: next.month + 3 },
    }),
    `Prioritätsgespräch: ${gesetzId} für 3 Monate priorisiert`,
    'g',
  );
}

/** Holt Partner-Forderung für Zugeständnis */
function getPartnerForderung(
  content: { koalitionspartner?: KoalitionspartnerContent },
  forderungId: string,
  state?: { koalitionspartner?: { id: KoalitionspartnerParteiId }; spielerPartei?: SpielerParteiState },
) {
  const partner = getKoalitionspartner(content, state);
  return partner.forderungen?.find(f => f.id === forderungId);
}

/** PK-Kosten eines Zugeständnisses an den Koalitionspartner */
export const ZUGESTAENDNIS_PK = 8;

/** Ist die Forderung in dieser Legislatur bereits erfüllt worden? */
export function istForderungErfuellt(state: GameState, forderungId: string): boolean {
  return state.koalitionspartner?.erfuellteForderungen?.includes(forderungId) ?? false;
}

/**
 * Zugeständnis: ZUGESTAENDNIS_PK + KPI-Kosten → +15 Beziehung.
 * Jede Forderung ist nur einmal pro Legislatur erfüllbar (vorher: gratis und beliebig
 * wiederholbar, damit ließ sich ein Koalitionsbruch per Klick-Spam verhindern).
 */
export function koalitionsZugestaendnis(
  state: GameState,
  forderungId: string,
  content: { koalitionspartner?: KoalitionspartnerContent },
  complexity: number,
): GameState {
  if (!featureActive(complexity, 'koalitionspartner')) return state;
  if (!state.koalitionspartner) return state;
  if (istForderungErfuellt(state, forderungId)) return state;

  const forderung = getPartnerForderung(content, forderungId, state);
  if (!forderung) return state;

  const bezahlt = verbrauchePK(state, ZUGESTAENDNIS_PK);
  if (!bezahlt) return state;

  let next = scheduleEffects(bezahlt, {
    effekte: forderung.effekte as Record<string, number>,
    lag: 1,
    kurz: `Zugeständnis: ${forderung.label}`,
    gesetzId: `koalition:${forderungId}`,
  });

  const kp = next.koalitionspartner;
  if (!kp) return next;
  next = {
    ...next,
    koalitionspartner: {
      ...kp,
      beziehung: Math.min(100, kp.beziehung + 15),
      erfuellteForderungen: [...(kp.erfuellteForderungen ?? []), forderungId],
    },
  };

  return addLog(next, `Zugeständnis an Koalitionspartner: ${forderung.label} — Beziehung +15`, 'g');
}

