/** Ablauf „Neue Bahn“ des Prototyps (newTrack, diagnose) ohne DOM. */
import { BOARDS, parseBoard } from './board';
import { evaluate, type Evaluation } from './check';
import { generate, type GenEnv, type GenProgress } from './generator';
import type { ElType, Inventory, Layout, Settings } from './types';

/** Standard der App: Starthöhe 8 (Türme mit 7 Ebenen werden nutzbar), 3 Ebenen. Der Prototyp hatte 6 und 1. */
export const DEFAULT_SETTINGS: Settings = { len: 100, board: '15x12', lvl: 8, ns: 1, neb: 3, nb: 1, gap: 1 };

/** Wie `num(id, d, lo, hi)` im Prototyp: leere/ungültige Werte → Standard, dann begrenzen. */
const num = (v: unknown, d: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, +(v as number) || d));

export function normalizeSettings(s: Partial<Settings> = {}): Settings {
  return {
    len: num(s.len, 100, 3, 300),
    board: (BOARDS as readonly string[]).includes(s.board as string) ? (s.board as string) : DEFAULT_SETTINGS.board,
    lvl: num(s.lvl, DEFAULT_SETTINGS.lvl, 1, 10),
    ns: num(s.ns, 1, 1, 4),
    neb: s.neb === 0 ? 0 : num(s.neb, DEFAULT_SETTINGS.neb, 0, 4),
    nb: num(s.nb, 1, 1, 6),
    gap: num(s.gap, 1, 0.2, 5),
  };
}

const defaultNow = () => performance.now();

export interface PlanOptions {
  /** Uhr in ms für das Zeitbudget des Generators. Standard `performance.now`. */
  now?: () => number;
  /** Zwischenstände für die Anzeige; `stage` sagt, welcher Schritt läuft. */
  onProgress?: (p: GenProgress & { stage: 'suche' | 'kuerzer' | 'notbahn' | 'diagnose' }) => void;
  /** Regel „auf/von Ebenen nur über Schienen“ (Standard an). Aus nur für den Vergleich mit dem Prototyp. */
  ebRail?: boolean;
}

export interface Plan {
  layout: Layout;
  /** Diagnose, wenn keine Bahn gefunden wurde. */
  diag: string[];
  settings: Settings;
}

const envFor = (inv: Inventory, s: Settings, now: () => number, onProgress?: GenEnv['onProgress'], ebRail = true): GenEnv => ({ inv, board: parseBoard(s.board), nb: s.nb, neb: s.neb, gap: s.gap, now, onProgress, ebRail });

/** Was bräuchte es mehr? Probiert kurze Bahnen mit zusätzlichen Teilen. */
export function diagnose(inv: Inventory, s: Settings, seed: number, now: () => number = defaultNow, onProgress?: GenEnv['onProgress'], ebRail = true): string[] {
  const r: string[] = [],
    has = (k: string) => (inv[k] || 0) > 0;
  if (!has('start') && !has('start3')) return ['Kein Start im Bestand – trage „Start“ oder „Start 3-fach“ ein.'];
  if (!has('ziel')) return ['Kein Ziel im Bestand.'];
  const tries: [string, number, string][] = [['gross', 20, 'große Höhensteine'], ['klein', 10, 'kleine Höhensteine'], ['kurve', 8, 'Kurven'], ['ziel', 1, 'Ziel'], ['trichter', 1, 'Trichter'], ['kurz', 4, 'kurze Schienen'], ['mittel', 4, 'mittlere Schienen'], ['lang', 4, 'lange Schienen'], ['turm', 4, 'Türme']];
  for (const [k, n, name] of tries) {
    const inv2 = { ...inv, [k]: (inv[k] || 0) + n };
    const L = generate(envFor(inv2, s, now, onProgress, ebRail), seed, Math.min(s.len, 30), s.lvl, 1, 250);
    if (L.cells.size) r.push('mehr ' + name);
  }
  return r.length ? ['Es würde klappen mit: ' + r.join(', ') + '. Oder „Elemente“ verringern.'] : ['Auch mit mehr Teilen fand sich keine Bahn – „Elemente“ oder „Starthöhe“ verringern.'];
}

/** „Neue Bahn“: Generator mit Rückfallstufen und Diagnose. */
export function planTrack(inv: Inventory, settings: Partial<Settings>, seed: number, opts: PlanOptions = {}): Plan {
  const s = normalizeSettings(settings),
    now = opts.now || defaultNow,
    report = (stage: 'suche' | 'kuerzer' | 'notbahn' | 'diagnose') => (opts.onProgress ? (p: GenProgress) => opts.onProgress!({ ...p, stage }) : undefined),
    env = envFor(inv, s, now, report('suche'), opts.ebRail !== false),
    B = env.board;
  const want = s.len,
    EL: ElType[] = ['start', 'start3', 'kurve', 'weiche', 'kreuzung', 'kanone', 'trichter', 'ziel'],
    capB = EL.reduce((a, k) => a + (k === 'trichter' ? Math.min(inv.trichter || 0, inv.faenger || 0) : inv[k] || 0), 0),
    capC = B.cols * B.rows,
    target = Math.max(3, Math.min(want, capB, capC));
  let L = generate(env, seed, target, s.lvl, s.ns, target > 30 ? 2200 : 2000);
  if (!L.cells.size) {
    L = generate({ ...env, onProgress: report('kuerzer') }, seed + 1, Math.max(3, Math.ceil(target / 2)), s.lvl, s.ns, 1500);
    L.shrunk = true;
  }
  // Abweichung vom Prototyp (nur bei Starthöhe über 6): Die Suche probiert die Höhen von oben nach unten
  // und gibt jeder nur einen Teil der Zeit. Bei großer Starthöhe ist die Zeit oft um, bevor sie bei
  // Höhen ankommt, die gehen. Dann noch einmal ab Starthöhe 6 suchen, statt gleich die Notbahn zu nehmen.
  if (!L.cells.size && s.lvl > 6) {
    L = generate({ ...env, onProgress: report('kuerzer') }, seed + 3, Math.max(3, Math.ceil(target / 2)), 6, s.ns, 2000);
    L.shrunk = true;
  }
  if (!L.cells.size) {
    L = generate({ ...env, onProgress: report('notbahn') }, seed + 2, 6, s.lvl, 1, 1500);
    L.shrunk = true;
  }
  const diag = L.cells.size ? [] : diagnose(inv, s, seed, now, report('diagnose'), opts.ebRail !== false);
  L.want = want;
  L.target = target;
  L.lim = want > target ? (capB <= capC ? 'Bahnelemente im Bestand (' + capB + ')' : 'Brettgröße (' + B.cols + '×' + B.rows + ' Felder)') : '';
  return { layout: L, diag, settings: s };
}

/** Urteil wie die Überschrift im Prototyp. */
export function verdict(L: Layout, ev: Evaluation, diag: string[]): { ok: boolean; text: string } {
  const nb = ev.sim.balls,
    ok = ev.okBalls,
    errs = ev.issues.filter((i) => i.lvl === 'err').length,
    hits = ev.sim.meets.length;
  if (!L.cells.size) return { ok: false, text: 'Mit diesem Bestand ließ sich keine Bahn erzeugen. ' + diag.join(' ') };
  if (nb.length && ok === nb.length && !errs && !hits) return { ok: true, text: 'Bahn funktioniert: ' + ok + ' von ' + nb.length + ' Kugeln im Ziel' };
  return { ok: false, text: (nb.length ? ok + ' von ' + nb.length + ' Kugeln im Ziel' : 'Bahn nicht startklar') + (errs ? ' · ' + errs + ' Fehler' : '') + (hits ? ' · ' + hits + ' Zusammenstoß' + (hits > 1 ? 'e' : '') : '') };
}

export { evaluate };
