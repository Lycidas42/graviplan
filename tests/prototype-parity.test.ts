/**
 * Gleichheit mit dem Prototyp: gleicher Seed, gleicher Bestand, gleiche Einstellungen
 * und gleiche Uhr ergeben im Kern exakt dieselbe Bahn, dieselben Prüfmeldungen und
 * dasselbe Urteil wie prototype/index.html.
 *
 * Die Vergleichswerte in fixtures/prototype.json erzeugt `npm run fixtures`, indem es den
 * unveränderten Prototyp in Chromium lädt (Math.random → Seed, performance.now → Zähluhr).
 */
import { describe, expect, it } from 'vitest';
import { serialize } from '../src/core';
import { planFor } from './plans';
import fixtures from './fixtures/prototype.json';

describe('Kern = Prototyp', () => {
  for (const f of fixtures) {
    it(`${f.case}, Seed ${f.seed}`, () => {
      const { plan, ev, verdict } = planFor(f.case, f.seed);
      expect(serialize(plan.layout, plan.settings)).toEqual(f.track);
      expect(ev.issues.map((i) => i.msg)).toEqual(f.issues);
      expect(ev.sim.balls.map((b) => (b.ok ? 'ok' : 'no'))).toEqual(f.balls);
      expect(verdict.text).toBe(f.verdict);
    });
  }
});
