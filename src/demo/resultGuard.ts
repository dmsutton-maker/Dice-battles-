import { useCallback, useRef } from 'react';

/**
 * A result screen's buttons ignore taps for a beat after it appears.
 *
 * A battle is won and lost by tapping fast, and the result arrives in
 * the middle of that: Play again, Home and the difficulty chips used to
 * come up live under fingers that were still rolling, so the loser of a
 * split-screen match started the next one, or a stray tap changed the
 * difficulty, before anybody had read who won (10 Dec 2026).
 */
export const RESULT_GUARD_MS = 700;

/** Has the result been up long enough for a tap to be meant? */
export function resultTapCounts(shownAt: number, now: number): boolean {
  return now - shownAt >= RESULT_GUARD_MS;
}

export function useResultGuard(showing: boolean) {
  const shownAt = useRef(0);
  const was = useRef(false);
  if (showing && !was.current) shownAt.current = Date.now();
  was.current = showing;
  return useCallback(
    <A extends unknown[]>(press: (...args: A) => void) =>
      (...args: A) => {
        if (!resultTapCounts(shownAt.current, Date.now())) return;
        press(...args);
      },
    [],
  );
}
