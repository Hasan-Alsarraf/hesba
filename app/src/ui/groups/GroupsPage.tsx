import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { listGroups, listMembers, repo } from '../../data/repo';
import type { Group } from '../../core/types';
import { Card } from '../components/Card';
import { Fab } from '../components/Fab';
import { ChevronIcon, LogoMark, PlusIcon, TrashIcon } from '../components/icons';
import { Sheet } from '../components/Sheet';
import { SwipeRow } from '../components/SwipeRow';
import { StaggerItem, StaggerList } from '../components/StaggerList';
import { InstallHint } from '../install/InstallHint';
import { PageHeader } from '../pages/PageHeader';
import { useLive } from '../useLive';
import { GroupForm } from './GroupForm';
import { groupGradient } from './groupOptions';

export function GroupsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  // Newest trip first; stable order so cards never swap places as data loads.
  const groups = useLive(async () => (await listGroups()).sort((a, b) => b.createdAt - a.createdAt || a.id.localeCompare(b.id)), []);
  const counts = useLive(async () => {
    const all = await listGroups();
    const entries = await Promise.all(all.map(async (g) => [g.id, (await listMembers(g.id)).length] as const));
    return new Map(entries);
  }, []);
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<Group | null>(null);
  const active = groups?.filter((g) => !g.archivedAt) ?? [];
  const archived = groups?.filter((g) => g.archivedAt) ?? [];

  const swipe = { openId, setOpenId, onDelete: setToDelete };
  const confirmDelete = async () => {
    if (!toDelete) return;
    await repo.deleteGroup(toDelete.id);
    setToDelete(null);
    setOpenId(null);
  };

  return (
    <>
      <PageHeader title={t('home.title')} subtitle={t('app.tagline')} />

      {groups && groups.length === 0 && (
        <Card tone="sunset" className="relative overflow-hidden p-6">
          <div aria-hidden="true" className="absolute -end-10 -top-10 size-44 rounded-full bg-white/20 blur-2xl" />
          <div className="relative">
            <span className="inline-block rounded-[15px] shadow-lg ring-2 ring-white/45">
              <LogoMark size={52} />
            </span>
            <h2 className="mt-4 text-2xl font-bold">{t('home.emptyTitle')}</h2>
            <p className="mt-2 max-w-sm text-[0.95rem] leading-relaxed opacity-85">{t('home.emptyBody')}</p>
            <button type="button" onClick={() => setCreating(true)}
              className="mt-5 inline-flex items-center gap-2 rounded-2xl bg-on-accent px-5 py-3 font-semibold text-[#ffe3d6] transition-transform active:scale-95">
              <PlusIcon size={18} /> {t('home.newGroup')}
            </button>
          </div>
        </Card>
      )}

      {active.length > 0 && <GroupList groups={active} counts={counts} {...swipe} />}
      {groups && groups.length > 0 && (
        <p data-testid="swipe-hint" className="mt-3 select-none px-1 text-center text-xs text-muted">{t('home.swipeHint')}</p>
      )}
      {groups && <InstallHint />}
      {archived.length > 0 && (
        <section className="mt-8" aria-label={t('home.archived')}>
          <h2 className="mb-3 text-sm font-semibold text-muted">{t('home.archived')}</h2>
          <GroupList groups={archived} counts={counts} dimmed {...swipe} />
        </section>
      )}

      <Fab label={t('home.newGroup')} onClick={() => setCreating(true)} />
      <Sheet open={toDelete !== null} onClose={() => { setToDelete(null); setOpenId(null); }} title={t('groupForm.delete')}>
        <p className="text-[0.95rem] leading-relaxed">{t('groupForm.deleteConfirmText', { name: toDelete?.name ?? '' })}</p>
        <div className="mt-5 grid gap-2">
          <button type="button" onClick={() => void confirmDelete()}
            className="rounded-2xl bg-neg px-5 py-3 font-semibold text-white">{t('groupForm.deleteConfirm')}</button>
          <button type="button" onClick={() => { setToDelete(null); setOpenId(null); }}
            className="rounded-2xl border border-line px-5 py-3 font-medium">{t('common.cancel')}</button>
        </div>
      </Sheet>
      <GroupForm open={creating} onClose={() => setCreating(false)}
        onCreated={(g) => void navigate(`/g/${g.id}/expenses`)} />
    </>
  );
}

interface GroupListProps {
  groups: Group[];
  counts: Map<string, number> | undefined;
  dimmed?: boolean;
  openId: string | null;
  setOpenId: (id: string | null) => void;
  onDelete: (g: Group) => void;
}

function GroupList({ groups, counts, dimmed = false, openId, setOpenId, onDelete }: GroupListProps) {
  const { t } = useTranslation();
  return (
    <StaggerList className={`grid gap-3 ${dimmed ? 'opacity-60' : ''}`}>
      {groups.map((g) => (
        <StaggerItem key={g.id}>
          <SwipeRow open={openId === g.id} onOpenChange={(o) => setOpenId(o ? g.id : null)}
            actionLabel={t('home.delete')} actionIcon={<TrashIcon size={20} />} onAction={() => onDelete(g)}>
          <Link to={`/g/${g.id}/expenses`} draggable={false} className="block rounded-3xl">
            <Card interactive tone="sunset" className="flex items-center gap-4"
              style={{ background: groupGradient(g.color) }}>
              <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white/30 text-2xl" aria-hidden="true">{g.icon}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-lg font-bold">{g.name}</span>
                <span className="block text-sm opacity-80">
                  {g.currency}{counts?.has(g.id) ? ` · ${t('groups.memberCount', { count: counts.get(g.id) })}` : ''}
                </span>
              </span>
              <ChevronIcon size={18} />
            </Card>
          </Link>
          </SwipeRow>
        </StaggerItem>
      ))}
    </StaggerList>
  );
}
