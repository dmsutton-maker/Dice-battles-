import React from 'react';
import { Pressable, StyleProp, View, ViewStyle } from 'react-native';
import { splitPlacement } from './placement';
import { lipOf, SHAPE, THEME } from './theme';

/**
 * A game piece: a face, and a lip under it in a darker shade of the
 * face's own colour. This one component carries the whole direction,
 * which is why it is a component rather than a copied style.
 *
 * WHY THE LIP IS A VIEW, not a shadow.
 *
 * React Native's shadow API cannot be trusted with this. iOS will draw a
 * hard edge at `shadowRadius: 0`; Android ignores the whole shadow
 * family and honours only `elevation`, which is always a soft, blurred,
 * system-drawn shade. So the lip is drawn: a second View of the same
 * shape sitting `drop` lower. Identical on both platforms, and free.
 *
 * The lip takes its colour from the face (lipOf in theme.ts): green
 * under green, gold under gold, a blue-grey under white. It used to be
 * black under everything, with a black outline round the face as well,
 * and that pair is the look David asked to be rid of on 8 Dec 2026.
 */

export function Card({
  children,
  style,
  radius = SHAPE.radius,
  background = THEME.surface,
  lip,
  drop = SHAPE.drop,
  onPress,
}: {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  radius?: number;
  background?: string;
  /** The lip's colour, when the face's own does not decide it. */
  lip?: string;
  /** 0 for a card that sits flat — an inset track, a nested panel. */
  drop?: number;
  onPress?: () => void;
}) {
  // With a drop, placement belongs to the wrapper; without one there is
  // no wrapper and the face is placed directly, as it always was.
  const { placement, face: faceStyle } =
    drop > 0 ? splitPlacement(style) : { placement: null, face: style };
  const face = (
    <View
      style={[
        {
          backgroundColor: background,
          borderRadius: radius,
        },
        faceStyle,
      ]}
    >
      {children}
    </View>
  );

  // No drop: nothing to stack, so skip the wrapper entirely rather than
  // leaving an empty absolutely-positioned View behind every flat panel.
  if (drop <= 0) {
    return onPress ? (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        style={({ pressed }) => (pressed ? { opacity: 0.85 } : null)}
      >
        {face}
      </Pressable>
    ) : (
      face
    );
  }

  /**
   * Pressed, the card drops onto its own shadow: the face moves down by
   * `drop` and the shadow is hidden. That is what a physical button does,
   * and it costs nothing — no animation, no state, no re-render.
   */
  const stacked = (isPressed: boolean) => (
    <View style={onPress ? undefined : placement}>
      {!isPressed && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            // Hangs BELOW whatever height the card turns out to be: the
            // card is sized by its content and this must not need to know
            // that height.
            top: drop,
            bottom: -drop,
            backgroundColor: lip ?? lipOf(background),
            borderRadius: radius,
          }}
        />
      )}
      <View style={isPressed ? { transform: [{ translateY: drop }] } : null}>{face}</View>
    </View>
  );

  if (!onPress) return stacked(false);

  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={placement}>
      {({ pressed }) => stacked(pressed)}
    </Pressable>
  );
}

/**
 * The one primary action on a screen. There is deliberately no `variant`
 * prop with six options — a screen with three equally loud buttons is a
 * screen with no primary action.
 */
export function PrimaryButton({
  children,
  onPress,
  style,
}: {
  children?: React.ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Card
      onPress={onPress}
      background={THEME.accent}
      radius={SHAPE.radiusLg}
      drop={6}
      style={[{ paddingVertical: 18, alignItems: 'center' }, style]}
    >
      {children}
    </Card>
  );
}

/** Everything that is not the primary action. */
export function SecondaryButton({
  children,
  onPress,
  style,
}: {
  children?: React.ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Card
      onPress={onPress}
      radius={SHAPE.radiusLg}
      // Pale rather than white: most of these sit on a white popup, and
      // with no outline a white button there would be a floating lip.
      background={THEME.tile}
      style={[{ paddingVertical: 16, alignItems: 'center' }, style]}
    >
      {children}
    </Card>
  );
}
