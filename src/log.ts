// Errores que MultiGit tolera (la vista sigue con lo que tiene) pero que no deben perderse: van al canal
// de salida "MultiGit" (View → Output → MultiGit). Sin `vscode`, para que lo usen los módulos puros y
// los tests; la extensión conecta el canal al activarse.
//
//   await repo.git.listStashes().catch(logged('Stashes', repo.name, []))
//   } catch (error) { logError('Changes', repo.name, error); }

interface Sink {
  warn(message: string): void;
}

let sink: Sink | undefined;

/** Conecta el canal de salida (la extensión, al activarse). `undefined` lo desconecta. */
export function setLogSink(next: Sink | undefined): void {
  sink = next;
}

/** Texto de un error (el `stderr` de git ya viene en el mensaje de GitError). */
export function describeError(error: unknown): string {
  if (error instanceof Error) return error.message.trim() || error.name;
  return String(error);
}

/** Apunta un error tolerado: dónde (vista o acción), en qué repo y qué pasó. */
export function logError(where: string, repo: string | undefined, error: unknown): void {
  sink?.warn(`[${where}]${repo ? ` ${repo}:` : ''} ${describeError(error)}`);
}

/** Para `.catch(...)`: apunta el error y devuelve `fallback`. */
export function logged<T>(where: string, repo: string | undefined, fallback: T): (error: unknown) => T {
  return (error) => {
    logError(where, repo, error);
    return fallback;
  };
}
