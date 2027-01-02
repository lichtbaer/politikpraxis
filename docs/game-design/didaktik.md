# Didaktische Rahmung

**Status: Schicht 1, Schicht 2 samt Glossar und die moderierte Runde sind umgesetzt (#560 bis #564). Offen ist die
Handreichung (#565).** Übergeordnetes Issue:
[#527](https://github.com/lichtbaer/politikpraxis/issues/527). Kurzfassung in `bundesrepublik_gdd.md`, Kapitel 10.

---

## 10.1 Leitgedanke

Das Spiel wird weiter *gespielt*, nicht studiert (siehe [Konzept & Vision](konzept.md)). Die Rahmung unterbricht die
Partie nicht, sondern setzt danach an. Sie zeigt, wie Regieren unter Einschränkungen funktioniert, und nicht, welche
Politik richtig ist.

---

## 10.2 Nutzergruppen

| Gruppe | Will vor allem | Nutzt Schicht |
|--------|----------------|---------------|
| Freizeitspielende | spielen | 1, bei Neugier 2 |
| Selbstlernende (Erwachsene, Studierende) | verstehen, wie Gesetzgebung funktioniert | 1 und 2 |
| Schule, Sek II mit Lehrkraft | eine Unterrichtsreihe zum Regierungssystem | 3 |
| Außerschulische politische Bildung (Landeszentralen, Jugendbildungsstätten, VHS) | einen moderierten Workshop | 3 |
| Hochschule | das Modell selbst untersuchen | 3 |

Es gibt keinen eigenen Modus je Gruppe. Alle spielen dasselbe Spiel mit denselben Regeln; nur die Rahmung ist
unterschiedlich tief.

---

## 10.3 Drei Schichten

| Schicht | Inhalt | Zugang |
|---------|--------|--------|
| **1. Für alle** | Karten „Deine Legislatur“ und „Was dieses Spiel belohnt“; zusammen unter einer Minute, überspringbar | automatisch nach der Wahlnacht, vor den Punkten |
| **2. Vertiefung** | Karten „Deine Entscheidungen“, „Im Spiel, in echt“ und „Ein Gesetz, viele Sichten“; Glossar mit Quellen | Knopf nach dem Spiel oder dauerhaft in den Einstellungen |
| **3. Moderierte Runde** | alle fünf Karten, Druckansicht, kein Highscore-Upload, auf Wunsch Halbzeit-Stopp nach Monat 24 | Link der moderierenden Person |

- Freizeitspielende werden beim Start nichts zusätzlich gefragt.
- Teilnehmende einer moderierten Runde stellen nichts selbst ein: Die Einstellungen stecken im Link. Das braucht weder
  Konto noch Klassencode noch Backend.
- Die Ausgangslage einer Partie ist gleich, ihr Verlauf ist zufällig. Der Link kann deshalb auch den Zufallsstart
  (`rngSeed`) festlegen, damit alle dieselbe Partie spielen und Ergebnisse vergleichbar sind.

---

## 10.4 Lernziele

Die Zuordnung folgt den Kompetenzbereichen der GPJE: konzeptuelles Deutungswissen, politische Urteilsfähigkeit,
politische Handlungsfähigkeit und methodische Fähigkeiten
([Überblick bei der bpb](https://www.bpb.de/lernen/inklusiv-politisch-bilden/505313/politikkompetenz-modelle-in-der-politikdidaktik/)).

| Nr. | Wer gespielt hat, kann … | Kompetenzbereich | Spielmoment |
|-----|--------------------------|------------------|-------------|
| LZ1 | den Weg eines Bundesgesetzes beschreiben und erklären, woran es in Bundestag oder Bundesrat scheitert | Deutungswissen | Abstimmung, Bundesrat, Vermittlungsausschuss |
| LZ2 | erklären, warum Koalitionen Kompromisse erzwingen, und Zugeständnisse abwägen | Deutungswissen, Handlungsfähigkeit | Koalitionsvertrag, Koalitionskrise |
| LZ3 | Zuständigkeiten von Bund, Ländern, Kommunen und EU unterscheiden und die Grenzen von Ausweichrouten beurteilen | Deutungswissen, Urteilsfähigkeit | Ebenenwechsel |
| LZ4 | Zielkonflikte benennen: Wer gewinnt, wer verliert, wer bezahlt | Urteilsfähigkeit | Gegenfinanzierung, Milieu-Reaktionen |
| LZ5 | ein Gesetz aus mehreren Perspektiven betrachten und ein eigenes Urteil begründen | Urteilsfähigkeit | Beschluss eines Gesetzes |
| LZ6 | benennen, wo das Spiel vereinfacht und was seine Wertung voraussetzt | Methodische Fähigkeiten, Urteilsfähigkeit | Endwertung |

Keine Lernziele sind eine Parteipräferenz, eine „richtige“ Politik oder das Auswendiglernen von Kennzahlen.

---

## 10.5 Haltung zur eigenen Wertung

**Das Spiel legt offen, was es belohnt, und lädt zum Widerspruch ein.** Es behauptet nicht, neutral zu sein: Auch
Haushaltssolidität und breite Mehrheiten sind Normen. Maßstab ist der
[Beutelsbacher Konsens](https://www.bpb.de/die-bpb/ueber-uns/auftrag/51310/beutelsbacher-konsens/):

- **Überwältigungsverbot:** Keine Karte legt eine politische Position als richtig nahe. Reflexionsfragen haben keine
  erwartete Antwort.
- **Kontroversitätsgebot:** Stimmen zu einem Gesetz enthalten immer mindestens eine zustimmende und eine kritische
  Haltung (`urteil_perspektiven`, umgesetzt).
- **Schülerorientierung:** Gefragt wird nach eigenen Entscheidungen, Gründen und Interessen, nicht nach Gesinnung.

Die Karte „Was dieses Spiel belohnt“ nennt die Regeln der Endwertung in Klartext, zum Beispiel:

- Zustimmung verschafft Handlungsspielraum (politisches Kapital).
- Gesetze zählen mehr, wenn sie noch vor dem Ende der Legislatur wirken.
- Umwege über andere Ebenen kosten Punkte bei der Legitimation, breite Mehrheiten bringen welche.
- Treue zur Agenda und zum Koalitionsvertrag wird belohnt.

Ändert sich die Wertung (`core/spielziel.ts`, `core/urteil.ts`), muss diese Liste mitgeändert werden.

Die ältere Fünf-Dimensionen-Note ist entfallen (#561). Spielziel und Historisches Urteil haben sie ersetzt, und ihre
Dimension „Demokratie“ maß nur Koalitionsklima und Nähe zur Mitte.

---

## 10.6 Die fünf Karten

| Karte | Frage | Inhalt | Schicht | Lernziele |
|-------|-------|--------|---------|-----------|
| Deine Legislatur | Was ist passiert? | 4–6 Schlüsselmomente mit Monat, automatisch ausgewählt | 1 | LZ1–LZ4 |
| Was dieses Spiel belohnt | Welche Annahmen stecken im Modell? | Regeln der Endwertung; „Würdest du anders gewichten?“ | 1 | LZ6 |
| Deine Entscheidungen | Wie habe ich entschieden und warum? | 2–3 Fragen zu eigenen Momenten, Freitext optional | 2 | LZ2, LZ4 |
| Im Spiel, in echt | Wie ist es wirklich? | höchstens drei erlebte Mechaniken mit Vereinfachung und Quelle | 2 | LZ1, LZ3, LZ6 |
| Ein Gesetz, viele Sichten | Wie urteile ich selbst? | prägendstes Gesetz mit Stimmen verschiedener Gruppen | 2 | LZ5 |

In der moderierten Runde erscheinen alle fünf in der Reihenfolge Legislatur, Entscheidungen, Realität, Sichten, Wertung.

**Leitplanken:**

- Die Auswahl der Schlüsselmomente ist eine reine, getestete Funktion in `core/`.
- Freitext bleibt im Browser und wird nie übertragen.
- Karten stehen vor den Punkten, damit die Note nicht das Nachdenken ersetzt.
- Realitätskarten stützen sich auf Quellen (Grundgesetz, Bundestag, bpb) und bewerten keine Parteien.
- „Deine Entscheidungen“ stützt sich auf das Protokoll `eventEntscheidungen` im Spielstand (#560).

**Umsetzung (#562):**

- Auswahl der Inhalte: `core/nachbesprechung.ts`. Oberfläche: `ui/components/Nachbesprechung/`. Texte und Quellen:
  `game.json` unter `nachbesprechung` und `data/nachbesprechung/`.
- Schlüsselmomente nach Vorrang: Ende der Regierung, BVerfG-Urteil, prägendstes Gesetz, gescheitertes Gesetz,
  Krisenentscheidung, Beschluss auf einem Umweg, stärkster Stimmungsumschwung, Gesetz auf Schulden. Je Gesetz erscheint
  nur ein Moment. Bei weniger als vier wird mit Entscheidungen und Gesetzen aufgefüllt; sehr ruhige Partien haben weniger.
- „Was dieses Spiel belohnt“ zeigt vier Annahmen sofort und die übrigen zum Aufklappen.
- Karten ohne Inhalt entfallen, zum Beispiel „Ein Gesetz, viele Sichten“ ohne beschlossenes Gesetz.
- „Künftig immer alle Karten zeigen“ steht auf der letzten Karte, weil das Spiel keinen eigenen Einstellungsbildschirm
  hat. Dann gilt die Reihenfolge der moderierten Runde.

**Moderierte Runde (#563):**

- `/runde/neu` stellt den Link zusammen (Verweis „Für Unterricht und Workshop“ in der Fußzeile). Der Link hat die Form
  `/runde?stufe=2&start=4711&halbzeit=1`. Ein unvollständiger Link startet keine normale Partie, sondern zeigt einen Hinweis.
- Gleicher Link und gleiche Entscheidungen ergeben dieselbe Partie. Sobald sich Entscheidungen unterscheiden, laufen die
  Partien auseinander. Name, Anrede und ab Stufe 2 die Partei wählen die Teilnehmenden selbst.
- Der Halbzeit-Stopp zeigt nach Monat 24 die bisherigen Schlüsselmomente und drei offene Fragen. Weiter geht es per Knopf;
  das Spiel kann nicht prüfen, ob die Gruppe so weit ist.
- Alle fünf Karten erscheinen immer, auch ohne Inhalt, damit die Gruppe dieselben Karten vor sich hat. „Überspringen“ entfällt.
- Der Ausdruck enthält Karten und Notizen, aber nicht die Note, weil die Karten vor den Punkten stehen.
- Es geht keine Spielstatistik an den Server, auch nicht anonym. Eingeloggte speichern ihren Spielstand weiter in der Cloud.
- Die Einstellungen stehen im Spielstand (`moderierteRunde`) und im `sessionStorage`. Nach einem Neuladen führt das Spiel
  zur Runde zurück und bietet die begonnene Partie an.
- Code: `core/moderierteRunde.ts`, `ui/screens/RundeErstellen.tsx`, `ui/components/HalbzeitStopp/`,
  `ui/components/Nachbesprechung/RundenDruck.tsx`.

---

### Glossar

Das Glossar erklärt 35 Begriffe, jeweils getrennt in „So im Spiel“ und „In der Wirklichkeit“. Jede Realitätskarte und
die passenden Spieltipps öffnen direkt ihren Eintrag. Reine Spielbegriffe ohne amtliche Entsprechung (Politisches
Kapital, Kongruenz) sind als solche markiert, alle anderen nennen mindestens eine Quelle.

- Einträge und Kategorien: `frontend/src/data/glossar.ts`, Texte: `glossar.entries` in `game.json` (de und en)
- Adressen aller Quellen: `frontend/src/data/quellen.ts`, auch für die Realitätskarten
- Ändert sich die Rechtslage oder eine Spielregel, müssen die betroffenen Texte mitgeprüft werden. Zahlen aus den
  Spielregeln kommen über `glossarWerte` direkt aus den Konstanten.

## 10.7 Handreichung

Eine gemeinsame Handreichung für Schule und Workshop: Ablauf für 90 Minuten, Beobachtungsbogen, Arbeitsblatt mit
Erwartungshorizont, Übersicht der Modellgrenzen. Vorher wird gemessen, wie lange eine Legislatur tatsächlich dauert.
Vor dem Einsatz in Schulen sollte eine Fachperson aus der Politikdidaktik Lernziele und Karten prüfen.

Ein Klassencode oder Konten für Lerngruppen sind zurückgestellt, bis Lehrkräfte konkret danach fragen.
