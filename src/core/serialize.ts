/**
 * Bahn-JSON wie im Prototyp (ser/deser). Version 2 ergänzt nur ein 6. Feld je Zelle:
 * Achse des Durchgangs (Turm mit Durchgang). Ohne Durchgang bleibt es Version 1.
 */
import { BOARDS, key, m6 } from './board';
import { startsOf } from './model';
import { TYPES } from './rules';
import type { Cell, ElType, Layout, Settings } from './types';

export interface TrackJSONv1 {
  v: 1 | 2;
  settings: Settings;
  cells: ([number, number, number, ElType, number] | [number, number, number, ElType, number, number])[];
  rails: [string, number, string, number, number][];
  ebenen: [number, number, number][];
}

export const serialize = (L: Layout, settings: Settings): TrackJSONv1 => ({
  v: [...L.cells.values()].some((c) => c.tun != null) ? 2 : 1,
  settings: { len: settings.len, board: settings.board, lvl: settings.lvl, ns: settings.ns, neb: settings.neb, nb: settings.nb, gap: settings.gap },
  cells: [...L.cells.values()].map((c) => (c.tun != null ? [c.q, c.r, c.h, c.el.type, c.el.rot, c.tun] : [c.q, c.r, c.h, c.el.type, c.el.rot])),
  rails: L.rails.map((R) => [R.a, R.sa, R.b, R.sb, R.g]),
  ebenen: (L.ebenen || []).map((e) => [e.q, e.r, e.h]),
});

/** Liest eine Bahn; wirft bei ungültigem Text. `settings` enthält nur die vorhandenen Werte. */
export function deserialize(o: any): { layout: Layout; settings: Partial<Settings> } {
  if (!o || !Array.isArray(o.cells) || !Array.isArray(o.rails)) throw new Error('kein Bahn-Text');
  const st = o.settings || {},
    bd = (BOARDS as readonly string[]).includes(st.board) ? st.board : '15x11';
  const settings: Partial<Settings> = { board: bd };
  (['len', 'lvl', 'ns', 'neb', 'nb', 'gap'] as const).forEach((k) => {
    if (st[k] != null) settings[k] = +st[k];
  });
  const cells = new Map<string, Cell>();
  o.cells.forEach((a: any[]) => {
    const [q, r, h, t, rot, tun] = a;
    if (!TYPES.includes(t)) throw new Error('unbekanntes Element');
    const k = key(+q, +r),
      c: Cell = { k, q: +q, r: +r, h: Math.max(0, +h | 0), el: { type: t, rot: m6(+rot | 0) } };
    if (tun != null && [0, 1, 2].includes(+tun)) c.tun = +tun;
    cells.set(k, c);
  });
  const rails = o.rails.map(([a, sa, b, sb, g]: any[]) => ({ a: String(a), sa: m6(+sa), b: String(b), sb: m6(+sb), g: Math.min(3, Math.max(1, +g | 0)) }));
  const ebenen = (o.ebenen || []).map(([q, r, h]: any[]) => ({ q: +q, r: +r, k: key(+q, +r), h: Math.max(2, +h | 0) }));
  return { layout: { cells, rails, ebenen, n: cells.size, ns: startsOf({ cells }).length }, settings };
}
