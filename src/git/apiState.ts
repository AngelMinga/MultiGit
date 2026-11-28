// vscode.git dispara `state.onDidChange` tras CADA lectura de estado, aunque no cambie nada. Lee el
// estado cada vez que algo se escribe en el workspace (un build de Flutter o Gradle escribe miles de
// archivos), así que sin filtro MultiGit relanzaba sus propios `git status` y refrescaba todas sus
// vistas sin motivo. Aquí solo pasa el aviso cuando cambia lo que MultiGit muestra.
import type { GitChange, GitRepositoryState } from './vscodeGit';

/** Si el estado sigue igual, igual se deja pasar un aviso cada tanto (por lo que vscode.git no refleja). */
export const MAX_QUIET_MS = 60_000;

const changes = (list: readonly GitChange[] | undefined): string =>
  (list ?? []).map((c) => `${c.status}:${c.uri.fsPath}`).join('\n');

/** Huella de todo lo que MultiGit lee del repo: rama y ↑/↓, refs, remotos, operación y cambios. */
export function stateFingerprint(state: GitRepositoryState): string {
  const h = state.HEAD;
  return [
    h ? `${h.name ?? ''}@${h.commit ?? ''}>${h.upstream ? `${h.upstream.remote}/${h.upstream.name}` : ''}+${h.ahead ?? ''}-${h.behind ?? ''}` : '',
    (state.refs ?? []).map((r) => `${r.type}:${r.name ?? ''}:${r.commit ?? ''}`).join(','),
    (state.remotes ?? []).map((r) => `${r.name}=${r.fetchUrl ?? ''}|${r.pushUrl ?? ''}`).join(','),
    state.rebaseCommit?.hash ?? '',
    changes(state.mergeChanges),
    changes(state.indexChanges),
    changes(state.workingTreeChanges),
    changes(state.untrackedChanges),
  ].join('\u0000');
}

/**
 * Listener para `state.onDidChange` que solo llama a `onChange` si la huella cambió desde el último
 * aviso que pasó (o si pasaron `maxQuietMs` desde entonces).
 */
export function onRealStateChange(
  state: GitRepositoryState,
  onChange: () => void,
  now: () => number = Date.now,
  maxQuietMs = MAX_QUIET_MS,
): () => void {
  let last = stateFingerprint(state);
  let lastAt = now();
  return () => {
    const next = stateFingerprint(state);
    const t = now();
    if (next === last && t - lastAt < maxQuietMs) return;
    last = next;
    lastAt = t;
    onChange();
  };
}
