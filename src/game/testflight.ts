/**
 * Is this the TestFlight build?
 *
 * David, 8 Dec 2026: "Build the target spot idea just for TestFlight".
 * The App Store build and the TestFlight build run the SAME JavaScript —
 * every over-the-air update reaches both — so the difference has to come
 * from the binary. It is the update channel baked into the build
 * (eas.json): the App Store build listens on `main`, the TestFlight
 * build on `testflight`. The `testflight` channel is pointed at the same
 * `main` branch, so testers still get every update, and this one check
 * decides who sees a feature still being tried.
 *
 * `expo-updates` is in every build there has ever been, so requiring it
 * cannot fail at load on an old binary; it is required lazily anyway, so
 * the headless tests (node, no native modules) never touch it. Anything
 * unexpected reads as "not TestFlight", which is the App Store game.
 */

export const TESTFLIGHT_CHANNEL = 'testflight';

let cached: boolean | null = null;

export function isTestFlightBuild(): boolean {
  if (cached !== null) return cached;
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const Updates = require('expo-updates') as { channel?: string | null };
    cached = Updates.channel === TESTFLIGHT_CHANNEL;
  } catch {
    cached = false;
  }
  return cached;
}

/** Tests only. */
export function setTestFlightForTest(value: boolean | null): void {
  cached = value;
}
