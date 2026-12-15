/**
 * Türme (7 Ebenen = 14 hE) und Türme mit Durchgang. Annahme: Eine Schiene passt durch den
 * Durchgang, wenn sie 4–9 hE über dem Fuß des Turms liegt (Loch von Ebene 2 bis 6, Schiene 1½ Ebenen hoch).
 */
import { describe, expect, it } from 'vitest';
import { CUSTOM_INV, PRESET, TURM_H, buildSteps, check, deserialize, durchStack, inHole, normalizeSettings, parseBoard, planTrack, serialize, stack, stepParts, stoneAlloc, usage } from '../src/core';
import { tickClock } from './cases';
import { PLENTY, build } from './helpers';

const B = parseBoard('15x11');

describe('Stapel', () => {
  it('Turm nur ab 7 Ebenen und nur, wenn einer frei ist', () => {
    expect(TURM_H).toBe(14);
    expect(stack(13, true)).toEqual({ turm: 0, gross: 6, klein: 1 });
    expect(stack(17, true)).toEqual({ turm: 1, gross: 1, klein: 1 });
    expect(stack(17, false)).toEqual({ turm: 0, gross: 8, klein: 1 });
    expect(durchStack(16)).toEqual({ turm: 0, durch: 1, gross: 1, klein: 0 });
  });
  it('Durchgang: 4–9 hE über dem Fuß', () => {
    expect([3, 4, 9, 10].map(inHole)).toEqual([false, true, true, false]);
  });
});

describe('Verbrauch', () => {
  const L = build().el(0, 2, 16, 'start', 0).el(4, 2, 14, 'kurve').el(8, 2, 10, 'ziel').layout();
  it('Türme gehen an die höchsten Stapel, jeder spart 7 große Steine', () => {
    expect(usage(L, { turm: 0 })).toMatchObject({ gross: 20 });
    const one = usage(L, { turm: 1 });
    expect(one).toMatchObject({ turm: 1, gross: 13 });
    expect(stoneAlloc(L, { turm: 1 }).cells.get('0,2')?.turm).toBe(1);
    expect(usage(L, { turm: 5 })).toMatchObject({ turm: 2, gross: 6 });
  });
});

describe('Schiene durch einen Turm mit Durchgang', () => {
  const mk = (tun?: number) => {
    const L = build().el(0, 2, 8, 'start', 0).rail([0, 2], 0, 1).el(2, 2, 6, 'ziel').el(1, 2, 16, 'kurve', 1).layout();
    const c = L.cells.get('1,2')!;
    L.cells.set(c.k, { ...c, tun });
    return L;
  };
  const bump = (L: ReturnType<typeof mk>, inv: object) => check(L, { ...PLENTY, ...inv } as any, B).filter((i) => i.msg.includes('stößt'));
  it('passt bei gleicher Achse und vorhandenem Turm mit Durchgang', () => {
    expect(bump(mk(0), { durch: 1 })).toEqual([]);
    expect(usage(mk(0), { durch: 1 })).toMatchObject({ durch: 1 });
  });
  it('stößt an bei falscher Achse oder ohne Turm mit Durchgang', () => {
    expect(bump(mk(1), { durch: 1 })).toHaveLength(1);
    expect(bump(mk(0), { durch: 0 })).toHaveLength(1);
    expect(bump(mk(undefined), { durch: 1 })).toHaveLength(1);
  });
  it('Speichern: v2 mit Achse, Lesen ergibt dieselbe Bahn', () => {
    const o = serialize(mk(0), normalizeSettings({}));
    expect(o.v).toBe(2);
    expect(deserialize(JSON.parse(JSON.stringify(o))).layout.cells.get('1,2')?.tun).toBe(0);
    expect(serialize(mk(undefined), normalizeSettings({})).v).toBe(1);
  });
});

describe('Generator mit Türmen', () => {
  it.each([1, 42, 4711])('Seed %i: Starthöhe 9 mit Türmen bleibt im Bestand und nutzt Türme', (seed) => {
    const inv = { ...PRESET, turm: 8, durch: 8 };
    const L = planTrack(inv, { lvl: 9 }, seed, { now: tickClock() }).layout;
    expect(L.cells.size).toBeGreaterThan(10);
    const u = usage(L, inv);
    for (const k in u) expect(u[k], k).toBeLessThanOrEqual((inv as any)[k] || 0);
    expect(u.turm).toBeGreaterThan(0);
    expect(check(L, inv, B).filter((i) => i.lvl === 'err' && /Zu wenige/.test(i.msg))).toEqual([]);
  });
  it('Bestand Custom, Starthöhe 9, Seed 7: liefert eine Bahn', () => {
    expect(planTrack(CUSTOM_INV, { lvl: 9 }, 7, { now: tickClock() }).layout.cells.size).toBeGreaterThan(10);
  });
});

describe('Bauanleitung: Teile je Schritt', () => {
  const L = build().el(0, 2, 16, 'start', 0).rail([0, 2], 0, 2).el(3, 2, 14, 'ziel').layout();
  const S = buildSteps(L, ['0,2', '3,2'], { turm: 2 });
  it('Türme stellen: ein Haken je Stapel; Elementschritt: Element und Schiene; Fertig: nichts', () => {
    expect(stepParts(L, S[0], { turm: 2 }).map((p) => p.id)).toEqual(['s:0,2', 's:3,2']);
    expect(stepParts(L, S[0], { turm: 2 })[0].label).toContain('1T+1G');
    expect(stepParts(L, S[2], { turm: 2 }).map((p) => p.id)).toEqual(['c:3,2', 'r:0']);
    expect(stepParts(L, S[2], { turm: 2 })[1].label).toBe('Schiene mittel B3 → E3');
    expect(stepParts(L, S[S.length - 1])).toEqual([]);
  });
});
