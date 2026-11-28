// Entorno del webview para los tests: el puente con VS Code (`acquireVsCodeApi`) es falso y guarda los
// mensajes enviados; `hostSend` simula un mensaje del extension host.
import { act, cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';
import type { HostMessage, WebviewMessage } from '../../src/webview/protocol';

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

export const posted: WebviewMessage[] = [];
let state: unknown;

vi.stubGlobal('acquireVsCodeApi', () => ({
  postMessage: (m: WebviewMessage) => posted.push(m),
  getState: () => state,
  setState: (s: unknown) => {
    state = s;
  },
}));

// jsdom no implementa scrollIntoView.
Element.prototype.scrollIntoView = function scrollIntoView() {};

/** Mensaje del extension host al webview. */
export function hostSend(message: HostMessage): void {
  act(() => {
    window.dispatchEvent(new MessageEvent('message', { data: message }));
  });
}

afterEach(() => {
  cleanup();
  posted.length = 0;
  state = undefined;
});
