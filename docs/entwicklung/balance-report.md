# Balance-Report

> Automatisch erzeugt via `npm run balance:report` (Issue #210).
> Reproduzierbar bei gleichem Seed; keine Test-Schwellen — Schwellen bleiben in den Tests.

| Parameter | Wert |
|-----------|------|
| Erzeugt am | 2026-12-19T06:59:56.440Z |
| Läufe pro Zelle (N) | 200 |
| Seed | 42 |
| Komplexitätsstufen | 1, 2, 3, 4 |
| Strategien | 27 |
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

## Komplexität 2 (Wahlhürde 42%)

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| random | 28% | 10% | 35.0 | 29.0 | 40.0 | 2 | 23.5 | 31.0 | 43.0 | 37.5 | 16/12/14/13 | -15.0 | 7 | 22 | Punkte 118 · Kein Gesetz 26 · Partner 1 | 0 | 0 | 0 |
| immer_einbringen | 50% | 24% | 41.0 | 35.0 | 45.0 | 5 | 39.8 | 52.0 | 28.0 | 64.5 | 24/17/21/16 | -17.7 | 9 | 22 | Partner 79 · Punkte 18 · Rücktritt 3 | 0 | 0 | 0 |
| nur_sparen | 0% | 1% | 31.0 | 27.0 | 35.0 | 0 | 0.0 | 2.0 | 15.0 | 13.0 | – | -20.0 | 8 | 11 | Kein Gesetz 200 | 0 | 0 | 0 |
| nur_ausgaben | 95% | 30% | 39.0 | 34.0 | 46.0 | 5 | 71.3 | 75.0 | 85.0 | 67.0 | 22/14/20/20 | -15.5 | 8 | 25 | Punkte 9 · Partner 2 | 0 | 0 | 0 |
| pk_horten | 0% | 3% | 33.0 | 30.0 | 37.0 | 0 | 3.0 | 2.0 | 28.0 | 13.0 | – | -14.0 | 60 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| ideologisch_sdp | 96% | 90% | 48.0 | 42.0 | 53.0 | 8 | 97.5 | 83.0 | 100.0 | 76.0 | 24/25/19/17 | 5.0 | 8 | 22 | Rücktritt 5 · Partner 4 | 0 | 0 | 0 |
| ideologisch_cdp | 0% | 0% | 30.0 | 26.0 | 35.0 | 0 | 0.0 | 2.0 | 15.0 | 13.0 | – | -16.0 | 7 | 24 | Kein Gesetz 158 · Partner 39 · Rücktritt 3 | 0 | 0 | 0 |
| musterschueler | 94% | 71% | 44.0 | 37.0 | 50.0 | 5 | 84.3 | 74.5 | 100.0 | 66.0 | 23/17/19/18 | -14.5 | 6 | 20 | Punkte 12 | 0 | 0 | 0 |
| sparkommissar | 0% | 1% | 31.5 | 27.0 | 35.0 | 0 | 0.0 | 2.0 | 15.0 | 13.0 | – | -20.0 | 7 | 10 | Kein Gesetz 200 | 0 | 0 | 0 |
| koalitionsbrecher | 0% | 0% | 30.0 | 25.0 | 34.0 | 0 | 0.0 | 2.0 | 15.0 | 13.0 | – | -16.0 | 7 | 26 | Kein Gesetz 160 · Partner 39 · Rücktritt 1 | 1 | 0 | 0 |
| medienmogul | 0% | 1% | 29.0 | 25.0 | 33.0 | 0 | 0.0 | 2.0 | 15.0 | 13.0 | – | -17.5 | 6 | 31 | Kein Gesetz 200 | 0 | 0 | 0 |
| verbands_freund | 77% | 68% | 46.0 | 42.0 | 51.0 | 6 | 78.0 | 80.0 | 72.0 | 73.0 | 24/20/21/16 | -7.5 | 7 | 22 | Partner 41 · Rücktritt 5 · Punkte 1 | 0 | 0 | 0 |
| speed_runner | 56% | 22% | 40.0 | 35.0 | 45.0 | 6 | 49.3 | 52.0 | 43.0 | 65.5 | 24/17/21/16 | -16.7 | 8 | 23 | Partner 66 · Punkte 16 · Rücktritt 7 | 0 | 0 | 0 |
| bundesrat_profi | 97% | 74% | 43.5 | 38.0 | 49.0 | 4 | 74.0 | 52.0 | 85.0 | 60.0 | 22/12/19/19 | -13.5 | 8 | 22 | Punkte 7 | 0 | 0 | 0 |
| kabinettspfleger | 100% | 90% | 47.0 | 41.0 | 51.0 | 7 | 96.3 | 81.0 | 100.0 | 76.0 | 25/25/19/17 | 4.0 | 7 | 24 | – | 0 | 0 | 0 |
| medienstratege | 48% | 25% | 38.0 | 32.0 | 43.0 | 3 | 38.3 | 41.0 | 43.0 | 53.0 | 19/15/18/14 | -14.9 | 7 | 23 | Punkte 105 | 0 | 0 | 0 |
| kommunalpolitiker | 1% | 5% | 34.0 | 29.0 | 39.0 | 1 | 7.8 | 14.0 | 28.0 | 13.0 | 3/10/10/8 | -14.0 | 8 | 20 | Punkte 100 · Kein Gesetz 98 | 0 | 0 | 0 |
| wahlkaempfer | 97% | 95% | 48.0 | 43.0 | 52.0 | 8 | 99.0 | 83.0 | 100.0 | 77.0 | 24/25/19/17 | 5.0 | 7 | 22 | Partner 4 · Rücktritt 2 | 0 | 0 | 0 |
| koalitionsmanager | 98% | 69% | 43.0 | 37.0 | 50.0 | 5 | 80.3 | 63.5 | 100.0 | 65.0 | 22/16/18/18 | -12.5 | 7 | 23 | Punkte 4 | 0 | 0 | 0 |
| allrounder | 89% | 44% | 40.0 | 35.0 | 45.0 | 3 | 54.3 | 41.0 | 72.0 | 53.0 | 19/12/17/18 | -16.2 | 7 | 23 | Punkte 23 | 0 | 0 | 0 |
| agenda_fokus | 100% | 95% | 48.0 | 42.0 | 52.0 | 8 | 98.5 | 83.0 | 100.0 | 76.0 | 25/25/19/17 | 4.0 | 8 | 22 | – | 0 | 0 | 0 |
| vermittlungsprofi | 98% | 95% | 49.0 | 44.0 | 53.0 | 8 | 100.0 | 84.0 | 100.0 | 77.0 | 24/25/19/17 | 5.0 | 6 | 22 | Partner 3 · Rücktritt 2 | 0 | 0 | 0 |
| schuldenmacher | 98% | 94% | 46.0 | 42.0 | 50.0 | 8 | 91.0 | 72.0 | 100.0 | 57.0 | 25/5/20/19 | -38.5 | 8 | 22 | Partner 5 | 0 | 0 | 0 |
| historiker | 98% | 56% | 42.0 | 35.0 | 46.0 | 7 | 87.0 | 77.0 | 100.0 | 82.0 | 24/20/19/25 | -10.6 | 8 | 24 | Partner 4 | 0 | 0 | 0 |
| stapler | 89% | 50% | 41.0 | 35.0 | 47.0 | 4 | 65.5 | 52.0 | 85.0 | 58.0 | 20/11/19/18 | -19.8 | 8 | 20 | Punkte 22 | 0 | 0 | 0 |
| burst_spieler | 76% | 28% | 38.0 | 33.0 | 44.0 | 3 | 50.0 | 41.0 | 72.0 | 51.0 | 19/11/16/18 | -15.5 | 7 | 23 | Punkte 49 | 0 | 0 | 0 |
| ebenenwechsler | 99% | 77% | 45.0 | 37.0 | 51.0 | 6 | 86.5 | 77.0 | 100.0 | 66.0 | 23/17/19/18 | -14.0 | 8 | 21 | Punkte 3 | 0 | 0 | 0 |

## Komplexität 3 (Wahlhürde 43%)

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| random | 23% | 17% | 38.0 | 32.0 | 43.0 | 2 | 23.0 | 29.0 | 32.0 | 34.0 | 16/10/13/13 | -15.3 | 5 | 29 | Punkte 131 · Kein Gesetz 22 · Partner 1 | 1 | 0 | 0 |
| immer_einbringen | 25% | 16% | 45.0 | 40.0 | 49.0 | 5 | 0.0 | 0.0 | 0.0 | 0.0 | 22/19/20/16 | -12.7 | 9 | 21 | Partner 142 · Punkte 9 | 5 | 0 | 0 |
| nur_sparen | 0% | 3% | 35.0 | 31.0 | 39.0 | 0 | 0.0 | 2.0 | 15.0 | 13.0 | – | -21.0 | 6 | 17 | Kein Gesetz 198 · Partner 2 | 0 | 0 | 0 |
| nur_ausgaben | 37% | 21% | 45.0 | 40.0 | 49.0 | 5 | 0.0 | 0.0 | 0.0 | 0.0 | 24/13/19/21 | -15.8 | 9 | 20 | Partner 121 · Rücktritt 6 | 0 | 0 | 0 |
| pk_horten | 0% | 16% | 38.0 | 35.0 | 42.0 | 0 | 7.0 | 2.0 | 23.0 | 13.0 | – | -14.0 | 40 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| ideologisch_sdp | 64% | 62% | 53.0 | 47.0 | 56.0 | 8 | 93.0 | 77.0 | 100.0 | 68.0 | 24/22/18/16 | 7.0 | 10 | 23 | Partner 42 · Rücktritt 27 · Misstrauen 4 | 0 | 0 | 0 |
| ideologisch_cdp | 0% | 2% | 34.0 | 30.0 | 38.0 | 0 | 0.0 | 2.0 | 15.0 | 13.0 | – | -17.5 | 7 | 30 | Kein Gesetz 197 · Partner 3 | 1 | 0 | 0 |
| musterschueler | 97% | 73% | 45.0 | 38.0 | 50.0 | 5 | 79.8 | 67.0 | 100.0 | 65.0 | 22/14/20/18 | -16.5 | 8 | 26 | Punkte 6 | 0 | 0 | 0 |
| sparkommissar | 0% | 5% | 35.0 | 31.0 | 39.0 | 0 | 0.0 | 2.0 | 15.0 | 13.0 | – | -20.0 | 6 | 16 | Kein Gesetz 197 · Partner 3 | 0 | 0 | 0 |
| koalitionsbrecher | 0% | 1% | 34.0 | 30.0 | 37.0 | 0 | 0.0 | 2.0 | 15.0 | 13.0 | – | -17.0 | 6 | 29 | Kein Gesetz 196 · Partner 4 | 2 | 0 | 0 |
| medienmogul | 0% | 2% | 33.5 | 29.0 | 37.0 | 0 | 0.0 | 2.0 | 15.0 | 13.0 | – | -16.0 | 3 | 41 | Kein Gesetz 200 | 0 | 0 | 0 |
| verbands_freund | 50% | 49% | 52.0 | 47.0 | 56.0 | 7 | 0.0 | 0.0 | 0.0 | 0.0 | 25/19/21/17 | -7.5 | 10 | 22 | Partner 62 · Rücktritt 37 · Misstrauen 2 | 0 | 0 | 0 |
| speed_runner | 26% | 18% | 45.0 | 40.0 | 49.0 | 5 | 0.0 | 0.0 | 0.0 | 0.0 | 22/20/21/16 | -12.7 | 8 | 21 | Partner 140 · Punkte 9 | 5 | 0 | 0 |
| bundesrat_profi | 96% | 74% | 45.0 | 39.0 | 50.0 | 5 | 79.3 | 64.0 | 91.0 | 62.0 | 22/14/19/18 | -11.5 | 7 | 24 | Punkte 9 | 0 | 0 | 0 |
| kabinettspfleger | 100% | 94% | 50.0 | 44.0 | 55.0 | 7 | 95.8 | 81.0 | 100.0 | 71.0 | 24/20/19/17 | -1.5 | 7 | 27 | – | 0 | 0 | 0 |
| medienstratege | 20% | 19% | 39.0 | 33.0 | 44.0 | 3 | 26.0 | 41.0 | 15.0 | 50.0 | 19/14/18/14 | -16.9 | 5 | 33 | Punkte 140 · Partner 20 | 0 | 0 | 0 |
| kommunalpolitiker | 1% | 15% | 37.5 | 32.0 | 42.0 | 0 | 6.0 | 2.0 | 15.0 | 13.0 | 3/10/10/8 | -15.0 | 6 | 22 | Kein Gesetz 129 · Punkte 69 | 1 | 0 | 0 |
| wahlkaempfer | 64% | 64% | 53.0 | 48.0 | 57.0 | 9 | 93.0 | 78.0 | 100.0 | 69.0 | 24/22/19/16 | 9.0 | 9 | 23 | Rücktritt 38 · Partner 30 · Misstrauen 4 | 0 | 0 | 0 |
| koalitionsmanager | 99% | 83% | 46.0 | 40.0 | 51.0 | 5 | 82.3 | 67.0 | 100.0 | 65.0 | 23/15/19/18 | -11.5 | 8 | 27 | Punkte 2 | 0 | 0 | 0 |
| allrounder | 14% | 10% | 37.0 | 32.0 | 40.0 | 2 | 30.5 | 33.0 | 40.0 | 40.0 | 16/12/14/13 | -12.5 | 7 | 40 | Punkte 172 | 0 | 0 | 0 |
| agenda_fokus | 100% | 99% | 52.0 | 47.0 | 57.0 | 8 | 99.0 | 82.0 | 100.0 | 72.0 | 24/22/19/16 | 7.8 | 8 | 24 | – | 0 | 0 | 0 |
| vermittlungsprofi | 100% | 67% | 42.0 | 38.0 | 47.0 | 5 | 76.5 | 67.0 | 100.0 | 62.0 | 25/11/19/18 | -19.5 | 4 | 43 | Punkte 1 | 0 | 0 | 0 |
| schuldenmacher | 96% | 68% | 43.0 | 39.0 | 48.0 | 5 | 62.3 | 62.0 | 66.0 | 56.0 | 25/6/21/17 | -32.0 | 5 | 43 | Punkte 9 | 0 | 0 | 0 |
| historiker | 91% | 28% | 40.0 | 35.0 | 46.0 | 5 | 69.5 | 71.0 | 66.0 | 83.0 | 25/20/19/25 | -9.7 | 4 | 43 | Partner 18 | 0 | 0 | 0 |
| stapler | 95% | 63% | 43.0 | 38.0 | 47.0 | 4 | 70.3 | 55.0 | 91.0 | 62.0 | 22/13/20/18 | -17.5 | 7 | 23 | Punkte 11 | 0 | 0 | 0 |
| burst_spieler | 54% | 28% | 39.0 | 35.0 | 44.0 | 2 | 42.0 | 33.0 | 57.0 | 40.0 | 16/13/13/13 | -12.5 | 7 | 30 | Punkte 93 | 0 | 0 | 0 |
| ebenenwechsler | 98% | 74% | 44.5 | 39.0 | 50.0 | 5 | 79.5 | 67.0 | 100.0 | 62.0 | 22/12/20/18 | -15.5 | 7 | 25 | Punkte 4 | 0 | 0 | 0 |

## Komplexität 4 (Wahlhürde 44%)

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| random | 16% | 10% | 39.0 | 34.0 | 44.0 | 2 | 21.5 | 31.0 | 29.0 | 35.0 | 16/9/14/13 | -24.4 | 6 | 28 | Punkte 150 · Kein Gesetz 18 | 1 | 0 | 0 |
| immer_einbringen | 35% | 17% | 45.0 | 41.0 | 49.0 | 5 | 0.0 | 0.0 | 0.0 | 0.0 | 22/13/21/16 | -19.9 | 9 | 23 | Partner 110 · Punkte 20 | 5 | 0 | 0 |
| nur_sparen | 0% | 0% | 36.0 | 33.0 | 39.0 | 0 | 0.0 | 2.0 | 15.0 | 13.0 | – | -37.0 | 7 | 15 | Kein Gesetz 198 · Partner 2 | 0 | 0 | 0 |
| nur_ausgaben | 62% | 25% | 45.0 | 41.0 | 49.0 | 5 | 59.0 | 59.0 | 78.0 | 58.0 | 25/9/19/21 | -23.8 | 9 | 24 | Partner 70 · Rücktritt 4 · Punkte 2 | 0 | 0 | 0 |
| pk_horten | 0% | 11% | 38.0 | 36.0 | 42.0 | 0 | 5.5 | 2.0 | 22.0 | 13.0 | – | -23.0 | 50 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| ideologisch_sdp | 75% | 71% | 54.0 | 49.0 | 57.0 | 9 | 89.3 | 80.5 | 86.0 | 65.0 | 24/19/19/16 | -5.8 | 9 | 22 | Rücktritt 36 · Partner 11 · Misstrauen 4 | 0 | 0 | 0 |
| ideologisch_cdp | 0% | 0% | 35.0 | 31.0 | 39.0 | 0 | 0.0 | 2.0 | 15.0 | 13.0 | – | -28.5 | 7 | 28 | Kein Gesetz 198 · Partner 2 | 1 | 0 | 0 |
| musterschueler | 96% | 65% | 46.0 | 40.0 | 52.0 | 5 | 72.0 | 67.0 | 86.0 | 58.0 | 23/9/20/18 | -28.5 | 8 | 24 | Punkte 7 · Partner 1 | 0 | 0 | 0 |
| sparkommissar | 0% | 1% | 36.0 | 32.0 | 40.0 | 0 | 0.0 | 2.0 | 15.0 | 13.0 | – | -33.0 | 7 | 16 | Kein Gesetz 200 | 0 | 0 | 0 |
| koalitionsbrecher | 0% | 0% | 35.0 | 30.0 | 39.0 | 0 | 0.0 | 2.0 | 15.0 | 13.0 | – | -28.0 | 6 | 29 | Kein Gesetz 198 · Partner 2 | 1 | 0 | 0 |
| medienmogul | 0% | 0% | 35.0 | 30.0 | 37.0 | 0 | 0.0 | 2.0 | 15.0 | 13.0 | – | -25.0 | 4 | 41 | Kein Gesetz 200 | 0 | 0 | 0 |
| verbands_freund | 61% | 57% | 53.0 | 48.0 | 56.0 | 8 | 68.8 | 76.0 | 58.0 | 58.0 | 25/14/21/17 | -16.5 | 9 | 22 | Rücktritt 46 · Partner 32 | 0 | 0 | 0 |
| speed_runner | 43% | 21% | 46.0 | 41.0 | 49.0 | 5 | 27.8 | 41.0 | 22.0 | 45.0 | 22/14/20/16 | -20.3 | 8 | 23 | Partner 97 · Punkte 17 | 5 | 0 | 0 |
| bundesrat_profi | 95% | 63% | 46.0 | 41.0 | 52.0 | 5 | 69.5 | 62.0 | 78.0 | 57.0 | 22/11/19/18 | -24.5 | 8 | 23 | Punkte 10 | 0 | 0 | 0 |
| kabinettspfleger | 100% | 93% | 52.0 | 46.0 | 56.0 | 8 | 89.8 | 81.0 | 86.0 | 69.0 | 24/18/19/16 | -9.5 | 8 | 26 | – | 0 | 0 | 0 |
| medienstratege | 7% | 6% | 40.0 | 35.0 | 44.0 | 3 | 21.5 | 41.0 | 15.0 | 43.0 | 19/11/18/14 | -25.9 | 6 | 32 | Punkte 172 · Partner 14 | 0 | 0 | 0 |
| kommunalpolitiker | 1% | 14% | 38.0 | 34.0 | 44.0 | 0 | 2.5 | 2.0 | 15.0 | 13.0 | 3/8/10/8 | -25.0 | 7 | 22 | Kein Gesetz 124 · Punkte 75 | 0 | 0 | 0 |
| wahlkaempfer | 74% | 73% | 54.0 | 49.0 | 57.0 | 8 | 88.0 | 80.0 | 86.0 | 64.0 | 24/19/19/16 | -4.5 | 10 | 23 | Rücktritt 44 · Partner 8 | 0 | 0 | 0 |
| koalitionsmanager | 96% | 61% | 46.0 | 41.0 | 52.0 | 5 | 71.0 | 67.0 | 86.0 | 58.0 | 22/10/19/18 | -23.5 | 8 | 26 | Punkte 8 | 0 | 0 | 0 |
| allrounder | 3% | 0% | 38.0 | 33.0 | 41.0 | 2 | 23.5 | 33.0 | 36.0 | 38.0 | 16/9/14/13 | -21.8 | 7 | 40 | Punkte 194 | 0 | 0 | 0 |
| agenda_fokus | 100% | 89% | 50.0 | 45.0 | 55.0 | 7 | 86.0 | 78.0 | 100.0 | 61.0 | 24/11/19/17 | -23.5 | 7 | 26 | – | 0 | 0 | 0 |
| vermittlungsprofi | 100% | 34% | 44.0 | 41.0 | 48.0 | 5 | 66.0 | 67.0 | 86.0 | 59.0 | 25/8/19/18 | -29.5 | 4 | 43 | – | 0 | 0 | 0 |
| schuldenmacher | 85% | 31% | 44.0 | 40.0 | 48.0 | 5 | 53.5 | 62.0 | 58.0 | 54.0 | 25/4/21/17 | -45.0 | 5 | 43 | Punkte 29 · Partner 1 | 0 | 0 | 0 |
| historiker | 93% | 5% | 41.0 | 36.0 | 46.0 | 5 | 59.8 | 71.0 | 58.0 | 78.0 | 25/16/19/25 | -17.4 | 4 | 43 | Partner 13 · Punkte 1 | 0 | 0 | 0 |
| stapler | 88% | 35% | 43.0 | 39.0 | 48.0 | 4 | 58.5 | 55.0 | 78.0 | 56.0 | 22/9/20/18 | -32.5 | 8 | 23 | Punkte 24 | 0 | 0 | 0 |
| burst_spieler | 33% | 13% | 40.0 | 35.0 | 45.0 | 2 | 32.8 | 33.0 | 50.0 | 38.0 | 16/10/13/13 | -22.0 | 7 | 29 | Punkte 134 | 0 | 0 | 0 |
| ebenenwechsler | 99% | 57% | 45.0 | 41.0 | 51.0 | 5 | 70.0 | 67.0 | 86.0 | 58.0 | 23/9/20/18 | -29.0 | 8 | 24 | Punkte 3 | 0 | 0 | 0 |

## Ausweichrouten nach Bundesrats-Blockade

> Summen über alle 200 Läufe je Zelle: Route gestartet / am Ende über die Route beschlossen; VA = von der Regierung angerufene Vermittlungsausschüsse.

| Stufe | Strategie | Routen |
|---|---|---|
| 2 | vermittlungsprofi | Städte 0/0 · Länder 0/0 · EU 0/0 · VA 63 |
| 2 | ebenenwechsler | Städte 58/58 · Länder 9/6 · EU 0/0 · VA 12 |
| 3 | ebenenwechsler | Städte 41/41 · Länder 0/0 · EU 0/0 · VA 0 |
| 4 | ebenenwechsler | Städte 35/35 · Länder 0/0 · EU 0/0 · VA 0 |

## Konstellationen, Komplexität 2 (Wahlhürde 42%)

> #466: Jede im Onboarding wählbare Konstellation (Partei-Startpunkt als Ausrichtung, 200 Läufe je Zelle). Strategien wählen Gesetze nach dem Koalitionsvertrags-Profil; fehlen einer Partei Wunschziele der Agenda, füllt die Sim mit wählbaren Zielen auf. Zelle: Gewinnrate (medianer Gesamtscore).

| Konstellation | musterschueler | agenda_fokus | koalitionsmanager | ebenenwechsler | pk_horten | random | häufigster Verlustgrund |
|---|---|---|---|---|---|---|---|
| SDP + LP | 87% (79) | 100% (92) | 80% (71) | 93% (82) | 0% (0) | 17% (13) | Punkte 81 · Partner 1 |
| CDP + LDP | 98% (72) | 100% (68) | 98% (70) | 99% (77) | 0% (12) | 13% (15) | Punkte 11 |
| LDP + CDP | 98% (83) | 100% (68) | 99% (81) | 98% (84) | 0% (14) | 7% (13) | Punkte 13 |
| LP + SDP | 89% (76) | 100% (92) | 88% (71) | 96% (79) | 0% (0) | 13% (14) | Punkte 53 · Partner 2 |
| GP + SDP | 90% (80) | 100% (92) | 90% (76) | 95% (81) | 0% (5) | 25% (22) | Punkte 49 · Partner 2 |

> Verlustgrund: Summe über die aktiven Strategien (ohne pk_horten und random).

<details><summary>Alle Kennzahlen je Konstellation</summary>

### SDP + LP

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| musterschueler | 87% | 55% | 41.5 | 35.0 | 48.0 | 5 | 78.8 | 71.0 | 100.0 | 70.0 | 22/13/23/21 | -21.5 | 8 | 21 | Punkte 25 · Partner 1 | 0 | 0 | 0 |
| agenda_fokus | 100% | 92% | 46.0 | 42.0 | 51.0 | 7 | 92.0 | 75.0 | 100.0 | 72.0 | 24/13/22/21 | -21.5 | 8 | 22 | – | 0 | 0 | 0 |
| koalitionsmanager | 80% | 49% | 41.0 | 33.0 | 48.0 | 4 | 71.0 | 59.0 | 78.0 | 69.0 | 22/13/22/21 | -21.5 | 8 | 25 | Punkte 41 | 0 | 0 | 0 |
| ebenenwechsler | 93% | 60% | 43.0 | 35.0 | 48.0 | 5 | 81.5 | 71.0 | 100.0 | 69.0 | 22/13/23/21 | -21.5 | 7 | 21 | Punkte 15 | 0 | 0 | 0 |
| pk_horten | 0% | 0% | 31.0 | 28.0 | 34.0 | 0 | 0.0 | 2.0 | 15.0 | 13.0 | – | -26.0 | 42 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| random | 17% | 6% | 33.0 | 27.0 | 38.0 | 2 | 13.0 | 29.0 | 15.0 | 34.0 | 16/9/14/13 | -24.0 | 7 | 21 | Punkte 148 · Kein Gesetz 16 · Partner 3 | 0 | 0 | 0 |

### CDP + LDP

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| musterschueler | 98% | 26% | 36.0 | 30.0 | 41.0 | 5 | 72.3 | 75.0 | 78.0 | 83.0 | 25/25/19/21 | 2.5 | 8 | 21 | Punkte 4 | 0 | 0 | 0 |
| agenda_fokus | 100% | 9% | 35.0 | 29.0 | 38.0 | 5 | 67.5 | 75.0 | 78.0 | 84.0 | 25/25/19/21 | 2.0 | 7 | 25 | – | 0 | 0 | 0 |
| koalitionsmanager | 98% | 24% | 35.0 | 31.0 | 41.0 | 5 | 69.8 | 75.0 | 78.0 | 82.0 | 25/25/19/21 | 2.8 | 7 | 25 | Punkte 4 | 0 | 0 | 0 |
| ebenenwechsler | 99% | 23% | 36.0 | 31.0 | 41.0 | 5 | 77.0 | 75.0 | 78.0 | 83.0 | 25/25/19/21 | 4.0 | 8 | 22 | Punkte 3 | 0 | 0 | 0 |
| pk_horten | 0% | 3% | 34.0 | 31.0 | 37.0 | 0 | 11.5 | 2.0 | 58.0 | 13.0 | – | -14.0 | 59 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| random | 13% | 5% | 33.0 | 28.0 | 37.0 | 1 | 15.0 | 16.0 | 35.0 | 29.0 | 13/10/11/13 | -17.0 | 7 | 22 | Punkte 123 · Kein Gesetz 52 | 0 | 0 | 0 |

### LDP + CDP

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| musterschueler | 98% | 35% | 39.0 | 33.0 | 44.0 | 6 | 82.5 | 78.0 | 100.0 | 84.0 | 24/21/21/23 | -5.5 | 7 | 21 | Punkte 5 | 0 | 0 | 0 |
| agenda_fokus | 100% | 6% | 36.0 | 31.0 | 40.0 | 5 | 68.0 | 73.0 | 78.0 | 81.0 | 25/18/21/24 | -15.0 | 7 | 24 | – | 1 | 0 | 0 |
| koalitionsmanager | 99% | 24% | 37.0 | 33.0 | 43.0 | 6 | 80.5 | 78.0 | 100.0 | 82.0 | 24/20/20/23 | -9.0 | 7 | 24 | Punkte 3 | 0 | 0 | 0 |
| ebenenwechsler | 98% | 37% | 39.0 | 34.0 | 44.0 | 6 | 84.0 | 78.0 | 100.0 | 83.0 | 24/21/20/23 | -6.0 | 8 | 21 | Punkte 5 | 0 | 0 | 0 |
| pk_horten | 0% | 2% | 34.0 | 30.0 | 38.0 | 0 | 13.8 | 2.0 | 58.0 | 13.0 | – | -14.0 | 56 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| random | 7% | 4% | 32.0 | 28.0 | 37.0 | 1 | 13.0 | 15.0 | 15.0 | 26.0 | 13/10/11/13 | -17.0 | 7 | 22 | Punkte 133 · Kein Gesetz 54 | 0 | 0 | 0 |

### LP + SDP

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| musterschueler | 89% | 53% | 41.0 | 35.0 | 48.0 | 4 | 76.3 | 57.0 | 85.0 | 69.0 | 22/14/22/22 | -20.5 | 7 | 21 | Punkte 22 · Partner 1 | 0 | 0 | 0 |
| agenda_fokus | 100% | 91% | 47.0 | 42.0 | 51.0 | 7 | 91.5 | 73.0 | 100.0 | 73.0 | 25/14/21/22 | -19.5 | 6 | 22 | – | 0 | 0 | 0 |
| koalitionsmanager | 88% | 49% | 41.0 | 34.0 | 47.0 | 4 | 70.8 | 57.0 | 85.0 | 68.0 | 21/14/21/22 | -19.5 | 8 | 24 | Punkte 24 | 0 | 0 | 0 |
| ebenenwechsler | 96% | 57% | 42.0 | 35.0 | 49.0 | 5 | 79.0 | 70.0 | 100.0 | 68.0 | 22/14/21/22 | -20.5 | 7 | 22 | Punkte 7 · Partner 1 | 0 | 0 | 0 |
| pk_horten | 0% | 0% | 31.0 | 28.0 | 35.0 | 0 | 0.0 | 2.0 | 15.0 | 13.0 | – | -26.0 | 38 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| random | 13% | 3% | 32.5 | 27.0 | 38.0 | 2 | 13.5 | 29.0 | 15.0 | 32.5 | 16/10/13/12 | -23.0 | 8 | 22 | Punkte 140 · Kein Gesetz 32 · Partner 3 | 0 | 0 | 0 |

### GP + SDP

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| musterschueler | 90% | 46% | 39.0 | 33.0 | 45.0 | 5 | 80.3 | 79.0 | 100.0 | 72.0 | 23/16/21/19 | -17.2 | 8 | 21 | Punkte 18 · Partner 2 | 0 | 0 | 0 |
| agenda_fokus | 100% | 70% | 42.0 | 36.0 | 48.0 | 6 | 91.5 | 87.0 | 100.0 | 74.5 | 25/17/21/20 | -14.7 | 7 | 23 | – | 0 | 0 | 0 |
| koalitionsmanager | 90% | 39% | 39.0 | 33.0 | 44.0 | 5 | 75.5 | 79.0 | 85.0 | 72.0 | 22/17/20/19 | -14.0 | 7 | 24 | Punkte 20 | 0 | 0 | 0 |
| ebenenwechsler | 95% | 50% | 40.0 | 34.0 | 44.0 | 5 | 81.0 | 79.0 | 100.0 | 72.0 | 23/17/21/19 | -16.2 | 7 | 21 | Punkte 11 | 0 | 0 | 0 |
| pk_horten | 0% | 3% | 34.0 | 30.0 | 38.0 | 0 | 4.5 | 2.0 | 28.0 | 13.0 | – | -14.0 | 59 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| random | 25% | 13% | 35.0 | 29.0 | 41.0 | 2 | 22.0 | 31.0 | 43.0 | 36.0 | 16/12/14/13 | -15.0 | 7 | 21 | Punkte 128 · Kein Gesetz 23 | 0 | 0 | 0 |

</details>

## Konstellationen, Komplexität 3 (Wahlhürde 43%)

> #466: Jede im Onboarding wählbare Konstellation (Partei-Startpunkt als Ausrichtung, 200 Läufe je Zelle). Strategien wählen Gesetze nach dem Koalitionsvertrags-Profil; fehlen einer Partei Wunschziele der Agenda, füllt die Sim mit wählbaren Zielen auf. Zelle: Gewinnrate (medianer Gesamtscore).

| Konstellation | musterschueler | agenda_fokus | koalitionsmanager | ebenenwechsler | pk_horten | random | häufigster Verlustgrund |
|---|---|---|---|---|---|---|---|
| SDP + LP | 53% (45) | 100% (93) | 75% (67) | 56% (49) | 0% (6) | 13% (18) | Partner 191 · Punkte 43 |
| SDP + GP | 92% (72) | 100% (100) | 97% (75) | 96% (71) | 0% (6) | 19% (23) | Punkte 30 · Rücktritt 3 |
| CDP + LDP | 73% (58) | 100% (90) | 87% (74) | 71% (57) | 0% (13) | 7% (12) | Partner 121 · Punkte 16 · Rücktritt 1 |
| CDP + SDP | 23% (0) | 75% (54) | 26% (0) | 19% (0) | 0% (10) | 11% (12) | Partner 473 · Punkte 41 |
| LDP + CDP | 71% (56) | 95% (76) | 81% (60) | 60% (46) | 0% (14) | 3% (8) | Punkte 158 · Partner 31 · Rücktritt 1 |
| LDP + SDP | 31% (0) | 88% (66) | 78% (55) | 36% (0) | 0% (10) | 2% (6) | Partner 318 · Punkte 19 |
| LP + SDP | 51% (41) | 100% (76) | 76% (59) | 66% (59) | 0% (3) | 5% (12) | Partner 191 · Punkte 26 |
| LP + GP | 96% (81) | 99% (91) | 100% (86) | 99% (83) | 0% (7) | 9% (10) | Partner 8 · Rücktritt 3 · Punkte 2 |
| GP + SDP | 85% (65) | 98% (82) | 91% (72) | 80% (61) | 0% (7) | 14% (16) | Punkte 68 · Partner 23 · Rücktritt 4 |
| GP + LP | 44% (0) | 99% (97) | 42% (0) | 41% (0) | 0% (6) | 12% (13) | Partner 344 · Punkte 6 |

> Verlustgrund: Summe über die aktiven Strategien (ohne pk_horten und random).

<details><summary>Alle Kennzahlen je Konstellation</summary>

### SDP + LP

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| musterschueler | 53% | 39% | 45.0 | 40.0 | 51.0 | 5 | 45.0 | 45.0 | 28.0 | 57.5 | 22/14/22/21 | -20.5 | 8 | 24 | Partner 85 · Punkte 10 | 0 | 0 | 0 |
| agenda_fokus | 100% | 95% | 50.0 | 43.0 | 55.0 | 6 | 93.0 | 75.0 | 85.0 | 75.0 | 24/16/21/21 | -13.5 | 7 | 26 | – | 0 | 0 | 0 |
| koalitionsmanager | 75% | 66% | 46.0 | 39.0 | 52.0 | 5 | 66.8 | 57.0 | 57.0 | 68.0 | 21/16/22/21 | -15.5 | 8 | 27 | Partner 30 · Punkte 21 | 0 | 0 | 0 |
| ebenenwechsler | 56% | 43% | 45.0 | 40.0 | 52.0 | 5 | 48.8 | 53.0 | 42.0 | 59.5 | 21/14/22/21 | -19.5 | 7 | 24 | Partner 76 · Punkte 12 | 0 | 0 | 0 |
| pk_horten | 0% | 14% | 37.0 | 35.0 | 41.0 | 0 | 6.0 | 2.0 | 21.5 | 13.0 | – | -14.0 | 32 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| random | 13% | 14% | 37.0 | 32.0 | 42.0 | 1 | 18.0 | 16.0 | 28.0 | 29.0 | 13/10/13/13 | -17.0 | 5 | 29 | Punkte 140 · Kein Gesetz 30 · Partner 5 | 1 | 0 | 0 |

### SDP + GP

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| musterschueler | 92% | 67% | 44.5 | 39.0 | 51.0 | 5 | 71.5 | 75.0 | 66.0 | 70.0 | 22/16/21/19 | -15.8 | 7 | 25 | Punkte 15 · Rücktritt 1 | 0 | 0 | 0 |
| agenda_fokus | 100% | 99% | 49.0 | 44.0 | 53.0 | 8 | 100.0 | 88.0 | 100.0 | 75.0 | 24/18/20/20 | -11.4 | 8 | 25 | Rücktritt 1 | 0 | 0 | 0 |
| koalitionsmanager | 97% | 83% | 46.0 | 40.0 | 53.0 | 5 | 74.8 | 77.0 | 66.0 | 71.0 | 23/18/21/19 | -11.4 | 7 | 26 | Punkte 7 | 0 | 0 | 0 |
| ebenenwechsler | 96% | 68% | 44.0 | 40.0 | 51.0 | 5 | 70.8 | 77.0 | 66.0 | 70.0 | 22/17/21/19 | -15.2 | 9 | 25 | Punkte 8 · Rücktritt 1 | 0 | 0 | 0 |
| pk_horten | 0% | 14% | 38.0 | 35.0 | 41.0 | 0 | 5.5 | 2.0 | 23.0 | 13.0 | – | -14.0 | 38 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| random | 19% | 18% | 38.0 | 33.0 | 43.0 | 2 | 22.8 | 28.0 | 23.0 | 33.0 | 16/11/13/11 | -15.3 | 6 | 29 | Punkte 133 · Kein Gesetz 29 | 1 | 0 | 0 |

### CDP + LDP

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| musterschueler | 73% | 26% | 40.0 | 35.0 | 45.0 | 5 | 58.0 | 75.0 | 43.0 | 79.0 | 24/25/19/21 | 3.0 | 7 | 26 | Partner 46 · Punkte 7 · Rücktritt 1 | 0 | 0 | 0 |
| agenda_fokus | 100% | 71% | 42.0 | 36.0 | 47.0 | 6 | 90.3 | 83.0 | 85.0 | 84.5 | 25/25/19/21 | 12.5 | 7 | 27 | – | 3 | 0 | 0 |
| koalitionsmanager | 87% | 47% | 40.0 | 34.0 | 46.0 | 6 | 74.0 | 79.0 | 57.0 | 84.0 | 25/25/19/21 | 5.5 | 6 | 28 | Partner 24 · Punkte 2 | 0 | 0 | 0 |
| ebenenwechsler | 71% | 21% | 40.0 | 35.0 | 47.0 | 5 | 57.0 | 75.0 | 43.0 | 79.0 | 24/25/19/21 | 3.0 | 7 | 25 | Partner 51 · Punkte 7 | 0 | 0 | 0 |
| pk_horten | 0% | 14% | 38.0 | 36.0 | 41.0 | 0 | 12.5 | 2.0 | 43.0 | 13.0 | – | -14.0 | 39 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| random | 7% | 9% | 35.0 | 30.0 | 40.0 | 1 | 12.0 | 15.0 | 21.5 | 25.0 | 13/9/11/13 | -16.0 | 5 | 31 | Punkte 117 · Kein Gesetz 68 · Partner 2 | 1 | 0 | 0 |

### CDP + SDP

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| musterschueler | 23% | 6% | 44.0 | 39.0 | 48.0 | 4 | 0.0 | 0.0 | 0.0 | 0.0 | 21/20/20/17 | -9.5 | 10 | 16 | Partner 142 · Punkte 12 | 0 | 0 | 0 |
| agenda_fokus | 75% | 24% | 40.0 | 34.0 | 45.0 | 4 | 54.0 | 56.0 | 49.0 | 71.0 | 22/21/21/17 | -7.5 | 7 | 31 | Partner 36 · Punkte 14 | 0 | 0 | 0 |
| koalitionsmanager | 26% | 16% | 45.0 | 40.0 | 48.0 | 5 | 0.0 | 0.0 | 0.0 | 0.0 | 22/22/19/17 | -4.5 | 8 | 21 | Partner 138 · Punkte 10 | 0 | 0 | 0 |
| ebenenwechsler | 19% | 10% | 45.0 | 40.0 | 48.0 | 4 | 0.0 | 0.0 | 0.0 | 0.0 | 22/20/20/18 | -8.5 | 9 | 16 | Partner 157 · Punkte 5 | 0 | 0 | 0 |
| pk_horten | 0% | 19% | 38.0 | 35.0 | 42.0 | 0 | 10.0 | 2.0 | 32.0 | 13.0 | – | -14.0 | 39 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| random | 11% | 14% | 38.0 | 32.0 | 44.0 | 1 | 12.0 | 15.0 | 23.0 | 26.0 | 16/10/11/13 | -16.0 | 5 | 28 | Punkte 104 · Partner 53 · Kein Gesetz 22 | 1 | 0 | 0 |

### LDP + CDP

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| musterschueler | 71% | 27% | 40.0 | 34.0 | 44.0 | 4 | 55.5 | 57.0 | 57.0 | 75.0 | 22/18/20/23 | -12.0 | 7 | 26 | Punkte 47 · Partner 11 · Rücktritt 1 | 0 | 0 | 0 |
| agenda_fokus | 95% | 35% | 40.0 | 35.0 | 46.0 | 5 | 75.5 | 75.0 | 85.0 | 82.0 | 24/20/20/24 | -7.0 | 7 | 28 | Punkte 11 | 0 | 0 | 0 |
| koalitionsmanager | 81% | 26% | 40.0 | 35.0 | 45.0 | 5 | 59.5 | 65.0 | 57.0 | 77.0 | 22/19/20/24 | -12.0 | 7 | 28 | Punkte 24 · Partner 15 | 0 | 0 | 0 |
| ebenenwechsler | 60% | 20% | 39.0 | 32.0 | 43.0 | 4 | 46.0 | 57.0 | 42.5 | 69.0 | 19/17/19/23 | -13.0 | 7 | 27 | Punkte 76 · Partner 5 | 0 | 0 | 0 |
| pk_horten | 0% | 19% | 38.0 | 36.0 | 42.0 | 0 | 14.0 | 2.0 | 43.0 | 13.0 | – | -14.0 | 40 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| random | 3% | 7% | 36.0 | 30.0 | 41.0 | 1 | 8.0 | 2.0 | 15.0 | 13.0 | 13/10/11/13 | -16.0 | 5 | 30 | Punkte 91 · Kein Gesetz 88 · Partner 16 | 1 | 0 | 0 |

### LDP + SDP

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| musterschueler | 31% | 6% | 41.0 | 37.0 | 45.0 | 4 | 0.0 | 0.0 | 0.0 | 0.0 | 22/21/20/21 | -10.4 | 8 | 19 | Partner 134 · Punkte 5 | 0 | 0 | 0 |
| agenda_fokus | 88% | 31% | 40.0 | 34.0 | 44.0 | 4 | 65.8 | 54.0 | 74.0 | 80.0 | 22/23/19/21 | -2.9 | 7 | 31 | Partner 23 · Punkte 1 | 0 | 0 | 0 |
| koalitionsmanager | 78% | 29% | 40.0 | 34.0 | 45.0 | 4 | 54.5 | 54.0 | 49.0 | 77.0 | 22/22/19/21 | -4.9 | 7 | 28 | Partner 40 · Punkte 5 | 0 | 0 | 0 |
| ebenenwechsler | 36% | 9% | 41.0 | 36.0 | 45.0 | 4 | 0.0 | 0.0 | 0.0 | 0.0 | 22/20/20/21 | -10.4 | 8 | 20 | Partner 121 · Punkte 8 | 0 | 0 | 0 |
| pk_horten | 0% | 20% | 39.0 | 35.0 | 42.0 | 0 | 10.0 | 2.0 | 32.0 | 13.0 | – | -13.0 | 37 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| random | 2% | 5% | 37.0 | 31.0 | 41.0 | 1 | 5.5 | 14.5 | 15.0 | 20.5 | 13/9/10/13 | -17.0 | 5 | 28 | Punkte 98 · Kein Gesetz 59 · Partner 39 | 1 | 0 | 0 |

### LP + SDP

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| musterschueler | 51% | 37% | 45.0 | 39.0 | 50.0 | 4 | 40.8 | 44.0 | 40.0 | 53.0 | 22/16/21/21 | -19.5 | 9 | 23 | Partner 88 · Punkte 11 | 0 | 0 | 0 |
| agenda_fokus | 100% | 80% | 45.0 | 40.0 | 51.0 | 4 | 76.3 | 57.0 | 74.0 | 74.0 | 22/18/20/21 | -15.5 | 7 | 29 | – | 0 | 0 | 0 |
| koalitionsmanager | 76% | 53% | 44.0 | 39.0 | 49.0 | 4 | 58.5 | 57.0 | 53.0 | 69.0 | 22/16/20/21 | -17.5 | 7 | 27 | Partner 38 · Punkte 11 | 0 | 0 | 0 |
| ebenenwechsler | 66% | 47% | 46.0 | 40.0 | 50.0 | 4 | 58.8 | 57.0 | 57.0 | 67.0 | 22/16/21/21 | -18.5 | 8 | 24 | Partner 65 · Punkte 4 | 0 | 0 | 0 |
| pk_horten | 0% | 11% | 37.0 | 34.0 | 41.0 | 0 | 2.5 | 2.0 | 15.0 | 13.0 | – | -19.0 | 24 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| random | 5% | 8% | 36.0 | 30.0 | 41.0 | 1 | 12.0 | 15.5 | 23.0 | 27.0 | 13/10/12/13 | -21.0 | 5 | 30 | Punkte 138 · Kein Gesetz 44 · Partner 8 | 1 | 0 | 0 |

### LP + GP

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| musterschueler | 96% | 75% | 45.0 | 40.0 | 52.0 | 6 | 81.0 | 74.0 | 91.0 | 67.0 | 24/15/20/18 | -17.5 | 7 | 25 | Partner 5 · Punkte 2 · Rücktritt 1 | 0 | 0 | 0 |
| agenda_fokus | 99% | 94% | 49.0 | 44.0 | 53.0 | 7 | 90.8 | 73.0 | 100.0 | 67.0 | 25/13/19/19 | -16.0 | 7 | 25 | Partner 2 | 0 | 0 | 0 |
| koalitionsmanager | 100% | 94% | 47.0 | 42.0 | 53.0 | 6 | 85.5 | 74.0 | 91.0 | 69.0 | 24/17/19/18 | -12.0 | 7 | 27 | – | 0 | 0 | 0 |
| ebenenwechsler | 99% | 83% | 46.0 | 41.0 | 50.0 | 6 | 82.8 | 74.0 | 91.0 | 67.5 | 24/15/20/18 | -17.0 | 7 | 24 | Rücktritt 2 · Partner 1 | 0 | 0 | 0 |
| pk_horten | 0% | 18% | 38.0 | 35.0 | 42.0 | 0 | 7.0 | 2.0 | 23.0 | 13.0 | – | -14.0 | 36 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| random | 9% | 12% | 36.0 | 31.0 | 42.0 | 1 | 10.0 | 15.0 | 15.0 | 25.0 | 13/10/11/9 | -15.9 | 5 | 29 | Punkte 112 · Kein Gesetz 56 · Partner 14 | 1 | 0 | 0 |

### GP + SDP

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| musterschueler | 85% | 52% | 43.0 | 38.0 | 48.0 | 5 | 65.3 | 79.0 | 57.0 | 68.0 | 22/15/20/19 | -18.5 | 8 | 25 | Punkte 17 · Partner 11 · Rücktritt 2 | 0 | 0 | 0 |
| agenda_fokus | 98% | 67% | 44.0 | 38.0 | 49.0 | 5 | 82.0 | 79.0 | 83.0 | 72.0 | 25/17/20/19 | -15.7 | 7 | 30 | Partner 5 | 0 | 0 | 0 |
| koalitionsmanager | 91% | 69% | 44.0 | 38.0 | 48.0 | 5 | 71.5 | 79.0 | 66.0 | 70.0 | 23/17/19/19 | -14.2 | 7 | 27 | Punkte 19 | 0 | 0 | 0 |
| ebenenwechsler | 80% | 44% | 42.0 | 36.0 | 48.0 | 4 | 61.0 | 61.0 | 57.0 | 67.0 | 22/15/20/19 | -17.7 | 8 | 25 | Punkte 32 · Partner 7 · Rücktritt 2 | 0 | 0 | 0 |
| pk_horten | 0% | 19% | 38.0 | 35.0 | 41.0 | 0 | 7.0 | 2.0 | 23.0 | 13.0 | – | -14.0 | 39 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| random | 14% | 15% | 37.0 | 32.0 | 42.0 | 1 | 16.0 | 16.0 | 23.0 | 29.0 | 16/10/12/12 | -15.8 | 5 | 29 | Punkte 143 · Kein Gesetz 24 · Partner 5 | 0 | 0 | 0 |

### GP + LP

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| musterschueler | 44% | 43% | 46.0 | 41.0 | 50.0 | 5 | 0.0 | 0.0 | 0.0 | 0.0 | 22/16/21/24 | -16.0 | 9 | 19 | Partner 111 · Punkte 1 | 0 | 0 | 0 |
| agenda_fokus | 99% | 98% | 47.0 | 42.0 | 53.0 | 6 | 97.3 | 75.0 | 100.0 | 77.0 | 24/16/21/23 | -12.5 | 8 | 26 | Partner 3 | 0 | 0 | 0 |
| koalitionsmanager | 42% | 42% | 46.0 | 41.0 | 50.0 | 5 | 0.0 | 0.0 | 0.0 | 0.0 | 21/18/21/23 | -13.0 | 8 | 24 | Partner 111 · Punkte 5 | 0 | 0 | 0 |
| ebenenwechsler | 41% | 37% | 47.0 | 42.0 | 51.0 | 5 | 0.0 | 0.0 | 0.0 | 0.0 | 22/15/21/24 | -17.5 | 9 | 19 | Partner 119 | 0 | 0 | 0 |
| pk_horten | 0% | 12% | 38.0 | 35.0 | 41.0 | 0 | 5.5 | 2.0 | 15.0 | 13.0 | – | -14.0 | 40 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| random | 12% | 14% | 38.0 | 32.0 | 43.0 | 1 | 13.0 | 15.0 | 15.0 | 25.0 | 16/10/12/12 | -16.0 | 5 | 29 | Punkte 110 · Kein Gesetz 34 · Partner 32 | 1 | 0 | 0 |

</details>

## Konstellationen, Komplexität 4 (Wahlhürde 44%)

> #466: Jede im Onboarding wählbare Konstellation (Partei-Startpunkt als Ausrichtung, 200 Läufe je Zelle). Strategien wählen Gesetze nach dem Koalitionsvertrags-Profil; fehlen einer Partei Wunschziele der Agenda, füllt die Sim mit wählbaren Zielen auf. Zelle: Gewinnrate (medianer Gesamtscore).

| Konstellation | musterschueler | agenda_fokus | koalitionsmanager | ebenenwechsler | pk_horten | random | häufigster Verlustgrund |
|---|---|---|---|---|---|---|---|
| SDP + LP | 51% (41) | 100% (92) | 73% (61) | 57% (48) | 0% (3) | 12% (15) | Partner 189 · Punkte 51 |
| SDP + GP | 89% (65) | 100% (91) | 94% (65) | 93% (65) | 0% (4) | 14% (18) | Punkte 42 · Rücktritt 5 · Partner 2 |
| CDP + LDP | 74% (57) | 100% (84) | 95% (72) | 84% (59) | 0% (11) | 6% (8) | Partner 61 · Punkte 32 · Rücktritt 2 |
| CDP + SDP | 22% (0) | 72% (54) | 31% (0) | 26% (0) | 0% (10) | 9% (13) | Partner 439 · Punkte 62 |
| LDP + CDP | 67% (54) | 87% (66) | 69% (54) | 53% (41) | 0% (9) | 3% (5) | Punkte 226 · Partner 23 |
| LDP + SDP | 45% (35) | 90% (62) | 81% (55) | 51% (40) | 0% (12) | 4% (7) | Partner 212 · Punkte 56 |
| LP + SDP | 49% (37) | 100% (71) | 88% (63) | 61% (55) | 0% (0) | 3% (6) | Partner 182 · Punkte 22 · Rücktritt 2 |
| LP + GP | 92% (75) | 99% (81) | 100% (76) | 100% (76) | 0% (4) | 3% (7) | Partner 8 · Rücktritt 7 · Punkte 6 |
| GP + SDP | 87% (65) | 99% (75) | 91% (67) | 82% (64) | 0% (5) | 12% (16) | Punkte 59 · Partner 21 · Rücktritt 5 |
| GP + LP | 37% (0) | 100% (95) | 57% (61) | 44% (0) | 0% (4) | 5% (10) | Partner 318 · Punkte 6 |

> Verlustgrund: Summe über die aktiven Strategien (ohne pk_horten und random).

<details><summary>Alle Kennzahlen je Konstellation</summary>

### SDP + LP

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| musterschueler | 51% | 30% | 46.5 | 42.0 | 53.0 | 5 | 41.3 | 45.0 | 28.0 | 50.0 | 22/11/22/21 | -27.5 | 9 | 23 | Partner 89 · Punkte 10 | 0 | 0 | 0 |
| agenda_fokus | 100% | 91% | 51.0 | 45.0 | 56.0 | 6 | 92.0 | 77.0 | 85.0 | 69.0 | 24/12/21/21 | -26.2 | 8 | 24 | – | 0 | 0 | 0 |
| koalitionsmanager | 73% | 53% | 47.0 | 41.0 | 53.0 | 5 | 60.8 | 57.0 | 57.0 | 61.0 | 22/11/22/21 | -27.0 | 8 | 25 | Partner 31 · Punkte 24 | 0 | 0 | 0 |
| ebenenwechsler | 57% | 36% | 47.0 | 40.0 | 53.0 | 5 | 47.8 | 55.0 | 43.0 | 58.0 | 22/10/22/21 | -27.0 | 9 | 24 | Partner 69 · Punkte 17 | 0 | 0 | 0 |
| pk_horten | 0% | 9% | 38.0 | 34.0 | 42.0 | 0 | 2.5 | 2.0 | 15.0 | 13.0 | – | -30.0 | 42 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| random | 12% | 9% | 38.0 | 34.0 | 44.0 | 2 | 15.3 | 29.0 | 28.0 | 30.5 | 16/8/13/13 | -26.4 | 6 | 28 | Punkte 151 · Kein Gesetz 25 · Partner 1 | 1 | 0 | 0 |

### SDP + GP

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| musterschueler | 89% | 60% | 46.0 | 40.0 | 52.0 | 5 | 64.8 | 77.0 | 58.0 | 63.0 | 23/12/21/19 | -27.4 | 8 | 24 | Punkte 18 · Rücktritt 3 · Partner 2 | 0 | 0 | 0 |
| agenda_fokus | 100% | 76% | 47.5 | 42.0 | 51.0 | 6 | 90.5 | 87.0 | 93.0 | 68.0 | 25/13/20/20 | -24.9 | 8 | 28 | – | 0 | 0 | 0 |
| koalitionsmanager | 94% | 67% | 46.0 | 41.0 | 53.0 | 5 | 65.3 | 75.0 | 58.0 | 65.0 | 22/14/21/19 | -21.1 | 8 | 26 | Punkte 12 | 0 | 0 | 0 |
| ebenenwechsler | 93% | 63% | 46.0 | 41.0 | 51.0 | 5 | 65.3 | 77.0 | 58.0 | 65.0 | 23/13/21/19 | -26.0 | 7 | 24 | Punkte 12 · Rücktritt 2 | 0 | 0 | 0 |
| pk_horten | 0% | 9% | 38.0 | 35.0 | 42.0 | 0 | 4.0 | 2.0 | 15.0 | 13.0 | – | -29.0 | 43 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| random | 14% | 9% | 39.0 | 35.0 | 43.0 | 2 | 18.3 | 29.0 | 22.0 | 30.5 | 16/8/13/13 | -27.0 | 6 | 29 | Punkte 143 · Kein Gesetz 28 | 1 | 0 | 0 |

### CDP + LDP

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| musterschueler | 74% | 16% | 41.0 | 37.0 | 46.0 | 5 | 57.0 | 75.0 | 57.0 | 75.0 | 24/22/19/21 | -6.0 | 7 | 24 | Partner 33 · Punkte 17 · Rücktritt 2 | 0 | 0 | 0 |
| agenda_fokus | 100% | 58% | 43.0 | 38.0 | 48.0 | 6 | 84.0 | 80.0 | 85.0 | 84.0 | 25/24/19/21 | 4.5 | 8 | 25 | – | 5 | 0 | 0 |
| koalitionsmanager | 95% | 38% | 42.0 | 36.0 | 46.0 | 6 | 71.8 | 80.0 | 70.0 | 80.0 | 25/22/19/21 | -3.3 | 7 | 27 | Partner 8 · Punkte 3 | 0 | 0 | 0 |
| ebenenwechsler | 84% | 21% | 41.0 | 36.0 | 45.0 | 5 | 59.0 | 75.0 | 57.0 | 75.0 | 24/22/19/21 | -6.0 | 8 | 24 | Partner 20 · Punkte 12 | 0 | 0 | 0 |
| pk_horten | 0% | 14% | 39.0 | 35.0 | 42.0 | 0 | 10.8 | 2.0 | 28.0 | 13.0 | – | -30.0 | 41 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| random | 6% | 3% | 37.0 | 32.0 | 41.0 | 1 | 8.0 | 15.0 | 28.0 | 24.0 | 13/7/11/13 | -29.0 | 6 | 30 | Punkte 120 · Kein Gesetz 66 · Partner 3 | 1 | 0 | 0 |

### CDP + SDP

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| musterschueler | 22% | 6% | 46.0 | 40.0 | 48.0 | 4 | 0.0 | 0.0 | 0.0 | 0.0 | 22/16/20/18 | -12.5 | 8 | 17 | Partner 145 · Punkte 11 | 0 | 0 | 0 |
| agenda_fokus | 72% | 14% | 42.0 | 37.0 | 47.0 | 4 | 54.3 | 56.0 | 58.0 | 65.5 | 22/17/21/17 | -13.5 | 7 | 30 | Punkte 30 · Partner 27 | 0 | 0 | 0 |
| koalitionsmanager | 31% | 8% | 45.0 | 40.0 | 48.0 | 4 | 0.0 | 0.0 | 0.0 | 0.0 | 22/16/20/17 | -10.5 | 8 | 21 | Partner 125 · Punkte 14 | 0 | 0 | 0 |
| ebenenwechsler | 26% | 6% | 45.0 | 40.0 | 48.0 | 4 | 0.0 | 0.0 | 0.0 | 0.0 | 22/17/20/18 | -14.5 | 9 | 17 | Partner 142 · Punkte 7 | 0 | 0 | 0 |
| pk_horten | 0% | 12% | 38.5 | 36.0 | 42.0 | 0 | 9.5 | 2.0 | 28.0 | 13.0 | – | -27.0 | 43 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| random | 9% | 7% | 39.0 | 35.0 | 44.0 | 2 | 13.0 | 15.0 | 28.0 | 26.0 | 16/8/12/13 | -25.0 | 6 | 27 | Punkte 121 · Partner 37 · Kein Gesetz 24 | 1 | 0 | 0 |

### LDP + CDP

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| musterschueler | 67% | 19% | 41.0 | 36.0 | 46.0 | 4 | 53.5 | 57.0 | 57.0 | 70.0 | 22/15/20/23 | -20.0 | 8 | 25 | Punkte 64 · Partner 2 | 1 | 0 | 0 |
| agenda_fokus | 87% | 13% | 42.0 | 36.0 | 46.0 | 5 | 66.0 | 75.0 | 70.0 | 75.0 | 24/16/20/24 | -20.0 | 7 | 25 | Punkte 21 · Partner 6 | 3 | 0 | 0 |
| koalitionsmanager | 69% | 5% | 40.0 | 36.0 | 44.0 | 5 | 54.0 | 64.0 | 57.0 | 71.0 | 22/14/20/24 | -23.0 | 7 | 27 | Punkte 51 · Partner 11 | 1 | 0 | 0 |
| ebenenwechsler | 53% | 10% | 40.0 | 35.0 | 44.0 | 4 | 41.3 | 57.0 | 43.0 | 60.0 | 19/12/18/23 | -25.5 | 8 | 25 | Punkte 90 · Partner 4 | 0 | 0 | 0 |
| pk_horten | 0% | 9% | 39.0 | 36.0 | 42.0 | 0 | 9.0 | 2.0 | 28.0 | 13.0 | – | -31.0 | 45 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| random | 3% | 2% | 38.0 | 33.0 | 42.0 | 0 | 5.0 | 2.0 | 15.0 | 13.0 | 13/8/11/13 | -25.0 | 5 | 29 | Kein Gesetz 90 · Punkte 81 · Partner 23 | 1 | 0 | 0 |

### LDP + SDP

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| musterschueler | 45% | 3% | 42.0 | 38.0 | 46.0 | 4 | 35.3 | 43.0 | 36.0 | 58.0 | 22/17/20/21 | -16.5 | 8 | 22 | Partner 94 · Punkte 17 | 0 | 0 | 0 |
| agenda_fokus | 90% | 11% | 41.0 | 36.0 | 45.0 | 4 | 62.0 | 54.0 | 71.0 | 75.0 | 22/19/19/21 | -12.7 | 7 | 31 | Partner 12 · Punkte 8 | 0 | 0 | 0 |
| koalitionsmanager | 81% | 14% | 41.5 | 36.0 | 46.0 | 4 | 54.8 | 54.0 | 64.0 | 72.0 | 22/18/19/21 | -13.4 | 7 | 26 | Punkte 20 · Partner 19 | 0 | 0 | 0 |
| ebenenwechsler | 51% | 6% | 42.0 | 37.0 | 46.0 | 4 | 40.3 | 54.0 | 36.0 | 62.5 | 22/17/20/21 | -17.4 | 8 | 23 | Partner 87 · Punkte 11 | 0 | 0 | 0 |
| pk_horten | 0% | 13% | 39.0 | 36.0 | 42.0 | 0 | 12.0 | 2.0 | 35.5 | 13.0 | – | -30.0 | 46 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| random | 4% | 2% | 38.0 | 32.0 | 42.0 | 1 | 6.8 | 15.0 | 22.0 | 21.5 | 13/8/11/13 | -25.0 | 6 | 29 | Punkte 106 · Kein Gesetz 56 · Partner 30 | 1 | 0 | 0 |

### LP + SDP

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| musterschueler | 49% | 26% | 47.0 | 42.0 | 52.0 | 4 | 36.8 | 44.0 | 36.0 | 47.0 | 22/11/21/21 | -25.5 | 9 | 22 | Partner 93 · Punkte 9 · Rücktritt 1 | 0 | 0 | 0 |
| agenda_fokus | 100% | 59% | 46.0 | 40.0 | 51.0 | 4 | 70.8 | 57.0 | 78.0 | 68.5 | 22/13/20/21 | -25.5 | 7 | 28 | Punkte 1 | 0 | 0 | 0 |
| koalitionsmanager | 88% | 52% | 46.0 | 42.0 | 51.0 | 4 | 62.5 | 57.0 | 64.0 | 64.0 | 22/12/20/21 | -29.5 | 7 | 26 | Partner 15 · Punkte 9 | 0 | 0 | 0 |
| ebenenwechsler | 61% | 35% | 47.0 | 42.0 | 52.0 | 5 | 54.5 | 55.0 | 49.0 | 61.0 | 22/12/21/21 | -25.5 | 9 | 23 | Partner 74 · Punkte 3 · Rücktritt 1 | 0 | 0 | 0 |
| pk_horten | 0% | 5% | 37.0 | 33.0 | 40.0 | 0 | 0.0 | 2.0 | 15.0 | 13.0 | – | -31.0 | 29 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| random | 3% | 3% | 36.0 | 31.0 | 41.0 | 1 | 6.0 | 15.0 | 15.0 | 24.0 | 16/7/12/11 | -30.7 | 5 | 29 | Punkte 135 · Kein Gesetz 50 · Partner 9 | 1 | 0 | 0 |

### LP + GP

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| musterschueler | 92% | 72% | 47.0 | 42.0 | 52.0 | 6 | 74.8 | 74.0 | 78.0 | 63.0 | 24/12/20/18 | -24.5 | 7 | 24 | Partner 7 · Rücktritt 6 · Punkte 3 | 0 | 0 | 0 |
| agenda_fokus | 99% | 69% | 48.0 | 42.0 | 53.0 | 7 | 80.8 | 73.0 | 100.0 | 61.0 | 25/9/19/19 | -28.5 | 7 | 27 | Punkte 2 · Partner 1 | 0 | 0 | 0 |
| koalitionsmanager | 100% | 81% | 49.0 | 44.0 | 53.0 | 6 | 76.0 | 74.0 | 78.0 | 63.0 | 24/13/19/18 | -22.8 | 7 | 25 | Punkte 1 | 0 | 0 | 0 |
| ebenenwechsler | 100% | 78% | 48.0 | 42.0 | 52.0 | 6 | 75.5 | 74.0 | 78.0 | 62.0 | 24/11/20/18 | -28.0 | 8 | 23 | Rücktritt 1 | 0 | 0 | 0 |
| pk_horten | 0% | 14% | 38.0 | 35.0 | 43.0 | 0 | 4.0 | 2.0 | 15.0 | 13.0 | – | -29.0 | 45 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| random | 3% | 4% | 38.0 | 32.0 | 42.0 | 1 | 7.0 | 15.0 | 15.0 | 23.0 | 13/7/11/9 | -28.4 | 6 | 29 | Punkte 135 · Kein Gesetz 53 · Partner 7 | 1 | 0 | 0 |

### GP + SDP

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| musterschueler | 87% | 43% | 44.0 | 39.0 | 49.0 | 5 | 65.0 | 79.0 | 64.0 | 62.0 | 23/12/20/19 | -26.9 | 8 | 24 | Punkte 15 · Partner 8 · Rücktritt 3 | 0 | 0 | 0 |
| agenda_fokus | 99% | 50% | 44.0 | 40.0 | 50.0 | 5 | 74.5 | 79.0 | 86.0 | 67.0 | 25/13/20/19 | -26.7 | 8 | 30 | Partner 3 | 0 | 0 | 0 |
| koalitionsmanager | 91% | 52% | 45.0 | 40.0 | 49.0 | 5 | 67.0 | 79.0 | 72.0 | 63.0 | 22/13/20/19 | -24.2 | 8 | 26 | Punkte 18 · Partner 1 | 0 | 0 | 0 |
| ebenenwechsler | 82% | 42% | 44.0 | 38.0 | 49.0 | 5 | 63.8 | 79.0 | 64.0 | 61.0 | 23/11/20/19 | -30.1 | 8 | 25 | Punkte 26 · Partner 9 · Rücktritt 2 | 0 | 0 | 0 |
| pk_horten | 0% | 9% | 38.0 | 35.0 | 42.0 | 0 | 5.0 | 2.0 | 28.0 | 13.0 | – | -32.0 | 45 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| random | 12% | 8% | 39.0 | 34.0 | 44.0 | 2 | 16.0 | 21.0 | 25.0 | 29.0 | 16/8/12/12 | -26.1 | 6 | 28 | Punkte 143 · Kein Gesetz 27 · Partner 6 | 1 | 0 | 0 |

### GP + LP

| Strategie | Gewinnrate | Wahlhürde | Prognose (med) | p10 | p90 | Gesetze | Gesamt | Bilanz | Agenda | Urteil | W/S/L/K | Saldo | PK-Ende | PK<10 (Mon.) | Verlustgrund | Hänger (Mon.) | Crashes | EngErr |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| musterschueler | 37% | 33% | 48.0 | 42.0 | 51.0 | 5 | 0.0 | 0.0 | 0.0 | 0.0 | 23/11/21/24 | -21.5 | 11 | 18 | Partner 126 | 0 | 0 | 0 |
| agenda_fokus | 100% | 97% | 50.0 | 44.0 | 53.0 | 6 | 95.0 | 75.0 | 100.0 | 72.0 | 24/13/21/23 | -22.5 | 8 | 25 | – | 0 | 0 | 0 |
| koalitionsmanager | 57% | 54% | 47.0 | 42.0 | 52.0 | 5 | 60.5 | 47.0 | 57.0 | 59.0 | 22/12/21/24 | -22.8 | 9 | 24 | Partner 80 · Punkte 6 | 0 | 0 | 0 |
| ebenenwechsler | 44% | 39% | 48.0 | 42.0 | 52.0 | 5 | 0.0 | 0.0 | 0.0 | 0.0 | 22/10/21/24 | -22.0 | 9 | 19 | Partner 112 | 0 | 0 | 0 |
| pk_horten | 0% | 6% | 38.0 | 35.0 | 42.0 | 0 | 4.0 | 2.0 | 15.0 | 13.0 | – | -30.0 | 44 | 0 | Kein Gesetz 200 | 0 | 0 | 0 |
| random | 5% | 4% | 38.5 | 33.0 | 43.0 | 1 | 10.3 | 15.0 | 15.0 | 24.0 | 13/8/11/12 | -26.0 | 6 | 28 | Punkte 131 · Kein Gesetz 30 · Partner 29 | 1 | 0 | 0 |

</details>

