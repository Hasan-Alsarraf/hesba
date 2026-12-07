import { AnimatePresence, motion, useDragControls, type PanInfo } from 'motion/react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { CloseIcon } from './icons';
import { sheetSpring } from './motion';

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** Optional sticky footer (e.g. a save button). */
  footer?: ReactNode;
}

/** Bottom sheet that springs up from the bottom edge. Drag down, tap the scrim or press Escape to close. */
export function Sheet({ open, onClose, title, children, footer }: SheetProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const dragControls = useDragControls();
  // Callers pass inline arrows; keep the latest in a ref so the open/close effect runs only when `open` changes
  // (re-running it would steal focus from inputs on every parent render).
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return;
    const prevFocus = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCloseRef.current();
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
      prevFocus?.focus?.();
    };
  }, [open]);

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.y > 110 || info.velocity.y > 600) onClose();
  };

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center">
          <motion.div className="absolute inset-0 bg-scrim backdrop-blur-[2px]" onClick={onClose}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }} />
          <motion.div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            className="relative flex max-h-[92dvh] w-full max-w-xl flex-col rounded-t-[2rem] border border-b-0 border-line bg-card shadow-card outline-none"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={sheetSpring}
            // Drag starts only from the handle/header, so the body keeps native touch scrolling.
            drag="y"
            dragListener={false}
            dragControls={dragControls}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.05, bottom: 0.6 }}
            onDragEnd={onDragEnd}
          >
            <div className="shrink-0 cursor-grab touch-none pt-3 active:cursor-grabbing" onPointerDown={(e) => dragControls.start(e)}>
              <div className="mx-auto h-1.5 w-11 rounded-full bg-line" aria-hidden="true" />
              <header className="flex items-center justify-between gap-3 px-5 pt-3 pb-2">
                <h2 id={titleId} className="text-lg font-bold">{title}</h2>
                <button type="button" onClick={onClose} aria-label={t('common.close')}
                  className="grid size-9 place-items-center rounded-full bg-card-2 text-muted transition-colors hover:text-ink">
                  <CloseIcon size={18} />
                </button>
              </header>
            </div>
            <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-5 pb-5">{children}</div>
            {footer && <div className="border-t border-line px-5 pt-3" style={{ paddingBottom: 'calc(0.75rem + var(--safe-bottom))' }}>{footer}</div>}
            {!footer && <div style={{ height: 'var(--safe-bottom)' }} />}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
