import { useEffect, useRef, useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import ReactEChartsCore from 'echarts-for-react/lib/core';
import type { EChartsOption } from 'echarts';
import { echarts } from '../../lib/echarts';
import { useChartTheme } from '../../hooks/useChartTheme';
import { withAlpha } from '../../lib/chartTokens';
import type { BundesratLand } from '../../../core/types';
import styles from './BundesratMap.module.css';

const MAP_NAME = 'germany-bundeslaender';

/** Lager → Token-Name; die konkrete Farbe kommt aus dem aktiven Theme. */
const ALIGN_TOKENS = {
  koalition: 'green',
  neutral: 'text2',
  opposition: 'red',
} as const;

interface BundesratMapProps {
  laender: BundesratLand[];
}

export function BundesratMap({ laender }: BundesratMapProps) {
  const { t } = useTranslation('game');
  const { theme: chartTheme, tokens } = useChartTheme();
  const alignColors = useMemo(
    () => ({
      koalition: tokens[ALIGN_TOKENS.koalition],
      neutral: tokens[ALIGN_TOKENS.neutral],
      opposition: tokens[ALIGN_TOKENS.opposition],
    }),
    [tokens],
  );
  const [mapReady, setMapReady] = useState(false);
  const loadedRef = useRef(false);

  useEffect(() => {
    if (loadedRef.current) return;
    loadedRef.current = true;
    fetch('/geo/germany-bundeslaender.geojson')
      .then((r) => r.json())
      .then((geoJson) => {
        echarts.registerMap(MAP_NAME, geoJson);
        setMapReady(true);
      })
      .catch(() => {});
  }, []);

  const seriesData = useMemo(() =>
    laender.map((land) => {
      const color = alignColors[land.alignment];
      const mood = Math.min(5, Math.max(1, land.mood));
      // mood 1-5 → opacity 0.45-1.0
      const opacity = 0.45 + (mood - 1) * 0.14;
      // Opposition zusätzlich schraffiert: Grün/Rot ist für Deuteranopie kaum trennbar.
      const decal = land.alignment === 'opposition'
        ? { symbol: 'rect', symbolSize: 1, dashArrayX: [1, 0], dashArrayY: [2, 3], rotation: -Math.PI / 4, color: withAlpha(tokens.bg, 0.55) }
        : undefined;
      return {
        // Die Geo-Features tragen „DE-BY“ in properties.id (properties.name ist „Bayern“) —
        // deshalb nameProperty: 'id' an der Serie. Vorher passte kein Datensatz auf eine
        // Fläche, und die ganze Karte blieb ungefärbt.
        name: `DE-${land.id.toUpperCase()}`,
        value: land.votes,
        itemStyle: {
          areaColor: color,
          opacity,
          borderColor: tokens.bg3,
          borderWidth: 0.8,
          decal,
        },
        emphasis: {
          itemStyle: { areaColor: color, opacity: 1, borderColor: tokens.text, borderWidth: 1.5 },
        },
        tooltip: {
          formatter:
            `<strong>${land.name}</strong><br/>` +
            `${t(`bundesratMap.${land.alignment}`)} · ${t('bundesratMap.votes', { count: land.votes })}<br/>` +
            `${land.mp} (${land.party})<br/>` +
            `${t('bundesratMap.stimmung', { mood })}`,
        },
      };
    }),
  [laender, t, alignColors, tokens]);

  const option: EChartsOption = useMemo(() => ({
    animation: true,
    animationDuration: 800,
    tooltip: {
      trigger: 'item',
      backgroundColor: tokens.bg2,
      borderColor: tokens.border2,
      borderWidth: 1,
      textStyle: { color: tokens.text, fontSize: 11, fontFamily: tokens.sans },
      formatter: (params: unknown) => {
        const p = params as { name: string; data?: { tooltip?: { formatter?: string } } };
        return p.data?.tooltip?.formatter ?? p.name;
      },
    },
    series: [
      {
        type: 'map',
        map: MAP_NAME,
        nameProperty: 'id',
        roam: false,
        selectedMode: false,
        itemStyle: {
          areaColor: tokens.bg3,
          borderColor: tokens.border2,
          borderWidth: 0.8,
        },
        // Kürzel + Stimmenzahl direkt auf der Fläche: das Gewicht eines Landes ist
        // die Information, die man zum Rechnen braucht.
        label: {
          show: true,
          fontSize: 9,
          lineHeight: 11,
          fontFamily: tokens.sans,
          color: tokens.text,
          textBorderColor: tokens.bg,
          textBorderWidth: 2,
          formatter: (params: unknown) => {
            const p = params as { name: string; value?: number };
            const code = p.name.replace('DE-', '');
            return Number.isFinite(p.value) ? `${code}\n${p.value}` : code;
          },
        },
        emphasis: {
          label: { show: true, fontSize: 10, color: tokens.text },
        },
        data: seriesData,
        zoom: 1,
        layoutCenter: ['50%', '50%'],
        layoutSize: '95%',
      },
    ],
  }), [seriesData, tokens]);

  // Vote tallies per alignment for legend display
  const voteTotals = useMemo(() => {
    const totals = { koalition: 0, neutral: 0, opposition: 0 };
    for (const land of laender) {
      totals[land.alignment] += land.votes;
    }
    return totals;
  }, [laender]);
  const gesamtStimmen = voteTotals.koalition + voteTotals.neutral + voteTotals.opposition;
  /** Absolute Mehrheit im Bundesrat (bei 69 Stimmen: 35). */
  const mehrheit = Math.floor(gesamtStimmen / 2) + 1;
  const pct = (n: number) => (gesamtStimmen > 0 ? (n / gesamtStimmen) * 100 : 0);

  const mapAriaLabel = t('bundesratMap.ariaLabel', {
    koalition: voteTotals.koalition,
    neutral: voteTotals.neutral,
    opposition: voteTotals.opposition,
    total: laender.length,
  });

  if (!mapReady) return <div className={styles.placeholder} />;

  return (
    <div className={styles.mapWrap}>
      <div role="img" aria-label={mapAriaLabel} className={styles.map}>
        <ReactEChartsCore
          echarts={echarts}
          option={option}
          theme={chartTheme}
          style={{ width: '100%', height: '100%' }}
          opts={{ renderer: 'canvas' }}
          notMerge={false}
        />
      </div>
      <ul className="visually-hidden" aria-label={t('bundesratMap.detailsLabel')}>
        {laender.map((land) => (
          <li key={land.id}>
            {t('bundesratMap.landItem', {
              name: land.name,
              votes: land.votes,
              mp: land.mp,
              party: land.party,
              alignment: t(`bundesratMap.${land.alignment}`),
            })}
          </li>
        ))}
      </ul>
      <div className={styles.legend}>
        <div className={styles.legendRow}>
          {(['koalition', 'neutral', 'opposition'] as const).map((a) => (
            <span key={a} className={styles.legendItem}>
              <span
                className={`${styles.swatch} ${a === 'opposition' ? styles.swatchSchraffur : ''}`}
                style={{ backgroundColor: alignColors[a] }}
                aria-hidden="true"
              />
              {t(`bundesratMap.${a}`)} <span className={styles.legendVotes}>{voteTotals[a]}</span>
            </span>
          ))}
        </div>
        {gesamtStimmen > 0 && (
          <>
            <div className={styles.mehrheitsBalken} aria-hidden="true">
              <span style={{ width: `${pct(voteTotals.koalition)}%`, backgroundColor: alignColors.koalition }} />
              <span style={{ width: `${pct(voteTotals.neutral)}%`, backgroundColor: alignColors.neutral }} />
              <span
                className={styles.swatchSchraffur}
                style={{ width: `${pct(voteTotals.opposition)}%`, backgroundColor: alignColors.opposition }}
              />
              <i className={styles.mehrheitsMarke} style={{ left: `${pct(mehrheit - 0.5)}%` }} />
            </div>
            <p className={styles.mehrheitsText}>
              {voteTotals.koalition >= mehrheit
                ? t('bundesratMap.mehrheitErreicht', { mehrheit, gesamt: gesamtStimmen, koalition: voteTotals.koalition })
                : t('bundesratMap.mehrheitFehlt', {
                    mehrheit,
                    gesamt: gesamtStimmen,
                    koalition: voteTotals.koalition,
                    fehlen: mehrheit - voteTotals.koalition,
                  })}
            </p>
            <p className={styles.legendHinweis}>{t('bundesratMap.stimmungHinweis')}</p>
          </>
        )}
      </div>
    </div>
  );
}
