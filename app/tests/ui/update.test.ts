import { describe, expect, it, vi } from 'vitest';
import { applyUpdate, postponeUpdate, setUpdateReady, subscribeUpdate, updateReady } from '../../src/ui/update/updateState';

describe('update state', () => {
  it('reports a waiting version, hides on Later, and Update now activates it', async () => {
    const seen: boolean[] = [];
    const off = subscribeUpdate(() => seen.push(updateReady()));
    expect(updateReady()).toBe(false);
    const activate = vi.fn(async () => {});
    setUpdateReady(activate);
    expect(updateReady()).toBe(true);
    postponeUpdate();
    expect(updateReady()).toBe(false);
    expect(activate).not.toHaveBeenCalled();
    setUpdateReady(activate);
    await applyUpdate();
    expect(activate).toHaveBeenCalledTimes(1);
    expect(updateReady()).toBe(false);
    off();
    expect(seen).toEqual([true, false, true, false]);
  });
});
