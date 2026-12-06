import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { isValidPin, normalizePin } from '../../core/pin';
import { Card } from '../components/Card';
import { ghostButtonClass, inputClass, labelClass, primaryButtonClass } from '../components/fields';
import { Sheet } from '../components/Sheet';
import { useToast } from '../components/toastContext';
import { hasPin$, lockNow, removePin, setPin } from '../lock/lockStore';
import { useSubscribable } from '../useSubscribable';

type Mode = 'set' | 'change' | 'remove';

function PinField({ id, label, value, onChange, autoFocus }: { id: string; label: string; value: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  return (
    <div className="mb-3">
      <label htmlFor={id} className={labelClass}>{label}</label>
      <input id={id} type="password" inputMode="numeric" autoComplete="off" maxLength={6} dir="ltr" autoFocus={autoFocus}
        className={`${inputClass} tabular text-center tracking-[0.5em]`} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

export function PinSection() {
  const { t } = useTranslation();
  const toast = useToast();
  const hasPin = useSubscribable(hasPin$);
  const [mode, setMode] = useState<Mode | null>(null);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const open = (m: Mode) => { setCurrent(''); setNext(''); setAgain(''); setError(null); setMode(m); };
  const close = () => setMode(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!mode || busy) return;
    setError(null);
    if (mode !== 'remove') {
      if (!isValidPin(next)) { setError(t('pin.invalid')); return; }
      if (!sameDigits(next, again)) { setError(t('pin.mismatch')); return; }
    }
    setBusy(true);
    try {
      const res = mode === 'set' ? await setPin(next)
        : mode === 'change' ? await setPin(next, current)
          : await removePin(current);
      if (res === 'wrong') { setError(t('pin.wrongCurrent')); return; }
      if (res === 'invalid') { setError(t('pin.invalid')); return; }
      toast.show({ message: t(mode === 'set' ? 'pin.setDone' : mode === 'change' ? 'pin.changeDone' : 'pin.removeDone') });
      close();
    } catch {
      setError(t('pin.failed'));
    } finally {
      setBusy(false);
    }
  };

  const title = mode ? t(`pin.${mode}Title`) : '';

  return (
    <Card>
      <h2 className="mb-1 font-semibold">{t('pin.title')}</h2>
      <p className="mb-3 text-sm text-muted">{hasPin ? t('pin.on') : t('pin.off')}</p>
      <div className="flex flex-wrap gap-2">
        {!hasPin ? (
          <button type="button" className={ghostButtonClass} onClick={() => open('set')}>{t('pin.set')}</button>
        ) : (
          <>
            <button type="button" className={ghostButtonClass} onClick={lockNow}>{t('pin.lockNow')}</button>
            <button type="button" className={ghostButtonClass} onClick={() => open('change')}>{t('pin.change')}</button>
            <button type="button" className={ghostButtonClass} onClick={() => open('remove')}>{t('pin.remove')}</button>
          </>
        )}
      </div>
      <p className="mt-3 text-xs text-muted">{t('pin.note')}</p>

      <Sheet open={mode !== null} onClose={close} title={title}>
        <form onSubmit={(e) => void submit(e)} noValidate>
          {(mode === 'change' || mode === 'remove') && (
            <PinField id="pin-current" label={t('pin.current')} value={current} onChange={setCurrent} autoFocus />
          )}
          {(mode === 'set' || mode === 'change') && (
            <>
              <PinField id="pin-new" label={t('pin.new')} value={next} onChange={setNext} autoFocus={mode === 'set'} />
              <PinField id="pin-again" label={t('pin.again')} value={again} onChange={setAgain} />
              <p className="mb-3 text-xs text-muted">{t('pin.rule')}</p>
            </>
          )}
          {error && <p role="alert" className="mb-3 text-sm text-neg">{error}</p>}
          <button type="submit" className={primaryButtonClass} disabled={busy}>{t('pin.save')}</button>
        </form>
      </Sheet>
    </Card>
  );
}

const sameDigits = (a: string, b: string) => normalizePin(a) === normalizePin(b);
