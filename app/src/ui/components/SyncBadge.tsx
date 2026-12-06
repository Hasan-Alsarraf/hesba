import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { isGoogleConfigured, preloadGoogle, signIn, signedIn$ } from '../../data/googleAuth';
import { syncNow, syncState$ } from '../../data/syncService';
import type { SyncState } from '../../data/sync';
import { useSubscribable } from '../useSubscribable';
import { useToast } from './toastContext';

const TONE: Record<SyncState, string> = {
  idle: 'text-muted',
  syncing: 'text-accent animate-pulse',
  ok: 'text-pos',
  offline: 'text-muted',
  needsLogin: 'text-neg',
  error: 'text-neg',
};

const BADGE = 'grid size-10 place-items-center rounded-full border border-line bg-card/70';

/**
 * Small cloud icon in the top bar showing the sync state. Hidden when sync is not in use.
 * When the Google session has ended (about hourly) it becomes a button: the tap is the user
 * gesture Google's sign-in popup needs, and sync resumes right after.
 */
export function SyncBadge() {
  const { t } = useTranslation();
  const toast = useToast();
  const state = useSubscribable(syncState$);
  const signedIn = useSubscribable(signedIn$);
  const [busy, setBusy] = useState(false);
  const needsLogin = state === 'needsLogin';
  // Load Google's script early so the tap opens the popup without awaiting anything first.
  useEffect(() => { if (needsLogin) preloadGoogle(); }, [needsLogin]);
  if (!isGoogleConfigured() || !signedIn) return null;
  const icon = <CloudIcon state={state} />;

  if (needsLogin) {
    const label = t('settings.sync.badge.tapToSignIn');
    const reconnect = async () => {
      if (busy) return;
      setBusy(true);
      try {
        await signIn();
        void syncNow();
      } catch {
        toast.show({ message: t('settings.sync.signInFailed') });
      } finally {
        setBusy(false);
      }
    };
    return (
      <button type="button" aria-label={label} title={label} data-testid="sync-badge" data-state={state} disabled={busy}
        onClick={() => void reconnect()} className={`${BADGE} ${TONE[state]} transition-colors hover:bg-card`}>
        {icon}
      </button>
    );
  }

  const label = t(`settings.sync.badge.${state}`);
  return (
    <span role="img" aria-label={label} title={label} data-testid="sync-badge" data-state={state}
      className={`${BADGE} ${TONE[state]}`}>
      {icon}
    </span>
  );
}

function CloudIcon({ state }: { state: SyncState }) {
  return (
    <svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 10a4 4 0 0 1-.5 8H7Z" />
      {state === 'ok' && <path d="m9.5 13.5 2 2 3.5-3.5" />}
      {state === 'offline' && <path d="m4 4 16 16" />}
      {(state === 'needsLogin' || state === 'error') && <path d="M12 11v3M12 16.5v.01" />}
    </svg>
  );
}
