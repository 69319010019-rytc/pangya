import * as THREE from 'three';
import {
  ClubSpec,
  ImpactGrade,
  RockObstacle,
  SpecialShotType,
  SpinInput,
  SurfaceType,
  TreeObstacle,
  WindState,
} from '../types/game';
import { HOLE_INFO } from '../course/holeData';
import { getHeightAt, getNormalAt, getSurfaceAt } from '../course/terrain';
import { getSurfacePowerMultiplier } from '../game/clubs';

export const BALL_RADIUS = 0.055; // Slightly enlarged for crisp 3D visibility
const GRAVITY = 9.81;
const AIR_DRAG = 0.018;

export interface BallFlightState {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  spin: SpinInput;
  isAirborne: boolean;
  hasLandedOnce: boolean;
  bounceCount: number;
  carryPos: THREE.Vector3 | null;
  specialShot: SpecialShotType;
  surfaceLanded: SurfaceType;
  stopped: boolean;
  inWater: boolean;
  inOb: boolean;
  inCup: boolean;
  hitObstacle: 'tree' | 'rock' | null;
}

export interface ShotLaunchParams {
  startPos: THREE.Vector3;
  aimAngleRad: number; // 0 = -Z, +PI/2 = +X
  club: ClubSpec;
  powerRatio: number; // 0.05 to 1.0
  impactOffset: number; // -1 to +1 (0 = dead center Pangya)
  impactGrade: ImpactGrade;
  spin: SpinInput;
  startSurface: SurfaceType;
  specialShot: SpecialShotType;
}

export function createInitialBallFlight(params: ShotLaunchParams): BallFlightState {
  const {
    startPos,
    aimAngleRad,
    club,
    powerRatio,
    impactOffset,
    impactGrade,
    spin,
    startSurface,
    specialShot,
  } = params;

  const surfaceMult = getSurfacePowerMultiplier(club, startSurface);

  // Miss penalty reduces power slightly and adds strong lateral deviation
  let powerFactor = powerRatio * surfaceMult;
  if (impactGrade === 'miss') {
    powerFactor *= 0.78;
  }
  if (specialShot === 'power') {
    powerFactor *= 1.12;
  } else if (specialShot === 'tomahawk') {
    powerFactor *= 1.08;
  }

  // Pangya shot uses exact aim; good/miss deviates horizontally
  let angleDeviation = 0;
  if (impactGrade === 'good') {
    angleDeviation = impactOffset * 0.065; // up to ~3.7 deg
  } else if (impactGrade === 'miss') {
    angleDeviation = impactOffset * 0.19; // up to ~11 deg
  }

  const launchAngleRad =
    specialShot === 'tomahawk'
      ? THREE.MathUtils.degToRad(Math.max(42, club.launchAngleDeg + 14))
      : THREE.MathUtils.degToRad(club.launchAngleDeg);

  // Speed scales with sqrt(powerFactor) roughly for distance linearity in Pangya gauge
  const speed = club.initialSpeed * Math.pow(Math.max(0.08, powerFactor), 0.72);
  const finalAim = aimAngleRad + angleDeviation;

  // Forward direction in XZ: (sin(angle), -cos(angle)) so angle=0 points to -Z
  const dirX = Math.sin(finalAim);
  const dirZ = -Math.cos(finalAim);

  const vHoriz = speed * Math.cos(launchAngleRad);
  const vVert = speed * Math.sin(launchAngleRad);

  const vel = new THREE.Vector3(dirX * vHoriz, vVert, dirZ * vHoriz);

  return {
    pos: startPos.clone(),
    vel,
    spin: { ...spin },
    isAirborne: true,
    hasLandedOnce: false,
    bounceCount: 0,
    carryPos: null,
    specialShot,
    surfaceLanded: startSurface,
    stopped: false,
    inWater: false,
    inOb: false,
    inCup: false,
    hitObstacle: null,
  };
}

export function stepBallFlight(
  state: BallFlightState,
  dt: number,
  wind: WindState,
  trees: TreeObstacle[],
  rocks: RockObstacle[],
  checkObstacles = true
): void {
  if (state.stopped || state.inWater || state.inOb || state.inCup) return;

  state.hitObstacle = null;

  // Sub-step for tunneling prevention
  const subSteps = 3;
  const subDt = dt / subSteps;

  const windVecX = Math.sin(wind.angleRad) * wind.speedMps;
  const windVecZ = -Math.cos(wind.angleRad) * wind.speedMps;

  for (let s = 0; s < subSteps; s++) {
    if (state.stopped || state.inWater || state.inOb || state.inCup) break;

    if (state.isAirborne) {
      // Gravity
      state.vel.y -= GRAVITY * subDt;

      // Air drag
      const damp = Math.exp(-AIR_DRAG * subDt);
      state.vel.x *= damp;
      state.vel.z *= damp;

      // Wind force (stronger effect when higher / longer hang time)
      const windInfluence = 0.36;
      state.vel.x += (windVecX - state.vel.x * 0.02) * windInfluence * subDt;
      state.vel.z += (windVecZ - state.vel.z * 0.02) * windInfluence * subDt;

      // Curve / Magnus force perpendicular to current horizontal velocity
      const horizSpeed = Math.hypot(state.vel.x, state.vel.z);
      if (horizSpeed > 1.0 && Math.abs(state.spin.x) > 0.02) {
        // Right vector in XZ for forward (vx, vz) is (-vz, vx) normalized
        const rx = -state.vel.z / horizSpeed;
        const rz = state.vel.x / horizSpeed;
        const curveAccel = state.spin.x * 4.4 * (horizSpeed / 35);
        state.vel.x += rx * curveAccel * subDt;
        state.vel.z += rz * curveAccel * subDt;
      }

      // Advance position
      state.pos.addScaledVector(state.vel, subDt);

      // Tree & Rock collisions
      if (checkObstacles) {
        for (const tree of trees) {
          // Trunk check
          if (state.pos.y >= tree.baseY && state.pos.y <= tree.baseY + tree.trunkHeight) {
            const dx = state.pos.x - tree.x;
            const dz = state.pos.z - tree.z;
            const dist = Math.hypot(dx, dz);
            const minR = tree.trunkRadius + BALL_RADIUS;
            if (dist < minR && dist > 1e-4) {
              const nx = dx / dist;
              const nz = dz / dist;
              state.pos.x = tree.x + nx * minR;
              state.pos.z = tree.z + nz * minR;
              const dot = state.vel.x * nx + state.vel.z * nz;
              if (dot < 0) {
                state.vel.x -= 1.6 * dot * nx;
                state.vel.z -= 1.6 * dot * nz;
                state.vel.multiplyScalar(0.55);
                state.hitObstacle = 'tree';
              }
            }
          }
          // Canopy leaves check (damps speed significantly)
          const cdx = state.pos.x - tree.x;
          const cdy = state.pos.y - tree.canopyY;
          const cdz = state.pos.z - tree.z;
          const cdist = Math.hypot(cdx, cdy * 1.4, cdz);
          if (cdist < tree.canopyRadius) {
            state.vel.multiplyScalar(Math.exp(-3.2 * subDt));
            if (state.vel.y > 0) state.vel.y *= 0.85;
            state.hitObstacle = 'tree';
          }
        }

        for (const rock of rocks) {
          const dx = state.pos.x - rock.x;
          const dy = state.pos.y - (rock.baseY + rock.radius * 0.25);
          const dz = state.pos.z - rock.z;
          const dist = Math.hypot(dx, dy, dz);
          if (dist < rock.radius && dist > 1e-4) {
            const nx = dx / dist;
            const ny = dy / dist;
            const nz = dz / dist;
            state.pos.x = rock.x + nx * rock.radius;
            state.pos.y = rock.baseY + rock.radius * 0.25 + ny * rock.radius;
            state.pos.z = rock.z + nz * rock.radius;
            const dot = state.vel.x * nx + state.vel.y * ny + state.vel.z * nz;
            if (dot < 0) {
              state.vel.x -= 1.65 * dot * nx;
              state.vel.y -= 1.65 * dot * ny;
              state.vel.z -= 1.65 * dot * nz;
              state.vel.multiplyScalar(0.65);
              state.hitObstacle = 'rock';
            }
          }
        }
      }

      // Ground impact check
      const groundY = getHeightAt(state.pos.x, state.pos.z);
      if (state.pos.y <= groundY + BALL_RADIUS) {
        state.pos.y = groundY + BALL_RADIUS;
        const surface = getSurfaceAt(state.pos.x, state.pos.z);

        if (!state.hasLandedOnce) {
          state.hasLandedOnce = true;
          state.carryPos = state.pos.clone();
          state.surfaceLanded = surface;
        }

        if (surface === 'water') {
          state.inWater = true;
          state.stopped = true;
          return;
        }
        if (surface === 'ob') {
          state.inOb = true;
          state.stopped = true;
          return;
        }

        const normal = getNormalAt(state.pos.x, state.pos.z);
        const vDotN = state.vel.dot(normal);

        // Tomahawk sticks almost dead on first impact!
        if (state.specialShot === 'tomahawk' && state.bounceCount === 0) {
          state.vel.multiplyScalar(0.14);
          state.vel.y = Math.max(0.6, -vDotN * 0.08);
          state.bounceCount++;
          state.isAirborne = false;
          continue;
        }

        // Restitution & friction based on surface
        let restitution = 0.42;
        let tangentialDamp = 0.72;
        if (surface === 'bunker') {
          restitution = 0.10;
          tangentialDamp = 0.28;
        } else if (surface === 'rough') {
          restitution = 0.24;
          tangentialDamp = 0.48;
        } else if (surface === 'green') {
          restitution = 0.38;
          tangentialDamp = 0.78;
        }

        // Apply backspin/topspin on first 2 bounces
        if (state.bounceCount < 2) {
          const horiz = Math.hypot(state.vel.x, state.vel.z);
          if (horiz > 0.5) {
            if (state.spin.y < -0.1) {
              // Backspin brakes horizontal speed and can even pull backward slightly
              tangentialDamp *= Math.max(0.18, 1 + state.spin.y * 0.78);
              if (state.bounceCount === 1 && state.spin.y < -0.55 && surface !== 'bunker') {
                const hx = state.vel.x / horiz;
                const hz = state.vel.z / horiz;
                state.vel.x -= hx * Math.abs(state.spin.y) * 3.8;
                state.vel.z -= hz * Math.abs(state.spin.y) * 3.8;
              }
            } else if (state.spin.y > 0.1) {
              // Topspin preserves more forward speed
              tangentialDamp = Math.min(0.95, tangentialDamp + state.spin.y * 0.2);
            }
          }
        }

        if (vDotN < 0) {
          // Decompose into normal and tangential
          const vn = normal.clone().multiplyScalar(vDotN);
          const vt = state.vel.clone().sub(vn);
          vt.multiplyScalar(tangentialDamp);

          const bounceSpeed = -vDotN * restitution;
          state.vel.copy(vt).addScaledVector(normal, bounceSpeed);
          state.bounceCount++;

          if (bounceSpeed < 1.15 || state.bounceCount >= 5) {
            state.vel.y = 0;
            state.isAirborne = false;
          }
        }
      }
    } else {
      // Rolling along terrain
      const surface = getSurfaceAt(state.pos.x, state.pos.z);
      if (surface === 'water') {
        state.inWater = true;
        state.stopped = true;
        return;
      }
      if (surface === 'ob') {
        state.inOb = true;
        state.stopped = true;
        return;
      }

      const normal = getNormalAt(state.pos.x, state.pos.z);
      // Gravity slope acceleration projected on terrain tangent
      const slopeAccelX = -normal.x * GRAVITY * 0.65;
      const slopeAccelZ = -normal.z * GRAVITY * 0.65;
      state.vel.x += slopeAccelX * subDt;
      state.vel.z += slopeAccelZ * subDt;

      // Rolling friction by surface
      let friction = 2.6;
      if (surface === 'fairway' || surface === 'tee') friction = 2.1;
      else if (surface === 'green') friction = 1.25;
      else if (surface === 'rough') friction = 5.2;
      else if (surface === 'bunker') friction = 9.5;

      const speed = Math.hypot(state.vel.x, state.vel.z);
      if (speed > 0.001) {
        const decel = friction * subDt;
        const newSpeed = Math.max(0, speed - decel);
        const ratio = newSpeed / speed;
        state.vel.x *= ratio;
        state.vel.z *= ratio;
      }

      state.pos.x += state.vel.x * subDt;
      state.pos.z += state.vel.z * subDt;
      state.pos.y = getHeightAt(state.pos.x, state.pos.z) + BALL_RADIUS;
      state.vel.y = 0;

      // Cup capture check if rolling across green
      const distToCup = Math.hypot(
        state.pos.x - HOLE_INFO.pinPos.x,
        state.pos.z - HOLE_INFO.pinPos.z
      );
      const rollSpeed = Math.hypot(state.vel.x, state.vel.z);
      if (distToCup <= HOLE_INFO.cupRadius && rollSpeed < 5.5) {
        state.inCup = true;
        state.stopped = true;
        state.pos.x = HOLE_INFO.pinPos.x;
        state.pos.z = HOLE_INFO.pinPos.z;
        state.pos.y = getHeightAt(state.pos.x, state.pos.z) - 0.08;
        return;
      }

      // Stop threshold
      const slopeMag = Math.hypot(slopeAccelX, slopeAccelZ);
      if (rollSpeed < 0.08 && (slopeMag < friction * 0.35 || surface !== 'green')) {
        state.vel.set(0, 0, 0);
        state.stopped = true;
      }
    }
  }
}
