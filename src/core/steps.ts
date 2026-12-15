/** Schritte der Bauanleitung (aus buildSteps des Prototyps). Bildunterschriften enthalten <b>. */
import { DN, fmt, lab, labc, m6 } from './board';
import { ebOf, ePillars, isT, pillarStack, pillars, stackLabel, stoneAlloc } from './model';
import { GN, LABEL, ports } from './rules';
import type { Cell, Inventory, Layout } from './types';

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
  /** Letzter Schritt „Fertig“: zeigt die ganze Bahn, nichts ist neu. */
  final?: boolean;
}

/** Ein Teil, das in einem Schritt gesetzt wird, mit Kennung für den Haken „schon gesetzt“. */
export interface StepPart {
  id: string;
  label: string;
}

/**
 * Teile, die in diesem Schritt neu dazukommen. Kennungen: s:<Feld> Stapel (Türme stellen),
 * e:<Index> Ebene, c:<Feld> Element samt Stapel auf der Ebene, r:<Index> Schiene.
 */
export function stepParts(L: Layout, st: BuildStep, inv: Inventory = {}): StepPart[] {
  if (st.final) return [];
  const A = stoneAlloc(L, inv),
    P: StepPart[] = [];
  if (st.towers) {
    pillars(L).forEach((p) => P.push({ id: 's:' + p.k, label: 'Säule ' + lab(p.q, p.r) + ' (' + stackLabel(pillarStack(A, L, p)) + ')' }));
    for (const c of L.cells.values()) {
      if (isT(c) || ebOf(L, c.q, c.r)) continue;
      const sk = A.cells.get(c.k);
      if (sk && (sk.turm || sk.gross || sk.klein || sk.durch)) P.push({ id: 's:' + c.k, label: lab(c.q, c.r) + ' (' + stackLabel(sk) + ')' });
    }
    return P;
  }
  if (st.newE != null) {
    const e = (L.ebenen || [])[st.newE];
    if (e) P.push({ id: 'e:' + st.newE, label: 'Ebene um ' + lab(e.q, e.r) });
  }
  if (st.newK) {
    const c = L.cells.get(st.newK);
    if (c) P.push({ id: 'c:' + c.k, label: LABEL[c.el.type] + ' auf ' + labc(c) });
  }
  st.newR?.forEach((i) => {
    const R = L.rails[i],
      a = R && L.cells.get(R.a),
      b = R && L.cells.get(R.b);
    if (a && b) P.push({ id: 'r:' + i, label: 'Schiene ' + GN[R.g] + ' ' + labc(a) + ' → ' + labc(b) });
  });
  return P;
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

/** inv: Bestand, damit vorhandene Türme in der Anleitung auftauchen. */
export function buildSteps(L: Layout, simOrder: string[], inv: Inventory = {}): BuildStep[] {
  const STEPS: BuildStep[] = [];
  if (!L.cells.size) return STEPS;
  const EB = L.ebenen || [],
    ground = [...L.cells.values()].filter((c) => !ebOf(L, c.q, c.r) && !isT(c)),
    PL = pillars(L);
  const A = stoneAlloc(L, inv);
  let gg = 0,
    gk = 0,
    gt = 0;
  ground.forEach((c) => {
    const st = A.cells.get(c.k)!;
    gg += st.gross;
    gk += st.klein;
    gt += st.turm;
  });
  PL.forEach((p) => {
    const st = pillarStack(A, L, p);
    gg += st.gross;
    gk += st.klein;
    gt += st.turm;
  });
  STEPS.push({ lab: 'Türme stellen', cap: '<b>Türme stellen.</b> ' + (gt ? gt + (gt > 1 ? ' Türme, ' : ' Turm, ') : '') + gg + ' große und ' + gk + ' kleine Höhensteine auf die Felder verteilen, je Feld wie beschriftet (' + (gt ? 'T = Turm, ' : '') + 'G = groß, K = klein)' + (PL.size ? ', dazu die Säulen für ' + (EB.length > 1 ? 'die Ebenen' : 'die Ebene') : '') + '.', built: new Set(), shown: new Set(), eb: new Set(), towers: true });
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
      sk = A.cells.get(k),
      st = s > 0 && sk ? [sk.turm ? '1 Turm' : '', sk.gross ? sk.gross + ' großen' : '', sk.klein ? '1 kleinen' : ''].filter(Boolean).join(' und ') + (sk.gross || sk.klein ? ' Höhenstein' + (sk.gross + sk.klein > 1 ? 'en' : '') : '') : '';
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
  STEPS.push({ lab: 'Fertig', cap: '<b>Fertig.</b> ' + L.cells.size + ' Elemente, ' + L.rails.length + ' Schienen' + (EB.length ? ' und ' + EB.length + ' Ebene' + (EB.length > 1 ? 'n' : '') : '') + ' verbaut. Oben „Kugeln starten“ zeigt, wie die Bahn läuft.', built: new Set(L.cells.keys()), shown: new Set(L.rails.map((_, i) => i)), eb: new Set(EB.map((_, i) => i)), newR: new Set(), final: true });
  return STEPS;
}
