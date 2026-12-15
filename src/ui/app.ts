/**
 * Oberfläche, aus dem Prototyp übertragen: Brett, Bearbeiten, Simulation mit Animation,
 * Bauanleitung 2D/3D, Bestand, Speichern im Browser und Bahn als Text.
 * Der Generator läuft im Web Worker (gen-client.ts) mit Fortschritt und Abbrechen.
 */
import {
  DN, LABEL, CUSTOM_INV, pillarStack, stoneAlloc, stepParts, PRESET, TYPES, parseInventoryText, buildOrder, buildSteps, deserialize, ebOf, evaluate, fmt, isT, kq, lab, labc, m6, orient, parseBoard, pillars, ports, secs, serialize, startsOf, usage,
  type BuildStep, type ElType, type Inventory, type Issue, type Layout, type PartKey, type Settings, type SimResult,
} from '../core';
import { boardSVG } from '../render/board-svg';
import { isoSVG, topSVG } from '../render/build-svg';
import { BCOL, COL, esc, f1 } from '../render/common';
import { GenClient } from './gen-client';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const inp = (id: string) => $<HTMLInputElement>(id);
/** Wie num(id, d, lo, hi) im Prototyp. */
const num = (id: string, d: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, +inp(id).value || d));
/** Wie num, aber 0 ist ein gültiger Wert (Ebenen). */
const num0 = (id: string, d: number, lo: number, hi: number) => {
  const v = inp(id).value.trim();
  return Math.max(lo, Math.min(hi, v === '' || !Number.isFinite(+v) ? d : +v));
};
const settingsFromInputs = (): Settings => ({ len: num('len', 100, 3, 300), board: inp('board').value, lvl: num('lvl', 8, 1, 10), ns: num('ns', 1, 1, 4), neb: num0('neb', 3, 0, 4), nb: num('nb', 1, 1, 6), gap: num('gap', 1, 0.2, 5) });
const boardNow = () => parseBoard(inp('board').value);
/** Brett setzen; alte Bahnen auf 15×11 (nicht mehr wählbar, passt nicht zu den Bodenplatten) laufen auf 15×12. */
const setBoard = (b: string) => {
  const sel = inp('board') as unknown as HTMLSelectElement;
  sel.value = [...sel.options].some((o) => o.value === b) ? b : '15x12';
};

const INV_KEY = 'gtx-inv',
  TRACKS_KEY = 'gtx-tracks';
let INV: Inventory = { ...PRESET };
try {
  const s = localStorage.getItem(INV_KEY);
  if (s) {
    const o = JSON.parse(s);
    INV = { ...PRESET, ...o };
    // Bestand „Custom“ von vor den Türmen: Türme ergänzen
    if (o.turm == null && o.durch == null && Object.keys(CUSTOM_INV).every((k) => k === 'turm' || k === 'durch' || (INV[k] || 0) === (CUSTOM_INV[k as PartKey] || 0))) INV = { ...CUSTOM_INV };
  }
} catch {
  /* Bestand bleibt Voreinstellung */
}
const saveInv = () => {
  try {
    localStorage.setItem(INV_KEY, JSON.stringify(INV));
  } catch {
    /* Speicher voll oder gesperrt */
  }
};

const emptySim = (): SimResult => ({ balls: [], visited: new Set(), meets: [], order: [] });
let SEED = Math.floor(Math.random() * 1e6),
  LAY: Layout = { cells: new Map(), rails: [], ebenen: [], n: 0, ns: 0 },
  ISS: Issue[] = [],
  SIM: SimResult = emptySim(),
  SEL: string | null = null,
  anim = 0,
  STEPS: BuildStep[] = [],
  SI = 0,
  ROT = 0,
  DIAG: string[] = [],
  GEN_MS = 0,
  CANCELLED = false;
const gen = new GenClient();

/* Haken „schon gesetzt“ in der Bauanleitung, je Bahn im Browser gespeichert */
const DONE_KEY = 'graviplan-done';
let DONE = new Set<string>();
const trackSig = () => JSON.stringify(serialize(LAY, settingsFromInputs()).cells);
function loadDone() {
  DONE = new Set();
  try {
    const o = JSON.parse(localStorage.getItem(DONE_KEY) || 'null');
    if (o && o.sig === trackSig() && Array.isArray(o.ids)) DONE = new Set(o.ids);
  } catch {
    /* kaputter Eintrag: neu anfangen */
  }
}
function saveDone() {
  try {
    localStorage.setItem(DONE_KEY, JSON.stringify({ sig: trackSig(), ids: [...DONE] }));
  } catch {
    /* Speicher voll oder gesperrt */
  }
}

function recompute(keepStep?: boolean) {
  cancelAnimationFrame(anim);
  $('clock').textContent = '';
  const ev = evaluate(LAY, INV, boardNow(), num('nb', 1, 1, 6), num('gap', 1, 0.2, 5));
  ISS = ev.issues;
  SIM = ev.sim;
  STEPS = buildSteps(LAY, SIM.order, INV);
  if (!keepStep) SI = 0;
  SI = Math.max(0, Math.min(SI, STEPS.length - 1));
  renderAll();
}

/* ---------- Brett und Seitenleiste ---------- */

function renderBoard() {
  const svg = $('svg'),
    r = boardSVG(LAY, ISS, SIM, boardNow(), SEL, INV);
  svg.setAttribute('viewBox', r.viewBox);
  svg.innerHTML = r.body;
}

function renderSide() {
  const nb = SIM.balls,
    ok = nb.filter((b) => b.ok).length,
    errs = ISS.filter((i) => i.lvl === 'err').length,
    hits = SIM.meets.length;
  const v = $('verdict');
  if (!LAY.cells.size) {
    v.className = 'verdict bad';
    v.textContent = gen.busy ? '' : CANCELLED ? 'Suche abgebrochen. „Neue Bahn“ startet sie neu.' : 'Mit diesem Bestand ließ sich keine Bahn erzeugen. ' + DIAG.join(' ');
  } else if (nb.length && ok === nb.length && !errs && !hits) {
    v.className = 'verdict ok';
    v.textContent = 'Bahn funktioniert: ' + ok + ' von ' + nb.length + ' Kugeln im Ziel';
  } else {
    v.className = 'verdict bad';
    v.textContent = (nb.length ? ok + ' von ' + nb.length + ' Kugeln im Ziel' : 'Bahn nicht startklar') + (errs ? ' · ' + errs + ' Fehler' : '') + (hits ? ' · ' + hits + ' Zusammenstoß' + (hits > 1 ? 'e' : '') : '');
  }
  const multi = startsOf(LAY).length > 1;
  $('balls').innerHTML = nb.length
    ? nb.map((b) => '<li class="' + (b.ok ? 'ok' : 'no') + '"><b style="color:' + BCOL[(b.id - 1) % BCOL.length] + '">Kugel ' + b.id + '</b> <span class="hint">' + (multi ? 'Start ' + (b.si + 1) + ', ' : '') + 'ab ' + secs(b.t0) + (b.dir != null ? ', Richtung ' + DN[b.dir] : '') + '</span><br>' + esc(b.msg) + (b.ok ? ' nach ' + secs(b.times[b.times.length - 1]) : '') + '</li>').join('')
    : '<li class="no">Keine Simulation möglich – mindestens ein Start nötig.</li>';
  $('iss').innerHTML = ISS.length ? ISS.map((i) => '<li class="' + (i.lvl === 'warn' ? 'warn' : '') + '">' + esc(i.msg) + '</li>').join('') : '<li class="okk">Keine Fehler: Anschlüsse, Gefälle, Abstände, Zeitablauf und Teilebestand passen.</li>';
  const p = $('prof'),
    b = nb[0],
    W = 300,
    Hh = 120;
  p.setAttribute('viewBox', '0 0 ' + W + ' ' + Hh);
  p.setAttribute('preserveAspectRatio', 'none');
  if (!b) {
    p.innerHTML = '';
    return;
  }
  const ord = b.order.map((k) => LAY.cells.get(k)!.h),
    mx = Math.max(2, ...ord);
  const X = (i: number) => 10 + (i * (W - 20)) / Math.max(1, ord.length - 1),
    Y = (h: number) => Hh - 14 - (h / mx) * (Hh - 28);
  p.innerHTML = '<line x1="0" x2="' + W + '" y1="' + Y(0) + '" y2="' + Y(0) + '" stroke="currentColor" stroke-opacity=".25"/><polyline points="' + ord.map((h, i) => f1(X(i)) + ',' + f1(Y(h))).join(' ') + '" fill="none" stroke="#e4002b" stroke-width="2.5" vector-effect="non-scaling-stroke"/>' + ord.map((h, i) => '<circle cx="' + f1(X(i)) + '" cy="' + f1(Y(h)) + '" r="3" fill="currentColor"/>').join('') + '<text x="4" y="12" font-size="10" fill="currentColor">' + fmt(mx) + ' Ebenen</text>';
}

function renderEdit() {
  const ed = $('edit');
  if (!SEL) {
    ed.innerHTML = '<b>Bearbeiten</b><p class="hint">Tippe ein Feld an, um Höhe, Drehung oder Element zu ändern. Prüfung und Bauanleitung laufen sofort neu.</p>';
    return;
  }
  const c = LAY.cells.get(SEL),
    [q, r] = kq(SEL);
  ed.innerHTML =
    '<b>Feld ' + lab(q, r) + '</b>' + (c ? ' · ' + LABEL[c.el.type] + ', Höhe ' + fmt(c.h) + ' Ebenen, Öffnungen ' + ports(c.el).map((p) => DN[p]).join(' · ') : ' · leer') +
    '<div class="ctl"><select id="etype" aria-label="Element"><option value="">– leer –</option>' + TYPES.map((t) => '<option value="' + t + '"' + (c && c.el.type === t ? ' selected' : '') + '>' + LABEL[t] + '</option>').join('') + '</select>' +
    (c ? '<button id="hdn">Höhe −½</button><button id="hup">Höhe +½</button><button id="rot">Drehen</button>' : '') + '<button id="desel">Fertig</button></div>';
}

/* ---------- Bauanleitung ---------- */

function renderBuild() {
  const iso = $('iso'),
    board = boardNow();
  if (!STEPS.length) {
    iso.innerHTML = '';
    $('top2').innerHTML = '';
    $('cap').textContent = 'Noch keine Bahn.';
    $('stepsel').innerHTML = '';
    $('parts').innerHTML = '';
    $('stepsel').dataset.o = '';
    $('steps').innerHTML = '';
    $('use').innerHTML = '';
    $('bvuse').innerHTML = '';
    return;
  }
  const st = STEPS[SI],
    r = isoSVG(LAY, st, ROT, board, INV, DONE);
  iso.setAttribute('viewBox', r.vb);
  iso.innerHTML = r.s;
  const t2 = topSVG(LAY, st, board, INV, DONE),
    tp = $('top2');
  tp.setAttribute('viewBox', t2.vb);
  tp.innerHTML = t2.s;
  $('cap').innerHTML = st.cap;
  const ps = stepParts(LAY, st, INV),
    allDone = (p: { id: string }[]) => p.length > 0 && p.every((x) => DONE.has(x.id));
  $('parts').innerHTML = ps.length ? ps.map((p) => '<button data-id="' + p.id + '" aria-pressed="' + DONE.has(p.id) + '">' + p.label + '</button>').join('') + (ps.length > 1 ? '<button class="all" data-all="1" aria-pressed="' + allDone(ps) + '">Alle gesetzt</button>' : '') : '';
  const sel = $<HTMLSelectElement>('stepsel'),
    opts = STEPS.map((s, i) => '<option value="' + i + '">' + (i + 1) + ' / ' + STEPS.length + ' · ' + s.lab + (allDone(stepParts(LAY, s, INV)) ? ' ✓' : '') + '</option>').join('');
  if (sel.dataset.o !== opts) {
    sel.innerHTML = opts;
    sel.dataset.o = opts;
  }
  sel.value = String(SI);
  $<HTMLButtonElement>('prev').disabled = $<HTMLButtonElement>('first').disabled = SI === 0;
  $<HTMLButtonElement>('next').disabled = $<HTMLButtonElement>('last').disabled = SI === STEPS.length - 1;
  const ord = buildOrder(LAY, SIM.order).map((k) => LAY.cells.get(k)!);
  const PLs = [...pillars(LAY).values()],
    AL = stoneAlloc(LAY, INV),
    parts = (st: { turm: number; gross: number; klein: number }) => [st.turm ? st.turm + '× Turm' : '', st.gross ? st.gross + '× groß' : '', st.klein ? st.klein + '× klein' : ''].filter(Boolean);
  const towers = [
    ...PLs.map((p) => '<li><b>' + lab(p.q, p.r) + '</b> Säule für die Ebene: ' + parts(pillarStack(AL, LAY, p)).join(' + ') + '</li>'),
    ...ord.map((c) => {
      const e = ebOf(LAY, c.q, c.r);
      if (isT(c)) return '<li><b>' + labc(c) + '</b> Trichter in der Ebene, darunter Fänger auf der Platte</li>';
      const ps = parts(AL.cells.get(c.k)!);
      return '<li><b>' + labc(c) + '</b> ' + (e ? 'auf der Ebene: ' : '') + (ps.length ? ps.join(' + ') : e ? 'direkt' : 'direkt auf die Platte') + '</li>';
    }),
  ].join('');
  const els = ord.map((c) => '<li><b>' + labc(c) + '</b> ' + LABEL[c.el.type] + orient(c) + '</li>').join('');
  const rs = LAY.rails
    .map((R) => {
      const A = LAY.cells.get(R.a),
        B = LAY.cells.get(R.b);
      if (!A || !B) return '';
      return '<li>' + ({ 1: 'kurz', 2: 'mittel', 3: 'lang' } as Record<number, string>)[R.g] + ': <b>' + labc(A) + '</b> → <b>' + labc(B) + '</b>, Gefälle ' + fmt(A.h - B.h) + '</li>';
    })
    .join('');
  $('steps').innerHTML = '<div><h3>1 · Türme</h3><ol>' + towers + '</ol></div><div><h3>2 · Elemente</h3><ol>' + els + '</ol></div><div><h3>3 · Schienen</h3><ol>' + (rs || '<li>Keine Schienen</li>') + '</ol></div>';
  const u = usage(LAY, INV);
  const useTab = '<thead><tr><th>Teil</th><th>Gebraucht</th><th>Vorhanden</th></tr></thead><tbody>' + (Object.keys(LABEL) as PartKey[]).filter((k) => u[k]).map((k) => '<tr><td>' + LABEL[k] + '</td><td class="n' + (u[k] > (INV[k] || 0) ? ' over' : '') + '">' + u[k] + '</td><td class="n">' + (INV[k] || 0) + '</td></tr>').join('') + '</tbody>';
  $('use').innerHTML = useTab;
  $('bvuse').innerHTML = useTab;
}

/* ---------- Bestand ---------- */

function renderInvSum() {
  const grp: Record<string, PartKey[]> = { Elemente: ['start', 'start3', 'kurve', 'weiche', 'kreuzung', 'kanone', 'trichter', 'faenger', 'ziel', 'ebene'], Schienen: ['kurz', 'mittel', 'lang'], Höhensteine: ['gross', 'klein'], Türme: ['turm', 'durch'] };
  const sum = (ks: string[]) => ks.reduce((a, k) => a + (INV[k] || 0), 0),
    tot = sum(Object.keys(LABEL));
  $('invsum').innerHTML = '<div class="tot"><b>' + tot + '</b><span>Teile insgesamt</span></div>' + Object.entries(grp).map(([n, ks]) => '<div><b>' + sum(ks) + '</b><span>' + n + '</span></div>').join('');
}
function renderInv() {
  renderInvSum();
  $('inv').innerHTML = Object.keys(LABEL).map((k) => '<label>' + LABEL[k as PartKey] + '<input type="number" min="0" max="99" data-i="' + k + '" value="' + (INV[k] || 0) + '"></label>').join('');
}

function renderStats() {
  const u = usage(LAY, INV),
    n = LAY.cells.size,
    el = (['start', 'start3', 'kurve', 'kreuzung', 'weiche', 'kanone', 'trichter', 'ziel'] as ElType[]).filter((k) => u[k]);
  const PL: Record<ElType, string> = { start: 'Starts', start3: 'Starts 3-fach', kurve: 'Kurven', kreuzung: 'Kreuzungen', weiche: 'Weichen', kanone: 'Magnetkanonen', trichter: 'Trichter', ziel: 'Ziele' };
  $('stats').innerHTML = n
    ? '<span><b>' + n + '</b>Elemente verbaut</span>' + el.map((k) => '<span><i style="background:' + COL[k] + '"></i><em>' + u[k] + '</em> ' + (u[k] > 1 ? PL[k] : LABEL[k]) + '</span>').join('') +
      '<span><em>' + LAY.rails.length + '</em> Schienen (' + ['kurz', 'mittel', 'lang'].map((k) => (u[k] || 0) + ' ' + k).join(', ') + ')</span><span><em>' + ((u.gross || 0) + (u.klein || 0)) + '</em> Höhensteine (' + (u.gross || 0) + ' groß, ' + (u.klein || 0) + ' klein)</span>' + (u.turm ? '<span><em>' + u.turm + '</em> ' + (u.turm > 1 ? 'Türme' : 'Turm') + '</span>' : '') + (u.durch ? '<span><em>' + u.durch + '</em> ' + (u.durch > 1 ? 'Türme' : 'Turm') + ' mit Durchgang</span>' : '') +
      ((LAY.ebenen || []).length ? '<span><em>' + LAY.ebenen.length + '</em> Ebene' + (LAY.ebenen.length > 1 ? 'n' : '') + '</span>' : '')
    : '';
}

function renderSeedInfo() {
  const ns = startsOf(LAY).length,
    nebWant = Math.min(INV.ebene || 0, num0('neb', 3, 0, 4));
  let t = '';
  if ((LAY.ebenen || []).length < nebWant && LAY.cells.size) t += 'Eingebaut ' + (LAY.ebenen || []).length + ' von ' + nebWant + ' Ebenen – für mehr reichten Platz oder Höhensteine nicht. ';
  if (LAY.cells.size && LAY.want) t += 'Gebaut: ' + LAY.cells.size + ' Elemente (gewünscht ' + LAY.want + '). ';
  if (LAY.lim) t += 'Mehr als ' + LAY.target + ' gehen nicht – ' + (LAY.lim.startsWith('Bahn') ? 'so viele Bahnelemente hat dein Bestand insgesamt' : 'so viele Felder hat das Brett') + '. ';
  if (LAY.cells.size && LAY.target && LAY.cells.size < LAY.target * 0.8) {
    const u = usage(LAY, INV),
      st = (u.gross || 0) * 2 + (u.klein || 0),
      have = (INV.gross || 0) * 2 + (INV.klein || 0);
    t += st >= have * 0.8 ? 'Weiter kam der Generator nicht, weil die Höhensteine fast aufgebraucht sind (' + (u.gross || 0) + ' von ' + (INV.gross || 0) + ' großen, ' + (u.klein || 0) + ' von ' + (INV.klein || 0) + ' kleinen). ' : 'Eine längere Bahn hat der Generator nicht gefunden – „Neue Bahn“ nochmal versuchen. ';
  }
  if (LAY.shrunk && LAY.cells.size) t += 'Mit dem Bestand ging nur eine kürzere Bahn. ';
  if (LAY.H && LAY.H < num('lvl', 8, 1, 10) * 2) t += 'Starthöhe auf ' + fmt(LAY.H) + ' Ebenen gesenkt, sonst reichen die Höhensteine nicht. ';
  t += 'Bahn Nr. ' + SEED + ' · ' + ns + ' Start' + (ns > 1 ? 's' : '') + ', ' + LAY.cells.size + ' Elemente, ' + LAY.rails.length + ' Schienen' + (GEN_MS ? ', gerechnet in ' + (GEN_MS / 1000).toFixed(1).replace('.', ',') + ' s' : '') + '. Farbige Linien = Öffnungen, K/M/L = Schienenlänge, Zahl = Höhe in Ebenen, T/D unten im Feld = Turm / Turm mit Durchgang darunter, Pfeile = Laufrichtung je Kugel (Farbe wie die Kugel).';
  $('seedinfo').textContent = t;
}

function renderWarn() {
  const want = num('ns', 1, 1, 4),
    have = (INV.start || 0) + (INV.start3 || 0),
    ns = startsOf(LAY).length,
    w0 = $('startwarn');
  let h = '';
  if (want > have) h = '<div class="edit" style="border-color:var(--red)"><b>Dein Bestand hat nur ' + have + ' Start' + (have === 1 ? '' : 's') + '.</b> Deshalb baut der Generator nicht mehr. Gezählt werden „Start“ und „Start 3-fach“ zusammen. Hast du mehr, erhöhe den Bestand.<div class="ctl"><button class="pri" id="upstart">Bestand auf ' + want + ' Starts setzen</button></div></div>';
  else if (want > ns && ns > 0) h = '<p class="hint" style="color:var(--red)">' + want + ' Starts gewünscht, aber nur ' + ns + ' passten aufs Brett oder in den restlichen Bestand. „Neue Bahn“ versucht es erneut.</p>';
  if (w0.innerHTML !== h) w0.innerHTML = h;
}

function renderAll() {
  renderStats();
  renderBoard();
  renderSide();
  renderEdit();
  renderBuild();
  renderWarn();
  renderSeedInfo();
}

/* ---------- Generator im Worker ---------- */

const STAGE: Record<string, string> = { suche: 'Suche Bahn', kuerzer: 'Versuche kürzere Bahn', notbahn: 'Versuche kleine Bahn', diagnose: 'Prüfe, welche Teile fehlen' };

function setBusy(on: boolean) {
  $('busy').hidden = !on;
  document.querySelector('.board')?.classList.toggle('stale', on);
}

async function newTrack(seed: number) {
  SEED = seed;
  SEL = null;
  CANCELLED = false;
  setBusy(true);
  $('busytxt').textContent = 'Suche läuft …';
  $<HTMLProgressElement>('busybar').removeAttribute('value');
  const settings = settingsFromInputs();
  try {
    const res = await gen.run({ ...INV }, settings, seed, (m) => {
      const p = m.progress;
      $('busytxt').textContent = STAGE[p.stage] + ' · Starthöhe ' + fmt(p.H) + ' · ' + p.tries + ' Versuche · beste Bahn ' + p.bestN + ' von ' + p.target + ' Elementen' + (p.good ? ' (funktioniert)' : '');
      $<HTMLProgressElement>('busybar').value = Math.min(1, m.ms / 2500);
    });
    if (!res) return; // abgebrochen oder ersetzt
    LAY = res.plan.layout;
    loadDone();
    DIAG = res.plan.diag;
    GEN_MS = res.ms;
    setBusy(false);
    recompute();
  } catch (e) {
    setBusy(false);
    $('verdict').className = 'verdict bad';
    $('verdict').textContent = 'Der Generator ist abgestürzt: ' + (e instanceof Error ? e.message : String(e));
  }
}

/* ---------- Animation ---------- */

type Ball = SimResult['balls'][number];
function ballPos(b: Ball, t: number): [{ x: number; y: number }, boolean] {
  const T = b.times;
  if (t <= T[0]) return [b.pts[0], t < T[0]];
  const n = T.length - 1;
  if (t >= T[n]) return [b.pts[n], false];
  let j = 1;
  while (j < n && T[j] < t) j++;
  const a = b.pts[j - 1],
    c = b.pts[j],
    f = (t - T[j - 1]) / Math.max(1e-6, T[j] - T[j - 1]);
  return [{ x: a.x + (c.x - a.x) * f, y: a.y + (c.y - a.y) * f }, false];
}

function play() {
  cancelAnimationFrame(anim);
  const balls = SIM.balls.filter((b) => b.pts.length);
  if (!balls.length) return;
  const g = $('bls');
  g.innerHTML = balls.map((b) => '<g class="bl" id="b' + b.id + '"><circle r="7" fill="' + BCOL[(b.id - 1) % BCOL.length] + '"/><text y="3">' + b.id + '</text></g>').join('');
  const end = Math.max(...balls.map((b) => b.times[b.times.length - 1])) + 0.6;
  const draw = (t: number) => {
    balls.forEach((b) => {
      const el = document.getElementById('b' + b.id);
      if (!el) return;
      const [p, wait] = ballPos(b, t),
        last = b.times[b.times.length - 1];
      el.setAttribute('transform', 'translate(' + f1(p.x) + ' ' + f1(p.y) + ')');
      el.style.opacity = String(wait ? 0.35 : t > last + 0.3 && !b.ok ? 0.25 : 1);
    });
    $('clock').textContent = secs(Math.min(t, end));
  };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    draw(end);
    return;
  }
  let t0: number | null = null;
  const step = (ts: number) => {
    if (t0 === null) t0 = ts;
    const t = (ts - t0) / 1000;
    draw(t);
    if (t < end) anim = requestAnimationFrame(step);
  };
  anim = requestAnimationFrame(step);
}

/* ---------- Speichern im Browser, Bahn als Text ---------- */

interface Saved {
  id: string;
  name: string;
  savedAt: string;
  elemente: number;
  data: string;
}
const store = {
  list(): Saved[] {
    try {
      return JSON.parse(localStorage.getItem(TRACKS_KEY) || '[]');
    } catch {
      return [];
    }
  },
  save(t: Saved) {
    const a = store.list().filter((x) => x.id !== t.id);
    a.push(t);
    localStorage.setItem(TRACKS_KEY, JSON.stringify(a));
  },
  del(id: string) {
    localStorage.setItem(TRACKS_KEY, JSON.stringify(store.list().filter((x) => x.id !== id)));
  },
};
let DELP: string | null = null;

const ser = () => serialize(LAY, settingsFromInputs());
function deser(o: unknown) {
  const { layout, settings } = deserialize(o);
  setBoard(settings.board as string);
  (['len', 'lvl', 'ns', 'neb', 'nb', 'gap'] as const).forEach((k) => {
    if (settings[k] != null) inp(k).value = String(settings[k]);
  });
  gen.cancel();
  setBusy(false);
  LAY = layout;
  loadDone();
  DIAG = [];
  GEN_MS = 0;
  SEL = null;
  recompute();
}

function renderSaved() {
  $('tinfo').textContent = 'Gespeichert wird in diesem Browser.';
  const a = store.list().sort((x, y) => String(y.savedAt).localeCompare(String(x.savedAt)));
  $('tlist').innerHTML = a.length
    ? a.map((t) => '<li><span>' + esc(t.name || 'Ohne Namen') + '<small>' + esc(t.elemente || 0) + ' Elemente · ' + esc(new Date(t.savedAt).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })) + '</small></span><button data-load="' + esc(t.id) + '">Laden</button><button data-del="' + esc(t.id) + '">' + (DELP === t.id ? 'Wirklich löschen?' : 'Löschen') + '</button></li>').join('')
    : '<li><span class="hint">Noch keine Bahn gespeichert.</span></li>';
}

const copyText = (text: string, btn: HTMLElement) => {
  try {
    navigator.clipboard.writeText(text).then(
      () => {
        btn.textContent = 'Kopiert ✓';
      },
      () => {},
    );
  } catch {
    /* Zwischenablage nicht verfügbar */
  }
};

/* ---------- Ereignisse ---------- */

export function start() {
  $('svg').addEventListener('click', (ev) => {
    const t = (ev.target as Element).closest('[data-k]') as HTMLElement | SVGElement | null;
    if (!t) return;
    SEL = (t as SVGElement).dataset.k || null;
    cancelAnimationFrame(anim);
    renderBoard();
    renderEdit();
  });
  $('edit').addEventListener('click', (ev) => {
    const id = (ev.target as HTMLElement).id;
    if (!SEL) return;
    const c = LAY.cells.get(SEL);
    if (id === 'desel') {
      SEL = null;
      renderBoard();
      renderEdit();
      return;
    }
    if (!c) return;
    if (id === 'hup') c.h++;
    else if (id === 'hdn') c.h = Math.max(0, c.h - 1);
    else if (id === 'rot') c.el.rot = m6(c.el.rot + 1);
    else return;
    recompute(true);
  });
  $('edit').addEventListener('change', (ev) => {
    const t = ev.target as HTMLSelectElement;
    if (t.id !== 'etype' || !SEL) return;
    const v = t.value as ElType | '',
      c = LAY.cells.get(SEL);
    if (!v) LAY.cells.delete(SEL);
    else if (c) c.el.type = v;
    else {
      const [q, r] = kq(SEL);
      LAY.cells.set(SEL, { k: SEL, q, r, h: 0, el: { type: v, rot: 0 } });
    }
    recompute(true);
  });
  $('run').addEventListener('click', () => {
    recompute(true);
    play();
  });
  $('gen').addEventListener('click', () => newTrack(Math.floor(Math.random() * 1e6)));
  $('cancel').addEventListener('click', () => {
    gen.cancel();
    CANCELLED = true;
    setBusy(false);
    renderAll();
  });
  ['len', 'lvl', 'ns', 'neb'].forEach((id) => $(id).addEventListener('change', () => newTrack(SEED)));
  $('board').addEventListener('change', () => newTrack(SEED));
  ['nb', 'gap'].forEach((id) => $(id).addEventListener('change', () => recompute(true)));
  let invT = 0;
  $('inv').addEventListener('input', (ev) => {
    const t = ev.target as HTMLInputElement,
      k = t.dataset.i;
    if (!k) return;
    INV[k] = Math.max(0, +t.value || 0);
    saveInv();
    renderInvSum();
    clearTimeout(invT);
    invT = window.setTimeout(() => newTrack(SEED), 700);
  });
  $('startwarn').addEventListener('click', (ev) => {
    if ((ev.target as HTMLElement).id !== 'upstart') return;
    INV.start = Math.max(INV.start || 0, num('ns', 1, 1, 4) - (INV.start3 || 0));
    saveInv();
    renderInv();
    newTrack(SEED);
  });
  $('invcopy').addEventListener('click', () => {
    const t = JSON.stringify({ bestand: INV, elemente: num('len', 100, 3, 300), brett: inp('board').value, starthoehe: num('lvl', 8, 1, 10), starts: num('ns', 1, 1, 4), ebenen: num0('neb', 3, 0, 4), durchgaenge: num('nb', 1, 1, 6) }),
      ta = $<HTMLTextAreaElement>('invtxt');
    ta.value = t;
    ta.select();
    copyText(t, $('invcopy'));
  });
  $('preset').addEventListener('click', () => {
    INV = { ...PRESET };
    saveInv();
    renderInv();
    newTrack(SEED);
  });
  $('presetcustom').addEventListener('click', () => {
    INV = { ...CUSTOM_INV };
    saveInv();
    renderInv();
    $('invinfo').textContent = 'Bestand „Custom“ übernommen.';
    newTrack(SEED);
  });
  $('invload').addEventListener('click', () => {
    try {
      const { inv, settings } = parseInventoryText($<HTMLTextAreaElement>('invtxt').value);
      INV = inv;
      if (settings.board) setBoard(settings.board);
      (['len', 'lvl', 'ns', 'neb', 'nb'] as const).forEach((k) => {
        if (settings[k] != null && Number.isFinite(settings[k])) inp(k).value = String(settings[k]);
      });
      saveInv();
      renderInv();
      $('invinfo').textContent = 'Bestand übernommen.';
      newTrack(SEED);
    } catch (e) {
      $('invinfo').textContent = 'Das ist kein gültiger Bestand: ' + (e instanceof Error ? e.message : String(e)) + '.';
    }
  });
  const go = (d: number) => {
    SI = Math.max(0, Math.min(STEPS.length - 1, SI + d));
    renderBuild();
  };
  const goTo = (i: number) => {
    SI = Math.max(0, Math.min(STEPS.length - 1, i));
    renderBuild();
  };
  $('prev').addEventListener('click', () => go(-1));
  $('next').addEventListener('click', () => go(1));
  $('first').addEventListener('click', () => goTo(0));
  $('last').addEventListener('click', () => goTo(STEPS.length - 1));
  // Haken setzen: Teil in einer Ansicht antippen oder Knopf unter der Beschreibung
  const toggle = (id: string) => {
    if (DONE.has(id)) DONE.delete(id);
    else DONE.add(id);
    saveDone();
    renderBuild();
  };
  const onPart = (ev: Event) => {
    const t = (ev.target as Element).closest('[data-id],[data-all]') as HTMLElement | SVGElement | null;
    if (!t || !STEPS.length) return;
    if (t.getAttribute('data-all')) {
      const ps = stepParts(LAY, STEPS[SI], INV),
        on = !ps.every((p) => DONE.has(p.id));
      ps.forEach((p) => (on ? DONE.add(p.id) : DONE.delete(p.id)));
      saveDone();
      renderBuild();
    } else toggle(t.getAttribute('data-id')!);
  };
  $('parts').addEventListener('click', onPart);
  $('iso').addEventListener('click', onPart);
  $('top2').addEventListener('click', onPart);
  $('rl').addEventListener('click', () => {
    ROT = (ROT + 330) % 360;
    renderBuild();
  });
  $('rr').addEventListener('click', () => {
    ROT = (ROT + 30) % 360;
    renderBuild();
  });
  {
    let sx: number | null = null;
    const iso = $('iso');
    iso.addEventListener('pointerdown', (ev) => {
      sx = ev.clientX;
    });
    iso.addEventListener('pointerup', (ev) => {
      if (sx === null) return;
      const dx = ev.clientX - sx;
      sx = null;
      if (Math.abs(dx) > 30) {
        ROT = (ROT + (dx > 0 ? 30 : 330) * Math.ceil(Math.abs(dx) / 90)) % 360;
        renderBuild();
      }
    });
  }
  // Legende: Typen antippen, um nur diese in der Bauanleitung hervorzuheben (mehrere möglich)
  const LEGT: [string, string][] = [['start', 'Start'], ['kurve', 'Kurve'], ['kreuzung', 'Kreuzung'], ['weiche', 'Weiche'], ['kanone', 'Magnetkanone'], ['trichter', 'Trichter/Fänger'], ['ziel', 'Ziel']],
    FLT = new Set<string>();
  $('leg').innerHTML =
    LEGT.map(([k, n]) => '<button class="lf" data-f="' + k + '" aria-pressed="false"><i style="background:' + COL[k] + '"></i>' + n + '</button>').join('') +
    '<span class="lt"><b>T</b> Turm · <b>D</b> Turm mit Durchgang · <b>G</b> großer · <b>K</b> kleiner Höhenstein</span><span class="lt">Schienen: <b>K</b> kurz · <b>M</b> mittel · <b>L</b> lang</span>';
  $('leg').addEventListener('click', (ev) => {
    const b = (ev.target as Element).closest('[data-f]') as HTMLElement | null;
    if (!b) return;
    const f = b.dataset.f!;
    if (FLT.has(f)) FLT.delete(f);
    else FLT.add(f);
    b.setAttribute('aria-pressed', String(FLT.has(f)));
    const v = document.querySelector('#bv .views')!;
    v.className = 'views' + (FLT.size ? ' flt' : '') + [...FLT].map((x) => ' f-' + x).join('');
  });
  {
    const btn = $('theme'),
      apply = (t: 'light' | 'dark') => {
        document.documentElement.dataset.theme = t;
        btn.textContent = t === 'dark' ? 'Hell' : 'Dunkel';
        btn.setAttribute('aria-label', t === 'dark' ? 'Helles Design einschalten' : 'Dunkles Design einschalten');
        document.querySelector('meta[name=theme-color]')?.setAttribute('content', t === 'dark' ? '#0e0e0e' : '#ffffff');
      };
    apply(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
    btn.addEventListener('click', () => {
      const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      try {
        localStorage.setItem('graviplan-theme', t);
      } catch {
        /* nur für diese Sitzung */
      }
      apply(t);
    });
  }
  {
    const bv = $('bv'),
      btn = $('bvmax'),
      setMax = (on: boolean) => {
        bv.classList.toggle('max', on);
        document.body.classList.toggle('bvmax', on);
        btn.setAttribute('aria-pressed', String(on));
        btn.setAttribute('aria-label', on ? 'Bauanleitung verkleinern' : 'Bauanleitung maximieren');
        btn.textContent = on ? '✕' : '⛶';
        if (on) bv.focus();
      };
    btn.addEventListener('click', () => setMax(!bv.classList.contains('max')));
    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape' && bv.classList.contains('max')) setMax(false);
    });
  }
  $('stepsel').addEventListener('change', (ev) => {
    SI = +(ev.target as HTMLSelectElement).value;
    renderBuild();
  });
  $('bv').addEventListener('keydown', (ev) => {
    if (ev.key === 'ArrowRight') {
      go(1);
      ev.preventDefault();
    }
    if (ev.key === 'ArrowLeft') {
      go(-1);
      ev.preventDefault();
    }
    if (ev.key === 'Home' || ev.key === 'End') {
      goTo(ev.key === 'Home' ? 0 : STEPS.length - 1);
      ev.preventDefault();
    }
  });
  $('tsave').addEventListener('click', () => {
    if (!LAY.cells.size) return;
    const name = inp('tname').value.trim() || 'Bahn ' + new Date().toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' });
    const t: Saved = { id: 't' + Date.now().toString(36) + Math.floor(Math.random() * 1e4), name, savedAt: new Date().toISOString(), elemente: LAY.cells.size, data: JSON.stringify(ser()) };
    try {
      store.save(t);
      inp('tname').value = '';
      $('tsave').textContent = 'Gespeichert ✓';
      setTimeout(() => {
        $('tsave').textContent = 'Speichern';
      }, 1500);
    } catch {
      $('tinfo').textContent = 'Speichern fehlgeschlagen – Speicher voll? Bitte alte Bahnen löschen.';
      return;
    }
    renderSaved();
  });
  $('tlist').addEventListener('click', (ev) => {
    const el = ev.target as HTMLElement,
      l = el.dataset.load,
      d = el.dataset.del;
    if (l) {
      const t = store.list().find((x) => x.id === l);
      try {
        deser(JSON.parse(t!.data));
        inp('tname').value = t!.name || '';
      } catch {
        $('tinfo').textContent = 'Diese Bahn ließ sich nicht laden.';
        return;
      }
      DELP = null;
      renderSaved();
    }
    if (d) {
      if (DELP !== d) {
        DELP = d;
        renderSaved();
        return;
      }
      DELP = null;
      store.del(d);
      renderSaved();
    }
  });
  $('tcopy').addEventListener('click', () => {
    const t = JSON.stringify(ser()),
      ta = $<HTMLTextAreaElement>('ttxt');
    ta.value = t;
    ta.select();
    copyText(t, $('tcopy'));
  });
  $('tload').addEventListener('click', () => {
    try {
      deser(JSON.parse($<HTMLTextAreaElement>('ttxt').value));
      $('tinfo').textContent = 'Bahn aus Text geladen.';
    } catch {
      $('tinfo').textContent = 'Der Text ist keine gültige Bahn.';
    }
  });
  renderSaved();
  renderInv();
  renderAll();
  newTrack(SEED);
}

/** Für Fehlersuche in der Konsole, wie gtxDebug im Prototyp. */
(window as unknown as { gtxDebug: () => unknown }).gtxDebug = () => ({ cells: [...LAY.cells.values()], rails: LAY.rails, visits: SIM.balls.map((b) => b.order), seed: SEED });
