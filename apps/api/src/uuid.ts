/** Shared UUID shape check — every id interpolated into a PostgREST filter must pass. */
const UUID_SHAPE = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_SHAPE.test(value);
}
