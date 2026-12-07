import { animate, motion, useMotionValue, useTransform, type PanInfo } from 'motion/react';
import { useEffect, useRef, type ReactNode } from 'react';
import { sheetSpring } from './motion';

const ACTION_W = 92;

interface SwipeRowProps {
  children: ReactNode;
  /** Label and handler of the action revealed under the row (e.g. delete). */
  actionLabel: string;
  actionIcon?: ReactNode;
  onAction: () => void;
  /** Controlled: only one row is open at a time. */
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * iOS-style swipe row: swipe toward the start edge to reveal an action at the end edge (RTL-aware:
 * in Arabic you swipe right, in English left). A long swipe triggers the action straight away.
 * While a row is dragged or open, a tap on it does not navigate; it closes the row instead.
 */
export function SwipeRow({ children, actionLabel, actionIcon, onAction, open, onOpenChange }: SwipeRowProps) {
  const rtl = typeof document !== 'undefined' && document.documentElement.dir === 'rtl';
  const sign = rtl ? 1 : -1; // direction the row moves to reveal the action
  const x = useMotionValue(0);
  const actionOpacity = useTransform(x, (v) => Math.min(1, Math.abs(v) / 24));
  const moved = useRef(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const c = animate(x, open ? sign * ACTION_W : 0, sheetSpring);
    return () => c.stop();
  }, [open, sign, x]);

  const onDragEnd = (_: unknown, info: PanInfo) => {
    const dist = info.offset.x * sign; // positive = toward revealing
    const width = box.current?.offsetWidth ?? 320;
    if (dist > width * 0.55) {
      onOpenChange(true);
      animate(x, sign * ACTION_W, sheetSpring);
      onAction();
      return;
    }
    const shouldOpen = open ? dist > -ACTION_W / 3 : dist > ACTION_W / 2 || info.velocity.x * sign > 400;
    onOpenChange(shouldOpen);
    animate(x, shouldOpen ? sign * ACTION_W : 0, sheetSpring);
  };

  return (
    <div ref={box} className="relative select-none overflow-hidden rounded-3xl">
      <motion.button type="button" onClick={onAction} tabIndex={open ? 0 : -1} aria-hidden={!open}
        style={{ opacity: actionOpacity, width: ACTION_W }}
        className="absolute inset-y-0 end-0 flex flex-col items-center justify-center gap-1 rounded-3xl bg-neg text-sm font-semibold text-white">
        {actionIcon}
        {actionLabel}
      </motion.button>
      <motion.div
        style={{ x, touchAction: 'pan-y' }}
        drag="x"
        dragDirectionLock
        dragConstraints={rtl ? { left: 0, right: ACTION_W } : { left: -ACTION_W, right: 0 }}
        dragElastic={{ left: rtl ? 0.05 : 0.5, right: rtl ? 0.5 : 0.05 }}
        dragMomentum={false}
        onPointerDown={() => { moved.current = false; }}
        onDragStart={() => { moved.current = true; }}
        onDragEnd={onDragEnd}
        onClickCapture={(e) => {
          if (moved.current || open) {
            e.preventDefault();
            e.stopPropagation();
            if (!moved.current) onOpenChange(false);
          }
        }}
        className="relative"
      >
        {children}
      </motion.div>
    </div>
  );
}
