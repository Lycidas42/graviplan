# Graviplan

Kugelbahn-Planer als PWA: schlägt aus dem eigenen Teilebestand Bahnen vor, prüft und simuliert sie und erzeugt eine grafische Bauanleitung. Kompatibel mit GraviTrax, kein offizielles Produkt von Ravensburger.

- App: https://lycidas42.github.io/graviplan/
- Übergabe mit Regeln, Datenformaten und Phasenplan: [docs/uebergabe.md](docs/uebergabe.md)
- Ursprünglicher Prototyp (Stand 14.12.2026, unverändert als Referenz): [prototype/index.html](prototype/index.html)

## Aufbau

| Pfad | Inhalt |
| --- | --- |
| `src/core/` | Kern ohne DOM: Raster (`board`), Regeln und Schwung (`rules`), Ebenen und Teileverbrauch (`model`), Prüfung (`check`), Simulation (`simulate`), Generator (`generator`), Ablauf „Neue Bahn“ mit Diagnose (`plan`), Bahn-JSON v1, v2 mit Durchgangs-Türmen (`serialize`) |
| `src/core/steps.ts` | Schritte der Bauanleitung |
| `src/render/` | SVG als Text: Draufsicht (`board-svg`), Bauanleitung 3D und 2D (`build-svg`) |
| `src/worker/` | Generator im Web Worker, meldet Zwischenstände |
| `src/ui/` | Oberfläche (`app.ts`) und Worker-Anbindung mit Abbrechen (`gen-client.ts`) |
| `tests/` | Vitest: Gleichheit mit dem Prototyp, Testfälle der Übergabe, Regeltests |
| `tools/` | `prototype-fixtures.mjs` (Vergleichswerte aus dem Prototyp), `icons.mjs` (PWA-Icons) |

## Entwickeln

```sh
npm ci
npm run dev        # http://localhost:5173/graviplan/
npm test           # Vitest
npm run build      # Typprüfung + Build nach dist/
```

Push auf `main` baut, testet und veröffentlicht per GitHub Action auf GitHub Pages.

## Türme

Neben großen (2 hE) und kleinen (1 hE) Höhensteinen kennt der Kern zwei Türme mit fester Höhe von 7 Ebenen (14 hE): den Turm und den Turm mit Durchgang. Türme gehen an die höchsten Stapel und sparen je 7 große Steine; Steine dürfen darauf stehen. Durch einen Turm mit Durchgang darf genau eine Schiene in Achsrichtung führen, wenn sie 4–9 hE über dem Fuß des Turms liegt (Annahme: Loch von Ebene 2 bis 6, Schiene 1½ Ebenen hoch). Ohne Türme im Bestand verhält sich der Generator exakt wie der Prototyp.

## Gleichheit mit dem Prototyp

Der Generator begrenzt seine Suche über die Zeit (`performance.now()`). Damit Tests reproduzierbar sind, nimmt der Kern eine austauschbare Uhr (`planTrack(..., { now })`). Die Tests nutzen eine Zähluhr, die je Aufruf um 1/64 ms vorrückt.

`npm run fixtures` lädt den unveränderten Prototyp in Chromium, setzt `Math.random` auf den Seed und `performance.now` auf dieselbe Zähluhr und speichert Bahn, Prüfmeldungen und Urteil je Testfall in `tests/fixtures/prototype.json`. `tests/prototype-parity.test.ts` verlangt, dass der Kern exakt dasselbe liefert. Braucht Playwright mit Chromium (`npm i -D playwright && npx playwright install chromium`).
