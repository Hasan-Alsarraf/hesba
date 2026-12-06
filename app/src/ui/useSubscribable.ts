import { useSyncExternalStore } from 'react';
import type { Subscribable } from '../data/sync';

export function useSubscribable<T>(s: Subscribable<T>): T {
  return useSyncExternalStore(s.subscribe, s.get, s.get);
}
