// Las vistas webview del panel liberan sus suscripciones al cerrarse (VS Code las recrea al moverlas):
// antes se acumulaban en cada `resolveWebviewView`.
import { describe, expect, it, vi } from 'vitest';
import { viewSubscriptions } from '../src/webview/webviewHtml';
import { ToolbarView } from '../src/views/ToolbarView';
import { EventEmitter, Uri } from './mocks/vscode';

function fakeView() {
  const messages = new EventEmitter<unknown>();
  const disposed = new EventEmitter<void>();
  const posted: unknown[] = [];
  const view = {
    visible: true,
    webview: {
      options: {},
      html: '',
      cspSource: 'test',
      asWebviewUri: (u: unknown) => u,
      postMessage: async (m: unknown) => void posted.push(m),
      onDidReceiveMessage: messages.event,
    },
    onDidChangeVisibility: new EventEmitter<void>().event,
    onDidDispose: disposed.event,
  };
  return { view, messages, disposed, posted };
}

describe('viewSubscriptions', () => {
  it('libera las suscripciones cuando la vista se cierra y avisa al proveedor', () => {
    const { view, disposed } = fakeView();
    const sub = { dispose: vi.fn() };
    const onDispose = vi.fn();
    viewSubscriptions(view as never, [sub], onDispose);
    disposed.fire();
    expect(onDispose).toHaveBeenCalledOnce();
    expect(sub.dispose).toHaveBeenCalledOnce();
    disposed.fire(); // ya no escucha
    expect(onDispose).toHaveBeenCalledOnce();
  });

  it('también se pueden liberar a mano (al desactivar la extensión), una sola vez', () => {
    const { view } = fakeView();
    const sub = { dispose: vi.fn() };
    const release = viewSubscriptions(view as never, [sub], () => {});
    release.dispose();
    release.dispose();
    expect(sub.dispose).toHaveBeenCalledOnce();
  });

  it('una vista recreada: la anterior deja de recibir mensajes', () => {
    const manager = { all: [], onDidChange: new EventEmitter<void>().event, currentProject: undefined } as never;
    const toolbar = new ToolbarView(Uri.file('/ext') as never, manager);
    const first = fakeView();
    toolbar.resolveWebviewView(first.view as never);
    const second = fakeView();
    toolbar.resolveWebviewView(second.view as never);

    // Antes, el listener de la vista vieja seguía vivo y contestaba en la nueva.
    first.messages.fire({ type: 'ready', payload: {} });
    expect(first.posted).toEqual([]);
    expect(second.posted).toEqual([]);
    second.messages.fire({ type: 'ready', payload: {} });
    expect(second.posted[0]).toEqual({ type: 'init', payload: { kind: 'toolbar' } });
    toolbar.dispose();
  });
});
