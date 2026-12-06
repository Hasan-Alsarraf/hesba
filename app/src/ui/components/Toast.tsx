import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ToastContext, type ToastOptions } from './toastContext';

interface ActiveToast extends ToastOptions {
  id: number;
}

const DEFAULT_DURATION = 4000;

/** Holds one toast at a time (a new one replaces the current), shown above the FAB. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ActiveToast | null>(null);
  const nextId = useRef(1);

  const dismiss = useCallback((id?: number) => {
    setToast((cur) => (cur && (id === undefined || cur.id === id) ? null : cur));
  }, []);

  const show = useCallback((opts: ToastOptions) => {
    const id = nextId.current++;
    setToast({ ...opts, id });
    return id;
  }, []);

  const api = useMemo(() => ({ show, dismiss }), [show, dismiss]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 z-40 flex justify-center px-4"
        style={{ bottom: 'calc(6.25rem + var(--safe-bottom))' }} role="status" aria-live="polite">
        <AnimatePresence mode="popLayout">
          {toast && <ToastView key={toast.id} toast={toast} onDone={() => dismiss(toast.id)} />}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

function ToastView({ toast, onDone }: { toast: ActiveToast; onDone: () => void }) {
  const duration = toast.duration ?? DEFAULT_DURATION;

  useEffect(() => {
    const timer = window.setTimeout(onDone, duration);
    return () => window.clearTimeout(timer);
  }, [duration, onDone]);

  return (
    <motion.div
      className="pointer-events-auto relative flex w-full max-w-md items-center gap-3 overflow-hidden rounded-2xl border border-line bg-card-2 py-3 ps-4 pe-2 text-sm text-ink shadow-card"
      initial={{ opacity: 0, y: 24, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 12, scale: 0.98, transition: { duration: 0.18 } }}
      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
    >
      <span className="flex-1">{toast.message}</span>
      {toast.actionLabel && (
        <button type="button" onClick={() => { toast.onAction?.(); onDone(); }}
          className="rounded-xl px-3 py-1.5 font-bold text-accent transition-colors hover:bg-card">
          {toast.actionLabel}
        </button>
      )}
      {/* Remaining-time bar (a plain CSS transition; reduced motion makes it instant). */}
      <span className="absolute bottom-0 h-0.5 bg-sunset start-0" aria-hidden="true"
        style={{ width: '100%', animation: `hesba-toast-timer ${duration}ms linear forwards` }} />
    </motion.div>
  );
}
