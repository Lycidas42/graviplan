import type { GenProgress, Inventory, Plan, Settings } from '../core';

export interface GenRequest {
  id: number;
  inv: Inventory;
  settings: Partial<Settings>;
  seed: number;
}

export type Stage = 'suche' | 'kuerzer' | 'notbahn' | 'diagnose';

export type GenResponse =
  | { id: number; type: 'progress'; progress: GenProgress & { stage: Stage }; ms: number }
  | { id: number; type: 'done'; plan: Plan; ms: number }
  | { id: number; type: 'error'; message: string };
