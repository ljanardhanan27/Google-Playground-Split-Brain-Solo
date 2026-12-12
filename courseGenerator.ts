import {
  GameMode,
  getConfig,
  PowerUpType,
  WORLD_GROUND_Y,
} from './constants';

export type ChunkArchetype =
  | 'Sprint_Straightaway'
  | 'Gap_Jump'
  | 'Low_Slide'
  | 'Bounce_Climb'
  | 'Moving_Platforms'
  | 'Laser_Thread'
  | 'Laser_Sweep'
  | 'Double_Spring_Gap';

export interface Platform {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  zone: number;
  moving?: {
    axis: 'x' | 'y';
    originX: number;
    originY: number;
    range: number;
    speed: number;
    phase: number;
    dx: number;
    dy: number;
  };
}

export interface LaserSweepTiming {
  cycleDur: number;
  phaseOffset: number;
  telegraphDur: number; // Always 0.6s vivid warning glow before active
  activeDur: number;
  lastPlayedCycle?: number;
}

export interface HazardLaser {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  kind:
    | 'overhead'
    | 'floor'
    | 'thread_upper'
    | 'thread_lower'
    | 'vertical_sweep';
  sweep?: LaserSweepTiming;
  grazed?: boolean;
}

export interface BouncePad {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  squashTimer: number;
  isChainedSuperPad?: boolean;
}

export interface CoinItem {
  id: string;
  x: number;
  y: number;
  collected: boolean;
  arcId?: string;
}

export interface MysteryOrb {
  id: string;
  x: number;
  y: number;
  collected: boolean;
  collectedBot?: boolean;
  powerUp: PowerUpType;
}

export interface CheckpointGate {
  id: string;
  index: number; // 0 = start gate, 1..N = checkpoints, 999 = finish
  x: number;
  y: number;
  shattered: boolean;
  shatteredBot?: boolean;
  isFinish?: boolean;
  isStart?: boolean;
}

export interface CourseChunkMeta {
  index: number;
  startX: number;
  endX: number;
  archetype: ChunkArchetype;
  zone: number;
  cleared: boolean;
  clearedBot?: boolean;
}

export interface CourseData {
  seed: number;
  mode: GameMode;
  totalLength: number;
  startGateX: number;
  finishX: number;
  cursorX: number;
  nextChunkIndex: number;
  sinceStraightaway: number;
  lastArchetype: ChunkArchetype;
  nextCheckpointNum: number;
  idCounter: number;
  randState: number;
  powerUpsEnabled: boolean;
  platforms: Platform[];
  hazards: HazardLaser[];
  bouncePads: BouncePad[];
  coins: CoinItem[];
  orbs: MysteryOrb[];
  checkpoints: CheckpointGate[];
  chunks: CourseChunkMeta[];
}

export interface LaserSweepState {
  phase: 'OFF' | 'TELEGRAPH' | 'ACTIVE';
  progress: number; // 0..1 within current phase
  cycleIndex: number;
  remainingSec: number;
}

/**
 * Deterministic phase evaluator for vertical rhythmic Laser_Sweep gates:
 * OFF -> 0.6s TELEGRAPH GLOW -> ACTIVE lethal crimson-magenta beam -> OFF.
 */
export function getLaserSweepState(
  hazard: HazardLaser,
  simTime: number,
): LaserSweepState {
  if (!hazard.sweep) {
    return {phase: 'ACTIVE', progress: 1, cycleIndex: 0, remainingSec: 0};
  }
  const {cycleDur, phaseOffset, activeDur} = hazard.sweep;
  // Enforce >= 0.5s telegraph window so activating laser barriers always feel fair & reactive
  const telegraphDur = Math.max(0.5, hazard.sweep.telegraphDur);
  const safeCycle = Math.max(telegraphDur + activeDur + 0.35, cycleDur);
  const shifted = simTime + phaseOffset;
  const cycleIndex = Math.floor(shifted / safeCycle);
  const localT = ((shifted % safeCycle) + safeCycle) % safeCycle;
  const offDur = Math.max(0.25, safeCycle - telegraphDur - activeDur);

  if (localT < offDur) {
    return {
      phase: 'OFF',
      progress: localT / offDur,
      cycleIndex,
      remainingSec: offDur - localT,
    };
  }
  if (localT < offDur + telegraphDur) {
    const tTele = localT - offDur;
    return {
      phase: 'TELEGRAPH',
      progress: tTele / Math.max(0.01, telegraphDur),
      cycleIndex,
      remainingSec: telegraphDur - tTele,
    };
  }
  const tAct = localT - (offDur + telegraphDur);
  return {
    phase: 'ACTIVE',
    progress: tAct / Math.max(0.01, activeDur),
    cycleIndex,
    remainingSec: Math.max(0, activeDur - tAct),
  };
}

function nextRand(course: CourseData): number {
  let a = (course.randState + 0x6d2b79f5) | 0;
  course.randState = a >>> 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const POWERUP_POOL: PowerUpType[] = [
  'HYPER_FOCUS',
  'JET_SPRING',
  'COIN_MAGNET',
  'PHASE_SHIELD',
];

function pickNextArchetype(course: CourseData, zone: number): ChunkArchetype {
  const i = course.nextChunkIndex;
  if (i === 0) {
    course.sinceStraightaway = 0;
    course.lastArchetype = 'Sprint_Straightaway';
    return 'Sprint_Straightaway';
  }
  // Guaranteed Sprint_Straightaway breather every 3-4 chunks
  if (course.sinceStraightaway >= 3) {
    course.sinceStraightaway = 0;
    course.lastArchetype = 'Sprint_Straightaway';
    return 'Sprint_Straightaway';
  }

  const prev = course.lastArchetype;
  const pool: ChunkArchetype[] = [
    'Gap_Jump',
    'Low_Slide',
    'Bounce_Climb',
    'Moving_Platforms',
  ];

  if (zone >= 1 || i >= 4) {
    pool.push('Laser_Thread');
  }

  // Zones 3 & 4 in 20-Chunk Race (zone >= 2) and Chunk 11+ (i >= 10) in Endless Survival
  const inHighIntensityZone =
    course.mode === 'ENDLESS' ? i >= 10 : zone >= 2;
  if (inHighIntensityZone) {
    pool.push('Laser_Sweep', 'Laser_Sweep');
    pool.push('Double_Spring_Gap', 'Double_Spring_Gap');
  }

  const filtered = pool.filter((a) => {
    if (a === 'Low_Slide' && prev === 'Low_Slide') return false;
    if (a === 'Laser_Thread' && prev === 'Laser_Thread') return false;
    if (a === 'Laser_Sweep' && prev === 'Laser_Sweep') return false;
    if (a === 'Double_Spring_Gap' && prev === 'Double_Spring_Gap') return false;
    return true;
  });

  const picked =
    filtered[Math.floor(nextRand(course) * filtered.length)] ?? 'Gap_Jump';
  course.sinceStraightaway =
    picked === 'Sprint_Straightaway' ? 0 : course.sinceStraightaway + 1;
  course.lastArchetype = picked;
  return picked;
}

function appendChunkInternal(
  course: CourseData,
  zone: number,
  difficulty: number,
  placeCheckpointAtEnd: boolean,
): void {
  const chunkWidth = getConfig('chunkWidth');
  const padW = getConfig('assetBouncePadWidth');
  const padH = getConfig('assetBouncePadHeight');
  const groundY = WORLD_GROUND_Y;

  const i = course.nextChunkIndex;
  const archetype = pickNextArchetype(course, zone);
  const startX = course.cursorX;
  const endX = startX + chunkWidth;

  const nextId = (prefix: string) => `${prefix}_${++course.idCounter}`;

  const addCoinArc = (
    cx: number,
    baseY: number,
    spanW: number,
    arcH: number,
    count: number,
  ) => {
    const arcId = nextId('arc');
    for (let k = 0; k < count; k++) {
      const t = count === 1 ? 0.5 : k / (count - 1);
      const x = cx + t * spanW;
      const y = baseY - Math.sin(t * Math.PI) * arcH;
      course.coins.push({id: nextId('coin'), x, y, collected: false, arcId});
    }
  };

  const addCoinRow = (
    startRowX: number,
    y: number,
    count: number,
    step = 46,
  ) => {
    const arcId = nextId('row');
    for (let k = 0; k < count; k++) {
      course.coins.push({
        id: nextId('coin'),
        x: startRowX + k * step,
        y,
        collected: false,
        arcId,
      });
    }
  };

  const maybeAddOrb = (x: number, y: number, chance = 0.55) => {
    if (!course.powerUpsEnabled) return;
    if (nextRand(course) <= chance) {
      const powerUp =
        POWERUP_POOL[Math.floor(nextRand(course) * POWERUP_POOL.length)];
      course.orbs.push({id: nextId('orb'), x, y, collected: false, powerUp});
    }
  };

  course.chunks.push({
    index: i,
    startX,
    endX,
    archetype,
    zone,
    cleared: false,
  });

  if (archetype === 'Sprint_Straightaway') {
    course.platforms.push({
      id: nextId('plat'),
      x: startX,
      y: groundY,
      width: chunkWidth,
      height: 360,
      zone,
    });
    addCoinRow(startX + 120, groundY - 38, 4, 52);

    const stepX = startX + 260;
    const upperX = startX + 430;
    course.platforms.push({
      id: nextId('plat'),
      x: stepX,
      y: groundY - 96,
      width: 120,
      height: 24,
      zone,
    });
    course.platforms.push({
      id: nextId('plat'),
      x: upperX,
      y: groundY - 178,
      width: 260,
      height: 24,
      zone,
    });
    addCoinRow(upperX + 36, groundY - 216, 4, 52);
    maybeAddOrb(upperX + 130, groundY - 252, 0.72);
  } else if (archetype === 'Gap_Jump') {
    const gap1 = Math.round(138 + difficulty * 60);
    const gap2 = Math.round(145 + difficulty * 64);
    const seg1W = 190;
    const seg2W = 240;
    const seg3X = startX + seg1W + gap1 + seg2W + gap2;
    const seg3W = Math.max(130, endX - seg3X);

    course.platforms.push({
      id: nextId('plat'),
      x: startX,
      y: groundY,
      width: seg1W,
      height: 360,
      zone,
    });
    addCoinArc(startX + seg1W - 10, groundY - 56, gap1 + 20, 74, 4);

    const midElev = nextRand(course) > 0.5 ? -36 : 0;
    course.platforms.push({
      id: nextId('plat'),
      x: startX + seg1W + gap1,
      y: groundY + midElev,
      width: seg2W,
      height: 360 - midElev,
      zone,
    });

    const bonusX = startX + seg1W + gap1 + seg2W + 10;
    course.platforms.push({
      id: nextId('plat'),
      x: bonusX,
      y: groundY - 155,
      width: Math.max(120, gap2 - 10),
      height: 22,
      zone,
    });
    maybeAddOrb(bonusX + 60, groundY - 196, 0.5);
    addCoinArc(
      startX + seg1W + gap1 + seg2W - 10,
      groundY + midElev - 52,
      gap2 + 20,
      78,
      4,
    );

    course.platforms.push({
      id: nextId('plat'),
      x: seg3X,
      y: groundY,
      width: seg3W,
      height: 360,
      zone,
    });
  } else if (archetype === 'Low_Slide') {
    course.platforms.push({
      id: nextId('plat'),
      x: startX,
      y: groundY,
      width: chunkWidth,
      height: 360,
      zone,
    });

    const laser1X = startX + 200;
    const laser1W = 140 + Math.round(difficulty * 48);
    course.hazards.push({
      id: nextId('laser'),
      x: laser1X,
      y: groundY - 68,
      width: laser1W,
      height: 22,
      kind: 'overhead',
    });
    addCoinRow(laser1X + 18, groundY - 22, 3, 46);

    const laser2X = startX + 540;
    const laser2W = 150 + Math.round(difficulty * 52);
    course.hazards.push({
      id: nextId('laser'),
      x: laser2X,
      y: groundY - 68,
      width: laser2W,
      height: 22,
      kind: 'overhead',
    });
    addCoinRow(laser2X + 18, groundY - 22, 3, 46);

    course.platforms.push({
      id: nextId('plat'),
      x: laser1X + 10,
      y: groundY - 148,
      width: 150,
      height: 22,
      zone,
    });
    maybeAddOrb(laser1X + 85, groundY - 190, 0.48);
  } else if (archetype === 'Bounce_Climb') {
    course.platforms.push({
      id: nextId('plat'),
      x: startX,
      y: groundY,
      width: 240,
      height: 360,
      zone,
    });
    course.bouncePads.push({
      id: nextId('pad'),
      x: startX + 128,
      y: groundY - padH,
      width: padW,
      height: padH,
      squashTimer: 0,
    });

    course.platforms.push({
      id: nextId('plat'),
      x: startX + 290,
      y: groundY - 190,
      width: 220,
      height: 26,
      zone,
    });
    addCoinRow(startX + 320, groundY - 228, 4, 48);
    maybeAddOrb(startX + 410, groundY - 270, 0.75);

    course.platforms.push({
      id: nextId('plat'),
      x: startX + 580,
      y: groundY - 135,
      width: 180,
      height: 26,
      zone,
    });
    addCoinArc(startX + 510, groundY - 205, 80, 35, 3);

    course.platforms.push({
      id: nextId('plat'),
      x: startX + 360,
      y: groundY + 12,
      width: 210,
      height: 348,
      zone,
    });
    course.bouncePads.push({
      id: nextId('pad'),
      x: startX + 440,
      y: groundY + 12 - padH,
      width: padW,
      height: padH,
      squashTimer: 0,
    });

    course.platforms.push({
      id: nextId('plat'),
      x: startX + 720,
      y: groundY,
      width: chunkWidth - 720,
      height: 360,
      zone,
    });
  } else if (archetype === 'Moving_Platforms') {
    course.platforms.push({
      id: nextId('plat'),
      x: startX,
      y: groundY,
      width: 170,
      height: 360,
      zone,
    });

    const speedScale = 1.45 + difficulty * 0.9;
    const mp1X = startX + 275;
    const mp1Y = groundY - 22;
    course.platforms.push({
      id: nextId('mplat'),
      x: mp1X,
      y: mp1Y,
      width: 145,
      height: 26,
      zone,
      moving: {
        axis: 'x',
        originX: mp1X,
        originY: mp1Y,
        range: 55,
        speed: speedScale,
        phase: 0,
        dx: 0,
        dy: 0,
      },
    });
    addCoinRow(mp1X + 22, mp1Y - 46, 3, 45);

    const mp2X = startX + 520;
    const mp2Y = groundY - 58;
    course.platforms.push({
      id: nextId('mplat'),
      x: mp2X,
      y: mp2Y,
      width: 150,
      height: 26,
      zone,
      moving: {
        axis: 'y',
        originX: mp2X,
        originY: mp2Y,
        range: 58,
        speed: speedScale * 1.05,
        phase: Math.PI * 0.6,
        dx: 0,
        dy: 0,
      },
    });
    maybeAddOrb(mp2X + 75, mp2Y - 115, 0.55);

    course.platforms.push({
      id: nextId('plat'),
      x: startX + 735,
      y: groundY,
      width: chunkWidth - 735,
      height: 360,
      zone,
    });
  } else if (archetype === 'Laser_Thread') {
    course.platforms.push({
      id: nextId('plat'),
      x: startX,
      y: groundY,
      width: 240,
      height: 360,
      zone,
    });

    const threadX = startX + 295;
    course.hazards.push({
      id: nextId('laser'),
      x: threadX,
      y: groundY - 22,
      width: 82,
      height: 20,
      kind: 'thread_lower',
    });
    course.hazards.push({
      id: nextId('laser'),
      x: threadX - 6,
      y: groundY - 150,
      width: 94,
      height: 20,
      kind: 'thread_upper',
    });
    addCoinRow(threadX + 4, groundY - 82, 3, 36);

    course.platforms.push({
      id: nextId('plat'),
      x: startX + 425,
      y: groundY,
      width: 175,
      height: 360,
      zone,
    });

    course.hazards.push({
      id: nextId('laser'),
      x: startX + 645,
      y: groundY - 22,
      width: 72,
      height: 20,
      kind: 'floor',
    });
    addCoinArc(startX + 605, groundY - 56, 145, 70, 3);

    course.platforms.push({
      id: nextId('plat'),
      x: startX + 755,
      y: groundY,
      width: chunkWidth - 755,
      height: 360,
      zone,
    });
  } else if (archetype === 'Laser_Sweep') {
    // Zone 3 & 4 High-Intensity Archetype: Staggered Rhythmic Vertical Laser Gates
    // OFF -> 0.6s TELEGRAPH GLOW -> ACTIVE crimson-magenta beam -> OFF
    const cycleDur = Math.max(2.05, 2.45 - difficulty * 0.35);
    const telegraphDur = 0.6;
    const activeDur = 0.72;
    const basePhase = nextRand(course) * cycleDur;

    // Platform 1: Entry runway with Gate 1
    course.platforms.push({
      id: nextId('plat'),
      x: startX,
      y: groundY,
      width: 325,
      height: 360,
      zone,
    });

    const gate1X = startX + 215;
    course.hazards.push({
      id: nextId('sweep'),
      x: gate1X,
      y: groundY - 168,
      width: 24,
      height: 168,
      kind: 'vertical_sweep',
      sweep: {
        cycleDur,
        phaseOffset: basePhase,
        telegraphDur,
        activeDur,
      },
    });
    addCoinRow(startX + 100, groundY - 40, 3, 44);

    // Mid-chunk crisp pitfall jump (110px) -> Platform 2 with Gate 2
    course.platforms.push({
      id: nextId('plat'),
      x: startX + 435,
      y: groundY - 22,
      width: 225,
      height: 382,
      zone,
    });
    addCoinArc(startX + 320, groundY - 64, 120, 62, 3);

    const gate2X = startX + 528;
    course.hazards.push({
      id: nextId('sweep'),
      x: gate2X,
      y: groundY - 190,
      width: 24,
      height: 168,
      kind: 'vertical_sweep',
      sweep: {
        cycleDur,
        phaseOffset: basePhase + cycleDur * 0.33,
        telegraphDur,
        activeDur,
      },
    });

    // High risk-reward upper bypass bridge with Mystery Orb above Gate 2
    course.platforms.push({
      id: nextId('plat'),
      x: startX + 410,
      y: groundY - 208,
      width: 155,
      height: 22,
      zone,
    });
    maybeAddOrb(startX + 488, groundY - 248, 0.72);

    // Exit runway with Gate 3 staggered in wave rhythm
    course.platforms.push({
      id: nextId('plat'),
      x: startX + 710,
      y: groundY,
      width: chunkWidth - 710,
      height: 360,
      zone,
    });

    const gate3X = startX + 768;
    course.hazards.push({
      id: nextId('sweep'),
      x: gate3X,
      y: groundY - 168,
      width: 24,
      height: 168,
      kind: 'vertical_sweep',
      sweep: {
        cycleDur,
        phaseOffset: basePhase + cycleDur * 0.66,
        telegraphDur,
        activeDur,
      },
    });
    addCoinRow(startX + 675, groundY - 48, 3, 48);
  } else if (archetype === 'Double_Spring_Gap') {
    // Zone 3 & 4 High-Intensity Archetype: Chained Bounce Pads spanning wide pitfalls.
    // Fast-falling onto Pad #2 triggers SUPER SPRING BOOST through the upper coin arc & orb!
    course.platforms.push({
      id: nextId('plat'),
      x: startX,
      y: groundY,
      width: 195,
      height: 360,
      zone,
    });

    // Spring Pad #1 on launch deck
    const pad1X = startX + 94;
    course.bouncePads.push({
      id: nextId('pad'),
      x: pad1X,
      y: groundY - padH,
      width: padW,
      height: padH,
      squashTimer: 0,
      isChainedSuperPad: false,
    });
    addCoinArc(startX + 145, groundY - 115, 195, 105, 4);

    // Compact mid-chasm island pedestal hosting Chained Spring Pad #2
    const islandX = startX + 355;
    const islandW = 132;
    const islandY = groundY + 14;
    course.platforms.push({
      id: nextId('plat'),
      x: islandX,
      y: islandY,
      width: islandW,
      height: 346,
      zone,
    });
    course.bouncePads.push({
      id: nextId('pad'),
      x: islandX + Math.round((islandW - padW) / 2),
      y: islandY - padH,
      width: padW,
      height: padH,
      squashTimer: 0,
      isChainedSuperPad: true,
    });

    // Rewarding high SUPER BOOST arc of Gold Coins + Mystery Orb over the wide second pitfall
    addCoinArc(islandX + 75, groundY - 138, 255, 138, 6);
    maybeAddOrb(islandX + 205, groundY - 268, 0.88);

    // Small mid-pit safety stepping stone so a normal non-fast-fall bounce can still recover cleanly
    course.platforms.push({
      id: nextId('plat'),
      x: startX + 610,
      y: groundY + 26,
      width: 82,
      height: 24,
      zone,
    });

    // Fast landing runway on the far side of the wide pitfall
    course.platforms.push({
      id: nextId('plat'),
      x: startX + 735,
      y: groundY,
      width: chunkWidth - 735,
      height: 360,
      zone,
    });
    addCoinRow(startX + 760, groundY - 38, 3, 44);
  }

  if (placeCheckpointAtEnd) {
    const cpNum = course.nextCheckpointNum++;
    const gateX = endX - 64;
    course.platforms.push({
      id: nextId('cp_pad'),
      x: gateX - 70,
      y: groundY,
      width: 170,
      height: 360,
      zone,
    });
    course.checkpoints.push({
      id: `checkpoint_${cpNum}`,
      index: cpNum,
      x: gateX,
      y: groundY,
      shattered: false,
    });
  }

  course.cursorX = endX;
  course.nextChunkIndex += 1;
}

export function appendEndlessChunk(course: CourseData): void {
  const idx = course.nextChunkIndex;
  // Cycle smoothly through Zones 1-4 every 5 chunks
  const zone = Math.floor(idx / 5) % 4;
  // Smooth escalating obstacle rhythm up to chunk 30
  const difficulty = Math.min(1, idx / 30);
  // Celebratory Checkpoint Gate every 5 chunks (chunks 5, 10, 15, 20...)
  const placeCheckpoint = (idx + 1) % 5 === 0;
  appendChunkInternal(course, zone, difficulty, placeCheckpoint);
  course.totalLength = course.cursorX - course.startGateX;
}

export function pruneCourseBehind(course: CourseData, minX: number): void {
  if (course.mode !== 'ENDLESS') return;
  course.platforms = course.platforms.filter((p) => p.x + p.width >= minX);
  course.hazards = course.hazards.filter((h) => h.x + h.width >= minX);
  course.bouncePads = course.bouncePads.filter((b) => b.x + b.width >= minX);
  course.coins = course.coins.filter((c) => c.x >= minX);
  course.orbs = course.orbs.filter((o) => o.x >= minX);
  course.checkpoints = course.checkpoints.filter(
    (cp) => cp.x + 120 >= minX || cp.isStart,
  );
  course.chunks = course.chunks.filter((ch) => ch.endX >= minX);
}

export function generateCourse(
  seed: number,
  powerUpsEnabled: boolean,
  mode: GameMode = 'RACE',
): CourseData {
  const totalChunks = getConfig('totalChunks');
  const groundY = WORLD_GROUND_Y;
  const startRunwayW = 540;
  const startGateX = 450;

  const course: CourseData = {
    seed,
    mode,
    totalLength: 0,
    startGateX,
    finishX: Infinity,
    cursorX: startRunwayW,
    nextChunkIndex: 0,
    sinceStraightaway: 0,
    lastArchetype: 'Sprint_Straightaway',
    nextCheckpointNum: 1,
    idCounter: 0,
    randState: seed >>> 0,
    powerUpsEnabled,
    platforms: [],
    hazards: [],
    bouncePads: [],
    coins: [],
    orbs: [],
    checkpoints: [],
    chunks: [],
  };

  // Safe starting platform (Warmup Bay)
  course.platforms.push({
    id: 'start_bay',
    x: -140,
    y: groundY,
    width: startRunwayW + 140,
    height: 360,
    zone: 0,
  });

  // Start Crystal Gate
  course.checkpoints.push({
    id: 'start_gate',
    index: 0,
    x: startGateX,
    y: groundY,
    shattered: false,
    isStart: true,
  });

  if (mode === 'ENDLESS') {
    // Stream initial 8 procedural chunks ahead of the runner
    for (let i = 0; i < 8; i++) {
      appendEndlessChunk(course);
    }
    course.finishX = Infinity;
    return course;
  }

  // 20-CHUNK RACE MODE
  for (let i = 0; i < totalChunks; i++) {
    const zone = Math.min(3, Math.floor((i * 4) / totalChunks));
    const difficulty = i / Math.max(1, totalChunks - 1);
    const placeCp = i === 4 || i === 9 || i === 14;
    appendChunkInternal(course, zone, difficulty, placeCp);
  }

  // Finish Victory Runway
  const finishX = course.cursorX + 180;
  course.platforms.push({
    id: 'finish_runway',
    x: course.cursorX,
    y: groundY,
    width: 720,
    height: 360,
    zone: 3,
  });

  course.checkpoints.push({
    id: 'finish_gate',
    index: 4,
    x: finishX,
    y: groundY,
    shattered: false,
    isFinish: true,
  });

  course.finishX = finishX;
  course.totalLength = finishX - startGateX;
  return course;
}
