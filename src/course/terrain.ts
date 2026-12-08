import * as THREE from 'three';
import { SurfaceType } from '../types/game';
import {
  BUNKERS,
  BunkerSpec,
  FAIRWAY_WAYPOINTS,
  GREEN_SPEC,
  HOLE_INFO,
  Vec2,
} from './holeData';

// Precompute dense spline samples for smooth distance queries
const FAIRWAY_SAMPLES: Vec2[] = [];
(() => {
  const pts = FAIRWAY_WAYPOINTS;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const steps = 6;
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      FAIRWAY_SAMPLES.push({
        x: a.x + (b.x - a.x) * t,
        z: a.z + (b.z - a.z) * t,
      });
    }
  }
  FAIRWAY_SAMPLES.push(pts[pts.length - 1]);
})();

function distToSegmentSq(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const vx = bx - ax;
  const vz = bz - az;
  const wx = px - ax;
  const wz = pz - az;
  const lenSq = vx * vx + vz * vz;
  if (lenSq <= 1e-6) return wx * wx + wz * wz;
  let t = (wx * vx + wz * vz) / lenSq;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  const cx = ax + vx * t;
  const cz = az + vz * t;
  const dx = px - cx;
  const dz = pz - cz;
  return dx * dx + dz * dz;
}

export function getDistanceToFairwayCenter(x: number, z: number): number {
  let minSq = Infinity;
  for (let i = 0; i < FAIRWAY_SAMPLES.length - 1; i++) {
    const a = FAIRWAY_SAMPLES[i];
    const b = FAIRWAY_SAMPLES[i + 1];
    const dSq = distToSegmentSq(x, z, a.x, a.z, b.x, b.z);
    if (dSq < minSq) minSq = dSq;
  }
  return Math.sqrt(minSq);
}

function getBunkerNormalizedDist(x: number, z: number, b: BunkerSpec): number {
  const dx = x - b.x;
  const dz = z - b.z;
  const cos = Math.cos(b.rotation);
  const sin = Math.sin(b.rotation);
  const lx = dx * cos - dz * sin;
  const lz = dx * sin + dz * cos;
  return Math.sqrt((lx / b.rx) ** 2 + (lz / b.rz) ** 2);
}

export function getGreenNormalizedDist(x: number, z: number): number {
  const dx = (x - GREEN_SPEC.x) / GREEN_SPEC.rx;
  const dz = (z - GREEN_SPEC.z) / GREEN_SPEC.rz;
  return Math.sqrt(dx * dx + dz * dz);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function getIslandDistance(x: number, z: number): number {
  // Distance from main playable corridor/tee/green
  const dTee = Math.hypot(x - HOLE_INFO.teePos.x, z - HOLE_INFO.teePos.z);
  const dGreen = Math.hypot((x - GREEN_SPEC.x) * 0.9, (z - GREEN_SPEC.z) * 0.95);
  const dFairway = getDistanceToFairwayCenter(x, z);

  // Carve a scenic cove indentation on the right between tee and approach
  const coveDist = Math.hypot((x - 62) * 0.85, (z + 135) * 0.65);
  const covePush = coveDist < 34 ? (34 - coveDist) * 0.55 : 0;

  // Effective distance from island spine
  const spineDist = Math.min(dTee * 1.15, dGreen * 0.95, dFairway + covePush);
  return spineDist;
}

export function getBaseTerrainHeight(x: number, z: number): number {
  const dTee = Math.hypot(x - HOLE_INFO.teePos.x, z - HOLE_INFO.teePos.z);
  const dGreen = getGreenNormalizedDist(x, z);
  const dFairway = getDistanceToFairwayCenter(x, z);

  // Island elevation mask (drops below sea level outside ~42m from spine)
  const spineDist = getIslandDistance(x, z);
  const coastlineFalloff = smoothstep(32, 50, spineDist);
  let h = 2.6 - coastlineFalloff * 5.2; // +2.6m on island, -2.6m underwater

  // Tee Box elevated platform
  const teeBlend = 1 - smoothstep(6, 18, dTee);
  h += teeBlend * 1.3;

  // Gentle rolling mounds in the rough (kept flat on fairway & green)
  const roughMask = smoothstep(14, 28, dFairway) * (1 - smoothstep(36, 48, spineDist));
  const hills =
    Math.sin(x * 0.065 + z * 0.03) * 0.65 +
    Math.cos(z * 0.05 - x * 0.04) * 0.55;
  h += roughMask * Math.max(-0.2, hills + 0.35);

  // Fairway gentle undulation
  if (dFairway < 22 && dGreen > 1.2) {
    h += Math.sin(z * 0.035) * 0.28;
  }

  // Green undulating slopes (calibrated for readable Pangya putting)
  const greenMask = 1 - smoothstep(0.95, 1.35, dGreen);
  if (greenMask > 0) {
    const gx = x - GREEN_SPEC.x;
    const gz = z - GREEN_SPEC.z;
    // Keep near the pin relatively gentle while outer green has clear break
    const greenHeight =
      2.65 +
      0.34 * Math.sin(gx * 0.14 + 0.4) +
      0.28 * Math.cos(gz * 0.15 - 0.3) +
      0.14 * (gx / GREEN_SPEC.rx);
    h = h * (1 - greenMask) + greenHeight * greenMask;
  }

  // Bunker depressions
  for (const b of BUNKERS) {
    const bd = getBunkerNormalizedDist(x, z, b);
    if (bd < 1.25) {
      const bowl = 1 - smoothstep(0.35, 1.2, bd);
      h -= bowl * b.depth;
    }
  }

  return h;
}

export function getHeightAt(x: number, z: number): number {
  return getBaseTerrainHeight(x, z);
}

export function getSurfaceAt(x: number, z: number): SurfaceType {
  const h = getBaseTerrainHeight(x, z);
  if (h <= HOLE_INFO.waterLevel + 0.03) {
    return 'water';
  }

  // Check bounds
  const { minX, maxX, minZ, maxZ } = HOLE_INFO.worldBounds;
  if (x < minX + 4 || x > maxX - 4 || z < minZ + 4 || z > maxZ - 4) {
    return 'ob';
  }

  // Tee box
  if (
    Math.abs(x - HOLE_INFO.teePos.x) <= 5.5 &&
    Math.abs(z - HOLE_INFO.teePos.z) <= 5.5
  ) {
    return 'tee';
  }

  // Green
  if (getGreenNormalizedDist(x, z) <= 1.0) {
    return 'green';
  }

  // Bunkers
  for (const b of BUNKERS) {
    if (getBunkerNormalizedDist(x, z, b) <= 1.0) {
      return 'bunker';
    }
  }

  // Fairway (width varies slightly along the hole: ~18m half-width)
  const dFairway = getDistanceToFairwayCenter(x, z);
  if (dFairway <= 17.5 || getGreenNormalizedDist(x, z) <= 1.18) {
    return 'fairway';
  }

  // Sandy beach fringe near water (h < 0.55) counts as bunker-like sand or rough
  if (h < 0.55) {
    return 'bunker';
  }

  return 'rough';
}

export function getNormalAt(x: number, z: number, eps = 0.35): THREE.Vector3 {
  const hL = getHeightAt(x - eps, z);
  const hR = getHeightAt(x + eps, z);
  const hD = getHeightAt(x, z - eps);
  const hU = getHeightAt(x, z + eps);
  const normal = new THREE.Vector3(hL - hR, 2 * eps, hD - hU);
  return normal.normalize();
}

export function getGreenSlopeAt(x: number, z: number): { gx: number; gz: number } {
  const eps = 0.25;
  const hL = getHeightAt(x - eps, z);
  const hR = getHeightAt(x + eps, z);
  const hD = getHeightAt(x, z - eps);
  const hU = getHeightAt(x, z + eps);
  return {
    gx: (hR - hL) / (2 * eps),
    gz: (hU - hD) / (2 * eps),
  };
}

function generateCourseTexture(): THREE.CanvasTexture {
  const { minX, maxX, minZ, maxZ } = HOLE_INFO.worldBounds;
  const width = 768;
  const height = 1152;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(width, height);
  const data = img.data;

  const spanX = maxX - minX;
  const spanZ = maxZ - minZ;

  for (let py = 0; py < height; py++) {
    // v = 1 - py/height -> PlaneGeometry rotated -PI/2 has top (py=0) at minZ
    const z = minZ + (py / (height - 1)) * spanZ;
    for (let px = 0; px < width; px++) {
      const x = minX + (px / (width - 1)) * spanX;
      const idx = (py * width + px) * 4;

      const h = getBaseTerrainHeight(x, z);
      const surface = getSurfaceAt(x, z);
      const dFairway = getDistanceToFairwayCenter(x, z);
      const dGreen = getGreenNormalizedDist(x, z);

      // Subtle organic noise
      const noise =
        Math.sin(x * 0.9) * Math.cos(z * 0.9) * 6 +
        Math.sin(x * 2.3 + z * 1.7) * 3;

      let r = 80;
      let g = 160;
      let b = 70;

      if (h <= HOLE_INFO.waterLevel + 0.03) {
        // Underwater sandy seabed
        const depth = Math.min(1, Math.max(0, -h / 2.5));
        r = 195 - depth * 95;
        g = 185 - depth * 45;
        b = 140 - depth * 10;
      } else if (surface === 'bunker') {
        // Warm tropical bunker/beach sand
        r = 238 + noise * 0.5;
        g = 217 + noise * 0.5;
        b = 162 + noise * 0.4;
      } else if (surface === 'tee') {
        // Pangya signature emerald-teal tee grass + painted yellow/cyan emblem ring
        const dTee = Math.hypot(x - HOLE_INFO.teePos.x, z - HOLE_INFO.teePos.z);
        if (dTee > 3.6 && dTee < 4.55) {
          // Outer yellow emblem ring
          r = 240;
          g = 216;
          b = 58;
        } else if (dTee <= 3.6 && (Math.sin(x * 0.9 + z * 0.6) > 0.25 || dTee > 2.4)) {
          // Inner cyan wave swirl inside tee ring
          r = 28;
          g = 178;
          b = 215;
        } else {
          r = 22 + noise * 0.4;
          g = 186 + noise * 0.5;
          b = 132 + noise * 0.3;
        }
      } else if (surface === 'green') {
        // Pangya signature mowed green check pattern
        const sx = Math.floor((x + 200) / 2.6) % 2;
        const sz = Math.floor((z + 500) / 2.6) % 2;
        const checker = sx ^ sz ? 8 : -6;
        r = 52 + checker;
        g = 216 + checker;
        b = 112 + checker * 0.4;
      } else if (surface === 'fairway') {
        // Alternating mowed fairway stripes across Z
        const stripe = Math.floor((z + 500) / 5.5) % 2 === 0 ? 12 : -10;
        // Fringe collar around green
        if (dGreen <= 1.18 && dGreen > 1.0) {
          r = 46;
          g = 188;
          b = 102;
        } else {
          r = 56 + stripe + noise * 0.35;
          g = 202 + stripe + noise * 0.4;
          b = 104 + stripe * 0.4;
        }
      } else {
        // Winding sandy dirt path curving off left of tee box like Blue Lagoon Hole 1
        const pathCenterX = -8 - Math.max(0, -z) * 0.28 - Math.sin(z * 0.06) * 3.5;
        const onDirtPath = z < 4 && z > -95 && Math.abs(x - pathCenterX) < 1.35;
        if (onDirtPath) {
          r = 224 + noise * 0.5;
          g = 198 + noise * 0.5;
          b = 138 + noise * 0.4;
        } else {
          // Rough: rich teal-green grass blending into sandy shore near water
          const shoreBlend = 1 - smoothstep(0.5, 1.1, h);
          const roughR = 26 + noise * 0.5;
          const roughG = 162 + noise * 0.6;
          const roughB = 112 + noise * 0.4;
          // Soft border near fairway
          const fwBlend = 1 - smoothstep(17.5, 19.5, dFairway);
          r = roughR * (1 - shoreBlend) + 225 * shoreBlend + fwBlend * 18;
          g = roughG * (1 - shoreBlend) + 205 * shoreBlend + fwBlend * 24;
          b = roughB * (1 - shoreBlend) + 150 * shoreBlend;
        }
      }

      data[idx] = Math.max(0, Math.min(255, r));
      data[idx + 1] = Math.max(0, Math.min(255, g));
      data[idx + 2] = Math.max(0, Math.min(255, b));
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function createTerrainMesh(): THREE.Mesh {
  const { minX, maxX, minZ, maxZ } = HOLE_INFO.worldBounds;
  const spanX = maxX - minX;
  const spanZ = maxZ - minZ;

  const segX = 180;
  const segZ = 270;

  const geometry = new THREE.PlaneGeometry(spanX, spanZ, segX, segZ);
  geometry.rotateX(-Math.PI / 2);

  // Shift geometry so it covers [minX, maxX] x [minZ, maxZ]
  const centerX = (minX + maxX) / 2;
  const centerZ = (minZ + maxZ) / 2;
  geometry.translate(centerX, 0, centerZ);

  const posAttr = geometry.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    posAttr.setY(i, getBaseTerrainHeight(vx, vz));
  }
  geometry.computeVertexNormals();

  const texture = generateCourseTexture();
  const material = new THREE.MeshStandardMaterial({
    map: texture,
    roughness: 0.88,
    metalness: 0.02,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  mesh.name = 'CourseTerrain';
  return mesh;
}
