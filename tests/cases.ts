/**
 * Testfälle aus der Übergabe (Brett 15×11, Starthöhe 6, 1 Durchgang).
 * Quelle ist tests/fixtures/cases.json, damit auch tools/prototype-fixtures.mjs sie lesen kann.
 */
import data from './fixtures/cases.json';
import type { Inventory, Settings } from '../src/core/types';

export interface Case {
  id: string;
  name: string;
  inv: Inventory;
  settings: Partial<Settings>;
}

export const CASES: Case[] = data.CASES;
export const SEEDS: number[] = data.SEEDS;

/**
 * Zähluhr statt performance.now(): jeder Aufruf rückt um TICK ms (1/64) vor.
 * 1/64 ist binär exakt, die Differenzen hängen also nicht vom Startwert ab.
 */
export const TICK: number = data.TICK;
export const tickClock = (step = TICK) => {
  let t = 0;
  return () => (t += step);
};
