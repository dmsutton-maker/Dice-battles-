import React, { useMemo } from 'react';
import { useSceneryTick } from './sceneryClock';

/** Lotus Pond's life (skeleton). */
export function LotusLife() {
  const tick = useMemo(() => (t: number) => void t, []);
  useSceneryTick(tick);
  return <group />;
}
