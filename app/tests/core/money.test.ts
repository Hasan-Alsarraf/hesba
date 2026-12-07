import { describe, expect, test } from 'vitest';
import { currencyDecimals, formatAmount, parseAmount } from '../../src/core/money';

describe('money', () => {
  test('KWD has 3 decimals', () => expect(currencyDecimals('KWD')).toBe(3));
  test('USD has 2, JPY 0', () => { expect(currencyDecimals('USD')).toBe(2); expect(currencyDecimals('JPY')).toBe(0); });
  test('parses latin', () => expect(parseAmount('12.5', 'KWD')).toBe(12500));
  test('parses arabic digits and separator', () => expect(parseAmount('١٢٫٥٠٠', 'KWD')).toBe(12500));
  test('parses comma decimal', () => expect(parseAmount('3,25', 'USD')).toBe(325));
  test('rejects too many decimals', () => expect(parseAmount('1.2345', 'KWD')).toBeNull());
  test('rejects zero/negative/garbage', () => { ['0', '-5', 'abc', '', ' '].forEach(s => expect(parseAmount(s, 'KWD')).toBeNull()); });
  test('formats', () => expect(formatAmount(12500, 'KWD', 'en')).toBe('12.500 KWD'));

  test('parses Persian digits with whitespace', () => expect(parseAmount('  ۱۲٫۵۰۰ \n', 'KWD')).toBe(12500));
  test('parses integer and JPY', () => { expect(parseAmount('5', 'KWD')).toBe(5000); expect(parseAmount('500', 'JPY')).toBe(500); });
  test('rejects decimals for JPY', () => expect(parseAmount('1.5', 'JPY')).toBeNull());
  test('rejects multiple separators and signs', () => {
    ['1.2.3', '1,2,3', '1.2,3', '+5', '--5', '1e3', '.', '5.', '1 2'].forEach(s => expect(parseAmount(s, 'KWD')).toBeNull());
  });
  test('accepts leading-dot decimals', () => expect(parseAmount('.5', 'KWD')).toBe(500));
  test('rejects zero with decimals', () => expect(parseAmount('0.000', 'KWD')).toBeNull());
  test('rejects overflow', () => {
    expect(parseAmount('99999999999999999999', 'USD')).toBeNull();
    expect(parseAmount('90071992547409.92', 'USD')).toBeNull();
    expect(parseAmount('90071992547409.90', 'USD')).toBe(9007199254740990);
  });

  test('formats en with grouping', () => expect(formatAmount(1234500, 'KWD', 'en')).toBe('1,234.500 KWD'));
  test('formats en other currency', () => { expect(formatAmount(325, 'USD', 'en')).toBe('3.25 USD'); expect(formatAmount(500, 'JPY', 'en')).toBe('500 JPY'); });
  test('formats ar with suffix', () => {
    const s = formatAmount(12500, 'KWD', 'ar');
    expect(s.endsWith(' د.ك')).toBe(true);
    expect(s).toMatch(/^[\d٠-٩][\d٠-٩,.٫٬]*[\d٠-٩] د\.ك$/);
    expect(formatAmount(325, 'USD', 'ar').endsWith(' USD')).toBe(true);
  });
  test('arabic uses Western digits', () => expect(formatAmount(1234500, 'KWD', 'ar')).toBe('1,234.500 د.ك'));
  test('formats negative', () => expect(formatAmount(-12500, 'KWD', 'en')).toBe('-12.500 KWD'));
});
