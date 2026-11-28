// consts.js: shared numbers (DOM-free). Units are logical pixels and seconds.
export const FLOOR_W = 1440;     // every floor, on a 16-px column grid
export const GRID = 16;
export const ROOM_H = 90;        // room interior: y 0 (ceiling) .. 90 (floor top)
export const SLAB = 6;           // floor slab under each floor
export const FLOOR_PITCH = ROOM_H + SLAB;
export const DOOR_H = 40;        // doorway height (y 50..90)
export const DOOR_TOP = ROOM_H - DOOR_H;
export const WALL_W = 8;         // walls between rooms
export const DUCT_H = 16;        // vent duct along the top of a vent room
export const ROOM_MIN = 96, ROOM_MAX = 240;
export const ROOMS_MIN = 6, ROOMS_MAX = 10;
export const STAIR_MIN_APART = 720;
// Stairs columns live in these spans so the next floor can always find one
// at least half the floor away.
export const COL_SPANS = [[48, 656], [784, 1392]];
export const DOOR_SPACING = 16;  // no stairs/grate/shaft door within 16 px of a door
export const FEATURE_HALF = 12;  // stairs doorway, shaft door: 24 px wide

export const STEP = 1 / 60;

// Hero movement (shared by every hero so traversals fit them all)
export const RUN = 90;
export const JUMP_H = 40;
export const GRAVITY = 900;
export const FALL_GRAVITY = 1250;
export const JUMP_V = Math.sqrt(2 * GRAVITY * JUMP_H); // ~268 px/s
export const HERO_W = 10, HERO_H = 26, HERO_CROUCH_H = 16;
export const VENT_SPEED = 45;
export const SPRINT = 1.5;

export const ZONES = [
  { n: 1, name: 'Penthouse & Executive Suites', short: 'Penthouse' },
  { n: 2, name: 'Offices', short: 'Offices' },
  { n: 3, name: 'Research Labs', short: 'Labs' },
  { n: 4, name: 'Hotel & Mall', short: 'Hotel & Mall' },
  { n: 5, name: 'Lobby', short: 'Lobby' },
];
export const HEIGHTS = { short: 25, tall: 50, sky: 100 };
// shown names (request 99; the save keys stay short/tall/sky)
export const HEIGHT_NAMES = { 25: 'Low-rise', 50: 'High-rise', 100: 'Skyscraper' };
export const SLEEP_CHANCE = [0.5, 0.4, 0.3, 0.25, 0.2];
