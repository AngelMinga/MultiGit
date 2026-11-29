// Cadenas de texto en el código fuente, para que las Commit Checks no avisen de un "TODO" que es texto
// (p. ej. una plantilla que un generador escribe: `"""… {/* TODO: $component */} …"""`) y sí de los de
// comentarios y de código (`// TODO`, `TODO()` de Kotlin). Puro, sin `vscode`.
//
// Es un análisis léxico ligero, no un parser: reconoce comentarios y cadenas de los lenguajes comunes.
// Ante la duda (lenguaje desconocido) no toca nada y se avisa como siempre.

interface StringKind {
  open: string;
  close: string;
  /** Puede ocupar varias líneas (si no, termina al final de la línea aunque no se cierre). */
  multiline: boolean;
  /** `\` escapa el siguiente carácter. */
  escapes: boolean;
}

interface Language {
  line: string[];
  block: Array<[string, string]>;
  /** De más larga a más corta (`"""` antes que `"`). */
  strings: StringKind[];
}

const s = (open: string, multiline: boolean, escapes = true, close = open): StringKind => ({ open, close, multiline, escapes });

const C_COMMENTS = { line: ['//'], block: [['/*', '*/']] as Array<[string, string]> };
const HASH_COMMENTS = { line: ['#'], block: [] as Array<[string, string]> };

const JS: Language = { ...C_COMMENTS, strings: [s('`', true), s('"', false), s("'", false)] };
const TRIPLE_DOUBLE: Language = { ...C_COMMENTS, strings: [s('"""', true, false), s('"', false), s("'", false)] };
const LANGUAGES: Record<string, Language> = {
  js: JS,
  jsx: JS,
  mjs: JS,
  cjs: JS,
  ts: JS,
  tsx: JS,
  mts: JS,
  cts: JS,
  vue: JS,
  svelte: JS,
  // Kotlin, Scala y Groovy: """raw""" sin escapes; Java y Swift: """text block""" (con escapes, da igual aquí).
  kt: TRIPLE_DOUBLE,
  kts: TRIPLE_DOUBLE,
  scala: TRIPLE_DOUBLE,
  groovy: TRIPLE_DOUBLE,
  gradle: TRIPLE_DOUBLE,
  java: TRIPLE_DOUBLE,
  swift: TRIPLE_DOUBLE,
  dart: { ...C_COMMENTS, strings: [s('"""', true), s("'''", true), s('"', false), s("'", false)] },
  go: { ...C_COMMENTS, strings: [s('`', true, false), s('"', false), s("'", false)] },
  rs: { ...C_COMMENTS, strings: [s('"', true)] },
  c: { ...C_COMMENTS, strings: [s('"', false), s("'", false)] },
  h: { ...C_COMMENTS, strings: [s('"', false), s("'", false)] },
  cpp: { ...C_COMMENTS, strings: [s('"', false), s("'", false)] },
  hpp: { ...C_COMMENTS, strings: [s('"', false), s("'", false)] },
  cs: { ...C_COMMENTS, strings: [s('"""', true), s('"', false), s("'", false)] },
  php: { line: ['//', '#'], block: [['/*', '*/']], strings: [s('"', true), s("'", true)] },
  py: { ...HASH_COMMENTS, strings: [s('"""', true), s("'''", true), s('"', false), s("'", false)] },
  rb: { ...HASH_COMMENTS, strings: [s('"', false), s("'", false)] },
  sh: { ...HASH_COMMENTS, strings: [s('"', true), s("'", true, false)] },
  bash: { ...HASH_COMMENTS, strings: [s('"', true), s("'", true, false)] },
  zsh: { ...HASH_COMMENTS, strings: [s('"', true), s("'", true, false)] },
};

/** Lenguaje por la extensión del archivo (`undefined` si no se conoce). */
function languageOf(fileName: string): Language | undefined {
  const ext = /\.([A-Za-z0-9]+)$/.exec(fileName)?.[1]?.toLowerCase();
  return ext ? LANGUAGES[ext] : undefined;
}

/**
 * Las líneas del archivo con el contenido de las cadenas cambiado por espacios (las comillas, los
 * comentarios y el código quedan igual, y las columnas no se mueven). `undefined` si el lenguaje no se
 * reconoce. Índice 0 = línea 1.
 */
export function blankStrings(source: string, fileName: string): string[] | undefined {
  const lang = languageOf(fileName);
  if (!lang) return undefined;
  const out = source.split('');
  const at = (i: number, token: string) => source.startsWith(token, i);
  let i = 0;
  while (i < source.length) {
    const lineComment = lang.line.find((tok) => at(i, tok));
    if (lineComment) {
      while (i < source.length && source[i] !== '\n') i++;
      continue;
    }
    const block = lang.block.find(([open]) => at(i, open));
    if (block) {
      const end = source.indexOf(block[1], i + block[0].length);
      i = end < 0 ? source.length : end + block[1].length;
      continue;
    }
    const str = lang.strings.find((k) => at(i, k.open));
    if (!str) {
      i++;
      continue;
    }
    i += str.open.length;
    while (i < source.length) {
      if (at(i, str.close)) {
        i += str.close.length;
        break;
      }
      const ch = source[i]!;
      if (ch === '\n') {
        if (!str.multiline) break; // cadena sin cerrar: termina con la línea (no arrastra el resto del archivo)
        i++;
        continue;
      }
      if (ch === '\r') {
        i++;
        continue;
      }
      out[i] = ' ';
      if (str.escapes && ch === '\\' && i + 1 < source.length && source[i + 1] !== '\n') {
        out[i + 1] = ' ';
        i += 2;
        continue;
      }
      i++;
    }
  }
  return out.join('').split(/\r?\n/);
}
