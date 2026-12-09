import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { ICON, THEME } from './theme';

/**
 * The mystery chest, drawn with Views like every other picture in the
 * game (no react-native-svg: it would need a native build).
 *
 * A wooden box with two gold straps and a gold lock with a question
 * mark on it, in the ink line the icons are drawn in. The lid is its own
 * piece so it can lift: `openness` runs from 0 (shut) to 1 (open), and
 * the dark inside with its gold glow shows through the gap.
 *
 * `open` is for a chest that just sits there (the Shop card, shut when
 * it is ready and standing open once it has been emptied); `openness` is
 * for the one being opened, which hands in the value it is animating.
 */
export function ChestArt({
  size,
  open = false,
  openness,
  line = THEME.ink,
}: {
  size: number;
  open?: boolean;
  openness?: Animated.Value;
  /** The line the drawing is made in. */
  line?: string;
}) {
  const still = useRef(new Animated.Value(open ? 1 : 0)).current;
  // A chest that only sits there follows its prop.
  useEffect(() => {
    still.setValue(open ? 1 : 0);
  }, [open, still]);
  const t = openness ?? still;
  const s = size;
  const stroke = Math.max(1.5, s * 0.035);
  const strap = (left: number) => (
    <View
      style={[
        styles.strap,
        { left: s * left, width: s * 0.1, borderLeftWidth: stroke * 0.7, borderRightWidth: stroke * 0.7, borderColor: line },
      ]}
    />
  );

  return (
    <View style={{ width: s, height: s }}>
      {/* The inside, behind everything: only seen once the lid is up. */}
      <View
        style={[
          styles.inside,
          {
            left: s * 0.11,
            width: s * 0.78,
            top: s * 0.36,
            height: s * 0.2,
            borderRadius: s * 0.05,
            borderWidth: stroke,
            borderColor: line,
          },
        ]}
      >
        <Animated.View style={[styles.glow, { opacity: t, borderRadius: s * 0.04 }]} />
      </View>

      {/* The lid: lifts and tips back. */}
      <Animated.View
        style={[
          styles.lid,
          {
            left: s * 0.05,
            width: s * 0.9,
            top: s * 0.2,
            height: s * 0.34,
            borderTopLeftRadius: s * 0.22,
            borderTopRightRadius: s * 0.22,
            borderWidth: stroke,
            borderColor: line,
            transform: [
              { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, -s * 0.2] }) },
              { rotate: t.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-11deg'] }) },
            ],
          },
        ]}
      >
        {strap(0.14)}
        {strap(0.62)}
      </Animated.View>

      {/* The box. */}
      <View
        style={[
          styles.box,
          {
            left: s * 0.08,
            width: s * 0.84,
            top: s * 0.5,
            height: s * 0.4,
            borderBottomLeftRadius: s * 0.07,
            borderBottomRightRadius: s * 0.07,
            borderWidth: stroke,
            borderColor: line,
          },
        ]}
      >
        {strap(0.11)}
        {strap(0.59)}
        <View style={[styles.rim, { height: s * 0.07, borderBottomWidth: stroke * 0.7, borderColor: line }]} />
      </View>

      {/* The lock, with the question mark that makes it a mystery. */}
      <View
        style={[
          styles.lock,
          {
            left: s * 0.39,
            top: s * 0.45,
            width: s * 0.22,
            height: s * 0.24,
            borderRadius: s * 0.05,
            borderWidth: stroke,
            borderColor: line,
          },
        ]}
      >
        <Text
          style={[styles.mark, { color: line, fontSize: s * 0.17, lineHeight: s * 0.2 }]}
          allowFontScaling={false}
        >
          ?
        </Text>
      </View>
    </View>
  );
}

/** The lid is a shade darker than the box, the way a real one catches less light. */
const LID_WOOD = '#8f5626';
const INSIDE = '#3b2410';

const styles = StyleSheet.create({
  inside: { position: 'absolute', backgroundColor: INSIDE, overflow: 'hidden' },
  glow: { ...StyleSheet.absoluteFillObject, backgroundColor: THEME.gold },
  lid: { position: 'absolute', backgroundColor: LID_WOOD, overflow: 'hidden' },
  box: { position: 'absolute', backgroundColor: ICON.wood, overflow: 'hidden' },
  strap: { position: 'absolute', top: 0, bottom: 0, backgroundColor: THEME.gold },
  rim: { position: 'absolute', left: 0, right: 0, top: 0, backgroundColor: THEME.gold },
  lock: {
    position: 'absolute',
    backgroundColor: THEME.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mark: { fontWeight: '900', textAlign: 'center' },
});
