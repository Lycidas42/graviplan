/** Elementtypen wie im Prototyp. */
export type ElType = 'start' | 'start3' | 'kurve' | 'weiche' | 'kreuzung' | 'kanone' | 'trichter' | 'ziel';

/** Teile im Bestand (Elemente, Schienen, Höhensteine, Ebenen). */
export type PartKey = ElType | 'faenger' | 'ebene' | 'kurz' | 'mittel' | 'lang' | 'gross' | 'klein' | 'turm' | 'durch';

/** Stückzahl je Teil. Unbekannte Schlüssel (z. B. das veraltete `basis`) werden ignoriert. */
export type Inventory = Partial<Record<PartKey, number>> & Record<string, number | undefined>;

/** Schienenlänge: 1 kurz, 2 mittel, 3 lang. */
export type RailLen = 1 | 2 | 3;

export interface El {
  type: ElType;
  /** Drehung 0–5. */
  rot: number;
}

export interface Cell {
  /** Schlüssel "q,r". */
  k: string;
  q: number;
  r: number;
  /** Absolute Höhe in halben Ebenen. */
  h: number;
  el: El;
  /**
   * Steht auf einem Turm mit Durchgang; Achse 0–2 (Seiten a und a+3), durch die eine Schiene führt.
   */
  tun?: number;
}

export interface Rail {
  a: string;
  sa: number;
  b: string;
  sb: number;
  g: number;
}

export interface Ebene {
  q: number;
  r: number;
  k: string;
  h: number;
}

/** Eine Bahn (im Prototyp `LAY`). */
export interface Layout {
  cells: Map<string, Cell>;
  rails: Rail[];
  ebenen: Ebene[];
  n: number;
  ns: number;
  /** Starthöhe, mit der der Generator die Bahn gefunden hat. */
  H?: number;
  good?: boolean;
  want?: number;
  target?: number;
  lim?: string;
  shrunk?: boolean;
}

/** Einstellungen wie im Prototyp (Bahn-JSON `settings`). */
export interface Settings {
  /** Gewünschte Anzahl Elemente, 3–300. */
  len: number;
  /** Brett "9x7", "12x9", "15x11" oder "15x12" (2 × 3 Bodenplatten). */
  board: string;
  /** Starthöhe in Ebenen, 1–10. */
  lvl: number;
  /** Anzahl Starts, 1–4. */
  ns: number;
  /** Anzahl Ebenen, 0–4. */
  neb: number;
  /** Durchgänge je Start, 1–6. */
  nb: number;
  /** Abstand zwischen Kugeln in s, 0,2–5. */
  gap: number;
}

export interface Issue {
  lvl: 'err' | 'warn';
  msg: string;
  keys?: string[];
  rails?: number[];
}
