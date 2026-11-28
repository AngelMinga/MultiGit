import { describe, expect, it, vi } from 'vitest';
import { MAX_QUIET_MS, onRealStateChange, stateFingerprint } from '../src/git/apiState';
import type { GitChange, GitRepositoryState } from '../src/git/vscodeGit';

type Mutable = { -readonly [K in keyof GitRepositoryState]: GitRepositoryState[K] };

const change = (path: string, status = 5): GitChange => ({ uri: { fsPath: path } as GitChange['uri'], status });

function makeState(): Mutable {
  return {
    onDidChange: (() => ({ dispose() {} })) as unknown as GitRepositoryState['onDidChange'],
    HEAD: { name: 'main', commit: 'aaa', upstream: { remote: 'origin', name: 'main' }, ahead: 0, behind: 0 },
    refs: [{ type: 0, name: 'main', commit: 'aaa' }, { type: 1, name: 'origin/main', commit: 'aaa' }],
    remotes: [{ name: 'origin', fetchUrl: 'git@x:y.git', pushUrl: 'git@x:y.git' }],
    workingTreeChanges: [change('/r/a.dart')],
    indexChanges: [],
    mergeChanges: [],
    untrackedChanges: [],
  };
}

describe('stateFingerprint', () => {
  it('es igual para el mismo estado', () => {
    expect(stateFingerprint(makeState())).toBe(stateFingerprint(makeState()));
  });

  it.each<[string, (s: Mutable) => void]>([
    ['commit nuevo', (s) => { s.HEAD = { ...s.HEAD, commit: 'bbb' }; }],
    ['cambio de rama', (s) => { s.HEAD = { ...s.HEAD, name: 'dev' }; }],
    ['↓ tras un fetch', (s) => { s.HEAD = { ...s.HEAD, behind: 2 }; }],
    ['rama remota movida', (s) => { s.refs = [s.refs![0]!, { type: 1, name: 'origin/main', commit: 'ccc' }]; }],
    ['tag nuevo', (s) => { s.refs = [...s.refs!, { type: 2, name: 'v1', commit: 'aaa' }]; }],
    ['remoto nuevo', (s) => { s.remotes = [...s.remotes!, { name: 'upstream' }]; }],
    ['rebase en curso', (s) => { s.rebaseCommit = { hash: 'ddd' }; }],
    ['conflicto', (s) => { s.mergeChanges = [change('/r/a.dart', 16)]; }],
    ['archivo preparado', (s) => { s.indexChanges = [change('/r/a.dart', 0)]; }],
    ['otro archivo modificado', (s) => { s.workingTreeChanges = [...s.workingTreeChanges!, change('/r/b.dart')]; }],
    ['estado de archivo distinto', (s) => { s.workingTreeChanges = [change('/r/a.dart', 6)]; }],
    ['sin versionar nuevo', (s) => { s.untrackedChanges = [change('/r/c.dart', 7)]; }],
  ])('cambia con: %s', (_name, mutate) => {
    const s = makeState();
    const before = stateFingerprint(s);
    mutate(s);
    expect(stateFingerprint(s)).not.toBe(before);
  });

  it('tolera campos ausentes (vscode.git antiguo)', () => {
    expect(() => stateFingerprint({ onDidChange: makeState().onDidChange })).not.toThrow();
  });
});

describe('onRealStateChange', () => {
  it('ignora avisos repetidos con el mismo estado y pasa los cambios reales', () => {
    const s = makeState();
    const onChange = vi.fn();
    let t = 0;
    const listener = onRealStateChange(s, onChange, () => t);
    for (let i = 0; i < 50; i++) { t += 100; listener(); } // ráfaga de un build: nada cambia
    expect(onChange).not.toHaveBeenCalled();
    s.HEAD = { ...s.HEAD, commit: 'bbb' };
    listener();
    expect(onChange).toHaveBeenCalledTimes(1);
    listener();
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('deja pasar un aviso si el estado no cambió en MAX_QUIET_MS', () => {
    const s = makeState();
    const onChange = vi.fn();
    let t = 0;
    const listener = onRealStateChange(s, onChange, () => t);
    t = MAX_QUIET_MS - 1;
    listener();
    expect(onChange).not.toHaveBeenCalled();
    t = MAX_QUIET_MS;
    listener();
    expect(onChange).toHaveBeenCalledTimes(1);
    t += 10;
    listener();
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});
