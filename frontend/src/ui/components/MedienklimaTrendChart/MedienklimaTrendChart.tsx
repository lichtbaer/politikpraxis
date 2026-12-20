/**
 * Medienklima-Verlauf als Liniendiagramm mit farbigen Zonen.
 * Zeigt den Verlauf der letzten Monate mit Schwellenwerten für
 * „Positiv" (≥60), „Neutral" (40–59) und „Kritisch" (<40).
 */
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import ReactEChartsCore from 'echarts-for-react/lib/core';
import type { EChartsOption } from 'echarts';
import { echarts } from '../../lib/echarts';
import { useChartTheme } from '../../hooks/useChartTheme';
import { withAlpha, type ChartTokens } from '../../lib/chartTokens';
import { formatDelta, MK_SCHWELLE_KRITISCH, MK_SCHWELLE_POSITIV, MK_STATUS_KEY } from '../../lib/chartTheme';
import { medienklimaZone } from '../../../core/systems/medien/medienklimaSchwellen';
import { formatMedienklima } from '../../lib/medienDisplay';
import styles from './MedienklimaTrendChart.module.css';

interface MedienklimaTrendChartProps {
  history: number[];
  current: number;
}

function getMKStatusColor(value: number, tokens: ChartTokens): string {
  const zone = medienklimaZone(value);
  if (zone === 'positiv') return tokens.green;
  if (zone === 'neutral') return tokens.warn;
  return tokens.red;
}

function getMKStatusKey(value: number): string {
  return MK_STATUS_KEY[medienklimaZone(value)];
}

/** Standalone trend calc (mirrors the visual trend indicator) for the chart's aria-label. */
function getMKTrendKey(history: number[], current: number): 'trendUp' | 'trendDown' | 'trendFlat' {
  if (history.length < 2) return 'trendFlat';
  const lookback = Math.min(3, history.length - 1);
  const diff = Math.round(current) - Math.round(history[history.length - 1 - lookback]);
  if (diff > 2) return 'trendUp';
  if (diff < -2) return 'trendDown';
  return 'trendFlat';
}

export function MedienklimaTrendChart({ history, current }: MedienklimaTrendChartProps) {
  const { t, i18n } = useTranslation('game');
  const locale = i18n?.language === 'en' ? 'en-US' : 'de-DE';
  const { theme: chartTheme, tokens } = useChartTheme();
  const historyRounded = useMemo(() => history.map((v) => Math.round(v)), [history]);
  const currentRounded = Math.round(current);
  const statusColor = getMKStatusColor(currentRounded, tokens);
  const statusLabel = t(`medienklima.${getMKStatusKey(currentRounded)}`);

  const option: EChartsOption = useMemo(() => {
    const months = historyRounded.map((_, i) => i + 1);

    return {
      animation: true,
      animationDuration: 600,
      grid: { top: 16, right: 8, bottom: 20, left: 30, containLabel: false },
      // Linie wechselt die Farbe an den Schwellen (40 / 60) — vorher war der ganze
      // Verlauf in der Farbe des *aktuellen* Status, auch Monate in einer anderen Zone.
      visualMap: {
        show: false,
        type: 'piecewise',
        dimension: 1,
        seriesIndex: 0,
        // Beidseitig begrenzt — offene Stücke bringen den Linienverlauf zum Absturz.
        pieces: [
          { gte: 0, lt: 40, color: tokens.red },
          { gte: 40, lt: 60, color: tokens.warn },
          { gte: 60, lte: 100, color: tokens.green },
        ],
      },
      xAxis: {
        type: 'category',
        data: months,
        boundaryGap: false,
        axisLabel: {
          color: tokens.text2,
          fontSize: 9,
          fontFamily: tokens.sans,
          interval: (_index: number, value: string) => {
            const n = Number(value);
            return n === 1 || n % 4 === 0 || n === months.length;
          },
          formatter: (v: string) => t('approvalChart.monatKurz', { month: v }),
        },
        axisLine: { show: true, lineStyle: { color: tokens.border } },
        axisTick: { show: false },
        splitLine: { show: false },
      },
      yAxis: {
        type: 'value',
        min: 0,
        max: 100,
        interval: 20,
        axisLabel: {
          color: tokens.text2,
          fontSize: 9,
          fontFamily: tokens.sans,
          formatter: '{value}',
        },
        splitLine: { lineStyle: { color: tokens.border, type: 'solid', width: 0.5 } },
      },
      tooltip: {
        trigger: 'axis',
        backgroundColor: tokens.bg2,
        borderColor: tokens.border2,
        borderWidth: 1,
        padding: [6, 10],
        textStyle: { color: tokens.text, fontSize: 11, fontFamily: tokens.sans },
        formatter: (params: unknown) => {
          const p = params as Array<{ dataIndex: number; value: number | null }>;
          const first = p.find((x) => x.value != null);
          if (!first) return '';
          const val = Math.round(first.value as number);
          const sLabel = t(`medienklima.${getMKStatusKey(val)}`);
          const prev = first.dataIndex > 0 ? historyRounded[first.dataIndex - 1] : null;
          return (
            `<strong>${t('medienklima.tooltipMonat', { month: first.dataIndex + 1 })}</strong><br/>` +
            `${t('medienklima.tooltipLabel')}: <strong>${formatMedienklima(val)}/100 — ${sLabel}</strong><br/>` +
            (prev !== null ? `${t('approvalChart.deltaVormonat', { delta: formatDelta(val - prev, 0, locale) })}<br/>` : '') +
            `<span style="color:${tokens.text2};font-size:10px">` +
            `${t('medienklima.tooltipHint')}` +
            `</span>`
          );
        },
      },
      series: [
        {
          type: 'line',
          data: historyRounded,
          smooth: 0.3,
          symbol: 'none',
          lineStyle: { width: 2 },
          // Zonen als ruhige Hintergrundbänder statt einer Fläche unter der Linie.
          markArea: {
            silent: true,
            data: [
              [{ yAxis: 0, itemStyle: { color: withAlpha(tokens.red, 0.07) } }, { yAxis: MK_SCHWELLE_KRITISCH }],
              [{ yAxis: MK_SCHWELLE_POSITIV, itemStyle: { color: withAlpha(tokens.green, 0.07) } }, { yAxis: 100 }],
            ],
          },
          markLine: {
            silent: true,
            symbol: 'none',
            data: [
              {
                yAxis: MK_SCHWELLE_POSITIV,
                lineStyle: { color: tokens.text2, type: 'dashed', width: 1, opacity: 0.7 },
                label: {
                  show: true,
                  position: 'insideEndTop',
                  formatter: t('medienklima.markPositiv', { wert: MK_SCHWELLE_POSITIV }),
                  color: tokens.text2,
                  fontSize: 9,
                  fontFamily: tokens.sans,
                },
              },
              {
                yAxis: MK_SCHWELLE_KRITISCH,
                lineStyle: { color: tokens.text2, type: 'dashed', width: 1, opacity: 0.7 },
                label: {
                  show: true,
                  position: 'insideEndBottom',
                  formatter: t('medienklima.markKritisch', { wert: MK_SCHWELLE_KRITISCH }),
                  color: tokens.text2,
                  fontSize: 9,
                  fontFamily: tokens.sans,
                },
              },
            ],
          },
        },
      ],
    };
  }, [historyRounded, t, tokens, locale]);

  // Trend: Veränderung zum Vormonat (die Zahl, auf die Spieler reagieren können)
  let trendSymbol = '→';
  let trendClass = styles.trendFlat;
  const vormonat = historyRounded.length >= 2 ? historyRounded[historyRounded.length - 2] : null;
  const deltaVormonat = vormonat !== null ? currentRounded - vormonat : null;
  if (deltaVormonat !== null) {
    if (deltaVormonat > 0) { trendSymbol = '▲'; trendClass = styles.trendUp; }
    else if (deltaVormonat < 0) { trendSymbol = '▼'; trendClass = styles.trendDown; }
  }

  if (historyRounded.length === 0) {
    return (
      <div className={styles.empty}>
        {t('medienklima.noData')}
      </div>
    );
  }

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <span className={styles.headerLabel}>{t('medienklima.verlaufTitle')}</span>
        <div className={styles.currentRow}>
          <span className={styles.currentValue}>
            {formatMedienklima(current)}
            <span className={styles.currentMax}>/100</span>
          </span>
          {deltaVormonat !== null && (
            <span className={`${styles.trendIndicator} ${trendClass}`}>
              <span aria-hidden="true">{trendSymbol}</span>{' '}
              {t('approvalChart.deltaVormonat', { delta: formatDelta(deltaVormonat, 0, locale) })}
            </span>
          )}
          <span className={styles.statusBadge} style={{ backgroundColor: `${statusColor}22`, color: statusColor }}>
            {statusLabel}
          </span>
        </div>
      </div>
      <div
        role="img"
        aria-label={t('medienklima.verlaufAriaLabel', {
          value: Math.round(current),
          count: history.length,
          status: t(`medienklima.${getMKStatusKey(Math.round(current))}`),
          trend: t(`a11y.${getMKTrendKey(history, current)}`),
        })}
        style={{ width: '100%' }}
      >
        <ReactEChartsCore
          echarts={echarts}
          option={option}
          theme={chartTheme}
          style={{ width: '100%', height: 130 }}
          opts={{ renderer: 'canvas' }}
          notMerge={false}
        />
      </div>
      <p className={styles.caption}>
        {t('medienklima.caption')}
      </p>
    </div>
  );
}
