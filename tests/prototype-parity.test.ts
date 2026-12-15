/**
 * Gleichheit mit dem Prototyp: gleicher Seed, gleicher Bestand, gleiche Einstellungen
 * und gleiche Uhr ergeben im Kern exakt dieselbe Bahn, dieselben Prüfmeldungen und
 * dasselbe Urteil wie prototype/index.html.
 *
 * Die Vergleichswerte in fixtures/prototype.json erzeugt `npm run fixtures`, indem es den
 * unveränderten Prototyp in Chromium lädt (Math.random → Seed, performance.now → Zähluhr).
 *
 * Bewusste Abweichung (2026-12-15): Der Generator setzt keine Magnetkanone mehr direkt hinter eine
 * Magnetkanone. Das betrifft nur Bestände mit mehr als einer Kanone (Fall „nico“). Dort gilt statt
 * Gleichheit: keine Kanonen-Kette, und funktioniert die Bahn des Prototyps, funktioniert auch unsere.
 */
import { describe, expect, it } from 'vitest';
import { serialize, type Layout, type SimResult } from '../src/core';
import { planFor } from './plans';
import fixtures from './fixtures/prototype.json';

/** Anzahl Stellen, an denen eine Kugel von einer Magnetkanone direkt in die nächste läuft. */
export const cannonChains = (L: Layout, sim: SimResult) =>
  sim.balls.reduce((n, b) => n + b.order.filter((k, i) => i > 0 && L.cells.get(k)?.el.type === 'kanone' && L.cells.get(b.order[i - 1])?.el.type === 'kanone').length, 0);

describe('Kern = Prototyp', () => {
  for (const f of fixtures) {
    it(`${f.case}, Seed ${f.seed}`, () => {
      const { plan, ev, verdict } = planFor(f.case, f.seed);
      if (f.case === 'nico') {
        expect(cannonChains(plan.layout, ev.sim)).toBe(0);
        if (f.verdict.startsWith('Bahn funktioniert')) expect(verdict.ok).toBe(true);
        return;
      }
      expect(serialize(plan.layout, plan.settings)).toEqual(f.track);
      expect(ev.issues.map((i) => i.msg)).toEqual(f.issues);
      expect(ev.sim.balls.map((b) => (b.ok ? 'ok' : 'no'))).toEqual(f.balls);
      expect(verdict.text).toBe(f.verdict);
    });
  }
});
