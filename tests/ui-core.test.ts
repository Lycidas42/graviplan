/** Bauanleitung und SVG-Ansichten für alle Bahnen aus dem Prototyp-Vergleich. */
import { describe, expect, it } from 'vitest';
import { buildSteps, deserialize, normalizeSettings, parseBoard, simulate } from '../src/core';
import { boardSVG } from '../src/render/board-svg';
import { isoSVG, topSVG } from '../src/render/build-svg';
import fixtures from './fixtures/prototype.json';

describe('Bauanleitung', () => {
  for (const f of fixtures.filter((x) => x.track.cells.length)) {
    it(`${f.case}, Seed ${f.seed}: Türme, Ebenen, je Element ein Schritt, Fertig`, () => {
      const { layout, settings } = deserialize(f.track);
      const sim = simulate(layout, 1, 1);
      const steps = buildSteps(layout, sim.order);
      expect(steps).toHaveLength(1 + layout.ebenen.length + layout.cells.size + 1);
      expect(steps[0].lab).toBe('Türme stellen');
      expect(steps.at(-1)!.lab).toBe('Fertig');
      // jede Schiene wird genau einmal eingehängt
      const hung = steps.flatMap((s) => [...(s.newR || [])]);
      expect(hung.sort((a, b) => a - b)).toEqual(layout.rails.map((_, i) => i));
      const board = parseBoard(normalizeSettings(settings).board);
      for (const st of steps) for (const rot of [0, 90, 210]) expect(isoSVG(layout, st, rot, board).s).not.toContain('NaN');
      for (const st of steps) expect(topSVG(layout, st, board).s).not.toContain('NaN');
      expect(boardSVG(layout, [], sim, board).body).not.toContain('NaN');
    });
  }
});
