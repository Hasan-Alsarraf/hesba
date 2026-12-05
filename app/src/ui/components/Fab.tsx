import { motion } from 'motion/react';
import type { ReactNode } from 'react';
import { PlusIcon } from './icons';

interface FabProps {
  /** Accessible label (the button shows only an icon). */
  label: string;
  onClick: () => void;
  icon?: ReactNode;
}

/** Floating action button, bottom inline-end. Rotates 90° while pressed (disabled with reduced motion). */
export function Fab({ label, onClick, icon }: FabProps) {
  return (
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
    </motion.button>
  );
}
