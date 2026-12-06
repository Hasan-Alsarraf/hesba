import type { Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { digitsFor, separatorFor, type Lang } from './amountText';

interface AmountPadProps {
  value: string;
  onChange: (value: string) => void;
  /** Decimal places of the group's currency. */
  decimals: number;
  currency: string;
  lang: Lang;
  /** Ref of the element that shakes on invalid input. */
  shakeRef: Ref<HTMLDivElement>;
  invalid?: boolean;
  describedBy?: string;
}

const MAX_LENGTH = 14;
const SEPARATORS = /[.,٫]/;

const keyClass = 'grid h-14 place-items-center rounded-2xl bg-card-2 text-2xl font-semibold text-ink transition-[transform,background-color] active:scale-95 active:bg-line';

/**
 * Big amount display plus a one-handed keypad. The display is a real input (inputMode decimal), so
 * typing or pasting with the device keyboard works too. Parsing is always done by parseAmount.
 */
export function AmountPad({ value, onChange, decimals, currency, lang, shakeRef, invalid, describedBy }: AmountPadProps) {
  const { t } = useTranslation();
  const digits = digitsFor(lang);
  const sep = separatorFor(lang);

  const press = (digit: number) => {
    const at = value.search(SEPARATORS);
    if (value.length >= MAX_LENGTH) return;
    if (at >= 0 && value.length - at - 1 >= decimals) return;
    // Replace a lone leading zero instead of stacking zeros.
    onChange(value === digits[0] ? digits[digit] : value + digits[digit]);
  };
  const pressSep = () => {
    if (decimals === 0 || SEPARATORS.test(value) || value.length >= MAX_LENGTH) return;
    onChange((value === '' ? digits[0] : value) + sep);
  };
  const back = () => onChange(Array.from(value).slice(0, -1).join(''));

  // Keep focus where it is (e.g. in the input) when a pad key is pressed.
  const keep = (e: { preventDefault: () => void }) => e.preventDefault();

  return (
    <div>
      <div ref={shakeRef} className={`flex items-baseline justify-center gap-2 rounded-3xl border bg-bg px-4 py-3 transition-colors focus-within:border-accent ${invalid ? 'border-neg' : 'border-line'}`}>
        <input
          aria-label={t('expenses.amount')}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          dir="ltr"
          inputMode="decimal"
          autoComplete="off"
          placeholder={digits[0]}
          value={value}
          maxLength={MAX_LENGTH}
          onChange={(e) => onChange(e.target.value)}
          className="tabular min-w-0 flex-1 bg-transparent text-center text-4xl font-bold text-ink outline-none placeholder:text-muted/50"
        />
        <span className="text-base font-semibold text-muted">{currency}</span>
      </div>
      <div dir="ltr" className="mt-3 grid grid-cols-3 gap-2">
        {digits.slice(1).map((d, i) => (
          <button key={d} type="button" className={keyClass} onMouseDown={keep} onClick={() => press(i + 1)}>{d}</button>
        ))}
        <button type="button" className={keyClass} onMouseDown={keep} onClick={pressSep}
          disabled={decimals === 0}>{sep}</button>
        <button type="button" className={keyClass} onMouseDown={keep} onClick={() => press(0)}>{digits[0]}</button>
        <button type="button" className={`${keyClass} text-lg`} onMouseDown={keep} onClick={back} aria-label={t('expenses.backspace')}>⌫</button>
      </div>
    </div>
  );
}
