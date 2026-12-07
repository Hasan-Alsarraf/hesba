import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { normalizePin } from '../../core/pin';
import { activeProvider$, loadActiveProvider, providerById } from '../../data/cloud';
import { LogoMark } from '../components/icons';
import { ghostButtonClass, inputClass, primaryButtonClass } from '../components/fields';
import { useShake } from '../components/motion';
import { DIGITS, type Lang } from '../expenses/amountText';
import { useSubscribable } from '../useSubscribable';
import { clearPin, lockoutRemaining, matchesWipeWord, tryUnlock, wipeLocalData } from './lockStore';

const MAX_PIN = 6;
const MIN_PIN = 4;
const keyClass = 'grid h-16 place-items-center rounded-2xl bg-card-2 text-2xl font-semibold text-ink transition-[transform,background-color] active:scale-95 active:bg-line disabled:opacity-40';

/** Full-screen lock. While it is shown the app itself is not rendered (see LockGate). */
export function LockScreen() {
  const { t, i18n } = useTranslation();
  const lang: Lang = i18n.language === 'en' ? 'en' : 'ar';
  const [view, setView] = useState<'pad' | 'forgot'>('pad');

  return (
    <div role="dialog" aria-modal="true" aria-label={t('lock.title')} data-testid="lock-screen"
      className="fixed inset-0 z-[100] flex flex-col items-center overflow-y-auto bg-bg px-6 pt-safe text-ink"
      style={{ paddingBottom: 'calc(1.5rem + var(--safe-bottom))' }}>
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-72 opacity-60"
        style={{ background: 'radial-gradient(60% 100% at 50% 0%, var(--glow), transparent 70%)' }} />
      <div className="relative my-auto w-full max-w-xs py-8">
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <LogoMark size={56} />
          <h1 className="text-2xl font-bold">{t('lock.title')}</h1>
        </div>
        {view === 'pad'
          ? <PinPad onForgot={() => setView('forgot')} />
          : <ForgotPin lang={lang} onBack={() => setView('pad')} />}
      </div>
    </div>
  );
}

function PinPad({ onForgot }: { onForgot: () => void }) {
  const { t } = useTranslation();
  const [pin, setPin] = useState('');
  const [error, setError] = useState<'wrong' | null>(null);
  const [wait, setWait] = useState(() => Math.ceil(lockoutRemaining() / 1000));
  const [busy, setBusy] = useState(false);
  const [shakeRef, shake] = useShake<HTMLDivElement>();
  const digits = DIGITS;
  const pinRef = useRef(pin);
  useEffect(() => { pinRef.current = pin; });

  // Count down the delay that follows too many wrong tries.
  useEffect(() => {
    if (wait <= 0) return;
    const id = setInterval(() => setWait(Math.ceil(lockoutRemaining() / 1000)), 500);
    return () => clearInterval(id);
  }, [wait]);

  const press = (d: string) => {
    if (wait > 0 || busy) return;
    setError(null);
    setPin((p) => (p.length >= MAX_PIN ? p : p + d));
  };
  const back = () => setPin((p) => p.slice(0, -1));

  const submit = async () => {
    const value = pinRef.current;
    if (busy || wait > 0 || value.length < MIN_PIN) return;
    setBusy(true);
    try {
      const res = await tryUnlock(value);
      if (res === 'ok') return;
      setPin('');
      setError('wrong');
      shake();
      setWait(Math.ceil(lockoutRemaining() / 1000));
    } finally {
      setBusy(false);
    }
  };

  // Physical keyboard (desktop): digits, Backspace, Enter.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      // A focused button handles Enter itself via click; do not submit twice.
      if (e.key === 'Enter' && target?.tagName === 'BUTTON') return;
      const n = normalizePin(e.key);
      if (/^\d$/.test(n)) press(digits[Number(n)]);
      else if (e.key === 'Backspace') back();
      else if (e.key === 'Enter') void submit();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <>
      <div ref={shakeRef} data-testid="lock-dots" aria-label={t('lock.entered', { count: pin.length })} role="img"
        className="mb-3 flex h-6 items-center justify-center gap-3">
        {Array.from({ length: Math.max(pin.length, MIN_PIN) }, (_, i) => (
          <span key={i} className={`size-3.5 rounded-full border transition-colors ${i < pin.length ? 'border-accent bg-sunset' : 'border-line'}`} />
        ))}
      </div>
      <p role="alert" data-testid="lock-error" className="mb-4 min-h-10 text-center text-sm text-neg">
        {wait > 0 ? t('lock.delayed', { seconds: wait }) : error === 'wrong' ? t('lock.wrong') : ''}
      </p>
      <div dir="ltr" className="grid grid-cols-3 gap-2">
        {digits.slice(1).map((d, i) => (
          <button key={d} type="button" className={keyClass} disabled={wait > 0} onClick={() => press(digits[i + 1])}>{d}</button>
        ))}
        <button type="button" className={`${keyClass} text-lg`} onClick={back} aria-label={t('expenses.backspace')}>⌫</button>
        <button type="button" className={keyClass} disabled={wait > 0} onClick={() => press(digits[0])}>{digits[0]}</button>
        <button type="button" className={`${keyClass} bg-sunset text-on-accent`} disabled={pin.length < MIN_PIN || wait > 0 || busy}
          onClick={() => void submit()} aria-label={t('lock.unlock')}>✓</button>
      </div>
      <button type="button" onClick={onForgot} className="mt-6 w-full text-center text-sm font-medium text-muted underline-offset-4 hover:text-ink hover:underline">
        {t('lock.forgot')}
      </button>
    </>
  );
}

function ForgotPin({ lang, onBack }: { lang: Lang; onBack: () => void }) {
  const { t } = useTranslation();
  const provider = providerById(useSubscribable(activeProvider$));
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    void loadActiveProvider().then((id) => providerById(id)?.preload()).finally(() => setReady(true));
  }, []);

  const viaCloud = provider?.configured() ? provider : undefined;
  if (!ready) return null;

  const google = async () => {
    setBusy(true);
    setFailed(false);
    try {
      if (!viaCloud) return;
      // Dropbox/OneDrive leave the page here; the PIN is cleared when they come back (see main.tsx).
      await viaCloud.signIn('pinReset');
      await clearPin();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-testid="lock-forgot">
      <h2 className="mb-2 text-lg font-bold">{t('lock.forgot')}</h2>
      {viaCloud ? (
        <>
          <p className="mb-4 text-sm text-muted">{t('lock.resetGoogle', { service: viaCloud.name })}</p>
          {failed && <p role="alert" className="mb-3 text-sm text-neg">{t('lock.googleFailed')}</p>}
          <button type="button" className={primaryButtonClass} disabled={busy} onClick={() => void google()}>
            {t('lock.signInReset', { service: viaCloud.name })}
          </button>
        </>
      ) : (
        <WipeConfirm lang={lang} />
      )}
      <button type="button" className={`${ghostButtonClass} mt-4 w-full`} onClick={onBack}>{t('lock.backToPin')}</button>
    </div>
  );
}

function WipeConfirm({ lang }: { lang: Lang }) {
  const { t } = useTranslation();
  const [step, setStep] = useState<1 | 2>(1);
  const [word, setWord] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const confirmWord = t('lock.wipeWord');

  const wipe = async () => {
    setBusy(true);
    try {
      await wipeLocalData();
      window.location.reload();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };

  return (
    <div data-testid="lock-wipe">
      <p role="alert" className="mb-3 rounded-2xl border border-neg/50 bg-neg/10 p-3 text-sm font-medium text-neg">
        {t('lock.wipeWarning')}
      </p>
      {step === 1 ? (
        <button type="button" className={`${ghostButtonClass} w-full border-neg/50 py-3 text-neg`} onClick={() => setStep(2)}>
          {t('lock.wipeContinue')}
        </button>
      ) : (
        <>
          <label className="mb-1.5 block text-sm font-medium text-muted" htmlFor="wipe-word">{t('lock.wipeType', { word: confirmWord })}</label>
          <input id="wipe-word" className={inputClass} value={word} onChange={(e) => setWord(e.target.value)}
            autoComplete="off" autoCapitalize="off" spellCheck={false} dir={lang === 'ar' ? 'rtl' : 'ltr'} />
          {failed && <p role="alert" className="mt-2 text-sm text-neg">{t('lock.wipeFailed')}</p>}
          <button type="button" disabled={busy || !matchesWipeWord(word, lang)} onClick={() => void wipe()}
            className="mt-3 w-full rounded-2xl bg-neg px-5 py-3 font-semibold text-on-accent transition-transform active:scale-[0.98] disabled:opacity-45">
            {t('lock.wipeConfirm')}
          </button>
        </>
      )}
    </div>
  );
}
