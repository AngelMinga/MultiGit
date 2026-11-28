// Workspace de prueba con repos git reales en una carpeta temporal y un RepoManager mínimo encima
// (lo que usan las vistas y acciones: `all`, `colorIdOf`, `refreshStatusesNow`, `onDidChange`).
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import * as path from 'node:path';
import { GitService } from '../../src/git/GitService';
import type { Repo, RepoManager } from '../../src/git/RepoManager';
import { EventEmitter } from '../mocks/vscode';

export interface TestWorkspace {
  base: string;
  repos: Repo[];
  manager: RepoManager;
  repo(name: string): Repo;
  write(repo: Repo, file: string, content: string): void;
  git(repo: Repo, ...args: string[]): string;
  /** Crea un `origin` bare para el repo, sube `main` con upstream y devuelve un clon "de otro" para empujar commits. */
  addOrigin(repo: Repo): string;
  dispose(): void;
}

/** Git sin configuración del usuario, con autor fijo. Llamar una vez antes de crear workspaces. */
export function isolateGit(): void {
  process.env.GIT_CONFIG_GLOBAL = '/dev/null';
  process.env.GIT_CONFIG_NOSYSTEM = '1';
  process.env.GIT_AUTHOR_NAME = process.env.GIT_COMMITTER_NAME = 'Test';
  process.env.GIT_AUTHOR_EMAIL = process.env.GIT_COMMITTER_EMAIL = 'test@example.com';
}

/** Crea un repo por entrada (`nombre → archivos del primer commit`) en la rama `main`. */
export async function createWorkspace(spec: Record<string, Record<string, string>>): Promise<TestWorkspace> {
  const base = mkdtempSync(path.join(tmpdir(), 'multigit-ws-'));
  const repos: Repo[] = Object.entries(spec).map(([name, files], i) => {
    const root = path.join(base, name);
    execFileSync('git', ['init', '-q', '-b', 'main', root]);
    for (const [f, content] of Object.entries(files)) {
      mkdirSync(path.dirname(path.join(root, f)), { recursive: true });
      writeFileSync(path.join(root, f), content);
    }
    execFileSync('git', ['add', '-A'], { cwd: root });
    execFileSync('git', ['commit', '-q', '--allow-empty', '-m', 'init'], { cwd: root });
    return { git: new GitService(root), name, root, colorIndex: i };
  });
  const changed = new EventEmitter<void>();
  const readStatuses = async (list: readonly Repo[]) => {
    await Promise.all(list.map(async (r) => (r.status = await r.git.getStatus())));
  };
  await readStatuses(repos);
  const manager = {
    get all() {
      return repos;
    },
    colorIdOf: (repo: Repo) => `multigit.repo${repo.colorIndex}`,
    refreshStatusesNow: async (list: readonly Repo[] = repos) => {
      await readStatuses(list);
      changed.fire();
    },
    refresh: async () => {
      await readStatuses(repos);
      changed.fire();
    },
    onDidChange: changed.event,
    favoriteBranches: [] as string[],
  } as unknown as RepoManager;

  return {
    base,
    repos,
    manager,
    repo: (name) => repos.find((r) => r.name === name)!,
    write: (repo, file, content) => {
      mkdirSync(path.dirname(path.join(repo.root, file)), { recursive: true });
      writeFileSync(path.join(repo.root, file), content);
    },
    git: (repo, ...args) => execFileSync('git', args, { cwd: repo.root, encoding: 'utf8' }).trim(),
    addOrigin: (repo) => {
      const bare = path.join(base, `${repo.name}-origin.git`);
      execFileSync('git', ['init', '-q', '--bare', '-b', 'main', bare]);
      execFileSync('git', ['remote', 'add', 'origin', bare], { cwd: repo.root });
      execFileSync('git', ['push', '-q', '-u', 'origin', 'main'], { cwd: repo.root });
      const other = path.join(base, `${repo.name}-other`);
      execFileSync('git', ['clone', '-q', bare, other]);
      return other;
    },
    dispose: () => rmSync(base, { recursive: true, force: true }),
  };
}
