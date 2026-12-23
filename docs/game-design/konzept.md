# Konzept & Vision

**GDD Version 0.5 · Stand: März 2026** (synchron mit `bundesrepublik_gdd.md` und dem Code in `frontend/src/core/`)

---

## 1.1 Elevator Pitch

Bundesrepublik ist eine browserbasierte Echtzeit-Politiksimulation mit Pause. Der Spieler führt eine Bundesregierung durch eine 4-jährige Legislaturperiode, bringt Gesetze durch ein mehrstufiges politisches System und muss dabei Kabinettsmitglieder, Koalitionspartner, Bundesrat, EU-Ebene und Kommunen gleichzeitig managen — mit dem Ziel: Wiederwahl.

---

## 1.2 Designziel

Das Spiel soll *gespielt* werden, nicht studiert. Komplexität entsteht durch dramatische Situationen, nicht durch Zahlentabellen. Jede mechanische Tiefe — Wirtschaftsindikatoren, Bundesrat-Mehrheiten, EU-Richtlinien — wird durch Charaktere, Narrative und Event-Cards vermittelt. Die Oberfläche zeigt Drama, die Tiefe öffnet sich auf Abruf.

Das gilt auch für das Lernen: Einordnung und Reflexion folgen nach der Partie und in wählbarer Tiefe (siehe [Didaktische Rahmung](didaktik.md)).

**Vergleichbare Spiele:** Crusader Kings III (Charakterdrama + Systemtiefe), Democracy 4 (Policy-Kausalitäten), 80 Days (narrative Entscheidungsketten), Suzerain (politische Moral-Dilemmas).

---

## 1.3 Alleinstellungsmerkmal: Multilevel Governance

Das zentrale spielerische Konzept ist der **Ebenenwechsel als Ausweichstrategie**. Scheitert ein Vorhaben auf der Bundesebene (Bundestag, Bundesrat), wechselt der Spieler die politische Ebene:

- **EU-Ebene**: Lobbyismus für eine EU-Richtlinie, die nationales Recht überrollt — langsam, teuer, unkontrollierbar
- **Länderebene**: Kooperationswillige Bundesländer als Piloten voranlaufen lassen — setzt Präzedenz
- **Kommunalebene**: Städtebündnisse als bottom-up Druck — günstig, langsam, lokale Reichweite

Dieses Konzept ist politikwissenschaftlich präzise (Multilevel Governance) und spielerisch einzigartig — es gibt kein vergleichbares kommerzielles Spiel das diesen Mechanismus implementiert.

---

## 9. Spielmechanik-Philosophie

Drei Designprinzipien die alle Entscheidungen leiten:

**1. Jede Zahl hat ein Gesicht.**  
Arbeitslosigkeit ist nicht 5,2% — es ist Maiers Problem, Brauns Waffe und Hoffmanns Wiederwahl-Risiko gleichzeitig. KPIs werden nie abstrakt kommuniziert.

**2. Das Spiel kommt zum Spieler.**  
Nicht der Spieler sucht Probleme. Events unterbrechen, Charaktere fordern, der Ticker warnt. Die Oberfläche ist ruhig — die Tiefe öffnet sich auf Abruf.

**3. Scheitern ist ein Werkzeug.**  
Ein blockiertes Gesetz ist kein Fehler — es ist der Beginn der Ebenenmechanik. Die interessantesten Züge entstehen wenn normale Wege versperrt sind.
