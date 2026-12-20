import { useMemo } from 'react';
import ReactEChartsCore from 'echarts-for-react/lib/core';
import type { EChartsOption } from 'echarts';
import { useTranslation } from 'react-i18next';
import { echarts } from '../../lib/echarts';
import { useChartTheme } from '../../hooks/useChartTheme';
import { withAlpha } from '../../lib/chartTokens';
import { formatDelta, percentAxisRange } from '../../lib/chartTheme';
import styles from './ApprovalChart.module.css';

interface ApprovalChartProps {
  history: number[];
  threshold: number;
  /** Current month number (1-based) for label display */
  currentMonth?: number;
}

export function ApprovalChart({ history, threshold, currentMonth }: ApprovalChartProps) {
  const { t, i18n } = useTranslation('game');
  const { theme: chartTheme, tokens } = useChartTheme();
  const locale = i18n?.language === 'en' ? 'en-US' : 'de-DE';

  const anchorMonth = currentMonth ?? (history.length > 0 ? history.length : 1);
  const startMonth = history.length > 0 ? Math.max(1, anchorMonth - history.length + 1) : 1;

  const option: EChartsOption = useMemo(() => {
    const monthLabels = history.map((_, i) => startMonth + i);
    const last = history.length - 1;
    const { min: yMin, max: yMax } = percentAxisRange(history, [threshold]);

    return {
      animation: true,
      animationDuration: 600,
      grid: {
        top: 10,
        right: 10,
        bottom: 18,
        left: 30,
        containLabel: false,
      },
      // Eine durchgehende Linie, deren Farbe an der Zielschwelle wechselt. Vorher zwei
      // getrennte Serien (über/unter Ziel) — an jedem Kreuzungspunkt riss die Linie ab.
      visualMap: {
        show: false,
        type: 'piecewise',
        dimension: 1,
        seriesIndex: 0,
        // Beidseitig begrenzte Stücke: offene (`lt`/`gte` allein) lassen ECharts' Linien-
        // Verlauf mit „reading 'coord'“ abstürzen, die Linie wird dann gar nicht gezeichnet.
        pieces: [
          { gte: 0, lt: threshold, color: tokens.red },
          { gte: threshold, lte: 100, color: tokens.green },
        ],
      },
      xAxis: {
        type: 'category',
        data: monthLabels,
        boundaryGap: false,
        axisLabel: {
          color: tokens.text2,
          fontSize: 9,
          fontFamily: tokens.sans,
          // Nur erster und letzter Monat — mehr passt in die Seitenleiste nicht lesbar.
          interval: (index: number) => index === 0 || index === last,
          formatter: (v: string) => t('approvalChart.monatKurz', { month: v }),
          showMinLabel: true,
          showMaxLabel: true,
        },
        axisLine: { show: true, lineStyle: { color: tokens.border } },
        axisTick: { show: false },
        splitLine: { show: false },
      },
      yAxis: {
        type: 'value',
        min: yMin,
        max: yMax,
        splitNumber: 3,
        axisLabel: {
          color: tokens.text2,
          fontSize: 9,
          fontFamily: tokens.sans,
          formatter: '{value}%',
        },
        splitLine: {
          lineStyle: { color: tokens.border, type: 'solid', width: 0.5 },
        },
      },
      tooltip: {
        trigger: 'axis',
        show: true,
        backgroundColor: tokens.bg2,
        borderColor: tokens.border2,
        borderWidth: 1,
        textStyle: { color: tokens.text, fontSize: 11, fontFamily: tokens.sans },
        formatter: (params: unknown) => {
          const p = params as Array<{ dataIndex: number; value: number | null }>;
          const first = p.find((x) => x.value != null);
          if (!first) return '';
          const idx = first.dataIndex;
          const monthNum = monthLabels[idx] ?? idx + 1;
          const val = history[idx];
          const lines = [t('approvalChart.monatTooltip', { month: monthNum, value: Math.round(val) })];
          if (idx > 0) {
            lines.push(t('approvalChart.tooltipVormonat', { delta: formatDelta(val - history[idx - 1], 1, locale) }));
          }
          const abstand = val - threshold;
          lines.push(
            abstand >= 0
              ? t('approvalChart.tooltipUeberZiel', { delta: formatDelta(abstand, 1, locale), threshold })
              : t('approvalChart.tooltipUnterZiel', { delta: formatDelta(abstand, 1, locale), threshold }),
          );
          return lines.join('<br/>');
        },
      },
      series: [
        {
          type: 'line',
          // Endpunkt markiert: der aktuelle Wert ist der, auf den es ankommt.
          data: history.map((v, i) =>
            i === last ? { value: v, symbol: 'circle', symbolSize: 7 } : v,
          ),
          smooth: 0.3,
          symbol: 'none',
          showSymbol: true,
          lineStyle: { width: 2 },
          itemStyle: { borderColor: tokens.bg, borderWidth: 1.5 },
          connectNulls: true,
          // Fläche unterhalb der Wahlziel-Linie: hier verliert man die Wahl.
          markArea: {
            silent: true,
            itemStyle: { color: withAlpha(tokens.red, 0.08) },
            data: [[{ yAxis: yMin }, { yAxis: threshold }]],
          },
          markLine: {
            silent: true,
            symbol: 'none',
            data: [{ yAxis: threshold }],
            lineStyle: { color: tokens.text2, type: 'dashed', width: 1 },
            label: {
              show: true,
              position: 'insideStartTop',
              formatter: t('approvalChart.targetLineLabel', { percent: threshold }),
              color: tokens.text2,
              fontSize: 9,
              fontFamily: tokens.sans,
            },
          },
        },
      ],
    };
  }, [history, threshold, startMonth, t, tokens, locale]);

  const latestVal = history.length > 0 ? history[history.length - 1] : null;
  const prevVal = history.length >= 2 ? history[history.length - 2] : null;
  const deltaVormonat = latestVal !== null && prevVal !== null ? latestVal - prevVal : null;

  let trendSymbol = '→';
  let trendClass = styles.trendFlat;
  let trendWord = t('a11y.trendFlat');
  if (deltaVormonat !== null) {
    if (deltaVormonat >= 0.5) { trendSymbol = '▲'; trendClass = styles.trendUp; trendWord = t('a11y.trendUp'); }
    else if (deltaVormonat <= -0.5) { trendSymbol = '▼'; trendClass = styles.trendDown; trendWord = t('a11y.trendDown'); }
  }

  const abstandZiel = latestVal !== null ? latestVal - threshold : null;

  const chartAriaLabel = t('approvalChart.ariaLabel', {
    count: history.length,
    value: latestVal !== null ? latestVal.toFixed(1) : '—',
    threshold,
    trend: trendWord,
  });

  return (
    <div className={styles.container}>
      <h4 className={styles.chartTitle}>{t('approvalChart.title')}</h4>
      {latestVal !== null && (
        <div className={styles.currentValue}>
          <span className={styles.currentLabel}>{t('approvalChart.current')}</span>
          <span className={styles.currentNumber}>
            {latestVal.toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%
          </span>
          {deltaVormonat !== null && (
            <span className={`${styles.trendIndicator} ${trendClass}`}>
              <span aria-hidden="true">{trendSymbol}</span>{' '}
              {t('approvalChart.deltaVormonat', { delta: formatDelta(deltaVormonat, 1, locale) })}
            </span>
          )}
        </div>
      )}
      {abstandZiel !== null && (
        <p className={`${styles.zielAbstand} ${abstandZiel >= 0 ? styles.zielOk : styles.zielFehlt}`}>
          <span aria-hidden="true">{abstandZiel >= 0 ? '✓' : '✗'}</span>{' '}
          {Math.abs(abstandZiel) < 0.05
            ? t('approvalChart.aufZiel', { threshold })
            : abstandZiel > 0
              ? t('approvalChart.ueberZiel', { delta: formatDelta(abstandZiel, 1, locale), threshold })
              : t('approvalChart.unterZiel', {
                  delta: Math.abs(abstandZiel).toLocaleString(locale, { maximumFractionDigits: 1 }),
                  threshold,
                })}
        </p>
      )}
      {history.length < 2 ? (
        /* Im ersten Monat gibt es noch keinen Verlauf. Statt einer leeren Box ein
           Platzhalter in Chartform: Ziel-Linie und Startpunkt sind schon sichtbar. */
        <div className={styles.empty}>
          <div className={styles.emptyPlot} aria-hidden="true">
            <span className={styles.emptyZiel}>
              <span className={styles.emptyZielLabel}>{t('approvalChart.targetLineLabel', { percent: threshold })}</span>
            </span>
            {latestVal !== null && (
              <span className={`${styles.emptyPunkt} ${latestVal >= threshold ? styles.emptyPunktOben : styles.emptyPunktUnten}`} />
            )}
          </div>
          <span className={styles.emptyText}>{t('approvalChart.nochKeinVerlauf')}</span>
        </div>
      ) : (
        <div role="img" aria-label={chartAriaLabel} style={{ width: '100%' }}>
          <ReactEChartsCore
            echarts={echarts}
            option={option}
            theme={chartTheme}
            style={{ width: '100%', height: 120 }}
            opts={{ renderer: 'canvas' }}
            notMerge
          />
        </div>
      )}
    </div>
  );
}
