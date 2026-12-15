# Übergabe: GraviTrax-Bahnplaner als PWA

Dec 15, 2026 · @Nico

## Ziel und Kontext

Der Bahnplaner wird aus dem Claude-Artefakt in eine eigenständige PWA überführt, gehostet als GitHub Page wie Kernwacht (Repo `Lycidas42/kernwacht`). Die App schlägt aus dem eigenen Teilebestand Kugelbahnen vor, prüft und simuliert sie und erzeugt eine grafische Bauanleitung.

- **Nutzer:** zunächst Nico und Freunde, Bestand pro Person verschieden.
- **Quelle:** der Prototyp als eine HTML-Datei (rund 900 Zeilen Vanilla-JS, kein Framework), liegt dieser Übergabe bei als `index.html`.
- **Name:** „GraviTrax“ ist eine Marke von Ravensburger. Für eine öffentliche oder Store-Version braucht die App einen eigenen Namen und den Hinweis, dass sie kompatibel, aber nicht offiziell ist. Arbeitstitel im Repo frei wählbar, z. B. `kugelbahn-planer`.
- **Stand des Prototyps:** Artefakt „GraviTrax Bahnplaner“ in Claude, Version vom 14.12.2026.

## Stand des Prototyps

Der Prototyp deckt Bestand, Generator, Prüfung, Simulation, Bauanleitung und Speichern ab; alles läuft im Browser ohne Server.

| Bereich | Umfang |
| --- | --- |
| Brett | Hex-Raster 9×7, 12×9 oder 15×11 (Standard), Felder A1–O11, Draufsicht mit Farben je Elementtyp |
| Bestand | Stückzahl je Teil, Voreinstellung Starter-Set, Summen-Anzeige, Export als Text |
| Generator | Tiefensuche mit Zurücksetzen, mehrere Starts und 3-fach-Start, Äste laufen in Ziel, Trichter oder Kreuzung zusammen, zielgerichtete Rückführung, Ebenen beim Start, Zeitbudget ca. 2 s |
| Prüfung | Anschlüsse, Gefälle, Abstände unter Schienen, Kreuzungen von Schienen, Ebenen, Trichter, Bestand |
| Simulation | Zeitbasiert, mehrere Kugeln gleichzeitig mit eigener Farbe, Weichen in Ankunftsreihenfolge, Zusammenstöße, Schwungmodell, Höhenprofil |
| Bearbeiten | Feld antippen: Element, Höhe, Drehung ändern; Prüfung läuft sofort |
| Bauanleitung | Schritt für Schritt, 3D-Ansicht drehbar in 30°-Schritten plus 2D-Draufsicht, Schrittauswahl, Liste |
| Speichern | Bahnen im Claude-Konto (Artefakt-Datenbank), sonst Browser; Teilen als JSON-Text |

Nicht enthalten: Bauen unter Ebenen, Tunnel und Basisstein, Lift, Pro- und Power-Elemente, echte Physik.

## Fachliches Modell

Alle Regeln sind Annahmen aus Gesprächen mit Nico und gehören in eine eigene, testbare Regeldatei. Werte in halben Ebenen (hE): großer Höhenstein = 2 hE, kleiner = 1 hE.

**Raster und Seiten.** Axiale Hex-Koordinaten (q, r), Seiten 0–5 = O, NO, NW, W, SW, SO. Eine Schiene verbindet Seite `s` eines Elements mit Seite `s+3` eines Elements 2, 3 oder 4 Felder weiter (kurz, mittel, lang). Direkt benachbarte Elemente verbinden sich nur auf gleicher Höhe.

**Elemente und Öffnungen** (rot = Drehung 0–5):

| Element | Öffnungen | Verhalten |
| --- | --- | --- |
| Start | rot | gibt eine Kugel ab, Schwung 0,7 |
| Start 3-fach | rot, rot+2, rot+4 | drei Kugeln gleichzeitig, je eine Richtung |
| Kurve | rot, rot+2 | 60°-Knick, beide Richtungen |
| Kreuzung | rot/rot+3 und rot+1/rot+4 | zwei gerade Wege; zwei Abschnitte dürfen sich hier treffen |
| Weiche | Eingang rot+3, Ausgänge rot+1, rot+5 | schaltet je Kugel um, in Ankunftsreihenfolge |
| Magnetkanone | Eingang rot+3, Ausgang rot | Schwung 1; Schiene danach flach oder bis 3 Ebenen steigend |
| Trichter | alle außer Säulenseiten, Ausgang rot | sitzt direkt in einer Ebene, Kugel fällt in den Fänger auf der Platte (Höhe 0), Schwung danach 0,3 |
| Ziel | alle | nimmt Kugeln von allen Seiten auf |

**Schienen.** Gefälle höchstens 3 / 4 / 5 hE (kurz / mittel / lang). Flach erlaubt, solange Schwung reicht. Eine Schiene über ein belegtes Feld braucht 3 hE Abstand zum Element darunter; zwei Schienen über einem Feld ebenfalls 3 hE.

**Schwung** (0 bis 1, fällt er unter 0, bleibt die Kugel liegen):

```latex
m_{neu} = \min(1,\; m - c_{Schiene} + 0{,}2 \cdot \Delta h) - c_{Element}
```

- c(Schiene): kurz 0,10, mittel und lang 0,08; Steigung nach Kanone kostet 0,12 je hE.
- c(Element): Kurve und Weiche 0,22, Kreuzung 0,12, Kanone, Trichter, Ziel 0.
- Kalibrierung laut Nico: abwechselnd mittlere/lange Schiene und Element schafft 3–4 Paare.

**Ebene.** Deckt 19 Felder ab (Mitte plus zwei Ringe), liegt auf drei gleich hohen Säulen an jeder zweiten Ecke (Mitte + 2·Richtung 0, 2, 4). Elemente darauf brauchen nur die Steine über der Ebene. Unter einer Ebene darf derzeit nichts stehen; Schienen durch die Ebene sind verboten.

**Simulation.** Kugeln rollen mit konstanter Geschwindigkeit (200 px/s im Prototyp). Zwei Kugeln innerhalb von 0,35 s am selben Element (außer Ziel und Start) gelten als Zusammenstoß.

## Architektur

Gleiches Muster wie Kernwacht: statische PWA auf GitHub Pages, Daten lokal, Supabase nur für Sync und Teilen. Der Kern aus Modell, Prüfung, Simulation und Generator wird ohne DOM geschrieben, damit er im Web Worker läuft und mit Vitest getestet werden kann.

*Diagram: Der Kern läuft ohne Oberfläche und ist einzeln testbar (Architektur der PWA · Oberfläche, Kern, Speicher)*

- **Stack:** Vite + TypeScript, `vite-plugin-pwa` für Manifest und Service Worker, Deploy per GitHub Action auf GitHub Pages. Oberfläche zunächst ohne Framework wie im Prototyp, oder Preact, falls die Bedienung wächst.
- **Generator im Web Worker:** Er rechnet heute bis zu 2,5 s auf dem Haupt-Thread. Im Worker bleibt die Oberfläche flüssig, er kann länger suchen und Zwischenstände melden.
- **3D:** Die selbstgebaute isometrische SVG-Ansicht reicht für Phase 1. Für freies Drehen und Zoomen später three.js mit einfachen Geometrien je Element.
- **Daten:** Bestand und Bahnen in IndexedDB. Supabase-Tabellen `inventories` und `tracks` je Nutzer, Teilen über einen Link mit Bahn-ID.
- **Determinismus:** Der Generator nutzt einen Seed-Zufallsgenerator (Mulberry32). Gleicher Seed, Bestand und Einstellungen ergeben dieselbe Bahn; das macht Tests und Fehlerberichte reproduzierbar.

## Datenformate

Beide Formate stammen aus dem Prototyp und sollen unverändert lesbar bleiben, damit gespeicherte Bahnen und kopierte Texte weiter funktionieren. Neue Felder nur ergänzen, `v` hochzählen.

**Bestand** (Stückzahl je Teil; `basis` ist veraltet und wird ignoriert):

```json
{"start":0,"start3":1,"kurve":65,"weiche":1,"kreuzung":11,"kanone":3,"trichter":1,"faenger":1,"ziel":1,"ebene":2,"kurz":41,"mittel":30,"lang":14,"gross":95,"klein":32}
```

**Bahn, Version 1:**

```json
{"v":1,
 "settings":{"len":100,"board":"15x11","lvl":6,"ns":1,"neb":1,"nb":1,"gap":1},
 "cells":[[q,r,h,"kurve",rot], …],
 "rails":[["q,r",seite,"q,r",seite,g], …],
 "ebenen":[[q,r,h], …]}
```

- `h` = absolute Höhe in halben Ebenen; die Steine darunter ergeben sich aus `h` minus Ebenenhöhe.
- `g` = 1, 2, 3 für kurz, mittel, lang.
- Feldnamen wie „D6“ entstehen aus versetzten Koordinaten: Spalte = q + (r − (r & 1)) / 2, Zeile = r.
- Im Konto gespeicherte Bahnen liegen im Prototyp als `{name, savedAt, elemente, data}` mit `data` = Bahn-JSON als Text. Diese Bahnen hängen am Artefakt und lassen sich nur als Text in die App übernehmen; dafür gibt es in der App „Bahn aus Text laden“.

## Phasenplan

Zuerst wird der Prototyp ohne Funktionsänderung in Module zerlegt und mit Tests abgesichert; neue Funktionen kommen erst danach.

1. **Gerüst und Deploy.** Repo anlegen, Vite + TypeScript + Vitest, `vite-plugin-pwa`, GitHub Action für GitHub Pages. Fertig, wenn eine leere App installierbar und offline startbar ist.
2. **Kern herauslösen.** Modell, Regeln, Prüfung, Simulation und Generator aus `index.html` in `src/core/` übernehmen, ohne DOM. Fertig, wenn die Testfälle unten dieselben Ergebnisse liefern wie der Prototyp (gleicher Seed, gleiche Bahn).
3. **Oberfläche übertragen.** Brett, Bearbeiten, Simulation, Bauanleitung 2D/3D, Bestand. Generator in einen Web Worker mit Fortschritt und Abbrechen.
4. **Speichern und Teilen.** IndexedDB lokal, Import von Bestand und Bahnen als Text, dann Supabase-Sync und Teilen per Link.
5. **Modell erweitern.** Bauen unter Ebenen (zwei Stockwerke auf einem Feld), Tunnel mit Basisstein, Lift, weitere Elemente aus Nicos Bestand; je Element Regeln plus Tests.
6. **Bedienung.** Start und Ziel selbst setzen, Bahn per Hand verlängern, Schienen verlegen, Rückgängig; three.js-Ansicht mit freiem Drehen.
7. **Veröffentlichen.** Eigener Name statt „GraviTrax“, Hinweis „kompatibel, nicht offiziell“; danach ggf. Play Store, z. B. als Trusted Web Activity – wie für Kernwacht erwogen.

## Offene Annahmen

Diese Punkte sind im Prototyp geschätzt und sollten mit echten Teilen geprüft werden, bevor die Regeln festgeschrieben werden.

- [ ] Lage der Säulen unter der Ebene: angenommen an jeder zweiten Ecke des 19-Felder-Sechsecks.
- [ ] Ausgänge des 3-fach-Starts: angenommen im 120°-Abstand.
- [ ] Winkel der Kreuzung: angenommen zwei gerade Wege, die sich im 60°-Winkel schneiden.
- [ ] Schwungwerte (Kosten je Element und Schiene, Gewinn 0,2 je halbe Ebene Gefälle, 0,3 nach Trichter, 0,7 am Start) an echten Testbahnen kalibrieren.
- [ ] Höchstes Gefälle je Schienenlänge (1½ / 2 / 2½ Ebenen) und Mindestabstand 1½ Ebenen unter Schienen.
- [ ] Ob der Fänger einen Basisstein braucht und welche weiteren Teile Basissteine nutzen (bisher nur Tunnel bekannt).
- [ ] Steigung nach der Magnetkanone: bis 3 Ebenen, unabhängig von der Schienenlänge?
- [ ] Stückzahlen der Starter-Set-Voreinstellung: Kurven 21, Kreuzungen 3, Weichen 2, Ebenen 2, große Höhensteine 40, kleine 12 laut Anleitung; Schienen, Ziel und Fänger geschätzt.

## Projekt einrichten und Startauftrag

Im Claude-Projekt liegen diese Übergabe und die Prototyp-Datei `index.html` als Projektwissen; gebaut wird im Repo mit Claude Code.

1. Claude-Projekt anlegen, diese Übergabe und `index.html` hochladen.
2. Repo anlegen (Name frei, z. B. `Lycidas42/kugelbahn-planer`), `index.html` als `prototype/index.html` einchecken, GitHub Pages aktivieren.
3. Als Projektanweisung eintragen:

```markdown
Du entwickelst den Kugelbahn-Planer weiter: eine PWA, die aus dem eigenen GraviTrax-Bestand Bahnen erzeugt, prüft, simuliert und als Bauanleitung zeigt. Maßgeblich sind die Übergabe (Regeln, Datenformate, Phasen) und prototype/index.html. Regeln änderst du nur mit Test und nennst die Annahme. Antworten auf Deutsch.
```

**Erster Auftrag an Claude Code** (Phase 1 und 2):

```markdown
Lies prototype/index.html und die Übergabe. Lege ein Vite+TypeScript-Projekt mit Vitest und vite-plugin-pwa an, mit GitHub Action für GitHub Pages. Übertrage Modell, Regeln, Prüfung, Simulation und Generator ohne Funktionsänderung nach src/core/ (kein DOM). Schreibe Tests für die Testfälle der Übergabe: gleicher Seed und Bestand ergeben im Kern dieselbe Bahn wie im Prototyp. Noch keine Oberfläche außer einer Testseite, die eine Bahn als SVG zeigt.
```

**Testfälle** (Werte aus dem Prototyp, Brett 15×11, Starthöhe 6, 1 Durchgang):

| Fall | Bestand | Erwartung im Prototyp |
| --- | --- | --- |
| Starter-Set | Voreinstellung | funktioniert, 19–20 Elemente, 30–44 Höhensteine |
| Nur 3-fach-Start | Starter-Set mit start 0, start3 1 | funktioniert, alle 3 Kugeln im Ziel |
| Nicos Bestand | JSON aus „Datenformate“, 2 Ebenen | funktioniert, 36–43 Elemente, 3 von 3 Kugeln im Ziel |
| Viele Starts | start 3, kreuzung 4, kurve 30, gross 80, klein 20 | funktioniert, Kreuzungen teils von zwei Kugeln genutzt |
| Zu wenig Teile | Starter-Set mit kurve 2 | Diagnose nennt „mehr Kurven“ |
| Kein Ziel | ziel 0 | Diagnose „Kein Ziel im Bestand“ |

Dazu Einzeltests für die Regeln: Schiene bergauf ohne Kanone schlägt fehl, Kanone schafft 3 Ebenen Steigung, Schwung reicht für 3 Paare mittlere Schiene + Kurve, nicht für 4, Trichter ohne Ebene ist ein Fehler, Weiche schaltet in Ankunftsreihenfolge.
