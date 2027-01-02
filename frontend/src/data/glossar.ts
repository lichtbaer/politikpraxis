/**
 * #564: Einträge des Glossars. Texte liegen in `game:glossar.entries.<key>` (`term`, `spiel`, `echt`),
 * Adressen in `data/quellen.ts`. Jede Aussage unter „In der Wirklichkeit“ muss durch die genannten
 * Quellen gedeckt sein. Einträge ohne Quelle sind reine Spielbegriffe und im Glossar so markiert.
 */
import {
  ELECTION_THRESHOLDS_BY_COMPLEXITY,
  MIN_KOALITION_FORTGANG,
  MISSTRAUENSVOTUM_EVENT_MONATE,
  ROUTE_EFFEKT_ANTEIL,
} from '../core/constants';
import { SPIELZIEL_ERFOLG_SCHWELLE, SPIELZIEL_WAHLBONUS_MAX } from '../core/spielziel';
import type { QuelleId } from './quellen';

export const GLOSSAR_KATEGORIEN = ['grundlagen', 'gesetzgebung', 'organe', 'koalition', 'haushalt', 'medien'] as const;
export type GlossarKategorie = (typeof GLOSSAR_KATEGORIEN)[number];

interface GlossarEintrag {
  key: string;
  kategorie: GlossarKategorie;
  quellen: readonly QuelleId[];
}

export const GLOSSAR = [
  { key: 'pk', kategorie: 'grundlagen', quellen: [] },
  { key: 'zustimmung', kategorie: 'grundlagen', quellen: ['umfragen'] },
  { key: 'wahlhuerde', kategorie: 'grundlagen', quellen: ['sperrklausel', 'gg63'] },
  { key: 'milieus', kategorie: 'grundlagen', quellen: ['waehlerverhalten'] },
  { key: 'kongruenz', kategorie: 'grundlagen', quellen: [] },
  { key: 'gesetzesinitiative', kategorie: 'gesetzgebung', quellen: ['gg76'] },
  { key: 'gesetzgebungsverfahren', kategorie: 'gesetzgebung', quellen: ['gesetzgebung', 'gg82'] },
  { key: 'ausschuss', kategorie: 'gesetzgebung', quellen: ['gesetzgebung'] },
  { key: 'einspruchsgesetz', kategorie: 'gesetzgebung', quellen: ['zustimmung', 'gg77'] },
  { key: 'vermittlungsausschuss', kategorie: 'gesetzgebung', quellen: ['gg77'] },
  { key: 'verfassungsaenderung', kategorie: 'gesetzgebung', quellen: ['gg79'] },
  { key: 'vorstufen', kategorie: 'gesetzgebung', quellen: ['experimentierklauseln'] },
  { key: 'ebenenwechsel', kategorie: 'gesetzgebung', quellen: ['gg70', 'gg28'] },
  { key: 'eu_gesetzgebung', kategorie: 'gesetzgebung', quellen: ['euGesetzgebung'] },
  { key: 'bundestag', kategorie: 'organe', quellen: ['gg42', 'gg63', 'gg77'] },
  { key: 'bundesrat', kategorie: 'organe', quellen: ['gg51', 'zustimmung'] },
  { key: 'bundespraesident', kategorie: 'organe', quellen: ['bundespraesident', 'gg82'] },
  { key: 'bundesverfassungsgericht', kategorie: 'organe', quellen: ['bverfg', 'gg94'] },
  { key: 'koalition', kategorie: 'koalition', quellen: ['koalition'] },
  { key: 'kvScore', kategorie: 'koalition', quellen: ['koalition'] },
  { key: 'opposition', kategorie: 'koalition', quellen: ['opposition'] },
  { key: 'misstrauensvotum', kategorie: 'koalition', quellen: ['gg67'] },
  { key: 'vertrauensfrage', kategorie: 'koalition', quellen: ['gg68'] },
  { key: 'haushaltssaldo', kategorie: 'haushalt', quellen: ['defizit'] },
  { key: 'spielraum', kategorie: 'haushalt', quellen: ['bundeshaushalt'] },
  { key: 'schuldenbremse', kategorie: 'haushalt', quellen: ['gg109', 'gg115'] },
  { key: 'gegenfinanzierung', kategorie: 'haushalt', quellen: ['gg110', 'bundeshaushalt'] },
  { key: 'sondervermoegen', kategorie: 'haushalt', quellen: ['gg143h', 'bundeshaushalt'] },
  { key: 'konjunktur', kategorie: 'haushalt', quellen: ['konjunktur', 'defizit'] },
  { key: 'arbeitslosigkeit', kategorie: 'haushalt', quellen: ['arbeitslosigkeit'] },
  { key: 'gini', kategorie: 'haushalt', quellen: ['gini', 'einkommen'] },
  { key: 'zufriedenheit', kategorie: 'haushalt', quellen: ['zufriedenheit'] },
  { key: 'medienklima', kategorie: 'medien', quellen: ['medien'] },
  { key: 'framing', kategorie: 'medien', quellen: ['framing'] },
  { key: 'lobbying', kategorie: 'medien', quellen: ['lobbyregister', 'lobbyismus'] },
] as const satisfies readonly GlossarEintrag[];

export type GlossarKey = (typeof GLOSSAR)[number]['key'];

const huerden = Object.values(ELECTION_THRESHOLDS_BY_COMPLEXITY);

/** Platzhalter für die Texte, damit genannte Zahlen nie von den Spielregeln abweichen */
export const glossarWerte = {
  wahl: SPIELZIEL_WAHLBONUS_MAX,
  schwelle: SPIELZIEL_ERFOLG_SCHWELLE,
  huerdeMin: Math.min(...huerden),
  huerdeMax: Math.max(...huerden),
  koalitionMin: MIN_KOALITION_FORTGANG,
  misstrauenMonate: MISSTRAUENSVOTUM_EVENT_MONATE,
  wirkungLand: Math.round(ROUTE_EFFEKT_ANTEIL.land * 100),
  wirkungKommune: Math.round(ROUTE_EFFEKT_ANTEIL.kommune * 100),
} as const;
