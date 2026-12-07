import { useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { formatAmount, parseAmount } from '../../core/money';
import type { Group, Id, Member } from '../../core/types';
import { repo } from '../../data/repo';
import { transferParties, type Finance } from '../balances/finance';
import { inputClass, labelClass, primaryButtonClass } from '../components/fields';
import { Sheet } from '../components/Sheet';
import { useToast } from '../components/toastContext';

const FORM_ID = 'record-transfer-form';
/** Read at save time (in the submit handler, never during render). */
const savedAt = (): number => Date.now();

interface Props {
  open: boolean;
  onClose: () => void;
  group: Group;
  members: Member[];
  finance: Finance;
}

export function RecordTransferDialog({ open, onClose, group, members, finance }: Props) {
  const { t } = useTranslation();
  // Shared with the footer so the save button stays disabled while the write is in flight.
  const [pending, setPending] = useState(false);
  return (
    <Sheet open={open} onClose={onClose} title={t('settle.recordTitle')}
      footer={<RecordFooter pending={pending} />}>
      <TransferFields group={group} members={members} finance={finance} onClose={onClose} onPending={setPending} />
    </Sheet>
  );
}

function RecordFooter({ pending }: { pending: boolean }) {
  const { t } = useTranslation();
  return <button type="submit" form={FORM_ID} disabled={pending} className={primaryButtonClass}>{t('settle.recordSave')}</button>;
}

function TransferFields({ group, members, finance, onClose, onPending }: Omit<Props, 'open'> & { onPending: (v: boolean) => void }) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const lang = i18n.language === 'en' ? 'en' : 'ar';
  // Options: live members plus deleted members with a balance (labeled), so the seeded suggestion
  // is always one of the visible options and saving records exactly the parties shown.
  const parties = transferParties(members, finance, t);
  const shown = new Set(parties.map((p) => p.id));
  const first = finance.transfers.find((tr) => shown.has(tr.fromId) && shown.has(tr.toId));
  const [pickedFrom, setFromId] = useState<Id>(first?.fromId ?? parties[0]?.id ?? '');
  const [pickedTo, setToId] = useState<Id>(first?.toId ?? parties[1]?.id ?? parties[0]?.id ?? '');
  // Options can change under an open dialog (a sync removing a party): a selection that is no
  // longer an option falls back to the first suggestion, else the first option.
  const fromReset = !shown.has(pickedFrom);
  const fromId = fromReset ? first?.fromId ?? parties[0]?.id ?? '' : pickedFrom;
  const toValid = shown.has(pickedTo) && !(fromReset && pickedTo === fromId);
  const toId = toValid ? pickedTo : first?.toId ?? parties.find((p) => p.id !== fromId)?.id ?? parties[0]?.id ?? '';
  const [amountText, setAmountText] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [confirmExcess, setConfirmExcess] = useState(false);
  const pendingRef = useRef(false);

  const net = (id: Id) => finance.balances.find((b) => b.memberId === id)?.net ?? 0;
  const owedByFrom = Math.max(0, -net(fromId));
  const dueToTo = Math.max(0, net(toId));
  const amount = parseAmount(amountText, group.currency);
  const exceeds = amount !== null && (amount > owedByFrom || amount > dueToTo);
  const limit = Math.min(owedByFrom, dueToTo);
  const echo = amount === null ? null : formatAmount(amount, group.currency, lang);

  const edit = <T,>(set: (v: T) => void) => (v: T) => { set(v); setError(undefined); setConfirmExcess(false); };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (amount === null) return setError(t('settle.errors.amount'));
    if (fromId === toId || !fromId || !toId) return setError(t('settle.errors.sameMember'));
    if (exceeds && !confirmExcess) {
      setConfirmExcess(true);
      return;
    }
    if (pendingRef.current) return; // a double tap must not record the transfer twice
    pendingRef.current = true;
    onPending(true);
    repo.addSettlement({
      groupId: group.id, fromId, toId, amountMinor: amount, occurredAt: savedAt(),
      ...(note.trim() !== '' ? { note: note.trim() } : {}),
    }).then(onClose, () => toast.show({ message: t('settle.failed') }))
      .finally(() => { pendingRef.current = false; onPending(false); });
  };

  const select = (id: string, label: string, value: Id, set: (v: Id) => void) => (
    <div>
      <label htmlFor={id} className={labelClass}>{label}</label>
      <select id={id} className={inputClass} value={value} onChange={(e) => edit(set)(e.target.value)}>
        {parties.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
      </select>
    </div>
  );

  return (
    <form id={FORM_ID} onSubmit={submit} noValidate className="grid gap-4 pt-1">
      {select('transfer-from', t('settle.from'), fromId, setFromId)}
      {select('transfer-to', t('settle.to'), toId, setToId)}
      <div>
        <label htmlFor="transfer-amount" className={labelClass}>{t('settle.amount')}</label>
        <input id="transfer-amount" className={inputClass} dir="ltr" inputMode="decimal" autoComplete="off"
          value={amountText} onChange={(e) => edit(setAmountText)(e.target.value)} aria-describedby="transfer-amount-echo" />
        {/* Echo of the parsed amount, so "1,250" visibly reads as the amount that will be saved. */}
        <p id="transfer-amount-echo" aria-live="polite" className="mt-1.5 min-h-5 text-sm text-muted">
          {echo !== null && <span data-testid="amount-echo">{t('settle.amountEcho', { amount: echo })}</span>}
        </p>
      </div>
      <div>
        <label htmlFor="transfer-note" className={labelClass}>{t('settle.note')}</label>
        <input id="transfer-note" className={inputClass} maxLength={80} autoComplete="off"
          value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      {error && <p role="alert" className="text-sm text-neg">{error}</p>}
      {confirmExcess && exceeds && (
        <p role="alert" data-testid="excess-warning" className="rounded-2xl border border-neg/40 bg-neg/10 p-3 text-sm leading-relaxed text-neg">
          {t('settle.excessWarning', { limit: formatAmount(limit, group.currency, lang) })}
          {' '}{t('settle.excessConfirm')}
        </p>
      )}
    </form>
  );
}
