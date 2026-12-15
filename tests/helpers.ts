import { key, m6, DIRS } from '../src/core/board';
import type { Cell, Ebene, ElType, Layout, Rail } from '../src/core/types';

/** Kleiner Baukasten für Regeltests. */
export function build() {
  const cells = new Map<string, Cell>(),
    rails: Rail[] = [],
    ebenen: Ebene[] = [];
  const api = {
    el(q: number, r: number, h: number, type: ElType, rot = 0) {
      const k = key(q, r);
      cells.set(k, { k, q, r, h, el: { type, rot: m6(rot) } });
      return api;
    },
    rail(a: [number, number], sa: number, g: number) {
      const [dq, dr] = DIRS[sa];
      rails.push({ a: key(...a), sa, b: key(a[0] + dq * (g + 1), a[1] + dr * (g + 1)), sb: m6(sa + 3), g });
      return api;
    },
    ebene(q: number, r: number, h: number) {
      ebenen.push({ q, r, k: key(q, r), h });
      return api;
    },
    layout(): Layout {
      return { cells, rails, ebenen, n: cells.size, ns: 0 };
    },
  };
  return api;
}

/** Bestand, der für Regeltests nie knapp wird. */
export const PLENTY = { start: 9, start3: 9, kurve: 99, weiche: 9, kreuzung: 99, kanone: 9, trichter: 9, faenger: 9, ziel: 9, ebene: 9, kurz: 99, mittel: 99, lang: 99, gross: 999, klein: 999 };
