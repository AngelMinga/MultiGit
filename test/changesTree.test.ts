// ChangesTree con git real: qué archivos se ven, cómo se agrupan y cuáles entran en el commit.
import { rmSync } from 'node:fs';
import * as path from 'node:path';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { addList, moveTo } from '../src/git/changelists';
import { filesOf, keyOf, ChangesTree, type ChangeNode, type FileRef } from '../src/views/ChangesTree';
import { MemoryMemento, TreeItemCheckboxState, TreeItemCollapsibleState, ui, type ThemeIcon } from './mocks/vscode';
import { createWorkspace, isolateGit, type TestWorkspace } from './helpers/workspace';

let ws: TestWorkspace;
let tree: ChangesTree;
let memento: MemoryMemento;

beforeAll(isolateGit);

beforeEach(async () => {
  ui.reset();
  ws = await createWorkspace({
    app: { 'src/a.ts': 'a', 'src/b.ts': 'b', 'packages/ui/package.json': '{}', 'packages/ui/button.ts': 'x', 'README.md': 'r' },
    lib: { 'index.ts': 'i', '.gitignore': 'dist/\n' },
  });
  memento = new MemoryMemento();
  tree = new ChangesTree(ws.manager, memento as never);
});
afterEach(() => {
  tree.dispose();
  ws.dispose();
});

/** Modificados: app/src/a.ts, app/packages/ui/button.ts, lib/index.ts. Nuevos: app/src/new.ts, lib/n.ts. Ignorado: lib/dist/out.js. */
async function standardChanges(): Promise<void> {
  ws.write(ws.repo('app'), 'src/a.ts', 'a2');
  ws.write(ws.repo('app'), 'packages/ui/button.ts', 'x2');
  ws.write(ws.repo('lib'), 'index.ts', 'i2');
  ws.write(ws.repo('app'), 'src/new.ts', 'n');
  ws.write(ws.repo('lib'), 'n.ts', 'n');
  ws.write(ws.repo('lib'), 'dist/out.js', 'o');
  await tree.refresh();
}

const label = (node: ChangeNode) => {
  const l = tree.getTreeItem(node).label;
  return typeof l === 'string' ? l : (l?.label ?? '');
};
/** El árbol entero como texto indentado: "label [✓|·|∅] (descripción)". */
async function render(node?: ChangeNode, depth = 0): Promise<string[]> {
  const out: string[] = [];
  for (const child of await tree.getChildren(node)) {
    const item = tree.getTreeItem(child);
    const box = item.checkboxState === undefined ? '∅' : item.checkboxState === TreeItemCheckboxState.Checked ? '✓' : '·';
    out.push(`${'  '.repeat(depth)}${label(child)} ${box}`);
    out.push(...(await render(child, depth + 1)));
  }
  return out;
}
const checkedPaths = () => tree.checkedFiles.map((r) => `${r.repo.name}/${r.file.path}`).sort();
let all: FileRef[] = [];
const find = (repo: string, file: string) => all.find((r) => r.repo.name === repo && r.file.path === file)!;
async function allFiles(): Promise<FileRef[]> {
  all = await tree.orderedFiles();
  return all;
}

describe('ChangesTree', () => {
  it('sin cambios: solo la changelist por defecto, vacía', async () => {
    await tree.refresh();
    expect(await render()).toEqual(['Changes ·']);
  });

  it('agrupa por repo: versionados marcados, sin versionar desmarcados, ignorados ocultos', async () => {
    await standardChanges();
    expect(await render()).toEqual([
      'Changes ✓',
      '  app ✓',
      '    button.ts ✓',
      '    a.ts ✓',
      '  lib ✓',
      '    index.ts ✓',
      'Unversioned Files ·',
      '  app ·',
      '    new.ts ·',
      '  lib ·',
      '    n.ts ·',
    ]);
    expect(checkedPaths()).toEqual(['app/packages/ui/button.ts', 'app/src/a.ts', 'lib/index.ts']);
  });

  it('Show Ignored Files: sección plegada, sin casilla y clic → mostrar en el Explorer', async () => {
    await standardChanges();
    tree.toggleGrouping('showIgnored');
    await tree.refresh();
    const sections = await tree.getChildren();
    const ignored = sections.at(-1)!;
    expect(label(ignored)).toBe('Ignored Files');
    expect(tree.getTreeItem(ignored).collapsibleState).toBe(TreeItemCollapsibleState.Collapsed);
    const [repo] = await tree.getChildren(ignored);
    const [file] = await tree.getChildren(repo);
    const item = tree.getTreeItem(file!);
    expect(item.label).toBe('dist');
    expect(item.checkboxState).toBeUndefined();
    expect(item.command?.command).toBe('revealInExplorer');
    expect(checkedPaths()).not.toContain('lib/dist/');
  });

  it('Group By Directory y Module: carpetas y módulos (carpeta con package.json)', async () => {
    await standardChanges();
    tree.toggleGrouping('directory');
    expect((await render()).slice(0, 8)).toEqual([
      'Changes ✓',
      '  app ✓',
      '    packages/ui ✓',
      '      button.ts ✓',
      '    src ✓',
      '      a.ts ✓',
      '  lib ✓',
      '    index.ts ✓',
    ]);
    tree.toggleGrouping('module');
    expect((await render()).slice(0, 7)).toEqual([
      'Changes ✓',
      '  app ✓',
      '    app ✓', // módulo raíz del repo (sin package.json en la raíz)
      '      src ✓',
      '        a.ts ✓',
      '    packages/ui ✓',
      '      button.ts ✓',
    ]);
  });

  it('sin agrupar por repo: archivos con su ruta desde el workspace en gris', async () => {
    await standardChanges();
    tree.toggleGrouping('repo');
    const [changes] = await tree.getChildren();
    const files = await tree.getChildren(changes);
    expect(files.map((f) => [label(f), tree.getTreeItem(f).description])).toEqual([
      ['index.ts', 'lib'],
      ['button.ts', 'app/packages/ui'],
      ['a.ts', 'app/src'],
    ]);
  });

  it('Group By se guarda y publica su contexto para los menús', async () => {
    tree.toggleGrouping('directory');
    expect(memento.get('multigit.changesGrouping')).toMatchObject({ repo: true, directory: true });
    expect(ui.calls('executeCommand')).toContainEqual(['setContext', 'multigit.changesGroupByDir', true]);
    // Un árbol nuevo con el mismo memento arranca igual.
    const again = new ChangesTree(ws.manager, memento as never);
    await standardChanges();
    await again.refresh();
    const [changes] = await again.getChildren();
    const [app] = await again.getChildren(changes);
    expect((await again.getChildren(app)).map((n) => n.kind)).toEqual(['dir', 'dir']);
    again.dispose();
  });

  it('casilla de un repo o una sección: marca o desmarca todos sus archivos', async () => {
    await standardChanges();
    const [changes, unversioned] = await tree.getChildren();
    const [, lib] = await tree.getChildren(changes);
    tree.onCheckboxChange({ items: [[lib!, TreeItemCheckboxState.Unchecked]] } as never);
    expect(checkedPaths()).toEqual(['app/packages/ui/button.ts', 'app/src/a.ts']);
    expect(tree.getTreeItem(changes!).checkboxState).toBe(TreeItemCheckboxState.Unchecked);
    tree.onCheckboxChange({ items: [[unversioned!, TreeItemCheckboxState.Checked]] } as never);
    expect(checkedPaths()).toEqual(['app/packages/ui/button.ts', 'app/src/a.ts', 'app/src/new.ts', 'lib/n.ts']);
  });

  it('Commit File…: deja marcados solo los elegidos', async () => {
    await standardChanges();
    await allFiles();
    tree.setOnlyChecked([find('lib', 'n.ts')]);
    expect(checkedPaths()).toEqual(['lib/n.ts']);
  });

  it('las marcas sobreviven a un refresh pero se olvidan cuando el archivo ya no tiene cambios', async () => {
    await standardChanges();
    await allFiles();
    tree.setChecked([find('app', 'src/a.ts')], false);
    await tree.refresh();
    expect(checkedPaths()).not.toContain('app/src/a.ts');
    // Se deshace el cambio y vuelve a cambiar: entra marcado por defecto otra vez.
    ws.write(ws.repo('app'), 'src/a.ts', 'a');
    await tree.refresh();
    ws.write(ws.repo('app'), 'src/a.ts', 'a3');
    await tree.refresh();
    expect(checkedPaths()).toContain('app/src/a.ts');
  });

  it('commit parcial: todas las líneas = archivo entero, ninguna = desmarcado, algunas = "x/y lines"', async () => {
    await standardChanges();
    await allFiles();
    const a = find('app', 'src/a.ts');
    tree.setPartial(a, { fingerprint: 'f', selected: ['1', '2'], total: 2 });
    expect(tree.partialOf(a)).toBeUndefined();
    expect(tree.isChecked(a)).toBe(true);
    tree.setPartial(a, { fingerprint: 'f', selected: [], total: 2 });
    expect(tree.isChecked(a)).toBe(false);
    tree.setPartial(a, { fingerprint: 'f', selected: ['1'], total: 2 });
    expect(tree.isChecked(a)).toBe(true);
    const node: ChangeNode = { kind: 'file', section: 'changes', ref: a, list: 'default' };
    expect(tree.getTreeItem(node).description).toContain('1/2 lines');
    // Marcar a mano quita lo parcial.
    tree.setChecked([a], true);
    expect(tree.partialOf(a)).toBeUndefined();
  });

  it('changelists: los archivos movidos a otra lista no entran por defecto; la activa sí', async () => {
    await standardChanges();
    await allFiles();
    const lib = find('lib', 'index.ts');
    tree.updateLists(moveTo(addList(tree.changelists, 'wip', 'WIP'), [keyOf(lib)], 'wip'), [lib]);
    expect((await render()).filter((l) => !l.startsWith('    ') && !l.startsWith('  '))).toEqual(['Changes ✓', 'WIP ·', 'Unversioned Files ·']);
    expect(checkedPaths()).toEqual(['app/packages/ui/button.ts', 'app/src/a.ts']);
    expect(tree.filesInList('wip').map((r) => r.file.path)).toEqual(['index.ts']);
    const [changes] = await tree.getChildren();
    expect(tree.getTreeItem(changes!).contextValue).toBe('multigit.changes.section.changes.default.active');
    expect(ui.calls('executeCommand')).toContainEqual(['setContext', 'multigit.changelistCount', 2]);

    // Un archivo nuevo con cambios va a la lista activa.
    tree.updateLists({ ...tree.changelists, active: 'wip' });
    ws.write(ws.repo('app'), 'src/b.ts', 'b2');
    await tree.refresh();
    expect(tree.filesInList('wip').map((r) => r.file.path).sort()).toEqual(['index.ts', 'src/b.ts']);
  });

  it('un archivo renombrado muestra su nombre anterior', async () => {
    ws.git(ws.repo('app'), 'mv', 'src/b.ts', 'src/c.ts');
    await tree.refresh();
    const [changes] = await tree.getChildren();
    const [app] = await tree.getChildren(changes);
    const [file] = await tree.getChildren(app);
    expect(tree.getTreeItem(file!).description).toContain('← src/b.ts');
    expect(tree.getTreeItem(file!).tooltip).toMatch(/^Renamed: app\/src\/c.ts/);
  });

  it('el repo muestra su color y la rama', async () => {
    await standardChanges();
    const [changes] = await tree.getChildren();
    const [app] = await tree.getChildren(changes);
    const item = tree.getTreeItem(app!);
    expect((item.iconPath as ThemeIcon).color?.id).toBe('multigit.repo0');
    expect(item.description).toMatch(/⎇ main\s+2/);
  });

  it('orderedFiles sigue el orden del árbol (para "13/16 files" del diff)', async () => {
    await standardChanges();
    expect((await tree.orderedFiles()).map((r) => `${r.repo.name}/${r.file.path}`)).toEqual([
      'app/packages/ui/button.ts',
      'app/src/a.ts',
      'lib/index.ts',
      'app/src/new.ts',
      'lib/n.ts',
    ]);
  });

  it('un repo que falla al leer no rompe la vista: se ven los demás', async () => {
    await standardChanges();
    rmSync(path.join(ws.repo('lib').root, '.git'), { recursive: true, force: true });
    await tree.refresh();
    expect(tree.trackedFiles.map((r) => r.repo.name)).toEqual(['app', 'app']);
  });

  it('refresh durante otra lectura: una sola lectura más, con el cambio nuevo', async () => {
    const spy = vi.spyOn(ws.repo('app').git, 'getChanges');
    const first = tree.refresh();
    ws.write(ws.repo('app'), 'src/a.ts', 'cambio durante la lectura');
    const second = tree.refresh();
    const third = tree.refresh();
    expect(second).toBe(first);
    expect(third).toBe(first);
    await first;
    expect(spy).toHaveBeenCalledTimes(2);
    expect(tree.trackedFiles.map((r) => r.file.path)).toEqual(['src/a.ts']);
  });

  it('avisa a la vista cuando cambian los datos o las marcas', async () => {
    const data = vi.fn();
    const checked = vi.fn();
    tree.onDidChangeTreeData(data);
    tree.onDidChangeChecked(checked);
    await standardChanges();
    await allFiles();
    tree.setChecked([find('lib', 'n.ts')], true);
    expect(data).toHaveBeenCalledTimes(2);
    expect(checked).toHaveBeenCalledTimes(2);
  });

  it('filesOf de un contenedor son sus archivos', async () => {
    await standardChanges();
    const [changes] = await tree.getChildren();
    expect(filesOf(changes!).length).toBe(3);
  });
});
