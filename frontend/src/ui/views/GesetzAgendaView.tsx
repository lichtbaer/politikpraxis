/**
 * SMA-274: Gesetz-Agenda View — Alle Gesetze auf allen Stufen sichtbar.
 * SMA-290: Stufe 3+: Gruppierung (VORBEREITUNG LÄUFT | BEREIT ZUM EINBRINGEN | NOCH KEINE VORBEREITUNG)
 * SMA-287: Top-3 Gesetze mit Empfohlen-Badge (Kongruenz zur Spieler-Ausrichtung)
 * SMA-293: Clustering nach Politikfeld + personalisierte Reihenfolge nach Ideologie (alle Stufen)
 */
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useShallow } from 'zustand/react/shallow';
import { useGameStore } from '../../store/gameStore';
import { useContentStore } from '../../store/contentStore';
import { AgendaCard } from '../components/AgendaCard/AgendaCard';
import { featureActive } from '../../core/systems/features';
import type { LawStatus, KoalitionsStanz } from '../../core/types';
import { gruppiereNachPolitikfeld, getKoalitionsStanz, gruppiereNachKoalitionsStanz } from '../../core/gesetzAgenda';
import { getRecommendedLaws } from '../../core/systems/recommendations';
import { getKoalitionspartner } from '../../core/systems/koalition';
import { PolitikfeldIcon, Hourglass } from '../icons';
import { PendingEffekteChart } from '../components/PendingEffekteChart/PendingEffekteChart';
import { Erklaerung } from '../components/Erklaerung/Erklaerung';
import { KPI_TO_BEGRIFF } from '../../constants/begriffe';
import styles from './GesetzAgendaView.module.css';

type StatusFilterKey = 'alle' | 'entwurf' | 'verfahren' | 'blockiert' | 'beschlossen';
type SortMode = 'standard' | 'empfohlen' | 'koalition';

/**
 * Statusfilter fassen die Verfahrensstände so zusammen, wie Spielende sie suchen:
 * „Im Verfahren“ umfasst alles zwischen Einbringen und Beschluss (Bundestag, Bundesrat,
 * Umweg, Bundespräsident), „Blockiert“ auch den Einspruch des Bundesrats.
 */
const STATUS_FILTERS: Array<{
  key: StatusFilterKey;
  labelKey: string;
  tooltipKey: string;
  fallback: string;
  statuses: LawStatus[] | null;
}> = [
  {
    key: 'alle',
    labelKey: 'game:gesetzAgenda.filterAlle',
    tooltipKey: 'game:gesetzAgenda.filterAlleTooltip',
    fallback: 'Alle',
    statuses: null,
  },
  {
    key: 'entwurf',
    labelKey: 'game:gesetzAgenda.filterEntwurf',
    tooltipKey: 'game:gesetzAgenda.filterEntwurfTooltip',
    fallback: 'Entwurf',
    statuses: ['entwurf'],
  },
  {
    key: 'verfahren',
    labelKey: 'game:gesetzAgenda.filterVerfahren',
    tooltipKey: 'game:gesetzAgenda.filterVerfahrenTooltip',
    fallback: 'Im Verfahren',
    statuses: ['eingebracht', 'aktiv', 'bt_passed', 'ausweich', 'ausfertigung'],
  },
  {
    key: 'blockiert',
    labelKey: 'game:gesetzAgenda.filterBlockiert',
    tooltipKey: 'game:gesetzAgenda.filterBlockiertTooltip',
    fallback: 'Blockiert',
    statuses: ['blockiert', 'br_einspruch'],
  },
  {
    key: 'beschlossen',
    labelKey: 'game:gesetzAgenda.filterBeschlossen',
    tooltipKey: 'game:gesetzAgenda.filterBeschlossenTooltip',
    fallback: 'Beschlossen',
    statuses: ['beschlossen'],
  },
];

function passtZuFilter(status: LawStatus, filter: StatusFilterKey): boolean {
  const def = STATUS_FILTERS.find((f) => f.key === filter);
  return !def?.statuses || def.statuses.includes(status);
}

const KPI_ABBREV: Record<string, string> = {
  al: 'AL',
  hh: 'HH',
  gi: 'GI',
  zf: 'ZF',
  mk: 'MK',
};

/** Returns true when the delta is "good" for the given KPI key. */
function isPositiveEffect(key: string, delta: number): boolean {
  // Lower is better for al, gi; higher is better for hh, zf
  if (key === 'al' || key === 'gi') return delta < 0;
  return delta > 0;
}

function formatMonth(month: number): string {
  const m = ((month - 1) % 12) + 1;
  const y = 2025 + Math.floor((month - 1) / 12);
  return `${String(m).padStart(2, '0')}/${y}`;
}

export function GesetzAgendaView() {
  const { t } = useTranslation('game');
  const { state, ausrichtung, complexity } = useGameStore(useShallow((s) => ({ state: s.state, ausrichtung: s.ausrichtung, complexity: s.complexity })));
  const politikfelder = useContentStore((s) => s.politikfelder);
  const showCollapsible = complexity >= 2;
  const showDruck = featureActive(complexity, 'politikfeld_druck');
  const politikfeldDruck = state.politikfeldDruck ?? {};

  const visibleGesetze = state.gesetze.filter((g) => (g.min_complexity ?? 1) <= complexity);
  const clusters = gruppiereNachPolitikfeld(visibleGesetze, politikfelder, ausrichtung);

  // Recommendation scoring — top 5 by score, also provides per-law scores
  const recommended = useMemo(
    () => getRecommendedLaws(visibleGesetze, state.kpi, ausrichtung),
    [visibleGesetze, state.kpi, ausrichtung],
  );
  const top5Empfohlen = useMemo(() => {
    const ids = new Set<string>();
    for (let i = 0; i < Math.min(5, recommended.length); i++) {
      ids.add(recommended[i].law.id);
    }
    return ids;
  }, [recommended]);
  const scoreMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of recommended) map.set(r.law.id, r.score);
    return map;
  }, [recommended]);

  // Koalitions-Stanz: Klassifizierung pro Gesetz basierend auf Koalitionsvertrag-Profil
  const koalitionsvertragProfil = state.koalitionsvertragProfil;
  const schluesselthemen = useMemo((): string[] => {
    if (!state.koalitionspartner) return [];
    return getKoalitionspartner(undefined, state).schluesselthemen ?? [];
    // getKoalitionspartner: nur partner-/spieler-IDs; `state` gesamt würde jeden Tick invalidieren.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.koalitionspartner?.id, state.spielerPartei?.id]);

  const stanzMap = useMemo((): Map<string, KoalitionsStanz> => {
    if (!koalitionsvertragProfil || schluesselthemen.length === 0) return new Map();
    const map = new Map<string, KoalitionsStanz>();
    for (const law of visibleGesetze) {
      map.set(law.id, getKoalitionsStanz(law, koalitionsvertragProfil, schluesselthemen));
    }
    return map;
  }, [visibleGesetze, koalitionsvertragProfil, schluesselthemen]);

  // Koalitions-Gruppierung für 'koalition'-SortMode
  const koalitionsGruppen = useMemo(() => {
    if (!koalitionsvertragProfil) return null;
    return gruppiereNachKoalitionsStanz(
      visibleGesetze.filter((g) => g.status === 'entwurf'),
      koalitionsvertragProfil,
      schluesselthemen,
    );
  }, [visibleGesetze, koalitionsvertragProfil, schluesselthemen]);

  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(new Set());
  // Standardmäßig eingeklappt: die Kopfzeile nennt Anzahl und nächsten Termin, die Gesetze stehen direkt darunter
  const [pendingCollapsed, setPendingCollapsed] = useState(true);
  const [statusFilter, setStatusFilter] = useState<StatusFilterKey>('alle');
  const [searchText, setSearchText] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('standard');

  // Group pending effects by month
  const pendingByMonth = (state.pending ?? []).reduce<Record<number, typeof state.pending>>(
    (acc, eff) => {
      (acc[eff.month] ??= []).push(eff);
      return acc;
    },
    {},
  );
  const pendingMonths = Object.keys(pendingByMonth)
    .map(Number)
    .sort((a, b) => a - b);

  const statusCounts = useMemo(() => {
    const counts = {} as Record<StatusFilterKey, number>;
    for (const f of STATUS_FILTERS) {
      counts[f.key] = visibleGesetze.filter((g) => passtZuFilter(g.status, f.key)).length;
    }
    return counts;
  }, [visibleGesetze]);

  const searchLower = searchText.trim().toLowerCase();
  const isFiltering = statusFilter !== 'alle' || searchLower.length > 0;

  const filteredClusters = useMemo(() => {
    let result = clusters;
    if (isFiltering) {
      result = result
        .map(({ feldId, gesetze, avgKongruenz }) => ({
          feldId,
          avgKongruenz,
          gesetze: gesetze.filter((law) => {
            if (!passtZuFilter(law.status, statusFilter)) return false;
            if (searchLower.length > 0) {
              const titel = (law.titel ?? t(`game:laws.${law.id}.titel`, '')).toLowerCase();
              const kurz = (law.kurz ?? t(`game:laws.${law.id}.kurz`, '')).toLowerCase();
              if (!titel.includes(searchLower) && !kurz.includes(searchLower)) return false;
            }
            return true;
          }),
        }))
        .filter(({ gesetze }) => gesetze.length > 0);
    }
    if (sortMode === 'empfohlen') {
      result = result.map((cluster) => ({
        ...cluster,
        gesetze: [...cluster.gesetze].sort(
          (a, b) => (scoreMap.get(b.id) ?? 0) - (scoreMap.get(a.id) ?? 0),
        ),
      }));
    }
    return result;
  }, [clusters, statusFilter, searchLower, t, isFiltering, sortMode, scoreMap]);

  const matchCount = filteredClusters.reduce((sum, c) => sum + c.gesetze.length, 0);

  const toggleFeld = (feldId: string) => {
    if (!showCollapsible) return;
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(feldId)) next.delete(feldId);
      else next.add(feldId);
      return next;
    });
  };

  return (
    <div className={styles.root}>
      <h1 className={styles.title}>
        {t('game:gesetzAgenda.title')}
        {isFiltering && (
          <span className={styles.matchCount}>
            {' '}&mdash; {t('game:gesetzAgenda.gesetzeCount', { count: matchCount })}
          </span>
        )}
      </h1>

      <div className={styles.filterBar}>
        <div className={styles.filterGroup} role="group" aria-labelledby="agenda-filter-status">
          <span id="agenda-filter-status" className={styles.filterGroupLabel}>
            {t('game:gesetzAgenda.filterGruppeStatus', 'Status')}
          </span>
          <div className={styles.filterChips}>
            {STATUS_FILTERS.map(({ key, labelKey, tooltipKey, fallback }) => {
              const anzahl = statusCounts[key];
              return (
                <button
                  key={key}
                  className={`${styles.filterChip} ${statusFilter === key ? styles.filterChipActive : ''} ${anzahl === 0 ? styles.filterChipLeer : ''}`}
                  onClick={() => setStatusFilter(key)}
                  type="button"
                  title={t(tooltipKey)}
                  aria-pressed={statusFilter === key}
                >
                  <span>{t(labelKey, fallback)}</span>
                  <span className={styles.chipCount} aria-label={t('game:gesetzAgenda.gesetzeCount', { count: anzahl })}>
                    {anzahl}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
        <div className={styles.filterGroup} role="group" aria-labelledby="agenda-filter-sort">
          <span id="agenda-filter-sort" className={styles.filterGroupLabel}>
            {t('game:gesetzAgenda.filterGruppeSortierung', 'Reihenfolge')}
          </span>
          <div className={styles.sortToggle}>
            <button
              type="button"
              className={`${styles.sortOption} ${sortMode === 'standard' ? styles.sortOptionActive : ''}`}
              onClick={() => setSortMode('standard')}
              title={t('game:gesetzAgenda.sortStandardTooltip')}
              aria-pressed={sortMode === 'standard'}
            >
              {t('game:gesetzAgenda.sortStandard', 'Standard')}
            </button>
            <button
              type="button"
              className={`${styles.sortOption} ${sortMode === 'empfohlen' ? styles.sortOptionActive : ''}`}
              onClick={() => setSortMode('empfohlen')}
              title={t('game:gesetzAgenda.sortEmpfohlenTooltip')}
              aria-pressed={sortMode === 'empfohlen'}
            >
              {t('game:gesetzAgenda.sortEmpfohlen', 'Empfohlen')}
            </button>
            {koalitionsvertragProfil && (
              <button
                type="button"
                className={`${styles.sortOption} ${sortMode === 'koalition' ? styles.sortOptionActive : ''}`}
                onClick={() => setSortMode('koalition')}
                title={t('game:gesetzAgenda.sortKoalitionTooltip', 'Gesetze nach Koalitionsvertrag gruppieren')}
                aria-pressed={sortMode === 'koalition'}
              >
                {t('game:gesetzAgenda.sortKoalition', 'Koalition')}
              </button>
            )}
          </div>
        </div>
        <input
          className={styles.searchInput}
          type="search"
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
          placeholder={t('game:gesetzAgenda.searchPlaceholder', 'Gesetz suchen\u2026')}
          aria-label={t('game:gesetzAgenda.searchPlaceholder', 'Gesetz suchen\u2026')}
        />
      </div>

      {pendingMonths.length > 0 && (
        <section className={styles.pendingSection}>
          <header
            className={`${styles.pendingHeader} ${styles.clickable}`}
            onClick={() => setPendingCollapsed((v) => !v)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setPendingCollapsed((v) => !v);
              }
            }}
            role="button"
            tabIndex={0}
            aria-expanded={!pendingCollapsed}
          >
            <span className={styles.pendingIcon}><Hourglass size={14} /></span>
            <span className={styles.pendingTitle}>
              {t('game:gesetzAgenda.pendingTitle', 'Ausstehende Wirkungen')}
            </span>
            <span className={styles.politikfeldCount}>
              ({state.pending.length})
              {pendingMonths.length > 0 && (
                <>
                  {' · '}
                  {t('game:gesetzAgenda.pendingNaechste', {
                    count: Math.max(0, pendingMonths[0] - state.month),
                    defaultValue: `nächste in ${Math.max(0, pendingMonths[0] - state.month)} Mo.`,
                  })}
                </>
              )}
            </span>
            <span className={styles.toggle} aria-hidden>{pendingCollapsed ? '\u25B6' : '\u25BC'}</span>
          </header>
          {!pendingCollapsed && (
            <div className={styles.pendingList}>
              <PendingEffekteChart pending={state.pending ?? []} currentMonth={state.month} />
              {pendingMonths.map((month) => (
                <div key={month} className={styles.pendingMonthGroup}>
                  <div className={styles.pendingMonthLabel}>{formatMonth(month)}</div>
                  {pendingByMonth[month].map((eff, i) => {
                    const remaining = Math.max(0, eff.month - state.month);
                    const positive = isPositiveEffect(eff.key, eff.delta);
                    const deltaStr = `${eff.delta > 0 ? '+' : ''}${eff.delta}`;
                    return (
                      <div key={`${eff.key}-${eff.month}-${i}`} className={styles.pendingRow}>
                        <span className={styles.pendingWann}>
                          {t('game:gesetzAgenda.pendingIn', { count: remaining, defaultValue: `in ${remaining} Mo.` })}
                        </span>
                        <span className={styles.pendingLabel}>{eff.label}</span>
                        <span
                          className={positive ? styles.deltaPositive : styles.deltaNegative}
                        >
                          {KPI_TO_BEGRIFF[eff.key] ? (
                            <Erklaerung begriff={KPI_TO_BEGRIFF[eff.key]} />
                          ) : (
                            KPI_ABBREV[eff.key] ?? eff.key.toUpperCase()
                          )}{' '}
                          {deltaStr}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {sortMode === 'koalition' && koalitionsGruppen ? (
        // Koalitions-Gruppierungsansicht
        <div className={styles.clusterList}>
          {(['priorisiert', 'moeglich', 'abgelehnt'] as const).map((stanz) => {
            const gesetze = koalitionsGruppen[stanz];
            if (gesetze.length === 0) return null;
            return (
              <section key={stanz} className={styles.politikfeldSection}>
                <header className={styles.politikfeldHeader}>
                  <span className={styles.politikfeldName}>
                    {t(`game:koalition.stanz.${stanz}`, stanz)}
                  </span>
                  <span className={styles.politikfeldCount}>
                    ({t('game:gesetzAgenda.gesetzeCount', { count: gesetze.length })})
                  </span>
                </header>
                <div className={styles.list}>
                  {gesetze.map((law) => (
                    <AgendaCard
                      key={law.id}
                      law={law}
                      isRecommended={top5Empfohlen.has(law.id)}
                      showKongruenz={complexity >= 2}
                      recommendationScore={scoreMap.get(law.id)}
                      koalitionsStanz={stanz}
                    />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      ) : filteredClusters.length === 0 ? (
        <p className={styles.leer}>
          {isFiltering
            ? t('game:gesetzAgenda.keineErgebnisse', 'Keine Gesetze gefunden.')
            : t('game:gesetzAgenda.leer')}
        </p>
      ) : (
        <div className={styles.clusterList}>
          {filteredClusters.map(({ feldId, gesetze }) => {
            const isCollapsed = showCollapsible && collapsedIds.has(feldId);
            const druck = showDruck ? (politikfeldDruck[feldId] ?? 0) : 0;
            const icon = feldId;
            const feldName =
              feldId === '_ohne_feld'
                ? t('game:gesetzAgenda.ohneFeld', 'Sonstige')
                : t(`game:politikfeld.${feldId}`, feldId);

            return (
              <section key={feldId} className={styles.politikfeldSection}>
                <header
                  className={`${styles.politikfeldHeader} ${showCollapsible ? styles.clickable : ''}`}
                  onClick={() => toggleFeld(feldId)}
                  onKeyDown={(e) => {
                    if (showCollapsible && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      toggleFeld(feldId);
                    }
                  }}
                  role={showCollapsible ? 'button' : undefined}
                  tabIndex={showCollapsible ? 0 : undefined}
                  aria-expanded={!isCollapsed}
                >
                  <span className={styles.politikfeldIcon}><PolitikfeldIcon feldId={icon} size={16} /></span>
                  <span className={styles.politikfeldName}>{feldName}</span>
                  <span className={styles.politikfeldCount}>
                    ({t('game:gesetzAgenda.gesetzeCount', { count: gesetze.length })})
                  </span>
                  {showDruck && (
                    <span
                      className={styles.druck}
                      title={t('game:gesetzAgenda.druckTooltip', { wert: Math.round(druck), defaultValue: `Politikfeld-Druck: ${Math.round(druck)}/100` })}
                    >
                      <span className={styles.druckLabel}>{t('game:gesetzAgenda.druckLabel', 'Druck')}</span>
                      <span className={styles.druckBar}>
                        <span
                          className={`${styles.druckFill} ${druck > 70 ? styles.kritisch : druck > 40 ? styles.warn : styles.ok}`}
                          style={{ width: `${Math.min(100, druck)}%` }}
                        />
                      </span>
                      <span className={styles.druckWert}>{Math.round(druck)}</span>
                    </span>
                  )}
                  {showCollapsible && (
                    <span className={styles.toggle} aria-hidden>{isCollapsed ? '▶' : '▼'}</span>
                  )}
                </header>
                {!isCollapsed && (
                  <div className={styles.list}>
                    {gesetze.map((law) => (
                      <AgendaCard
                        key={law.id}
                        law={law}
                        isRecommended={top5Empfohlen.has(law.id)}
                        showKongruenz={complexity >= 2}
                        recommendationScore={law.status === 'entwurf' ? scoreMap.get(law.id) : undefined}
                        koalitionsStanz={stanzMap.get(law.id)}
                      />
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
