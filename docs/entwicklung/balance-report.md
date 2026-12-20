# Balance-Report

> Automatisch erzeugt via `npm run balance:report` (Issue #210).
> Reproduzierbar bei gleichem Seed; keine Test-Schwellen — Schwellen bleiben in den Tests.

| Parameter | Wert |
|-----------|------|
| Erzeugt am | 2026-12-19T22:59:42.229Z |
| Läufe pro Zelle (N) | 200 |
| Seed | 42 |
| Komplexitätsstufen | 1, 2, 3, 4 |
| Strategien | 28 |
| Content | DB-Snapshot content-snapshot.json (115 Gesetze, 52 Events) |
| Konstellationen | Stufe 2, 3, 4 |
| Spieler-Agenda | ag_gesetz_breit_regieren, ag_milieu_mitte, ag_gesetz_klimawende (je Stufe gekürzt auf die Onboarding-Anzahl) |

> Spalte **W/S/L/K**: Mediane der Urteils-Teilpunkte Wirksamkeit / Solidität / Legitimation / Kohärenz (je 0–25, `core/urteil.ts`; nur Läufe mit beschlossenen Gesetzen).

## Komplexität 1 (Wahlhürde 36%)

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| random | 8% | 93% | 40.0 | 33.0 | 45.0 | 5 | 79.3 | 70.0 | 58.0 | 70.0 | 23/25/17/13 | 0.0 | 12 | 10 | Agenda 185 | 0 | 0 | 0 |
| immer_einbringen | 100% | 100% | 46.0 | 41.0 | 49.0 | 11 | 100.0 | 82.0 | 100.0 | 76.0 | 24/25/18/16 | 0.0 | 12 | 16 | – | 0 | 0 | 0 |
| nur_sparen | 0% | 79% | 35.0 | 31.0 | 40.0 | 4 | 56.3 | 58.0 | 35.0 | 66.0 | 22/25/17/13 | 0.0 | 122 | 0 | Agenda 200 | 0 | 0 | 0 |
| nur_ausgaben | 100% | 100% | 49.0 | 46.0 | 50.0 | 12 | 100.0 | 84.0 | 100.0 | 76.0 | 24/25/18/17 | 0.0 | 14 | 16 | – | 0 | 0 | 0 |
| pk_horten | 0% | 60% | 33.0 | 28.0 | 37.0 | 0 | 10.0 | 2.0 | 15.0 | 13.0 | – | 0.0 | 143 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| ideologisch_sdp | 100% | 100% | 50.0 | 48.0 | 52.0 | 13 | 100.0 | 82.0 | 100.0 | 75.0 | 24/25/17/16 | 0.0 | 13 | 15 | – | 0 | 0 | 0 |
| ideologisch_cdp | 0% | 100% | 41.0 | 36.0 | 46.0 | 11 | 83.0 | 82.0 | 58.0 | 68.0 | 24/25/16/13 | 0.0 | 12 | 17 | Agenda 200 | 0 | 0 | 0 |
| musterschueler | 100% | 100% | 50.0 | 48.0 | 52.0 | 12 | 100.0 | 82.0 | 100.0 | 75.0 | 24/25/17/16 | 0.0 | 14 | 9 | – | 0 | 0 | 0 |
| sparkommissar | 0% | 83% | 36.0 | 31.0 | 40.0 | 4 | 57.5 | 58.0 | 35.0 | 66.0 | 22/25/17/13 | 0.0 | 122 | 0 | Agenda 200 | 0 | 0 | 0 |
| koalitionsbrecher | 0% | 99% | 41.0 | 37.0 | 46.0 | 11 | 83.0 | 82.0 | 58.0 | 68.0 | 24/25/16/13 | 0.0 | 13 | 17 | Agenda 200 | 0 | 0 | 0 |
| medienmogul | 0% | 19% | 29.0 | 25.0 | 34.0 | 0 | 4.0 | 2.0 | 15.0 | 13.0 | – | 0.0 | 8 | 25 | Kein Gesetz 200 | 0 | 0 | 0 |
| verbands_freund | 2% | 100% | 50.0 | 48.0 | 52.0 | 13 | 93.0 | 86.0 | 78.0 | 73.0 | 24/25/19/14 | 0.0 | 14 | 15 | Agenda 197 | 0 | 0 | 0 |
| speed_runner | 100% | 100% | 46.0 | 40.0 | 48.0 | 10 | 100.0 | 82.0 | 100.0 | 76.0 | 24/25/18/16 | 0.0 | 11 | 16 | – | 0 | 0 | 0 |
| bundesrat_profi | 100% | 100% | 50.0 | 48.0 | 52.0 | 13 | 100.0 | 82.0 | 100.0 | 75.0 | 24/25/17/16 | 0.0 | 14 | 14 | – | 0 | 0 | 0 |
| kabinettspfleger | 100% | 100% | 50.0 | 47.0 | 52.0 | 12 | 100.0 | 82.0 | 100.0 | 75.0 | 24/25/17/17 | 0.0 | 12 | 16 | – | 0 | 0 | 0 |
| medienstratege | 71% | 92% | 39.0 | 33.0 | 44.0 | 5 | 89.8 | 70.0 | 100.0 | 76.0 | 24/25/17/17 | 0.0 | 12 | 13 | Agenda 59 | 0 | 0 | 0 |
| kommunalpolitiker | 100% | 99% | 41.0 | 36.0 | 46.0 | 7 | 91.0 | 76.0 | 100.0 | 56.0 | 10/25/17/16 | 0.0 | 11 | 2 | – | 0 | 0 | 0 |
| wahlkaempfer | 100% | 100% | 50.0 | 47.0 | 52.0 | 12 | 100.0 | 82.0 | 100.0 | 75.0 | 24/25/17/16 | 0.0 | 14 | 15 | – | 0 | 0 | 0 |
| koalitionsmanager | 100% | 100% | 49.0 | 46.0 | 51.0 | 9 | 100.0 | 82.0 | 100.0 | 75.0 | 25/25/17/15 | 0.0 | 70 | 8 | – | 0 | 0 | 0 |
| allrounder | 97% | 99% | 42.0 | 37.0 | 47.0 | 7 | 99.0 | 76.0 | 100.0 | 79.0 | 25/25/17/19 | 0.0 | 11 | 17 | Agenda 6 | 0 | 0 | 0 |
| agenda_fokus | 100% | 100% | 50.0 | 47.0 | 52.0 | 13 | 100.0 | 82.0 | 100.0 | 75.0 | 24/25/17/16 | 0.0 | 13 | 11 | – | 0 | 0 | 0 |
| vermittlungsprofi | 100% | 100% | 50.0 | 48.0 | 52.0 | 13 | 100.0 | 82.0 | 100.0 | 75.0 | 24/25/17/16 | 0.0 | 13 | 15 | – | 0 | 0 | 0 |
| schuldenmacher | 100% | 100% | 50.0 | 48.0 | 52.0 | 13 | 100.0 | 86.0 | 100.0 | 73.0 | 24/25/18/14 | 0.0 | 14 | 15 | – | 0 | 0 | 0 |
| historiker | 100% | 100% | 47.0 | 43.0 | 49.0 | 12 | 100.0 | 78.0 | 100.0 | 79.0 | 24/25/17/19 | 0.0 | 12 | 16 | – | 0 | 0 | 0 |
| stapler | 100% | 100% | 50.0 | 48.0 | 52.0 | 12 | 100.0 | 82.0 | 100.0 | 75.0 | 24/25/17/16 | 0.0 | 17 | 6 | – | 0 | 0 | 0 |
| burst_spieler | 100% | 100% | 49.0 | 47.0 | 51.0 | 9 | 100.0 | 81.0 | 100.0 | 73.0 | 24/25/17/15 | 0.0 | 16 | 6 | – | 0 | 0 | 0 |
| ebenenwechsler | 100% | 100% | 50.0 | 48.0 | 52.0 | 12 | 100.0 | 82.0 | 100.0 | 75.0 | 24/25/17/16 | 0.0 | 13 | 10 | – | 0 | 0 | 0 |
| reformer | 96% | 100% | 42.0 | 37.0 | 47.0 | 7 | 99.0 | 76.0 | 100.0 | 79.0 | 25/25/17/19 | 0.0 | 11 | 17 | Agenda 8 | 0 | 0 | 0 |

## Komplexität 2 (Wahlhürde 42%)

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| random | 24% | 10% | 34.0 | 28.0 | 40.0 | 2 | 23.3 | 31.0 | 28.0 | 38.0 | 16/12/14/13 | -15.0 | 8 | 22 | Punkte 137 · Kein Gesetz 16 | 0 | 0 | 0 |
| immer_einbringen | 53% | 22% | 40.0 | 34.0 | 46.0 | 5 | 44.3 | 52.0 | 42.5 | 64.5 | 24/17/21/16 | -17.0 | 8 | 23 | Partner 79 · Punkte 14 · Rücktritt 2 | 0 | 0 | 0 |
| nur_sparen | 0% | 0% | 32.0 | 28.0 | 36.0 | 0 | 0.0 | 2.0 | 15.0 | 13.0 | – | -19.0 | 8 | 11 | Kein Gesetz 199 · Partner 1 | 0 | 0 | 0 |
| nur_ausgaben | 92% | 32% | 39.0 | 34.0 | 45.0 | 5 | 73.3 | 75.0 | 92.5 | 67.0 | 23/14/20/19 | -15.5 | 8 | 25 | Punkte 12 · Partner 3 · Rücktritt 2 | 0 | 0 | 0 |
| pk_horten | 0% | 1% | 34.0 | 31.0 | 37.0 | 0 | 4.5 | 2.0 | 28.0 | 13.0 | – | -14.0 | 57 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| ideologisch_sdp | 96% | 90% | 48.0 | 43.0 | 52.0 | 8 | 96.5 | 83.0 | 100.0 | 76.0 | 24/25/19/17 | 4.3 | 8 | 22 | Partner 5 · Rücktritt 4 | 0 | 0 | 0 |
| ideologisch_cdp | 0% | 1% | 30.0 | 26.0 | 34.0 | 0 | 0.0 | 2.0 | 15.0 | 13.0 | – | -16.0 | 8 | 24 | Kein Gesetz 158 · Partner 34 · Rücktritt 8 | 0 | 0 | 0 |
| musterschueler | 94% | 68% | 43.0 | 36.0 | 50.0 | 5 | 80.5 | 65.0 | 100.0 | 64.0 | 23/13/19/18 | -17.5 | 8 | 20 | Punkte 13 | 0 | 0 | 0 |
| sparkommissar | 0% | 1% | 31.0 | 27.0 | 35.0 | 0 | 0.0 | 2.0 | 15.0 | 13.0 | – | -20.0 | 7 | 12 | Kein Gesetz 199 · Rücktritt 1 | 0 | 0 | 0 |
| koalitionsbrecher | 0% | 0% | 30.0 | 25.0 | 34.0 | 0 | 0.0 | 2.0 | 15.0 | 13.0 | – | -15.0 | 7 | 25 | Kein Gesetz 173 · Partner 27 | 0 | 0 | 0 |
| medienmogul | 0% | 0% | 30.0 | 25.0 | 35.0 | 0 | 0.0 | 2.0 | 15.0 | 13.0 | – | -17.0 | 6 | 31 | Kein Gesetz 200 | 0 | 0 | 0 |
| verbands_freund | 82% | 76% | 46.0 | 42.0 | 50.0 | 6 | 79.8 | 80.0 | 72.0 | 73.0 | 25/20/21/16 | -8.5 | 7 | 22 | Partner 29 · Rücktritt 6 · Misstrauen 1 | 0 | 0 | 0 |
| speed_runner | 56% | 24% | 40.0 | 34.0 | 45.0 | 5 | 48.0 | 52.0 | 43.0 | 66.0 | 24/17/21/16 | -17.7 | 8 | 23 | Partner 65 · Punkte 21 · Rücktritt 1 | 0 | 0 | 0 |
| bundesrat_profi | 99% | 73% | 44.0 | 37.0 | 49.0 | 5 | 77.0 | 62.0 | 100.0 | 61.0 | 22/12/19/19 | -13.5 | 7 | 22 | Punkte 2 | 0 | 0 | 0 |
| kabinettspfleger | 100% | 93% | 47.0 | 42.0 | 52.0 | 7 | 97.0 | 83.0 | 100.0 | 77.0 | 25/25/19/17 | 3.8 | 8 | 24 | – | 0 | 0 | 0 |
| medienstratege | 48% | 27% | 38.0 | 31.0 | 44.0 | 3 | 38.8 | 41.0 | 43.0 | 53.0 | 19/15/18/14 | -15.9 | 8 | 22 | Punkte 104 | 0 | 0 | 0 |
| kommunalpolitiker | 1% | 4% | 33.0 | 28.0 | 38.0 | 1 | 4.5 | 14.0 | 21.5 | 14.0 | 3/10/10/8 | -14.8 | 7 | 20 | Punkte 106 · Kein Gesetz 93 | 0 | 0 | 0 |
| wahlkaempfer | 96% | 89% | 48.0 | 43.0 | 52.0 | 8 | 97.8 | 83.0 | 100.0 | 77.0 | 24/25/19/17 | 5.0 | 7 | 21 | Partner 4 · Rücktritt 4 | 0 | 0 | 0 |
| koalitionsmanager | 95% | 74% | 44.0 | 36.0 | 51.0 | 5 | 81.0 | 62.0 | 100.0 | 63.0 | 22/14/18/18 | -13.5 | 7 | 23 | Punkte 10 | 0 | 0 | 0 |
| allrounder | 87% | 39% | 40.0 | 36.0 | 44.0 | 3 | 52.0 | 41.0 | 72.0 | 52.0 | 19/11/17/18 | -16.4 | 7 | 24 | Punkte 27 | 0 | 0 | 0 |
| agenda_fokus | 100% | 93% | 48.0 | 43.0 | 52.0 | 8 | 99.0 | 83.0 | 100.0 | 76.5 | 25/25/19/17 | 3.0 | 6 | 22 | – | 0 | 0 | 0 |
| vermittlungsprofi | 98% | 93% | 49.0 | 44.0 | 53.0 | 8 | 100.0 | 84.0 | 100.0 | 77.0 | 24/25/19/17 | 7.0 | 8 | 22 | Partner 3 · Rücktritt 1 | 0 | 0 | 0 |
| schuldenmacher | 97% | 88% | 46.0 | 41.0 | 50.0 | 7 | 90.8 | 72.0 | 100.0 | 56.0 | 24/5/20/19 | -36.3 | 7 | 22 | Partner 5 · Rücktritt 1 · Punkte 1 | 0 | 0 | 0 |
| historiker | 98% | 55% | 41.0 | 35.0 | 47.0 | 7 | 87.0 | 74.0 | 100.0 | 82.0 | 25/19/19/25 | -11.4 | 7 | 24 | Partner 3 · Punkte 1 | 0 | 0 | 0 |
| stapler | 93% | 53% | 41.0 | 35.0 | 48.0 | 4 | 62.5 | 52.0 | 85.0 | 58.0 | 21/11/19/18 | -21.5 | 7 | 20 | Punkte 15 | 0 | 0 | 0 |
| burst_spieler | 66% | 25% | 37.0 | 32.0 | 43.0 | 3 | 46.3 | 41.0 | 72.0 | 49.0 | 17/11/15/18 | -15.5 | 8 | 23 | Punkte 69 | 0 | 0 | 0 |
| ebenenwechsler | 98% | 78% | 45.0 | 37.0 | 51.0 | 6 | 86.5 | 77.0 | 100.0 | 68.0 | 23/18/19/18 | -13.0 | 7 | 21 | Punkte 4 | 0 | 0 | 0 |
| reformer | 86% | 38% | 40.0 | 35.0 | 45.0 | 3 | 51.3 | 41.0 | 72.0 | 52.0 | 19/11/17/18 | -16.5 | 8 | 22 | Punkte 29 | 0 | 0 | 0 |

## Komplexität 3 (Wahlhürde 43%)

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| random | 24% | 20% | 38.0 | 33.0 | 43.0 | 2 | 22.0 | 29.5 | 31.0 | 34.5 | 16/11/13/13 | -15.0 | 5 | 30 | Punkte 125 · Kein Gesetz 28 | 1 | 0 | 0 |
| immer_einbringen | 28% | 19% | 45.0 | 40.0 | 50.0 | 5 | 0.0 | 0.0 | 0.0 | 0.0 | 22/20/21/16 | -12.7 | 8 | 20 | Partner 142 · Punkte 2 | 5 | 0 | 0 |
| nur_sparen | 0% | 3% | 36.0 | 32.0 | 39.0 | 0 | 0.0 | 2.0 | 15.0 | 13.0 | – | -21.0 | 6 | 16 | Kein Gesetz 197 · Partner 3 | 0 | 0 | 0 |
| nur_ausgaben | 30% | 17% | 46.0 | 41.0 | 49.0 | 5 | 0.0 | 0.0 | 0.0 | 0.0 | 24/13/19/21 | -14.8 | 10 | 18 | Partner 131 · Rücktritt 9 | 0 | 0 | 0 |
| pk_horten | 0% | 16% | 38.0 | 36.0 | 42.0 | 0 | 8.5 | 2.0 | 23.0 | 13.0 | – | -13.0 | 42 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| ideologisch_sdp | 66% | 64% | 53.0 | 49.0 | 56.0 | 9 | 96.5 | 78.0 | 100.0 | 70.0 | 24/22/18/16 | 9.0 | 9 | 23 | Rücktritt 40 · Partner 23 · Misstrauen 5 | 0 | 0 | 0 |
| ideologisch_cdp | 0% | 2% | 34.0 | 30.0 | 37.0 | 0 | 0.0 | 2.0 | 15.0 | 13.0 | – | -18.0 | 6 | 30 | Kein Gesetz 196 · Partner 4 | 2 | 0 | 0 |
| musterschueler | 99% | 74% | 45.0 | 39.0 | 50.0 | 5 | 81.0 | 67.0 | 100.0 | 64.0 | 23/14/20/18 | -15.5 | 7 | 25 | Punkte 2 · Partner 1 | 0 | 0 | 0 |
| sparkommissar | 0% | 3% | 35.5 | 32.0 | 40.0 | 0 | 0.0 | 2.0 | 15.0 | 13.0 | – | -20.0 | 6 | 16 | Kein Gesetz 196 · Partner 4 | 0 | 0 | 0 |
| koalitionsbrecher | 0% | 0% | 34.0 | 30.0 | 38.0 | 0 | 0.0 | 2.0 | 15.0 | 13.0 | – | -17.0 | 6 | 29 | Kein Gesetz 196 · Partner 4 | 1 | 0 | 0 |
| medienmogul | 0% | 3% | 34.0 | 29.0 | 37.0 | 0 | 0.0 | 2.0 | 15.0 | 13.0 | – | -15.0 | 4 | 41 | Kein Gesetz 200 | 0 | 0 | 0 |
| verbands_freund | 46% | 46% | 52.0 | 48.0 | 56.0 | 8 | 0.0 | 0.0 | 0.0 | 0.0 | 25/18/21/17 | -7.5 | 9 | 22 | Partner 76 · Rücktritt 29 · Misstrauen 3 | 0 | 0 | 0 |
| speed_runner | 25% | 19% | 45.0 | 41.0 | 50.0 | 5 | 0.0 | 0.0 | 0.0 | 0.0 | 22/20/20/16 | -12.7 | 8 | 22 | Partner 144 · Punkte 7 | 5 | 0 | 0 |
| bundesrat_profi | 97% | 71% | 44.0 | 39.0 | 50.0 | 5 | 78.0 | 64.0 | 91.0 | 62.0 | 22/14/19/18 | -11.5 | 7 | 24 | Punkte 7 | 0 | 0 | 0 |
| kabinettspfleger | 100% | 96% | 50.0 | 44.0 | 54.0 | 7 | 97.8 | 81.0 | 100.0 | 72.0 | 24/20/19/17 | 0.5 | 7 | 26 | – | 0 | 0 | 0 |
| medienstratege | 22% | 25% | 39.5 | 33.0 | 44.0 | 3 | 27.0 | 41.0 | 15.0 | 50.0 | 19/14/18/14 | -16.9 | 6 | 33 | Punkte 137 · Partner 20 | 0 | 0 | 0 |
| kommunalpolitiker | 2% | 17% | 38.0 | 32.0 | 42.0 | 0 | 5.8 | 2.0 | 15.0 | 13.0 | 3/10/10/8 | -15.0 | 6 | 21 | Kein Gesetz 118 · Punkte 79 | 0 | 0 | 0 |
| wahlkaempfer | 67% | 65% | 53.0 | 48.0 | 56.0 | 8 | 95.0 | 78.0 | 100.0 | 70.0 | 24/21/19/16 | 7.0 | 11 | 23 | Rücktritt 39 · Partner 26 · Misstrauen 1 | 0 | 0 | 0 |
| koalitionsmanager | 98% | 75% | 45.0 | 39.0 | 51.0 | 5 | 80.0 | 67.0 | 100.0 | 64.0 | 22/15/19/18 | -11.8 | 8 | 28 | Punkte 4 | 0 | 0 | 0 |
| allrounder | 16% | 11% | 37.0 | 31.0 | 40.0 | 2 | 31.8 | 33.0 | 40.0 | 40.5 | 16/12/14/13 | -11.5 | 7 | 40 | Punkte 167 · Kein Gesetz 1 | 0 | 0 | 0 |
| agenda_fokus | 100% | 96% | 52.0 | 45.0 | 56.0 | 8 | 99.0 | 81.0 | 100.0 | 71.0 | 24/21/19/17 | 3.8 | 8 | 25 | – | 0 | 0 | 0 |
| vermittlungsprofi | 99% | 61% | 42.0 | 37.0 | 47.0 | 5 | 74.5 | 67.0 | 91.0 | 62.0 | 25/11/19/18 | -19.5 | 4 | 43 | Punkte 2 | 0 | 0 | 0 |
| schuldenmacher | 91% | 65% | 43.0 | 38.0 | 48.0 | 5 | 61.5 | 62.0 | 66.0 | 56.0 | 25/6/21/17 | -33.0 | 5 | 43 | Punkte 19 | 0 | 0 | 0 |
| historiker | 93% | 28% | 39.0 | 35.0 | 46.0 | 5 | 69.0 | 71.0 | 66.0 | 83.0 | 25/20/19/25 | -9.7 | 4 | 43 | Partner 14 | 0 | 0 | 0 |
| stapler | 93% | 61% | 43.0 | 38.0 | 48.0 | 4 | 70.3 | 55.0 | 91.0 | 61.5 | 22/13/20/18 | -17.5 | 7 | 23 | Punkte 15 | 0 | 0 | 0 |
| burst_spieler | 48% | 29% | 39.0 | 34.0 | 44.0 | 2 | 38.8 | 33.0 | 56.5 | 40.0 | 16/13/13/13 | -12.5 | 7 | 30 | Punkte 105 | 0 | 0 | 0 |
| ebenenwechsler | 99% | 73% | 44.0 | 39.0 | 51.0 | 5 | 79.0 | 67.0 | 100.0 | 62.0 | 22/13/20/18 | -16.5 | 7 | 25 | Punkte 2 · Partner 1 | 0 | 0 | 0 |
| reformer | 11% | 16% | 37.0 | 31.0 | 40.0 | 2 | 21.5 | 31.0 | 23.0 | 35.0 | 16/11/12/10 | -13.0 | 7 | 40 | Punkte 176 · Kein Gesetz 3 | 0 | 0 | 0 |

## Komplexität 4 (Wahlhürde 44%)

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| random | 12% | 10% | 39.0 | 34.0 | 43.0 | 2 | 19.0 | 31.0 | 28.5 | 32.0 | 16/8/13/13 | -24.5 | 6 | 29 | Punkte 148 · Kein Gesetz 27 · Partner 1 | 1 | 0 | 0 |
| immer_einbringen | 46% | 19% | 46.0 | 41.0 | 50.0 | 5 | 26.5 | 41.0 | 18.5 | 47.0 | 22/15/21/16 | -19.7 | 10 | 24 | Partner 95 · Punkte 14 | 5 | 0 | 0 |
| nur_sparen | 0% | 2% | 36.0 | 32.0 | 40.0 | 0 | 0.0 | 2.0 | 15.0 | 13.0 | – | -32.5 | 7 | 15 | Kein Gesetz 199 · Partner 1 | 0 | 0 | 0 |
| nur_ausgaben | 50% | 17% | 46.0 | 41.0 | 49.0 | 5 | 31.8 | 45.0 | 43.0 | 43.5 | 24/9/19/21 | -23.8 | 9 | 22 | Partner 92 · Rücktritt 7 · Punkte 2 | 0 | 0 | 0 |
| pk_horten | 0% | 9% | 38.0 | 36.0 | 42.0 | 0 | 4.0 | 2.0 | 15.0 | 13.0 | – | -31.0 | 47 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| ideologisch_sdp | 69% | 66% | 54.0 | 50.0 | 57.0 | 8 | 84.5 | 78.0 | 86.0 | 62.0 | 24/18/19/16 | -4.3 | 10 | 22 | Rücktritt 47 · Partner 15 · Misstrauen 1 | 0 | 0 | 0 |
| ideologisch_cdp | 0% | 1% | 35.0 | 31.0 | 38.0 | 0 | 0.0 | 2.0 | 15.0 | 13.0 | – | -30.0 | 6 | 27 | Kein Gesetz 198 · Partner 2 | 1 | 0 | 0 |
| musterschueler | 98% | 64% | 46.0 | 41.0 | 52.0 | 5 | 71.0 | 67.0 | 86.0 | 58.0 | 22/9/20/18 | -27.0 | 8 | 24 | Punkte 3 · Partner 1 | 0 | 0 | 0 |
| sparkommissar | 0% | 1% | 36.0 | 33.0 | 40.0 | 0 | 0.0 | 2.0 | 15.0 | 13.0 | – | -34.5 | 7 | 15 | Kein Gesetz 199 · Partner 1 | 0 | 0 | 0 |
| koalitionsbrecher | 0% | 0% | 35.0 | 31.0 | 38.0 | 0 | 0.0 | 2.0 | 15.0 | 13.0 | – | -29.0 | 6 | 28 | Kein Gesetz 198 · Partner 2 | 1 | 0 | 0 |
| medienmogul | 0% | 0% | 35.0 | 30.0 | 37.0 | 0 | 0.0 | 2.0 | 15.0 | 13.0 | – | -25.5 | 4 | 41 | Kein Gesetz 200 | 0 | 0 | 0 |
| verbands_freund | 63% | 61% | 53.0 | 49.0 | 56.0 | 8 | 71.8 | 80.0 | 58.0 | 59.5 | 25/15/21/17 | -17.1 | 10 | 21 | Rücktritt 45 · Partner 30 | 0 | 0 | 0 |
| speed_runner | 33% | 15% | 46.0 | 41.0 | 50.0 | 5 | 0.0 | 0.0 | 0.0 | 0.0 | 22/14/20/16 | -19.9 | 9 | 22 | Partner 117 · Punkte 18 | 5 | 0 | 0 |
| bundesrat_profi | 93% | 64% | 46.0 | 40.0 | 52.0 | 4 | 68.5 | 55.0 | 78.0 | 57.0 | 21/11/19/18 | -23.5 | 8 | 24 | Punkte 14 | 0 | 0 | 0 |
| kabinettspfleger | 100% | 94% | 52.0 | 48.0 | 56.0 | 7 | 88.5 | 81.0 | 86.0 | 68.0 | 24/18/19/16 | -10.5 | 8 | 26 | Punkte 1 | 0 | 0 | 0 |
| medienstratege | 9% | 8% | 40.0 | 34.0 | 45.0 | 3 | 23.0 | 41.0 | 15.0 | 44.0 | 19/11/18/14 | -25.9 | 6 | 33 | Punkte 169 · Partner 14 | 0 | 0 | 0 |
| kommunalpolitiker | 1% | 10% | 38.0 | 34.0 | 43.0 | 0 | 2.5 | 2.0 | 15.0 | 13.0 | 3/8/10/8 | -26.0 | 7 | 21 | Kein Gesetz 117 · Punkte 82 | 0 | 0 | 0 |
| wahlkaempfer | 72% | 70% | 54.0 | 49.0 | 56.0 | 9 | 85.5 | 78.0 | 86.0 | 62.0 | 24/18/19/16 | -6.5 | 9 | 23 | Rücktritt 43 · Partner 10 · Misstrauen 2 | 0 | 0 | 0 |
| koalitionsmanager | 97% | 65% | 47.0 | 41.0 | 53.0 | 5 | 72.5 | 67.0 | 86.0 | 60.0 | 22/11/19/18 | -24.5 | 7 | 26 | Punkte 7 | 0 | 0 | 0 |
| allrounder | 1% | 1% | 38.0 | 33.0 | 41.0 | 2 | 23.5 | 33.0 | 36.0 | 37.0 | 16/9/14/13 | -22.5 | 7 | 40 | Punkte 196 · Kein Gesetz 2 | 0 | 0 | 0 |
| agenda_fokus | 100% | 86% | 51.0 | 44.0 | 55.0 | 7 | 88.0 | 78.0 | 100.0 | 61.5 | 24/12/19/17 | -20.5 | 8 | 26 | Punkte 1 | 0 | 0 | 0 |
| vermittlungsprofi | 99% | 29% | 44.0 | 39.0 | 48.0 | 5 | 65.8 | 67.0 | 86.0 | 59.0 | 25/9/19/18 | -27.5 | 4 | 43 | Punkte 3 | 0 | 0 | 0 |
| schuldenmacher | 89% | 30% | 44.5 | 40.0 | 49.0 | 5 | 54.5 | 62.0 | 58.0 | 54.0 | 25/4/21/17 | -46.0 | 5 | 43 | Punkte 23 | 0 | 0 | 0 |
| historiker | 91% | 6% | 41.0 | 36.0 | 48.0 | 5 | 61.5 | 71.0 | 58.0 | 78.0 | 25/16/19/25 | -16.7 | 4 | 43 | Partner 19 | 0 | 0 | 0 |
| stapler | 92% | 46% | 43.0 | 40.0 | 48.0 | 4 | 61.5 | 55.0 | 78.0 | 56.0 | 22/10/20/18 | -28.5 | 8 | 22 | Punkte 16 | 0 | 0 | 0 |
| burst_spieler | 42% | 15% | 41.0 | 36.0 | 45.0 | 2 | 35.8 | 33.0 | 53.5 | 38.0 | 16/9/13/13 | -23.5 | 6 | 29 | Punkte 116 | 0 | 0 | 0 |
| ebenenwechsler | 96% | 55% | 45.0 | 40.0 | 51.0 | 5 | 69.3 | 67.0 | 86.0 | 58.0 | 22/9/20/18 | -25.5 | 8 | 24 | Punkte 8 · Rücktritt 1 | 0 | 0 | 0 |
| reformer | 1% | 0% | 38.0 | 33.0 | 41.0 | 2 | 19.0 | 31.0 | 36.0 | 31.5 | 16/8/12/10 | -25.0 | 7 | 40 | Punkte 198 · Kein Gesetz 1 | 0 | 0 | 0 |

## Ausweichrouten nach Bundesrats-Blockade

> Summen über alle 200 Läufe je Zelle: Route gestartet / am Ende über die Route beschlossen; VA = von der Regierung angerufene Vermittlungsausschüsse.

| Stufe | Strategie | Routen |
|---|---|---|
| 2 | vermittlungsprofi | Städte 0/0 · Länder 0/0 · EU 0/0 · VA 45 |
| 2 | ebenenwechsler | Städte 58/58 · Länder 6/4 · EU 0/0 · VA 13 |
| 3 | ebenenwechsler | Städte 29/29 · Länder 0/0 · EU 0/0 · VA 0 |
| 4 | ebenenwechsler | Städte 36/36 · Länder 0/0 · EU 0/0 · VA 0 |

## Konstellationen, Komplexität 2 (Wahlhürde 42%)

> #466: Jede im Onboarding wählbare Konstellation (Partei-Startpunkt als Ausrichtung, 200 Läufe je Zelle). Strategien wählen Gesetze nach dem Koalitionsvertrags-Profil; fehlen einer Partei Wunschziele der Agenda, füllt die Sim mit wählbaren Zielen auf. Zelle: Gewinnrate (medianer Gesamtscore).

| Konstellation | musterschueler | agenda_fokus | koalitionsmanager | ebenenwechsler | pk_horten | random | häufigster Verlustgrund |
|---|---|---|---|---|---|---|---|
| SDP + LP | 86% (75) | 100% (92) | 81% (73) | 89% (81) | 0% (0) | 14% (14) | Punkte 84 · Partner 2 · Rücktritt 2 |
| CDP + LDP | 97% (71) | 100% (63) | 98% (72) | 99% (71) | 0% (13) | 14% (16) | Punkte 12 |
| LDP + CDP | 97% (83) | 100% (69) | 100% (81) | 96% (84) | 0% (15) | 7% (12) | Punkte 17 · Rücktritt 1 |
| LP + SDP | 92% (80) | 100% (90) | 84% (74) | 97% (81) | 0% (0) | 12% (13) | Punkte 56 · Rücktritt 1 |
| GP + SDP | 95% (85) | 100% (93) | 90% (74) | 95% (81) | 0% (5) | 24% (23) | Punkte 42 |

> Verlustgrund: Summe über die aktiven Strategien (ohne pk_horten und random).

<details><summary>Alle Kennzahlen je Konstellation</summary>

### SDP + LP

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| musterschueler | 86% | 56% | 42.0 | 35.0 | 48.0 | 5 | 75.3 | 69.0 | 89.0 | 70.0 | 22/13/23/21 | -21.5 | 7 | 21 | Punkte 26 · Partner 1 · Rücktritt 1 | 0 | 0 | 0 |
| agenda_fokus | 100% | 91% | 47.0 | 41.0 | 50.0 | 7 | 91.5 | 76.0 | 100.0 | 71.0 | 25/12/22/21 | -21.5 | 7 | 23 | – | 0 | 0 | 0 |
| koalitionsmanager | 81% | 56% | 42.0 | 35.0 | 47.0 | 4 | 72.5 | 57.0 | 78.0 | 68.0 | 22/13/22/21 | -22.5 | 7 | 24 | Punkte 38 | 0 | 0 | 0 |
| ebenenwechsler | 89% | 63% | 43.0 | 35.0 | 48.0 | 5 | 81.3 | 71.0 | 100.0 | 68.0 | 22/13/23/21 | -21.5 | 7 | 22 | Punkte 20 · Partner 1 · Rücktritt 1 | 0 | 0 | 0 |
| pk_horten | 0% | 0% | 31.0 | 28.0 | 34.0 | 0 | 0.0 | 2.0 | 15.0 | 13.0 | – | -26.0 | 41 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| random | 14% | 7% | 33.0 | 28.0 | 38.0 | 2 | 13.5 | 31.0 | 15.0 | 34.5 | 16/9/14/12 | -22.5 | 7 | 21 | Punkte 152 · Kein Gesetz 19 · Partner 1 | 0 | 0 | 0 |

### CDP + LDP

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| musterschueler | 97% | 24% | 35.5 | 30.0 | 41.0 | 5 | 71.0 | 75.0 | 78.0 | 83.0 | 25/25/19/21 | 1.5 | 8 | 21 | Punkte 6 | 0 | 0 | 0 |
| agenda_fokus | 100% | 6% | 34.0 | 29.0 | 38.0 | 5 | 63.0 | 75.0 | 58.0 | 84.0 | 25/25/19/21 | 1.0 | 8 | 25 | – | 0 | 0 | 0 |
| koalitionsmanager | 98% | 25% | 35.0 | 30.0 | 41.0 | 5 | 71.8 | 75.0 | 78.0 | 83.0 | 25/25/19/21 | 3.5 | 8 | 25 | Punkte 4 | 0 | 0 | 0 |
| ebenenwechsler | 99% | 21% | 35.0 | 30.0 | 40.0 | 5 | 71.3 | 75.0 | 78.0 | 83.0 | 24/25/19/21 | 3.0 | 8 | 21 | Punkte 2 | 0 | 0 | 0 |
| pk_horten | 0% | 3% | 34.0 | 30.0 | 37.0 | 0 | 13.0 | 2.0 | 58.0 | 13.0 | – | -14.0 | 55 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| random | 14% | 6% | 33.0 | 28.0 | 38.0 | 1 | 16.0 | 16.0 | 35.0 | 29.0 | 16/9/12/13 | -17.8 | 8 | 23 | Punkte 131 · Kein Gesetz 42 | 0 | 0 | 0 |

### LDP + CDP

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| musterschueler | 97% | 32% | 38.0 | 33.0 | 43.0 | 6 | 82.5 | 78.0 | 100.0 | 83.0 | 24/21/21/23 | -6.0 | 7 | 21 | Punkte 7 | 0 | 0 | 0 |
| agenda_fokus | 100% | 14% | 36.0 | 31.0 | 42.0 | 5 | 69.0 | 73.0 | 78.0 | 80.0 | 25/18/21/24 | -15.0 | 8 | 23 | Rücktritt 1 | 0 | 0 | 0 |
| koalitionsmanager | 100% | 20% | 37.0 | 32.0 | 42.0 | 6 | 80.5 | 78.0 | 100.0 | 82.0 | 25/21/20/23 | -8.0 | 8 | 25 | Punkte 1 | 0 | 0 | 0 |
| ebenenwechsler | 96% | 37% | 39.0 | 33.0 | 44.0 | 6 | 84.3 | 78.0 | 100.0 | 83.0 | 24/21/20/23 | -6.0 | 7 | 21 | Punkte 9 | 1 | 0 | 0 |
| pk_horten | 0% | 1% | 34.0 | 31.0 | 37.0 | 0 | 14.5 | 2.0 | 58.0 | 13.0 | – | -14.0 | 58 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| random | 7% | 4% | 32.0 | 27.0 | 37.0 | 1 | 12.0 | 15.0 | 15.0 | 26.5 | 13/9/11/13 | -17.2 | 7 | 22 | Punkte 137 · Kein Gesetz 50 | 0 | 0 | 0 |

### LP + SDP

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| musterschueler | 92% | 64% | 42.0 | 36.0 | 49.0 | 5 | 79.5 | 67.0 | 100.0 | 70.0 | 22/14/22/22 | -19.5 | 8 | 21 | Punkte 15 · Rücktritt 1 | 0 | 0 | 0 |
| agenda_fokus | 100% | 87% | 46.0 | 39.0 | 51.0 | 7 | 90.0 | 73.0 | 100.0 | 74.0 | 25/14/22/22 | -19.5 | 8 | 22 | Punkte 1 | 0 | 0 | 0 |
| koalitionsmanager | 84% | 46% | 40.0 | 33.0 | 47.0 | 5 | 73.8 | 60.0 | 85.0 | 67.0 | 21/13/21/21 | -21.0 | 7 | 24 | Punkte 33 | 0 | 0 | 0 |
| ebenenwechsler | 97% | 60% | 42.0 | 35.0 | 48.0 | 5 | 81.3 | 70.0 | 100.0 | 68.0 | 22/13/22/22 | -20.5 | 7 | 22 | Punkte 7 | 0 | 0 | 0 |
| pk_horten | 0% | 1% | 31.0 | 28.0 | 34.0 | 0 | 0.0 | 2.0 | 15.0 | 13.0 | – | -26.0 | 40 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| random | 12% | 3% | 32.0 | 27.0 | 37.0 | 2 | 12.8 | 28.0 | 15.0 | 31.5 | 16/10/13/12 | -22.6 | 7 | 22 | Punkte 134 · Kein Gesetz 39 · Partner 3 | 0 | 0 | 0 |

### GP + SDP

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| musterschueler | 95% | 59% | 40.0 | 34.0 | 45.0 | 5 | 85.3 | 79.0 | 100.0 | 73.0 | 24/17/21/20 | -16.2 | 7 | 21 | Punkte 11 | 0 | 0 | 0 |
| agenda_fokus | 100% | 70% | 43.0 | 36.0 | 48.0 | 6 | 92.8 | 87.0 | 100.0 | 74.0 | 25/17/21/20 | -14.7 | 7 | 23 | Punkte 1 | 0 | 0 | 0 |
| koalitionsmanager | 90% | 46% | 40.0 | 33.0 | 44.0 | 5 | 74.3 | 77.0 | 85.0 | 71.5 | 22/17/20/19 | -13.5 | 8 | 24 | Punkte 20 | 0 | 0 | 0 |
| ebenenwechsler | 95% | 47% | 39.0 | 33.0 | 45.0 | 5 | 80.8 | 79.0 | 100.0 | 73.0 | 24/16/21/20 | -16.7 | 7 | 21 | Punkte 10 | 0 | 0 | 0 |
| pk_horten | 0% | 1% | 33.0 | 30.0 | 37.0 | 0 | 4.5 | 2.0 | 28.0 | 13.0 | – | -14.0 | 57 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| random | 24% | 9% | 34.0 | 29.0 | 40.0 | 2 | 22.8 | 31.0 | 28.0 | 38.0 | 16/12/14/12 | -13.5 | 8 | 22 | Punkte 129 · Kein Gesetz 22 · Partner 1 | 0 | 0 | 0 |

</details>

## Konstellationen, Komplexität 3 (Wahlhürde 43%)

> #466: Jede im Onboarding wählbare Konstellation (Partei-Startpunkt als Ausrichtung, 200 Läufe je Zelle). Strategien wählen Gesetze nach dem Koalitionsvertrags-Profil; fehlen einer Partei Wunschziele der Agenda, füllt die Sim mit wählbaren Zielen auf. Zelle: Gewinnrate (medianer Gesamtscore).

| Konstellation | musterschueler | agenda_fokus | koalitionsmanager | ebenenwechsler | pk_horten | random | häufigster Verlustgrund |
|---|---|---|---|---|---|---|---|
| SDP + LP | 47% (35) | 100% (93) | 78% (69) | 55% (51) | 0% (8) | 14% (19) | Partner 201 · Punkte 41 · Rücktritt 1 |
| SDP + GP | 92% (72) | 100% (100) | 94% (76) | 97% (72) | 0% (6) | 19% (23) | Punkte 33 · Partner 4 |
| CDP + LDP | 69% (55) | 100% (92) | 89% (76) | 75% (59) | 0% (13) | 7% (13) | Partner 110 · Punkte 25 · Rücktritt 2 |
| CDP + SDP | 21% (0) | 76% (54) | 25% (0) | 27% (0) | 0% (9) | 10% (12) | Partner 467 · Punkte 37 |
| LDP + CDP | 65% (52) | 93% (76) | 79% (62) | 63% (48) | 0% (14) | 2% (8) | Punkte 169 · Partner 30 · Rücktritt 3 |
| LDP + SDP | 32% (0) | 92% (66) | 79% (56) | 37% (0) | 0% (9) | 3% (7) | Partner 307 · Punkte 13 |
| LP + SDP | 52% (42) | 100% (77) | 77% (61) | 64% (57) | 0% (1) | 4% (11) | Partner 193 · Punkte 22 |
| LP + GP | 98% (82) | 100% (91) | 100% (85) | 97% (81) | 0% (6) | 8% (10) | Partner 9 · Punkte 2 |
| GP + SDP | 79% (66) | 97% (82) | 94% (71) | 83% (63) | 0% (6) | 16% (20) | Punkte 70 · Partner 24 · Rücktritt 2 |
| GP + LP | 41% (0) | 100% (98) | 43% (0) | 38% (0) | 0% (8) | 8% (12) | Partner 355 · Punkte 3 · Rücktritt 1 |

> Verlustgrund: Summe über die aktiven Strategien (ohne pk_horten und random).

<details><summary>Alle Kennzahlen je Konstellation</summary>

### SDP + LP

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| musterschueler | 47% | 38% | 46.0 | 40.0 | 51.0 | 5 | 34.8 | 45.0 | 21.5 | 54.0 | 22/14/22/21 | -19.5 | 9 | 23 | Partner 94 · Punkte 13 | 0 | 0 | 0 |
| agenda_fokus | 100% | 97% | 50.0 | 44.0 | 55.0 | 6 | 93.0 | 75.0 | 85.0 | 75.0 | 24/16/21/21 | -13.6 | 9 | 25 | – | 0 | 0 | 0 |
| koalitionsmanager | 78% | 68% | 46.0 | 41.0 | 53.0 | 5 | 69.0 | 57.0 | 57.0 | 69.0 | 22/15/22/21 | -15.5 | 8 | 27 | Partner 31 · Punkte 14 | 0 | 0 | 0 |
| ebenenwechsler | 55% | 45% | 46.0 | 40.0 | 51.0 | 5 | 51.0 | 45.0 | 43.0 | 58.0 | 21/14/22/21 | -19.5 | 9 | 23 | Partner 76 · Punkte 14 · Rücktritt 1 | 0 | 0 | 0 |
| pk_horten | 0% | 14% | 38.0 | 35.0 | 42.0 | 0 | 7.5 | 2.0 | 28.0 | 13.0 | – | -15.0 | 32 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| random | 14% | 14% | 37.0 | 32.0 | 43.0 | 2 | 18.8 | 27.0 | 28.0 | 31.0 | 16/10/13/13 | -16.5 | 6 | 30 | Punkte 143 · Kein Gesetz 27 · Partner 2 | 1 | 0 | 0 |

### SDP + GP

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| musterschueler | 92% | 66% | 44.0 | 39.0 | 50.0 | 5 | 72.0 | 77.0 | 66.0 | 69.0 | 23/16/21/19 | -16.0 | 7 | 25 | Punkte 16 · Partner 1 | 0 | 0 | 0 |
| agenda_fokus | 100% | 99% | 49.0 | 44.0 | 53.0 | 8 | 100.0 | 87.5 | 100.0 | 76.0 | 24/18/20/20 | -10.7 | 8 | 25 | Partner 1 | 0 | 0 | 0 |
| koalitionsmanager | 94% | 80% | 46.0 | 40.0 | 53.0 | 5 | 75.5 | 77.0 | 66.0 | 71.0 | 23/18/21/19 | -11.2 | 8 | 26 | Punkte 12 | 0 | 0 | 0 |
| ebenenwechsler | 97% | 69% | 44.0 | 40.0 | 50.0 | 5 | 71.5 | 77.0 | 66.0 | 70.0 | 22/17/21/19 | -15.2 | 7 | 25 | Punkte 5 · Partner 2 | 0 | 0 | 0 |
| pk_horten | 0% | 14% | 38.0 | 34.0 | 41.0 | 0 | 5.5 | 2.0 | 15.0 | 13.0 | – | -14.0 | 38 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| random | 19% | 14% | 37.0 | 33.0 | 42.0 | 2 | 22.5 | 31.0 | 23.0 | 35.0 | 16/11/13/13 | -15.0 | 6 | 29 | Punkte 138 · Kein Gesetz 24 | 1 | 0 | 0 |

### CDP + LDP

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| musterschueler | 69% | 19% | 40.0 | 34.0 | 46.0 | 5 | 55.3 | 75.0 | 43.0 | 79.0 | 24/25/19/21 | 3.0 | 7 | 25 | Partner 47 · Punkte 15 · Rücktritt 1 | 0 | 0 | 0 |
| agenda_fokus | 100% | 75% | 42.0 | 36.0 | 47.0 | 6 | 91.5 | 83.0 | 85.0 | 85.0 | 25/25/19/21 | 13.5 | 7 | 27 | – | 8 | 0 | 0 |
| koalitionsmanager | 89% | 49% | 40.0 | 35.0 | 45.0 | 6 | 75.5 | 80.0 | 70.0 | 83.0 | 25/24/19/21 | 5.0 | 7 | 27 | Partner 23 | 0 | 0 | 0 |
| ebenenwechsler | 75% | 25% | 40.0 | 34.0 | 45.0 | 5 | 58.5 | 75.0 | 43.0 | 79.0 | 23/25/19/21 | 2.5 | 7 | 26 | Partner 40 · Punkte 10 · Rücktritt 1 | 0 | 0 | 0 |
| pk_horten | 0% | 16% | 38.0 | 35.0 | 42.0 | 0 | 12.5 | 2.0 | 43.0 | 13.0 | – | -14.0 | 39 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| random | 7% | 11% | 36.5 | 30.0 | 40.0 | 1 | 12.5 | 15.0 | 28.0 | 25.0 | 13/9/11/13 | -17.0 | 5 | 30 | Punkte 123 · Kein Gesetz 59 · Partner 4 | 1 | 0 | 0 |

### CDP + SDP

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| musterschueler | 21% | 9% | 45.0 | 39.0 | 48.0 | 4 | 0.0 | 0.0 | 0.0 | 0.0 | 22/20/20/17 | -10.5 | 9 | 17 | Partner 148 · Punkte 11 | 0 | 0 | 0 |
| agenda_fokus | 76% | 30% | 41.0 | 35.0 | 45.0 | 4 | 54.3 | 56.0 | 53.0 | 70.0 | 22/20/21/17 | -6.5 | 7 | 31 | Partner 33 · Punkte 15 | 0 | 0 | 0 |
| koalitionsmanager | 25% | 12% | 45.0 | 40.0 | 49.0 | 5 | 0.0 | 0.0 | 0.0 | 0.0 | 22/22/20/17 | -4.5 | 8 | 20 | Partner 144 · Punkte 6 | 0 | 0 | 0 |
| ebenenwechsler | 27% | 12% | 45.0 | 38.0 | 48.0 | 4 | 0.0 | 0.0 | 0.0 | 0.0 | 22/20/20/18 | -9.5 | 9 | 17 | Partner 142 · Punkte 5 | 0 | 0 | 0 |
| pk_horten | 0% | 16% | 38.0 | 35.0 | 42.0 | 0 | 8.5 | 2.0 | 32.0 | 13.0 | – | -14.0 | 35 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| random | 10% | 14% | 38.0 | 32.0 | 44.0 | 2 | 12.0 | 15.0 | 23.0 | 26.0 | 16/10/12/13 | -15.8 | 6 | 28 | Punkte 101 · Partner 55 · Kein Gesetz 24 | 1 | 0 | 0 |

### LDP + CDP

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| musterschueler | 65% | 24% | 39.0 | 33.0 | 44.0 | 4 | 51.8 | 57.0 | 43.0 | 73.0 | 21/18/20/23 | -11.0 | 7 | 27 | Punkte 55 · Partner 13 · Rücktritt 3 | 0 | 0 | 0 |
| agenda_fokus | 93% | 36% | 40.0 | 34.0 | 45.0 | 5 | 75.8 | 75.0 | 85.0 | 82.0 | 24/20/20/24 | -7.0 | 7 | 28 | Punkte 14 | 2 | 0 | 0 |
| koalitionsmanager | 79% | 27% | 40.0 | 34.0 | 45.0 | 4 | 61.5 | 57.0 | 57.0 | 77.0 | 22/19/20/24 | -12.0 | 7 | 29 | Punkte 28 · Partner 14 | 0 | 0 | 0 |
| ebenenwechsler | 63% | 19% | 39.0 | 33.0 | 44.0 | 4 | 47.8 | 57.0 | 42.0 | 70.5 | 20/17/19/23 | -13.0 | 6 | 26 | Punkte 72 · Partner 3 | 0 | 0 | 0 |
| pk_horten | 0% | 20% | 39.0 | 35.0 | 42.0 | 0 | 14.0 | 2.0 | 43.0 | 13.0 | – | -14.0 | 43 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| random | 2% | 5% | 36.0 | 31.0 | 41.0 | 0 | 7.5 | 2.0 | 15.0 | 13.0 | 13/9/11/13 | -16.0 | 6 | 30 | Kein Gesetz 96 · Punkte 83 · Partner 17 | 1 | 0 | 0 |

### LDP + SDP

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| musterschueler | 32% | 7% | 42.0 | 37.0 | 45.0 | 4 | 0.0 | 0.0 | 0.0 | 0.0 | 22/20/20/21 | -9.4 | 7 | 20 | Partner 135 · Punkte 1 | 0 | 0 | 0 |
| agenda_fokus | 92% | 27% | 40.0 | 34.0 | 44.0 | 4 | 65.5 | 54.0 | 74.0 | 80.0 | 22/23/19/21 | -3.4 | 7 | 31 | Partner 13 · Punkte 3 | 0 | 0 | 0 |
| koalitionsmanager | 79% | 26% | 40.0 | 34.0 | 45.0 | 4 | 56.0 | 54.0 | 49.0 | 77.0 | 22/22/19/21 | -4.9 | 7 | 28 | Partner 34 · Punkte 8 | 0 | 0 | 0 |
| ebenenwechsler | 37% | 11% | 41.0 | 36.0 | 45.0 | 4 | 0.0 | 0.0 | 0.0 | 0.0 | 22/20/20/21 | -10.2 | 8 | 20 | Partner 125 · Punkte 1 | 0 | 0 | 0 |
| pk_horten | 0% | 18% | 38.0 | 36.0 | 42.0 | 0 | 8.5 | 2.0 | 32.0 | 13.0 | – | -14.0 | 40 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| random | 3% | 6% | 37.0 | 31.0 | 42.0 | 1 | 7.0 | 2.0 | 15.0 | 13.0 | 13/10/11/13 | -17.0 | 5 | 29 | Punkte 93 · Kein Gesetz 65 · Partner 37 | 1 | 0 | 0 |

### LP + SDP

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| musterschueler | 52% | 36% | 45.0 | 40.0 | 50.0 | 4 | 42.0 | 44.0 | 40.0 | 52.0 | 22/16/21/21 | -18.5 | 9 | 23 | Partner 89 · Punkte 7 | 0 | 0 | 0 |
| agenda_fokus | 100% | 81% | 45.0 | 40.0 | 51.0 | 4 | 76.5 | 57.0 | 74.0 | 75.0 | 22/18/20/21 | -15.5 | 7 | 29 | – | 0 | 0 | 0 |
| koalitionsmanager | 77% | 55% | 44.0 | 39.0 | 50.0 | 4 | 61.3 | 57.0 | 57.0 | 70.0 | 22/16/20/21 | -17.5 | 8 | 27 | Partner 34 · Punkte 12 | 0 | 0 | 0 |
| ebenenwechsler | 64% | 46% | 45.0 | 40.0 | 51.0 | 4 | 56.5 | 55.0 | 49.0 | 65.0 | 22/16/21/21 | -19.5 | 8 | 24 | Partner 70 · Punkte 3 | 0 | 0 | 0 |
| pk_horten | 0% | 5% | 36.0 | 33.0 | 40.0 | 0 | 0.5 | 2.0 | 15.0 | 13.0 | – | -20.0 | 20 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| random | 4% | 4% | 35.0 | 29.0 | 41.0 | 1 | 10.5 | 15.0 | 15.0 | 26.0 | 13/9/12/13 | -21.8 | 5 | 30 | Punkte 129 · Kein Gesetz 51 · Partner 12 | 1 | 0 | 0 |

### LP + GP

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| musterschueler | 98% | 79% | 46.0 | 40.0 | 50.0 | 6 | 81.5 | 74.0 | 91.0 | 68.0 | 24/15/20/18 | -17.0 | 8 | 25 | Partner 4 | 0 | 0 | 0 |
| agenda_fokus | 100% | 93% | 49.0 | 44.0 | 53.0 | 7 | 91.0 | 73.0 | 100.0 | 65.0 | 25/12/19/19 | -17.5 | 7 | 25 | Partner 1 | 0 | 0 | 0 |
| koalitionsmanager | 100% | 88% | 47.0 | 41.0 | 52.0 | 6 | 84.5 | 74.0 | 91.0 | 69.0 | 24/16/19/18 | -12.5 | 8 | 27 | – | 0 | 0 | 0 |
| ebenenwechsler | 97% | 77% | 45.0 | 40.0 | 50.0 | 6 | 80.8 | 73.0 | 91.0 | 67.0 | 24/15/20/18 | -17.5 | 7 | 25 | Partner 4 · Punkte 2 | 0 | 0 | 0 |
| pk_horten | 0% | 11% | 37.0 | 34.0 | 41.0 | 0 | 5.5 | 2.0 | 15.0 | 13.0 | – | -14.0 | 41 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| random | 8% | 9% | 36.0 | 30.0 | 41.0 | 1 | 10.0 | 15.0 | 15.0 | 25.0 | 13/9/11/10 | -16.0 | 5 | 29 | Punkte 114 · Kein Gesetz 60 · Partner 10 | 1 | 0 | 0 |

### GP + SDP

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| musterschueler | 79% | 48% | 43.0 | 36.0 | 48.0 | 5 | 65.5 | 76.0 | 57.0 | 68.0 | 22/16/20/19 | -17.7 | 7 | 25 | Punkte 29 · Partner 11 · Rücktritt 2 | 0 | 0 | 0 |
| agenda_fokus | 97% | 65% | 44.0 | 39.0 | 49.0 | 5 | 81.5 | 79.0 | 83.0 | 72.0 | 25/17/20/19 | -15.4 | 8 | 30 | Partner 7 | 0 | 0 | 0 |
| koalitionsmanager | 94% | 69% | 44.0 | 39.0 | 48.0 | 5 | 71.3 | 76.5 | 66.0 | 69.5 | 22/17/20/19 | -13.8 | 7 | 27 | Punkte 12 · Partner 1 | 0 | 0 | 0 |
| ebenenwechsler | 83% | 48% | 42.0 | 36.0 | 48.0 | 5 | 63.0 | 76.0 | 57.0 | 68.0 | 22/16/20/19 | -16.7 | 8 | 25 | Punkte 29 · Partner 5 | 0 | 0 | 0 |
| pk_horten | 0% | 17% | 38.0 | 35.0 | 41.0 | 0 | 5.5 | 2.0 | 23.0 | 13.0 | – | -14.0 | 33 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| random | 16% | 17% | 37.0 | 33.0 | 43.0 | 2 | 19.5 | 16.0 | 23.0 | 30.5 | 16/10/13/13 | -16.0 | 6 | 29 | Punkte 128 · Kein Gesetz 35 · Partner 6 | 0 | 0 | 0 |

### GP + LP

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| musterschueler | 41% | 39% | 47.0 | 42.0 | 51.0 | 5 | 0.0 | 0.0 | 0.0 | 0.0 | 23/16/21/24 | -16.5 | 9 | 19 | Partner 117 · Rücktritt 1 · Punkte 1 | 0 | 0 | 0 |
| agenda_fokus | 100% | 100% | 48.0 | 43.0 | 53.0 | 6 | 98.0 | 75.0 | 100.0 | 77.0 | 24/16/21/23 | -11.5 | 8 | 27 | – | 0 | 0 | 0 |
| koalitionsmanager | 43% | 41% | 47.0 | 41.0 | 51.0 | 5 | 0.0 | 0.0 | 0.0 | 0.0 | 22/18/21/24 | -13.0 | 10 | 24 | Partner 114 · Punkte 1 | 0 | 0 | 0 |
| ebenenwechsler | 38% | 36% | 47.0 | 41.0 | 51.0 | 5 | 0.0 | 0.0 | 0.0 | 0.0 | 22/16/21/24 | -18.0 | 10 | 19 | Partner 124 · Punkte 1 | 0 | 0 | 0 |
| pk_horten | 0% | 14% | 38.0 | 35.0 | 42.0 | 0 | 7.5 | 2.0 | 28.0 | 13.0 | – | -14.0 | 36 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| random | 8% | 8% | 37.0 | 32.0 | 42.0 | 1 | 11.5 | 15.0 | 15.0 | 25.5 | 13/10/12/12 | -16.0 | 5 | 29 | Punkte 120 · Kein Gesetz 38 · Partner 27 | 1 | 0 | 0 |

</details>

## Konstellationen, Komplexität 4 (Wahlhürde 44%)

> #466: Jede im Onboarding wählbare Konstellation (Partei-Startpunkt als Ausrichtung, 200 Läufe je Zelle). Strategien wählen Gesetze nach dem Koalitionsvertrags-Profil; fehlen einer Partei Wunschziele der Agenda, füllt die Sim mit wählbaren Zielen auf. Zelle: Gewinnrate (medianer Gesamtscore).

| Konstellation | musterschueler | agenda_fokus | koalitionsmanager | ebenenwechsler | pk_horten | random | häufigster Verlustgrund |
|---|---|---|---|---|---|---|---|
| SDP + LP | 48% (30) | 100% (92) | 80% (63) | 53% (42) | 0% (2) | 14% (14) | Partner 203 · Punkte 38 |
| SDP + GP | 88% (68) | 100% (90) | 94% (68) | 94% (66) | 0% (4) | 15% (18) | Punkte 43 · Rücktritt 5 · Partner 1 |
| CDP + LDP | 83% (59) | 100% (85) | 89% (69) | 81% (60) | 0% (9) | 6% (9) | Partner 57 · Punkte 37 · Rücktritt 1 |
| CDP + SDP | 26% (0) | 76% (53) | 33% (0) | 23% (0) | 0% (13) | 9% (12) | Partner 427 · Punkte 58 |
| LDP + CDP | 62% (47) | 87% (66) | 72% (54) | 54% (42) | 0% (13) | 1% (6) | Punkte 227 · Partner 23 · Rücktritt 1 |
| LDP + SDP | 46% (38) | 87% (60) | 77% (53) | 50% (39) | 0% (11) | 5% (4) | Partner 214 · Punkte 68 |
| LP + SDP | 51% (42) | 100% (72) | 80% (61) | 59% (56) | 0% (0) | 5% (7) | Partner 192 · Punkte 28 · Rücktritt 2 |
| LP + GP | 97% (74) | 100% (80) | 99% (77) | 94% (74) | 0% (4) | 6% (7) | Rücktritt 9 · Partner 7 · Punkte 5 |
| GP + SDP | 81% (66) | 99% (75) | 92% (69) | 84% (65) | 0% (7) | 14% (14) | Punkte 64 · Partner 21 · Rücktritt 5 |
| GP + LP | 46% (0) | 100% (96) | 66% (69) | 38% (0) | 0% (4) | 6% (8) | Partner 303 |

> Verlustgrund: Summe über die aktiven Strategien (ohne pk_horten und random).

<details><summary>Alle Kennzahlen je Konstellation</summary>

### SDP + LP

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| musterschueler | 48% | 29% | 47.0 | 41.0 | 53.0 | 5 | 30.3 | 44.5 | 28.0 | 47.0 | 22/9/22/21 | -26.5 | 9 | 22 | Partner 95 · Punkte 10 | 0 | 0 | 0 |
| agenda_fokus | 100% | 94% | 52.0 | 46.0 | 56.0 | 6 | 92.0 | 77.0 | 85.0 | 71.0 | 24/13/21/21 | -23.7 | 8 | 24 | Punkte 1 | 0 | 0 | 0 |
| koalitionsmanager | 80% | 57% | 47.0 | 42.0 | 54.0 | 5 | 62.8 | 57.0 | 57.0 | 62.0 | 22/11/22/21 | -28.5 | 8 | 25 | Partner 27 · Punkte 13 | 0 | 0 | 0 |
| ebenenwechsler | 53% | 31% | 47.0 | 41.0 | 53.0 | 5 | 42.0 | 53.0 | 35.0 | 56.0 | 22/10/22/21 | -27.5 | 7 | 22 | Partner 81 · Punkte 14 | 0 | 0 | 0 |
| pk_horten | 0% | 5% | 38.0 | 35.0 | 41.0 | 0 | 1.8 | 2.0 | 15.0 | 13.0 | – | -33.0 | 36 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| random | 14% | 10% | 38.0 | 33.0 | 44.0 | 2 | 14.0 | 29.0 | 28.0 | 30.0 | 16/8/13/13 | -26.7 | 6 | 29 | Punkte 142 · Kein Gesetz 27 · Partner 3 | 2 | 0 | 0 |

### SDP + GP

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| musterschueler | 88% | 64% | 46.0 | 40.0 | 52.0 | 5 | 67.8 | 77.0 | 58.0 | 65.0 | 23/12/21/19 | -26.2 | 7 | 24 | Punkte 22 · Rücktritt 2 | 0 | 0 | 0 |
| agenda_fokus | 100% | 78% | 47.0 | 42.0 | 51.0 | 6 | 89.5 | 87.0 | 93.0 | 68.5 | 25/13/20/20 | -24.9 | 8 | 28 | – | 0 | 0 | 0 |
| koalitionsmanager | 94% | 69% | 47.0 | 42.0 | 53.0 | 5 | 68.0 | 77.0 | 58.0 | 65.0 | 22/15/21/19 | -21.0 | 7 | 25 | Punkte 12 | 0 | 0 | 0 |
| ebenenwechsler | 94% | 61% | 46.0 | 41.0 | 52.0 | 5 | 65.8 | 77.0 | 58.0 | 64.0 | 23/13/21/19 | -27.0 | 7 | 24 | Punkte 9 · Rücktritt 3 · Partner 1 | 0 | 0 | 0 |
| pk_horten | 0% | 8% | 38.0 | 35.0 | 41.0 | 0 | 4.0 | 2.0 | 15.0 | 13.0 | – | -29.5 | 43 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| random | 15% | 8% | 38.5 | 34.0 | 43.0 | 2 | 17.5 | 29.0 | 22.0 | 33.0 | 16/8/14/13 | -26.9 | 7 | 28 | Punkte 130 · Kein Gesetz 40 | 1 | 0 | 0 |

### CDP + LDP

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| musterschueler | 83% | 20% | 41.0 | 36.0 | 45.0 | 5 | 58.5 | 75.0 | 57.0 | 74.5 | 24/21/19/21 | -6.5 | 8 | 25 | Partner 22 · Punkte 12 | 0 | 0 | 0 |
| agenda_fokus | 100% | 57% | 43.0 | 38.0 | 48.0 | 6 | 85.0 | 83.0 | 85.0 | 83.0 | 25/24/19/21 | 2.5 | 6 | 26 | – | 0 | 0 | 0 |
| koalitionsmanager | 89% | 31% | 41.0 | 35.0 | 46.0 | 6 | 68.5 | 78.5 | 70.0 | 78.0 | 25/21/19/21 | -5.5 | 7 | 26 | Partner 15 · Punkte 8 | 0 | 0 | 0 |
| ebenenwechsler | 81% | 14% | 41.0 | 36.0 | 45.0 | 5 | 59.5 | 75.0 | 57.0 | 75.0 | 24/21/19/21 | -7.0 | 8 | 25 | Partner 20 · Punkte 17 · Rücktritt 1 | 0 | 0 | 0 |
| pk_horten | 0% | 10% | 38.0 | 36.0 | 42.0 | 0 | 9.0 | 2.0 | 28.0 | 13.0 | – | -29.0 | 49 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| random | 6% | 5% | 37.0 | 32.0 | 41.0 | 1 | 9.0 | 16.0 | 28.0 | 25.0 | 13/7/11/13 | -29.8 | 5 | 29 | Punkte 131 · Kein Gesetz 46 · Partner 11 | 1 | 0 | 0 |

### CDP + SDP

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| musterschueler | 26% | 6% | 45.0 | 40.0 | 48.0 | 4 | 0.0 | 0.0 | 0.0 | 0.0 | 22/17/20/18 | -13.5 | 8 | 17 | Partner 140 · Punkte 8 | 0 | 0 | 0 |
| agenda_fokus | 76% | 10% | 42.0 | 38.0 | 45.0 | 4 | 52.8 | 56.0 | 58.0 | 65.0 | 22/17/21/17 | -14.0 | 6 | 31 | Partner 24 · Punkte 24 | 0 | 0 | 0 |
| koalitionsmanager | 33% | 8% | 45.0 | 39.0 | 48.0 | 4 | 0.0 | 0.0 | 0.0 | 0.0 | 22/16/20/17 | -12.0 | 9 | 22 | Partner 120 · Punkte 15 | 0 | 0 | 0 |
| ebenenwechsler | 23% | 7% | 45.0 | 41.0 | 48.0 | 4 | 0.0 | 0.0 | 0.0 | 0.0 | 22/16/20/17 | -15.5 | 8 | 17 | Partner 143 · Punkte 11 | 0 | 0 | 0 |
| pk_horten | 0% | 11% | 39.0 | 36.0 | 42.0 | 0 | 12.5 | 2.0 | 43.0 | 13.0 | – | -26.0 | 50 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| random | 9% | 1% | 40.0 | 35.0 | 43.0 | 2 | 12.0 | 15.0 | 28.0 | 26.0 | 16/8/12/13 | -24.0 | 6 | 27 | Punkte 124 · Partner 45 · Kein Gesetz 14 | 1 | 0 | 0 |

### LDP + CDP

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| musterschueler | 62% | 11% | 41.0 | 36.0 | 45.0 | 4 | 46.5 | 57.0 | 43.0 | 66.0 | 21/13/20/23 | -24.0 | 7 | 25 | Punkte 72 · Partner 5 | 1 | 0 | 0 |
| agenda_fokus | 87% | 17% | 41.5 | 37.0 | 46.0 | 5 | 65.8 | 75.0 | 70.0 | 75.0 | 24/16/20/24 | -18.8 | 8 | 26 | Punkte 23 · Partner 3 | 0 | 0 | 0 |
| koalitionsmanager | 72% | 8% | 40.5 | 36.0 | 45.0 | 4 | 54.0 | 57.0 | 57.0 | 71.0 | 22/14/20/23 | -23.0 | 7 | 27 | Punkte 44 · Partner 12 | 0 | 0 | 0 |
| ebenenwechsler | 54% | 11% | 40.0 | 36.0 | 45.0 | 4 | 42.3 | 57.0 | 43.0 | 61.0 | 19/13/19/23 | -24.0 | 7 | 25 | Punkte 88 · Partner 3 · Rücktritt 1 | 1 | 0 | 0 |
| pk_horten | 0% | 10% | 39.0 | 36.0 | 42.0 | 0 | 12.5 | 2.0 | 43.0 | 13.0 | – | -29.0 | 49 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| random | 1% | 0% | 37.0 | 33.0 | 42.0 | 1 | 6.0 | 2.0 | 15.0 | 13.0 | 13/8/11/13 | -24.0 | 5 | 29 | Punkte 97 · Kein Gesetz 77 · Partner 24 | 1 | 0 | 0 |

### LDP + SDP

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| musterschueler | 46% | 4% | 42.0 | 38.0 | 46.0 | 4 | 38.0 | 54.0 | 36.0 | 60.0 | 22/17/20/21 | -16.4 | 7 | 22 | Partner 91 · Punkte 17 | 0 | 0 | 0 |
| agenda_fokus | 87% | 13% | 41.0 | 37.0 | 46.0 | 4 | 59.8 | 54.0 | 71.0 | 75.0 | 22/19/19/21 | -12.4 | 7 | 30 | Partner 17 · Punkte 9 | 0 | 0 | 0 |
| koalitionsmanager | 77% | 8% | 42.0 | 37.0 | 46.0 | 4 | 52.5 | 54.0 | 57.5 | 72.0 | 22/19/19/21 | -12.9 | 7 | 26 | Punkte 26 · Partner 21 | 0 | 0 | 0 |
| ebenenwechsler | 50% | 3% | 42.0 | 36.0 | 46.0 | 5 | 38.8 | 54.0 | 36.0 | 61.0 | 22/17/20/21 | -16.4 | 7 | 23 | Partner 85 · Punkte 16 | 0 | 0 | 0 |
| pk_horten | 0% | 12% | 39.0 | 36.0 | 42.0 | 0 | 10.5 | 2.0 | 28.0 | 13.0 | – | -32.5 | 45 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| random | 5% | 3% | 38.0 | 33.0 | 43.0 | 1 | 4.0 | 15.0 | 18.5 | 19.5 | 13/8/11/13 | -25.0 | 6 | 28 | Punkte 92 · Kein Gesetz 62 · Partner 36 | 1 | 0 | 0 |

### LP + SDP

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| musterschueler | 51% | 27% | 47.0 | 42.0 | 52.0 | 4 | 41.8 | 44.0 | 39.5 | 49.0 | 22/12/21/21 | -24.5 | 9 | 22 | Partner 91 · Punkte 6 · Rücktritt 1 | 0 | 0 | 0 |
| agenda_fokus | 100% | 63% | 46.0 | 42.0 | 51.0 | 5 | 71.8 | 65.0 | 78.0 | 70.0 | 22/14/20/22 | -24.5 | 8 | 29 | Punkte 1 | 0 | 0 | 0 |
| koalitionsmanager | 80% | 46% | 46.0 | 41.0 | 51.0 | 4 | 60.8 | 57.0 | 64.0 | 65.0 | 22/12/20/21 | -28.5 | 7 | 25 | Partner 26 · Punkte 14 | 0 | 0 | 0 |
| ebenenwechsler | 59% | 39% | 47.0 | 42.0 | 51.0 | 4 | 56.3 | 55.0 | 58.0 | 60.0 | 22/11/21/21 | -25.5 | 8 | 21 | Partner 75 · Punkte 7 · Rücktritt 1 | 0 | 0 | 0 |
| pk_horten | 0% | 8% | 36.0 | 34.0 | 41.0 | 0 | 0.0 | 2.0 | 15.0 | 13.0 | – | -33.5 | 31 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| random | 5% | 3% | 36.0 | 31.0 | 42.0 | 1 | 7.0 | 15.0 | 15.0 | 24.5 | 16/7/13/13 | -30.0 | 5 | 29 | Punkte 131 · Kein Gesetz 50 · Partner 10 | 1 | 0 | 0 |

### LP + GP

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| musterschueler | 97% | 73% | 47.0 | 42.0 | 53.0 | 6 | 73.5 | 74.0 | 78.0 | 62.0 | 24/11/20/18 | -28.5 | 8 | 24 | Rücktritt 5 · Misstrauen 1 · Punkte 1 | 0 | 0 | 0 |
| agenda_fokus | 100% | 72% | 48.0 | 42.0 | 52.0 | 6 | 80.0 | 73.0 | 100.0 | 60.0 | 25/9/19/19 | -29.8 | 8 | 28 | Partner 1 | 0 | 0 | 0 |
| koalitionsmanager | 99% | 83% | 48.0 | 43.0 | 53.0 | 6 | 77.0 | 74.0 | 78.0 | 64.0 | 24/13/19/18 | -23.0 | 7 | 25 | Punkte 2 | 0 | 0 | 0 |
| ebenenwechsler | 94% | 73% | 47.0 | 42.0 | 52.0 | 6 | 73.5 | 74.0 | 78.0 | 61.0 | 24/10/20/18 | -30.0 | 7 | 24 | Partner 6 · Rücktritt 4 · Punkte 2 | 0 | 0 | 0 |
| pk_horten | 0% | 7% | 38.0 | 36.0 | 41.0 | 0 | 4.0 | 2.0 | 15.0 | 13.0 | – | -29.0 | 45 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| random | 6% | 4% | 38.0 | 32.0 | 42.0 | 1 | 6.5 | 15.0 | 15.0 | 24.0 | 13/7/12/10 | -27.5 | 6 | 29 | Punkte 126 · Kein Gesetz 51 · Partner 11 | 1 | 0 | 0 |

### GP + SDP

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| musterschueler | 81% | 44% | 44.0 | 39.0 | 49.0 | 5 | 65.5 | 79.0 | 72.0 | 61.0 | 23/11/20/19 | -29.7 | 8 | 24 | Punkte 25 · Partner 11 · Rücktritt 2 | 0 | 0 | 0 |
| agenda_fokus | 99% | 46% | 44.0 | 41.0 | 49.0 | 5 | 74.5 | 79.0 | 86.0 | 66.0 | 25/13/20/19 | -27.7 | 8 | 30 | Partner 2 | 0 | 0 | 0 |
| koalitionsmanager | 92% | 55% | 46.0 | 40.0 | 50.0 | 5 | 69.0 | 79.0 | 72.0 | 64.0 | 22/14/20/19 | -21.7 | 8 | 25 | Punkte 14 · Partner 3 | 0 | 0 | 0 |
| ebenenwechsler | 84% | 43% | 44.0 | 39.0 | 49.0 | 5 | 64.5 | 79.0 | 64.0 | 62.0 | 22/12/20/19 | -28.4 | 8 | 24 | Punkte 25 · Partner 5 · Rücktritt 3 | 0 | 0 | 0 |
| pk_horten | 0% | 11% | 39.0 | 36.0 | 42.0 | 0 | 6.5 | 2.0 | 28.0 | 13.0 | – | -29.0 | 44 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| random | 14% | 6% | 38.0 | 34.0 | 43.0 | 2 | 14.0 | 16.0 | 22.0 | 28.0 | 16/8/13/13 | -26.8 | 6 | 28 | Punkte 138 · Kein Gesetz 29 · Partner 4 | 1 | 0 | 0 |

### GP + LP

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| musterschueler | 46% | 42% | 48.0 | 42.0 | 51.0 | 5 | 0.0 | 0.0 | 0.0 | 0.0 | 23/11/21/24 | -22.5 | 10 | 20 | Partner 109 | 0 | 0 | 0 |
| agenda_fokus | 100% | 98% | 49.0 | 44.0 | 53.0 | 6 | 95.5 | 76.0 | 100.0 | 72.5 | 24/13/21/23 | -23.3 | 7 | 25 | – | 0 | 0 | 0 |
| koalitionsmanager | 66% | 62% | 46.0 | 42.0 | 51.0 | 5 | 68.5 | 55.5 | 70.0 | 63.5 | 22/13/21/23 | -21.0 | 8 | 25 | Partner 69 | 0 | 0 | 0 |
| ebenenwechsler | 38% | 38% | 48.0 | 43.0 | 51.0 | 5 | 0.0 | 0.0 | 0.0 | 0.0 | 22/11/21/24 | -23.0 | 10 | 17 | Partner 125 | 0 | 0 | 0 |
| pk_horten | 0% | 10% | 38.0 | 35.0 | 42.0 | 0 | 4.3 | 2.0 | 15.0 | 13.0 | – | -28.0 | 43 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| random | 6% | 3% | 38.0 | 34.0 | 43.0 | 1 | 8.0 | 15.0 | 15.0 | 24.0 | 13/8/11/12 | -23.0 | 6 | 28 | Punkte 125 · Kein Gesetz 33 · Partner 30 | 1 | 0 | 0 |

</details>

