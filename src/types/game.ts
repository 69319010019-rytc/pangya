export type SurfaceType = 'tee' | 'fairway' | 'rough' | 'bunker' | 'green' | 'water' | 'ob';

export type GamePhase =
  | 'AIMING'
  | 'CHARGING_POWER'
  | 'SETTING_IMPACT'
  | 'SWING_ANIM'
  | 'BALL_IN_FLIGHT'
  | 'BALL_ROLLING'
  | 'PENALTY'
  | 'HOLE_OUT';

export type SpecialShotType = 'none' | 'power' | 'tomahawk';

export type CameraMode = 'shot' | 'overhead' | 'green' | 'target';

export type ImpactGrade = 'pangya' | 'good' | 'miss';

export interface ClubSpec {
  id: string;
  name: string;
  shortName: string;
  maxYards: number;        // Full 100% power carry+roll reference yards on flat fairway
  launchAngleDeg: number;  // Vertical launch angle in degrees
  initialSpeed: number;    // Base launch speed in m/s at 100% power
  spinFactor: number;      // Natural backspin/roll behavior
  bunkerPenalty: number;   // Multiplier in sand (wedges perform much better)
  roughPenalty: number;    // Multiplier in rough
  isPutter?: boolean;
}

export interface SpinInput {
  x: number; // -1 (left curve / draw) to +1 (right curve / fade)
  y: number; // -1 (backspin) to +1 (topspin)
}

export interface WindState {
  speedMps: number;    // 0 to 9 m/s (displayed as 0m - 9m)
  angleRad: number;    // Direction wind blows TOWARD in world XZ (0 = -Z North, PI/2 = +X East)
}

export interface TreeObstacle {
  x: number;
  z: number;
  baseY: number;
  trunkRadius: number;
  trunkHeight: number;
  canopyRadius: number;
  canopyY: number;
  scale: number;
}

export interface RockObstacle {
  x: number;
  z: number;
  baseY: number;
  radius: number;
}

export interface ShotResultSummary {
  grade: ImpactGrade;
  powerPct: number;
  carryYards: number;
  totalYards: number;
  specialUsed: SpecialShotType;
  surfaceLanded: SurfaceType;
}

export interface HoleScoreResult {
  strokes: number;
  par: number;
  diff: number;
  label: string;
  pangyaCount: number;
  pangyaScore: number;
  maxDriveYards: number;
}
