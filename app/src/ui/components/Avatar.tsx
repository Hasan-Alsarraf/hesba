/** Warm palette for avatars, picked deterministically from the name. */
const PALETTE = ['#ff5e7a', '#ff8a6b', '#ffb066', '#ffc371', '#f7768e', '#e9a178', '#ff9f8a', '#f2b48c'];

function hash(s: string): number {
  let h = 0;
  for (const ch of s) h = (h * 31 + ch.codePointAt(0)!) | 0;
  return Math.abs(h);
}

/** First letter of the name. Only one letter: two isolated Arabic letters would join into a word. */
function initial(name: string): string {
  const first = name.trim().split(/\s+/)[0] ?? '';
  return Array.from(first)[0]?.toLocaleUpperCase() ?? '?';
}

const SIZES = { sm: 'size-8 text-sm', md: 'size-11 text-base', lg: 'size-14 text-xl' } as const;

interface AvatarProps {
  name: string;
  color?: string;
  size?: keyof typeof SIZES;
  /** Dimmed look for members who left the group. */
  muted?: boolean;
  className?: string;
}

export function Avatar({ name, color, size = 'md', muted = false, className = '' }: AvatarProps) {
  const bg = color ?? PALETTE[hash(name) % PALETTE.length];
  return (
    <span
      className={`inline-grid shrink-0 select-none place-items-center rounded-full font-semibold text-on-accent ring-2 ring-bg ${SIZES[size]} ${muted ? 'opacity-45 grayscale' : ''} ${className}`}
      style={{ background: `linear-gradient(140deg, ${bg}, color-mix(in oklab, ${bg} 70%, #ffd6a0))` }}
      title={name}
      aria-hidden="true"
    >
      {initial(name)}
    </span>
  );
}
