import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { Member } from '../../core/types';
import { inputClass, labelClass, primaryButtonClass } from '../components/fields';
import { Sheet } from '../components/Sheet';
import { useShake } from '../components/motion';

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
        <input id="member-name" ref={shakeRef} className={inputClass} value={name} maxLength={60} autoComplete="off"
          onChange={(e) => { setName(e.target.value); setError(''); }} />
        {error && <p role="alert" className="mt-1.5 text-sm text-neg">{error}</p>}
      </div>
      <div>
        <label htmlFor="member-phone" className={labelClass}>{t('members.phone')}</label>
        <input id="member-phone" className={inputClass} value={phone} inputMode="tel" dir="ltr" autoComplete="off"
          placeholder="+965" aria-describedby="member-phone-hint" onChange={(e) => setPhone(e.target.value)} />
        <p id="member-phone-hint" className="mt-1.5 text-xs text-muted">{t('members.phoneHint')}</p>
      </div>
      <button type="submit" className={primaryButtonClass}>{member ? t('members.submitSave') : t('members.submitAdd')}</button>
    </form>
  );
}
