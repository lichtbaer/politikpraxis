import type { GameState, GameEvent, Law } from '../../types';
import i18n from '../../../i18n';
import { withPause } from '../../eventPause';
import { addLog } from '../../log';
import { clamp } from '../../constants';
import { featureActive } from '../features';
import { berechneVerfassungsrisiko } from './verfassungsgericht';

/**
 * #458: Der Bundespräsident verweigert die Ausfertigung (Art. 82 Abs. 1 GG).
 *
 * Nach dem Bundesrat legt die Bundesregierung das Gesetz dem Bundespräsidenten zur Ausfertigung
 * vor. Er prüft, ob es verfassungsgemäß zustande gekommen ist und nicht offenkundig gegen das
 * Grundgesetz verstößt. In der Geschichte der Bundesrepublik hat er das nur selten verweigert —
 * im Spiel deshalb ein seltenes Ereignis auf Stufe 4, gekoppelt an das Verfassungsrisiko (#461).
 *
 * Formel (dokumentiert in `docs/game-design/spielsysteme.md`):
 *   p = AUSFERTIGUNG_MAX × ((r − AUSFERTIGUNG_SCHWELLE) / (1 − AUSFERTIGUNG_SCHWELLE))²   für r > Schwelle, sonst 0
 * mit r = `berechneVerfassungsrisiko(law)` (stärkste ideologische Achse / 100, GG-Änderungen gedämpft).
 */

/** Unterhalb dieses Verfassungsrisikos prüft der Bundespräsident nur formell — keine Verweigerung. */
export const AUSFERTIGUNG_SCHWELLE = 0.6;
/** Verweigerungswahrscheinlichkeit bei maximalem Verfassungsrisiko (r = 1). */
export const AUSFERTIGUNG_MAX = 0.4;

/** Reaktion „Nachbessern“: PK-Kosten, Verzögerung bis zur Ausfertigung, verbleibende Wirkung. */
export const NACHBESSERN_PK = 15;
export const NACHBESSERN_MONATE = 3;
export const NACHBESSERN_WIRKUNG = 0.75;

/** Reaktion „Karlsruhe entscheiden lassen“ (Organstreit, Art. 94 Abs. 1 Nr. 1 GG). */
export const ORGANSTREIT_PK = 5;
export const ORGANSTREIT_DAUER_MIN = 4;
export const ORGANSTREIT_DAUER_SPANNE = 5; // 4–8 Monate
export const ORGANSTREIT_MEDIEN_SIEG = 3;
export const ORGANSTREIT_MEDIEN_NIEDERLAGE = -5;
/** Wirkung, wenn Karlsruhe das Gesetz nur mit Auflagen hält („teilweise“). */
export const ORGANSTREIT_TEILWEISE_WIRKUNG = 0.5;

/** Reaktion „Öffentlich Druck machen“: Medienklima-Kosten und Milieu-Reaktion. */
export const DRUCK_MEDIENKLIMA = -6;
/** Ordnungs- und institutionenorientierte Milieus nehmen den Angriff aufs Staatsoberhaupt übel. */
export const DRUCK_MILIEU_DELTA: Record<string, number> = { traditionelle: -3, etablierte: -2, buergerliche_mitte: -2 };

export type AusfertigungsReaktion = 'nachbessern' | 'organstreit' | 'druck';

export const AUSFERTIGUNG_EVENT_PREFIX = 'bundespraesident_ausfertigung_';

/** Übersetzung mit deutschem Fallback (Engine-Tests laden keine Locale-Dateien). */
function tr(key: string, fallback: string, params: Record<string, string | number> = {}): string {
  const full = `game:bundespraesident.${key}`;
  if (i18n.exists?.(full)) return i18n.t(full, params);
  return fallback.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(params[k] ?? ''));
}

/**
 * Deterministischer Wurf 0…1 je Gesetz, Monat und Partie (FNV-1a, wie die BR-Stellungnahme #456).
 * Bewusst ohne `nextRandom`: Die Prüfung verschiebt den Zufallsstrom der Engine nicht, Partien
 * ohne Verweigerung laufen exakt wie vorher. Der Monat macht einen neuen Anlauf neu ausgewürfelt.
 */
export function ausfertigungsWurf(lawId: string, month: number, seed: number): number {
  let h = 0x811c9dc5 ^ (seed >>> 0);
  const key = `bp#${lawId}#${month}#${seed}`;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h / 0x100000000;
}

/** Wahrscheinlichkeit (0–1), dass der Bundespräsident die Ausfertigung verweigert. */
export function berechneVerweigerungsWahrscheinlichkeit(law: Law): number {
  const r = berechneVerfassungsrisiko(law);
  if (r <= AUSFERTIGUNG_SCHWELLE) return 0;
  const x = (r - AUSFERTIGUNG_SCHWELLE) / (1 - AUSFERTIGUNG_SCHWELLE);
  return clamp(AUSFERTIGUNG_MAX * x * x, 0, 1);
}

/** Chance, dass der Bundespräsident unter öffentlichem Druck doch unterschreibt: 1 − r. */
export function berechneEinlenkWahrscheinlichkeit(law: Law): number {
  return clamp(1 - berechneVerfassungsrisiko(law), 0, 1);
}

/** Baut das Event mit den drei Reaktionen. */
export function buildAusfertigungsEvent(law: Law): GameEvent {
  const p = { gesetz: law.kurz };
  return {
    id: `${AUSFERTIGUNG_EVENT_PREFIX}${law.id}`,
    type: 'danger',
    icon: '⚖️',
    typeLabel: tr('typeLabel', 'Bundespräsident'),
    title: tr('title', 'Bundespräsident verweigert Unterschrift unter {{gesetz}}', p),
    quote: tr(
      'quote',
      '„Ich habe nach sorgfältiger Prüfung erhebliche verfassungsrechtliche Bedenken." — Der Bundespräsident',
    ),
    context: tr(
      'context',
      'Bundestag und Bundesrat haben das {{gesetz}} beschlossen, doch der Bundespräsident fertigt es nicht aus (Art. 82 GG). Er hält es für offenkundig verfassungswidrig. Ohne seine Unterschrift tritt das Gesetz nicht in Kraft.',
      p,
    ),
    ticker: tr('ticker', 'Bundespräsident stoppt {{gesetz}}', p),
    choices: [
      {
        label: tr('choices.nachbessern.label', 'Gesetz nachbessern'),
        desc: tr(
          'choices.nachbessern.desc',
          'Die strittigen Passagen entschärfen und erneut vorlegen. Tritt in {{monate}} Monaten in Kraft, Wirkung {{prozent}} %.',
          { monate: NACHBESSERN_MONATE, prozent: Math.round(NACHBESSERN_WIRKUNG * 100) },
        ),
        cost: NACHBESSERN_PK,
        // Sicherer Weg: Ausgang gewiss, nur Wirkung und Zeit gehen verloren
        type: 'safe',
        effect: {},
        log: tr('choices.nachbessern.log', '{{gesetz}} wird nachgebessert und dem Bundespräsidenten erneut vorgelegt.', p),
        key: 'nachbessern',
      },
      {
        label: tr('choices.organstreit.label', 'Karlsruhe entscheiden lassen'),
        desc: tr(
          'choices.organstreit.desc',
          'Organstreit vor dem Bundesverfassungsgericht. Urteil in {{min}}–{{max}} Monaten. Gewinnt die Regierung, tritt das Gesetz voll in Kraft; verliert sie, ist es gescheitert.',
          { min: ORGANSTREIT_DAUER_MIN, max: ORGANSTREIT_DAUER_MIN + ORGANSTREIT_DAUER_SPANNE - 1 },
        ),
        cost: ORGANSTREIT_PK,
        // Riskanter: volle Wirkung bei Sieg, Scheitern bei Niederlage
        type: 'primary',
        effect: {},
        log: tr('choices.organstreit.log', 'Regierung ruft im Streit um {{gesetz}} das Bundesverfassungsgericht an.', p),
        key: 'organstreit',
      },
      {
        label: tr('choices.druck.label', 'Öffentlich Druck machen'),
        desc: tr(
          'choices.druck.desc',
          'Den Bundespräsidenten öffentlich zur Unterschrift drängen. Je strittiger das Gesetz, desto unwahrscheinlicher lenkt er ein. Kostet Medienklima und Ansehen bei ordnungsorientierten Milieus.',
        ),
        cost: 0,
        type: 'danger',
        effect: {},
        medienklima_delta: DRUCK_MEDIENKLIMA,
        log: tr('choices.druck.log', 'Regierung setzt den Bundespräsidenten im Streit um {{gesetz}} öffentlich unter Druck.', p),
        key: 'druck',
      },
    ],
    auto_pause: 'always',
    lawId: law.id,
  };
}

/**
 * Prüft vor dem Inkrafttreten, ob der Bundespräsident die Ausfertigung verweigert.
 * Gibt den neuen State zurück (Gesetz auf Status `ausfertigung`, Event aktiv) oder `null`,
 * wenn er unterschreibt.
 */
export function pruefeAusfertigung(state: GameState, law: Law, complexity: number): GameState | null {
  if (!featureActive(complexity, 'bundespraesident')) return null;
  if (state.activeEvent) return null;
  const p = berechneVerweigerungsWahrscheinlichkeit(law);
  if (p <= 0) return null;
  if (ausfertigungsWurf(law.id, state.month, state.rngSeed ?? 0) >= p) return null;

  const gesetze = state.gesetze.map(g =>
    g.id === law.id ? { ...g, status: 'ausfertigung' as const, blockiert: null, brVermittlungsBonus: undefined } : g,
  );
  const s: GameState = {
    ...state,
    gesetze,
    activeEvent: buildAusfertigungsEvent(law),
    ...withPause(state),
  };
  return addLog(
    s,
    tr('log.verweigert', '{{gesetz}}: Bundespräsident verweigert die Ausfertigung (Art. 82 GG)', { gesetz: law.kurz }),
    'r',
  );
}

/** Texte für Folge-Logs (Ausfertigungs-Verfahren) */
export const ausfertigungsTexte = {
  ausgefertigt: (gesetz: string) =>
    tr('log.ausgefertigt', '{{gesetz}}: nachgebessert und vom Bundespräsidenten ausgefertigt', { gesetz }),
  organstreitSieg: (gesetz: string) =>
    tr('log.organstreitSieg', 'BVerfG: Bundespräsident muss {{gesetz}} ausfertigen — Gesetz tritt in Kraft', { gesetz }),
  organstreitTeilweise: (gesetz: string) =>
    tr('log.organstreitTeilweise', 'BVerfG: {{gesetz}} nur mit Auflagen verfassungsgemäß — Wirkung halbiert', { gesetz }),
  organstreitNiederlage: (gesetz: string) =>
    tr('log.organstreitNiederlage', 'BVerfG gibt dem Bundespräsidenten recht — {{gesetz}} gescheitert', { gesetz }),
  druckErfolg: (gesetz: string) =>
    tr('log.druckErfolg', 'Bundespräsident unterschreibt {{gesetz}} unter Protest', { gesetz }),
  druckMisserfolg: (gesetz: string) =>
    tr('log.druckMisserfolg', 'Bundespräsident bleibt hart — {{gesetz}} gescheitert, Entwurf muss neu eingebracht werden', { gesetz }),
};
