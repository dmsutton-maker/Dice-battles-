/**
 * The round being played, for scenery that keeps time with it.
 *
 * Almost all of a battlefield's life runs on the scenery clock
 * (sceneryClock.ts), which knows nothing about the game: a flag stirs
 * whether or not anybody is playing. That clock is also the renderer's
 * own, and it starts again from nought every time the board changes how
 * often it draws (a throw, a menu), so nothing longer than a few seconds
 * can be timed by it.
 *
 * The Speedway's race is a minute and a half long and starts fifteen
 * seconds after the round does (David, 15 Dec 2026), so it needs the
 * round's own clock. The screen that runs a battle puts it here: a
 * function that says how many milliseconds of the battle clock have
 * been used (battleTimer.ts, clockElapsed: it stands at nought through
 * the countdown, stops when the battle is paused, and in a battle
 * between two phones is the one the server keeps both of them to) and a
 * number both phones in that battle share.
 *
 * With no round (the home screen, a preview in the shop, the preview
 * tool, the tests) `read` is null and whoever asks falls back on the
 * plain scenery clock.
 *
 * Plain data and no imports, so the headless tests can load it.
 */
export interface RoundClock {
  /** Milliseconds since the round began, or null when no round is being played. */
  read: (() => number) | null;
  /** A whole number that is the same on both phones in a battle, and different from one battle to the next. */
  seed: number;
}

export const ROUND: RoundClock = { read: null, seed: 0 };

/** A round is starting. Returns what to call when it is over (or when the screen goes away). */
export function beginRound(read: () => number, seed: number): () => void {
  ROUND.read = read;
  ROUND.seed = seed >>> 0;
  return () => {
    // Only if nobody has begun another one since.
    if (ROUND.read === read) ROUND.read = null;
  };
}

/** A seed from a piece of text both phones have, such as the battle's id. */
export function seedFromText(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
