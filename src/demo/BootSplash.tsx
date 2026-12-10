import React, { useEffect, useRef } from 'react';
import { initSounds, playStartup } from '../audio/sounds';
import { loadAudioSettings } from '../audio/settings';
import { Animated, Easing, Image, StyleSheet, View } from 'react-native';
import { Text } from '../ui/Text';
import { GROUND_TITLE, NATIVE_GROUND, SHAPE, THEME } from '../ui/theme';
import { launchProgress, onLaunchChange } from '../game/launchReady';

/** The loading bar's width, in points. */
const BAR_WIDTH = 176;
const FILL_WIDTH = BAR_WIDTH;

/*
  The card STARTS in the native splash's colour (NATIVE_GROUND: baked
  into the binary, the old paper) and glides to the game's blue in under
  half a second. Cutting straight from one to the other would be a flash
  on every launch.
*/
const GLIDE_MS = 420;


/**
 * The title card on launch: the game's name, and who made it.
 *
 * This is a React screen rather than the native splash in app.json, because
 * the native one can only be a static image and cannot say "Paper Ship
 * Studio" in the studio's own type. The native splash still shows first,
 * for the moment before JavaScript is running; this takes over from it.
 *
 * The name is the full "Dice Battles: Color Rush" — David asked for the
 * one name everywhere, so the icon, the title card and the App Store
 * listing now all agree.
 *
 * A LOADING SCREEN since 3 Nov 2026. The family: "make sure the game is
 * fully loaded before showing the home screen". It no longer decides how
 * long it stays up — App lifts it when the game reports ready
 * (src/game/launchReady.ts) — and it shows how far along that is with a
 * bar under the tagline, drawn in the card's own ink on paper.
 */
export function BootSplash() {
  /*
    The bar is a scale on the native side, not a width in JavaScript:
    the loading work runs on the JavaScript thread in slices, and an
    animation driven from there would stutter between them. Each report
    of progress starts a short native glide to the new figure.
  */
  const fill = useRef(new Animated.Value(0)).current;
  // From the native splash's colour to the game's (see NATIVE_GROUND). A
  // colour cannot ride the native driver, and does not need to: it is
  // one short run at the very start, before the loading work begins.
  const wash = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(wash, {
      toValue: 1,
      duration: GLIDE_MS,
      easing: Easing.out(Easing.quad),
      useNativeDriver: false,
    }).start();
  }, [wash]);
  useEffect(() => {
    let last = -1;
    const show = () => {
      const to = launchProgress();
      if (to === last) return;
      last = to;
      Animated.timing(fill, {
        toValue: to,
        duration: 260,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }).start();
    };
    show();
    return onLaunchChange(show);
  }, [fill]);

  useEffect(() => {
    let cancelled = false;
    // Saved volumes are read BEFORE the sound plays: a phone the family
    // muted must stay muted, and the settings live in storage, so playing
    // first and checking after would blare once on every launch.
    loadAudioSettings()
      .then(() => {
        if (cancelled) return;
        initSounds();
        playStartup();
      })
      .catch(() => {
        // No sound is fine; the card still shows.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <Animated.View
      style={[
        styles.screen,
        {
          backgroundColor: wash.interpolate({
            inputRange: [0, 1],
            outputRange: [NATIVE_GROUND, THEME.ground],
          }),
        },
      ]}
    >
      {/*
        THE PAPER & INK LOGO. David, 30 Sep 2026: "the logo at the bottom
        of the home tab and the logo on startup are not the paper and ink
        logo I wanted a long time ago, so go back and get those paper and
        ink logos and use it." It is the app icon he chose — two
        ink-outlined dice showing the same colour, the Perfect Match, over
        the six-colour bar — cut from its own layers in assets/icon/layers
        rather than redrawn, so the icon on the phone and the card that
        opens the game are the same drawing.
      */}
      <Image
        source={require('../../assets/logo/logo.png')}
        style={styles.logo}
        resizeMode="contain"
        accessibilityLabel="Dice Battles: Color Rush"
      />
      <Animated.View style={[styles.words, { opacity: wash }]}>
        <Text style={styles.title}>DICE BATTLES</Text>
        <View style={styles.ribbon}>
          <Text style={styles.subtitle}>COLOR RUSH</Text>
        </View>
        <Text style={styles.tagline}>Match the dice. Free the prisoners!</Text>
      </Animated.View>
      <View
        style={styles.track}
        accessibilityRole="progressbar"
        accessibilityLabel="Loading"
      >
        <Animated.View
          style={[
            styles.fill,
            {
              // Grown from the left edge: shifted half its lost width
              // back, since a scale works from the middle.
              transform: [
                {
                  translateX: fill.interpolate({
                    inputRange: [0, 1],
                    outputRange: [-FILL_WIDTH / 2, 0],
                  }),
                },
                { scaleX: fill },
              ],
            },
          ]}
        />
      </View>

      <Animated.View style={[styles.studio, { opacity: wash }]}>
        <Text style={styles.studioLabel}>A game by</Text>
        {/*
          The studio's FULL mark — ink hull, cyan main sail — the variant
          made for a light ground. The card used to be ink-dark and carried
          the reversed, paper-white ship; on paper it is the ink one.
        */}
        <Image
          source={require('../../assets/logo/ship.png')}
          style={styles.mark}
          resizeMode="contain"
        />
        <Text style={styles.studioName}>Paper Ship Studio</Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: {
    ...StyleSheet.absoluteFillObject,
    /*
     * Above EVERYTHING in the game. Tree order is not enough: the stats
     * HUD carries zIndex 30, the bottom bar 35 and the settings gear 5,
     * and the card carried none — so the trophies, coins, gear and menu
     * bar all punched straight through it on launch.
     */
    zIndex: 100,
    alignItems: 'center',
    justifyContent: 'center',
    // The colour is laid on at draw time: it glides (see NATIVE_GROUND).
    paddingHorizontal: 32,
  },
  logo: {
    width: 176,
    height: 170,
    marginBottom: 10,
  },
  words: { alignItems: 'center' },
  title: {
    ...GROUND_TITLE,
    fontSize: 40,
    fontWeight: '900',
    letterSpacing: 1,
    textAlign: 'center',
  },
  /** The same gold ribbon the name wears on the home screen. */
  ribbon: {
    marginTop: 8,
    backgroundColor: THEME.gold,
    borderRadius: 8,
    borderBottomWidth: SHAPE.lip,
    borderColor: THEME.goldLip,
    paddingHorizontal: 18,
    paddingVertical: 2,
    transform: [{ rotate: '-2deg' }],
  },
  subtitle: {
    color: THEME.groundDeep,
    fontSize: 20,
    lineHeight: 25,
    fontWeight: '900',
    letterSpacing: 1,
    textAlign: 'center',
  },
  tagline: {
    color: THEME.onGroundSoft,
    fontSize: 16,
    fontWeight: '800',
    marginTop: 18,
    textAlign: 'center',
  },
  /* The loading bar: a dark track, filling with gold. */
  track: {
    width: BAR_WIDTH,
    height: 12,
    marginTop: 24,
    borderRadius: 6,
    backgroundColor: THEME.groundDeep,
    overflow: 'hidden',
  },
  fill: {
    width: FILL_WIDTH,
    height: '100%',
    backgroundColor: THEME.gold,
  },
  /*
    The studio's mark is drawn for a light ground (an ink hull), so it
    keeps one: a white card, like every other card in the game.
  */
  studio: {
    position: 'absolute',
    bottom: 84,
    alignItems: 'center',
    backgroundColor: THEME.surface,
    borderRadius: SHAPE.radius,
    borderBottomWidth: SHAPE.lip,
    borderColor: THEME.edge,
    paddingHorizontal: 22,
    paddingTop: 10,
    paddingBottom: 10,
  },
  mark: {
    width: 46,
    height: 38,
    marginTop: 4,
    marginBottom: 2,
  },
  studioLabel: {
    color: THEME.inkFaint,
    fontSize: 12,
    fontWeight: '800',
  },
  studioName: {
    color: THEME.ink,
    fontSize: 17,
    fontWeight: '900',
    marginTop: 2,
  },
});
