import { useTranslation } from 'react-i18next';
import { Card } from '../components/Card';
import { CopyIcon, MailIcon } from '../components/icons';
import { useToast } from '../components/toastContext';

export const CONTACT_EMAIL = 'hsnalsarraf@hotmail.com';

const rowClass = 'flex w-full items-center gap-3 rounded-2xl border border-line bg-bg p-3 text-start font-semibold transition-colors hover:border-accent/50';
const badgeClass = 'grid size-9 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent';

/** Settings card: write to us by email (opens the mail app), or copy the address. */
export function ContactSection() {
  const { t } = useTranslation();
  const toast = useToast();
  const subject = encodeURIComponent(t('settings.contact.subject'));

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(CONTACT_EMAIL);
      toast.show({ message: t('settings.contact.copied') });
    } catch {
      toast.show({ message: t('share.copyFailed') });
    }
  };

  return (
    <Card>
      <h2 className="mb-1 font-semibold">{t('settings.contact.title')}</h2>
      <p className="mb-3 text-sm text-muted">{t('settings.contact.body')}</p>
      <div className="grid gap-2">
        <a href={`mailto:${CONTACT_EMAIL}?subject=${subject}`} className={rowClass} data-testid="contact-email">
          <span className={badgeClass}><MailIcon size={18} /></span>
          <span className="min-w-0 flex-1">
            <span className="block">{t('settings.contact.email')}</span>
            <span className="block truncate text-xs font-normal text-muted" dir="ltr">{CONTACT_EMAIL}</span>
          </span>
        </a>
        <button type="button" className={rowClass} onClick={() => void copy()} data-testid="contact-copy">
          <span className={badgeClass}><CopyIcon size={18} /></span>{t('settings.contact.copy')}
        </button>
      </div>
    </Card>
  );
}
