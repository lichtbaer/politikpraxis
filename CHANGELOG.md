# Changelog

Alle nennenswerten Änderungen am Spiel „Bundesrepublik“. Versionen folgen
[SemVer](https://semver.org/lang/de/); bis 1.0 können Minor-Versionen
Spielbalance und Spielstände verändern.

## [Unveröffentlicht]

### Neu im Spiel

- Das Glossar erklärt 35 statt 23 Begriffe, trennt „So im Spiel“ von „In der Wirklichkeit“ und nennt Quellen. Realitätskarten und Spieltipps öffnen direkt den passenden Eintrag.

### Balance

- Ausweichrouten belasten jetzt den Bundeshaushalt: Der Bund zahlt für den umgesetzten Teil des Gesetzes seinen Anteil (Länder-Pilot die Hälfte, Städtebündnis ein Drittel, EU-Ebene abzüglich Kofinanzierung), bei EU-Richtlinien erst mit der nationalen Umsetzung. Das Urteil rechnet mit denselben Beträgen statt mit den vollen Kosten. Die Routentabelle zeigt die Kosten vorab.

### Fehlerbehebungen

- Falsche Erklärungen im Glossar berichtigt: Koalitionsvertrag-Score (ein hoher Wert ist schlecht, nicht gut), Haushaltssaldo, Spielraum und Arbeitslosenquote.
- Unterstützte Minister-Initiativen fragen jetzt wie jedes andere Gesetz nach einer Gegenfinanzierung. Wer die Auswahl abbricht, entscheidet erneut über die Initiative.

## [0.6.0] – 2026-12-20

### Neu im Spiel

- **Alle vier Stufen spielbar**: Die Playtest-Sperre der Stufen 2 und 3 ist aufgehoben (#542).
- **Historisches Urteil als Mehrperspektiven-Urteil**: Punkte für Wirkung statt Gesinnung (Wirksamkeit, Solidität, Legitimation, Kohärenz); die Perspektiven verschiedener Stimmen werden nur angezeigt (#522).
- **Bundesrat nach dem Grundgesetz**: Einspruchs- und Zustimmungsgesetze, Zurückweisung von Einsprüchen, Vermittlungsausschuss, GG-Änderungen mit 2/3 (#521). Stellungnahme im ersten Durchgang als Frühwarnung (#530).
- **Verfassungskompromiss mit der Opposition**: Reform der Schuldenbremse über eine Verhandlung mit der Opposition, wirkt als Kreditspielraum (#533).
- **Bundesverfassungsgericht**: Urteil hängt vom Verfassungsrisiko des Gesetzes ab (#523).
- **Bundespräsident** kann auf Stufe 4 die Ausfertigung verweigern (Art. 82 GG); Reaktion: nachbessern, Organstreit oder öffentlicher Druck (#538).
- **EU-Route als Richtlinie oder Verordnung** wählbar: Richtlinie leichter im Rat, wirkt aber erst nach Umsetzung; Verordnung gilt sofort (#537).
- **Nationale Umsetzung von Richtlinien** ab Stufe 3 als Spieleraktion (12 PK, Frist 12 Monate). Wer sie versäumt, durchläuft ein Vertragsverletzungsverfahren bis zum EuGH-Zwangsgeld (#540). Bis zur Umsetzung zählt die Richtlinie nicht für Agenda und Urteil (#542).
- **Vertrauensfrage** führt zur vorgezogenen Neuwahl statt zum Game Over (#524).
- **Geführte erste Bundesrats-Blockade**: Ein Berater-Memo empfiehlt eine Ausweichroute (#534).
- **Monatszusammenfassung mit Ursachen**: Zustimmung, Koalition und Medienklima zeigen, woher die Veränderung kommt (#531).
- **Reale Folgen von Defiziten** statt eines Punktabzugs: Zinsen auf neue Schulden, Kritik von Bundesrechnungshof und Sachverständigenrat, Stabilitätsrat und ab Stufe 3 ein EU-Defizitverfahren (#547).
- **Lesbarere Oberfläche**: Kopfzeile und Layout für kleinere Bildschirme, Gesetzgebungsablauf auf einen Blick, Fachbegriffe mit Erklärung, farbenblind-taugliche Diagramme, eingefärbte Bundesratskarte (#544, #545, #546).

### Balance

- Wahl zählt als Bonus und Malus, Wahlprognose sinkt durch Amtsabnutzung (#519).
- Echte Trade-offs zwischen Städtebündnis, Länder-Pilot und EU-Route (#520).
- Bilanz bewertet die selbst verursachte Haushaltsbelastung statt des kumulierten Saldos (#529).
- Gesetzeskosten haben jetzt ein einheitliches Vorzeichen; neue Ausgabenprogramme lösen den Gegenfinanzierungs-Dialog korrekt aus (#541). Schuldenmachen gewinnt dadurch auf Stufe 3/4 deutlich seltener (Sim N=200: Stufe 3 von rund 90 auf 48 %, Stufe 4 von 90 auf 28 %; mit den Defizitfolgen aus #547 auf Stufe 4 wieder 33 %).
- Der Haushaltsfaktor im Urteil entfällt; Defizite wirken über reale Folgen (#547).
- Koalitionsvertrags-Score repariert (#525).

### Fehlerbehebungen

- Medien-Vorzeichen, Login-Sperre, Koalitions-Zugeständnis-Exploit, Haushalts-Untergrenze (#518).
- EU-Ausweichroute nach einer Bundesrats-Blockade startete nicht (Klick ohne Wirkung); fehlende Übersetzung „nach X Mo.“ in der Wirkungsvorschau (#542, #543).
- Fehlende Übersetzungen blieben im Produktions-Build leer, u. a. im Haushalt-Tab; „Mrd. Mrd.“ im Schuldenbremse-Widget; der Index der Haushaltslage war als Saldo in Mrd. € beschriftet (#548).
- Medienklima: Anzeige zeigte Schwellen (40/60), mit denen die Engine nicht rechnete; jetzt eine gemeinsame Quelle, Werte unverändert (#548).

### Technik und Betrieb

- Abhängigkeiten wegen neuer CVEs aktualisiert, Sentry 11 (#515, #516, #517, #493).
- Frontend-Healthcheck über 127.0.0.1, certbot-Befehle repariert (#514).
- CI: Pages-Deploy abschaltbar (`DOCS_PAGES_ENABLED`), gitleaks gepinnt (#535, #536).
- Balance-Simulation für alle Koalitionskonstellationen und Ausweichrouten (#532).

### Bekannte Einschränkungen

- Reine Ausgabenstrategien gewinnen auf Stufe 3/4 in der Simulation weiterhin oft (rund 80 %); #526 bleibt offen.
- Ausweichrouten buchen Gesetzeskosten nicht in den Haushalt.
- Konstellation CDP + SDP ist auf Stufe 3/4 deutlich schwerer (Partner kündigt), siehe #465.

### Davor (Sept./Okt. 2026, gekürzt)

Story-Arcs „Rüstungsexport“ und „Stahlkrise“, Landtagswahlen ändern Landeskoalitionen, Bundesrat ruft den Vermittlungsausschuss an, Spielende-Grund mit Sturz-Screen, Agenda-Ziele relativ zum Start, Content-Version im Spielstand, Grafik-/UX-Überarbeitung, AGPL-3.0, Balance-Sim auf echtem Content.
