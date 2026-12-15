/** Schritte der Bauanleitung (aus buildSteps des Prototyps). Bildunterschriften enthalten <b>. */
import { DN, fmt, lab, labc, m6 } from './board';
import { ebOf, ePillars, isT, pillars } from './model';
import { GN, LABEL, ports } from './rules';
import type { Cell, Layout } from './types';

export interface BuildStep {
  lab: string;
  cap: string;
  /** Bis hier gesetzte Elemente. */
  built: Set<string>;
  /** Bis hier eingehängte Schienen (Index). */
  shown: Set<number>;
  /** Bis hier aufgelegte Ebenen (Index). */
  eb: Set<number>;
  towers?: boolean;
  newK?: string;
  newE?: number;
  newR?: Set<number>;
}

/** Reihenfolge: wie die Kugeln die Felder zuerst erreichen, dann der Rest. */
export function buildOrder(L: Layout, simOrder: string[]) {
  const o = simOrder.filter((k) => L.cells.has(k));
  for (const k of L.cells.keys()) if (!o.includes(k)) o.push(k);
  return o;
}

/** Ausrichtung eines Elements in Worten. */
export function orient(c: Cell) {
  const t = c.el.type;
  if (t === 'ziel') return '';
  if (t === 'trichter') return ', Kugel fällt in den Fänger darunter, der nach ' + DN[c.el.rot] + ' ausgibt';
  if (t === 'start') return ', Ausgang nach ' + DN[c.el.rot];
  if (t === 'start3') return ', Ausgänge nach ' + ports(c.el).map((p) => DN[p]).join(', ');
  if (t === 'weiche') return ', Eingang von ' + DN[m6(c.el.rot + 3)] + ', Ausgänge ' + DN[m6(c.el.rot + 1)] + ' und ' + DN[m6(c.el.rot + 5)];
  if (t === 'kanone') return ', schießt nach ' + DN[c.el.rot];
  return ', Öffnungen ' + ports(c.el).map((p) => DN[p]).join(' und ');
}

export function buildSteps(L: Layout, simOrder: string[]): BuildStep[] {
  const STEPS: BuildStep[] = [];
  if (!L.cells.size) return STEPS;
  const EB = L.ebenen || [],
    ground = [...L.cells.values()].filter((c) => !ebOf(L, c.q, c.r) && !isT(c)),
    PL = pillars(L);
  let gg = 0,
    gk = 0;
  ground.forEach((c) => {
    gg += Math.floor(c.h / 2);
    gk += c.h % 2;
  });
  PL.forEach((p) => {
    gg += Math.floor(p.h / 2);
    gk += p.h % 2;
  });
  STEPS.push({ lab: 'Türme stellen', cap: '<b>Türme stellen.</b> ' + gg + ' große und ' + gk + ' kleine Höhensteine auf die Felder verteilen, je Feld wie beschriftet (G = groß, K = klein)' + (PL.size ? ', dazu die Säulen für ' + (EB.length > 1 ? 'die Ebenen' : 'die Ebene') : '') + '.', built: new Set(), shown: new Set(), eb: new Set(), towers: true });
  const built = new Set<string>(),
    shown = new Set<number>(),
    eb = new Set<number>();
  EB.forEach((e, i) => {
    eb.add(i);
    STEPS.push({ lab: 'Ebene um ' + lab(e.q, e.r), cap: '<b>Ebene auflegen:</b> mittig über ' + lab(e.q, e.r) + ' auf die Säulen in ' + ePillars(e).map((p) => lab(p.q, p.r)).join(', ') + ' (' + fmt(e.h) + ' Ebenen hoch). Sie deckt 19 Felder ab.', built: new Set(), shown: new Set(), eb: new Set(eb), newE: i });
  });
  buildOrder(L, simOrder).forEach((k) => {
    const c = L.cells.get(k)!;
    built.add(k);
    const nr: number[] = [];
    L.rails.forEach((R, ri) => {
      if (!shown.has(ri) && built.has(R.a) && built.has(R.b)) {
        shown.add(ri);
        nr.push(ri);
      }
    });
    const e = ebOf(L, c.q, c.r),
      s = e ? c.h - e.h : 0,
      st = s > 0 ? [Math.floor(s / 2) ? Math.floor(s / 2) + ' großen' : '', s % 2 ? '1 kleinen' : ''].filter(Boolean).join(' und ') + ' Höhenstein' + (s > 2 ? 'en' : '') : '';
    let cap = '<b>' + LABEL[c.el.type] + ' auf ' + labc(c) + '</b> setzen (' + fmt(c.h) + ' Ebenen' + orient(c) + ')' + (e && !isT(c) ? (s > 0 ? ', auf der Ebene mit ' + st + ' darunter' : ', direkt auf die Ebene') : '') + '.';
    if (isT(c)) cap = '<b>Trichter auf ' + labc(c) + '</b> direkt in die Ebene setzen; darunter den Fänger auf die Platte stellen, Ausgang nach ' + DN[c.el.rot] + '.';
    nr.forEach((ri) => {
      const R = L.rails[ri],
        A = L.cells.get(R.a)!,
        B = L.cells.get(R.b)!;
      cap += ' Schiene ' + GN[R.g] + ' von ' + labc(A) + ' nach ' + labc(B) + ' einhängen.';
    });
    STEPS.push({ lab: LABEL[c.el.type] + ' auf ' + labc(c), cap, built: new Set(built), shown: new Set(shown), eb: new Set(eb), newK: k, newR: new Set(nr) });
  });
  STEPS.push({ lab: 'Fertig', cap: '<b>Fertig.</b> ' + L.cells.size + ' Elemente, ' + L.rails.length + ' Schienen' + (EB.length ? ' und ' + EB.length + ' Ebene' + (EB.length > 1 ? 'n' : '') : '') + ' verbaut. Oben „Kugeln starten“ zeigt, wie die Bahn läuft.', built: new Set(L.cells.keys()), shown: new Set(L.rails.map((_, i) => i)), eb: new Set(EB.map((_, i) => i)), newR: new Set() });
  return STEPS;
}
