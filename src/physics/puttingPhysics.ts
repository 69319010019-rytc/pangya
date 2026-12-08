import * as THREE from 'three';
import { HOLE_INFO } from '../course/holeData';
import { getGreenSlopeAt, getHeightAt, getSurfaceAt } from '../course/terrain';
import { BALL_RADIUS, BallFlightState } from './ballPhysics';

export function createPuttingState(
  startPos: THREE.Vector3,
  aimAngleRad: number,
  puttDistanceMeters: number,
  impactOffset: number
): BallFlightState {
  // Putt speed calibrated so distance = v^2 / (2 * friction)
  // Green putting friction = 1.45 m/s^2
  const friction = 1.45;
  const speed = Math.sqrt(2 * friction * Math.max(0.3, puttDistanceMeters));
  const deviation = impactOffset * 0.045;
  const angle = aimAngleRad + deviation;

  return {
    pos: startPos.clone(),
    vel: new THREE.Vector3(Math.sin(angle) * speed, 0, -Math.cos(angle) * speed),
    spin: { x: 0, y: 0 },
    isAirborne: false,
    hasLandedOnce: true,
    bounceCount: 0,
    carryPos: startPos.clone(),
    specialShot: 'none',
    surfaceLanded: 'green',
    stopped: false,
    inWater: false,
    inOb: false,
    inCup: false,
    hitObstacle: null,
  };
}

export function stepPuttingPhysics(state: BallFlightState, dt: number): void {
  if (state.stopped || state.inCup || state.inWater || state.inOb) return;

  const subSteps = 4;
  const subDt = dt / subSteps;

  for (let s = 0; s < subSteps; s++) {
    if (state.stopped || state.inCup) break;

    const surface = getSurfaceAt(state.pos.x, state.pos.z);
    if (surface === 'water') {
      state.inWater = true;
      state.stopped = true;
      return;
    }

    const { gx, gz } = getGreenSlopeAt(state.pos.x, state.pos.z);
    // Gravity along green slope: accel = -g * grad(h)
    const slopeGain = 6.2;
    state.vel.x += -gx * slopeGain * subDt;
    state.vel.z += -gz * slopeGain * subDt;

    // Friction
    let friction = 1.45;
    if (surface === 'fairway') friction = 2.3;
    else if (surface === 'rough') friction = 4.8;
    else if (surface === 'bunker') friction = 8.5;

    const speed = Math.hypot(state.vel.x, state.vel.z);
    if (speed > 0.0001) {
      const decel = friction * subDt;
      const newSpeed = Math.max(0, speed - decel);
      const scale = newSpeed / speed;
      state.vel.x *= scale;
      state.vel.z *= scale;
    }

    state.pos.x += state.vel.x * subDt;
    state.pos.z += state.vel.z * subDt;
    state.pos.y = getHeightAt(state.pos.x, state.pos.z) + BALL_RADIUS;

    // Cup capture & lip-out check
    const dx = state.pos.x - HOLE_INFO.pinPos.x;
    const dz = state.pos.z - HOLE_INFO.pinPos.z;
    const dist = Math.hypot(dx, dz);
    const curSpeed = Math.hypot(state.vel.x, state.vel.z);

    if (dist <= HOLE_INFO.cupRadius) {
      if (curSpeed <= 4.1) {
        state.inCup = true;
        state.stopped = true;
        state.pos.x = HOLE_INFO.pinPos.x;
        state.pos.z = HOLE_INFO.pinPos.z;
        state.pos.y = getHeightAt(state.pos.x, state.pos.z) - 0.08;
        return;
      } else {
        // Lip-out deflection if hit way too fast!
        const nx = dx / Math.max(0.001, dist);
        const nz = dz / Math.max(0.001, dist);
        state.vel.x += nx * 0.8;
        state.vel.z += nz * 0.8;
        state.vel.multiplyScalar(0.68);
      }
    }

    if (curSpeed < 0.045) {
      state.vel.set(0, 0, 0);
      state.stopped = true;
    }
  }
}
