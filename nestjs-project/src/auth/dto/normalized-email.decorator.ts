import { Transform } from 'class-transformer';

/** Emails are trimmed and lowercased before validation, storage and lookup. */
export const NormalizedEmail = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  );
