import type { ChangeEvent } from 'react';

export const HUMAN_NAME_PATTERN_SOURCE = String.raw`^[\p{L}\p{M} '\u2019-]+$`;

const invalidHumanNameCharacter = /[^\p{L}\p{M}\s'’-]/gu;

export function normalizeHumanName(value: string): string {
  return value.trim().replace(/\s+/gu, ' ');
}

export function isValidHumanName(value: string, maxLength: number): boolean {
  const normalized = normalizeHumanName(value);
  return (
    Array.from(normalized).length >= 2 &&
    Array.from(normalized).length <= maxLength &&
    new RegExp(HUMAN_NAME_PATTERN_SOURCE, 'u').test(normalized)
  );
}

export function filterHumanNameInput(event: ChangeEvent<HTMLInputElement>): void {
  const input = event.currentTarget;
  const original = input.value;
  const cursor = input.selectionStart ?? original.length;
  const filtered = original.replace(invalidHumanNameCharacter, '');
  if (filtered === original) return;

  const filteredCursor = original.slice(0, cursor).replace(invalidHumanNameCharacter, '').length;
  input.value = filtered;
  input.setSelectionRange(filteredCursor, filteredCursor);
}
