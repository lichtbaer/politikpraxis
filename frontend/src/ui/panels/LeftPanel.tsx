/**
 * SMA-320: Sidebar reduziert — nur permanente KPIs
 * Behalten: Wahlprognose, MedienklimaBadge, KoalitionsStabilität, HaushaltAmpel, MilieuBalken3, EreignisLog compact
 * Entfernt: Kabinett-Liste, Politikfeld-Icons, Koalitionspartner-Panel (→ KabinettView)
 */
import { useTranslation } from 'react-i18next';
import { useGameStore } from '../../store/gameStore';
import { CoalitionMeter } from '../components/CoalitionMeter/CoalitionMeter';
import { MedienklimaBadge } from '../components/MedienklimaBadge/MedienklimaBadge';
import { MilieuSidebar } from '../components/MilieuSidebar/MilieuSidebar';
import { AgendaSidebar } from '../components/AgendaSidebar/AgendaSidebar';
import { AufmerksamkeitsPanel } from '../components/AufmerksamkeitsPanel/AufmerksamkeitsPanel';
import { ApprovalChart } from '../components/ApprovalChart/ApprovalChart';
import { formatMrdSaldo } from '../../utils/format';
import { Erklaerung } from '../components/Erklaerung/Erklaerung';
import { DEFAULT_ELECTION_THRESHOLD } from '../../core/constants';
import styles from './LeftPanel.module.css';

const EMPTY_APPROVAL_HISTORY: number[] = [];

function getSaldoKlasse(saldo: number): string {
  if (saldo > 0) return 'saldoAusgeglichen';
  if (saldo >= -15) return 'saldoDefizit';
  if (saldo >= -30) return 'saldoKritisch';
  return 'saldoKrise';
}

export function LeftPanel() {
  const { t } = useTranslation('game');
  const zustG = useGameStore((s) => s.state.zust.g);
  const electionThreshold = useGameStore((s) => s.state.electionThreshold ?? DEFAULT_ELECTION_THRESHOLD);
  const coalition = useGameStore((s) => s.state.coalition);
  const approvalHistory = useGameStore((s) => s.state.approvalHistory) ?? EMPTY_APPROVAL_HISTORY;
  const month = useGameStore((s) => s.state.month);
  const haushalt = useGameStore((s) => s.state.haushalt);
  const complexity = useGameStore((s) => s.complexity);
  const prognoseFarbe =
    zustG >= electionThreshold ? 'var(--green)' : zustG >= electionThreshold - 5 ? 'var(--warn)' : 'var(--red)';

  return (
    <aside className={styles.panel}>
      {/* Issue #270: steht bewusst vor den KPIs — was jetzt kippt, muss vor den Kennzahlen stehen */}
      <AufmerksamkeitsPanel />

      <section className={styles.section}>
        <h3 className={styles.sectionTitle}><Erklaerung begriff="wahlprognose" kinder={t('game:leftPanel.wahlprognose')} /></h3>
        <div className={styles.wahlprognose}>
          <span
            className={styles.wahlprognoseValue}
            style={{ color: prognoseFarbe }}
          >{Math.round(zustG)}%</span>
          {/* Die Wahlhürde als Markierung auf dem Balken: der Abstand zum Ziel ist so
              auf einen Blick ablesbar, nicht erst über den Text darunter. */}
          <div className={styles.progressBar}>
            <div
              className={styles.progressFill}
              style={{
                width: `${Math.min(100, zustG)}%`,
                background: prognoseFarbe,
              }}
            />
            <div
              className={styles.thresholdMarker}
              style={{ left: `${Math.min(100, Math.max(0, electionThreshold))}%` }}
              aria-hidden
            />
          </div>
          <span className={styles.target}>{t('game:leftPanel.target', { percent: electionThreshold })}</span>
        </div>
        <MedienklimaBadge />
        <ApprovalChart history={approvalHistory} threshold={electionThreshold} currentMonth={month} />
      </section>

      <section className={styles.section}>
        <h3 className={styles.sectionTitle}><Erklaerung begriff="koalitionsstabilitaet" kinder={t('game:leftPanel.koalitionsstabilitaet')} /></h3>
        <CoalitionMeter value={coalition} />
      </section>

      <AgendaSidebar />

      {haushalt && complexity >= 2 && (
        <section className={styles.section}>
          <h3 className={styles.sectionTitle}><Erklaerung begriff="haushaltssaldo" kinder={t('haushalt.saldo')} /></h3>
          <div className={`${styles.haushaltAmpel} ${styles[getSaldoKlasse(haushalt.saldo)]}`}>
            <span className={styles.haushaltSaldo}>
              {formatMrdSaldo(haushalt.saldo)}
            </span>
          </div>
        </section>
      )}

      <section className={styles.section}>
        <h3 className={styles.sectionTitle}><Erklaerung begriff="milieus" kinder={t('game:leftPanel.milieus')} /></h3>
        <MilieuSidebar />
      </section>

      {/* SMA-321: Ereignisprotokoll nur im rechten Panel, nicht in der Sidebar */}
    </aside>
  );
}
