import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { listGroups } from '../../data/repo';
import { Card } from '../components/Card';
import { Fab } from '../components/Fab';
import { ChevronIcon, LogoMark, PlusIcon } from '../components/icons';
import { StaggerItem, StaggerList } from '../components/StaggerList';
import { Sheet } from '../components/Sheet';
import { useLive } from '../useLive';
import { PageHeader, Placeholder } from './PageHeader';

export function HomePage() {
  const { t } = useTranslation();
  const groups = useLive(() => listGroups(), []);
  const [creating, setCreating] = useState(false);
  const active = groups?.filter((g) => !g.archivedAt) ?? [];
  const archived = groups?.filter((g) => g.archivedAt) ?? [];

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

      {active.length > 0 && <GroupList groups={active} />}
      {archived.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-sm font-semibold text-muted">{t('home.archived')}</h2>
          <GroupList groups={archived} />
        </section>
      )}

      <Fab label={t('home.newGroup')} onClick={() => setCreating(true)} />
      <Sheet open={creating} onClose={() => setCreating(false)} title={t('home.newGroup')}>
        <Placeholder text={t('home.newGroupSoon')} />
      </Sheet>
    </>
  );
}

function GroupList({ groups }: { groups: { id: string; name: string; icon: string; color: string }[] }) {
  return (
    <StaggerList className="grid gap-3">
      {groups.map((g) => (
        <StaggerItem key={g.id}>
          <Link to={`/g/${g.id}/expenses`} className="block rounded-3xl">
            <Card interactive className="flex items-center gap-4">
              <span className="grid size-12 shrink-0 place-items-center rounded-2xl text-2xl"
                style={{ background: `color-mix(in oklab, ${g.color} 22%, transparent)` }} aria-hidden="true">
                {g.icon}
              </span>
              <span className="flex-1 truncate text-lg font-semibold">{g.name}</span>
              <ChevronIcon size={18} className="text-muted" />
            </Card>
          </Link>
        </StaggerItem>
      ))}
    </StaggerList>
  );
}
