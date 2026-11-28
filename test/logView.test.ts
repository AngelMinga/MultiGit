// LogView (el host del Git Log) con git real y un webview simulado: qué envía al React (repos, filas,
// detalles) y qué hace con sus mensajes (filtros, acciones sobre commits y ramas, errores).
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HostMessage, LogFilters, LogRow, WebviewMessage } from '../src/webview/protocol';
import { EMPTY_FILTERS } from '../src/git/log';
import { LogView } from '../src/webview/LogView';
import { EventEmitter, Uri, ui } from './mocks/vscode';
import { createWorkspace, isolateGit, type TestWorkspace } from './helpers/workspace';

let ws: TestWorkspace;
let log: LogView;
let sent: HostMessage[];
let receive: EventEmitter<unknown>;
let view: { visible: boolean };
const branchActions = { checkout: vi.fn(), checkoutRef: vi.fn(), merge: vi.fn(), deleteLocal: vi.fn(), newBranch: vi.fn() };

beforeAll(isolateGit);
beforeEach(async () => {
  ui.reset();
  Object.values(branchActions).forEach((f) => f.mockReset());
  process.env.GIT_AUTHOR_DATE = process.env.GIT_COMMITTER_DATE = '2024-01-01T10:00:00';
  ws = await createWorkspace({ app: { 'a.txt': '1\n' }, lib: { 'l.txt': '1\n' } });
  delete process.env.GIT_AUTHOR_DATE;
  delete process.env.GIT_COMMITTER_DATE;
  // Fechas fijas: el log mezcla los repos por fecha.
  commitAt('app', 'a.txt', '2\n', 'app: segundo', '2024-01-02T10:00:00');
  commitAt('lib', 'l.txt', '2\n', 'lib: segundo', '2024-01-03T10:00:00');
  commitAt('app', 'a.txt', '3\n', 'app: tercero', '2024-01-04T10:00:00');
  ws.git(ws.repo('app'), 'tag', 'v1');
  await ws.manager.refreshStatusesNow();

  sent = [];
  receive = new EventEmitter();
  view = {
    visible: true,
    webview: {
      options: {},
      html: '',
      cspSource: 'test',
      asWebviewUri: (u: unknown) => u,
      postMessage: async (m: HostMessage) => void sent.push(m),
      onDidReceiveMessage: receive.event,
    },
    onDidChangeVisibility: new EventEmitter().event,
    onDidDispose: new EventEmitter().event,
  } as never;
  log = new LogView(Uri.file(ws.base) as never, ws.manager, branchActions as never);
  log.resolveWebviewView(view as never);
});
afterEach(() => {
  log.dispose();
  ws.dispose();
});

function commitAt(repo: string, file: string, content: string, message: string, date: string) {
  ws.write(ws.repo(repo), file, content);
  ws.git(ws.repo(repo), 'add', '-A');
  process.env.GIT_AUTHOR_DATE = process.env.GIT_COMMITTER_DATE = date;
  try {
    ws.git(ws.repo(repo), 'commit', '-qm', message);
  } finally {
    delete process.env.GIT_AUTHOR_DATE;
    delete process.env.GIT_COMMITTER_DATE;
  }
}

/** Mensaje del React al host; espera a que termine lo que dispara. */
async function send(message: WebviewMessage): Promise<void> {
  receive.fire(message);
  // onMessage es async y no se espera desde el evento: se deja correr hasta que no queden tareas.
  for (let i = 0; i < 50; i++) await new Promise((r) => setTimeout(r, 5));
}
const of = <T extends HostMessage['type']>(type: T) => sent.filter((m): m is Extract<HostMessage, { type: T }> => m.type === type);
const lastRows = (): LogRow[] => of('log/rows').at(-1)!.payload.rows;
const subjects = () => lastRows().map((r) => r.subject);
const hashOf = (repo: string, rev = 'HEAD') => ws.git(ws.repo(repo), 'rev-parse', rev);
const filters = (f: Partial<LogFilters>) => send({ type: 'log/setFilters', payload: { ...EMPTY_FILTERS, ...f } as LogFilters });

describe('LogView', () => {
  it('al estar listo envía los repos (rama, tags, color) y el log mezclado por fecha', async () => {
    await send({ type: 'ready', payload: {} });
    const init = of('log/init')[0]!.payload;
    expect(init.repos.map((r) => [r.name, r.current, r.colorIndex])).toEqual([
      ['app', 'main', 0],
      ['lib', 'main', 1],
    ]);
    expect(init.repos[0]!.tags).toEqual(['v1']);
    expect(init.me).toEqual({ name: '', email: '' });
    expect(subjects()).toEqual(['app: tercero', 'lib: segundo', 'app: segundo', 'init', 'init']);
    expect(lastRows()[0]!.refs.some((r) => r.name === 'v1')).toBe(true);
    // "Cargando" se apaga al final.
    expect(of('log/loading').at(-1)!.payload.loading).toBe(false);
  });

  it('filtros: texto, repo y rama', async () => {
    await send({ type: 'ready', payload: {} });
    await filters({ text: 'segundo' });
    expect(subjects()).toEqual(['lib: segundo', 'app: segundo']);
    await filters({ repoIds: [ws.repo('lib').root] });
    expect(subjects()).toEqual(['lib: segundo', 'init']);
    ws.git(ws.repo('app'), 'branch', 'vieja', 'HEAD~1');
    await send({ type: 'log/refresh', payload: {} });
    await filters({ branch: 'vieja' });
    expect(subjects()).toEqual(['app: segundo', 'init']); // lib no tiene esa rama
  });

  it('buscar por hash encuentra el commit en su repo; un hash que no existe se busca como texto', async () => {
    await send({ type: 'ready', payload: {} });
    const hash = hashOf('lib').slice(0, 8);
    await filters({ text: hash });
    expect(lastRows().map((r) => [r.subject, r.repoId])).toEqual([['lib: segundo', ws.repo('lib').root]]);
    await filters({ text: 'deadbeef' });
    expect(subjects()).toEqual([]);
  });

  it('elegir un commit envía sus detalles: archivos, ramas que lo contienen y si está en HEAD', async () => {
    await send({ type: 'ready', payload: {} });
    await send({ type: 'log/select', payload: { repoId: ws.repo('app').root, hash: hashOf('app') } });
    const details = of('log/details')[0]!.payload;
    expect(details.files.map((f) => [f.status, f.path])).toEqual([['M', 'a.txt']]);
    expect(details.branches).toContain('main');
    expect(details.inHead).toBe(true);
  });

  it('Copy Hash copia el hash completo', async () => {
    await send({ type: 'ready', payload: {} });
    await send({ type: 'log/action', payload: { action: 'copyHash', repoId: ws.repo('app').root, hash: hashOf('app') } });
    expect(ui.clipboard).toBe(hashOf('app'));
  });

  it('Reset --hard: elige modo, avisa de lo que se pierde y mueve la rama', async () => {
    await send({ type: 'ready', payload: {} });
    const target = hashOf('app', 'HEAD~2');
    ui.answer('showQuickPick', (items: Array<{ mode: string }>) => items.find((i) => i.mode === 'hard'));
    ui.answer('showWarningMessage', (_m: string, opts: { detail: string }, button: string) => {
      expect(opts.detail).toContain('2 commit(s) will leave the branch');
      return button;
    });
    await send({ type: 'log/action', payload: { action: 'reset', repoId: ws.repo('app').root, hash: target } });
    expect(hashOf('app')).toBe(target);
    expect(of('log/rows').length).toBeGreaterThan(1); // el log se recarga
  });

  it('Undo Commit: la rama vuelve atrás, los cambios quedan preparados y el mensaje va a la caja de commit', async () => {
    await send({ type: 'ready', payload: {} });
    const head = hashOf('app');
    ui.answer('showWarningMessage', 'Undo Commit');
    await send({ type: 'log/action', payload: { action: 'undoCommit', repoId: ws.repo('app').root, hash: head } });
    expect(ws.git(ws.repo('app'), 'log', '-1', '--format=%s')).toBe('app: segundo');
    expect(ws.git(ws.repo('app'), 'diff', '--cached', '--name-only')).toBe('a.txt');
    expect(ui.calls('executeCommand')).toContainEqual(['multigit.commit.prefill', 'app: tercero']);
  });

  it('Drop Commit de uno intermedio: lo quita y rehace los siguientes', async () => {
    commitAt('app', 'b.txt', 'b\n', 'app: cuarto', '2024-01-05T10:00:00');
    await ws.manager.refreshStatusesNow();
    await send({ type: 'ready', payload: {} });
    ui.answer('showWarningMessage', 'Drop Commit');
    await send({ type: 'log/action', payload: { action: 'drop', repoId: ws.repo('app').root, hash: hashOf('app', 'HEAD~1') } });
    expect(ws.git(ws.repo('app'), 'log', '--format=%s').split('\n')).toEqual(['app: cuarto', 'app: segundo', 'init']);
  });

  it('no deja reescribir un commit que no está en la rama actual', async () => {
    ws.git(ws.repo('app'), 'checkout', '-q', '-b', 'otra', 'HEAD~1');
    commitAt('app', 'o.txt', 'o\n', 'app: otra', '2024-01-06T10:00:00');
    ws.git(ws.repo('app'), 'checkout', '-q', 'main');
    await ws.manager.refreshStatusesNow();
    await send({ type: 'ready', payload: {} });
    const before = hashOf('app');
    await send({ type: 'log/action', payload: { action: 'drop', repoId: ws.repo('app').root, hash: hashOf('app', 'otra') } });
    expect(String(ui.calls('showWarningMessage')[0]?.[0])).toContain('this cannot be done on');
    expect(hashOf('app')).toBe(before);
  });

  it('Cherry-pick exige el repo limpio', async () => {
    ws.git(ws.repo('app'), 'checkout', '-q', '-b', 'otra', 'HEAD~2');
    await ws.manager.refreshStatusesNow();
    await send({ type: 'ready', payload: {} });
    ws.write(ws.repo('app'), 'a.txt', 'sucio\n');
    await ws.manager.refreshStatusesNow();
    await send({ type: 'log/action', payload: { action: 'cherryPick', repoId: ws.repo('app').root, hash: hashOf('app', 'main') } });
    expect(ws.git(ws.repo('app'), 'log', '-1', '--format=%s')).toBe('init');
    expect(ui.calls('showErrorMessage')).toHaveLength(1);
  });

  it('acciones de rama: delegan en BranchActions con los repos que tienen esa rama', async () => {
    ws.git(ws.repo('lib'), 'branch', 'solo-lib');
    await send({ type: 'ready', payload: {} });
    await send({ type: 'log/branchAction', payload: { action: 'checkout', branch: 'solo-lib', repoIds: [] } });
    expect(branchActions.checkout).toHaveBeenCalledWith({ repos: [ws.repo('lib')], label: 'lib' }, { type: 'local', name: 'solo-lib' });
    await send({ type: 'log/branchAction', payload: { action: 'checkout', branch: 'refs/tags/v1', repoIds: [] } });
    expect(branchActions.checkoutRef).toHaveBeenCalledWith({ repos: [ws.repo('app')], label: 'app' }, 'refs/tags/v1');
    await send({ type: 'log/branchAction', payload: { action: 'merge', branch: 'no-existe', repoIds: [] } });
    expect(branchActions.merge).not.toHaveBeenCalled();
  });

  it('Navigate to Branch Head: selecciona el commit; si no existe, avisa', async () => {
    await send({ type: 'ready', payload: {} });
    await send({ type: 'log/resolveRef', payload: { ref: 'v1', repoIds: [] } });
    expect(of('log/reveal')[0]!.payload).toEqual({ repoId: ws.repo('app').root, hash: hashOf('app') });
    await send({ type: 'log/resolveRef', payload: { ref: 'nada', repoIds: [] } });
    expect(of('error').at(-1)!.payload.message).toContain("'nada' was not found");
  });

  it('un error de git llega al webview como mensaje de error (no rompe la vista)', async () => {
    await send({ type: 'ready', payload: {} });
    await send({ type: 'log/select', payload: { repoId: ws.repo('app').root, hash: '0000000000000000000000000000000000000000' } });
    expect(of('error')).toHaveLength(1);
  });

  it('se recarga cuando cambia HEAD, no por cualquier aviso', async () => {
    await send({ type: 'ready', payload: {} });
    const inits = () => of('log/init').length;
    await ws.manager.refreshStatusesNow();
    await send({ type: 'log/loadMore', payload: { generation: -1 } }); // deja pasar el tiempo
    expect(inits()).toBe(1);
    commitAt('lib', 'l.txt', '3\n', 'lib: tercero', '2024-01-07T10:00:00');
    await ws.manager.refreshStatusesNow();
    await send({ type: 'log/loadMore', payload: { generation: -1 } });
    expect(inits()).toBe(2);
    expect(subjects()[0]).toBe('lib: tercero');
  });

  it('oculto no recarga: lo hace al volver a verse', async () => {
    await send({ type: 'ready', payload: {} });
    view.visible = false;
    commitAt('lib', 'l.txt', '3\n', 'lib: tercero', '2024-01-07T10:00:00');
    await ws.manager.refreshStatusesNow();
    await send({ type: 'log/loadMore', payload: { generation: -1 } });
    expect(of('log/init')).toHaveLength(1);
  });
});
