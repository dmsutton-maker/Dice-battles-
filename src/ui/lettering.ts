/**
 * Which words get the game's lettering. No react-native in here, so the
 * tests can read the rule; src/ui/Text.tsx applies it.
 *
 * - Weight 800 or 900 is a title, a button or a number: the lettering.
 * - `tabular-nums` (the battle clock, the countdowns) keeps the phone's
 *   font: Lilita One's digits are not all one width (a 1 is two thirds
 *   of a 0), and the time would shuffle sideways every second.
 * - Below `SMALLEST` points the lettering turns to mush, so the tab
 *   labels and the small capital tags keep the phone's font too.
 * - A lighter Text nested INSIDE a lettered one would inherit it, so
 *   that one, and only that one, is sent back to the phone's font.
 */
export const LETTERING_SCALE = 1.08;
export const SMALLEST = 13;

const HEAVY = new Set<unknown>(['800', '900', 800, 900, 'heavy', 'black']);

export interface TextLook {
  fontFamily?: string;
  fontWeight?: unknown;
  fontSize?: number;
  fontVariant?: readonly string[];
}

export function letteringKind(
  flat: TextLook | undefined,
  inside: boolean,
): 'display' | 'plain' | null {
  if (!flat || flat.fontFamily) return null;
  const steady = flat.fontVariant?.includes('tabular-nums') === true;
  const big = flat.fontSize === undefined || flat.fontSize >= SMALLEST;
  if (HEAVY.has(flat.fontWeight) && !steady && big) return 'display';
  if (inside && (steady || flat.fontWeight !== undefined || !big)) return 'plain';
  return null;
}

/**
 * The lettering is narrower than the phone's heavy weight and reads a
 * size smaller, so it is set a little bigger. It is still narrower than
 * what it replaces, so nothing that fitted stops fitting.
 */
export function letteringSize(size: number): number {
  return Math.round(size * LETTERING_SCALE * 2) / 2;
}
