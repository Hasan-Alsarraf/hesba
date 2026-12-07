import { useTranslation } from 'react-i18next';
import { formatAmount, intlLocale } from '../../core/money';
import type { Expense, Group, Member } from '../../core/types';
import { Card } from '../components/Card';
import { StaggerItem, StaggerList } from '../components/StaggerList';
import { Placeholder } from '../pages/PageHeader';
import { dayKey, type Lang } from './amountText';
import { emojiOf } from './categories';

interface ExpensesTabProps {
  group: Group;
  /** Every member, deleted ones included (an expense may still reference one; shown with a marker). */
  members: Member[];
  /** Non-deleted expenses. */
  expenses: Expense[];
  onOpen: (expense: Expense) => void;
}

/** Expenses grouped by local day, newest day first and newest expense first within a day. */
export function ExpensesTab({ group, members, expenses, onOpen }: ExpensesTabProps) {
  const { t, i18n } = useTranslation();
  const lang: Lang = i18n.language === 'en' ? 'en' : 'ar';
  if (expenses.length === 0) return <Placeholder text={t('expenses.empty')} />;

  const names = new Map(members.map((m) => [m.id, m.deleted ? t('members.deletedName', { name: m.name }) : m.name]));
  const sorted = [...expenses].sort((a, b) => b.occurredAt - a.occurredAt || b.seq - a.seq);
  const days: { key: string; at: number; items: Expense[] }[] = [];
  for (const e of sorted) {
    const key = dayKey(e.occurredAt);
    const last = days[days.length - 1];
    if (last?.key === key) last.items.push(e);
    else days.push({ key, at: e.occurredAt, items: [e] });
  }
  const heading = new Intl.DateTimeFormat(intlLocale(lang), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <div className="grid gap-5">
      {days.map((day) => (
        <section key={day.key} aria-label={heading.format(day.at)}>
          <h3 className="mb-2 px-1 text-sm font-medium text-muted">{heading.format(day.at)}</h3>
          <StaggerList className="grid gap-2.5">
            {day.items.map((e) => (
              <StaggerItem key={e.id}>
                <Card interactive className="p-0">
                  <button type="button" data-testid="expense-row" onClick={() => onOpen(e)}
                    className="flex w-full items-center gap-3 rounded-3xl p-3.5 text-start">
                    <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-2xl bg-card-2 text-xl">{emojiOf(e.category)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{e.description || t(`expenses.categories.${e.category}`)}</span>
                      <span className="block truncate text-xs text-muted">
                        {t('expenses.paidBy', { name: names.get(e.payerId) ?? '' })} · {t('expenses.participantCount', { count: e.participantIds.length })}
                      </span>
                    </span>
                    <span className="tabular shrink-0 font-bold">{formatAmount(e.amountMinor, group.currency, lang)}</span>
                  </button>
                </Card>
              </StaggerItem>
            ))}
          </StaggerList>
        </section>
      ))}
    </div>
  );
}
