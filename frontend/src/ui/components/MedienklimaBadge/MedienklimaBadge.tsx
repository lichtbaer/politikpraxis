/**
 * SMA-279: Medienklima-Badge in der Sidebar unter Wahlprognose (ab Stufe 2)
 */
import { useTranslation } from 'react-i18next';
import { useGameStore } from '../../../store/gameStore';
import { featureActive } from '../../../core/systems/features';
import { Zap, Circle } from '../../icons';
import { Erklaerung } from '../Erklaerung/Erklaerung';
import { formatMedienklima } from '../../lib/medienDisplay';
import { formatDelta, MK_SCHWELLE_KRITISCH, MK_SCHWELLE_POSITIV } from '../../lib/chartTheme';
import styles from './MedienklimaBadge.module.css';

export function MedienklimaBadge() {
  const { t, i18n } = useTranslation('game');
  const locale = i18n?.language === 'en' ? 'en-US' : 'de-DE';
  const complexity = useGameStore((s) => s.complexity);
  const state = useGameStore((s) => s.state);

  if (!featureActive(complexity, 'medienklima')) return null;

  const medienKlimaRaw = state.medienKlima ?? 55;
  const mkRounded = Math.round(medienKlimaRaw);
  // Gleiche Zonen wie im Medien-Tab (40 / 60), als Marken auf dem Balken sichtbar.
  const klimaClass =
    mkRounded >= MK_SCHWELLE_POSITIV ? styles.positiv : mkRounded >= MK_SCHWELLE_KRITISCH ? styles.neutral : styles.negativ;
  const statusKey =
    mkRounded >= MK_SCHWELLE_POSITIV ? 'statusPositiv' : mkRounded >= MK_SCHWELLE_KRITISCH ? 'statusNeutral' : 'statusKritisch';
  const history = state.medienKlimaHistory ?? [];
  const vormonat = history.length >= 2 ? Math.round(history[history.length - 2]) : null;
  const delta = vormonat !== null ? mkRounded - vormonat : null;

  const oppositionStaerke = state.opposition?.staerke ?? 0;
  const oppositionLabel =
    oppositionStaerke > 70 ? 'stark' : oppositionStaerke > 40 ? 'aktiv' : 'schwach';

  return (
    <div className={styles.badge}>
      <span className={styles.label}><Erklaerung begriff="medienklima" kinder={t('game:medienklima.label')} /></span>
      <div className={`${styles.klimaBar} ${klimaClass}`}>
        <div className={styles.klimaFill} style={{ width: `${mkRounded}%` }} />
      </div>
      <span className={styles.wertRow}>
        <span className={styles.wert}>{formatMedienklima(medienKlimaRaw)}/100</span>
        <span className={styles.status}>{t(`game:medienklima.${statusKey}`)}</span>
        {delta !== null && (
          <span
            className={delta > 0 ? styles.trendUp : delta < 0 ? styles.trendDown : styles.trendFlat}
            title={t('game:approvalChart.deltaVormonat', { delta: formatDelta(delta, 0, locale) })}
          >
            <span aria-hidden="true">{delta > 0 ? '▲' : delta < 0 ? '▼' : '→'}</span>{' '}
            {formatDelta(delta, 0, locale)}
            <span className="visually-hidden"> {t('game:medienklima.ggueVormonat')}</span>
          </span>
        )}
      </span>
      {featureActive(complexity, 'opposition') && (
        <span className={styles.oppositionStaerke}>
          {t('game:medienklima.opposition')}:{' '}
          {oppositionLabel === 'stark' && <><Zap size={12} /> Stark</>}
          {oppositionLabel === 'aktiv' && <><Circle size={8} /> Aktiv</>}
          {oppositionLabel === 'schwach' && <>— Schwach</>}
        </span>
      )}
    </div>
  );
}
