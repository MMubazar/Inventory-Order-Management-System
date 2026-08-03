import { format, formatDistanceToNowStrict, isValid, parseISO } from 'date-fns';

const toDate = (value: string | Date | null | undefined): Date | null => {
  if (!value) return null;
  const date = typeof value === 'string' ? parseISO(value) : value;
  return isValid(date) ? date : null;
};

export function money(amount: number | null | undefined, currency = 'USD'): string {
  const value = Number(amount ?? 0);
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

/** Compact money for KPI tiles: $1.2M, $84.5k. */
export function moneyCompact(amount: number | null | undefined, currency = 'USD'): string {
  const value = Number(amount ?? 0);
  if (Math.abs(value) < 10_000) return money(value, currency);
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value);
}

export const num = (value: number | null | undefined): string =>
  new Intl.NumberFormat('en-US').format(Number(value ?? 0));

export const percent = (value: number | null | undefined, digits = 1): string =>
  `${Number(value ?? 0).toFixed(digits)}%`;

export const signedPercent = (value: number | null | undefined, digits = 1): string => {
  const v = Number(value ?? 0);
  return `${v > 0 ? '+' : ''}${v.toFixed(digits)}%`;
};

export const dateShort = (value: string | Date | null | undefined): string => {
  const date = toDate(value);
  return date ? format(date, 'd MMM yyyy') : '—';
};

export const dateTime = (value: string | Date | null | undefined): string => {
  const date = toDate(value);
  return date ? format(date, 'd MMM yyyy, HH:mm') : '—';
};

export const dayLabel = (value: string | Date | null | undefined): string => {
  const date = toDate(value);
  return date ? format(date, 'd MMM') : '';
};

export const relative = (value: string | Date | null | undefined): string => {
  const date = toDate(value);
  if (!date) return '—';
  return `${formatDistanceToNowStrict(date)} ago`;
};

/** "partially_received" -> "Partially received" */
export const humanise = (value: string | null | undefined): string => {
  if (!value) return '—';
  const spaced = value.replace(/_/g, ' ');
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
};

export const pluralise = (count: number, singular: string, plural = `${singular}s`): string =>
  `${num(count)} ${count === 1 ? singular : plural}`;
