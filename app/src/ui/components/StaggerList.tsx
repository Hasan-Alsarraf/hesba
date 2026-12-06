import { motion } from 'motion/react';
import type { ReactNode } from 'react';
import { staggerContainer, staggerItem } from './motion';

interface StaggerListProps {
  children: ReactNode;
  className?: string;
  /** Rendered element; defaults to a <ul>. Use StaggerItem (an <li> by default) for children. */
  as?: 'ul' | 'ol' | 'div';
}

/** List whose items enter one after another (70ms apart). */
export function StaggerList({ children, className, as = 'ul' }: StaggerListProps) {
  const Tag = motion[as];
  return (
    <Tag className={className} variants={staggerContainer} initial="hidden" animate="show">
      {children}
    </Tag>
  );
}

export function StaggerItem({ children, className, as = 'li' }: { children: ReactNode; className?: string; as?: 'li' | 'div' }) {
  const Tag = motion[as];
  return (
    <Tag className={className} variants={staggerItem} layout="position">
      {children}
    </Tag>
  );
}
