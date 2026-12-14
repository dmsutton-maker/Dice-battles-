import React, { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, Image, StyleProp, ViewStyle } from 'react-native';
import { GLOW_DIM, GLOW_PULSE_MS, GLOW_SWELL, GlowLook } from '../game/shopShow';

/**
 * A glow: a soft round light behind the free chest and the Mystery
 * Boxes, and the rays that burst out when one opens.
 *
 * David, 14 Dec 2026: "The free chest ... should have a slight glow to
 * it. The mystery boxes should have a glow to them also."
 *
 * IT IS A PICTURE, NOT A SHADOW. Two small white pictures with soft
 * edges (assets/ui/glow-soft.png and glow-rays.png, drawn by
 * tools/glow-art/make-glow.js), colored with `tintColor` and scaled and
 * faded by the native driver. A shadow animated every frame is redrawn
 * every frame on iOS and is not a glow at all on Android (elevation is a
 * gray drop shadow, whatever color it is asked for); a picture is the
 * same soft light on both, and moving its opacity costs nothing.
 */
const SOFT = require('../../assets/ui/glow-soft.png');
const RAYS = require('../../assets/ui/glow-rays.png');

/** The picture itself, still. Put it in an Animated.View to move it. */
export function GlowArt({ size, color, rays = false }: { size: number; color: string; rays?: boolean }) {
  return (
    <Image
      source={rays ? RAYS : SOFT}
      style={{ width: size, height: size, tintColor: color }}
      fadeDuration={0}
      accessibilityIgnoresInvertColors
    />
  );
}

/**
 * A number that breathes between 0 and 1 while `active`, on the native
 * driver, for as many glows as care to read it. With Reduce Motion on,
 * or when not active, it holds still half way and nothing runs.
 */
export function useGlowPulse(active: boolean): Animated.Value {
  const pulse = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    if (!active) {
      pulse.setValue(0.5);
      return;
    }
    let gone = false;
    let loop: Animated.CompositeAnimation | null = null;
    const breathe = (to: number) =>
      Animated.timing(pulse, {
        toValue: to,
        duration: GLOW_PULSE_MS,
        easing: Easing.inOut(Easing.sin),
        useNativeDriver: true,
      });
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduce) => {
        if (gone || reduce) return;
        loop = Animated.loop(Animated.sequence([breathe(1), breathe(0)]));
        loop.start();
      });
    return () => {
      gone = true;
      loop?.stop();
    };
  }, [active, pulse]);
  return pulse;
}

/**
 * A soft glow that breathes with `pulse` (useGlowPulse), centered on
 * wherever it is put. `size` is the side of the picture: the light is
 * gone well before its edge.
 */
export function PulsingGlow({
  look,
  size,
  pulse,
  style,
}: {
  look: GlowLook;
  size: number;
  pulse: Animated.Value;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        style,
        {
          width: size,
          height: size,
          opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [look.strength * GLOW_DIM, look.strength] }),
          transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [...GLOW_SWELL] }) }],
        },
      ]}
    >
      <GlowArt size={size} color={look.color} />
    </Animated.View>
  );
}
