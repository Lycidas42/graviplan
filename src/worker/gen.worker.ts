/// <reference lib="webworker" />
/** Generator im Web Worker: rechnet ohne die Oberfläche zu blockieren und meldet Zwischenstände. */
import { planTrack } from '../core';
import type { GenRequest, GenResponse } from './protocol';

const post = (m: GenResponse) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(m);

self.onmessage = (ev: MessageEvent<GenRequest>) => {
  const { id, inv, settings, seed } = ev.data;
  const t0 = performance.now();
  let last = 0;
  try {
    const plan = planTrack(inv, settings, seed, {
      onProgress: (p) => {
        const ms = performance.now() - t0;
        if (ms - last < 80) return;
        last = ms;
        post({ id, type: 'progress', progress: p, ms });
      },
    });
    post({ id, type: 'done', plan, ms: performance.now() - t0 });
  } catch (e) {
    post({ id, type: 'error', message: e instanceof Error ? e.message : String(e) });
  }
};
