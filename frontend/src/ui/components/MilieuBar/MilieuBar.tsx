import { useMemo } from 'react';
import ReactEChartsCore from 'echarts-for-react/lib/core';
import type { EChartsOption } from 'echarts';
import { echarts } from '../../lib/echarts';
import { useChartTheme } from '../../hooks/useChartTheme';
import { withAlpha } from '../../lib/chartTokens';
import { resolveColor, type Ampel } from '../../lib/chartTheme';
import { AlertTriangle, Check, CircleAlert } from '../../icons';
import styles from './MilieuBar.module.css';

interface MilieuBarProps {
  name: string;
  value: number;
  color: string;
  /** Optional: recent approval values for sparkline */
  history?: number[];
  /** Wenn false: keine Prozentzahl im Kopf (z. B. Medien-Karten — Wert steht bereits im Kartenkopf) */
  showHeaderValue?: boolean;
  /** Monats-Delta unter dem Balken (▲/▼); nur gesetzt wenn sinnvoll, sonst weglassen */
  footerDelta?: number | null;
  /**
   * Schwellen als feine Marken auf der Spur (z. B. 35 / 55 bei Milieus). Macht sichtbar,
   * ab wann die Balkenfarbe wechselt — ohne dass man Orange von Rot unterscheiden muss.
   */
  markers?: number[];
  /** Ampelstufe: Symbol neben dem Wert, damit die Stufe nicht nur an der Farbe hängt. */
  ampel?: Ampel;
  /** Ausgeschriebene Bedeutung der Stufe für Screenreader und Tooltip. */
  ampelLabel?: string;
}

function AmpelIcon({ ampel }: { ampel: Ampel }) {
  if (ampel === 'gut') return <Check size={11} strokeWidth={2.5} />;
  if (ampel === 'mittel') return <AlertTriangle size={11} strokeWidth={2.25} />;
  return <CircleAlert size={11} strokeWidth={2.25} />;
}

function sparklineOption(history: number[], color: string): EChartsOption {
  return {
    animation: false,
    grid: { top: 1, right: 1, bottom: 1, left: 1 },
    xAxis: { type: 'category', show: false, boundaryGap: false },
    yAxis: { type: 'value', show: false, min: 0, max: 100 },
    series: [
      {
        type: 'line',
        data: history,
        smooth: 0.4,
        symbol: 'none',
        lineStyle: { color, width: 1.5 },
        areaStyle: {
          color: {
            type: 'linear',
            x: 0, y: 0, x2: 0, y2: 1,
            colorStops: [
              { offset: 0, color: withAlpha(color, 0.33) },
              { offset: 1, color: withAlpha(color, 0.03) },
            ],
          },
        },
      },
    ],
  };
}

export function MilieuBar({
  name,
  value,
  color,
  history,
  showHeaderValue = true,
  footerDelta,
  markers,
  ampel,
  ampelLabel,
}: MilieuBarProps) {
  const { theme: chartTheme, tokens } = useChartTheme();
  const clamped = Math.min(100, Math.max(0, value));
  const showSparkline = history && history.length > 2;
  const showFooter = typeof footerDelta === 'number';

  // Trend im Kopf: nur wenn dort die Prozentzahl steht und kein separates Fuß-Delta
  let trendSymbol = '→';
  let trendClass = styles.trendFlat;
  const showTrendInHeader =
    showHeaderValue && !showFooter && history && history.length >= 2;
  if (showTrendInHeader) {
    const lookback = Math.min(3, history!.length - 1);
    const diff = history![history!.length - 1] - history![history!.length - 1 - lookback];
    if (diff > 2) { trendSymbol = '↑'; trendClass = styles.trendUp; }
    else if (diff < -2) { trendSymbol = '↓'; trendClass = styles.trendDown; }
  }

  let footerSymbol = '→';
  let footerTrendClass = styles.trendFlat;
  if (showFooter) {
    if (footerDelta > 0) { footerSymbol = '▲'; footerTrendClass = styles.trendUp; }
    else if (footerDelta < 0) { footerSymbol = '▼'; footerTrendClass = styles.trendDown; }
  }

  const hasHeader =
    Boolean(name) || showHeaderValue || showTrendInHeader;

  const sparklineOpt = useMemo(
    // Aufrufer geben oft `var(--green)` o. ä.; Canvas-Verläufe brauchen echte Farbwerte.
    () => (showSparkline ? sparklineOption(history!, resolveColor(color, tokens)) : null),
    [showSparkline, history, color, tokens],
  );

  return (
    <div className={styles.root}>
      {hasHeader && (
        <div className={styles.header}>
          <span className={styles.name}>{name}</span>
          {showHeaderValue && (
            <span className={styles.value} title={ampelLabel}>
              {ampel && (
                <span className={`${styles.ampelIcon} ${styles[`ampel_${ampel}`]}`} aria-hidden="true">
                  <AmpelIcon ampel={ampel} />
                </span>
              )}
              {Math.round(clamped)}%
              {ampelLabel && <span className="visually-hidden"> — {ampelLabel}</span>}
            </span>
          )}
          {showTrendInHeader && (
            <span className={`${styles.trend} ${trendClass}`} aria-hidden="true">
              {trendSymbol}
            </span>
          )}
        </div>
      )}
      <div className={styles.barRow}>
        <div className={styles.track}>
          <div
            className={styles.fill}
            style={{ width: `${clamped}%`, backgroundColor: color }}
          />
          {markers?.map((m) => (
            <span key={m} className={styles.marker} style={{ left: `${m}%` }} aria-hidden="true" />
          ))}
        </div>
        {showSparkline && sparklineOpt && (
          <div aria-hidden="true">
            <ReactEChartsCore
              echarts={echarts}
              option={sparklineOpt}
              theme={chartTheme}
              style={{ width: 48, height: 18, flexShrink: 0 }}
              opts={{ renderer: 'canvas' }}
              notMerge={false}
            />
          </div>
        )}
      </div>
      {showFooter && (
        <div className={`${styles.footerDelta} ${footerTrendClass}`}>
          {footerSymbol}{' '}
          {footerDelta > 0 ? '+' : footerDelta < 0 ? '−' : ''}
          {Math.abs(footerDelta)}%
        </div>
      )}
    </div>
  );
}
