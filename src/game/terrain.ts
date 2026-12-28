import type { LandmarkDef } from './types';

export const WORLD_HALF_SIZE = 280;
export const PLAYABLE_MIN_X = -170;
export const PLAYABLE_MAX_X = 170;
export const PLAYABLE_MIN_Z = -185;
export const PLAYABLE_MAX_Z = 152;
export const WATER_LEVEL = -0.35;

export const LANDMARKS: LandmarkDef[] = [
  { id: 'overlook', name: 'Solmere Overlook', x: 0, z: 28, radius: 18, region: 'Town Edge', description: 'Where the last valley bus stopped and Muzammil met Aariz.', fastTravel: true },
  { id: 'square', name: 'Town Square', x: 0, z: 0, radius: 20, region: 'Solmere', description: 'The sunlit fountain heart of modern Solmere.', fastTravel: true },
  { id: 'garage', name: 'Apex Garage & Fuel', x: -26, z: -18, radius: 16, region: 'Solmere', description: 'Service station, workshop bay, and parked valley vehicles.', fastTravel: true },
  { id: 'cafe', name: 'Solmere Café & Store', x: 24, z: -17, radius: 15, region: 'Solmere', description: 'Mira’s cozy café and town notice chalkboard.', fastTravel: true },
  { id: 'cottage', name: "Subhan's Cottage", x: 28, z: 17, radius: 13, region: 'Solmere', description: 'Subhan’s rented timber cottage overlooking the square.', fastTravel: true },
  { id: 'relay', name: 'Radio Relay Office', x: -27, z: 17, radius: 13, region: 'Solmere', description: 'Backup electrical switching office for the ridge towers.', fastTravel: true },
  { id: 'bridge', name: 'Whispering Bridge', x: 0, z: 75, radius: 18, region: 'River Valley', description: 'Old stone arch bridge spanning the alpine river.', fastTravel: true },
  { id: 'boathouse', name: 'River Boathouse', x: -38, z: 62, radius: 15, region: 'River Valley', description: 'Weathered timber dock holding reserve supplies.', fastTravel: true },
  { id: 'sanctuary', name: 'Lantern Sanctuary', x: 26, z: 96, radius: 16, region: 'Countryside', description: 'Ancient twin pressure plates overlooking the south meadow.', fastTravel: true },
  { id: 'traveler', name: 'Forest Road Camp', x: -68, z: 16, radius: 14, region: 'Pinewood', description: 'A quiet pullout where a traveler’s generator stalled.', fastTravel: false },
  { id: 'ranger', name: 'Ranger Lookout', x: -98, z: -28, radius: 14, region: 'Pinewood', description: 'Elevated cedar watch cabin deep in the forest.', fastTravel: true },
  { id: 'ring', name: 'Ancient Tree Ring', x: -82, z: -74, radius: 14, region: 'Pinewood', description: 'Quiet moss clearing humming with faint resonance.', fastTravel: false },
  { id: 'grotto', name: 'Moss Grotto', x: -124, z: -52, radius: 15, region: 'Pinewood', description: 'Hidden rock overhang concealing a mineral shard.', fastTravel: false },
  { id: 'mansion', name: 'Blackwood Mansion', x: 116, z: -62, radius: 24, region: 'East Ridge', description: 'Abandoned hillside estate hiding Subhan’s second tape.', fastTravel: true },
  { id: 'observatory', name: 'Old Observatory', x: 8, z: -146, radius: 22, region: 'North Peak', description: 'High mountain dome overlooking the entire valley of Solmere.', fastTravel: true },
  { id: 'cave', name: 'Echo Vault Entrance', x: -108, z: -124, radius: 18, region: 'North Cliffs', description: 'Secret cave leading into the underground listening chamber.', fastTravel: true },
];

/** Center Z coordinate of the east-west Whispering River for any X. */
export function riverCenterZ(x: number): number {
  return 75 + Math.sin(x * 0.022) * 11 + Math.cos(x * 0.011) * 6;
}

/** Half-width of the river channel at any X. */
export function riverHalfWidth(x: number): number {
  return 8.5 + Math.sin(x * 0.05) * 1.4;
}

export function isOnBridge(x: number, z: number): boolean {
  return Math.abs(x) <= 5.4 && z >= 56 && z <= 95;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function hash2(x: number, z: number): number {
  return Math.sin(x * 0.061 + z * 0.047) * 0.5 + Math.cos(x * 0.031 - z * 0.073) * 0.5;
}

/** Distance from point (x,z) to the main road centerlines. */
export function roadFactor(x: number, z: number): number {
  // North-South main highway from Observatory (-146) to south countryside (135)
  const nsCenter = z < -55 ? Math.sin((z + 55) * 0.032) * 14 : 0;
  const dNS = z >= -155 && z <= 135 ? Math.abs(x - nsCenter) : 999;

  // East-West town road from Pinewood (-118) to Mansion driveway (104)
  const ewCenter = x > 52 ? -smoothstep(52, 102, x) * 44 : x < -55 ? Math.sin((x + 55) * 0.035) * 12 : 0;
  const dEW = x >= -118 && x <= 106 ? Math.abs(z - ewCenter) : 999;

  // Forest connector trail from (-82, -20) to Echo Vault cave (-108, -118)
  const dCaveTrail =
    z >= -124 && z <= -18 && x >= -125 && x <= -68
      ? Math.abs(x - (-88 - smoothstep(-18, -120, z) * 20))
      : 999;

  // Observatory road curve to Mansion plateau
  const minDist = Math.min(dNS, dEW, dCaveTrail + 0.8);
  return 1 - smoothstep(4.6, 8.2, minDist);
}

/** Check whether (x,z) lies on a paved/gravel road surface. */
export function isOnRoad(x: number, z: number): boolean {
  return roadFactor(x, z) > 0.35;
}

/** Continuous deterministic terrain elevation at world coordinates (x, z). */
export function groundHeightAt(x: number, z: number): number {
  // Base gentle valley undulation
  let h = 2.0 + hash2(x, z) * 1.15 + Math.sin(x * 0.018) * 0.9 + Math.cos(z * 0.02) * 0.7;

  // Flatten modern town plateau tightly so buildings sit flush
  const townDist = Math.max(Math.abs(x) / 48, Math.abs(z + 2) / 38);
  const townMask = 1 - smoothstep(0.75, 1.25, townDist);
  h = h * (1 - townMask) + 2.0 * townMask;

  // Northern mountain rise towards Old Observatory at (8, -146)
  if (z < -42) {
    const northRise = smoothstep(-42, -162, z) * 21.0;
    const ridgeNoise = Math.sin(x * 0.045) * 3.8 * smoothstep(-60, -140, z);
    h += northRise + Math.max(0, ridgeNoise);
  }

  // Observatory flat circular summit terrace at (8, -146)
  const obsDist = Math.hypot(x - 8, z + 146);
  const obsMask = 1 - smoothstep(14, 28, obsDist);
  h = h * (1 - obsMask) + 23.0 * obsMask;

  // Smooth winding ramp along Observatory road
  if (z < -42 && z > -148) {
    const roadX = Math.sin((z + 55) * 0.032) * 14;
    const dRoad = Math.abs(x - roadX);
    if (dRoad < 12) {
      const rampH = 2.0 + smoothstep(-45, -138, z) * 21.0;
      const roadBlend = 1 - smoothstep(5.5, 12, dRoad);
      h = h * (1 - roadBlend) + rampH * roadBlend;
    }
  }

  // Blackwood Mansion elevated east ridge terrace at (116, -62)
  const mansionDist = Math.hypot((x - 116) * 0.85, z + 62);
  const mansionMask = 1 - smoothstep(24, 48, mansionDist);
  h = h * (1 - mansionMask) + 6.4 * mansionMask;

  // Mansion driveway ramp from (52, 0) to (102, -44)
  if (x >= 48 && x <= 108 && z >= -52 && z <= 8) {
    const t = smoothstep(52, 102, x);
    const roadZ = -t * 44;
    const dDrive = Math.abs(z - roadZ);
    if (dDrive < 11) {
      const driveH = 2.0 + t * 4.4;
      const blend = 1 - smoothstep(5.2, 11, dDrive);
      h = h * (1 - blend) + driveH * blend;
    }
  }

  // Echo Vault cave clearing terrace at (-108, -124)
  const caveDist = Math.hypot(x + 108, z + 124);
  const caveMask = 1 - smoothstep(14, 30, caveDist);
  h = h * (1 - caveMask) + 10.5 * caveMask;

  // Trail ramp to cave clearing
  if (z >= -124 && z <= -18 && x >= -126 && x <= -68) {
    const t = smoothstep(-18, -120, z);
    const trailX = -88 - t * 20;
    const dTrail = Math.abs(x - trailX);
    if (dTrail < 10) {
      const trailH = 2.0 + t * 8.5;
      const blend = 1 - smoothstep(4.5, 10, dTrail);
      h = h * (1 - blend) + trailH * blend;
    }
  }

  // Whispering River channel carving
  const rz = riverCenterZ(x);
  const rw = riverHalfWidth(x);
  const dRiver = Math.abs(z - rz);
  if (dRiver < rw + 14) {
    const bankMask = 1 - smoothstep(rw * 0.55, rw + 14, dRiver);
    const riverBed = WATER_LEVEL - 2.35;
    h = h * (1 - bankMask) + riverBed * bankMask;
  }

  // Boathouse flat pullout at (-38, 60)
  const boatDist = Math.hypot(x + 38, z - 58);
  const boatMask = 1 - smoothstep(8, 16, boatDist);
  h = h * (1 - boatMask) + 1.15 * boatMask;

  // Lantern Sanctuary flat plateau at (26, 96)
  const sancDist = Math.hypot(x - 26, z - 98);
  const sancMask = 1 - smoothstep(10, 20, sancDist);
  h = h * (1 - sancMask) + 2.2 * sancMask;

  // Outer natural alpine ring enclosing the playable valley seamlessly
  const edgeX = Math.max(0, Math.abs(x) - 160);
  const edgeZNorth = Math.max(0, -172 - z);
  const edgeZSouth = Math.max(0, z - 140);
  const rimDist = Math.max(edgeX, edgeZNorth, edgeZSouth);
  if (rimDist > 0) {
    const rimRise = smoothstep(0, 78, rimDist) * 44;
    const crags = Math.abs(Math.sin(x * 0.055 + z * 0.04)) * 12 * smoothstep(5, 65, rimDist);
    h += rimRise + crags;
  }

  return h;
}

/** Surface height walkable/drivable by entities (includes bridge deck). */
export function surfaceHeightAt(x: number, z: number): number {
  if (isOnBridge(x, z)) {
    const t = Math.abs(z - 75.5) / 19.5;
    return 2.0 + Math.cos(Math.min(1, t) * Math.PI * 0.5) * 1.65;
  }
  return groundHeightAt(x, z);
}

/** Check if position is deep water (not on bridge). */
export function isDeepWater(x: number, z: number): boolean {
  if (isOnBridge(x, z)) return false;
  return groundHeightAt(x, z) < WATER_LEVEL - 0.35;
}

/** Region / Location display info for HUD. */
export function getLocationInfo(x: number, z: number): { name: string; region: string } {
  let closest = LANDMARKS[0];
  let bestDist = Infinity;
  for (const lm of LANDMARKS) {
    const d = Math.hypot(x - lm.x, z - lm.z);
    if (d <= lm.radius && d < bestDist) {
      bestDist = d;
      closest = lm;
    }
  }
  if (bestDist < Infinity) return { name: closest.name, region: closest.region };
  if (z < -95 && x < -45) return { name: 'North Cliffs', region: 'Highland Pass' };
  if (z < -70) return { name: 'Summit Switchbacks', region: 'North Peak' };
  if (x < -48 && z < 48) return { name: 'Solmere Pinewood', region: 'Dense Forest' };
  if (x > 68 && z < -10) return { name: 'East Ridge', region: 'Blackwood Grounds' };
  if (z > 55 && z < 96) return { name: 'Whispering River', region: 'River Valley' };
  if (z >= 96) return { name: 'South Meadow', region: 'Countryside' };
  return { name: 'Solmere Outskirts', region: 'Valley Road' };
}

/** Estimate terrain surface normal via finite differences. */
export function terrainNormalAt(x: number, z: number): { nx: number; ny: number; nz: number } {
  const e = 0.8;
  const hL = surfaceHeightAt(x - e, z);
  const hR = surfaceHeightAt(x + e, z);
  const hD = surfaceHeightAt(x, z - e);
  const hU = surfaceHeightAt(x, z + e);
  const nx = hL - hR;
  const ny = 2 * e;
  const nz = hD - hU;
  const len = Math.hypot(nx, ny, nz) || 1;
  return { nx: nx / len, ny: ny / len, nz: nz / len };
}
