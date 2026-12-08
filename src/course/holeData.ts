export interface Vec2 {
  x: number;
  z: number;
}

export interface BunkerSpec {
  x: number;
  z: number;
  rx: number;
  rz: number;
  rotation: number;
  depth: number;
}

export const METERS_PER_YARD = 0.9144;
export const YARDS_PER_METER = 1 / METERS_PER_YARD;

export const HOLE_INFO = {
  courseName: 'Blue Lagoon',
  holeNumber: 1,
  par: 4,
  yards: 375,
  teePos: { x: 0, z: 0 } as Vec2,
  pinPos: { x: 45, z: -340 } as Vec2,
  cupRadius: 0.11, // Slightly arcade-friendly Pangya cup radius (meters)
  waterLevel: 0.0,
  worldBounds: {
    minX: -140,
    maxX: 165,
    minZ: -420,
    maxZ: 60,
  },
};

// Fairway centerline waypoints from Tee to Green (gentle dogleg right)
export const FAIRWAY_WAYPOINTS: Vec2[] = [
  { x: 0, z: -15 },
  { x: 1, z: -55 },
  { x: 5, z: -100 },
  { x: 12, z: -145 },
  { x: 22, z: -190 },
  { x: 31, z: -235 },
  { x: 39, z: -278 },
  { x: 44, z: -312 },
  { x: 45, z: -340 },
];

export const GREEN_SPEC = {
  x: 45,
  z: -340,
  rx: 17.5,
  rz: 16.0,
};

export const BUNKERS: BunkerSpec[] = [
  // Left fairway trap in driver landing zone
  { x: -11, z: -175, rx: 9.5, rz: 14, rotation: -0.25, depth: 0.65 },
  // Right fairway trap
  { x: 45, z: -215, rx: 9.0, rz: 13, rotation: 0.3, depth: 0.65 },
  // Front-left greenside bunker
  { x: 26, z: -324, rx: 8.5, rz: 7.5, rotation: 0.4, depth: 0.7 },
  // Right greenside bunker
  { x: 63, z: -334, rx: 7.5, rz: 9.5, rotation: -0.2, depth: 0.7 },
];

// Palm tree placements (avoiding direct fairway center so tee shots have clear lanes)
export const PALM_POSITIONS: Array<{ x: number; z: number; scale: number }> = [
  // Near Tee
  { x: -19, z: 8, scale: 1.05 },
  { x: 20, z: 10, scale: 1.1 },
  { x: -25, z: -18, scale: 0.95 },
  { x: 24, z: -22, scale: 1.0 },
  // Left rough corridor
  { x: -28, z: -70, scale: 1.15 },
  { x: -30, z: -115, scale: 1.05 },
  { x: -29, z: -155, scale: 1.2 },
  { x: -22, z: -215, scale: 1.0 },
  { x: -10, z: -255, scale: 1.1 },
  // Right cove & dogleg corner (risk-reward shortcut obstacle)
  { x: 32, z: -85, scale: 1.1 },
  { x: 40, z: -128, scale: 1.2 },
  { x: 47, z: -162, scale: 1.05 },
  { x: 64, z: -205, scale: 1.15 },
  { x: 68, z: -245, scale: 1.0 },
  // Approach & Peninsula framing
  { x: 11, z: -295, scale: 1.15 },
  { x: 14, z: -348, scale: 1.05 },
  { x: 75, z: -305, scale: 1.1 },
  { x: 72, z: -358, scale: 1.2 },
  { x: 42, z: -372, scale: 1.1 },
  { x: 56, z: -370, scale: 0.95 },
];

export const ROCK_POSITIONS: Array<{ x: number; z: number; radius: number }> = [
  { x: -34, z: -35, radius: 2.8 },
  { x: 35, z: -65, radius: 2.5 },
  { x: 54, z: -140, radius: 3.1 },
  { x: -16, z: -270, radius: 2.6 },
  { x: 77, z: -280, radius: 3.2 },
  { x: 18, z: -362, radius: 2.9 },
  { x: 73, z: -368, radius: 2.7 },
];
