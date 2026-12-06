import type { HTMLAttributes } from 'react';

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  /** Adds hover/press feedback for cards that act as links or buttons. */
  interactive?: boolean;
  /** Theme B hero surface: the sunset gradient with dark ink. */
  tone?: 'default' | 'sunset';
}

export function Card({ interactive = false, tone = 'default', className = '', ...rest }: CardProps) {
  const base = 'rounded-3xl p-4 shadow-card';
  const look = tone === 'sunset'
    ? 'bg-sunset text-on-accent shadow-glow'
    : 'border border-line bg-card text-ink';
  const feel = interactive
    ? 'transition-[transform,background-color,border-color] duration-200 hover:border-accent/40 active:scale-[0.985]'
    : '';
  return <div className={`${base} ${look} ${feel} ${className}`} {...rest} />;
}
