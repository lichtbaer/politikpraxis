/**
 * Gemeinsame Helfer für Diagramme und Kennzahl-Balken.
 *
 * Ergänzt `chartTokens.ts` (Theme-Brücke) um das, was mehrere Charts gleich lösen
 * müssen: CSS-Variablen für Canvas auflösen, Werteachsen sinnvoll zuschneiden und
 * Ampel-Zustände so benennen, dass sie nie nur über die Farbe lesbar sind.
 *
 * Hintergrund Farbsehschwäche: `--green` und `--red` liegen für Deuteranopie nur
 * ΔE ≈ 4 auseinander (OKLab ×100, Ziel ≥ 8), `--red` und `--warn` sind selbst bei
 * normalem Sehen kaum zu trennen (ΔE ≈ 5,5). Deshalb trägt jede Ampel hier zusätzlich
 * ein Symbol, eine Zahl oder eine Schwellenmarke.
 */
import type { ChartTokens } from './chartTokens';

/**
 * Löst `var(--name)` gegen die Theme-Token auf.
 *
 * Canvas (ECharts) versteht keine CSS-Variablen: ein Verlauf mit `var(--warn)` wirft
 * `addColorStop: could not be parsed as a color` und das Diagramm bleibt leer.
 * Andere Farbwerte werden unverändert durchgereicht.
 */
export function resolveColor(color: string, tokens: ChartTokens): string {
  const m = /^var\(--([a-z0-9-]+)\)$/i.exec(color.trim());
  if (!m) return color;
  const key = m[1] as keyof ChartTokens;
  return key in tokens ? tokens[key] : color;
}

/**
 * Zuschnitt einer Prozentachse auf den Datenbereich (plus Schwelle).
 *
 * Eine feste 0–100-Achse in einem 120 px hohen Chart macht aus 42 % vs. 44 % zwei
 * deckungsgleiche Linien — genau der Abstand, um den es am Wahltag geht. Die Achse
 * bleibt in 10er-Schritten und überspannt mindestens `minSpan` Punkte, damit kleine
 * Schwankungen nicht dramatisiert werden.
 */
export function percentAxisRange(
  values: number[],
  extra: number[] = [],
  { pad = 5, minSpan = 30, step = 10 }: { pad?: number; minSpan?: number; step?: number } = {},
): { min: number; max: number } {
  const all = [...values, ...extra].filter((v) => Number.isFinite(v));
  if (all.length === 0) return { min: 0, max: 100 };
  let min = Math.floor((Math.min(...all) - pad) / step) * step;
  let max = Math.ceil((Math.max(...all) + pad) / step) * step;
  while (max - min < minSpan) {
    if (min > 0) min -= step;
    if (max - min < minSpan && max < 100) max += step;
    if (min <= 0 && max >= 100) break;
  }
  return { min: Math.max(0, min), max: Math.min(100, max) };
}

/** Ampelstufe einer Kennzahl — Bedeutung, nicht Farbe. */
export type Ampel = 'gut' | 'mittel' | 'kritisch';

export function ampelToken(ampel: Ampel): 'green' | 'warn' | 'red' {
  if (ampel === 'gut') return 'green';
  if (ampel === 'mittel') return 'warn';
  return 'red';
}

/** Vorzeichenbehaftete Differenz mit typografischem Minus („+1,5“ / „−2“ / „±0“). */
export function formatDelta(value: number, digits = 1, locale = 'de-DE'): string {
  const rounded = Number(value.toFixed(digits));
  if (rounded === 0) return '±0';
  const abs = Math.abs(rounded).toLocaleString(locale, {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  });
  return `${rounded > 0 ? '+' : '−'}${abs}`;
}

/**
 * Medienklima-Zonen für alle Anzeigen (Seitenleiste, Medien-Sektion, Verlauf).
 * Gleiche Werte wie die Schwellenlinien und die Bildunterschrift des Verlaufs.
 * Vorher färbten Badge und Sektion bei 35 / 65 um — derselbe Wert 62 war dort
 * „neutral“ und im Verlauf darunter „positiv“.
 */
export const MK_SCHWELLE_KRITISCH = 40;
export const MK_SCHWELLE_POSITIV = 60;
