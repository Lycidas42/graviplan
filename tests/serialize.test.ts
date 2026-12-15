import { describe, expect, it } from 'vitest';
import { deserialize, serialize, normalizeSettings } from '../src/core';
import fixtures from './fixtures/prototype.json';

describe('Bahn-JSON v1', () => {
  it('liest Bahnen des Prototyps und schreibt sie unverändert zurück', () => {
    for (const f of fixtures) {
      const { layout, settings } = deserialize(f.track);
      expect(serialize(layout, normalizeSettings(settings))).toEqual(f.track);
    }
  });
  it('lehnt ungültigen Text ab', () => {
    expect(() => deserialize({ cells: 1 })).toThrow('kein Bahn-Text');
    expect(() => deserialize({ cells: [[0, 0, 0, 'lift', 0]], rails: [] })).toThrow('unbekanntes Element');
  });
});
