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
 * THE SECOND GO AT IT (11 Dec 2026). The first shipped in v1.189.0 and
 * David found, on his phone, that the two players still could not throw
 * together. Two things were wrong, and a browser shows neither:
 *
 * 1. A phone can report SEVERAL fingers in one event. Two fingers that
 *    land (or lift) in the same instant arrive as one event whose
 *    `changedTouches` lists both, and whose top-level fields describe
 *    only the first (React Native's TouchEventEmitter.cpp,
 *    `firstChangedTouch`). Reading the top-level fields, as v1.189.0
 *    did, followed one finger and never saw the other. Every handler
 *    now walks `changedTouches` (`changedTouchesOf`).
 * 2. The same event can be delivered more than once (once for each view
 *    a changed finger is on), so the same finger is reported twice.
 *    `start` and `move` ignore an exact repeat; `end` already did.
 *
 * (The third thing wrong was on the screen, not in here: see the note
 * on the views that sit over the boards in TwoPlayerScreen.tsx.)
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

/** One finger as the phone reports it. */
export interface RawTouch {
  identifier: number | string;
  pageX: number;
  pageY: number;
  timestamp: number;
}

/**
 * Every finger an event is about. `changedTouches` where the phone sends
 * it (always, in practice); the event itself where it does not.
 */
export function changedTouchesOf(nativeEvent: RawTouch & { changedTouches?: RawTouch[] }): RawTouch[] {
  const list = nativeEvent.changedTouches;
  return Array.isArray(list) && list.length > 0 ? list : [nativeEvent];
}

export function sampleOf(touch: RawTouch): TouchSample {
  return { x: touch.pageX, y: touch.pageY, t: touch.timestamp };
}

const same = (a: TouchSample, b: TouchSample) => a.t === b.t && a.x === b.x && a.y === b.y;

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
      // The same landing, reported a second time: it is already here.
      const had = live.get(id);
      if (had && same(had.samples[0], at)) return;
      live.set(id, { zone, samples: [at] });
    },
    move(id, at) {
      const touch = live.get(id);
      if (!touch || same(touch.samples[touch.samples.length - 1], at)) return;
      add(touch, at);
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
