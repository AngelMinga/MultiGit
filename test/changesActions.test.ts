// ChangesActions con git real: commit en varios repos (completo y parcial), rollback, shelf,
// Add to VCS, .gitignore, borrar y copiar patch. Los diálogos de VS Code se responden con `ui.answer`.
import { existsSync, readFileSync } from 'node:fs';
import * as path from 'node:path';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { allLineIds, diffFingerprint, parseHunks } from '../src/git/hunks';
import { ChangesActions } from '../src/views/changesActions';
import { ChangesTree, type FileRef } from '../src/views/ChangesTree';
import { MemoryMemento, Uri, ui } from './mocks/vscode';
import { createWorkspace, isolateGit, type TestWorkspace } from './helpers/workspace';

let ws: TestWorkspace;
let tree: ChangesTree;
let actions: ChangesActions;

beforeAll(isolateGit);
beforeEach(async () => {
  ui.reset();
  ws = await createWorkspace({
    app: { 'a.txt': 'uno\ndos\ntres\ncuatro\ncinco\nseis\nsiete\nocho\nnueve\ndiez\n', 'b.txt': 'b\n', '.gitignore': '' },
    lib: { 'index.ts': 'i\n', 'sub/.gitignore': '' },
  });
  tree = new ChangesTree(ws.manager, new MemoryMemento() as never);
  actions = new ChangesActions(ws.manager, tree, Uri.file(ws.base) as never);
});
afterEach(() => {
  tree.dispose();
  ws.dispose();
});

const find = (repo: string, file: string): FileRef => {
  const all = [...tree.trackedFiles, ...(tree as unknown as { files: FileRef[] }).files];
  return all.find((r) => r.repo.name === repo && r.file.path === file)!;
};
const log = (repo: string) => ws.git(ws.repo(repo), 'log', '--format=%s', '-n', '5').split('\n');
const committed = (repo: string) => ws.git(ws.repo(repo), 'show', '--name-only', '--format=', 'HEAD').split('\n').filter(Boolean);
const status = (repo: string) => ws.git(ws.repo(repo), 'status', '--porcelain');
const read = (repo: string, file: string) => readFileSync(path.join(ws.repo(repo).root, file), 'utf8');
const messages = (api: string) => ui.calls(api).map((c) => String(c[0]));

describe('commit', () => {
  it('commit de los marcados en cada repo con el mismo mensaje; lo desmarcado se queda', async () => {
    ws.write(ws.repo('app'), 'a.txt', 'cambiado\n');
    ws.write(ws.repo('app'), 'b.txt', 'b2\n');
    ws.write(ws.repo('lib'), 'index.ts', 'i2\n');
    ws.write(ws.repo('lib'), 'nuevo.ts', 'n\n');
    await tree.refresh();
    tree.setChecked([find('app', 'b.txt')], false);
    tree.setChecked([find('lib', 'nuevo.ts')], true);

    const done = await actions.commit('feat: varios repos', false);

    expect(done?.map((r) => r.name)).toEqual(['app', 'lib']);
    expect(log('app')[0]).toBe('feat: varios repos');
    expect(committed('app')).toEqual(['a.txt']);
    expect(committed('lib').sort()).toEqual(['index.ts', 'nuevo.ts']);
    expect(status('app')).toBe('M b.txt');
    expect(messages('showInformationMessage').at(-1)).toContain('2 repositories');
  });

  it('sin archivos marcados o sin mensaje: avisa y no hace nada', async () => {
    await tree.refresh();
    expect(await actions.commit('msg', false)).toBeUndefined();
    ws.write(ws.repo('app'), 'b.txt', 'b2\n');
    await tree.refresh();
    expect(await actions.commit('   ', false)).toBeUndefined();
    expect(messages('showWarningMessage')).toEqual(['MultiGit: check at least one file in the Changes view.', 'MultiGit: type the commit message.']);
    expect(log('app')).toEqual(['init']);
  });

  it('amend reemplaza el último commit', async () => {
    ws.write(ws.repo('app'), 'b.txt', 'b2\n');
    await tree.refresh();
    await actions.commit('primero', false);
    ws.write(ws.repo('app'), 'b.txt', 'b3\n');
    await tree.refresh();
    expect(await actions.lastMessage()).toBe('primero');
    await actions.commit('primero (corregido)', true);
    expect(log('app')).toEqual(['primero (corregido)', 'init']);
  });

  it('commit parcial: solo entran las líneas elegidas y el resto sigue como cambio', async () => {
    ws.write(ws.repo('app'), 'a.txt', 'UNO\ndos\ntres\ncuatro\ncinco\nseis\nsiete\nocho\nnueve\nDIEZ\n');
    await tree.refresh();
    const a = find('app', 'a.txt');
    const diff = await ws.repo('app').git.diffForPartial('a.txt');
    const hunks = parseHunks(diff)!;
    expect(hunks).toHaveLength(2);
    const firstHunk = hunks[0]!.lines.map((l) => l.id);
    tree.setPartial(a, { fingerprint: diffFingerprint(diff), selected: firstHunk, total: allLineIds(hunks).length });

    await actions.commit('solo la primera línea', false);

    expect(ws.git(ws.repo('app'), 'show', 'HEAD:a.txt').split('\n')[0]).toBe('UNO');
    expect(ws.git(ws.repo('app'), 'show', 'HEAD:a.txt').split('\n')[9]).toBe('diez');
    expect(read('app', 'a.txt')).toContain('DIEZ'); // el archivo local no se toca
    expect(status('app')).toBe('M a.txt');
    expect(tree.partialOf(find('app', 'a.txt'))).toBeUndefined();
  });

  it('commit parcial: si el archivo cambió tras elegir las líneas, no se toca ningún repo', async () => {
    ws.write(ws.repo('app'), 'a.txt', 'UNO\ndos\ntres\ncuatro\ncinco\nseis\nsiete\nocho\nnueve\nDIEZ\n');
    ws.write(ws.repo('lib'), 'index.ts', 'i2\n');
    await tree.refresh();
    const diff = await ws.repo('app').git.diffForPartial('a.txt');
    tree.setPartial(find('app', 'a.txt'), { fingerprint: diffFingerprint(diff), selected: ['a1'], total: 4 });
    ws.write(ws.repo('app'), 'a.txt', 'otra cosa\n');

    expect(await actions.commit('no debe entrar', false)).toBeUndefined();

    expect(log('app')).toEqual(['init']);
    expect(log('lib')).toEqual(['init']);
    expect(String(ui.calls('showErrorMessage')[0]?.[1] && (ui.calls('showErrorMessage')[0]![1] as { detail: string }).detail)).toContain('changed after its lines were selected');
  });

  it('Commit Checks: con un TODO nuevo pregunta; "Review" cancela y "Commit Anyway" sigue', async () => {
    ws.write(ws.repo('app'), 'b.txt', 'b\n// TODO: quitar\n');
    await tree.refresh();
    ui.answer('showWarningMessage', 'Review');
    expect(await actions.commit('con todo', false)).toBeUndefined();
    expect(messages('showWarningMessage')[0]).toContain('Commit checks found');
    expect(log('app')).toEqual(['init']);

    ui.answer('showWarningMessage', 'Commit Anyway');
    expect((await actions.commit('con todo', false))?.map((r) => r.name)).toEqual(['app']);
    expect(log('app')[0]).toBe('con todo');
  });

  it('un repo en mitad de un merge bloquea el commit en todos', async () => {
    const app = ws.repo('app');
    ws.git(app, 'checkout', '-q', '-b', 'otra');
    ws.write(app, 'b.txt', 'otra\n');
    ws.git(app, 'commit', '-qam', 'otra');
    ws.git(app, 'checkout', '-q', 'main');
    ws.write(app, 'b.txt', 'main\n');
    ws.git(app, 'commit', '-qam', 'main');
    try {
      ws.git(app, 'merge', 'otra');
    } catch {
      /* conflicto esperado */
    }
    ws.write(ws.repo('lib'), 'index.ts', 'i2\n');
    ws.write(app, 'a.txt', 'x\n');
    await tree.refresh();
    tree.setChecked([find('app', 'b.txt')], false);

    expect(await actions.commit('no', false)).toBeUndefined();
    expect(log('lib')).toEqual(['init']);
  });
});

describe('rollback, shelf y menú contextual', () => {
  it('rollback: vuelve a HEAD; los añadidos quedan sin versionar o se borran', async () => {
    ws.write(ws.repo('app'), 'a.txt', 'x\n');
    ws.write(ws.repo('lib'), 'nuevo.ts', 'n\n');
    ws.git(ws.repo('lib'), 'add', 'nuevo.ts');
    await tree.refresh();
    const run = (actions as unknown as { runRollback(refs: FileRef[], del: boolean): Promise<boolean> }).runRollback.bind(actions);

    expect(await run([find('app', 'a.txt'), find('lib', 'nuevo.ts')], false)).toBe(true);
    expect(status('app')).toBe('');
    expect(status('lib')).toBe('?? nuevo.ts');

    ws.git(ws.repo('lib'), 'add', 'nuevo.ts');
    await tree.refresh();
    await run([find('lib', 'nuevo.ts')], true);
    expect(existsSync(path.join(ws.repo('lib').root, 'nuevo.ts'))).toBe(false);
  });

  it('rollback sin cambios versionados: lo dice y no abre el diálogo', async () => {
    await tree.refresh();
    await actions.rollback();
    expect(messages('showInformationMessage')).toEqual(['MultiGit: there are no versioned changes to roll back.']);
    expect(ui.calls('createWebviewPanel')).toEqual([]);
  });

  it('shelve guarda los marcados en cada repo y unshelve los devuelve', async () => {
    ws.write(ws.repo('app'), 'a.txt', 'x\n');
    ws.write(ws.repo('app'), 'b.txt', 'queda\n');
    ws.write(ws.repo('lib'), 'index.ts', 'y\n');
    await tree.refresh();
    tree.setChecked([find('app', 'b.txt')], false);

    ui.answer('showInputBox', 'mi shelf');
    await actions.shelve();
    expect(status('app')).toBe('M b.txt');
    expect(status('lib')).toBe('');

    ui.answer('showQuickPick', (items: Array<{ name: string }>) => items.find((i) => i.name === 'mi shelf'));
    await actions.unshelve();
    expect(read('app', 'a.txt')).toBe('x\n');
    expect(read('lib', 'index.ts')).toBe('y\n');
  });

  it('shelve cancelado (sin nombre) no toca nada', async () => {
    ws.write(ws.repo('app'), 'a.txt', 'x\n');
    await tree.refresh();
    ui.answer('showInputBox', undefined);
    await actions.shelve();
    expect(status('app')).toBe('M a.txt');
  });

  it('Add to VCS solo añade los sin versionar', async () => {
    ws.write(ws.repo('app'), 'n.txt', 'n\n');
    ws.write(ws.repo('app'), 'a.txt', 'x\n');
    await tree.refresh();
    await actions.addToVcs([find('app', 'n.txt'), find('app', 'a.txt')]);
    expect(ws.git(ws.repo('app'), 'diff', '--cached', '--name-only')).toBe('n.txt');
  });

  it('ignorar: .gitignore más cercano, el de la raíz o .git/info/exclude, sin duplicar', async () => {
    ws.write(ws.repo('lib'), 'sub/tmp.log', 'x');
    ws.write(ws.repo('lib'), 'sub/otro.log', 'x');
    ws.write(ws.repo('app'), 'cache.bin', 'x');
    await tree.refresh();

    await actions.ignore([find('lib', 'sub/tmp.log')], 'nearest');
    await actions.ignore([find('lib', 'sub/otro.log')], 'root');
    await actions.ignore([find('app', 'cache.bin')], 'exclude');
    expect(read('lib', 'sub/.gitignore')).toBe('/tmp.log\n');
    expect(read('lib', '.gitignore')).toBe('/sub/otro.log\n');
    expect(readFileSync(path.join(ws.repo('app').root, '.git/info/exclude'), 'utf8')).toMatch(/\n\/cache\.bin\n$/);
    await tree.refresh();
    expect(tree.trackedFiles.concat((tree as unknown as { files: FileRef[] }).files).some((r) => r.file.path.endsWith('.log'))).toBe(false);
  });

  it('Add to .gitignore pregunta dónde y respeta la elección', async () => {
    ws.write(ws.repo('lib'), 'sub/tmp.log', 'x');
    await tree.refresh();
    ui.answer('showQuickPick', (items: Array<{ label: string }>) => {
      expect(items.map((i) => i.label)).toEqual(['$(file) sub/.gitignore', '$(file) .git/info/exclude']);
      return items[0];
    });
    await actions.ignore([find('lib', 'sub/tmp.log')], 'gitignore');
    expect(read('lib', 'sub/.gitignore')).toBe('/tmp.log\n');
  });

  it('Delete… pide confirmación; sin confirmar no borra', async () => {
    ws.write(ws.repo('app'), 'n.txt', 'n\n');
    await tree.refresh();
    const file = path.join(ws.repo('app').root, 'n.txt');
    ui.answer('showWarningMessage', undefined);
    await actions.deleteFiles([find('app', 'n.txt')]);
    expect(existsSync(file)).toBe(true);
    ui.answer('showWarningMessage', 'Delete');
    await actions.deleteFiles([find('app', 'n.txt')]);
    expect(existsSync(file)).toBe(false);
  });

  it('Copy as Patch: un patch por repo que git apply acepta', async () => {
    ws.write(ws.repo('app'), 'a.txt', 'nuevo\n');
    ws.write(ws.repo('app'), 'n.txt', 'n\n');
    ws.write(ws.repo('lib'), 'index.ts', 'i2\n');
    await tree.refresh();
    await actions.copyPatch([find('app', 'a.txt'), find('app', 'n.txt')]);
    const patch = ui.clipboard;
    expect(patch).toContain('+nuevo');
    expect(patch).toContain('n.txt');
    ws.git(ws.repo('app'), 'checkout', '--', 'a.txt');
    ws.git(ws.repo('app'), 'clean', '-fq');
    const { execFileSync } = await import('node:child_process');
    execFileSync('git', ['apply'], { cwd: ws.repo('app').root, input: patch });
    expect(read('app', 'a.txt')).toBe('nuevo\n');
    expect(read('app', 'n.txt')).toBe('n\n');

    await actions.copyPatch([find('app', 'a.txt'), find('lib', 'index.ts')]);
    expect(ui.clipboard).toMatch(/# Repository: app[\s\S]*# Repository: lib/);
  });

  it('Commit File…: deja marcado solo ese y enfoca la caja de commit', async () => {
    ws.write(ws.repo('app'), 'a.txt', 'x\n');
    ws.write(ws.repo('lib'), 'index.ts', 'y\n');
    await tree.refresh();
    await actions.commitOnly([find('lib', 'index.ts')]);
    expect(tree.checkedFiles.map((r) => r.file.path)).toEqual(['index.ts']);
    expect(ui.calls('executeCommand')).toContainEqual(['multigit.commitFocus']);
  });

  it('diff con el visor de VS Code: HEAD ↔ local; los nuevos contra vacío', async () => {
    ui.config.set('multigit.diffViewer', 'vscode');
    ws.write(ws.repo('app'), 'a.txt', 'x\n');
    ws.write(ws.repo('app'), 'n.txt', 'n\n');
    await tree.refresh();
    await actions.openDiff(find('app', 'a.txt'));
    await actions.openDiff(find('app', 'n.txt'));
    const diffs = ui.calls('executeCommand').filter((c) => c[0] === 'vscode.diff');
    expect(diffs.map((d) => String(d[3]))).toEqual(['a.txt (Modified · HEAD ↔ local)', 'n.txt (Unversioned · HEAD ↔ local)']);
    expect(String(diffs[0]![1])).toContain('HEAD');
    expect(String(diffs[1]![1])).not.toContain('HEAD');
  });
});
