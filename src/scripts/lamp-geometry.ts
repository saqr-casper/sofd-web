import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * A cordless LED curing lamp in the manner of the COXO DB686 Swift, built from numbers rather
 * than a model file: nothing to download, sharp at any size. Units are centimetres; the lamp
 * stands on y, its display faces +z, the bottom of its base at y = -12.
 *
 *   head    — the small LED head at the tip, pivoting on the neck
 *   neck    — the stainless steel shaft, bent forward at the top
 *   body    — the white handle, slightly curved, with the display panel
 *   battery — slides out of the bottom of the handle
 *   base    — the charging cradle
 */

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** A lathe through exact points (dense where it must be smooth), its seam welded. */
function lathe(points: [number, number][], segments: number) {
  return weld(new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(Math.max(0, r), y)), segments));
}

function weld(g: THREE.BufferGeometry) {
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  const m = mergeVertices(g, 1e-4);
  m.computeVertexNormals();
  return m;
}

/** Samples a smooth curve through [r, y] knots, from the first knot to the last. */
function spline(knots: [number, number][], n: number): [number, number][] {
  const c = new THREE.SplineCurve(knots.map(([r, y]) => new THREE.Vector2(r, y)));
  return c.getPoints(n).map((p) => [p.x, p.y]);
}

/** A rounded corner from a to b around the corner point c (quadratic), for crisp but soft edges. */
function corner(a: [number, number], c: [number, number], b: [number, number], n = 6): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const u = 1 - t;
    out.push([u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]);
  }
  return out;
}

// ---------------------------------------------------------------- body

export const BODY = { bottom: -10.56, top: 2.42, holeTop: -6.2, holeR: 0.99 };
/** The handle's front-to-back squash and its gentle forward curve. */
const SZ = 0.88;
export const bend = (y: number) => 0.42 * (1 - ((y + 4) / 7.2) ** 2);

const bodyKnots: [number, number][] = [
  [1.16, -10.4],
  [1.25, -9.4],
  [1.31, -7.2],
  [1.33, -4.6],
  [1.27, -2.0],
  [1.12, 0.2],
  [0.99, 1.5],
  [0.93, 2.3],
];
const bodyWall = spline(bodyKnots, 90);
/** Outer radius of the handle at height y (before the squash). */
export function bodyR(y: number) {
  if (y <= bodyWall[0][1]) return bodyWall[0][0];
  for (let i = 1; i < bodyWall.length; i++) {
    const [r1, y1] = bodyWall[i];
    if (y <= y1) {
      const [r0, y0] = bodyWall[i - 1];
      return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
    }
  }
  return bodyWall[bodyWall.length - 1][0];
}

/** A point on the handle's surface: angle 0 is the front (+z), positive angles turn towards +x. */
export function onBody(y: number, a: number, lift = 0) {
  const r = bodyR(y) + lift;
  return new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r * SZ + bend(y));
}

export function bodyGeometry(q: number) {
  const profile: [number, number][] = [
    [0, BODY.holeTop],
    [BODY.holeR, BODY.holeTop],
    [BODY.holeR, -10.46],
    ...corner([BODY.holeR, -10.46], [BODY.holeR, BODY.bottom], [1.06, BODY.bottom], 4),
    ...corner([1.06, BODY.bottom], [1.16, BODY.bottom], [1.16, -10.4], 5).slice(1),
    ...bodyWall.slice(1),
    ...corner([0.93, 2.3], [0.92, 2.42], [0.8, 2.42], 4).slice(1),
    [0, 2.42],
  ];
  const g = lathe(profile, Math.round(140 * q));
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    p.setZ(i, p.getZ(i) * SZ + bend(y));
  }
  g.computeVertexNormals();
  return g;
}

/**
 * A thin skin that follows the handle's front: the display panel, its glass and the button.
 * `half(t)` gives the half-width (as an arc length) at t = 0 (bottom) → 1 (top).
 */
function skin(y0: number, y1: number, half: (t: number) => number, lift: number, segU: number, segV: number, centre = 0) {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const maxW = Math.max(...Array.from({ length: 21 }, (_, i) => half(i / 20)));
  for (let j = 0; j <= segV; j++) {
    const t = j / segV;
    const y = y0 + (y1 - y0) * t;
    const w = half(t);
    for (let i = 0; i <= segU; i++) {
      const s = -w + (2 * w * i) / segU;
      const r = bodyR(y);
      const p = onBody(y, centre + s / r, lift);
      pos.push(p.x, p.y, p.z);
      uv.push(0.5 + s / (2 * maxW), t);
    }
  }
  for (let j = 0; j < segV; j++) {
    for (let i = 0; i < segU; i++) {
      const a = j * (segU + 1) + i;
      const b = a + 1;
      const c = a + segU + 1;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Half-width of a stadium (a long shape with round ends) of length L and half-width W. */
const stadium = (L: number, W: number) => (t: number) => {
  const d = Math.max(0, Math.abs(t - 0.5) * L - (L / 2 - W));
  return W * Math.sqrt(Math.max(0, 1 - (d / W) ** 2)) + 1e-4;
};

export const PANEL = { y0: -3.0, y1: 2.0 };
export const DISPLAY = { y0: -2.35, y1: 0.75, w: 0.43 };
export const BUTTON = { y: 1.38, r: 0.27 };

export function panelGeometry(q: number) {
  return skin(PANEL.y0, PANEL.y1, stadium(PANEL.y1 - PANEL.y0, 0.66), 0.022, Math.round(18 * q), Math.round(90 * q));
}
export function displayGeometry(q: number) {
  return skin(DISPLAY.y0, DISPLAY.y1, stadium(DISPLAY.y1 - DISPLAY.y0, DISPLAY.w), 0.045, Math.round(14 * q), Math.round(70 * q));
}
export function buttonGeometry(q: number) {
  // A domed round button: a disc that rises towards its middle.
  const { y, r } = BUTTON;
  const g = skin(y - r, y + r, (t) => r * Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2)) + 1e-4, 0.05, Math.round(14 * q), Math.round(16 * q));
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const c = onBody(y, 0);
    const d = Math.hypot(v.x - c.x, v.y - c.y) / r;
    v.z += 0.06 * Math.max(0, 1 - d * d);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

/** The display: a black glass with the curing time lit in blue, like the real one ("5" seconds). */
export function displayTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 640;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, c.width, c.height);
  g.translate(c.width / 2, c.height / 2);
  // The text runs along the handle, as on the lamp.
  g.rotate(-Math.PI / 2);
  g.fillStyle = '#9fdcff';
  g.shadowColor = '#3aa6ff';
  g.shadowBlur = 18;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '700 150px "Inter Tight Variable", "Inter Variable", system-ui, sans-serif';
  g.fillText('5', -40, 0);
  g.font = '600 54px "Inter Variable", system-ui, sans-serif';
  g.fillText('S', 70, 30);
  g.globalAlpha = 0.55;
  g.fillRect(-230, -92, 70, 14);
  g.fillRect(-230, 78, 70, 14);
  g.fillRect(170, -92, 60, 14);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// ---------------------------------------------------------------- neck and head

/** The neck's centre line: straight up from the handle, then bent forward to the head. */
export const neckCurve = new THREE.CatmullRomCurve3(
  [
    new THREE.Vector3(0, 2.1, bend(2.1)),
    new THREE.Vector3(0, 5.4, 0.06),
    new THREE.Vector3(0, 8.5, 0.0),
    new THREE.Vector3(0, 10.15, 0.32),
    new THREE.Vector3(0, 10.9, 1.12),
  ],
  false,
  'centripetal',
);
/** Where the neck ends, which way it points there, and which way the light comes out. */
export const TIP = (() => {
  const end = neckCurve.getPoint(1);
  const tan = neckCurve.getTangent(1).normalize();
  // Perpendicular to the neck, in its plane, on the inside of the bend: down and forward.
  const lens = new THREE.Vector3(0, -tan.z, tan.y).normalize();
  if (lens.y > 0) lens.negate();
  return { end, tan, lens };
})();

const neckR = (u: number) => 0.6 - 0.24 * smooth(0.02, 0.92, u) + 0.07 * (1 - smooth(0, 0.035, u));

/** A tube along the curve whose radius changes along it (THREE.TubeGeometry keeps one radius). */
export function neckGeometry(q: number) {
  const segU = Math.round(56 * q);
  const segV = Math.round(160 * q);
  const frames = neckCurve.computeFrenetFrames(segV, false);
  const pos: number[] = [];
  const idx: number[] = [];
  const P = new THREE.Vector3();
  for (let j = 0; j <= segV; j++) {
    const u = j / segV;
    neckCurve.getPointAt(u, P);
    const N = frames.normals[j];
    const B = frames.binormals[j];
    const r = neckR(u);
    for (let i = 0; i < segU; i++) {
      const a = (i / segU) * Math.PI * 2;
      pos.push(P.x + r * (Math.cos(a) * N.x + Math.sin(a) * B.x), P.y + r * (Math.cos(a) * N.y + Math.sin(a) * B.y), P.z + r * (Math.cos(a) * N.z + Math.sin(a) * B.z));
    }
  }
  // Close the bottom end (it sits inside the collar) and keep the seam shared.
  for (let j = 0; j < segV; j++) {
    for (let i = 0; i < segU; i++) {
      const a = j * segU + i;
      const b = j * segU + ((i + 1) % segU);
      const c = a + segU;
      const d = b + segU;
      idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // Faces point outwards whichever way the frames turned.
  const n = g.getAttribute('normal') as THREE.BufferAttribute;
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  const c0 = neckCurve.getPointAt(0.5);
  const v = new THREE.Vector3(p.getX(segU * (segV >> 1)), p.getY(segU * (segV >> 1)), p.getZ(segU * (segV >> 1))).sub(c0);
  if (v.dot(new THREE.Vector3(n.getX(segU * (segV >> 1)), n.getY(segU * (segV >> 1)), n.getZ(segU * (segV >> 1)))) < 0) {
    const ix = g.getIndex()!;
    for (let k = 0; k < ix.count; k += 3) {
      const t = ix.getX(k + 1);
      ix.setX(k + 1, ix.getX(k + 2));
      ix.setX(k + 2, t);
    }
    g.computeVertexNormals();
  }
  return g;
}

/** The metal collar where the neck leaves the handle. */
export function collarGeometry(q: number) {
  const g = lathe(
    [
      [0, 1.95],
      [0.84, 1.95],
      ...corner([0.84, 1.95], [0.9, 1.97], [0.9, 2.05], 3).slice(1),
      [0.9, 2.42],
      [0.8, 2.48],
      [0.8, 2.56],
      [0.74, 2.6],
      [0.72, 2.92],
      ...corner([0.72, 2.92], [0.71, 3.02], [0.62, 3.04], 3).slice(1),
      [0, 3.04],
    ],
    Math.round(96 * q),
  );
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + bend(2.2));
  g.computeVertexNormals();
  return g;
}

/**
 * The head, built around its own axis (y = the direction the light leaves), centred on the origin:
 * a short rounded cylinder; the lens sits in its lower face.
 */
export const HEAD = { r: 0.6, h: 0.66 };
export function headGeometry(q: number) {
  const { r, h } = HEAD;
  return lathe(
    [
      [0, -h / 2],
      ...corner([r - 0.18, -h / 2], [r, -h / 2], [r, -h / 2 + 0.18], 6),
      ...corner([r, h / 2 - 0.12], [r, h / 2], [r - 0.12, h / 2], 5),
      [0.47, h / 2],
      [0.46, h / 2 - 0.06],
      [0, h / 2 - 0.06],
    ],
    Math.round(72 * q),
  );
}
/** The lens, seated in the head's front face: a slightly domed disc. */
export function lensGeometry(q: number) {
  const y = HEAD.h / 2 - 0.06;
  return lathe(
    [
      [0, y],
      [0.44, y],
      [0.44, y + 0.04],
      ...corner([0.44, y + 0.04], [0.3, y + 0.075], [0, y + 0.085], 6).slice(1),
    ],
    Math.round(48 * q),
  );
}

// ---------------------------------------------------------------- battery and base

export const BATTERY = { bottom: BODY.bottom, top: -6.3 };
export function batteryGeometry(q: number) {
  const b = BATTERY.bottom;
  const t = BATTERY.top;
  const cell = lathe(
    [
      [0, b + 0.16],
      [0.93, b + 0.16],
      [0.93, t - 0.06],
      ...corner([0.93, t - 0.06], [0.93, t], [0.86, t], 3).slice(1),
      [0, t],
    ],
    Math.round(64 * q),
  );
  const cap = lathe(
    [
      [0, b],
      [0.9, b],
      ...corner([0.9, b], [0.98, b], [0.98, b + 0.06], 3).slice(1),
      [0.98, b + 0.2],
      [0.9, b + 0.22],
      [0, b + 0.22],
    ],
    Math.round(64 * q),
  );
  const band = lathe(
    [
      [0.935, t - 0.75],
      [0.95, t - 0.72],
      [0.95, t - 0.5],
      [0.935, t - 0.47],
    ],
    Math.round(64 * q),
  );
  const contact = lathe(
    [
      [0, t],
      [0.26, t],
      [0.26, t + 0.12],
      [0.2, t + 0.16],
      [0, t + 0.16],
    ],
    Math.round(32 * q),
  );
  // The battery follows the handle it sits in: the same front-to-back squash and forward curve.
  for (const g of [cell, cap, band, contact]) {
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * SZ + bend(p.getY(i)));
    g.computeVertexNormals();
  }
  return { cell, cap, band, contact };
}

export const BASE = { bottom: -12, cupFloor: -10.8, rim: -9.0 };
/** The charging cradle: a soft oval dome with a cup that takes the handle; its rim slopes forward. */
export function baseGeometry(q: number) {
  const b = BASE.bottom;
  const outer = spline(
    [
      [3.05, b + 0.16],
      [2.98, b + 0.7],
      [2.62, b + 1.75],
      [2.12, b + 2.55],
      [1.84, BASE.rim],
    ],
    48,
  );
  const profile: [number, number][] = [
    [0, b + 0.16],
    ...outer,
    ...corner([1.84, BASE.rim], [1.74, BASE.rim + 0.08], [1.56, BASE.rim + 0.06], 4).slice(1),
    ...corner([1.56, BASE.rim + 0.06], [1.42, BASE.rim + 0.02], [1.42, BASE.rim - 0.14], 4).slice(1),
    [1.42, BASE.cupFloor + 0.1],
    ...corner([1.42, BASE.cupFloor + 0.1], [1.42, BASE.cupFloor], [1.3, BASE.cupFloor], 3).slice(1),
    [0, BASE.cupFloor],
  ];
  const shell = lathe(profile, Math.round(120 * q));
  const foot = lathe(
    [
      [0, b],
      [2.9, b],
      ...corner([2.9, b], [3.0, b], [3.02, b + 0.08], 3).slice(1),
      [3.04, b + 0.18],
      [2.9, b + 0.2],
      [0, b + 0.2],
    ],
    Math.round(96 * q),
  );
  const shape = (g: THREE.BufferGeometry) => {
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      const z = p.getZ(i);
      // Oval, wider than deep; the upper part leans so the rim dips towards the front.
      const top = smooth(b + 1.2, BASE.rim, y);
      p.setX(i, p.getX(i) * (1.12 - 0.12 * top));
      p.setZ(i, z * (0.94 - 0.06 * top));
      p.setY(i, y - 0.32 * top * (z / 1.8));
    }
    g.computeVertexNormals();
    return g;
  };
  return { shell: shape(shell), foot: shape(foot) };
}
