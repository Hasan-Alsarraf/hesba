import { useEffect, type ReactNode } from 'react';
import { useSubscribable } from '../useSubscribable';
import { LockScreen } from './LockScreen';
import { initLock, lockStatus$, watchVisibility } from './lockStore';

/** Renders the app only while unlocked, so nothing is in the DOM behind the lock screen. */
export function LockGate({ children }: { children: ReactNode }) {
  const status = useSubscribable(lockStatus$);

  useEffect(() => {
    void initLock();
    return watchVisibility();
  }, []);

  if (status === 'loading') return <div className="min-h-dvh bg-bg" />;
  if (status === 'locked') return <LockScreen />;
  return <>{children}</>;
}
