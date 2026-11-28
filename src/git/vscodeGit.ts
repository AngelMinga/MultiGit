// Subconjunto mínimo de la API pública de la extensión integrada `vscode.git` (getAPI(1)).
// Solo declaramos lo que usamos; la definición completa está en
// https://github.com/microsoft/vscode/blob/main/extensions/git/src/api/git.d.ts (MIT).
import type { Event, Uri } from 'vscode';

export type APIState = 'uninitialized' | 'initialized';

export interface GitUpstream {
  readonly remote: string;
  readonly name: string;
}

export interface GitBranch {
  readonly name?: string;
  readonly commit?: string;
  readonly upstream?: GitUpstream;
  readonly ahead?: number;
  readonly behind?: number;
}

export interface GitRef {
  /** 0 = head, 1 = remote head, 2 = tag. */
  readonly type: number;
  readonly name?: string;
  readonly commit?: string;
}

export interface GitRemote {
  readonly name: string;
  readonly fetchUrl?: string;
  readonly pushUrl?: string;
}

export interface GitChange {
  readonly uri: Uri;
  readonly status: number;
}

/** Los campos de datos son opcionales: versiones viejas de vscode.git pueden no tener alguno. */
export interface GitRepositoryState {
  readonly onDidChange: Event<void>;
  readonly HEAD?: GitBranch;
  readonly refs?: readonly GitRef[];
  readonly remotes?: readonly GitRemote[];
  readonly rebaseCommit?: { readonly hash: string };
  readonly mergeChanges?: readonly GitChange[];
  readonly indexChanges?: readonly GitChange[];
  readonly workingTreeChanges?: readonly GitChange[];
  readonly untrackedChanges?: readonly GitChange[];
}

export interface GitRepository {
  readonly rootUri: Uri;
  readonly state: GitRepositoryState;
}

export interface GitAPI {
  readonly state: APIState;
  readonly onDidChangeState: Event<APIState>;
  readonly git: { readonly path: string };
  readonly repositories: GitRepository[];
  readonly onDidOpenRepository: Event<GitRepository>;
  readonly onDidCloseRepository: Event<GitRepository>;
}

export interface GitExtension {
  readonly enabled: boolean;
  readonly onDidChangeEnablement: Event<boolean>;
  getAPI(version: 1): GitAPI;
}
