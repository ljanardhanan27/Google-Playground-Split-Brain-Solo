import {
  CHALLENGE_POOL,
  ChallengeId,
  GameMode,
  GameSpeedAssist,
  INITIAL_CHALLENGE_IDS,
  MAX_UPGRADE_LEVEL,
  ScreenShakeLevel,
  ShadowDifficulty,
  SkinId,
  SKINS,
  STORAGE_KEY,
  UpgradeLevels,
} from './constants';

export interface GhostFrame {
  t: number;
  x: number;
  y: number;
  action: 'idle' | 'run' | 'jump' | 'slide';
  facingRight: boolean;
}

export interface ChallengeProgress {
  id: ChallengeId;
  progress: number;
  completed: boolean;
}

export interface ChallengeBoardState {
  dateKey: string;
  rotationCount: number;
  active: ChallengeProgress[];
}

export interface SaveProfile {
  coins: number;
  unlockedSkins: SkinId[];
  equippedSkin: SkinId;
  bestTimeSec: number | null;
  bestGhostSeed: number | null;
  bestGhostFrames: GhostFrame[];
  splitScreen: boolean;
  powerUpsEnabled: boolean;
  shadowDifficulty: ShadowDifficulty;
  gameMode: GameMode;
  bestEndlessDistanceM: number;
  bestEndlessChunks: number;
  totalWins: number;
  dualClears: number;
  bestDualTimeSec: number | null;
  upgrades: UpgradeLevels;
  audioMuted: boolean;
  musicVolume: number; // 0..1 user slider
  sfxVolume: number; // 0..1 user slider
  screenShake: ScreenShakeLevel;
  highContrast: boolean;
  colorblindTelegraphs: boolean;
  gameSpeedAssist: GameSpeedAssist;
  generousAssists: boolean;
  challenges: ChallengeBoardState;
}

export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createInitialChallengeBoard(
  dateKey = getTodayDateKey(),
): ChallengeBoardState {
  return {
    dateKey,
    rotationCount: 0,
    active: INITIAL_CHALLENGE_IDS.map((id) => ({
      id,
      progress: 0,
      completed: false,
    })),
  };
}

export function rotateChallengeBoard(
  prev?: ChallengeBoardState,
  dateKey = getTodayDateKey(),
): ChallengeBoardState {
  const prevIds = new Set<ChallengeId>(
    (prev?.active ?? []).map((entry) => entry.id),
  );
  const allIds = CHALLENGE_POOL.map((c) => c.id);
  const freshPool = allIds.filter((id) => !prevIds.has(id));
  const fallbackPool = allIds.filter((id) => prevIds.has(id));

  const shuffleList = <T,>(arr: T[]): T[] => {
    const out = [...arr];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };

  const picked = [
    ...shuffleList(freshPool),
    ...shuffleList(fallbackPool),
  ].slice(0, 3);

  return {
    dateKey,
    rotationCount: (prev?.rotationCount ?? 0) + 1,
    active: picked.map((id) => ({
      id,
      progress: 0,
      completed: false,
    })),
  };
}

const VALID_CHALLENGE_IDS = new Set<ChallengeId>(
  CHALLENGE_POOL.map((c) => c.id),
);

function parseChallengeBoard(
  rawBoard: Partial<ChallengeBoardState> | undefined,
): ChallengeBoardState {
  const today = getTodayDateKey();
  if (!rawBoard || !Array.isArray(rawBoard.active)) {
    return createInitialChallengeBoard(today);
  }
  const validEntries: ChallengeProgress[] = [];
  const seen = new Set<ChallengeId>();
  for (const item of rawBoard.active) {
    if (
      item &&
      VALID_CHALLENGE_IDS.has(item.id as ChallengeId) &&
      !seen.has(item.id as ChallengeId)
    ) {
      const def = CHALLENGE_POOL.find((c) => c.id === item.id);
      const maxTarget = def?.target ?? 1;
      const prog =
        typeof item.progress === 'number' && Number.isFinite(item.progress)
          ? Math.max(0, Math.min(maxTarget, Math.floor(item.progress)))
          : 0;
      const completed = Boolean(item.completed) || prog >= maxTarget;
      validEntries.push({
        id: item.id as ChallengeId,
        progress: completed ? maxTarget : prog,
        completed,
      });
      seen.add(item.id as ChallengeId);
    }
  }
  if (validEntries.length !== 3) {
    return createInitialChallengeBoard(today);
  }
  const savedDate =
    typeof rawBoard.dateKey === 'string' && rawBoard.dateKey.length >= 8
      ? rawBoard.dateKey
      : today;
  // Rotate in a fresh set of 3 goals on a new day
  if (savedDate !== today) {
    return rotateChallengeBoard(
      {
        dateKey: savedDate,
        rotationCount:
          typeof rawBoard.rotationCount === 'number'
            ? rawBoard.rotationCount
            : 0,
        active: validEntries,
      },
      today,
    );
  }
  return {
    dateKey: savedDate,
    rotationCount:
      typeof rawBoard.rotationCount === 'number' &&
      Number.isFinite(rawBoard.rotationCount)
        ? Math.max(0, Math.floor(rawBoard.rotationCount))
        : 0,
    active: validEntries,
  };
}

const DEFAULT_UPGRADES: UpgradeLevels = {
  magnet_radius: 0,
  shield_charge: 0,
  flow_retention: 0,
};

function parseUpgradeLevels(
  raw: Partial<UpgradeLevels> | undefined,
): UpgradeLevels {
  const clampLv = (v: unknown) =>
    typeof v === 'number' && Number.isFinite(v)
      ? Math.max(0, Math.min(MAX_UPGRADE_LEVEL, Math.floor(v)))
      : 0;
  return {
    magnet_radius: clampLv(raw?.magnet_radius),
    shield_charge: clampLv(raw?.shield_charge),
    flow_retention: clampLv(raw?.flow_retention),
  };
}

const DEFAULT_PROFILE: SaveProfile = {
  coins: 0,
  unlockedSkins: ['hyper_runner'],
  equippedSkin: 'hyper_runner',
  bestTimeSec: null,
  bestGhostSeed: null,
  bestGhostFrames: [],
  splitScreen: true,
  powerUpsEnabled: true,
  shadowDifficulty: 'RIVAL',
  gameMode: 'RACE',
  bestEndlessDistanceM: 0,
  bestEndlessChunks: 0,
  totalWins: 0,
  dualClears: 0,
  bestDualTimeSec: null,
  upgrades: {...DEFAULT_UPGRADES},
  audioMuted: false,
  musicVolume: 0.65,
  sfxVolume: 0.7,
  screenShake: 'ON',
  highContrast: false,
  colorblindTelegraphs: true,
  gameSpeedAssist: 1,
  generousAssists: false,
  challenges: createInitialChallengeBoard(),
};

const VALID_DIFFS: ShadowDifficulty[] = ['CHILL', 'RIVAL', 'PRO'];
const VALID_MODES: GameMode[] = ['RACE', 'ENDLESS', 'DUAL'];
const VALID_SHAKES: ScreenShakeLevel[] = ['ON', 'REDUCED', 'OFF'];
const VALID_SPEEDS: GameSpeedAssist[] = [0.7, 0.85, 1];
const VALID_SKIN_IDS: SkinId[] = SKINS.map((s) => s.id);

function clampUnit(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v)
    ? Math.max(0, Math.min(1, v))
    : fallback;
}

export function loadSaveProfile(): SaveProfile {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        ...DEFAULT_PROFILE,
        unlockedSkins: ['hyper_runner'],
        bestGhostFrames: [],
        upgrades: {...DEFAULT_UPGRADES},
        challenges: createInitialChallengeBoard(),
      };
    }
    const parsed = JSON.parse(raw) as Partial<SaveProfile>;

    // Graceful migration: always unlock free default 'hyper_runner', while
    // preserving any previously unlocked/equipped 'spark_hopper' or other skins.
    const rawUnlocked = Array.isArray(parsed.unlockedSkins)
      ? parsed.unlockedSkins.filter((id): id is SkinId =>
          VALID_SKIN_IDS.includes(id as SkinId),
        )
      : [];
    const unlockedSet = new Set<SkinId>(['hyper_runner', ...rawUnlocked]);
    if (
      parsed.equippedSkin &&
      VALID_SKIN_IDS.includes(parsed.equippedSkin as SkinId)
    ) {
      unlockedSet.add(parsed.equippedSkin as SkinId);
    }
    const unlocked = Array.from(unlockedSet);

    const equipped: SkinId =
      parsed.equippedSkin && unlocked.includes(parsed.equippedSkin as SkinId)
        ? (parsed.equippedSkin as SkinId)
        : 'hyper_runner';

    const shadowDifficulty =
      parsed.shadowDifficulty && VALID_DIFFS.includes(parsed.shadowDifficulty)
        ? parsed.shadowDifficulty
        : 'RIVAL';
    const gameMode =
      parsed.gameMode && VALID_MODES.includes(parsed.gameMode)
        ? parsed.gameMode
        : 'RACE';
    const screenShake =
      parsed.screenShake && VALID_SHAKES.includes(parsed.screenShake)
        ? parsed.screenShake
        : 'ON';
    const gameSpeedAssist =
      typeof parsed.gameSpeedAssist === 'number' &&
      VALID_SPEEDS.includes(parsed.gameSpeedAssist as GameSpeedAssist)
        ? (parsed.gameSpeedAssist as GameSpeedAssist)
        : 1;

    return {
      coins:
        typeof parsed.coins === 'number' && Number.isFinite(parsed.coins)
          ? Math.max(0, Math.floor(parsed.coins))
          : 0,
      unlockedSkins: unlocked,
      equippedSkin: equipped,
      bestTimeSec:
        typeof parsed.bestTimeSec === 'number' &&
        Number.isFinite(parsed.bestTimeSec)
          ? parsed.bestTimeSec
          : null,
      bestGhostSeed:
        typeof parsed.bestGhostSeed === 'number' &&
        Number.isFinite(parsed.bestGhostSeed)
          ? parsed.bestGhostSeed
          : null,
      bestGhostFrames: Array.isArray(parsed.bestGhostFrames)
        ? parsed.bestGhostFrames.slice(0, 2400)
        : [],
      splitScreen:
        typeof parsed.splitScreen === 'boolean' ? parsed.splitScreen : true,
      powerUpsEnabled:
        typeof parsed.powerUpsEnabled === 'boolean'
          ? parsed.powerUpsEnabled
          : true,
      shadowDifficulty,
      gameMode,
      bestEndlessDistanceM:
        typeof parsed.bestEndlessDistanceM === 'number' &&
        Number.isFinite(parsed.bestEndlessDistanceM)
          ? Math.max(0, Math.floor(parsed.bestEndlessDistanceM))
          : 0,
      bestEndlessChunks:
        typeof parsed.bestEndlessChunks === 'number' &&
        Number.isFinite(parsed.bestEndlessChunks)
          ? Math.max(0, Math.floor(parsed.bestEndlessChunks))
          : 0,
      totalWins:
        typeof parsed.totalWins === 'number' &&
        Number.isFinite(parsed.totalWins)
          ? Math.max(0, Math.floor(parsed.totalWins))
          : 0,
      dualClears:
        typeof parsed.dualClears === 'number' &&
        Number.isFinite(parsed.dualClears)
          ? Math.max(0, Math.floor(parsed.dualClears))
          : 0,
      bestDualTimeSec:
        typeof parsed.bestDualTimeSec === 'number' &&
        Number.isFinite(parsed.bestDualTimeSec)
          ? parsed.bestDualTimeSec
          : null,
      upgrades: parseUpgradeLevels(parsed.upgrades),
      audioMuted:
        typeof parsed.audioMuted === 'boolean' ? parsed.audioMuted : false,
      musicVolume: clampUnit(parsed.musicVolume, DEFAULT_PROFILE.musicVolume),
      sfxVolume: clampUnit(parsed.sfxVolume, DEFAULT_PROFILE.sfxVolume),
      screenShake,
      highContrast:
        typeof parsed.highContrast === 'boolean' ? parsed.highContrast : false,
      colorblindTelegraphs:
        typeof parsed.colorblindTelegraphs === 'boolean'
          ? parsed.colorblindTelegraphs
          : true,
      gameSpeedAssist,
      generousAssists:
        typeof parsed.generousAssists === 'boolean'
          ? parsed.generousAssists
          : false,
      challenges: parseChallengeBoard(parsed.challenges),
    };
  } catch {
    return {
      ...DEFAULT_PROFILE,
      unlockedSkins: ['hyper_runner'],
      bestGhostFrames: [],
      upgrades: {...DEFAULT_UPGRADES},
      challenges: createInitialChallengeBoard(),
    };
  }
}

export function persistSaveProfile(profile: SaveProfile): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

/**
 * Clears all Split Brain persisted progression keys in localStorage
 * (Coin Bank, Skins, Upgrades, Stats, Best Times/Distances, Challenges, Ghost replay)
 * while preserving user volume and accessibility (Screen Shake) settings.
 */
export function resetAllSavedProgress(prev: SaveProfile): SaveProfile {
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && (k === STORAGE_KEY || k.startsWith('split_brain'))) {
        keysToRemove.push(k);
      }
    }
    for (const k of keysToRemove) {
      window.localStorage.removeItem(k);
    }
  } catch {
    // Ignore storage errors
  }

  const fresh: SaveProfile = {
    ...DEFAULT_PROFILE,
    unlockedSkins: ['hyper_runner'],
    equippedSkin: 'hyper_runner',
    bestGhostFrames: [],
    upgrades: {...DEFAULT_UPGRADES},
    challenges: createInitialChallengeBoard(),
    // Preserve user audio & accessibility preferences
    audioMuted: prev.audioMuted,
    musicVolume: prev.musicVolume,
    sfxVolume: prev.sfxVolume,
    screenShake: prev.screenShake,
    highContrast: prev.highContrast,
    colorblindTelegraphs: prev.colorblindTelegraphs,
    gameSpeedAssist: prev.gameSpeedAssist,
    generousAssists: prev.generousAssists,
  };
  persistSaveProfile(fresh);
  return fresh;
}
