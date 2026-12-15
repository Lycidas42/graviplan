import { evaluate, parseBoard, planTrack, verdict, type Plan } from '../src/core';
import { CASES, tickClock } from './cases';

const cache = new Map<string, ReturnType<typeof run>>();
const run = (id: string, seed: number, tick?: number) => {
  const c = CASES.find((x) => x.id === id)!;
  const plan: Plan = planTrack(c.inv, c.settings, seed, { now: tickClock(tick) });
  const ev = evaluate(plan.layout, c.inv, parseBoard(plan.settings.board), plan.settings.nb, plan.settings.gap);
  return { c, plan, ev, verdict: verdict(plan.layout, ev, plan.diag) };
};
/** Plan je Testfall und Seed, einmal berechnet und von mehreren Testdateien genutzt. */
export const planFor = (id: string, seed: number, tick?: number) => {
  const k = id + '|' + seed + '|' + (tick ?? '');
  if (!cache.has(k)) cache.set(k, run(id, seed, tick));
  return cache.get(k)!;
};
