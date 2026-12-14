import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../ui/Text';
import { useGridCardWidth } from './grid';
import { playClick } from '../audio/sounds';
import { MENU_PAGE_EDGES, useMenuPageArea } from './BottomNav';
import { recallScroll, rememberScroll } from './menuScroll';
import { GROUND_NOTE, GROUND_SECTION, MIN_TAP, PAGE_TITLE, SHAPE, THEME, TYPE } from '../ui/theme';
import { PreviewTarget } from '../game/itemPreview';
import { DiceSwatch } from './DiceSwatch';
import { ARENAS, ArenaId } from '../arena/arenas';
import type { DiceSkin } from '../game/diceSkins';
import { ARENA_ART } from '../arena/arenaArt';
import {
  IndexEntry,
  inventoryArenas,
  inventoryDice,
  itemIndex,
  onlyStarters,
  STARTING_ARENAS,
  STARTING_DICE,
} from '../game/inventoryRules';
import { arenaRarity, dieRarity, Rarity } from '../game/rarity';
import { skinById } from '../game/diceSkins';
import { RarityTag } from './RarityTag';

/**
 * Which half of the page is showing: the cupboard ("Mine") or the Index.
 * Kept outside the component, like the scroll offsets (menuScroll.ts),
 * so it is remembered for as long as the game is open: opening a
 * preview unmounts this page, and coming back should not flip it.
 */
export type InventoryView = 'mine' | 'index';
let lastView: InventoryView = 'mine';
export function resetInventoryViewForTests(view: InventoryView = 'mine'): void {
  lastView = view;
}

/**
 * The Inventory: the player's cupboard. Everything cosmetic they OWN, in
 * one place, and nothing else. Battlefields and dice are chosen here
 * rather than on the start screen, so the pre-battle screen stays about
 * the battle.
 *
 * ONLY WHAT IS OWNED, since 1 Nov 2026. David: "Take the future season
 * stuff and anything not owned by a player out of their inventory so
 * they can only view it in the store or gold pass, wherever they're
 * from." It used to list every die and battlefield in the game with a
 * locked card and a tag for where it came from — including Sun & Moon,
 * whose season is not until June 2027. Now an unowned thing is seen on
 * the shelf it comes from (the Store, the Gold Pass and cup cards in
 * Cups, the ladder in Records), a future season's nowhere at all. Which
 * items qualify is decided in game/inventoryRules.ts, where the tests can
 * read it.
 *
 * AND THE INDEX, since 14 Dec 2026. David: "In the inventory tab there
 * should be a sub-tab you can click at the top called Index and it shows
 * you every item in the game, and the ones you don't own are grayed
 * out." Two sub-tabs under the title: Mine is the cupboard above,
 * unchanged, and Index is everything (itemIndex in inventoryRules.ts,
 * which still leaves out a season that has not started). A grayed card
 * is the same card with its picture dimmed by opacity and a line saying
 * where the thing comes from: nothing is redrawn or filtered per item,
 * and the Index's cards are only built once somebody opens it.
 *
 * Every card on both carries its rarity as a small tag (rarity.ts).
 */
interface InventoryScreenProps {
  /**
   * Kept mounted but out of sight.
   *
   * This screen used to build ~70 cards, and rebuilding them cost about a
   * second every time the tab was opened (David, 10 Sep 2026). Hiding
   * rather than unmounting pays that once. `display: 'none'` takes it
   * out of layout as well as out of sight, so a hidden screen costs
   * nothing to lay out.
   */
  hidden?: boolean;

  trophies: number;
  arenaId: ArenaId;
  skinId: string;
  /**
   * Opens the item on the real battlefield. Equipping happens there now,
   * not here — a 58pt thumbnail is not enough to choose from, and it was
   * never enough to tell Frost from Starry.
   */
  onPreview: (target: PreviewTarget) => void;
}

export function InventoryScreen({
  trophies,
  arenaId,
  skinId,
  onPreview,
  hidden = false,
}: InventoryScreenProps) {
  const scrollRef = useRef<ScrollView>(null);
  const [view, setView] = useState<InventoryView>(lastView);
  // Each sub-tab keeps its own place on the page.
  const mine = view === 'mine';
  // Live: a fold changes how many cards fit across.
  const cardWidth = useGridCardWidth();
  // Restore before the first paint the player sees, and on a change of
  // sub-tab: back to where that one was left.
  useEffect(() => {
    const y = mine ? recallScroll('inventory') : recallScroll('inventory-index');
    scrollRef.current?.scrollTo({ y, animated: false });
  }, [mine]);
  const choose = (next: InventoryView) => {
    if (next === view) return;
    playClick();
    lastView = next;
    setView(next);
  };

  // Asked on every draw, not remembered: the cupboard changes the moment
  // something is bought, won or earned, and the screen above re-renders
  // this one each time it does. The clock is read here so a phone left
  // open across the first of the month moves on with it.
  const now = Date.now();
  const dice = inventoryDice(trophies, now);
  const arenas = inventoryArenas(trophies, now);
  // Only worked out while the Index is the one showing, and not built at
  // all until the first time it is.
  const index = view === 'index' && !hidden ? itemIndex(trophies, now) : null;
  const shownIndex = useRef(index);
  if (index) shownIndex.current = index;
  /*
    ONCE OPENED, THE INDEX STAYS BUILT, out of sight and out of layout
    while Mine is showing (styles.hidden on its wrapper below). It used
    to be taken down on a tap of Mine, and `built` was by then past the
    end of the list, so the next tap on Index put all hundred cards up
    in one frame: the very thing the staged build below is there to
    prevent. Kept up, coming back to it builds nothing, the cards are
    memoised (sameEntry) so a hidden one costs a comparison, and the
    page is as long as it was, so its place on the page is put back.
  */
  const everything = shownIndex.current;
  const indexShowing = view === 'index';
  /*
    THE INDEX IS BUILT A FEW CARDS AT A TIME. It is about a hundred
    cards, and building seventy in one go is what made the old Shop take
    "about a second" to open (David, 10 Sep 2026; see StoreScreen). So a
    tap on Index draws the first screenful at once and the rest follow,
    a row or two a frame, below where anybody is looking yet. The cards
    already up are not drawn again as the list grows (sameEntry below).

    Coming BACK to an Index that was scrolled (a preview closes and this
    page is mounted again) builds it whole, because the page has to be
    as long as it was for the scroll to be put back where it was left.
  */
  const [built, setBuilt] = useState(() =>
    recallScroll('inventory-index') > 0 ? Number.MAX_SAFE_INTEGER : INDEX_FIRST,
  );
  const indexSize = everything ? everything.total : 0;
  useEffect(() => {
    // Only while it is the one being looked at: a build half done when
    // Mine is tapped waits there and carries on from where it stopped.
    if (hidden || !indexShowing || built >= indexSize) return;
    const id = requestAnimationFrame(() => setBuilt((n) => n + INDEX_STEP));
    return () => cancelAnimationFrame(id);
  }, [hidden, indexShowing, built, indexSize]);
  const builtDice = everything ? everything.dice.slice(0, built) : [];
  const builtArenas = everything ? everything.arenas.slice(0, Math.max(0, built - everything.dice.length)) : [];
  /*
    One opener for every card, the same function on every draw, so a card
    whose die, tag and width have not changed is not drawn again.

    David, 3 Nov 2026: "The game runs very slow when you open it,
    especially if I have everything unlocked." This page stays mounted,
    hidden, once built, and the game screen above it redraws on every
    change of its state — a coin, a timer, a roll in a battle. With
    everything unlocked that redrew some eighty cards each time, about 8ms
    on a desktop (several times that on a phone) for a page nobody could
    see. Memoised cards cost a comparison each instead.
  */
  const previewRef = useRef(onPreview);
  previewRef.current = onPreview;
  const open = useCallback((target: PreviewTarget) => {
    playClick();
    previewRef.current(target);
  }, []);

  return (
    <View style={[styles.overlay, useMenuPageArea(), hidden && styles.hidden]}>
      <View style={styles.header}>
        {/* No trophy count here: the shared HUD already draws one over
            this page, and two of the same number on one screen reads as
            two different things. Same reason StoreScreen dropped its. */}
        <Text style={styles.title}>Inventory</Text>
      </View>

      {/* Mine, or the Index of everything. */}
      <View style={styles.tabs} accessibilityRole="tablist">
        {(['mine', 'index'] as const).map((id) => (
          <Pressable
            key={id}
            onPress={() => choose(id)}
            accessibilityRole="tab"
            accessibilityState={{ selected: view === id }}
            style={[styles.tab, view === id && styles.tabOn]}
          >
            <Text style={[styles.tabText, view === id && styles.tabTextOn]} maxFontSizeMultiplier={1.3}>
              {id === 'mine' ? 'Mine' : 'Index'}
            </Text>
          </Pressable>
        ))}
      </View>

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        /*
          Opening a preview unmounts this page, so the offset is kept
          outside the component (menuScroll.ts) and put back on the way
          in. `animated: false` because this is not a movement the
          player made — it is where they already were.
        */
        onScroll={(e) =>
          mine
            ? rememberScroll('inventory', e.nativeEvent.contentOffset.y)
            : rememberScroll('inventory-index', e.nativeEvent.contentOffset.y)
        }
        scrollEventThrottle={64}
      >
        {everything && (
          <View style={!indexShowing && styles.hidden}>
            <Text style={styles.count}>
              You have {everything.have} of {everything.total}
            </Text>
            <Text style={styles.sectionTitle}>DICE</Text>
            <View style={styles.grid}>
              {builtDice.map((entry) => (
                <IndexCard key={entry.id} entry={entry} width={cardWidth} onOpen={open} />
              ))}
            </View>
            {built >= everything.dice.length && (
              <>
                <Text style={styles.sectionTitle}>BATTLEFIELDS</Text>
                <View style={styles.grid}>
                  {builtArenas.map((entry) => (
                    <IndexCard key={entry.id} entry={entry} width={cardWidth} onOpen={open} />
                  ))}
                </View>
              </>
            )}
          </View>
        )}
        {view === 'mine' && (
          <>
        <Text style={styles.sectionTitle}>DICE</Text>
        <View style={styles.grid}>
          {dice.map((skin) => (
            <DieCard
              key={skin.id}
              skin={skin}
              equipped={skinId === skin.id}
              width={cardWidth}
              onOpen={open}
            />
          ))}
        </View>
        {onlyStarters(dice.map((s) => s.id), STARTING_DICE) && (
          // Where more come from, in the words of the tabs a child can see
          // along the bottom — not a list of what they are missing.
          <Text style={styles.moreNote}>
            Get more dice from the trophy ladder in Records, the Shop,
            and the season pass in Cups.
          </Text>
        )}

        <Text style={styles.sectionTitle}>BATTLEFIELDS</Text>
        <View style={styles.grid}>
          {arenas.map((id) => (
            <ArenaCard key={id} id={id} equipped={arenaId === id} width={cardWidth} onOpen={open} />
          ))}
        </View>
        {onlyStarters(arenas, STARTING_ARENAS) && (
          <Text style={styles.moreNote}>
            Get more battlefields from the trophy ladder in Records, the
            Shop, and the season pass in Cups.
          </Text>
        )}
          </>
        )}
      </ScrollView>

      {/*
        No Done button. It used to sit here and it never worked: the tab
        bar is drawn on top of this screen with an opaque background and a
        higher zIndex, so the button was both invisible and untappable —
        a tap in that spot hit whichever tab was over it. The bar IS the
        way out of these pages, the way it already is on Settings and
        Cups.
      */}
    </View>
  );
}

/** One die in the cupboard. Redrawn only when what it shows changes. */
const DieCard = memo(function DieCard({
  skin,
  equipped,
  width,
  onOpen,
}: {
  skin: DiceSkin;
  equipped: boolean;
  width: number;
  onOpen: (target: PreviewTarget) => void;
}) {
  return (
    <Pressable
      onPress={() => onOpen({ kind: 'die', id: skin.id, from: 'inventory' })}
      style={[styles.card, { width }, equipped && styles.cardEquipped]}
    >
      {/* The real shell, same painter as the dice in play. */}
      <DiceSwatch skin={skin} size={58} />
      <Text style={styles.cardName}>{skin.name}</Text>
      <RarityTag rarity={dieRarity(skin.id)} />
      {equipped && <Text style={styles.equippedTag}>EQUIPPED</Text>}
    </Pressable>
  );
});

/** One battlefield in the cupboard, the same way. */
const ArenaCard = memo(function ArenaCard({
  id,
  equipped,
  width,
  onOpen,
}: {
  id: ArenaId;
  equipped: boolean;
  width: number;
  onOpen: (target: PreviewTarget) => void;
}) {
  const arena = ARENAS[id];
  return (
    <Pressable
      onPress={() => onOpen({ kind: 'arena', id, from: 'inventory' })}
      style={[styles.card, { width }, equipped && styles.cardEquipped]}
    >
      <Image
        source={ARENA_ART[id]}
        // The sky sits underneath as the colour the picture
        // opens on, so a card is never a white hole for the
        // frame it takes the image to decode.
        style={[styles.swatch, { backgroundColor: arena.skyColor }]}
        accessibilityIgnoresInvertColors
      />
      <Text style={styles.cardName}>{arena.name}</Text>
      <RarityTag rarity={arenaRarity(id)} />
      {equipped && <Text style={styles.equippedTag}>EQUIPPED</Text>}
    </Pressable>
  );
});

/**
 * One card of the Index. An owned one looks like the cupboard's. One not
 * owned is GRAYED: the card sinks to the table's gray and its picture is
 * dimmed by opacity alone (no filter, nothing painted per card), with a
 * line saying where it comes from. Both open the same preview.
 */
/** How many Index cards are drawn at once, and how many more each frame. */
const INDEX_FIRST = 12;
const INDEX_STEP = 15;

/**
 * Whether an Index card would look the same: the list is worked out
 * afresh on every draw, so its entries are new objects each time, and a
 * card compared by the object alone would be drawn again every time.
 */
function sameEntry(
  a: { entry: IndexEntry; width: number; onOpen: unknown },
  b: { entry: IndexEntry; width: number; onOpen: unknown },
): boolean {
  return (
    a.width === b.width &&
    a.onOpen === b.onOpen &&
    a.entry.kind === b.entry.kind &&
    a.entry.id === b.entry.id &&
    a.entry.owned === b.entry.owned &&
    a.entry.how === b.entry.how &&
    a.entry.rarity === b.entry.rarity
  );
}

const IndexCard = memo(function IndexCard({
  entry,
  width,
  onOpen,
}: {
  entry: IndexEntry;
  width: number;
  onOpen: (target: PreviewTarget) => void;
}) {
  const rarity: Rarity = entry.rarity;
  return (
    <Pressable
      onPress={() =>
        onOpen(
          entry.kind === 'dice'
            ? { kind: 'die', id: entry.id, from: 'inventory' }
            : { kind: 'arena', id: entry.id as ArenaId, from: 'inventory' },
        )
      }
      accessibilityRole="button"
      accessibilityLabel={
        entry.owned ? `${entry.name}. You have it.` : `${entry.name}. Not yours yet. ${entry.how}.`
      }
      style={[styles.card, { width }, !entry.owned && styles.cardMissing]}
    >
      <View style={!entry.owned && styles.pictureMissing}>
        {entry.kind === 'dice' ? (
          <DiceSwatch skin={skinById(entry.id)} size={58} />
        ) : (
          <Image
            source={ARENA_ART[entry.id as ArenaId]}
            style={[styles.swatch, styles.swatchFlush, { backgroundColor: ARENAS[entry.id as ArenaId].skyColor }]}
            accessibilityIgnoresInvertColors
          />
        )}
      </View>
      <Text style={[styles.cardName, styles.indexName, !entry.owned && styles.nameMissing]}>{entry.name}</Text>
      <RarityTag rarity={rarity} dim={!entry.owned} />
      {!entry.owned && <Text style={styles.howTag}>{entry.how}</Text>}
    </Pressable>
  );
}, sameEntry);

const styles = StyleSheet.create({
  // Out of sight AND out of layout — see the `hidden` prop.
  hidden: { display: 'none' },
  overlay: {
    ...MENU_PAGE_EDGES,
    // Solid, not 96%: the arena used to show faintly through every
    // menu. Only the battle screen shows the board now.
    backgroundColor: THEME.ground,
    // Above the Home screen's settings gear (zIndex 5), which used to
    // float on top of these screens and sit over their headers.
    zIndex: 20,
    paddingTop: 100,
    paddingBottom: 24,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 22,
    marginBottom: 8,
  },
  title: PAGE_TITLE,
  // The two sub-tabs: a sunk track with the chosen one raised in gold,
  // the BottomNav's own "chosen".
  tabs: {
    flexDirection: 'row',
    gap: 6,
    marginHorizontal: 16,
    marginBottom: 6,
    padding: 4,
    borderRadius: SHAPE.radius,
    backgroundColor: THEME.groundDeep,
  },
  tab: {
    flex: 1,
    minHeight: MIN_TAP - 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: SHAPE.radiusSm + 2,
  },
  tabOn: { backgroundColor: THEME.gold, borderBottomWidth: 3, borderColor: THEME.goldLip },
  tabText: { color: THEME.onGroundSoft, fontSize: 15, fontWeight: '900', letterSpacing: 0.3 },
  tabTextOn: { color: THEME.onGold },
  count: { ...GROUND_NOTE, fontSize: 14, color: THEME.onGround, marginTop: 8, marginLeft: 4 },
  // Not owned: sunk into the table like a price that cannot be paid yet
  // (StoreScreen), and the picture dimmed.
  cardMissing: { backgroundColor: '#c3cbe0', borderColor: 'rgba(29,26,46,0.28)' },
  // Dimmed, not washed out: at 0.38 a pale die (Bubbles, Frost, Golf
  // Ball) was nearly the card's own gray and two plain ones could not
  // be told apart. A little over half keeps every picture its own.
  pictureMissing: { opacity: 0.56 },
  nameMissing: { color: THEME.inkSoft },
  indexName: { marginTop: 8 },
  swatchFlush: { marginBottom: 0 },
  howTag: {
    color: THEME.inkSoft,
    fontSize: 10,
    lineHeight: 13,
    fontWeight: '800',
    textAlign: 'center',
    marginTop: 4,
  },
  trophies: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  trophiesText: {
    color: THEME.ink,
    fontSize: 18,
    fontWeight: '800',
  },
  scroll: {
    paddingHorizontal: 16,
    paddingBottom: 20,
  },
  sectionTitle: { ...GROUND_SECTION, marginTop: 14, marginBottom: 8, marginLeft: 4 },
  sectionNote: {
    ...GROUND_NOTE,
    marginBottom: 10,
    marginLeft: 4,
    marginTop: -4,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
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
  cardEquipped: {
    // A gold wash under the same ink outline — the BottomNav's selected
    // treatment, so "chosen" looks the same everywhere.
    backgroundColor: THEME.goldWash,
  },
  /*
    The battlefield's picture. `overflow: hidden` matters: the art is a
    square and this corner radius is what makes it sit in the card rather
    than on top of it.
  */
  swatch: {
    width: 58,
    height: 58,
    borderRadius: 14,
    overflow: 'hidden',
    marginBottom: 8,
    borderWidth: 1,
    borderColor: 'rgba(29,26,46,0.25)',
  },
  pipRow: {
    flexDirection: 'row',
    gap: 6,
  },
  pip: {
    width: 13,
    height: 13,
    borderRadius: 7,
  },
  cardName: {
    color: THEME.ink,
    fontSize: 12,
    fontWeight: '800',
    textAlign: 'center',
  },
  equippedTag: {
    color: THEME.ink,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.6,
    marginTop: 3,
  },
  tapTag: {
    color: THEME.inkFaint,
    fontSize: 10,
    fontWeight: '700',
    marginTop: 3,
  },
  // Under a section holding only what everybody starts with: where more
  // come from. Quieter than the note above it — a pointer, not a nag.
  moreNote: {
    ...GROUND_NOTE,
    marginTop: 10,
    marginLeft: 4,
  },
});
