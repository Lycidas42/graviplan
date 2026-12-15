/** Hilfen rund um Bahn, Ebenen und Teileverbrauch. */
import { DIRS, hexD, key, m6 } from './board';
import { GN, ports } from './rules';
import type { Cell, Ebene, Layout, Rail } from './types';

type WithEbenen = { ebenen?: Ebene[] };
type WithCells = { cells: Map<string, Cell> };

export const isT = (c: Cell) => c.el.type === 'trichter';
/** Ebene, die das Feld (q, r) abdeckt. */
export const ebOf = (L: WithEbenen, q: number, r: number) => (L.ebenen || []).find((e) => hexD(q, r, e.q, e.r) <= 2);
/** Grundhöhe eines Felds: Ebenenhöhe oder 0. */
export const baseH = (L: WithEbenen, q: number, r: number) => {
  const e = ebOf(L, q, r);
  return e ? e.h : 0;
};
/** Die 19 Felder einer Ebene. */
export const ebCells = (e: { q: number; r: number }) => {
  const a: [number, number][] = [];
  for (let dq = -2; dq <= 2; dq++) for (let dr = -2; dr <= 2; dr++) if (hexD(dq, dr, 0, 0) <= 2) a.push([e.q + dq, e.r + dr]);
  return a;
};
export interface Pillar {
  k: string;
  q: number;
  r: number;
  h: number;
  e: Ebene;
  dup?: boolean;
}
/** Säulen einer Ebene: an jeder zweiten Ecke (Mitte + 2·Richtung 0, 2, 4). */
export const ePillars = (e: Ebene): Pillar[] =>
  [0, 2, 4].map((s) => {
    const q = e.q + 2 * DIRS[s][0],
      r = e.r + 2 * DIRS[s][1];
    return { k: key(q, r), q, r, h: e.h, e };
  });
export const pillars = (L: WithEbenen) => {
  const m = new Map<string, Pillar>();
  (L.ebenen || []).forEach((e) =>
    ePillars(e).forEach((p) => {
      if (m.has(p.k)) m.get(p.k)!.dup = true;
      else m.set(p.k, p);
    }),
  );
  return m;
};
/** Höhe am Rand s: Der Trichter gibt am Ausgang auf Höhe 0 (Fänger) ab. */
export const endH = (c: Cell, s: number) => (isT(c) && s === c.el.rot ? 0 : c.h);
export const startsOf = (L: WithCells) =>
  [...L.cells.values()].filter((c) => c.el.type === 'start' || c.el.type === 'start3').sort((a, b) => a.r - b.r || a.q - b.q);

/** Nachbar über Seite s: per Schiene oder direkt angrenzend. */
export function conn(L: WithCells & { rails: Rail[] }, k: string, s: number) {
  for (let i = 0; i < L.rails.length; i++) {
    const R = L.rails[i];
    if (R.a === k && R.sa === s) return { to: R.b, entry: R.sb, rail: R, ri: i };
    if (R.b === k && R.sb === s) return { to: R.a, entry: R.sa, rail: R, ri: i };
  }
  const c = L.cells.get(k)!,
    [dq, dr] = DIRS[s],
    k2 = key(c.q + dq, c.r + dr),
    n = L.cells.get(k2);
  if (n && ports(n.el).includes(m6(s + 3))) return { to: k2, entry: m6(s + 3), direct: true as const };
  return null;
}

/** Verbrauchte Teile einer Bahn. */
export function usage(L: Pick<Layout, 'cells' | 'rails' | 'ebenen'>) {
  const u: Record<string, number> = {},
    add = (k: string, n: number) => {
      u[k] = (u[k] || 0) + n;
    };
  for (const c of L.cells.values()) {
    add(c.el.type, 1);
    if (isT(c)) {
      add('faenger', 1);
      continue;
    }
    const s = Math.max(0, c.h - baseH(L, c.q, c.r));
    add('gross', Math.floor(s / 2));
    add('klein', s % 2);
  }
  (L.ebenen || []).forEach((e) => {
    add('ebene', 1);
    add('gross', 3 * Math.floor(e.h / 2));
    add('klein', 3 * (e.h % 2));
  });
  for (const R of L.rails) add(GN[R.g], 1);
  for (const k in u) if (!u[k]) delete u[k];
  return u;
}

export const emptyLayout = (): Layout => ({ cells: new Map(), rails: [], n: 0, ns: 0, ebenen: [] });
