import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatAmount, intlLocale } from '../../core/money';
import type { Transfer } from '../../core/settle';
import type { Group, Member, Settlement } from '../../core/types';
import { repo } from '../../data/repo';
import { memberLabel, transferParties, type Finance } from '../balances/finance';
import { Avatar } from '../components/Avatar';
import { Card } from '../components/Card';
import { ghostButtonClass } from '../components/fields';
import { StaggerItem, StaggerList } from '../components/StaggerList';
import { useToast } from '../components/toastContext';
import { UNDO_MS } from '../expenses/ExpenseSheet';
import { Placeholder } from '../pages/PageHeader';
import { RecordTransferDialog } from './RecordTransferDialog';

interface SettleTabProps {
  group: Group;
  members: Member[];
  finance: Finance;
  /** Non-deleted settlements. */
  settlements: Settlement[];
}

export function SettleTab({ group, members, finance, settlements }: SettleTabProps) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const [recording, setRecording] = useState(false);
  const { transfers } = finance;
  const name = (id: string) => memberLabel(finance, id, t);
  const money = (n: number) => formatAmount(n, group.currency, lang);
  const fail = () => toast.show({ message: t('settle.failed') });

  // In-flight guard: a double tap must not record the same transfer twice. The ref blocks the
  // second tap synchronously; the state disables the button until the write settles.
  const pendingRef = useRef(false);
  const [pending, setPending] = useState(false);
  const markDone = (tr: Transfer) => {
    if (pendingRef.current) return;
    pendingRef.current = true;
    setPending(true);
    repo.addSettlement({ groupId: group.id, fromId: tr.fromId, toId: tr.toId, amountMinor: tr.amountMinor, occurredAt: Date.now() })
      .catch(fail)
      .finally(() => { pendingRef.current = false; setPending(false); });
  };

  const remove = (s: Settlement) => {
    repo.deleteSettlement(s.id).then(() => {
      toast.show({
        message: t('settle.deleted'), actionLabel: t('common.undo'), duration: UNDO_MS,
        onAction: () => { void repo.restoreSettlement(s.id).catch(fail); },
      });
    }, fail);
  };

  const date = new Intl.DateTimeFormat(intlLocale(lang), { day: 'numeric', month: 'long', year: 'numeric' });
  const sorted = [...settlements].sort((a, b) => b.occurredAt - a.occurredAt);

  return (
    <div className="grid gap-6">
      <section aria-label={t('settle.suggested')}>
        <h3 className="px-1 text-sm font-medium text-muted">{t('settle.suggested')}</h3>
        {transfers.length > 0 && <p className="mb-2 px-1 text-xs text-muted">{t('settle.exactHint')}</p>}
        {transfers.length === 0 && <div className="mb-2" />}
        {transfers.length === 0 ? (
          <div data-testid="all-settled">
            <Placeholder text={t('settle.allSettled')} />
          </div>
        ) : (
          <StaggerList className="grid gap-2.5">
            {transfers.map((tr) => (
              <StaggerItem key={`${tr.fromId}-${tr.toId}`}>
                <Card data-testid="transfer-row" className="flex items-center gap-3 p-3.5">
                  <Avatar name={name(tr.fromId)} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">
                      {t('settle.transferLine', { from: name(tr.fromId), to: name(tr.toId) })}
                    </span>
                    <span className="tabular block text-sm font-bold text-neg">{money(tr.amountMinor)}</span>
                  </span>
                  <button type="button" className={ghostButtonClass} disabled={pending} onClick={() => markDone(tr)}>{t('settle.done')}</button>
                </Card>
              </StaggerItem>
            ))}
          </StaggerList>
        )}
        {transferParties(members, finance, t).length >= 2 && (
          <button type="button" className={`${ghostButtonClass} mt-3 py-2.5`} onClick={() => setRecording(true)}>
            {t('settle.record')}
          </button>
        )}
      </section>

      <section aria-label={t('settle.completed')}>
        <h3 className="mb-2 px-1 text-sm font-medium text-muted">{t('settle.completed')}</h3>
        {sorted.length === 0 ? (
          <p className="px-1 text-sm text-muted">{t('settle.noneCompleted')}</p>
        ) : (
          <StaggerList className="grid gap-2.5">
            {sorted.map((s) => (
              <StaggerItem key={s.id}>
                <Card data-testid="settlement-row" className="flex items-center gap-3 p-3.5">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">
                      {t('settle.transferLine', { from: name(s.fromId), to: name(s.toId) })}
                    </span>
                    <span className="block truncate text-xs text-muted">
                      {date.format(s.occurredAt)}{s.note ? ` · ${s.note}` : ''}
                    </span>
                  </span>
                  <span className="tabular shrink-0 font-bold">{money(s.amountMinor)}</span>
                  <button type="button" className={`${ghostButtonClass} text-neg`} onClick={() => remove(s)}>{t('settle.delete')}</button>
                </Card>
              </StaggerItem>
            ))}
          </StaggerList>
        )}
      </section>

      <RecordTransferDialog open={recording} onClose={() => setRecording(false)} group={group} members={members} finance={finance} />
    </div>
  );
}
