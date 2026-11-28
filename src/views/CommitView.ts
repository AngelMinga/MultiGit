// Caja de commit (WebviewView debajo de Changes): mensaje, Amend, Commit y Commit and Push….
import * as vscode from 'vscode';
import type { Repo, RepoManager } from '../git/RepoManager';
import { describeCounts } from '../git/changes';
import {
  addToHistory,
  applyTemplate,
  commonTicket,
  DEFAULT_TICKET_PATTERN,
  DEFAULT_TICKET_TEMPLATE,
  isOnlyPrefix,
  isValidAuthor,
  templatePrefix,
} from '../git/commitMessage';
import {
  CancelledError,
  claudeCommitExtension,
  generateCommitMessage,
  NoChangesError,
  readClaudeSettings,
} from './claudeCommit';
import type { RepoSelection } from '../ai/multiRepoDiff';
import type { CommitState, WebviewMessage } from '../webview/protocol';
import { onWebviewMessage, postToWebview, renderWebviewHtml, viewSubscriptions, webviewOptions } from '../webview/webviewHtml';
import type { ChangesActions } from './changesActions';
import type { ChangesTree } from './ChangesTree';
import { runInRepos } from '../git/MultiRepoRunner';
import { t } from '../i18n';
import { logged } from '../log';

const HISTORY_KEY = 'multigit.commitHistory';

export class CommitView implements vscode.WebviewViewProvider, vscode.Disposable {
  static readonly viewId = 'multigit.commit';

  private view: vscode.WebviewView | undefined;
  private busy = false;
  /** Generación con Claude en curso (para cancelarla). */
  private generation: AbortController | undefined;
  /** Último mensaje que escribió Claude: si el usuario vuelve a pedir, se pide uno distinto. */
  private lastSuggestion: string | null = null;
  private readonly disposables: vscode.Disposable[] = [];
  /** Suscripciones de la vista actual (se liberan al cerrarse). */
  private viewSubs: vscode.Disposable | undefined;

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly manager: RepoManager,
    private readonly tree: ChangesTree,
    private readonly actions: ChangesActions,
    private readonly openPush: (repos: readonly Repo[]) => Promise<void>,
    private readonly state: vscode.Memento,
  ) {
    this.disposables.push(
      tree.onDidChangeChecked(() => this.postState()),
      // La rama (y con ella el ticket) puede cambiar.
      manager.onDidChange(() => this.postState()),
      // Instalar o quitar Commit Messages for Claude Code cambia quién genera el mensaje.
      vscode.extensions.onDidChange(() => this.postState()),
      vscode.workspace.onDidChangeConfiguration((e) => {
        if (e.affectsConfiguration('multigit.commit')) this.postState();
      }),
    );
  }

  private get history(): string[] {
    return this.state.get<string[]>(HISTORY_KEY) ?? [];
  }

  /** Ticket de la rama de los repos con archivos marcados (o de todos), si es el mismo en todos. */
  private ticket(): { ticket: string; branch: string; template: string } | undefined {
    const config = vscode.workspace.getConfiguration('multigit.commit');
    const pattern = config.get<string>('ticketPattern', DEFAULT_TICKET_PATTERN);
    const template = config.get<string>('ticketTemplate', DEFAULT_TICKET_TEMPLATE);
    if (!pattern.trim() || !template.trim()) return undefined;
    const checked = new Set(this.tree.checkedFiles.map((c) => c.repo));
    const repos = checked.size ? this.manager.all.filter((r) => checked.has(r)) : this.manager.all;
    const found = commonTicket(repos.map((r) => r.status?.branch), pattern);
    return found && { ...found, template };
  }

  private prefix(): string {
    const ticket = this.ticket();
    // Como IntelliJ: la descripción de la changelist de los archivos marcados se propone como mensaje.
    const comment = this.changelistComment();
    if (comment) return ticket ? applyTemplate(comment, ticket.template, ticket.ticket, ticket.branch) : comment;
    return ticket ? templatePrefix(ticket.template, ticket.ticket, ticket.branch) : '';
  }

  /** Descripción de la changelist si todos los archivos marcados están en la misma (y tiene). */
  private changelistComment(): string | undefined {
    const checked = this.tree.checkedFiles.filter((f) => f.file.kind !== 'untracked');
    const ids = new Set(checked.map((f) => this.tree.listOfRef(f)));
    if (ids.size !== 1) return undefined;
    const [id] = ids;
    return this.tree.changelists.lists.find((l) => l.id === id)?.comment?.trim() || undefined;
  }

  /** Comando Commit Message History…: la caja responde con su texto actual (commit/history). */
  async requestHistory(): Promise<void> {
    await this.focus();
    if (this.view) void postToWebview(this.view.webview, { type: 'commit/requestHistory', payload: {} });
    else await this.showHistory();
  }

  /** Commit Message History: mensajes usados en MultiGit y, debajo, tus últimos commits en los repos. */
  async showHistory(current = ''): Promise<void> {
    type Item = vscode.QuickPickItem & { message?: string };
    const toItem = (message: string, description?: string): Item => {
      const [subject = '', ...body] = message.split('\n');
      return { label: subject, description, detail: body.join(' ').trim() || undefined, message };
    };
    const used = this.history;
    const fromLog = new Map<string, string[]>();
    await Promise.all(
      this.manager.all.map(async (repo) => {
        const email = await repo.git.configGet('user.email');
        const messages = await repo.git.recentMessages(email, 15).catch(logged('Commit: history', repo.name, []));
        for (const m of messages) if (!used.includes(m)) fromLog.set(m, [...(fromLog.get(m) ?? []), repo.name]);
      }),
    );
    const items: Item[] = [
      ...(used.length ? [{ label: t('Recent messages'), kind: vscode.QuickPickItemKind.Separator }, ...used.map((m) => toItem(m))] : []),
      ...(fromLog.size
        ? [
            { label: t('Your recent commits'), kind: vscode.QuickPickItemKind.Separator },
            ...[...fromLog].map(([m, repos]) => toItem(m, repos.join(', '))),
          ]
        : []),
    ];
    if (items.length === 0) {
      void vscode.window.showInformationMessage(t('MultiGit: there are no previous commit messages yet.'));
      return;
    }
    const picked = await vscode.window.showQuickPick(items, {
      title: t('Commit Message History'),
      placeHolder: t('Choose a message to reuse'),
      matchOnDescription: true,
      matchOnDetail: true,
    });
    if (!picked?.message) return;
    if (!isOnlyPrefix(current, this.prefix()) && current.trim() !== picked.message) {
      const REPLACE = t('Replace');
      const ok = await vscode.window.showWarningMessage(t('Replace the current message?'), { modal: true }, REPLACE);
      if (ok !== REPLACE) return;
    }
    await this.focus();
    if (this.view) void postToWebview(this.view.webview, { type: 'commit/replaceMessage', payload: { message: picked.message } });
  }

  resolveWebviewView(view: vscode.WebviewView): void {
    this.view = view;
    view.webview.options = webviewOptions(this.extensionUri);
    view.webview.html = renderWebviewHtml(view.webview, this.extensionUri, 'commit', 'Commit');
    this.viewSubs?.dispose();
    this.viewSubs = viewSubscriptions(view, [onWebviewMessage(view.webview, (m) => void this.onMessage(m))], () => {
      this.view = undefined;
    });
  }

  /** Mensaje a poner en la caja cuando el webview esté listo. */
  private pendingPrefill: string | undefined;
  /** Fixup… / Squash Into… del Git Log: el commit en el que se integrará el próximo commit con ese mensaje. */
  private autosquashTarget: { repoRoot: string; hash: string; message: string } | undefined;

  /** Pone un mensaje en la caja (Undo Commit, Fixup…, Squash Into…) y la enfoca. */
  async prefill(message: string, target?: { repoRoot: string; hash: string }): Promise<void> {
    this.autosquashTarget = target && { ...target, message };
    this.pendingPrefill = message;
    await this.focus();
    if (this.view) {
      void postToWebview(this.view.webview, { type: 'commit/replaceMessage', payload: { message } });
      this.pendingPrefill = undefined;
    }
  }

  /** Tras el commit "fixup!/squash!" preparado desde el Git Log: ofrecer integrarlo ya (autosquash). */
  private async offerAutosquash(text: string, repos: readonly Repo[]): Promise<void> {
    const target = this.autosquashTarget;
    if (!target || text.split('\n')[0]!.trim() !== target.message.split('\n')[0]!.trim()) return;
    this.autosquashTarget = undefined;
    const repo = repos.find((r) => r.root === target.repoRoot);
    if (!repo) return;
    const short = target.hash.slice(0, 7);
    const NOW = t('Integrate Now');
    const choice = await vscode.window.showInformationMessage(
      t('MultiGit: integrate "{0}" into {1} now?', text.split('\n')[0]!.trim(), short),
      { modal: true, detail: t('A rebase with autosquash folds the new commit into {0} in {1}. The later commits are recreated.', short, repo.name) },
      NOW,
    );
    if (choice !== NOW) return;
    await runInRepos(this.manager, {
      title: t('Autosquash into {0} in {1}', short, repo.name),
      repos: [repo],
      continueAfterConflict: true,
      run: async (r) => {
        const base = (await r.git.revisionExists(`${target.hash}^`)) ? `${target.hash}^` : null;
        await r.git.autosquash(base);
      },
    });
  }

  /** Enfoca la caja de commit (comando "Commit…"). */
  async focus(): Promise<void> {
    await vscode.commands.executeCommand(`${CommitView.viewId}.focus`);
  }

  private async onMessage(message: WebviewMessage): Promise<void> {
    switch (message.type) {
      case 'ready':
        if (this.view) void postToWebview(this.view.webview, { type: 'init', payload: { kind: 'commit' } });
        this.postState();
        if (this.view && this.pendingPrefill !== undefined) {
          void postToWebview(this.view.webview, { type: 'commit/replaceMessage', payload: { message: this.pendingPrefill } });
          this.pendingPrefill = undefined;
        }
        break;
      case 'commit/requestLastMessage': {
        const last = await this.actions.lastMessage();
        if (this.view) void postToWebview(this.view.webview, { type: 'commit/setMessage', payload: { message: last } });
        break;
      }
      case 'commit/requestAuthors': {
        // Autores recientes de todos los repos (para el campo Author de las opciones).
        const lists = await Promise.all(this.manager.all.map((r) => r.git.recentAuthors().catch(logged('Commit: authors', r.name, []))));
        const first = this.manager.all[0];
        const [name, email] = first ? await Promise.all([first.git.configGet('user.name'), first.git.configGet('user.email')]) : ['', ''];
        const me = name && email ? `${name} <${email}>` : '';
        const authors = [...new Set(lists.flat())].filter((a) => a !== me);
        if (this.view) void postToWebview(this.view.webview, { type: 'commit/authors', payload: { authors, me } });
        break;
      }
      case 'commit/generate':
        await this.generate(message.payload.current);
        break;
      case 'commit/cancelGenerate':
        this.generation?.abort();
        break;
      case 'commit/history':
        await this.showHistory(message.payload.current);
        break;
      case 'commit/run': {
        if (this.busy) return;
        this.busy = true;
        this.postState();
        try {
          const { message: text, amend, push, options } = message.payload;
          if (options?.author?.trim() && !isValidAuthor(options.author)) {
            void vscode.window.showWarningMessage(t('MultiGit: the author must be "Name <email>".'));
            return;
          }
          const repos = await this.actions.commit(text, amend, options);
          if (repos && repos.length > 0) {
            await this.state.update(HISTORY_KEY, addToHistory(this.history, text));
            if (this.view) void postToWebview(this.view.webview, { type: 'commit/done', payload: {} });
            await this.offerAutosquash(text, repos);
            if (push) await this.openPush(repos);
          }
        } finally {
          this.busy = false;
          this.postState();
        }
        break;
      }
      default:
        break;
    }
  }

  /** Genera el mensaje con Claude a partir de los archivos marcados (de todos los repos). */
  private async generate(current: string): Promise<void> {
    if (this.generation) return;
    const checked = this.tree.checkedFiles;
    const repos: RepoSelection[] = this.manager.all
      .map((repo) => ({
        name: repo.name,
        root: repo.root,
        branch: repo.status?.branch ?? null,
        files: checked.filter((c) => c.repo === repo).map((c) => c.file),
      }))
      .filter((r) => r.files.length > 0);
    if (repos.length === 0) {
      void vscode.window.showWarningMessage(t('MultiGit: check the files to commit in the Changes view.'));
      return;
    }

    const settings = readClaudeSettings();
    // Volver a pedir con el mensaje de Claude intacto = "dame otro" (se le pasa para que no lo repita).
    const isRetry = this.lastSuggestion !== null && current.trim() === this.lastSuggestion.trim();
    if (!isOnlyPrefix(current, this.prefix()) && !isRetry && !settings.overwriteWithoutAsking) {
      const ok = await vscode.window.showWarningMessage(
        t('Replace the current message with one written by Claude?'),
        { modal: true },
        t('Replace'),
      );
      if (ok !== t('Replace')) return;
    }

    const controller = new AbortController();
    this.generation = controller;
    this.postState();
    const post = (msg: Parameters<typeof postToWebview>[1]) => this.view && void postToWebview(this.view.webview, msg);

    try {
      const result = await vscode.window.withProgress(
        { location: vscode.ProgressLocation.Window, title: '$(sparkle) Claude' },
        async (progress) => {
          const started = Date.now();
          let step = '';
          const show = () => progress.report({ message: `${step} ${Math.floor((Date.now() - started) / 1000)} s` });
          const ticker = setInterval(show, 1000);
          try {
            return await generateCommitMessage(settings, {
              repos,
              previousSuggestion: isRetry ? current : null,
              signal: controller.signal,
              onStep: (s) => {
                step = s;
                show();
              },
              onPartialMessage: (text) => post({ type: 'commit/partial', payload: { text } }),
            });
          } finally {
            clearInterval(ticker);
          }
        },
      );
      const ticket = this.ticket();
      const message = ticket ? applyTemplate(result.message, ticket.template, ticket.ticket, ticket.branch) : result.message;
      this.lastSuggestion = message;
      post({ type: 'commit/replaceMessage', payload: { message } });
      const reason = result.reason ? ` — ${result.reason}` : '';
      vscode.window.setStatusBarMessage(
        t('$(sparkle) Detected type: {0}{1}', result.type, reason),
        8000,
      );
    } catch (error) {
      post({ type: 'commit/replaceMessage', payload: { message: current } });
      if (error instanceof CancelledError) return;
      if (error instanceof NoChangesError) {
        void vscode.window.showWarningMessage(t('MultiGit: the checked files have no changes.'));
        return;
      }
      const text = error instanceof Error ? error.message : String(error);
      const RETRY = t('Retry');
      const retry = await vscode.window.showErrorMessage(`MultiGit (Claude): ${text}`, RETRY);
      if (retry === RETRY) {
        this.generation = undefined;
        await this.generate(current);
      }
    } finally {
      if (this.generation === controller) this.generation = undefined;
      this.postState();
    }
  }

  private postState(): void {
    if (!this.view) return;
    const checked = this.tree.checkedFiles;
    const repos = this.manager.all
      .map((r) => ({ name: r.name, colorIndex: r.colorIndex, count: checked.filter((c) => c.repo === r).length }))
      .filter((r) => r.count > 0);
    const partial = checked.filter((c) => this.tree.partialOf(c)).length;
    const state: CommitState = {
      repos,
      total: checked.length,
      summary: [describeCounts(checked.map((c) => c.file)), partial ? t('{0} partial', partial) : ''].filter(Boolean).join(' · '),
      busy: this.busy,
      generating: this.generation !== undefined,
      prefix: this.prefix(),
      claudeEngine: ((ext) => (ext ? `${ext.name} ${ext.version}` : null))(claudeCommitExtension()),
    };
    void postToWebview(this.view.webview, { type: 'commit/state', payload: state });
  }

  dispose(): void {
    this.viewSubs?.dispose();
    for (const d of this.disposables) d.dispose();
  }
}
