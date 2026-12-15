/**
 * Generator: Tiefensuche mit Zurückgehen, mehrere Starts, Abschnitte dürfen in Trichter,
 * Ziel oder Kreuzung zusammenlaufen. 1:1 aus dem Prototyp übernommen; die Abhängigkeiten
 * vom DOM (Eingabefelder, globaler Bestand, Brett) kommen als `GenEnv` herein.
 *
 * Zeitbudget: Der Prototyp begrenzt die Suche mit `performance.now()`. Die Uhr ist hier
 * austauschbar (`env.now`), damit Tests mit einer Zähluhr reproduzierbar sind.
 */
import { DIRS, hexD, inB, key, kq, m6, off2ax, type Board } from './board';
import { baseH, ebCells, ebOf, ePillars, type Pillar } from './model';
import { GN, MAXD, SMOM, TMOM, TURM_H, UP, durchStack, inHole, momAfter, ports, stack, type Stack } from './rules';
import { rng } from './rng';
import { levelOf, simulate } from './simulate';
import { usage } from './model';
import type { Cell, Ebene, ElType, Inventory, Layout, Rail } from './types';

export interface GenEnv {
  inv: Inventory;
  board: Board;
  /** Durchgänge je Start (Prototyp: Feld „nb“). */
  nb: number;
  /** Gewünschte Ebenen (Prototyp: Feld „neb“). */
  neb: number;
  /** Abstand der Kugeln in s (Prototyp: Feld „gap“). */
  gap: number;
  /** Uhr in ms, Standard `performance.now`. */
  now: () => number;
  /** Regel „auf/von Ebenen nur über Schienen“; aus nur für den Vergleich mit dem Prototyp. */
  ebRail?: boolean;
  /**
   * Zwischenstand nach jedem Suchversuch. Darf die Uhr nicht benutzen und ändert nichts am
   * Ergebnis; dient nur der Anzeige (Web Worker).
   */
  onProgress?: (p: GenProgress) => void;
}

export interface GenProgress {
  /** Starthöhe, die gerade probiert wird (hE). */
  H: number;
  /** Bisherige Versuche in diesem generate-Aufruf. */
  tries: number;
  /** Elemente der bisher besten Bahn (0 = noch keine). */
  bestN: number;
  /** Die beste Bahn funktioniert. */
  good: boolean;
  /** Gewünschte Elemente. */
  target: number;
}

interface Open {
  k: string;
  side: number;
  h: number;
  boost: boolean;
  len: number;
  mom: number;
  per: number;
}

interface State {
  inv: Inventory;
  ebenen: Ebene[];
  cells: Map<string, Cell>;
  pil: Map<string, Pillar>;
  rails: Rail[];
  over: Map<string, number[]>;
  used: Set<string>;
  open: Open[];
  n: number;
  /** Was unter jedem gesetzten Element steht (für den Tausch gegen einen Turm mit Durchgang). */
  stk: Map<string, Stack>;
  /** Türme mit Durchgang, durch die schon eine Schiene führt. */
  tunR: Set<string>;
  /** Regel „auf/von Ebenen nur über Schienen“. */
  ebRail?: boolean;
}

type R = () => number;

interface Merge {
  tk: string;
  e: number;
  x: number;
  cross: boolean;
  d: number;
  type: ElType;
  h: number;
  mids: string[];
  midsH: number[];
  g: number;
}

interface Step {
  from: string;
  fs: number;
  xk: string;
  xq: number;
  xr: number;
  mids: string[];
  midsH: number[];
  g: number;
  nh: number;
  rot: number;
  e: number;
  x: number;
  t: 'kurve' | 'kreuzung';
}

type Cand =
  | { kind: 'merge' | 'cross'; g: number; w?: number }
  | { kind: 'finish'; w: number }
  | { kind: 'place'; g: number; d: number; type: ElType; rot: number; outs: number[]; w?: number };

const mkState = (inv: Inventory): State => ({ inv: { ...inv }, ebenen: [], cells: new Map(), pil: new Map(), rails: [], over: new Map(), used: new Set(), open: [], n: 0, stk: new Map(), tunR: new Set() });
const clone = (s: State): State => ({ inv: { ...s.inv }, ebenen: s.ebenen, cells: new Map(s.cells), pil: new Map(s.pil), rails: s.rails.slice(), over: new Map(s.over), used: new Set(s.used), open: s.open.slice(), n: s.n, stk: new Map(s.stk), tunR: new Set(s.tunR), ebRail: s.ebRail });

/* Werkzeuge auf einem Bauzustand. Schienen dürfen über Felder führen, wenn darunter 1½ Ebenen Platz ist und keine andere Schiene auf ähnlicher Höhe kreuzt */
function makeCtx(R: R, S: State, B: Board) {
  const { inv, cells, rails, over, used, pil, stk, tunR } = S;
  const occd = (k: string) => cells.has(k);
  const take = (k: string, n = 1) => {
    inv[k] = (inv[k] || 0) - n;
  };
  const can = (t: ElType, h: number, q: number, r: number) => {
    if ((inv[t] || 0) < 1) return false;
    const b = baseH(S, q, r);
    if (t === 'trichter') {
      const e = ebOf(S, q, r);
      return (inv.faenger || 0) >= 1 && !!e && h === e.h && !pil.has(key(q, r));
    }
    if (h < b) return false;
    const s = h - b,
      res = t === 'ziel' || t === 'start' || t === 'start3' ? 0 : 2,
      st = stack(s, (inv.turm || 0) >= 1);
    return (inv.gross || 0) >= st.gross + (res ? 1 : 0) && (inv.klein || 0) >= st.klein;
  };
  const place = (q: number, r: number, h: number, type: ElType, rot: number) => {
    take(type);
    if (type === 'trichter') take('faenger');
    else {
      const st = stack(h - baseH(S, q, r), (inv.turm || 0) >= 1);
      if (st.turm) take('turm', st.turm);
      take('gross', st.gross);
      take('klein', st.klein);
      stk.set(key(q, r), st);
    }
    const k = key(q, r);
    cells.set(k, { k, q, r, h, el: { type, rot: m6(rot) } });
    S.n++;
    return k;
  };
  const hasZ = () => (inv.ziel || 0) >= 1 || [...cells.values()].some((c) => c.el.type === 'ziel');
  /** Darf eine Schiene in Richtung side auf Höhe hh durch einen Turm mit Durchgang unter c führen? */
  const tunOK = (c: Cell, hh: number, side?: number) => {
    if (side == null || tunR.has(c.k)) return false;
    const b = baseH(S, c.q, c.r);
    if (c.h - b < TURM_H || !inHole(hh - b)) return false;
    return c.tun != null ? c.tun === side % 3 : (inv.durch || 0) >= 1;
  };
  const overOK = (k: string, hh: number, side?: number) => {
    const c = cells.get(k);
    if (c && hh < c.h + 3 && !tunOK(c, hh, side)) return false;
    const [q, r] = kq(k),
      eb = ebOf(S, q, r);
    if (eb && hh < eb.h) return false;
    return (over.get(k) || []).every((x) => Math.abs(x - hh) >= 3);
  };
  const cellOK = (k: string, h: number) => {
    const [q, r] = kq(k);
    if (h < baseH(S, q, r)) return false;
    return (over.get(k) || []).every((x) => x >= h + 3);
  };
  const addOver = (k: string, hh: number, side?: number) => {
    over.set(k, [...(over.get(k) || []), hh]);
    const c = cells.get(k);
    if (side == null || !c || hh >= c.h + 3) return;
    // Schiene führt durch einen Turm mit Durchgang: Stapel tauschen, falls noch nicht geschehen
    if (c.tun == null) {
      const old = stk.get(k);
      if (old) {
        take('turm', -old.turm);
        take('gross', -old.gross);
        take('klein', -old.klein);
      }
      const ds = durchStack(c.h - baseH(S, c.q, c.r));
      take('durch');
      take('gross', ds.gross);
      take('klein', ds.klein);
      stk.set(k, ds);
      cells.set(k, { ...c, tun: side % 3 });
    }
    tunR.add(k);
  };
  const midsFor = (q0: number, r0: number, side: number, g: number, h: number, d: number, avoid: Set<string> | null) => {
    const [dq, dr] = DIRS[side],
      m: string[] = [],
      mh: number[] = [];
    let newTun = 0;
    for (let i = 1; i <= g; i++) {
      const mq = q0 + dq * i,
        mr = r0 + dr * i,
        mk = key(mq, mr),
        hh = h - (d * i) / (g + 1);
      if (!inB(B, mq, mr) || !overOK(mk, hh, side) || (avoid && avoid.has(mk))) return null;
      const c = cells.get(mk);
      if (c && hh < c.h + 3 && c.tun == null && ++newTun > (inv.durch || 0)) return null;
      m.push(mk);
      mh.push(hh);
    }
    return { m, mh };
  };
  const mergeAt = (q0: number, r0: number, h: number, side: number, g: number, boost: boolean, avoid: Set<string> | null, mode: 'cross' | undefined, flatOK: boolean): Merge | null => {
    const [dq, dr] = DIRS[side],
      tq = q0 + dq * (g + 1),
      tr = r0 + dr * (g + 1),
      tk = key(tq, tr),
      ex = cells.get(tk);
    if (!ex) return null;
    const e = m6(side + 3),
      x = m6(e + 3);
    let cross = false;
    if (ex.el.type === 'trichter' && m6(e - ex.el.rot) % 2) return null;
    if (mode === 'cross') {
      if (ex.el.type !== 'kreuzung' || !ports(ex.el).includes(e) || used.has(tk + '|' + e) || used.has(tk + '|' + x) || !inB(B, tq + DIRS[x][0], tr + DIRS[x][1])) return null;
      cross = true;
    } else if (!(ex.el.type === 'ziel' || (ex.el.type === 'trichter' && ex.el.rot !== e)) || used.has(tk + '|' + e)) return null;
    const d = h - ex.h;
    if (g === 0 ? d !== 0 : d < (boost ? -UP : flatOK ? 0 : 1) || d > MAXD[g]) return null;
    // auf die Ebene oder herunter nur über eine Schiene
    if (g === 0) {
      const fc = cells.get(key(q0, r0));
      if (S.ebRail && fc && levelOf(S, fc, true) !== levelOf(S, ex, false)) return null;
    }
    const mm = midsFor(q0, r0, side, g, h, d, avoid);
    if (!mm) return null;
    return { tk, e, x, cross, d, type: ex.el.type, h: ex.h, mids: mm.m, midsH: mm.mh, g };
  };
  const commitMerge = (fromK: string, side: number, m: Merge, o: Open | null) => {
    if (m.g) take(GN[m.g]);
    m.mids.forEach((x, i) => addOver(x, m.midsH[i], side));
    used.add(m.tk + '|' + m.e);
    if (m.g) rails.push({ a: fromK, sa: side, b: m.tk, sb: m.e, g: m.g });
    if (m.cross) {
      used.add(m.tk + '|' + m.x);
      S.open.unshift({ k: m.tk, side: m.x, h: m.h, boost: false, len: (o ? o.len : 1) + 1, mom: o ? momAfter(o.mom, m.g, m.d, 'kreuzung') : 1, per: o ? o.per : 99 });
    }
  };
  const finish = (o: Open) => {
    if (![...cells.values()].some((x) => x.el.type === 'ziel' || x.el.type === 'trichter')) return false;
    interface QN {
      q: number;
      r: number;
      k: string;
      side: number;
      h: number;
      boost: boolean;
      mom: number;
      path: Step[];
    }
    const c0 = cells.get(o.k)!,
      seen = new Set<string>(),
      Q: QN[] = [{ q: c0.q, r: c0.r, k: o.k, side: o.side, h: o.h, boost: o.boost, mom: o.mom, path: [] }];
    const occ = (p: Step[], k: string) => p.some((s) => s.xk === k || s.mids.includes(k));
    const shuf = <T,>(a: T[]) => {
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(R() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    };
    const fits = (path: Step[]) => {
      const need: Record<string, number> = { kurve: 0, kreuzung: 0, gross: 0, klein: 0, kurz: 0, mittel: 0, lang: 0, turm: 0 };
      path.forEach((s) => {
        need[s.t]++;
        const st = stack(s.nh - baseH(S, s.xq, s.xr), (inv.turm || 0) > need.turm);
        need.turm += st.turm;
        need.gross += st.gross;
        need.klein += st.klein;
        if (s.g) need[GN[s.g]]++;
      });
      return need;
    };
    let found: { path: Step[]; m: Merge; from: string; side: number } | null = null;
    const depth = S.open.length > 1 || o.len >= o.per ? 5 : 3;
    for (let qi = 0; qi < Q.length && qi < 5000 && !found; qi++) {
      const n = Q[qi],
        need = fits(n.path),
        avoid = new Set<string>();
      n.path.forEach((s) => {
        avoid.add(s.xk);
        s.mids.forEach((m) => avoid.add(m));
      });
      for (const g of shuf([0, 1, 2, 3])) {
        if (g && (inv[GN[g]] || 0) < need[GN[g]] + 1) continue;
        const m = mergeAt(n.q, n.r, n.h, n.side, g, n.boost, avoid, undefined, true);
        if (m && momAfter(n.mom, g, m.d, m.type) >= 0) {
          found = { path: n.path, m, from: n.k, side: n.side };
          break;
        }
      }
      if (found) break;
      if (n.path.length >= depth) continue;
      for (const g of shuf([0, 1, 2, 3])) {
        if (g && (inv[GN[g]] || 0) < need[GN[g]] + 1) continue;
        const [dq, dr] = DIRS[n.side],
          xq = n.q + dq * (g + 1),
          xr = n.r + dr * (g + 1),
          xk = key(xq, xr);
        if (!inB(B, xq, xr) || occd(xk) || occ(n.path, xk)) continue;
        const mn = g ? (n.boost ? -UP : 0) : 0,
          mx = g ? Math.min(MAXD[g], n.h) : 0,
          e = m6(n.side + 3);
        for (let d = mn; d <= mx; d++) {
          const nh = n.h - d;
          if (nh < 0 || !cellOK(xk, nh)) continue;
          const sb = nh - baseH(S, xq, xr);
          if (sb < 0) continue;
          const sst = stack(sb, (inv.turm || 0) > need.turm);
          if ((inv.gross || 0) < need.gross + sst.gross + 1 || (inv.klein || 0) < need.klein + sst.klein) continue;
          const mm = midsFor(n.q, n.r, n.side, g, n.h, d, avoid);
          if (!mm) continue;
          const opts: ['kurve' | 'kreuzung', number, number][] = [];
          if ((inv.kurve || 0) > need.kurve) opts.push(['kurve', e, m6(e + 2)], ['kurve', m6(e - 2), m6(e - 2)]);
          if ((inv.kreuzung || 0) > need.kreuzung) opts.push(['kreuzung', e, m6(e + 3)]);
          for (const [t, rot, x] of opts) {
            const mo = momAfter(n.mom, g, d, t);
            if (mo < 0) continue;
            const sk = xk + '|' + x + '|' + nh;
            if (seen.has(sk)) continue;
            seen.add(sk);
            Q.push({ q: xq, r: xr, k: xk, side: x, h: nh, boost: false, mom: mo, path: [...n.path, { from: n.k, fs: n.side, xk, xq, xr, mids: mm.m, midsH: mm.mh, g, nh, rot, e, x, t }] });
          }
        }
      }
    }
    if (!found) return false;
    found.path.forEach((s) => {
      if (s.g) take(GN[s.g]);
      s.mids.forEach((x, i) => addOver(x, s.midsH[i], s.fs));
      place(s.xq, s.xr, s.nh, s.t, s.rot);
      used.add(s.xk + '|' + s.e);
      used.add(s.xk + '|' + s.x);
      if (s.g) rails.push({ a: s.from, sa: s.fs, b: s.xk, sb: s.e, g: s.g });
    });
    commitMerge(found.from, found.side, found.m, o);
    return true;
  };
  return { occd, take, can, place, hasZ, overOK, cellOK, addOver, midsFor, mergeAt, commitMerge, finish };
}

/* Mögliche nächste Schritte für das offene Bahnende, sortiert: wenig Gefälle (spart Höhe und Steine), Kanone zum Hochschießen, etwas Zufall */
function genCands(R: R, S: State, target: number, balls: number): Cand[] {
  const o = S.open[0],
    e = m6(o.side + 3),
    cands: (Cand & { w: number })[] = [],
    hasGoal = [...S.cells.values()].some((c) => c.el.type === 'ziel' || c.el.type === 'trichter'),
    kanTotal = (S.inv.kanone || 0) + [...S.cells.values()].filter((c) => c.el.type === 'kanone').length,
    mustEnd = S.n >= target || o.len >= o.per * 1.5,
    endOK = mustEnd || o.len >= Math.max(2, o.per * 0.6) || (hasGoal && o.len >= 2 && o.len >= o.per * 0.3);
  const stoneLeft = (S.inv.gross || 0) * 2 + (S.inv.klein || 0) + (S.inv.turm || 0) * TURM_H,
    hc = S.cells.get(o.k)!;
  const goals = [...S.cells.values()].filter((c) => c.el.type === 'ziel' || c.el.type === 'trichter'),
    needGoal = goals.length > 0 && (S.inv.ziel || 0) < 1,
    gd = (q: number, r: number) => Math.min(...goals.map((z) => hexD(q, r, z.q, z.r))),
    gd0 = needGoal ? gd(hc.q, hc.r) : 0,
    pull = needGoal ? (o.len >= o.per * 0.5 ? 3 : 1) : 0;
  for (const g of [0, 1, 2, 3]) {
    if (g && (S.inv[GN[g]] || 0) < 1) continue;
    if (endOK) cands.push({ kind: 'merge', g, w: mustEnd ? 20 : (hasGoal && o.len >= o.per * 0.6 ? 14 : 4) + R() * 3 });
    if (!mustEnd) cands.push({ kind: 'cross', g, w: 12 + R() * 3 });
    let drops = [0];
    if (g) {
      const mn = o.boost ? -UP : 0,
        mx = Math.min(MAXD[g], o.h);
      if (mx < mn) continue;
      drops = [];
      for (let d = mn; d <= mx; d++) drops.push(d);
    }
    for (const d of drops) {
      const nh = o.h - d;
      if (nh < 0) continue;
      const types: ElType[] = mustEnd ? ['ziel'] : (['kurve', 'kreuzung', 'kanone', 'trichter'] as ElType[]).concat(balls > 1 ? ['weiche'] : []).concat(endOK ? ['ziel'] : []);
      for (const type of types) {
        const opts: [number, number[]][] =
          type === 'kurve' ? [[e, [m6(e + 2)]], [m6(e - 2), [m6(e - 2)]]]
          : type === 'kreuzung' ? [[e, [m6(e + 3)]]]
          : type === 'kanone' ? [[o.side, [o.side]]]
          : type === 'trichter' ? [[m6(e + 2), [m6(e + 2)]], [m6(e + 4), [m6(e + 4)]]]
          : type === 'weiche' ? [[o.side, [m6(o.side + 1), m6(o.side + 5)]]]
          : [[0, []]];
        for (const [rot, outs] of opts) {
          let w = 10 - Math.abs(d) * 1.2 + R() * 4 - (nh > stoneLeft / 6 ? 3 : 0) - nh * 0.15;
          if (o.boost && d < 0) w += 3;
          if (type === 'kurve') w += 1.5;
          if (g && d === 0 && o.mom < 0.45) w -= 4;
          if (g && d >= 1 && o.mom < 0.5) w += 2;
          if (type === 'kanone') w += o.h <= 4 ? 4 : -1;
          // Kanonen auf die Kugelwege aufteilen (Nico, 2026-12-15): Solange andere Wege noch offen sind und die
          // Kanonen sonst nicht für jeden reichen, ist eine weitere Kanone auf diesem Weg die letzte Wahl.
          // Nur bei mindestens 2 Kanonen im Bestand (Gewicht ändert die Zufallsfolge nicht).
          if (type === 'kanone' && kanTotal >= 2 && (S.inv.kanone || 0) <= S.open.length - 1) w -= 5;
          if (type === 'trichter') w -= 1;
          if (type === 'ziel') w += mustEnd ? 20 : -6;
          if (g === 0) w += 0.5;
          {
            const tq = hc.q + DIRS[o.side][0] * (g + 1),
              tr = hc.r + DIRS[o.side][1] * (g + 1),
              eb = ebOf(S, tq, tr);
            if (eb && nh >= eb.h) w += 5;
            else if (S.ebenen.length && !eb && o.len < o.per * 0.6) w -= 2;
          }
          if (pull && outs.length) {
            const tq = hc.q + DIRS[o.side][0] * (g + 1),
              tr = hc.r + DIRS[o.side][1] * (g + 1),
              x = outs[0];
            w += (gd0 - gd(tq + DIRS[x][0], tr + DIRS[x][1])) * pull;
          }
          cands.push({ kind: 'place', g, d, type, rot, outs, w });
        }
      }
    }
  }
  if (needGoal && gd0 <= 7 && o.len >= 2) cands.push({ kind: 'finish', w: 16 });
  if ((mustEnd || endOK) && hasGoal) cands.push({ kind: 'finish', w: mustEnd ? 5 : o.len >= o.per * 0.8 ? 11 : 1 });
  return cands.sort((a, b) => b.w - a.w).slice(0, 12);
}

function tryMove(R: R, S: State, B: Board, cand: Cand): boolean {
  const X = makeCtx(R, S, B),
    o = S.open[0],
    c = S.cells.get(o.k)!,
    e = m6(o.side + 3);
  if (cand.kind === 'finish') {
    S.open.shift();
    return X.finish(o);
  }
  if (cand.kind === 'merge' || cand.kind === 'cross') {
    const g = cand.g;
    if (g && (S.inv[GN[g]] || 0) < 1) return false;
    const m = X.mergeAt(c.q, c.r, o.h, o.side, g, o.boost, null, cand.kind === 'cross' ? 'cross' : undefined, true);
    if (!m) return false;
    if (momAfter(o.mom, g, m.d, m.type) < 0) return false;
    S.open.shift();
    X.commitMerge(o.k, o.side, m, o);
    return true;
  }
  const { g, d, type, rot, outs } = cand as Extract<Cand, { kind: 'place' }>,
    [dq, dr] = DIRS[o.side],
    tq = c.q + dq * (g + 1),
    tr = c.r + dr * (g + 1),
    tk = key(tq, tr),
    nh = o.h - d;
  if (!inB(B, tq, tr) || X.occd(tk) || nh < 0 || !X.cellOK(tk, nh)) return false;
  const mm = X.midsFor(c.q, c.r, o.side, g, o.h, d, null);
  if (!mm) return false;
  if (!X.can(type, nh, tq, tr)) return false;
  // Keine Magnetkanone direkt hinter einer Magnetkanone (Nico, 2026-12-15): ergibt beim Bauen keinen Sinn.
  // Erst nach der Bestandsprüfung, damit ohne zweite Kanone im Bestand alles wie im Prototyp bleibt.
  if (type === 'kanone' && o.boost) return false;
  // auf die Ebene oder herunter nur über eine Schiene (Nico, 2026-12-15)
  if (S.ebRail && g === 0 && levelOf(S, c, true) !== levelOf(S, { k: tk, q: tq, r: tr, h: nh, el: { type, rot } } as Cell, false)) return false;
  if (type !== 'ziel' && !X.hasZ()) return false;
  const mo = momAfter(o.mom, g, d, type);
  if (mo < 0) return false;
  if (
    !outs.every((x) => {
      const qq = tq + DIRS[x][0],
        rr = tr + DIRS[x][1],
        kk = key(qq, rr);
      return inB(B, qq, rr) && !mm.m.includes(kk) && (!S.cells.has(kk) || ['ziel', 'trichter', 'kreuzung'].includes(S.cells.get(kk)!.el.type));
    })
  )
    return false;
  S.open.shift();
  if (g) X.take(GN[g]);
  mm.m.forEach((x, i) => X.addOver(x, mm.mh[i], o.side));
  X.place(tq, tr, nh, type, rot);
  S.used.add(tk + '|' + e);
  outs.forEach((x) => S.used.add(tk + '|' + x));
  if (g) S.rails.push({ a: o.k, sa: o.side, b: tk, sb: e, g });
  outs
    .slice()
    .reverse()
    .forEach((x) => S.open.unshift({ k: tk, side: x, h: type === 'trichter' ? 0 : nh, boost: type === 'kanone', len: o.len + 1, mom: type === 'kanone' ? 1 : type === 'trichter' ? TMOM : mo, per: o.per }));
  return true;
}

function quickEnd(R: R, S: State, B: Board): State | null {
  for (const g of [0, 1, 2, 3]) {
    const S2 = clone(S);
    if (tryMove(R, S2, B, { kind: 'merge', g }) && !S2.open.length) return S2;
  }
  if ((S.inv.ziel || 0) < 1) return null;
  const o = S.open[0];
  for (const g of [0, 1, 2, 3]) {
    if (g && (S.inv[GN[g]] || 0) < 1) continue;
    const ds = g ? [1, 0, 2, 3, -2, -4].filter((d) => d <= Math.min(MAXD[g], o.h) && d >= (o.boost ? -UP : 0)) : [0];
    for (const d of ds) {
      const S2 = clone(S);
      if (tryMove(R, S2, B, { kind: 'place', g, d, type: 'ziel', rot: 0, outs: [] }) && !S2.open.length) return S2;
    }
  }
  return null;
}

/* Tiefensuche mit Zurückgehen: läuft in eine Sackgasse, geht sie Schritte zurück und probiert die nächste Möglichkeit */
function dfsBuild(R: R, env: GenEnv, inv: Inventory, target: number, H: number, nS: number, deadline: number): Layout | null {
  const B = env.board,
    S0 = { ...mkState(inv), ebRail: env.ebRail !== false },
    X = makeCtx(R, S0, B),
    perS = Math.max(3, Math.ceil(target / nS)),
    balls = env.nb;
  const ri = (a: number, b: number) => a + Math.floor(R() * (b - a + 1));
  let ns = 0;
  for (let si = 0; si < nS; si++) {
    const h0 = si ? Math.max(3, H - ri(0, 3)) : H;
    let ok = false;
    for (let t = 0; t < 80 && !ok; t++) {
      const [q, r] = off2ax(ri(0, B.cols - 1), ri(0, B.rows - 1)),
        k = key(q, r);
      const st: ElType = (S0.inv.start3 || 0) >= 1 && ((S0.inv.start || 0) < 1 || R() < 0.6) ? 'start3' : 'start';
      if (X.occd(k) || !X.cellOK(k, h0) || !X.can(st, h0, q, r)) continue;
      const s = ri(0, 5),
        outs = st === 'start3' ? [s, m6(s + 2), m6(s + 4)] : [s];
      if (
        !outs.every((x) =>
          [1, 2].every((i) => {
            const qq = q + DIRS[x][0] * i,
              rr = r + DIRS[x][1] * i;
            return inB(B, qq, rr) && !X.occd(key(qq, rr));
          }),
        )
      )
        continue;
      X.place(q, r, h0, st, s);
      const per = st === 'start3' ? Math.max(2, Math.ceil(perS / 3)) : perS;
      outs.forEach((x) => {
        S0.used.add(k + '|' + x);
        S0.open.push({ k, side: x, h: h0, boost: false, len: 1, mom: SMOM, per });
      });
      ok = true;
    }
    if (!ok) break;
    ns++;
  }
  if (!ns) return null;
  const nE = Math.min(S0.inv.ebene || 0, env.neb),
    st0 = [...S0.cells.values()];
  for (let ei = 0; ei < nE; ei++) {
    const near = ei < st0.length ? st0[ei] : null;
    for (let t = 0; t < 60; t++) {
      let q: number, r: number, He: number;
      if (near && t < 40) {
        const nb = [[0, 0], ...DIRS][ri(0, 6)];
        q = near.q + nb[0];
        r = near.r + nb[1];
        const dz = 2 * ri(-1, 0);
        // Mit Türmen als Säulen (mind. 3 frei) liegt die erste Ebene hoch: ab 7 Ebenen, knapp unter dem Start.
        // Ohne Türme wie im Prototyp: etwa auf halber Starthöhe.
        He = (S0.inv.turm || 0) >= 3 && H >= TURM_H + 2 ? Math.max(TURM_H, H - 2 + dz) : Math.max(2, 2 * Math.floor(near.h / 4) + dz);
      } else {
        [q, r] = off2ax(ri(2, B.cols - 3), ri(2, B.rows - 3));
        He = Math.max(2, H - 2 * ri(1, 3));
      }
      const e: Ebene = { q, r, k: key(q, r), h: He };
      if (!ebCells(e).every(([a, b]) => inB(B, a, b)) || S0.ebenen.some((f) => hexD(q, r, f.q, f.r) <= 4)) continue;
      if (ePillars(e).some((p) => S0.cells.has(p.k)) || [...S0.cells.values()].some((c) => hexD(c.q, c.r, q, r) <= 2 && c.h < He)) continue;
      // Ein Turm unter einem Feld bleibt nur gültig, wenn der Stapel über der neuen Ebene noch hoch genug ist
      if ([...S0.cells.values()].some((c) => { const st = S0.stk.get(c.k); return !!st && !!(st.turm || st.durch) && hexD(c.q, c.r, q, r) <= 2 && c.h - He < TURM_H; })) continue;
      // Säulen: Türme zuerst, sofern frei und die Ebene hoch genug liegt
      const tUse = He >= TURM_H ? Math.min(3, S0.inv.turm || 0) : 0,
        pg = 3 * Math.floor(He / 2) - (tUse * TURM_H) / 2,
        pk = 3 * (He % 2);
      if ((S0.inv.gross || 0) < pg + 4 || (S0.inv.klein || 0) < pk) continue;
      S0.ebenen = [...S0.ebenen, e];
      X.take('ebene');
      X.take('gross', pg);
      X.take('klein', pk);
      if (tUse) X.take('turm', tUse);
      ePillars(e).forEach((p) => S0.pil.set(p.k, p));
      break;
    }
  }
  let best: Layout | null = null,
    nodes = 0;
  const stack: { S: State; c: Cand[] | null; i: number }[] = [{ S: S0, c: null, i: 0 }],
    maxN = S0.open.length > 1 ? 2500 : 30000;
  const rec = (S: State) => {
    if (!best || S.n > best.n) {
      const used = S.ebenen.filter((e) => [...S.cells.values()].filter((c) => hexD(c.q, c.r, e.q, e.r) <= 2 && c.h >= e.h).length >= 2);
      best = { cells: S.cells, rails: S.rails, n: S.n, ns, ebenen: used };
    }
  };
  while (stack.length && nodes < maxN && env.now() < deadline) {
    const top = stack[stack.length - 1],
      S = top.S;
    if (!S.open.length) {
      rec(S);
      if (S.n >= target) break;
      stack.pop();
      continue;
    }
    if (!top.c) {
      top.c = genCands(R, S, target, balls);
      top.i = 0;
      if (S.open.length === 1 && S.n >= 3 && (!best || S.n >= (best as Layout).n)) {
        const Z = quickEnd(R, S, B);
        if (Z) rec(Z);
      }
    }
    if (top.i >= top.c.length) {
      stack.pop();
      continue;
    }
    const S2 = clone(S);
    nodes++;
    if (tryMove(R, S2, B, top.c[top.i++])) stack.push({ S: S2, c: null, i: 0 });
  }
  return best;
}

/** Bahn erzeugen: probiert Starthöhen von lvl·2 abwärts und wählt die beste Bahn nach Punkten. */
export function generate(env: GenEnv, seed: number, target: number, lvl: number, nS: number, budget = 2500, inv: Inventory = env.inv): Layout {
  const now = env.now,
    R = rng(seed),
    want = Math.min(nS, Math.max(1, (inv.start || 0) + (inv.start3 || 0))),
    per = env.nb,
    gap = env.gap;
  let best: Layout | null = null,
    bs = -1e9,
    tries = 0;
  const t0 = now(),
    wantX = (inv.kreuzung || 0) > 0 && (want > 1 || (inv.start3 || 0) > 0);
  for (let H = lvl * 2; H >= 2 && now() - t0 < budget && !(best && (best as Layout).good && (best as Layout).n >= target * 0.9); H -= 2) {
    const tH = now();
    for (let a = 0; a < 40 && now() - tH < Math.max(300, budget / 4) && now() - t0 < budget; a++) {
      const L = dfsBuild(R, env, inv, target, H, want, Math.min(now() + Math.min(400, budget / 5), t0 + budget));
      if (!L) continue;
      const sim = simulate(L, per, gap, { ebRail: env.ebRail !== false }),
        okb = sim.balls.filter((b) => b.ok).length;
      const shared = [...L.cells.values()].filter((c) => c.el.type === 'kreuzung' && sim.balls.filter((b) => b.order.includes(c.k)).length > 1).length;
      const onE = [...L.cells.values()].filter((c) => {
          const e = ebOf(L, c.q, c.r);
          return e && c.h >= e.h;
        }).length,
        stones = Object.entries(usage(L, inv)).reduce((a, [k, v]) => a + (k === 'gross' || k === 'klein' ? v : 0), 0);
      const sc = L.ns * 1000 - sim.meets.length * 300 - (sim.balls.length - okb) * 500 - Math.abs(target - L.n) * 10 + H * 0.5 + shared * 150 + onE * 6 - stones * 0.5;
      // Starthöhe einhalten (Nico, 2026-12-15): über 6 Ebenen kostet jede halbe Ebene unter der Starthöhe deutlich Punkte,
      // damit die Bahn nur bei Teilemangel niedriger startet. Bis 6 Ebenen wie im Prototyp.
      const keepH = lvl > 6 ? (lvl * 2 - H) * 40 : 0;
      L.H = H;
      L.good = L.ns === want && !sim.meets.length && okb === sim.balls.length;
      if (sc - keepH > bs) {
        bs = sc - keepH;
        best = L;
      }
      if (env.onProgress) env.onProgress({ H, tries: ++tries, bestN: (best as Layout).n, good: !!(best as Layout).good, target });
      if (L.good && L.n >= target * 0.9 && (shared || !wantX || now() - t0 > budget * 0.4)) break;
    }
  }
  if (!best && want > 1 && now() - t0 < budget * 1.5) return generate(env, seed + 1, target, lvl, want - 1, budget * 0.6, inv);
  return best || { cells: new Map(), rails: [], n: 0, ns: 0, ebenen: [] };
}
