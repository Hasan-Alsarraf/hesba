import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Card } from '../components/Card';
import { CloseIcon, InstallIcon } from '../components/icons';
import { dismissInstallHint, installHintDismissed } from './installState';
import { InstallSheet } from './InstallSheet';
import { useInstall } from './useInstall';

/** Home-page card inviting a browser visitor to install the app. Hidden once installed or dismissed. */
export function InstallHint() {
  const { t } = useTranslation();
  const { installed, install, stepsOpen, closeSteps } = useInstall();
  const [hidden, setHidden] = useState(installHintDismissed);
  if (installed || hidden) return <InstallSheet open={stepsOpen} onClose={closeSteps} />;

  return (
    <>
      <Card className="mt-4 p-3.5" data-testid="install-hint">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-accent/15 text-accent"><InstallIcon size={20} /></span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">{t('install.hintTitle')}</span>
            <span className="block text-sm leading-relaxed text-muted">{t('install.hintBody')}</span>
          </span>
          <button type="button" aria-label={t('install.hideHint')} onClick={() => { dismissInstallHint(); setHidden(true); }}
            className="-me-1 -mt-1 grid size-8 shrink-0 place-items-center rounded-full text-muted hover:text-ink">
            <CloseIcon size={16} />
          </button>
        </div>
        <button type="button" onClick={() => void install()}
          className="mt-3 w-full rounded-2xl bg-sunset px-4 py-2.5 font-semibold text-on-accent shadow-glow transition-transform active:scale-[0.98]">
          {t('install.button')}
        </button>
      </Card>
      <InstallSheet open={stepsOpen} onClose={closeSteps} />
    </>
  );
}
