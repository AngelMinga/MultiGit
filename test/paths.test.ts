import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import { isWithin } from '../src/git/paths';

describe('isWithin', () => {
  it('POSIX: dentro, el propio directorio, fuera y nombres que empiezan por ..', () => {
    const p = path.posix;
    expect(isWithin('/w/app', '/w/app/src/a.ts', p)).toBe(true);
    expect(isWithin('/w/app', '/w/app', p)).toBe(true);
    expect(isWithin('/w/app', '/w/lib/a.ts', p)).toBe(false);
    expect(isWithin('/w/app', '/w', p)).toBe(false);
    expect(isWithin('/w/app', '/w/app/..notas.md', p)).toBe(true);
  });

  it('Windows: otra unidad no está dentro (antes contaba como dentro)', () => {
    const p = path.win32;
    expect(isWithin('C:\\w\\app', 'C:\\w\\app\\src\\a.ts', p)).toBe(true);
    expect(isWithin('C:\\w\\app', 'D:\\otro\\a.ts', p)).toBe(false);
    expect(isWithin('C:\\w\\app', 'C:\\w\\lib\\a.ts', p)).toBe(false);
    expect(isWithin('C:\\w\\app', 'c:\\W\\APP\\a.ts', p)).toBe(true); // Windows no distingue mayúsculas
  });
});
