import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { applyUpdate, postponeUpdate, subscribeUpdate, updateReady } from './updateState';

/** True while a sheet or the lock screen is open: the user is in the middle of something. */
function useDialogOpen(): boolean {
  const [open, setOpen] = useState(() => document.querySelector('[role="dialog"]') !== null);
  useEffect(() => {
    const obs = new MutationObserver(() => setOpen(document.querySelector('[role="dialog"]') !== null));
    obs.observe(document.body, { childList: true, subtree: true });
    return () => obs.disconnect();
  }, []);
  return open;
}

/**
 * "A new version of Hesba is ready" with Update now / Later. Waits while a sheet is open (an
 * expense being typed), so updating never throws away unsaved input. Data is never touched: the
 * update only swaps the app's code.
 */
export function UpdateBanner() {
  const { t } = useTranslation();
  const ready = useSyncExternalStore(subscribeUpdate, updateReady);
  const busy = useDialogOpen();
  const [updating, setUpdating] = useState(false);
  const show = ready && !busy;

  return createPortal(
    <div className="pointer-events-none fixed inset-x-0 z-50 flex justify-center px-4" style={{ top: 'calc(0.75rem + var(--safe-top))' }}>
      <AnimatePresence>
        {show && (
          <motion.div role="alert" data-testid="update-banner"
            className="pointer-events-auto w-full max-w-md rounded-2xl border border-line bg-card-2 p-3 text-sm text-ink shadow-card"
            initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12, transition: { duration: 0.18 } }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}>
            <div className="flex items-start gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent/15 text-lg" aria-hidden="true">✨</span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{t('update.title')}</span>
                <span className="block text-xs leading-relaxed text-muted">{t('update.body')}</span>
              </span>
            </div>
            <div className="mt-3 flex gap-2">
              <button type="button" disabled={updating} data-testid="update-now"
                onClick={() => { setUpdating(true); void applyUpdate(); }}
                className="flex-1 rounded-xl bg-sunset px-3 py-2.5 font-bold text-on-accent disabled:opacity-60">
                {t('update.now')}
              </button>
              <button type="button" onClick={postponeUpdate} className="rounded-xl border border-line px-4 py-2.5 font-semibold text-muted hover:text-ink">
                {t('update.later')}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>,
    document.body,
  );
}
