/**
 * Fachliche Regeln des Prototyps. Alle Werte sind Annahmen (siehe Übergabe, „Offene Annahmen“).
 * Höhen in halben Ebenen (hE): großer Höhenstein = 2 hE, kleiner = 1 hE.
 */
import { m6 } from './board';
import type { El, ElType, Inventory, PartKey } from './types';

/** Schienenlänge → Name im Bestand. */
export const GN: Record<number, 'kurz' | 'mittel' | 'lang'> = { 1: 'kurz', 2: 'mittel', 3: 'lang' };
/** Höchstes Gefälle je Schiene (hE): kurz 3, mittel 4, lang 5. */
export const MAXD: Record<number, number> = { 1: 3, 2: 4, 3: 5 };
/** Höchste Steigung nach der Magnetkanone (hE) = 3 Ebenen. */
export const UP = 6;
/** Schwungkosten je Schiene. */
export const CR: Record<number, number> = { 1: 0.1, 2: 0.08, 3: 0.08 };
/** Schwungkosten je Element. */
export const CE: Partial<Record<ElType, number>> = { kurve: 0.22, weiche: 0.22, kreuzung: 0.12, kanone: 0, trichter: 0, ziel: 0, start: 0, start3: 0 };
/** Schwungkosten je hE Steigung nach der Kanone. */
export const CUP = 0.12;
/** Schwunggewinn je hE Gefälle. */
export const GAIN = 0.2;
/** Schwung nach dem Trichter. */
export const TMOM = 0.3;
/** Schwung am Start. */
export const SMOM = 0.7;
/** Kugelgeschwindigkeit in px/s. */
export const V = 200;
/** Zwei Kugeln innerhalb dieser Zeit (s) am selben Element gelten als Zusammenstoß. */
export const HIT = 0.35;
/** Mindestabstand (hE) zwischen Schiene und Element darunter bzw. zwei Schienen. */
export const CLEAR = 3;

/** Schwung nach Schiene der Länge g mit Gefälle d (negativ = Steigung) und Element type. */
export const momAfter = (m: number, g: number, d: number, type: ElType | string) => {
  if (g) m = d >= 0 ? Math.min(1, m - CR[g] + d * GAIN) : m - CR[g] + d * CUP;
  return m - (CE[type as ElType] || 0);
};

/**
 * Turm: Höhenteil mit fester Höhe (hE). Annahme laut Nico: 7 Ebenen = 14 hE.
 * Ein Feld (oder eine Säule) trägt höchstens einen Turm; darüber liegen bei Bedarf Höhensteine.
 */
export const TURM_H = 14;

/**
 * Turm mit Durchgang: ebenfalls TURM_H hoch, mit Loch auf zwei gegenüberliegenden Seiten von
 * Ebene 2 bis 6 über seinem Fuß. Annahme: Eine Schiene darf hindurch, wenn sie dort mindestens
 * DURCH_LO hoch liegt und darüber noch CLEAR Platz bis DURCH_HI bleibt (also 4–9 hE). Eine Schiene je Turm.
 */
export const DURCH_LO = 4;
export const DURCH_HI = 12;
/** Liegt eine Schiene in Höhe hh (über dem Fuß des Stapels) im Loch eines Durchgangsturms? */
export const inHole = (hhRel: number) => hhRel >= DURCH_LO && hhRel + 3 <= DURCH_HI;

export interface Stack {
  turm: number;
  gross: number;
  klein: number;
  /** Turm mit Durchgang (0 oder 1). */
  durch?: number;
}
/** Stapel auf einem Turm mit Durchgang. */
export const durchStack = (s: number): Stack => {
  const r = s - TURM_H;
  return { turm: 0, durch: 1, gross: Math.floor(r / 2), klein: r % 2 };
};
/** Teile für einen Stapel von s hE; mit Turm, wenn einer frei ist und der Stapel hoch genug. */
export const stack = (s: number, turmFrei: boolean): Stack => {
  const t = turmFrei && s >= TURM_H ? 1 : 0,
    r = s - t * TURM_H;
  return { turm: t, gross: Math.floor(r / 2), klein: r % 2 };
};

export const PRESET: Record<PartKey, number> = { start: 1, start3: 0, kurve: 21, weiche: 2, kreuzung: 3, kanone: 1, trichter: 1, faenger: 1, ziel: 1, ebene: 2, kurz: 6, mittel: 6, lang: 6, gross: 40, klein: 12, turm: 0, durch: 0 };
export const LABEL: Record<PartKey, string> = { start: 'Start', start3: 'Start 3-fach', kurve: 'Kurve', weiche: 'Weiche', kreuzung: 'Kreuzung', kanone: 'Magnetkanone', trichter: 'Trichter', faenger: 'Fänger', ziel: 'Ziel', ebene: 'Ebene (transparent)', kurz: 'Schiene kurz', mittel: 'Schiene mittel', lang: 'Schiene lang', gross: 'Höhenstein groß', klein: 'Höhenstein klein', turm: 'Turm (' + TURM_H / 2 + ' Ebenen)', durch: 'Turm mit Durchgang (' + TURM_H / 2 + ' Ebenen)' };
export const LET: Record<ElType, string> = { start: 'S', start3: '3', kurve: 'K', weiche: 'W', kreuzung: 'X', kanone: 'M', trichter: 'T', ziel: 'Z' };
export const TYPES: ElType[] = ['start', 'start3', 'kurve', 'weiche', 'kreuzung', 'kanone', 'trichter', 'ziel'];

/** Bestand übernehmen: Voreinstellung plus übergebene Werte (wie der Prototyp beim Laden). */
export const withPreset = (inv: Inventory = {}): Inventory => ({ ...PRESET, ...inv });

/** Öffnungen eines Elements. */
export function ports(el: El): number[] {
  const r = el.rot;
  switch (el.type) {
    case 'start': return [r];
    case 'start3': return [r, r + 2, r + 4].map(m6);
    case 'kurve': return [r, r + 2].map(m6);
    case 'kreuzung': return [r, r + 1, r + 3, r + 4].map(m6);
    case 'weiche': return [r + 1, r + 3, r + 5].map(m6);
    case 'kanone': return [r, r + 3].map(m6);
    default: return [0, 1, 2, 3, 4, 5];
  }
}

export interface ExitResult {
  x?: number;
  err?: string;
  end?: boolean;
  boost?: boolean;
}

/**
 * Ausgang einer Kugel, die über Seite e (null = Start) in das Element von c rollt.
 * st hält den Zustand der Weichen (schaltet je Kugel in Ankunftsreihenfolge um).
 */
export function exitSide(c: { k: string; el: El }, e: number | null, st: Record<string, number>, dir: number | null): ExitResult {
  const el = c.el, r = el.rot;
  switch (el.type) {
    case 'start': return e === null ? { x: r } : { err: 'rollt in einen Start hinein' };
    case 'start3': return e === null ? { x: dir as number } : { err: 'rollt in einen Start hinein' };
    case 'kurve': if (e === r) return { x: m6(r + 2) }; if (e === m6(r + 2)) return { x: r }; return { err: 'trifft die Kurve von der Seite' };
    case 'kreuzung': return ports(el).includes(e as number) ? { x: m6((e as number) + 3) } : { err: 'trifft die Kreuzung von der Seite' };
    case 'weiche': {
      if (e !== m6(r + 3)) return { err: 'kommt nicht über den Eingang in die Weiche' };
      const s = st[c.k] || 0;
      st[c.k] = 1 - s;
      return { x: s ? m6(r + 5) : m6(r + 1) };
    }
    case 'kanone': return e === m6(r + 3) ? { x: r, boost: true } : { err: 'trifft die Magnetkanone falsch herum' };
    case 'trichter': return e === r ? { err: 'kommt durch den Ausgang in den Trichter' } : m6((e as number) - r) % 2 ? { err: 'stößt an eine Säule der Ebene unter dem Trichter' } : { x: r };
    case 'ziel': return { end: true };
  }
}
