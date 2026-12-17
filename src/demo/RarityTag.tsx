import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../ui/Text';
import { RARITY_INFO, Rarity } from '../game/rarity';

/**
 * How rare a die or battlefield is, as a small tag: the WORD on its
 * color (rarity.ts). Always the word. The color is a second cue and
 * never the only one, so the tag reads the same to a colorblind player,
 * and none of the four colors is a die face color.
 */
export function RarityTag({ rarity, dim = false }: { rarity: Rarity; dim?: boolean }) {
  const info = RARITY_INFO[rarity];
  return (
    <View style={[styles.tag, { backgroundColor: info.color }, dim && styles.dim]}>
      <Text style={[styles.word, { color: info.ink }]} maxFontSizeMultiplier={1.2} numberOfLines={1}>
        {info.name.toUpperCase()}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tag: {
    alignSelf: 'center',
    marginTop: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 7,
  },
  // On a grayed card in the Index: still the word, a little quieter.
  dim: { opacity: 0.75 },
  word: { fontSize: 9.5, fontWeight: '900', letterSpacing: 0.5 },
});
