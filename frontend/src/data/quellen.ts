/**
 * #564: Zentrale Liste der Quellen für Glossar und Realitätskarten. Jede Adresse steht nur hier.
 * Alle Quellen sind deutschsprachig (geprüft: 02.01.2027). Ändert sich eine Seite oder die
 * Rechtslage, müssen die Texte mitgeprüft werden, die auf sie verweisen (`data/glossar.ts`,
 * `data/nachbesprechung/modellgrenzen.ts`).
 */
export interface Quelle {
  name: string;
  url: string;
}

const gg = <const A extends string>(artikel: A) => ({
  name: `Art. ${artikel} GG`,
  url: `https://www.gesetze-im-internet.de/gg/art_${artikel}.html`,
});

export const QUELLEN = {
  gg28: gg('28'),
  gg42: gg('42'),
  gg51: gg('51'),
  gg63: gg('63'),
  gg67: gg('67'),
  gg68: gg('68'),
  gg70: gg('70'),
  gg76: gg('76'),
  gg77: gg('77'),
  gg79: gg('79'),
  gg82: gg('82'),
  gg94: gg('94'),
  gg109: gg('109'),
  gg110: gg('110'),
  gg115: gg('115'),
  gg143h: gg('143h'),
  arbeitslosigkeit: {
    name: 'bpb: Wie wird Arbeitslosigkeit gemessen?',
    url: 'https://www.bpb.de/themen/arbeit/arbeitsmarktpolitik/305621/wie-wird-arbeitslosigkeit-gemessen/',
  },
  bundeshaushalt: {
    name: 'bpb: Bundeshaushalt 2026',
    url: 'https://www.bpb.de/kurz-knapp/hintergrund-aktuell/573114/bundeshaushalt-2026-wie-der-haushalt-gesetz-wird/',
  },
  bundespraesident: {
    name: 'bpb: Das Amt des Bundespräsidenten und sein Prüfungsrecht',
    url: 'https://www.bpb.de/shop/zeitschriften/apuz/31307/das-amt-des-bundespraesidenten-und-sein-pruefungsrecht/',
  },
  bverfg: {
    name: 'bpb: Bundesverfassungsgericht',
    url: 'https://www.bpb.de/kurz-knapp/lexika/politiklexikon/17256/bundesverfassungsgericht-bverfg/',
  },
  defizit: {
    name: 'bpb: Defizit',
    url: 'https://www.bpb.de/kurz-knapp/lexika/lexikon-der-wirtschaft/19111/defizit/',
  },
  einkommen: {
    name: 'bpb: Einkommen und Einkommensverteilung',
    url: 'https://www.bpb.de/kurz-knapp/zahlen-und-fakten/sozialbericht-2024/553205/einkommen-und-einkommensverteilung/',
  },
  euGesetzgebung: {
    name: 'bpb: Gang der europäischen Gesetzgebung',
    url: 'https://www.bpb.de/themen/europaeische-union/dossier-europaeische-union/570676/gang-der-europaeischen-gesetzgebung/',
  },
  experimentierklauseln: {
    name: 'Bundestag: Experimentierklauseln (Wissenschaftliche Dienste, PDF)',
    url: 'https://www.bundestag.de/resource/blob/573014/a6bfa652bd1d6b81e8f431e7c358a753/WD-3-259-18-pdf-data.pdf',
  },
  framing: {
    name: 'bpb: Framing',
    url: 'https://www.bpb.de/themen/medien-journalismus/medienpolitik/500675/framing/',
  },
  gesetzgebung: {
    name: 'Bundestag: Der Weg der Gesetzgebung',
    url: 'https://www.bundestag.de/parlament/aufgaben/gesetzgebung_neu/gesetzgebung/weg-255468',
  },
  gini: {
    name: 'bpb: Verfügbare Haushaltseinkommen',
    url: 'https://www.bpb.de/themen/soziale-lage/verteilung-von-armut-reichtum/237400/verfuegbare-haushaltseinkommen/',
  },
  koalition: {
    name: 'bpb: Koalition',
    url: 'https://www.bpb.de/kurz-knapp/lexika/handwoerterbuch-politisches-system/202048/koalition/',
  },
  konjunktur: {
    name: 'bpb: Konjunktur',
    url: 'https://www.bpb.de/kurz-knapp/lexika/politiklexikon/17736/konjunktur/',
  },
  lobbyregister: {
    name: 'Bundestag: Lobbyregister',
    url: 'https://www.bundestag.de/services/glossar/lobbyregister-874086',
  },
  lobbyismus: {
    name: 'bpb: Lobby, Lobbyismus',
    url: 'https://www.bpb.de/kurz-knapp/lexika/das-junge-politik-lexikon/320738/lobby-lobbyismus/',
  },
  medien: {
    name: 'bpb: Warum Medien wichtig sind',
    url: 'https://www.bpb.de/shop/zeitschriften/izpb/massenmedien-309/7492/warum-medien-wichtig-sind-funktionen-in-der-demokratie/',
  },
  opposition: {
    name: 'bpb: Opposition',
    url: 'https://www.bpb.de/kurz-knapp/lexika/handwoerterbuch-politisches-system/202083/opposition/',
  },
  sperrklausel: {
    name: 'Bundeswahlleiterin: Sperrklausel',
    url: 'https://www.bundeswahlleiterin.de/service/glossar/s/sperrklausel.html',
  },
  umfragen: {
    name: 'bpb: Prognosen, Hochrechnungen, Umfragen',
    url: 'https://www.bpb.de/themen/politisches-system/wahlen-in-deutschland/335663/prognosen-hochrechnungen-umfragen/',
  },
  waehlerverhalten: {
    name: 'bpb: Theorien des Wahlverhaltens',
    url: 'https://www.bpb.de/themen/politisches-system/wahlen-in-deutschland/335665/theorien-des-wahlverhaltens-vier-erklaerungsansaetze/',
  },
  zufriedenheit: {
    name: 'bpb: Zufriedenheit',
    url: 'https://www.bpb.de/nachschlagen/datenreport-2021/sozialstruktur-und-soziale-lagen/330052/zufriedenheit',
  },
  zustimmung: {
    name: 'Bundesrat: Zustimmungs- und Einspruchsgesetze',
    url: 'https://www.bundesrat.de/DE/aufgaben/gesetzgebung/zust-einspr/zust-einspr-node.html',
  },
} as const satisfies Record<string, Quelle>;

export type QuelleId = keyof typeof QUELLEN;
