import { useTranslation } from 'react-i18next';
import { listGroups, repo } from '../../data/repo';
import { Card } from '../components/Card';
import { useToast } from '../components/toastContext';
import { groupGradient } from '../groups/groupOptions';
import { useLive } from '../useLive';

/**
 * Settings card: trips deleted on this device or on a synced one, newest deletion first, each with
 * a Restore button. Deleted trips are kept (as sync tombstones), so restoring is always possible.
 */
export function DeletedTripsSection() {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const deleted = useLive(async () => (await listGroups({ includeDeleted: true }))
    .filter((g) => g.deleted)
    .sort((a, b) => b.updatedAt - a.updatedAt || a.id.localeCompare(b.id)), []);
  const date = (ms: number) => new Date(ms).toLocaleDateString(i18n.language, { year: 'numeric', month: 'short', day: 'numeric' });

  const restore = async (id: string, name: string) => {
    await repo.restoreGroup(id);
    toast.show({ message: t('settings.deleted.restored', { name }) });
  };

  return (
    <Card>
      <h2 className="mb-1 font-semibold">{t('settings.deleted.title')}</h2>
      <p className="mb-3 text-sm text-muted">{t('settings.deleted.body')}</p>
      {deleted && deleted.length === 0 && (
        <p className="rounded-2xl border border-dashed border-line p-3 text-center text-sm text-muted" data-testid="deleted-empty">
          {t('settings.deleted.empty')}
        </p>
      )}
      <ul className="grid gap-2">
        {deleted?.map((g) => (
          <li key={g.id} className="flex items-center gap-3 rounded-2xl border border-line bg-bg p-3" data-testid="deleted-trip">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl text-xl" style={{ background: groupGradient(g.color) }} aria-hidden="true">{g.icon}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{g.name}</span>
              <span className="block text-xs text-muted">{t('settings.deleted.when', { date: date(g.updatedAt) })}</span>
            </span>
            <button type="button" className="shrink-0 rounded-xl bg-accent/15 px-3 py-2 text-sm font-semibold text-accent transition-colors hover:bg-accent/25"
              onClick={() => void restore(g.id, g.name)} data-testid="restore-trip">
              {t('settings.deleted.restore')}
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
