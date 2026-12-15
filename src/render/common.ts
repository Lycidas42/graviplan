/** Gemeinsame Zeichenhilfen der SVG-Ansichten. */
export const COL: Record<string, string> = { start: '#2e9e4f', start3: '#2e9e4f', kurve: '#f2a900', kreuzung: '#1f7fd6', weiche: '#8e44ad', kanone: '#d6452b', trichter: '#13a3b5', ziel: '#3a3a3a', saeule: '#9a9a9a' };
export const BCOL = ['#e4002b', '#1f5fd6', '#0a8a4a', '#d68a00', '#8e44ad', '#00a3a3', '#e05fa8', '#6b4f2a', '#5b6b00', '#222'];
export const f1 = (n: number) => n.toFixed(1);
export const ptsStr = (a: [number, number][]) => a.map((p) => f1(p[0]) + ',' + f1(p[1])).join(' ');
export const shadeL = (h: number) => Math.max(38, 94 - h * 3.6);
export const shade = (h: number) => 'hsl(0 0% ' + shadeL(h) + '%)';
export const esc = (s: unknown) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
