import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { formatAmount } from '../../core/money';
import type { Expense } from '../../core/types';
import { getGroup, isCurrencyLocked, listExpenses, listMembers, listSettlements } from '../../data/repo';
import { BalancesTab } from '../balances/BalancesTab';
import { deriveFinance } from '../balances/finance';
import { Card } from '../components/Card';
import { Fab } from '../components/Fab';
import { ReportIcon, UsersIcon } from '../components/icons';
import { EASE_OUT } from '../components/motion';
import { Tabs } from '../components/Tabs';
import { ExpenseSheet } from '../expenses/ExpenseSheet';
import { ExpensesTab } from '../expenses/ExpensesTab';
import { GroupForm } from '../groups/GroupForm';
import { SettleTab } from '../settle/SettleTab';
import { useLive } from '../useLive';
import { Placeholder } from './PageHeader';

export type GroupTab = 'expenses' | 'balances' | 'settle';
const TABS: readonly GroupTab[] = ['expenses', 'balances', 'settle'];

export function GroupPage({ tab }: { tab: GroupTab }) {
  const { t, i18n } = useTranslation();
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const group = useLive(async () => {
    const g = await getGroup(id);
    return g && !g.deleted ? g : null;
  }, [id]);
  const hasExpenses = useLive(async () => await isCurrencyLocked(id), [id]) ?? false;
  const data = useLive(async () => {
    const allMembers = await listMembers(id, { includeDeleted: true });
    const members = allMembers.filter((m) => !m.deleted);
    return {
      members,
      allMembers,
      all: await listExpenses(id, { includeDeleted: true }),
      settlements: await listSettlements(id),
    };
  }, [id]);
  const [sheet, setSheet] = useState<{ open: boolean; expense?: Expense }>({ open: false });
  const [editing, setEditing] = useState(false);

  if (group === null) return <Placeholder text={t('group.notFound')} />;

  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const expenses = data?.all.filter((e) => !e.deleted);
  const total = expenses?.reduce((sum, e) => sum + e.amountMinor, 0);
  const finance = data && expenses ? deriveFinance(data.allMembers, expenses, data.settlements) : undefined;
  // Exact shares (to the smallest unit). One value when everyone's share is equal, else the exact range.
  const shares = finance?.balances.map((b) => b.share).filter((s) => s > 0) ?? [];
  const minShare = shares.length ? Math.min(...shares) : undefined;
  const maxShare = shares.length ? Math.max(...shares) : undefined;
  const sameShare = minShare === maxShare;
  const money = (minor: number | undefined) => (group && minor !== undefined ? formatAmount(minor, group.currency, lang) : '—');

  return (
    <>
      <Card tone="sunset" className="relative mt-3 overflow-hidden p-5">
        <div aria-hidden="true" className="absolute -start-12 -bottom-16 size-48 rounded-full bg-white/20 blur-2xl" />
        <div className="relative flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-2xl bg-white/30 text-2xl" aria-hidden="true">{group?.icon}</span>
          <h1 className="flex-1 truncate text-xl font-bold">{group?.name ?? ' '}</h1>
          {group && (
            <button type="button" onClick={() => setEditing(true)}
              className="rounded-xl bg-white/25 px-3 py-1.5 text-sm font-semibold transition-colors hover:bg-white/35">
              {t('group.edit')}
            </button>
          )}
        </div>
        <dl className="relative mt-5 grid grid-cols-2 gap-4">
          <div>
            <dt className="text-xs font-medium opacity-75">{t('group.total')}</dt>
            <dd data-testid="group-total" className="tabular mt-0.5 text-2xl font-bold">{money(total)}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium opacity-75">{sameShare ? t('group.perPerson') : t('group.perPersonVaries')}</dt>
            <dd data-testid="group-per-person" className={`tabular mt-0.5 font-bold ${sameShare ? 'text-2xl' : 'text-base leading-snug'}`}>
              {minShare === undefined ? '—' : sameShare ? money(minShare) : <bdi>{money(minShare)} – {money(maxShare)}</bdi>}
            </dd>
          </div>
        </dl>
      </Card>

      <div className="mt-3 flex gap-2">
        <Link to={`/g/${id}/members`} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-card px-3.5 py-1.5 text-sm text-muted transition-colors hover:text-ink">
          <UsersIcon size={16} /> {t('group.members')}
        </Link>
        <Link to={`/g/${id}/report`} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-card px-3.5 py-1.5 text-sm text-muted transition-colors hover:text-ink">
          <ReportIcon size={16} /> {t('group.report')}
        </Link>
      </div>

      <Tabs className="mt-5" label={group?.name ?? ''} value={tab}
        items={TABS.map((v) => ({ value: v, label: t(`group.tabs.${v}`) }))}
        onChange={(v) => navigate(`/g/${id}/${v}`, { replace: true })} />

      <AnimatePresence mode="wait" initial={false}>
        <motion.section key={tab} role="tabpanel" className="mt-4"
          initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.25, ease: EASE_OUT }}>
          {tab === 'expenses' && group && data && expenses
            ? <ExpensesTab group={group} members={data.allMembers} expenses={expenses} onOpen={(expense) => setSheet({ open: true, expense })} />
            : tab === 'balances' && group && data && finance
              ? <BalancesTab group={group} members={data.members} finance={finance} />
              : tab === 'settle' && group && data && finance
                ? <SettleTab group={group} members={data.members} finance={finance} settlements={data.settlements} />
                : null}
        </motion.section>
      </AnimatePresence>

      {group && <GroupForm open={editing} onClose={() => setEditing(false)} group={group} hasExpenses={hasExpenses} />}
      <Fab label={t('group.addExpense')} onClick={() => setSheet({ open: true })} />
      {group && data && (
        <ExpenseSheet open={sheet.open} onClose={() => setSheet((s) => ({ ...s, open: false }))} group={group}
          members={data.allMembers} allExpenses={data.all} expense={sheet.expense} />
      )}
    </>
  );
}
