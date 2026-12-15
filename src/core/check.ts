/** Prüfung einer Bahn: Anschlüsse, Gefälle, Abstände, Ebenen, Trichter, Bestand. */
import { DIRS, DN, fmt, hexD, inB, key, kq, lab, labc, type Board } from './board';
import { baseH, ebCells, ebOf, endH, isT, pillars, stoneAlloc, usage } from './model';
import { CLEAR, GN, LABEL, inHole, ports } from './rules';
import { simulate, type SimResult } from './simulate';
import type { Inventory, Issue, Layout, PartKey } from './types';

export function check(L: Pick<Layout, 'cells' | 'rails' | 'ebenen'>, inv: Inventory, board: Board): Issue[] {
  const iss: Issue[] = [],
    cells = [...L.cells.values()];
  if (!cells.some((c) => c.el.type === 'start' || c.el.type === 'start3')) iss.push({ lvl: 'err', msg: 'Kein Start gesetzt' });
  if (!cells.some((c) => c.el.type === 'ziel')) iss.push({ lvl: 'err', msg: 'Kein Ziel gesetzt' });
  const PL = pillars(L),
    EB = L.ebenen || [];
  EB.forEach((e, i) => {
    if (!ebCells(e).every(([q, r]) => inB(board, q, r))) iss.push({ lvl: 'err', msg: 'Die Ebene um ' + lab(e.q, e.r) + ' ragt über das Brett hinaus' });
    if (e.h < 2) iss.push({ lvl: 'err', msg: 'Die Ebene um ' + lab(e.q, e.r) + ' liegt zu tief' });
    EB.forEach((f, j) => {
      if (j > i && hexD(e.q, e.r, f.q, f.r) <= 4) iss.push({ lvl: 'err', msg: 'Die Ebenen um ' + lab(e.q, e.r) + ' und ' + lab(f.q, f.r) + ' überlappen' });
    });
  });
  L.cells.forEach((c) => {
    const e = ebOf(L, c.q, c.r);
    if (isT(c)) {
      if (!e) iss.push({ lvl: 'err', msg: 'Trichter in ' + labc(c) + ' braucht eine Ebene, in der er sitzt – darunter muss frei sein', keys: [c.k] });
      else if (c.h !== e.h) iss.push({ lvl: 'err', msg: 'Trichter in ' + labc(c) + ' muss direkt in der Ebene sitzen (Höhe ' + fmt(e.h) + ')', keys: [c.k] });
      else if (PL.has(c.k)) iss.push({ lvl: 'err', msg: 'Unter dem Trichter in ' + labc(c) + ' steht eine Säule – die Kugel kann nicht durchfallen', keys: [c.k] });
      return;
    }
    if (e && c.h < e.h) iss.push({ lvl: 'err', msg: LABEL[c.el.type] + ' in ' + labc(c) + ' liegt unter der Ebene – darunter zu bauen kann der Prototyp noch nicht', keys: [c.k] });
  });
  const u = usage(L, inv);
  for (const k in u) if (u[k] > (inv[k] || 0)) iss.push({ lvl: 'err', msg: 'Zu wenige Teile: ' + LABEL[k as PartKey] + ' – gebraucht ' + u[k] + ', vorhanden ' + (inv[k] || 0) });
  const over = new Map<string, { i: number; h: number }[]>(),
    AL = stoneAlloc(L, inv),
    tunUsed = new Map<string, number>();
  L.rails.forEach((R, i) => {
    const A = L.cells.get(R.a),
      B = L.cells.get(R.b);
    if (!A || !B) {
      iss.push({ lvl: 'err', msg: 'Schiene ' + GN[R.g] + ' hat an einem Ende kein Element', rails: [i], keys: [A ? A.k : R.b, B ? B.k : R.a] });
      return;
    }
    if (!ports(A.el).includes(R.sa)) iss.push({ lvl: 'err', msg: 'Schiene an ' + labc(A) + ' trifft keine Öffnung (Seite ' + DN[R.sa] + ') – drehen?', rails: [i], keys: [A.k] });
    if (!ports(B.el).includes(R.sb)) iss.push({ lvl: 'err', msg: 'Schiene an ' + labc(B) + ' trifft keine Öffnung (Seite ' + DN[R.sb] + ') – drehen?', rails: [i], keys: [B.k] });
    const [dq, dr] = DIRS[R.sa];
    for (let t = 1; t <= R.g; t++) {
      const q = A.q + dq * t,
        r = A.r + dr * t,
        k = key(q, r),
        hh = endH(A, R.sa) + ((endH(B, R.sb) - endH(A, R.sa)) * t) / (R.g + 1),
        c = L.cells.get(k),
        eb = ebOf(L, q, r);
      if (eb && hh < eb.h) iss.push({ lvl: 'err', msg: 'Schiene ' + labc(A) + ' → ' + labc(B) + ' führt in ' + lab(q, r) + ' durch die Ebene', rails: [i] });
      // Durch einen Turm mit Durchgang darf genau eine Schiene in Achsrichtung führen
      const through = !!c && hh < c.h + CLEAR && !!AL.cells.get(c.k)?.durch && c.tun === R.sa % 3 && inHole(hh - baseH(L, q, r)) && (tunUsed.get(c.k) ?? i) === i;
      if (through) tunUsed.set(c.k, i);
      if (c && hh < c.h + CLEAR && !through) iss.push({ lvl: 'err', msg: 'Schiene ' + labc(A) + ' → ' + labc(B) + ' stößt in ' + labc(c) + ' an das Element', rails: [i], keys: [c.k] });
      if (!over.has(k)) over.set(k, []);
      over.get(k)!.push({ i, h: hh });
    }
  });
  over.forEach((a, k) => {
    for (let x = 0; x < a.length; x++)
      for (let y = x + 1; y < a.length; y++)
        if (Math.abs(a[x].h - a[y].h) < CLEAR) {
          const [q, r] = kq(k);
          iss.push({ lvl: 'err', msg: 'Zwei Schienen kreuzen sich über ' + lab(q, r) + ' auf fast gleicher Höhe', rails: [a[x].i, a[y].i] });
        }
  });
  return iss;
}

export interface Evaluation {
  issues: Issue[];
  sim: SimResult;
  /** Bahn funktioniert: alle Kugeln im Ziel, keine Fehler, keine Zusammenstöße. */
  works: boolean;
  /** Kugeln im Ziel. */
  okBalls: number;
}

/** Prüfung plus Simulation wie `recompute()` im Prototyp. */
export function evaluate(L: Pick<Layout, 'cells' | 'rails' | 'ebenen'>, inv: Inventory, board: Board, per: number, gap: number, opts: { ebRail?: boolean } = {}): Evaluation {
  const issues = check(L, inv, board);
  const sim = simulate(L, per, gap, opts);
  sim.meets.forEach((m) => issues.push({ lvl: 'warn', msg: m.msg, keys: [m.k] }));
  for (const c of L.cells.values()) if (!sim.visited.has(c.k) && sim.balls.length) issues.push({ lvl: 'warn', msg: LABEL[c.el.type] + ' in ' + labc(c) + ' wird von keiner Kugel erreicht', keys: [c.k] });
  const okBalls = sim.balls.filter((b) => b.ok).length,
    errs = issues.filter((i) => i.lvl === 'err').length;
  return { issues, sim, okBalls, works: sim.balls.length > 0 && okBalls === sim.balls.length && !errs && !sim.meets.length };
}
