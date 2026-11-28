import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { ChangesRow } from '../../src/webview/protocol';
import { ChangesApp } from '../src/changes/ChangesApp';
import { hostSend, posted } from './setup';

function row(id: string, extra: Partial<ChangesRow> = {}): ChangesRow {
  return {
    id,
    label: id,
    contextValue: 'file',
    check: 'unchecked',
    clickable: true,
    actions: [],
    draggable: true,
    droppable: false,
    children: [],
    ...extra,
  };
}

/** Changelist "Changes" › repo "app" › a.ts (marcado), b.ts; y un archivo ignorado sin casilla. */
function tree(): ChangesRow[] {
  return [
    row('list:Changes', {
      label: 'Changes',
      contextValue: 'changelist',
      check: 'mixed',
      clickable: false,
      draggable: false,
      droppable: true,
      children: [
        row('repo:app', {
          label: 'app',
          contextValue: 'repo',
          check: 'mixed',
          clickable: false,
          droppable: true,
          children: [
            row('file:a.ts', { label: 'a.ts', check: 'checked', status: 'M', actions: [{ command: 'multigit.changes.rollback', icon: 'discard', title: 'Rollback' }] }),
            row('file:b.ts', { label: 'b.ts', status: 'A' }),
          ],
        }),
      ],
    }),
    row('list:Other', { label: 'Other', contextValue: 'changelist', check: 'unchecked', clickable: false, droppable: true, children: [] }),
    row('ignored:dist', { label: 'dist', check: null, clickable: false }),
  ];
}

function setup(rows: ChangesRow[] = tree()) {
  render(<ChangesApp />);
  hostSend({ type: 'changes/state', payload: { rows, empty: 'No changes' } });
  return screen.getByRole('tree');
}

const rowEl = (label: string) => screen.getByText(label).closest('[role="treeitem"]') as HTMLElement;
const sent = (type: string) => posted.filter((m) => m.type === type).map((m) => (m as { payload: unknown }).payload);

describe('Changes (webview)', () => {
  it('muestra "Loading…" hasta recibir el estado', () => {
    render(<ChangesApp />);
    expect(screen.getByText(/Loading/)).toBeTruthy();
  });

  it('sin cambios: mensaje y botón Refresh que lanza el comando', () => {
    render(<ChangesApp />);
    hostSend({ type: 'changes/state', payload: { rows: [], empty: 'No changes' } });
    expect(screen.getByText('No changes')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Refresh/ }));
    expect(sent('changes/runCommand')).toEqual([{ command: 'multigit.changes.refresh' }]);
  });

  it('pinta el árbol desplegado con sangría, estado y casillas de tres estados', () => {
    setup();
    expect(screen.getAllByRole('treeitem').map((e) => e.textContent?.replace(/\s+/g, ''))).toEqual([
      'Changes',
      'app',
      'a.tsM',
      'b.tsA',
      'Other',
      'dist',
    ]);
    expect(rowEl('a.ts').style.paddingLeft).toBe('36px');
    const checks = screen.getAllByRole('checkbox').map((c) => c.getAttribute('aria-checked'));
    expect(checks).toEqual(['mixed', 'mixed', 'true', 'false', 'false']); // el ignorado no tiene casilla
  });

  it('la casilla marca o desmarca sin seleccionar ni abrir el diff', () => {
    setup();
    fireEvent.click(rowEl('b.ts').querySelector('[role="checkbox"]')!);
    fireEvent.click(rowEl('a.ts').querySelector('[role="checkbox"]')!);
    fireEvent.click(rowEl('Changes').querySelector('[role="checkbox"]')!); // parcial → marca todo
    expect(sent('changes/check')).toEqual([
      { ids: ['file:b.ts'], checked: true },
      { ids: ['file:a.ts'], checked: false },
      { ids: ['list:Changes'], checked: true },
    ]);
    expect(sent('changes/click')).toEqual([]);
    expect(sent('changes/select')).toEqual([]);
  });

  it('clic en un archivo lo elige y abre el diff; clic en una carpeta la pliega', () => {
    setup();
    fireEvent.click(rowEl('a.ts'));
    expect(sent('changes/select').at(-1)).toEqual({ ids: ['file:a.ts'] });
    expect(sent('changes/click')).toEqual([{ id: 'file:a.ts' }]);
    expect(rowEl('a.ts').getAttribute('aria-selected')).toBe('true');

    fireEvent.click(rowEl('app'));
    expect(screen.queryByText('a.ts')).toBeNull();
    expect(rowEl('app').getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(rowEl('app').querySelector('.twisty')!);
    expect(screen.getByText('a.ts')).toBeTruthy();
  });

  it('Cmd/Ctrl+clic suma a la selección y Mayús+clic elige el rango', () => {
    setup();
    fireEvent.click(rowEl('a.ts'));
    fireEvent.click(rowEl('b.ts'), { metaKey: true });
    expect(sent('changes/select').at(-1)).toEqual({ ids: ['file:a.ts', 'file:b.ts'] });
    fireEvent.click(rowEl('Changes'), { ctrlKey: true });
    fireEvent.click(rowEl('Other'), { shiftKey: true });
    expect(sent('changes/select').at(-1)).toEqual({ ids: ['list:Changes', 'repo:app', 'file:a.ts', 'file:b.ts', 'list:Other'] });
  });

  it('teclado: flechas mueven, ← pliega / va al padre, Espacio marca, Enter abre el diff', () => {
    const list = setup();
    fireEvent.click(rowEl('a.ts'));
    fireEvent.keyDown(list, { key: 'ArrowDown' });
    expect(sent('changes/select').at(-1)).toEqual({ ids: ['file:b.ts'] });
    fireEvent.keyDown(list, { key: ' ' });
    expect(sent('changes/check').at(-1)).toEqual({ ids: ['file:b.ts'], checked: true });
    fireEvent.keyDown(list, { key: 'Enter' });
    expect(sent('changes/click').at(-1)).toEqual({ id: 'file:b.ts' });
    fireEvent.keyDown(list, { key: 'ArrowLeft' }); // archivo → su repo
    expect(sent('changes/select').at(-1)).toEqual({ ids: ['repo:app'] });
    fireEvent.keyDown(list, { key: 'ArrowLeft' }); // repo abierto → se pliega
    expect(screen.queryByText('b.ts')).toBeNull();
    fireEvent.keyDown(list, { key: 'ArrowRight' }); // → se despliega
    expect(screen.getByText('b.ts')).toBeTruthy();
    fireEvent.keyDown(list, { key: 'ArrowUp' });
    expect(sent('changes/select').at(-1)).toEqual({ ids: ['list:Changes'] });
  });

  it('acción inline (Rollback) envía su comando sin abrir el diff', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Rollback' }));
    expect(sent('changes/action')).toEqual([{ id: 'file:a.ts', command: 'multigit.changes.rollback' }]);
    expect(sent('changes/click')).toEqual([]);
  });

  it('cada fila lleva su contexto para el menú nativo de VS Code', () => {
    setup();
    expect(JSON.parse(rowEl('a.ts').dataset.vscodeContext!)).toEqual({ viewItem: 'file', nodeId: 'file:a.ts', preventDefaultContextMenuItems: true });
  });

  it('arrastrar los elegidos a otra changelist envía changes/drop', () => {
    setup();
    fireEvent.click(rowEl('a.ts'));
    fireEvent.click(rowEl('b.ts'), { metaKey: true });
    const data = new Map<string, string>();
    const dataTransfer = {
      setData: (k: string, v: string) => data.set(k, v),
      getData: (k: string) => data.get(k) ?? '',
      get types() {
        return [...data.keys()];
      },
      effectAllowed: '',
      dropEffect: '',
    };
    fireEvent.dragStart(rowEl('a.ts'), { dataTransfer });
    fireEvent.dragOver(rowEl('Other'), { dataTransfer });
    expect(rowEl('Other').classList.contains('drop')).toBe(true);
    fireEvent.drop(rowEl('Other'), { dataTransfer });
    expect(sent('changes/drop')).toEqual([{ target: 'list:Other', ids: ['file:a.ts', 'file:b.ts'] }]);
    // Sobre una fila que no admite soltar (un archivo) no pasa nada.
    fireEvent.drop(rowEl('b.ts'), { dataTransfer });
    expect(sent('changes/drop')).toHaveLength(1);
  });

  it('las filas que desaparecen salen de la selección', () => {
    setup();
    fireEvent.click(rowEl('a.ts'));
    hostSend({ type: 'changes/state', payload: { rows: tree().slice(1), empty: '' } });
    expect(sent('changes/select').at(-1)).toEqual({ ids: [] });
  });

  it('recuerda lo plegado entre recargas del webview', () => {
    setup();
    fireEvent.click(rowEl('app'));
    expect(screen.queryByText('a.ts')).toBeNull();
    // Nuevo estado desde el host (p. ej. tras un refresh): sigue plegado.
    hostSend({ type: 'changes/state', payload: { rows: tree(), empty: '' } });
    expect(screen.queryByText('a.ts')).toBeNull();
  });
});
