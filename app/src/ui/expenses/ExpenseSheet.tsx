import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { currencyDecimals, formatAmount, parseAmount } from '../../core/money';
import { activeMembers, defaultParticipants } from '../../core/membership';
import { splitExpense } from '../../core/split';
import type { Category, Expense, Group, Id, Member } from '../../core/types';
import { repo } from '../../data/repo';
import { Avatar } from '../components/Avatar';
import { inputClass, labelClass, primaryButtonClass } from '../components/fields';
import { useShake } from '../components/motion';
import { Sheet } from '../components/Sheet';
import { useToast } from '../components/toastContext';
import { minorToInput, toLocalInput, type Lang } from './amountText';
import { AmountPad } from './AmountPad';
import { CATEGORIES } from './categories';
import { ParticipantPicker } from './ParticipantPicker';

const FORM_ID = 'expense-form';
export const UNDO_MS = 5000;

type SaveInput = Parameters<typeof repo.saveExpense>[0];

interface ExpenseSheetProps {
  open: boolean;
  onClose: () => void;
  group: Group;
  /**
   * Every member of the group, deleted ones included, by join order. Deleted members are never
   * offered for a new expense; on an edit those already on the expense stay (labeled) so saving
   * does not silently re-split it.
   */
  members: Member[];
  /** All expenses including soft-deleted ones (the next seq must skip them too). */
  allExpenses: Expense[];
  /** Present when editing. */
  expense?: Expense;
}

export function ExpenseSheet({ open, onClose, group, members, allExpenses, expense }: ExpenseSheetProps) {
  const { t } = useTranslation();
  const toast = useToast();

  const save = async (input: SaveInput) => {
    try {
      await repo.saveExpense(input);
      onClose();
    } catch {
      toast.show({ message: t('expenses.saveFailed') });
    }
  };

  const remove = async () => {
    if (!expense) return;
    try {
      await repo.deleteExpense(expense.id);
    } catch {
      toast.show({ message: t('expenses.saveFailed') });
      return;
    }
    onClose();
    toast.show({
      message: t('expenses.deleted'),
      actionLabel: t('common.undo'),
      duration: UNDO_MS,
      onAction: () => { void repo.restoreExpense(expense.id).catch(() => toast.show({ message: t('expenses.saveFailed') })); },
    });
  };

  const empty = expense ? members.length === 0 : !members.some((m) => !m.deleted);
  return (
    <Sheet open={open} onClose={onClose} title={expense ? t('expenses.editTitle') : t('expenses.addTitle')}
      footer={<button type="submit" form={FORM_ID} className={primaryButtonClass} disabled={empty}>{t('expenses.save')}</button>}>
      {empty ? (
        <p className="py-6 text-center text-sm leading-relaxed text-muted">{t('expenses.noMembers')}</p>
      ) : (
        <ExpenseFields key={expense?.id ?? 'new'} group={group} members={members} allExpenses={allExpenses}
          expense={expense} onSave={save} onDelete={() => void remove()} />
      )}
    </Sheet>
  );
}

interface FieldsProps extends Pick<ExpenseSheetProps, 'group' | 'members' | 'allExpenses' | 'expense'> {
  onSave: (input: SaveInput) => Promise<void>;
  onDelete: () => void;
}

function sameSet(a: ReadonlySet<Id>, b: readonly Id[]): boolean {
  return a.size === b.length && b.every((id) => a.has(id));
}

function ExpenseFields({ group, members, allExpenses, expense, onSave, onDelete }: FieldsProps) {
  const { t, i18n } = useTranslation();
  const lang: Lang = i18n.language === 'en' ? 'en' : 'ar';
  const currency = group.currency;

  const [now] = useState(() => Date.now());
  const [amountText, setAmountText] = useState(() => (expense ? minorToInput(expense.amountMinor, currency) : ''));
  const [occurredAt, setOccurredAt] = useState(expense?.occurredAt ?? now);
  const [description, setDescription] = useState(expense?.description ?? '');
  const [category, setCategory] = useState<Category>(expense?.category ?? 'other');
  const [selected, setSelected] = useState<Set<Id>>(
    () => new Set(expense ? expense.participantIds : defaultParticipants(members, now)),
  );
  // Until the user edits the participants, changing the date re-derives the default set.
  const [touched, setTouched] = useState(expense !== undefined);
  const [errors, setErrors] = useState<{ amount?: string; participants?: string }>({});
  const [saving, setSaving] = useState(false);
  const [amountShake, shakeAmount] = useShake<HTMLDivElement>();
  const [partsShake, shakeParts] = useShake<HTMLDivElement>();

  const label = (m: Member) => (m.deleted ? t('members.deletedName', { name: m.name }) : m.name);
  // Deleted members already on the stored expense in the same role: kept, never newly offered.
  const keptParts = new Set(expense ? expense.participantIds : []);
  const pickable = members.filter((m) => !m.deleted || keptParts.has(m.id));
  const keptDeleted = (ids: Iterable<Id>) => [...ids].filter((id) => members.some((m) => m.deleted && m.id === id));

  const payerOptions = activeMembers(members, now);
  const payerList = expense && !payerOptions.some((m) => m.id === expense.payerId)
    ? [...payerOptions, ...members.filter((m) => m.id === expense.payerId)]
    : payerOptions;
  const [payerId, setPayerId] = useState<Id>(() => {
    if (expense) return expense.payerId;
    const last = allExpenses.filter((e) => !e.deleted).reduce<Expense | undefined>((m, e) => (!m || e.seq > m.seq ? e : m), undefined);
    if (last && payerOptions.some((m) => m.id === last.payerId)) return last.payerId;
    return (payerOptions[0] ?? members.find((m) => !m.deleted) ?? members[0]).id;
  });

  const amountMinor = parseAmount(amountText, currency);
  // All members (deleted included) by join order: the same order the balances use.
  const memberOrder = [...members].sort((a, b) => a.joinOrder - b.joinOrder).map((m) => m.id);
  const seq = expense?.seq ?? allExpenses.reduce((m, e) => Math.max(m, e.seq), -1) + 1;
  const shares = amountMinor !== null && selected.size > 0
    ? splitExpense({ amountMinor, seq, participantIds: memberOrder.filter((id) => selected.has(id)) }, memberOrder)
    : null;

  const toggle = (id: Id) => {
    setTouched(true);
    setErrors((e) => ({ ...e, participants: undefined }));
    setSelected((cur) => {
      const next = new Set(cur);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  };

  const changeDate = (value: string) => {
    const ms = new Date(value).getTime();
    if (Number.isNaN(ms)) return;
    setOccurredAt(ms);
    if (!touched) setSelected(new Set(defaultParticipants(members, ms)));
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const bad: typeof errors = {};
    if (amountMinor === null) bad.amount = t('expenses.errors.amount');
    if (selected.size === 0) bad.participants = t('expenses.errors.participants');
    setErrors(bad);
    if (bad.amount) shakeAmount();
    if (bad.participants) shakeParts();
    if (amountMinor === null || bad.participants) return;
    setSaving(true);
    void onSave({
      ...(expense ? { id: expense.id } : {}),
      groupId: group.id,
      payerId,
      amountMinor,
      description: description.trim(),
      category,
      occurredAt,
      // A deleted participant kept on an edit does not make it "not for everyone".
      forAll: sameSet(selected, [...defaultParticipants(members, occurredAt), ...keptDeleted(selected)]),
      participantIds: memberOrder.filter((id) => selected.has(id)),
    }).finally(() => setSaving(false));
  };

  const money = (minor: number) => formatAmount(minor, currency, lang);
  const sectionTitle = 'mb-2 text-sm font-medium text-muted';

  return (
    <form id={FORM_ID} onSubmit={submit} noValidate className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-6 pt-1">
      <section>
        <AmountPad value={amountText} decimals={currencyDecimals(currency)} currency={currency}
          shakeRef={amountShake} invalid={Boolean(errors.amount)} describedBy={errors.amount ? 'amount-error' : undefined}
          onChange={(v) => { setAmountText(v); setErrors((er) => ({ ...er, amount: undefined })); }} />
        {errors.amount && <p id="amount-error" role="alert" className="mt-2 text-center text-sm text-neg">{errors.amount}</p>}
      </section>

      <section>
        <h3 className={sectionTitle}>{t('expenses.payer')}</h3>
        <div role="radiogroup" aria-label={t('expenses.payer')} className="-mx-5 flex gap-3 overflow-x-auto px-5 pb-1">
          {payerList.map((m) => {
            const on = m.id === payerId;
            return (
              <button key={m.id} type="button" role="radio" aria-checked={on} onClick={() => setPayerId(m.id)}
                className={`flex w-16 shrink-0 flex-col items-center gap-1 rounded-2xl border px-1 py-2 transition-colors ${on ? 'border-accent bg-accent/10' : 'border-transparent'}`}>
                <Avatar name={m.name} size="md" muted={m.leftAt !== undefined} />
                <span className={`w-full truncate text-center text-xs ${on ? 'font-semibold text-ink' : 'text-muted'}`}>{label(m)}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section>
        <label htmlFor="expense-description" className={labelClass}>{t('expenses.description')}</label>
        <input id="expense-description" className={inputClass} value={description} maxLength={80} autoComplete="off"
          placeholder={t('expenses.descriptionPlaceholder')} onChange={(e) => setDescription(e.target.value)} />
      </section>

      <section>
        <h3 className={sectionTitle}>{t('expenses.category')}</h3>
        <div role="radiogroup" aria-label={t('expenses.category')} className="flex flex-wrap gap-2">
          {CATEGORIES.map((c) => {
            const on = c.value === category;
            return (
              <button key={c.value} type="button" role="radio" aria-checked={on} onClick={() => setCategory(c.value)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-colors ${on ? 'border-accent bg-accent/10 font-semibold' : 'border-line bg-bg text-muted'}`}>
                <span aria-hidden="true">{c.emoji}</span>{t(`expenses.categories.${c.value}`)}
              </button>
            );
          })}
        </div>
      </section>

      <section>
        <h3 className={sectionTitle}>{t('expenses.participants')}</h3>
        <div ref={partsShake}>
          <ParticipantPicker members={pickable} selected={selected} onToggle={toggle} />
        </div>
        {errors.participants && <p role="alert" className="mt-2 text-sm text-neg">{errors.participants}</p>}
      </section>

      {shares && (
        <section aria-label={t('expenses.preview')} className="rounded-2xl border border-line bg-bg p-3">
          <h3 className={sectionTitle}>{t('expenses.preview')}</h3>
          <ul className="grid gap-1.5">
            {members.filter((m) => shares.has(m.id)).map((m) => (
              <li key={m.id} data-testid="share-row" className="flex items-center gap-2 text-sm">
                <Avatar name={m.name} size="sm" />
                <span className="flex-1 truncate">{label(m)}</span>
                <span className="tabular font-semibold">{money(shares.get(m.id)!)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <label htmlFor="expense-date" className={labelClass}>{t('expenses.date')}</label>
        <input id="expense-date" type="datetime-local" className={`${inputClass} block w-full min-w-0 appearance-none`} dir="ltr" value={toLocalInput(occurredAt)}
          onChange={(e) => changeDate(e.target.value)} />
      </section>

      {expense && (
        <button type="button" onClick={onDelete}
          className="rounded-2xl border border-neg/40 px-5 py-3 font-semibold text-neg transition-colors hover:bg-neg/10">
          {t('expenses.delete')}
        </button>
      )}
    </form>
  );
}
