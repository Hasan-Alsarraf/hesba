import type { ReactNode } from 'react';

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <div className="mb-5 flex items-end justify-between gap-3 pt-3">
      <div>
        <h1 className="text-[1.75rem] leading-tight font-bold">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

/** Temporary body for screens filled in by later tasks. */
export function Placeholder({ text }: { text: string }) {
  return (
    <div className="grid place-items-center rounded-3xl border border-dashed border-line px-6 py-12 text-center text-sm text-muted">
      {text}
    </div>
  );
}
