import type { GameState, GameEvent, Law, KPI, ContentBundle, BundesratFraktion, NormenkontrollUrteil } from '../../types';
import { withPause } from '../../eventPause';
import { addLog } from '../../engine';
import { featureActive } from '../features';
import { clamp } from '../../constants';
import { getGesetzIdeologie } from '../koalition';
import { adjustMedienKlimaGlobal } from '../medien/medienAkteure';
import { nextRandom } from '../../rng';
import { istVerfassungsaendernd } from './gesetzgebungsverfahren';

/**
 * Normenkontrolle beim Bundesverfassungsgericht (Art. 93 GG).
 *
 * Nach Beschluss eines Gesetzes kann die Opposition oder eine
 * Bundesrat-Fraktion Klage einreichen. Das Verfahren dauert 4-8 Monate.
 */

/**
 * Antragsberechtigung für die abstrakte Normenkontrolle (Art. 93 Abs. 1 Nr. 2 GG):
 * Bundesregierung, Landesregierung oder ein Viertel der Bundestagsmitglieder.
 * Die Opposition (als Sitzanteil, 0–100%) muss dieses Quorum erreichen; alternativ
 * kann eine zerstrittene Landesregierung als Klägerin auftreten.
 */
const NORMENKONTROLLE_OPPOSITION_QUORUM = 25;

/** Beziehungswert, unterhalb dessen ein Bundesland als potenzielle Klägerin gilt. */
const NORMENKONTROLLE_LAND_BEZIEHUNG_SCHWELLE = 25;

/** Ermittelt die zerstrittenste Landesregierung als mögliche Klägerin (falls vorhanden). */
function findLandKlaeger(fraktionen: BundesratFraktion[]): BundesratFraktion | null {
  const kandidaten = fraktionen
    .filter(f => f.beziehung < NORMENKONTROLLE_LAND_BEZIEHUNG_SCHWELLE)
    .sort((a, b) => a.beziehung - b.beziehung);
  return kandidaten[0] ?? null;
}

/** Berechnet die Klage-Wahrscheinlichkeit (0–40%) für ein beschlossenes Gesetz. */
export function berechneKlageWahrscheinlichkeit(
  law: Law,
  oppositionStaerke: number,
  bundesratFraktionen: { beziehung: number }[],
): number {
  let prob = 5; // Basis

  // Ideologische Extremität: Achsenwert > 60 → +15%
  const ideo = getGesetzIdeologie(law);
  if (Math.abs(ideo.wirtschaft) > 60 || Math.abs(ideo.gesellschaft) > 60 || Math.abs(ideo.staat) > 60) {
    prob += 15;
  }

  // Oppositions-Stärke: staerke / 10
  prob += Math.floor(oppositionStaerke / 10);

  // Bundesrat-Fraktion mit Beziehung < 25: +10%
  if (bundesratFraktionen.some(f => f.beziehung < 25)) {
    prob += 10;
  }

  return Math.min(40, prob);
}

/** Baut das Normenkontroll-Event mit 3 Reaktionen */
function buildNormenkontrollEvent(law: Law, landKlaeger: BundesratFraktion | null): GameEvent {
  const klaegerText = landKlaeger
    ? `Die Landesregierung ${landKlaeger.name} hat als Klägerin`
    : 'Die Opposition hat mit einem Viertel der Bundestagsmitglieder';
  return {
    id: `normenkontrolle_${law.id}`,
    type: 'warn',
    icon: '⚖️',
    typeLabel: 'Bundesverfassungsgericht',
    title: `Normenkontrollklage: ${law.kurz}`,
    quote: '„Das Gericht wird die Verfassungsmäßigkeit des Gesetzes prüfen." — Präsidentin des BVerfG',
    context: `${klaegerText} eine abstrakte Normenkontrolle (Art. 93 Abs. 1 Nr. 2 GG) gegen das ${law.kurz} beim Bundesverfassungsgericht eingereicht. Das Verfahren wird mehrere Monate dauern. Das Gesetz bleibt vorerst in Kraft.`,
    ticker: `BVerfG: Normenkontrollklage gegen ${law.kurz}`,
    choices: [
      {
        label: 'Nachbesserung vorbereiten',
        desc: 'Juristen beauftragen, eine verfassungskonforme Nachbesserung auszuarbeiten — schützt bei teilweiser Verfassungswidrigkeit.',
        cost: 12,
        type: 'primary',
        effect: {},
        log: `Nachbesserungsentwurf für ${law.kurz} in Arbeit.`,
        key: 'normenkontrolle_nachbesserung',
      },
      {
        label: 'Gelassen akzeptieren',
        desc: 'Öffentlich Vertrauen in die Verfassungsmäßigkeit bekunden. Bei positivem Urteil: Medienklima +3.',
        cost: 0,
        type: 'safe',
        effect: {},
        log: `Regierung zeigt Vertrauen in Verfassungsmäßigkeit von ${law.kurz}.`,
        key: 'normenkontrolle_akzeptieren',
      },
      {
        label: 'Urteil öffentlich kritisieren',
        desc: 'Die Klage als politisch motiviert darstellen. Polarisiert: progressive Milieus unterstützen, traditionelle kritisieren.',
        cost: 5,
        type: 'danger',
        effect: {},
        medienklima_delta: -5,
        log: `Regierung kritisiert Normenkontrollklage als parteipolitisch.`,
        key: 'normenkontrolle_kritisieren',
      },
    ],
    auto_pause: 'always',
    lawId: law.id,
  };
}

/**
 * Prüft nach Gesetzesbeschluss, ob eine Normenkontrollklage eingereicht wird.
 * Wird im Engine-Tick nach Beschluss aufgerufen.
 */
export function checkNormenkontrollKlage(
  state: GameState,
  law: Law,
  complexity: number,
): GameState {
  if (!featureActive(complexity, 'normenkontrolle')) return state;
  if (state.activeEvent) return state;

  const oppStaerke = state.opposition?.staerke ?? 40;
  const landKlaeger = findLandKlaeger(state.bundesratFraktionen);

  // Antragsberechtigung (Art. 93 Abs. 1 Nr. 2 GG): Opposition braucht ¼ der
  // Bundestagssitze, sonst kann nur eine zerstrittene Landesregierung klagen.
  const klageberechtigt = oppStaerke >= NORMENKONTROLLE_OPPOSITION_QUORUM || landKlaeger != null;
  if (!klageberechtigt) return state;

  const prob = berechneKlageWahrscheinlichkeit(law, oppStaerke, state.bundesratFraktionen);

  // Würfelwurf
  if (nextRandom() * 100 >= prob) return state;

  // Verfahrensdauer: 4-8 Monate
  const dauer = 4 + Math.floor(nextRandom() * 5);
  const event = buildNormenkontrollEvent(law, landKlaeger);

  const verfahren = [...(state.normenkontrollVerfahren ?? []), {
    gesetzId: law.id,
    klagemonat: state.month,
    urteilMonat: state.month + dauer,
  }];

  let s: GameState = {
    ...state,
    activeEvent: event,
    normenkontrollVerfahren: verfahren,
    ...withPause(state),
  };

  s = addLog(s, `Normenkontrollklage gegen ${law.kurz} — Urteil in ${dauer} Monaten`, 'r');
  return s;
}

/** Urteilsergebnisse: verfassungskonform, teilweise, verfassungswidrig */
type Urteil = 'konform' | 'teilweise' | 'widrig';

/**
 * #461: Urteilswahrscheinlichkeiten aus dem Verfassungsrisiko statt festem 40/40/20-Raster.
 * Formel dokumentiert in `docs/game-design/spielsysteme.md` (Normenkontrolle).
 */
/** Grundrisiko, dass ein unstrittiges Gesetz ganz gekippt wird */
export const URTEIL_WIDRIG_BASIS = 0.05;
/** Zusatz bei maximalem Risiko (quadratisch: erst extreme Gesetze werden häufig nichtig) */
export const URTEIL_WIDRIG_RISIKO = 0.35;
/** Grundwahrscheinlichkeit für „teilweise verfassungswidrig“ (Auflagen, Übergangsfristen) */
export const URTEIL_TEILWEISE_BASIS = 0.2;
/** Zusatz für „teilweise“ bei maximalem Risiko (linear) */
export const URTEIL_TEILWEISE_RISIKO = 0.35;
/**
 * Faktor für Grundgesetzänderungen (Art. 79 Abs. 2 GG): Sie sind nur an der Ewigkeitsklausel
 * (Art. 79 Abs. 3 GG) zu messen und werden deshalb sehr selten beanstandet.
 */
export const URTEIL_GG_AENDERUNG_FAKTOR = 0.3;

/**
 * Verfassungsrisiko 0–1 eines Gesetzes: die stärkste ideologische Achse (|Wert| / 100).
 * Je weiter ein Gesetz vom Konsens entfernt ist, desto eher greift es in Grundrechte oder
 * Kompetenzen ein. Grundgesetzänderungen werden mit URTEIL_GG_AENDERUNG_FAKTOR gedämpft.
 */
export function berechneVerfassungsrisiko(law: Law): number {
  const ideo = getGesetzIdeologie(law);
  const extremitaet = Math.max(Math.abs(ideo.wirtschaft), Math.abs(ideo.gesellschaft), Math.abs(ideo.staat)) / 100;
  const risiko = clamp(extremitaet, 0, 1);
  return istVerfassungsaendernd(law) ? risiko * URTEIL_GG_AENDERUNG_FAKTOR : risiko;
}

/** Wahrscheinlichkeiten (Summe 1) für die drei Urteilsausgänge eines Gesetzes. */
export function berechneUrteilsWahrscheinlichkeiten(law: Law): Record<Urteil, number> {
  const r = berechneVerfassungsrisiko(law);
  const widrig = URTEIL_WIDRIG_BASIS + URTEIL_WIDRIG_RISIKO * r * r;
  const teilweise = URTEIL_TEILWEISE_BASIS + URTEIL_TEILWEISE_RISIKO * r;
  return { konform: 1 - widrig - teilweise, teilweise, widrig };
}

/** Ein Wurf: [0, konform) → konform, dann teilweise, Rest widrig. */
function wuerfleUrteil(law: Law): Urteil {
  const p = berechneUrteilsWahrscheinlichkeiten(law);
  const roll = nextRandom();
  if (roll < p.konform) return 'konform';
  if (roll < p.konform + p.teilweise) return 'teilweise';
  return 'widrig';
}

/**
 * Monatlicher Tick: Prüft ob Normenkontroll-Verfahren abgeschlossen werden.
 */
export function tickNormenkontrolle(
  state: GameState,
  complexity: number,
  content?: ContentBundle,
): GameState {
  if (!featureActive(complexity, 'normenkontrolle')) return state;

  const verfahren = state.normenkontrollVerfahren ?? [];
  if (verfahren.length === 0) return state;

  const laufend: typeof verfahren = [];
  let s = state;

  for (const v of verfahren) {
    if (s.month < v.urteilMonat) {
      laufend.push(v);
      continue;
    }

    const law = s.gesetze.find(g => g.id === v.gesetzId);
    if (!law) continue;
    // Urteil fällen (#461: abhängig vom Verfassungsrisiko des Gesetzes)
    const urteil = wuerfleUrteil(law);

    const gesetzName = law.kurz;

    // Mehrperspektiven-Urteil (Solidität): Ausgang festhalten
    const festgehalten: NormenkontrollUrteil =
      urteil === 'teilweise' && v.spielerReaktion === 'nachbesserung' ? 'teilweise_nachgebessert' : urteil;
    s = { ...s, normenkontrollUrteile: { ...(s.normenkontrollUrteile ?? {}), [law.id]: festgehalten } };

    if (urteil === 'konform') {
      // Verfassungskonform: Medienklima +5, Opposition -5
      const opp = s.opposition
        ? { ...s.opposition, staerke: clamp(s.opposition.staerke - 5, 0, 100) }
        : undefined;
      // Spieler-Bonus bei "akzeptieren"-Reaktion
      const akzeptiertBonus = v.spielerReaktion === 'akzeptieren' ? 3 : 0;
      s = adjustMedienKlimaGlobal(s, 5, complexity, content);
      if (akzeptiertBonus) {
        s = adjustMedienKlimaGlobal(s, akzeptiertBonus, complexity, content);
      }
      s = { ...s, ...(opp && { opposition: opp }) };
      s = addLog(s, `BVerfG: ${gesetzName} ist verfassungskonform`, 'g');

    } else if (urteil === 'teilweise') {
      // Teilweise verfassungswidrig: Effekte um 50% reduziert (außer bei Nachbesserung)
      if (v.spielerReaktion !== 'nachbesserung') {
        // Effekte rückgängig machen (50% der Original-Effekte negieren)
        const pending = [...s.pending];
        for (const [key, val] of Object.entries(law.effekte)) {
          if (typeof val === 'number' && val !== 0) {
            pending.push({
              month: s.month + 1,
              key: key as keyof KPI,
              delta: -(val * 0.5),
              label: `BVerfG-Urteil: ${gesetzName} (Nachbesserung nötig)`,
              gesetzId: law.id,
            });
          }
        }
        s = { ...s, pending };
        s = addLog(s, `BVerfG: ${gesetzName} teilweise verfassungswidrig — Wirkung halbiert`, 'r');
      } else {
        s = addLog(s, `BVerfG: ${gesetzName} teilweise verfassungswidrig — Nachbesserung greift`, 'b');
      }

    } else {
      // Verfassungswidrig: Alle Effekte rückgängig, Medienklima -12
      const pending = [...s.pending];
      for (const [key, val] of Object.entries(law.effekte)) {
        if (typeof val === 'number' && val !== 0) {
          pending.push({
            month: s.month + 1,
            key: key as keyof KPI,
            delta: -val,
            label: `BVerfG: ${gesetzName} aufgehoben`,
            gesetzId: law.id,
          });
        }
      }
      s = { ...s, pending };
      s = adjustMedienKlimaGlobal(s, -12, complexity, content);
      s = addLog(s, `BVerfG: ${gesetzName} für verfassungswidrig erklärt — Gesetz aufgehoben`, 'r');
    }

    // Kritisieren-Effekt: Milieus polarisiert
    if (v.spielerReaktion === 'kritisieren') {
      const mz = { ...(s.milieuZustimmung ?? {}) };
      if (mz['postmaterielle'] != null) mz['postmaterielle'] = clamp(mz['postmaterielle'] + 3, 0, 100);
      if (mz['traditionelle'] != null) mz['traditionelle'] = clamp(mz['traditionelle'] - 3, 0, 100);
      s = { ...s, milieuZustimmung: mz };
    }
  }

  return { ...s, normenkontrollVerfahren: laufend };
}

/**
 * Speichert die Spieler-Reaktion auf eine Normenkontrollklage.
 * Wird beim Event-Resolve aufgerufen.
 */
export function setNormenkontrollReaktion(
  state: GameState,
  gesetzId: string,
  reaktion: 'nachbesserung' | 'akzeptieren' | 'kritisieren',
): GameState {
  const verfahren = (state.normenkontrollVerfahren ?? []).map(v =>
    v.gesetzId === gesetzId ? { ...v, spielerReaktion: reaktion } : v,
  );
  return { ...state, normenkontrollVerfahren: verfahren };
}
