export const HUMAN_NAME_PATTERN = /^[\p{L}][\p{L}\p{M}]*(?:[ '\u2019-][\p{L}][\p{L}\p{M}]*)*$/u;

export function normalizeHumanName(value: unknown): string {
  return typeof value === 'string' ? value.trim().replace(/\s+/gu, ' ') : '';
}

export function isHumanName(value: unknown, minLength: number, maxLength: number): value is string {
  if (typeof value !== 'string') return false;
  const normalized = normalizeHumanName(value);
  return (
    Array.from(normalized).length >= minLength &&
    Array.from(normalized).length <= maxLength &&
    HUMAN_NAME_PATTERN.test(normalized)
  );
}
