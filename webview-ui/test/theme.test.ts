// Temas: VS Code marca "Alto contraste claro" con `vscode-high-contrast-light`, no con `vscode-light`.
// Cada regla para el tema claro debe valer también ahí; si no, ese tema usa los colores del oscuro
// sobre fondo blanco (pasó con el resaltado del merge, sus fondos y las casillas de Changes).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync('webview-ui/src/index.css', 'utf8');
const selectorLists = [...css.matchAll(/([^{}]+)\{/g)].map((m) => m[1]!.split(',').map((s) => s.trim()));

describe('tema claro y alto contraste claro', () => {
  it('cada selector de body.vscode-light tiene su gemelo body.vscode-high-contrast-light en la misma regla', () => {
    const missing = selectorLists.flatMap((list) =>
      list.filter((s) => s.includes('body.vscode-light') && !list.includes(s.replace('body.vscode-light', 'body.vscode-high-contrast-light'))),
    );
    expect(missing).toEqual([]);
  });

  it('hay reglas del tema claro (el test no pasa por estar vacío)', () => {
    expect(selectorLists.filter((l) => l.some((s) => s.includes('body.vscode-light'))).length).toBeGreaterThan(5);
  });
});
