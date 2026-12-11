import type { TouchSample } from './aim';

/**
 * Two players, one screen, one finger each: who is touching where.
 *
 * WHY THIS EXISTS (10 Dec 2026). Each half of the split screen used to
 * have its own touch handler. React Native lets ONE view answer touches
 * at a time, so while one player's finger was down the other player's
 * taps went to the first player's half: a thumb resting on the glass
 * locked the other side out, two quick tappers kept swallowing each
 * other's throws, and one player's finger moving could turn the other's
 * tap into a full-power swipe. On a screen that says "Tap fast. No
 * mercy."
 *
 * Now one handler covers both halves and every finger is followed
 * separately, by the id the phone gives it. A touch belongs to the half
 * it STARTED in, and stays that player's wherever it wanders.
 *
 * No react-native in here, so the tests can drive it.
 */
export type SplitZone = 0 | 1;

export interface SplitTouch {
  zone: SplitZone;
  samples: TouchSample[];
}

/** The last few points of a touch are all a throw reads (aim.ts). */
const KEEP = 12;

export interface SplitTouches {
  start(id: number | string, at: TouchSample, zone: SplitZone): void;
  move(id: number | string, at: TouchSample): void;
  /** The touch that just lifted, or null if it was never seen to land. */
  end(id: number | string, at: TouchSample): SplitTouch | null;
  clear(): void;
  count(): number;
}

export function createSplitTouches(): SplitTouches {
  const live = new Map<number | string, SplitTouch>();
  const add = (touch: SplitTouch, at: TouchSample) => {
    touch.samples.push(at);
    if (touch.samples.length > KEEP) touch.samples.shift();
  };
  return {
    start(id, at, zone) {
      live.set(id, { zone, samples: [at] });
    },
    move(id, at) {
      const touch = live.get(id);
      if (touch) add(touch, at);
    },
    end(id, at) {
      const touch = live.get(id);
      if (!touch) return null;
      live.delete(id);
      add(touch, at);
      return touch;
    },
    clear() {
      live.clear();
    },
    count() {
      return live.size;
    },
  };
}

/** The half a touch landed in: 0 is the top (Player 2), 1 the bottom. */
export function zoneAt(pageY: number, top: number, height: number): SplitZone {
  return pageY < top + height / 2 ? 0 : 1;
}

/** Speed over everything kept of a touch, in points per ms. */
export function wholeVelocity(samples: TouchSample[]): { vx: number; vy: number } {
  if (samples.length < 2) return { vx: 0, vy: 0 };
  const first = samples[0];
  const last = samples[samples.length - 1];
  const dt = last.t - first.t;
  if (dt <= 0) return { vx: 0, vy: 0 };
  return { vx: (last.x - first.x) / dt, vy: (last.y - first.y) / dt };
}
