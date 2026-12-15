# Graviplan

Du entwickelst den Kugelbahn-Planer weiter: eine PWA, die aus dem eigenen GraviTrax-Bestand Bahnen erzeugt, prüft, simuliert und als Bauanleitung zeigt. Maßgeblich sind die Übergabe (docs/uebergabe.md: Regeln, Datenformate, Phasen) und prototype/index.html. Regeln änderst du nur mit Test und nennst die Annahme. Antworten auf Deutsch.

- `src/core/` bleibt ohne DOM (läuft später im Web Worker).
- Ändert sich der Generator absichtlich, müssen `tests/fixtures/prototype.json` und der Paritätstest bewusst angepasst werden; sonst gilt: gleicher Seed, gleiche Bahn wie im Prototyp.
- `prototype/index.html` nicht ändern.
