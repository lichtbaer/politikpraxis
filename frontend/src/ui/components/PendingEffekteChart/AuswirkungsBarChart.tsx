import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import ReactEChartsCore from 'echarts-for-react/lib/core';
import type { EChartsOption } from 'echarts';
import type { KPI } from '../../../core/types';
import { echarts } from '../../lib/echarts';
import { useChartTheme } from '../../hooks/useChartTheme';
import {
  type AuswirkungsChartDaten,
  isGoodEffectForSpieler,
} from '../../lib/pendingAuswirkungsChartDaten';
import styles from './AuswirkungsBarChart.module.css';

export interface AuswirkungsBarChartProps {
  effektTyp: keyof KPI;
  effektLabel: string;
  einheit: string;
  /** AL/GI: niedriger = besser — steht als Richtungshinweis unter dem Titel. */
  invertiert?: boolean;
  daten: AuswirkungsChartDaten;
  currentMonth: number;
  xLabels: string[];
}

function formatValue(v: number, einheit: string): string {
  const sign = v > 0 ? '+' : '';
  const u = einheit.trim();
  const num = Number.isInteger(v) ? `${v}` : v.toFixed(1);
  return u ? `${sign}${num}${u}` : `${sign}${num}`;
}

function yDomainForKpi(
  daten: AuswirkungsChartDaten,
  k: keyof KPI,
): { min: number; max: number } {
  const n = daten.monate.length;
  let minY = 0;
  let maxY = 0;
  for (let i = 0; i < n; i++) {
    let pos = 0;
    let neg = 0;
    for (const g of daten.gesetze) {
      const v = g.effekte[k][i];
      if (v > 0) pos += v;
      else if (v < 0) neg += v;
    }
    maxY = Math.max(maxY, pos);
    minY = Math.min(minY, neg);
    const t = daten.gesamteffekt[k][i];
    maxY = Math.max(maxY, t);
    minY = Math.min(minY, t);
  }
  const pad = Math.max(0.15 * (maxY - minY), 0.25);
  return { min: minY - pad, max: maxY + pad };
}

export function AuswirkungsBarChart({
  effektTyp,
  effektLabel,
  einheit,
  invertiert = false,
  daten,
  currentMonth,
  xLabels,
}: AuswirkungsBarChartProps) {
  const { t } = useTranslation('game');
  const { theme: chartTheme, tokens } = useChartTheme();

  const option: EChartsOption = useMemo(() => {
    const k = effektTyp;
    const { min: yMin, max: yMax } = yDomainForKpi(daten, k);

    const barSeries: EChartsOption['series'] = [];
    for (const g of daten.gesetze) {
      const posData = daten.monate.map((_, i) => {
        const v = g.effekte[k][i];
        return v > 0 ? v : 0;
      });
      const negData = daten.monate.map((_, i) => {
        const v = g.effekte[k][i];
        return v < 0 ? v : 0;
      });

      const hasPos = posData.some((v) => v !== 0);
      const hasNeg = negData.some((v) => v !== 0);

      if (hasPos) {
        barSeries.push({
          name: `__pos__${g.id}`,
          type: 'bar',
          stack: 'pos',
          // Reine Gesetzesfarbe (Identität); ob die Wirkung gut oder schlecht ist, steht
          // als ✓/✗ am Gesamteffekt und im Tooltip — nicht als Farbmischung.
          data: posData.map((val) => ({
            value: val,
            itemStyle: {
              color: g.farbe,
              borderColor: tokens.bg2,
              borderWidth: 1,
              borderRadius: [2, 2, 0, 0],
            },
          })),
          barMaxWidth: 14,
          z: 2,
        });
      }
      if (hasNeg) {
        barSeries.push({
          name: `__neg__${g.id}`,
          type: 'bar',
          stack: 'neg',
          data: negData.map((val) => ({
            value: val,
            itemStyle: {
              color: g.farbe,
              borderColor: tokens.bg2,
              borderWidth: 1,
              borderRadius: [0, 0, 2, 2],
            },
          })),
          barMaxWidth: 14,
          z: 2,
        });
      }
    }

    const lineData = daten.gesamteffekt[k];

    const allSeries: EChartsOption['series'] = [
      ...(barSeries ?? []),
      {
        name: '__total__',
        type: 'line',
        // Beschriftung vom Balken weg: über positiven, unter negativen Werten.
        data: lineData.map((v) => ({ value: v, label: { position: v < 0 ? 'bottom' : 'top' } })),
        smooth: false,
        symbol: 'circle',
        symbolSize: 5,
        showSymbol: true,
        itemStyle: { color: tokens.text, borderColor: tokens.bg2, borderWidth: 1 },
        lineStyle: { color: tokens.text, width: 2 },
        z: 10,
        // Direktbeschriftung des Gesamteffekts mit Bewertung (✓ hilft / ✗ schadet).
        label: {
          show: true,
          position: 'top',
          distance: 4,
          color: tokens.text,
          fontSize: 10,
          fontFamily: tokens.sans,
          textBorderColor: tokens.bg2,
          textBorderWidth: 2,
          formatter: (p: unknown) => {
            const v = (p as { value: number }).value;
            if (!v) return '';
            return `${formatValue(v, einheit)} ${isGoodEffectForSpieler(k, v) ? '✓' : '✗'}`;
          },
        },
        emphasis: {
          lineStyle: { width: 2.5 },
        },
        markLine:
          yMin < 0 && yMax > 0
            ? {
                silent: true,
                symbol: ['none', 'none'],
                lineStyle: { color: tokens.border2, width: 1 },
                data: [{ yAxis: 0 }],
              }
            : undefined,
      },
    ];

    return {
      animation: true,
      animationDuration: 400,
      grid: { top: 22, right: 4, bottom: 22, left: 4, containLabel: true },
      xAxis: {
        type: 'category',
        data: xLabels,
        axisLabel: { color: tokens.text2, fontSize: 9, fontFamily: tokens.sans },
        axisLine: { show: false },
        axisTick: { show: false },
      },
      yAxis: {
        type: 'value',
        min: yMin,
        max: yMax,
        axisLabel: {
          color: tokens.text2,
          fontSize: 9,
          fontFamily: tokens.sans,
          formatter: (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1)),
          // Achsenenden liegen auf gepolsterten Zwischenwerten (z. B. 5,8 / −0,8) —
          // nur die runden Teilstriche beschriften.
          showMinLabel: false,
          showMaxLabel: false,
        },
        splitLine: {
          lineStyle: { color: tokens.border, type: 'solid', width: 0.5 },
        },
      },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: tokens.bg2,
        borderColor: tokens.border2,
        borderWidth: 1,
        padding: [8, 10],
        textStyle: { color: tokens.text, fontSize: 10, fontFamily: tokens.sans },
        formatter: (params: unknown) => {
          const arr = params as Array<{ seriesName: string; dataIndex: number; value?: number }>;
          const first = arr.find((p) => p.dataIndex != null);
          if (!first) return '';
          const i = first.dataIndex;
          const month = daten.monate[i];
          const lines: string[] = [
            `<div style="font-weight:600;margin-bottom:4px">${t('pendingEffekte.tooltipMonth', {
              month,
              offset: month - currentMonth,
            })}</div>`,
          ];
          for (const g of daten.gesetze) {
            const v = g.effekte[k][i];
            if (v === 0) continue;
            lines.push(
              `<div style="margin-top:2px">` +
                `<span style="display:inline-block;width:8px;height:8px;background:${g.farbe};border-radius:2px;margin-right:6px;vertical-align:middle"></span>` +
                `<span style="vertical-align:middle">${g.titel_de}</span>` +
                `<span style="float:right;margin-left:10px;font-weight:700">${formatValue(v, einheit)} ` +
                `${isGoodEffectForSpieler(k, v) ? t('pendingEffekte.hilft') : t('pendingEffekte.schadet')}</span>` +
                `</div>`,
            );
          }
          const total = daten.gesamteffekt[k][i];
          lines.push(
            `<div style="margin-top:6px;padding-top:6px;border-top:1px solid ${tokens.border};color:${tokens.text}">` +
              `${t('pendingEffekte.tooltipGesamteffekt')}: <strong>${formatValue(total, einheit)}</strong>` +
              `</div>`,
          );
          return lines.join('');
        },
      },
      series: allSeries,
    };
  }, [daten, effektTyp, einheit, t, xLabels, currentMonth, tokens]);

  const chartAriaLabel = useMemo(() => {
    const total = daten.gesamteffekt[effektTyp].reduce((sum, v) => sum + v, 0);
    return t('pendingEffekte.chartAriaLabel', {
      label: effektLabel,
      count: daten.monate.length,
      total: formatValue(total, einheit),
    });
  }, [daten, effektTyp, effektLabel, einheit, t]);

  return (
    <div className={styles.wrap}>
      <div className={styles.chartTitle}>{effektLabel}</div>
      <div className={styles.richtung}>
        {invertiert ? t('pendingEffekte.richtungNiedrig') : t('pendingEffekte.richtungHoch')}
      </div>
      <div role="img" aria-label={chartAriaLabel} style={{ width: '100%' }}>
        <ReactEChartsCore
          echarts={echarts}
          option={option}
          theme={chartTheme}
          style={{ width: '100%', height: 168 }}
          opts={{ renderer: 'canvas' }}
          notMerge
        />
      </div>
    </div>
  );
}
