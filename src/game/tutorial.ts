import AsyncStorage from '@react-native-async-storage/async-storage';
import { noteSaveChanged } from './saveChanges';

/**
 * How to play, as data.
 *
 * The words live here rather than inside the screen for the same reason
 * the mode rules do: they are the thing most likely to be wrong, and being
 * able to read all of them in one place — and check them in the test suite
 * against the rules the game actually implements — is how they stay true
 * when the game changes underneath them.
 *
 * Written for a family, not for children. Ages 5+ means nobody is shut out
 * at the bottom end, not that this is a kids' game: a grandparent picking
 * up a phone should get the same six screens and not feel talked down to.
 * So: short sentences, no jargon, and no baby talk.
 */

export type TutorialArt =
  /** The six prisoner colours in a row, as the jail holds them. */
  | { kind: 'palette' }
  /** Two dice showing the same colour — a match. */
  | { kind: 'match' }
  /** Two dice showing different colours — no match. */
  | { kind: 'miss' }
  /** A hand flicking, for the throw. */
  | { kind: 'throw' }
  /** The four modes, by emoji. */
  | { kind: 'modes' }
  /** A trophy and a coin. */
  | { kind: 'rewards' }
  /** The gear button, for the page that says where to find this again. */
  | { kind: 'settings' };

export interface TutorialPage {
  title: string;
  /** Two or three short lines. Each is its own paragraph on screen. */
  lines: string[];
  art: TutorialArt;
}

export const TUTORIAL_PAGES: TutorialPage[] = [
  {
    title: 'Six prisoners',
    lines: [
      'Six prisoners are locked in the castle jail, one of every color.',
      'Get all six out!',
    ],
    art: { kind: 'palette' },
  },
  {
    title: 'Throw the dice',
    lines: [
      'Tap anywhere to roll.',
      'Or swipe to throw the dice where you want. Swipe harder to throw harder.',
      "No need to wait for them to stop. Just tap again.",
    ],
    art: { kind: 'throw' },
  },
  {
    title: 'Match two colors to free a prisoner',
    lines: [
      'Roll the same color on BOTH dice and that prisoner goes free.',
      'Two different colors? Nothing happens. Roll again.',
      "That's the whole game!",
    ],
    art: { kind: 'match' },
  },
  {
    title: "It's a race",
    lines: [
      'Your opponent is rolling too, trying to empty their own jail.',
      'Free all six first and you win.',
      'A battle lasts 2 minutes 30. If time runs out, whoever freed more wins.',
    ],
    art: { kind: 'miss' },
  },
  {
    title: 'Four ways to play',
    lines: [
      'Color Rush: free all six. Start here.',
      'Ultimate: roll a color you already freed and that prisoner goes BACK to jail.',
      'Skirmish: one jail for both of you. Grab the most prisoners.',
      'Color War: you each get one color. First to free three wins.',
    ],
    art: { kind: 'modes' },
  },
  {
    title: 'Trophies and coins',
    lines: [
      'Win to earn trophies. Lose and you give some back.',
      'You earn coins too, and you never lose those. Spend them in the Shop.',
      'More trophies unlock new battlefields and dice.',
    ],
    art: { kind: 'rewards' },
  },
  {
    /*
      WHERE TO FIND THIS AGAIN — David, 25 Sep 2026.

      The tutorial opens itself once and then never again, which is the
      right behaviour and also the reason this page has to exist: the
      moment it closes, a player who wants the rules back has no idea
      they still can. Saying so on the way out costs one screen and
      saves a person hunting for a button they never knew was there.

      It names the GEAR rather than the word "Settings" alone, because
      the person most likely to need this is the one who cannot read the
      label under it.
    */
    title: 'Come back any time',
    lines: [
      "That's it! Go free some prisoners.",
      'Want to see this again?',
      'Tap the gear on the home screen, then How to play.',
    ],
    art: { kind: 'settings' },
  },
];

const STORAGE_KEY = 'dice-battles:tutorial-seen';

let seen = false;

/**
 * Whether the tutorial has already been shown once.
 *
 * It opens on its own the first time and never again, because a tutorial
 * that reappears is worse than none — but it stays one tap away from the
 * home screen forever, since the person who needs it most is the one
 * handed the phone six months from now.
 */
export function hasSeenTutorial(): boolean {
  return seen;
}

export async function loadTutorialSeen(): Promise<boolean> {
  try {
    seen = (await AsyncStorage.getItem(STORAGE_KEY)) === 'true';
  } catch {
    // Storage being unavailable should not mean the tutorial never opens,
    // so an unreadable flag counts as not yet seen.
    seen = false;
  }
  return seen;
}

export function markTutorialSeen(): void {
  seen = true;
  AsyncStorage.setItem(STORAGE_KEY, 'true').catch(() => {});
  noteSaveChanged();
}

/** Test-only reset so suites do not leak state between cases. */
export function resetTutorialForTests(value = false): void {
  seen = value;
}
