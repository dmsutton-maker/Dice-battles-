import { assertEqual, suite, test } from './harness';
import { storeFor, storeUrlFor } from '../hq/src/lib/storeLink';
import { APP_STORE_URL, PLAY_STORE_URL } from '../hq/src/lib/appStore';

/**
 * papershipstudio.com/get sends every phone to its own store (David,
 * 14 Dec 2026: one link for all the free advertising).
 */
const UA = {
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  ipadDesktopMode: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  instagramIphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83 Instagram 360.0.0.30.109',
  android: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  facebookAndroid: 'Mozilla/5.0 (Linux; Android 14; SM-S921U Build/UP1A; wv) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/490.0.0.0;]',
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
  windows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
};

suite('one link · every phone to its own store', () => {
  test('iPhones and iPads go to the App Store, inside apps too', () => {
    for (const k of ['iphone', 'ipadDesktopMode', 'instagramIphone'] as const) assertEqual(storeFor(UA[k]), 'apple', k);
  });
  test('Android phones go to Google Play, inside apps too', () => {
    for (const k of ['android', 'facebookAndroid'] as const) assertEqual(storeFor(UA[k]), 'google', k);
  });
  test('computers and unknown readers get the game page with both badges', () => {
    for (const ua of [UA.mac, UA.windows, '', null, undefined]) assertEqual(storeFor(ua), 'page', String(ua).slice(0, 20));
  });
  test('the addresses are the real store pages', () => {
    assertEqual(storeUrlFor(UA.iphone, 'https://papershipstudio.com'), APP_STORE_URL, 'apple');
    assertEqual(storeUrlFor(UA.android, 'https://papershipstudio.com'), PLAY_STORE_URL, 'google');
    assertEqual(storeUrlFor(UA.windows, 'https://papershipstudio.com'), 'https://papershipstudio.com/apps/dice-battles-color-rush', 'page');
  });
});
