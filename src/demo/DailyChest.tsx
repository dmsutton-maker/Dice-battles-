import * as Haptics from 'expo-haptics';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../ui/Text';
import { playClack, playClick, playPurchase } from '../audio/sounds';
import {
  CHEST_TAPS,
  chestWait,
  getChest,
  openChest,
  waitLabel,
} from '../game/dailyChest';
import { CHEST_BODY, CHEST_MOUTH, CHEST_OPEN, ChestArt } from '../ui/ChestArt';
import { MIN_TAP, SHAPE, THEME } from '../ui/theme';
import { GoldCoin } from './GoldCoin';

/**
 * The free chest: the card at the top of the Shop, and the screen it is
 * opened on. The rules are in src/game/dailyChest.ts; this is the show.
 *
 * David, 9 Dec 2026: "You should have to click on a mystery chest and
 * tap the chest a few times to open it and then it pops out with the
 * coins. The tapping should shake it and then on the third tap it opens
 * and spews out the amount of coins that you won."
 */

/** The card in the Shop: a chest to tap, or how long until the next one. */
export function DailyChestCard({
  hidden,
  onOpen,
}: {
  /** The Shop is mounted but not on screen: no clock, no wobble. */
  hidden: boolean;
  onOpen: () => void;
}) {
  // The wait (until midnight in New York) is read off the clock at every
  // draw; this only makes it draw again now and then, so "5h 12m" counts
  // down and "ready" arrives.
  const [, redraw] = useState(0);
  useEffect(() => {
    if (hidden) return;
    const id = setInterval(() => redraw((n) => n + 1), 15000);
    return () => clearInterval(id);
  }, [hidden]);

  const wait = chestWait(getChest(), Date.now());
  const ready = wait === 0;

  // A ready chest rocks a little every few seconds, so it reads as
  // something to tap rather than as a picture.
  const rock = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!ready || hidden) {
      rock.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(2200),
        ...[1, -1, 0.6, -0.6, 0].map((to) =>
          Animated.timing(rock, { toValue: to, duration: 90, useNativeDriver: true }),
        ),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [ready, hidden, rock]);

  return (
    <Pressable
      onPress={ready ? onOpen : undefined}
      disabled={!ready}
      accessibilityRole="button"
      accessibilityLabel={
        ready ? 'Free coins. Your daily chest is ready. Open it.' : `Free coins. Next chest in ${waitLabel(wait)}.`
      }
      style={[styles.card, ready && styles.cardReady]}
    >
      <Animated.View
        style={{
          transform: [{ rotate: rock.interpolate({ inputRange: [-1, 1], outputRange: ['-6deg', '6deg'] }) }],
        }}
      >
        {/* The picture is bigger than its slot and hung so the box, not
            the empty air above it, sits in the middle. */}
        <View style={styles.cardArt}>
          <View style={styles.cardPicture}>
            <ChestArt size={CARD_PICTURE} frame={ready ? 0 : 'empty'} />
          </View>
        </View>
      </Animated.View>
      <View style={styles.cardWords}>
        <Text style={styles.cardTitle} maxFontSizeMultiplier={1.4}>
          Free coins
        </Text>
        <Text style={styles.cardLine} maxFontSizeMultiplier={1.4}>
          {ready ? 'Your daily chest is ready!' : `Next chest in ${waitLabel(wait)}`}
        </Text>
      </View>
      {ready && (
        <View style={styles.openPill}>
          <Text style={styles.openText} maxFontSizeMultiplier={1.3}>
            Open
          </Text>
        </View>
      )}
    </Pressable>
  );
}

/** How many coins fly out, by how big the win was. */
function coinsFor(won: number): number {
  if (won >= 250) return 26;
  if (won >= 100) return 18;
  if (won >= 75) return 14;
  if (won >= 50) return 11;
  return 8;
}

function cheerFor(won: number): string {
  if (won >= 250) return 'JACKPOT!';
  if (won >= 100) return 'Big win!';
  if (won >= 75) return 'Great one!';
  if (won >= 50) return 'Nice one!';
  return 'Nice!';
}

/** The side of the chest's picture on its own screen, and on the Shop card. */
const BIG = 284;
const CARD_PICTURE = 92;
const CARD_SLOT = 70;
/** One step of the lid, in millis: the four steps take under a quarter of a second. */
const STEP_MS = 55;
const PROMPTS = ['Tap the chest!', 'Again!', 'One more!'];

/**
 * The chest, big, on its own screen. Two taps shake it, the third opens
 * it. The coins are in the wallet the instant it opens (openChest); what
 * follows is only the show.
 */
export function DailyChestPopup({
  onOpened,
  onClose,
}: {
  /** The chest has been opened and the wallet has the coins. */
  onOpened: (coins: number) => void;
  onClose: () => void;
}) {
  const [taps, setTaps] = useState(0);
  const [won, setWon] = useState<number | null>(null);
  const shake = useRef(new Animated.Value(0)).current;
  const bump = useRef(new Animated.Value(1)).current;
  // Which picture of the lid is showing: 0 shut, CHEST_OPEN open.
  const [frame, setFrame] = useState(0);
  const steps = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => steps.current.forEach(clearTimeout), []);
  const burst = useRef(new Animated.Value(0)).current;
  const prize = useRef(new Animated.Value(0)).current;

  /*
    Where each coin goes: up and out in a fan, then down past the chest.
    Worked out once, for the most coins there can ever be, so the same
    coin keeps the same path however many are shown.
  */
  const paths = useMemo(
    () =>
      Array.from({ length: 26 }, (_v, i) => {
        // A fixed scatter, not Math.random: nothing here needs to differ
        // from one chest to the next, and a fixed one can be looked at.
        const a = ((i * 137.5) % 150) + 15; // degrees, 15 to 165
        const reach = 95 + ((i * 53) % 90);
        const rad = (a * Math.PI) / 180;
        return {
          x: Math.cos(rad) * reach,
          up: -Math.sin(rad) * reach - 30,
          spin: ((i % 2 === 0 ? 1 : -1) * (180 + ((i * 71) % 240))) as number,
          size: 20 + ((i * 7) % 12),
        };
      }),
    [],
  );

  const tap = () => {
    if (won !== null) return;
    const next = taps + 1;
    if (next < CHEST_TAPS) {
      setTaps(next);
      playClack();
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      // The second shake is harder than the first: it is giving way.
      const hard = next === 1 ? 0.7 : 1;
      Animated.parallel([
        Animated.sequence(
          [1, -1, 0.7, -0.7, 0.35, 0].map((to) =>
            Animated.timing(shake, { toValue: to * hard, duration: 55, useNativeDriver: true }),
          ),
        ),
        Animated.sequence([
          Animated.timing(bump, { toValue: 1.07, duration: 90, useNativeDriver: true }),
          Animated.timing(bump, { toValue: 1, duration: 140, useNativeDriver: true }),
        ]),
      ]).start();
      return;
    }
    // The third tap. Rolled, paid and written down before anything moves.
    const coins = openChest();
    if (coins === null) {
      // Not ready after all (opened a moment ago on another screen).
      onClose();
      return;
    }
    setTaps(next);
    setWon(coins);
    onOpened(coins);
    playPurchase();
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    // The lid goes up a picture at a time, then the chest gives a jump.
    for (let i = 1; i <= CHEST_OPEN; i++) {
      steps.current.push(setTimeout(() => setFrame(i), i * STEP_MS));
    }
    Animated.parallel([
      Animated.sequence([
        Animated.delay(CHEST_OPEN * STEP_MS),
        Animated.timing(bump, { toValue: 1.09, duration: 90, useNativeDriver: true }),
        Animated.spring(bump, { toValue: 1, friction: 4, tension: 160, useNativeDriver: true }),
      ]),
      // The coins wait for the lid to be out of their way.
      Animated.sequence([
        Animated.delay(2 * STEP_MS),
        Animated.timing(burst, {
          toValue: 1,
          duration: 1100,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
      Animated.sequence([
        Animated.delay(260),
        Animated.spring(prize, { toValue: 1, friction: 5, tension: 140, useNativeDriver: true }),
      ]),
    ]).start();
  };

  return (
    <View style={styles.backdrop} accessibilityViewIsModal>
      <Text style={styles.prompt} maxFontSizeMultiplier={1.3}>
        {won === null ? PROMPTS[taps] : cheerFor(won)}
      </Text>

      <View style={styles.stage}>
        <Pressable
          onPress={tap}
          disabled={won !== null}
          accessibilityRole="button"
          accessibilityLabel={`Mystery chest. Tap it ${CHEST_TAPS} times to open it.`}
          hitSlop={24}
        >
          <Animated.View
            style={{
              transform: [
                { translateX: shake.interpolate({ inputRange: [-1, 1], outputRange: [-9, 9] }) },
                { rotate: shake.interpolate({ inputRange: [-1, 1], outputRange: ['-9deg', '9deg'] }) },
                { scale: bump },
              ],
            }}
          >
            <ChestArt size={BIG} frame={frame} ready />
          </Animated.View>
        </Pressable>

        {/* The coins, from the mouth of the chest. Never in the way of a tap. */}
        {won !== null && (
          <View style={styles.mouth} pointerEvents="none">
            {paths.slice(0, coinsFor(won)).map((p, i) => (
              <Animated.View
                key={i}
                style={[
                  styles.coin,
                  {
                    marginLeft: -p.size / 2,
                    marginTop: -p.size / 2,
                    opacity: burst.interpolate({
                      inputRange: [0, 0.06, 0.78, 1],
                      outputRange: [0, 1, 1, 0],
                    }),
                    transform: [
                      { translateX: burst.interpolate({ inputRange: [0, 1], outputRange: [0, p.x] }) },
                      {
                        translateY: burst.interpolate({
                          inputRange: [0, 0.45, 1],
                          outputRange: [0, p.up, p.up + 170],
                        }),
                      },
                      {
                        rotate: burst.interpolate({
                          inputRange: [0, 1],
                          outputRange: ['0deg', `${p.spin}deg`],
                        }),
                      },
                      { scale: burst.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0.4, 1, 1] }) },
                    ],
                  },
                ]}
              >
                <GoldCoin size={p.size} />
              </Animated.View>
            ))}
          </View>
        )}
      </View>

      {won === null ? (
        <View style={styles.pips} accessibilityLabel={`${taps} of ${CHEST_TAPS} taps`}>
          {Array.from({ length: CHEST_TAPS }, (_v, i) => (
            <View key={i} style={[styles.pip, i < taps && styles.pipOn]} />
          ))}
        </View>
      ) : (
        <Animated.View
          style={[
            styles.prize,
            {
              opacity: prize,
              transform: [{ scale: prize.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }],
            },
          ]}
        >
          <GoldCoin size={34} />
          <Text style={styles.prizeText} maxFontSizeMultiplier={1.2}>
            +{won}
          </Text>
        </Animated.View>
      )}

      {won === null ? (
        <Pressable
          onPress={() => {
            playClick();
            onClose();
          }}
          style={styles.later}
          accessibilityRole="button"
        >
          <Text style={styles.laterText} maxFontSizeMultiplier={1.3}>
            Not now
          </Text>
        </Pressable>
      ) : (
        <Pressable
          onPress={() => {
            playClick();
            onClose();
          }}
          style={({ pressed }) => [styles.collect, pressed && styles.pressed]}
          accessibilityRole="button"
        >
          <Text style={styles.collectText} maxFontSizeMultiplier={1.3}>
            Collect
          </Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 84,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginBottom: 12,
    borderRadius: SHAPE.radius,
    backgroundColor: THEME.surface,
    borderBottomWidth: SHAPE.lip,
    borderColor: THEME.edge,
  },
  cardReady: {
    backgroundColor: THEME.goldWash,
    borderColor: THEME.goldLip,
  },
  cardArt: { width: CARD_SLOT, height: CARD_SLOT },
  cardPicture: {
    position: 'absolute',
    left: CARD_SLOT / 2 - CARD_PICTURE * CHEST_BODY.x,
    top: CARD_SLOT * 0.68 - CARD_PICTURE * CHEST_BODY.y,
  },
  cardWords: { flex: 1, gap: 2 },
  cardTitle: { color: THEME.ink, fontSize: 18, fontWeight: '900' },
  cardLine: { color: THEME.inkSoft, fontSize: 13.5, fontWeight: '700' },
  openPill: {
    minHeight: 40,
    paddingHorizontal: 16,
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: THEME.accent,
    borderBottomWidth: SHAPE.lip,
    borderColor: THEME.accentLip,
  },
  openText: { color: THEME.onAccent, fontSize: 15, fontWeight: '900' },

  backdrop: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    // The ground, nearly solid: the coins need a plain dark sky to fly in.
    backgroundColor: 'rgba(11,27,82,0.94)',
    paddingHorizontal: 30,
    // Above the tab bar (35) and the reward popup (40): it is the whole
    // screen while it is up.
    zIndex: 45,
  },
  prompt: {
    color: THEME.onGround,
    fontSize: 30,
    fontWeight: '900',
    textAlign: 'center',
    minHeight: 40,
    marginBottom: 6,
  },
  stage: {
    width: BIG,
    height: BIG,
    alignItems: 'center',
    justifyContent: 'center',
  },
  /** The open mouth of the chest, where the coins come from. */
  mouth: {
    position: 'absolute',
    left: BIG * CHEST_MOUTH.x,
    top: BIG * CHEST_MOUTH.y,
    width: 0,
    height: 0,
  },
  coin: { position: 'absolute' },
  pips: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
    minHeight: 52,
    alignItems: 'center',
  },
  pip: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.25)',
  },
  pipOn: { backgroundColor: THEME.gold },
  prize: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 18,
    minHeight: 52,
  },
  prizeText: {
    color: THEME.gold,
    fontSize: 46,
    lineHeight: 52,
    fontWeight: '900',
  },
  later: {
    minHeight: MIN_TAP,
    justifyContent: 'center',
    paddingHorizontal: 18,
    marginTop: 22,
  },
  laterText: {
    color: THEME.onGroundSoft,
    fontSize: 15,
    fontWeight: '800',
    textDecorationLine: 'underline',
  },
  collect: {
    minHeight: 54,
    minWidth: 200,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    marginTop: 22,
    borderRadius: SHAPE.radiusLg,
    backgroundColor: THEME.accent,
    borderBottomWidth: 6,
    borderColor: THEME.accentLip,
  },
  collectText: { color: THEME.onAccent, fontSize: 20, fontWeight: '900', letterSpacing: 0.5 },
  pressed: { opacity: 0.88, transform: [{ translateY: 2 }] },
});
