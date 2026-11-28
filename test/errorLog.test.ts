// Errores tolerados: van al canal MultiGit en vez de perderse. Incluye el caso de Smart Checkout que
// antes dejaba los cambios del usuario en un stash sin decirlo.
import { execFileSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { rmSync } from 'node:fs';
import * as path from 'node:path';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { describeError, logError, logged, setLogSink } from '../src/log';
import { ChangesTree } from '../src/views/ChangesTree';
import { MemoryMemento } from './mocks/vscode';
import { createWorkspace, isolateGit, type TestWorkspace } from './helpers/workspace';

let lines: string[];
beforeAll(isolateGit);
beforeEach(() => {
  lines = [];
  setLogSink({ warn: (m) => lines.push(m) });
});
afterEach(() => setLogSink(undefined));

describe('log de errores tolerados', () => {
  it('apunta dónde, en qué repo y el mensaje', () => {
    logError('Changes', 'app', new Error('fatal: not a git repository\n'));
    logError('Watchers', undefined, 'sin .git');
    expect(lines).toEqual(['[Changes] app: fatal: not a git repository', '[Watchers] sin .git']);
  });

  it('logged() para .catch: apunta y devuelve el valor de reserva', async () => {
    const value = await Promise.reject(new Error('boom')).catch(logged('Stashes', 'lib', [] as string[]));
    expect(value).toEqual([]);
    expect(lines).toEqual(['[Stashes] lib: boom']);
  });

  it('sin canal conectado no falla', () => {
    setLogSink(undefined);
    expect(() => logError('X', 'y', new Error('z'))).not.toThrow();
  });

  it('describeError: Error, texto y otros', () => {
    expect(describeError(new TypeError(''))).toBe('TypeError');
    expect(describeError(42)).toBe('42');
  });
});

describe('con git real', () => {
  let ws: TestWorkspace;
  beforeEach(async () => {
    ws = await createWorkspace({ app: { 'a.txt': 'a\n' }, lib: { 'l.txt': 'l\n' } });
  });
  afterEach(() => ws.dispose());

  it('Changes: el repo que no se puede leer queda apuntado (y los demás se ven)', async () => {
    ws.write(ws.repo('app'), 'a.txt', 'x\n');
    rmSync(path.join(ws.repo('lib').root, '.git'), { recursive: true, force: true });
    const tree = new ChangesTree(ws.manager, new MemoryMemento());
    await tree.refresh();
    expect(tree.trackedFiles.map((r) => r.repo.name)).toEqual(['app']);
    expect(lines.some((l) => l.startsWith('[Changes] lib:'))).toBe(true);
    tree.dispose();
  });

  it('Smart Checkout: si el checkout falla y los cambios no se pueden devolver, dice en qué stash están', async () => {
    const app = ws.repo('app');
    ws.write(app, 'a.txt', 'mío\n');
    ws.write(app, 'nuevo.txt', 'mío\n'); // sin versionar: entra en el stash (--include-untracked)
    const failingCheckout = async () => {
      // El checkout "deja" un archivo con el mismo nombre que uno del stash: el pop no puede devolverlo.
      writeFileSync(path.join(app.root, 'nuevo.txt'), 'estorbo\n');
      throw new Error('checkout falló');
    };
    await expect(app.git.smartCheckout('dev', failingCheckout)).rejects.toThrow(/checkout falló.*your changes are kept in the stash "MultiGit smart checkout/);
    // Los cambios siguen a salvo en el stash.
    expect(ws.git(app, 'stash', 'list')).toContain('MultiGit smart checkout');
  });

  it('Smart Checkout: si el checkout falla pero los cambios vuelven, solo el error del checkout', async () => {
    const app = ws.repo('app');
    ws.write(app, 'a.txt', 'mío\n');
    await expect(
      app.git.smartCheckout('dev', async () => {
        throw new Error('checkout falló');
      }),
    ).rejects.toThrow(/^checkout falló$/);
    expect(ws.git(app, 'stash', 'list')).toBe('');
    expect(existsSync(path.join(app.root, 'a.txt'))).toBe(true);
    expect(execFileSync('git', ['diff', '--name-only'], { cwd: app.root, encoding: 'utf8' }).trim()).toBe('a.txt');
  });
});
