/** Zeitbasierte Simulation: alle Kugeln rollen gleichzeitig, verarbeitet in Ankunftsreihenfolge. */
import { DN, edge, fmt, kq, lab, labc, px, secs } from './board';
import { conn, ebOf, endH, isT, startsOf } from './model';
import { HIT, LABEL, MAXD, SMOM, TMOM, UP, V, exitSide, momAfter, ports } from './rules';
import type { Cell, Layout } from './types';

export interface Pt {
  x: number;
  y: number;
  h: number;
}

export interface Ball {
  id: number;
  /** Index des Starts. */
  si: number;
  /** Richtung beim 3-fach-Start, sonst null. */
  dir: number | null;
  mom: number;
  start: string;
  t: number;
  t0: number;
  cur: Cell;
  e: number | null;
  pts: Pt[];
  times: number[];
  /** Besuchte Felder in Reihenfolge. */
  order: string[];
  done: boolean;
  ok?: boolean;
  msg?: string;
  /** Feld, an dem die Kugel scheitert. */
  at?: string;
}

export interface Meet {
  k: string;
  msg: string;
}

export interface SimResult {
  balls: Ball[];
  visited: Set<string>;
  meets: Meet[];
  /** Felder in der Reihenfolge des ersten Besuchs. */
  order: string[];
}

/** Ebene, auf der ein Element liegt (null = Platte oder Stapel). Ein Trichter sitzt in der Ebene, gibt aber auf die Platte aus. */
export function levelOf(L: Partial<Pick<Layout, 'ebenen'>>, c: Cell, out: boolean) {
  if (!L.ebenen || !L.ebenen.length) return null;
  const e = ebOf(L as Pick<Layout, 'ebenen'>, c.q, c.r);
  if (!e) return null;
  if (isT(c)) return out ? null : e;
  return c.h >= e.h ? e : null;
}

export function simulate(L: Pick<Layout, 'cells' | 'rails'> & Partial<Pick<Layout, 'ebenen'>>, per: number, gap: number, opts: { ebRail?: boolean } = {}): SimResult {
  const st: Record<string, number> = {},
    visited = new Set<string>(),
    visits: { k: string; t: number; id: number; type: string }[] = [],
    balls: Ball[] = [];
  const starts = startsOf(L);
  starts.forEach((s, si) => {
    for (let j = 0; j < per; j++) {
      const t = j * gap + (si * gap) / starts.length,
        dirs: (number | null)[] = s.el.type === 'start3' ? ports(s.el) : [null];
      dirs.forEach((d) => balls.push({ id: balls.length + 1, si, dir: d, mom: SMOM, start: s.k, t, t0: t, cur: s, e: null, pts: [], times: [], order: [], done: false }));
    }
  });
  const add = (b: Ball, p: Pt) => {
    if (b.pts.length) {
      const q = b.pts[b.pts.length - 1];
      b.t += Math.hypot(p.x - q.x, p.y - q.y) / V;
    }
    b.pts.push(p);
    b.times.push(b.t);
  };
  const fin = (b: Ball, ok: boolean, msg: string, at?: string) => {
    b.done = true;
    b.ok = ok;
    b.msg = msg;
    b.at = at;
  };
  for (let guard = 0; guard < 50000; guard++) {
    let b: Ball | null = null;
    for (const x of balls) if (!x.done && (!b || x.t < b.t)) b = x;
    if (!b) break;
    const cur = b.cur,
      e = b.e,
      [cx, cy] = px(cur.q, cur.r);
    visited.add(cur.k);
    b.order.push(cur.k);
    add(b, { x: cx, y: cy, h: cur.h });
    visits.push({ k: cur.k, t: b.t, id: b.id, type: cur.el.type });
    const res = exitSide(cur, e, st, b.dir);
    if (res.end) {
      fin(b, true, 'landet im Ziel ' + labc(cur));
      continue;
    }
    if (res.err) {
      fin(b, false, labc(cur) + ': Kugel ' + res.err, cur.k);
      continue;
    }
    const x = res.x as number;
    add(b, edge(cur, x));
    const c = conn(L, cur.k, x);
    if (!c) {
      fin(b, false, 'fällt in ' + labc(cur) + ' am Ausgang ' + DN[x] + ' von der Bahn', cur.k);
      continue;
    }
    const nx = L.cells.get(c.to);
    if (!nx) {
      fin(b, false, 'Schiene ab ' + labc(cur) + ' führt ins Leere', cur.k);
      continue;
    }
    const oh = endH(cur, x);
    if (res.boost) b.mom = 1;
    if (isT(cur)) b.mom = TMOM;
    const rail = 'rail' in c ? c.rail : undefined;
    if (rail) {
      const d = oh - nx.h,
        mn = res.boost ? -UP : 0,
        mx = MAXD[rail.g];
      if (d < mn) {
        fin(b, false, d < 0 ? 'Schiene ' + labc(cur) + ' → ' + labc(nx) + ' steigt an' + (res.boost ? ' – mehr als 3 Ebenen schafft auch die Magnetkanone nicht' : ', Kugel rollt zurück') : 'Schiene ' + labc(cur) + ' → ' + labc(nx) + ' liegt flach, Kugel bleibt liegen', cur.k);
        continue;
      }
      if (d > mx) {
        fin(b, false, 'Schiene ' + labc(cur) + ' → ' + labc(nx) + ' ist zu steil (' + fmt(d) + ' Ebenen), Kugel springt heraus', cur.k);
        continue;
      }
    }
    b.mom = momAfter(b.mom, rail ? rail.g : 0, rail ? oh - nx.h : 0, nx.el.type);
    if (b.mom < 0) {
      fin(b, false, 'verliert auf der flachen Strecke den Schwung und bleibt ' + (nx.el.type === 'kurve' || nx.el.type === 'weiche' ? 'in der ' + LABEL[nx.el.type] + ' ' : '') + 'in ' + labc(nx) + ' liegen', cur.k);
      continue;
    }
    // Eine Ebene ist etwas dicker als null: Elemente auf der Ebene liegen minimal höher als gleich hohe daneben.
    // Auf eine Ebene hinauf oder von ihr herunter geht es deshalb nur über eine Schiene (Nico, 2026-12-15).
    if (opts.ebRail !== false && !rail && nx.h === oh && levelOf(L, cur, true) !== levelOf(L, nx, false)) {
      fin(b, false, labc(cur) + ' und ' + labc(nx) + ': auf die Ebene oder von ihr herunter geht es nur über eine Schiene', cur.k);
      continue;
    }
    if (!rail && nx.h !== oh) {
      fin(b, false, labc(cur) + ' und ' + labc(nx) + ' liegen nicht auf gleicher Höhe' + (oh !== cur.h ? ' (die Kugel fällt aus dem Trichter in den Fänger auf der Platte)' : ''), cur.k);
      continue;
    }
    add(b, edge(nx, c.entry));
    b.cur = nx;
    b.e = c.entry;
    if (b.order.length > 300) fin(b, false, 'läuft im Kreis', cur.k);
  }
  const meets: Meet[] = [],
    seen = new Set<string>();
  const byK: Record<string, typeof visits> = {};
  visits.forEach((v) => {
    if (v.type !== 'ziel' && v.type !== 'start' && v.type !== 'start3') (byK[v.k] = byK[v.k] || []).push(v);
  });
  for (const k in byK) {
    const a = byK[k];
    for (let i = 0; i < a.length; i++)
      for (let j = i + 1; j < a.length; j++)
        if (a[i].id !== a[j].id && Math.abs(a[i].t - a[j].t) < HIT) {
          const id = [a[i].id, a[j].id].sort((x, y) => x - y).join('-');
          if (seen.has(id)) continue;
          seen.add(id);
          const [q, r] = kq(k);
          meets.push({ k, msg: 'Kugel ' + Math.min(a[i].id, a[j].id) + ' und ' + Math.max(a[i].id, a[j].id) + ' stoßen in ' + lab(q, r) + ' zusammen (bei ' + secs(Math.min(a[i].t, a[j].t)) + ')' });
        }
  }
  const order: string[] = [];
  visits
    .slice()
    .sort((a, b) => a.t - b.t)
    .forEach((v) => {
      if (!order.includes(v.k)) order.push(v.k);
    });
  return { balls, visited, meets, order };
}
