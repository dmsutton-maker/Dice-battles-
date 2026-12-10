/**
 * The game's own lettering: Lilita One, for titles, buttons and numbers.
 *
 * David, 10 Dec 2026: "I don't want anything to look like it was made by
 * AI". Until now every word was in the phone's own font at its heaviest
 * weight, which is what an app looks like before anybody has chosen a
 * typeface. Sentences stay in the phone's font; anything set at weight
 * 800 or 900 is drawn in this one (src/ui/Text.tsx).
 *
 * NATIVE CODE AND OVER-THE-AIR UPDATES (AGENTS.md). The font is loaded by
 * `ExpoFontLoader`, which the `expo` package links into every build
 * (`npx expo-modules-autolinking resolve` lists it), but that has only
 * been read, not seen on a phone. So:
 *
 * - The module is looked up with `requireOptionalNativeModule`, which
 *   returns null instead of throwing, the way cloudSaveSdk.ts does. The
 *   `expo-font` package is NOT imported: its own lookup throws at module
 *   scope, and a throwing module factory red-screens the game.
 * - Nothing here can throw or reject. If the module is missing, or the
 *   file will not load, `gameFontReady()` stays false and every word is
 *   drawn exactly as it was before this file existed.
 * - Styles do not name the font. A style that names a font the phone
 *   does not have falls back to a THIN system font on Android, so the
 *   font is added to a heavy text only once it has really loaded.
 *
 * Lilita One is by Juan Montoreano, SIL Open Font License 1.1
 * (assets/fonts/LilitaOne-OFL.txt). The file is unmodified.
 */
export const GAME_FONT = 'LilitaOne';

/** One switch to go back to the phone's own font everywhere. */
export const GAME_FONT_ON = true;

let ready = false;
let started = false;
const listeners = new Set<() => void>();

export function gameFontReady(): boolean {
  return ready;
}

export function onGameFont(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function setReady(value: boolean): void {
  if (ready === value) return;
  ready = value;
  for (const listener of [...listeners]) listener();
}

/** Start loading the font. Safe to call more than once; never rejects. */
export async function loadGameFont(): Promise<boolean> {
  if (!GAME_FONT_ON || started) return ready;
  started = true;
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { requireOptionalNativeModule } = require('expo');
    const loader = requireOptionalNativeModule('ExpoFontLoader') as {
      loadAsync?: (name: string, uri: string) => Promise<void>;
    } | null;
    if (!loader || typeof loader.loadAsync !== 'function') return false;
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { Asset } = require('expo-asset');
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const asset = Asset.fromModule(require('../../assets/fonts/LilitaOne-Regular.ttf'));
    await asset.downloadAsync();
    if (!asset.localUri) return false;
    await loader.loadAsync(GAME_FONT, asset.localUri);
    setReady(true);
  } catch {
    // The phone's own font, as before.
  }
  return ready;
}

/** Tests and the screen preview: say the font is (or is not) there. */
export function setGameFontReadyForTest(value: boolean): void {
  started = true;
  setReady(value);
}
