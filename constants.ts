import {SpriteConfig} from './utils/helper';

export type SkinId =
  | 'hyper_runner'
  | 'cyber_bot'
  | 'astro_cat'
  | 'toastie'
  | 'spark_hopper'
  | 'shadow_ninja'
  | 'golden_crown';

export type BrainShiftMode =
  | 'NORMAL'
  | 'LOW_GRAVITY'
  | 'TURBO_SPEED'
  | 'INVERTED';

export type PowerUpType =
  | 'HYPER_FOCUS'
  | 'JET_SPRING'
  | 'COIN_MAGNET'
  | 'PHASE_SHIELD';

export type UpgradeId = 'magnet_radius' | 'shield_charge' | 'flow_retention';

export interface UpgradeLevels {
  magnet_radius: number;
  shield_charge: number;
  flow_retention: number;
}

export const MAX_UPGRADE_LEVEL = 3;

export interface UpgradeDefinition {
  id: UpgradeId;
  name: string;
  accentColor: string;
  borderColor: string;
  bgColor: string;
  costs: [number, number, number];
  activeDesc: [string, string, string, string];
  nextDesc: [string, string, string];
}

export const UPGRADES: UpgradeDefinition[] = [
  {
    id: 'magnet_radius',
    name: 'MAGNET RADIUS',
    accentColor: '#38bdf8',
    borderColor: '#7dd3fc',
    bgColor: '#0c4a6e',
    costs: [120, 240, 400],
    activeDesc: [
      'Base 250px pull · 6.0s Coin Magnet',
      '+35% pull range · 7.5s Coin Magnet',
      '+70% pull range · 9.0s + mini aura',
      '+110% pull range · 10.5s + strong aura',
    ],
    nextDesc: [
      'Next: +35% magnet radius & +1.5s duration',
      'Next: +70% radius, 9.0s & passive mini-magnet',
      'Next: +110% radius, 10.5s & strong passive pull',
    ],
  },
  {
    id: 'shield_charge',
    name: 'SHIELD CHARGE',
    accentColor: '#c084fc',
    borderColor: '#e9d5ff',
    bgColor: '#4c1d95',
    costs: [150, 300, 500],
    activeDesc: [
      'Phase Shield from Mystery Orbs only',
      'Free Phase Shield at every Start Gate',
      'Start Shield + recharge every 2 Checkpoints',
      'Start Shield + recharge at EVERY Checkpoint',
    ],
    nextDesc: [
      'Next: Start every run with a free Phase Shield',
      'Next: Auto-recharge shield every 2 Checkpoints + invuln shimmer',
      'Next: Recharge shield at EVERY Checkpoint + 1.6s shimmer',
    ],
  },
  {
    id: 'flow_retention',
    name: 'FLOW RETENTION',
    accentColor: '#facc15',
    borderColor: '#fde047',
    bgColor: '#713f12',
    costs: [125, 250, 425],
    activeDesc: [
      'Flow Combo resets to x0 on hazard hit',
      'Keep 1 Flow stack on hit or respawn',
      'Keep up to 2 Flow stacks + wider grace',
      'Keep up to 3 Flow stacks (locks x3+ zoom!)',
    ],
    nextDesc: [
      'Next: Keep 1 Flow stack instead of resetting to 0',
      'Next: Keep up to 2 stacks + extended Flow grace',
      'Next: Keep up to 3 stacks + max Flow zoom-out grace',
    ],
  },
];

export function getMagnetUpgradeStats(level: number, assistOn: boolean): {
  orbRadius: number;
  orbDurationSec: number;
  passiveRadius: number;
} {
  const lv = Math.max(0, Math.min(MAX_UPGRADE_LEVEL, Math.floor(level)));
  const radiusMult = [1, 1.35, 1.7, 2.1][lv] ?? 1;
  const baseRadius = assistOn ? 300 : 250;
  const passiveRadius = lv === 2 ? 96 : lv >= 3 ? 136 : 0;
  return {
    orbRadius: Math.round(baseRadius * radiusMult),
    orbDurationSec: POWERUP_META.COIN_MAGNET.duration + lv * 1.5,
    passiveRadius,
  };
}

export function getShieldUpgradeStats(level: number): {
  startWithShield: boolean;
  rechargeEveryCheckpoints: number;
  postHitInvulnSec: number;
} {
  const lv = Math.max(0, Math.min(MAX_UPGRADE_LEVEL, Math.floor(level)));
  return {
    startWithShield: lv >= 1,
    rechargeEveryCheckpoints: lv >= 3 ? 1 : lv === 2 ? 2 : 0,
    postHitInvulnSec: lv >= 3 ? 1.6 : lv === 2 ? 1.0 : 0.45,
  };
}

export function getFlowRetentionStats(level: number): {
  maxKeptStacks: number;
  zoomGraceSec: number;
  clutchBonusSec: number;
} {
  const lv = Math.max(0, Math.min(MAX_UPGRADE_LEVEL, Math.floor(level)));
  return {
    maxKeptStacks: lv,
    zoomGraceSec: lv >= 3 ? 2.4 : lv === 2 ? 1.2 : 0,
    clutchBonusSec: lv >= 3 ? 0.06 : lv === 2 ? 0.03 : 0,
  };
}

export type GameMode = 'RACE' | 'ENDLESS' | 'DUAL';

export type ScreenShakeLevel = 'ON' | 'REDUCED' | 'OFF';

export type GameSpeedAssist = 0.7 | 0.85 | 1;

export const GAME_SPEED_OPTIONS: {
  value: GameSpeedAssist;
  label: string;
  badge: string;
  desc: string;
}[] = [
  {value: 0.7, label: '70%', badge: '70% SPD', desc: 'Relaxed timing'},
  {value: 0.85, label: '85%', badge: '85% SPD', desc: 'Steady assist'},
  {value: 1, label: '100%', badge: '100% SPD', desc: 'Standard speed'},
];

export function getScreenShakeScale(level: ScreenShakeLevel): number {
  if (level === 'OFF') return 0;
  if (level === 'REDUCED') return 0.3;
  return 1.0;
}

export interface AccessibilityConfig {
  highContrast: boolean;
  colorblindTelegraphs: boolean;
  reducedMotion: ScreenShakeLevel;
  gameSpeedAssist: GameSpeedAssist;
  generousAssists: boolean;
}

export const DUAL_START_HEARTS = 3;
export const DUAL_COIN_MULTIPLIER = 1.5;

export type ShadowDifficulty = 'CHILL' | 'RIVAL' | 'PRO';

export const SHADOW_DIFFICULTY_META: Record<
  ShadowDifficulty,
  {
    label: string;
    color: string;
    bgColor: string;
    borderColor: string;
    basePace: number;
    minSpeedRatio: number;
    maxSpeedRatio: number;
    leadThresholdChunks: number;
    trailThresholdChunks: number;
    reactionMinSec: number;
    reactionMaxSec: number;
    mistakeChance: number;
    shiftStumbleChance: number;
    mistakeCooldownSec: number;
    superSpringChance: number;
    tagline: string;
  }
> = {
  CHILL: {
    label: 'CHILL',
    color: '#4ade80',
    bgColor: '#064e3b',
    borderColor: '#86efac',
    basePace: 0.75,
    minSpeedRatio: 0.6,
    maxSpeedRatio: 0.88,
    leadThresholdChunks: 1.0,
    trailThresholdChunks: 1.2,
    reactionMinSec: 0.35,
    reactionMaxSec: 0.45,
    mistakeChance: 0.24,
    shiftStumbleChance: 0.68,
    mistakeCooldownSec: 3.8,
    superSpringChance: 0.0,
    tagline: 'Casual pace · frequent mistakes',
  },
  RIVAL: {
    label: 'RIVAL',
    color: '#38bdf8',
    bgColor: '#0c4a6e',
    borderColor: '#7dd3fc',
    basePace: 0.89,
    minSpeedRatio: 0.72,
    maxSpeedRatio: 0.97,
    leadThresholdChunks: 0.8,
    trailThresholdChunks: 0.8,
    reactionMinSec: 0.3,
    reactionMaxSec: 0.38,
    mistakeChance: 0.13,
    shiftStumbleChance: 0.42,
    mistakeCooldownSec: 5.5,
    superSpringChance: 0.25,
    tagline: 'Neck-and-neck ±0.8 chunk duel',
  },
  PRO: {
    label: 'PRO',
    color: '#fb7185',
    bgColor: '#4c0519',
    borderColor: '#fda4af',
    basePace: 0.95,
    minSpeedRatio: 0.85,
    maxSpeedRatio: 0.99,
    leadThresholdChunks: 1.15,
    trailThresholdChunks: 0.65,
    reactionMinSec: 0.25,
    reactionMaxSec: 0.32,
    mistakeChance: 0.055,
    shiftStumbleChance: 0.18,
    mistakeCooldownSec: 8.5,
    superSpringChance: 0.55,
    tagline: 'Tight pace · chain Flow to win',
  },
};

export interface SkinDefinition {
  id: SkinId;
  name: string;
  cost: number;
  trailType:
    | 'rainbow'
    | 'lightning'
    | 'starfield'
    | 'crumbs'
    | 'electric_sparks'
    | 'smoke'
    | 'confetti';
  accentColor: string;
  badgeColor: string;
  tagline: string;
  isStaticSprite?: boolean;
  isProcedural?: boolean;
  previewAssetId: string;
}

export const SKINS: SkinDefinition[] = [
  {
    id: 'hyper_runner',
    name: 'Hyper Runner',
    cost: 0,
    trailType: 'rainbow',
    accentColor: '#38bdf8',
    badgeColor: '#22c55e',
    tagline: 'Rainbow kinetic trail',
    isProcedural: true,
    previewAssetId: '',
  },
  {
    id: 'cyber_bot',
    name: 'Cyber Bot',
    cost: 50,
    trailType: 'lightning',
    accentColor: '#22d3ee',
    badgeColor: '#6366f1',
    tagline: 'Electric cyan lightning',
    previewAssetId: 'runner_cyber_bot_idle',
  },
  {
    id: 'astro_cat',
    name: 'Astro Cat',
    cost: 100,
    trailType: 'starfield',
    accentColor: '#fb7185',
    badgeColor: '#38bdf8',
    tagline: 'Orbital starfield trail',
    previewAssetId: 'runner_astro_cat_idle',
  },
  {
    id: 'toastie',
    name: 'Toastie',
    cost: 150,
    trailType: 'crumbs',
    accentColor: '#fbbf24',
    badgeColor: '#f97316',
    tagline: 'Golden buttery crumbs',
    isStaticSprite: true,
    previewAssetId: 'runner_toastie',
  },
  {
    id: 'spark_hopper',
    name: 'Spark Hopper',
    cost: 200,
    trailType: 'electric_sparks',
    accentColor: '#fde047',
    badgeColor: '#38bdf8',
    tagline: 'Crackling spark trail',
    previewAssetId: 'runner_spark_hopper_idle',
  },
  {
    id: 'shadow_ninja',
    name: 'Shadow Ninja',
    cost: 250,
    trailType: 'smoke',
    accentColor: '#d946ef',
    badgeColor: '#7c3aed',
    tagline: 'Violet smoke puffs',
    previewAssetId: 'runner_shadow_ninja_idle',
  },
  {
    id: 'golden_crown',
    name: 'Golden Crown',
    cost: 400,
    trailType: 'confetti',
    accentColor: '#facc15',
    badgeColor: '#ef4444',
    tagline: 'Champion mini-confetti',
    previewAssetId: 'runner_golden_crown_idle',
  },
];

export const BRAIN_SHIFT_META: Record<
  BrainShiftMode,
  {
    label: string;
    shortLabel: string;
    incomingLabel: string;
    symbol: string;
    color: string;
    bgColor: string;
    borderColor: string;
    hint: string;
  }
> = {
  NORMAL: {
    label: 'NORMAL FLOW',
    shortLabel: 'NORMAL',
    incomingLabel: 'INCOMING: NORMAL',
    symbol: '◎',
    color: '#38bdf8',
    bgColor: '#0c4a6e',
    borderColor: '#7dd3fc',
    hint: 'Balanced parkour physics',
  },
  LOW_GRAVITY: {
    label: 'LOW-GRAVITY',
    shortLabel: 'LOW-GRAV',
    incomingLabel: 'INCOMING: LOW-GRAV',
    symbol: '▲▲',
    color: '#2dd4bf',
    bgColor: '#134e4a',
    borderColor: '#5eead4',
    hint: 'Floaty high leaps',
  },
  TURBO_SPEED: {
    label: 'TURBO SPEED',
    shortLabel: 'TURBO',
    incomingLabel: 'INCOMING: TURBO',
    symbol: '⚡',
    color: '#facc15',
    bgColor: '#713f12',
    borderColor: '#fde047',
    hint: '+35% sprint velocity',
  },
  INVERTED: {
    label: 'INVERTED',
    shortLabel: 'INVERTED',
    incomingLabel: 'INCOMING: INVERTED',
    symbol: '⇄',
    color: '#e879f9',
    bgColor: '#581c87',
    borderColor: '#f0abfc',
    hint: 'LEFT & RIGHT swapped!',
  },
};

export type ChallengeId =
  | 'win_rival'
  | 'coins_50_run'
  | 'flow_x4'
  | 'clutch_2_run'
  | 'beat_pro'
  | 'super_spring'
  | 'endless_450'
  | 'orbs_3_run';

export interface ChallengeDefinition {
  id: ChallengeId;
  title: string;
  target: number;
  reward: number;
  unitPrefix?: string;
  unitSuffix?: string;
}

export const CHALLENGE_REWARD_COINS = 75;

export const CHALLENGE_POOL: ChallengeDefinition[] = [
  {
    id: 'win_rival',
    title: 'Win a race on RIVAL difficulty',
    target: 1,
    reward: CHALLENGE_REWARD_COINS,
  },
  {
    id: 'coins_50_run',
    title: 'Collect 50 Coins in a single run',
    target: 50,
    reward: CHALLENGE_REWARD_COINS,
  },
  {
    id: 'flow_x4',
    title: 'Reach a x4 Flow Combo',
    target: 4,
    reward: CHALLENGE_REWARD_COINS,
    unitPrefix: 'x',
  },
  {
    id: 'clutch_2_run',
    title: 'Land 2 Clutch Saves in one run',
    target: 2,
    reward: CHALLENGE_REWARD_COINS,
  },
  {
    id: 'beat_pro',
    title: 'Beat PRO Shadow in a Race',
    target: 1,
    reward: CHALLENGE_REWARD_COINS,
  },
  {
    id: 'super_spring',
    title: 'Hit a Super Spring Boost',
    target: 1,
    reward: CHALLENGE_REWARD_COINS,
  },
  {
    id: 'endless_450',
    title: 'Reach 450m in Endless Survival',
    target: 450,
    reward: CHALLENGE_REWARD_COINS,
    unitSuffix: 'm',
  },
  {
    id: 'orbs_3_run',
    title: 'Collect 3 Mystery Orbs in one run',
    target: 3,
    reward: CHALLENGE_REWARD_COINS,
  },
];

export const INITIAL_CHALLENGE_IDS: ChallengeId[] = [
  'win_rival',
  'coins_50_run',
  'flow_x4',
];

export const POWERUP_META: Record<
  PowerUpType,
  {
    label: string;
    symbol: string;
    color: string;
    duration: number;
    desc: string;
  }
> = {
  HYPER_FOCUS: {
    label: 'Hyper-Focus',
    symbol: '✦',
    color: '#facc15',
    duration: 6.0,
    desc: 'Locks Normal + 35% speed',
  },
  JET_SPRING: {
    label: 'Jet-Spring',
    symbol: '▲',
    color: '#4ade80',
    duration: 4.0,
    desc: 'Unlimited mid-air hops',
  },
  COIN_MAGNET: {
    label: 'Coin Magnet',
    symbol: '◎',
    color: '#38bdf8',
    duration: 6.0,
    desc: 'Pulls nearby gold coins',
  },
  PHASE_SHIELD: {
    label: 'Phase Shield',
    symbol: '◈',
    color: '#c084fc',
    duration: 18.0,
    desc: 'Absorbs 1 hazard hit',
  },
};

export const THEME = {
  fontFamily: '"Fredoka", "Space Grotesk", system-ui, sans-serif',
  monoFont: '"Space Grotesk", monospace',
  outlineDark: '#16132b',
  hazardCore: '#ff2a6d',
  hazardGlow: '#ff66a3',
  platformZones: [
    {
      name: 'Sunny Coral',
      top: '#ff7b54',
      body: '#2a2448',
      trim: '#ffd56f',
      accent: '#38bdf8',
      bgFallback: '#283655',
    },
    {
      name: 'Electric Mint',
      top: '#2dd4bf',
      body: '#162c3d',
      trim: '#a7f3d0',
      accent: '#06b6d4',
      bgFallback: '#11303a',
    },
    {
      name: 'Sunset Magenta',
      top: '#f472b6',
      body: '#2d193e',
      trim: '#fbcfe8',
      accent: '#c084fc',
      bgFallback: '#2a1638',
    },
    {
      name: 'Golden Rush',
      top: '#facc15',
      body: '#2a221b',
      trim: '#fef08a',
      accent: '#fb923c',
      bgFallback: '#2c2419',
    },
  ],
  attachments: {
    left: {color: '#ef4444', glow: '#fca5a5', label: 'LEFT'},
    right: {color: '#3b82f6', glow: '#93c5fd', label: 'RIGHT'},
    jump: {color: '#22c55e', glow: '#86efac', label: 'JUMP'},
    slide: {color: '#eab308', glow: '#fef08a', label: 'SLIDE'},
  },
};

export const PENTATONIC_FREQS = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

/**
 * Configuration for the game.
 */
export const CONFIG = {
  // Template & Game Identity
  title: {
    value: 'Split Brain',
    type: 'string',
    label: 'Game Title',
    group: 'GAME',
  },
  playerSprite: {
    value: undefined as SpriteConfig | undefined,
    type: 'sprite',
    label: 'Player Sprite',
    group: 'Visuals',
  },
  baseCanvasWidth: {
    value: 1280,
    type: 'number',
    label: 'Base Canvas Width',
    group: 'GAME',
  },
  baseCanvasHeight: {
    value: 720,
    type: 'number',
    label: 'Base Canvas Height',
    group: 'GAME',
  },

  // System Constants
  targetFPS: {
    value: 60,
    type: 'number',
    label: 'Target FPS',
    group: 'SYSTEM',
  },
  stepMs: {
    value: 1000 / 60,
    type: 'number',
    label: 'Step MS',
    group: 'SYSTEM',
  },
  maxSubSteps: {
    value: 5,
    type: 'number',
    label: 'Max Sub Steps',
    group: 'SYSTEM',
  },

  // Theme
  backgroundColor: {
    value: '#141126',
    type: 'color',
    label: 'Background Color',
    group: 'THEME',
  },
  primaryColor: {
    value: '#38bdf8',
    type: 'color',
    label: 'Primary Color',
    group: 'THEME',
  },
  fontFamily: {
    value: '"Fredoka", system-ui, sans-serif',
    type: 'string',
    label: 'Font Family',
    group: 'THEME',
  },

  // Audio
  defaultMusicVolume: {
    value: 0.25,
    type: 'number',
    label: 'Default Music Volume',
    group: 'AUDIO',
  },
  defaultSfxVolume: {
    value: 0.65,
    type: 'number',
    label: 'Default SFX Volume',
    group: 'AUDIO',
  },

  // Platformer Physics (Asymmetric Gravity & Apex Hang, tuned in px/s)
  playerMaxSpeedX: {
    value: 460,
    type: 'number',
    label: 'Runner Sprint Speed',
    group: 'Physics',
  },
  playerJumpForce: {
    value: 760,
    type: 'number',
    label: 'Spring Jump Force',
    group: 'Physics',
  },
  bouncePadForce: {
    value: 1060,
    type: 'number',
    label: 'Bounce Pad Power',
    group: 'Physics',
  },
  superBounceForceMultiplier: {
    value: 1.22,
    type: 'number',
    label: 'Super Spring Launch Boost',
    group: 'Physics',
  },
  superBounceSpeedMultiplier: {
    value: 1.55,
    type: 'number',
    label: 'Super Spring Forward Burst',
    group: 'Physics',
  },
  gravityRising: {
    value: 1750,
    type: 'number',
    label: 'Gravity Rising',
    group: 'Physics',
  },
  gravityFalling: {
    value: 2550,
    type: 'number',
    label: 'Gravity Falling',
    group: 'Physics',
  },
  gravityApex: {
    value: 920,
    type: 'number',
    label: 'Gravity Apex Float',
    group: 'Physics',
  },
  apexThreshold: {
    value: 115,
    type: 'number',
    label: 'Apex Velocity Threshold',
    group: 'Physics',
  },
  groundAccel: {
    value: 3400,
    type: 'number',
    label: 'Ground Acceleration',
    group: 'Physics',
  },
  groundDecel: {
    value: 2900,
    type: 'number',
    label: 'Ground Friction',
    group: 'Physics',
  },
  skidDecel: {
    value: 5200,
    type: 'number',
    label: 'Skid Braking Force',
    group: 'Physics',
  },
  airAccel: {
    value: 2200,
    type: 'number',
    label: 'Air Acceleration',
    group: 'Physics',
  },
  airDecel: {
    value: 480,
    type: 'number',
    label: 'Air Drag',
    group: 'Physics',
  },
  terminalVelocity: {
    value: 1180,
    type: 'number',
    label: 'Terminal Fall Speed',
    group: 'Physics',
  },
  fastFallGravity: {
    value: 4600,
    type: 'number',
    label: 'Fast-Fall Dive Gravity',
    group: 'Physics',
  },
  fastFallImpulseVy: {
    value: 520,
    type: 'number',
    label: 'Fast-Fall Snap Velocity',
    group: 'Physics',
  },
  fastFallTerminalVelocity: {
    value: 1460,
    type: 'number',
    label: 'Fast-Fall Max Velocity',
    group: 'Physics',
  },
  cornerCorrectionThreshold: {
    value: 14,
    type: 'number',
    label: 'Corner Correction PX',
    group: 'Physics',
  },
  coyoteTimeGracePeriod: {
    value: 0.135,
    type: 'number',
    label: 'Coyote Time (s)',
    group: 'Physics',
  },
  jumpBufferWindow: {
    value: 0.135,
    type: 'number',
    label: 'Jump Buffer (s)',
    group: 'Physics',
  },
  lowGravityScale: {
    value: 0.56,
    type: 'number',
    label: 'Low-Gravity Scale',
    group: 'Physics',
  },
  turboSpeedMultiplier: {
    value: 1.35,
    type: 'number',
    label: 'Turbo Speed Boost',
    group: 'Physics',
  },

  // Rules & Course Parameters
  totalChunks: {
    value: 20,
    type: 'number',
    label: 'Course Chunks',
    group: 'Rules',
  },
  chunkWidth: {
    value: 900,
    type: 'number',
    label: 'Chunk Width',
    group: 'Rules',
  },
  brainShiftMinSec: {
    value: 4.5,
    type: 'number',
    label: 'Brain Shift Min (s)',
    group: 'Rules',
  },
  brainShiftMaxSec: {
    value: 7.5,
    type: 'number',
    label: 'Brain Shift Max (s)',
    group: 'Rules',
  },
  brainShiftWarningSec: {
    value: 1.5,
    type: 'number',
    label: 'Shift Telegraph (s)',
    group: 'Rules',
  },
  powerUpsEnabledDefault: {
    value: true,
    type: 'boolean',
    label: 'Mystery Orbs Enabled',
    group: 'Rules',
  },
  respawnDelaySec: {
    value: 0.35,
    type: 'number',
    label: 'Respawn Delay (s)',
    group: 'Rules',
  },
  warmupDurationSec: {
    value: 5.0,
    type: 'number',
    label: 'Warmup Timeout (s)',
    group: 'Rules',
  },
  paceBotSpeedFactor: {
    value: 0.96,
    type: 'number',
    label: 'Brain Shadow Pace',
    group: 'Rules',
  },
  flowSpeedPerStack: {
    value: 0.05,
    type: 'number',
    label: 'Flow Speed Bonus',
    group: 'Rules',
  },
  flowMaxStacks: {
    value: 5,
    type: 'number',
    label: 'Max Flow Stacks',
    group: 'Rules',
  },
  clutchGraceWindowSec: {
    value: 0.15,
    type: 'number',
    label: 'Clutch Window (s)',
    group: 'Rules',
  },

  // Controls & Ergonomics
  touchDeadZone: {
    value: 0.15,
    type: 'number',
    label: 'Touch Dead Zone',
    group: 'CONTROLS',
  },
  touchSteerExpo: {
    value: 1.5,
    type: 'number',
    label: 'Touch Steer Expo',
    group: 'CONTROLS',
  },
  steerRate: {
    value: 14,
    type: 'number',
    label: 'Input Accel Rate',
    group: 'CONTROLS',
  },
  steerReturnRate: {
    value: 18,
    type: 'number',
    label: 'Input Return Rate',
    group: 'CONTROLS',
  },
  touchCoyoteBonusSec: {
    value: 0.035,
    type: 'number',
    label: 'Touch Coyote Bonus (s)',
    group: 'CONTROLS',
  },

  // Asset Dimensions & Aspect Ratios (derived strictly from read_assets_metadata)
  assetBgAspectRatio: {
    value: 1376 / 768,
    type: 'number',
    label: 'Zone Background Aspect Ratio',
    group: 'ASSETS',
  },
  assetBgWidth: {
    value: 1376,
    type: 'number',
    label: 'Zone Background Width',
    group: 'ASSETS',
  },
  assetBgHeight: {
    value: 768,
    type: 'number',
    label: 'Zone Background Height',
    group: 'ASSETS',
  },
  assetGoldCoinAspectRatio: {
    value: 597 / 604,
    type: 'number',
    label: 'Gold Coin Aspect Ratio',
    group: 'ASSETS',
  },
  assetGoldCoinWidth: {
    value: 34,
    type: 'number',
    label: 'Gold Coin Draw Width',
    group: 'ASSETS',
  },
  assetGoldCoinHeight: {
    value: 34.4,
    type: 'number',
    label: 'Gold Coin Draw Height',
    group: 'ASSETS',
  },
  assetMysteryOrbAspectRatio: {
    value: 654 / 645,
    type: 'number',
    label: 'Mystery Orb Aspect Ratio',
    group: 'ASSETS',
  },
  assetMysteryOrbWidth: {
    value: 44,
    type: 'number',
    label: 'Mystery Orb Draw Width',
    group: 'ASSETS',
  },
  assetMysteryOrbHeight: {
    value: 43.4,
    type: 'number',
    label: 'Mystery Orb Draw Height',
    group: 'ASSETS',
  },
  assetBouncePadAspectRatio: {
    value: 772 / 334,
    type: 'number',
    label: 'Bounce Pad Aspect Ratio',
    group: 'ASSETS',
  },
  assetBouncePadWidth: {
    value: 84,
    type: 'number',
    label: 'Bounce Pad Draw Width',
    group: 'ASSETS',
  },
  assetBouncePadHeight: {
    value: 36.3,
    type: 'number',
    label: 'Bounce Pad Draw Height',
    group: 'ASSETS',
  },
  assetCheckpointGateAspectRatio: {
    value: 334 / 884,
    type: 'number',
    label: 'Checkpoint Gate Aspect Ratio',
    group: 'ASSETS',
  },
  assetCheckpointGateWidth: {
    value: 68,
    type: 'number',
    label: 'Checkpoint Gate Draw Width',
    group: 'ASSETS',
  },
  assetCheckpointGateHeight: {
    value: 180,
    type: 'number',
    label: 'Checkpoint Gate Draw Height',
    group: 'ASSETS',
  },
  assetFinishGateAspectRatio: {
    value: 377 / 861,
    type: 'number',
    label: 'Finish Gate Aspect Ratio',
    group: 'ASSETS',
  },
  assetFinishGateWidth: {
    value: 84,
    type: 'number',
    label: 'Finish Gate Draw Width',
    group: 'ASSETS',
  },
  assetFinishGateHeight: {
    value: 192,
    type: 'number',
    label: 'Finish Gate Draw Height',
    group: 'ASSETS',
  },
  assetRunnerToastieAspectRatio: {
    value: 564 / 680,
    type: 'number',
    label: 'Toastie Sprite Aspect Ratio',
    group: 'ASSETS',
  },
  assetRunnerToastieWidth: {
    value: 62,
    type: 'number',
    label: 'Toastie Draw Width',
    group: 'ASSETS',
  },
  assetRunnerToastieHeight: {
    value: 74.8,
    type: 'number',
    label: 'Toastie Draw Height',
    group: 'ASSETS',
  },
  assetRunnerSheetFrameSize: {
    value: 512,
    type: 'number',
    label: 'Runner Spritesheet Frame Size',
    group: 'ASSETS',
  },
  assetRunnerDrawSize: {
    value: 92,
    type: 'number',
    label: 'Runner Draw Size',
    group: 'ASSETS',
  },
};

// Merge customized config values if present (injected by Playground)
const {playgroundConfig} = globalThis as {
  playgroundConfig?: Record<string, unknown>;
};
if (playgroundConfig) {
  for (const [key, value] of Object.entries(playgroundConfig)) {
    if (key in CONFIG) {
      Object.assign(CONFIG[key as keyof typeof CONFIG], {value});
    }
  }
}

export type ConfigKey = keyof typeof CONFIG;

export function getConfig<K extends ConfigKey>(
  key: K,
): (typeof CONFIG)[K]['value'] {
  return CONFIG[key].value;
}

export const PRESETS = {};

export const PLAYER_HITBOX_W = 36;
export const PLAYER_HITBOX_H_STAND = 68;
export const PLAYER_HITBOX_H_SLIDE = 34;
export const WORLD_GROUND_Y = 380;
export const PIT_KILL_Y = 640;
export const PIXELS_PER_METER = 30;
export const STORAGE_KEY = 'split_brain_save_v1';
export const BACKGROUND_MUSIC_URL = 'assets/audio/bgm_arcade_rush.mp3';

export const ASSETS_MANIFEST: Record<string, string> = {
  bg_zone1_coral: 'assets/images/bg_zone1_coral.png',
  bg_zone2_mint: 'assets/images/bg_zone2_mint.png',
  bg_zone3_magenta: 'assets/images/bg_zone3_magenta.png',
  bg_zone4_golden: 'assets/images/bg_zone4_golden.png',
  gold_coin: 'assets/images/gold_coin.png',
  mystery_orb: 'assets/images/mystery_orb.png',
  bounce_pad: 'assets/images/bounce_pad.png',
  checkpoint_gate: 'assets/images/checkpoint_gate.png',
  finish_gate: 'assets/images/finish_gate.png',
  runner_toastie: 'assets/images/runner_toastie.png',
  runner_spark_hopper_idle: 'assets/images/runner_spark_hopper_idle.png',
  runner_spark_hopper_run: 'assets/images/runner_spark_hopper_run.png',
  runner_spark_hopper_jump: 'assets/images/runner_spark_hopper_jump.png',
  runner_spark_hopper_ground_slide:
    'assets/images/runner_spark_hopper_ground_slide.png',
  runner_cyber_bot_idle: 'assets/images/runner_cyber_bot_idle.png',
  runner_cyber_bot_run: 'assets/images/runner_cyber_bot_run.png',
  runner_cyber_bot_jump: 'assets/images/runner_cyber_bot_jump.png',
  runner_cyber_bot_ground_slide:
    'assets/images/runner_cyber_bot_ground_slide.png',
  runner_astro_cat_idle: 'assets/images/runner_astro_cat_idle.png',
  runner_astro_cat_run: 'assets/images/runner_astro_cat_run.png',
  runner_astro_cat_jump: 'assets/images/runner_astro_cat_jump.png',
  runner_astro_cat_ground_slide:
    'assets/images/runner_astro_cat_ground_slide.png',
  runner_shadow_ninja_idle: 'assets/images/runner_shadow_ninja_idle.png',
  runner_shadow_ninja_run: 'assets/images/runner_shadow_ninja_run.png',
  runner_shadow_ninja_jump: 'assets/images/runner_shadow_ninja_jump.png',
  runner_shadow_ninja_ground_slide:
    'assets/images/runner_shadow_ninja_ground_slide.png',
  runner_golden_crown_idle: 'assets/images/runner_golden_crown_idle.png',
  runner_golden_crown_run: 'assets/images/runner_golden_crown_run.png',
  runner_golden_crown_jump: 'assets/images/runner_golden_crown_jump.png',
  runner_golden_crown_ground_slide:
    'assets/images/runner_golden_crown_ground_slide.png',
};
