// BranchActions con git real en varios repos: crear, cambiar (con Smart/Force Checkout), merge,
// renombrar, borrar y actualizar desde el remoto. Los diálogos se responden con `ui.answer`.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import * as path from 'node:path';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { BranchActions, type BranchRef, type Scope, type UpdatedRepo } from '../src/views/branchActions';
import { ui } from './mocks/vscode';
import { createWorkspace, isolateGit, type TestWorkspace } from './helpers/workspace';

let ws: TestWorkspace;
let actions: BranchActions;
let scope: Scope;
let updates: Array<readonly UpdatedRepo[]>;

beforeAll(isolateGit);
beforeEach(async () => {
  ui.reset();
  ws = await createWorkspace({ app: { 'a.txt': 'a\n', 'shared.txt': 'base\n' }, lib: { 'l.txt': 'l\n' } });
  updates = [];
  actions = new BranchActions(ws.manager, {} as never, async () => undefined, async (u) => void updates.push(u));
  scope = { repos: ws.repos, label: 'all repositories' };
});
afterEach(() => ws.dispose());

const local = (name: string): BranchRef & { type: 'local' } => ({ type: 'local', name });
const branch = (repo: string) => ws.git(ws.repo(repo), 'branch', '--show-current');
const branches = (repo: string) => ws.git(ws.repo(repo), 'branch', '--format=%(refname:short)').split('\n').sort();
const read = (repo: string, file: string) => readFileSync(path.join(ws.repo(repo).root, file), 'utf8');
const errors = () => ui.calls('showErrorMessage').map((c) => `${String(c[0])} ${(c[1] as { detail?: string } | undefined)?.detail ?? ''}`);
/** Rama con un commit en todos los repos (`file` con `content`), volviendo a main. */
function branchWithCommit(name: string, file: string, content: string, repos = ws.repos) {
  for (const repo of repos) {
    ws.git(repo, 'checkout', '-q', '-b', name);
    ws.write(repo, file, content);
    ws.git(repo, 'add', '-A');
    ws.git(repo, 'commit', '-qm', `${name}: ${file}`);
    ws.git(repo, 'checkout', '-q', 'main');
  }
}
const refresh = () => ws.manager.refreshStatusesNow();

describe('crear y cambiar de rama', () => {
  it('New Branch: la crea y cambia a ella en todos los repos', async () => {
    ui.answer('showInputBox', 'feature/x');
    ui.answer('showQuickPick', (items: Array<{ checkout: boolean }>) => items.find((i) => i.checkout));
    await actions.newBranch(scope);
    expect([branch('app'), branch('lib')]).toEqual(['feature/x', 'feature/x']);
  });

  it('New Branch "Create only": la crea sin cambiar', async () => {
    ui.answer('showInputBox', 'solo');
    ui.answer('showQuickPick', (items: Array<{ checkout: boolean }>) => items.find((i) => !i.checkout));
    await actions.newBranch(scope);
    expect(branch('app')).toBe('main');
    expect(branches('lib')).toEqual(['main', 'solo']);
  });

  it('New Branch: si ya existe en un repo, no se crea en ninguno', async () => {
    ws.git(ws.repo('lib'), 'branch', 'dup');
    ui.answer('showInputBox', 'dup');
    ui.answer('showQuickPick', (items: Array<{ checkout: boolean }>) => items[0]);
    await actions.newBranch(scope);
    expect(branches('app')).toEqual(['main']);
    expect(errors()[0]).toContain("branch 'dup' already exists");
  });

  it('el nombre de rama se valida con git', async () => {
    ui.answer('showInputBox', async (options: { validateInput(v: string): Promise<string | undefined> }) => {
      expect(await options.validateInput('')).toBe('Type a name');
      expect(await options.validateInput('mal..nombre')).toContain('is not a valid branch name');
      expect(await options.validateInput('bien/nombre')).toBeUndefined();
      return undefined;
    });
    await actions.newBranch(scope);
    expect(ui.calls('showQuickPick')).toEqual([]);
  });

  it('Checkout de una rama local en todos; el que ya está en ella se omite', async () => {
    branchWithCommit('dev', 'd.txt', 'd');
    ws.git(ws.repo('lib'), 'checkout', '-q', 'dev');
    await refresh();
    await actions.checkout(scope, local('dev'));
    expect([branch('app'), branch('lib')]).toEqual(['dev', 'dev']);
    expect(String(ui.calls('showInformationMessage').at(-1)?.[0])).toContain('1 ok, 1 skipped');
  });

  it('Checkout de una rama remota: crea la local que la sigue', async () => {
    const other = ws.addOrigin(ws.repo('app'));
    execFileSync('git', ['checkout', '-q', '-b', 'remota'], { cwd: other });
    execFileSync('git', ['push', '-q', 'origin', 'remota'], { cwd: other });
    ws.git(ws.repo('app'), 'fetch', '-q');
    await refresh();
    await actions.checkout({ repos: [ws.repo('app')], label: 'app' }, { type: 'remote', remote: 'origin', name: 'remota', full: 'origin/remota' });
    expect(branch('app')).toBe('remota');
    expect(ws.git(ws.repo('app'), 'rev-parse', '--abbrev-ref', '@{u}')).toBe('origin/remota');
  });

  it('con cambios sin commit que no chocan: avisa; Cancelar no cambia nada y Continue los conserva', async () => {
    branchWithCommit('dev', 'd.txt', 'd');
    ws.write(ws.repo('app'), 'a.txt', 'local\n');
    await refresh();
    ui.answer('showWarningMessage', undefined);
    await actions.checkout(scope, local('dev'));
    expect(branch('app')).toBe('main');

    ui.answer('showWarningMessage', 'Continue');
    await actions.checkout(scope, local('dev'));
    expect(branch('app')).toBe('dev');
    expect(read('app', 'a.txt')).toBe('local\n');
  });

  it('Smart Checkout: los cambios que chocan se apartan y se vuelven a aplicar', async () => {
    branchWithCommit('dev', 'shared.txt', 'base\ndev\n', [ws.repo('app')]);
    ws.write(ws.repo('app'), 'a.txt', 'mío\n');
    ws.write(ws.repo('app'), 'shared.txt', 'base local\n');
    await refresh();
    // shared.txt cambia en dev y localmente: git checkout fallaría.
    ui.answer('showWarningMessage', (msg: string) => {
      expect(msg).toContain('would be overwritten');
      return 'Smart Checkout';
    });
    ui.answer('showWarningMessage', undefined); // conflictos al reaplicar: no abrir el merge editor
    await actions.checkout({ repos: [ws.repo('app')], label: 'app' }, local('dev'));
    expect(branch('app')).toBe('dev');
    expect(read('app', 'a.txt')).toBe('mío\n');
  });

  it('Force Checkout pide una segunda confirmación y descarta los cambios', async () => {
    branchWithCommit('dev', 'shared.txt', 'dev\n', [ws.repo('app')]);
    ws.write(ws.repo('app'), 'shared.txt', 'local\n');
    await refresh();
    ui.answer('showWarningMessage', 'Force Checkout');
    ui.answer('showWarningMessage', undefined); // "¿Descartar?" → no
    await actions.checkout({ repos: [ws.repo('app')], label: 'app' }, local('dev'));
    expect(branch('app')).toBe('main');
    expect(read('app', 'shared.txt')).toBe('local\n');

    ui.answer('showWarningMessage', 'Force Checkout');
    ui.answer('showWarningMessage', 'Discard and Checkout');
    await actions.checkout({ repos: [ws.repo('app')], label: 'app' }, local('dev'));
    expect(branch('app')).toBe('dev');
    expect(read('app', 'shared.txt')).toBe('dev\n');
  });

  it('Align: cada repo en otra rama pasa a la elegida; el que no la tiene se omite', async () => {
    branchWithCommit('release', 'r.txt', 'r', [ws.repo('app')]);
    await refresh();
    await actions.alignTo('release', ws.repos);
    expect(branch('app')).toBe('release');
    expect(branch('lib')).toBe('main');
  });

  it('Checkout Tag or Revision deja HEAD detached; una revisión inexistente no toca ningún repo', async () => {
    ws.git(ws.repo('app'), 'tag', 'v1');
    ws.git(ws.repo('lib'), 'tag', 'v1');
    ui.answer('showInputBox', 'v1');
    await actions.checkoutRevision(scope);
    expect([branch('app'), branch('lib')]).toEqual(['', '']);

    ws.git(ws.repo('app'), 'checkout', '-q', 'main');
    ws.git(ws.repo('lib'), 'checkout', '-q', 'main');
    ws.git(ws.repo('app'), 'tag', 'solo-app');
    await refresh();
    ui.answer('showInputBox', 'solo-app');
    await actions.checkoutRevision(scope);
    expect(branch('app')).toBe('main');
    expect(errors().at(-1)).toContain("revision 'solo-app' does not exist");
  });
});

describe('merge, rename y delete', () => {
  it('Merge en todos los repos (fast-forward)', async () => {
    branchWithCommit('feat', 'f.txt', 'f');
    await refresh();
    await actions.merge(scope, local('feat'));
    expect(read('app', 'f.txt')).toBe('f');
    expect(read('lib', 'f.txt')).toBe('f');
  });

  it('Merge con conflicto en un repo: sigue con los demás y ofrece resolverlos', async () => {
    branchWithCommit('feat', 'shared.txt', 'feat\n', [ws.repo('app')]);
    branchWithCommit('feat', 'f.txt', 'f', [ws.repo('lib')]);
    ws.write(ws.repo('app'), 'shared.txt', 'main\n');
    ws.git(ws.repo('app'), 'commit', '-qam', 'main cambia shared');
    await refresh();
    await actions.merge(scope, local('feat'));
    expect(ws.git(ws.repo('app'), 'diff', '--name-only', '--diff-filter=U')).toBe('shared.txt');
    expect(read('lib', 'f.txt')).toBe('f');
    expect(String(ui.calls('showWarningMessage').at(-1)?.[0])).toContain('left conflicts in 1 of 2 repositories');
  });

  it('Merge… con --squash: deja los cambios preparados sin commit', async () => {
    branchWithCommit('feat', 'f.txt', 'f', [ws.repo('app')]);
    await refresh();
    ui.answer('showQuickPick', (items: Array<{ value: string }>) => items.filter((i) => i.value === '--squash'));
    await actions.mergeWithOptions({ repos: [ws.repo('app')], label: 'app' }, local('feat'));
    expect(ws.git(ws.repo('app'), 'diff', '--cached', '--name-only')).toBe('f.txt');
    expect(ws.git(ws.repo('app'), 'log', '--format=%s', '-1')).toBe('init');
  });

  it('Merge…: opciones incompatibles avisan y vuelven a preguntar', async () => {
    branchWithCommit('feat', 'f.txt', 'f', [ws.repo('app')]);
    await refresh();
    ui.answer('showQuickPick', (items: Array<{ value: string }>) => items.filter((i) => i.value === '--squash' || i.value === '--no-ff'));
    ui.answer('showQuickPick', (items: Array<{ value: string }>) => items.filter((i) => i.value === '--no-ff'));
    await actions.mergeWithOptions({ repos: [ws.repo('app')], label: 'app' }, local('feat'));
    expect(String(ui.calls('showWarningMessage')[0]?.[0])).toContain('--squash cannot be combined');
    expect(ws.git(ws.repo('app'), 'log', '--format=%p', '-1').split(' ')).toHaveLength(2); // commit de merge
  });

  it('Rename en todos; si el nombre nuevo ya existe en uno, no se renombra en ninguno', async () => {
    branchWithCommit('vieja', 'v.txt', 'v');
    ui.answer('showInputBox', 'nueva');
    await actions.rename(scope, local('vieja'));
    expect(branches('app')).toEqual(['main', 'nueva']);
    expect(branches('lib')).toEqual(['main', 'nueva']);

    ws.git(ws.repo('lib'), 'branch', 'ocupada');
    ui.answer('showInputBox', 'ocupada');
    await actions.rename(scope, local('nueva'));
    expect(branches('app')).toEqual(['main', 'nueva']);
  });

  it('Delete: la rama actual no se borra; las no mergeadas solo con -D', async () => {
    branchWithCommit('sin-merge', 's.txt', 's', [ws.repo('app')]);
    ws.git(ws.repo('lib'), 'branch', 'sin-merge'); // en lib está mergeada (apunta a main)
    await refresh();

    ui.answer('showWarningMessage', (msg: string, opts: { detail: string }) => {
      expect(opts.detail).toContain('app: 1 commit(s) only in');
      return 'Delete Merged Only';
    });
    await actions.deleteLocal(scope, local('sin-merge'));
    expect(branches('lib')).toEqual(['main']);
    expect(branches('app')).toEqual(['main', 'sin-merge']);

    ui.answer('showWarningMessage', 'Delete and Force (-D) Unmerged');
    await actions.deleteLocal(scope, local('sin-merge'));
    expect(branches('app')).toEqual(['main']);

    await actions.deleteLocal(scope, local('main'));
    expect(errors().at(-1)).toContain("'main' cannot be deleted");
    expect(branches('app')).toEqual(['main']);
  });

  it('Delete de una rama remota: confirma y hace push --delete', async () => {
    const other = ws.addOrigin(ws.repo('app'));
    execFileSync('git', ['push', '-q', 'origin', 'HEAD:borrar'], { cwd: other });
    const app = { repos: [ws.repo('app')], label: 'app' };
    const ref = { type: 'remote' as const, remote: 'origin', name: 'borrar', full: 'origin/borrar' };
    ui.answer('showWarningMessage', undefined);
    await actions.deleteRemote(app, ref);
    expect(execFileSync('git', ['ls-remote', '--heads', 'origin'], { cwd: other, encoding: 'utf8' })).toContain('borrar');
    ui.answer('showWarningMessage', 'Delete from Remote');
    await actions.deleteRemote(app, ref);
    expect(execFileSync('git', ['ls-remote', '--heads', 'origin'], { cwd: other, encoding: 'utf8' })).not.toContain('borrar');
  });
});

describe('Update Project', () => {
  it('trae lo nuevo del remoto en cada repo, omite los que no tienen upstream y ofrece View Updates', async () => {
    const other = ws.addOrigin(ws.repo('app'));
    writeFileSync(path.join(other, 'nuevo.txt'), 'n');
    execFileSync('git', ['add', '-A'], { cwd: other });
    execFileSync('git', ['commit', '-qm', 'remoto'], { cwd: other });
    execFileSync('git', ['push', '-q'], { cwd: other });
    await refresh();

    ui.config.set('multigit.update.method', 'merge');
    ui.answer('showInformationMessage', 'View Updates');
    await actions.updateProject(scope);

    expect(read('app', 'nuevo.txt')).toBe('n');
    expect(String(ui.calls('showInformationMessage')[0]?.[0])).toContain('project updated in 1 repositories');
    await new Promise((r) => setTimeout(r, 0));
    expect(updates).toHaveLength(1);
    expect(updates[0]![0]!.repo.name).toBe('app');
  });

  it('pregunta Merge o Rebase y "Always Rebase" lo guarda en el ajuste', async () => {
    ws.addOrigin(ws.repo('app'));
    await refresh();
    ui.answer('showQuickPick', (items: Array<{ label: string }>) => items.find((i) => i.label === 'Always Rebase'));
    await actions.updateProject({ repos: [ws.repo('app')], label: 'app' });
    expect(ui.config.get('multigit.update.method')).toBe('rebase');
  });

  it('cancelar la pregunta no hace nada', async () => {
    ui.answer('showQuickPick', undefined);
    await actions.updateProject(scope);
    expect(ui.calls('withProgress')).toEqual([]);
  });
});
