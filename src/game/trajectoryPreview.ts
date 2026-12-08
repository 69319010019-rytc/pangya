import * as THREE from 'three';
import { ClubSpec, SpecialShotType, SpinInput, SurfaceType, WindState } from '../types/game';
import { YARDS_PER_METER } from '../course/holeData';
import { getHeightAt, getSurfaceAt } from '../course/terrain';
import { createInitialBallFlight, stepBallFlight } from '../physics/ballPhysics';
import { createPuttingState, stepPuttingPhysics } from '../physics/puttingPhysics';

export interface TrajectoryPreviewResult {
  points: THREE.Vector3[];
  landingPoint: THREE.Vector3;
  windCarryPoint: THREE.Vector3;
  rollPoints: THREE.Vector3[];
  finalStopPoint: THREE.Vector3;
  landingSurface: SurfaceType;
  finalSurface: SurfaceType;
  carryYards: number;
  totalYards: number;
}

/**
 * Computes both the clean aim trajectory and the wind-adjusted landing + roll prediction
 * so the player can clearly see where the ball will land and stop.
 */
export function computeTrajectoryPreview(
  startPos: THREE.Vector3,
  aimAngleRad: number,
  club: ClubSpec,
  spin: SpinInput,
  surface: SurfaceType,
  specialShot: SpecialShotType,
  wind: WindState,
  powerRatio = 1.0
): TrajectoryPreviewResult {
  if (club.isPutter) {
    const puttMeters = Math.max(1.5, Math.min(30, powerRatio * 30));
    const sim = createPuttingState(startPos, aimAngleRad, puttMeters, 0);
    const pts: THREE.Vector3[] = [sim.pos.clone()];
    for (let i = 0; i < 240; i++) {
      stepPuttingPhysics(sim, 0.03);
      if (i % 2 === 0) pts.push(sim.pos.clone());
      if (sim.stopped || sim.inCup || sim.inWater) {
        pts.push(sim.pos.clone());
        break;
      }
    }
    const endPt = pts[pts.length - 1].clone();
    const endSurf = sim.inWater ? 'water' : getSurfaceAt(endPt.x, endPt.z);
    const yds = Math.hypot(endPt.x - startPos.x, endPt.z - startPos.z) * YARDS_PER_METER;
    return {
      points: pts,
      landingPoint: endPt,
      windCarryPoint: endPt,
      rollPoints: [],
      finalStopPoint: endPt,
      landingSurface: endSurf,
      finalSurface: endSurf,
      carryYards: yds,
      totalYards: yds,
    };
  }

  // 1. Windless arc for clean aim reference
  const aimSim = createInitialBallFlight({
    startPos,
    aimAngleRad,
    club,
    powerRatio,
    impactOffset: 0,
    impactGrade: 'pangya',
    spin,
    startSurface: surface,
    specialShot,
  });

  const points: THREE.Vector3[] = [aimSim.pos.clone()];
  const zeroWind: WindState = { speedMps: 0, angleRad: 0 };
  const dt = 0.04;

  for (let step = 0; step < 260; step++) {
    stepBallFlight(aimSim, dt, zeroWind, [], [], false);
    if (step % 2 === 0) {
      points.push(aimSim.pos.clone());
    }
    if (!aimSim.isAirborne || aimSim.inWater || aimSim.inOb) {
      points.push(aimSim.pos.clone());
      break;
    }
  }
  const landingPoint = aimSim.carryPos
    ? aimSim.carryPos.clone()
    : points[points.length - 1].clone();

  // 2. Wind-adjusted full flight + roll prediction
  const windSim = createInitialBallFlight({
    startPos,
    aimAngleRad,
    club,
    powerRatio,
    impactOffset: 0,
    impactGrade: 'pangya',
    spin,
    startSurface: surface,
    specialShot,
  });

  const rollPoints: THREE.Vector3[] = [];
  for (let step = 0; step < 420; step++) {
    stepBallFlight(windSim, dt, wind, [], [], false);
    if (windSim.hasLandedOnce && step % 2 === 0) {
      rollPoints.push(windSim.pos.clone());
    }
    if (windSim.stopped || windSim.inWater || windSim.inOb || windSim.inCup) {
      if (windSim.hasLandedOnce) rollPoints.push(windSim.pos.clone());
      break;
    }
  }

  const windCarryPoint = windSim.carryPos
    ? windSim.carryPos.clone()
    : windSim.pos.clone();
  windCarryPoint.y = Math.max(0.05, getHeightAt(windCarryPoint.x, windCarryPoint.z));

  const finalStopPoint = windSim.pos.clone();
  finalStopPoint.y = Math.max(0.05, getHeightAt(finalStopPoint.x, finalStopPoint.z));

  if (rollPoints.length > 0 && rollPoints[0].distanceToSquared(windCarryPoint) > 0.05) {
    rollPoints.unshift(windCarryPoint.clone());
  }

  const landingSurface = windSim.inWater
    ? 'water'
    : windSim.inOb
      ? 'ob'
      : getSurfaceAt(windCarryPoint.x, windCarryPoint.z);
  const finalSurface = windSim.inWater
    ? 'water'
    : windSim.inOb
      ? 'ob'
      : getSurfaceAt(finalStopPoint.x, finalStopPoint.z);

  const carryYards =
    Math.hypot(windCarryPoint.x - startPos.x, windCarryPoint.z - startPos.z) * YARDS_PER_METER;
  const totalYards =
    Math.hypot(finalStopPoint.x - startPos.x, finalStopPoint.z - startPos.z) * YARDS_PER_METER;

  return {
    points,
    landingPoint,
    windCarryPoint,
    rollPoints,
    finalStopPoint,
    landingSurface,
    finalSurface,
    carryYards,
    totalYards,
  };
}
