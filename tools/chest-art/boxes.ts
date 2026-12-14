import * as THREE from 'three';

/**
 * The three Mystery Boxes, as real 3D models drawn to pictures.
 *
 * Made the way the free chest is (entry.ts), for the reason it is:
 * David, 9 Dec 2026, "Make the chest look more 3d and less AI." A box is
 * a square casket with a stepped lid, bands on its edges, feet, and a
 * round badge with a star on the front. No question mark: that is what
 * every generated "mystery box" has.
 *
 *   ?box=wooden   planks and dark iron
 *   ?box=silver   silver panels and blue steel
 *   ?box=golden   gold panels and berry enamel
 *
 *   &lid=open     the same box with its lid popped up and light inside:
 *                 the second picture of each, for the moment it opens
 *                 (David, 14 Dec 2026: "they should have an opening
 *                 animation")
 *
 * The game shows the pictures (assets/boxes/), not the models. See
 * README.md for how they are made.
 */
const q = new URLSearchParams(location.search);
const KIND = (q.get('box') ?? 'wooden') as 'wooden' | 'silver' | 'golden';
const SIZE = Number(q.get('size') ?? 720);
const OPEN = q.get('lid') === 'open';

let seed = 20261214;
const rnd = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 32;
};

/** Planked wood, as on the chest: boards, grain, dark joins. */
function woodTexture(boards: number, base: [number, number, number]): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  const bh = c.height / boards;
  for (let b = 0; b < boards; b++) {
    const tint = 0.86 + rnd() * 0.26;
    const [r, gg, bb] = base.map((v) => Math.min(255, Math.round(v * tint)));
    g.fillStyle = `rgb(${r},${gg},${bb})`;
    g.fillRect(0, b * bh, c.width, bh);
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
    g.fillStyle = 'rgba(38,18,4,0.75)';
    g.fillRect(0, b * bh, c.width, 4);
    g.fillStyle = 'rgba(255,225,180,0.16)';
    g.fillRect(0, b * bh + 4, c.width, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Brushed metal: fine streaks one way, so a flat panel is not a flat color. */
function brushedTexture(base: [number, number, number]): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = `rgb(${base.join(',')})`;
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 900; i++) {
    const y = rnd() * 512;
    g.strokeStyle = rnd() < 0.5 ? `rgba(255,255,255,${0.03 + rnd() * 0.07})` : `rgba(0,0,0,${0.02 + rnd() * 0.05})`;
    g.lineWidth = 0.5 + rnd() * 1.2;
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(512, y + (rnd() - 0.5) * 4);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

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

const LOOKS = {
  wooden: {
    panel: () => new THREE.MeshStandardMaterial({ map: woodTexture(4, [176, 108, 52]), roughness: 0.82 }),
    lid: () => new THREE.MeshStandardMaterial({ map: woodTexture(5, [164, 98, 46]), roughness: 0.8 }),
    trim: new THREE.MeshStandardMaterial({ color: '#4b4f5c', roughness: 0.5, metalness: 0.32 }),
    stud: new THREE.MeshStandardMaterial({ color: '#2f323c', roughness: 0.55, metalness: 0.32 }),
    badge: new THREE.MeshStandardMaterial({ color: '#5c606e', roughness: 0.42, metalness: 0.32 }),
    star: new THREE.MeshStandardMaterial({ color: '#e8d9b0', roughness: 0.4, metalness: 0.3 }),
  },
  silver: {
    panel: () => new THREE.MeshStandardMaterial({ map: brushedTexture([214, 223, 236]), roughness: 0.36, metalness: 0.32 }),
    lid: () => new THREE.MeshStandardMaterial({ map: brushedTexture([226, 233, 243]), roughness: 0.34, metalness: 0.32 }),
    trim: new THREE.MeshStandardMaterial({ color: '#3f5f96', roughness: 0.4, metalness: 0.32 }),
    stud: new THREE.MeshStandardMaterial({ color: '#f4f7fb', roughness: 0.25, metalness: 0.32 }),
    badge: new THREE.MeshStandardMaterial({ color: '#2f4a7c', roughness: 0.38, metalness: 0.32 }),
    star: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.25, metalness: 0.32 }),
  },
  golden: {
    panel: () => new THREE.MeshStandardMaterial({ map: brushedTexture([255, 200, 44]), roughness: 0.3, metalness: 0.32 }),
    lid: () => new THREE.MeshStandardMaterial({ map: brushedTexture([255, 212, 70]), roughness: 0.28, metalness: 0.32 }),
    trim: new THREE.MeshStandardMaterial({ color: '#8f1d5c', roughness: 0.38, metalness: 0.35 }),
    stud: new THREE.MeshStandardMaterial({ color: '#fff0b8', roughness: 0.22, metalness: 0.32 }),
    badge: new THREE.MeshStandardMaterial({ color: '#7a174e', roughness: 0.34, metalness: 0.35 }),
    star: new THREE.MeshStandardMaterial({ color: '#ffe27a', roughness: 0.2, metalness: 0.32, emissive: '#a86a00', emissiveIntensity: 0.35 }),
  },
} as const;
const look = LOOKS[KIND] ?? LOOKS.wooden;

const W = 1.6; // across and front to back: it is square
const H = 1.05; // the box under the lid
const B = 0.04; // how far the bands stand off the panels

const scene = new THREE.Scene();
const model = new THREE.Group();
scene.add(model);
// What box() and stud() add to: the model, or the lid while it is built.
let into: THREE.Group = model;

const box = (w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z);
  into.add(mesh);
  return mesh;
};
const stud = (x: number, y: number, z: number, r = 0.05) => {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), look.stud);
  mesh.position.set(x, y, z);
  into.add(mesh);
};

const FOOT = 0.1;
// Four feet, so it stands off the table.
for (const sx of [1, -1]) for (const sz of [1, -1]) box(0.28, FOOT, 0.28, look.trim, sx * (W / 2 - 0.12), FOOT / 2, sz * (W / 2 - 0.12));
// The body.
box(W, H, W, look.panel(), 0, FOOT + H / 2, 0);
// A band round the foot and one round the rim, and a post on each corner.
box(W + B * 2, 0.14, W + B * 2, look.trim, 0, FOOT + 0.07, 0);
box(W + B * 2, 0.12, W + B * 2, look.trim, 0, FOOT + H - 0.06, 0);
for (const sx of [1, -1])
  for (const sz of [1, -1]) {
    box(0.16, H, 0.16, look.trim, sx * (W / 2 - 0.04), FOOT + H / 2, sz * (W / 2 - 0.04));
    for (const y of [0.3, 0.78]) {
      stud(sx * (W / 2 - 0.04), FOOT + y, sz * (W / 2 + 0.05));
      stud(sx * (W / 2 + 0.05), FOOT + y, sz * (W / 2 - 0.04));
    }
  }

// The lid: a slab that overhangs, a smaller one on it, and a knob. Its
// own group, standing on the rim, so the open picture can lift it.
const LID_Y = FOOT + H;
const lid = new THREE.Group();
lid.position.y = LID_Y;
model.add(lid);
into = lid;
box(W + 0.16, 0.2, W + 0.16, look.lid(), 0, 0.1, 0);
box(W + 0.2, 0.07, W + 0.2, look.trim, 0, 0.035, 0);
box(W - 0.3, 0.14, W - 0.3, look.lid(), 0, 0.27, 0);
box(W - 0.26, 0.05, W - 0.26, look.trim, 0, 0.215, 0);
const knob = new THREE.Mesh(new THREE.SphereGeometry(0.13, 24, 16), look.stud);
knob.scale.y = 0.7;
knob.position.set(0, 0.4, 0);
lid.add(knob);
for (const sx of [1, -1]) for (const sz of [1, -1]) stud(sx * (W / 2 - 0.02), 0.21, sz * (W / 2 - 0.02), 0.045);
into = model;

if (OPEN) {
  // Popped: up off the rim and tipped back a little, a corner leading.
  lid.position.y = LID_Y + 0.5;
  lid.rotation.set(-0.3, 0, 0.14);
  // What shows under it: the dark inside of the rim, and a light in it.
  box(W - 0.12, 0.02, W - 0.12, new THREE.MeshStandardMaterial({ color: '#2a1d12', roughness: 1 }), 0, LID_Y + 0.011, 0);
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const light = g.createRadialGradient(128, 128, 8, 128, 128, 128);
  light.addColorStop(0, 'rgba(255,255,255,1)');
  light.addColorStop(0.45, 'rgba(255,244,190,1)');
  light.addColorStop(1, 'rgba(255,214,110,0.9)');
  g.fillStyle = light;
  g.fillRect(0, 0, 256, 256);
  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(W - 0.26, W - 0.26),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), toneMapped: false }),
  );
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = LID_Y + 0.024;
  model.add(glow);
}

// The badge on the front, and on the side that shows: a disc with a star.
function star(points: number, outer: number, inner: number): THREE.Shape {
  const s = new THREE.Shape();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i / (points * 2)) * Math.PI * 2 + Math.PI / 2;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  s.closePath();
  return s;
}
function badge(turn: number) {
  const g = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.07, 40), look.badge);
  disc.rotation.x = Math.PI / 2;
  g.add(disc);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.035, 12, 40), look.stud);
  ring.position.z = 0.03;
  g.add(ring);
  const starMesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(star(5, 0.25, 0.105), { depth: 0.05, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 }),
    look.star,
  );
  starMesh.position.z = 0.03;
  g.add(starMesh);
  g.position.set(Math.sin(turn) * (W / 2 + 0.03), FOOT + H / 2 + 0.02, Math.cos(turn) * (W / 2 + 0.03));
  g.rotation.y = turn;
  model.add(g);
}
badge(0);
badge(-Math.PI / 2);

const shadow = new THREE.Mesh(
  new THREE.PlaneGeometry(W * 2.3, W * 2.3),
  new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false }),
);
shadow.rotation.x = -Math.PI / 2;
shadow.position.set(0.08, 0.002, 0.12);
scene.add(shadow);

// The chest's own light, so the boxes and the chest sit on one table.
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

model.rotation.y = 0.5;
const camera = new THREE.PerspectiveCamera(21, 1, 0.1, 100);
camera.position.set(0, 4.3, 7.6);
camera.lookAt(0, 0.72, 0);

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
(window as unknown as { __ready: boolean }).__ready = true;
