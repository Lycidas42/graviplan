/** Hex-Raster: axiale Koordinaten (q, r), Seiten 0–5 = O, NO, NW, W, SW, SO. */

export const DIRS: readonly (readonly [number, number])[] = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
export const DN = ['O', 'NO', 'NW', 'W', 'SW', 'SO'] as const;
export const ANG = [0, -60, -120, 180, 120, 60] as const;

/** Zeichengeometrie des Prototyps. Die Simulation nutzt sie für die Laufzeiten (Pixel / V). */
export const S = 28;
export const W3 = Math.sqrt(3);
export const PADX = (S * W3) / 2 + 6;
export const PADY = S + 6;

export const BOARDS = ['9x7', '12x9', '15x11', '15x12'] as const;

export interface Board {
  cols: number;
  rows: number;
}

export const parseBoard = (v: string): Board => {
  const [c, r] = v.split('x').map(Number);
  return { cols: c, rows: r };
};
export const boardSize = (b: Board) => ({
  w: S * W3 * (b.cols + 0.5) + 12,
  h: S * 1.5 * (b.rows - 1) + 2 * S + 12,
});

export const m6 = (v: number) => ((v % 6) + 6) % 6;
export const key = (q: number, r: number) => q + ',' + r;
export const kq = (k: string) => k.split(',').map(Number) as [number, number];
export const off2ax = (c: number, r: number): [number, number] => [c - (r - (r & 1)) / 2, r];
export const ax2off = (q: number, r: number): [number, number] => [q + (r - (r & 1)) / 2, r];
export const inB = (b: Board, q: number, r: number) => {
  const [c, w] = ax2off(q, r);
  return c >= 0 && c < b.cols && w >= 0 && w < b.rows;
};
/** Feldname wie „D6“. */
export const lab = (q: number, r: number) => {
  const [c, w] = ax2off(q, r);
  return String.fromCharCode(65 + c) + (w + 1);
};
export const labc = (c: { q: number; r: number }) => lab(c.q, c.r);
export const hexD = (q1: number, r1: number, q2: number, r2: number) => {
  const dq = q1 - q2,
    dr = r1 - r2;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
};

export const px = (q: number, r: number): [number, number] => [S * W3 * (q + r / 2) + PADX, S * 1.5 * r + PADY];
export const edge = (c: { q: number; r: number; h: number }, s: number, f = 1) => {
  const [x, y] = px(c.q, c.r),
    a = (ANG[s] * Math.PI) / 180,
    d = ((S * W3) / 2) * f;
  return { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, h: c.h };
};
export const corners = (x: number, y: number) => {
  const a: [number, number][] = [];
  for (let i = 0; i < 6; i++) {
    const t = ((60 * i - 30) * Math.PI) / 180;
    a.push([x + Math.cos(t) * S, y + Math.sin(t) * S]);
  }
  return a;
};

/** Höhe in Ebenen als Text, z. B. 3 → „1½“. */
export const fmt = (h: number) => {
  const f = Math.floor(h / 2),
    hf = h % 2;
  return f === 0 && hf ? '½' : f + (hf ? '½' : '');
};
export const secs = (t: number) => t.toFixed(1).replace('.', ',') + ' s';
