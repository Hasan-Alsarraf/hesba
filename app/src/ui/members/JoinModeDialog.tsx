import { useTranslation } from 'react-i18next';
import { Sheet } from '../components/Sheet';

interface JoinModeDialogProps {
  open: boolean;
  /** The member being added (kept while the sheet animates out). */
  name: string;
  /** Expenses that "from the start" would modify. */
  affected: number;
  onChoose: (mode: 'now' | 'fromStart') => void;
  onClose: () => void;
}

/** Asked when someone joins a group that already has expenses: share from now, or from the start? */
export function JoinModeDialog({ open, name, affected, onChoose, onClose }: JoinModeDialogProps) {
  const { t } = useTranslation();
  return (
    <Sheet open={open} onClose={onClose} title={t('members.joinTitle', { name })}>
      <p className="leading-relaxed text-muted">{t('members.joinBody', { name })}</p>
      <p className="mt-3 inline-block rounded-full bg-card-2 px-3 py-1 text-sm font-semibold text-accent-2">
        {t('members.affected', { n: affected })}
      </p>
      <div className="mt-5 grid gap-3">
        <button type="button" onClick={() => onChoose('now')}
          className="rounded-2xl border border-line bg-card-2 p-4 text-start transition-colors hover:border-accent/50">
          <span className="block font-bold">{t('members.joinNow')}</span>
          <span className="mt-0.5 block text-sm text-muted">{t('members.joinNowHint')}</span>
        </button>
        <button type="button" onClick={() => onChoose('fromStart')}
          className="rounded-2xl bg-sunset p-4 text-start text-on-accent shadow-glow transition-transform active:scale-[0.98]">
          <span className="block font-bold">{t('members.joinFromStart')}</span>
          <span className="mt-0.5 block text-sm opacity-80">{t('members.joinFromStartHint')}</span>
        </button>
      </div>
    </Sheet>
  );
}
