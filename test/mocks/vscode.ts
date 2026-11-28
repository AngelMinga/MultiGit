// `vscode` falso para los tests unitarios de la capa de vistas y acciones (en Node, sin VS Code).
// Lo que es lógica (EventEmitter, TreeItem, Uri, enums) funciona de verdad; lo que es interfaz
// (diálogos, mensajes, comandos) queda registrado en `ui` y responde lo que el test programe.
//
// Uso en un test:
//   ui.answer('showQuickPick', (items) => items[0]);   // respuesta a la próxima llamada
//   ui.calls('showWarningMessage')                     // argumentos de cada llamada
// `vitest.config.mts` resuelve `import * as vscode from 'vscode'` a este archivo.
import * as path from 'node:path';
import { promises as fs } from 'node:fs';

type Fn = (...args: any[]) => unknown;

/** Registro de llamadas a la interfaz y respuestas programadas (en orden; sin respuesta → `undefined`). */
export const ui = {
  log: [] as Array<{ api: string; args: unknown[] }>,
  answers: new Map<string, unknown[]>(),
  config: new Map<string, unknown>(),
  clipboard: '',
  /** Programa la respuesta de la próxima llamada a `api` (un valor o una función de sus argumentos). */
  answer(api: string, value: unknown): void {
    this.answers.set(api, [...(this.answers.get(api) ?? []), value]);
  },
  calls(api: string): unknown[][] {
    return this.log.filter((l) => l.api === api).map((l) => l.args);
  },
  reset(): void {
    this.log = [];
    this.answers.clear();
    this.config.clear();
    this.clipboard = '';
  },
};

function record(api: string) {
  return async (...args: unknown[]) => {
    ui.log.push({ api, args });
    const queue = ui.answers.get(api);
    const next = queue?.shift();
    return typeof next === 'function' ? (next as Fn)(...args) : next;
  };
}

// ------------------------------------------------------------------ tipos básicos

export class Disposable {
  constructor(private readonly fn: () => void = () => {}) {}
  static from(...items: Array<{ dispose(): unknown }>): Disposable {
    return new Disposable(() => items.forEach((i) => i.dispose()));
  }
  dispose(): void {
    this.fn();
  }
}

export class EventEmitter<T> {
  private listeners: Array<(e: T) => unknown> = [];
  readonly event = (listener: (e: T) => unknown): Disposable => {
    this.listeners.push(listener);
    return new Disposable(() => (this.listeners = this.listeners.filter((l) => l !== listener)));
  };
  fire(data: T): void {
    // Copia: un listener puede darse de baja mientras se avisa.
    for (const l of this.listeners.slice()) l(data);
  }
  dispose(): void {
    this.listeners = [];
  }
}

export class Uri {
  private constructor(
    readonly scheme: string,
    readonly fsPath: string,
    readonly query = '',
  ) {}
  get path(): string {
    return this.fsPath.split(path.sep).join('/');
  }
  static file(p: string): Uri {
    return new Uri('file', p);
  }
  static parse(s: string): Uri {
    const m = /^([a-z-]+):(.*)$/i.exec(s);
    return m ? new Uri(m[1]!, m[2]!) : Uri.file(s);
  }
  static from(c: { scheme: string; path?: string; query?: string }): Uri {
    return new Uri(c.scheme, c.path ?? '', c.query ?? '');
  }
  static joinPath(base: Uri, ...parts: string[]): Uri {
    return new Uri(base.scheme, path.join(base.fsPath, ...parts), base.query);
  }
  with(change: { query?: string }): Uri {
    return new Uri(this.scheme, this.fsPath, change.query ?? this.query);
  }
  toString(): string {
    return `${this.scheme}:${this.path}${this.query ? `?${this.query}` : ''}`;
  }
}

export class ThemeColor {
  constructor(readonly id: string) {}
}
export class ThemeIcon {
  static readonly Folder = new ThemeIcon('folder');
  static readonly File = new ThemeIcon('file');
  constructor(
    readonly id: string,
    readonly color?: ThemeColor,
  ) {}
}

export enum TreeItemCollapsibleState {
  None = 0,
  Collapsed = 1,
  Expanded = 2,
}
export enum TreeItemCheckboxState {
  Unchecked = 0,
  Checked = 1,
}
export class TreeItem {
  id?: string;
  description?: string | boolean;
  tooltip?: string | { value: string };
  iconPath?: unknown;
  contextValue?: string;
  command?: { command: string; title: string; arguments?: unknown[] };
  checkboxState?: TreeItemCheckboxState;
  resourceUri?: Uri;
  constructor(
    public label: string | { label: string; highlights?: Array<[number, number]> },
    public collapsibleState: TreeItemCollapsibleState = TreeItemCollapsibleState.None,
  ) {}
}

export class Position {
  constructor(
    readonly line: number,
    readonly character: number,
  ) {}
}
export class Range {
  constructor(
    readonly start: Position | number,
    readonly end: Position | number,
    ..._rest: number[]
  ) {}
}
export class MarkdownString {
  constructor(public value = '') {}
  appendMarkdown(s: string): this {
    this.value += s;
    return this;
  }
}
export class RelativePattern {
  constructor(
    readonly base: unknown,
    readonly pattern: string,
  ) {}
}

export enum ProgressLocation {
  SourceControl = 1,
  Window = 10,
  Notification = 15,
}
export enum DiagnosticSeverity {
  Error = 0,
  Warning = 1,
  Information = 2,
  Hint = 3,
}
export enum ViewColumn {
  Active = -1,
  Beside = -2,
  One = 1,
}
export enum EndOfLine {
  LF = 1,
  CRLF = 2,
}
export enum StatusBarAlignment {
  Left = 1,
  Right = 2,
}
export enum QuickPickItemKind {
  Separator = -1,
  Default = 0,
}
export enum ConfigurationTarget {
  Global = 1,
  Workspace = 2,
  WorkspaceFolder = 3,
}

// ------------------------------------------------------------------ namespaces

const noEvent = () => new Disposable();

export const window = {
  showInformationMessage: record('showInformationMessage'),
  showWarningMessage: record('showWarningMessage'),
  showErrorMessage: record('showErrorMessage'),
  showQuickPick: record('showQuickPick'),
  showInputBox: record('showInputBox'),
  showTextDocument: record('showTextDocument'),
  setStatusBarMessage: (...args: unknown[]) => {
    ui.log.push({ api: 'setStatusBarMessage', args });
    return new Disposable();
  },
  withProgress: async <R>(options: unknown, task: (progress: { report(v: unknown): void }, token: { isCancellationRequested: boolean; onCancellationRequested: typeof noEvent }) => Promise<R>) => {
    ui.log.push({ api: 'withProgress', args: [options] });
    return task({ report: () => {} }, { isCancellationRequested: false, onCancellationRequested: noEvent });
  },
  createWebviewPanel: (...args: unknown[]) => {
    ui.log.push({ api: 'createWebviewPanel', args });
    throw new Error('createWebviewPanel no está disponible en los tests unitarios');
  },
  onDidChangeWindowState: noEvent,
  createOutputChannel: () => ({ appendLine: () => {}, info: () => {}, warn: () => {}, error: () => {}, debug: () => {}, trace: () => {}, show: () => {}, dispose: () => {} }),
};

export const commands = {
  executeCommand: record('executeCommand'),
  registerCommand: () => new Disposable(),
};

export const workspace = {
  workspaceFolders: undefined as unknown,
  getConfiguration: (section?: string) => ({
    get: <T>(key: string, fallback?: T): T | undefined => {
      const full = section ? `${section}.${key}` : key;
      return ui.config.has(full) ? (ui.config.get(full) as T) : fallback;
    },
    update: async (key: string, value: unknown) => {
      ui.config.set(section ? `${section}.${key}` : key, value);
    },
    has: (key: string) => ui.config.has(section ? `${section}.${key}` : key),
  }),
  getWorkspaceFolder: () => undefined,
  fs: {
    // Sin papelera en los tests: se borra.
    delete: async (uri: Uri, options?: { recursive?: boolean }) => {
      ui.log.push({ api: 'fs.delete', args: [uri, options] });
      await fs.rm(uri.fsPath, { recursive: !!options?.recursive, force: true });
    },
  },
  createFileSystemWatcher: () => ({ onDidChange: noEvent, onDidCreate: noEvent, onDidDelete: noEvent, dispose: () => {} }),
  onDidChangeConfiguration: noEvent,
  onDidChangeWorkspaceFolders: noEvent,
  onDidCreateFiles: noEvent,
  onDidDeleteFiles: noEvent,
  onDidRenameFiles: noEvent,
  onDidSaveTextDocument: noEvent,
  openTextDocument: record('openTextDocument'),
  applyEdit: record('applyEdit'),
};

export const languages = {
  getDiagnostics: (): Array<[Uri, unknown[]]> => [],
};

export const env = {
  language: 'en',
  clipboard: {
    writeText: async (s: string) => {
      ui.clipboard = s;
    },
    readText: async () => ui.clipboard,
  },
  openExternal: record('openExternal'),
};

export const extensions = {
  getExtension: () => undefined,
};

export const l10n = {
  t: (message: string) => message,
};

/** Memento en memoria (globalState / workspaceState). */
export class MemoryMemento {
  private readonly data = new Map<string, unknown>();
  keys(): readonly string[] {
    return [...this.data.keys()];
  }
  get<T>(key: string, fallback?: T): T | undefined {
    return this.data.has(key) ? (this.data.get(key) as T) : fallback;
  }
  async update(key: string, value: unknown): Promise<void> {
    if (value === undefined) this.data.delete(key);
    else this.data.set(key, value);
  }
}
