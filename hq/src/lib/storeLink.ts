import { APP_STORE_URL, PLAY_STORE_URL } from './appStore';

/**
 * One link for every phone: papershipstudio.com/get.
 *
 * David, 14 Dec 2026, starting the free advertising: every post, bio,
 * flyer and text message needs ONE link that works for everybody, rather
 * than "App Store here, Google Play there". An iPhone or iPad goes to the
 * App Store, an Android phone to Google Play, and anything else (a
 * computer, a reader we cannot tell) to the game's page on this site,
 * which shows both badges.
 *
 * Pure, so tests/storeLink.test.ts checks it against real browser strings.
 */
export type StoreTarget = 'apple' | 'google' | 'page';

export const GAME_PAGE_PATH = '/apps/dice-battles-color-rush';

export function storeFor(userAgent: string | null | undefined): StoreTarget {
  const ua = (userAgent ?? '').toLowerCase();
  if (/android/.test(ua)) return 'google';
  // iPadOS 13+ Safari says "Macintosh", but a Mac has no touch: the
  // "Mobile/" token only appears on the iPad's own browser.
  if (/iphone|ipad|ipod/.test(ua) || (/macintosh/.test(ua) && /mobile\//.test(ua))) return 'apple';
  return 'page';
}

export function storeUrlFor(userAgent: string | null | undefined, origin: string): string {
  const target = storeFor(userAgent);
  if (target === 'apple') return APP_STORE_URL;
  if (target === 'google') return PLAY_STORE_URL;
  return new URL(GAME_PAGE_PATH, origin).toString();
}
