// Commit Checks: un "TODO" dentro de una cadena es texto (no una tarea pendiente); en comentarios y en
// código sí avisa. Conflictos y secretos se siguen buscando en la línea tal cual.
import { writeFileSync } from 'node:fs';
import * as path from 'node:path';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { blankStrings } from '../src/git/sourceStrings';
import { runCommitChecks } from '../src/views/commitChecks';
import { createWorkspace, isolateGit, type TestWorkspace } from './helpers/workspace';
import { ui } from './mocks/vscode';

/** Líneas de `source` (en `file`) donde queda un TODO fuera de las cadenas. */
const todoLines = (file: string, source: string) =>
  blankStrings(source, file)!
    .map((l, i) => (/\bTODO\b/.test(l) ? i + 1 : 0))
    .filter(Boolean);

// El caso que lo motivó (react-props-doc/RouteGenerator.kt): plantilla en una cadena multilínea.
const KOTLIN = `
    private fun pageText(component: String) = """
        |const $component = () => {
        |	return (
        |		<div>
        |			{/* TODO: $component */}
        |		</div>
        |	)
        |}
        |""".trimMargin()

    // TODO: revisar los slots
    fun later(): Nothing = TODO("sin implementar")
    val s = "TODO en una cadena normal"
    /* bloque con TODO */
`;

describe('blankStrings', () => {
  it('Kotlin: ignora los TODO de las cadenas ("""…""" y "…"); avisa de los de comentarios y de TODO()', () => {
    expect(todoLines('RouteGenerator.kt', KOTLIN)).toEqual([12, 13, 15]);
  });

  it('las columnas no se mueven y las comillas y el código se conservan', () => {
    const [line] = blankStrings('val a = "TODO" + b // fin', 'a.kt')!;
    expect(line).toBe('val a = "    " + b // fin');
  });

  it('JS/TS: comillas simples, dobles y plantillas `…` de varias líneas', () => {
    const src = ["const a = 'TODO';", 'const b = "TODO";', 'const c = `', '  TODO dentro', '`; // TODO real', '/* TODO */'].join('\n');
    expect(todoLines('x.ts', src)).toEqual([5, 6]);
  });

  it('una comilla escapada no cierra la cadena', () => {
    expect(todoLines('x.js', String.raw`const a = "dice \"TODO\" aquí"; // ok`)).toEqual([]);
  });

  it('una cadena sin cerrar termina con la línea (no oculta el resto del archivo)', () => {
    expect(todoLines('x.java', ['String a = "sin cerrar', '// TODO siguiente línea'].join('\n'))).toEqual([2]);
  });

  it('un apóstrofo en un comentario no abre una cadena', () => {
    expect(todoLines('x.kt', ["// it's fine", 'fun f() = TODO()'].join('\n'))).toEqual([2]);
  });

  it('Python: """docstring""" y # comentarios', () => {
    const src = ['def f():', '    """TODO en el docstring"""', '    # TODO de verdad', "    x = 'TODO'"].join('\n');
    expect(todoLines('a.py', src)).toEqual([3]);
  });

  it('Go: `raw` de varias líneas', () => {
    expect(todoLines('a.go', ['s := `', 'TODO', '` // TODO'].join('\n'))).toEqual([3]);
  });

  it('CRLF: mismas líneas', () => {
    expect(todoLines('a.ts', 'const a = "TODO";\r\n// TODO\r\n')).toEqual([2]);
  });

  it('lenguaje desconocido: no se toca (se avisa como siempre)', () => {
    expect(blankStrings('"TODO"', 'notas.md')).toBeUndefined();
    expect(blankStrings('x', 'Makefile')).toBeUndefined();
  });
});

describe('Commit Checks con git real', () => {
  let ws: TestWorkspace;
  beforeAll(isolateGit);
  beforeEach(async () => {
    ui.reset();
    ws = await createWorkspace({ app: { 'Gen.kt': 'class Gen\n' } });
  });
  afterEach(() => ws.dispose());

  const check = async (file: string) => {
    const repo = ws.repo('app');
    const files = await repo.git.getChanges();
    return runCommitChecks([{ repo, files: files.filter((f) => f.path === file).map((f) => ({ file: f })) }]);
  };

  it('archivo modificado: el TODO de la plantilla no avisa; el del comentario sí', async () => {
    ws.write(ws.repo('app'), 'Gen.kt', `class Gen${KOTLIN}`);
    const findings = (await check('Gen.kt')).filter((f) => f.kind === 'todo');
    expect(findings.map((f) => f.text)).toEqual(['// TODO: revisar los slots', 'fun later(): Nothing = TODO("sin implementar")', '/* bloque con TODO */']);
  });

  it('archivo nuevo (sin versionar): igual', async () => {
    writeFileSync(path.join(ws.repo('app').root, 'Nuevo.kt'), 'val plantilla = """\n  TODO: rellenar\n"""\n');
    expect((await check('Nuevo.kt')).filter((f) => f.kind === 'todo')).toEqual([]);
  });

  it('un secreto dentro de una cadena sigue avisando', async () => {
    ws.write(ws.repo('app'), 'Gen.kt', 'class Gen\nval token = "ghp_' + 'a'.repeat(36) + '"\n');
    expect((await check('Gen.kt')).map((f) => f.kind)).toEqual(['secret']);
  });

  it('con el ajuste todo desactivado no lee nada más', async () => {
    ui.config.set('multigit.commitChecks.todo', false);
    ws.write(ws.repo('app'), 'Gen.kt', 'class Gen\n// TODO\n');
    expect(await check('Gen.kt')).toEqual([]);
  });
});
