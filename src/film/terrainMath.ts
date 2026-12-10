/**
 * Pure geometric definitions and ground-height math for Sunny Terrace.
 * Shared by the 3D diorama builder, character choreography, and unit tests.
 */

export interface TerraceBlockDef {
  id: string;
  tier: 0 | 1 | 2 | 3;
  /** Center X in world units */
  x: number;
  /** Center Z in world units */
  z: number;
  /** Width along X */
  width: number;
  /** Depth along Z */
  depth: number;
  /** Top surface elevation Y */
  topY: number;
  /** Thickness of the block downward from topY */
  height: number;
  /** Visual surface kind */
  surface: 'sand' | 'grass' | 'meadow' | 'orchard' | 'plaza';
}

export interface RampDef {
  id: string;
  minX: number;
  maxX: number;
  /** Z where ramp starts (lower elevation) */
  startZ: number;
  /** Z where ramp ends (higher elevation) */
  endZ: number;
  startY: number;
  endY: number;
  steps: number;
}

export const WATER_LEVEL = -0.38;

export const TIER_HEIGHTS = {
  beach: 0.0,
  lower: 1.0,
  village: 2.4,
  orchard: 4.0,
} as const;

/**
 * Modular gently-beveled blocky terraces forming Pokopia's cozy stepped diorama island.
 * Overlapping rectangles create rich stepped silhouettes rather than a plain rectangular slab.
 */
export const TERRACE_BLOCKS: TerraceBlockDef[] = [
  // Tier 0: Warm sandy shoreline foundation
  {
    id: 'beach-main',
    tier: 0,
    x: 0.0,
    z: 0.4,
    width: 19.6,
    depth: 17.6,
    topY: TIER_HEIGHTS.beach,
    height: 1.4,
    surface: 'sand',
  },
  {
    id: 'beach-south-cove',
    tier: 0,
    x: -2.2,
    z: 8.8,
    width: 11.4,
    depth: 3.4,
    topY: TIER_HEIGHTS.beach,
    height: 1.4,
    surface: 'sand',
  },
  {
    id: 'beach-east-spit',
    tier: 0,
    x: 9.4,
    z: 1.8,
    width: 3.4,
    depth: 9.6,
    topY: TIER_HEIGHTS.beach,
    height: 1.4,
    surface: 'sand',
  },

  // Tier 1: Lower Sunny Meadow (Berry Cart, Mochi, Seesaw, Bouncy Mushroom)
  {
    id: 'lower-main',
    tier: 1,
    x: 0.2,
    z: 0.6,
    width: 15.8,
    depth: 13.4,
    topY: TIER_HEIGHTS.lower,
    height: 1.15,
    surface: 'grass',
  },
  {
    id: 'lower-south-apron',
    tier: 1,
    x: 1.0,
    z: 6.4,
    width: 11.4,
    depth: 3.6,
    topY: TIER_HEIGHTS.lower,
    height: 1.15,
    surface: 'meadow',
  },
  {
    id: 'lower-west-garden',
    tier: 1,
    x: -7.0,
    z: 2.6,
    width: 4.2,
    depth: 7.4,
    topY: TIER_HEIGHTS.lower,
    height: 1.15,
    surface: 'meadow',
  },

  // Tier 2: Central Village Terrace (Cottage, Grandpa Pip, Cobble Plaza)
  {
    id: 'village-main',
    tier: 2,
    x: -0.6,
    z: -2.5,
    width: 13.0,
    depth: 8.2,
    topY: TIER_HEIGHTS.village,
    height: 1.55,
    surface: 'grass',
  },
  {
    id: 'village-east-balcony',
    tier: 2,
    x: 5.4,
    z: -1.4,
    width: 3.6,
    depth: 5.4,
    topY: TIER_HEIGHTS.village,
    height: 1.55,
    surface: 'meadow',
  },

  // Tier 3: Upper Orchard Bluff (Giant Berry Tree & Windmill)
  {
    id: 'orchard-main',
    tier: 3,
    x: -0.5,
    z: -4.7,
    width: 10.2,
    depth: 4.4,
    topY: TIER_HEIGHTS.orchard,
    height: 1.75,
    surface: 'orchard',
  },
  {
    id: 'orchard-tree-knoll',
    tier: 3,
    x: 1.8,
    z: -4.1,
    width: 5.2,
    depth: 3.4,
    topY: TIER_HEIGHTS.orchard,
    height: 1.75,
    surface: 'orchard',
  },
];

export const TERRACE_RAMPS: RampDef[] = [
  // Ramp connecting Lower Meadow (y=1.0) to Village Terrace (y=2.4)
  {
    id: 'ramp-1-to-2',
    minX: 0.2,
    maxX: 2.4,
    startZ: 3.3,
    endZ: 1.5,
    startY: TIER_HEIGHTS.lower,
    endY: TIER_HEIGHTS.village,
    steps: 6,
  },
  // Ramp connecting Village Terrace (y=2.4) to Orchard Bluff (y=4.0)
  {
    id: 'ramp-2-to-3',
    minX: 1.5,
    maxX: 3.5,
    startZ: -0.7,
    endZ: -2.5,
    startY: TIER_HEIGHTS.village,
    endY: TIER_HEIGHTS.orchard,
    steps: 6,
  },
];

/** Key landmark coordinates so props and animation choreography stay tightly synced */
export const LANDMARKS = {
  cottage: { x: -4.2, y: TIER_HEIGHTS.village, z: -0.4 },
  grandpaPip: { x: -1.7, y: TIER_HEIGHTS.village, z: 0.2 },
  windmill: { x: -3.5, y: TIER_HEIGHTS.orchard, z: -5.1 },
  berryTree: { x: 1.6, y: TIER_HEIGHTS.orchard, z: -4.6 },
  berryHangPos: { x: 1.25, y: TIER_HEIGHTS.orchard + 2.85, z: -3.55 },
  berryCart: { x: 4.1, y: TIER_HEIGHTS.lower, z: 4.1 },
  seesaw: { x: 1.6, y: TIER_HEIGHTS.lower, z: 4.2 },
  bouncyMushroom: { x: -1.7, y: TIER_HEIGHTS.lower, z: 4.3 },
  mochiHome: { x: 2.8, y: TIER_HEIGHTS.lower, z: 5.1 },
} as const;

/**
 * Evaluates the exact ground elevation at world (x, z), accounting for all
 * terraced blocks and connecting ramps so nothing ever floats or clips.
 */
export function getTerraceHeight(x: number, z: number): number {
  // Check ramps first (they bridge adjacent terrace edges smoothly)
  for (const ramp of TERRACE_RAMPS) {
    const minZ = Math.min(ramp.startZ, ramp.endZ);
    const maxZ = Math.max(ramp.startZ, ramp.endZ);
    if (x >= ramp.minX && x <= ramp.maxX && z >= minZ && z <= maxZ) {
      const span = ramp.endZ - ramp.startZ;
      const t = span === 0 ? 0 : (z - ramp.startZ) / span;
      const clampedT = Math.max(0, Math.min(1, t));
      return ramp.startY + (ramp.endY - ramp.startY) * clampedT;
    }
  }

  let highest = WATER_LEVEL;
  for (const block of TERRACE_BLOCKS) {
    const halfW = block.width * 0.5;
    const halfD = block.depth * 0.5;
    if (
      x >= block.x - halfW &&
      x <= block.x + halfW &&
      z >= block.z - halfD &&
      z <= block.z + halfD
    ) {
      if (block.topY > highest) {
        highest = block.topY;
      }
    }
  }
  return highest;
}

/**
 * Returns the discrete tier index (0..3) at (x, z), or -1 if over water.
 */
export function getTerraceTier(x: number, z: number): -1 | 0 | 1 | 2 | 3 {
  let highestTier: -1 | 0 | 1 | 2 | 3 = -1;
  for (const block of TERRACE_BLOCKS) {
    const halfW = block.width * 0.5;
    const halfD = block.depth * 0.5;
    if (
      x >= block.x - halfW &&
      x <= block.x + halfW &&
      z >= block.z - halfD &&
      z <= block.z + halfD
    ) {
      if (block.tier > highestTier) {
        highestTier = block.tier;
      }
    }
  }
  return highestTier;
}
