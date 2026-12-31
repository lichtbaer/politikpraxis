/**
 * SMA-335: Gegenfinanzierungspflicht — kein Gesetz mit negativem Haushaltssaldo
 * ohne aktive Finanzierungsentscheidung.
 *
 * Trigger: Gesetz kostet > 1 Mrd./Jahr oder > 3 Mrd. einmalig
 * Optionen: A) Ministerium kürzen, B) Schulden, C) Steuergesetz verknüpfen, D) Überschuss
 */

import type { GameState, Law, ContentBundle } from '../../types';
import { addLog } from '../../engine';
import { featureActive } from '../features';
import { applyMoodChange } from '../kabinett/characters';
import { adjustMedienKlimaGlobal } from '../medien/medienAkteure';
import { MILIEU_TO_ZUST, SCHULDENBREMSE_SPIELRAUM_BASIS } from '../../constants';

/** Milieu-Segmente wie in `state.zust`; `MILIEU_TO_ZUST` löst sie auf die einzelnen Milieus auf. */
type MilieuSegment = 'arbeit' | 'mitte' | 'prog';

/** Ressort-Kürzungen: Einsparung in Mrd. + Effekte */
export interface RessortKuerzung {
  kosten_einsparung: number;
  minister_mood: number;
  milieu_reaktionen: Partial<Record<MilieuSegment, number>>;
  verbands_reaktionen: Record<string, number>;
  medienklima_delta: number;
}

/** Ressorts die gekürzt werden können (nicht Finanzen) */
const RESSORT_KUERZUNGEN: Record<string, RessortKuerzung> = {
  bildung: {
    kosten_einsparung: 8,
    minister_mood: -2,
    milieu_reaktionen: { prog: -2, mitte: -1, arbeit: -1 },
    verbands_reaktionen: { bvd: -5 },
    medienklima_delta: -2,
  },
  gesundheit: {
    kosten_einsparung: 12,
    minister_mood: -2,
    milieu_reaktionen: { prog: -3, mitte: -2, arbeit: -2 },
    verbands_reaktionen: { pvd: -8 },
    medienklima_delta: -3,
  },
  arbeit: {
    kosten_einsparung: 10,
    minister_mood: -2,
    milieu_reaktionen: { arbeit: -4, mitte: -2, prog: -1 },
    verbands_reaktionen: { gbd: -10 },
    medienklima_delta: -2,
  },
  umwelt: {
    kosten_einsparung: 5,
    minister_mood: -2,
    milieu_reaktionen: { prog: -3, mitte: -1 },
    verbands_reaktionen: { uvb: -5 },
    medienklima_delta: -2,
  },
  wirtschaft: {
    kosten_einsparung: 6,
    minister_mood: -1,
    // alle Segmente −1, die Mitte zusätzlich −1 (früher `g` = Gesamtzustimmung, kein Milieu)
    milieu_reaktionen: { mitte: -2, arbeit: -1, prog: -1 },
    verbands_reaktionen: { bdi: -8 },
    medienklima_delta: -1,
  },
  digital: {
    kosten_einsparung: 4,
    minister_mood: -1,
    milieu_reaktionen: { prog: -1 },
    verbands_reaktionen: {},
    medienklima_delta: 0,
  },
};

/** SMA-336: Suboption für Ressort-Kürzung mit Minister- und Milieu-Infos */
export interface RessortKuerzungSuboption {
  ressort: string;
  kosten_einsparung: number;
  minister_mood: number;
  milieu_reaktionen: Record<string, number>;
  minister_name?: string;
}

export interface GegenfinanzierungsOption {
  key: 'ministerium_kuerzen' | 'schulden' | 'steuergesetz' | 'ueberschuss';
  label_de: string;
  verfuegbar: boolean;
  verfuegbar_grund?: string;
  suboptionen?: Array<
    | { ressort?: string; gesetzId?: string; kosten_einsparung?: number; einnahmeeffekt?: number }
    | RessortKuerzungSuboption
  >;
  effekte?: {
    schuldenbremse_belastung?: number;
    minister_mood?: Record<string, number>;
    saldo_delta?: number;
  };
  /** SMA-336: Schuldenbremse-Spielraum in Mrd. (für Schulden-Option) */
  schuldenbremse_spielraum?: number;
  /** SMA-336: Haushaltssaldo in Mrd. (für Überschuss-Option) */
  haushalt_saldo?: number;
  /** SMA-336: Lehmann (Finanzminister) im Kabinett — warnt bei Schulden */
  hat_lehmann?: boolean;
}

/**
 * Zu finanzierender Betrag in Mrd. — die eine Grundlage für Pflicht, Optionen und Anwendung.
 * Laufend netto (Kosten − Einnahmeeffekt; Steuersenkungen zählen als Kosten), sonst ein
 * Zehntel der Einmalkosten. 0 = keine Gegenfinanzierungspflicht.
 *
 * Kosten sind positiv, wie in `applyGesetzKosten` und `haushaltsWirkung` (Migration 077 hat
 * die negativ eingetragenen Gesetze umgestellt). Vorher las nur diese Funktion negative
 * Werte als Kosten: neue Programme zählten im Haushalt als Entlastung, die alten teuren
 * Gesetze verlangten nie eine Gegenfinanzierung.
 *
 * Vorher rechneten Pflicht (netto) und Optionen (brutto `|laufend| || |einmalig|/10`)
 * verschieden: Steuersenkungen und Gesetze mit kleinen laufenden, aber hohen einmaligen
 * Kosten lösten die Pflicht aus, bekamen aber keine Option — sie ließen sich ab Stufe 2
 * nicht einbringen.
 */
export function gegenfinanzierungsBedarf(gesetz: Law): number {
  const nettoLaufend = (gesetz.kosten_laufend ?? 0) - (gesetz.einnahmeeffekt ?? 0);
  if (nettoLaufend > 1.0) return nettoLaufend;
  const einmalig = gesetz.kosten_einmalig ?? 0;
  if (einmalig > 3.0) return einmalig / 10;
  return 0;
}

/** Prüft ob Gesetz Gegenfinanzierung braucht */
export function brauchtGegenfinanzierung(gesetz: Law): boolean {
  return gegenfinanzierungsBedarf(gesetz) > 0;
}

/** Berechnet verfügbare Gegenfinanzierungs-Optionen */
export function berechneOptionen(
  state: GameState,
  gesetz: Law,
  _content: ContentBundle,
  complexity: number,
): GegenfinanzierungsOption[] {
  if (!featureActive(complexity, 'gegenfinanzierung')) return [];

  const kosten = gegenfinanzierungsBedarf(gesetz);
  if (kosten <= 0) return [];

  const haushalt = state.haushalt;
  const schuldenbremseSpielraum =
    haushalt?.schuldenbremseSpielraum ?? SCHULDENBREMSE_SPIELRAUM_BASIS;
  const saldo = haushalt?.saldo ?? 0;
  const eingebrachteIds = (state.eingebrachteGesetze ?? []).map((e) => e.gesetzId);
  const beschlosseneIds = state.gesetze.filter((g) => g.status === 'beschlossen').map((g) => g.id);

  const optionen: GegenfinanzierungsOption[] = [];

  // Option A: Ministerium kürzen (SMA-336: mit Minister-Name, Mood-Malus, Milieu-Effekte)
  const kuerzungsOptionen = Object.entries(RESSORT_KUERZUNGEN)
    .filter(([, r]) => r.kosten_einsparung >= kosten * 0.8)
    .map(([ressort, r]) => {
      const minister = getMinisterByRessort(state, ressort);
      return {
        ressort,
        ...r,
        minister_name: minister ? state.chars.find((c) => c.id === minister.id)?.name : undefined,
      };
    });
  optionen.push({
    key: 'ministerium_kuerzen',
    label_de: 'Ministerium kürzen',
    verfuegbar: kuerzungsOptionen.length > 0,
    verfuegbar_grund: kuerzungsOptionen.length === 0 ? 'Kein Ressort mit ausreichender Einsparung' : undefined,
    suboptionen: kuerzungsOptionen,
  });

  // Option B: Schulden (SMA-336: Spielraum, Lehmann-Warnung)
  const schuldenVerfuegbar = schuldenbremseSpielraum >= kosten;
  const hatLehmann = hatFinanzminister(state);
  optionen.push({
    key: 'schulden',
    label_de: 'Schulden aufnehmen',
    verfuegbar: schuldenVerfuegbar,
    verfuegbar_grund: !schuldenVerfuegbar ? 'Schuldenbremse-Spielraum erschöpft' : undefined,
    effekte: {
      schuldenbremse_belastung: kosten,
      minister_mood: hatLehmann ? { lehmann: -1 } : {},
    },
    schuldenbremse_spielraum: schuldenbremseSpielraum,
    hat_lehmann: hatLehmann,
  });

  // Option C: Steuergesetz(e) verknüpfen — alle verfügbaren Steuergesetze anbieten,
  // Spieler kann mehrere auswählen (kombinierte einnahmeeffekt >= 80% der Kosten)
  const steuergesetze = state.gesetze.filter(
    (g) =>
      (g.einnahmeeffekt ?? 0) > 0 &&
      !eingebrachteIds.includes(g.id) &&
      !beschlosseneIds.includes(g.id) &&
      g.status === 'entwurf',
  );
  const gesamtEinnahmen = steuergesetze.reduce((sum, g) => sum + (g.einnahmeeffekt ?? 0), 0);
  optionen.push({
    key: 'steuergesetz',
    label_de: 'Steuergesetz(e) verknüpfen',
    verfuegbar: gesamtEinnahmen >= kosten * 0.8,
    verfuegbar_grund: steuergesetze.length === 0
      ? 'Kein passendes Steuergesetz verfügbar'
      : gesamtEinnahmen < kosten * 0.8
        ? `Verfügbare Einnahmen (${gesamtEinnahmen.toFixed(1)} Mrd.) decken nicht 80% der Kosten (${(kosten * 0.8).toFixed(1)} Mrd.)`
        : undefined,
    suboptionen: steuergesetze.map((g) => ({
      gesetzId: g.id,
      einnahmeeffekt: g.einnahmeeffekt ?? 0,
    })),
  });

  // Option D: Überschuss (SMA-336: aktueller Saldo anzeigen)
  optionen.push({
    key: 'ueberschuss',
    label_de: 'Aus Überschuss finanzieren',
    verfuegbar: saldo > 0,
    verfuegbar_grund: saldo <= 0 ? 'Kein Haushaltsüberschuss vorhanden' : undefined,
    effekte: { saldo_delta: -kosten },
    haushalt_saldo: saldo,
  });

  // SMA-336: Alle 4 Optionen zurückgeben (disabled-State in UI)
  return optionen;
}

function hatFinanzminister(state: GameState): boolean {
  return state.chars.some((c) => c.ressort === 'finanzen');
}

function getMinisterByRessort(state: GameState, ressort: string): { id: string } | null {
  const char = state.chars.find(
    (c) => c.ressort === ressort || c.ressort_partner === ressort,
  );
  return char ? { id: char.id } : null;
}

function getGesetzTitel(state: GameState, gesetzId: string): string {
  const g = state.gesetze.find((x) => x.id === gesetzId);
  return g?.titel ?? g?.kurz ?? gesetzId;
}

/** Wendet gewählte Gegenfinanzierung an und gibt neuen State zurück */
export function wendeGegenfinanzierungAn(
  state: GameState,
  gesetz: Law,
  option: GegenfinanzierungsOption,
  subOption?: string,
  complexity: number = 4,
  content?: ContentBundle,
): GameState {
  const kosten = gegenfinanzierungsBedarf(gesetz);

  switch (option.key) {
    case 'ministerium_kuerzen': {
      if (!subOption) return state;
      const ressort = RESSORT_KUERZUNGEN[subOption];
      if (!ressort) return state;

      let newState = state;

      // Minister-Mood senken
      const minister = getMinisterByRessort(state, subOption);
      if (minister) {
        newState = applyMoodChange(newState, { [minister.id]: ressort.minister_mood });
      }

      // Milieu-Reaktionen: Segment-Delta auf jedes Milieu des Segments, das es auf dieser Stufe gibt
      const milieuZustimmung = { ...(newState.milieuZustimmung ?? {}) };
      for (const [id, wert] of Object.entries(milieuZustimmung)) {
        const segment = MILIEU_TO_ZUST[id];
        const d = segment ? (ressort.milieu_reaktionen[segment] ?? 0) : 0;
        if (d !== 0) milieuZustimmung[id] = Math.max(0, Math.min(100, wert + d));
      }

      // Verbände
      const verbandsBeziehungen = { ...(newState.verbandsBeziehungen ?? {}) };
      for (const [v, d] of Object.entries(ressort.verbands_reaktionen)) {
        verbandsBeziehungen[v] = Math.max(0, Math.min(100, (verbandsBeziehungen[v] ?? 50) + d));
      }

      // Medienklima
      newState = adjustMedienKlimaGlobal(newState, ressort.medienklima_delta, complexity, content);

      // Laufende Ausgaben reduzieren (Einsparung)
      const haushalt = newState.haushalt;
      if (haushalt) {
        const neueLaufendeAusgaben = Math.max(0, haushalt.laufendeAusgaben - ressort.kosten_einsparung);
        const neuerSaldo = haushalt.einnahmen - haushalt.pflichtausgaben - neueLaufendeAusgaben;
        newState = {
          ...newState,
          haushalt: {
            ...haushalt,
            laufendeAusgaben: neueLaufendeAusgaben,
            saldo: neuerSaldo,
          },
        };
      }

      return addLog(
        {
          ...newState,
          milieuZustimmung,
          verbandsBeziehungen,
        },
        `Gegenfinanzierung: Ressort ${subOption} um ${ressort.kosten_einsparung} Mrd. gekürzt`,
        'info',
      );
    }

    case 'schulden': {
      const haushalt = state.haushalt;
      if (!haushalt) return state;

      const neuerSpielraum = Math.max(0, (haushalt.schuldenbremseSpielraum ?? SCHULDENBREMSE_SPIELRAUM_BASIS) - kosten);
      let newState: GameState = {
        ...state,
        haushalt: {
          ...haushalt,
          schuldenbremseSpielraum: neuerSpielraum,
        },
      };

      if (hatFinanzminister(state)) {
        const finanzminister = state.chars.find((c) => c.ressort === 'finanzen');
        if (finanzminister) {
          newState = applyMoodChange(newState, { [finanzminister.id]: -1 });
          newState = { ...newState, lehmannUltimatumBeschleunigt: true };
        }
      }

      return addLog(
        newState,
        `Gegenfinanzierung: Schulden aufgenommen (${kosten} Mrd.), Spielraum verbleibend: ${neuerSpielraum.toFixed(1)} Mrd.`,
        'warn',
      );
    }

    case 'steuergesetz': {
      if (!subOption) return state;
      // subOption kann komma-separierte IDs enthalten (Multi-Kopplung)
      const steuerIds = subOption.split(',').map((s) => s.trim()).filter(Boolean);
      if (steuerIds.length === 0) return state;
      const gekoppelteGesetze = { ...(state.gekoppelteGesetze ?? {}), [gesetz.id]: steuerIds };
      const titel = steuerIds.map((id) => getGesetzTitel(state, id)).join(', ');
      return addLog(
        { ...state, gekoppelteGesetze },
        `${gesetz.titel ?? gesetz.kurz} wartet auf Beschluss von ${titel}`,
        'info',
      );
    }

    case 'ueberschuss':
      // Nichts tun außer Log — Saldo-Verringerung passiert durch Gesetz-Kosten bei Beschluss
      return addLog(
        state,
        `Gegenfinanzierung: ${kosten} Mrd. aus Haushaltsüberschuss`,
        'info',
      );

    default:
      return state;
  }
}

/** Prüft ob Gesetz durch gekoppelte Steuergesetze freigegeben ist (alle müssen beschlossen sein) */
export function istGegenfinanzierungErfuellt(
  state: GameState,
  gesetzId: string,
): boolean {
  const gekoppelt = state.gekoppelteGesetze?.[gesetzId];
  if (!gekoppelt || gekoppelt.length === 0) return true; // Keine Kopplung = immer erfüllt
  return gekoppelt.every((steuergesetzId) => {
    const steuergesetz = state.gesetze.find((g) => g.id === steuergesetzId);
    return steuergesetz?.status === 'beschlossen';
  });
}
