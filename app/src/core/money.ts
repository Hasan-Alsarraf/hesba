const THREE = new Set(['KWD', 'BHD', 'OMR', 'JOD', 'IQD', 'LYD', 'TND']);
const ZERO = new Set(['JPY', 'KRW']);

export function currencyDecimals(code: string): number {
  const c = code.toUpperCase();
  if (THREE.has(c)) return 3;
  if (ZERO.has(c)) return 0;
  return 2;
}

/** Map Arabic-Indic (٠-٩) and Persian (۰-۹) digits and separators to ASCII. */
function normalize(input: string): string {
  return input
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/٫/g, '.') // Arabic decimal separator ٫
    .replace(/,/g, '.')
    .trim();
}

/** Parses user input to integer minor units; null when invalid, <= 0, too precise or unsafe. */
export function parseAmount(input: string, currency: string): number | null {
  const s = normalize(input);
  const m = /^(\d*)(?:\.(\d*))?$/.exec(s);
  if (!m) return null;
  const whole = m[1];
  const frac = m[2] ?? '';
  if (whole === '' && frac === '') return null;
  if (s.endsWith('.')) return null;
  const d = currencyDecimals(currency);
  if (frac.length > d) return null;
  const digits = ((whole || '0') + frac.padEnd(d, '0')).replace(/^0+(?=\d)/, '');
  if (digits.length > 16) return null;
  const n = Number(digits);
  if (!Number.isSafeInteger(n) || n <= 0) return null;
  return n;
}

/** Intl locale for a UI language. Arabic keeps Arabic text but Western digits (0-9) everywhere. */
export const intlLocale = (lang: string): string => (lang === 'en' ? 'en' : 'ar-u-nu-latn');

export function formatAmount(minor: number, currency: string, locale: 'ar' | 'en'): string {
  const loc = intlLocale(locale);
  const d = currencyDecimals(currency);
  const neg = minor < 0;
  const abs = Math.abs(minor);
  const base = 10 ** d;
  const major = Math.floor(abs / base);
  const rest = abs - major * base;
  const nf = new Intl.NumberFormat(loc, { maximumFractionDigits: 0 });
  let out = nf.format(major);
  if (d > 0) {
    const sep = new Intl.NumberFormat(loc, { minimumFractionDigits: 1 })
      .formatToParts(1.1)
      .find((p) => p.type === 'decimal')?.value ?? '.';
    const plain = new Intl.NumberFormat(loc, { useGrouping: false, minimumIntegerDigits: d });
    out += sep + plain.format(rest);
  }
  const code = currency.toUpperCase();
  const suffix = locale === 'ar' && code === 'KWD' ? 'د.ك' : code;
  return `${neg ? '-' : ''}${out} ${suffix}`;
}
