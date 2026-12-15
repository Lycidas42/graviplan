/**
 * Draufsicht einer Bahn als SVG-Text (aus renderBoard des Prototyps, ohne Auswahl und Animation).
 * Kein DOM nötig: liefert viewBox und Inhalt.
 */
import { S, boardSize, corners, edge, fmt, key, lab, off2ax, px, type Board } from '../core/board';
import { ebCells, pillarStack, pillars, stoneAlloc } from '../core/model';
import { GN, LET, ports } from '../core/rules';
import type { SimResult } from '../core/simulate';
import type { Inventory, Issue, Layout } from '../core/types';

import { BCOL, COL, f1, plateRects, ptsStr, shade, shadeL } from './common';

/** sel = ausgewähltes Feld. Felder tragen data-k für Klicks; am Ende steht <g id="bls"> für die Kugeln. */
export function boardSVG(L: Layout, issues: Issue[], sim: SimResult, board: Board, sel: string | null = null, inv: Inventory = {}): { viewBox: string; body: string } {
  const AL = stoneAlloc(L, inv),
    /** Turm unter dem Feld: T = Turm, D = Turm mit Durchgang (mit Strich in Richtung des Durchgangs). */
    tower = (st: { turm: number; durch?: number } | undefined, x: number, y: number) => (st && (st.turm || st.durch) ? '<text class="tb" x="' + f1(x) + '" y="' + f1(y + S * 0.78) + '">' + (st.durch ? 'D' : 'T') + '</text>' : '');
  const { w, h } = boardSize(board);
  const bad = new Set<string>(),
    badR = new Set<number>();
  issues.forEach((i) => {
    if (i.lvl === 'err') {
      (i.keys || []).forEach((k) => bad.add(k));
      (i.rails || []).forEach((r) => badR.add(r));
    }
  });
  sim.balls.forEach((b) => {
    if (!b.ok && b.at) bad.add(b.at);
  });
  let s = '',
    g = '';
  const PL = pillars(L);
  for (let wr = 0; wr < board.rows; wr++)
    for (let c = 0; c < board.cols; c++) {
      const [q, r] = off2ax(c, wr),
        k = key(q, r),
        cell = L.cells.get(k),
        pl = !cell && PL.get(k),
        [x, y] = px(q, r);
      if (pl) {
        const tc = shadeL(pl.h) < 60 ? '#fff' : '#111';
        s += '<polygon class="hx on' + (sel === k ? ' sel' : '') + '" data-k="' + k + '" points="' + ptsStr(corners(x, y)) + '" style="fill:' + shade(pl.h) + ';stroke-dasharray:3 2"/><text class="ht" style="fill:' + tc + '" x="' + f1(x) + '" y="' + f1(y - 2) + '">Säule</text><text class="ht" style="fill:' + tc + '" x="' + f1(x) + '" y="' + f1(y + 9) + '">' + fmt(pl.h) + '</text>' + tower(pillarStack(AL, L, pl), x, y);
        continue;
      }
      s += '<polygon class="hx' + (cell ? ' on' : '') + (bad.has(k) ? ' bad' : '') + (sel === k ? ' sel' : '') + '" data-k="' + k + '" points="' + ptsStr(corners(x, y)) + '"' + (cell ? ' style="fill:' + shade(cell.h) + '"' : '') + '/>';
      if (!cell) s += '<text class="cl" x="' + f1(x) + '" y="' + f1(y + 3) + '">' + lab(q, r) + '</text>';
      else {
        const t = cell.el.type;
        if (t === 'ziel' || t === 'trichter') g += '<circle cx="' + f1(x) + '" cy="' + f1(y) + '" r="15" fill="none" stroke="' + COL[t] + '" stroke-width="' + (t === 'ziel' ? 3 : 2) + '"/>';
        (t === 'ziel' ? [] : t === 'trichter' ? [cell.el.rot] : ports(cell.el)).forEach((p) => {
          const e = edge(cell, p, 0.92);
          g += '<line class="port" style="stroke:' + COL[t] + '" x1="' + f1(x) + '" y1="' + f1(y) + '" x2="' + f1(e.x) + '" y2="' + f1(e.y) + '"/>';
        });
        g += '<circle class="ec" style="fill:' + COL[t] + ';stroke:#fff" cx="' + f1(x) + '" cy="' + f1(y) + '" r="9"/><text class="et" style="fill:#fff" x="' + f1(x) + '" y="' + f1(y + 4) + '">' + LET[t] + '</text>';
        g += '<text class="ht" style="fill:' + (shadeL(cell.h) < 60 ? '#fff' : '#111') + '" x="' + f1(x) + '" y="' + f1(y - 28 * 0.55) + '">' + fmt(cell.h) + '</text>' + tower(AL.cells.get(k), x, y);
      }
    }
  let rl = '';
  L.rails.forEach((R, i) => {
    const A = L.cells.get(R.a),
      B = L.cells.get(R.b);
    if (!A || !B) return;
    const p = edge(A, R.sa),
      q = edge(B, R.sb);
    rl += '<line class="rail' + (badR.has(i) ? ' bad' : '') + '" x1="' + f1(p.x) + '" y1="' + f1(p.y) + '" x2="' + f1(q.x) + '" y2="' + f1(q.y) + '"/><text class="rl" x="' + f1((p.x + q.x) / 2) + '" y="' + f1((p.y + q.y) / 2 + 3) + '">' + GN[R.g][0].toUpperCase() + '</text>';
  });
  // Laufrichtung: Pfeilspitzen je Kugel (Farbe wie die Kugel) auf jeder Verbindung, die sie nimmt
  let ar = '';
  const seen = new Map<string, number>();
  sim.balls.forEach((b, bi) => {
    for (let i = 1; i < b.order.length; i++) {
      const A = L.cells.get(b.order[i - 1]),
        B = L.cells.get(b.order[i]);
      if (!A || !B || A.k === B.k) continue;
      const id = A.k + '>' + B.k,
        n = seen.get(id) || 0;
      seen.set(id, n + 1);
      const [ax, ay] = px(A.q, A.r),
        [bx, by] = px(B.q, B.r),
        dx = bx - ax,
        dy = by - ay,
        len = Math.hypot(dx, dy) || 1,
        ux = dx / len,
        uy = dy / len,
        // Pfeil kurz vor der Mitte, weitere Kugeln auf derselben Verbindung leicht versetzt
        t = Math.min(0.42, 0.3 + n * 0.08),
        cx = ax + dx * (len > 70 ? t : 0.5),
        cy = ay + dy * (len > 70 ? t : 0.5),
        sz = 7.5;
      ar += '<polygon class="dir" points="' + ptsStr([[cx + ux * sz, cy + uy * sz], [cx - ux * sz - uy * sz, cy - uy * sz + ux * sz], [cx - ux * sz * 0.4, cy - uy * sz * 0.4], [cx - ux * sz + uy * sz, cy - uy * sz - ux * sz]]) + '" style="fill:' + BCOL[bi % BCOL.length] + '"/>';
    }
  });
  const eo = (L.ebenen || [])
    .map((e) =>
      ebCells(e)
        .map(([q, r]) => {
          const [x, y] = px(q, r);
          return '<polygon points="' + ptsStr(corners(x, y)) + '" fill="rgba(100,160,255,.18)" stroke="rgba(60,120,200,.55)" pointer-events="none"/>';
        })
        .join(''),
    )
    .join('');
  return { viewBox: '0 0 ' + w.toFixed(0) + ' ' + h.toFixed(0), body: s + plateRects(board, px, S, off2ax).map(([a, b, c, d]) => '<rect class="plate" x="' + f1(a) + '" y="' + f1(b) + '" width="' + f1(c - a) + '" height="' + f1(d - b) + '"/>').join('') + eo + rl + ar + g + '<g id="bls"></g>' };
}

