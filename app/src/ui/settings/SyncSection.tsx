import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { intlLocale } from '../../core/money';
import { getSetting, repo } from '../../data/repo';
import { isGoogleConfigured, preloadGoogle, signIn, signOut, signedIn$ } from '../../data/googleAuth';
import { syncNow, syncState$ } from '../../data/syncService';
import { shareOrDownload } from '../../export/download';
import { Card } from '../components/Card';
import { useToast } from '../components/toastContext';
import { ghostButtonClass, primaryButtonClass } from '../components/fields';
import { useSubscribable } from '../useSubscribable';
import { backupBlob, backupFileName, parseBackup, recordCount } from './backup';

export function SyncSection() {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const configured = isGoogleConfigured();
  const signedIn = useSubscribable(signedIn$);
  const state = useSubscribable(syncState$);
  const [lastSync, setLastSync] = useState<number | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => { preloadGoogle(); }, []);

  useEffect(() => {
    let alive = true;
    void getSetting<number>('lastSyncAt').then((v) => { if (alive) setLastSync(v); });
    return () => { alive = false; };
  }, [state]);

  const doSignIn = async () => {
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
      await repo.importSnapshot(snap);
      toast.show({ message: t('settings.sync.backup.imported', { count: recordCount(snap) }) });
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
      {!configured ? (
        <p className="text-sm text-muted" data-testid="sync-not-configured">{t('settings.sync.notConfigured')}</p>
      ) : !signedIn ? (
        <>
          <p className="mb-3 text-sm text-muted">{t('settings.sync.intro')}</p>
          <button type="button" className={primaryButtonClass} disabled={busy} onClick={() => void doSignIn()}>
            {t('settings.sync.signIn')}
          </button>
        </>
      ) : (
        <>
          <p className="text-sm" data-testid="sync-state">{t(`settings.sync.states.${state}`)}</p>
          <p className="mt-1 text-xs text-muted">{lastText}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {state === 'needsLogin' && (
              <button type="button" className={ghostButtonClass} disabled={busy} onClick={() => void doSignIn()}>
                {t('settings.sync.signInAgain')}
              </button>
            )}
            <button type="button" className={ghostButtonClass} disabled={state === 'syncing'} onClick={() => void syncNow()}>
              {t('settings.sync.syncNow')}
            </button>
            <button type="button" className={ghostButtonClass} onClick={() => void signOut()}>
              {t('settings.sync.signOut')}
            </button>
          </div>
        </>
      )}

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
