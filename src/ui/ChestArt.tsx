import React from 'react';
import { Image, StyleSheet, View } from 'react-native';

/**
 * The free chest: a real 3D model, photographed.
 *
 * David, 9 Dec 2026: "Make the chest look more 3d and less AI." The first
 * chest was a flat drawing made of Views, a brown box with two yellow
 * stripes and a question mark, which is what every generated "mystery
 * box" looks like. This one is built the way the battlefields are
 * (tools/chest-art: planked wood, a barrel lid on a hinge, brass straps
 * and rivets, a lock plate, gold inside) and drawn to six pictures from
 * one fixed view, so they line up exactly:
 *
 *   0          shut
 *   1, 2, 3    the lid on its way up
 *   4          open, full of gold
 *   'empty'    open, after it has been emptied
 *
 * Pictures and not a live model: a second GL canvas over the Shop for
 * one chest would cost every phone a good deal for very little.
 */
const FRAMES = [
  require('../../assets/chest/chest-0.png'),
  require('../../assets/chest/chest-1.png'),
  require('../../assets/chest/chest-2.png'),
  require('../../assets/chest/chest-3.png'),
  require('../../assets/chest/chest-4.png'),
];
const EMPTY = require('../../assets/chest/chest-empty.png');

/** The last step of opening. */
export const CHEST_OPEN = FRAMES.length - 1;

/**
 * Where things are in the picture, as shares of its width and height
 * (tools/chest-art/shoot.js prints the first; the second is the middle
 * of the shut chest's outline). The picture is square and the chest sits
 * low in it, to leave room above for the lid to swing up.
 */
export const CHEST_MOUTH = { x: 0.466, y: 0.513 };
export const CHEST_BODY = { x: 0.49, y: 0.666 };

export type ChestFrame = number | 'empty';

export function ChestArt({
  size,
  frame = 0,
  ready = false,
}: {
  /** The side of the (square) picture, not of the chest in it. */
  size: number;
  frame?: ChestFrame;
  /**
   * Keep every step of the opening drawn, one on top of the other with
   * only the current one showing, so stepping through them never waits
   * for a picture to be read off the disk. For the chest being opened.
   */
  ready?: boolean;
}) {
  const box = { width: size, height: size };
  if (frame === 'empty' || !ready) {
    return (
      <Image
        source={frame === 'empty' ? EMPTY : FRAMES[frame]}
        style={box}
        fadeDuration={0}
        accessibilityIgnoresInvertColors
      />
    );
  }
  return (
    <View style={box}>
      {FRAMES.map((source, i) => (
        <Image
          key={i}
          source={source}
          style={[styles.layer, box, { opacity: i === frame ? 1 : 0 }]}
          fadeDuration={0}
          accessibilityIgnoresInvertColors
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { position: 'absolute', left: 0, top: 0 },
});
