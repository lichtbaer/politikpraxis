# Spielsysteme

---

## 3.1 Politisches Kapital (PK)

Die zentrale Ressource. Jede Aktion kostet PK. Regeneration: +1–6 PK/Monat abhängig von Gesamtzustimmung.

| Aktion | Kosten |
|--------|--------|
| Gesetz einbringen (Bundestag) | 20 PK |
| Lobbying (BT-Stimmen verbessern) | 12 PK |
| Koalitionsarbeit mit Partner | 12 PK |
| Medienkampagne (Milieu) | 10 PK |
| Länder-Lobbying (einzelner MP) | 15 PK |
| EU-Lobbyismus starten | 28 PK |
| Länder-Pilot starten | 18 PK |
| Städtebündnis starten | 10 PK |

PK-Maximum: 150. Spieler beginnen mit 100.

### Aktionsökonomie — Design-Entscheidung (Issue #271)

Alle `do…`-Aktionen sind ausschließlich durch PK begrenzt; es gibt **keinen** expliziten
Aktionszähler pro Monat. Im pausierten Monat kann der Spieler beliebig viele Aktionen
stapeln (mehrere Gesetze, Lobbying, Medienaktionen …), solange PK reicht — das ist
**bewusstes Feature** (Variante B aus Issue #271), kein Bug: Der PK-Pool selbst ist die
Aktionsökonomie, und einzelne Aktionen mit eingebauten Monats-Cooldowns (z. B.
Pressemitteilung: 1× pro Monat) verhindern bereits die offensichtlichsten Exploits.

Damit die Balance-Simulation (`core/simulation/balanceSim.ts`) dieses reale
UI-Verhalten misst statt nur Ein-Aktion-pro-Monat-Spielweisen zu testen, kann eine
`Strategy` seit #271 pro Monat entweder eine einzelne Aktion **oder ein Array** von
Aktionen zurückgeben, die im selben Monat sequenziell angewendet werden
(`core/simulation/strategien.ts`). Zwei Multi-Aktion-Strategien decken das ab:

| Strategie | Verhalten |
|-----------|-----------|
| `stapler` | Stapelt jeden Monat so viele Aktionen wie möglich (Einbringen + Lobbying + Fraktionssitzung + Pressemitteilung + ggf. Koalitionsrunde) |
| `burst_spieler` | Hortet PK wie `pk_horten`, entlädt aber alle 4 Monate einen Schwall von Aktionen |

Sollte künftige Balance-Daten zeigen, dass Stacking eine dominante, den Spielspaß
beeinträchtigende Strategie ist, bleibt ein explizites Aktionsbudget (Variante A) als
Option offen — aktuell ist dafür kein Bedarf belegt.

---

## 3.2 Kabinett & Charaktersystem

6 Kabinettsmitglieder mit aktiver Spielmechanik. Jeder Charakter hat:

- **Stimmung** (0–4, Emoji-Anzeige: 😠 😟 😐 🙂 😊)
- **Loyalität** (0–5, Balken-Anzeige)
- **Eigeninteressen** (2–3 Themen die ihr Verhalten steuern)
- **Passiv-Bonus** (aktiv bei Stimmung ≥ 3–4)
- **Ultimatum-Schwelle** (Mood-Wert bei dem ein Forderungs-Event ausgelöst wird)

**Aktuelle Charaktere (MVP):**

| Name | Rolle | Interesse | Bonus | Ultimatum |
|------|-------|-----------|-------|-----------|
| Anna Hoffmann | Kanzlerin | Koalitionsstabilität, Wiederwahl | +5 BT-Stimmen alle Gesetze (Mood ≥ 3) | Mood ≤ 1: Vertrauensfrage |
| Robert Lehmann | Finanzminister | Haushaltsdisziplin, Schuldenbremse | Verhindert neg. Haushaltsdrift (Mood ≥ 4) | Mood ≤ 0: Haushalt-Ultimatum |
| Petra Maier | Wirtschaftsministerin | Standortpolitik, Industrietransformation | AL sinkt passiv (Mood ≥ 4, 30% Chance/Monat) | Mood ≤ 0: Standort-Ultimatum |
| Klaus Braun | Innenminister | Innere Sicherheit, Migration | 3 Bundesrat-Länder stabilisiert (Mood ≥ 4) | Mood ≤ 0: Sabotage Bundesrat (passiv wenn Mood ≤ 1) |
| Sara Kern | Justizministerin | Rechtsstaat, Grundrechte | Verhindert Verfassungsklagen (Mood ≥ 3) | Mood ≤ 1: Verfassungs-Blockade |
| Jonas Wolf | Umweltminister | Klimaschutz, Energiewende | Progressives Milieu +0,3%/Monat (Mood ≥ 4) | Mood ≤ 1: Klima-Ultimatum |

**Braun-Sonderregel:** Bei Mood ≤ 1 sabotiert Braun passiv BT-Abstimmungen — 30% Chance/Monat, zufällige aktive Gesetze verlieren 1% Zustimmung.

**Koalitionsstabilität:** Gewichteter Durchschnitt aus allen Char-Stimmungen und Loyalitäten. Sichtbar als Balken. Unter 30%: Koalitionskrise-Event. Unter 15%: Koalitionsbruch = Spielende.

**Koalitionspartner (ab Stufe 2):** Eigene Beziehung (0–100); unter 15 kündigt der Partner nach 3 Monaten (Spielende). Jeder Partner hat zwei **Schlüsselthemen** (Politikfelder, z. B. Grüne: Umwelt/Energie, Bildung/Forschung). Ein beschlossenes Gesetz im Feld erfüllt das Thema (+5 Beziehung). Sind ab Monat 24 weniger als die Hälfte erfüllt, sinkt die Beziehung um 2 pro Monat — insgesamt höchstens um 20 (`SCHLUESSELTHEMEN_MALUS_MAX`; ungedeckelt beendete das viele Legislaturen kurz vor der Wahl).

---

## 3.3 Gesetzgebungssystem

**Gesetz-Lebenszyklus:**

```
Entwurf → [optional: Vorstufen] → eingebracht (Ausschuss-Lag)
       → aktiv → manuelle BT-Abstimmung → beschlossen / bt_passed / blockiert
       → blockiert (bundesrat) → Ausweichroute EU/Land/Kommune
```

**Bundestagsabstimmung:** Benötigt > 50% Ja-Stimmen. Basis-Ja-Quote je Gesetz, modifiziert durch Lobbying, Koalitionspartner-Priorität, Vorstufen-Boni, Normenkontrolle-Folgen, Medien/Framing, Ideologie-Abstand (Koalition ↔ Gesetz), Fraktionsdisziplin (Abweichler-Risiko, Fraktionssitzung) — je nach Stufe aktiv.

**Einbringen:** Reihenfolge der Prüfungen: PK (Kongruenz mit Spieler-Ausrichtung, Vorstufen-Rabatt, Medienklima-Zuschlag; der Button sperrt nach genau diesen Kosten) → Partner-Widerstand (ab Stufe 3) → Gegenfinanzierungs-Dialog (ab Stufe 2) → Einbringen. Die Gegenfinanzierung kommt bewusst zuletzt, weil sie sofort wirkt; sie wird nur angewandt, wenn das PK fürs Einbringen reicht. **Partner-Widerstand:** Hinweis (−5 Beziehung) und Widerstand (−15) lassen sich mit „Trotzdem“ überstimmen; Widerstand und Veto (Stufe 4) auch per Koalitionsrunde (15 PK, Beziehung +8), danach geht das Gesetz ohne Malus durch — beim Veto ist das der einzige Weg. Danach wechselt das Gesetz in die **Eingebracht-Phase** (`eingebracht`): Ausschuss-Lag (Stufe 1: 1 Monat fix; höhere Stufen: aus Content bzw. abgeleitet), danach automatische BT-Abstimmung im Monatstick.

**Bundesratsabstimmung:** Für Gesetze mit `land`-Tag, **wenn** der Bundesrat für die gewählte Stufe aktiv ist (Tab ab Stufe 2). Nach BT-Mehrheit: Status `bt_passed`, Lobbying-Fenster bis zur BR-Abstimmung. **Stufe 1:** ohne sichtbaren BR — bei Ja im Bundestag direkt `beschlossen` (wie „kein Land-Gesetz“ im Codepfad). Ab Stufe 3: vier Fraktionen, PK-Lobbying, Trade-offs, Beziehungen, Events (siehe GDD 3.7).

**Wirkungslatenz (Lag):** Beschlossene Gesetze entfalten Wirkung erst nach 4–8 Monaten. Erzeugt realistische Entkopplung zwischen Handeln und Feedback.

**Vorhandene Gesetzentwürfe (MVP):**

| Gesetz | Tags | BT-Start | Effekte | Lag |
|--------|------|----------|---------|-----|
| EE-Beschleunigungsgesetz | bund, eu | 48% Ja | HH -0.4, ZF +5, GI -0.5, AL -0.3 | 4 Mo |
| Bundeswohnungsbauoffensive | bund, land, kommune | 55% Ja | HH -0.6, ZF +8, GI -1.2, AL -0.5 | 6 Mo |
| Unternehmenssteuerreform | bund, eu | 51% Ja | HH -0.2, ZF +3, GI +1.5, AL -0.8 | 5 Mo |
| Nationales Bildungspaket | land, bund | 53% Ja | HH -0.5, ZF +6, GI -0.8, AL -0.1 | 8 Mo |

---

## 3.4 Ebenenmechanik (Kernfeature)

Bei Blockade öffnen sich drei Ausweichrouten:

**EU-Lobbyismus** (28 PK, 8 Monate)
- Rechtsakt in Brüssel anstoßen, Rechtsform beim Start wählbar (#462):
  - **Richtlinie:** im Rat leichter durchsetzbar (+5 % Erfolgschance), wirkt aber erst nach nationaler Umsetzung; nur sie erzeugt eine Umsetzungsfrist
    - Stufe 2: Umsetzung automatisch, Wirkung nach Lag + 4 Monaten
    - ab Stufe 3 (#539): Umsetzung ist Spieleraktion auf der EU-Ebene („Nationale Umsetzung“, 12 PK); die Wirkung tritt erst danach mit dem normalen Lag ein. Frist 12 Monate (`EU_UMSETZUNGSFRIST_MONATE`)
    - Verpasste Frist → **Vertragsverletzungsverfahren** in Stufen (`EU_VERFAHRENSSTUFEN`): 1 Monat danach Mahnschreiben (EU-Klima des Felds −5), nach 4 Monaten begründete Stellungnahme (EU-Klima −5, Medienklima −3), nach 10 Monaten EuGH-Urteil (EU-Klima −10, Medienklima −5, Zwangsgeld 0,5 Mrd. €/Jahr als laufende Ausgabe). Die Umsetzung beendet das Verfahren und streicht das Zwangsgeld
    - Wertung: Bis zur Umsetzung zählt die Richtlinie nicht für Agenda-Ziele und Historisches Urteil (`zaehltAlsBeschlossen` in `core/gesetz.ts`), obwohl sie nach dem Ratsbeschluss als beschlossen angezeigt wird. Sonst lohnt es sich, nie umzusetzen (Release-Check 0.6: das Zwangsgeld allein greift in der Wertung kaum)
  - **Verordnung:** gilt unmittelbar, keine Umsetzung und keine Frist, aber schwerer durchsetzbar (−15 % Erfolgschance)
  - Parameter in `EU_RECHTSFORM_PARAMETER` (`frontend/src/core/systems/eu.ts`); Standard ohne Wahl (Sim, alte Spielstände) ist die Richtlinie
- Risiko: EU macht daraus etwas anderes
- Vorteil: überrollt Bundesrat komplett
- Zugehörige Ebene: EU-Panel mit aktivem Fortschrittsbalken

**Länder-Pilot** (18 PK, 5 Monate)
- Kooperationswillige Länder voranschicken
- Setzt politischen Präzedenzfall
- Benötigt: Koalitionsländer verfügbar
- Stärkt Druck auf blockierende Länder

**Städtebündnis** (10 PK, 4 Monate)
- Bottom-up Druck über Kommunen
- Günstigste und schnellste Route
- Begrenzte nationale Reichweite
- Ideal für Experimentierräume

Alle Routen laufen als Fortschrittsbalken sichtbar auf den Ebenen-Panels. Mehrere Routen können parallel laufen.

**Trade-offs in der Implementierung** (`frontend/src/core/systems/levels.ts`, Konstanten `ROUTE_EFFEKT_ANTEIL` u. a.): Je günstiger und sicherer die Route, desto geringer die nationale Wirkung.

| Route | Kosten / Dauer | Erfolg | Wirkung der Gesetzeseffekte |
|-------|----------------|--------|-----------------------------|
| EU-Lobbyismus | 28 PK / 8 Mo | 40–85 % (EU-Klima, Lobbying, Kompromiss) | 100 %, bei Kompromiss 85 % |
| Länder-Pilot | 18 PK / 5 Mo | 30 % + 60 % × Stimmanteil befreundeter Länder (max. 90 %) | 70 % |
| Städtebündnis | 10 PK / 4 Mo | sicher | 45 % |

**Wer zahlt?** (`frontend/src/core/gesetzHaushalt.ts`, `ROUTE_BUNDESANTEIL`): Auch ein Gesetz auf der Ausweichroute belastet den Bundeshaushalt, aber nur für den umgesetzten Teil und nur mit dem Anteil des Bundes. Haushalt, Urteil und Haushaltskritik rechnen mit denselben Beträgen.

| Route | Bund trägt | Gebucht wird | Vorbild |
|-------|------------|--------------|---------|
| EU, Verordnung | 100 % abzüglich EU-Kofinanzierung (10–50 % nach EU-Klima) | beim Beschluss im Rat | Umsetzung ist Sache der Mitgliedstaaten |
| EU, Richtlinie | wie Verordnung | mit der nationalen Umsetzung (Stufe 2 automatisch, ab Stufe 3 Spieleraktion) | dito |
| Länder-Pilot | 50 % von 70 % | bei Erfolg des Piloten, sonst nichts | Digitalpakt 2.0 (Bund und Länder je zur Hälfte) |
| Städtebündnis | ein Drittel von 45 % | bei Abschluss | Städtebauförderung (Bundesanteil 33 1/3 %) |

Die EU kofinanziert nur Ausgaben, keine Einsparungen oder Steueränderungen. Konjunktur- und Sektoreffekte wirken mit dem Wirkungsanteil der Route. Eine Reform der Schuldenbremse schafft über eine Ausweichroute keinen Kreditspielraum. In alten Spielständen bereits abgeschlossene Routen werden nicht nachgebucht.

- **Befreundete Länder:** Land-Beziehung ≥ 50 (falls modelliert), sonst Koalitions-Alignment oder MP-Stimmung ≥ 3. Scheitert der Pilot, fällt das Gesetz in die Bundesrats-Blockade zurück (PK verloren, neue Route möglich).
- **Städtebündnis nur mit kommunalem Bezug:** Tag `kommunen`/`kommune` und Politikfeld mit kommunaler Zuständigkeit (Soziales, Bildung, Infrastruktur/Verkehr, Gesundheit/Pflege, Umwelt/Energie); Tag `kommune` gilt unabhängig vom Politikfeld. Sonst ist der Button deaktiviert und der Grund wird angezeigt.
- **Geführter Einstieg (#281):** Bei der ersten Bundesrats-Blockade (ab Stufe 2; Stufe 1 hat keinen Bundesrat) erscheint einmalig ein Berater-Memo (GameTip `erste_blockade_route`). Es empfiehlt genau eine Route samt Kosten, Dauer und Wirkungsanteil (`empfohleneAusweichroute`): Städtebündnis, falls offen und bezahlbar, sonst Länder-Pilot, sonst EU. Bis der Spieler zum ersten Mal eine Route nimmt, markiert die Agenda-Karte diese Route mit „Rat der Berater“. Die Blockade selbst ist nicht geskriptet, sie entsteht aus der normalen Mehrheitsrechnung; die Mechanik bleibt unverändert. Glossar-Eintrag „Ebenenwechsel“.

---

## 3.5 Wirtschaftssystem (4 KPIs)

| KPI | Startw. | Bereich | Richtung | Einfluss auf Zustimmung |
|-----|---------|---------|----------|-------------------------|
| Arbeitslosigkeit | 5,2% | 2–15% | niedriger = besser | Arbeit-Milieu stark |
| Haushaltssaldo | +0,3% | -3–+2% BIP | höher = besser | Mitte-Milieu stark |
| Gini-Index | 31,2 | 20–45 | niedriger = besser | Progressiv-Milieu mittel |
| Zufriedenheitsindex | 62% | 0–100% | höher = besser | alle Milieus |

**Zustimmungsformel:**
```
Gesamt = 30 + (10 - AL) × 1.3 + HH × 2.5 + (50 - Gini) × 0.25 + (ZF - 50) × 0.4
```

**Milieu-Gewichtung:**
- Arbeit: Zustimmung + (10-AL) × 1.5 - (Gini-30) × 0.4
- Mitte: Zustimmung + HH × 3
- Progressiv: Zustimmung - (Gini-28) × 0.5 + (ZF-50) × 0.15

---

## 3.6 Event-System

Events sind das spielerische Herz. Sie erscheinen zufällig (~22% Chance/Monat), pausieren das Spiel und fordern eine Entscheidung.

**Event-Card Aufbau:**
1. Icon + Typ-Label + Titel
2. Fiktives Pressezitat (Serif-Kursiv)
3. Kontext-Satz (2–3 Zeilen)
4. 2–3 Antwortoptionen mit Label, Beschreibung, Kosten

**Zwei Event-Typen:**

*Random Events* (aus Pool; einmalig oder mit Cooldown wiederholbar). Der Pool umfasst alle
Events außerhalb der Spezialkategorien (Bundesrat, Char-Ultimatum, bedingte, dynamische,
Kommunal-Initiative, Vorstufen-Erfolg) — also auch die Einstiege der Story-Arcs (#272).
Fortsetzungen, d. h. Arc-Stufen ≥ 2 und jedes Event, das eine Option als Follow-up ansteuert,
werden nie eigenständig gezogen, sondern nur über den geplanten Follow-up erreicht.

- Haushaltsloch (→ Folge: Verfassungsklage gegen Schuldenaufnahme)
- Ministeriumsskandal
- EU-Vertragsverletzungsverfahren
- Konjunkturabschwung
- Koalitionskrise
- Großdemonstration
- EU-Strukturfonds-Freigabe
- Verfassungsgerichtsurteil, Naturkatastrophe (→ Wiederaufbau-Debatte), Cyberangriff auf
  Behörden (→ diplomatische Krise), G7-/internationale Krise, Whistleblower-Affäre,
  Streikwelle (→ Gewerkschafts-Eskalation), Wohnungsnot-Proteste, Rechtsextremismus-Krise
  (→ Oppositions-Vorwurf), Fachkräftemangel, Energiekrise, Rentendebatte,
  Pandemie-Vorbereitung, Infrastruktur-Kollaps, Migrationskrise, Bauernproteste,
  Pflegenotstand, KI-Vorfall (seit Migration 070 in der DB)
- Story-Arcs (#272, je 3 Stufen mit Verzweigung nach Stufe 1; Fortsetzungen nur mit
  Follow-up-Events, d. h. ab Stufe 2 — auf Stufe 1 werden keine Arc-Einstiege gezogen):
  Beraterskandal, Rüstungsexport, Stahlkrise
  (Staatshilfe → EU-Beihilfeverfahren bzw. keine Hilfe → Werksbesetzung → Industriestrategie)

**Gesperrte Gesetze:** 14 Gesetze (`locked_until_event`, Migration 051) sind zu Spielbeginn
nicht verfügbar. Eine Option des zugehörigen Events (`unlocks_laws`) — in der Regel die aktive
bzw. konstruktive Reaktion — fügt sie dem Spielstand als Entwurf hinzu, z. B. Naturkatastrophe →
Katastrophenschutzgesetz, KI-Vorfall → KI-Governance-Gesetz.

*Char-Ultimatums* (ausgelöst bei Mood-Schwelle):
- Lehmann: Haushalt-Ultimatum
- Braun: Bundesrat-Sabotage
- Wolf: Klima-Ultimatum
- Kern: Verfassungs-Blockade
- Hoffmann: Vertrauensfrage
- Maier: Standort-Ultimatum

**Folge-Events:** `followup_events` ab Komplexität 2 in `features.ts` (bis #267 erst ab Stufe 4 — Arc-Einstiege endeten auf Stufe 1–3 als Sackgasse); Ketten werden aus dem Content gespeist und im Tick aufgelöst.

---

## 3.7 Bundesrat-System — 4-Fraktionen-Modell

**Designprinzip:** Nicht 16 individuelle Charaktere, sondern 4 politische Fraktionen mit je einem Sprecher. *Spielvereinfachung:* Real gibt es im Bundesrat keine Fraktionen — jedes Land gibt seine Stimmen einheitlich ab (Art. 51 Abs. 3 GG). Jeder Sprecher ist ein vollwertiger Charakter mit Eigeninteressen, Trade-off-Forderungen und einem akkumulierten Beziehungswert. Der Bundesrat ist eine **eigene Agenda-Ebene** mit eigenen Events — kein reiner Reaktionsmechanismus.

### 3.7.1 Die vier Fraktionen

**Fraktion 1 — Koalitionstreue** (5 Länder: NW, NI, HH, HB, SH)
- Sprecher: **Petra Schulz**, MP Niedersachsen, SPD
- Interessen: Strukturfonds Norddeutschland, Hafen­infrastruktur, Länderzuständigkeiten wahren
- Beziehungswert Start: 65 — verlässliche Basis, aber nicht blind
- Basis-Abstimmungsbereitschaft: 85%
- Charakter: Pragmatisch, kooperativ, aber empfindlich wenn Bundespolitik Länderzuständigkeiten übergeht
- Trade-off-Forderungen: "Hafen­infrastruktur ins Konjunkturpaket" / "Bildungspaket mit echten Länder-Veto-Rechten" / "Strukturfondsmittel erhöhen"

**Fraktion 2 — Pragmatische Mitte** (6 Länder: RP, SL, BE, HE, TH anteilig, SN anteilig)
- Sprecher: **Hans Brenner**, MP Rheinland-Pfalz, SPD
- Interessen: Wirtschaftswachstum Mittelstand, keine Bundeseingriffe in Regionalwirtschaft, kommunale Infrastruktur
- Beziehungswert Start: 40 — kein festes Lager, verhandelt immer
- Basis-Abstimmungsbereitschaft: 55% (ohne Lobbying Münzwurf)
- Charakter: Der entscheidende Wechselwähler. Offen für Deals, aber er verhandelt immer. Ohne Gegenleistung unberechenbar.
- Trade-off-Forderungen: "Keine Digitalsteuer auf Mittelstand" / "Weinbau-Ausnahmeregelung im Energiegesetz" / "Kommunale Infrastrukturmittel verdoppeln" / "Regionalpolitische Ausnahmeklausel"

**Fraktion 3 — Konservativer Block** (3 Länder: BY, BW, ST)
- Sprecher: **Edmund Huber**, MP Bayern, CSU
- Interessen: Föderalismus, Wirtschaftsstandort Industrie, EU-Skepsis, keine Zentralisierung
- Beziehungswert Start: 15 — struktureller Gegner
- Basis-Abstimmungsbereitschaft: 20%
- Charakter: Ideologischer Gegner der Koalition. Stimmt grundsätzlich gegen Rot-Grün — **Ausnahme**: wenn ein Gesetz Länderrechte stärkt statt schwächt, kippt er. Föderalismus schlägt Parteilinie.
- Trade-off-Forderungen: "Verfassungsrechtliche Föderalismusgarantie" / "Keine Bundeskompetenz für Bildung" / "Automobilindustrie-Ausnahme im EE-Gesetz" / "Keine EU-Überregulierung umsetzen"

**Fraktion 4 — Ostblock** (5 Länder: BB, SN, TH, MV, ST anteilig)
- Sprecher: **Matthias Kohl**, MP Sachsen, CDU
- Interessen: Strukturwandel-Investitionen Ostdeutschland, Kohleausstieg verlangsamen, Gleichwertigkeit der Lebensverhältnisse
- Beziehungswert Start: 25 — misstrauisch gegenüber allen Bundesregierungen
- Basis-Abstimmungsbereitschaft: 30%
- Charakter: Der Unberechenbare. Strukturwandel-Trauma prägt alle Entscheidungen. Investitionen in den Osten öffnen ihn — ignoriert man ihn, wird er aktiver Saboteur.
- **Sonderregel:** Bei Beziehungswert < 15 triggert Kohl eigenständig Bundesrat-Events (Sondersitzungen, Vermittlungsausschuss-Anträge)
- Trade-off-Forderungen: "Investitionsprogramm Ostdeutschland (€3 Mrd.)" / "Kohleausstieg um 3 Jahre verschieben" / "Sonderabschreibungen für ostdeutsche Unternehmen"

### 3.7.2 Verhandlungssystem (3 Schichten)

Lobbying ist nur in einem **3-Monats-Fenster vor einer Abstimmung** aktiv möglich. Außerhalb dieses Fensters kann nur die Beziehung allgemein gepflegt werden.

**Schicht 1 — PK-Investition (immer verfügbar im Fenster)**
- Kosten: 15 PK pro Fraktion
- Effekt: +20% Abstimmungsbereitschaft für dieses Gesetz
- Wirkung: einmalig pro Gesetz, kein Stacking

**Schicht 2 — Trade-off (einmalig pro Gesetz)**
- Sprecher stellt eine Forderung aus seinem Pool (2–3 Optionen)
- Spieler kann annehmen, ablehnen oder gegenvorschlagen
- Annehmen: Fraktion stimmt zu, aber Gegenleistung tritt sofort in Kraft (KPI-Verschlechterung, Gesetz wird verwässert, anderes Gesetz blockiert)
- Ablehnen: Fraktion bleibt bei Basis-Bereitschaft
- Gegenvorschlag (kostet 20 PK): günstigere Alternative aushandeln

**Schicht 3 — Beziehungsbonus (passiv, akkumulativ)**
- Beziehungswert steigt durch: Lobbying (+5), Trade-off-Annahme (+10), positive Events (+5–15)
- Beziehungswert sinkt durch: Trade-off-Ablehnung (-5), Gesetze gegen Interessen (-8), Ignorieren über 6 Monate (-3/Monat)

| Beziehungswert | Effekt |
|----------------|--------|
| 80–100 | Fraktion stimmt bei nicht-ideologischen Gesetzen automatisch zu |
| 60–79 | Lobbying kostet nur 10 PK statt 15 |
| 40–59 | Normal — Lobbying wirkt voll |
| 20–39 | Lobbying-Effekt halbiert |
| 0–19 | Lobbying unwirksam — erst Beziehung reparieren (25 PK, 1 Monat) |

### 3.7.3 Mehrheitsberechnung

Jede Fraktion bringt ihre Länderstimmen komplett ein (keine Splittung). Mehrheit: 9 von 16 Ländern.

```
Ja-Stimmen = Σ (Länder der Fraktion × Abstimmungsbereitschaft > 50%)

Fraktionsentscheidung:
  Basis-Bereitschaft
  + PK-Lobbying-Bonus (+20%)
  + Trade-off-Bonus (wenn angenommen: +40%)
  + Beziehungsbonus (aus Tabelle)
  + Gesetzes-Themen-Bonus (passt zum Interesse: +15%, widerspricht: -20%)
  → Würfelwurf: Ja wenn Gesamt-Bereitschaft > 50%
```

**Startmehrheit ohne Lobbying:** Nur Koalitionstreue (5) stimmt sicher zu — 5/16 = kein Mehrheit. Immer Lobbying oder Ebenenwechsel nötig für zustimmungspflichtige Gesetze.

**Koalitionsklausel (ab Stufe 3, 35/69-Modell):** Länder mit gemischter Regierungskoalition enthalten sich, wenn die Landesregierung uneinig ist (abgelehnte Trade-off-Forderung der zuständigen Fraktion oder Ja-Wahrscheinlichkeit nahe 50%). Enthaltung zählt bei Zustimmungsgesetzen wie Nein; bei Einspruchsgesetzen lässt sie das Gesetz passieren (der Einspruch braucht 35 Nein-Stimmen, siehe 3.7.5a). Eine Landtagswahl bildet die Landesregierung neu (Alleinregierung oder Koalition, per Engine-RNG aus plausiblen Optionen gezogen): Eine Alleinregierung kann sich nicht mehr enthalten, eine neue Koalition macht Enthaltungen erst möglich; stellt die Spielerpartei die neue Regierungspartei, greift zusätzlich der Parteibonus.

### 3.7.4 Bundesrat als eigene Agenda-Ebene

Eigene Events alle 5–8 Monate (zufällig aus Pool):

| Event | Auslöser | Effekt |
|-------|----------|--------|
| Länderfinanzausgleich-Streit | alle 12 Mo. fix | Fraktion 2+4 fordern Neuverteilung — Kosten oder Zustimmungsverlust |
| Landtagswahl kippt Fraktion | zufällig, ab Mo. 10 | Ein Land wechselt die Regierungspartei und Landeskoalition (→ Koalitionsklausel/Enthaltung), Beziehungswert zurückgesetzt |
| Kohl eskaliert (Sondersitzung) | Beziehung Kohl < 15 | Der Bundesrat ruft den Vermittlungsausschuss an (3.7.6) — Abstimmung verzögert 2 Monate, Ausgang offen |
| Sprecher-Wechsel | zufällig, ~20% nach Mo. 24 | Neuer Charakter mit anderen Interessen ersetzt Sprecher |
| Bundesrat-Initiative | Fraktion 3 oder 4 | Länder bringen eigenes Gesetz ein — Spieler muss reagieren |
| Föderalismusgipfel | alle 18 Mo. fix | Alle 4 Sprecher gleichzeitig — Sammel-Lobbying möglich |

### 3.7.5 UI — Bundesrat-Panel

**Hauptansicht (Bundesrat-Tab):**
- 4 Fraktionskarten nebeneinander
- Je Karte: Sprecher-Avatar, Name, Länder-Liste, Beziehungsbalken, aktuelle Abstimmungsbereitschaft
- Button: "Gespräch suchen" (öffnet Lobbying-Overlay)

**Lobbying-Overlay:**
- Sprecher-Portrait + Zitat (fiktives aktuelles Statement)
- Aktuelle Forderung des Sprechers (wenn Trade-off verfügbar)
- 3 Antwortoptionen: PK-Investition / Trade-off annehmen / Ablehnen
- Countdown: "X Monate bis Abstimmung"

**Abstimmungs-Visualisierung:**
- Stimmenbalken: 16 Felder, farblich nach Fraktion
- Klickbar: zeigt Fraktionsdetail
- Mehrheitslinie bei Feld 9 sichtbar

### 3.7.5a Gesetzgebungsverfahren am Bundesrat (Art. 77, 78, 79 GG)

Umsetzung: `core/systems/institutions/gesetzgebungsverfahren.ts`.

- **Jedes Bundesgesetz geht in den Bundesrat** (ab Stufe 2, Feature `bundesrat_sichtbar`; Stufe 1 überspringt den Bundesrat). Früher nur Gesetze mit `land`-Tag.
- **Zustimmungs- vs. Einspruchsgesetz:** Ein explizites `zustimmungspflichtig` aus dem Content hat Vorrang. Sonst leitet `istZustimmungsgesetz` ab: Grundgesetzänderung, `land`-Tag oder Steuer mit Länder-/Gemeindeaufkommen (ESt inkl. Kapitalertragsteuer, KSt, USt, Vermögen-, Erbschaftsteuer; Art. 105 Abs. 3) → Zustimmungsgesetz; alles andere → Einspruchsgesetz.
- **Zustimmungsgesetz:** BR-Abstimmung 3 Monate nach dem Bundestag (Lobbying-Fenster). Zustande nur mit Ja ≥ 35/69 (vereinfacht 9/16 Länder). Sonst Blockade → Vermittlungsausschuss (Regierung) oder Ebenenwechsel.
- **Einspruchsgesetz:** zweiter Durchgang nach 1 Monat. Das Gesetz kommt zustande, solange **keine Mehrheit dagegen** stimmt (Nein ≥ 35/69 bzw. 9/16); Enthaltungen lassen es passieren. Will der Bundesrat Einspruch einlegen, ruft er zuerst den Vermittlungsausschuss an (Art. 77 Abs. 3), danach entscheidet er erneut. Einspruch mit Nein ≥ 46/69 (11/16) ist **qualifiziert**. Der Bundestag weist zurück (15 PK): einfacher Einspruch mit absoluter Mehrheit (BT-Ja > 50 %), qualifizierter mit 2/3.
- **Grundgesetzänderung** (`VERFASSUNGSAENDERNDE_GESETZE`: `schuldenbremse_reform`, `verfassungsreform`; oder Feld `verfassungsaendernd`): 2/3 im Bundestag (BT-Ja ≥ 66,7 %) **und** 46/69 (11/16) im Bundesrat.
- **Verfassungskompromiss mit der Opposition (#528, ab Stufe 2, Feature `verfassungskompromiss`):** Die Koalition hat keine 2/3 der Sitze. Ohne Kompromiss ist die Ja-Quote einer Grundgesetzänderung auf den Sitzanteil der Koalition (`KOALITION_SITZANTEIL`, 53 %) gedeckelt, Lobbying und Boni darüber verpuffen. Einmal je Gesetz und vor der Bundestagsabstimmung kann der Spieler für 20 PK verhandeln; dann stimmt die Opposition mit (+15 Pp., keine Deckelung). Drei Kompromisse nach dem Vorbild der Grundgesetzänderung vom März 2025:
  - **Abstriche** (bei der Schuldenbremse: Investitionsbindung): Gesetz wirkt zu 50 %.
  - **Länder beteiligen** (eigener Verschuldungsspielraum der Länder): Gesetz wirkt zu 70 %, im Bundesrat +10 Pp. Ja-Wahrscheinlichkeit je Land (16-Länder-Modell: +10 Bereitschaft).
  - **Projekt der Opposition** (wie 2025 die 100 Mrd. für den Klimafonds): volle Wirkung, Koalitionsstabilität −8.
  Die Wirkung skaliert Effekte und `wirkungFaktor` wie beim Vermittlungsausschuss. Umsetzung: `core/systems/legislation/verfassungskompromiss.ts`; Anzeige in der Ja-Quoten-Aufschlüsselung (`oppositionsKompromiss`, `ohneOppositionsKompromiss`) und als Buttons auf der Agenda-Karte.
- **Reform der Schuldenbremse** schafft bei Beschluss +20 Mrd. Schuldenbremsen-Spielraum (`SCHULDENBREMSE_SPIELRAUM_DURCH_GESETZ`, skaliert mit `wirkungFaktor`), nutzbar für die Gegenfinanzierung „Schulden aufnehmen". Bis #528 war das als Einnahmeeffekt +20 Mrd./Jahr modelliert, also als Steuereinnahme (Migration 076).
- Nach jedem Beschluss über den Bundesrat läuft die Normenkontroll-Prüfung (Art. 94 GG) wie beim Beschluss ohne Bundesrat.
- **Erster Durchgang (Art. 76 Abs. 2 GG, #456):** Beim Einbringen eines Zustimmungsgesetzes ab Stufe 3 (Feature `bundesrat_full`) gibt der Bundesrat eine Stellungnahme ab: **wohlwollend**, **kritisch** oder **ablehnend**. Sie ist ein Frühwarn-Signal und ändert die Abstimmung nicht. Grundlage ist dieselbe Rechnung wie bei der Abstimmung (`calcBundesratMehrheit`): Ja-Anteil an den Gesamtstimmen plus eine Unschärfe von ±8 Pp., verglichen mit dem Quorum (Mehrheit bzw. 2/3 bei Grundgesetzänderung). Ab 6 Pp. über dem Quorum gilt sie als wohlwollend, ab 6 Pp. darunter als ablehnend, dazwischen als kritisch. Die Unschärfe ist je Gesetz und Partie deterministisch (Hash aus Gesetz-ID und Seed) und zieht keine Zufallszahl, damit der Zufallsstrom und die Balance unverändert bleiben. Umsetzung: `core/systems/institutions/bundesratStellungnahme.ts`; Anzeige als Tag auf der Agenda-Karte und im Log.

### 3.7.6 Vermittlungsausschuss (Art. 77 GG)

Ab Stufe 2. Der Ausgang ist offen (#276): **Einigung ohne Abstriche** (Originaleffekte), **Kompromiss** (Effekte −50 %) oder **Scheitern**. Die Chancen hängen am Beziehungs-Score — Ø Beziehung der BR-Fraktionen, −0,15 je für das Gesetz abgelehntem Trade-off; bei neutralem Score etwa 45 / 10 / 45 %, bessere Beziehungen verschieben Richtung Einigung. Das Protokoll nennt, wer vermittelt bzw. blockiert hat.

Eine Einigung ist nur ein Vorschlag: Das Gesetz geht **erneut in den Bundesrat**, der noch im selben Monat abstimmt — mit einem Bereitschafts-Bonus von +25 (`VERMITTLUNG_EINIGUNG_BR_BONUS`), weil der Ausschuss nach Länderproporz besetzt ist. Erst danach ist das Gesetz beschlossen (oder blockiert bzw. mit Einspruch belegt).

| Anrufung durch | Kosten | Ausgang gewürfelt | Nach der Frist (2 Monate) |
|----------------|--------|-------------------|---------------------------|
| Spieler (Bundesregierung) — **nur bei Zustimmungsgesetzen** (Art. 77 Abs. 2 S. 4), nach verweigerter Zustimmung, einmal je Gesetz | 20 PK | bei Anrufung | Einigung/Kompromiss → erneute BR-Abstimmung; Scheitern → Blockade bleibt (Ebenenwechsel) |
| Bundesrat — z. B. Kohl-Sonderregel (Länder-Gesetz vor der BR-Abstimmung) oder **zwingend vor einem Einspruch** gegen ein Einspruchsgesetz | keine | erst bei Fristende; die Beziehung zur anrufenden Fraktion zählt zur Hälfte | Einigung/Kompromiss → erneute BR-Abstimmung im selben Monat; Scheitern → Zustimmungsgesetz blockiert, beim Einspruchsgesetz entscheidet der Bundesrat erneut über den Einspruch (Mehrheit nötig) |

Ruft der Bundesrat den Ausschuss an, verschiebt sich die Abstimmung um 2 Monate. Weil erst bei Fristende gewürfelt wird, zählen die Reaktion auf den Antrag („Kooperieren" +8, „Öffentlich kritisieren" −10 Beziehung zum Ostblock) und Lobbying in der Zwischenzeit. Während eines laufenden Verfahrens stimmt der Bundesrat nicht ab; laufende Verfahren bleiben im Spielstand erhalten. Für ein Gesetz ruft der Bundesrat höchstens einmal an.

---

## 3.8 Mediensystem

**Wählermilieus:** Im Content bis zu **sieben** Milieus; in der UI stufenweise sichtbar (z. B. aggregiert / vier / alle sieben / Drift ab Expertenstufe — siehe `milieus_*` und `milieu_drift` in `features.ts`).

**Medienkampagne (10 PK):** Zielmilieu ansteuern (weiterhin Kernwerkzeug).

**Medienklima & Akteure:** Index mit Drift; mehrere Medienakteure (öffentlich, Boulevard, Social, …) mit stufenweise wachsender Differenzierung; Gesetze können Akteure und Reaktionen auslösen.

**Medienklima-Schwellen** (Skala 0–100, einzige Quelle: `frontend/src/core/systems/medien/medienklimaSchwellen.ts`, auch für die Anzeige):

| Schwelle | Wirkung |
|---|---|
| unter 20 | Einbringen eines Gesetzes kostet 3 PK mehr |
| unter 25 | Wahlergebnis −3 Prozentpunkte |
| unter 30 | Medienaktionen wirken halb; Regierungserklärung scheitert (bis einschließlich 30) — Anzeige „kritisch“ |
| über 50 | Regierungserklärung gelingt |
| über 65 | Wahlergebnis +2 Prozentpunkte — Anzeige „positiv“ |
| über 75 | beschlossene Gesetze wirken 20 % stärker auf Milieus |

Unabhängig davon wirkt das Medienklima stufenlos als Multiplikator auf KPI- und Milieu-Effekte (0 → 0,7; 50 → 1,0; 100 → 1,3).

**Spieleraktionen (Auszug):** Framing beim Einbringen (ab Stufe 2), Pressemitteilung (Cooldown, PK), weitere Medienaktionen ab höheren Stufen; Opposition und Skandal-Mechaniken sind angebunden.

**Ticker:** Laufender Nachrichtentext im Center-Panel, aktualisiert bei Events und wichtigen Entscheidungen.

---

## 3.9 Weitere Systeme (Kurzüberblick, Implementierung)

Diese Bereiche sind in der Engine angebunden (`frontend/src/core/engine.ts` und `systems/`); Tiefe und Sichtbarkeit hängen von `features.ts` und Content ab:

- **Haushalt:** Konjunkturindex, Schuldenbremse, jährliche Haushaltsdebatte, Steuerquote/Dashboards, Gegenfinanzierung bei Gesetzen
- **EU:** Dreiphasen-Route, Klima, Ratsvorsitz-Prioritäten, reaktive Richtlinien und Events (stufenweise)
- **Regierung / Verfassung:** Regierungserklärung, Vertrauensfrage, konstruktives Misstrauensvotum, Normenkontrolle nach Beschluss, Ausfertigung durch den Bundespräsidenten (Stufe 4)
- **Wahlkampf:** Aktionen ab späten Monaten, TV-Duell, Bilanz-Kommunikation, Wahlnacht-Analyse (stufenweise)
- **Verbände & Politikfelder:** Lobbying, Trade-offs, Druck auf Politikfelder
- **Szenario & Speicherstand:** Start aus Content-Bundle; Spielstände lokal und optional serverseitig (API)

### 3.9.1 Normenkontrolle (Art. 94 Abs. 1 Nr. 2 GG)

Ab Stufe 3 kann die Opposition (mit mindestens einem Viertel der Sitze) oder eine zerstrittene Landesregierung ein beschlossenes Gesetz in Karlsruhe prüfen lassen. Die Klagewahrscheinlichkeit liegt bei 5–40 % (`berechneKlageWahrscheinlichkeit`), das Urteil fällt nach 4–8 Monaten.

**Urteil (#461):** Der Ausgang hängt vom Verfassungsrisiko `r` des Gesetzes ab, nicht mehr von einem festen 40/40/20-Raster (`frontend/src/core/systems/institutions/verfassungsgericht.ts`).

- `r` = stärkste ideologische Achse des Gesetzes, |Wert| / 100 (0–1). Bei einer Grundgesetzänderung wird `r` mit 0,3 multipliziert, weil sie nur an der Ewigkeitsklausel (Art. 79 Abs. 3 GG) gemessen wird.
- P(verfassungswidrig) = 0,05 + 0,35 · r²
- P(teilweise verfassungswidrig) = 0,20 + 0,35 · r
- P(verfassungskonform) = Rest

| Risiko r | konform | teilweise | widrig |
|---|---|---|---|
| 0 (neutral) | 75 % | 20 % | 5 % |
| 0,4 | 55 % | 34 % | 11 % |
| 0,6 | 41 % | 41 % | 18 % |
| 0,8 | 25 % | 48 % | 27 % |
| 1,0 | 5 % | 55 % | 40 % |

Der Widrig-Anteil wächst quadratisch: Erst wirklich extreme Gesetze werden häufig ganz gekippt, Auflagen („teilweise“) sind schon bei mittlerem Risiko verbreitet. Das Ergebnis fließt in die Solidität des Historischen Urteils ein (`normenkontrollUrteile`).

### 3.9.2 Bundespräsident: verweigerte Ausfertigung (Art. 82 GG)

Ab Stufe 4 legt die Regierung jedes Gesetz nach dem Bundesrat dem Bundespräsidenten zur Ausfertigung vor (#458). Bei sehr strittigen Gesetzen kann er die Unterschrift verweigern. Das ist bewusst selten — in der Geschichte der Bundesrepublik ist es nur eine Handvoll Mal vorgekommen (`frontend/src/core/systems/institutions/bundespraesident.ts`).

**Wahrscheinlichkeit:** gekoppelt an dasselbe Verfassungsrisiko `r` wie die Normenkontrolle (3.9.1).

- p = 0 für r ≤ 0,6, sonst p = 0,4 · ((r − 0,6) / 0,4)²
- Unterhalb der Schwelle wird nicht gewürfelt; Partien mit unstrittigen Gesetzen laufen unverändert.

| Risiko r | 0,6 | 0,7 | 0,8 | 1,0 |
|---|---|---|---|---|
| Verweigerung | 0 % | 2,5 % | 10 % | 40 % |

Im aktuellen Content liegen die riskantesten Gesetze bei r = 0,8 (z. B. Klimaschutz, Sicherheitspaket). Grundgesetzänderungen sind wie bei der Normenkontrolle gedämpft (r · 0,3) und lösen praktisch nie aus.

**Folge:** Das Gesetz erhält den Status `ausfertigung` („Beim Bundespräsidenten“). Es tritt nicht in Kraft: keine Wirkung, keine Haushaltskosten, keine Normenkontrolle. Der Spieler wählt eine Reaktion:

| Reaktion | Kosten | Folge |
|---|---|---|
| Gesetz nachbessern | 15 PK | Ausfertigung nach 3 Monaten, Wirkung dauerhaft 75 %. Keine anschließende Normenkontrolle. |
| Karlsruhe entscheiden lassen (Organstreit, Art. 94 Abs. 1 Nr. 1 GG) | 5 PK | Urteil nach 4–8 Monaten nach der Urteilsformel aus 3.9.1: konform → Gesetz tritt voll in Kraft, Medienklima +3; teilweise → Wirkung 50 % (zählt in der Solidität wie ein teilweise gekipptes Gesetz); widrig → Gesetz gescheitert, Medienklima −5. |
| Öffentlich Druck machen | 0 PK | Medienklima −6, Traditionelle −3, Etablierte −2, Bürgerliche Mitte −2. Der Bundespräsident lenkt mit Wahrscheinlichkeit 1 − r ein (bei r = 0,8: 20 %); dann tritt das Gesetz voll in Kraft, eine Normenkontrolle bleibt möglich. Sonst ist es gescheitert. |

Ein gescheitertes Gesetz fällt in den Entwurf zurück und kann neu eingebracht werden. Laufende Verfahren stehen in `ausfertigungsVerfahren` und werden monatlich in `tickAusfertigung` (`institutions/ausfertigung.ts`) abgeschlossen. Weil der Beschluss erst mit der Ausfertigung zählt, verkürzt jede Verzögerung die Wirkdauer im Historischen Urteil.

### 3.9.3 Reale Folgen von Defiziten (#526)

Defizite werden in der Wertung nicht bestraft: Es gibt keinen Defizit-Malus und keinen Haushaltsfaktor im Historischen Urteil mehr. Die Solidität bewertet weiterhin die selbst verursachte Belastung (Kriterium Finanzierung). Defizite haben stattdessen Folgen im Spiel, die sich an realen Mechanismen orientieren (`core/systems/economics/defizitFolgen.ts`, ab Stufe 2):

| Mechanismus | Auslöser | Folge |
|---|---|---|
| Zinslast | Neue Schulden seit Legislaturbeginn (negativer kumulierter Saldo) | 3,3 % Zinsen pro Jahr (Rendite 10-jährige Bundesanleihe, Dez. 2026) als Pflichtausgaben; im Haushalt als „davon Zinsen auf neue Schulden“ sichtbar. Kein Risikoaufschlag, Bundesanleihen gelten als sicherer Hafen. |
| Bundesrechnungshof / Sachverständigenrat | November, selbst verursachte Belastung nach Gegenfinanzierung über 10 / 13 / 25 Mrd. pro Jahr | mahnend: Medienklima −1; deutlich (eigene Maßnahmen überschreiten den Kreditspielraum der Schuldenbremse): −3 und Zustimmung bürgerliche Mitte, Leistungsträger, Etablierte; scharf: −6 und stärkere Milieu-Verluste. Konjunkturdefizite lösen keine Kritik aus. |
| Stabilitätsrat | Dezember, eigene Belastung über 13 Mrd. | Feststellung der Überschreitung, Medienklima −1. Gegenüber dem Bund keine Sanktion. |
| EU-Defizitverfahren (Art. 126 AEUV) | Mai ab dem zweiten Jahr, geschätztes gesamtstaatliches Defizit über 3 % BIP (Bundessaldo plus 70 Mrd. übrige Ebenen, BIP 4.500 Mrd.; Schwelle etwa bei Bundessaldo −65 Mrd.), ab Stufe 3 | Eröffnung (Medienklima −4, EU-Klima −5), Verschärfung bei fortbestehender Überschreitung (−5 / −8), Einstellung nach Korrektur (+2). Geldbußen werden nicht verhängt, wie bisher in der Realität. |

Dazu kommen die bestehenden Haushaltsmechaniken: Gegenfinanzierungspflicht, Kreditspielraum der Schuldenbremse, Sparvorschlag des Finanzministers (Saldo unter −15), Haushaltskrise (unter −30) und Verbandsreaktionen. Alle neuen Prüfungen sind deterministisch und verschieben den Zufallsstrom der Simulation nicht.
