import { useTranslation } from 'react-i18next';
import type { Id, Member } from '../../core/types';
import { Avatar } from '../components/Avatar';
import { CheckIcon } from '../components/icons';

interface ParticipantPickerProps {
  members: Member[];
  selected: ReadonlySet<Id>;
  onToggle: (id: Id) => void;
}

/**
 * Every member offered, ticked or not. Members who left stay listed (marked) and can still be ticked.
 * A deleted member is only passed in when already on the edited expense, and is labeled as deleted.
 */
export function ParticipantPicker({ members, selected, onToggle }: ParticipantPickerProps) {
  const { t } = useTranslation();
  return (
    <ul className="grid grid-cols-2 gap-2">
      {members.map((m) => {
        const on = selected.has(m.id);
        const left = m.leftAt !== undefined;
        return (
          <li key={m.id}>
            <button type="button" role="checkbox" aria-checked={on} onClick={() => onToggle(m.id)}
              className={`flex w-full items-center gap-2 rounded-2xl border px-3 py-2 text-start transition-colors ${on ? 'border-accent bg-accent/10' : 'border-line bg-bg'}`}>
              <Avatar name={m.name} size="sm" muted={left && !on} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{m.deleted ? t('members.deletedName', { name: m.name }) : m.name}</span>
                {left && <span className="block text-xs text-muted">{t('members.left')}</span>}
              </span>
              <span aria-hidden="true" className={`grid size-5 shrink-0 place-items-center rounded-full border ${on ? 'border-transparent bg-sunset text-on-accent' : 'border-line'}`}>
                {on && <CheckIcon size={13} strokeWidth={3} />}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
