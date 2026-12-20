import { useTranslation } from 'react-i18next';
import { useGameStore } from '../../../store/gameStore';
import { MilieuBar } from '../MilieuBar/MilieuBar';
import { MILIEU_TO_ZUST } from '../../../core/constants';
import type { Ampel } from '../../lib/chartTheme';
import styles from './MilieuSidebar.module.css';

/** SMA-321: Immer 3 aggregierte Gruppen in der Sidebar (nie individuelle Milieus) */
const AGG_KONSERVATIV = ['etablierte', 'buergerliche_mitte', 'traditionelle'];
const AGG_ARBEIT = ['leistungstraeger', 'soziale_mitte', 'prekaere'];
const AGG_PROGRESSIV = ['postmaterielle'];

const EMPTY_MILIEU_ZUSTIMMUNG: Record<string, number> = {};

function gewichtesMittel(
  milieuIds: string[],
  milieuZustimmung: Record<string, number>,
  zust: { arbeit: number; mitte: number; prog: number },
): number {
  let sum = 0;
  let count = 0;
  for (const id of milieuIds) {
    const segment = MILIEU_TO_ZUST[id];
    const v = milieuZustimmung[id] ?? (segment ? zust[segment] : 50);
    sum += v;
    count++;
  }
  return count > 0 ? Math.round(sum / count) : 50;
}

/** Schwellen der Ampel — als Marken auf jedem Balken sichtbar. */
const SCHWELLE_MITTEL = 35;
const SCHWELLE_GUT = 55;
const MARKERS = [SCHWELLE_MITTEL, SCHWELLE_GUT];

function getAmpel(value: number): Ampel {
  if (value >= SCHWELLE_GUT) return 'gut';
  if (value >= SCHWELLE_MITTEL) return 'mittel';
  return 'kritisch';
}

function getBarColor(value: number): string {
  const ampel = getAmpel(value);
  if (ampel === 'gut') return 'var(--green)';
  if (ampel === 'mittel') return 'var(--warn)';
  return 'var(--red)';
}

export function MilieuSidebar() {
  const { t } = useTranslation(['common', 'game']);
  const milieuZustimmung = useGameStore((s) => s.state.milieuZustimmung ?? EMPTY_MILIEU_ZUSTIMMUNG);
  const zust = useGameStore((s) => s.state.zust);

  /** SMA-321: Sidebar zeigt immer 3 aggregierte Gruppen (Konservativ/Arbeit/Progressiv), nie individuelle Milieus */
  const konservativ = gewichtesMittel(AGG_KONSERVATIV, milieuZustimmung, zust);
  const arbeit = gewichtesMittel(AGG_ARBEIT, milieuZustimmung, zust);
  const progressiv = gewichtesMittel(AGG_PROGRESSIV, milieuZustimmung, zust);
  const gruppen = [
    { key: 'konservativ', value: konservativ },
    { key: 'arbeit', value: arbeit },
    { key: 'prog', value: progressiv },
  ];
  return (
    <div className={styles.milieus}>
      {gruppen.map(({ key, value }) => {
        const ampel = getAmpel(value);
        return (
          <MilieuBar
            key={key}
            name={t(`game:milieu.${key}`)}
            value={value}
            color={getBarColor(value)}
            markers={MARKERS}
            ampel={ampel}
            ampelLabel={t(`game:milieuSidebar.ampel.${ampel}`)}
          />
        );
      })}
      <p className={styles.legende}>
        {t('game:milieuSidebar.legende', { mittel: SCHWELLE_MITTEL, gut: SCHWELLE_GUT })}
      </p>
    </div>
  );
}
