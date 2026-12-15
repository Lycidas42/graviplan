/** Testseite: erzeugt eine Bahn mit dem Kern und zeigt sie als SVG. */
import './style.css';
import { registerSW } from 'virtual:pwa-register';
import { DN, PRESET, evaluate, parseBoard, planTrack, secs, serialize, startsOf, verdict, type Inventory, type Settings } from './core';
import { boardSVG } from './render/board-svg';

const NICO: Inventory = { start: 0, start3: 1, kurve: 65, weiche: 1, kreuzung: 11, kanone: 3, trichter: 1, faenger: 1, ziel: 1, ebene: 2, kurz: 41, mittel: 30, lang: 14, gross: 95, klein: 32 };
const INVS: Record<string, Inventory> = { starter: { ...PRESET }, nico: { ...PRESET, ...NICO } };
const BCOL = ['#e4002b', '#1f5fd6', '#0a8a4a', '#d68a00', '#8e44ad', '#00a3a3', '#e05fa8', '#6b4f2a', '#5b6b00', '#222'];

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const val = (id: string) => ($<HTMLInputElement>(id)).value;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

function run() {
  const seed = Math.max(0, Math.floor(+val('seed') || 0));
  const inv = INVS[val('inv')] || INVS.starter;
  const settings: Partial<Settings> = { len: +val('len'), board: val('board'), lvl: +val('lvl'), ns: +val('ns'), neb: +val('neb'), nb: +val('nb'), gap: 1 };
  const t0 = performance.now();
  const plan = planTrack(inv, settings, seed);
  const ms = performance.now() - t0;
  const s = plan.settings,
    L = plan.layout,
    board = parseBoard(s.board);
  const ev = evaluate(L, inv, board, s.nb, s.gap);
  const v = verdict(L, ev, plan.diag);
  $('verdict').className = 'verdict ' + (v.ok ? 'ok' : 'bad');
  $('verdict').textContent = v.text;
  const svg = boardSVG(L, ev.issues, ev.sim, board);
  const el = $('svg');
  el.setAttribute('viewBox', svg.viewBox);
  el.innerHTML = svg.body;
  const multi = startsOf(L).length > 1;
  $('balls').innerHTML = ev.sim.balls.length
    ? ev.sim.balls.map((b) => '<li class="' + (b.ok ? 'ok' : 'no') + '"><b style="color:' + BCOL[(b.id - 1) % BCOL.length] + '">Kugel ' + b.id + '</b> <span class="hint">' + (multi ? 'Start ' + (b.si + 1) + ', ' : '') + 'ab ' + secs(b.t0) + (b.dir != null ? ', Richtung ' + DN[b.dir] : '') + '</span><br>' + esc(b.msg || '') + (b.ok ? ' nach ' + secs(b.times[b.times.length - 1]) : '') + '</li>').join('')
    : '<li class="no">Keine Simulation möglich – mindestens ein Start nötig.</li>';
  $('iss').innerHTML = ev.issues.length ? ev.issues.map((i) => '<li class="' + (i.lvl === 'warn' ? 'warn' : '') + '">' + esc(i.msg) + '</li>').join('') : '<li class="okk">Keine Fehler: Anschlüsse, Gefälle, Abstände, Zeitablauf und Teilebestand passen.</li>';
  $('info').textContent = 'Bahn Nr. ' + seed + ' · ' + L.cells.size + ' Elemente, ' + L.rails.length + ' Schienen, ' + L.ebenen.length + ' Ebene(n) · gerechnet in ' + Math.round(ms) + ' ms. Farbige Linien = Öffnungen, K/M/L = Schienenlänge, Zahl = Höhe in Ebenen.';
  ($<HTMLTextAreaElement>('json')).value = L.cells.size ? JSON.stringify(serialize(L, s)) : '';
}

$('f').addEventListener('submit', (e) => {
  e.preventDefault();
  run();
});
$('rnd').addEventListener('click', () => {
  ($<HTMLInputElement>('seed')).value = String(Math.floor(Math.random() * 1e6));
  run();
});
$('ver').textContent = 'Version ' + __APP_VERSION__;
run();

registerSW({ immediate: true });
