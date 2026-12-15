/** Gemeinsame Zeichenhilfen der SVG-Ansichten. */
export const COL: Record<string, string> = { start: '#2e9e4f', start3: '#2e9e4f', kurve: '#f2a900', kreuzung: '#1f7fd6', weiche: '#8e44ad', kanone: '#d6452b', trichter: '#13a3b5', ziel: '#3a3a3a', saeule: '#9a9a9a' };
export const BCOL = ['#e4002b', '#1f5fd6', '#0a8a4a', '#d68a00', '#8e44ad', '#00a3a3', '#e05fa8', '#6b4f2a', '#5b6b00', '#222'];
export const f1 = (n: number) => n.toFixed(1);
export const ptsStr = (a: [number, number][]) => a.map((p) => f1(p[0]) + ',' + f1(p[1])).join(' ');
export const shadeL = (h: number) => Math.max(38, 94 - h * 3.6);
export const shade = (h: number) => 'hsl(0 0% ' + shadeL(h) + '%)';
export const esc = (s: unknown) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/**
 * Umrisse der GraviTrax-Bodenplatten (nach Nicos Foto): eine Platte ist 5 Felder breit und 6 Reihen hoch,
 * abwechselnd 5 ganze und 4 ganze Felder je Reihe (die 4er-Reihen haben an beiden Enden halbe Felder,
 * die mit der Nachbarplatte ein ganzes ergeben). Alle Platten liegen gleich herum: ab der linken oberen Ecke,
 * oben eine 5er-Reihe. Geht das Brett nicht in ganzen Platten auf (15×11), wird unten und rechts beschnitten.
 * Liefert Rechtecke [x0, y0, x1, y1] in Pixeln.
 */
export function plateRects(board: { cols: number; rows: number }, px: (q: number, r: number) => [number, number], S: number, off2ax: (c: number, r: number) => [number, number]) {
  const w = S * Math.sqrt(3),
    xl = px(...off2ax(0, 0))[0] - w / 2,
    xr = xl + board.cols * w,
    yt = px(...off2ax(0, 0))[1] - 0.75 * S,
    yb = px(...off2ax(0, board.rows - 1))[1] + 0.75 * S,
    R: [number, number, number, number][] = [];
  for (let y0 = yt; y0 < yb - 1; y0 += 9 * S)
    for (let x0 = xl; x0 < xr - 1; x0 += 5 * w) R.push([x0, y0, Math.min(xr, x0 + 5 * w), Math.min(yb, y0 + 9 * S)]);
  return R;
}
