import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Card } from '../components/Card';
import { CheckIcon, InstallIcon, ShareIcon } from '../components/icons';
import { InstallSheet } from './InstallSheet';
import { ShareSheet } from './ShareSheet';
import { useInstall } from './useInstall';

const rowClass = 'flex w-full items-center gap-3 rounded-2xl border border-line bg-bg p-3 text-start font-semibold transition-colors hover:border-accent/50';
const badgeClass = 'grid size-9 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent';

/** Settings card: install on this device, and share the app (link, WhatsApp, QR code). */
export function AppSection() {
  const { t } = useTranslation();
  const { installed, install, stepsOpen, closeSteps } = useInstall();
  const [sharing, setSharing] = useState(false);

  return (
    <Card>
      <h2 className="mb-1 font-semibold">{t('settings.app.title')}</h2>
      <p className="mb-3 text-sm text-muted">{t('settings.app.body')}</p>
      <div className="grid gap-2">
        {installed ? (
          <p className="flex items-center gap-3 rounded-2xl border border-line bg-bg p-3 text-sm" data-testid="app-installed">
            <span className={badgeClass}><CheckIcon size={18} /></span>{t('install.installed')}
          </p>
        ) : (
          <button type="button" className={rowClass} onClick={() => void install()} data-testid="install-app">
            <span className={badgeClass}><InstallIcon size={18} /></span>{t('install.button')}
          </button>
        )}
        <button type="button" className={rowClass} onClick={() => setSharing(true)} data-testid="share-app">
          <span className={badgeClass}><ShareIcon size={18} /></span>{t('share.button')}
        </button>
      </div>
      <InstallSheet open={stepsOpen} onClose={closeSteps} />
      <ShareSheet open={sharing} onClose={() => setSharing(false)} />
    </Card>
  );
}
