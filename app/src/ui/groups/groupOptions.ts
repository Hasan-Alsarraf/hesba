export const GROUP_ICONS = ['🏖️', '🏕️', '🚗', '✈️', '🏠', '🍽️', '⛺', '🎉', '🛥️', '🏔️', '🎮', '☕'] as const;

/** Swatches that look good as the start of the warm theme-B gradient. */
export const GROUP_COLORS = ['#ff5e7a', '#ff8a5c', '#ffb066', '#e9658f', '#d9776a', '#f2a07b'] as const;

/** KWD first (default). */
export const CURRENCIES = ['KWD', 'SAR', 'AED', 'QAR', 'BHD', 'OMR', 'USD', 'EUR', 'GBP', 'TRY', 'EGP', 'JOD'] as const;

export function groupGradient(color: string): string {
  return `linear-gradient(135deg, ${color} 0%, color-mix(in oklab, ${color} 45%, #ffb066) 100%)`;
}
