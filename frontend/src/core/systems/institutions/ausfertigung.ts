import type { ContentBundle, GameState } from '../../types';
import { addLog } from '../../log';
import { clamp } from '../../constants';
import { nextRandom } from '../../rng';
import { featureActive } from '../features';
import { adjustMedienKlimaGlobal } from '../medien/medienAkteure';
import { updateKoalitionsvertragScore } from '../koalition';
import { applyRessortKonflikt } from '../kabinett/characters';
import { fertigeGesetzAus, type BundesratVoteContext } from './bundesrat';
import { berechneUrteilsWahrscheinlichkeiten } from './verfassungsgericht';
import {
  type AusfertigungsReaktion,
  ausfertigungsTexte,
  berechneEinlenkWahrscheinlichkeit,
  DRUCK_MILIEU_DELTA,
  NACHBESSERN_MONATE,
  NACHBESSERN_WIRKUNG,
  ORGANSTREIT_DAUER_MIN,
  ORGANSTREIT_DAUER_SPANNE,
  ORGANSTREIT_MEDIEN_NIEDERLAGE,
  ORGANSTREIT_MEDIEN_SIEG,
  ORGANSTREIT_TEILWEISE_WIRKUNG,
} from './bundespraesident';

/**
 * #458: Folgen der verweigerten Ausfertigung (Art. 82 GG) — Reaktion des Spielers und
 * monatlicher Abschluss der Verfahren. Getrennt von `bundespraesident.ts`, weil die
 * Ausfertigung den Beschluss aus `bundesrat.ts` nachholt.
 */

function voteContextAus(content: ContentBundle | undefined, complexity: number): BundesratVoteContext | undefined {
  return content?.milieus
    ? { milieus: content.milieus, complexity, gesetzRelationen: content.gesetzRelationen, content }
    : undefined;
}

/** Holt den Beschluss nach und wendet die Folgen an, die die Engine sonst beim BR-Beschluss zieht. */
function ausfertigen(
  state: GameState,
  lawId: string,
  complexity: number,
  content: ContentBundle | undefined,
  opts: { wirkungFaktor?: number; ohneNormenkontrolle?: boolean },
): GameState {
  let s = fertigeGesetzAus(state, lawId, voteContextAus(content, complexity), opts);
  const law = s.gesetze.find(g => g.id === lawId);
  if (law?.status === 'beschlossen' && content) {
    s = updateKoalitionsvertragScore(s, lawId, content, complexity);
    s = applyRessortKonflikt(s, law.politikfeldId);
  }
  return s;
}

/** Gesetz ist endgültig gescheitert: zurück in den Entwurf, neu einbringbar. */
function scheitern(state: GameState, lawId: string): GameState {
  return {
    ...state,
    gesetze: state.gesetze.map(g =>
      g.id === lawId
        ? {
            ...g,
            status: 'entwurf' as const,
            blockiert: null,
            route: null,
            rprog: 0,
            rdur: 0,
            brVoteMonth: undefined,
            brEinspruchEingelegt: undefined,
            brEinspruchQualifiziert: undefined,
          }
        : g,
    ),
  };
}

/**
 * Wendet die Reaktion auf die verweigerte Ausfertigung an. PK-Abzug und Medienklima-Delta der
 * Choice erledigt der Aufrufer (`resolveEvent`); das aktive Event ist bereits geschlossen.
 */
export function wendeAusfertigungsReaktionAn(
  state: GameState,
  lawId: string,
  reaktion: AusfertigungsReaktion,
  complexity: number,
  content?: ContentBundle,
): GameState {
  const law = state.gesetze.find(g => g.id === lawId);
  if (!law || law.status !== 'ausfertigung') return state;

  if (reaktion === 'nachbessern') {
    const verfahren = [...(state.ausfertigungsVerfahren ?? []),
      { gesetzId: lawId, art: 'nachbesserung' as const, bisMonat: state.month + NACHBESSERN_MONATE }];
    return { ...state, ausfertigungsVerfahren: verfahren };
  }

  if (reaktion === 'organstreit') {
    const dauer = ORGANSTREIT_DAUER_MIN + Math.floor(nextRandom() * ORGANSTREIT_DAUER_SPANNE);
    const verfahren = [...(state.ausfertigungsVerfahren ?? []),
      { gesetzId: lawId, art: 'organstreit' as const, bisMonat: state.month + dauer }];
    return { ...state, ausfertigungsVerfahren: verfahren };
  }

  // Öffentlicher Druck: Milieus reagieren sofort; der Bundespräsident lenkt mit 1 − Risiko ein.
  const mz = { ...(state.milieuZustimmung ?? {}) };
  for (const [id, d] of Object.entries(DRUCK_MILIEU_DELTA)) {
    if (mz[id] != null) mz[id] = clamp(mz[id] + d, 0, 100);
  }
  let s: GameState = { ...state, milieuZustimmung: mz };
  if (nextRandom() < berechneEinlenkWahrscheinlichkeit(law)) {
    // Unterschrift unter Protest — die Verfassungsfrage bleibt, eine Normenkontrolle ist möglich.
    s = ausfertigen(s, lawId, complexity, content, {});
    return addLog(s, ausfertigungsTexte.druckErfolg(law.kurz), 'b');
  }
  return addLog(scheitern(s, lawId), ausfertigungsTexte.druckMisserfolg(law.kurz), 'r');
}

/** Monatlicher Tick: schließt Nachbesserungen und Organstreit-Verfahren ab. */
export function tickAusfertigung(state: GameState, complexity: number, content?: ContentBundle): GameState {
  if (!featureActive(complexity, 'bundespraesident')) return state;
  const verfahren = state.ausfertigungsVerfahren ?? [];
  if (verfahren.length === 0) return state;

  const laufend: typeof verfahren = [];
  let s = state;
  for (const v of verfahren) {
    if (s.month < v.bisMonat) {
      laufend.push(v);
      continue;
    }
    const law = s.gesetze.find(g => g.id === v.gesetzId);
    if (!law || law.status !== 'ausfertigung') continue;

    if (v.art === 'nachbesserung') {
      s = ausfertigen(s, law.id, complexity, content, { wirkungFaktor: NACHBESSERN_WIRKUNG, ohneNormenkontrolle: true });
      s = addLog(s, ausfertigungsTexte.ausgefertigt(law.kurz), 'g');
      continue;
    }

    // Organstreit: Karlsruhe prüft das Gesetz — gleiche Formel wie die Normenkontrolle (#461).
    const p = berechneUrteilsWahrscheinlichkeiten(law);
    const roll = nextRandom();
    if (roll < p.konform) {
      s = ausfertigen(s, law.id, complexity, content, { ohneNormenkontrolle: true });
      s = adjustMedienKlimaGlobal(s, ORGANSTREIT_MEDIEN_SIEG, complexity, content);
      s = { ...s, normenkontrollUrteile: { ...(s.normenkontrollUrteile ?? {}), [law.id]: 'konform' } };
      s = addLog(s, ausfertigungsTexte.organstreitSieg(law.kurz), 'g');
    } else if (roll < p.konform + p.teilweise) {
      s = ausfertigen(s, law.id, complexity, content, {
        wirkungFaktor: ORGANSTREIT_TEILWEISE_WIRKUNG,
        ohneNormenkontrolle: true,
      });
      s = { ...s, normenkontrollUrteile: { ...(s.normenkontrollUrteile ?? {}), [law.id]: 'teilweise' } };
      s = addLog(s, ausfertigungsTexte.organstreitTeilweise(law.kurz), 'b');
    } else {
      s = scheitern(s, law.id);
      s = adjustMedienKlimaGlobal(s, ORGANSTREIT_MEDIEN_NIEDERLAGE, complexity, content);
      s = addLog(s, ausfertigungsTexte.organstreitNiederlage(law.kurz), 'r');
    }
  }
  return { ...s, ausfertigungsVerfahren: laufend };
}
