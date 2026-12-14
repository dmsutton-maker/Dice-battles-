import React from 'react';
import { Image } from 'react-native';
import type { BoxId } from '../game/mysteryBox';

/**
 * A Mystery Box: a real 3D model, photographed, like the free chest
 * (ChestArt.tsx). Built in tools/chest-art/boxes.ts and drawn to one
 * picture each in assets/boxes/, under the chest's own light so the two
 * sit on one table. Wood, Silver, Gold: told apart by what they are
 * made of, not by a color alone.
 */
const PICTURES: Record<BoxId, number> = {
  wooden: require('../../assets/boxes/box-wooden.png'),
  silver: require('../../assets/boxes/box-silver.png'),
  golden: require('../../assets/boxes/box-golden.png'),
};

/**
 * The same box from the same view with its lid popped and light inside:
 * the second picture of the opening (David, 14 Dec 2026: "they should
 * have an opening animation"). Drawn over the shut one, it lines up.
 */
const OPEN: Record<BoxId, number> = {
  wooden: require('../../assets/boxes/box-wooden-open.png'),
  silver: require('../../assets/boxes/box-silver-open.png'),
  golden: require('../../assets/boxes/box-golden-open.png'),
};

/**
 * Where things are in the picture, as shares of its side: the middle of
 * the box, and the middle of its open top, where the light comes from.
 */
export const BOX_BODY = { x: 0.5, y: 0.55 };
export const BOX_MOUTH = { x: 0.51, y: 0.38 };

export function BoxArt({ box, size, open = false }: { box: BoxId; size: number; open?: boolean }) {
  return (
    <Image
      source={(open ? OPEN : PICTURES)[box]}
      style={{ width: size, height: size }}
      fadeDuration={0}
      accessibilityIgnoresInvertColors
    />
  );
}
