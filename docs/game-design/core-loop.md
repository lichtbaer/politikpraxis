# Core Loop

---

## Ablauf

```
Agenda setzen
    ↓
Koalition pflegen / Charaktere managen
    ↓
Gesetz einbringen → Abstimmung
    ↓
Erfolg: Effekte mit Lag (3–8 Monate)
Scheitern: Ebenenwechsel wählen
    ↓
Random Events reagieren (pausieren Spiel, fordern Entscheidung)
    ↓
Monat +1
    ↓
Monat 48: Wahl → Spielziel-Auswertung (Dreipfeiler ≥ 40 Punkte; Wahlergebnis gibt Bonus/Malus von bis zu ±15 Punkten)
```

---

## Zeitstruktur

Echtzeit mit Pause. 1 Spieltick = 1 Monat. Geschwindigkeiten: Pause / 1× (2 Sek/Monat) / 2× (1 Sek/Monat). Events pausieren automatisch.

„Weiter bis zum nächsten Ereignis" (Taste F) lässt die Zeit beschleunigt laufen und hält automatisch an, sobald ein Event, eine anstehende Bundesratsabstimmung, eine Misstrauensvotum-Warnung oder (falls aktiviert) die Monatszusammenfassung ansteht.

---

## Sieg- und Niederlage-Bedingungen

**Primäres Siegkriterium — Legislaturbilanz (`legislaturErfolg`):**
Das Spiel endet mit einem Sieg wenn `spielziel.gesamtpunkte ≥ 40` (Skala 0–100):

| Pfeiler | Gewicht | Basis |
|---------|---------|-------|
| Legislatur-Bilanz | 30 % | 10+ KPI-Metriken (Gesetze, Budget, Koalition …) |
| Agenda | 35 % | Ampelwert eigener + Koalitionsziele (grün=100, gelb=55, rot=15) |
| Historisches Urteil | 35 % | „Wirkung statt Gesinnung“: Wirksamkeit, Solidität, Legitimation, Kohärenz (je 0–25, `core/urteil.ts`) |
| Wahl-Bonus/Malus | −15 … +15 | Linear nach Abstand zur Wahlhürde: +15 ab 10 Pp. darüber, −15 ab 10 Pp. darunter, 0 genau auf der Hürde |

Ohne ein einziges beschlossenes Gesetz fällt das Historische Urteil auf 13 (gestaffelte Summe 25; früher neutral 50 — verhindert passives Gewinnen).

**Historisches Urteil — Wirkung statt Gesinnung (Mehrperspektiven-Urteil):** Das Urteil bewertet nicht die
politische Richtung, sondern wie wirksam und solide regiert wurde (Beutelsbacher Konsens: Kontroversität).
Vier Kriterien, je 0–25 Punkte, alle Konstanten in `frontend/src/core/urteil.ts`:

| Kriterium | Berechnung |
|-----------|------------|
| Wirksamkeit | 40 % Ø Wirkdauer-Anteil je Gesetz (Monate eingetretener Wirkung bis Monat 48 / 12) + 60 % Volumen (Σ Wirkdauer-Anteil × Routen-Anteil / 5 Gesetze, gedeckelt) |
| Solidität | Finanzierung 0–12 (Netto-Haushaltswirkung der Gesetze, solide gegenfinanzierte gelten als gedeckt; −10 Mrd./Jahr ⇒ 0) + Schuldenbremse 0–8 (Restspielraum) + Verfassung 0–5 (−3 je verfassungswidrigem, −1,5 je teilweise gekipptem Gesetz ohne Nachbesserung) |
| Legitimation | Ø je Gesetz: Weg-Faktor (glatt 1 · Vermittlung 0,85 · Ebenenwechsel 0,75 · überstimmter BR-Einspruch 0,5; −0,15 je weiterer Blockade) × (0,6 + 0,4 × Breite des Bundestags-Ja-Anteils 55…70 %) |
| Kohärenz | Ø je Gesetz: 1 für Agenda-/Koalitionsziel oder Schlüsselthema des Vertrags, sonst 0,1…0,7 nach Kongruenz mit dem Koalitionsvertrags-Profil (60…95); ohne Vertrag (Stufe 1) 0,5 |

Solidität, Legitimation und Kohärenz sind Durchschnitte je Gesetz und werden unter vier Gesetzen bis auf Faktor
0,5 gedämpft (Aussagekraft). Der Saldo am Legislaturende
geht seit #547 nicht mehr zusätzlich ein, Defizite haben stattdessen reale Folgen. Das Urteil ist nicht die bloße Summe der Kriterien, sondern
gestaffelt: `100 · (Summe/100)^1,5`. 0 und 100 bleiben erreichbar, Mittelmaß fällt deutlicher ab (Summe 60 ⇒ 46,
Summe 80 ⇒ 72). Ohne Staffelung und damaligen Haushaltsfaktor lagen Zufallsspiel und schuldenfinanzierte Legislatur nah an gutem Spiel und
gewannen häufiger als vor dem Umbau. Der frühere Content-Wert `langzeit_score` ist deprecated und fließt nicht mehr ein.
Zu jedem Gesetz zeigt die Auswertung 3–4 Stimmen gesellschaftlicher Gruppen (`urteil_perspektiven`, mit je
mindestens einer positiven und einer kritischen Haltung) — nur Anzeige, nicht punktwirksam.

**Wahlhürde (`wahlUeberHuerde`) — Bonus und Malus, kein alleiniges Siegkriterium:**
`wahlergebnis ≥ electionThreshold` entscheidet **nicht** allein über Sieg/Niederlage, verschiebt den Spielziel-Score aber spürbar: `berechneWahlbonus()` in `core/spielziel.ts` liefert linear bis zu +15 Punkte über bzw. bis zu −15 Punkte unter der Hürde (volle Höhe ab 10 Prozentpunkten Abstand; Konstanten `SPIELZIEL_WAHLBONUS_MAX`, `SPIELZIEL_WAHLMALUS_MAX`, `SPIELZIEL_WAHL_SPANNE`). Zwei Sonderfälle sind möglich:

- Wahlhürde überschritten, aber Spielziel < 40 → **Niederlage** (trotz Wahlsieg)
- Wahlhürde unterschritten, aber Spielziel ≥ 40 → **Sieg** (trotz Wahlniederlage)

Wahlhürde je Komplexitätsstufe (gespeichert in `electionThreshold`):

| Stufe | Wahlhürde | Amtsabnutzung bis Monat 48 |
|-------|-----------|----------------------------|
| 1 | 36 % | −9 Pp. |
| 2 | 42 % | −17 Pp. |
| 3 | 43 % | −12 Pp. |
| 4 | 44 % | −11 Pp. |

**Amtsabnutzung:** Die Wahlprognose sinkt linear über die Legislatur um den Stufenwert
(`AMTSABNUTZUNG_MAX_BY_COMPLEXITY` in `core/constants.ts`, `amtsabnutzung()` in
`core/systems/medien/wahlprognose.ts`). Die Startprognose liegt über der Hürde — wer nichts
tut, rutscht bis zur Wahl darunter; nur aktive, erfolgreiche Regierungsarbeit hält die Prognose
oben. Stufe 2 hat den höchsten Wert, weil die dort sichtbaren Milieus eine höhere
Grundzustimmung liefern. Kalibriert mit dem [Balance-Report](../entwicklung/balance-report.md).

**Verlust-Bedingungen (sofortiges Spielende, `won = false`):**

| Bedingung | Auslöser | `spielendeGrund` |
|-----------|----------|------------------|
| Schlechte Legislaturbilanz | `spielziel.gesamtpunkte < 40` in Monat 48 (bzw. kein beschlossenes Gesetz, auf Stufe 1 unerfüllte Agenda) | `legislatur` |
| Koalitionsbruch | `coalition < 15` (Stabilitätswert) | `koalitionsbruch` |
| Partner kündigt | Beziehung zum Koalitionspartner 3 Monate lang < 15 | `partner_kuendigt` |
| Misstrauensvotum (Art. 67 GG) | 6 Monate mit realer Mehrheitsbasis der Opposition (Sitzanteil ≥ 45 % + Koalitionsstabilität < 35 %; Zustimmung < 20 % nur sekundär) (ab Monat 7); interaktives Event bei 4 Monaten (Stufe ≥ 2) | `misstrauensvotum` |
| Vorgezogene Neuwahl (Art. 68 GG) | Vertrauensfrage gescheitert (siehe unten): kein Sturz, sondern Wahl mit regulärer Auswertung zum aktuellen Monat (#459) | `vorgezogene_neuwahl` |
| Rücktritt | Spieler wählt Rücktritt im Misstrauensvotum-Event | `ruecktritt` |

Jeder Spielende-Pfad speichert seinen Grund in `state.spielendeGrund` (#482). Bei einem
vorzeitigen Sturz (alles außer `legislatur` und `vorgezogene_neuwahl`) zeigt der End-Screen keine Wahlnacht-Hochrechnung
und kein Wahlergebnis, sondern „Regierung gestürzt" mit der Begründung. Der Misserfolgsgrund
einer regulär beendeten Legislatur kommt aus `legislaturMisserfolgGrund()` in
`core/spielziel.ts` (`kein_gesetz` → `agenda` → `punkte`).

**Vertrauensfrage (Art. 68 GG, #459):** Beide Wege, die aktive Vertrauensfrage (ab Stufe 3,
40 PK, einmal je Legislatur) und die Vertrauensfrage als Antwort auf das Misstrauensvotum-Event,
nutzen dieselbe Regel (`wuerfleVertrauensfrage` in `core/systems/institutions/regierung.ts`):
Erfolg, wenn Koalitionsstabilität + Zufall(0–20) > 45. Ab Stabilität 45 gelingt sie sicher, bis 25
nie, dazwischen steigt die Chance linear. Scheitert sie, löst der Bundespräsident den Bundestag
auf: Es folgt sofort die Wahl mit der normalen Auswertung (Bilanz, Spielziel, Wahlbonus) zum
aktuellen Stand (`fuehreWahlDurch`, Grund `vorgezogene_neuwahl`). Das Wahlergebnis ist die aktuelle
Wahlprognose, ohne Wahlkampfphase. Wer früh in die Neuwahl geht, hat weniger Gesetze und
Wirkungszeit in der Wertung.

**Begriffe:**

| Begriff | Bedeutung |
|---------|-----------|
| `won` / `legislaturErfolg` | Primäres Spielergebnis — `spielziel.gesamtpunkte ≥ 40` |
| `wahlUeberHuerde` | Wahlergebnis ≥ komplexitätsspezifische Schwelle — bestimmt Bonus/Malus, nicht allein das Ergebnis |
| `spielziel` | Dreistufiges Auswertungsobjekt (Typ `SpielzielErgebnis`) aus `core/spielziel.ts` |
| `electionThreshold` | Komplexitätsabhängige Wahlhürde (36–44 %), im `GameState` gespeichert |
