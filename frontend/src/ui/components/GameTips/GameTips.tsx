import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useGameStore } from '../../../store/gameStore';
import { useUIStore } from '../../../store/uiStore';
import type { GameState, ViewName } from '../../../core/types';
import { TABS } from '../EbenenTabBar/tabs';
import type { TFunction } from 'i18next';
import type { GlossarKey } from '../../../data/glossar';
import { empfohleneAusweichroute, routeKostenUndDauer, ROUTE_EFFEKT_ANTEIL } from '../../../core/systems/levels';
import { Lightbulb } from '../../icons';
import styles from './GameTips.module.css';

interface Tip {
  id: string;
  /** i18n key suffix for title/text under "tips.*" */
  i18nKey: string;
  /** Monat ab dem der Tipp angezeigt werden kann */
  triggerMonth: number;
  /** Zusätzliche Bedingung (optional) */
  condition?: (state: GameState) => boolean;
  /** Mindest-Komplexitätsstufe (default: 1) */
  minComplexity?: number;
  /** Max-Komplexitätsstufe (optional — Tipp nur bis zu dieser Stufe) */
  maxComplexity?: number;
  /** Optionaler Hinweis auf relevanten Tab/View */
  viewHint?: string;
  /** #281: Verweis auf einen Glossar-Eintrag (data/glossar.ts) — öffnet das Glossar direkt dort */
  glossarKey?: GlossarKey;
  /** #281: Platzhalter für den Tipp-Text, aus dem aktuellen Spielstand */
  params?: (state: GameState, t: TFunction) => Record<string, string | number> | null;
}

/** #281: erstes vom Bundesrat blockiertes Gesetz (dort erscheinen die Ausweichrouten) */
function bundesratBlockade(s: GameState) {
  return s.gesetze.find((g) => g.status === 'blockiert' && g.blockiert === 'bundesrat');
}

const TIPS: Tip[] = [
  // === Stufe 1: Grundlagen ===
  {
    id: 'erstes_gesetz',
    i18nKey: 'erstesGesetz',
    triggerMonth: 1,
    viewHint: 'agenda',
    glossarKey: 'gesetzesinitiative',
  },
  {
    id: 'geschwindigkeit',
    i18nKey: 'geschwindigkeit',
    triggerMonth: 1,
  },
  {
    id: 'kabinett_intro',
    i18nKey: 'kabinettIntro',
    triggerMonth: 2,
    viewHint: 'kabinett',
  },
  {
    id: 'pk_knapp',
    i18nKey: 'pkKnapp',
    triggerMonth: 3,
    condition: (s) => s.pk < 30,
    glossarKey: 'pk',
  },
  {
    id: 'gesetz_wirkung',
    i18nKey: 'gesetzWirkung',
    triggerMonth: 4,
    condition: (s) => s.gesetze.some(g => g.status === 'eingebracht' || g.status === 'aktiv'),
    glossarKey: 'gesetzgebungsverfahren',
  },
  {
    id: 'erstes_ultimatum',
    i18nKey: 'erstesUltimatum',
    triggerMonth: 1,
    condition: (s) => s.firedCharEvents.length > 0,
    viewHint: 'kabinett',
  },
  // === Stufe 2: Koalition & Haushalt ===
  {
    id: 'koalition_warnung',
    i18nKey: 'koalitionsSpannungen',
    triggerMonth: 5,
    minComplexity: 2,
    condition: (s) => s.coalition < 40,
    glossarKey: 'koalition',
  },
  {
    id: 'haushalt_erklaerung',
    i18nKey: 'haushaltErklaerung',
    triggerMonth: 4,
    minComplexity: 2,
    viewHint: 'haushalt',
    glossarKey: 'spielraum',
  },
  {
    id: 'haushalt_defizit',
    i18nKey: 'haushaltsDefizit',
    triggerMonth: 6,
    minComplexity: 2,
    condition: (s) => (s.haushalt?.saldo ?? 0) < -10,
    glossarKey: 'schuldenbremse',
  },
  {
    id: 'medienklima_intro',
    i18nKey: 'medienklimaIntro',
    triggerMonth: 3,
    minComplexity: 2,
    viewHint: 'medien',
    glossarKey: 'medienklima',
  },
  {
    id: 'bundesrat_info',
    i18nKey: 'bundesratInfo',
    triggerMonth: 8,
    minComplexity: 2,
    condition: (s) => s.gesetze.some(g => g.status === 'bt_passed'),
    viewHint: 'bundesrat',
    glossarKey: 'bundesrat',
  },
  {
    // #281: geführte Mini-Blockade — bei der ersten echten Bundesrats-Blockade empfiehlt ein
    // Berater-Memo genau eine Ausweichroute (Stufe 1 hat keinen Bundesrat). Ersetzt den
    // früheren allgemeinen Routen-Tipp.
    id: 'erste_blockade_route',
    i18nKey: 'ersteBlockadeRoute',
    triggerMonth: 1,
    minComplexity: 2,
    condition: (s) => bundesratBlockade(s) != null,
    viewHint: 'agenda',
    glossarKey: 'ebenenwechsel',
    params: (s, t) => {
      const law = bundesratBlockade(s);
      if (!law) return null;
      const route = empfohleneAusweichroute(law, s.pk);
      if (!route) return null;
      const { cost, dur } = routeKostenUndDauer(law, route);
      return {
        gesetz: law.kurz,
        route: t(`routes.${route}`),
        kosten: cost,
        dauer: dur,
        wirkung: Math.round(ROUTE_EFFEKT_ANTEIL[route] * 100),
      };
    },
  },
  // === Stufe 3: Verbände & Fortgeschritten ===
  {
    id: 'verbaende_intro',
    i18nKey: 'verbaendeIntro',
    triggerMonth: 5,
    minComplexity: 3,
    viewHint: 'verbaende',
    glossarKey: 'lobbying',
  },
  {
    id: 'minister_agenda',
    i18nKey: 'ministerAgenda',
    triggerMonth: 8,
    minComplexity: 3,
    condition: (s) => s.chars.some(c => (c.agenda_stufe_aktuell ?? 0) > 0),
  },
  // === Zeitbasierte Tipps ===
  {
    id: 'halbzeit',
    i18nKey: 'halbzeit',
    triggerMonth: 24,
    glossarKey: 'zustimmung',
  },
  {
    id: 'wahlkampf_start',
    i18nKey: 'wahlkampfStart',
    triggerMonth: 43,
    viewHint: 'wahlkampf',
    glossarKey: 'wahlhuerde',
  },
];

const STORAGE_KEY = 'politikpraxis_dismissed_tips';

/** i18n-Key des Tab-Namens zu einem viewHint (Wahlkampf ist kein fester Tab). */
function viewLabelKey(view: string): string {
  return TABS.find((tab) => tab.id === view)?.labelKey ?? `game:tabBar.${view}`;
}

function getDismissedTips(): Set<string> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? new Set(JSON.parse(raw)) : new Set();
  } catch {
    return new Set();
  }
}

function dismissTip(id: string) {
  const dismissed = getDismissedTips();
  dismissed.add(id);
  localStorage.setItem(STORAGE_KEY, JSON.stringify([...dismissed]));
}

export function GameTips() {
  const { t } = useTranslation('game');
  const state = useGameStore((s) => s.state);
  const phase = useGameStore((s) => s.phase);
  const complexity = useGameStore((s) => s.complexity);
  const hintsEnabled = useUIStore((s) => s.playerSettings.hintsEnabled);
  const introTourActive = useUIStore((s) => s.introTourActive);
  const requestOpenGlossar = useUIStore((s) => s.requestOpenGlossar);
  const setView = useGameStore((s) => s.setView);
  const [dismissed, setDismissed] = useState<Set<string>>(getDismissedTips);
  const activeTip = useMemo(() => {
    // Während der Einführungstour still bleiben: zwei gleichzeitige Overlays
    // konkurrieren um dieselbe Aufmerksamkeit und verdecken sich gegenseitig.
    if (!hintsEnabled || introTourActive || phase !== 'playing' || state.gameOver) {
      return null;
    }

    for (const tip of TIPS) {
      if (dismissed.has(tip.id)) continue;
      if (state.month < tip.triggerMonth) continue;
      if (tip.minComplexity && complexity < tip.minComplexity) continue;
      if (tip.maxComplexity && complexity > tip.maxComplexity) continue;
      if (tip.condition && !tip.condition(state)) continue;
      if (tip.params && !tip.params(state, t)) continue;
      return tip;
    }
    return null;
  }, [state, phase, dismissed, complexity, hintsEnabled, introTourActive, t]);

  if (!activeTip) return null;

  const handleDismiss = () => {
    dismissTip(activeTip.id);
    setDismissed(prev => new Set([...prev, activeTip.id]));
  };

  const tipTitle = t(`tips.${activeTip.i18nKey}.title`);
  const tipText = t(`tips.${activeTip.i18nKey}.text`, activeTip.params?.(state, t) ?? undefined);

  return (
    <aside className={styles.tip} aria-labelledby="game-tip-title" aria-live="polite" data-game-tip>
      <div className={styles.tipIcon}><Lightbulb size={18} /></div>
      <div className={styles.tipContent}>
        <strong id="game-tip-title" className={styles.tipTitle}>{tipTitle}</strong>
        <p className={styles.tipText}>{tipText}</p>
        {/* Früher stand hier die rohe View-ID („→ agenda“). Jetzt der übersetzte
            Tab-Name als Sprungmarke — der Tipp führt direkt dorthin, wo man handelt. */}
        {activeTip.viewHint && (
          <button
            type="button"
            className={styles.tipViewHint}
            onClick={() => setView(activeTip.viewHint as ViewName)}
          >
            {t('tips.goToView', { view: t(viewLabelKey(activeTip.viewHint)) })}
          </button>
        )}
        {activeTip.glossarKey && (
          <button
            type="button"
            className={styles.tipGlossarLink}
            onClick={() => requestOpenGlossar(activeTip.glossarKey!)}
          >
            {t('tips.openGlossar')}
          </button>
        )}
      </div>
      <button type="button" className={styles.tipDismiss} onClick={handleDismiss}>
        {t('tips.understood')}
      </button>
    </aside>
  );
}
