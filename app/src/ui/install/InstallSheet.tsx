import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AddSquareIcon, CopyIcon, InstallIcon, IosShareIcon, MenuDotsIcon } from '../components/icons';
import { ghostButtonClass } from '../components/fields';
import { Sheet } from '../components/Sheet';
import { useToast } from '../components/toastContext';
import { appUrl, installVariant, type InstallVariant as Variant } from './installState';

/** The symbol to look for at each step, drawn like the real button. */
const STEP_ICONS: Record<Variant, (ReactNode | null)[]> = {
  ios: [<IosShareIcon key="s" size={18} />, <AddSquareIcon key="a" size={18} />, null],
  iosOther: [<IosShareIcon key="s" size={18} />, <AddSquareIcon key="a" size={18} />],
  android: [<MenuDotsIcon key="m" size={18} />, <InstallIcon key="i" size={18} />, null],
  desktop: [null, <InstallIcon key="i" size={18} />, null],
};

/** Manual "Add to Home Screen" / "Install" steps for this device, used when the browser has no install dialog. */
export function InstallSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const variant = installVariant();
  const steps = t(`install.${variant}.steps`, { returnObjects: true }) as string[];
  const note = t(`install.${variant}.note`, { defaultValue: '' });

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(appUrl());
      toast.show({ message: t('share.copied') });
    } catch {
      toast.show({ message: t('share.copyFailed') });
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title={t('install.sheetTitle')}>
      <div className="grid gap-4 pt-1" data-testid={`install-steps-${variant}`}>
        <ol className="grid gap-3">
          {steps.map((s, i) => (
            <li key={i} className="flex gap-3 text-[0.95rem] leading-relaxed">
              <span className="tabular grid size-7 shrink-0 place-items-center rounded-full bg-accent/15 text-sm font-bold text-accent">{i + 1}</span>
              <span className="min-w-0 flex-1 pt-0.5">{s}</span>
              {STEP_ICONS[variant][i] && (
                <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-line bg-bg text-accent">
                  {STEP_ICONS[variant][i]}
                </span>
              )}
            </li>
          ))}
        </ol>
        {note && <p className="rounded-2xl border border-line bg-bg p-3 text-sm leading-relaxed text-muted">{note}</p>}
        <p className="text-sm leading-relaxed text-muted">{t('install.after')}</p>
        {variant !== 'ios' && (
          <button type="button" className={`${ghostButtonClass} justify-self-start`} onClick={() => void copy()}>
            <span className="inline-flex items-center gap-2"><CopyIcon size={18} /> {t('install.copyLink')}</span>
          </button>
        )}
      </div>
    </Sheet>
  );
}
