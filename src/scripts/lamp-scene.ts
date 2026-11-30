import * as THREE from 'three';
import { isLite, onLite } from './lite';
import {
  BASE,
  BUTTON,
  DISPLAY,
  TIP,
  baseGeometry,
  batteryGeometry,
  bodyGeometry,
  bodyR,
  buttonGeometry,
  collarGeometry,
  displayGeometry,
  displayTexture,
  headGeometry,
  lensGeometry,
  neckGeometry,
  panelGeometry,
} from './lamp-geometry';

/**
 * The home page's pinned 3D stage. One scroll-driven timeline (p = 0 → 1 across the tall
 * section) moves the curing lamp through four beats:
 *   hero      — assembled on its base, turning slowly beside the headline
 *   anatomy   — centred, it comes apart and each part is labelled
 *   closing   — it closes up again, the head turning a full 360°, then the LED fires
 *   outro     — back beside the closing line
 * The page reads the same beats from data attributes, so copy and motion stay in step.
 */

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

const BLUE = 0x1486c8; // SOFD blue, from the logo
const LED = 0x5d7bff; // the lamp's light: blue, towards violet (385–515 nm)

/** A dark studio of glowing panels: what the white plastic and the steel reflect. */
function studio(renderer: THREE.WebGLRenderer) {
  const env = new THREE.Scene();
  env.background = new THREE.Color(0x15191d);
  const panel = (w: number, h: number, color: THREE.ColorRepresentation, k: number, pos: [number, number, number]) => {
    const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide, toneMapped: false });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    mesh.position.set(...pos);
    mesh.lookAt(0, 0, 0);
    env.add(mesh);
  };
  panel(22, 7, 0xffffff, 7, [0, 15, 7]); // overhead softbox
  panel(16, 10, 0xffffff, 2.2, [-6, 3, 16]); // broad front fill, behind the camera
  panel(3, 24, 0xdde9ff, 3.2, [-15, 1, 3]); // cool strip, left
  panel(3, 22, BLUE, 5.5, [15, 2, -5]); // brand-blue strip, right
  panel(18, 2.5, 0xffffff, 2.2, [0, -5, -15]); // back rim
  panel(30, 30, 0x1a1f24, 0.6, [0, -16, 0]); // faint floor bounce
  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(env, 0.035, 0.1, 100, { size: 512 }).texture;
  pmrem.dispose();
  return tex;
}

function radialSprite(stops: [number, string][], size = 64) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [o, col] of stops) grad.addColorStop(o, col);
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Fades the light cone from the lens (top of the texture) to nothing. */
function beamTexture() {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 128;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, '#fff');
  grad.addColorStop(0.3, '#8a8a8a');
  grad.addColorStop(1, '#000');
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 128);
  return new THREE.CanvasTexture(c);
}

type Callout = {
  el: HTMLElement;
  part: THREE.Object3D;
  at: THREE.Vector3;
  r: number;
  side: 1 | -1;
  t: number;
  dot: SVGCircleElement;
  line: SVGPathElement;
};

export function mountLampStage(stage: HTMLElement) {
  const canvas = stage.querySelector<HTMLCanvasElement>('[data-canvas]')!;
  const pin = stage.querySelector<HTMLElement>('[data-pin]')!;
  const svg = stage.querySelector<SVGSVGElement>('[data-lines]')!;
  const beats = [...stage.querySelectorAll<HTMLElement>('[data-beat]')];
  const bar = stage.querySelector<HTMLElement>('[data-progress]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: !isLite(), alpha: true, powerPreference: 'high-performance' });
  } catch {
    stage.classList.add('no-webgl');
    return;
  }
  const small = Math.min(innerWidth, innerHeight) < 700;
  const q = small ? 0.75 : 1.2; // geometry detail
  // The light version (lite.ts) renders at one pixel per CSS pixel.
  const pixelRatio = () => (isLite() ? 1 : Math.min(devicePixelRatio || 1, 2));
  renderer.setPixelRatio(pixelRatio());
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.environment = studio(renderer);
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 500);

  scene.add(new THREE.HemisphereLight(0xe2ecff, 0x0b0d10, 0.35));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(6, 10, 10);
  const rim = new THREE.DirectionalLight(BLUE, 4.6);
  rim.position.set(9, 3, -10);
  const fill = new THREE.DirectionalLight(0x9cc3ff, 0.8);
  fill.position.set(-10, 2, 5);
  scene.add(key, rim, fill);

  // Materials: glossy white plastic, brushed and polished steel, a grey panel, black glass, the lens.
  const white = () =>
    new THREE.MeshPhysicalMaterial({
      color: 0xeef1f4,
      metalness: 0,
      roughness: 0.34,
      clearcoat: 1,
      clearcoatRoughness: 0.12,
      sheen: 0.4,
      sheenColor: new THREE.Color(0xe8f2ff),
      sheenRoughness: 0.6,
      envMapIntensity: 0.85,
    });
  const steel = () => new THREE.MeshPhysicalMaterial({ color: 0xdfe3e7, metalness: 1, roughness: 0.24, envMapIntensity: 1.2 });
  const polished = () => new THREE.MeshPhysicalMaterial({ color: 0xe9ecef, metalness: 1, roughness: 0.12, envMapIntensity: 1.3 });
  const bodyMat = white();
  const baseMat = white();
  const panelMat = new THREE.MeshPhysicalMaterial({ color: 0xaab1b8, metalness: 0.1, roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.2 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x020406,
    metalness: 0,
    roughness: 0.06,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
    emissive: 0xffffff,
    emissiveMap: displayTexture(),
    emissiveIntensity: 1.1,
  });
  const buttonMat = new THREE.MeshPhysicalMaterial({ color: 0xc9cfd5, metalness: 0.2, roughness: 0.3, clearcoat: 1 });
  const neckMat = steel();
  const collarMat = polished();
  const headMat = polished();
  const lensMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b1240,
    metalness: 0,
    roughness: 0.08,
    clearcoat: 1,
    emissive: LED,
    emissiveIntensity: 1,
  });
  const cellMat = new THREE.MeshPhysicalMaterial({ color: 0x262c33, metalness: 0.3, roughness: 0.42, clearcoat: 0.5 });
  const bandMat = new THREE.MeshPhysicalMaterial({ color: BLUE, metalness: 0.2, roughness: 0.35, clearcoat: 0.6 });
  const capMat = polished();
  const footMat = new THREE.MeshPhysicalMaterial({ color: 0x8d949b, metalness: 0.2, roughness: 0.6 });

  const assembly = new THREE.Group();
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material) => new THREE.Mesh(g, m);

  const body = new THREE.Group();
  body.add(mesh(bodyGeometry(q), bodyMat), mesh(panelGeometry(q), panelMat), mesh(displayGeometry(q), glassMat), mesh(buttonGeometry(q), buttonMat));

  const neck = new THREE.Group();
  neck.add(mesh(neckGeometry(q), neckMat), mesh(collarGeometry(q), collarMat));

  // The head turns on the neck: its pivot sits at the neck's tip, the head just beyond it.
  const head = new THREE.Group();
  head.position.copy(TIP.end);
  const headAt = TIP.tan.clone().multiplyScalar(0.32);
  const headInner = new THREE.Group();
  headInner.position.copy(headAt);
  headInner.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), TIP.lens);
  headInner.add(mesh(headGeometry(q), headMat), mesh(lensGeometry(q), lensMat));
  head.add(headInner);

  const bat = batteryGeometry(q);
  const battery = new THREE.Group();
  battery.add(mesh(bat.cell, cellMat), mesh(bat.cap, capMat), mesh(bat.band, bandMat), mesh(bat.contact, capMat));

  const bg = baseGeometry(q);
  const base = new THREE.Group();
  base.add(mesh(bg.shell, baseMat), mesh(bg.foot, footMat));

  assembly.add(base, battery, body, neck, head);
  const inner = new THREE.Group();
  inner.add(assembly);
  const rig = new THREE.Group();
  rig.add(inner);
  scene.add(rig);

  // Seated positions, how far each part travels when the lamp comes apart, what it is called,
  // and a plain cylinder around it for picking (much cheaper to hit-test than the real mesh).
  type Part = {
    o: THREE.Object3D;
    seat: THREE.Vector3;
    off: THREE.Vector3;
    name: string;
    note: string;
    callout: string;
    mats: THREE.MeshPhysicalMaterial[];
    pick: { c: THREE.Vector3; r: number; h: number };
    glow: number;
  };
  const up = (y: number) => new THREE.Vector3(0, y, 0);
  const parts: Part[] = [
    {
      o: head,
      seat: TIP.end.clone(),
      off: up(1.7).add(TIP.tan.clone().multiplyScalar(2.3)),
      name: 'Tête LED',
      note: 'Petite tête, pivotante à 360°',
      callout: 'head',
      mats: [headMat, lensMat],
      pick: { c: headAt.clone(), r: 0.95, h: 1.9 },
      glow: 0,
    },
    {
      o: neck,
      seat: new THREE.Vector3(),
      off: up(1.7),
      name: 'Col en acier',
      note: 'Puissance de 2000 mW, fonction Boost',
      callout: 'neck',
      mats: [neckMat, collarMat],
      pick: { c: up(6.4), r: 0.85, h: 8.6 },
      glow: 0,
    },
    {
      o: body,
      seat: new THREE.Vector3(),
      off: new THREE.Vector3(),
      name: 'Poignée et écran LED',
      note: 'Modes standard, progressif ou composite',
      callout: 'screen',
      mats: [bodyMat, panelMat],
      pick: { c: up(-4.1), r: 1.5, h: 13 },
      glow: 0,
    },
    {
      o: battery,
      seat: new THREE.Vector3(),
      off: up(-4.4),
      name: 'Batterie',
      note: 'Sans fil, très grande autonomie',
      callout: 'battery',
      mats: [cellMat, capMat],
      pick: { c: up(-8.4), r: 1.15, h: 4.4 },
      glow: 0,
    },
    {
      o: base,
      seat: new THREE.Vector3(),
      off: up(-6.6),
      name: 'Socle de charge',
      note: 'Rechargée sur secteur',
      callout: 'base',
      mats: [baseMat, footMat],
      pick: { c: up(-10.5), r: 3.2, h: 3.2 },
      glow: 0,
    },
  ];
  const place = (apart: number, turn = 0) => {
    for (const part of parts) part.o.position.copy(part.seat).addScaledVector(part.off, apart);
    head.quaternion.setFromAxisAngle(TIP.tan, turn);
  };

  // Height of the lamp, closed and open, and how far the open one's middle sits from the closed one's.
  const box = new THREE.Box3();
  const measure = (apart: number) => {
    place(apart);
    assembly.updateMatrixWorld(true);
    box.setFromObject(assembly);
    return { h: box.max.y - box.min.y, mid: (box.max.y + box.min.y) / 2 };
  };
  const shut = measure(0);
  const wide = measure(1);
  const SPAN = { closed: shut.h, open: wide.h, rise: wide.mid - shut.mid };
  inner.position.y = -shut.mid;

  const pickables: THREE.Mesh[] = [];
  const hidden = new THREE.MeshBasicMaterial({ visible: false });
  for (const part of parts) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(part.pick.r, part.pick.r, part.pick.h, 20), hidden);
    m.position.copy(part.pick.c);
    m.userData.part = part;
    part.o.add(m);
    pickables.push(m);
    for (const mat of part.mats) if (mat !== lensMat) mat.emissive = new THREE.Color(BLUE);
  }

  // The light: a glow on the lens, a faint cone when it cures, and a little blue on what is near.
  const lensAt = TIP.lens.clone().multiplyScalar(0.38).add(headAt);
  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: radialSprite([
        [0, 'rgba(235,240,255,1)'],
        [0.18, 'rgba(120,150,255,0.85)'],
        [0.45, 'rgba(80,110,255,0.25)'],
        [1, 'rgba(60,90,255,0)'],
      ]),
      color: 0xffffff,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  glow.position.copy(lensAt).addScaledVector(TIP.lens, 0.12);
  head.add(glow);
  const BEAM = 3.2;
  const beam = new THREE.Mesh(
    new THREE.ConeGeometry(1.15, BEAM, 40, 1, true),
    new THREE.MeshBasicMaterial({ color: LED, alphaMap: beamTexture(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
  );
  beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), TIP.lens);
  beam.position.copy(lensAt).addScaledVector(TIP.lens, BEAM / 2 + 0.02);
  head.add(beam);
  const ledLight = new THREE.PointLight(LED, 0, 9, 2);
  ledLight.position.copy(lensAt).addScaledVector(TIP.lens, 0.6);
  head.add(ledLight);

  // Dust in the light.
  const N = small ? 240 : 480;
  const dustPos = new Float32Array(N * 3);
  const dustSpeed = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    dustPos[i * 3] = (Math.random() - 0.5) * 80;
    dustPos[i * 3 + 1] = (Math.random() - 0.5) * 56;
    dustPos[i * 3 + 2] = -34 + Math.random() * 44;
    dustSpeed[i] = 0.15 + Math.random() * 0.45;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dust = new THREE.Points(
    dustGeo,
    new THREE.PointsMaterial({
      size: 0.24,
      map: radialSprite([
        [0, 'rgba(255,255,255,1)'],
        [0.35, 'rgba(255,255,255,0.35)'],
        [1, 'rgba(255,255,255,0)'],
      ]),
      color: 0xa6d2f4,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  scene.add(dust);

  // Callouts: label elements tied to a point on a part, with a leader line drawn to them.
  const NS = 'http://www.w3.org/2000/svg';
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const anchors: Record<string, { part: THREE.Object3D; at: THREE.Vector3; r: number }> = {
    head: { part: head, at: headAt.clone(), r: 0.65 },
    lens: { part: head, at: lensAt.clone(), r: 0.45 },
    neck: { part: neck, at: v(0, 6.2, 0), r: 0.5 },
    screen: { part: body, at: v(0, (DISPLAY.y0 + DISPLAY.y1) / 2, 0), r: bodyR(-0.8) },
    grip: { part: body, at: v(0, -7.4, 0), r: bodyR(-7.4) },
    button: { part: body, at: v(0, BUTTON.y, 0), r: bodyR(BUTTON.y) },
    battery: { part: battery, at: v(0, -8.2, 0), r: 0.95 },
    base: { part: base, at: v(0, -10.4, 0), r: 2.6 },
  };
  const callouts: Callout[] = [...stage.querySelectorAll<HTMLElement>('[data-callout]')].map((el) => {
    const a = anchors[el.dataset.callout!];
    const line = document.createElementNS(NS, 'path');
    const dot = document.createElementNS(NS, 'circle');
    dot.setAttribute('r', '4');
    svg.append(line, dot);
    return { el, ...a, side: el.dataset.side === 'left' ? -1 : 1, t: Number(el.dataset.at), dot, line };
  });

  let W = 0;
  let H = 0;
  let compact = false;
  let titleBottom = 0;
  const title = stage.querySelector<HTMLElement>('.beat--title');
  const resize = () => {
    const r = pin.getBoundingClientRect();
    W = r.width;
    H = r.height;
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    compact = W < 820;
    stage.classList.toggle('is-compact', compact);
    titleBottom = title ? title.offsetTop + title.offsetHeight : H * 0.2;
  };
  resize();
  new ResizeObserver(resize).observe(pin);

  // Drag to turn the lamp (with inertia), click or tap a part to open the lamp and name it.
  const user = { yaw: 0, pitch: 0, vel: 0, open: 0, openTo: 0, idle: 0 };
  let selected: Part | null = null;
  let hovered: Part | null = null;
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const partAt = (x: number, y: number) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(pickables, false)[0];
    return hit ? (hit.object.userData.part as Part) : null;
  };
  const drag = { on: false, id: 0, x: 0, y: 0, t: 0, moved: 0 };
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    Object.assign(drag, { on: true, id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), moved: 0 });
    user.vel = 0;
    canvas.setPointerCapture(e.pointerId);
    stage.classList.add('is-grabbing');
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag.on) {
      if (e.pointerType === 'mouse') {
        hovered = partAt(e.clientX, e.clientY);
        canvas.style.cursor = hovered ? 'pointer' : '';
      }
      return;
    }
    const now = performance.now();
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    const dt = Math.max(1, now - drag.t) / 1000;
    user.yaw += dx * 0.011;
    user.pitch = clamp(user.pitch + dy * 0.006, -0.45, 0.45);
    user.vel = lerp(user.vel, (dx * 0.011) / dt, 0.5);
    drag.moved += Math.abs(dx) + Math.abs(dy);
    Object.assign(drag, { x: e.clientX, y: e.clientY, t: now });
    user.idle = 0;
  });
  const release = (e: PointerEvent, cancelled = false) => {
    if (!drag.on || e.pointerId !== drag.id) return;
    drag.on = false;
    stage.classList.remove('is-grabbing');
    if (performance.now() - drag.t > 80) user.vel = 0; // held still before letting go: no fling
    if (cancelled || drag.moved > 6) return;
    // A click: open on a part (or switch part), close on the same part or on empty space.
    const hit = partAt(e.clientX, e.clientY);
    if (hit && hit !== selected) {
      selected = hit;
      user.openTo = 1;
    } else {
      selected = null;
      user.openTo = 0;
    }
    stage.classList.toggle('has-selection', !!selected);
  };
  canvas.addEventListener('pointerup', (e) => release(e));
  canvas.addEventListener('pointercancel', (e) => release(e, true));
  canvas.addEventListener('pointerleave', () => {
    hovered = null;
    canvas.style.cursor = '';
  });

  // A label that follows the chosen (or hovered) part outside the guided anatomy beat.
  const tip = document.createElement('div');
  tip.className = 'part-tip';
  tip.innerHTML = '<strong></strong><span></span>';
  pin.append(tip);
  const hint = stage.querySelector<HTMLElement>('[data-hint]');
  let tipFor: Part | null = null;

  // Pointer parallax.
  const look = { x: 0, y: 0, tx: 0, ty: 0 };
  addEventListener(
    'pointermove',
    (e) => {
      look.tx = (e.clientX / innerWidth - 0.5) * 2;
      look.ty = (e.clientY / innerHeight - 0.5) * 2;
    },
    { passive: true },
  );

  let visible = true;
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible) loop();
  }).observe(stage);
  document.addEventListener('visibilitychange', () => !document.hidden && loop());

  const clock = new THREE.Clock();
  const t0 = performance.now();
  let spin = -0.55; // starts in three-quarter view, the display towards the copy
  let raf = 0;
  const tmp = new THREE.Vector3();
  const beatState = new Map<HTMLElement, string>();
  const partPoint = (part: Part, out: THREE.Vector3) => part.o.localToWorld(out.copy(part.pick.c));

  function progress() {
    const r = stage.getBoundingClientRect();
    const total = r.height - innerHeight;
    return total > 0 ? clamp(-r.top / total) : 0;
  }

  function frame() {
    const dt = Math.min(clock.getDelta(), 0.05);
    const p = progress();
    // The opening: parts fly in and settle, the camera eases in.
    const intro = reduced ? 1 : easeInOut(clamp((performance.now() - t0 - 250) / 2200));

    // Beats.
    const toCentre = smooth(0.1, 0.28, p);
    const opened = easeInOut(smooth(0.28, 0.5, p)) * (1 - easeInOut(smooth(0.76, 0.9, p)));
    const back = smooth(0.86, 0.97, p);
    // Leaving the hero (before the outro) closes anything the visitor opened.
    if (p > 0.16 && p < 0.9) user.openTo = 0;
    user.open += (user.openTo - user.open) * (1 - Math.pow(0.0015, dt));
    const handOpen = easeInOut(clamp(user.open));
    const apart = Math.max(opened, 1 - intro, handOpen);

    // Closing: the head turns a full 360° on its neck as the parts come home, then the LED fires.
    const closing = smooth(0.76, 0.9, p);
    place(apart, easeInOut(closing) * Math.PI * 2);
    const cure = smooth(0.84, 0.88, p) * (1 - smooth(0.95, 0.99, p));
    const led = Math.max(0.32, cure, selected === parts[0] ? 0.9 : 0);
    lensMat.emissiveIntensity = 0.6 + 2.4 * led;
    glow.material.opacity = 0.35 + 0.65 * led;
    const g = 1.2 + 1.6 * led;
    glow.scale.set(g, g, 1);
    (beam.material as THREE.MeshBasicMaterial).opacity = 0.75 * cure;
    ledLight.intensity = 26 * cure;

    // Framing. Hero and outro: the closed lamp fills ~70% of the height, right of the copy.
    // Anatomy: the open lamp fits the space under the title, its middle in the middle of it.
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    // On phones the labels come one at a time as a caption at the bottom: keep the lamp above it.
    const caption = compact ? Math.min(230, H * 0.28) : 0;
    const room = Math.max(0.36, (H - titleBottom - 40 - caption) / H); // share of the height under the title
    const distHero = SPAN.closed / (compact ? 0.28 : 0.7) / (2 * tan);
    const distOpen = SPAN.open / (room * 0.8) / (2 * tan);
    const distHand = SPAN.open / (compact ? 0.72 : 0.86) / (2 * tan); // opened by hand, in place
    const dist = lerp(lerp(lerp(distHero, distHero * 1.1, toCentre), distHand, handOpen * (1 - opened)), distOpen, opened) + (1 - intro) * 22;
    const halfW = tan * dist * camera.aspect;
    const halfH = tan * dist;
    const side = compact ? 0 : halfW * (W < 1280 ? 0.46 : 0.4);
    const centred = toCentre * (1 - back);
    // Screen offset of the free space's middle, in world units at the lamp's depth.
    const below = ((titleBottom + 40 + H - caption) / 2 / H - 0.5) * 2 * halfH;
    rig.position.x = lerp(side, 0, centred);
    rig.position.y = lerp((compact ? halfH * 0.54 : 0) - SPAN.rise * handOpen, -below - SPAN.rise, opened);
    rig.rotation.z = lerp(-0.12, 0, centred);
    camera.position.set(0, 0, dist);
    camera.lookAt(0, 0, 0);

    // Turning: the idle spin pauses while the visitor holds or has just let go; a fling coasts.
    user.idle += dt;
    const auto = drag.on ? 0 : smooth(1.2, 3, user.idle);
    if (!reduced) spin += dt * (0.3 - 0.18 * Math.max(opened, handOpen)) * auto;
    if (!drag.on) {
      user.yaw += user.vel * dt;
      user.vel *= Math.pow(0.04, dt);
      user.pitch *= Math.pow(0.2, dt * auto);
    }
    look.x += (look.tx - look.x) * 0.05;
    look.y += (look.ty - look.y) * 0.05;
    assembly.rotation.y = spin + p * Math.PI * 1.5 + look.x * 0.2 * auto + user.yaw;
    inner.rotation.x = look.y * 0.07 * auto + user.pitch;

    // The chosen part glows faintly SOFD-blue; a hovered one a little less.
    for (const part of parts) {
      const want = part === selected ? 1 : part === hovered ? 0.55 : 0;
      part.glow += (want - part.glow) * (1 - Math.pow(0.002, dt));
      for (const mat of part.mats) if (mat !== lensMat) mat.emissiveIntensity = part.glow * (mat === bodyMat || mat === baseMat ? 0.12 : 0.24);
    }

    const pos = dustGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < N; i++) {
      let y = pos.getY(i) + dustSpeed[i] * dt * (reduced ? 0 : 1);
      if (y > 28) y = -28;
      pos.setY(i, y);
    }
    pos.needsUpdate = true;
    dust.rotation.y = p * 0.4;

    renderer.render(scene, camera);

    // Copy beats: each fades on its own window, read from data-beat="in,out".
    for (const el of beats) {
      const [a, b] = el.dataset.beat!.split(',').map(Number);
      const o = smooth(a, a + 0.06, p) * (1 - smooth(b - 0.06, b, p));
      const k = o.toFixed(3);
      if (beatState.get(el) === k) continue;
      beatState.set(el, k);
      el.style.opacity = k;
      el.style.transform = `translate3d(0, ${(1 - o) * 24}px, 0)`;
      el.style.visibility = o < 0.01 ? 'hidden' : 'visible';
    }

    // Callouts follow their parts on screen.
    let active = -1;
    callouts.forEach((c, i) => {
      if (p >= c.t) active = i;
    });
    const placed: { c: Callout; x: number; y: number; top: number; h: number; shown: number }[] = [];
    for (const [i, c] of callouts.entries()) {
      c.el.classList.toggle('is-focus', !!selected && selected.callout === c.el.dataset.callout);
      const o = smooth(c.t, c.t + 0.05, p) * (1 - smooth(0.74, 0.79, p));
      const shown = compact ? (i === active ? o : 0) : o;
      c.el.style.opacity = shown.toFixed(3);
      c.el.style.visibility = shown < 0.01 ? 'hidden' : 'visible';
      if (compact || shown < 0.01) {
        c.line.style.opacity = c.dot.style.opacity = '0';
        if (compact) c.el.style.transform = '';
        continue;
      }
      c.part.localToWorld(tmp.copy(c.at));
      tmp.x += c.side * c.r;
      tmp.project(camera);
      const x = (tmp.x * 0.5 + 0.5) * W;
      const y = (-tmp.y * 0.5 + 0.5) * H;
      const h = c.el.offsetHeight;
      placed.push({ c, x, y, top: y - h / 2, h, shown });
    }
    for (const sideOf of [-1, 1]) {
      const col = placed.filter((k) => k.c.side === sideOf).sort((a, b) => a.y - b.y);
      if (col[0]) col[0].top = Math.max(col[0].top, titleBottom + 16);
      for (let k = 1; k < col.length; k++) col[k].top = Math.max(col[k].top, col[k - 1].top + col[k - 1].h + 14);
      // If the column now runs off the bottom, slide it back up.
      const last = col[col.length - 1];
      const over = last ? last.top + last.h - (H - 16) : 0;
      if (over > 0) col.forEach((k) => (k.top -= over));
    }
    const reach = Math.min(150, W * 0.11);
    for (const { c, x, y, top, h, shown } of placed) {
      const lx = x + c.side * reach;
      const ly = top + h / 2;
      const w = c.el.offsetWidth;
      const left = clamp(c.side > 0 ? lx + 12 : lx - 12 - w, 16, W - w - 16);
      c.el.style.transform = `translate3d(${left}px, ${top}px, 0)`;
      // Out level from the dot, then an elbow to the label.
      const drawn = smooth(c.t, c.t + 0.035, p);
      const ex = x + c.side * reach * 0.45;
      const end = { x: lerp(x, lx, drawn), y: lerp(y, ly, smooth(0.45, 1, drawn)) };
      c.line.setAttribute('d', `M${x},${y} L${lerp(x, ex, Math.min(1, drawn / 0.45))},${y} L${end.x},${end.y}`);
      c.dot.setAttribute('cx', String(x));
      c.dot.setAttribute('cy', String(y));
      c.line.style.opacity = c.dot.style.opacity = shown.toFixed(3);
    }
    // Part label: shown for the chosen (else hovered) part while the guided labels are away.
    const guided = smooth(0.36, 0.4, p) * (1 - smooth(0.74, 0.79, p));
    const focus = guided < 0.5 ? (selected ?? hovered) : null;
    if (focus && focus !== tipFor) {
      tip.querySelector('strong')!.textContent = focus.name;
      tip.querySelector('span')!.textContent = focus.note;
    }
    tipFor = focus ?? tipFor;
    tip.classList.toggle('is-on', !!focus);
    if (tipFor) {
      partPoint(tipFor, tmp).project(camera);
      const x = (tmp.x * 0.5 + 0.5) * W;
      const y = (-tmp.y * 0.5 + 0.5) * H;
      const tw = tip.offsetWidth;
      const left = x + 90 + tw > W - 16 ? x - 90 - tw : x + 90;
      tip.style.transform = `translate3d(${clamp(left, 16, W - tw - 16)}px, ${clamp(y - tip.offsetHeight / 2, 90, H - tip.offsetHeight - 16)}px, 0)`;
    }
    // The "drag / click" hint sits under the lamp's base in the hero.
    if (hint) {
      base.localToWorld(tmp.set(0, BASE.bottom - 0.4, 0));
      tmp.project(camera);
      hint.style.left = `${clamp((tmp.x * 0.5 + 0.5) * W, 140, W - 140)}px`;
      hint.style.top = `${clamp((-tmp.y * 0.5 + 0.5) * H + 14, 0, H - 60)}px`;
      hint.classList.toggle('is-used', user.yaw !== 0 || !!selected);
    }
    if (bar) bar.style.transform = `scaleX(${p.toFixed(4)})`;
  }

  // The light version renders at most 30 times a second (motion runs on the clock, so it keeps
  // its speed); switching to it mid-visit drops the pixel ratio at once.
  let drawnAt = 0;
  function loop() {
    cancelAnimationFrame(raf);
    const tick = (t: number) => {
      if (!visible || document.hidden) return;
      if (!isLite() || t - drawnAt >= 32) {
        drawnAt = t;
        frame();
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }
  onLite(() => {
    renderer.setPixelRatio(pixelRatio());
    resize();
  });
  // For automated captures (the before/after video): where each part sits on screen right now.
  (window as unknown as { __stage?: unknown }).__stage = {
    parts: () =>
      parts.map((part) => {
        partPoint(part, tmp).project(camera);
        return { name: part.name, x: (tmp.x * 0.5 + 0.5) * W, y: (-tmp.y * 0.5 + 0.5) * H };
      }),
  };
  stage.classList.add('is-ready');
  loop();
}
