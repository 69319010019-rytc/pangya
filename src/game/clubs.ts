import { ClubSpec, SurfaceType } from '../types/game';

export const CLUBS: ClubSpec[] = [
  {
    id: '1W',
    name: '1 Wood (Driver)',
    shortName: '1W',
    maxYards: 240,
    launchAngleDeg: 21,
    initialSpeed: 54.5,
    spinFactor: 0.45,
    bunkerPenalty: 0.45,
    roughPenalty: 0.78,
  },
  {
    id: '3W',
    name: '3 Wood',
    shortName: '3W',
    maxYards: 210,
    launchAngleDeg: 23,
    initialSpeed: 50.0,
    spinFactor: 0.55,
    bunkerPenalty: 0.52,
    roughPenalty: 0.82,
  },
  {
    id: '2I',
    name: '2 Iron',
    shortName: '2I',
    maxYards: 185,
    launchAngleDeg: 25,
    initialSpeed: 46.2,
    spinFactor: 0.65,
    bunkerPenalty: 0.58,
    roughPenalty: 0.85,
  },
  {
    id: '5I',
    name: '5 Iron',
    shortName: '5I',
    maxYards: 160,
    launchAngleDeg: 29,
    initialSpeed: 42.2,
    spinFactor: 0.78,
    bunkerPenalty: 0.65,
    roughPenalty: 0.88,
  },
  {
    id: '7I',
    name: '7 Iron',
    shortName: '7I',
    maxYards: 140,
    launchAngleDeg: 33,
    initialSpeed: 39.2,
    spinFactor: 0.88,
    bunkerPenalty: 0.72,
    roughPenalty: 0.90,
  },
  {
    id: '9I',
    name: '9 Iron',
    shortName: '9I',
    maxYards: 118,
    launchAngleDeg: 38,
    initialSpeed: 35.8,
    spinFactor: 0.96,
    bunkerPenalty: 0.80,
    roughPenalty: 0.92,
  },
  {
    id: 'PW',
    name: 'Pitching Wedge',
    shortName: 'PW',
    maxYards: 95,
    launchAngleDeg: 43,
    initialSpeed: 32.0,
    spinFactor: 1.05,
    bunkerPenalty: 0.90,
    roughPenalty: 0.95,
  },
  {
    id: 'SW',
    name: 'Sand Wedge',
    shortName: 'SW',
    maxYards: 70,
    launchAngleDeg: 49,
    initialSpeed: 27.6,
    spinFactor: 1.15,
    bunkerPenalty: 0.96,
    roughPenalty: 0.96,
  },
  {
    id: 'PT',
    name: 'Putter',
    shortName: 'PT',
    maxYards: 33, // ~30 meters max putt
    launchAngleDeg: 0,
    initialSpeed: 12.5,
    spinFactor: 0,
    bunkerPenalty: 0.4,
    roughPenalty: 0.6,
    isPutter: true,
  },
];

export function selectAutoClubIndex(distanceYards: number, surface: SurfaceType): number {
  if (surface === 'green') {
    return CLUBS.findIndex((c) => c.isPutter);
  }
  if (surface === 'bunker' && distanceYards < 95) {
    return CLUBS.findIndex((c) => c.id === 'SW');
  }
  for (let i = 0; i < CLUBS.length - 1; i++) {
    const club = CLUBS[i];
    const nextClub = CLUBS[i + 1];
    if (nextClub.isPutter) return i;
    // Choose longest club whose maxYards isn't excessively larger, or first club that covers the distance comfortably
    if (distanceYards >= club.maxYards * 0.88) {
      return i;
    }
  }
  return CLUBS.findIndex((c) => c.id === 'SW');
}

export function getSurfacePowerMultiplier(club: ClubSpec, surface: SurfaceType): number {
  switch (surface) {
    case 'bunker':
      return club.bunkerPenalty;
    case 'rough':
      return club.roughPenalty;
    case 'tee':
    case 'fairway':
    case 'green':
    default:
      return 1.0;
  }
}
