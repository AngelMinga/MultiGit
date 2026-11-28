// Scroll en todas las vistas del webview. El body tiene `overflow: hidden` (cada vista decide dónde se
// desplaza), así que una lista sin contenedor con scroll corta las filas de abajo sin forma de verlas
// (pasó en Changes). Con el index.css real cargado en jsdom se comprueba, para cada parte que crece con
// los datos, que:
//   1. ella o un antepasado hace scroll (`overflow: auto|scroll`), o lo hace el body, y
//   2. ese contenedor tiene la altura acotada (si crece con el contenido, el scroll nunca aparece).
// Las clases de cada cadena deben existir en los .tsx: si se renombra una, el test avisa en vez de
// comprobar una estructura que ya no existe.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';

const SRC = 'webview-ui/src';

/** Vista → cadena de clases desde la raíz de la vista hasta la parte que crece (la última). */
const VIEWS: Record<string, string[][]> = {
  Changes: [['changes'], ['changes-empty']],
  Commit: [['commit']],
  Toolbar: [['toolbar']],
  Pull: [['pull']],
  'Git Log: ramas': [['log', 'log-body', 'branch-tree', 'tree']],
  'Git Log: archivos del commit': [['log', 'log-body', 'log-details', 'list detail-files']],
  'Git Log: información del commit': [['log', 'log-body', 'log-details', 'detail-info']],
  Push: [
    ['push', 'push-main', 'pane repos', 'list push-tree'],
    ['push', 'push-main', 'pane detail', 'list push-files'],
    ['push', 'push-main', 'pane detail', 'push-commit-details'],
  ],
  Rollback: [['rollback', 'rb-body']],
  'Select Changes (hunks)': [['hunks', 'hk-body']],
  'Interactive Rebase': [['rebase', 'rbz-list']],
  Conflicts: [['conflicts', 'cf-body']],
  Merge: [['merge', 'mg-body']],
  Diff: [['merge dv', 'dv-body']],
  Remotes: [['remotes', 'rm-body']],
  'Editar mensaje': [['msgedit', 'msgedit-text']],
};
/** Elementos que hacen scroll por sí mismos aunque el CSS no lo diga. */
const SELF_SCROLLING: Record<string, string> = { 'msgedit-text': 'textarea' };

const tsx = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? tsx(p) : p.endsWith('.tsx') ? [readFileSync(p, 'utf8')] : [];
  });
const sources = tsx(SRC).join('\n');

beforeAll(() => {
  const style = document.createElement('style');
  style.textContent = readFileSync(join(SRC, 'index.css'), 'utf8');
  document.head.appendChild(style);
});

const scrolls = (el: Element) => /auto|scroll/.test(getComputedStyle(el).overflowY) || el.tagName.toLowerCase() === 'textarea';

/** Su altura no crece con el contenido. */
function bounded(el: Element): boolean {
  const s = getComputedStyle(el);
  if (el === document.body || el.id === 'root') return true;
  if (s.height && s.height !== 'auto') return true;
  if (s.maxHeight && s.maxHeight !== 'none') return true;
  const parent = getComputedStyle(el.parentElement!);
  const shrinks = s.minHeight === '0' || s.minHeight === '0px' || scrolls(el); // un scroll container tiene min-height 0
  if (parent.display === 'grid') return shrinks;
  if (parent.display === 'flex' && parent.flexDirection === 'column') return Number(s.flexGrow) > 0 && shrinks;
  return false;
}

function build(chain: string[]): Element {
  document.body.innerHTML = '<div id="root"></div>';
  let parent = document.getElementById('root')!;
  for (const cls of chain) {
    const el = document.createElement(SELF_SCROLLING[cls] ?? 'div');
    el.className = cls;
    parent.appendChild(el);
    parent = el;
  }
  return parent;
}

describe('scroll en todas las vistas del webview', () => {
  for (const [view, chains] of Object.entries(VIEWS)) {
    for (const chain of chains) {
      it(`${view}: ${chain.join(' › ')}`, () => {
        for (const cls of chain) expect(sources, `la clase "${cls}" ya no existe en los .tsx`).toMatch(new RegExp(`className=[{"\`][^>]*\\b${cls}\\b`));

        const leaf = build(chain);
        let container: Element | null = leaf;
        while (container && container !== document.body && !scrolls(container)) container = container.parentElement;
        if (!container || container === document.body) {
          expect(getComputedStyle(document.body).overflowY, `${view} no tiene ningún contenedor con scroll`).toMatch(/auto|scroll/);
          return;
        }
        for (let el: Element | null = container; el && el.id !== 'root'; el = el.parentElement) {
          expect(bounded(el), `${view}: ".${el.className}" crece con el contenido, así que el scroll no aparece`).toBe(true);
        }
      });
    }
  }

  it('detecta el fallo que había en Changes (lista sin scroll ni altura)', () => {
    const style = document.createElement('style');
    style.textContent = '.changes { height: auto !important; overflow: visible !important; }';
    document.head.appendChild(style);
    const leaf = build(['changes']);
    const ok = scrolls(leaf) || /auto|scroll/.test(getComputedStyle(document.body).overflowY);
    style.remove();
    expect(ok).toBe(false);
  });
});
