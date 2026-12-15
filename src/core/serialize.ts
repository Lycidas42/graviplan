/** Bahn-JSON Version 1 wie im Prototyp (ser/deser). */
import { BOARDS, key, m6 } from './board';
import { startsOf } from './model';
import { TYPES } from './rules';
import type { Cell, ElType, Layout, Settings } from './types';

export interface TrackJSONv1 {
  v: 1;
  settings: Settings;
  cells: [number, number, number, ElType, number][];
  rails: [string, number, string, number, number][];
  ebenen: [number, number, number][];
}

export const serialize = (L: Layout, settings: Settings): TrackJSONv1 => ({
  v: 1,
  settings: { len: settings.len, board: settings.board, lvl: settings.lvl, ns: settings.ns, neb: settings.neb, nb: settings.nb, gap: settings.gap },
  cells: [...L.cells.values()].map((c) => [c.q, c.r, c.h, c.el.type, c.el.rot]),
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
    const [q, r, h, t, rot] = a;
    if (!TYPES.includes(t)) throw new Error('unbekanntes Element');
    const k = key(+q, +r);
    cells.set(k, { k, q: +q, r: +r, h: Math.max(0, +h | 0), el: { type: t, rot: m6(+rot | 0) } });
  });
  const rails = o.rails.map(([a, sa, b, sb, g]: any[]) => ({ a: String(a), sa: m6(+sa), b: String(b), sb: m6(+sb), g: Math.min(3, Math.max(1, +g | 0)) }));
  const ebenen = (o.ebenen || []).map(([q, r, h]: any[]) => ({ q: +q, r: +r, k: key(+q, +r), h: Math.max(2, +h | 0) }));
  return { layout: { cells, rails, ebenen, n: cells.size, ns: startsOf({ cells }).length }, settings };
}
