import * as THREE from 'three';
import {
  FIGURE_RADIUS,
  RETREAT_POST_XS,
  RETREAT_POST_Z,
  RETREAT_XS,
  RETREAT_Z,
} from '../game/stations';
import { TUNING } from '../game/tuning';

/**
 * Auto-frames the camera so the whole arena fits the actual screen.
 *
 * The scene has a fixed footprint but phones have wildly different aspect
 * ratios (iPhone SE 16:9, modern iPhones ~19.5:9, iPads 4:3). A hardcoded
 * camera either crops the arena on tall screens or wastes space on wide
 * ones. Instead we keep a fixed viewing direction and binary-search the
 * camera distance until every "must be visible" point projects inside
 * screen margins.
 *
 * Exported `cameraBase` is the fitted position — the camera-shake effect
 * offsets from it and returns to it.
 */
export const cameraBase = new THREE.Vector3(0, 10.5, 5.6);

/**
 * Viewing direction: near top-down with a slight tilt toward the player.
 * Kept small on purpose — a stronger tilt makes the near wall loom large in
 * perspective and eat the bottom of the screen.
 */
const TILT_DEGREES = 17;
const DIR = new THREE.Vector3(
  0,
  Math.cos(THREE.MathUtils.degToRad(TILT_DEGREES)),
  Math.sin(THREE.MathUtils.degToRad(TILT_DEGREES)),
).normalize();

const TARGET = new THREE.Vector3(0, 0.3, -0.1);

interface FitPoint {
  point: THREE.Vector3;
  /** Max |ndc.x|; > 1 allows decorative bleed off the sides. */
  marginX: number;
  /** Max ndc.y — keeps the far battlement below the HUD text. */
  topLimit: number;
  /** Min ndc.y. */
  bottomLimit: number;
}

function buildFitPoints(): FitPoint[] {
  const { innerWidth, innerDepth, wallHeight, wallThickness } = TUNING.tray;
  const halfW = innerWidth / 2;
  const halfD = innerDepth / 2;
  const outerX = halfW + wallThickness;
  const outerZ = halfD + wallThickness;
  const towerReach = 0.7; // tower radius + roof overhang beyond its center
  const figureTop = wallHeight + 0.24 + 0.95; // prisoner head incl. bounce

  const points: FitPoint[] = [];
  const add = (
    x: number,
    y: number,
    z: number,
    marginX: number,
    topLimit: number,
    bottomLimit = -0.97,
  ) => {
    points.push({
      point: new THREE.Vector3(x, y, z),
      marginX,
      topLimit,
      bottomLimit,
    });
  };

  // Inner playfield corners — where dice can actually roll — must always be
  // fully on screen.
  add(-halfW, 0, -halfD, 0.96, 0.8);
  add(halfW, 0, -halfD, 0.96, 0.8);
  add(-halfW, 0, halfD, 0.96, 0.8, -0.98);
  add(halfW, 0, halfD, 0.96, 0.8, -0.98);

  // Outer floor corners — slight corner bleed is fine.
  add(-outerX, 0, -outerZ, 1.05, 0.8);
  add(outerX, 0, -outerZ, 1.05, 0.8);
  add(-outerX, 0, outerZ, 1.05, 0.8, -1.05);
  add(outerX, 0, outerZ, 1.05, 0.8, -1.05);

  // Jail pen behind the far wall — prisoners' heads and the far bars must be
  // on screen, clear of the small top title.
  const pen = TUNING.prison;
  const penFarZ = -(halfD + wallThickness + pen.depth);
  const penHeadTop = pen.platformHeight + 0.95;
  add(-(pen.innerWidth / 2 - 0.3), penHeadTop, penFarZ + pen.depth / 2, 0.94, 0.78);
  add(pen.innerWidth / 2 - 0.3, penHeadTop, penFarZ + pen.depth / 2, 0.94, 0.78);
  add(0, pen.platformHeight + pen.barHeight + 0.15, penFarZ, 0.96, 0.82);

  // Freedom retreat on the player's side. The figures are what matter, so
  // each outermost one is framed by its EDGES, not its centre — framing the
  // centre let the outer figures clip off the sides of the screen.
  const outerRetreat = RETREAT_XS[RETREAT_XS.length - 1];
  for (const side of [-1, 1]) {
    const centre = side * outerRetreat;
    add(centre - FIGURE_RADIUS, 1.05, RETREAT_Z, 0.95, 0.9, -0.93);
    add(centre + FIGURE_RADIUS, 1.05, RETREAT_Z, 0.95, 0.9, -0.93);
  }
  // Parasol / beacon tops, allowed a little bleed at the sides.
  for (const x of RETREAT_POST_XS) {
    add(x, 1.9, RETREAT_POST_Z, 1.02, 0.9, -0.95);
  }

  // Captured prisoners paraded on the far battlement (Skirmish/Color War).
  add(-2.5, wallHeight + 1.2, -(halfD + wallThickness / 2), 0.94, 0.8);
  add(2.5, wallHeight + 1.2, -(halfD + wallThickness / 2), 0.94, 0.8);

  // Near wall top edge — must clear the bottom of the screen.
  add(0, wallHeight + 0.3, outerZ, 0.97, 0.9, -0.96);

  // Far corner towers — decorative, allowed to bleed slightly off the sides.
  const towerTop = wallHeight + 1.2;
  add(-(outerX + towerReach), towerTop, -outerZ, 1.06, 0.85);
  add(outerX + towerReach, towerTop, -outerZ, 1.06, 0.85);
  // Near towers sit close to the camera and act as foreground framing —
  // let them crop freely at the sides/bottom rather than force a pullback.
  add(-(outerX + towerReach), towerTop, outerZ, 1.8, 0.95, -1.4);
  add(outerX + towerReach, towerTop, outerZ, 1.8, 0.95, -1.4);

  // Rescue-flight arc peak — may pass near the HUD but never off screen.
  add(-1.4, 4.4, -1.2, 0.97, 0.98);
  add(1.4, 4.4, -1.2, 0.97, 0.98);

  return points;
}

const scratch = new THREE.Vector3();

/**
 * Position `camera` so all fit points are inside their margins for the given
 * viewport aspect ratio. Call on mount and whenever the viewport changes.
 */
export function fitCamera(camera: THREE.PerspectiveCamera, aspect: number): void {
  // The home screen slides the picture down (menuCamera); a battle does not.
  camera.clearViewOffset();
  // Longer lens = flatter, board-game look; slightly wider on narrow screens.
  camera.fov = aspect < 0.65 ? 46 : 40;
  camera.aspect = aspect;
  camera.updateProjectionMatrix();

  const points = buildFitPoints();

  const fitsAt = (dist: number): boolean => {
    camera.position.copy(TARGET).addScaledVector(DIR, dist);
    camera.lookAt(TARGET);
    camera.updateMatrixWorld(true);
    return points.every((fp) => {
      scratch.copy(fp.point).project(camera);
      return (
        Math.abs(scratch.x) <= fp.marginX &&
        scratch.y <= fp.topLimit &&
        scratch.y >= fp.bottomLimit
      );
    });
  };

  // Binary search the smallest distance where everything fits (fit is
  // monotonic: pulling back always shrinks the projection toward center).
  let lo = 5;
  let hi = 45;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (fitsAt(mid)) {
      hi = mid;
    } else {
      lo = mid;
    }
  }

  const dist = fitsAt(hi) ? hi : 45;
  camera.position.copy(TARGET).addScaledVector(DIR, dist);
  camera.lookAt(TARGET);
  camera.updateMatrixWorld(true);
  cameraBase.copy(camera.position);
}

/**
 * The camera for the board BEHIND THE HOME SCREEN.
 *
 * The same fitted view as a battle, so every battlefield is seen from
 * the angle it was built for, moved DOWN the screen. The home menu
 * covers the lower half and the game's name sits under the trophy pill,
 * so the jail and the far end of the courtyard, which are what is left
 * showing, are slid down clear of the name. Done with a view offset
 * (the picture is shifted, the camera does not move), which is why
 * `cameraBase` and the shake that reads it need to know nothing about
 * it. See src/demo/HomeMenu.tsx for what covers the rest.
 */
export function menuCamera(camera: THREE.PerspectiveCamera, aspect: number): void {
  fitCamera(camera, aspect);
  // In screen heights: the full view is `aspect` wide and 1 tall (three
  // takes the camera's aspect from these two, so they must keep it), and
  // the window onto it starts `viewDown` above its top edge.
  camera.setViewOffset(aspect, 1, 0, -TUNING.menuScene.viewDown, aspect, 1);
  camera.updateProjectionMatrix();
}
