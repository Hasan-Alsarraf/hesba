// @vitest-environment jsdom
import { act, useEffect, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it } from 'vitest';
import '../../src/i18n';
import { Sheet } from '../../src/ui/components/Sheet';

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

let bump: () => void = () => {};
function Parent() {
  const [n, setN] = useState(0);
  useEffect(() => {
    bump = () => setN((x) => x + 1);
  }, []);
  // A new inline onClose on every render, like the real callers.
  return (
    <Sheet open onClose={() => {}} title={`t${n}`}>
      <input data-testid="field" />
    </Sheet>
  );
}

it('keeps focus in an input when the parent re-renders with a new inline onClose', () => {
  act(() => root.render(<Parent />));
  const input = document.querySelector<HTMLInputElement>('[data-testid="field"]')!;
  input.focus();
  expect(document.activeElement).toBe(input);
  act(() => bump());
  act(() => bump());
  expect(document.activeElement).toBe(input);
});
