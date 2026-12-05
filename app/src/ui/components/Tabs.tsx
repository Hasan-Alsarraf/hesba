import { motion } from 'motion/react';
import { useId, type KeyboardEvent } from 'react';

export interface TabItem<T extends string> {
  value: T;
  label: string;
}

interface TabsProps<T extends string> {
  items: readonly TabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Accessible name of the tab list. */
  label: string;
  className?: string;
}

/** Segmented tabs with a sliding gradient indicator (shared layout animation). */
export function Tabs<T extends string>({ items, value, onChange, label, className = '' }: TabsProps<T>) {
  const layoutId = useId();

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = items.findIndex((it) => it.value === value);
    const rtl = getComputedStyle(e.currentTarget).direction === 'rtl';
    const step = e.key === 'ArrowRight' ? (rtl ? -1 : 1) : e.key === 'ArrowLeft' ? (rtl ? 1 : -1) : 0;
    if (!step) return;
    e.preventDefault();
    const next = items[(i + step + items.length) % items.length];
    onChange(next.value);
    e.currentTarget.querySelector<HTMLButtonElement>(`[data-value="${next.value}"]`)?.focus();
  };

  return (
    <div role="tablist" aria-label={label} onKeyDown={onKey}
      className={`flex gap-1 rounded-2xl border border-line bg-card p-1 ${className}`}>
      {items.map((it) => {
        const active = it.value === value;
        return (
          <button key={it.value} type="button" role="tab" data-value={it.value} aria-selected={active}
            tabIndex={active ? 0 : -1} onClick={() => onChange(it.value)}
            className={`relative flex-1 rounded-xl px-3 py-2 text-sm font-semibold transition-colors duration-200 ${active ? 'text-on-accent' : 'text-muted hover:text-ink'}`}>
            {active && (
              <motion.span layoutId={layoutId} className="absolute inset-0 rounded-xl bg-sunset shadow-glow"
                transition={{ type: 'spring', stiffness: 420, damping: 34 }} />
            )}
            <span className="relative">{it.label}</span>
          </button>
        );
      })}
    </div>
  );
}
