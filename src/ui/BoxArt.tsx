import React from 'react';
import { Image } from 'react-native';
import type { BoxId } from '../game/mysteryBox';

/**
 * A Mystery Box: a real 3D model, photographed, like the free chest
 * (ChestArt.tsx). Built in tools/chest-art/boxes.ts and drawn to one
 * picture each in assets/boxes/, under the chest's own light so the two
 * sit on one table. Wooden, Silver, Golden: told apart by what they are
 * made of, not by a color alone.
 */
const PICTURES: Record<BoxId, number> = {
  wooden: require('../../assets/boxes/box-wooden.png'),
  silver: require('../../assets/boxes/box-silver.png'),
  golden: require('../../assets/boxes/box-golden.png'),
};

export function BoxArt({ box, size }: { box: BoxId; size: number }) {
  return (
    <Image
      source={PICTURES[box]}
      style={{ width: size, height: size }}
      fadeDuration={0}
      accessibilityIgnoresInvertColors
    />
  );
}
