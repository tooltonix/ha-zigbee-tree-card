/** The last moment a `Date` can hold. Formatting a later one throws. */
const LAST = 8.64e15;

/** A moment in milliseconds since the epoch, or null if the value is none. */
export const instant = (value: unknown): number | null =>
  typeof value === 'number' && value > 0 && value <= LAST ? value : null;
