import type { Category } from '../../core/types';

export const CATEGORIES: readonly { value: Category; emoji: string }[] = [
  { value: 'food', emoji: '🍽️' },
  { value: 'lodging', emoji: '🛏️' },
  { value: 'transport', emoji: '🚗' },
  { value: 'fuel', emoji: '⛽' },
  { value: 'groceries', emoji: '🛒' },
  { value: 'activities', emoji: '🎟️' },
  { value: 'other', emoji: '📦' },
];

export const emojiOf = (c: Category): string => CATEGORIES.find((x) => x.value === c)?.emoji ?? '📦';
