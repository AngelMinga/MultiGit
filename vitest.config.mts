import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      {
        // Lógica de la extensión (git real, parsers…): Node. Las vistas y acciones importan `vscode`,
        // que aquí es un falso (test/mocks/vscode.ts) con los diálogos programables.
        resolve: { alias: { vscode: fileURLToPath(new URL('./test/mocks/vscode.ts', import.meta.url)) } },
        test: { name: 'ext', include: ['test/**/*.test.ts'], environment: 'node' },
      },
      {
        // Webview (React): DOM simulado con jsdom y un `acquireVsCodeApi` falso que guarda lo enviado.
        test: {
          name: 'webview',
          include: ['webview-ui/test/**/*.test.{ts,tsx}'],
          environment: 'jsdom',
          setupFiles: ['webview-ui/test/setup.ts'],
        },
      },
    ],
  },
});
