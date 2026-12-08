import { motion } from 'motion/react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { PlusIcon } from './icons';

interface FabProps {
  /** Accessible label (the button shows only an icon). */
  label: string;
  onClick: () => void;
  icon?: ReactNode;
}

/**
 * Floating action button, bottom inline-end. Rotates 90° while pressed (disabled with reduced motion).
 * Rendered into <body>: the page transition animates `transform` on <main>, and a transformed
 * ancestor turns `position: fixed` into "fixed to that ancestor", so inside the page the button
 * would sit below the content and then jump to the screen corner when the animation ends.
 */
export function Fab({ label, onClick, icon }: FabProps) {
  return createPortal(
    <motion.button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      initial={{ scale: 0.6, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      whileHover={{ scale: 1.05 }}
      whileTap={{ rotate: 90, scale: 0.92 }}
      transition={{ type: 'spring', stiffness: 420, damping: 22 }}
      className="fixed end-5 z-30 grid size-15 place-items-center rounded-full bg-sunset text-on-accent shadow-glow"
      style={{ bottom: 'calc(1.25rem + var(--safe-bottom))' }}
    >
      {icon ?? <PlusIcon size={28} strokeWidth={2.4} />}
    </motion.button>,
    document.body,
  );
}
