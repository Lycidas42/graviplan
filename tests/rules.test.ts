/** Einzeltests für die Regeln aus der Übergabe. */
import { describe, expect, it } from 'vitest';
import { DIRS, lab, check, evaluate, momAfter, parseBoard, simulate } from '../src/core';
import { PLENTY, build } from './helpers';

const B = parseBoard('15x11');

describe('Schienen und Höhen', () => {
  it('Schiene bergauf ohne Kanone schlägt fehl', () => {
    const L = build().el(0, 2, 4, 'start', 0).rail([0, 2], 0, 2).el(3, 2, 6, 'ziel').layout();
    const { balls } = simulate(L, 1, 1);
    expect(balls[0].ok).toBe(false);
    expect(balls[0].msg).toBe('Schiene ' + lab(0, 2) + ' → ' + lab(3, 2) + ' steigt an, Kugel rollt zurück');
  });

  it('flache Schiene direkt nach dem Start: Kugel bleibt nicht liegen, solange Schwung reicht', () => {
    const L = build().el(0, 2, 4, 'start', 0).rail([0, 2], 0, 2).el(3, 2, 4, 'ziel').layout();
    expect(simulate(L, 1, 1).balls[0].ok).toBe(true);
  });

  it('Gefälle über dem Höchstwert (mittel: 4 hE) lässt die Kugel herausspringen', () => {
    const ok = build().el(0, 2, 8, 'start', 0).rail([0, 2], 0, 2).el(3, 2, 4, 'ziel').layout();
    const steep = build().el(0, 2, 9, 'start', 0).rail([0, 2], 0, 2).el(3, 2, 4, 'ziel').layout();
    expect(simulate(ok, 1, 1).balls[0].ok).toBe(true);
    expect(simulate(steep, 1, 1).balls[0].msg).toContain('ist zu steil (2½ Ebenen)');
  });

  it('Kanone schafft 3 Ebenen Steigung, mehr nicht', () => {
    const up = (dh: number) => build().el(0, 2, 2, 'start', 0).el(1, 2, 2, 'kanone', 0).rail([1, 2], 0, 3).el(5, 2, 2 + dh, 'ziel').layout();
    expect(simulate(up(6), 1, 1).balls[0].ok).toBe(true);
    const b = simulate(up(7), 1, 1).balls[0];
    expect(b.ok).toBe(false);
    expect(b.msg).toContain('mehr als 3 Ebenen schafft auch die Magnetkanone nicht');
  });

  it('direkt benachbarte Elemente verbinden sich nur auf gleicher Höhe', () => {
    const L = build().el(0, 2, 4, 'start', 0).el(1, 2, 3, 'ziel').layout();
    expect(simulate(L, 1, 1).balls[0].msg).toBe(lab(0, 2) + ' und ' + lab(1, 2) + ' liegen nicht auf gleicher Höhe');
  });
});

describe('Schwung', () => {
  /** Kanone, dann n Paare aus flacher mittlerer Schiene + Kurve im Zickzack, dann Ziel. */
  const zigzag = (pairs: number) => {
    const t = build().el(0, 0, 6, 'start', 0).el(1, 0, 6, 'kanone', 0);
    let pos: [number, number] = [1, 0],
      dir = 0;
    for (let i = 0; i < pairs; i++) {
      t.rail(pos, dir, 2);
      pos = [pos[0] + DIRS[dir][0] * 3, pos[1] + DIRS[dir][1] * 3];
      // Eingang dir+3; Ausgang abwechselnd SO (5) und O (0)
      const out = dir === 0 ? 5 : 0;
      t.el(pos[0], pos[1], 6, 'kurve', dir === 0 ? 3 : 0);
      dir = out;
    }
    t.rail(pos, dir, 2);
    t.el(pos[0] + DIRS[dir][0] * 3, pos[1] + DIRS[dir][1] * 3, 6, 'ziel');
    return t.layout();
  };

  it('Rechnung: nach der Kanone reicht der Schwung für 3 Paare mittlere Schiene + Kurve, nicht für 4', () => {
    let m = 1;
    const ms: number[] = [];
    for (let i = 0; i < 4; i++) ms.push((m = momAfter(m, 2, 0, 'kurve')));
    expect(ms[2]).toBeGreaterThanOrEqual(0);
    expect(ms[3]).toBeLessThan(0);
  });

  it('Simulation: 3 Paare kommen ins Ziel, beim 4. bleibt die Kugel in der Kurve liegen', () => {
    const three = evaluate(zigzag(3), PLENTY, B, 1, 1);
    expect(three.issues).toEqual([]);
    expect(three.works).toBe(true);
    const four = simulate(zigzag(4), 1, 1).balls[0];
    expect(four.ok).toBe(false);
    expect(four.msg).toMatch(/^verliert auf der flachen Strecke den Schwung und bleibt in der Kurve in \w+ liegen$/);
  });

  it('Gefälle bringt Schwung zurück (0,2 je hE), höchstens 1', () => {
    expect(momAfter(0.3, 2, 2, 'kurve')).toBeCloseTo(0.3 - 0.08 + 0.4 - 0.22);
    expect(momAfter(0.9, 1, 5, 'ziel')).toBe(1);
  });
});

describe('Ebene und Trichter', () => {
  it('Trichter ohne Ebene ist ein Fehler', () => {
    const L = build().el(0, 2, 4, 'start', 0).el(1, 2, 4, 'trichter', 0).layout();
    const msgs = check(L, PLENTY, B).map((i) => i.msg);
    expect(msgs).toContain('Trichter in ' + lab(1, 2) + ' braucht eine Ebene, in der er sitzt – darunter muss frei sein');
  });

  it('Trichter in der Ebene: Kugel fällt in den Fänger und rollt auf Höhe 0 weiter', () => {
    // Ebene um (5,4) auf Höhe 4; Trichter in (4,4) direkt in der Ebene, Ausgang SO (rot 5).
    // Die Kugel kommt von W: Seite 3 liegt gerade versetzt zum Ausgang, also nicht an einer Säule.
    const L = build()
      .ebene(5, 4, 4)
      .el(1, 4, 6, 'start', 0)
      .rail([1, 4], 0, 2)
      .el(4, 4, 4, 'trichter', 5)
      .el(4, 5, 0, 'ziel')
      .layout();
    const ev = evaluate(L, PLENTY, B, 1, 1);
    // Das Ziel steht unter der Ebene: das meldet die Prüfung, die Simulation läuft trotzdem durch.
    expect(ev.sim.balls[0].ok).toBe(true);
    expect(ev.issues.map((i) => i.msg)).toEqual(['Ziel in ' + lab(4, 5) + ' liegt unter der Ebene – darunter zu bauen kann der Prototyp noch nicht']);
  });

  it('Schiene über belegtem Feld braucht 3 hE Abstand', () => {
    const base = () => build().el(0, 2, 8, 'start', 0).rail([0, 2], 0, 2).el(3, 2, 6, 'ziel');
    const low = base().el(1, 2, 5, 'kurve', 0).layout();
    const high = base().el(1, 2, 4, 'kurve', 0).layout();
    expect(check(low, PLENTY, B).map((i) => i.msg)).toContain('Schiene ' + lab(0, 2) + ' → ' + lab(3, 2) + ' stößt in ' + lab(1, 2) + ' an das Element');
    expect(check(high, PLENTY, B).some((i) => i.msg.includes('stößt'))).toBe(false);
  });
});

describe('Weiche', () => {
  it('schaltet je Kugel um, in der Reihenfolge der Ankunft', () => {
    // Weiche rot 0: Eingang W, Ausgänge NO (1) und SO (5)
    const L = build().el(4, 5, 4, 'start', 0).el(5, 5, 4, 'weiche', 0).el(6, 4, 4, 'ziel').el(5, 6, 4, 'ziel').layout();
    const { balls } = simulate(L, 3, 1);
    expect(balls.map((b) => b.msg)).toEqual(['landet im Ziel I5', 'landet im Ziel I7', 'landet im Ziel I5']);
  });

  it('Ankunftsreihenfolge zählt, nicht die Kugelnummer', () => {
    // Zwei Starts laufen in einem Trichter zusammen; der Fänger führt in die Weiche.
    // Kugel 1 (Start oben) hat eine lange Schiene, Kugel 2 (Start daneben) ist zuerst an der Weiche.
    const L = build()
      .ebene(7, 5, 4)
      .el(7, 1, 6, 'start', 5)
      .rail([7, 1], 5, 3)
      .el(6, 6, 4, 'start', 1)
      .el(7, 5, 4, 'trichter', 0)
      .el(8, 5, 0, 'weiche', 0)
      .el(9, 4, 0, 'ziel')
      .el(8, 6, 0, 'ziel')
      .layout();
    const { balls } = simulate(L, 1, 1);
    expect(balls.map((b) => b.start)).toEqual(['7,1', '6,6']);
    const atWeiche = (b: (typeof balls)[number]) => b.times[b.order.indexOf('8,5') * 3] // je Feld: Mitte, Ausgang, Eingang des nächsten;
    expect(atWeiche(balls[1])).toBeLessThan(atWeiche(balls[0]));
    expect(balls[1].msg).toBe('landet im Ziel ' + lab(9, 4));
    expect(balls[0].msg).toBe('landet im Ziel ' + lab(8, 6));
  });
});

describe('Ebenen nur über Schienen', () => {
  // Annahme (Nico, 2026-12-15): Eine Ebene ist etwa einen halben kleinen Höhenstein dick, gleich hohe Elemente
  // auf und neben der Ebene passen deshalb nicht direkt aneinander.
  const L = build().ebene(5, 5, 4).el(2, 5, 4, 'start', 0).el(3, 5, 4, 'ziel').layout();
  it('direkter Übergang von der Platte auf die Ebene schlägt fehl', () => {
    expect(simulate(L, 1, 1).balls[0].msg).toBe(lab(2, 5) + ' und ' + lab(3, 5) + ': auf die Ebene oder von ihr herunter geht es nur über eine Schiene');
  });
  it('ohne die Regel (Prototyp) läuft die Kugel durch', () => {
    expect(simulate(L, 1, 1, { ebRail: false }).balls[0].ok).toBe(true);
  });
  it('über eine Schiene geht es', () => {
    const R = build().ebene(5, 5, 4).el(0, 5, 5, 'start', 0).rail([0, 5], 0, 2).el(3, 5, 4, 'ziel').layout();
    expect(simulate(R, 1, 1).balls[0].ok).toBe(true);
  });
});
