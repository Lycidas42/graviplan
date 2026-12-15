/**
 * Bauanleitung als SVG-Text: isometrische 3D-Ansicht (drehbar in 30°-Schritten) und
 * 2D-Draufsicht eines Bauschritts. Aus isoSVG/topSVG des Prototyps.
 */
import { S, boardSize, corners, edge, fmt as fmtH, key, lab, m6, off2ax, px, type Board } from '../core/board';
import { ebCells as ebCellsOf, ebOf, endH, isT, pillarStack, pillars, stackLabel, stoneAlloc } from '../core/model';
import { GN, LET, ports } from '../core/rules';
import { stepParts, type BuildStep } from '../core/steps';
import type { Cell, Inventory, Layout } from '../core/types';
import { TURM_H, DURCH_LO, DURCH_HI, type Stack } from '../core/rules';
import { COL, f1, plateRects, ptsStr, shade, shadeL } from './common';

type Pt = [number, number];
interface Item extends Omit<Cell, 'el'> {
  el: { type: string; rot: number };
  pil?: boolean;
  base: number;
  ix?: number;
  _d?: number;
  /** Höhenteile als Kurztext, z. B. „1T+2G“. */
  stones?: string;
  /** Stapel unter dem Feld (für die Darstellung von Türmen). */
  stk?: Stack;
}

/** Hülle für ein Teil: aktueller Schritt (anklickbar, grün wenn gesetzt), früherer Schritt (gestrichelter Umriss) oder neutral. */
function marker(L: Layout, st: BuildStep, inv: Inventory, done: Set<string>) {
  const cur = new Set(stepParts(L, st, inv).map((p) => p.id)),
    dim = !st.towers && !st.final;
  return (id: string, html: string) => {
    if (!html) return html;
    if (cur.has(id)) return '<g class="part' + (done.has(id) ? ' done' : '') + '" data-id="' + id + '">' + html + '</g>';
    return dim ? '<g class="prev">' + html + '</g>' : html;
  };
}
/** Felder, deren Element in diesem Schritt nicht gezeichnet wird (auf einer Ebene, die noch nicht liegt): dort zeigt die Platte ein leeres Feld. */
function hiddenCells(L: Layout, st: BuildStep) {
  const EB = L.ebenen || [],
    h = new Set<string>();
  for (const c of L.cells.values()) {
    const e = ebOf(L, c.q, c.r);
    if (e && !isT(c) && !st.eb.has(EB.indexOf(e))) h.add(c.k);
  }
  return h;
}
/** Buchstabe der Schienenlänge wie in der Draufsicht oben: K, M, L. */
const railLetter = (g: number) => GN[g][0].toUpperCase();

export function isoSVG(L: Layout, st: BuildStep, rot: number, board: Board, inv: Inventory = {}, done: Set<string> = new Set()): { s: string; vb: string } {
  const AL = stoneAlloc(L, inv),
    W = marker(L, st, inv, done),
    HID = hiddenCells(L, st);
  const { w: BW, h: BH } = boardSize(board);
  const HU = 6.5,
    YS = 0.6,
    maxH = Math.max(2, ...[...L.cells.values()].map((c) => c.h)),
    off = maxH * HU + 26,
    cx0 = BW / 2,
    cy0 = BH / 2,
    a = (rot * Math.PI) / 180,
    ca = Math.cos(a),
    sa = Math.sin(a);
  const T = (x: number, y: number): Pt => [cx0 + (x - cx0) * ca - (y - cy0) * sa, cy0 + (x - cx0) * sa + (y - cy0) * ca];
  const P = (x: number, y: number, h: number): Pt => {
    const [X, Y] = T(x, y);
    return [X, Y * YS + off - h * HU];
  };
  const E = (c: { q: number; r: number; h: number }, p: number, f: number, h: number) => {
    const e = edge(c, p, f);
    return P(e.x, e.y, h);
  };
  let s = '';
  const pts: Pt[] = [];
  for (let w = 0; w < board.rows; w++)
    for (let c = 0; c < board.cols; c++) {
      const [q, r] = off2ax(c, w),
        [x, y] = px(q, r);
      // ganzes Brett mit Feldnamen, damit 3D und Draufsicht denselben Ausschnitt zeigen
      pts.push(P(x, y, 0));
      if (!L.cells.has(key(q, r)) || HID.has(key(q, r))) {
        const lp = P(x, y, 0);
        s += '<polygon class="iso-pl" points="' + ptsStr(corners(x, y).map((p) => P(p[0], p[1], 0))) + '"/><text class="iso-cl" x="' + f1(lp[0]) + '" y="' + f1(lp[1] + 3) + '">' + lab(q, r) + '</text>';
      }
    }
  plateRects(board, px, S, off2ax).forEach(([x0, y0, x1, y1]) => {
    s += '<polygon class="plate" points="' + ptsStr([P(x0, y0, 0), P(x1, y0, 0), P(x1, y1, 0), P(x0, y1, 0)]) + '"/>';
  });
  const PL = pillars(L),
    EB = L.ebenen || [],
    ebi = (c: { q: number; r: number }) => {
      const e = ebOf(L, c.q, c.r);
      return e ? EB.indexOf(e) : -1;
    };
  const items: Item[] = [
    ...[...PL.values()].map((p) => ({ k: p.k, q: p.q, r: p.r, h: p.h, pil: true, el: { type: 'saeule', rot: 0 }, base: 0, stones: stackLabel(pillarStack(AL, L, p)), stk: pillarStack(AL, L, p) })),
    ...[...L.cells.values()].map((c) => {
      const ix = ebi(c),
        sk = AL.cells.get(c.k);
      return { ...c, base: ix >= 0 && !isT(c) ? EB[ix].h : 0, ix, stones: sk ? stackLabel(sk) : '', stk: sk };
    }),
  ];
  items.forEach((c) => {
    const [x, y] = px(c.q, c.r);
    c._d = T(x, y)[1] + (c.pil ? -0.01 : 0);
  });
  const up = (c: Item) => !c.pil && (c.ix as number) >= 0 && c.el.type !== 'trichter',
    lower = items.filter((c) => !up(c)).sort((a, b) => a._d! - b._d!),
    upper = items.filter(up).sort((a, b) => a._d! - b._d!);
  const groove = (d: string, col: string, isNew: boolean) => '<path d="' + d + '" fill="none" stroke="' + (isNew ? '#e4002b' : '#3b3b3b') + '" stroke-width="7" stroke-linecap="round"/><path d="' + d + '" fill="none" stroke="' + col + '" stroke-width="3" stroke-linecap="round" stroke-opacity=".9"/>';
  const M = (p: Pt) => 'M' + f1(p[0]) + ' ' + f1(p[1]),
    Lp = (p: Pt) => 'L' + f1(p[0]) + ' ' + f1(p[1]);
  const ball = (p: Pt, r = 3.2) => '<circle cx="' + f1(p[0]) + '" cy="' + f1(p[1]) + '" r="' + r + '" fill="#d9dde2" stroke="#555" stroke-width=".8"/>';
  function art(c: Item, isNew: boolean) {
    const t = c.el.type,
      h = c.h,
      r = c.el.rot,
      col = COL[t],
      [cx, cy] = P(...px(c.q, c.r), h),
      C: Pt = [cx, cy];
    let o = '';
    if (t === 'kurve') {
      const a = E(c, r, 0.95, h),
        b = E(c, m6(r + 2), 0.95, h);
      o += groove(M(a) + 'Q' + f1(cx) + ' ' + f1(cy) + ' ' + f1(b[0]) + ' ' + f1(b[1]), col, isNew);
    } else if (t === 'kreuzung') {
      [[r, m6(r + 3)], [m6(r + 1), m6(r + 4)]].forEach(([p, q]) => {
        o += groove(M(E(c, p, 0.95, h)) + Lp(E(c, q, 0.95, h)), col, isNew);
      });
    } else if (t === 'weiche') {
      const i = E(c, m6(r + 3), 0.95, h),
        a = E(c, m6(r + 1), 0.95, h),
        b = E(c, m6(r + 5), 0.95, h);
      o += groove(M(i) + Lp(C) + 'Q' + f1(cx) + ' ' + f1(cy) + ' ' + f1(a[0]) + ' ' + f1(a[1]), col, isNew) + groove(M(C) + Lp(b), col, isNew);
      o += '<polygon points="' + ptsStr([C, E(c, m6(r + 1), 0.35, h), E(c, r, 0.3, h)]) + '" fill="' + col + '" stroke="#222" stroke-width=".8"/>';
    } else if (t === 'kanone') {
      const a = E(c, m6(r + 3), 0.95, h),
        b = E(c, r, 0.95, h);
      o += groove(M(a) + Lp(b), col, isNew);
      const m1 = E(c, m6(r + 3), 0.15, h),
        m2 = E(c, r, 0.25, h);
      o += '<line x1="' + f1(m1[0]) + '" y1="' + f1(m1[1]) + '" x2="' + f1(m2[0]) + '" y2="' + f1(m2[1]) + '" stroke="' + col + '" stroke-width="9" stroke-linecap="butt"/>' + ball(E(c, r, 0.45, h)) + ball(E(c, r, 0.65, h));
    } else if (t === 'start' || t === 'start3') {
      const ps = ports(c.el as Cell['el']);
      ps.forEach((p) => {
        o += groove(M(C) + Lp(E(c, p, 0.95, h)), col, isNew);
      });
      const top = P(...px(c.q, c.r), h + 2.2);
      o += '<polygon points="' + ptsStr([[cx - 7, cy], [cx + 7, cy], [top[0] + 4, top[1]], [top[0] - 4, top[1]]]) + '" fill="' + col + '" stroke="#1d5f31" stroke-width="1"/>';
      ps.forEach((p) => {
        o += ball(E(c, p, 0.35, h));
      });
    } else if (t === 'ziel') {
      o += '<ellipse cx="' + f1(cx) + '" cy="' + f1(cy) + '" rx="15" ry="9" fill="#f4f4f4" stroke="' + (isNew ? '#e4002b' : '#222') + '" stroke-width="2.5"/><ellipse cx="' + f1(cx) + '" cy="' + f1(cy) + '" rx="9" ry="5.4" fill="none" stroke="#222" stroke-width="1.5"/><ellipse cx="' + f1(cx) + '" cy="' + f1(cy) + '" rx="3.5" ry="2.1" fill="#222"/>';
    } else if (t === 'trichter') {
      [17, 12, 7].forEach((rr, i) => {
        o += '<ellipse cx="' + f1(cx) + '" cy="' + f1(cy + i * 1.2) + '" rx="' + rr + '" ry="' + f1(rr * 0.6) + '" fill="' + (i ? 'none' : 'rgba(19,163,181,.25)') + '" stroke="' + (i ? col : isNew ? '#e4002b' : col) + '" stroke-width="' + (i ? 1.5 : 2.5) + '"/>';
      });
      o += '<ellipse cx="' + f1(cx) + '" cy="' + f1(cy + 3) + '" rx="3" ry="1.8" fill="#111"/>';
      o += groove(M(E(c, r, 0.55, 0)) + Lp(E(c, r, 0.95, 0)), col, isNew);
    }
    return o;
  }
  const itemId = (c: Item) => (c.pil || st.towers ? 's:' : 'c:') + c.k;
  const draw = (c: Item) => {
    const i0 = s.length;
    drawRaw(c);
    const o = W(itemId(c), s.slice(i0));
    s = s.slice(0, i0) + (o ? '<g data-t="' + c.el.type + '">' + o + '</g>' : '');
  };
  const drawRaw = (c: Item) => {
    const [x, y] = px(c.q, c.r),
      co = corners(x, y),
      top = co.map((p) => P(p[0], p[1], c.h)),
      ctr = T(x, y);
    const isNew = st.newK === c.k,
      isBuilt = st.built.has(c.k),
      Lt = shadeL(c.h),
      t = c.el.type,
      shown = isBuilt && !st.towers && !c.pil;
    if (up(c) && !st.eb.has(c.ix as number)) return;
    if (t === 'trichter' && !c.pil) {
      if (!shown) return;
      const [bx, by] = P(x, y, 0),
        [tx, ty] = P(x, y, c.h);
      s += '<line x1="' + f1(bx) + '" y1="' + f1(by) + '" x2="' + f1(tx) + '" y2="' + f1(ty) + '" stroke="#e4002b" stroke-width="1.5" stroke-dasharray="2 4"/><ellipse cx="' + f1(bx) + '" cy="' + f1(by) + '" rx="11" ry="6.5" fill="#bfeaf0" stroke="' + COL.trichter + '" stroke-width="1.5"/><text class="iso-t" x="' + f1(bx) + '" y="' + f1(by + 3.5) + '">F</text>';
      s += art(c, isNew);
      return;
    }
    const faces = [0, 1, 2, 3, 4, 5]
      .map((i) => {
        const j = (i + 1) % 6,
          m = T((co[i][0] + co[j][0]) / 2, (co[i][1] + co[j][1]) / 2);
        return { i, j, dy: m[1] - ctr[1], dx: m[0] - ctr[0] };
      })
      .filter((f) => f.dy > 0.5)
      .sort((a, b) => a.dy - b.dy);
    // Türme: eigener Farbton ohne Steinfugen (Turm blau, Turm mit Durchgang türkis mit Loch in Achsrichtung)
    const isTw = !!c.stk && !!(c.stk.turm || c.stk.durch) && c.h - c.base >= TURM_H,
      tTop = isTw ? c.base + TURM_H : c.base,
      side = (a: number, b: number, f: { i: number; j: number }) => [P(co[f.i][0], co[f.i][1], a), P(co[f.j][0], co[f.j][1], a), P(co[f.j][0], co[f.j][1], b), P(co[f.i][0], co[f.i][1], b)];
    if (c.h > c.base)
      faces.forEach((f) => {
        const sh = (f.dx / S) * 8;
        if (isTw) {
          const D = !!c.stk!.durch;
          s += '<polygon class="iso-tw" points="' + ptsStr(side(tTop, c.base, f)) + '" fill="hsl(' + (D ? 172 : 212) + ' 45% ' + (52 - sh) + '%)" stroke="rgba(0,0,0,.55)" stroke-width="1"/>';
          if (D && c.tun != null && (6 - f.i) % 3 === c.tun) {
            const p0 = co[f.i],
              p1 = co[f.j],
              at = (t: number, hh: number) => P(p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t, hh);
            s += '<polygon points="' + ptsStr([at(0.25, c.base + DURCH_HI), at(0.75, c.base + DURCH_HI), at(0.75, c.base + DURCH_LO), at(0.25, c.base + DURCH_LO)]) + '" fill="rgba(0,0,0,.6)"/>';
          }
        }
        if (c.h > tTop) s += '<polygon points="' + ptsStr(side(c.h, tTop, f)) + '" fill="hsl(0 0% ' + (Lt - 8 - sh - 6) + '%)" stroke="rgba(0,0,0,.45)" stroke-width="1"/>';
        for (let lv = tTop + 2; lv < c.h; lv += 2) {
          const a = [co[f.i], co[f.j]].map((p) => P(p[0], p[1], lv));
          s += '<polyline class="iso-l" points="' + ptsStr(a) + '"/>';
        }
      });
    const tint = shown ? 'color-mix(in srgb,' + COL[t] + ' 22%,#fff)' : 'hsl(0 0% ' + Math.min(97, Lt + 4) + '%)';
    // auch ohne Stapel das Feld zeigen, sonst schwebt die Beschriftung „Platte“/„Ebene“ frei
    s += '<polygon points="' + ptsStr(top) + '" fill="' + tint + '" stroke="' + (isNew ? '#e4002b' : 'rgba(0,0,0,.55)') + '" stroke-width="' + (isNew ? 3 : 1) + '"/>';
    const [cx, cy] = P(x, y, c.h),
      stones = c.stones || '';
    if (c.pil) s += '<text class="iso-t" x="' + f1(cx) + '" y="' + f1(cy + 3.5) + '">' + (st.towers ? stones : 'Säule') + '</text>';
    else if (!shown) s += '<text class="iso-t" x="' + f1(cx) + '" y="' + f1(cy + 3.5) + '">' + (stones || (c.base ? 'Ebene' : 'Platte')) + '</text>';
    else s += art(c, isNew);
    if (!c.base) {
      const lp = P(x, y, 0);
      s += '<text class="iso-lab" x="' + f1(lp[0]) + '" y="' + f1(lp[1] + S * 0.6 + 9) + '">' + lab(c.q, c.r) + '</text>';
    }
    pts.push(P(x, y, 0), P(x, y, c.h));
  };
  lower.forEach(draw);
  EB.forEach((e, i) => {
    if (!st.eb.has(i)) return;
    const nw = st.newE === i;
    let o = '';
    ebCellsOf(e).forEach(([q, r]) => {
      const [x, y] = px(q, r);
      o += '<polygon points="' + ptsStr(corners(x, y).map((p) => P(p[0], p[1], e.h))) + '" fill="rgba(140,190,255,.32)" stroke="' + (nw ? '#e4002b' : 'rgba(60,120,200,.55)') + '" stroke-width="' + (nw ? 1.6 : 1) + '"/>';
      pts.push(P(x, y, e.h), P(x, y, 0));
    });
    s += W('e:' + i, o);
  });
  upper.forEach(draw);
  L.rails.forEach((R, i) => {
    if (!st.shown.has(i)) return;
    const A = L.cells.get(R.a),
      B = L.cells.get(R.b);
    if (!A || !B) return;
    const p = edge(A, R.sa),
      q = edge(B, R.sb),
      [x1, y1] = P(p.x, p.y, endH(A, R.sa)),
      [x2, y2] = P(q.x, q.y, endH(B, R.sb));
    s += '<g data-t="rail">' + W('r:' + i, '<line class="iso-r' + (st.newR && st.newR.has(i) ? ' new' : '') + '" x1="' + f1(x1) + '" y1="' + f1(y1) + '" x2="' + f1(x2) + '" y2="' + f1(y2) + '"/><text class="rl" x="' + f1((x1 + x2) / 2) + '" y="' + f1((y1 + y2) / 2 + 3) + '">' + railLetter(R.g) + '</text>') + '</g>';
  });
  if (!pts.length) return { s, vb: '0 0 100 100' };
  const x0 = Math.min(...pts.map((p) => p[0])) - S * 1.6,
    x1 = Math.max(...pts.map((p) => p[0])) + S * 1.6,
    y0 = Math.min(...pts.map((p) => p[1])) - S * 1.2 - 18,
    y1 = Math.max(...pts.map((p) => p[1])) + S + 14;
  const n0 = P(cx0, cy0, 0),
    n1 = P(cx0, cy0 - 40, 0),
    nd = Math.atan2(n1[1] - n0[1], n1[0] - n0[0]),
    ncx = x0 + 22,
    ncy = y0 + 22;
  s = '<g transform="translate(' + f1(ncx) + ' ' + f1(ncy) + ')"><circle r="15" fill="none" stroke="currentColor" stroke-opacity=".3"/><line x1="0" y1="0" x2="' + f1(Math.cos(nd) * 12) + '" y2="' + f1(Math.sin(nd) * 12 * 1.6) + '" stroke="#e4002b" stroke-width="2.5"/><text x="' + f1(Math.cos(nd) * 12 * 1.0) + '" y="' + f1(Math.sin(nd) * 12 * 1.6 - 4) + '" font-size="11" font-weight="800" text-anchor="middle" fill="currentColor">N</text></g>' + s;
  return { s, vb: f1(x0) + ' ' + f1(y0) + ' ' + f1(x1 - x0) + ' ' + f1(y1 - y0) };
}


export function topSVG(L: Layout, st: BuildStep, board: Board, inv: Inventory = {}, done: Set<string> = new Set()): { s: string; vb: string } {
  const W = marker(L, st, inv, done),
    HID = hiddenCells(L, st),
    AL = stoneAlloc(L, inv),
    PL = pillars(L),
    items: Item[] = [
      ...[...L.cells.values()].map((c) => {
        const sk = AL.cells.get(c.k);
        return { ...c, base: 0, stones: sk ? stackLabel(sk) : '' };
      }),
      ...[...PL.values()].filter((p) => !L.cells.has(p.k) || HID.has(p.k)).map((p) => ({ k: p.k, q: p.q, r: p.r, h: p.h, pil: true, el: { type: 'saeule', rot: 0 }, base: 0, stones: stackLabel(pillarStack(AL, L, p)) })),
    ];
  if (!items.length) return { s: '', vb: '0 0 10 10' };
  let s = '',
    g = '';
  const xs: number[] = [],
    ys: number[] = [];
  for (let w = 0; w < board.rows; w++)
    for (let c = 0; c < board.cols; c++) {
      const [x, y] = px(...off2ax(c, w));
      xs.push(x);
      ys.push(y);
    }
  const x0 = Math.min(...xs) - S * 1.3,
    x1 = Math.max(...xs) + S * 1.3,
    y0 = Math.min(...ys) - S * 1.3,
    y1 = Math.max(...ys) + S * 1.3;
  for (let w = 0; w < board.rows; w++)
    for (let c = 0; c < board.cols; c++) {
      const [q, r] = off2ax(c, w),
        [x, y] = px(q, r);
      if (x < x0 - S || x > x1 + S || y < y0 - S || y > y1 + S) continue;
      if ((!L.cells.has(key(q, r)) || HID.has(key(q, r))) && !PL.has(key(q, r))) s += '<polygon class="hx" points="' + ptsStr(corners(x, y)) + '"/><text class="cl" x="' + f1(x) + '" y="' + f1(y + 3) + '">' + lab(q, r) + '</text>';
    }
  plateRects(board, px, S, off2ax).forEach(([a, b, c, d]) => {
    s += '<rect class="plate" x="' + f1(a) + '" y="' + f1(b) + '" width="' + f1(c - a) + '" height="' + f1(d - b) + '"/>';
  });
  const EB = L.ebenen || [];
  EB.forEach((e, i) => {
    if (!st.eb.has(i)) return;
    let o = '';
    ebCellsOf(e).forEach(([q, r]) => {
      const [x, y] = px(q, r);
      o += '<polygon points="' + ptsStr(corners(x, y)) + '" fill="rgba(100,160,255,.22)" stroke="' + (st.newE === i ? '#e4002b' : 'rgba(60,120,200,.6)') + '"/>';
    });
    s += W('e:' + i, o);
  });
  items.forEach((c) => {
    const s0 = s.length,
      g0 = g.length,
      id = (c.pil || st.towers ? 's:' : 'c:') + c.k;
    topItem(c);
    const tw = (h: string) => (h ? '<g data-t="' + c.el.type + '">' + h + '</g>' : '');
    s = s.slice(0, s0) + tw(W(id, s.slice(s0)));
    g = g.slice(0, g0) + tw(W(id, g.slice(g0)));
  });
  function topItem(c: Item) {
    const ee = !c.pil && ebOf(L, c.q, c.r),
      ix = ee ? EB.indexOf(ee) : -1,
      isTr = c.el.type === 'trichter';
    if (ix >= 0 && !isTr && !st.eb.has(ix)) return;
    const [x, y] = px(c.q, c.r),
      isNew = st.newK === c.k,
      built = st.built.has(c.k) && !st.towers && !c.pil,
      stones = c.stones || '';
    s += '<polygon class="hx on" points="' + ptsStr(corners(x, y)) + '" style="fill:' + (built ? 'color-mix(in srgb,' + COL[c.el.type] + ' 22%,#fff)' : shade(c.h)) + (isNew ? ';stroke:#e4002b;stroke-width:3.5' : '') + (c.pil ? ';stroke-dasharray:3 2' : '') + '"/>';
    const tc = built || shadeL(c.h) >= 60 ? '#111' : '#fff';
    if (c.pil) {
      g += '<text class="ht" style="fill:' + tc + '" x="' + f1(x) + '" y="' + f1(y + 3) + '">' + (st.towers ? stones : 'Säule') + '</text>';
      return;
    }
    if (!built) {
      g += '<text class="ht" style="fill:' + tc + '" x="' + f1(x) + '" y="' + f1(y + 3) + '">' + (isTr ? 'frei' : stones || (ix >= 0 ? 'Ebene' : 'Platte')) + '</text>';
      return;
    }
    const t = c.el.type as Cell['el']['type'];
    if (t === 'ziel' || t === 'trichter') g += '<circle cx="' + f1(x) + '" cy="' + f1(y) + '" r="15" fill="none" stroke="' + COL[t] + '" stroke-width="3"/>';
    (t === 'ziel' ? [] : t === 'trichter' ? [c.el.rot] : ports(c.el as Cell['el'])).forEach((p) => {
      const e = edge(c, p, 0.92);
      g += '<line class="port" style="stroke:' + (isNew ? '#e4002b' : COL[t]) + '" x1="' + f1(x) + '" y1="' + f1(y) + '" x2="' + f1(e.x) + '" y2="' + f1(e.y) + '"/>';
    });
    g += '<circle class="ec" style="fill:' + COL[t] + ';stroke:#fff" cx="' + f1(x) + '" cy="' + f1(y) + '" r="9"/><text class="et" style="fill:#fff" x="' + f1(x) + '" y="' + f1(y + 4) + '">' + LET[t] + '</text><text class="ht" x="' + f1(x) + '" y="' + f1(y - S * 0.55) + '">' + fmtH(c.h) + '</text>';
  }
  let rl = '';
  L.rails.forEach((R, i) => {
    if (!st.shown.has(i)) return;
    const A = L.cells.get(R.a),
      B = L.cells.get(R.b);
    if (!A || !B) return;
    const p = edge(A, R.sa),
      q = edge(B, R.sb);
    rl += '<g data-t="rail">' + W('r:' + i, '<line class="rail" style="' + (st.newR && st.newR.has(i) ? 'stroke:#e4002b' : '') + '" x1="' + f1(p.x) + '" y1="' + f1(p.y) + '" x2="' + f1(q.x) + '" y2="' + f1(q.y) + '"/><text class="rl" x="' + f1((p.x + q.x) / 2) + '" y="' + f1((p.y + q.y) / 2 + 3) + '">' + railLetter(R.g) + '</text>') + '</g>';
  });
  return { s: s + rl + g, vb: f1(x0) + ' ' + f1(y0) + ' ' + f1(x1 - x0) + ' ' + f1(y1 - y0) };
}
