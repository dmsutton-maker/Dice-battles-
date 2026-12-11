import * as THREE from 'three';

/**
 * The free chest, as a real 3D model, drawn to pictures.
 *
 * David, 9 Dec 2026: "Make the chest look more 3d and less AI." The first
 * chest was a flat drawing made of Views: a brown box, two yellow stripes
 * and a question mark. This one is built the way the battlefields are,
 * out of solid pieces under the same kind of light, and photographed:
 * planked wood, a barrel lid on a hinge, brass straps with rivets, a lock
 * plate, and gold inside it.
 *
 * The game shows the pictures (assets/chest/), not the model: a second
 * GL canvas over the Shop for one chest would cost every phone a lot for
 * very little. See README.md for how they are made.
 *
 *   ?open=0..1   how far the lid is up (1 is as far as it goes)
 *   ?empty=1     nothing inside: the chest after it has been opened
 */
const q = new URLSearchParams(location.search);
const OPEN = Math.min(Math.max(Number(q.get('open') ?? 0), 0), 1);
const EMPTY = q.get('empty') === '1';
const SIZE = Number(q.get('size') ?? 720);

const W = 2.2; // across
const H = 1.02; // box height
const D = 1.45; // front to back
const T = 0.09; // wall thickness
const LID_R = D / 2;
const LID_SQUASH = 0.74; // a barrel top, flatter than half a circle
const MAX_LID = (112 * Math.PI) / 180;

/* ── paint ─────────────────────────────────────────────────────── */

/** A seeded dice roll, so the grain is the same every time this is run. */
let seed = 20261209;
const rnd = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 32;
};

/** Planked wood: boards with their own tint, grain, a knot or two, dark joins. */
function woodTexture(boards: number, base: [number, number, number], vertical = false): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d')!;
  const bh = c.height / boards;
  for (let b = 0; b < boards; b++) {
    const tint = 0.86 + rnd() * 0.26;
    const [r, gg, bb] = base.map((v) => Math.min(255, Math.round(v * tint)));
    g.fillStyle = `rgb(${r},${gg},${bb})`;
    g.fillRect(0, b * bh, c.width, bh);
    // Grain: long thin streaks, a little wavy, darker and lighter.
    for (let i = 0; i < 46; i++) {
      const y = b * bh + rnd() * bh;
      const dark = rnd() < 0.7;
      g.strokeStyle = dark ? `rgba(60,30,8,${0.05 + rnd() * 0.12})` : `rgba(255,220,170,${0.04 + rnd() * 0.08})`;
      g.lineWidth = 0.6 + rnd() * 1.6;
      g.beginPath();
      const wob = (rnd() - 0.5) * 6;
      g.moveTo(0, y);
      g.bezierCurveTo(c.width * 0.3, y + wob, c.width * 0.7, y - wob, c.width, y + (rnd() - 0.5) * 3);
      g.stroke();
    }
    // A knot on some boards.
    if (rnd() < 0.55) {
      const kx = 40 + rnd() * (c.width - 80);
      const ky = b * bh + bh * (0.3 + rnd() * 0.4);
      for (let k = 5; k > 0; k--) {
        g.strokeStyle = `rgba(52,26,8,${0.1 + (5 - k) * 0.05})`;
        g.lineWidth = 1.4;
        g.beginPath();
        g.ellipse(kx, ky, k * 4.6, k * 2.1, 0, 0, Math.PI * 2);
        g.stroke();
      }
    }
    // The join between boards: a dark line with a lit edge under it.
    g.fillStyle = 'rgba(38,18,4,0.75)';
    g.fillRect(0, b * bh, c.width, 4);
    g.fillStyle = 'rgba(255,225,180,0.16)';
    g.fillRect(0, b * bh + 4, c.width, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (vertical) {
    t.center.set(0.5, 0.5);
    t.rotation = Math.PI / 2;
  }
  return t;
}

/** A soft round shadow for the chest to stand on. */
function shadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(128, 128, 20, 128, 128, 126);
  grad.addColorStop(0, 'rgba(0,0,0,0.42)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.2)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

const WOOD: [number, number, number] = [176, 108, 52];
const woodFront = new THREE.MeshStandardMaterial({ map: woodTexture(4, WOOD), roughness: 0.82 });
const woodSide = new THREE.MeshStandardMaterial({ map: woodTexture(4, WOOD), roughness: 0.82 });
const woodLidOuter = new THREE.MeshStandardMaterial({ map: woodTexture(6, [168, 100, 46], true), roughness: 0.8 });
const woodDark = new THREE.MeshStandardMaterial({ color: '#4a2d14', roughness: 0.95, side: THREE.DoubleSide });
const brass = new THREE.MeshStandardMaterial({ color: '#f0b429', roughness: 0.34, metalness: 0.75 });
const brassDark = new THREE.MeshStandardMaterial({ color: '#b8801a', roughness: 0.45, metalness: 0.7 });
const iron = new THREE.MeshStandardMaterial({ color: '#2a1d10', roughness: 0.7 });
const coinGold = new THREE.MeshStandardMaterial({
  color: '#ffd23a',
  roughness: 0.28,
  metalness: 0.8,
  emissive: '#a86a00',
  emissiveIntensity: 0.55,
});

/* ── the model ─────────────────────────────────────────────────── */

const scene = new THREE.Scene();
const chest = new THREE.Group();
scene.add(chest);

const box = (w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0, parent: THREE.Object3D = chest) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
};
const rivet = (x: number, y: number, z: number, parent: THREE.Object3D = chest, r = 0.045) => {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), brassDark);
  mesh.position.set(x, y, z);
  parent.add(mesh);
};

// The box: four walls and a floor, so it is really hollow.
box(W, H, T, woodFront, 0, H / 2, D / 2 - T / 2);
box(W, H, T, woodFront, 0, H / 2, -D / 2 + T / 2);
box(T, H, D, woodSide, -W / 2 + T / 2, H / 2, 0);
box(T, H, D, woodSide, W / 2 - T / 2, H / 2, 0);
box(W, T, D, woodDark, 0, T / 2, 0);
// Its lining, darker than the outside.
box(W - T * 2 - 0.01, H - T, 0.012, woodDark, 0, H / 2 + T / 2, D / 2 - T - 0.006);
box(W - T * 2 - 0.01, H - T, 0.012, woodDark, 0, H / 2 + T / 2, -D / 2 + T + 0.006);
box(0.012, H - T, D - T * 2, woodDark, -W / 2 + T + 0.006, H / 2 + T / 2, 0);
box(0.012, H - T, D - T * 2, woodDark, W / 2 - T - 0.006, H / 2 + T / 2, 0);

// Brass: a band round the foot, one round the rim, a cap on each corner.
const B = 0.035; // how far brass stands off the wood
box(W + B * 2, 0.16, D + B * 2, brass, 0, 0.08, 0);
for (const sz of [1, -1]) box(W + B * 2, 0.11, B * 2, brass, 0, H - 0.055, sz * (D / 2));
for (const sx of [1, -1]) box(B * 2, 0.11, D + B * 2, brass, sx * (W / 2), H - 0.055, 0);
for (const sx of [1, -1])
  for (const sz of [1, -1]) box(0.17, H, 0.17, brass, sx * (W / 2 - 0.04), H / 2, sz * (D / 2 - 0.04));
// Two straps up the front and the back, riveted.
const STRAPS = [-0.58, 0.58];
for (const sx of STRAPS) {
  for (const sz of [1, -1]) box(0.2, H, B * 2, brass, sx, H / 2, sz * (D / 2));
  for (const y of [0.3, 0.62]) rivet(sx, y, D / 2 + B + 0.01);
}
for (const sx of [1, -1]) for (const y of [0.3, 0.72]) rivet(sx * (W / 2 - 0.04), y, D / 2 + 0.06);

// The lock plate, with its keyhole.
box(0.4, 0.46, 0.07, brass, 0, H - 0.3, D / 2 + B + 0.03);
const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 18), iron);
hole.rotation.x = Math.PI / 2;
hole.position.set(0, H - 0.26, D / 2 + B + 0.07);
chest.add(hole);
box(0.05, 0.14, 0.02, iron, 0, H - 0.36, D / 2 + B + 0.07);
for (const sx of [1, -1]) for (const sy of [1, -1]) rivet(sx * 0.15, H - 0.3 + sy * 0.17, D / 2 + B + 0.07, chest, 0.028);

// The lid, hung from the back edge of the box so it swings on it.
const hinge = new THREE.Group();
hinge.position.set(0, H, -D / 2);
chest.add(hinge);
const lid = new THREE.Group();
lid.position.set(0, 0, D / 2);
lid.scale.set(1, LID_SQUASH, 1);
hinge.add(lid);

const barrel = (radius: number, length: number, m: THREE.Material, x = 0) => {
  // Half a tube lying along x, its open side down.
  const geo = new THREE.CylinderGeometry(radius, radius, length, 40, 1, true, 0, Math.PI);
  const mesh = new THREE.Mesh(geo, m);
  // A cylinder stands up along y with its half-arc on the +x side; one
  // quarter turn about z lays it along x with the arc on top.
  mesh.rotation.z = Math.PI / 2;
  mesh.position.x = x;
  lid.add(mesh);
  return mesh;
};
barrel(LID_R, W, woodLidOuter);
for (const sx of [1, -1]) {
  // The two ends of the barrel.
  const end = new THREE.Mesh(new THREE.CircleGeometry(LID_R, 40, 0, Math.PI), woodSide);
  end.rotation.y = (sx * Math.PI) / 2;
  end.position.x = sx * (W / 2);
  (end.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  lid.add(end);
  // A brass rim round each end.
  barrel(LID_R + B, B * 2.4, brass, sx * (W / 2));
}
for (const sx of STRAPS) barrel(LID_R + B, 0.2, brass, sx);
// Hollow: a darker skin just inside the barrel, seen when it is open.
barrel(LID_R - 0.02, W - 0.02, woodDark);
// The brass edge the lid shuts on.
for (const sz of [1, -1]) box(W + B * 2, 0.1 / LID_SQUASH, B * 2, brass, 0, 0.05 / LID_SQUASH, sz * (D / 2), lid);
// The hasp that comes down over the lock.
box(0.2, 0.3 / LID_SQUASH, 0.06, brassDark, 0, -0.06 / LID_SQUASH, D / 2 + B + 0.075, lid);
// Rivets along each strap, over the curve.
for (const sx of STRAPS)
  for (const a of [0.42, 0.95, 1.5, 2.05, 2.6]) {
    rivet(sx, Math.sin(a) * (LID_R + B + 0.01), Math.cos(a) * (LID_R + B + 0.01), lid);
  }

hinge.rotation.x = -OPEN * MAX_LID;

// What is inside: a heap of coins, lit from within, or nothing.
if (!EMPTY) {
  const coin = new THREE.CylinderGeometry(0.17, 0.17, 0.045, 22);
  for (let i = 0; i < 70; i++) {
    const m = new THREE.Mesh(coin, coinGold);
    const x = (rnd() - 0.5) * (W - 0.5);
    const z = (rnd() - 0.5) * (D - 0.45);
    // Heaped in the middle.
    const heap = 1 - Math.min(1, Math.hypot(x / (W / 2), z / (D / 2)));
    m.position.set(x, H - 0.3 + heap * 0.36 + rnd() * 0.06, z);
    m.rotation.set((rnd() - 0.5) * 0.9, rnd() * Math.PI, (rnd() - 0.5) * 0.9);
    chest.add(m);
  }
  if (OPEN > 0.05) {
    const glow = new THREE.PointLight('#ffcf5a', 5 * OPEN, 4.5, 1.6);
    glow.position.set(0, H + 0.25, 0.1);
    chest.add(glow);
  }
}

// The floor's only job is the shadow.
const shadow = new THREE.Mesh(
  new THREE.PlaneGeometry(W * 1.75, D * 2.2),
  new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false }),
);
shadow.rotation.x = -Math.PI / 2;
shadow.position.set(0.08, 0.002, 0.12);
scene.add(shadow);

/* ── light and camera ──────────────────────────────────────────── */

scene.add(new THREE.HemisphereLight('#fff3dc', '#5b4a3a', 1.15));
const key = new THREE.DirectionalLight('#fff6e8', 2.5);
key.position.set(-3.2, 6, 4.6);
scene.add(key);
const fill = new THREE.DirectionalLight('#cfe0ff', 0.75);
fill.position.set(5, 2.5, 2.5);
scene.add(fill);
const rim = new THREE.DirectionalLight('#ffe2b0', 0.9);
rim.position.set(1.5, 4, -5);
scene.add(rim);

// A little from the side and a little from above, the way you would look
// at a box on a table. The same view for every frame, so they line up.
chest.rotation.y = -0.42;
const camera = new THREE.PerspectiveCamera(27, 1, 0.1, 100);
camera.position.set(0.12, 4.4, 8.0);
camera.lookAt(0.12, 1.12, -0.1);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(SIZE, SIZE);
renderer.setClearColor(0x000000, 0);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.style.margin = '0';
document.body.style.background = 'transparent';
document.body.appendChild(renderer.domElement);
renderer.render(scene, camera);

// Where the coins should fly from: the middle of the open mouth, as a
// share of the picture. shoot.js prints it for src/ui/ChestArt.tsx.
const mouth = new THREE.Vector3(0, H + 0.1, 0.05).applyEuler(new THREE.Euler(0, chest.rotation.y, 0)).project(camera);
(window as unknown as { __mouth: number[] }).__mouth = [(mouth.x + 1) / 2, (1 - mouth.y) / 2];
(window as unknown as { __ready: boolean }).__ready = true;
