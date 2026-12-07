import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { Member } from '../../core/types';
import { inputClass, labelClass, primaryButtonClass } from '../components/fields';
import { Sheet } from '../components/Sheet';
import { useShake } from '../components/motion';
import { UsersIcon } from '../components/icons';
import { canPickContact, isAppleTouchDevice, pickContact } from './contacts';

export interface MemberValues { name: string; phone: string }

interface MemberFormProps {
  open: boolean;
  onClose: () => void;
  /** Present when editing. */
  member?: Member;
  onSubmit: (values: MemberValues) => void | Promise<void>;
}

export function MemberForm({ open, onClose, member, onSubmit }: MemberFormProps) {
  const { t } = useTranslation();
  return (
    <Sheet open={open} onClose={onClose} title={member ? t('members.editTitle') : t('members.add')}>
      <MemberFields key={member?.id ?? 'new'} member={member} onSubmit={onSubmit} />
    </Sheet>
  );
}

function MemberFields({ member, onSubmit }: Pick<MemberFormProps, 'member' | 'onSubmit'>) {
  const { t } = useTranslation();
  const [name, setName] = useState(member?.name ?? '');
  const [phone, setPhone] = useState(member?.phone ?? '');
  const [error, setError] = useState('');
  const [shakeRef, shake] = useShake<HTMLInputElement>();
  const [picker] = useState(() => canPickContact());
  const [ios] = useState(() => isAppleTouchDevice());

  const fromContacts = async () => {
    const c = await pickContact();
    if (!c) return;
    setPhone(c.phone);
    if (!name.trim() && c.name) { setName(c.name); setError(''); }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError(t('members.nameRequired'));
      shake();
      return;
    }
    void onSubmit({ name: name.trim(), phone });
  };

  return (
    <form onSubmit={submit} noValidate className="grid gap-5 pt-1">
      <div>
        <label htmlFor="member-name" className={labelClass}>{t('members.name')}</label>
        {/* New member: "name" lets the iPhone's AutoFill Contact fill the name together with the number. */}
        <input id="member-name" ref={shakeRef} className={inputClass} value={name} maxLength={60}
          autoComplete={member ? 'off' : 'name'}
          onChange={(e) => { setName(e.target.value); setError(''); }} />
        {error && <p role="alert" className="mt-1.5 text-sm text-neg">{error}</p>}
      </div>
      <div>
        <label htmlFor="member-phone" className={labelClass}>{t('members.phone')}</label>
        <div className="flex gap-2">
          <input id="member-phone" className={`${inputClass} min-w-0 flex-1`} value={phone} type="tel" inputMode="tel" dir="ltr"
            autoComplete="tel" placeholder="+965" aria-describedby="member-phone-hint" onChange={(e) => setPhone(e.target.value)} />
          {picker && (
            <button type="button" onClick={() => void fromContacts()} aria-label={t('members.fromContacts')} title={t('members.fromContacts')}
              className="grid w-12 shrink-0 place-items-center rounded-2xl border border-line bg-card-2 text-ink transition-colors hover:border-accent/50">
              <UsersIcon size={20} />
            </button>
          )}
        </div>
        <p id="member-phone-hint" className="mt-1.5 text-xs text-muted">
          {t('members.phoneHint')}
          {!picker && ios && <> {t('members.iosContactsHint')}</>}
        </p>
      </div>
      <button type="submit" className={primaryButtonClass}>{member ? t('members.submitSave') : t('members.submitAdd')}</button>
    </form>
  );
}
