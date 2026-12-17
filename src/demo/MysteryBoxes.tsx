import * as Haptics from 'expo-haptics';
import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Image,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  TextStyle,
  useWindowDimensions,
  View,
} from 'react-native';
import { Text } from '../ui/Text';
import { ARENAS, ArenaId } from '../arena/arenas';
import { ARENA_ART } from '../arena/arenaArt';
import { playBoxOpen, playClick, playEquip, playPurchase } from '../audio/sounds';
import { waitLabel } from '../game/dailyChest';
import { nextSixChange, todaysSix } from '../game/dailySix';
import { holidayShelves } from '../game/holidays';
import { skinById } from '../game/diceSkins';
import {
  BoxDef,
  BoxId,
  boxById,
  boxOdds,
  BoxPrize,
  BOXES,
  OddsRow,
  openBox,
  OpenResult,
  percentLabel,
  prizeName,
  prizeNote,
  REEL_STOP,
  reelStrip,
} from '../game/mysteryBox';
import { CoinItem, RARITY_INFO } from '../game/rarity';
import { getWallet } from '../game/currency';
import {
  BOX_BURST_SIZE,
  BOX_GLOW,
  BOX_LAND_MS,
  BOX_OPEN_MS,
  BOX_REEL_IN_MS,
  BOX_SLIDE_MS,
  skipTapCounts,
  boxOpeningCurves,
  KNOCK_HOP,
  KNOCK_LEAN_DEG,
} from '../game/shopShow';
import { BOX_BODY, BOX_MOUTH, BoxArt } from '../ui/BoxArt';
import { GlowArt, PulsingGlow, useGlowPulse } from '../ui/Glow';
import { Card } from '../ui/Card';
import { GROUND_NOTE, MIN_TAP, SHAPE, THEME, TYPE } from '../ui/theme';
import { DiceSwatch } from './DiceSwatch';
import { CoinLabel, GoldCoin } from './GoldCoin';
import { ItemIcon, ItemPicture } from './ItemIcon';
import { RarityTag } from './RarityTag';

/**
 * The two coin shelves of the Shop, and the screen a box is opened on.
 *
 * David, 14 Dec 2026: "I want the dice and arenas to be gotten from
 * mystery boxes ... When you click confirm to buy, it should put you
 * through an animation where it slides through items and then lands on
 * the one you got. There should also be 6 random dice/arenas available
 * in the shop every day."
 *
 * The rules are in src/game/mysteryBox.ts and src/game/dailySix.ts; this
 * is the show. Three things are drawn here:
 *
 *   - TodaysSix: six cards and a countdown to the next six.
 *   - BoxShelf: the three boxes, each a card to tap.
 *   - MysteryBoxFlow: the sheet for one box (its price, "What's inside"
 *     with every chance, Confirm), then the sliding strip, then the card
 *     that says what was won.
 *
 * WHAT WAS WON IS DECIDED AND SAVED BEFORE ANYTHING SLIDES. Confirm calls
 * openBox, which takes the coins and puts the prize away; the strip is
 * built afterwards around a prize that already exists. Closing the game
 * mid-slide loses nothing.
 *
 * NOT A SLOT MACHINE. One strip, sliding once and stopping. No rows of
 * flashing lights, no wheels, nothing staged to look like a near miss
 * (the filler cards are honest openings of the same box for the same
 * cupboard, and none is ever drawn again; see reelStrip), and no "again!"
 * button on the result. A tap skips it.
 *
 * THE GLOW AND THE OPENING. David, 14 Dec 2026: "The mystery boxes should
 * have a glow to them also and they should have an opening animation."
 * Each box on the shelf has a soft glow behind it, tinted to what it is
 * made of and strongest on the Gold Box. After Confirm, and before the
 * strip, the box itself opens: it shakes (four knocks from inside), the
 * lid pops, light comes out once, and it clears for the strip. That is
 * BOX_OPEN_MS, about a second, with a sound made for it; a tap skips it,
 * and with Reduce Motion on it does not play. Every time and strength is
 * in src/game/shopShow.ts. The prize is saved before any of it.
 */

/* ── Today's Six ───────────────────────────────────────────────── */

export const TodaysSix = memo(function TodaysSix({
  owned,
  coins,
  cardWidth,
  hidden,
  onOpenDie,
  onOpenArena,
}: {
  owned: readonly string[];
  coins: number;
  cardWidth: number;
  /** The Shop is mounted but not on screen: no clock. */
  hidden: boolean;
  onOpenDie: (id: string) => void;
  onOpenArena: (id: ArenaId) => void;
}) {
  // The six and the countdown are read off the clock at every draw; this
  // only makes it draw again now and then, so the wait counts down and a
  // phone left open over midnight in New York moves on to the new six.
  const [, redraw] = useState(0);
  useEffect(() => {
    if (hidden) return;
    const id = setInterval(() => redraw((n) => n + 1), 15000);
    return () => clearInterval(id);
  }, [hidden]);

  const now = Date.now();
  const six = todaysSix(now);
  return (
    <View>
      <Text style={styles.sectionNote} maxFontSizeMultiplier={1.4}>
        New ones in {waitLabel(nextSixChange(now) - now)}. Rarer ones show up less often.
      </Text>
      <View style={styles.grid}>
        {six.map((item) => (
          <SixCard
            key={item.key}
            item={item}
            bought={owned.includes(item.key)}
            affordable={coins >= item.price}
            width={cardWidth}
            onOpenDie={onOpenDie}
            onOpenArena={onOpenArena}
          />
        ))}
      </View>
    </View>
  );
});

/** One of today's six. Redrawn only when what it shows changes. */
const SixCard = memo(function SixCard({
  item,
  bought,
  affordable,
  width,
  onOpenDie,
  onOpenArena,
}: {
  item: CoinItem;
  bought: boolean;
  affordable: boolean;
  width: number;
  onOpenDie: (id: string) => void;
  onOpenArena: (id: ArenaId) => void;
}) {
  return (
    <Pressable
      // Opens it on the real board, where it is bought (or put on, if owned).
      onPress={() => (item.kind === 'dice' ? onOpenDie(item.id) : onOpenArena(item.id as ArenaId))}
      accessibilityRole="button"
      accessibilityLabel={`${item.name}, ${RARITY_INFO[item.rarity].name}. ${bought ? 'Owned' : `${item.price} coins`}.`}
      style={[styles.card, { width }, bought && styles.cardOwned, !bought && !affordable && styles.cardLocked]}
    >
      {item.kind === 'dice' ? (
        <View style={styles.swatchGap}>
          <DiceSwatch skin={skinById(item.id)} size={58} />
        </View>
      ) : (
        <Image
          source={ARENA_ART[item.id as ArenaId]}
          style={[styles.arenaArt, { backgroundColor: ARENAS[item.id as ArenaId].skyColor }]}
          accessibilityIgnoresInvertColors
        />
      )}
      <Text style={styles.cardName} numberOfLines={2}>
        {item.name}
      </Text>
      <RarityTag rarity={item.rarity} />
      {bought ? (
        <Text style={styles.ownedTag}>OWNED</Text>
      ) : (
        <CoinLabel
          size={13}
          style={[styles.priceText, !affordable && styles.priceShort]}
          containerStyle={styles.priceRow}
        >
          {item.price.toLocaleString('en-US')}
        </CoinLabel>
      )}
    </Pressable>
  );
});

/* ── The limited time shelf ────────────────────────────────────── */

/**
 * Holiday dice, for coins, only while their holiday is on (David, 14 Dec
 * 2026: "Make some special event or holiday themed dice like new years
 * or valentines day"). The rules are in src/game/holidays.ts.
 *
 * NOTHING AT ALL most of the year: with no holiday open, or none of an
 * open holiday's dice out yet, this draws no title and no cards. The
 * cards are Today's Six's own, and a tap opens the dice on the real
 * board, where it is bought, exactly like one of the six.
 */
export const HolidayShelf = memo(function HolidayShelf({
  owned,
  coins,
  cardWidth,
  hidden,
  titleStyle,
  onOpenDie,
  onOpenArena,
}: {
  owned: readonly string[];
  coins: number;
  cardWidth: number;
  /** The Shop is mounted but not on screen: no clock. */
  hidden: boolean;
  /** The Shop's own section heading style. */
  titleStyle: StyleProp<TextStyle>;
  onOpenDie: (id: string) => void;
  onOpenArena: (id: ArenaId) => void;
}) {
  // Read off the clock at every draw, like the six: this only makes it
  // draw again now and then, so a phone left open over midnight in New
  // York sees the shelf arrive and go.
  const [, redraw] = useState(0);
  useEffect(() => {
    if (hidden) return;
    const id = setInterval(() => redraw((n) => n + 1), 15000);
    return () => clearInterval(id);
  }, [hidden]);

  const shelves = holidayShelves(Date.now());
  if (shelves.length === 0) return null;
  return (
    <View>
      <Text style={titleStyle}>LIMITED TIME</Text>
      {shelves.map((shelf) => (
        <View key={shelf.holiday.id}>
          <Text style={styles.sectionNote} maxFontSizeMultiplier={1.4}>
            {shelf.heading}. Back next year.
          </Text>
          <View style={styles.grid}>
            {shelf.items.map((item) => (
              <SixCard
                key={item.key}
                item={item}
                bought={owned.includes(item.key)}
                affordable={coins >= item.price}
                width={cardWidth}
                onOpenDie={onOpenDie}
                onOpenArena={onOpenArena}
              />
            ))}
          </View>
        </View>
      ))}
    </View>
  );
});

/* ── The three boxes ───────────────────────────────────────────── */

export const BoxShelf = memo(function BoxShelf({
  cardWidth,
  hidden = false,
  onOpen,
}: {
  cardWidth: number;
  /** The Shop is mounted but not on screen: the glows hold still. */
  hidden?: boolean;
  onOpen: (id: BoxId) => void;
}) {
  // One breath for all three glows: one animation, on the native driver.
  const pulse = useGlowPulse(!hidden);
  const art = Math.min(cardWidth - 16, 104);
  // The glow's picture is wider than the card and cut to the card's
  // shape, so the card is lit from behind the box and nothing spills
  // onto the page or the next card.
  const glow = cardWidth * BOX_SHELF_GLOW;
  // Up to three across: on a wide screen the cards keep the grid's width.
  return (
    <View style={styles.grid}>
      {BOXES.map((box) => (
        <Pressable
          key={box.id}
          onPress={() => onOpen(box.id)}
          accessibilityRole="button"
          accessibilityLabel={`${box.name}. ${box.price} coins. See what is inside.`}
          style={({ pressed }) => [styles.card, styles.boxCard, { width: cardWidth }, pressed && styles.pressed]}
        >
          <View style={styles.cardLight} pointerEvents="none">
            <PulsingGlow
              look={BOX_GLOW[box.id]}
              size={glow}
              pulse={pulse}
              style={[
                styles.glow,
                { left: cardWidth / 2 - glow / 2, top: BOX_CARD_TOP + art * BOX_BODY.y - glow / 2 },
              ]}
            />
          </View>
          <BoxArt box={box.id} size={art} />
          <Text style={styles.cardName} numberOfLines={1}>
            {box.name}
          </Text>
          <CoinLabel size={13} style={styles.priceText} containerStyle={styles.priceRow}>
            {box.price.toLocaleString('en-US')}
          </CoinLabel>
        </Pressable>
      ))}
    </View>
  );
});

/* ── Opening one ───────────────────────────────────────────────── */

/** The picture that stands for a prize. */
function pictureOf(prize: BoxPrize): ItemPicture {
  if (prize.kind === 'dice') return { kind: 'die', id: prize.id };
  if (prize.kind === 'arena') return { kind: 'arena', id: prize.id as ArenaId };
  return { kind: 'coins' };
}

/** The box card's padding above its picture, and the glow's width in card widths. */
const BOX_CARD_TOP = 4;
const BOX_SHELF_GLOW = 1.9;

/** The reel's card, and the gap between two. */
const CARD_W = 96;
const CARD_GAP = 8;
const STEP = CARD_W + CARD_GAP;
/** How long the strip slides. Fast, then slower and slower (shopShow.ts). */
const SLIDE_MS = BOX_SLIDE_MS;
/** The strip starts with this card under the pointer. */
const REEL_START = 2;
/** A clock that only runs forward, for the gap between Confirm and a tap. */
const tick = (): number =>
  typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now();

/** The side of the box's picture while it opens, and of the stage it stands on. */
const OPENING_ART = 190;
/** The curves of the opening: worked out once, they never change. */
const OPENING = boxOpeningCurves();

type Stage = 'sheet' | 'odds' | 'opening' | 'reel' | 'result';

/**
 * The box opening, between Confirm and the strip: it shakes, the lid
 * pops, light comes out. Every part reads ONE number, `opening`, which
 * the native driver runs from 0 to 1; nothing here holds state, so it is
 * drawn once.
 */
const BoxOpening = memo(function BoxOpening({ box, opening }: { box: BoxId; opening: Animated.Value }) {
  const glowSize = OPENING_ART * 1.9;
  const burstSize = OPENING_ART * BOX_BURST_SIZE;
  return (
    <Animated.View style={[styles.openingStage, { opacity: opening.interpolate(OPENING.stage) }]}>
      {/* The soft light behind the box, brighter as it gives way. */}
      <Animated.View
        style={[
          styles.glow,
          {
            left: OPENING_ART * BOX_BODY.x - glowSize / 2,
            top: OPENING_ART * BOX_BODY.y - glowSize / 2,
            opacity: opening.interpolate(OPENING.glow),
          },
        ]}
      >
        <GlowArt size={glowSize} color={BOX_GLOW[box].color} />
      </Animated.View>
      <Animated.View
        style={{
          transform: [
            { translateY: opening.interpolate({ ...OPENING.hop, outputRange: OPENING.hop.outputRange.map((v) => -v * KNOCK_HOP) }) },
            {
              rotate: opening.interpolate({
                inputRange: OPENING.lean.inputRange,
                outputRange: OPENING.lean.outputRange.map((v) => `${v * KNOCK_LEAN_DEG}deg`),
              }),
            },
            { scale: opening.interpolate(OPENING.scale) },
          ],
        }}
      >
        {/* The light out of the open box: behind the lid, in front of nothing else. */}
        <Animated.View
          style={[
            styles.glow,
            {
              left: OPENING_ART * BOX_MOUTH.x - burstSize / 2,
              top: OPENING_ART * BOX_MOUTH.y - burstSize / 2,
              opacity: opening.interpolate(OPENING.burst),
              transform: [{ scale: opening.interpolate(OPENING.burstScale) }],
            },
          ]}
        >
          <GlowArt size={burstSize} color="#fff1b8" rays />
        </Animated.View>
        {/* Both pictures are drawn from the start, so the pop never waits for one. */}
        <Animated.View style={{ opacity: opening.interpolate(OPENING.shut) }}>
          <BoxArt box={box} size={OPENING_ART} />
        </Animated.View>
        <Animated.View style={[styles.glow, { left: 0, top: 0, opacity: opening.interpolate(OPENING.open) }]}>
          <BoxArt box={box} size={OPENING_ART} open />
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
});

export function MysteryBoxFlow({
  boxId,
  coins,
  owned,
  onOpened,
  onUse,
  onClose,
  startAt,
}: {
  boxId: BoxId;
  coins: number;
  owned: readonly string[];
  /** A box has been paid for and its prize is in the save: look again. */
  onOpened: (result: Extract<OpenResult, { ok: true }>) => void;
  /** "Use this one" on a die or battlefield that was just won. */
  onUse: (prize: Extract<BoxPrize, { kind: 'dice' | 'arena' }>) => void;
  onClose: () => void;
  /**
   * For the picture tool only: start on a later step with a prize in
   * hand, and `progress` (0 to 1) holds the opening or the strip part
   * way along.
   */
  startAt?: { stage: Stage; prize?: BoxPrize; progress?: number };
}) {
  const box = boxById(boxId) as BoxDef;
  const { width: windowW, height: windowH } = useWindowDimensions();
  const [stage, setStage] = useState<Stage>(startAt?.stage ?? 'sheet');
  const [prize, setPrize] = useState<BoxPrize | null>(startAt?.prize ?? null);
  const [used, setUsed] = useState(false);
  /*
    The strip. Built once a prize exists (it is placed at REEL_STOP), and
    moved by ONE native-driven transform: no state changes while it
    slides, so the JavaScript thread is idle for the whole of it.
  */
  // The cupboard as it stood when the box was bought: the filler cards
  // are openings of the same box for that cupboard, so nothing slides
  // past that the box could not have held (reelStrip).
  const ownedAtOpen = useRef<readonly string[]>(owned);
  const strip = useMemo(
    () => (prize ? reelStrip(box, prize, { owned: ownedAtOpen.current }) : []),
    [box, prize],
  );
  const oddsList = useRef<ScrollView>(null);
  const slide = useRef(new Animated.Value(startAt?.stage === 'opening' ? 0 : (startAt?.progress ?? 0))).current;
  /** The box opening before the strip: 0 shut and still, 1 cleared away. */
  const opening = useRef(new Animated.Value(startAt?.stage === 'opening' ? (startAt.progress ?? 0) : 0)).current;
  /** The strip coming in as the opening clears. */
  const reelIn = useRef(new Animated.Value(startAt ? 1 : 0)).current;
  const landed = useRef(new Animated.Value(startAt?.stage === 'result' ? 1 : 0)).current;
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const done = useRef(false);
  const bought = useRef(false);
  const reeling = useRef(false);
  /** When Confirm was pressed, for the double tap that is not a skip (shopShow.ts). */
  const confirmedAt = useRef(0);
  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
      opening.stopAnimation();
      slide.stopAnimation();
    },
    [opening, slide],
  );
  // Asked once, when the sheet comes up, so Confirm does not have to
  // wait for the answer before it makes a sound.
  const reduceMotion = useRef(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduce) => {
        reduceMotion.current = reduce;
      });
  }, []);
  const sheetGlow = useGlowPulse(stage === 'sheet');

  const short = Math.max(0, box.price - coins);

  /** The strip has stopped (or was skipped): show what was won. */
  const finish = () => {
    if (done.current) return;
    done.current = true;
    opening.stopAnimation();
    slide.stopAnimation();
    slide.setValue(1);
    reelIn.setValue(1);
    playEquip();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    timers.current.push(
      setTimeout(() => {
        setStage('result');
        Animated.spring(landed, { toValue: 1, friction: 6, tension: 120, useNativeDriver: true }).start();
      }, BOX_LAND_MS),
    );
  };

  const confirm = () => {
    // One box a Confirm: a second tap in the same instant buys nothing.
    if (bought.current) return;
    ownedAtOpen.current = [...getWallet().owned];
    // Paid for, decided and saved, all before anything moves.
    const result = openBox(box);
    if (!result.ok) return;
    bought.current = true;
    confirmedAt.current = tick();
    setPrize(result.prize);
    onOpened(result);
    if (reduceMotion.current) {
      // Reduce Motion: no shaking box and no sliding strip, only the prize.
      playPurchase();
      setStage('reel');
      finish();
      return;
    }
    // The box opens first: its own sound, written to these same times.
    playBoxOpen();
    setStage('opening');
    Animated.timing(opening, {
      toValue: 1,
      duration: BOX_OPEN_MS,
      // The curves carry the easing; the clock under them runs straight.
      easing: Easing.linear,
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) startReel();
    });
  };

  /** The opening is over (or was skipped with a tap): the strip slides. */
  const startReel = () => {
    // The second tap of a double tap on Confirm lands on the skip layer:
    // it is not a skip (BOX_SKIP_GUARD_MS). The opening ending by itself
    // comes through here too, a second after Confirm and long past it.
    if (!skipTapCounts(tick() - confirmedAt.current)) return;
    if (reeling.current || done.current) return;
    reeling.current = true;
    opening.stopAnimation();
    setStage('reel');
    Animated.timing(reelIn, { toValue: 1, duration: BOX_REEL_IN_MS, useNativeDriver: true }).start();
    Animated.timing(slide, {
      toValue: 1,
      duration: SLIDE_MS,
      // Quick at first, then slower and slower until it stops.
      easing: Easing.out(Easing.poly(4)),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) finish();
    });
  };

  const close = () => {
    playClick();
    onClose();
  };

  if (stage === 'opening' && prize) {
    // The title and the words under it stand where the strip's do, so
    // nothing jumps when the strip takes the box's place.
    return (
      <Pressable
        style={[styles.backdrop, styles.reelBackdrop]}
        onPress={startReel}
        accessibilityRole="button"
        accessibilityLabel="Opening the box. Tap to skip."
      >
        {/* The name waits for the strip: the lid needs the room. */}
        <Text style={[styles.reelTitle, styles.unseen]} maxFontSizeMultiplier={1.3} accessibilityElementsHidden>
          {box.name}
        </Text>
        <View style={styles.openingWindow}>
          <BoxOpening box={box.id} opening={opening} />
        </View>
        <Text style={styles.skip} maxFontSizeMultiplier={1.3}>
          Tap to skip
        </Text>
      </Pressable>
    );
  }

  if (stage === 'sheet' || stage === 'odds') {
    return (
      <View style={styles.backdrop} accessibilityViewIsModal>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Close" />
        <Card style={styles.panel} radius={SHAPE.radiusLg}>
          {stage === 'sheet' ? (
            <>
              <View style={styles.sheetArt}>
                <PulsingGlow
                  look={BOX_GLOW[box.id]}
                  size={190}
                  pulse={sheetGlow}
                  style={[styles.glow, { left: 150 * BOX_BODY.x - 95, top: 150 * BOX_BODY.y - 95 }]}
                />
                <BoxArt box={box.id} size={150} />
              </View>
              <Text style={styles.sheetTitle} maxFontSizeMultiplier={1.3}>
                {box.name}
              </Text>
              <CoinLabel size={17} style={styles.sheetPrice} containerStyle={styles.sheetPriceRow}>
                {box.price.toLocaleString('en-US')}
              </CoinLabel>
              <Text style={styles.sheetBody} maxFontSizeMultiplier={1.3}>
                One surprise inside: dice, a battlefield or coins. {box.blurb}
              </Text>
              <Pressable
                style={({ pressed }) => [styles.inside, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityLabel={`What's inside the ${box.name}, with the chance of each prize`}
                onPress={() => {
                  playClick();
                  setStage('odds');
                  timers.current.push(setTimeout(() => oddsList.current?.flashScrollIndicators?.(), 350));
                }}
              >
                <Text style={styles.insideText} maxFontSizeMultiplier={1.3}>
                  What's inside
                </Text>
              </Pressable>
              {short === 0 ? (
                <Pressable
                  style={({ pressed }) => [styles.confirm, pressed && styles.pressed]}
                  accessibilityRole="button"
                  accessibilityLabel={`Confirm. Open the ${box.name} for ${box.price} coins.`}
                  onPress={confirm}
                >
                  <Text style={styles.confirmText} maxFontSizeMultiplier={1.3}>
                    Confirm
                  </Text>
                </Pressable>
              ) : (
                <>
                  {/* The same gentle words a die that costs too much has. */}
                  <View style={styles.shortBox} accessibilityRole="text">
                    <CoinLabel size={15} style={styles.shortText}>
                      {`${short.toLocaleString('en-US')} more ${short === 1 ? 'coin' : 'coins'} to go`}
                    </CoinLabel>
                  </View>
                  <Text style={styles.shortNote} maxFontSizeMultiplier={1.3}>
                    Every battle pays coins, win or lose.
                  </Text>
                </>
              )}
              <Pressable style={styles.notNow} accessibilityRole="button" onPress={close}>
                <Text style={styles.notNowText} maxFontSizeMultiplier={1.3}>
                  Not now
                </Text>
              </Pressable>
            </>
          ) : (
            <>
              <Text style={styles.oddsTitle} maxFontSizeMultiplier={1.3}>
                What's inside
              </Text>
              <Text style={styles.oddsNote} maxFontSizeMultiplier={1.3}>
                {box.name}. Every box holds one of these.
              </Text>
              <ScrollView
                ref={oddsList}
                // Tall enough for all ten chances on an iPhone SE and on a
                // 4-inch phone; only the small print under them scrolls.
                style={{ maxHeight: Math.max(200, windowH - 200) }}
                contentContainerStyle={styles.oddsList}
                // With big text the list is longer than its window, and
                // every chance has to be findable: the bar is shown, and
                // flashed when the list opens (iOS hides it otherwise).
                showsVerticalScrollIndicator
                persistentScrollbar
              >
                <OddsList rows={boxOdds(box, { owned })} />
                <Text style={styles.oddsFoot} maxFontSizeMultiplier={1.3}>
                  You never get dice or a battlefield you already own. Within a rarity, each one you do not own yet
                  is equally likely. The chances add up to 100%. The Index in your Inventory shows them all.
                </Text>
              </ScrollView>
              <Pressable
                style={({ pressed }) => [styles.inside, styles.oddsBack, pressed && styles.pressed]}
                accessibilityRole="button"
                onPress={() => {
                  playClick();
                  setStage('sheet');
                }}
              >
                <Text style={styles.insideText} maxFontSizeMultiplier={1.3}>
                  Back
                </Text>
              </Pressable>
            </>
          )}
        </Card>
      </View>
    );
  }

  if (stage === 'reel' && prize) {
    // Where the strip sits when card `i` is under the pointer.
    const at = (i: number) => windowW / 2 - (i * STEP + CARD_W / 2);
    return (
      <Pressable
        style={[styles.backdrop, styles.reelBackdrop]}
        onPress={finish}
        accessibilityRole="button"
        accessibilityLabel="Opening the box. Tap to skip."
      >
        <Animated.View style={{ opacity: reelIn }}>
          <Text style={styles.reelTitle} maxFontSizeMultiplier={1.3}>
            {box.name}
          </Text>
        </Animated.View>
        <Animated.View style={[styles.reelWindow, { opacity: reelIn }]}>
          <Animated.View
            style={[
              styles.reelStrip,
              {
                transform: [
                  {
                    translateX: slide.interpolate({
                      inputRange: [0, 1],
                      outputRange: [at(REEL_START), at(REEL_STOP)],
                    }),
                  },
                ],
              },
            ]}
          >
            {strip.map((card, i) => (
              <ReelCard key={i} prize={card} />
            ))}
          </Animated.View>
          {/* The pointer: a mark above and below the middle card's place. */}
          <View pointerEvents="none" style={[styles.pointer, styles.pointerTop]} />
          <View pointerEvents="none" style={[styles.pointer, styles.pointerBottom]} />
        </Animated.View>
        <Text style={styles.skip} maxFontSizeMultiplier={1.3}>
          Tap to skip
        </Text>
      </Pressable>
    );
  }

  if (!prize) return null;
  const isItem = prize.kind === 'dice' || prize.kind === 'arena';
  return (
    <View style={styles.backdrop} accessibilityViewIsModal>
      <Animated.View
        style={[
          styles.resultWrap,
          { opacity: landed, transform: [{ scale: landed.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }] },
        ]}
      >
        <Card style={styles.panel} radius={SHAPE.radiusLg}>
          <Text style={styles.kicker} maxFontSizeMultiplier={1.3}>
            YOU GOT
          </Text>
          <View
            style={[
              styles.burst,
              isItem && { borderColor: RARITY_INFO[(prize as { rarity: CoinItem['rarity'] }).rarity].color },
            ]}
          >
            <ItemIcon picture={pictureOf(prize)} size={68} />
          </View>
          <Text style={styles.resultName} maxFontSizeMultiplier={1.3}>
            {prizeName(prize)}
          </Text>
          {isItem && <RarityTag rarity={(prize as { rarity: CoinItem['rarity'] }).rarity} />}
          <Text style={styles.resultNote} maxFontSizeMultiplier={1.3}>
            {used ? 'You are using it now.' : prizeNote(prize)}
          </Text>
          {isItem && !used && (
            <Pressable
              style={({ pressed }) => [styles.use, pressed && styles.pressed]}
              accessibilityRole="button"
              onPress={() => {
                playEquip();
                onUse(prize as Extract<BoxPrize, { kind: 'dice' | 'arena' }>);
                setUsed(true);
              }}
            >
              <Text style={styles.useText} maxFontSizeMultiplier={1.3}>
                Use this one
              </Text>
            </Pressable>
          )}
          <Pressable
            style={({ pressed }) => [styles.nice, pressed && styles.pressed]}
            accessibilityRole="button"
            onPress={close}
          >
            <Text style={styles.niceText} maxFontSizeMultiplier={1.3}>
              Nice!
            </Text>
          </Pressable>
        </Card>
      </Animated.View>
    </View>
  );
}

/**
 * "What's inside": every kind of prize and its chance, in two groups.
 *
 * A die or battlefield of each rarity is a full line, because it has
 * something to say under it (how many are left, or what it pays once
 * they are all owned). Coins are short, so they sit two to a line under
 * their own heading. That is what lets every chance be seen at once on
 * an iPhone SE: as full lines, the last ones were below the edge of the
 * list with nothing to say they were there.
 *
 * There was a third group, TROPHIES, until David took trophies out of
 * the boxes (14 Dec 2026).
 */
function OddsList({ rows }: { rows: OddsRow[] }) {
  const items = rows.filter((row) => row.kind === 'item');
  const coins = rows.filter((row) => row.kind === 'coins');
  return (
    <>
      <Text style={styles.oddsHead} maxFontSizeMultiplier={1.3}>
        DICE OR A BATTLEFIELD
      </Text>
      {items.map((row) =>
        row.kind !== 'item' ? null : (
          <View
            key={row.rarity}
            style={styles.oddsRow}
            accessible
            accessibilityLabel={`${RARITY_INFO[row.rarity].name} dice or battlefield: ${percentLabel(row.percent)}. ${oddsSub(row)}.`}
          >
            <View style={styles.oddsWhat}>
              <View style={styles.oddsTagRow}>
                <RarityTag rarity={row.rarity} />
              </View>
              <Text style={styles.oddsSub} maxFontSizeMultiplier={1.3}>
                {oddsSub(row)}
              </Text>
            </View>
            <Text style={styles.oddsChance} maxFontSizeMultiplier={1.3}>
              {percentLabel(row.percent)}
            </Text>
          </View>
        ),
      )}
      <Text style={styles.oddsHead} maxFontSizeMultiplier={1.3}>
        COINS
      </Text>
      <View style={styles.oddsPairs}>
        {coins.map((row) =>
          row.kind !== 'coins' ? null : (
            <View
              key={row.amount}
              style={styles.oddsChip}
              accessible
              accessibilityLabel={`${row.amount} coins: ${percentLabel(row.percent)}.`}
            >
              <GoldCoin size={16} />
              <Text style={styles.oddsAmount} maxFontSizeMultiplier={1.3}>
                {row.amount.toLocaleString('en-US')}
              </Text>
              <Text style={styles.oddsChipChance} maxFontSizeMultiplier={1.3}>
                {percentLabel(row.percent)}
              </Text>
            </View>
          ),
        )}
      </View>
    </>
  );
}

/** The line under a rarity: how many are left, or what it pays instead. */
function oddsSub(row: Extract<OddsRow, { kind: 'item' }>): string {
  return row.instead === null
    ? `${row.left} of ${row.total} left to find`
    : `You own all ${row.total}: pays ${row.instead.toLocaleString('en-US')} coins`;
}

/** One card of the sliding strip. Never changes once drawn. */
const ReelCard = memo(function ReelCard({ prize }: { prize: BoxPrize }) {
  const isItem = prize.kind === 'dice' || prize.kind === 'arena';
  return (
    <View
      style={[
        styles.reelCard,
        isItem && { borderColor: RARITY_INFO[(prize as { rarity: CoinItem['rarity'] }).rarity].color },
      ]}
    >
      <ItemIcon picture={pictureOf(prize)} size={52} />
      {/*
        Two lines, in a space that is two lines tall on every card. On
        one line "Chicken & Waffles", "Checkered Flag" and "Construction
        Site" ended in an ellipsis: the card is 80 points wide inside and
        the longest names are nearly twenty letters. Every long name is
        two words or more, so it breaks between them; the shrinking is
        for one long word, and stops well short of unreadable. The space
        is the same height whether one line is used or two, so the
        pictures and the rarity tags stay in a row as the strip slides.
      */}
      <View style={styles.reelNameSpace}>
        <Text
          style={styles.reelName}
          numberOfLines={2}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
          allowFontScaling={false}
        >
          {prize.kind === 'dice' || prize.kind === 'arena'
            ? prize.name
            : `${prize.amount.toLocaleString('en-US')} coins`}
        </Text>
      </View>
      {isItem ? (
        <RarityTag rarity={(prize as { rarity: CoinItem['rarity'] }).rarity} />
      ) : (
        <View style={styles.reelTagSpace} />
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  sectionNote: { ...GROUND_NOTE, marginBottom: 8, marginLeft: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  card: {
    // width comes from useGridCardWidth() at the call site — see grid.ts.
    borderRadius: SHAPE.radius,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
    backgroundColor: THEME.surface,
    borderBottomWidth: SHAPE.lip,
    borderColor: THEME.edge,
  },
  boxCard: { paddingTop: BOX_CARD_TOP },
  // The card's own shape, to cut the glow to.
  cardLight: { ...StyleSheet.absoluteFillObject, borderRadius: SHAPE.radius, overflow: 'hidden' },
  cardOwned: { borderColor: THEME.good },
  // Sunk, not dimmed: see StoreScreen's old shelf for why.
  cardLocked: { backgroundColor: THEME.sunk, borderColor: 'rgba(29,26,46,0.35)' },
  swatchGap: { marginBottom: 8 },
  arenaArt: {
    width: 58,
    height: 58,
    borderRadius: 14,
    overflow: 'hidden',
    marginBottom: 8,
    borderWidth: 1,
    borderColor: 'rgba(29,26,46,0.25)',
  },
  cardName: { color: THEME.ink, fontSize: 12, fontWeight: '800', textAlign: 'center' },
  priceText: { color: THEME.ink, fontSize: 12, fontWeight: '900' },
  priceRow: { marginTop: 4 },
  priceShort: { color: THEME.inkFaint },
  ownedTag: { color: THEME.good, fontSize: 10, fontWeight: '900', letterSpacing: 0.6, marginTop: 5 },
  pressed: { opacity: 0.88, transform: [{ translateY: 2 }] },

  backdrop: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    // The chest's own sky: the ground, nearly solid.
    backgroundColor: 'rgba(11,27,82,0.94)',
    paddingHorizontal: 22,
    // Above the tab bar (35) and the reward popup (40), like the chest.
    zIndex: 45,
  },
  panel: { width: '100%', maxWidth: 360, padding: 20, alignItems: 'center' },
  sheetArt: { marginTop: -8, marginBottom: -6 },
  sheetTitle: { ...TYPE.heading, fontSize: 24, color: THEME.ink, textAlign: 'center' },
  sheetPriceRow: { marginTop: 4 },
  sheetPrice: { color: THEME.ink, fontSize: 18, fontWeight: '900' },
  sheetBody: {
    color: THEME.inkSoft,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 10,
  },
  inside: {
    alignSelf: 'stretch',
    minHeight: MIN_TAP,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 14,
    borderRadius: SHAPE.radiusLg,
    backgroundColor: THEME.tile,
    borderBottomWidth: SHAPE.lip,
    borderColor: THEME.edge,
  },
  insideText: { color: THEME.ink, fontSize: 15.5, fontWeight: '900' },
  confirm: {
    alignSelf: 'stretch',
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
    borderRadius: SHAPE.radiusLg,
    backgroundColor: THEME.accent,
    borderBottomWidth: 6,
    borderColor: THEME.accentLip,
  },
  confirmText: { color: THEME.onAccent, fontSize: 19, fontWeight: '900', letterSpacing: 0.5 },
  shortBox: {
    alignSelf: 'stretch',
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
    borderRadius: SHAPE.radiusLg,
    backgroundColor: THEME.sunk,
  },
  shortText: { color: THEME.inkSoft, fontSize: 15.5, fontWeight: '900' },
  shortNote: { color: THEME.inkSoft, fontSize: 12.5, fontWeight: '700', textAlign: 'center', marginTop: 8 },
  notNow: { minHeight: MIN_TAP, justifyContent: 'center', paddingHorizontal: 18, marginTop: 4 },
  notNowText: { color: THEME.inkSoft, fontSize: 14.5, fontWeight: '800', textDecorationLine: 'underline' },

  oddsTitle: { ...TYPE.heading, color: THEME.ink, textAlign: 'center' },
  oddsNote: {
    color: THEME.inkSoft,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 4,
  },
  oddsList: { alignSelf: 'stretch', paddingBottom: 2 },
  // The heading of a group: what the lines under it are.
  oddsHead: {
    color: THEME.inkSoft,
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.6,
    marginTop: 6,
    marginBottom: 3,
    marginLeft: 4,
  },
  oddsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'stretch',
    paddingTop: 2,
    paddingBottom: 5,
    paddingHorizontal: 10,
    marginBottom: 4,
    borderRadius: SHAPE.radiusSm,
    backgroundColor: THEME.tile,
  },
  oddsWhat: { flex: 1 },
  // The tag brings its own 4 of space above it (RarityTag), which is
  // why the line's own padding is smaller at the top.
  oddsTagRow: { flexDirection: 'row', alignItems: 'center' },
  oddsSub: { color: THEME.inkSoft, fontSize: 11.5, lineHeight: 15, fontWeight: '700', marginTop: 3 },
  oddsChance: {
    color: THEME.ink,
    fontSize: 16,
    fontWeight: '900',
    minWidth: 50,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  oddsPairs: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 4 },
  oddsChip: {
    flexDirection: 'row',
    alignItems: 'center',
    // Two to a line, whatever the width.
    width: '49%',
    minHeight: 32,
    paddingVertical: 4,
    paddingHorizontal: 6,
    gap: 4,
    borderRadius: SHAPE.radiusSm,
    backgroundColor: THEME.tile,
  },
  // Never cut short: "2,500" with its end missing is a wrong number. On
  // a 320-wide phone the two fit a chip with a few points to spare.
  oddsAmount: { color: THEME.ink, fontSize: 13, fontWeight: '800', flexShrink: 0 },
  oddsChipChance: {
    color: THEME.ink,
    fontSize: 13.5,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
    marginLeft: 'auto',
  },
  oddsFoot: {
    color: THEME.inkSoft,
    fontSize: 11.5,
    lineHeight: 16,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: 8,
  },
  oddsBack: { marginTop: 10 },

  /** A glow sits behind what it lights and takes no room of its own. */
  glow: { position: 'absolute' },
  reelBackdrop: { paddingHorizontal: 0 },
  // The strip's window, for the box: the same height, so the title and
  // "Tap to skip" do not move when one gives way to the other.
  openingWindow: { alignSelf: 'stretch', height: 150, alignItems: 'center', justifyContent: 'center' },
  // Lifted a little: the name above is not drawn, the words below are.
  openingStage: { width: OPENING_ART, height: OPENING_ART, marginTop: -30 },
  unseen: { opacity: 0 },
  reelTitle: { color: THEME.onGround, fontSize: 26, fontWeight: '900', marginBottom: 22 },
  reelWindow: { alignSelf: 'stretch', height: 150, justifyContent: 'center', overflow: 'hidden' },
  reelStrip: { flexDirection: 'row', gap: CARD_GAP, position: 'absolute', left: 0 },
  reelCard: {
    width: CARD_W,
    height: 118,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: SHAPE.radius,
    backgroundColor: THEME.surface,
    borderWidth: 4,
    borderColor: THEME.edge,
    paddingHorizontal: 4,
  },
  // Two lines of the name: 2 x 13. With the picture (52), the tag (17)
  // and the gaps this is 100 of the 110 points inside the card's border.
  reelNameSpace: { height: 26, marginTop: 3, alignSelf: 'stretch', justifyContent: 'center' },
  reelName: { color: THEME.ink, fontSize: 11, lineHeight: 13, fontWeight: '800', textAlign: 'center' },
  reelTagSpace: { height: 17, marginTop: 4 },
  pointer: {
    position: 'absolute',
    alignSelf: 'center',
    width: 0,
    height: 0,
    borderLeftWidth: 11,
    borderRightWidth: 11,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  pointerTop: { top: 0, borderTopWidth: 15, borderTopColor: THEME.onGround },
  pointerBottom: { bottom: 0, borderBottomWidth: 15, borderBottomColor: THEME.onGround },
  skip: { color: THEME.onGroundSoft, fontSize: 14, fontWeight: '800', marginTop: 22 },

  resultWrap: { alignSelf: 'stretch', alignItems: 'center' },
  kicker: { color: THEME.inkSoft, fontSize: 13, fontWeight: '900', letterSpacing: 0.5, marginBottom: 12 },
  burst: {
    width: 104,
    height: 104,
    borderRadius: 52,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: THEME.goldWash,
    borderWidth: 4,
    borderColor: THEME.edge,
  },
  resultName: { color: THEME.ink, fontSize: 24, fontWeight: '900', marginTop: 14, textAlign: 'center' },
  resultNote: {
    color: THEME.inkSoft,
    fontSize: 14.5,
    fontWeight: '600',
    lineHeight: 21,
    marginTop: 10,
    textAlign: 'center',
  },
  use: {
    alignSelf: 'stretch',
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 18,
    borderRadius: SHAPE.radiusLg,
    backgroundColor: THEME.tile,
    borderBottomWidth: SHAPE.lip,
    borderColor: THEME.edge,
  },
  useText: { color: THEME.ink, fontSize: 16, fontWeight: '900' },
  nice: {
    alignSelf: 'stretch',
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
    borderRadius: SHAPE.radiusLg,
    backgroundColor: THEME.gold,
    borderBottomWidth: SHAPE.lip,
    borderColor: THEME.goldLip,
  },
  niceText: { color: THEME.onGold, fontSize: 16, fontWeight: '900', letterSpacing: 0.6 },
});
