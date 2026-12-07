// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { repo } from '../../src/data/repo';
import '../../src/i18n';
import type { Group, Member } from '../../src/core/types';
import { ToastProvider } from '../../src/ui/components/Toast';
import { deriveFinance } from '../../src/ui/balances/finance';
import { RecordTransferDialog } from '../../src/ui/settle/RecordTransferDialog';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const group = { id: 'g', name: 'G', icon: '', color: '', currency: 'USD', createdAt: 0, updatedAt: 0, rev: 1, deleted: false } as Group;
const mk = (id: string, joinOrder: number): Member =>
  ({ id, groupId: 'g', name: id, joinOrder, joinedAt: 0, updatedAt: 0, rev: 1, deleted: false });

function show(members: Member[]) {
  act(() => root.render(
    <ToastProvider>
      <RecordTransferDialog open onClose={() => {}} group={group} members={members} finance={deriveFinance(members, [], [])} />
    </ToastProvider>,
  ));
}
const sel = (id: string) => document.getElementById(id) as HTMLSelectElement;

it('resets a selection whose party disappeared while the dialog is open', () => {
  const [a, b, c] = [mk('A', 0), mk('B', 1), mk('C', 2)];
  show([a, b, c]);
  expect(sel('transfer-from').value).toBe('A');
  expect(sel('transfer-to').value).toBe('B');
  // A sync removes the currently selected "from" party.
  show([b, c]);
  const opts = [...sel('transfer-from').options].map((o) => o.value);
  expect(opts).toEqual(['B', 'C']);
  expect(opts).toContain(sel('transfer-from').value);
  expect(opts).toContain(sel('transfer-to').value);
  // What is saved is a visible option, never the stale id.
  const add = vi.spyOn(repo, 'addSettlement').mockResolvedValue({} as never);
  const amount = document.getElementById('transfer-amount') as HTMLInputElement;
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(amount, '5');
    amount.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const form = document.getElementById('record-transfer-form') as HTMLFormElement;
  act(() => { form.requestSubmit(); });
  // No balances, so the excess warning shows first; confirm.
  act(() => { form.requestSubmit(); });
  expect(add).toHaveBeenCalledTimes(1);
  const arg = add.mock.calls[0][0];
  expect(['B', 'C']).toContain(arg.fromId);
  expect(['B', 'C']).toContain(arg.toId);
  expect(arg.fromId).not.toBe(arg.toId);
});
