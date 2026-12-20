/**
 * SMA-320: Rechtes Panel reduziert — nur Ereignisprotokoll
 * Entfernt: HaushaltsPanel, Wirtschaftslage-KPIs (→ HaushaltView)
 */
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useGameStore } from '../../store/gameStore';
import { useUIStore } from '../../store/uiStore';
import { useGameActions } from '../hooks/useGameActions';
import { featureActive } from '../../core/systems/features';
import { Zap } from '../icons';
import type { LogEntry } from '../../core/types';
import styles from './RightPanel.module.css';

/** Log-Typen aus addLog → farbige Randmarkierung (ergänzt den Text, ersetzt ihn nicht). */
const LOG_TYPE_CLASS: Record<string, string> = {
  g: styles.logGood,
  r: styles.logBad,
  danger: styles.logBad,
  hi: styles.logHighlight,
  warn: styles.logWarn,
  b: styles.logInfo,
  info: styles.logInfo,
};

/** Fasst aufeinanderfolgende Einträge mit gleicher Zeitangabe zusammen (Reihenfolge bleibt). */
function gruppiereNachZeit(log: LogEntry[]): { key: string; time: string; entries: LogEntry[] }[] {
  const gruppen: { key: string; time: string; entries: LogEntry[] }[] = [];
  for (const entry of log) {
    const letzte = gruppen[gruppen.length - 1];
    if (letzte && letzte.time === entry.time) {
      letzte.entries.push(entry);
    } else {
      gruppen.push({ key: `${entry.time}-${gruppen.length}`, time: entry.time, entries: [entry] });
    }
  }
  return gruppen;
}

export function RightPanel() {
  const { t } = useTranslation();
  const focusRequestId = useUIStore((s) => s.focusEreignisprotokollRequestId);
  const logRegionRef = useRef<HTMLDivElement>(null);
  const state = useGameStore((s) => s.state);
  const complexity = useGameStore((s) => s.complexity);
  const { doPressemitteilung } = useGameActions();

  const oppositionAktiv = state.opposition?.aktivesThema && featureActive(complexity, 'opposition');
  const canKontern = state.pk >= 5 && state.letztesPressemitteilungMonat !== state.month;

  useEffect(() => {
    if (focusRequestId === 0) return;
    const el = logRegionRef.current;
    if (!el) return;
    el.scrollTop = 0;
    queueMicrotask(() => {
      el.focus({ preventScroll: true });
    });
  }, [focusRequestId]);

  return (
    <aside className={styles.root}>
      <section className={styles.section} aria-labelledby="ereignisprotokoll-heading">
        <h3 id="ereignisprotokoll-heading" className={styles.sectionLabel}>
          {t('game:rightPanel.ereignisprotokoll')}
        </h3>
        {oppositionAktiv && (
          <div className={styles.oppositionAngriff}>
            <span className={styles.oppositionText}>
              <Zap size={14} /> {t('game:opposition.angriff', { thema: t(`game:opposition.thema.${state.opposition!.aktivesThema}`) })}
            </span>
            <button
              type="button"
              className={styles.oppositionBtn}
              disabled={!canKontern}
              title={
                !canKontern
                  ? state.pk < 5
                    ? t('game:gesetz.pkNichtGenug', { required: 5, current: state.pk })
                    : t('game:opposition.oncePerMonth')
                  : ''
              }
              onClick={() => doPressemitteilung('opposition')}
            >
              {t('game:opposition.kontern')} (5 PK)
            </button>
          </div>
        )}
        <div
          ref={logRegionRef}
          className={styles.log}
          tabIndex={-1}
          role="region"
          aria-label={t('game:rightPanel.ereignisprotokoll')}
        >
          {state.log.length === 0 ? (
            <p className={styles.logEmpty}>{t('game:rightPanel.logEmpty')}</p>
          ) : (
            // `state.log` ist neueste-zuerst (addLog stellt voran). Früher wurde die Liste
            // umgedreht: Das Neueste stand ganz unten außer Sicht, und der Fokus-Sprung
            // aus der Monatszusammenfassung („Details anzeigen“, scrollTop = 0) landete
            // beim ältesten Eintrag. Jetzt: neueste zuerst, nach Monat gruppiert, damit
            // die Monatsangabe nicht vor jedem Eintrag wiederholt wird.
            gruppiereNachZeit(state.log).map((gruppe) => (
              <section key={gruppe.key} className={styles.logGroup} aria-label={gruppe.time}>
                <h4 className={styles.logTime}>{gruppe.time}</h4>
                <ul className={styles.logList}>
                  {gruppe.entries.map((entry, i) => (
                    <li
                      key={`${gruppe.key}-${i}`}
                      className={`${styles.logEntry} ${LOG_TYPE_CLASS[entry.type] ?? ''}`}
                    >
                      {entry.msg.startsWith('game:') ? t(entry.msg, entry.params) : entry.msg}
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
        </div>
      </section>
    </aside>
  );
}
