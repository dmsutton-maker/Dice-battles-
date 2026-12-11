import React, { createContext, useContext, useSyncExternalStore } from 'react';
import {
  Platform,
  StyleSheet,
  Text as NativeText,
  type TextProps,
  type TextStyle,
} from 'react-native';
import { GAME_FONT, gameFontReady, onGameFont } from './gameFont';
import { letteringKind, letteringSize, type TextLook } from './lettering';

/**
 * The game's Text. Use this one, not react-native's.
 *
 * It is react-native's Text with one job added: once the game's lettering
 * has loaded (gameFont.ts), anything set at weight 800 or 900 is drawn in
 * it, and everything lighter stays in the phone's own font. Until then,
 * and on a phone where the font cannot load, it changes nothing. Which
 * words is decided in lettering.ts.
 *
 * Why here and not in the styles: Lilita One has one weight, and on
 * Android a custom font asked for in bold is quietly swapped for the
 * system font. So the weight has to become `normal` at the moment the
 * font is applied, and not before, or a phone without the font would get
 * thin titles. And only a NESTED lighter Text is sent back to the system
 * font by name: naming a family on Android rounds the weight to plain or
 * bold, and every 600 in the game would come out thin.
 */
const DISPLAY: TextStyle = { fontFamily: GAME_FONT, fontWeight: 'normal' };
const PLAIN: TextStyle = { fontFamily: Platform.OS === 'android' ? 'sans-serif' : 'System' };

/** The lettering at a size: one object per size, so styles stay equal. */
const sized = new Map<number, TextStyle>();
function display(size: number | undefined): TextStyle {
  if (size === undefined) return DISPLAY;
  let style = sized.get(size);
  if (!style) {
    style = { ...DISPLAY, fontSize: letteringSize(size) };
    sized.set(size, style);
  }
  return style;
}

/** True inside a Text that was given the lettering. */
const InLettering = createContext(false);

export const Text = React.forwardRef<NativeText, TextProps>(function Text(
  { style, children, ...rest },
  ref,
) {
  const ready = useSyncExternalStore(onGameFont, gameFontReady, gameFontReady);
  const inside = useContext(InLettering);
  if (!ready) {
    return (
      <NativeText ref={ref} style={style} {...rest}>
        {children}
      </NativeText>
    );
  }
  const flat = StyleSheet.flatten(style) as TextStyle | undefined;
  const kind = letteringKind(flat as TextLook | undefined, inside);
  const extra = kind === 'display' ? display(flat?.fontSize) : kind === 'plain' ? PLAIN : null;
  const within = kind === 'display' ? true : kind === 'plain' ? false : inside;
  // Only a Text with Texts inside it needs to pass the word down.
  const leaf = typeof children === 'string' || typeof children === 'number';
  return (
    <NativeText ref={ref} style={extra ? [style, extra] : style} {...rest}>
      {within === inside || leaf ? (
        children
      ) : (
        <InLettering.Provider value={within}>{children}</InLettering.Provider>
      )}
    </NativeText>
  );
});
