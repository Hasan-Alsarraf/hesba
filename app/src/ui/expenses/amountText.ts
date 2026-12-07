import { currencyDecimals } from '../../core/money';

export type Lang = 'ar' | 'en';

/** Digits the keypads type. Always Western (0-9) in both languages; parseAmount still accepts Arabic-Indic input. */
export const DIGITS: readonly string[] = Array.from('0123456789');
export const DECIMAL_MARK = '.';

/** Integer minor units -> editable text ("120", "12.5"). */
export function minorToInput(minor: number, currency: string): string {
  const d = currencyDecimals(currency);
  const base = 10 ** d;
  const major = Math.floor(minor / base);
  const frac = d > 0 ? String(minor - major * base).padStart(d, '0').replace(/0+$/, '') : '';
  return frac ? `${major}${DECIMAL_MARK}${frac}` : String(major);
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Epoch ms -> value for <input type="datetime-local"> (local time, minute precision). */
export function toLocalInput(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Local-day key used to group the list. */
export function dayKey(ms: number): string {
  return toLocalInput(ms).slice(0, 10);
}
