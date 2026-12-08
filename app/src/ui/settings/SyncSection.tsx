import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { intlLocale } from '../../core/money';
import {
  activeProvider$, anyProviderConfigured, connect, disconnect, PROVIDERS, providerById, redirectOutcome$, type CloudProvider,
} from '../../data/cloud';
import { getSetting, repo } from '../../data/repo';
import { syncNow, syncState$ } from '../../data/syncService';
import { shareOrDownload } from '../../export/download';
import { Card } from '../components/Card';
import { ChevronIcon } from '../components/icons';
import { useToast } from '../components/toastContext';
import { ghostButtonClass } from '../components/fields';
import { useSubscribable } from '../useSubscribable';
import { backupBlob, backupFileName, parseBackup, recordCount } from './backup';
import { CloudGuideSheet, ProviderMark } from './CloudGuide';

export function SyncSection() {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const active = providerById(useSubscribable(activeProvider$));
  const state = useSubscribable(syncState$);
  const outcome = useSubscribable(redirectOutcome$);
  const [lastSync, setLastSync] = useState<number | undefined>(undefined);
  const [guide, setGuide] = useState<CloudProvider | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // Popup sign-in (Google) needs its script loaded before the tap.
  useEffect(() => { for (const p of PROVIDERS) if (p.configured()) p.preload(); }, []);

  useEffect(() => {
    let alive = true;
    void getSetting<number>('lastSyncAt').then((v) => { if (alive) setLastSync(v); });
    return () => { alive = false; };
  }, [state]);

  // A Dropbox sign-in that just came back: say how it went, once.
  useEffect(() => {
    if (!outcome) return;
    const service = providerById(outcome.provider)?.name ?? '';
    toast.show({ message: t(outcome.ok ? 'settings.sync.connected' : 'settings.sync.connectFailed', { service }) });
    redirectOutcome$.set(null);
  }, [outcome, t, toast]);

  const doConnect = async (p: CloudProvider) => {
    try {
      await connect(p.id); // redirecting services leave the page here
      setGuide(null);
      toast.show({ message: t('settings.sync.connected', { service: p.name }) });
      void syncNow();
    } catch {
      toast.show({ message: t('settings.sync.connectFailed', { service: p.name }) });
    }
  };

  const reSignIn = async () => {
    if (!active) return;
    setBusy(true);
    try {
      await active.signIn('connect');
      void syncNow();
    } catch {
      toast.show({ message: t('settings.sync.signInFailed') });
    } finally {
      setBusy(false);
    }
  };

  const doExport = async () => {
    try {
      const snap = await repo.exportSnapshot();
      await shareOrDownload(backupBlob(snap), backupFileName(Date.now()));
      toast.show({ message: t('settings.sync.backup.exported') });
    } catch {
      toast.show({ message: t('settings.sync.backup.exportFailed') });
    }
  };

  const doImport = async (file: File) => {
    try {
      const snap = parseBackup(await file.text());
      if (!snap) { toast.show({ message: t('settings.sync.backup.invalid') }); return; }
      const restored = await repo.importBackup(snap);
      if (restored.length === 0) {
        toast.show({ message: t('settings.sync.backup.imported', { count: recordCount(snap) }) });
        return;
      }
      toast.show({
        message: t('settings.sync.backup.restored', { count: restored.length, names: restored.map((g) => g.name).join('، ') }),
        actionLabel: t('common.undo'),
        onAction: () => { void Promise.all(restored.map((g) => repo.deleteGroup(g.id))); },
        duration: 6000,
      });
    } catch {
      toast.show({ message: t('settings.sync.backup.importFailed') });
    }
  };

  const lastText = lastSync === undefined
    ? t('settings.sync.never')
    : t('settings.sync.lastSync', { time: new Date(lastSync).toLocaleString(intlLocale(i18n.language)) });

  return (
    <Card>
      <h2 className="mb-3 font-semibold">{t('settings.sync.title')}</h2>
      {!anyProviderConfigured() && (
        <p className="mb-3 text-sm text-muted" data-testid="sync-not-configured">{t('settings.sync.notConfigured')}</p>
      )}
      {!active ? (
        <>
          <p className="mb-3 text-sm text-muted">{t('settings.sync.intro')}</p>
          <ul className="grid gap-2" aria-label={t('settings.sync.cloud.pick')}>
            {PROVIDERS.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => setGuide(p)} data-testid={`cloud-${p.id}`}
                  className="flex w-full items-center gap-3 rounded-2xl border border-line bg-bg p-3 text-start transition-colors hover:border-accent/50">
                  <ProviderMark id={p.id} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{p.name}</span>
                    <span className="block text-xs text-muted">
                      {p.configured() ? t(`settings.sync.cloud.providers.${p.id}.tagline`) : t('settings.sync.cloud.notAvailable')}
                    </span>
                  </span>
                  <ChevronIcon size={18} className="text-muted" />
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <>
          <div className="flex items-center gap-3">
            <ProviderMark id={active.id} />
            <div className="min-w-0 flex-1">
              <p className="font-semibold" data-testid="sync-provider">{t('settings.sync.connectedTo', { service: active.name })}</p>
              <p className="text-sm" data-testid="sync-state">{t(`settings.sync.states.${state}`, { service: active.name })}</p>
            </div>
          </div>
          <p className="mt-1.5 text-xs text-muted">{lastText}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {state === 'needsLogin' && (
              <button type="button" className={ghostButtonClass} disabled={busy} onClick={() => void reSignIn()}>
                {t('settings.sync.signInAgain')}
              </button>
            )}
            <button type="button" className={ghostButtonClass} disabled={state === 'syncing'} onClick={() => void syncNow()}>
              {t('settings.sync.syncNow')}
            </button>
            <button type="button" className={ghostButtonClass} onClick={() => setGuide(active)}>
              {t('settings.sync.howTo')}
            </button>
            <button type="button" className={ghostButtonClass} onClick={() => void disconnect()}>
              {t('settings.sync.disconnect')}
            </button>
          </div>
          <p className="mt-2 text-xs text-muted">{t('settings.sync.disconnectHint')}</p>
        </>
      )}
      <CloudGuideSheet provider={guide} onClose={() => setGuide(null)} onConnect={active ? undefined : doConnect} />

      <div className="mt-5 border-t border-line pt-4">
        <h3 className="mb-1 text-sm font-semibold">{t('settings.sync.backup.title')}</h3>
        <p className="mb-3 text-xs text-muted">{t('settings.sync.backup.hint')}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={ghostButtonClass} onClick={() => void doExport()}>
            {t('settings.sync.backup.export')}
          </button>
          <button type="button" className={ghostButtonClass} onClick={() => fileRef.current?.click()}>
            {t('settings.sync.backup.import')}
          </button>
          <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" data-testid="backup-file"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void doImport(f);
            }} />
        </div>
      </div>
    </Card>
  );
}
