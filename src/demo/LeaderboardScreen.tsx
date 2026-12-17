import React, { useEffect, useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../ui/Text';
import { AiDifficultyId } from '../game/ai';
import { MENU_PAGE_EDGES, useMenuPageArea } from './BottomNav';
import { TrophyIcon } from '../ui/Icon';
import { GROUND_NOTE, GROUND_SECTION, PAGE_TITLE, SHAPE, THEME, TYPE } from '../ui/theme';
import { getWallet } from '../game/currency';
import { CoinLabel } from './GoldCoin';
import { isUnlocked, nextTier, TIERS, tierLabel } from '../game/progress';
import { MODES, MODE_ORDER, ModeId } from '../game/modes';
import { Tier } from '../game/progress';
import { TierIcon } from './TierIcon';
import { playClick } from '../audio/sounds';
import { recallScroll, rememberScroll } from './menuScroll';
import type { PreviewTarget } from '../game/itemPreview';
import {
  inventoryArenas,
  inventoryDice,
  ladderPreview,
  obtainableArenaCount,
  obtainableDiceCount,
} from '../game/inventoryRules';
import {
  isAvailable as gameCenterAvailable,
  mayPost,
  openAchievements,
  openLeaderboard,
} from '../game/gameCenter';

/**
 * The Leaderboard.
 *
 * Everything shown here is REAL: it comes from this device's own record of
 * battles played. There is deliberately no invented list of world players
 * — a made-up ranking is a lie told to a child, and it would be obvious
 * the first time two kids compared phones.
 *
 * A genuine world ranking needs every player's score in one place. The
 * cheapest honest way to do that on iPhone is Game Center: the player
 * already has an Apple account, so there are no new logins, no passwords,
 * and no personal data for this game to hold. It needs the app installed
 * from TestFlight or the App Store, so it is described here rather than
 * faked.
 */
interface LeaderboardScreenProps {
  trophies: number;
  wins: Record<AiDifficultyId, number>;
  modeWins: Record<ModeId, number>;
  /** Battles finished, won or not — see Progress.played. */
  played: Record<AiDifficultyId, number>;
  modePlayed: Record<ModeId, number>;
  /**
   * Opens a rung's die or battlefield on the real board.
   *
   * David, 1 Nov 2026: "Take the future season stuff and anything not
   * owned by a player out of their inventory so they can only view it in
   * the store or gold pass, wherever they're from." The Inventory showed
   * every ladder item, earned or not; now it shows only what is owned,
   * so the ladder is where a trophy item is looked at before it is won.
   */
  onPreview: (target: PreviewTarget) => void;
}

const DIFFICULTIES: { id: AiDifficultyId; label: string }[] = [
  { id: 'easy', label: 'Easy' },
  { id: 'medium', label: 'Medium' },
  { id: 'hard', label: 'Hard' },
];

/**
 * The score sheet: one white card, a name on the left and the count on
 * the right, the way a dice game's score pad is ruled.
 *
 * It was four grids of big-number tiles (trophies, wins by difficulty,
 * wins by mode, the collection), fourteen cards for fourteen numbers,
 * which is what a sales dashboard looks like. David, 10 Dec 2026: "I
 * don't want anything to look like it was made by AI". The numbers are
 * the same ones.
 *
 * The WON and PLAYED pair is David's, 20 Sep 2026: "add counters in the
 * ranks tab for total games played and games played for each mode and
 * difficulty." The interesting number is not "31 played", it is "12 of
 * 31", so the two sit side by side on one line.
 */
function SheetLine({
  label,
  children,
  first,
}: {
  label: string;
  children: React.ReactNode;
  first?: boolean;
}) {
  return (
    <View style={[styles.sheetLine, !first && styles.sheetRule]}>
      <Text style={styles.sheetLabel} numberOfLines={1}>
        {label}
      </Text>
      {children}
    </View>
  );
}

/** A line of the battles table: won, then played. */
function TallyLine({
  label,
  won,
  played,
  first,
  strong,
}: {
  label: string;
  won: number;
  played: number;
  first?: boolean;
  strong?: boolean;
}) {
  return (
    <View
      style={[styles.sheetLine, !first && styles.sheetRule, strong && styles.sheetStrong]}
      accessible
      accessibilityLabel={`${label}: ${won} won of ${played} played`}
    >
      <Text style={styles.sheetLabel} numberOfLines={1}>
        {label}
      </Text>
      <Text style={styles.tallyWon}>{won}</Text>
      <Text style={styles.tallyPlayed}>{played}</Text>
    </View>
  );
}

export function LeaderboardScreen({
  trophies,
  wins,
  modeWins,
  played,
  modePlayed,
  onPreview,
}: LeaderboardScreenProps) {
  const scrollRef = useRef<ScrollView>(null);
  /*
    Opening a rung's preview unmounts this page, and the ladder is a
    long way down it. Kept where it was the way the Store and the
    Inventory keep theirs (menuScroll.ts), so coming back from a look at
    Moon Base does not drop you at the top again.
  */
  useEffect(() => {
    const y = recallScroll('records');
    if (y > 0) scrollRef.current?.scrollTo({ y, animated: false });
  }, []);
  const wallet = getWallet();
  const totalWins = DIFFICULTIES.reduce((sum, d) => sum + wins[d.id], 0);
  const totalPlayed = DIFFICULTIES.reduce((sum, d) => sum + played[d.id], 0);
  const gameCenterReady = gameCenterAvailable();
  const posting = mayPost();

  /*
    THE CUPBOARD, not the receipt.

    "Bought" used to sit in the corner of this row, counting the length
    of wallet.owned — which is the things PAID FOR with coins and nothing
    else. It therefore read 0 for a player who had climbed six rungs of
    the ladder and owned six battlefields, and it went up when you spent
    money rather than when you played. David asked for it gone on 20 Sep
    2026 and for these two instead: everything you have, however you came
    by it.
  */
  /*
    Counted by the Inventory's own rule (inventoryRules.ts), so the two
    screens never disagree about what is in the cupboard — and "of" what
    there is to own today, not of everything in the code. A season still
    to come is shown nowhere (David, 1 Nov 2026: "Take the future season
    stuff ... out"), and a total that counted June's dice would be
    counting them here.
  */
  const now = Date.now();
  const boards = inventoryArenas(trophies, now).length;
  const dice = inventoryDice(trophies, now).length;
  const boardsOf = obtainableArenaCount(trophies, now);
  const diceOf = obtainableDiceCount(now, trophies);

  // Your league is the highest rung of the ladder you have reached.
  const reached = TIERS.filter((t) => trophies >= t.at);
  const league = reached[reached.length - 1] ?? TIERS[0];
  const leagueLabel = tierLabel(league, trophies);
  const upNext = nextTier(trophies);
  const toNext = upNext ? upNext.at - trophies : 0;

  return (
    <View style={[styles.overlay, useMenuPageArea()]}>
      <View style={styles.header}>
        <Text style={styles.title}>Records</Text>
      </View>

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        onScroll={(e) => rememberScroll('records', e.nativeEvent.contentOffset.y)}
        scrollEventThrottle={64}
      >
        {/* Where you stand right now */}
        <View style={styles.leagueCard}>
          <Text style={styles.leagueEyebrow}>YOUR LEAGUE</Text>
          {/*
            The banner shows the same picture the rung does. It used to be
            the tier's emoji, and once the ladder underneath it stopped
            standing things in with emoji this was the only one left on
            the screen doing it.
          */}
          <View style={styles.leagueRow}>
            <TierIcon tier={league} size={26} />
            <Text style={styles.leagueName}>{leagueLabel.name}</Text>
          </View>
          {upNext ? (
            <Text style={styles.leagueNext}>
              {toNext} more {toNext === 1 ? 'trophy' : 'trophies'} to reach{' '}
              {tierLabel(upNext, trophies).name}
            </Text>
          ) : (
            <Text style={styles.leagueNext}>
              You&apos;re in the top league! Every ladder reward is yours.
            </Text>
          )}
        </View>

        <Text style={styles.sectionTitle}>YOUR RECORD</Text>
        <View style={styles.sheet}>
          <SheetLine label="Trophies" first>
            <TrophyIcon size={15} />
            <Text style={styles.sheetValue}>{trophies.toLocaleString('en-US')}</Text>
          </SheetLine>
          <SheetLine label="Coins">
            <CoinLabel size={15} style={styles.sheetValue}>
              {wallet.coins.toLocaleString('en-US')}
            </CoinLabel>
          </SheetLine>
          <SheetLine label="Battlefields">
            <Text style={styles.sheetValue}>{boards}</Text>
            <Text style={styles.sheetOf}>of {boardsOf}</Text>
          </SheetLine>
          <SheetLine label="Dice">
            <Text style={styles.sheetValue}>{dice}</Text>
            <Text style={styles.sheetOf}>of {diceOf}</Text>
          </SheetLine>
        </View>

        <Text style={styles.sectionTitle}>BATTLES</Text>
        <View style={styles.sheet}>
          <View style={styles.sheetHead}>
            <Text style={styles.sheetHeadWon}>WON</Text>
            <Text style={styles.sheetHeadPlayed}>PLAYED</Text>
          </View>
          <TallyLine label="All battles" won={totalWins} played={totalPlayed} first strong />
          {DIFFICULTIES.map((d) => (
            <TallyLine key={d.id} label={d.label} won={wins[d.id]} played={played[d.id]} />
          ))}
          <View style={styles.sheetGap} />
          {MODE_ORDER.map((id, i) => (
            <TallyLine
              key={id}
              label={MODES[id].name}
              won={modeWins[id] ?? 0}
              played={modePlayed[id] ?? 0}
              first={i === 0}
            />
          ))}
        </View>

        <Text style={styles.sectionTitle}>THE LADDER</Text>
        <Text style={styles.sectionNote}>
          Tap a reward to see it on the board.
        </Text>
        {/*
          Read DOWN, cheapest first. Marc, 27 Aug 2026: "flip the ladder
          around to go in ascending order down." It was reversed so the
          summit sat at the top, which is how a leaderboard reads — but
          this is not a leaderboard, it is a road, and a road is read from
          where you are standing towards where you are going.
        */}
        {TIERS.map((tier) => {
          const label = tierLabel(tier, trophies);
          // Won, not "held right now": a rung stays yours after a loss.
          const reachedThis = isUnlocked(tier.id, trophies);
          /*
            Every rung at the threshold you are standing on, not just one.

            Marc, 28 Aug 2026: "have both the castle courtyard and ivory
            dice be highlighted on the ladder at the beginning." The two
            free rungs both sit at 0, and `league` can only ever be one
            tier — the last one you have reached — so a brand-new player
            saw Ivory Dice marked YOU and Castle Courtyard looking like
            something still to earn, when they own both.
          */
          const isCurrent = tier.at === league.at;
          const target = ladderPreview(tier);
          return (
            <Pressable
              key={tier.id}
              // Every rung opens, reached or not: this is the one place a
              // trophy item can be seen before it is earned (1 Nov 2026).
              onPress={
                target
                  ? () => {
                      playClick();
                      onPreview(target);
                    }
                  : undefined
              }
              accessibilityRole="button"
              accessibilityLabel={`${label.name}, ${reachedThis ? 'yours' : `${tier.at} trophies`}`}
              accessibilityHint="Shows it on the battlefield"
              style={({ pressed }) => [
                styles.rung,
                isCurrent && styles.rungCurrent,
                pressed && styles.rungPressed,
              ]}
            >
              <TierIcon tier={tier} />
              <Text
                style={[styles.rungName, !reachedThis && styles.rungNameLocked]}
              >
                {label.name}
              </Text>
              {isCurrent ? (
                <Text style={[styles.rungAt, styles.rungAtCurrent]}>YOU</Text>
              ) : (
                <View style={styles.rungPrice}>
                  <TrophyIcon size={11} color={THEME.inkFaint} />
                  <Text style={styles.rungAt}>{tier.at}</Text>
                </View>
              )}
            </Pressable>
          );
        })}

        <Text style={styles.sectionTitle}>WORLD RANKINGS</Text>
        {gameCenterReady ? (
          <View style={styles.pending}>
            <Text style={styles.pendingBody}>
              See how your trophies and wins stack up against everyone
              else's. It uses your phone's Game Center account, so there's
              no new password to make.
            </Text>
            {posting ? null : (
              <Text style={styles.pendingWarn}>
                A trophy or coin code was used on this save, so it&apos;s left
                off the world rankings. Everything you&apos;ve unlocked is
                still yours.
              </Text>
            )}
            <View style={styles.gcButtons}>
              {/*
                Friends used to be the first button here. It moved to the
                corner of the home screen on 10 Sep 2026 (David's call),
                taking How to play's slot — it is somewhere people go back
                to repeatedly, and two taps behind a tab was too far. The
                bar is still five cells on purpose, so it did not become a
                sixth tab.
              */}
              <Pressable style={styles.gcButton} onPress={openLeaderboard}>
                <Text style={styles.gcButtonText}>World ranking</Text>
              </Pressable>
              <Pressable style={styles.gcButton} onPress={openAchievements}>
                <Text style={styles.gcButtonText}>Achievements</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <View style={styles.pending}>
            <Text style={styles.pendingTitle}>Not on this device</Text>
            <Text style={styles.pendingBody}>
              World rankings use Game Center, which is only on iPhone and
              iPad. Everything above is your own record and works
              everywhere.
            </Text>
          </View>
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

const styles = StyleSheet.create({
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
    marginBottom: 12,
  },
  title: PAGE_TITLE,
  scroll: { paddingHorizontal: 16, paddingBottom: 16 },

  // The hero card: your league, on a gold wash under the same ink line.
  leagueCard: {
    backgroundColor: THEME.goldWash,
    borderColor: THEME.goldLip,
    borderBottomWidth: SHAPE.lip,
    borderRadius: SHAPE.radius,
    padding: 16,
    alignItems: 'center',
    gap: 4,
  },
  leagueEyebrow: {
    color: THEME.inkSoft,
    ...TYPE.label,
    letterSpacing: 0.5,
  },
  leagueRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  leagueName: { color: THEME.ink, fontSize: 22, fontWeight: '900' },
  leagueNext: {
    color: THEME.inkSoft,
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },

  sectionTitle: { ...GROUND_SECTION, marginTop: 20, marginBottom: 8, marginLeft: 4 },
  gcButtons: { flexDirection: 'row', gap: 8, marginTop: 10 },
  gcButton: {
    flexGrow: 1,
    flexBasis: 0,
    paddingVertical: 11,
    borderRadius: 14,
    alignItems: 'center',
    backgroundColor: THEME.surface,
    borderBottomWidth: SHAPE.lip,
    borderColor: THEME.edge,
  },
  gcButtonWaiting: { backgroundColor: THEME.sunk, opacity: 0.75 },
  gcButtonText: { color: THEME.ink, fontSize: 13.5, fontWeight: '900' },
  // Amber, not red: nothing is broken and nothing was taken away. Dark
  // enough to read on white — bright amber was a dark-theme colour.
  pendingWarn: {
    color: '#7a5200',
    fontSize: 12.5,
    fontWeight: '700',
    lineHeight: 18,
    marginTop: 8,
  },
  sectionNote: {
    ...GROUND_NOTE,
    marginBottom: 10,
    marginLeft: 4,
    marginTop: -4,
  },

  /* The score sheet: see SheetLine. */
  sheet: {
    backgroundColor: THEME.surface,
    borderBottomWidth: SHAPE.lip,
    borderColor: THEME.edge,
    borderRadius: SHAPE.radius,
    paddingHorizontal: 16,
    paddingVertical: 4,
  },
  sheetLine: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 40,
    gap: 6,
  },
  sheetRule: { borderTopWidth: 1, borderTopColor: THEME.sunk },
  sheetStrong: { minHeight: 46 },
  sheetLabel: { flex: 1, color: THEME.ink, fontSize: 15, fontWeight: '700' },
  sheetValue: { color: THEME.ink, fontSize: 18, fontWeight: '900' },
  sheetOf: { color: THEME.inkFaint, fontSize: 12, fontWeight: '700', minWidth: 38 },
  // The two columns of the battles table, and the small heads over them.
  sheetHead: { flexDirection: 'row', justifyContent: 'flex-end', paddingTop: 10, gap: 6 },
  sheetHeadWon: {
    width: 52,
    textAlign: 'right',
    color: THEME.inkFaint,
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  sheetHeadPlayed: {
    width: 60,
    textAlign: 'right',
    color: THEME.inkFaint,
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  tallyWon: { width: 52, textAlign: 'right', color: THEME.ink, fontSize: 18, fontWeight: '900' },
  tallyPlayed: {
    width: 60,
    textAlign: 'right',
    color: THEME.inkSoft,
    fontSize: 15,
    fontWeight: '700',
  },
  // Between the difficulties and the modes: a wider rule, not a heading.
  sheetGap: { height: 6, marginHorizontal: -16, backgroundColor: THEME.sunk },

  rung: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: SHAPE.radiusSm,
    marginBottom: 6,
    backgroundColor: THEME.surface,
    borderWidth: SHAPE.line,
    // Quiet rows: the ladder is a list, not thirteen shouting cards. The
    // ink border is saved for the rung you are actually on.
    borderColor: 'rgba(29,26,46,0.25)',
  },
  rungCurrent: {
    backgroundColor: THEME.goldWash,
    borderColor: THEME.goldLip,
  },
  // The press, so a tap visibly lands before the board takes over.
  rungPressed: { backgroundColor: THEME.sunk },
  rungName: { color: THEME.ink, fontSize: 14, fontWeight: '700', flex: 1 },
  rungNameLocked: { color: THEME.inkFaint },
  rungPrice: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  rungAt: { color: THEME.inkFaint, fontSize: 12, fontWeight: '800' },
  rungAtCurrent: { color: THEME.ink },

  pending: {
    backgroundColor: THEME.tile,
    borderRadius: SHAPE.radius,
    borderBottomWidth: SHAPE.lip,
    borderColor: THEME.edge,
    padding: 14,
    gap: 8,
  },
  pendingTitle: { color: THEME.ink, fontSize: 14, fontWeight: '800' },
  pendingBody: {
    color: THEME.inkSoft,
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 17,
  },
});
