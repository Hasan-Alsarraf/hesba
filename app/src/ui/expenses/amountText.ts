import { currencyDecimals } from '../../core/money';

const ARABIC_INDIC = '٠١٢٣٤٥٦٧٨٩';

export type Lang = 'ar' | 'en';

export const digitsFor = (lang: Lang): string[] => Array.from(lang === 'ar' ? ARABIC_INDIC : '0123456789');
export const separatorFor = (lang: Lang): string => (lang === 'ar' ? '٫' : '.');

/** Integer minor units -> editable text ("120", "12.5"), digits and decimal mark per language. */
export function minorToInput(minor: number, currency: string, lang: Lang): string {
  const d = currencyDecimals(currency);
  const base = 10 ** d;
  const major = Math.floor(minor / base);
  const frac = d > 0 ? String(minor - major * base).padStart(d, '0').replace(/0+$/, '') : '';
  const text = frac ? `${major}.${frac}` : String(major);
  const digits = digitsFor(lang);
  return text.replace(/\d/g, (c) => digits[Number(c)]).replace('.', separatorFor(lang));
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
