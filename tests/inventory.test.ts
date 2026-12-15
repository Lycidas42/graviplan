import { describe, expect, it } from 'vitest';
import { CUSTOM_INV, parseInventoryText } from '../src/core';
import cases from './fixtures/cases.json';

describe('Bestand aus Text', () => {
  it('Bestand „Custom“ entspricht dem Testfall der Übergabe', () => {
    const nico = cases.CASES.find((c) => c.id === 'nico')!;
    expect(CUSTOM_INV).toEqual({ ...nico.inv, turm: 16, durch: 8 });
  });
  it('liest den reinen Bestand aus der Übergabe, ignoriert basis', () => {
    const { inv, settings } = parseInventoryText('{"start":0,"start3":1,"kurve":65,"weiche":1,"kreuzung":11,"kanone":3,"trichter":1,"faenger":1,"ziel":1,"ebene":2,"kurz":41,"mittel":30,"lang":14,"gross":95,"klein":32,"basis":4}');
    expect(inv).toEqual({ ...CUSTOM_INV, turm: 0, durch: 0 });
    expect(settings).toEqual({});
  });
  it('liest den Export „Bestand als Text kopieren“ mit Einstellungen', () => {
    const { inv, settings } = parseInventoryText(JSON.stringify({ bestand: { ...CUSTOM_INV, basis: 2 }, elemente: 60, brett: '12x9', starthoehe: 5, starts: 1, ebenen: 2, durchgaenge: 1 }));
    expect(inv).toEqual(CUSTOM_INV);
    expect(settings).toEqual({ len: 60, board: '12x9', lvl: 5, ns: 1, neb: 2, nb: 1 });
  });
  it('fehlende Teile zählen 0, Unsinn wird abgelehnt', () => {
    expect(parseInventoryText('{"kurve":5}').inv.ziel).toBe(0);
    expect(parseInventoryText('{"kurve":-3}').inv.kurve).toBe(0);
    expect(() => parseInventoryText('hallo')).toThrow();
    expect(() => parseInventoryText('{"v":1,"cells":[]}')).toThrow('kein Bestand');
  });
});
