import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { repo, RepoError } from '../../data/repo';
import type { Group } from '../../core/types';
import { inputClass, labelClass, primaryButtonClass } from '../components/fields';
import { Sheet } from '../components/Sheet';
import { useShake } from '../components/motion';
import { CURRENCIES, GROUP_COLORS, GROUP_ICONS } from './groupOptions';

interface GroupFormProps {
  open: boolean;
  onClose: () => void;
  /** Present when editing. */
  group?: Group;
  /** Edit mode: the currency is locked once the group has an expense. */
  hasExpenses?: boolean;
  onCreated?: (g: Group) => void;
}

export function GroupForm(props: GroupFormProps) {
  const { t } = useTranslation();
  const title = props.group ? t('groupForm.titleEdit') : t('groupForm.titleNew');
  // Remount on open so the fields always start from the group's current values.
  return (
    <Sheet open={props.open} onClose={props.onClose} title={title}>
      <GroupFields key={props.group?.id ?? 'new'} {...props} />
    </Sheet>
  );
}

function GroupFields({ onClose, group, hasExpenses = false, onCreated }: GroupFormProps) {
  const { t, i18n } = useTranslation();
  const [name, setName] = useState(group?.name ?? '');
  const [icon, setIcon] = useState(group?.icon ?? GROUP_ICONS[0]);
  const [color, setColor] = useState(group?.color ?? GROUP_COLORS[0]);
  const [currency, setCurrency] = useState(group?.currency ?? 'KWD');
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const navigate = useNavigate();
  const [shakeRef, shake] = useShake<HTMLInputElement>();
  const names = new Intl.DisplayNames(i18n.language, { type: 'currency' });
  const locked = Boolean(group) && hasExpenses;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError(t('groupForm.nameRequired'));
      shake();
      return;
    }
    try {
      if (group) {
        await repo.updateGroup(group.id, { name: trimmed, icon, color, ...(locked ? {} : { currency }) });
      } else {
        onCreated?.(await repo.createGroup({ name: trimmed, icon, color, currency }));
      }
      onClose();
    } catch (err) {
      if (err instanceof RepoError && err.code === 'CURRENCY_LOCKED') setError(t('groupForm.currencyLocked'));
      else throw err;
    }
  };

  const toggleArchive = async () => {
    if (!group) return;
    await repo.updateGroup(group.id, { archivedAt: group.archivedAt ? undefined : Date.now() });
    onClose();
  };

  const deleteGroup = async () => {
    if (!group) return;
    await repo.deleteGroup(group.id);
    onClose();
    navigate('/', { replace: true });
  };

  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="grid gap-5 pt-1">
      <div>
        <label htmlFor="group-name" className={labelClass}>{t('groupForm.name')}</label>
        <input id="group-name" ref={shakeRef} className={inputClass} value={name} maxLength={60}
          placeholder={t('groupForm.namePlaceholder')} aria-invalid={error && !name.trim() ? true : undefined}
          onChange={(e) => { setName(e.target.value); setError(''); }} />
        {error && <p role="alert" className="mt-1.5 text-sm text-neg">{error}</p>}
      </div>

      <fieldset>
        <legend className={labelClass}>{t('groupForm.icon')}</legend>
        <div className="grid grid-cols-6 gap-2">
          {GROUP_ICONS.map((i) => (
            <button key={i} type="button" aria-pressed={icon === i} aria-label={i} onClick={() => setIcon(i)}
              className={`grid aspect-square place-items-center rounded-2xl border text-2xl transition-all ${icon === i ? 'scale-105 border-accent bg-card-2' : 'border-line bg-bg'}`}>
              {i}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className={labelClass}>{t('groupForm.color')}</legend>
        <div className="flex flex-wrap gap-3">
          {GROUP_COLORS.map((c) => (
            <button key={c} type="button" aria-pressed={color === c} aria-label={c} onClick={() => setColor(c)}
              className={`size-10 rounded-full transition-transform ${color === c ? 'scale-110 ring-2 ring-ink ring-offset-2 ring-offset-card' : ''}`}
              style={{ background: c }} />
          ))}
        </div>
      </fieldset>

      <div>
        <label htmlFor="group-currency" className={labelClass}>{t('groupForm.currency')}</label>
        <select id="group-currency" className={inputClass} value={currency} disabled={locked}
          aria-describedby="group-currency-hint" onChange={(e) => setCurrency(e.target.value)}>
          {CURRENCIES.map((c) => <option key={c} value={c}>{c} · {names.of(c)}</option>)}
        </select>
        <p id="group-currency-hint" className="mt-1.5 text-xs text-muted">
          {locked ? t('groupForm.currencyLocked') : t('groupForm.currencyHint')}
        </p>
      </div>

      <button type="submit" className={primaryButtonClass}>{group ? t('groupForm.save') : t('groupForm.create')}</button>

      {group && (
        <div className="border-t border-line pt-4">
          <button type="button" onClick={() => void toggleArchive()}
            className="w-full rounded-2xl border border-line bg-card-2 px-5 py-3 font-medium transition-colors hover:border-accent/50">
            {group.archivedAt ? t('groupForm.unarchive') : t('groupForm.archive')}
          </button>
          <p className="mt-1.5 text-xs text-muted">{t('groupForm.archiveHint')}</p>

          {!confirmDelete ? (
            <button type="button" onClick={() => setConfirmDelete(true)}
              className="mt-4 w-full rounded-2xl border border-neg/40 px-5 py-3 font-semibold text-neg transition-colors hover:bg-neg/10">
              {t('groupForm.delete')}
            </button>
          ) : (
            <div role="alert" className="mt-4 rounded-2xl border border-neg/40 bg-neg/5 p-4">
              <p className="text-sm text-ink">{t('groupForm.deleteConfirmText', { name: group.name })}</p>
              <div className="mt-3 flex gap-2">
                <button type="button" onClick={() => void deleteGroup()}
                  className="flex-1 rounded-xl bg-neg px-4 py-2.5 font-semibold text-white">
                  {t('groupForm.deleteConfirm')}
                </button>
                <button type="button" onClick={() => setConfirmDelete(false)}
                  className="rounded-xl border border-line px-4 py-2.5 font-medium">
                  {t('common.cancel')}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </form>
  );
}
