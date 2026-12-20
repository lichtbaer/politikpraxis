import { useTranslation } from 'react-i18next';
import { featureActive } from '../../../core/systems/features';
import { berechneJaBreakdown } from '../../../core/systems/parliament/parliament';
import { Hourglass, Link2 } from '../../icons';
import { Erklaerung } from '../Erklaerung/Erklaerung';
import { KPI_TO_BEGRIFF } from '../../../constants/begriffe';
import { VorstufeBadge } from '../VorstufeBadge/VorstufeBadge';
import { AbstimmungsBalken } from '../AbstimmungsBalken/AbstimmungsBalken';
import type { GameState, Law, GesetzProjekt, ContentBundle } from '../../../core/types';
import type { PendingEffect } from '../../../core/types';
import styles from './AgendaCard.module.css';

interface AgendaCardProgressProps {
  law: Law;
  state: GameState & {
    pending: PendingEffect[];
    gekoppelteGesetze?: Record<string, string[]>;
    eu?: { aktiveRoute?: { gesetzId: string; phase: 1 | 2 | 3; dauer: number; startMonat: number } | null };
  };
  complexity: number;
  projekt: GesetzProjekt | undefined;
  boni: { btStimmenBonus: number; pkKostenRabatt: number };
  actions: {
    abbrechenVorstufe: (lawId: string, typ: 'kommunal' | 'laender' | 'eu') => void;
  };
  getGesetzTitel: (id: string) => string;
  /** SMA-270: für die Ja-%-Herkunfts-Aufschlüsselung (Issue #270) */
  gesetzRelationen?: ContentBundle['gesetzRelationen'];
  content?: ContentBundle;
}

const JA_MODIFIKATOR_LABEL_KEYS: Record<string, string> = {
  koalitionsPrioritaet: 'game:bundestag.jaBreakdown.koalitionsPrioritaet',
  btStimmenBonus: 'game:bundestag.jaBreakdown.btStimmenBonus',
  vorstufenBoni: 'game:bundestag.jaBreakdown.vorstufenBoni',
  nfEffekt: 'game:bundestag.jaBreakdown.nfEffekt',
  ideologieAbstand: 'game:bundestag.jaBreakdown.ideologieAbstand',
  koalitionsvertragStanz: 'game:bundestag.jaBreakdown.koalitionsvertragStanz',
};

export function AgendaCardProgress({ law, state, complexity, projekt, boni, actions, getGesetzTitel, gesetzRelationen, content }: AgendaCardProgressProps) {
  const { t } = useTranslation(['common', 'game']);
  const hasVorstufen = featureActive(complexity, 'kommunal_pilot') || featureActive(complexity, 'laender_pilot') || featureActive(complexity, 'eu_route');

  const eingebrachtInfo = state.eingebrachteGesetze?.find((e) => e.gesetzId === law.id);
  const monateNoch = eingebrachtInfo ? Math.max(0, eingebrachtInfo.abstimmungMonat - state.month) : 0;
  const fortschritt = eingebrachtInfo
    ? Math.min(eingebrachtInfo.lagMonths, state.month - eingebrachtInfo.eingebrachtMonat)
    : 0;

  const total = law.ja + law.nein;
  const pct = total > 0 ? Math.round((law.ja / total) * 100) : 0;
  const effectivePct = Math.min(95, pct + boni.btStimmenBonus);

  const jaBreakdown = berechneJaBreakdown(state, law, law.id, complexity, {
    milieus: [],
    complexity,
    gesetzRelationen,
    content,
  });
  const hatBreakdown = jaBreakdown.modifikatoren.length > 0 || jaBreakdown.abweichlerRisiko > 0;

  return (
    <>
      {(law.status === 'entwurf' || law.status === 'aktiv' || law.status === 'eingebracht') && (
        <div className={styles.voteBar}>
          <AbstimmungsBalken ja={law.ja} nein={law.nein} effektivProzent={jaBreakdown.effectiveJa} />
          {hasVorstufen && boni.btStimmenBonus > 0 && (
            <div className={styles.btChanceBonus}>
              {t('game:vorstufen.btChanceMitBonus', { base: pct, effective: effectivePct })}
              <span className={styles.bonusTag}>
                {t('game:vorstufen.bonusTag', { bonus: boni.btStimmenBonus })}
              </span>
            </div>
          )}
          {hatBreakdown && (
            <div className={styles.jaBreakdown}>
              <span className={styles.jaBreakdownTitle}>{t('game:bundestag.jaBreakdown.title')}</span>
              <div className={styles.jaBreakdownRow}>
                <span>{t('game:bundestag.jaBreakdown.basis')}</span>
                <span>{jaBreakdown.basis}%</span>
              </div>
              {jaBreakdown.modifikatoren.map((mod) => (
                <div key={mod.key} className={styles.jaBreakdownRow}>
                  <span>{t(JA_MODIFIKATOR_LABEL_KEYS[mod.key] ?? mod.key)}</span>
                  <span className={mod.delta > 0 ? styles.jaBreakdownPositiv : styles.jaBreakdownNegativ}>
                    {mod.delta > 0 ? '+' : ''}{mod.delta}%
                  </span>
                </div>
              ))}
              <div className={`${styles.jaBreakdownRow} ${styles.jaBreakdownEffektiv}`}>
                <span><Erklaerung begriff="ja_quote" kinder={t('game:bundestag.jaBreakdown.effektiv')} /></span>
                <span>{jaBreakdown.effectiveJa}%</span>
              </div>
              {jaBreakdown.abweichlerRisiko > 0 && (
                <div className={styles.jaBreakdownRisiko}>
                  {t('game:bundestag.jaBreakdown.abweichlerRisiko', { risiko: jaBreakdown.abweichlerRisiko })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {hasVorstufen && law.status === 'entwurf' && (
        <div className={styles.vorstufenStatus}>
          <VorstufeBadge
            typ="kommunal"
            projekt={projekt}
            month={state.month}
            onAbbrechen={featureActive(complexity, 'kommunal_pilot') ? actions.abbrechenVorstufe : undefined}
          />
          <VorstufeBadge
            typ="laender"
            projekt={projekt}
            month={state.month}
            onAbbrechen={featureActive(complexity, 'laender_pilot') ? actions.abbrechenVorstufe : undefined}
          />
          {featureActive(complexity, 'eu_route') && (
            <VorstufeBadge
              typ="eu"
              projekt={projekt}
              month={state.month}
              onAbbrechen={actions.abbrechenVorstufe}
            />
          )}
        </div>
      )}

      {law.status === 'ausweich' && law.route && (
        <div className={styles.progressBar}>
          <div className={styles.progressTrack}>
            <div className={styles.progressFill} style={{ width: `${(law.rprog / law.rdur) * 100}%` }} />
          </div>
          <span className={styles.progressLabel}>
            {t('game:agenda.routeFormat', { route: t(`game:routes.${law.route}`), progress: law.rprog, duration: law.rdur })}
            {law.route === 'eu' && (() => {
              const euRoute = state.eu?.aktiveRoute;
              if (euRoute && euRoute.gesetzId === law.id) {
                const phaseLabel = t(`game:euRoute.phase${euRoute.phase}`, { defaultValue: `Phase ${euRoute.phase}` });
                return <span className={styles.euPhaseTag}> · {phaseLabel}</span>;
              }
              return null;
            })()}
          </span>
        </div>
      )}

      {law.status === 'blockiert' && law.blockiert && (
        <div className={styles.blockiertPanel}>
          {t('game:agenda.blockiertDurch', { blocker: law.blockiert === 'bundestag' ? t('game:agenda.blockerBundestag') : t('game:agenda.blockerBundesrat') })}
        </div>
      )}

      {law.status === 'eingebracht' && eingebrachtInfo && (
        <div className={styles.progressBar}>
          <div className={styles.progressTrack}>
            <div
              className={`${styles.progressFill} ${styles.progressFillEingebracht}`}
              style={{ width: `${(fortschritt / eingebrachtInfo.lagMonths) * 100}%` }}
            />
          </div>
          <span className={styles.progressLabel}>
            {t('game:agenda.ausschussphaseIn', { months: monateNoch })}
          </span>
          <span className={styles.progressLabel}>
            {t('game:agenda.ausschussphaseProgress', { progress: fortschritt, total: eingebrachtInfo.lagMonths })}
          </span>
        </div>
      )}

      {law.status === 'bt_passed' && law.brVoteMonth != null && (
        <div className={styles.progressBar}>
          <span className={styles.progressLabel}>
            {t('game:agenda.brVoteIn', { months: law.brVoteMonth - state.month })}
          </span>
        </div>
      )}

      {law.status === 'beschlossen' && (() => {
        const lawPending = state.pending.filter(pe => pe.label === law.kurz);
        if (lawPending.length === 0) return null;
        const KPI_LABELS: Record<string, string> = { al: 'AL', hh: 'HH', gi: 'GI', zf: 'ZF', mk: 'MK' };
        return (
          <div className={styles.pendingEffects}>
            {lawPending.map((pe, i) => {
              const monthsLeft = Math.max(0, pe.month - state.month);
              const begriff = KPI_TO_BEGRIFF[pe.key];
              return (
                <span key={i} className={styles.pendingBadge}>
                  <Hourglass size={14} />{' '}
                  {begriff ? (
                    <Erklaerung begriff={begriff} kinder={KPI_LABELS[pe.key] ?? pe.key} inline={false} />
                  ) : (
                    KPI_LABELS[pe.key] ?? pe.key
                  )}{' '}
                  {pe.delta > 0 ? '+' : ''}{pe.delta.toFixed(1)} in {monthsLeft} Mo.
                </span>
              );
            })}
          </div>
        );
      })()}

      {/* Kopplungs-Hinweis */}
      {(() => {
        const gekoppelt = state.gekoppelteGesetze?.[law.id];
        return gekoppelt && gekoppelt.length > 0 ? (
        <span className={styles.kopplungsHinweis}>
          <Link2 size={12} aria-hidden /> {t('game:gesetz.wartetAuf', {
            gesetz: gekoppelt.map((id) => getGesetzTitel(id)).join(', '),
            defaultValue: `Wartet auf: ${gekoppelt.map((id) => getGesetzTitel(id)).join(', ')}`,
          })}
        </span>
        ) : null;
      })()}
    </>
  );
}
