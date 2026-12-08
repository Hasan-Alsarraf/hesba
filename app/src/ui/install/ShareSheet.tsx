import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { CopyIcon, ShareIcon } from '../components/icons';
import { ghostButtonClass, primaryButtonClass } from '../components/fields';
import { Sheet } from '../components/Sheet';
import { useToast } from '../components/toastContext';
import { appUrl } from './installState';
import { qrPath } from './qr';

function QrCode({ text, label }: { text: string; label: string }) {
  const { size, d } = useMemo(() => qrPath(text), [text]);
  // Always black on white, whatever the theme: phone cameras read that best.
  return (
    <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} data-testid="share-qr"
      className="mx-auto block size-56 rounded-2xl bg-white p-1 shadow-card" shapeRendering="crispEdges">
      <path d={d} fill="#111" />
    </svg>
  );
}

export function ShareSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const url = appUrl();
  const message = t('share.message');
  const canShare = typeof navigator.share === 'function';

  const share = async () => {
    try {
      await navigator.share({ title: 'Hesba', text: message, url });
    } catch { /* the user closed the share sheet */ }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast.show({ message: t('share.copied') });
    } catch {
      toast.show({ message: t('share.copyFailed') });
    }
  };
  const whatsapp = `https://wa.me/?text=${encodeURIComponent(`${message}\n${url}`)}`;

  return (
    <Sheet open={open} onClose={onClose} title={t('share.title')}>
      <div className="grid gap-4 pt-1">
        <QrCode text={url} label={t('share.qrLabel')} />
        <p dir="ltr" className="select-all break-all text-center text-sm font-medium" data-testid="share-url">{url}</p>
        <p className="text-center text-sm leading-relaxed text-muted">{t('share.body')}</p>
        <div className="grid gap-2">
          {canShare && (
            <button type="button" className={`${primaryButtonClass} inline-flex items-center justify-center gap-2`} onClick={() => void share()}>
              <ShareIcon size={18} /> {t('share.native')}
            </button>
          )}
          <a href={whatsapp} target="_blank" rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#25d366] px-5 py-3 font-semibold text-[#073b1c] transition-transform active:scale-[0.98]">
            {t('share.whatsapp')}
          </a>
          <button type="button" className={`${ghostButtonClass} inline-flex items-center justify-center gap-2 py-2.5`} onClick={() => void copy()}>
            <CopyIcon size={18} /> {t('share.copy')}
          </button>
        </div>
      </div>
    </Sheet>
  );
}
