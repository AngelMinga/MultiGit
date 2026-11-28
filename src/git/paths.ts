// Rutas del sistema (sin `vscode`, para los tests).
import * as path from 'node:path';

type PathApi = Pick<typeof path, 'relative' | 'isAbsolute' | 'sep'>;

/**
 * ¿`file` está dentro de `dir` (o es `dir`)? No basta con mirar si la ruta relativa empieza por `..`:
 * en Windows, un archivo de otra unidad (D:\… con el repo en C:\) da una ruta absoluta, y un archivo
 * llamado `..algo` sí está dentro. `p` permite probar con `path.win32` desde cualquier sistema.
 */
export function isWithin(dir: string, file: string, p: PathApi = path): boolean {
  const rel = p.relative(dir, file);
  return rel !== '..' && !rel.startsWith(`..${p.sep}`) && !p.isAbsolute(rel);
}
