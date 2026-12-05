import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { getGroup, listExpenses } from '../../data/repo';
import { Card } from '../components/Card';
import { Fab } from '../components/Fab';
import { ReportIcon, UsersIcon } from '../components/icons';
import { EASE_OUT } from '../components/motion';
import { Sheet } from '../components/Sheet';
import { Tabs } from '../components/Tabs';
import { GroupForm } from '../groups/GroupForm';
import { useLive } from '../useLive';
import { Placeholder } from './PageHeader';

export type GroupTab = 'expenses' | 'balances' | 'settle';
const TABS: readonly GroupTab[] = ['expenses', 'balances', 'settle'];

export function GroupPage({ tab }: { tab: GroupTab }) {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const group = useLive(async () => {
    const g = await getGroup(id);
    return g && !g.deleted ? g : null;
  }, [id]);
  const hasExpenses = useLive(async () => (await listExpenses(id)).length > 0, [id]) ?? false;
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(false);

  if (group === null) return <Placeholder text={t('group.notFound')} />;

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
            <dd className="tabular mt-0.5 text-2xl font-bold">—</dd>
          </div>
          <div>
            <dt className="text-xs font-medium opacity-75">{t('group.perPerson')}</dt>
            <dd className="tabular mt-0.5 text-2xl font-bold">—</dd>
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
          <Placeholder text={t('group.placeholder')} />
        </motion.section>
      </AnimatePresence>

      {group && <GroupForm open={editing} onClose={() => setEditing(false)} group={group} hasExpenses={hasExpenses} />}
      <Fab label={t('group.addExpense')} onClick={() => setAdding(true)} />
      <Sheet open={adding} onClose={() => setAdding(false)} title={t('group.addExpense')}>
        <Placeholder text={t('common.comingSoon')} />
      </Sheet>
    </>
  );
}
