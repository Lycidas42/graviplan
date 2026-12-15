/**
 * Startet Generatorläufe im Web Worker. Ein neuer Lauf oder `cancel()` beendet den laufenden
 * Worker sofort (terminate) und legt einen frischen an.
 */
import type { Inventory, Plan, Settings } from '../core';
import type { GenResponse } from '../worker/protocol';

type Progress = Extract<GenResponse, { type: 'progress' }>;

export class GenClient {
  private worker: Worker | null = null;
  private seq = 0;
  private pending: ((v: { plan: Plan; ms: number } | null) => void) | null = null;

  private spawn() {
    const w = new Worker(new URL('../worker/gen.worker.ts', import.meta.url), { type: 'module' });
    this.worker = w;
    return w;
  }

  get busy() {
    return this.pending !== null;
  }

  /** Bricht den laufenden Lauf ab; sein Promise liefert null. */
  cancel() {
    if (!this.pending) return;
    this.worker?.terminate();
    this.worker = null;
    const p = this.pending;
    this.pending = null;
    p(null);
  }

  run(inv: Inventory, settings: Partial<Settings>, seed: number, onProgress?: (p: Progress) => void): Promise<{ plan: Plan; ms: number } | null> {
    this.cancel();
    const w = this.worker || this.spawn();
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      this.pending = resolve;
      w.onmessage = (ev: MessageEvent<GenResponse>) => {
        const m = ev.data;
        if (m.id !== id) return;
        if (m.type === 'progress') onProgress?.(m);
        else if (m.type === 'done') {
          this.pending = null;
          resolve({ plan: m.plan, ms: m.ms });
        } else {
          this.pending = null;
          reject(new Error(m.message));
        }
      };
      w.onerror = (e) => {
        this.pending = null;
        this.worker = null;
        reject(new Error(e.message || 'Fehler im Generator'));
      };
      w.postMessage({ id, inv, settings, seed });
    });
  }
}
