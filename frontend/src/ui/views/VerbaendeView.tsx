import { useTranslation } from 'react-i18next';
import { useShallow } from 'zustand/react/shallow';
import { useGameStore } from '../../store/gameStore';
import { useGameActions } from '../hooks/useGameActions';
import { featureActive } from '../../core/systems/features';
import { VERBAND_KONFLIKT_SCHWELLE } from '../../core/constants';
import type { Verband, VerbandTradeoff } from '../../core/types';
import type { TFunction } from 'i18next';
import { KPI_TO_BEGRIFF } from '../../constants/begriffe';
import { DotRating } from '../components/DotRating/DotRating';
import styles from './VerbaendeView.module.css';

const KONFLIKTE: Record<string, string[]> = {
  bdi: ['uvb', 'gbd'],
  uvb: ['bdi', 'bvl'],
  bvl: ['uvb'],
  sgd: ['gbd'],
};

function getBeziehungsFarbe(beziehung: number): string {
  if (beziehung >= 60) return 'var(--green)';
  if (beziehung >= 30) return 'var(--warn)';
  return 'var(--red)';
}

/** SMA-318: Farbkodierung für Politikfeld-Druck (0–39 grün, 40–69 orange, 70–100 rot) */
function getDruckFarbe(wert: number): string {
  if (wert <= 39) return 'var(--green)';
  if (wert <= 69) return 'var(--warn)';
  return 'var(--red)';
}

type Folge = { key: string; text: string; gut: boolean };

/** Folgen eines Zugeständnisses lesbar auflisten — dieselben Werte, die verbandTradeoff anwendet. */
function tradeoffFolgen(
  tradeoff: VerbandTradeoff,
  t: TFunction,
  verbandName: (id: string) => string,
): Folge[] {
  const fmt = (d: number) => `${d > 0 ? '+' : '−'}${Math.abs(d).toLocaleString('de-DE', { maximumFractionDigits: 1 })}`;
  const folgen: Folge[] = [
    { key: 'bez', text: t('game:verbaende.folgeBeziehung', { delta: '+15', defaultValue: 'Beziehung +15' }), gut: true },
  ];
  for (const [kpi, d] of Object.entries(tradeoff.effekte ?? {})) {
    if (!d) continue;
    const begriff = KPI_TO_BEGRIFF[kpi];
    const label = begriff ? t(`game:begriffe.${begriff}.label`) : kpi.toUpperCase();
    const gut = kpi === 'al' || kpi === 'gi' ? d < 0 : d > 0;
    folgen.push({ key: kpi, text: `${label} ${fmt(d)}`, gut });
  }
  if (tradeoff.medienklima_delta) {
    folgen.push({
      key: 'mk',
      text: `${t('game:medienklima.label')} ${fmt(tradeoff.medienklima_delta)}`,
      gut: tradeoff.medienklima_delta > 0,
    });
  }
  if (tradeoff.feld_druck_delta) {
    folgen.push({
      key: 'druck',
      text: `${t('game:verbaende.politikfeldDruck')} ${fmt(tradeoff.feld_druck_delta)}`,
      gut: tradeoff.feld_druck_delta < 0,
    });
  }
  for (const [id, d] of Object.entries(tradeoff.verband_effekte ?? {})) {
    if (!d) continue;
    folgen.push({ key: `v-${id}`, text: `${verbandName(id)} ${fmt(d)}`, gut: d > 0 });
  }
  return folgen;
}

interface VerbandskarteProps {
  verband: Verband;
  beziehung: number;
  month: number;
  onGespraech: () => void;
  onTradeoff: (key: string) => void;
  pk: number;
  /** SMA-318: Politikfeld-Druck (nur bei Stufe 2+) */
  druckWert?: number;
  showDruck?: boolean;
  /** SMA-405: letzte Wirtschafts-/Sektor-Reaktion auf diesen Verband */
  wirtschaftsReaktion?: {
    sektor_name_de: string;
    zustand: number;
    monat: number;
    kontext_de?: string;
  };
  showWirtschaftsReaktion?: boolean;
  /** Kurzname eines anderen Verbands (für Folgen auf dessen Beziehung) */
  verbandName: (id: string) => string;
}

function Verbandskarte({
  verband,
  beziehung,
  month,
  onGespraech,
  onTradeoff,
  pk,
  druckWert = 0,
  showDruck = false,
  wirtschaftsReaktion,
  showWirtschaftsReaktion = false,
  verbandName,
}: VerbandskarteProps) {
  const { t } = useTranslation('game');
  const konfliktPartner = KONFLIKTE[verband.id] ?? [];
  /** SMA-315: Konflikt-Warnung nur wenn Beziehung < 30 UND mind. Monat 2 (keine Konflikte in Monat 1) */
  const showKonfliktWarnung =
    konfliktPartner.length > 0 &&
    beziehung < VERBAND_KONFLIKT_SCHWELLE &&
    month > 1;
  const einfluss = verband.staerke?.bund;
  const canGespraech = pk >= 10;
  const hasTradeoffs = (verband.tradeoffs?.length ?? 0) > 0;

  return (
    <article className={styles.karte}>
      <div className={styles.karteHeader}>
        <div className={styles.avatar}>
          {verband.kurz}
        </div>
        <div className={styles.karteMeta}>
          <span className={styles.verbandName}>{verband.name ?? verband.kurz}</span>
          <span className={styles.politikfeldBadge}>
            {t(`game:politikfeld.${verband.politikfeld_id}`, verband.politikfeld_id)}
          </span>
        </div>
      </div>
      {einfluss !== undefined && (
        <div className={styles.einfluss}>
          <span className={styles.einflussLabel}>{t('game:verbaende.einfluss')}</span>
          <span className={styles.einflussDots} role="img" aria-label={`${einfluss}/5`}>
            <DotRating value={einfluss} max={5} />
          </span>
        </div>
      )}
      <div className={styles.beziehungsBalken}>
        <div className={styles.balkenLabel}>
          <span>{t('game:bundesrat.beziehung')}</span>
          <span>{beziehung}</span>
        </div>
        <div className={styles.balkenTrack}>
          <div
            className={styles.balkenFill}
            style={{
              width: `${beziehung}%`,
              backgroundColor: getBeziehungsFarbe(beziehung),
            }}
          />
        </div>
      </div>
      {showDruck && (
        <div className={styles.verbandDruck}>
          <span className={styles.druckLabel}>{t('game:verbaende.politikfeldDruck')}</span>
          {druckWert === 0 ? (
            <span className={styles.druckLeer}>{t('game:verbaende.keinAktiverDruck', 'Kein aktiver Druck')}</span>
          ) : (
            <>
              <div className={styles.druckBar}>
                <div
                  className={styles.druckFill}
                  style={{
                    width: `${Math.min(100, druckWert)}%`,
                    backgroundColor: getDruckFarbe(druckWert),
                  }}
                />
              </div>
              <span className={`${styles.druckZahl} ${druckWert <= 39 ? styles.druckOk : druckWert <= 69 ? styles.druckWarn : styles.druckKritisch}`}>
                {Math.round(druckWert)}/100
              </span>
            </>
          )}
        </div>
      )}
      {showKonfliktWarnung && (
        <div className={styles.konfliktWarnung}>
          {t('game:verbaende.konfliktWarnung')}
        </div>
      )}
      {showWirtschaftsReaktion && wirtschaftsReaktion && wirtschaftsReaktion.monat === month && (
        <div className={styles.wirtschaftsReaktion}>
          {t('game:verbaende.letzteWirtschaftsReaktion', {
            sektor: wirtschaftsReaktion.sektor_name_de,
            detail:
              wirtschaftsReaktion.kontext_de ??
              t('game:verbaende.wirtschaftsReaktionZustand', { zustand: wirtschaftsReaktion.zustand }),
          })}
        </div>
      )}
      <div className={styles.actions}>
        <button
          type="button"
          className={styles.btn}
          disabled={!canGespraech}
          onClick={onGespraech}
        >
          {t('game:verbaende.gespraechSuchen')} (10 PK)
        </button>
      </div>
      {hasTradeoffs && (
        <div className={styles.tradeoffs}>
          <span className={styles.tradeoffsTitel} title={t('game:verbaende.tradeoffsTooltip')}>
            {t('game:verbaende.tradeoffsTitel', 'Zugeständnisse')}
          </span>
          {verband.tradeoffs!.map((tradeoff) => {
            const costPk = tradeoff.cost_pk ?? 0;
            const canAfford = costPk === 0 || pk >= costPk;
            const label = tradeoff.label ?? tradeoff.key;
            const folgen = tradeoffFolgen(tradeoff, t, verbandName);
            return (
              <button
                key={tradeoff.key}
                type="button"
                className={styles.tradeoff}
                disabled={!canAfford}
                onClick={() => onTradeoff(tradeoff.key)}
                title={!canAfford ? t('game:gesetz.pkNichtGenug', { required: costPk, current: pk }) : undefined}
              >
                <span className={styles.tradeoffKopf}>
                  <span className={styles.tradeoffLabel}>{label.replace(/\s*\(\d+ PK\)$/, '')}</span>
                  <span className={styles.tradeoffKosten}>
                    {costPk > 0 ? `${costPk} PK` : t('game:agenda.gratis')}
                  </span>
                </span>
                {tradeoff.desc && <span className={styles.tradeoffDesc}>{tradeoff.desc}</span>}
                <span className={styles.tradeoffFolgen}>
                  {folgen.map((f) => (
                    <span key={f.key} className={f.gut ? styles.folgeGut : styles.folgeSchlecht}>
                      {f.text}
                    </span>
                  ))}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </article>
  );
}

export function VerbaendeView() {
  const { t } = useTranslation('game');
  const { state, content, complexity } = useGameStore(useShallow((s) => ({ state: s.state, content: s.content, complexity: s.complexity })));
  const { doVerbandGespraech, doVerbandTradeoff } = useGameActions();

  const verbaende = content.verbaende ?? [];

  if (!featureActive(complexity, 'verbands_lobbying')) {
    return null;
  }

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <h2 className={styles.title}>{t('game:verbaende.title')}</h2>
        <p className={styles.subtitle}>{t('game:verbaende.subtitle')}</p>
      </div>
      <section className={styles.karten}>
        {verbaende.map((v) => {
          const politikfeld = (content.politikfelder ?? []).find((f) => f.verbandId === v.id);
          const feldId = politikfeld?.id ?? v.politikfeld_id;
          const druckWert = state.politikfeldDruck?.[feldId] ?? 0;
          const showDruck = complexity >= 2;
          const showWirtschaftsReaktion = featureActive(complexity, 'wirtschaft_verbandsreaktion_hinweis');
          const wirtschaftsReaktion = state.verbandsLetzteWirtschaftsReaktion?.[v.id];
          return (
            <Verbandskarte
              key={v.id}
              verband={v}
              beziehung={state.verbandsBeziehungen?.[v.id] ?? v.beziehung_start}
              month={state.month}
              onGespraech={() => doVerbandGespraech(v.id)}
              onTradeoff={(key) => doVerbandTradeoff(v.id, key)}
              pk={state.pk}
              druckWert={druckWert}
              showDruck={showDruck}
              wirtschaftsReaktion={wirtschaftsReaktion}
              showWirtschaftsReaktion={showWirtschaftsReaktion}
              verbandName={(id) => verbaende.find((x) => x.id === id)?.kurz ?? id.toUpperCase()}
            />
          );
        })}
      </section>
    </div>
  );
}
