/**
 * The shelf card of an event gem die (24 Dec 2026): a soft four-point
 * glint in the middle of the stone, in the stone's own light, the thing
 * the dice throw off as they roll. It has no up or down, so the card's
 * upside-down rows do not matter.
 */

const SIZE = 64;
const HALF = SIZE / 2;

function hex(c: string): [number, number, number] {
  const n = parseInt(c.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function paintGemCard(card: number[], ink: string): void {
  const [r, g, b] = hex(ink);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const dx = Math.abs(x + 0.5 - HALF);
      const dy = Math.abs(y + 0.5 - HALF);
      // A four-point star: bright along both axes, thin at the corners.
      const arm = Math.max(0, 1 - (dx * dy) / 22) * Math.max(0, 1 - Math.max(dx, dy) / 18);
      const core = Math.max(0, 1 - Math.hypot(dx, dy) / 6);
      const k = Math.min(1, arm * 0.85 + core * 0.6);
      if (k <= 0) continue;
      const i = (y * SIZE + x) * 3;
      card[i] = Math.round(card[i] + (r - card[i]) * k);
      card[i + 1] = Math.round(card[i + 1] + (g - card[i + 1]) * k);
      card[i + 2] = Math.round(card[i + 2] + (b - card[i + 2]) * k);
    }
  }
}
