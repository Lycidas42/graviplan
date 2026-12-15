/** Hilfen rund um Bahn, Ebenen und Teileverbrauch. */
import { DIRS, hexD, key, m6 } from './board';
import { GN, TURM_H, durchStack, ports, stack, type Stack } from './rules';
import type { Cell, Ebene, Inventory, Layout, Rail } from './types';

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

/**
 * Höhenteile je Feld und je Säule. Türme aus dem Bestand gehen an die höchsten Stapel zuerst
 * (jeder Turm spart gleich viele große Steine, die Summe hängt also nicht von der Verteilung ab).
 * Säulen: Schlüssel „Ebenenindex:Säule 0–2“.
 */
export function stoneAlloc(L: Pick<Layout, 'cells' | 'ebenen'>, inv: Inventory = {}) {
  const items: { kind: 'c' | 'p'; k: string; s: number }[] = [],
    cells = new Map<string, Stack>(),
    pils = new Map<string, Stack>();
  // Felder mit Durchgang zuerst: sie brauchen einen Turm mit Durchgang
  let freeD = inv.durch || 0;
  for (const c of L.cells.values()) {
    if (isT(c)) continue;
    const s = Math.max(0, c.h - baseH(L, c.q, c.r));
    if (c.tun != null && s >= TURM_H && freeD > 0) {
      cells.set(c.k, durchStack(s));
      freeD--;
    } else items.push({ kind: 'c', k: c.k, s });
  }
  (L.ebenen || []).forEach((e, i) => [0, 1, 2].forEach((j) => items.push({ kind: 'p', k: i + ':' + j, s: e.h })));
  let free = inv.turm || 0;
  const res: Stack[] = new Array(items.length);
  items
    .map((_, i) => i)
    .sort((a, b) => items[b].s - items[a].s || a - b)
    .forEach((i) => {
      res[i] = stack(items[i].s, free > 0);
      free -= res[i].turm;
    });
  items.forEach((x, i) => (x.kind === 'c' ? cells : pils).set(x.k, res[i]));
  return { cells, pils };
}

/** Stapel einer Säule aus pillars(L). */
export const pillarStack = (A: ReturnType<typeof stoneAlloc>, L: Pick<Layout, 'ebenen'>, p: Pillar) => A.pils.get(L.ebenen.indexOf(p.e) + ':' + ePillars(p.e).findIndex((x) => x.k === p.k))!;

/** Stapel als Kurztext, z. B. „1T+2G+1K“. */
export const stackLabel = (st: Stack) => [st.durch ? st.durch + 'D' : '', st.turm ? st.turm + 'T' : '', st.gross ? st.gross + 'G' : '', st.klein ? st.klein + 'K' : ''].filter(Boolean).join('+');

/** Verbrauchte Teile einer Bahn. Mit Bestand werden vorhandene Türme statt Höhensteinen gezählt. */
export function usage(L: Pick<Layout, 'cells' | 'rails' | 'ebenen'>, inv: Inventory = {}) {
  const u: Record<string, number> = {},
    add = (k: string, n: number) => {
      u[k] = (u[k] || 0) + n;
    };
  const A = stoneAlloc(L, inv);
  for (const c of L.cells.values()) {
    add(c.el.type, 1);
    if (isT(c)) {
      add('faenger', 1);
      continue;
    }
    const st = A.cells.get(c.k)!;
    add('gross', st.gross);
    add('klein', st.klein);
    add('turm', st.turm);
    if (st.durch) add('durch', st.durch);
  }
  (L.ebenen || []).forEach((_, i) => {
    add('ebene', 1);
    for (let j = 0; j < 3; j++) {
      const st = A.pils.get(i + ':' + j)!;
      add('gross', st.gross);
      add('klein', st.klein);
      add('turm', st.turm);
    }
  });
  for (const R of L.rails) add(GN[R.g], 1);
  for (const k in u) if (!u[k]) delete u[k];
  return u;
}

export const emptyLayout = (): Layout => ({ cells: new Map(), rails: [], n: 0, ns: 0, ebenen: [] });
