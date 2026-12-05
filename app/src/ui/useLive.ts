import { useEffect, useState, type DependencyList } from 'react';
import { changeBus } from '../data/repo';

/** Runs an async read now and again after every repo change ('hesba:changed'). `undefined` while loading. */
export function useLive<T>(read: () => Promise<T>, deps: DependencyList): T | undefined {
  const [value, setValue] = useState<T | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    const run = () => { void read().then((v) => { if (alive) setValue(v); }); };
    run();
    changeBus.addEventListener('hesba:changed', run);
    return () => {
      alive = false;
      changeBus.removeEventListener('hesba:changed', run);
    };
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- deps are forwarded from the caller
  }, deps);
  return value;
}
