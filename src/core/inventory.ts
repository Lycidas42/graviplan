/** Bestand: Voreinstellungen und Import aus Text. */
import { BOARDS } from './board';
import { LABEL, PRESET } from './rules';
import type { Inventory, PartKey, Settings } from './types';

/** Bestand „Custom“: Nicos Bestand aus der Übergabe (Abschnitt „Datenformate“). */
export const CUSTOM_INV: Record<PartKey, number> = { start: 0, start3: 1, kurve: 65, weiche: 1, kreuzung: 11, kanone: 3, trichter: 1, faenger: 1, ziel: 1, ebene: 2, kurz: 41, mittel: 30, lang: 14, gross: 95, klein: 32, turm: 16, durch: 8 };

export const PRESETS: Record<string, { name: string; inv: Record<PartKey, number> }> = {
  starter: { name: 'Starter-Set', inv: PRESET },
  custom: { name: 'Custom', inv: CUSTOM_INV },
};

/**
 * Liest einen Bestand aus Text. Versteht den reinen Bestand ({"kurve":65,…}) und den Export
 * „Bestand als Text kopieren“ ({"bestand":{…},"elemente":100,…}); dann kommen die Einstellungen mit.
 * Unbekannte Teile (z. B. das veraltete `basis`) werden ignoriert. Fehlende Teile zählen 0.
 */
export function parseInventoryText(text: string): { inv: Inventory; settings: Partial<Settings> } {
  let o: unknown;
  try {
    o = JSON.parse(text);
  } catch {
    throw new Error('kein gültiger Text (JSON erwartet)');
  }
  if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Error('kein Bestand');
  const src = (o as Record<string, unknown>).bestand && typeof (o as Record<string, unknown>).bestand === 'object' ? ((o as Record<string, unknown>).bestand as Record<string, unknown>) : (o as Record<string, unknown>);
  const keys = Object.keys(LABEL) as PartKey[];
  if (!keys.some((k) => k in src)) throw new Error('kein Bestand');
  const inv: Inventory = {};
  for (const k of keys) {
    const v = Math.floor(+(src[k] as number));
    inv[k] = Number.isFinite(v) && v > 0 ? Math.min(v, 999) : 0;
  }
  const x = o as Record<string, unknown>,
    settings: Partial<Settings> = {};
  if (x.bestand) {
    if (x.elemente != null) settings.len = +(x.elemente as number);
    if ((BOARDS as readonly string[]).includes(x.brett as string)) settings.board = x.brett as string;
    if (x.starthoehe != null) settings.lvl = +(x.starthoehe as number);
    if (x.starts != null) settings.ns = +(x.starts as number);
    if (x.ebenen != null) settings.neb = +(x.ebenen as number);
    if (x.durchgaenge != null) settings.nb = +(x.durchgaenge as number);
  }
  return { inv, settings };
}
