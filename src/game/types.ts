export type GamePhase = 'title' | 'playing' | 'paused' | 'victory' | 'defeat';
export type CameraMode = 'tps' | 'fps';
export type Difficulty = 'rookie' | 'veteran' | 'ace';
export type Team = 'blue' | 'red';
export type HeroId = 'nooby' | 'bacon' | 'guest' | 'builder';

export interface HeroDefinition {
  id: HeroId;
  name: string;
  role: string;
  abilityName: string;
  abilityKey: string;
  weaponName: string;
  maxHp: number;
  speed: number;
  jumpForce: number;
  damage: number;
  fireRate: number; // shots per second
  magSize: number;
  reloadTime: number;
  projectileSpeed: number;
  pellets: number;
  spread: number;
  splashRadius: number;
  range: number;
  abilityCooldown: number;
  abilityDuration: number;
  accentHex: string;
  skinColor: number;
  torsoColor: number;
  legsColor: number;
  visorColor: number;
  weaponColor: number;
}

export const HERO_ORDER: HeroId[] = ['nooby', 'bacon', 'guest', 'builder'];

export const HERO_DEFS: Record<HeroId, HeroDefinition> = {
  nooby: {
    id: 'nooby',
    name: 'NOOBY',
    role: 'Assault',
    abilityName: 'Overdrive',
    abilityKey: 'E',
    weaponName: 'Pulse Rifle',
    maxHp: 225,
    speed: 12.4,
    jumpForce: 14.0,
    damage: 25,
    fireRate: 7.5,
    magSize: 28,
    reloadTime: 1.2,
    projectileSpeed: 90,
    pellets: 1,
    spread: 0.016,
    splashRadius: 0,
    range: 74,
    abilityCooldown: 8.5,
    abilityDuration: 4.5,
    accentHex: '#38bdf8',
    skinColor: 0xfacc15, // Classic yellow block skin
    torsoColor: 0x0ea5e9, // Bright sky blue torso
    legsColor: 0x84cc16, // Classic lime green legs
    visorColor: 0x38bdf8,
    weaponColor: 0x1e293b,
  },
  bacon: {
    id: 'bacon',
    name: 'BACON',
    role: 'Heavy',
    abilityName: 'Aegis Pulse',
    abilityKey: 'E',
    weaponName: 'Twin Scatter',
    maxHp: 345,
    speed: 10.4,
    jumpForce: 12.8,
    damage: 18,
    fireRate: 1.48,
    magSize: 8,
    reloadTime: 1.6,
    projectileSpeed: 70,
    pellets: 6,
    spread: 0.095,
    splashRadius: 0,
    range: 35,
    abilityCooldown: 10.0,
    abilityDuration: 4.0,
    accentHex: '#fb7185',
    skinColor: 0xf5d0a9,
    torsoColor: 0x374151, // Charcoal jacket + blue shirt
    legsColor: 0x1e293b,
    visorColor: 0xf97316,
    weaponColor: 0x334155,
  },
  guest: {
    id: 'guest',
    name: 'GUEST',
    role: 'Marksman',
    abilityName: 'Phase Dash',
    abilityKey: 'E',
    weaponName: 'Rail Carbine',
    maxHp: 185,
    speed: 13.2,
    jumpForce: 14.6,
    damage: 68,
    fireRate: 1.9,
    magSize: 10,
    reloadTime: 1.35,
    projectileSpeed: 138,
    pellets: 1,
    spread: 0.004,
    splashRadius: 0,
    range: 98,
    abilityCooldown: 6.8,
    abilityDuration: 1.6,
    accentHex: '#2dd4bf',
    skinColor: 0xf8fafc, // Classic light plastic
    torsoColor: 0x0f172a, // Black tee/hoodie
    legsColor: 0x334155,
    visorColor: 0x2dd4bf,
    weaponColor: 0x1e293b,
  },
  builder: {
    id: 'builder',
    name: 'BUILDER',
    role: 'Demolition',
    abilityName: 'Cluster Barrage',
    abilityKey: 'E',
    weaponName: 'Arc Mortar',
    maxHp: 255,
    speed: 11.0,
    jumpForce: 13.4,
    damage: 64,
    fireRate: 1.4,
    magSize: 6,
    reloadTime: 1.7,
    projectileSpeed: 38,
    pellets: 1,
    spread: 0.024,
    splashRadius: 6.5,
    range: 64,
    abilityCooldown: 10.5,
    abilityDuration: 0.6,
    accentHex: '#fbbf24',
    skinColor: 0xf59e0b,
    torsoColor: 0x475569, // Gray builder vest
    legsColor: 0x1e3a8a, // Denim blue legs
    visorColor: 0xfde047,
    weaponColor: 0x334155,
  },
};

export interface TargetHudState {
  id: string;
  label: string;
  kind: 'shield' | 'main';
  team: Team;
  hp: number;
  maxHp: number;
  alive: boolean;
}

export interface SquadSlotState {
  index: number;
  heroId: HeroId;
  name: string;
  role: string;
  accentHex: string;
  hp: number;
  maxHp: number;
  alive: boolean;
  respawnTimer: number;
  isActive: boolean;
}

export interface KillFeedEntry {
  id: number;
  killerName: string;
  killerTeam: Team;
  victimName: string;
  victimTeam: Team;
  isTarget?: boolean;
  createdAt: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  cameraMode: CameraMode;
  autoFire: boolean;
  muted: boolean;
  pointerLocked: boolean;
  difficulty: Difficulty;
  blueScore: number;
  redScore: number;
  timeRemaining: number;
  activeHero: HeroId;
  activeHp: number;
  activeMaxHp: number;
  activeShield: number;
  activeAmmo: number;
  activeMagSize: number;
  activeReloadProgress: number;
  abilityCooldownLeft: number;
  abilityCooldownMax: number;
  abilityActiveLeft: number;
  respawnWait: number;
  hitFlash: number;
  damageFlash: number;
  elimBanner: string;
  targets: TargetHudState[];
  squad: SquadSlotState[];
  killFeed: KillFeedEntry[];
  stats: MatchStats;
  savedRecord: SavedRecord;
  isTargetLocked: boolean;
}

export interface MatchStats {
  eliminations: number;
  deaths: number;
  damageDealt: number;
  targetsDestroyed: number;
}

export interface SavedRecord {
  bestScore: number;
  wins: number;
  matches: number;
}

export const MATCH_DURATION_SEC = 150;
export const SCORE_LIMIT = 1000;

export const ARENA_HALF_W = 26;
export const ARENA_HALF_L = 40;
export const GRAVITY = 30;

const STORAGE_KEY = 'blocky_blitz_record_v1';

export function loadSavedRecord(): SavedRecord {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { bestScore: 0, wins: 0, matches: 0 };
    const parsed = JSON.parse(raw) as Partial<SavedRecord>;
    return {
      bestScore: typeof parsed.bestScore === 'number' ? parsed.bestScore : 0,
      wins: typeof parsed.wins === 'number' ? parsed.wins : 0,
      matches: typeof parsed.matches === 'number' ? parsed.matches : 0,
    };
  } catch {
    return { bestScore: 0, wins: 0, matches: 0 };
  }
}

export function saveMatchRecord(blueScore: number, won: boolean): SavedRecord {
  const prev = loadSavedRecord();
  const next: SavedRecord = {
    bestScore: Math.max(prev.bestScore, blueScore),
    wins: prev.wins + (won ? 1 : 0),
    matches: prev.matches + 1,
  };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}
