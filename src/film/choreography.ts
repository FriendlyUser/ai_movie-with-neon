/**
 * Pure 48-second, 6-Act Pixar-style animation choreography engine.
 * Computes volume-preserving squash-and-stretch, snappy anticipation, clumsy waddles,
 * parabolic slapstick berry physics, expressive facial poses, pop-in waves,
 * camera staging, and theatrical 24fps cadence quantization.
 */

import { getTerraceHeight, LANDMARKS, TIER_HEIGHTS } from './terrainMath';

export const FILM_DURATION = 48.0;

export type FacialExpression = 'cheerful' | 'wide' | 'happy' | 'dizzy' | 'determined';

export interface FilmAct {
  index: number;
  id: string;
  title: string;
  shortLabel: string;
  subtitle: string;
  startTime: number;
  endTime: number;
}

export const FILM_ACTS: FilmAct[] = [
  {
    index: 0,
    id: 'morning',
    title: 'Morning on Sunny Terrace',
    shortLabel: 'Morning',
    subtitle: 'The miniature island blooms awake',
    startTime: 0,
    endTime: 7,
  },
  {
    index: 1,
    id: 'climb',
    title: 'The Clumsy Climb',
    shortLabel: 'The Climb',
    subtitle: 'Poko waddles toward the giant golden berry',
    startTime: 7,
    endTime: 15,
  },
  {
    index: 2,
    id: 'boing',
    title: 'The Boing & The Bonk',
    shortLabel: 'The Boing',
    subtitle: 'Snappy anticipation meets elastic hang-time',
    startTime: 15,
    endTime: 23,
  },
  {
    index: 3,
    id: 'tumble',
    title: 'The Great Berry Tumble',
    shortLabel: 'The Tumble',
    subtitle: 'Slapstick chaos bounces down every terrace',
    startTime: 23,
    endTime: 32,
  },
  {
    index: 4,
    id: 'catapult',
    title: 'The Seesaw Save',
    shortLabel: 'Seesaw Save',
    subtitle: 'A comical launch straight into the berry cart',
    startTime: 32,
    endTime: 40,
  },
  {
    index: 5,
    id: 'picnic',
    title: 'Golden Hour Picnic',
    shortLabel: 'Picnic',
    subtitle: 'A bouncy toy-box celebration at sunset glow',
    startTime: 40,
    endTime: 48,
  },
];

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface CharacterPose {
  position: Vec3;
  rotationY: number;
  waddleRoll: number;
  pitchTilt: number;
  squashY: number;
  squashXZ: number;
  headPitch: number;
  headYaw: number;
  armSwing: number;
  footStride: number;
  secondaryLag: number;
  expression: FacialExpression;
  blink: number;
  /** Extra vertical offset for props like Grandpa Pip's popped hat */
  propPopY: number;
  /** Visible somersault pitch during tumble */
  somersaultX: number;
}

export interface BerryPose {
  position: Vec3;
  rotationX: number;
  rotationZ: number;
  squashY: number;
  squashXZ: number;
  glow: number;
  inCart: boolean;
}

export interface CameraKeyframe {
  position: Vec3;
  target: Vec3;
  fov: number;
  dofFocus: number;
}

export interface ImpactEvent {
  id: string;
  time: number;
  position: Vec3;
  kind: 'pop' | 'boing' | 'bonk' | 'sparkle' | 'confetti';
}

export interface FilmFrameState {
  time: number;
  act: FilmAct;
  actProgress: number;
  popInWave: number;
  seesawTilt: number;
  mushroomSquash: number;
  cartBounce: number;
  windmillAngle: number;
  goldenWarmth: number;
  poko: CharacterPose;
  mochi: CharacterPose;
  bloop: CharacterPose;
  pip: CharacterPose;
  berry: BerryPose;
  camera: CameraKeyframe;
}

/** Deterministic list of major comedic impact timestamps for puff bursts and foley triggers */
export const IMPACT_EVENTS: ImpactEvent[] = [
  { id: 'bloom-1', time: 1.2, position: { x: 0.4, y: 1.1, z: 3.4 }, kind: 'pop' },
  { id: 'bloom-2', time: 2.3, position: { x: -1.4, y: 2.5, z: 0.2 }, kind: 'pop' },
  { id: 'bloom-3', time: 3.4, position: { x: 1.4, y: 4.1, z: -4.2 }, kind: 'pop' },
  { id: 'poko-jump', time: 16.4, position: { x: 1.3, y: 4.05, z: -3.45 }, kind: 'boing' },
  { id: 'berry-snap', time: 18.0, position: { x: 1.25, y: 6.75, z: -3.55 }, kind: 'sparkle' },
  { id: 'tier3-land', time: 20.0, position: { x: 1.5, y: 4.05, z: -3.2 }, kind: 'bonk' },
  { id: 'ramp2-bounce', time: 24.4, position: { x: 2.4, y: 3.25, z: -1.65 }, kind: 'boing' },
  { id: 'tier2-bounce', time: 26.8, position: { x: 0.6, y: 2.45, z: 0.1 }, kind: 'bonk' },
  { id: 'bloop-mushroom', time: 29.5, position: { x: -1.7, y: 1.6, z: 4.3 }, kind: 'boing' },
  { id: 'seesaw-slam', time: 33.4, position: { x: 1.6, y: 1.25, z: 4.2 }, kind: 'boing' },
  { id: 'cart-score', time: 36.6, position: { x: 4.1, y: 1.85, z: 4.1 }, kind: 'confetti' },
  { id: 'picnic-pop', time: 41.2, position: { x: 2.6, y: 1.5, z: 4.3 }, kind: 'sparkle' },
];

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(t: number): number {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

export function easeOutBack(t: number, overshoot = 1.75): number {
  const c = clamp(t, 0, 1) - 1;
  return 1 + (overshoot + 1) * c * c * c + overshoot * c * c;
}

export function easeInOutCubic(t: number): number {
  const c = clamp(t, 0, 1);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

/**
 * Volume-preserving squash & stretch helper.
 * Given vertical scale `sy`, returns `{ sy, sxz }` such that `sxz * sxz * sy === 1`.
 */
export function volumePreservingSquash(sy: number): { squashY: number; squashXZ: number } {
  const clampedY = clamp(sy, 0.48, 1.65);
  return {
    squashY: clampedY,
    squashXZ: 1 / Math.sqrt(clampedY),
  };
}

/**
 * Quantizes continuous time to theatrical 24fps film frames when cinema mode is enabled.
 */
export function quantizeFilmTime(rawTime: number, fps: 24 | 60): number {
  const wrapped = ((rawTime % FILM_DURATION) + FILM_DURATION) % FILM_DURATION;
  if (fps === 60) return wrapped;
  const step = 1 / 24;
  return Math.floor(wrapped / step) * step;
}

/**
 * Returns the active FilmAct metadata for a given timestamp in [0, FILM_DURATION).
 */
export function getActAtTime(time: number): FilmAct {
  const t = ((time % FILM_DURATION) + FILM_DURATION) % FILM_DURATION;
  for (const act of FILM_ACTS) {
    if (t >= act.startTime && t < act.endTime) {
      return act;
    }
  }
  return FILM_ACTS[FILM_ACTS.length - 1];
}

function lerpVec3(a: Vec3, b: Vec3, t: number): Vec3 {
  return {
    x: lerp(a.x, b.x, t),
    y: lerp(a.y, b.y, t),
    z: lerp(a.z, b.z, t),
  };
}

/** Periodic natural chibi eye blink (0 = open, 1 = closed) */
function computeBlink(t: number, offset: number): number {
  const cycle = (t + offset) % 3.7;
  if (cycle > 3.52) {
    const u = (cycle - 3.52) / 0.18;
    return Math.sin(u * Math.PI);
  }
  return 0;
}

/** Smooth parabolic bounce arc between two 3D points */
function parabolicArc(a: Vec3, b: Vec3, apexLift: number, u: number): Vec3 {
  const c = clamp(u, 0, 1);
  const x = lerp(a.x, b.x, c);
  const z = lerp(a.z, b.z, c);
  const baseY = lerp(a.y, b.y, c);
  const arc = 4 * apexLift * c * (1 - c);
  return { x, y: baseY + arc, z };
}

/** Impact squash pulse: sharp squash right at impact, quick elastic rebound */
function impactSquashPulse(t: number, hitTime: number, depth = 0.32, duration = 0.55): number {
  const dt = t - hitTime;
  if (dt < 0 || dt > duration) return 1.0;
  const u = dt / duration;
  // Damped sine: immediately compresses then rebounds above 1 then settles
  return 1.0 - depth * Math.exp(-5.5 * u) * Math.cos(u * Math.PI * 2.2);
}

/** Evaluates Poko's full comedic performance across all 6 acts */
function evaluatePoko(t: number): CharacterPose {
  let x = 0.4;
  let z = 0.3;
  let y = getTerraceHeight(x, z);
  let rotY = 0.2;
  let waddleRoll = 0;
  let pitchTilt = 0;
  let sy = 1.0;
  let headPitch = 0;
  let headYaw = 0;
  let armSwing = 0;
  let footStride = 0;
  let secondaryLag = 0;
  let expression: FacialExpression = 'cheerful';
  let somersaultX = 0;

  if (t < 7.0) {
    // Act 1: Wake up stretch on Tier 2 plaza, spot Giant Berry up on Tier 3!
    x = 0.4;
    z = 0.4;
    y = TIER_HEIGHTS.village;
    if (t < 2.2) {
      // Cozy breathing bob
      sy = 1.0 + Math.sin(t * 3.2) * 0.04;
      rotY = 0.25;
      expression = 'happy';
    } else if (t < 4.4) {
      // Big morning stretch! Squash then tall elastic stretch
      const u = (t - 2.2) / 2.2;
      if (u < 0.35) {
        sy = lerp(1.0, 0.78, smoothstep(u / 0.35));
      } else if (u < 0.72) {
        sy = lerp(0.78, 1.24, smoothstep((u - 0.35) / 0.37));
        armSwing = Math.sin(((u - 0.35) / 0.37) * Math.PI) * 1.1;
      } else {
        sy = lerp(1.24, 1.0, smoothstep((u - 0.72) / 0.28));
      }
      rotY = lerp(0.25, Math.PI * 0.85, smoothstep(clamp((u - 0.4) / 0.6, 0, 1)));
      expression = 'cheerful';
    } else {
      // Spots the Giant Golden Berry! Wide-eyed awe + tiny excited bounce
      const u = (t - 4.4) / 2.6;
      rotY = Math.PI * 0.85;
      headPitch = -0.36;
      expression = 'wide';
      const hop = Math.abs(Math.sin(u * Math.PI * 3));
      y += hop * 0.24;
      sy = 1.0 + (hop - 0.35) * 0.16;
      secondaryLag = -hop * 0.3;
    }
  } else if (t < 15.0) {
    // Act 2: Clumsy determined waddle up Ramp 2->3 to beneath the Giant Berry Tree!
    const u = (t - 7.0) / 8.0;
    if (u < 0.25) {
      // Walk east to base of ramp-2-to-3
      const s = smoothstep(u / 0.25);
      x = lerp(0.4, 2.45, s);
      z = lerp(0.4, -0.55, s);
      rotY = Math.atan2(2.45 - 0.4, -0.55 - 0.4);
    } else if (u < 0.72) {
      // Heavy effortful waddle up the wooden ramp
      const s = (u - 0.25) / 0.47;
      x = lerp(2.45, 2.35, s);
      z = lerp(-0.55, -2.75, s);
      rotY = Math.PI;
      pitchTilt = 0.16; // leaning forward uphill
    } else {
      // Arrive directly under the hanging Golden Berry
      const s = smoothstep((u - 0.72) / 0.28);
      x = lerp(2.35, 1.3, s);
      z = lerp(-2.75, -3.45, s);
      rotY = lerp(Math.PI, Math.PI * 1.15, s);
    }
    y = getTerraceHeight(x, z);
    const waddlePhase = t * 9.5;
    const isMoving = u < 0.94;
    if (isMoving) {
      waddleRoll = Math.sin(waddlePhase) * 0.24;
      footStride = Math.sin(waddlePhase) * 0.85;
      armSwing = Math.cos(waddlePhase) * 0.7;
      y += Math.abs(Math.sin(waddlePhase)) * 0.12;
      sy = 1.0 + Math.sin(waddlePhase * 2) * 0.08;
      secondaryLag = Math.sin(waddlePhase - 0.7) * 0.32;
      expression = 'determined';
    } else {
      // Looks straight up at the berry
      headPitch = -0.42;
      expression = 'wide';
      sy = 1.0 + Math.sin(t * 6) * 0.03;
    }
  } else if (t < 23.0) {
    // Act 3: Snappy Anticipation -> Elastic Leap -> Hang-time Grab beside Berry -> Comical Squash Land!
    x = 1.72;
    z = -2.92;
    const groundY = TIER_HEIGHTS.orchard;

    if (t < 16.4) {
      // Deep anticipation crouch with quivering tension
      const u = (t - 15.0) / 1.4;
      const crouch = smoothstep(u);
      y = groundY;
      sy = lerp(1.0, 0.58, crouch);
      pitchTilt = lerp(0, 0.14, crouch);
      headPitch = -0.45;
      armSwing = -crouch * 0.9;
      waddleRoll = u > 0.6 ? Math.sin(t * 48) * 0.05 : 0; // anticipation wiggle
      rotY = -0.52;
      expression = 'determined';
    } else if (t < 18.0) {
      // Rocket jump up beside the Giant Golden Berry with outstretched paws!
      const u = (t - 16.4) / 1.6;
      const lift = Math.sin(u * Math.PI * 0.5);
      y = groundY + lift * 1.56;
      // Big elastic stretch on launch, normalizing at apex
      sy = u < 0.45 ? lerp(1.42, 1.18, u / 0.45) : lerp(1.18, 0.98, (u - 0.45) / 0.55);
      armSwing = 1.4;
      headPitch = -0.25;
      rotY = lerp(-0.52, -0.78, u);
      secondaryLag = 0.55 * (1 - u);
      expression = 'wide';
    } else if (t < 18.8) {
      // Comedic Pixar hang-time at apex right next to the snapping Giant Berry!
      const u = (t - 18.0) / 0.8;
      y = groundY + 1.56 + Math.sin(u * Math.PI) * 0.12;
      sy = 1.0 + Math.sin(u * Math.PI * 2) * 0.09;
      armSwing = 1.45;
      footStride = Math.sin(t * 28) * 0.7; // frantic mid-air kicking!
      rotY = -0.78;
      expression = 'wide';
    } else if (t < 20.0) {
      // Gravity kicks in — comical drop back to Tier 3 grass
      const u = (t - 18.8) / 1.2;
      y = groundY + 1.56 * (1 - u * u);
      x = lerp(1.72, 1.85, u);
      z = lerp(-2.92, -2.75, u);
      sy = lerp(1.0, 1.32, u);
      armSwing = 1.2;
      footStride = Math.sin(t * 32) * 0.9;
      rotY = lerp(-0.78, 0.15, u);
      secondaryLag = -0.6;
      expression = 'wide';
    } else {
      // SPLAT-SQUASH landing + rebound + scrambling upright to chase the rolling berry!
      x = lerp(1.85, 2.1, smoothstep((t - 20.0) / 3.0));
      z = lerp(-2.75, -2.55, smoothstep((t - 20.0) / 3.0));
      y = getTerraceHeight(x, z);
      sy = impactSquashPulse(t, 20.0, 0.44, 1.1);
      rotY = 0.15;
      if (t < 21.3) {
        expression = 'dizzy';
        headYaw = Math.sin(t * 16) * 0.35;
      } else {
        expression = 'wide';
        const runPhase = t * 13;
        waddleRoll = Math.sin(runPhase) * 0.25;
        footStride = Math.sin(runPhase) * 0.9;
        armSwing = Math.cos(runPhase) * 1.1;
      }
    }
  } else if (t < 32.0) {
    // Act 4: Frantic slapstick chase down Tier 3 -> Tier 2 -> trips and somersaults -> Tier 1!
    const u = (t - 23.0) / 9.0;
    if (u < 0.32) {
      // Sprint down ramp 2->3
      const s = u / 0.32;
      x = lerp(2.1, 2.3, s);
      z = lerp(-2.55, -0.35, s);
      y = getTerraceHeight(x, z);
      rotY = 0.05;
      pitchTilt = 0.28;
      expression = 'wide';
    } else if (u < 0.64) {
      // Trips on Tier 2 plaza -> hilarious head-over-heels somersault tumble!
      const s = (u - 0.32) / 0.32;
      x = lerp(2.3, 1.1, s);
      z = lerp(-0.35, 1.7, s);
      const ground = getTerraceHeight(x, z);
      const bounceArc = Math.abs(Math.sin(s * Math.PI * 2)) * 0.65;
      y = ground + bounceArc;
      rotY = -0.35;
      somersaultX = s * Math.PI * 4; // two full slapstick tumbles!
      sy = 1.0 - Math.cos(s * Math.PI * 4) * 0.16;
      expression = 'dizzy';
    } else {
      // Scrambles down Ramp 1->2 toward the Seesaw & Berry Cart!
      const s = (u - 0.64) / 0.36;
      x = lerp(1.1, 0.3, s);
      z = lerp(1.7, 3.85, s);
      y = getTerraceHeight(x, z);
      rotY = -0.25;
      pitchTilt = 0.24;
      expression = 'determined';
    }
    const chasePhase = t * 15.0;
    if (somersaultX === 0) {
      waddleRoll = Math.sin(chasePhase) * 0.3;
      footStride = Math.sin(chasePhase) * 1.1;
      armSwing = Math.cos(chasePhase) * 1.25;
      y += Math.abs(Math.sin(chasePhase)) * 0.14;
      secondaryLag = Math.sin(chasePhase - 0.6) * 0.45;
    }
  } else if (t < 40.0) {
    // Act 5: Slides onto Tier 1 -> Watches Seesaw Catapult -> Hero Leap & Proud Grin!
    if (t < 35.0) {
      const s = smoothstep((t - 32.0) / 3.0);
      x = lerp(0.3, 1.05, s);
      z = lerp(3.85, 5.15, s);
      y = TIER_HEIGHTS.lower;
      rotY = Math.atan2(4.1 - x, 4.1 - z);
      const slideBrake = 1 - s;
      pitchTilt = -0.22 * slideBrake;
      sy = lerp(0.84, 1.0, s);
      expression = 'wide';
      headPitch = -0.35; // watching berry arc overhead!
    } else if (t < 37.5) {
      // Watches berry land in cart -> ecstatic bounce!
      x = 1.05;
      z = 5.15;
      y = TIER_HEIGHTS.lower;
      rotY = Math.atan2(4.1 - x, 4.1 - z);
      const u = (t - 35.0) / 2.5;
      headPitch = lerp(-0.42, 0.0, u);
      if (t >= 36.5) {
        const cheer = (t - 36.5) / 1.0;
        y += Math.abs(Math.sin(cheer * Math.PI * 2)) * 0.52;
        sy = 1.0 + Math.sin(cheer * Math.PI * 4) * 0.2;
        armSwing = 1.2;
        expression = 'happy';
      } else {
        expression = 'wide';
      }
    } else {
      // Waddles over to celebrate right beside the Berry Cart
      const s = smoothstep((t - 37.5) / 2.5);
      x = lerp(1.05, 2.35, s);
      z = lerp(5.15, 4.65, s);
      y = TIER_HEIGHTS.lower + Math.abs(Math.sin(t * 10)) * 0.14;
      rotY = lerp(1.1, 0.35, s);
      waddleRoll = Math.sin(t * 10) * 0.2;
      footStride = Math.sin(t * 10) * 0.8;
      armSwing = 0.85;
      expression = 'happy';
    }
  } else {
    // Act 6: Golden Hour Picnic — joyous synchronized victory bounce dance!
    x = 2.35;
    z = 4.65;
    const beat = (t - 40.0) * 3.8;
    const hop = Math.max(0, Math.sin(beat * Math.PI));
    y = TIER_HEIGHTS.lower + hop * 0.38;
    rotY = 0.28 + Math.sin(beat * 0.5 * Math.PI) * 0.32;
    waddleRoll = Math.sin(beat * 0.5 * Math.PI) * 0.18;
    sy = hop > 0.05 ? 1.0 + hop * 0.18 : 0.88 + Math.cos(beat * Math.PI) * 0.06;
    armSwing = 0.9 + hop * 0.4;
    secondaryLag = -hop * 0.35;
    expression = 'happy';
  }

  const sq = volumePreservingSquash(sy);
  return {
    position: { x, y, z },
    rotationY: rotY,
    waddleRoll,
    pitchTilt,
    squashY: sq.squashY,
    squashXZ: sq.squashXZ,
    headPitch,
    headYaw,
    armSwing,
    footStride,
    secondaryLag,
    expression,
    blink: expression === 'wide' ? 0 : computeBlink(t, 0.4),
    propPopY: 0,
    somersaultX,
  };
}

/** Evaluates Mochi (sleepy mint turtle-frog by the Berry Cart) */
function evaluateMochi(t: number): CharacterPose {
  const baseX = LANDMARKS.mochiHome.x;
  const baseZ = LANDMARKS.mochiHome.z;
  let x: number = baseX;
  let z: number = baseZ;
  let y = TIER_HEIGHTS.lower;
  let rotY = -0.45;
  let waddleRoll = 0;
  let pitchTilt = 0;
  let sy = 1.0;
  let headPitch = 0;
  let headYaw = 0;
  let armSwing = 0;
  let footStride = 0;
  let expression: FacialExpression = 'happy';

  if (t < 31.5) {
    // Peacefully dozing & gently bobbing beside the Berry Cart
    sy = 1.0 + Math.sin(t * 2.1) * 0.055;
    headPitch = 0.12 + Math.sin(t * 2.1 - 0.5) * 0.06;
    expression = 'happy';
  } else if (t < 33.4) {
    // Hears the giant berry tumbling! Snaps awake, looks toward seesaw!
    const u = smoothstep((t - 31.5) / 1.9);
    rotY = lerp(-0.45, -1.25, u);
    headPitch = -0.22;
    sy = 1.0 + Math.sin(t * 14) * 0.05;
    expression = 'wide';
  } else if (t < 35.8) {
    // STARTLED CARTOON POP-JUMP when the seesaw slams!
    const dt = t - 33.4;
    rotY = -0.68;
    if (dt < 1.1) {
      const u = dt / 1.1;
      y = TIER_HEIGHTS.lower + Math.sin(u * Math.PI) * 1.15;
      sy = u < 0.25 ? 1.35 : u > 0.85 ? 0.68 : 1.05;
      armSwing = 1.3;
    } else {
      sy = impactSquashPulse(t, 34.5, 0.34, 0.7);
    }
    expression = 'wide';
  } else if (t < 40.0) {
    // Watches the berry land safely in the cart, hops happily toward Poko
    const u = smoothstep((t - 35.8) / 4.2);
    x = lerp(baseX, 3.65, u);
    z = lerp(baseZ, 5.45, u);
    rotY = lerp(-0.68, -0.18, u);
    y = TIER_HEIGHTS.lower + Math.abs(Math.sin(t * 7.5)) * 0.16;
    waddleRoll = Math.sin(t * 7.5) * 0.16;
    expression = 'happy';
  } else {
    // Act 6: Joyous rhythmic dance bounce facing front 3/4
    x = 3.65;
    z = 5.45;
    rotY = -0.18 + Math.sin((t - 40) * 2.2) * 0.25;
    const beat = (t - 40.0) * 3.8 + 0.5;
    const hop = Math.max(0, Math.sin(beat * Math.PI));
    y = TIER_HEIGHTS.lower + hop * 0.3;
    sy = hop > 0.05 ? 1.0 + hop * 0.16 : 0.88;
    armSwing = 0.75 + hop * 0.45;
    waddleRoll = Math.sin(beat * 0.5 * Math.PI) * 0.15;
    expression = 'happy';
  }

  const sq = volumePreservingSquash(sy);
  return {
    position: { x, y, z },
    rotationY: rotY,
    waddleRoll,
    pitchTilt,
    squashY: sq.squashY,
    squashXZ: sq.squashXZ,
    headPitch,
    headYaw,
    armSwing,
    footStride,
    secondaryLag: Math.sin(t * 4) * 0.1,
    expression,
    blink: expression === 'wide' ? 0 : computeBlink(t, 1.9),
    propPopY: 0,
    somersaultX: 0,
  };
}

/** Evaluates Bloop (bouncy lavender star-chick) */
function evaluateBloop(t: number): CharacterPose {
  let x = -0.9;
  let z = 3.8;
  let y = TIER_HEIGHTS.lower;
  let rotY = 0.4;
  let waddleRoll = 0;
  let pitchTilt = 0;
  let sy = 1.0;
  let armSwing = 0;
  let expression: FacialExpression = 'cheerful';

  if (t < 15.0) {
    // Cheerfully hopping along the lower garden & watching Poko climb
    const patrol = Math.sin(t * 0.55);
    x = -1.1 + patrol * 1.1;
    z = 3.4 + Math.cos(t * 0.55) * 0.6;
    const hop = Math.abs(Math.sin(t * 5.2));
    y = TIER_HEIGHTS.lower + hop * 0.35;
    sy = 0.88 + hop * 0.24;
    rotY = Math.atan2(1.4 - x, -3.5 - z);
    armSwing = hop * 0.9;
    expression = 'cheerful';
  } else if (t < 27.5) {
    // Runs excitedly toward the bouncy mushroom to try to help catch the berry
    const u = smoothstep((t - 15.0) / 12.5);
    x = lerp(-0.5, LANDMARKS.bouncyMushroom.x, u);
    z = lerp(3.4, LANDMARKS.bouncyMushroom.z, u);
    const hop = Math.abs(Math.sin(t * 7.4));
    y = TIER_HEIGHTS.lower + hop * 0.42;
    sy = 0.86 + hop * 0.28;
    rotY = 0.5;
    armSwing = 0.6 + hop * 0.7;
    expression = 'wide';
  } else if (t < 33.0) {
    // BOING!! Bounces high off the plump red-spotted mushroom like a trampoline!
    const dt = t - 27.5;
    const mushX = LANDMARKS.bouncyMushroom.x;
    const mushZ = LANDMARKS.bouncyMushroom.z;
    if (dt < 2.0) {
      // Hop onto mushroom cap
      const u = dt / 2.0;
      x = mushX;
      z = mushZ;
      y = TIER_HEIGHTS.lower + 0.55 + Math.abs(Math.sin(u * Math.PI)) * 0.7;
      sy = u > 0.85 ? 0.66 : 1.1;
      rotY = 0.8 + u * 0.6;
      expression = 'wide';
    } else if (dt < 4.2) {
      // Giant celebratory mushroom trampoline boing!
      const u = (dt - 2.0) / 2.2;
      x = lerp(mushX, 0.3, u);
      z = lerp(mushZ, 5.4, u);
      y = TIER_HEIGHTS.lower + 0.45 * (1 - u) + Math.sin(u * Math.PI) * 2.45;
      sy = u < 0.2 ? 1.4 : u > 0.85 ? 0.7 : 1.05;
      rotY = 0.8 + u * Math.PI * 2; // joyful mid-air spin!
      armSwing = 1.4;
      expression = 'happy';
    } else {
      x = 0.3;
      z = 5.4;
      y = TIER_HEIGHTS.lower;
      sy = impactSquashPulse(t, 31.7, 0.35, 0.8);
      rotY = 0.9;
      expression = 'happy';
    }
  } else if (t < 40.0) {
    // Hops over to the Berry Cart celebration
    const u = smoothstep((t - 33.0) / 7.0);
    x = lerp(0.3, 1.35, u);
    z = lerp(5.4, 5.55, u);
    const hop = Math.abs(Math.sin(t * 6.5));
    y = TIER_HEIGHTS.lower + hop * 0.32;
    sy = 0.9 + hop * 0.2;
    rotY = 0.7;
    armSwing = 0.7 + hop * 0.5;
    expression = 'cheerful';
  } else {
    // Act 6: Victory bounce dance!
    x = 1.35;
    z = 5.55;
    const beat = (t - 40.0) * 3.8 + 0.25;
    const hop = Math.max(0, Math.sin(beat * Math.PI));
    y = TIER_HEIGHTS.lower + hop * 0.48;
    sy = hop > 0.05 ? 1.0 + hop * 0.22 : 0.84;
    rotY = 0.6 + Math.sin(beat * 0.5 * Math.PI) * 0.35;
    armSwing = 1.0 + hop * 0.4;
    waddleRoll = Math.sin(beat * 0.5 * Math.PI) * 0.16;
    expression = 'happy';
  }

  const sq = volumePreservingSquash(sy);
  return {
    position: { x, y, z },
    rotationY: rotY,
    waddleRoll,
    pitchTilt,
    squashY: sq.squashY,
    squashXZ: sq.squashXZ,
    headPitch: -0.05,
    headYaw: 0,
    armSwing,
    footStride: 0,
    secondaryLag: Math.sin(t * 7) * 0.22,
    expression,
    blink: expression === 'wide' ? 0 : computeBlink(t, 2.8),
    propPopY: 0,
    somersaultX: 0,
  };
}

/** Evaluates Grandpa Pip (cozy sun-hat elder outside the cottage on Tier 2) */
function evaluateGrandpaPip(t: number): CharacterPose {
  const x = LANDMARKS.grandpaPip.x;
  const z = LANDMARKS.grandpaPip.z;
  let y = TIER_HEIGHTS.village;
  let rotY = 0.55;
  let sy = 1.0;
  let headYaw = 0;
  let armSwing = 0;
  let propPopY = 0;
  let expression: FacialExpression = 'cheerful';

  if (t < 25.8) {
    // Gently tending the garden outside his cottage
    sy = 1.0 + Math.sin(t * 2.6) * 0.035;
    rotY = 0.55 + Math.sin(t * 0.7) * 0.25;
    armSwing = Math.sin(t * 2.6) * 0.28;
    expression = 'cheerful';
  } else if (t < 29.2) {
    // WHOA!! Giant berry bounces right past him — straw hat pops straight up with cartoon hang-time!
    const dt = t - 25.8;
    rotY = lerp(0.55, 1.35, smoothstep(clamp(dt / 0.5, 0, 1)));
    expression = 'wide';
    if (dt < 1.9) {
      const u = dt / 1.9;
      // Hat pops up rapidly, hangs briefly, settles back onto head!
      propPopY = Math.pow(Math.sin(u * Math.PI), 0.7) * 0.92;
      sy = u < 0.2 ? 0.76 : u < 0.45 ? 1.18 : 1.0;
      y = TIER_HEIGHTS.village + (u < 0.5 ? Math.sin(u * 2 * Math.PI) * 0.25 : 0);
    }
    headYaw = Math.sin(dt * 4) * 0.25;
  } else if (t < 40.0) {
    // Looks down toward Tier 1 Berry Cart to watch the finale
    rotY = 0.65;
    sy = 1.0 + Math.sin(t * 3.5) * 0.04;
    expression = t > 36.6 ? 'happy' : 'cheerful';
    if (t > 36.6) {
      armSwing = Math.sin(t * 10) * 0.7; // clapping!
    }
  } else {
    // Act 6: Cheerful clapping & rhythmic chuckle bounce from the porch!
    rotY = 0.5;
    const beat = (t - 40.0) * 3.8;
    const hop = Math.max(0, Math.sin(beat * Math.PI));
    y = TIER_HEIGHTS.village + hop * 0.16;
    sy = 0.95 + hop * 0.1;
    armSwing = 0.65 + Math.sin(beat * Math.PI * 2) * 0.45;
    propPopY = hop * 0.08;
    expression = 'happy';
  }

  const sq = volumePreservingSquash(sy);
  return {
    position: { x, y, z },
    rotationY: rotY,
    waddleRoll: Math.sin(t * 3.0) * 0.06,
    pitchTilt: 0,
    squashY: sq.squashY,
    squashXZ: sq.squashXZ,
    headPitch: t > 29.2 && t < 40.0 ? 0.22 : 0,
    headYaw,
    armSwing,
    footStride: 0,
    secondaryLag: 0,
    expression,
    blink: expression === 'wide' ? 0 : computeBlink(t, 0.9),
    propPopY,
    somersaultX: 0,
  };
}

/** Evaluates the Giant Golden Berry's comical bouncy trajectory */
function evaluateBerry(t: number): BerryPose {
  const hang = LANDMARKS.berryHangPos;
  let pos: Vec3 = { ...hang };
  let rotX = 0;
  let rotZ = 0;
  let sy = 1.0;
  let glow = 0.45;
  let inCart = false;

  if (t < 18.0) {
    // Gently dangling from the Giant Berry Tree with tempting shimmer
    const sway = Math.sin(t * 2.2) * 0.09;
    pos = {
      x: hang.x + sway,
      y: hang.y + Math.cos(t * 2.2) * 0.04,
      z: hang.z,
    };
    rotZ = sway * 1.6;
    glow = 0.55 + Math.sin(t * 4.5) * 0.2;
    if (t > 17.5) {
      // Poko tugging on it before snap!
      const tug = (t - 17.5) / 0.5;
      sy = 1.0 + tug * 0.22;
      pos.y -= tug * 0.14;
    }
  } else if (t < 18.8) {
    // Stem snaps! Brief celebratory pop-up hang-time
    const u = (t - 18.0) / 0.8;
    pos = {
      x: hang.x + u * 0.15,
      y: hang.y + Math.sin(u * Math.PI) * 0.42,
      z: hang.z + u * 0.2,
    };
    sy = 1.0 - Math.sin(u * Math.PI) * 0.15;
    rotX = u * 1.4;
    glow = 0.95;
  } else if (t < 20.0) {
    // Drops onto Tier 3 grass right beside Poko
    const u = (t - 18.8) / 1.2;
    pos = {
      x: lerp(hang.x + 0.15, 1.85, u),
      y: lerp(hang.y, TIER_HEIGHTS.orchard + 0.55, u * u),
      z: lerp(hang.z + 0.2, -3.05, u),
    };
    sy = lerp(1.0, 1.26, u);
    rotX = 1.4 + u * 2.8;
  } else if (t < 24.4) {
    // Bounce 1: Rebounds from Tier 3 grass -> onto upper ramp 2->3!
    const u = (t - 20.0) / 4.4;
    if (u < 0.55) {
      const s = u / 0.55;
      pos = parabolicArc(
        { x: 1.85, y: TIER_HEIGHTS.orchard + 0.55, z: -3.05 },
        { x: 2.45, y: TIER_HEIGHTS.orchard + 0.55, z: -2.45 },
        1.25,
        s
      );
    } else {
      const s = (u - 0.55) / 0.45;
      pos = parabolicArc(
        { x: 2.45, y: TIER_HEIGHTS.orchard + 0.55, z: -2.45 },
        { x: 2.45, y: 3.25 + 0.55, z: -1.65 },
        0.95,
        s
      );
    }
    sy = impactSquashPulse(t, 20.0, 0.36, 0.65) * impactSquashPulse(t, 22.42, 0.32, 0.55);
    rotX = 4.2 + u * 9.5;
  } else if (t < 26.8) {
    // Bounce 2: Down ramp 2->3 onto Tier 2 village plaza (right past Grandpa Pip!)
    const u = (t - 24.4) / 2.4;
    pos = parabolicArc(
      { x: 2.45, y: 3.8, z: -1.65 },
      { x: 0.65, y: TIER_HEIGHTS.village + 0.55, z: 0.15 },
      1.65,
      u
    );
    sy = impactSquashPulse(t, 24.4, 0.34, 0.55);
    rotX = 13.7 + u * 7.5;
    rotZ = u * 1.8;
  } else if (t < 30.2) {
    // Bounce 3: Across Tier 2 plaza -> down Ramp 1->2 toward Tier 1
    const u = (t - 26.8) / 3.4;
    pos = parabolicArc(
      { x: 0.65, y: TIER_HEIGHTS.village + 0.55, z: 0.15 },
      { x: 1.25, y: 1.8 + 0.55, z: 2.35 },
      1.55,
      u
    );
    sy = impactSquashPulse(t, 26.8, 0.38, 0.6);
    rotX = 21.2 + u * 8.5;
    rotZ = 1.8 + u * 1.4;
  } else if (t < 33.4) {
    // Bounce 4: Drops squarely onto the Seesaw Plank on Tier 1!
    const u = (t - 30.2) / 3.2;
    pos = parabolicArc(
      { x: 1.25, y: 2.35, z: 2.35 },
      { x: LANDMARKS.seesaw.x - 0.55, y: TIER_HEIGHTS.lower + 0.72, z: LANDMARKS.seesaw.z },
      1.6,
      u
    );
    sy = impactSquashPulse(t, 30.2, 0.34, 0.55);
    rotX = 29.7 + u * 8.2;
  } else if (t < 36.6) {
    // TWANG! Seesaw catapults the Giant Golden Berry in a glorious high arc right into the Berry Cart!
    const u = (t - 33.4) / 3.2;
    pos = parabolicArc(
      { x: LANDMARKS.seesaw.x - 0.55, y: TIER_HEIGHTS.lower + 0.72, z: LANDMARKS.seesaw.z },
      { x: LANDMARKS.berryCart.x, y: TIER_HEIGHTS.lower + 1.18, z: LANDMARKS.berryCart.z },
      2.65,
      u
    );
    sy = u < 0.16 ? lerp(0.62, 1.38, u / 0.16) : 1.0 + Math.sin(u * Math.PI) * 0.12;
    rotX = 37.9 + u * 11.0;
    rotZ = 3.2 + u * 3.0;
    glow = 0.85;
  } else {
    // Snugly nestled in the wooden Berry Cart with victorious wobble & golden glow!
    inCart = true;
    const bounce = impactSquashPulse(t, 36.6, 0.35, 1.1);
    pos = {
      x: LANDMARKS.berryCart.x,
      y: TIER_HEIGHTS.lower + 1.18 + Math.max(0, (1 - bounce) * 0.25),
      z: LANDMARKS.berryCart.z,
    };
    sy = bounce;
    if (t >= 40.0) {
      // Gentle rhythmic glow pulse during picnic celebration
      const beat = Math.sin((t - 40.0) * 3.8 * Math.PI);
      sy = 1.0 + beat * 0.06;
      glow = 0.7 + beat * 0.22;
    }
    rotX = 0.15;
    rotZ = Math.sin(t * 2.4) * 0.08;
  }

  const sq = volumePreservingSquash(sy);
  return {
    position: pos,
    rotationX: rotX,
    rotationZ: rotZ,
    squashY: sq.squashY,
    squashXZ: sq.squashXZ,
    glow,
    inCart,
  };
}

/** Choreographs Pixar-grade camera staging across all 6 acts */
function evaluateCamera(t: number, poko: CharacterPose, berry: BerryPose): CameraKeyframe {
  // Shot 1 (0-7s): Warm sweeping miniature crane establishing shot with generous headroom for windmill & tree
  if (t < 7.0) {
    const u = easeInOutCubic(t / 7.0);
    const angle = lerp(-0.34, 0.22, u);
    const radius = lerp(19.6, 16.0, u);
    return {
      position: {
        x: Math.sin(angle) * radius,
        y: lerp(10.6, 8.2, u),
        z: Math.cos(angle) * radius,
      },
      target: {
        x: lerp(0.0, 0.3, u),
        y: lerp(2.55, 2.8, u),
        z: lerp(-0.35, -0.65, u),
      },
      fov: 34,
      dofFocus: radius,
    };
  }

  // Shot 2 (7-15s): Medium tracking shot following Poko's clumsy climb up the terraces
  if (t < 15.0) {
    const u = smoothstep((t - 7.0) / 8.0);
    return {
      position: {
        x: lerp(8.4, 7.6, u),
        y: lerp(5.4, 7.4, u),
        z: lerp(5.6, 2.4, u),
      },
      target: {
        x: lerp(poko.position.x, 1.5, 0.35),
        y: lerp(poko.position.y + 0.7, 4.9, u * 0.5),
        z: lerp(poko.position.z, -3.5, 0.35),
      },
      fov: 32,
      dofFocus: 11.5,
    };
  }

  // Shot 3 (15-23s): Unobstructed low-angle Pixar hero shot beneath the Giant Berry Tree arch!
  if (t < 23.0) {
    const u = smoothstep((t - 15.0) / 8.0);
    const camPos = {
      x: lerp(-1.55, -0.55, u),
      y: lerp(4.85, 5.25, u),
      z: lerp(2.95, 2.55, u),
    };
    const trackY = lerp(poko.position.y + 0.95, berry.position.y, 0.52);
    return {
      position: camPos,
      target: {
        x: lerp(1.45, 1.55, u),
        y: clamp(trackY, 4.95, 6.35),
        z: lerp(-3.25, -3.15, u),
      },
      fov: 33,
      dofFocus: 7.4,
    };
  }

  // Shot 4 (23-32s): Slapstick lateral dolly tracking berry + Poko tumbling across tiers
  if (t < 32.0) {
    const u = smoothstep((t - 23.0) / 9.0);
    return {
      position: {
        x: lerp(9.4, 8.2, u),
        y: lerp(7.0, 5.5, u),
        z: lerp(4.4, 9.8, u),
      },
      target: {
        x: lerp(berry.position.x, poko.position.x, 0.45),
        y: lerp(berry.position.y, poko.position.y + 0.65, 0.45),
        z: lerp(berry.position.z, poko.position.z, 0.45),
      },
      fov: 33,
      dofFocus: 11.4,
    };
  }

  // Shot 5 (32-40s): Wide-medium comedic staging keeping Seesaw, Berry arc, Cast & Cart cleanly above dock!
  if (t < 40.0) {
    const u = smoothstep((t - 32.0) / 8.0);
    return {
      position: {
        x: lerp(-2.35, 0.65, u),
        y: lerp(4.55, 5.1, u),
        z: lerp(12.2, 12.6, u),
      },
      target: {
        x: lerp(2.05, 3.1, u),
        y: lerp(2.15, 2.55, u) + Math.max(0, (berry.position.y - 2.8) * 0.34),
        z: lerp(4.35, 4.4, u),
      },
      fov: 33,
      dofFocus: 10.2,
    };
  }

  // Shot 6 (40-48s): Warm Golden Hour hero pull-back panorama over the full diorama
  const u = easeInOutCubic((t - 40.0) / 8.0);
  const startPos: Vec3 = { x: 1.6, y: 4.8, z: 12.4 };
  const endPos: Vec3 = { x: -10.8, y: 12.0, z: 18.6 };
  return {
    position: lerpVec3(startPos, endPos, u),
    target: {
      x: lerp(2.6, 0.0, u),
      y: lerp(1.9, 2.1, u),
      z: lerp(4.6, -0.3, u),
    },
    fov: lerp(32, 34, u),
    dofFocus: lerp(10.5, 21.5, u),
  };
}

/**
 * Evaluates the entire 3D film state deterministically at timestamp `rawTime`.
 */
export function evaluateFilmTimeline(rawTime: number): FilmFrameState {
  const t = ((rawTime % FILM_DURATION) + FILM_DURATION) % FILM_DURATION;
  const act = getActAtTime(t);
  const actProgress = clamp(
    (t - act.startTime) / Math.max(0.001, act.endTime - act.startTime),
    0,
    1
  );

  const poko = evaluatePoko(t);
  const mochi = evaluateMochi(t);
  const bloop = evaluateBloop(t);
  const pip = evaluateGrandpaPip(t);
  const berry = evaluateBerry(t);
  const camera = evaluateCamera(t, poko, berry);

  // Opening pop-in wave (0 -> 4.5s blooms all flowers & mushrooms crisply from south to north)
  const popInWave = clamp(t / 4.2, 0, 1.5);

  // Seesaw tilt angle reacts dramatically at t = 33.4s
  let seesawTilt = 0.24; // left side up ready for landing
  if (t >= 33.3 && t < 35.8) {
    const dt = t - 33.3;
    seesawTilt = -0.28 + Math.exp(-3.4 * dt) * Math.cos(dt * 12) * 0.38;
  } else if (t >= 35.8) {
    seesawTilt = lerp(-0.28, 0.24, smoothstep((t - 35.8) / 4.0));
  }

  // Bouncy mushroom cap squashes cleanly when Bloop launches at t = 29.5s
  const mushroomSquash = impactSquashPulse(t, 29.5, 0.42, 0.9);

  // Berry cart bounces warmly when the Giant Berry lands at t = 36.6s
  const cartBounce = impactSquashPulse(t, 36.6, 0.28, 0.85);

  // Warm golden hour tint ramps gently during Act 6 (40-48s) and fades cleanly back at loop seam
  let goldenWarmth = 0;
  if (t >= 39.0 && t < 46.2) {
    goldenWarmth = smoothstep((t - 39.0) / 3.5);
  } else if (t >= 46.2) {
    goldenWarmth = 1.0 - smoothstep((t - 46.2) / 1.8);
  }

  return {
    time: t,
    act,
    actProgress,
    popInWave,
    seesawTilt,
    mushroomSquash,
    cartBounce,
    windmillAngle: t * 0.72,
    goldenWarmth,
    poko,
    mochi,
    bloop,
    pip,
    berry,
    camera,
  };
}
