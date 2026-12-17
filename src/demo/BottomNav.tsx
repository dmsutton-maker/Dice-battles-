import React from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../ui/Text';
import { playClick } from '../audio/sounds';
import { useBottomInset, useHudFrame } from '../game/safeArea';
import { BagIcon, BracketIcon, CrateIcon, RanksIcon } from '../ui/Icon';
import { MIN_TAP, SHAPE, THEME, TYPE } from '../ui/theme';

/**
 * The menu bar along the bottom — the way Clash Royale does it.
 *
 * The Store, Leaderboard and Inventory used to be buttons scattered on the
 * home screen that opened modals over it. As pages behind a fixed bar they
 * are all one tap from anywhere, and which one you are on is always
 * visible. It hides during a battle: the board wants the whole screen.
 */
/**
 * Settings and News are NOT here. They are popups opened from two small
 * buttons at the top of the home screen: neither is somewhere you go
 * during play, so neither should take thumb space from the five things
 * you actually move between.
 */
export type Tab = 'store' | 'inventory' | 'play' | 'cups' | 'leaderboard';

/**
 * Five across, with Battle dead centre — the thing you came to do sits
 * under your thumb, and two reaches either side of it. Seven cells left
 * about 53pt each on a small phone; five leave 75, which is room for a
 * comfortable tap rather than a careful one.
 */
type IconFn = (props: { size?: number; color?: string }) => React.ReactElement;

/**
 * The Battle tab carries the game's own logo — the Paper & Ink dice from
 * the app icon — rather than a generic drawn die. David, 30 Sep 2026:
 * "the logo at the bottom of the home tab and the logo on startup are
 * not the paper and ink logo I wanted a long time ago." Same drawing as
 * the icon on the phone and the startup card (assets/logo/dice.png, cut
 * from assets/icon/layers).
 */
function LogoIcon({ size = 22 }: { size?: number; color?: string }) {
  // A touch larger than the drawn icons: the logo is two dice side by
  // side, and at 21pt each die would be too small to read as one.
  const s = Math.round(size * 1.35);
  return (
    <Image
      source={require('../../assets/logo/dice.png')}
      style={{ width: s, height: s, marginVertical: -(s - size) / 2 }}
      resizeMode="contain"
      accessibilityIgnoresInvertColors
    />
  );
}

/**
 * The icons are DRAWN (src/ui/Icon.tsx), not emoji.
 *
 * 🛒 🎒 ⚔️ 🏆 🏅 was the loudest single reason the game read as one from
 * 2010, and emoji also render differently on every platform and version —
 * so the game could not be sure what its own navigation looked like.
 */
const TABS: { id: Tab; label: string; Icon: IconFn }[] = [
  { id: 'store', label: 'Shop', Icon: BagIcon },
  { id: 'inventory', label: 'Inventory', Icon: CrateIcon },
  { id: 'play', label: 'Battle', Icon: LogoIcon },
  { id: 'cups', label: 'Cups', Icon: BracketIcon },
  /*
    "Records", not "Ranks" and not "Boards" — David, 25 Sep 2026.

    He asked for "boards or something else". Boards is the one word it
    cannot be: THE BOARD already means the battlefield everywhere in this
    game, including four lines up in this file. A tab called Boards next
    to a tab called Battle would be two names for two different things
    that sound like the same thing.

    Records is what the page actually holds — its first section is
    literally headed YOUR RECORD — and it covers the ladder and the world
    rankings underneath without promising a league table the game does
    not have.
  */
  { id: 'leaderboard', label: 'Records', Icon: RanksIcon },
];

export function BottomNav({
  active,
  onSelect,
}: {
  active: Tab;
  onSelect: (tab: Tab) => void;
}) {
  const inset = useBottomInset();
  return (
    <View
      style={[
        styles.bar,
        // Live, because a fold changes both of these mid-session.
        { height: BAR_CONTENT_HEIGHT + inset, paddingBottom: 18 + inset },
      ]}
    >
      {TABS.map((tab) => {
        const on = tab.id === active;
        return (
          <Pressable
            key={tab.id}
            style={styles.item}
            onPress={() => {
              if (on) return;
              playClick();
              onSelect(tab.id);
            }}
          >
            <View style={[styles.pill, on && styles.pillOn]}>
              {/*
                The same drawings in the same colours as ever (David, 9
                Dec 2026: "I just wanted the icons to be what they were
                before and in color"). Only the LINE they are drawn in
                changes with the ground under them: ink on the gold tile
                of the tab you are on, white on the blue bar, where an
                ink line cannot be seen and the Cups bracket, which is
                nothing but line, vanished altogether.
              */}
              <tab.Icon size={21} color={on ? THEME.ink : THEME.onGround} />
            </View>
            <Text
              style={[styles.label, on && styles.labelOn]}
              /*
                It scales, but only so far, and it shrinks before it
                truncates.

                This label used to be pinned at 10pt with scaling off
                entirely, and the comment justifying that still described
                SEVEN cells of about 53pt — a layout that has not existed
                since the bar went down to five. Five cells on the
                narrowest supported iPhone (SE, 375pt) leave about 75pt
                each.

                Pinning it made the NAVIGATION the one place in the game
                that ignored a grandparent's larger-text setting, which
                is exactly backwards — it is the thing you have to read
                to get anywhere else. So it scales to 1.6x.

                THE LONGEST LABEL IS NOW "Inventory", not "Battle". That
                matters: measured in a bold sans at 16pt (10pt at the 1.6x
                cap) "Battle" is about 45pt inside a 75pt cell, and
                "Inventory" is about 72pt — it fits, but with roughly 1pt
                of air either side, so two neighbouring labels at maximum
                text size would read as one run of letters.

                adjustsFontSizeToFit is what closes that gap. At ordinary
                text sizes nothing shrinks at all; only at the top of the
                range does "Inventory" give back the few points it needs,
                and 0.85 is a floor low enough to cover the worst case
                while staying legible. numberOfLines={1} is still what
                stops a wrap, and it is now the last resort rather than
                the first thing to fire.

                iOS only, which is where this ships. On Android the
                largest text setting truncates instead — the same thing
                it would have done without this.
              */
              numberOfLines={1}
              maxFontSizeMultiplier={1.6}
              adjustsFontSizeToFit
              minimumFontScale={0.85}
            >
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * How much room the bar takes, so pages can pad clear of it.
 *
 * The bar itself is a fixed 82pt of buttons, PLUS whatever the phone
 * reserves for its home indicator. It used to be a flat 82 with 18pt of
 * bottom padding, which is about half of what an iPhone 15 needs — so the
 * labels sat in the home indicator strip and the row read as not fitting.
 */
const BAR_CONTENT_HEIGHT = 82;

/**
 * The bar's total height, for THIS window size.
 *
 * A hook rather than a constant since 9 Sep 2026: a folding iPhone
 * changes the home-indicator inset without relaunching the app, and a
 * number worked out when this file was first imported keeps the old
 * screen's answer for ever. See safeArea.ts.
 */
export function useBottomNavHeight(): number {
  return BAR_CONTENT_HEIGHT + useBottomInset();
}

/**
 * The area a menu page gets: the whole screen ABOVE the bar.
 *
 * The bar is drawn over the pages, so every page used to be responsible
 * for remembering to pad around it — and three of them did not, which cut
 * the bottom off Ranks, Items and Settings. Making each page END where the
 * bar begins turns that from something to remember into something that
 * cannot go wrong: the bar is its own section of the screen, and a page
 * has no room down there to lose.
 *
 * A page's own paddingBottom is now just breathing room, not clearance.
 */
/** The part that never changes, so it can still live in a StyleSheet. */
export const MENU_PAGE_EDGES = {
  position: 'absolute',
  top: 0,
  left: 0,
  right: 0,
} as const;

/**
 * The area a menu page gets, for this window size. Spread it AFTER the
 * page's own StyleSheet entry so the live `bottom` wins:
 *
 *     <View style={[styles.page, useMenuPageArea()]}>
 */
export function useMenuPageArea(): { bottom: number; paddingTop: number } {
  // The page's first line sits under the trophy and coin pills, so it
  // moves with them (useHudFrame: 0 on every iPhone with a status bar
  // across the top; the band is given back where there is none).
  return { bottom: useBottomNavHeight(), paddingTop: MENU_PAGE_TOP + useHudFrame().shift };
}

/** Where every menu page's first line starts on an iPhone with a status bar across the top. */
export const MENU_PAGE_TOP = 100;

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    // height and paddingBottom are applied at render — they depend on the
    // home-indicator inset, which changes when a folding phone is opened.
    paddingTop: 6,
    // Blue, a shade deeper than the page (David, 9 Dec 2026: "You can do
    // the blue background on the bottom").
    backgroundColor: THEME.groundDeep,
    borderTopWidth: SHAPE.line,
    borderTopColor: '#0b1b52',
    // Above the menu pages (20) and the stats HUD (30), below the reward
    // popup (40) — the bar should never be the thing covering a reward.
    zIndex: 35,
  },
  item: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    // The theme's own floor, stated rather than assumed. MIN_TAP was
    // declared "Nothing tappable is smaller than this" and then imported
    // by nothing at all, which made it a comment.
    minHeight: MIN_TAP,
    gap: 2,
  },
  pill: {
    // Back to a generous pill now there are five cells rather than seven.
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: SHAPE.radiusSm,
    // Every cell carries the lip so the selected one does not grow when
    // it gains one and shove the row about.
    borderBottomWidth: SHAPE.lip - 1,
    borderColor: 'transparent',
  },
  pillOn: {
    backgroundColor: THEME.gold,
    borderColor: THEME.goldLip,
  },
  label: {
    color: THEME.onGroundSoft,
    ...TYPE.nav,
  },
  labelOn: {
    color: THEME.onGround,
  },
});
