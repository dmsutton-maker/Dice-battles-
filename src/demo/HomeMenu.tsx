import React, { useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import type { AiDifficultyId } from '../game/ai';
import { AI_DIFFICULTIES } from '../game/ai';
import { MODE_ORDER, MODES, type ModeId } from '../game/modes';
import type { Tier } from '../game/progress';
import { FriendsIcon } from '../ui/Icon';
import { MODE_ICONS } from '../ui/modeIcons';
import { MIN_TAP, SHAPE, THEME } from '../ui/theme';
import { TierIcon } from './TierIcon';

/**
 * The home screen: the game's name over the live board, and everything
 * you pick before a battle on a panel that rises out of the bottom.
 *
 * David, 8 Dec 2026: "Build A. Make the background be whatever dice and
 * arena you have selected." So this draws NO background of its own above
 * the panel. Behind it is the real board, on the battlefield you have
 * equipped, with your dice set out on it (src/game/menuScenes.ts). The
 * panel is solid, and a fade lifts it off the board instead of a hard
 * line across the picture.
 *
 * It replaced a solid page (David's own call of 24 Aug 2026, when the
 * board ghosting through a pale wash "made the home screen read as
 * transparent"). This is not that: nothing here is a wash. Every word is
 * either on the solid panel or outlined, so the board behind can be as
 * dark as space or as white as snow and nothing gets harder to read.
 *
 * It only draws. The screen above owns what is picked and what a tap
 * does, which is also what lets tools/screen-preview render this file
 * on its own.
 */
export function HomeMenu({
  top,
  bottom,
  mode,
  difficulty,
  onMode,
  onDifficulty,
  hint,
  stakes,
  onStart,
  onTwoPlayer,
  next,
  tester,
}: {
  /** Where the name starts: under the trophy and coin pills. */
  top: number;
  /** The height of the tab bar this sits above. */
  bottom: number;
  mode: ModeId;
  difficulty: AiDifficultyId;
  onMode: (id: ModeId) => void;
  onDifficulty: (id: AiDifficultyId) => void;
  /** What this difficulty puts on the board, in this battlefield's words. */
  hint: string;
  /** "Win +55–85, lose 20–40 trophies". */
  stakes: string;
  onStart: () => void;
  onTwoPlayer: () => void;
  /** The next rung of the ladder, or null at the top of it. */
  next: { tier: Tier; name: string; at: number; trophies: number } | null;
  /** Shown instead of the next rung while a tester code is on. */
  tester: string | null;
}) {
  const { height } = useWindowDimensions();
  // The panel may not climb over the name. On a short phone it scrolls
  // inside itself instead; on most it simply fits.
  const room = Math.max(height - bottom - top - LOGO_HEIGHT, 220);
  const [fits, setFits] = useState({ view: 0, content: 0 });
  const scrolls = fits.content > fits.view + 1;

  return (
    <View style={StyleSheet.absoluteFill}>
      <View style={[styles.logo, { top }]} pointerEvents="none">
        <Outlined style={styles.name} outline={INK_BLUE}>
          DICE BATTLES
        </Outlined>
        <View style={styles.ribbon}>
          <Text style={styles.ribbonText} maxFontSizeMultiplier={1.2}>
            COLOR RUSH
          </Text>
        </View>
      </View>

      <View style={[styles.dock, { bottom }]}>
        <Image
          source={FADE}
          style={styles.fade}
          resizeMode="stretch"
          accessibilityIgnoresInvertColors
        />
        <ScrollView
          style={[styles.panel, { maxHeight: room }]}
          contentContainerStyle={styles.panelContent}
          showsVerticalScrollIndicator={false}
          bounces={false}
          scrollEnabled={scrolls}
          onLayout={(e) => {
            const view = e.nativeEvent.layout.height;
            setFits((f) => (f.view === view ? f : { ...f, view }));
          }}
          onContentSizeChange={(_w, content) =>
            setFits((f) => (f.content === content ? f : { ...f, content }))
          }
        >
          <View style={styles.modes}>
            {MODE_ORDER.map((id) => {
              const on = mode === id;
              return (
                <Pressable
                  key={id}
                  onPress={() => onMode(id)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={MODES[id].name}
                  style={[styles.mode, on && styles.modeOn]}
                >
                  {/* The icons are the game's own, in ink, on a light
                      tile in both states (David: "Keep the ... game mode
                      icons we already have"). */}
                  {React.createElement(MODE_ICONS[id], { size: 24 })}
                  <Text
                    style={styles.modeText}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.8}
                    maxFontSizeMultiplier={1.2}
                  >
                    {MODES[id].name}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {/*
            Two lines' worth of height is always reserved. Color War's
            rules fit on one line where the others take two, so picking
            it used to pull the whole screen up by a line and push it
            back down again on the next tap.
          */}
          <Text style={styles.rules} numberOfLines={2} maxFontSizeMultiplier={1.5}>
            {MODES[mode].rules}
          </Text>

          <DifficultyPicker difficulty={difficulty} onDifficulty={onDifficulty} hint={hint} />

          <View style={styles.go}>
            <Pressable
              onPress={onStart}
              accessibilityRole="button"
              accessibilityLabel="Start battle"
              style={({ pressed }) => [styles.battle, pressed && styles.pressed]}
            >
              <View style={styles.gloss} pointerEvents="none" />
              <Text style={styles.battleText} maxFontSizeMultiplier={1.2}>
                BATTLE!
              </Text>
              <Text style={styles.stakes} numberOfLines={1} maxFontSizeMultiplier={1.2}>
                {stakes}
              </Text>
            </Pressable>
            <Pressable
              onPress={onTwoPlayer}
              accessibilityRole="button"
              accessibilityLabel="2 players on one phone"
              style={({ pressed }) => [styles.two, pressed && styles.pressed]}
            >
              <FriendsIcon size={26} color={THEME.onGround} />
              <Text style={styles.twoText} maxFontSizeMultiplier={1.2}>
                2 Players
              </Text>
            </Pressable>
          </View>

          {tester !== null ? (
            <Text
              style={styles.tester}
              numberOfLines={1}
              // The tail, "no ads", is how a tester confirms they are not
              // loading real ads. Shrink rather than cut it off.
              adjustsFontSizeToFit
              minimumFontScale={0.75}
            >
              {tester}
            </Text>
          ) : (
            next && (
              <View style={styles.next}>
                <TierIcon tier={next.tier} size={26} />
                <View style={styles.nextBody}>
                  <View style={styles.nextWords}>
                    <Text style={styles.nextName} numberOfLines={1} maxFontSizeMultiplier={1.3}>
                      Next: {next.name}
                    </Text>
                    <Text style={styles.nextCount} maxFontSizeMultiplier={1.3}>
                      {next.trophies} / {next.at}
                    </Text>
                  </View>
                  <View style={styles.rail}>
                    <View
                      style={[
                        styles.railFill,
                        { width: `${Math.round(Math.min(next.trophies / next.at, 1) * 100)}%` },
                      ]}
                    />
                  </View>
                </View>
              </View>
            )
          )}
        </ScrollView>
      </View>
    </View>
  );
}

/**
 * Easy, Medium, Hard, and what the choice puts on the board.
 *
 * On the home screen, and again on the screen after a battle, where it
 * is the one thing worth changing before "Play again". Both stand on the
 * ground colour (the panel here, a wash of it there), so it is drawn the
 * same in both.
 */
export function DifficultyPicker({
  difficulty,
  onDifficulty,
  hint,
  stakes,
}: {
  difficulty: AiDifficultyId;
  onDifficulty: (id: AiDifficultyId) => void;
  hint: string;
  /** Shown under the hint where no button already carries it. */
  stakes?: string;
}) {
  return (
    <View style={styles.picker}>
      <View style={styles.levels}>
        {Object.values(AI_DIFFICULTIES).map((d) => {
          const on = difficulty === d.id;
          return (
            <Pressable
              key={d.id}
              onPress={() => onDifficulty(d.id)}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              style={[styles.level, on && styles.levelOn]}
            >
              <Text
                style={[styles.levelText, on && styles.levelTextOn]}
                maxFontSizeMultiplier={1.3}
              >
                {d.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {/*
        Two lines' worth of height always. Easy's hint wraps to two where
        Medium's and Hard's fit on one, so picking a difficulty used to
        shift everything under it.
      */}
      <Text style={styles.hint} numberOfLines={2} maxFontSizeMultiplier={1.5}>
        {hint}
      </Text>
      {stakes !== undefined && (
        <Text style={styles.pickerStakes} maxFontSizeMultiplier={1.5}>
          {stakes}
        </Text>
      )}
    </View>
  );
}

/**
 * Text with a line drawn round it, so it reads on any board.
 *
 * React Native cannot stroke text, and gives a Text one shadow at most.
 * So the words are drawn nine times in the outline colour, each nudged a
 * couple of points a different way and one dropped lower still, and once
 * more on top in their own colour. Only the top one is read out.
 */
function Outlined({
  children,
  style,
  outline,
}: {
  children: string;
  style: object;
  outline: string;
}) {
  return (
    <View>
      {OUTLINE.map(([left, topOffset], i) => (
        <Text
          key={i}
          style={[style, styles.outlineCopy, { color: outline, left, top: topOffset }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={1}
          accessible={false}
          importantForAccessibility="no"
        >
          {children}
        </Text>
      ))}
      <Text
        style={style}
        numberOfLines={1}
        adjustsFontSizeToFit
        maxFontSizeMultiplier={1}
        accessibilityRole="header"
      >
        {children}
      </Text>
    </View>
  );
}

const W = 2.5;
const OUTLINE: [number, number][] = [
  [-W, 0],
  [W, 0],
  [0, -W],
  [0, W],
  [-W, -W],
  [W, -W],
  [-W, W],
  [W, W],
  // The drop: the name stands a little off the board.
  [0, W + 3.5],
];

/** The fade that lifts the panel off the board: clear at the top, solid
 *  at the bottom, tinted with the ground at draw time. */
const FADE = require('../../assets/ui/fade-up.png');
/** The darkest blue: the outline round the name, the lip under blue things. */
const INK_BLUE = '#0b1b52';
/** The blue of a second button, a step lighter than the ground. */
const BUTTON_BLUE = '#1f66d1';
/** How far up the board the fade reaches above the panel. */
const FADE_HEIGHT = 84;
/** How much of the screen the name takes, for sizing the panel under it. */
export const LOGO_HEIGHT = 104;

const styles = StyleSheet.create({
  logo: {
    position: 'absolute',
    left: 20,
    right: 20,
    alignItems: 'center',
    transform: [{ rotate: '-3deg' }],
  },
  name: {
    color: THEME.onGround,
    fontSize: 42,
    lineHeight: 48,
    fontWeight: '900',
    letterSpacing: 0.5,
    textAlign: 'center',
  },
  outlineCopy: {
    position: 'absolute',
    width: '100%',
  },
  ribbon: {
    marginTop: 6,
    backgroundColor: THEME.gold,
    borderRadius: 8,
    borderBottomWidth: SHAPE.lip,
    borderColor: THEME.goldLip,
    paddingHorizontal: 18,
    paddingVertical: 2,
  },
  ribbonText: {
    color: THEME.groundDeep,
    fontSize: 19,
    lineHeight: 24,
    fontWeight: '900',
    letterSpacing: 1,
  },

  dock: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
  fade: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: -FADE_HEIGHT,
    width: '100%',
    height: FADE_HEIGHT,
    tintColor: THEME.ground,
  },
  panel: {
    backgroundColor: THEME.ground,
  },
  panelContent: {
    paddingHorizontal: 14,
    paddingTop: 2,
    paddingBottom: 12,
    // A tablet is wide; the controls are not meant to be.
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },

  modes: {
    flexDirection: 'row',
    gap: 8,
  },
  mode: {
    flex: 1,
    minHeight: 66,
    borderRadius: 16,
    backgroundColor: THEME.surface,
    borderBottomWidth: SHAPE.lip + 1,
    borderColor: THEME.edge,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 3,
    paddingVertical: 6,
  },
  modeOn: {
    backgroundColor: THEME.gold,
    borderColor: THEME.goldLip,
  },
  modeText: {
    color: THEME.ink,
    fontSize: 12.5,
    fontWeight: '900',
    textAlign: 'center',
  },
  rules: {
    color: THEME.onGroundSoft,
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18,
    minHeight: 36,
    marginTop: 6,
    textAlign: 'center',
    paddingHorizontal: 6,
  },

  picker: { alignSelf: 'stretch' },
  pickerStakes: {
    color: THEME.onGround,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '800',
    textAlign: 'center',
    marginTop: 2,
  },
  levels: {
    flexDirection: 'row',
    gap: 4,
    marginTop: 8,
    padding: 4,
    borderRadius: 16,
    backgroundColor: THEME.groundDeep,
  },
  level: {
    flex: 1,
    minHeight: MIN_TAP,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: SHAPE.lip,
    borderColor: 'transparent',
  },
  levelOn: {
    backgroundColor: THEME.gold,
    borderColor: THEME.goldLip,
  },
  levelText: {
    color: THEME.onGround,
    fontSize: 15.5,
    fontWeight: '900',
  },
  levelTextOn: {
    color: THEME.onGold,
  },
  hint: {
    color: THEME.onGroundSoft,
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18,
    minHeight: 36,
    marginTop: 8,
    textAlign: 'center',
    paddingHorizontal: 6,
  },

  go: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
  battle: {
    flex: 1,
    minHeight: 76,
    borderRadius: 20,
    backgroundColor: THEME.accent,
    borderBottomWidth: 7,
    borderColor: THEME.accentLip,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    paddingVertical: 6,
  },
  /** The shine across the top half of the button. */
  gloss: {
    position: 'absolute',
    left: 6,
    right: 6,
    top: 5,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  battleText: {
    color: THEME.onAccent,
    fontSize: 30,
    lineHeight: 34,
    fontWeight: '900',
    letterSpacing: 1.5,
    textShadowColor: THEME.accentLip,
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 1,
  },
  stakes: {
    color: THEME.onAccent,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '800',
  },
  two: {
    width: 92,
    borderRadius: 20,
    backgroundColor: BUTTON_BLUE,
    borderBottomWidth: 7,
    borderColor: INK_BLUE,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 6,
  },
  twoText: {
    color: THEME.onGround,
    fontSize: 13,
    fontWeight: '900',
  },
  pressed: {
    opacity: 0.88,
    transform: [{ translateY: 2 }],
  },

  next: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: THEME.groundDeep,
  },
  nextBody: { flex: 1, gap: 3 },
  nextWords: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  nextName: {
    flexShrink: 1,
    color: THEME.onGround,
    fontSize: 13.5,
    lineHeight: 18,
    fontWeight: '900',
  },
  nextCount: {
    color: THEME.gold,
    fontSize: 13.5,
    lineHeight: 18,
    fontWeight: '900',
  },
  rail: {
    height: 6,
    borderRadius: 3,
    backgroundColor: INK_BLUE,
    overflow: 'hidden',
  },
  railFill: {
    height: 6,
    borderRadius: 3,
    backgroundColor: THEME.gold,
  },
  tester: {
    color: THEME.onGroundSoft,
    fontSize: 13,
    lineHeight: 18,
    minHeight: 18,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: 12,
  },
});
