// tslint:disable
/* eslint-disable */
import {
  Activity,
  Gamepad,
  Heart,
  HelpCircle,
  Home,
  Pause,
  Play,
  RotateCw,
  Settings,
  Shield,
  Sparkles,
  Star,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  AccessibilityIcon,
  AccessibilityModal,
  BrainShiftGlyph,
} from './AccessibilityModal';
import {
  ASSETS_MANIFEST,
  BACKGROUND_MUSIC_URL,
  BRAIN_SHIFT_META,
  BrainShiftMode,
  CHALLENGE_POOL,
  CHALLENGE_REWARD_COINS,
  ChallengeDefinition,
  ChallengeId,
  DUAL_COIN_MULTIPLIER,
  DUAL_START_HEARTS,
  GAME_SPEED_OPTIONS,
  GameMode,
  GameSpeedAssist,
  getConfig,
  getFlowRetentionStats,
  getMagnetUpgradeStats,
  getScreenShakeScale,
  getShieldUpgradeStats,
  MAX_UPGRADE_LEVEL,
  PENTATONIC_FREQS,
  PIT_KILL_Y,
  PIXELS_PER_METER,
  PLAYER_HITBOX_H_SLIDE,
  PLAYER_HITBOX_H_STAND,
  PLAYER_HITBOX_W,
  POWERUP_META,
  PowerUpType,
  ScreenShakeLevel,
  SHADOW_DIFFICULTY_META,
  ShadowDifficulty,
  SkinDefinition,
  SkinId,
  SKINS,
  THEME,
  UpgradeId,
  UPGRADES,
  WORLD_GROUND_Y,
} from './constants';
import {
  appendEndlessChunk,
  CourseData,
  generateCourse,
  getLaserSweepState,
  Platform,
  pruneCourseBehind,
} from './courseGenerator';
import {DynamicSoundtrack} from './DynamicSoundtrack';
import {
  acquirePooledItem,
  Afterimage,
  BrainShiftRenderState,
  clearObjectPool,
  createAfterimagePool,
  createFloatingTextPool,
  createParticlePool,
  createTrailPool,
  drawProceduralHyperRunner,
  DualRenderState,
  FloatingText,
  MilestoneBannerState,
  ObjectPool,
  Particle,
  renderSplitBrainScene,
  RunnerRenderState,
  ShadowRenderState,
  TrailNode,
  WarmupRenderState,
} from './renderer';
import {SettingsModal} from './SettingsModal';
import {SpriteActionConfig, SpriteRenderer} from './SpriteRenderer';
import {
  GhostFrame,
  loadSaveProfile,
  persistSaveProfile,
  resetAllSavedProgress,
  rotateChallengeBoard,
  SaveProfile,
} from './storage';
import {
  approach,
  createTouchState,
  DualControlTouchOverlay,
  SplitBrainTouchOverlay,
  useTouchMode,
  useTouchReset,
} from './TouchControls';
import {
  clamp,
  createFixedStepper,
  gameAudio,
  GameState,
  MenuOverlay,
  prepareCanvas,
  useAssets,
  useAutoFocus,
  useInput,
  useIsMobile,
} from './utils/helper';
import {
  usePlayground,
  usePlaygroundGameLifecycle,
  usePlaygroundResume,
  useRpc,
} from './utils/usePlayground';

interface CustomWindow extends Window {
  canHandleBackKey?: boolean;
}

interface HudSnapshot {
  brainShift: BrainShiftMode;
  incomingShift: BrainShiftMode | null;
  warningSec: number;
  warningDuration: number;
  warningBeat: number;
  flowCombo: number;
  runCoins: number;
  elapsedSec: number;
  activePowerUp: PowerUpType | null;
  botActivePowerUp: PowerUpType | null;
  warmupActive: boolean;
  zoneIdx: number;
  isAirborne: boolean;
  botAirborne: boolean;
  dualHearts: number;
  endlessDistanceM: number;
  endlessChunks: number;
  endlessTier: number;
}

interface ChallengeToast {
  id: ChallengeId;
  title: string;
  reward: number;
  key: number;
}

interface VictorySummary {
  timeSec: number;
  isNewBest: boolean;
  isDualMode?: boolean;
  heartsRemaining?: number;
  baseEarned?: number;
  dualBonus?: number;
  beatShadow: boolean;
  shadowDifficulty: ShadowDifficulty;
  shadowTimeSec: number | null;
  courseCoins: number;
  checkpointBonus: number;
  clutchBonus: number;
  finishBonus: number;
  shadowBonus: number;
  totalEarned: number;
  clutches: number;
  completedChallenges: ChallengeId[];
  allChallengesSwept: boolean;
}

interface DualGameOverSummary {
  progressPct: number;
  topProgressPct: number;
  botProgressPct: number;
  elapsedSec: number;
  courseCoins: number;
  checkpointBonus: number;
  clutchBonus: number;
  totalEarned: number;
  completedChallenges: ChallengeId[];
  allChallengesSwept: boolean;
}

interface EndlessSummary {
  distanceM: number;
  chunksCleared: number;
  bestDistanceM: number;
  isNewRecord: boolean;
  courseCoins: number;
  checkpointBonus: number;
  clutchBonus: number;
  distanceBonus: number;
  totalEarned: number;
  tierReached: number;
  shadowDifficulty: ShadowDifficulty;
  completedChallenges: ChallengeId[];
  allChallengesSwept: boolean;
}

function getChallengeDef(id: ChallengeId): ChallengeDefinition {
  return (
    CHALLENGE_POOL.find((c) => c.id === id) ?? CHALLENGE_POOL[0]
  );
}

function formatChallengeProgress(
  def: ChallengeDefinition,
  progress: number,
): string {
  const pre = def.unitPrefix ?? '';
  const suf = def.unitSuffix ?? '';
  return `${pre}${Math.min(def.target, progress)}${suf}/${pre}${def.target}${suf}`;
}

function createSkinRenderers(): Record<string, SpriteRenderer> {
  const frameSize = getConfig('assetRunnerSheetFrameSize');
  const sheetSkins: SkinId[] = [
    'spark_hopper',
    'cyber_bot',
    'astro_cat',
    'shadow_ninja',
    'golden_crown',
  ];
  const map: Record<string, SpriteRenderer> = {};
  for (const id of sheetSkins) {
    const configs: Record<string, SpriteActionConfig> = {
      idle: {
        imageUrl: `runner_${id}_idle`,
        totalFrames: 16,
        frameWidth: frameSize,
        frameHeight: frameSize,
        fps: 8,
        loop: true,
      },
      run: {
        imageUrl: `runner_${id}_run`,
        totalFrames: 16,
        frameWidth: frameSize,
        frameHeight: frameSize,
        fps: 16,
        loop: true,
      },
      jump: {
        imageUrl: `runner_${id}_jump`,
        totalFrames: 16,
        frameWidth: frameSize,
        frameHeight: frameSize,
        fps: 16,
        loop: true,
      },
      slide: {
        imageUrl: `runner_${id}_ground_slide`,
        totalFrames: 16,
        frameWidth: frameSize,
        frameHeight: frameSize,
        fps: 16,
        loop: true,
      },
    };
    map[id] = new SpriteRenderer(configs);
  }
  return map;
}

/**
 * Crisp zero-clipping sprite preview used in the Skin Shop & Title Screen badge.
 * Slices exact 512x512 frames for animated spritesheets and preserves the
 * exact 564:680 aspect ratio for static Toastie with gentle procedural bounce.
 */
function SkinSpritePreview({
  skin,
  assets,
  size = 56,
  animate = true,
}: {
  skin: SkinDefinition;
  assets: Record<string, HTMLImageElement | null>;
  size?: number;
  animate?: boolean;
}) {
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);

    let rafId = 0;
    let frame = 0;
    let lastTick = performance.now();
    const frameSize = getConfig('assetRunnerSheetFrameSize');
    const toastieRatio = getConfig('assetRunnerToastieAspectRatio');

    const renderFrame = (now: number) => {
      const dt = Math.min(0.1, (now - lastTick) / 1000);
      lastTick = now;
      if (animate) {
        frame = (frame + dt * 8) % 16;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);

      // Subtle glowing podium halo behind preview sprite
      ctx.save();
      ctx.fillStyle = `${skin.accentColor}26`;
      ctx.beginPath();
      ctx.arc(size / 2, size * 0.54, Math.max(0, size * 0.42), 0, Math.PI * 2);
      ctx.fill();
      if (skin.id === 'spark_hopper') {
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 1.6;
        for (let sp = 0; sp < 4; sp++) {
          const ang = now * 0.004 + (sp * Math.PI) / 2;
          const sx = size / 2 + Math.cos(ang) * size * 0.38;
          const sy = size * 0.52 + Math.sin(ang) * size * 0.34;
          ctx.beginPath();
          ctx.moveTo(sx - 3, sy - 1);
          ctx.lineTo(sx, sy + 2);
          ctx.lineTo(sx + 3, sy - 2);
          ctx.stroke();
        }
      }
      ctx.restore();

      if (skin.isProcedural) {
        ctx.save();
        ctx.translate(size / 2, size * 0.92);
        const s = (size / 84) * 0.96;
        drawProceduralHyperRunner(
          ctx,
          animate ? 'run' : 'idle',
          now * 0.001,
          s,
        );
        ctx.restore();
      } else {
        const img = assets[skin.previewAssetId];
        if (img && img.complete && img.naturalWidth > 0) {
          ctx.save();
          ctx.shadowColor = 'rgba(10, 8, 24, 0.9)';
          ctx.shadowBlur = 4;
          ctx.shadowOffsetY = 2;

          const pad = Math.max(3, Math.round(size * 0.08));
          if (skin.isStaticSprite) {
            const maxH = size - pad * 2;
            const drawH = maxH * 0.92;
            const drawW = drawH * toastieRatio;
            const bob = animate ? Math.abs(Math.sin(now * 0.006)) * 2.5 : 0;
            const tilt = animate ? Math.sin(now * 0.004) * 0.07 : 0;
            ctx.translate(size / 2, size - pad - bob);
            ctx.rotate(tilt);
            ctx.drawImage(img, -drawW / 2, -drawH, drawW, drawH);
          } else {
            const natW = img.naturalWidth || img.width;
            const framesPerRow = Math.max(1, Math.floor(natW / frameSize));
            const fIdx = Math.floor(frame) % 16;
            const sx = (fIdx % framesPerRow) * frameSize;
            const sy = Math.floor(fIdx / framesPerRow) * frameSize;
            const drawDim = size - pad * 1.4;
            ctx.drawImage(
              img,
              sx,
              sy,
              frameSize,
              frameSize,
              (size - drawDim) / 2,
              (size - drawDim) / 2,
              drawDim,
              drawDim,
            );
          }
          ctx.restore();
        } else {
          ctx.fillStyle = skin.accentColor;
          ctx.beginPath();
          ctx.arc(size / 2, size / 2, Math.max(0, size * 0.3), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (animate) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, [skin, assets, size, animate]);

  return (
    <canvas
      ref={previewCanvasRef}
      style={{width: size, height: size}}
      className="shrink-0 block rounded-lg bg-[#14102b]/80 border border-white/15"
    />
  );
}

function formatRunClock(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${mins}:${rem < 10 ? '0' : ''}${rem.toFixed(1)}`;
}

function rectsOverlap(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number,
): boolean {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

const CONFETTI_COLORS = [
  '#ff2a6d',
  '#38bdf8',
  '#facc15',
  '#4ade80',
  '#e879f9',
  '#fb923c',
];

const DIFFICULTY_OPTIONS: ShadowDifficulty[] = ['CHILL', 'RIVAL', 'PRO'];

/**
 * Animated celebratory confetti ribbons & glowing 4-point sparkles layered cleanly
 * behind Victory & Endless Game Over modals on New Personal Best or All 3 Challenges Swept.
 */
function CelebrationConfettiCanvas({
  active,
  motionLevel = 'ON',
}: {
  active: boolean;
  motionLevel?: ScreenShakeLevel;
}) {
  const fxCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!active || motionLevel === 'OFF') return;
    const isReduced = motionLevel === 'REDUCED';
    const canvas = fxCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    interface ConfettiPiece {
      active: boolean;
      x: number;
      y: number;
      vx: number;
      vy: number;
      w: number;
      h: number;
      color: string;
      rot: number;
      vRot: number;
      kind: 'ribbon' | 'sparkle';
      life: number;
      maxLife: number;
    }

    const POOL_CAP = 220;
    const pieces: ConfettiPiece[] = Array.from({length: POOL_CAP}, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      w: 8,
      h: 4,
      color: '#facc15',
      rot: 0,
      vRot: 0,
      kind: 'ribbon' as const,
      life: 0,
      maxLife: 1,
    }));
    let poolCursor = 0;
    const acquireConfetti = (): ConfettiPiece => {
      for (let k = 0; k < POOL_CAP; k++) {
        const idx = (poolCursor + k) % POOL_CAP;
        if (!pieces[idx].active) {
          poolCursor = (idx + 1) % POOL_CAP;
          pieces[idx].active = true;
          return pieces[idx];
        }
      }
      const slot = pieces[poolCursor];
      poolCursor = (poolCursor + 1) % POOL_CAP;
      slot.active = true;
      return slot;
    };

    let w = window.innerWidth;
    let h = window.innerHeight;
    let dpr = Math.min(2, window.devicePixelRatio || 1);

    const resize = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
    };
    resize();
    window.addEventListener('resize', resize);

    const spawnWave = (originX: number, originY: number, count: number) => {
      for (let i = 0; i < count; i++) {
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.9;
        const speed = 220 + Math.random() * 440;
        const maxLife = 2.2 + Math.random() * 2.0;
        const isSparkle = i % 3 === 0;
        const p = acquireConfetti();
        p.x = originX + (Math.random() - 0.5) * 40;
        p.y = originY + (Math.random() - 0.5) * 20;
        p.vx = Math.cos(angle) * speed;
        p.vy = Math.sin(angle) * speed - 60;
        p.w = isSparkle ? 7 + Math.random() * 6 : 8 + Math.random() * 7;
        p.h = isSparkle ? 7 + Math.random() * 6 : 4 + Math.random() * 4;
        p.color =
          CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)];
        p.rot = Math.random() * Math.PI * 2;
        p.vRot = (Math.random() - 0.5) * 11;
        p.kind = isSparkle ? 'sparkle' : 'ribbon';
        p.life = maxLife;
        p.maxLife = maxLife;
      }
    };

    // Immediate opening twin cannons + top shower (softened in Reduced Motion)
    const countMult = isReduced ? 0.35 : 1;
    spawnWave(w * 0.2, h * 0.65, Math.round(36 * countMult));
    spawnWave(w * 0.8, h * 0.65, Math.round(36 * countMult));
    spawnWave(w * 0.5, h * 0.25, Math.round(28 * countMult));

    let rafId = 0;
    let lastTs = performance.now();
    let waveTimer = isReduced ? 2.4 : 0.85;

    const tick = (now: number) => {
      const dt =
        Math.min(0.05, (now - lastTs) / 1000) * (isReduced ? 0.65 : 1);
      lastTs = now;

      waveTimer -= dt;
      if (waveTimer <= 0) {
        waveTimer = isReduced ? 2.6 : 1.65;
        spawnWave(
          w * (0.15 + Math.random() * 0.7),
          h * 0.22,
          Math.round(18 * countMult),
        );
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      for (let i = 0; i < POOL_CAP; i++) {
        const p = pieces[i];
        if (!p.active) continue;
        p.life -= dt;
        if (p.life <= 0 || p.y > h + 40) {
          p.active = false;
          continue;
        }
        p.vy += (p.kind === 'sparkle' ? 140 : 320) * dt;
        p.vx *= Math.pow(0.985, dt * 60);
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vRot * dt;

        const ratio = Math.max(0, p.life / Math.max(0.01, p.maxLife));
        ctx.save();
        ctx.globalAlpha = Math.min(1, ratio * 1.4);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;

        if (p.kind === 'sparkle') {
          const r = Math.max(1, p.w * (0.55 + 0.45 * Math.sin(now * 0.012 + i)));
          ctx.shadowColor = p.color;
          ctx.shadowBlur = 10;
          ctx.beginPath();
          ctx.moveTo(0, -r);
          ctx.lineTo(r * 0.34, -r * 0.34);
          ctx.lineTo(r, 0);
          ctx.lineTo(r * 0.34, r * 0.34);
          ctx.lineTo(0, r);
          ctx.lineTo(-r * 0.34, r * 0.34);
          ctx.lineTo(-r, 0);
          ctx.lineTo(-r * 0.34, -r * 0.34);
          ctx.closePath();
          ctx.fill();
        } else {
          const tilt = Math.cos(now * 0.009 + i);
          ctx.scale(1, Math.max(0.25, Math.abs(tilt)));
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        }
        ctx.restore();
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [active, motionLevel]);

  if (!active || motionLevel === 'OFF') return null;
  return (
    <canvas
      ref={fxCanvasRef}
      className="fixed inset-0 w-full h-full pointer-events-none z-0"
      aria-hidden="true"
    />
  );
}

/**
 * Celebratory radial spark burst canvas rendered inside a Shop Upgrade card on purchase.
 */
function UpgradeCardSparkBurst({burstKey, color}: {burstKey: number; color: string}) {
  const burstCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = burstCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = 320;
    const h = 110;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);

    const sparks = Array.from({length: 24}, (_, idx) => {
      const ang = (idx / 24) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const spd = 90 + Math.random() * 190;
      return {
        x: w * 0.5,
        y: h * 0.5,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd * 0.62,
        size: 3 + Math.random() * 4.5,
        color: idx % 3 === 0 ? '#ffffff' : idx % 2 === 0 ? '#fde047' : color,
        life: 0.58 + Math.random() * 0.2,
        maxLife: 0.72,
      };
    });

    let rafId = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      let alive = 0;
      for (let i = 0; i < sparks.length; i++) {
        const s = sparks[i];
        s.life -= dt;
        if (s.life <= 0) continue;
        alive++;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vx *= 0.94;
        s.vy *= 0.94;
        const alpha = Math.max(0, Math.min(1, s.life / s.maxLife));
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = s.color;
        ctx.shadowColor = s.color;
        ctx.shadowBlur = 8;
        ctx.translate(s.x, s.y);
        const r = Math.max(0.5, s.size * alpha);
        ctx.beginPath();
        ctx.moveTo(0, -r * 1.4);
        ctx.lineTo(r * 0.45, 0);
        ctx.lineTo(0, r * 1.4);
        ctx.lineTo(-r * 0.45, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      if (alive > 0) {
        rafId = requestAnimationFrame(step);
      }
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [burstKey, color]);

  return (
    <canvas
      ref={burstCanvasRef}
      className="absolute inset-0 w-full h-full pointer-events-none z-20"
      aria-hidden="true"
    />
  );
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stepperRef = useRef<ReturnType<typeof createFixedStepper>>();
  const spriteRenderersRef = useRef<Record<string, SpriteRenderer> | null>(null);

  // Inject distinctive modern-vector toybox Google Fonts + crisp focus/hover UI micro-feedback CSS once
  useEffect(() => {
    if (!document.getElementById('split-brain-fonts')) {
      const link = document.createElement('link');
      link.id = 'split-brain-fonts';
      link.rel = 'stylesheet';
      link.href =
        'https://fonts.googleapis.com/css2?family=Fredoka:wght@600;700&family=Space+Grotesk:wght@700&display=swap';
      document.head.appendChild(link);
    }
    if (!document.getElementById('split-brain-ui-polish')) {
      const style = document.createElement('style');
      style.id = 'split-brain-ui-polish';
      style.textContent = `
        button, input[type="range"] {
          transition: transform 120ms cubic-bezier(0.22, 1, 0.36, 1), filter 120ms ease, background-color 120ms ease, border-color 120ms ease, box-shadow 120ms ease;
        }
        button:focus-visible, input[type="range"]:focus-visible {
          outline: 3px solid #38bdf8 !important;
          outline-offset: 2px !important;
          box-shadow: 0 0 0 5px rgba(56, 189, 248, 0.32) !important;
        }
        button:not(:disabled):hover {
          filter: brightness(1.06);
        }
        button:not(:disabled):active {
          transform: scale(0.96);
        }
      `;
      document.head.appendChild(style);
    }
  }, []);

  // --- GLOBAL PAUSE / MENU REFS ---
  const lastCancelRef = useRef(false);

  // --- PLAYGROUND SDK INTEGRATION ---
  const {sdk, isReady} = usePlayground();
  const [exitChat] = useRpc<Record<string, unknown>, void>('ExitChat');

  // --- ASSETS ---
  const {assets, isReady: assetsReady} = useAssets(ASSETS_MANIFEST);

  const canvasWidth = getConfig('baseCanvasWidth') as number;
  const canvasHeight = getConfig('baseCanvasHeight') as number;

  if (!stepperRef.current) {
    stepperRef.current = createFixedStepper(
      getConfig('stepMs'),
      getConfig('maxSubSteps'),
    );
  }
  if (!spriteRenderersRef.current) {
    spriteRenderersRef.current = createSkinRenderers();
  }

  // --- PERSISTENT PROFILE ---
  const [profile, setProfile] = useState<SaveProfile>(() => loadSaveProfile());
  const profileRef = useRef<SaveProfile>(profile);
  profileRef.current = profile;

  const updateProfile = useCallback(
    (updater: (prev: SaveProfile) => SaveProfile) => {
      setProfile((prev) => {
        const next = updater(prev);
        profileRef.current = next;
        persistSaveProfile(next);
        return next;
      });
    },
    [],
  );

  // --- TOUCH CONTROLS & HYBRID DEVICE TOGGLE ---
  const isMobileLayout = useIsMobile();
  const touchRef = useRef(createTouchState());
  const autoTouchControls = useTouchMode(touchRef);
  const [touchOverride, setTouchOverride] = useState<'auto' | 'on' | 'off'>(
    'auto',
  );
  const showTouchControls =
    touchOverride === 'on'
      ? true
      : touchOverride === 'off'
      ? false
      : autoTouchControls;

  // --- OVERLAYS & SETTINGS STATE ---
  const [isGameMenuOpen, setIsGameMenuOpen] = useState(false);
  const [isHowToPlayOpen, setIsHowToPlayOpen] = useState(false);
  const [isSkinShopOpen, setIsSkinShopOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isAccessibilityOpen, setIsAccessibilityOpen] = useState(false);
  const [bgmRestartToken, setBgmRestartToken] = useState(0);
  const [shopTab, setShopTab] = useState<'SKINS' | 'UPGRADES'>('SKINS');
  const [upgradeBurst, setUpgradeBurst] = useState<{
    id: UpgradeId;
    key: number;
  } | null>(null);
  const upgradeBurstTimerRef = useRef<number>(0);
  useEffect(() => {
    return () => {
      if (upgradeBurstTimerRef.current) {
        window.clearTimeout(upgradeBurstTimerRef.current);
      }
    };
  }, []);
  const [sfxMuted, setSfxMuted] = useState(() => profile.audioMuted);
  const [musicMuted, setMusicMuted] = useState(() => profile.audioMuted);
  const [assistOn, setAssistOn] = useState(false);
  const bgmFallbackSynthRef = useRef(false);
  const lastSliderPreviewRef = useRef(0);

  // Apply persisted volume & mute preferences immediately on mount
  useEffect(() => {
    gameAudio.setVolume(profileRef.current.sfxVolume);
    gameAudio.setMuted(profileRef.current.audioMuted);
  }, []);
  const [challengeToast, setChallengeToast] = useState<ChallengeToast | null>(
    null,
  );
  const challengeToastTimerRef = useRef<number>(0);
  useEffect(() => {
    return () => {
      if (challengeToastTimerRef.current) {
        window.clearTimeout(challengeToastTimerRef.current);
      }
    };
  }, []);

  const [victorySummary, setVictorySummary] = useState<VictorySummary | null>(
    null,
  );
  const [endlessSummary, setEndlessSummary] = useState<EndlessSummary | null>(
    null,
  );
  const [dualGameOverSummary, setDualGameOverSummary] =
    useState<DualGameOverSummary | null>(null);
  const [hud, setHud] = useState<HudSnapshot>({
    brainShift: 'NORMAL',
    incomingShift: null,
    warningSec: 0,
    warningDuration: getConfig('brainShiftWarningSec'),
    warningBeat: 3,
    flowCombo: 0,
    runCoins: 0,
    elapsedSec: 0,
    activePowerUp: null,
    botActivePowerUp: null,
    warmupActive: false,
    zoneIdx: 0,
    isAirborne: false,
    botAirborne: false,
    dualHearts: DUAL_START_HEARTS,
    endlessDistanceM: 0,
    endlessChunks: 0,
    endlessTier: 0,
  });

  const isGameMenuOpenRef = useRef(isGameMenuOpen);
  isGameMenuOpenRef.current = isGameMenuOpen;
  const isHowToPlayOpenRef = useRef(isHowToPlayOpen);
  isHowToPlayOpenRef.current = isHowToPlayOpen;
  const isSkinShopOpenRef = useRef(isSkinShopOpen);
  isSkinShopOpenRef.current = isSkinShopOpen;
  const isSettingsOpenRef = useRef(isSettingsOpen);
  isSettingsOpenRef.current = isSettingsOpen;
  const isAccessibilityOpenRef = useRef(isAccessibilityOpen);
  isAccessibilityOpenRef.current = isAccessibilityOpen;
  const assistOnRef = useRef(assistOn);
  assistOnRef.current = assistOn;
  const musicMutedRef = useRef(musicMuted);
  musicMutedRef.current = musicMuted;

  // --- SIMULATION REFS (High-frequency 60fps state) ---
  const courseSeedRef = useRef<number>(
    Math.floor(Math.random() * 899999) + 100000,
  );
  const activeModeRef = useRef<GameMode>(profile.gameMode);
  const courseRef = useRef<CourseData>(
    generateCourse(
      courseSeedRef.current,
      profile.powerUpsEnabled,
      profile.gameMode,
    ),
  );

  const simTimeRef = useRef(0);
  const runElapsedRef = useRef(0);
  const hitStopRef = useRef(0);
  const shakeTimerRef = useRef(0);
  const shakeMagRef = useRef(0);
  const finishSlowMoRef = useRef(0);
  const finishTriggeredRef = useRef(false);
  const endlessFailSlowMoRef = useRef(0);
  const endlessFailTriggeredRef = useRef(false);
  const endlessChunksClearedRef = useRef(0);
  const endlessTierRef = useRef(0);
  const endlessDistanceMRef = useRef(0);
  const milestoneBannerRef = useRef<MilestoneBannerState | null>(null);
  const fallbackSynthTimerRef = useRef(0);
  const fallbackSynthStepRef = useRef(0);
  const afterimageTimerRef = useRef(0);
  const sparkTrailTimerRef = useRef(0);
  const wallClipCooldownRef = useRef(0);
  const runCompletedChallengesRef = useRef<ChallengeId[]>([]);
  const runChallengeDirtyRef = useRef(false);
  const runOrbsCollectedRef = useRef(0);
  const runSuperBoostsRef = useRef(0);
  const runMaxFlowRef = useRef(0);

  const playerRef = useRef<RunnerRenderState>({
    x: 160,
    y: WORLD_GROUND_Y - PLAYER_HITBOX_H_STAND,
    width: PLAYER_HITBOX_W,
    height: PLAYER_HITBOX_H_STAND,
    vx: 0,
    vy: 0,
    facingRight: true,
    isGrounded: true,
    isSliding: false,
    isFastFalling: false,
    squashX: 1,
    squashY: 1,
    action: 'idle',
    animState: {currentAction: 'idle', currentFrame: 0, timer: 0},
    skinId: profile.equippedSkin,
    activePowerUp: null,
    powerUpTimer: 0,
    hasPhaseShield: false,
    shieldInvulnTimer: 0,
    magnetRadiusPx: 250,
    passiveMagnetRadiusPx: 0,
    flowCombo: 0,
    respawnTimer: 0,
    thrustLeft: false,
    thrustRight: false,
    jumpPulse: 0,
  });

  const playerPhysRef = useRef({
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    lastJumpKey: false,
    lastSpaceKey: false,
    lastEnterKey: false,
    didJumpSinceGround: false,
    respawnX: 160,
    respawnY: WORLD_GROUND_Y - PLAYER_HITBOX_H_STAND,
    runCoins: 0,
    checkpointsHit: 0,
    clutches: 0,
    clutchCooldown: 0,
    superBoostTimer: 0,
    flowZoomGraceTimer: 0,
    moveSmooth: 0,
    ghostRecordTimer: 0,
    recordedFrames: [] as GhostFrame[],
  });

  const shadowRef = useRef<ShadowRenderState>({
    x: 160,
    y: WORLD_GROUND_Y - PLAYER_HITBOX_H_STAND,
    width: PLAYER_HITBOX_W,
    height: PLAYER_HITBOX_H_STAND,
    vx: 0,
    vy: 0,
    facingRight: true,
    isGrounded: true,
    isSliding: false,
    isFastFalling: false,
    squashX: 1,
    squashY: 1,
    action: 'idle',
    animState: {currentAction: 'idle', currentFrame: 0, timer: 0},
    isGhostReplay: false,
    difficulty: profile.shadowDifficulty,
    finished: false,
    respawnTimer: 0,
    stumbleTimer: 0,
  });

  const shadowSimRef = useRef({
    ghostFrames: [] as GhostFrame[],
    isGrounded: true,
    isSliding: false,
    isFastFalling: false,
    coyoteTimer: 0,
    didJumpSinceGround: false,
    slideHoldTimer: 0,
    superBoostTimer: 0,
    finishTimeSec: null as number | null,
    respawnX: 160,
    respawnY: WORLD_GROUND_Y - PLAYER_HITBOX_H_STAND,
    lastCheckpointIdx: 0,
    seenObstacleIds: new Set<string>(),
    pendingJumpTimer: -1,
    pendingSlideTimer: -1,
    pendingSlideDur: 0.42,
    pendingWaitTimer: -1,
    sweepWaitHoldTimer: 0,
    mistakeCooldown: 2.0,
    lastObservedShift: 'NORMAL' as BrainShiftMode,
    shiftReactTimer: -1,
    shiftStumbleTimer: 0,
    shiftStumbleDir: 0,
    lowGravNoFastFallTimer: 0,
    stuckTimer: 0,
  });

  const player2Ref = useRef<RunnerRenderState>({
    x: 160,
    y: WORLD_GROUND_Y - PLAYER_HITBOX_H_STAND,
    width: PLAYER_HITBOX_W,
    height: PLAYER_HITBOX_H_STAND,
    vx: 0,
    vy: 0,
    facingRight: true,
    isGrounded: true,
    isSliding: false,
    isFastFalling: false,
    squashX: 1,
    squashY: 1,
    action: 'idle',
    animState: {currentAction: 'idle', currentFrame: 0, timer: 0},
    skinId: profile.equippedSkin,
    activePowerUp: null,
    powerUpTimer: 0,
    hasPhaseShield: false,
    shieldInvulnTimer: 0,
    magnetRadiusPx: 250,
    passiveMagnetRadiusPx: 0,
    flowCombo: 0,
    respawnTimer: 0,
    thrustLeft: false,
    thrustRight: false,
    jumpPulse: 0,
  });

  const player2PhysRef = useRef({
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    lastJumpKey: false,
    lastSpaceKey: false,
    lastEnterKey: false,
    didJumpSinceGround: false,
    respawnX: 160,
    respawnY: WORLD_GROUND_Y - PLAYER_HITBOX_H_STAND,
    runCoins: 0,
    checkpointsHit: 0,
    clutches: 0,
    clutchCooldown: 0,
    superBoostTimer: 0,
    flowZoomGraceTimer: 0,
    moveSmooth: 0,
    ghostRecordTimer: 0,
    recordedFrames: [] as GhostFrame[],
  });

  const dualStateRef = useRef({
    hearts: DUAL_START_HEARTS,
    maxHearts: DUAL_START_HEARTS,
    heartFlashTimer: 0,
    topFinished: false,
    botFinished: false,
    warmupTopReady: false,
    warmupBotReady: false,
    failSlowMo: 0,
    failTriggered: false,
    botAfterimageTimer: 0,
    botSparkTimer: 0,
    botWallClipCooldown: 0,
  });

  const playerCamRef = useRef({x: 0, y: 0, zoom: 1});
  const player2CamRef = useRef({x: 0, y: 0, zoom: 1});
  const shadowCamRef = useRef({x: 0, y: 0});

  // Bounded Zero-GC Object Pools for 60fps particles, trails, afterimages & floating callouts
  const particlesPoolRef = useRef<ObjectPool<Particle>>(createParticlePool(240));
  const shadowParticlesPoolRef = useRef<ObjectPool<Particle>>(
    createParticlePool(180),
  );
  const trailPoolRef = useRef<ObjectPool<TrailNode>>(createTrailPool(48));
  const shadowTrailPoolRef = useRef<ObjectPool<TrailNode>>(createTrailPool(48));
  const afterimagesPoolRef = useRef<ObjectPool<Afterimage>>(
    createAfterimagePool(18),
  );
  const player2AfterimagesPoolRef = useRef<ObjectPool<Afterimage>>(
    createAfterimagePool(18),
  );
  const floatingTextsPoolRef = useRef<ObjectPool<FloatingText>>(
    createFloatingTextPool(24),
  );
  const shadowFloatingTextsPoolRef = useRef<ObjectPool<FloatingText>>(
    createFloatingTextPool(24),
  );

  const warmupRef = useRef<WarmupRenderState>({
    active: false,
    charged: {left: false, right: false, jump: false, slide: false},
    launchingBannerTimer: 0,
    timeRemaining: 5.0,
    isTouch: false,
  });

  const brainShiftRef = useRef<
    BrainShiftRenderState & {
      nextShiftTimer: number;
      lastTickBeat: number;
    }
  >({
    current: 'NORMAL',
    prevMode: 'NORMAL',
    modeBlend: 1,
    incoming: null,
    warningRemaining: 0,
    warningDuration: getConfig('brainShiftWarningSec'),
    flashAlpha: 0,
    nextShiftTimer: 5.2,
    lastTickBeat: 4,
  });

  const hudSyncTimerRef = useRef(0);

  const syncChallengeProgressToProfile = useCallback(() => {
    if (!runChallengeDirtyRef.current) return;
    runChallengeDirtyRef.current = false;
    const activeCopy = profileRef.current.challenges.active.map((c) => ({...c}));
    updateProfile((prev) => ({
      ...prev,
      challenges: {
        ...prev.challenges,
        active: activeCopy,
      },
    }));
  }, [updateProfile]);

  const reportChallengeMetric = useCallback(
    (id: ChallengeId, value: number) => {
      const board = profileRef.current.challenges;
      if (!board?.active?.length) return;
      const idx = board.active.findIndex((entry) => entry.id === id);
      if (idx === -1) return;
      const current = board.active[idx];
      if (current.completed) return;

      const def = getChallengeDef(id);
      const nextProg = Math.min(
        def.target,
        Math.max(current.progress, Math.floor(value)),
      );
      if (nextProg <= current.progress) return;

      const justCompleted = nextProg >= def.target;
      if (justCompleted) {
        runChallengeDirtyRef.current = false;
        if (!runCompletedChallengesRef.current.includes(id)) {
          runCompletedChallengesRef.current.push(id);
        }
        const mergedActive = board.active.map((entry) =>
          entry.id === id
            ? {...entry, progress: def.target, completed: true}
            : {...entry},
        );
        updateProfile((prev) => ({
          ...prev,
          coins: prev.coins + def.reward,
          challenges: {
            ...prev.challenges,
            active: mergedActive,
          },
        }));

        // Celebratory sparkling synth chime + crisp non-obstructive toast banner
        gameAudio.playLevelUpStinger();
        gameAudio.playTone({
          type: 'sine',
          freq: 1567.98,
          freqTo: 2093,
          dur: 0.22,
          gain: 0.08,
        });
        if (challengeToastTimerRef.current) {
          window.clearTimeout(challengeToastTimerRef.current);
        }
        setChallengeToast({
          id,
          title: def.title,
          reward: def.reward,
          key: Date.now(),
        });
        challengeToastTimerRef.current = window.setTimeout(() => {
          setChallengeToast(null);
        }, 3200);
      } else {
        // Record high-water progress cleanly on profileRef (persisted on completion/run end/menu)
        const nextActive = board.active.map((entry, i) =>
          i === idx ? {...entry, progress: nextProg} : entry,
        );
        profileRef.current = {
          ...profileRef.current,
          challenges: {
            ...board,
            active: nextActive,
          },
        };
        runChallengeDirtyRef.current = true;
      }
    },
    [updateProfile],
  );

  // --- POOLED PARTICLE & CALLOUT HELPERS (Zero per-frame allocation / GC churn) ---
  const spawnBurst = useCallback(
    (
      x: number,
      y: number,
      count: number,
      colors: string[],
      speed = 260,
      shape: Particle['shape'] = 'rect',
      gravity = 560,
      targetBottom = false,
    ) => {
      const pool = targetBottom
        ? shadowParticlesPoolRef.current
        : particlesPoolRef.current;
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = speed * (0.35 + Math.random() * 0.85);
        const maxLife = 0.45 + Math.random() * 0.55;
        const pt = acquirePooledItem(pool);
        pt.x = x;
        pt.y = y;
        pt.vx = Math.cos(ang) * spd;
        pt.vy = Math.sin(ang) * spd - 90;
        pt.size = 5 + Math.random() * 6;
        pt.color = colors[Math.floor(Math.random() * colors.length)];
        pt.alpha = 1;
        pt.life = maxLife;
        pt.maxLife = maxLife;
        pt.shape = shape;
        pt.rotation = Math.random() * Math.PI * 2;
        pt.vRot = (Math.random() - 0.5) * 12;
        pt.gravity = gravity;
      }
    },
    [],
  );

  const spawnDirectionalDust = useCallback(
    (
      x: number,
      y: number,
      dirX: number,
      intensity = 1,
      mode: 'landing' | 'wall' | 'ledge' = 'landing',
      targetBottom = false,
    ) => {
      const pool = targetBottom
        ? shadowParticlesPoolRef.current
        : particlesPoolRef.current;
      const clampedInt = clamp(intensity, 0.5, 2.2);
      const count =
        mode === 'landing' || mode === 'wall'
          ? Math.round(6 * clampedInt)
          : Math.round(5 * clampedInt);

      for (let i = 0; i < count; i++) {
        const maxLife = 0.24 + Math.random() * 0.26;
        let vx = 0;
        let vy = 0;
        if (mode === 'landing') {
          const biasDir =
            Math.abs(dirX) > 0.15
              ? i < count * 0.72
                ? dirX
                : -dirX * 0.55
              : i % 2 === 0
              ? 1
              : -1;
          vx = biasDir * (75 + Math.random() * 155) * clampedInt;
          vy = -(28 + Math.random() * 88) * clampedInt;
        } else if (mode === 'wall') {
          vx = (dirX || 1) * (65 + Math.random() * 130) * clampedInt;
          vy = (Math.random() - 0.65) * 145 * clampedInt;
        } else {
          vx = (dirX || -1) * (85 + Math.random() * 125) * clampedInt;
          vy = -(40 + Math.random() * 95) * clampedInt;
        }

        const pt = acquirePooledItem(pool);
        pt.x = x + (Math.random() - 0.5) * 10;
        pt.y = y - 2 + (Math.random() - 0.5) * 6;
        pt.vx = vx;
        pt.vy = vy;
        pt.size = (4.5 + Math.random() * 4.5) * Math.min(1.45, clampedInt);
        pt.color =
          i % 3 === 0 ? '#f8fafc' : i % 3 === 1 ? '#e2e8f0' : '#cbd5e1';
        pt.alpha = 0.88;
        pt.life = maxLife;
        pt.maxLife = maxLife;
        pt.shape = 'dust';
        pt.rotation = Math.random() * Math.PI * 2;
        pt.vRot = (Math.random() - 0.5) * 6;
        pt.gravity = mode === 'wall' ? 180 : 140;
      }
    },
    [],
  );

  const spawnElectricSparks = useCallback(
    (
      x: number,
      y: number,
      count: number,
      vxBase = 0,
      vyBase = 0,
      targetBottom = false,
    ) => {
      const pool = targetBottom
        ? shadowParticlesPoolRef.current
        : particlesPoolRef.current;
      const sparkColors = ['#fde047', '#38bdf8', '#ffffff', '#7dd3fc'];
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 90 + Math.random() * 190;
        const maxLife = 0.16 + Math.random() * 0.22;
        const pt = acquirePooledItem(pool);
        pt.x = x + (Math.random() - 0.5) * 14;
        pt.y = y + (Math.random() - 0.5) * 20;
        pt.vx = vxBase * 0.25 + Math.cos(ang) * spd;
        pt.vy = vyBase * 0.2 + Math.sin(ang) * spd - 35;
        pt.size = 5 + Math.random() * 5;
        pt.color = sparkColors[i % sparkColors.length];
        pt.alpha = 0.98;
        pt.life = maxLife;
        pt.maxLife = maxLife;
        pt.shape = 'spark';
        pt.rotation = Math.random() * Math.PI * 2;
        pt.vRot = (Math.random() - 0.5) * 18;
        pt.gravity = 260;
      }
    },
    [],
  );

  const spawnGroundPoundShockwave = useCallback(
    (
      x: number,
      y: number,
      moveDirX = 0,
      ringColor = '#fde047',
      targetBottom = false,
    ) => {
      const pool = targetBottom
        ? shadowParticlesPoolRef.current
        : particlesPoolRef.current;
      const ring = acquirePooledItem(pool);
      ring.x = x;
      ring.y = y - 4;
      ring.vx = 0;
      ring.vy = 0;
      ring.size = 26;
      ring.color = ringColor;
      ring.alpha = 0.95;
      ring.life = 0.3;
      ring.maxLife = 0.3;
      ring.shape = 'ring';
      ring.rotation = 0;
      ring.vRot = 0;
      ring.gravity = 0;

      spawnDirectionalDust(x, y, -moveDirX, 1.8, 'landing', targetBottom);
      for (let i = 0; i < 10; i++) {
        const dir = i % 2 === 0 ? 1 : -1;
        const spd = 120 + Math.random() * 230;
        const maxLife = 0.3 + Math.random() * 0.24;
        const pt = acquirePooledItem(pool);
        pt.x = x + dir * (4 + Math.random() * 10);
        pt.y = y - 3;
        pt.vx = dir * spd;
        pt.vy = -(60 + Math.random() * 130);
        pt.size = 4.5 + Math.random() * 4.5;
        pt.color = i % 2 === 0 ? ringColor : '#38bdf8';
        pt.alpha = 0.95;
        pt.life = maxLife;
        pt.maxLife = maxLife;
        pt.shape = 'circle';
        pt.rotation = 0;
        pt.vRot = 0;
        pt.gravity = 340;
      }
    },
    [spawnDirectionalDust],
  );

  const spawnCallout = useCallback(
    (
      x: number,
      y: number,
      text: string,
      color: string,
      scale = 1,
      targetBottom = false,
    ) => {
      const pool = targetBottom
        ? shadowFloatingTextsPoolRef.current
        : floatingTextsPoolRef.current;
      const list = pool.items;
      let spawnY = y - 26;
      for (let attempt = 0; attempt < 4; attempt++) {
        let collides = false;
        for (let i = 0; i < list.length; i++) {
          const other = list[i];
          if (!other.active) continue;
          if (
            Math.abs(other.x - x) < 175 &&
            Math.abs(other.y - spawnY) < 34
          ) {
            collides = true;
            break;
          }
        }
        if (!collides) break;
        spawnY -= 32;
      }

      const ft = acquirePooledItem(pool);
      ft.x = x;
      ft.y = spawnY;
      ft.vy = -44;
      ft.text = text;
      ft.color = color;
      ft.life = 1.0;
      ft.maxLife = 1.0;
      ft.scale = scale;
    },
    [],
  );

  const triggerShake = useCallback((mag: number, dur: number) => {
    const scale = getScreenShakeScale(profileRef.current.screenShake);
    if (scale <= 0) return;
    shakeMagRef.current = Math.max(shakeMagRef.current, mag * scale);
    shakeTimerRef.current = Math.max(shakeTimerRef.current, dur);
  }, []);

  // --- PLAYGROUND SAVE/RESUME ---
  const {initialLevel, initialScore, persistenceEnabled, autoStartPending} =
    usePlaygroundResume({
      isReady,
      assetsReady,
      onAutoStart: () => {
        if (gameStateRef.current.status === 'START') {
          initGame();
        }
      },
    });

  const startLevel = initialLevel;
  const startScore = initialScore;
  const levelStartScoreRef = useRef(startScore);
  const prevLevelRef = useRef(startLevel);
  const runWonRef = useRef(false);

  const [gameState, setGameState] = useState<GameState>({
    status: 'START',
    score: startScore,
    level: startLevel,
  });

  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;

  // Must come AFTER gameState and isGameMenuOpen declarations!
  useTouchReset(
    touchRef,
    gameState.status,
    showTouchControls,
    isGameMenuOpen || isAccessibilityOpen || isSettingsOpen,
  );

  useEffect(() => {
    if (gameState.level !== prevLevelRef.current) {
      prevLevelRef.current = gameState.level;
      levelStartScoreRef.current = gameStateRef.current.score;
    }
  }, [gameState.level]);

  useEffect(() => {
    if (gameState.status === 'VICTORY') {
      runWonRef.current = true;
      gameAudio.playVictoryFanfare();
    }
  }, [gameState.status]);

  useEffect(() => {
    const canHandleBackKey = gameState.status !== 'START';
    (window as CustomWindow).canHandleBackKey = canHandleBackKey;
    if (window.parent && window.parent !== window) {
      window.parent.postMessage(
        {
          type: 'PLAYGROUND_CAN_HANDLE_BACK_KEY',
          value: canHandleBackKey,
        },
        '*',
      );
    }
  }, [gameState.status]);

  const inputRef = useInput(canvasRef, true, {
    width: canvasWidth,
    height: canvasHeight,
  });

  // Track Space, Enter, ShiftLeft/ShiftRight (1-hand & 2-hand Slide/Fast-Fall), P (Pause), and WASD/Arrows
  const extraKeysRef = useRef({
    space: false,
    enter: false,
    shiftLeft: false,
    shiftRight: false,
  });
  const dualKeysRef = useRef({
    w: false,
    a: false,
    s: false,
    d: false,
    up: false,
    left: false,
    down: false,
    right: false,
  });

  const resetFixedStepper = useCallback(() => {
    stepperRef.current = createFixedStepper(
      getConfig('stepMs'),
      getConfig('maxSubSteps'),
    );
  }, []);

  useEffect(() => {
    const clearAllKeys = () => {
      extraKeysRef.current.space = false;
      extraKeysRef.current.enter = false;
      extraKeysRef.current.shiftLeft = false;
      extraKeysRef.current.shiftRight = false;
      Object.assign(dualKeysRef.current, {
        w: false,
        a: false,
        s: false,
        d: false,
        up: false,
        left: false,
        down: false,
        right: false,
      });
    };

    const onDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inEditable = Boolean(
        target?.isContentEditable ||
          target?.closest?.('input, textarea, select'),
      );

      if (e.code === 'Space' || e.key === ' ') extraKeysRef.current.space = true;
      if (e.code === 'Enter' || e.key === 'Enter')
        extraKeysRef.current.enter = true;
      if (e.code === 'ShiftLeft') {
        extraKeysRef.current.shiftLeft = true;
      } else if (e.code === 'ShiftRight') {
        extraKeysRef.current.shiftRight = true;
      } else if (e.key === 'Shift') {
        extraKeysRef.current.shiftLeft = true;
        extraKeysRef.current.shiftRight = true;
      }

      if (e.code === 'KeyW' || e.key === 'w' || e.key === 'W')
        dualKeysRef.current.w = true;
      if (e.code === 'KeyA' || e.key === 'a' || e.key === 'A')
        dualKeysRef.current.a = true;
      if (e.code === 'KeyS' || e.key === 's' || e.key === 'S')
        dualKeysRef.current.s = true;
      if (e.code === 'KeyD' || e.key === 'd' || e.key === 'D')
        dualKeysRef.current.d = true;
      if (e.code === 'ArrowUp' || e.key === 'ArrowUp')
        dualKeysRef.current.up = true;
      if (e.code === 'ArrowLeft' || e.key === 'ArrowLeft')
        dualKeysRef.current.left = true;
      if (e.code === 'ArrowDown' || e.key === 'ArrowDown')
        dualKeysRef.current.down = true;
      if (e.code === 'ArrowRight' || e.key === 'ArrowRight')
        dualKeysRef.current.right = true;

      // 'P' keyboard shortcut toggles Pause cleanly ONLY during active gameplay (never hijacks modals/Title)
      if (
        !e.repeat &&
        !inEditable &&
        (e.code === 'KeyP' || e.key === 'p' || e.key === 'P') &&
        gameStateRef.current.status === 'PLAYING' &&
        !isHowToPlayOpenRef.current &&
        !isSkinShopOpenRef.current &&
        !isSettingsOpenRef.current &&
        !isAccessibilityOpenRef.current
      ) {
        e.preventDefault();
        gameAudio.playCrispClick();
        setIsGameMenuOpen((open) => {
          if (open) resetFixedStepper();
          return !open;
        });
      }
    };

    const onUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === ' ') extraKeysRef.current.space = false;
      if (e.code === 'Enter' || e.key === 'Enter')
        extraKeysRef.current.enter = false;
      if (e.code === 'ShiftLeft') {
        extraKeysRef.current.shiftLeft = false;
      } else if (e.code === 'ShiftRight') {
        extraKeysRef.current.shiftRight = false;
      } else if (e.key === 'Shift') {
        extraKeysRef.current.shiftLeft = false;
        extraKeysRef.current.shiftRight = false;
      }

      if (e.code === 'KeyW' || e.key === 'w' || e.key === 'W')
        dualKeysRef.current.w = false;
      if (e.code === 'KeyA' || e.key === 'a' || e.key === 'A')
        dualKeysRef.current.a = false;
      if (e.code === 'KeyS' || e.key === 's' || e.key === 'S')
        dualKeysRef.current.s = false;
      if (e.code === 'KeyD' || e.key === 'd' || e.key === 'D')
        dualKeysRef.current.d = false;
      if (e.code === 'ArrowUp' || e.key === 'ArrowUp')
        dualKeysRef.current.up = false;
      if (e.code === 'ArrowLeft' || e.key === 'ArrowLeft')
        dualKeysRef.current.left = false;
      if (e.code === 'ArrowDown' || e.key === 'ArrowDown')
        dualKeysRef.current.down = false;
      if (e.code === 'ArrowRight' || e.key === 'ArrowRight')
        dualKeysRef.current.right = false;
    };

    const onVis = () => {
      if (document.hidden) clearAllKeys();
    };

    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', clearAllKeys);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', clearAllKeys);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [resetFixedStepper]);

  // --- CENTRALIZED RESET & RUN START ---
  const resetRunEntities = useCallback(
    (seed: number, useGhostIfAvailable = false) => {
      const prof = profileRef.current;
      courseSeedRef.current = seed;
      activeModeRef.current = prof.gameMode;
      const course = generateCourse(seed, prof.powerUpsEnabled, prof.gameMode);
      courseRef.current = course;

      simTimeRef.current = 0;
      runElapsedRef.current = 0;
      hitStopRef.current = 0;
      shakeTimerRef.current = 0;
      shakeMagRef.current = 0;
      finishSlowMoRef.current = 0;
      finishTriggeredRef.current = false;
      endlessFailSlowMoRef.current = 0;
      endlessFailTriggeredRef.current = false;
      endlessChunksClearedRef.current = 0;
      endlessTierRef.current = 0;
      endlessDistanceMRef.current = 0;
      milestoneBannerRef.current = null;
      fallbackSynthTimerRef.current = 0;
      fallbackSynthStepRef.current = 0;
      afterimageTimerRef.current = 0;
      sparkTrailTimerRef.current = 0;
      wallClipCooldownRef.current = 0;
      runCompletedChallengesRef.current = [];
      runChallengeDirtyRef.current = false;
      runOrbsCollectedRef.current = 0;
      runSuperBoostsRef.current = 0;
      runMaxFlowRef.current = 0;

      const spawnX = 160;
      const spawnY = WORLD_GROUND_Y - PLAYER_HITBOX_H_STAND;
      const shieldUpg = getShieldUpgradeStats(prof.upgrades.shield_charge);
      const magnetUpg = getMagnetUpgradeStats(
        prof.upgrades.magnet_radius,
        assistOnRef.current,
      );

      playerRef.current = {
        x: spawnX,
        y: spawnY,
        width: PLAYER_HITBOX_W,
        height: PLAYER_HITBOX_H_STAND,
        vx: 0,
        vy: 0,
        facingRight: true,
        isGrounded: true,
        isSliding: false,
        isFastFalling: false,
        squashX: 1,
        squashY: 1,
        action: 'idle',
        animState: {currentAction: 'idle', currentFrame: 0, timer: 0},
        skinId: prof.equippedSkin,
        activePowerUp: null,
        powerUpTimer: 0,
        hasPhaseShield: shieldUpg.startWithShield,
        shieldInvulnTimer: 0,
        magnetRadiusPx: magnetUpg.orbRadius,
        passiveMagnetRadiusPx: magnetUpg.passiveRadius,
        flowCombo: 0,
        respawnTimer: 0,
        thrustLeft: false,
        thrustRight: false,
        jumpPulse: 0,
      };

      playerPhysRef.current = {
        coyoteTimer: 0,
        jumpBufferTimer: 0,
        lastJumpKey: false,
        lastSpaceKey: false,
        lastEnterKey: false,
        didJumpSinceGround: false,
        respawnX: spawnX,
        respawnY: spawnY,
        runCoins: 0,
        checkpointsHit: 0,
        clutches: 0,
        clutchCooldown: 0,
        superBoostTimer: 0,
        flowZoomGraceTimer: 0,
        moveSmooth: 0,
        ghostRecordTimer: 0,
        recordedFrames: [],
      };

      const hasSeedGhost =
        useGhostIfAvailable &&
        prof.gameMode === 'RACE' &&
        prof.bestGhostSeed === seed &&
        prof.bestGhostFrames.length > 5;

      shadowRef.current = {
        x: spawnX,
        y: spawnY,
        width: PLAYER_HITBOX_W,
        height: PLAYER_HITBOX_H_STAND,
        vx: 0,
        vy: 0,
        facingRight: true,
        isGrounded: true,
        isSliding: false,
        isFastFalling: false,
        squashX: 1,
        squashY: 1,
        action: 'idle',
        animState: {currentAction: 'idle', currentFrame: 0, timer: 0},
        isGhostReplay: hasSeedGhost,
        difficulty: prof.shadowDifficulty,
        finished: false,
        respawnTimer: 0,
        stumbleTimer: 0,
      };

      shadowSimRef.current = {
        ghostFrames: hasSeedGhost ? [...prof.bestGhostFrames] : [],
        isGrounded: true,
        isSliding: false,
        isFastFalling: false,
        coyoteTimer: 0,
        didJumpSinceGround: false,
        slideHoldTimer: 0,
        superBoostTimer: 0,
        finishTimeSec: null,
        respawnX: course.startGateX + 12,
        respawnY: WORLD_GROUND_Y - PLAYER_HITBOX_H_STAND,
        lastCheckpointIdx: 0,
        seenObstacleIds: new Set<string>(),
        pendingJumpTimer: -1,
        pendingSlideTimer: -1,
        pendingSlideDur: 0.42,
        pendingWaitTimer: -1,
        sweepWaitHoldTimer: 0,
        mistakeCooldown: 2.0,
        lastObservedShift: 'NORMAL',
        shiftReactTimer: -1,
        shiftStumbleTimer: 0,
        shiftStumbleDir: 0,
        lowGravNoFastFallTimer: 0,
        stuckTimer: 0,
      };

      player2Ref.current = {
        x: spawnX,
        y: spawnY,
        width: PLAYER_HITBOX_W,
        height: PLAYER_HITBOX_H_STAND,
        vx: 0,
        vy: 0,
        facingRight: true,
        isGrounded: true,
        isSliding: false,
        isFastFalling: false,
        squashX: 1,
        squashY: 1,
        action: 'idle',
        animState: {currentAction: 'idle', currentFrame: 0, timer: 0},
        skinId: prof.equippedSkin,
        activePowerUp: null,
        powerUpTimer: 0,
        hasPhaseShield: shieldUpg.startWithShield,
        shieldInvulnTimer: 0,
        magnetRadiusPx: magnetUpg.orbRadius,
        passiveMagnetRadiusPx: magnetUpg.passiveRadius,
        flowCombo: 0,
        respawnTimer: 0,
        thrustLeft: false,
        thrustRight: false,
        jumpPulse: 0,
      };

      player2PhysRef.current = {
        coyoteTimer: 0,
        jumpBufferTimer: 0,
        lastJumpKey: false,
        lastSpaceKey: false,
        lastEnterKey: false,
        didJumpSinceGround: false,
        respawnX: spawnX,
        respawnY: spawnY,
        runCoins: 0,
        checkpointsHit: 0,
        clutches: 0,
        clutchCooldown: 0,
        superBoostTimer: 0,
        flowZoomGraceTimer: 0,
        moveSmooth: 0,
        ghostRecordTimer: 0,
        recordedFrames: [],
      };

      dualStateRef.current = {
        hearts: DUAL_START_HEARTS,
        maxHearts: DUAL_START_HEARTS,
        heartFlashTimer: 0,
        topFinished: false,
        botFinished: false,
        warmupTopReady: false,
        warmupBotReady: false,
        failSlowMo: 0,
        failTriggered: false,
        botAfterimageTimer: 0,
        botSparkTimer: 0,
        botWallClipCooldown: 0,
      };

      playerCamRef.current = {x: spawnX - 240, y: 0, zoom: 1};
      player2CamRef.current = {x: spawnX - 240, y: 0, zoom: 1};
      shadowCamRef.current = {x: spawnX - 240, y: 0};

      clearObjectPool(particlesPoolRef.current);
      clearObjectPool(shadowParticlesPoolRef.current);
      clearObjectPool(trailPoolRef.current);
      clearObjectPool(shadowTrailPoolRef.current);
      clearObjectPool(afterimagesPoolRef.current);
      clearObjectPool(player2AfterimagesPoolRef.current);
      clearObjectPool(floatingTextsPoolRef.current);
      clearObjectPool(shadowFloatingTextsPoolRef.current);

      warmupRef.current = {
        active: true,
        charged: {left: false, right: false, jump: false, slide: false},
        launchingBannerTimer: 0,
        timeRemaining:
          prof.gameMode === 'DUAL' ? 3.5 : getConfig('warmupDurationSec'),
        isTouch: touchRef.current.usingTouch,
      };

      const minS = getConfig('brainShiftMinSec');
      const maxS = getConfig('brainShiftMaxSec');
      brainShiftRef.current = {
        current: 'NORMAL',
        prevMode: 'NORMAL',
        modeBlend: 1,
        incoming: null,
        warningRemaining: 0,
        warningDuration: getConfig('brainShiftWarningSec'),
        flashAlpha: 0,
        nextShiftTimer: minS + Math.random() * Math.max(0.5, maxS - minS),
        lastTickBeat: 4,
      };

      setVictorySummary(null);
      setEndlessSummary(null);
      setDualGameOverSummary(null);
      setHud({
        brainShift: 'NORMAL',
        incomingShift: null,
        warningSec: 0,
        warningDuration: getConfig('brainShiftWarningSec'),
        warningBeat: 3,
        flowCombo: 0,
        runCoins: 0,
        elapsedSec: 0,
        activePowerUp: null,
        botActivePowerUp: null,
        warmupActive: true,
        zoneIdx: 0,
        isAirborne: false,
        botAirborne: false,
        dualHearts: DUAL_START_HEARTS,
        endlessDistanceM: 0,
        endlessChunks: 0,
        endlessTier: 0,
      });
    },
    [],
  );

  const startRun = useCallback(
    (
      level: number,
      score: number,
      seedOverride?: number,
      useGhostIfAvailable = false,
    ) => {
      // Zero audio overlap on rapid restarts: stop all active SFX & hard-reset BGM cleanly
      gameAudio.stopAllSfx();
      resetFixedStepper();
      levelStartScoreRef.current = score;
      prevLevelRef.current = level;
      runWonRef.current = false;
      setIsGameMenuOpen(false);
      setIsHowToPlayOpen(false);
      setIsSkinShopOpen(false);
      setIsSettingsOpen(false);
      setIsAccessibilityOpen(false);
      const nextSeed =
        seedOverride ?? Math.floor(Math.random() * 899999) + 100000;
      resetRunEntities(nextSeed, useGhostIfAvailable);
      setBgmRestartToken((t) => t + 1);
      setGameState((prev) => ({
        ...prev,
        status: 'PLAYING',
        level,
        score,
      }));
      gameAudio.playConfirmSelect();
      if (sdk) {
        sdk.startGame();
      }
    },
    [sdk, resetRunEntities, resetFixedStepper],
  );

  const initGame = useCallback(() => {
    if (persistenceEnabled && !runWonRef.current) {
      startRun(gameStateRef.current.level, levelStartScoreRef.current);
    } else {
      startRun(1, 0);
    }
  }, [startRun, persistenceEnabled]);

  const resetGame = useCallback(() => {
    startRun(1, 0);
  }, [startRun]);

  const rematchShadow = useCallback(() => {
    startRun(1, 0, courseSeedRef.current, true);
  }, [startRun]);

  const skipWarmupNow = useCallback(() => {
    const wu = warmupRef.current;
    if (!wu.active) return;
    wu.active = false;
    wu.launchingBannerTimer = 0;
    // Align Shadow (or Bottom Twin in Dual-Control) at Start-Gate shatter so both launch together cleanly
    const launchX = clamp(
      playerRef.current.x,
      80,
      courseRef.current.startGateX - PLAYER_HITBOX_W - 14,
    );
    if (activeModeRef.current === 'DUAL') {
      player2Ref.current.x = clamp(
        player2Ref.current.x,
        80,
        courseRef.current.startGateX - PLAYER_HITBOX_W - 14,
      );
      player2PhysRef.current.respawnX = courseRef.current.startGateX + 12;
      player2PhysRef.current.respawnY = WORLD_GROUND_Y - PLAYER_HITBOX_H_STAND;
      playerPhysRef.current.respawnX = courseRef.current.startGateX + 12;
      playerPhysRef.current.respawnY = WORLD_GROUND_Y - PLAYER_HITBOX_H_STAND;
    } else {
      shadowRef.current.x = launchX;
      shadowRef.current.y = WORLD_GROUND_Y - PLAYER_HITBOX_H_STAND;
      shadowRef.current.vx = 0;
      shadowRef.current.vy = 0;
      shadowSimRef.current.respawnX = courseRef.current.startGateX + 12;
      shadowSimRef.current.respawnY = WORLD_GROUND_Y - PLAYER_HITBOX_H_STAND;
    }

    const startGate = courseRef.current.checkpoints.find((c) => c.isStart);
    if (startGate && !startGate.shattered) {
      startGate.shattered = true;
      spawnBurst(
        startGate.x,
        startGate.y - 80,
        28,
        ['#38bdf8', '#7dd3fc', '#facc15', '#ffffff'],
        320,
        'shard',
        460,
      );
      spawnBurst(
        startGate.x,
        startGate.y - 80,
        18,
        ['#38bdf8', '#c084fc', '#ffffff'],
        280,
        'shard',
        460,
        true,
      );
      gameAudio.playChiptuneExplosion();
      triggerShake(7, 0.22);
    }
    setHud((prev) => ({...prev, warmupActive: false}));
  }, [spawnBurst, triggerShake]);

  // --- PLAYGROUND SDK SCORE & LIFECYCLE REPORTING ---
  usePlaygroundGameLifecycle(gameState, sdk);

  // Auto-start when ?autoplay is in the URL
  const hasAutoplayed = useRef(false);
  useEffect(() => {
    if (
      !hasAutoplayed.current &&
      new URLSearchParams(window.location.search).has('autoplay')
    ) {
      hasAutoplayed.current = true;
      initGame();
    }
  }, [initGame]);

  // Keep both runners' equipped skin synced when changed in shop
  useEffect(() => {
    playerRef.current.skinId = profile.equippedSkin;
    player2Ref.current.skinId = profile.equippedSkin;
  }, [profile.equippedSkin]);

  // Distinct audio-accessible Brain Shift chime & 3-beep countdown signatures per shift mode
  const playShiftTelegraphAudio = (
    mode: BrainShiftMode,
    stage: 'start' | 'tick',
    stepIdx = 1,
  ) => {
    if (stage === 'start') {
      if (mode === 'LOW_GRAVITY') {
        // Airy upward floaty glide
        gameAudio.playTone({
          type: 'sine',
          freq: 392,
          freqTo: 784,
          dur: 0.28,
          gain: 0.1,
        });
      } else if (mode === 'TURBO_SPEED') {
        // Energetic crisp twin-burst riser
        gameAudio.playTone({
          type: 'triangle',
          freq: 587.33,
          freqTo: 1174.66,
          dur: 0.18,
          gain: 0.1,
        });
      } else if (mode === 'INVERTED') {
        // Unmistakable high-to-low flip warble
        gameAudio.playTone({
          type: 'sawtooth',
          freq: 660,
          freqTo: 370,
          dur: 0.24,
          gain: 0.085,
        });
      } else {
        // Calm balanced normal chime
        gameAudio.playTone({
          type: 'triangle',
          freq: 440,
          freqTo: 659.25,
          dur: 0.22,
          gain: 0.09,
        });
      }
      return;
    }

    // 3 Crisp countdown beeps (stepIdx = 1, 2, 3) tinted to the upcoming mode
    gameAudio.playCrispClick();
    if (mode === 'LOW_GRAVITY') {
      const f = [523.25, 659.25, 880][Math.min(2, Math.max(0, stepIdx - 1))];
      gameAudio.playTone({
        type: 'sine',
        freq: f,
        freqTo: f * 1.18,
        dur: 0.17,
        gain: 0.095,
      });
    } else if (mode === 'TURBO_SPEED') {
      const f = [659.25, 880, 1174.66][Math.min(2, Math.max(0, stepIdx - 1))];
      gameAudio.playTone({
        type: 'square',
        freq: f,
        freqTo: f * 1.06,
        dur: 0.11,
        gain: 0.075,
      });
    } else if (mode === 'INVERTED') {
      // Alternating high/low flip-flop beep pattern
      const fromF = stepIdx % 2 === 1 ? 740 : 415;
      const toF = stepIdx % 2 === 1 ? 415 : 740;
      gameAudio.playTone({
        type: 'sawtooth',
        freq: fromF,
        freqTo: toF,
        dur: 0.15,
        gain: 0.08,
      });
    } else {
      const f = [440, 523.25, 659.25][Math.min(2, Math.max(0, stepIdx - 1))];
      gameAudio.playTone({
        type: 'triangle',
        freq: f,
        freqTo: f,
        dur: 0.14,
        gain: 0.085,
      });
    }
  };

  // --- MAIN FIXED-TIMESTEP SIMULATION UPDATE ---
  const update = (rawDt: number) => {
    if (gameStateRef.current.status !== 'PLAYING') return;
    if (
      isGameMenuOpenRef.current ||
      isHowToPlayOpenRef.current ||
      isSkinShopOpenRef.current ||
      isSettingsOpenRef.current ||
      isAccessibilityOpenRef.current
    ) {
      return;
    }

    // Game Speed Assist (70% / 85% / 100%): cleanly scales ALL physics, Brain Shifts, lasers & Shadow AI together
    const speedScale = profileRef.current.gameSpeedAssist;
    const dt = rawDt * speedScale;

    // Handle 4-frame Hit-Stop freeze (Checkpoint Gate shatter & Clutch Saves)
    if (hitStopRef.current > 0) {
      hitStopRef.current = Math.max(0, hitStopRef.current - dt);
      if (shakeTimerRef.current > 0) {
        shakeTimerRef.current = Math.max(0, shakeTimerRef.current - dt);
      }
      return;
    }

    // Handle Dual-Control (1P) 0-Hearts Game Over slow-mo before summary modal
    if (dualStateRef.current.failTriggered) {
      dualStateRef.current.failSlowMo -= dt;
      const slowDt = dt * 0.35;
      simTimeRef.current += slowDt;
      if (dualStateRef.current.heartFlashTimer > 0) {
        dualStateRef.current.heartFlashTimer = Math.max(
          0,
          dualStateRef.current.heartFlashTimer - dt,
        );
      }
      updateParticlesAndTexts(slowDt);
      if (shakeTimerRef.current > 0) {
        shakeTimerRef.current = Math.max(0, shakeTimerRef.current - dt);
      }
      if (dualStateRef.current.failSlowMo <= 0) {
        dualStateRef.current.failTriggered = false;
        const course = courseRef.current;
        const span = Math.max(1, course.finishX - course.startGateX);
        const topPct = Math.round(
          clamp((playerRef.current.x - course.startGateX) / span, 0, 1) * 100,
        );
        const botPct = Math.round(
          clamp((player2Ref.current.x - course.startGateX) / span, 0, 1) * 100,
        );
        const avgPct = Math.round((topPct + botPct) / 2);

        const courseCoins =
          playerPhysRef.current.runCoins + player2PhysRef.current.runCoins;
        const checkpointBonus =
          (playerPhysRef.current.checkpointsHit +
            player2PhysRef.current.checkpointsHit) *
          5;
        const clutchBonus =
          (playerPhysRef.current.clutches + player2PhysRef.current.clutches) *
          10;
        const totalEarned = courseCoins + checkpointBonus + clutchBonus;

        reportChallengeMetric('coins_50_run', courseCoins);
        syncChallengeProgressToProfile();

        const allSwept =
          profileRef.current.challenges.active.length > 0 &&
          profileRef.current.challenges.active.every((c) => c.completed);

        updateProfile((prev) => ({
          ...prev,
          coins: prev.coins + totalEarned,
        }));

        setDualGameOverSummary({
          progressPct: avgPct,
          topProgressPct: topPct,
          botProgressPct: botPct,
          elapsedSec: runElapsedRef.current,
          courseCoins,
          checkpointBonus,
          clutchBonus,
          totalEarned,
          completedChallenges: [...runCompletedChallengesRef.current],
          allChallengesSwept: allSwept,
        });

        setGameState((prev) => ({
          ...prev,
          status: 'GAME_OVER',
          score: Math.max(10, avgPct * 10),
        }));
      }
      return;
    }

    // Handle Endless Survival dramatic confetti-pop ending before summary modal
    if (endlessFailTriggeredRef.current) {
      endlessFailSlowMoRef.current -= dt;
      const slowDt = dt * 0.35;
      simTimeRef.current += slowDt;
      updateParticlesAndTexts(slowDt);
      if (shakeTimerRef.current > 0) {
        shakeTimerRef.current = Math.max(0, shakeTimerRef.current - dt);
      }
      if (endlessFailSlowMoRef.current <= 0) {
        endlessFailTriggeredRef.current = false;
        const p = playerPhysRef.current;
        const distM = endlessDistanceMRef.current;
        const chunks = endlessChunksClearedRef.current;
        const tierReached = endlessTierRef.current + 1;
        const prevBestDist = profileRef.current.bestEndlessDistanceM;
        const isNewRecord = distM > prevBestDist;
        const bestDist = Math.max(prevBestDist, distM);

        const checkpointBonus = p.checkpointsHit * 5;
        const clutchBonus = p.clutches * 10;
        const distanceBonus = Math.floor(distM / 25);
        const totalEarned =
          p.runCoins + checkpointBonus + clutchBonus + distanceBonus;

        reportChallengeMetric('endless_450', distM);
        reportChallengeMetric('coins_50_run', p.runCoins);
        syncChallengeProgressToProfile();

        const allSwept =
          profileRef.current.challenges.active.length > 0 &&
          profileRef.current.challenges.active.every((c) => c.completed);

        updateProfile((prev) => ({
          ...prev,
          coins: prev.coins + totalEarned,
          bestEndlessDistanceM: bestDist,
          bestEndlessChunks: Math.max(prev.bestEndlessChunks, chunks),
        }));

        setEndlessSummary({
          distanceM: distM,
          chunksCleared: chunks,
          bestDistanceM: bestDist,
          isNewRecord,
          courseCoins: p.runCoins,
          checkpointBonus,
          clutchBonus,
          distanceBonus,
          totalEarned,
          tierReached,
          shadowDifficulty: shadowRef.current.difficulty,
          completedChallenges: [...runCompletedChallengesRef.current],
          allChallengesSwept: allSwept,
        });

        setGameState((prev) => ({
          ...prev,
          status: 'GAME_OVER',
          score: Math.max(10, distM * 10),
        }));
      }
      return;
    }

    // Handle 20-Chunk Race Finish Tape slow-mo celebration before showing Victory overlay
    if (finishTriggeredRef.current) {
      finishSlowMoRef.current -= dt;
      const slowDt = dt * 0.28;
      simTimeRef.current += slowDt;
      updateParticlesAndTexts(slowDt);
      if (finishSlowMoRef.current <= 0) {
        finishTriggeredRef.current = false;
        const isDualMode = activeModeRef.current === 'DUAL';
        const p = playerPhysRef.current;
        const p2 = player2PhysRef.current;
        const finalSec = runElapsedRef.current;

        if (isDualMode) {
          const prevDualBest = profileRef.current.bestDualTimeSec;
          const isNewBest = prevDualBest === null || finalSec < prevDualBest;
          const courseCoins = p.runCoins + p2.runCoins;
          const checkpointBonus = (p.checkpointsHit + p2.checkpointsHit) * 5;
          const totalClutches = p.clutches + p2.clutches;
          const clutchBonus = totalClutches * 10;
          const finishBonus = 30;
          const baseEarned =
            courseCoins + checkpointBonus + clutchBonus + finishBonus;
          const totalEarned = Math.round(baseEarned * DUAL_COIN_MULTIPLIER);
          const dualBonus = totalEarned - baseEarned;

          reportChallengeMetric('coins_50_run', courseCoins);
          syncChallengeProgressToProfile();

          const allSwept =
            profileRef.current.challenges.active.length > 0 &&
            profileRef.current.challenges.active.every((c) => c.completed);

          updateProfile((prev) => ({
            ...prev,
            coins: prev.coins + totalEarned,
            totalWins: prev.totalWins + 1,
            dualClears: prev.dualClears + 1,
            bestDualTimeSec: isNewBest ? finalSec : prev.bestDualTimeSec,
          }));

          setVictorySummary({
            timeSec: finalSec,
            isNewBest,
            isDualMode: true,
            heartsRemaining: dualStateRef.current.hearts,
            baseEarned,
            dualBonus,
            beatShadow: true,
            shadowDifficulty: shadowRef.current.difficulty,
            shadowTimeSec: null,
            courseCoins,
            checkpointBonus,
            clutchBonus,
            finishBonus,
            shadowBonus: 0,
            totalEarned,
            clutches: totalClutches,
            completedChallenges: [...runCompletedChallengesRef.current],
            allChallengesSwept: allSwept,
          });

          setGameState((prev) => ({
            ...prev,
            status: 'VICTORY',
            score: Math.max(100, Math.round(finalSec * 1000)),
          }));
        } else {
          const shadowFin = shadowSimRef.current.finishTimeSec;
          const beatShadow =
            shadowFin === null ||
            finalSec <= shadowFin ||
            !shadowRef.current.finished;
          const prevBest = profileRef.current.bestTimeSec;
          const isNewBest = prevBest === null || finalSec < prevBest;

          const finishBonus = 20;
          const shadowBonus = beatShadow ? 15 : 0;
          const checkpointBonus = p.checkpointsHit * 5;
          const clutchBonus = p.clutches * 10;
          const totalEarned =
            p.runCoins +
            finishBonus +
            shadowBonus +
            checkpointBonus +
            clutchBonus;

          if (beatShadow && shadowRef.current.difficulty === 'RIVAL') {
            reportChallengeMetric('win_rival', 1);
          }
          if (beatShadow && shadowRef.current.difficulty === 'PRO') {
            reportChallengeMetric('beat_pro', 1);
          }
          reportChallengeMetric('coins_50_run', p.runCoins);
          syncChallengeProgressToProfile();

          const allSwept =
            profileRef.current.challenges.active.length > 0 &&
            profileRef.current.challenges.active.every((c) => c.completed);

          const savedFrames = [...p.recordedFrames];
          updateProfile((prev) => ({
            ...prev,
            coins: prev.coins + totalEarned,
            totalWins: prev.totalWins + (beatShadow ? 1 : 0),
            bestTimeSec: isNewBest ? finalSec : prev.bestTimeSec,
            bestGhostSeed:
              isNewBest || prev.bestGhostSeed !== courseSeedRef.current
                ? courseSeedRef.current
                : prev.bestGhostSeed,
            bestGhostFrames:
              isNewBest || prev.bestGhostSeed !== courseSeedRef.current
                ? savedFrames
                : prev.bestGhostFrames,
          }));

          setVictorySummary({
            timeSec: finalSec,
            isNewBest,
            beatShadow,
            shadowDifficulty: shadowRef.current.difficulty,
            shadowTimeSec: shadowFin,
            courseCoins: p.runCoins,
            checkpointBonus,
            clutchBonus,
            finishBonus,
            shadowBonus,
            totalEarned,
            clutches: p.clutches,
            completedChallenges: [...runCompletedChallengesRef.current],
            allChallengesSwept: allSwept,
          });

          setGameState((prev) => ({
            ...prev,
            status: 'VICTORY',
            score: Math.max(100, Math.round(finalSec * 1000)),
          }));
        }
      }
      return;
    }

    simTimeRef.current += dt;
    const course = courseRef.current;
    const isEndless = course.mode === 'ENDLESS';
    const isDual = activeModeRef.current === 'DUAL';
    const player = playerRef.current;
    const phys = playerPhysRef.current;
    const player2 = player2Ref.current;
    const phys2 = player2PhysRef.current;
    const dual = dualStateRef.current;
    const shadow = shadowRef.current;
    const input = inputRef.current;
    const touch = touchRef.current;
    const dKeys = dualKeysRef.current;
    const wu = warmupRef.current;
    const bs = brainShiftRef.current;

    if (dual.heartFlashTimer > 0) {
      dual.heartFlashTimer = Math.max(0, dual.heartFlashTimer - dt);
    }

    if (milestoneBannerRef.current) {
      milestoneBannerRef.current.timer = Math.max(
        0,
        milestoneBannerRef.current.timer - dt,
      );
      if (milestoneBannerRef.current.timer <= 0) {
        milestoneBannerRef.current = null;
      }
    }

    // 0. Dynamic Endless Chunk Streaming & Far-Behind Pruning (rock-solid 60 FPS)
    if (isEndless) {
      const chunkWidth = getConfig('chunkWidth');
      const leadX = Math.max(player.x, shadow.x);
      while (leadX + chunkWidth * 4.5 > course.cursorX) {
        appendEndlessChunk(course);
      }
      const trailX = Math.min(
        player.x,
        shadow.x,
        shadowSimRef.current.respawnX,
      );
      if (trailX > 2400) {
        pruneCourseBehind(course, trailX - 1800);
      }
      endlessDistanceMRef.current = Math.max(
        endlessDistanceMRef.current,
        Math.max(
          0,
          Math.round((player.x - course.startGateX) / PIXELS_PER_METER),
        ),
      );
      reportChallengeMetric('endless_450', endlessDistanceMRef.current);
    }

    // 1. Update Moving Platforms & Bounce Pad Squash Timers
    for (let i = 0; i < course.platforms.length; i++) {
      const plat = course.platforms[i];
      if (plat.moving) {
        const m = plat.moving;
        const prevX = plat.x;
        const prevY = plat.y;
        const wave = Math.sin(simTimeRef.current * m.speed + m.phase) * m.range;
        if (m.axis === 'x') {
          plat.x = m.originX + wave;
        } else {
          plat.y = m.originY + wave;
        }
        m.dx = plat.x - prevX;
        m.dy = plat.y - prevY;
      }
    }
    for (let i = 0; i < course.bouncePads.length; i++) {
      if (course.bouncePads[i].squashTimer > 0) {
        course.bouncePads[i].squashTimer = Math.max(
          0,
          course.bouncePads[i].squashTimer - dt,
        );
      }
    }

    // 2. Gather Raw Inputs (Keyboard active EVERY frame + Multi-Touch controls)
    const dualTopTouchTaps = touch.taps.dualTopJump ?? 0;
    if (dualTopTouchTaps > 0) touch.taps.dualTopJump = 0;
    const dualBotTouchTaps = touch.taps.dualBotJump ?? 0;
    if (dualBotTouchTaps > 0) touch.taps.dualBotJump = 0;
    const stdTouchJumpTaps = touch.taps.jump ?? 0;
    if (stdTouchJumpTaps > 0) touch.taps.jump = 0;

    // Top Runner controls: in DUAL -> WASD + LeftShift (desktop) or Left Touch Deck
    // In RACE/ENDLESS -> Full 1-hand & 2-hand support: WASD + Arrows + Space (Jump) + Shift/S/Down (Slide/Fast-Fall)
    const rawLeft = isDual
      ? dKeys.a
      : input.actions.left || Boolean(touch.held.left);
    const rawRight = isDual
      ? dKeys.d || (touch.usingTouch && !wu.active && !dKeys.a)
      : input.actions.right || Boolean(touch.held.right);
    const rawSlide = isDual
      ? dKeys.s ||
        extraKeysRef.current.shiftLeft ||
        Boolean(touch.held.dualTopSlide)
      : input.actions.down ||
        extraKeysRef.current.shiftLeft ||
        extraKeysRef.current.shiftRight ||
        Boolean(touch.held.slide);
    const keyJumpHeld = isDual
      ? dKeys.w
      : input.actions.up || extraKeysRef.current.space;
    const topTouchJumpTaps = isDual ? dualTopTouchTaps : stdTouchJumpTaps;

    const jumpJustPressed =
      (keyJumpHeld && !phys.lastJumpKey) || topTouchJumpTaps > 0;
    const jumpReleased = !keyJumpHeld && phys.lastJumpKey && !touch.usingTouch;
    phys.lastJumpKey = keyJumpHeld;

    // Bottom Runner controls (DUAL mode only): Arrow Keys + RightShift (desktop) or Right Touch Deck
    const botRawLeft = isDual ? dKeys.left : false;
    const botRawRight = isDual
      ? dKeys.right || (touch.usingTouch && !wu.active && !dKeys.left)
      : false;
    const botRawSlide = isDual
      ? dKeys.down ||
        extraKeysRef.current.shiftRight ||
        Boolean(touch.held.dualBotSlide)
      : false;
    const botKeyJumpHeld = isDual ? dKeys.up : false;
    const botJumpJustPressed =
      (botKeyJumpHeld && !phys2.lastJumpKey) || dualBotTouchTaps > 0;
    const botJumpReleased =
      !botKeyJumpHeld && phys2.lastJumpKey && !touch.usingTouch;
    phys2.lastJumpKey = botKeyJumpHeld;

    const enterPressed = extraKeysRef.current.enter;
    const enterJustPressed = enterPressed && !phys.lastEnterKey;
    phys.lastEnterKey = enterPressed;

    // 3. Handle Start-Gate Warmup (snappy dual-side sync in DUAL mode; 4-attachment charge in RACE/ENDLESS)
    wu.isTouch = touch.usingTouch;
    if (wu.active) {
      if (enterJustPressed) {
        skipWarmupNow();
      } else if (wu.launchingBannerTimer > 0) {
        wu.launchingBannerTimer -= dt;
        if (wu.launchingBannerTimer <= 0) {
          skipWarmupNow();
        }
      } else {
        wu.timeRemaining -= dt;
        if (isDual) {
          const topAny =
            dKeys.w ||
            dKeys.a ||
            dKeys.s ||
            dKeys.d ||
            extraKeysRef.current.shiftLeft ||
            dualTopTouchTaps > 0 ||
            Boolean(touch.held.dualTopSlide);
          const botAny =
            dKeys.up ||
            dKeys.left ||
            dKeys.down ||
            dKeys.right ||
            extraKeysRef.current.shiftRight ||
            dualBotTouchTaps > 0 ||
            Boolean(touch.held.dualBotSlide);

          if (topAny && !dual.warmupTopReady) {
            dual.warmupTopReady = true;
            player.squashX = 1.24;
            player.squashY = 0.8;
            spawnBurst(
              player.x + player.width / 2,
              player.y + player.height / 2,
              12,
              ['#38bdf8', '#fde047', '#ffffff'],
              210,
              'circle',
              260,
              false,
            );
            gameAudio.playTone({
              type: 'triangle',
              freq: PENTATONIC_FREQS[1],
              dur: 0.14,
              gain: 0.14,
            });
          }
          if (botAny && !dual.warmupBotReady) {
            dual.warmupBotReady = true;
            player2.squashX = 1.24;
            player2.squashY = 0.8;
            spawnBurst(
              player2.x + player2.width / 2,
              player2.y + player2.height / 2,
              12,
              ['#e879f9', '#fde047', '#ffffff'],
              210,
              'circle',
              260,
              true,
            );
            gameAudio.playTone({
              type: 'triangle',
              freq: PENTATONIC_FREQS[3],
              dur: 0.14,
              gain: 0.14,
            });
          }

          if (
            (dual.warmupTopReady && dual.warmupBotReady) ||
            wu.timeRemaining <= 0
          ) {
            wu.launchingBannerTimer = 0.45;
            gameAudio.playPowerupChime();
          }
        } else {
          const chargeKey = (
            k: keyof typeof wu.charged,
            color: string,
            freqIdx: number,
          ) => {
            if (!wu.charged[k]) {
              wu.charged[k] = true;
              player.squashX = 1.24;
              player.squashY = 0.8;
              spawnBurst(
                player.x + player.width / 2,
                player.y + player.height / 2,
                10,
                [color, '#ffffff'],
                200,
                'circle',
                260,
              );
              gameAudio.playTone({
                type: 'triangle',
                freq: PENTATONIC_FREQS[freqIdx],
                dur: 0.14,
                gain: 0.14,
              });
            }
          };
          if (rawLeft) chargeKey('left', THEME.attachments.left.color, 0);
          if (rawRight) chargeKey('right', THEME.attachments.right.color, 1);
          if (jumpJustPressed || keyJumpHeld)
            chargeKey('jump', THEME.attachments.jump.color, 2);
          if (rawSlide) chargeKey('slide', THEME.attachments.slide.color, 3);

          const allCharged =
            wu.charged.left &&
            wu.charged.right &&
            wu.charged.jump &&
            wu.charged.slide;
          if (allCharged || wu.timeRemaining <= 0) {
            wu.launchingBannerTimer = 0.85;
            gameAudio.playPowerupChime();
          }
        }
      }
    }

    // 4. Advance Race Timer, Synth Fallback (ONLY if mp3 fails to load/decode) & Brain Shift Engine
    if (!wu.active) {
      runElapsedRef.current += dt;

      if (bgmFallbackSynthRef.current && !musicMutedRef.current) {
        const chunkWidth = getConfig('chunkWidth');
        const curZone = isEndless
          ? Math.floor(
              Math.max(0, (player.x - course.startGateX) / (chunkWidth * 5)),
            ) % 4
          : Math.min(
              3,
              Math.floor(
                ((player.x - course.startGateX) /
                  Math.max(1, course.totalLength)) *
                  4,
              ),
            );
        const tempoScale = curZone === 3 ? 1.12 : 1.0 + curZone * 0.035;
        fallbackSynthTimerRef.current += dt * tempoScale;
        const beatSec = 0.24;
        if (fallbackSynthTimerRef.current >= beatSec) {
          fallbackSynthTimerRef.current -= beatSec;
          const step = fallbackSynthStepRef.current++ % 8;
          const arpNotes = [
            523.25,
            659.25,
            783.99,
            1046.5,
            880,
            783.99,
            659.25,
            587.33,
          ];
          const synthVol = 0.045 * profileRef.current.musicVolume;
          if (synthVol > 0.001) {
            gameAudio.playTone({
              type: 'triangle',
              freq: arpNotes[step],
              dur: 0.075,
              gain: synthVol,
            });
          }
        }
      }

      // Update active power-up timers for Top Runner (and Bottom Runner in Dual-Control)
      if (player.activePowerUp && player.activePowerUp !== 'PHASE_SHIELD') {
        player.powerUpTimer -= dt;
        if (player.powerUpTimer <= 0) {
          player.activePowerUp = null;
          player.powerUpTimer = 0;
        }
      }
      if (
        isDual &&
        player2.activePowerUp &&
        player2.activePowerUp !== 'PHASE_SHIELD'
      ) {
        player2.powerUpTimer -= dt;
        if (player2.powerUpTimer <= 0) {
          player2.activePowerUp = null;
          player2.powerUpTimer = 0;
        }
      }

      // Brain Shift Timer (smoothly tightens down to fair 2.4s-4.8s floor over deep Endless runs!)
      if (bs.flashAlpha > 0) bs.flashAlpha = Math.max(0, bs.flashAlpha - dt * 2.5);
      if (bs.modeBlend < 1) {
        bs.modeBlend = Math.min(1, bs.modeBlend + dt / 0.42);
      }

      const baseMinShift = getConfig('brainShiftMinSec');
      const baseMaxShift = getConfig('brainShiftMaxSec');
      const shiftRampFrac = isEndless
        ? Math.min(1, endlessChunksClearedRef.current / 35)
        : 0;
      const effMinShift = isEndless
        ? Math.max(
            2.4,
            baseMinShift - shiftRampFrac * Math.max(0, baseMinShift - 2.4),
          )
        : baseMinShift;
      const effMaxShift = isEndless
        ? Math.max(
            4.8,
            baseMaxShift - shiftRampFrac * Math.max(0, baseMaxShift - 4.8),
          )
        : baseMaxShift;

      if (
        player.activePowerUp === 'HYPER_FOCUS' ||
        (isDual && player2.activePowerUp === 'HYPER_FOCUS')
      ) {
        if (bs.current !== 'NORMAL') {
          bs.prevMode = bs.current;
          bs.current = 'NORMAL';
          bs.modeBlend = 0;
        }
        bs.incoming = null;
        bs.warningRemaining = 0;
      } else if (bs.incoming) {
        bs.warningRemaining -= dt;
        // 3 beat-tick audio cues synced to 1.5s -> 1.0s -> 0.5s notch markers
        const beat = Math.ceil(
          (Math.max(0, bs.warningRemaining) /
            Math.max(0.1, bs.warningDuration)) *
            3,
        );
        if (beat < bs.lastTickBeat && beat > 0) {
          bs.lastTickBeat = beat;
          playShiftTelegraphAudio(bs.incoming, 'tick', 4 - beat);
        }
        if (bs.warningRemaining <= 0) {
          bs.prevMode = bs.current;
          bs.current = bs.incoming;
          bs.modeBlend = 0;
          bs.incoming = null;
          bs.warningRemaining = 0;
          bs.flashAlpha = 1;
          bs.nextShiftTimer =
            effMinShift +
            Math.random() * Math.max(0.4, effMaxShift - effMinShift);
          gameAudio.playPowerupChime();
          spawnCallout(
            player.x + player.width / 2,
            player.y - 44,
            `${BRAIN_SHIFT_META[bs.current].symbol} ${BRAIN_SHIFT_META[bs.current].label}!`,
            BRAIN_SHIFT_META[bs.current].color,
            1.1,
          );
          triggerShake(5, 0.16);
        }
      } else {
        bs.nextShiftTimer -= dt;
        if (bs.nextShiftTimer <= 0) {
          const modes: BrainShiftMode[] = [
            'NORMAL',
            'LOW_GRAVITY',
            'TURBO_SPEED',
            'INVERTED',
          ].filter((m) => m !== bs.current) as BrainShiftMode[];
          bs.incoming = modes[Math.floor(Math.random() * modes.length)];
          bs.warningDuration = getConfig('brainShiftWarningSec');
          bs.warningRemaining = bs.warningDuration;
          bs.lastTickBeat = 4;
          playShiftTelegraphAudio(bs.incoming, 'start', 1);
        }
      }
    }

    // 5-12. Step Top Runner (and Bottom Runner simultaneously in Dual-Control 1P!)
    const stepControlledRunner = (
      runner: RunnerRenderState,
      rPhys: typeof playerPhysRef.current,
      ctrl: {
        rawLeft: boolean;
        rawRight: boolean;
        rawSlide: boolean;
        jumpJustPressed: boolean;
        jumpReleased: boolean;
      },
      isBotDual: boolean,
    ) => {
      const targetBottom = isBotDual;
      const isAlreadyFinished = isDual
        ? isBotDual
          ? dual.botFinished
          : dual.topFinished
        : false;

      // Celebratory idle bounce in place while waiting for Twin to cross Finish Tape
      if (isAlreadyFinished) {
        runner.vx = approach(runner.vx, 0, 12, dt);
        runner.x += runner.vx * dt;
        runner.y =
          WORLD_GROUND_Y -
          PLAYER_HITBOX_H_STAND -
          Math.abs(Math.sin(simTimeRef.current * 7 + (isBotDual ? 1.5 : 0))) *
            14;
        runner.height = PLAYER_HITBOX_H_STAND;
        runner.isSliding = false;
        runner.isFastFalling = false;
        runner.isGrounded = true;
        runner.action = 'jump';
        runner.squashX = 1;
        runner.squashY = 1;
        const rend =
          spriteRenderersRef.current?.[runner.skinId] ??
          spriteRenderersRef.current?.['spark_hopper'];
        if (rend) {
          runner.animState = rend.getNextState(runner.animState, dt);
        }
        return;
      }

      // Handle 0.35s Checkpoint Respawn Countdown
      if (runner.respawnTimer > 0) {
        runner.respawnTimer -= dt;
        if (runner.respawnTimer <= 0) {
          runner.respawnTimer = 0;
          runner.x = rPhys.respawnX;
          runner.y = rPhys.respawnY;
          runner.vx = 0;
          runner.vy = 0;
          runner.isSliding = false;
          runner.isFastFalling = false;
          runner.height = PLAYER_HITBOX_H_STAND;
          runner.squashX = 1.25;
          runner.squashY = 0.78;
          if (isDual) {
            runner.shieldInvulnTimer = 1.35;
          }
          spawnBurst(
            runner.x + runner.width / 2,
            runner.y + runner.height / 2,
            16,
            isBotDual
              ? ['#e879f9', '#facc15', '#ffffff']
              : ['#38bdf8', '#facc15', '#ffffff'],
            210,
            'circle',
            260,
            targetBottom,
          );
        }
        return;
      }

      // On Touch in Dual-Control (1P), buttons swap visually during INVERTED while keeping smooth forward auto-run
      const invertHoriz =
        bs.current === 'INVERTED' &&
        !wu.active &&
        !(isDual && touch.usingTouch);
      const moveLeft = invertHoriz ? ctrl.rawRight : ctrl.rawLeft;
      const moveRight = invertHoriz ? ctrl.rawLeft : ctrl.rawRight;

      runner.thrustLeft = moveLeft;
      runner.thrustRight = moveRight;
      if (runner.jumpPulse > 0)
        runner.jumpPulse = Math.max(0, runner.jumpPulse - dt * 4);
      if (runner.shieldInvulnTimer > 0)
        runner.shieldInvulnTimer = Math.max(0, runner.shieldInvulnTimer - dt);
      if (rPhys.clutchCooldown > 0)
        rPhys.clutchCooldown = Math.max(0, rPhys.clutchCooldown - dt);
      if (rPhys.superBoostTimer > 0)
        rPhys.superBoostTimer = Math.max(0, rPhys.superBoostTimer - dt);
      if (rPhys.flowZoomGraceTimer > 0)
        rPhys.flowZoomGraceTimer = Math.max(0, rPhys.flowZoomGraceTimer - dt);

      if (isBotDual) {
        if (dual.botWallClipCooldown > 0)
          dual.botWallClipCooldown = Math.max(0, dual.botWallClipCooldown - dt);
      } else {
        if (wallClipCooldownRef.current > 0)
          wallClipCooldownRef.current = Math.max(
            0,
            wallClipCooldownRef.current - dt,
          );
      }

      const flowRetentionStats = getFlowRetentionStats(
        profileRef.current.upgrades.flow_retention,
      );

      const flowBonus =
        1 +
        Math.min(getConfig('flowMaxStacks'), runner.flowCombo) *
          getConfig('flowSpeedPerStack');
      const modeSpeedMult =
        bs.current === 'TURBO_SPEED' || runner.activePowerUp === 'HYPER_FOCUS'
          ? getConfig('turboSpeedMultiplier')
          : 1;
      const endlessSpeedMult = isEndless
        ? 1 + Math.min(0.45, endlessTierRef.current * 0.05)
        : 1;
      const dualTouchPace = isDual && touch.usingTouch ? 0.92 : 1;
      const maxSpeedX =
        getConfig('playerMaxSpeedX') *
        flowBonus *
        modeSpeedMult *
        endlessSpeedMult *
        dualTouchPace;
      const effectiveCapX =
        rPhys.superBoostTimer > 0
          ? maxSpeedX * getConfig('superBounceSpeedMultiplier')
          : maxSpeedX;

      const targetDir = (moveRight ? 1 : 0) - (moveLeft ? 1 : 0);
      rPhys.moveSmooth = approach(
        rPhys.moveSmooth,
        targetDir,
        targetDir === 0 ? getConfig('steerReturnRate') : getConfig('steerRate'),
        dt,
      );

      const accel = runner.isGrounded
        ? getConfig('groundAccel')
        : getConfig('airAccel');
      const decel = runner.isGrounded
        ? getConfig('groundDecel')
        : getConfig('airDecel');
      const skidDecel = getConfig('skidDecel');

      if (targetDir < 0) {
        if (runner.isGrounded && runner.vx > 60) {
          runner.vx -= skidDecel * dt;
        } else {
          runner.vx -= accel * dt;
        }
        runner.facingRight = false;
      } else if (targetDir > 0) {
        if (runner.isGrounded && runner.vx < -60) {
          runner.vx += skidDecel * dt;
        } else {
          runner.vx += accel * dt;
        }
        runner.facingRight = true;
      } else {
        const drop = decel * dt;
        if (Math.abs(runner.vx) <= drop) {
          runner.vx = 0;
        } else {
          runner.vx -= Math.sign(runner.vx) * drop;
        }
      }
      runner.vx = clamp(runner.vx, -effectiveCapX, effectiveCapX);

      // Crouch / Slide Hitbox Resize (50% height shrink)
      const wantsSlide = ctrl.rawSlide;
      if (wantsSlide && !runner.isSliding) {
        const diff = PLAYER_HITBOX_H_STAND - PLAYER_HITBOX_H_SLIDE;
        runner.y += diff;
        runner.height = PLAYER_HITBOX_H_SLIDE;
        runner.isSliding = true;
        runner.squashX = 1.24;
        runner.squashY = 0.78;
        if (runner.isGrounded && Math.abs(runner.vx) > 120) {
          runner.vx = clamp(
            runner.vx + Math.sign(runner.vx) * 65,
            -effectiveCapX * 1.12,
            effectiveCapX * 1.12,
          );
          spawnDirectionalDust(
            runner.x + runner.width / 2,
            runner.y + runner.height,
            -Math.sign(runner.vx),
            0.95,
            'ledge',
            targetBottom,
          );
          if (runner.skinId === 'spark_hopper') {
            spawnElectricSparks(
              runner.x + runner.width / 2,
              runner.y + runner.height * 0.65,
              8,
              -runner.vx,
              -40,
              targetBottom,
            );
          }
          gameAudio.playJumpLandingThud();
        }
      } else if (!wantsSlide && runner.isSliding) {
        const diff = PLAYER_HITBOX_H_STAND - PLAYER_HITBOX_H_SLIDE;
        const testY = runner.y - diff;
        let blockedAbove = false;
        for (let i = 0; i < course.platforms.length; i++) {
          const pl = course.platforms[i];
          if (
            rectsOverlap(
              runner.x + 2,
              testY,
              runner.width - 4,
              PLAYER_HITBOX_H_STAND,
              pl.x,
              pl.y,
              pl.width,
              pl.height,
            )
          ) {
            blockedAbove = true;
            break;
          }
        }
        if (!blockedAbove) {
          runner.y = testY;
          runner.height = PLAYER_HITBOX_H_STAND;
          runner.isSliding = false;
          runner.squashX = 0.88;
          runner.squashY = 1.14;
        }
      }

      // Mid-Air Fast-Fall / Ground-Pound Dive
      if (!runner.isGrounded && ctrl.rawSlide) {
        if (!runner.isFastFalling) {
          runner.isFastFalling = true;
          runner.vy = Math.max(
            runner.vy + 240,
            getConfig('fastFallImpulseVy'),
          );
          runner.squashX = 0.8;
          runner.squashY = 1.26;
          gameAudio.playTone({
            type: 'sawtooth',
            freq: 620,
            freqTo: 180,
            dur: 0.14,
            gain: 0.08,
          });
        }
      } else if (runner.isFastFalling && (!ctrl.rawSlide || runner.isGrounded)) {
        runner.isFastFalling = false;
      }

      // Coyote Time & Jump Buffering (widened to 15-frame Coyote / 14-frame Buffer when Generous Assists ON)
      const touchBonus = touch.usingTouch ? getConfig('touchCoyoteBonusSec') : 0;
      const generousOn = profileRef.current.generousAssists;
      const coyoteLimit =
        (generousOn ? 0.25 : getConfig('coyoteTimeGracePeriod')) + touchBonus;
      const bufferLimit =
        (generousOn ? 0.233 : getConfig('jumpBufferWindow')) + touchBonus;

      if (runner.isGrounded) {
        rPhys.coyoteTimer = 0;
        rPhys.didJumpSinceGround = false;
      } else {
        rPhys.coyoteTimer += dt;
      }

      if (ctrl.jumpJustPressed) {
        rPhys.jumpBufferTimer = bufferLimit;
      } else if (rPhys.jumpBufferTimer > 0) {
        rPhys.jumpBufferTimer = Math.max(0, rPhys.jumpBufferTimer - dt);
      }

      const canGroundOrCoyoteJump =
        runner.isGrounded ||
        (!rPhys.didJumpSinceGround && rPhys.coyoteTimer <= coyoteLimit);
      const canJetSpringJump =
        !canGroundOrCoyoteJump && runner.activePowerUp === 'JET_SPRING';

      if (
        rPhys.jumpBufferTimer > 0 &&
        (canGroundOrCoyoteJump || canJetSpringJump)
      ) {
        const wasLateCoyote =
          !runner.isGrounded &&
          canGroundOrCoyoteJump &&
          rPhys.coyoteTimer > coyoteLimit * 0.42 &&
          rPhys.coyoteTimer <=
            getConfig('clutchGraceWindowSec') +
              touchBonus +
              flowRetentionStats.clutchBonusSec;

        runner.vy =
          -getConfig('playerJumpForce') * (canJetSpringJump ? 0.92 : 1);
        runner.isGrounded = false;
        runner.isFastFalling = false;
        rPhys.didJumpSinceGround = true;
        rPhys.jumpBufferTimer = 0;
        runner.squashX = 0.78;
        runner.squashY = 1.28;
        runner.jumpPulse = 1;
        gameAudio.playRetroJump();
        spawnBurst(
          runner.x + runner.width / 2,
          runner.y + runner.height,
          8,
          [THEME.attachments.jump.color, THEME.attachments.jump.glow, '#ffffff'],
          160,
          'circle',
          260,
          targetBottom,
        );
        spawnDirectionalDust(
          runner.x + runner.width / 2,
          runner.y + runner.height,
          runner.vx !== 0
            ? -Math.sign(runner.vx)
            : runner.facingRight
            ? -1
            : 1,
          wasLateCoyote ? 1.35 : 0.75,
          'ledge',
          targetBottom,
        );
        if (runner.skinId === 'spark_hopper') {
          spawnElectricSparks(
            runner.x + runner.width / 2,
            runner.y + runner.height - 8,
            10,
            -runner.vx,
            120,
            targetBottom,
          );
        }

        if (wasLateCoyote && !wu.active && rPhys.clutchCooldown <= 0) {
          triggerClutchSave(
            runner.x + runner.width / 2,
            runner.y,
            rPhys,
            targetBottom,
          );
        }
      }

      if (ctrl.jumpReleased && runner.vy < -180) {
        runner.vy *= 0.52;
      }

      // Asymmetric Gravity + Apex Hang + Low-Gravity + Fast-Fall Override
      if (runner.isFastFalling && !runner.isGrounded) {
        runner.vy = Math.min(
          getConfig('fastFallTerminalVelocity'),
          runner.vy + getConfig('fastFallGravity') * dt,
        );
      } else {
        const gravScale =
          bs.current === 'LOW_GRAVITY' && !wu.active
            ? getConfig('lowGravityScale')
            : 1;
        let currentGrav = getConfig('gravityFalling');
        if (runner.vy < 0) {
          currentGrav =
            Math.abs(runner.vy) < getConfig('apexThreshold')
              ? getConfig('gravityApex')
              : getConfig('gravityRising');
        } else if (Math.abs(runner.vy) < getConfig('apexThreshold')) {
          currentGrav = getConfig('gravityApex');
        }
        runner.vy = Math.min(
          getConfig('terminalVelocity'),
          runner.vy + currentGrav * gravScale * dt,
        );
      }

      // Separate X-Axis Collision
      runner.x += runner.vx * dt;
      if (wu.active) {
        const gateBarrier = course.startGateX - runner.width - 14;
        if (runner.x > gateBarrier) {
          runner.x = gateBarrier;
          runner.vx = 0;
        }
        if (runner.x < 40) {
          runner.x = 40;
          runner.vx = 0;
        }
      } else if (runner.x < 20) {
        runner.x = 20;
        runner.vx = 0;
      }

      for (let i = 0; i < course.platforms.length; i++) {
        const pl = course.platforms[i];
        if (
          rectsOverlap(
            runner.x,
            runner.y + 4,
            runner.width,
            runner.height - 8,
            pl.x,
            pl.y,
            pl.width,
            pl.height,
          )
        ) {
          const hitVx = Math.abs(runner.vx);
          const clipCd = isBotDual
            ? dual.botWallClipCooldown
            : wallClipCooldownRef.current;
          if (runner.vx > 0) {
            runner.x = pl.x - runner.width;
            runner.vx = 0;
            if (hitVx > 90 && clipCd <= 0) {
              if (isBotDual) dual.botWallClipCooldown = 0.16;
              else wallClipCooldownRef.current = 0.16;
              spawnDirectionalDust(
                pl.x,
                runner.y + runner.height * 0.55,
                -1,
                clamp(hitVx / 260, 0.7, 1.5),
                'wall',
                targetBottom,
              );
              gameAudio.playFootstepStone();
            }
          } else if (runner.vx < 0) {
            runner.x = pl.x + pl.width;
            runner.vx = 0;
            if (hitVx > 90 && clipCd <= 0) {
              if (isBotDual) dual.botWallClipCooldown = 0.16;
              else wallClipCooldownRef.current = 0.16;
              spawnDirectionalDust(
                pl.x + pl.width,
                runner.y + runner.height * 0.55,
                1,
                clamp(hitVx / 260, 0.7, 1.5),
                'wall',
                targetBottom,
              );
              gameAudio.playFootstepStone();
            }
          }
        }
      }

      // Separate Y-Axis Collision + Corner Correction + Landing Dust
      const wasGrounded = runner.isGrounded;
      const wasFastFalling = runner.isFastFalling;
      const preLandVy = runner.vy;
      runner.y += runner.vy * dt;
      runner.isGrounded = false;
      let standingPlatform: Platform | null = null;
      const cornerThresh = getConfig('cornerCorrectionThreshold');

      for (let i = 0; i < course.platforms.length; i++) {
        const pl = course.platforms[i];
        if (
          rectsOverlap(
            runner.x,
            runner.y,
            runner.width,
            runner.height,
            pl.x,
            pl.y,
            pl.width,
            pl.height,
          )
        ) {
          if (runner.vy >= 0) {
            runner.y = pl.y - runner.height;
            if (!wasGrounded) {
              const moveDirX =
                Math.abs(runner.vx) > 40 ? Math.sign(runner.vx) : 0;
              const impactScale = clamp(preLandVy / 520, 0.65, 1.85);
              if (wasFastFalling) {
                runner.squashX = 1.42;
                runner.squashY = 0.62;
                spawnGroundPoundShockwave(
                  runner.x + runner.width / 2,
                  pl.y,
                  moveDirX,
                  '#fde047',
                  targetBottom,
                );
                triggerShake(6.5, 0.16);
                gameAudio.playMeleePunch();
                gameAudio.playJumpLandingThud();
              } else if (preLandVy > 160) {
                runner.squashX = 1.24;
                runner.squashY = 0.78;
                spawnDirectionalDust(
                  runner.x + runner.width / 2,
                  pl.y,
                  -moveDirX,
                  impactScale,
                  'landing',
                  targetBottom,
                );
                if (preLandVy > 260) {
                  gameAudio.playJumpLandingThud();
                }
              }
            }
            runner.vy = 0;
            runner.isGrounded = true;
            runner.isFastFalling = false;
            standingPlatform = pl;
          } else if (runner.vy < 0) {
            const overlapLeft = runner.x + runner.width - pl.x;
            const overlapRight = pl.x + pl.width - runner.x;
            if (overlapLeft > 0 && overlapLeft < cornerThresh) {
              runner.x -= overlapLeft;
              spawnDirectionalDust(
                pl.x,
                pl.y + pl.height,
                -1,
                0.9,
                'ledge',
                targetBottom,
              );
            } else if (overlapRight > 0 && overlapRight < cornerThresh) {
              runner.x += overlapRight;
              spawnDirectionalDust(
                pl.x + pl.width,
                pl.y + pl.height,
                1,
                0.9,
                'ledge',
                targetBottom,
              );
            } else {
              runner.y = pl.y + pl.height;
              runner.vy = 0;
            }
          }
        }
      }

      if (standingPlatform?.moving) {
        runner.x += standingPlatform.moving.dx;
        runner.y += standingPlatform.moving.dy;
      }

      runner.squashX = approach(runner.squashX, 1, 14, dt);
      runner.squashY = approach(runner.squashY, 1, 14, dt);

      // Bounce Pads & Super Spring Boosts
      for (let i = 0; i < course.bouncePads.length; i++) {
        const pad = course.bouncePads[i];
        if (
          rectsOverlap(
            runner.x,
            runner.y,
            runner.width,
            runner.height,
            pad.x,
            pad.y,
            pad.width,
            pad.height,
          ) &&
          runner.vy >= -50
        ) {
          const isSuperBoost = runner.isFastFalling || wasFastFalling;
          const padCenterX = pad.x + pad.width / 2;

          if (isSuperBoost) {
            runner.vy =
              -getConfig('bouncePadForce') *
              getConfig('superBounceForceMultiplier');
            const boostVx = maxSpeedX * getConfig('superBounceSpeedMultiplier');
            runner.vx = runner.facingRight
              ? Math.max(runner.vx, boostVx)
              : Math.min(runner.vx, -boostVx);
            rPhys.superBoostTimer = 0.72;
            runner.isGrounded = false;
            runner.isFastFalling = false;
            rPhys.didJumpSinceGround = true;
            pad.squashTimer = 0.45;
            runner.squashX = 0.64;
            runner.squashY = 1.44;
            hitStopRef.current = 0.042;
            triggerShake(7.5, 0.22);
            incrementFlowCombo(padCenterX, runner.y, runner, targetBottom);
            gameAudio.playGeneralShieldPickup();
            gameAudio.playRetroJump();
            spawnGroundPoundShockwave(
              padCenterX,
              pad.y + 4,
              1,
              '#38bdf8',
              targetBottom,
            );
            spawnElectricSparks(
              padCenterX,
              pad.y,
              16,
              runner.vx,
              -280,
              targetBottom,
            );
            spawnBurst(
              padCenterX,
              pad.y,
              26,
              ['#38bdf8', '#fde047', '#4ade80', '#e879f9', '#ffffff'],
              360,
              'rect',
              360,
              targetBottom,
            );
            runSuperBoostsRef.current += 1;
            reportChallengeMetric('super_spring', runSuperBoostsRef.current);
            spawnCallout(
              padCenterX,
              pad.y - 54,
              '⚡ SUPER BOOST!',
              '#fde047',
              1.25,
              targetBottom,
            );
          } else {
            runner.vy = -getConfig('bouncePadForce');
            if (pad.isChainedSuperPad) {
              runner.vx = Math.max(runner.vx, maxSpeedX * 1.06);
            }
            runner.isGrounded = false;
            runner.isFastFalling = false;
            rPhys.didJumpSinceGround = true;
            pad.squashTimer = 0.35;
            runner.squashX = 0.72;
            runner.squashY = 1.36;
            incrementFlowCombo(padCenterX, runner.y, runner, targetBottom);
            gameAudio.playRetroJump();
            spawnBurst(
              padCenterX,
              pad.y,
              14,
              ['#84cc16', '#facc15', '#ffffff'],
              240,
              'circle',
              380,
              targetBottom,
            );
            if (runner.skinId === 'spark_hopper') {
              spawnElectricSparks(
                padCenterX,
                pad.y,
                10,
                runner.vx,
                -180,
                targetBottom,
              );
            }
          }
        }
      }

      // Coins & Mystery Orbs
      const pcx = runner.x + runner.width / 2;
      const pcy = runner.y + runner.height / 2;
      const extraAssist = assistOnRef.current;
      const coinCollectRadius = extraAssist ? 42 : 34;
      const magnetUpg = getMagnetUpgradeStats(
        profileRef.current.upgrades.magnet_radius,
        extraAssist,
      );
      runner.magnetRadiusPx = magnetUpg.orbRadius;
      runner.passiveMagnetRadiusPx = magnetUpg.passiveRadius;
      const isOrbMagnet = runner.activePowerUp === 'COIN_MAGNET';
      const magnetRadius = isOrbMagnet
        ? magnetUpg.orbRadius
        : magnetUpg.passiveRadius;
      const magnetPullSpeed = isOrbMagnet
        ? 720 + profileRef.current.upgrades.magnet_radius * 85
        : 430;

      for (let i = 0; i < course.coins.length; i++) {
        const coin = course.coins[i];
        if (coin.collected) continue;
        const dx = pcx - coin.x;
        const dy = pcy - coin.y;
        const dist = Math.hypot(dx, dy);
        if (magnetRadius > 0 && dist < magnetRadius && dist > 1) {
          const pull = magnetPullSpeed * dt;
          coin.x += (dx / dist) * pull;
          coin.y += (dy / dist) * pull;
        }
        if (dist <= coinCollectRadius) {
          coin.collected = true;
          rPhys.runCoins += 1;
          reportChallengeMetric(
            'coins_50_run',
            playerPhysRef.current.runCoins +
              (isDual ? player2PhysRef.current.runCoins : 0),
          );
          gameAudio.playCoinPickup();
          spawnBurst(
            coin.x,
            coin.y,
            7,
            ['#facc15', '#fef08a', '#ffffff'],
            150,
            'circle',
            220,
            targetBottom,
          );
        }
      }

      for (let i = 0; i < course.orbs.length; i++) {
        const orb = course.orbs[i];
        const taken = isBotDual ? Boolean(orb.collectedBot) : orb.collected;
        if (taken) continue;
        const dist = Math.hypot(pcx - orb.x, pcy - orb.y);
        if (dist <= (extraAssist ? 48 : 38)) {
          if (isBotDual) orb.collectedBot = true;
          else orb.collected = true;
          runOrbsCollectedRef.current += 1;
          reportChallengeMetric('orbs_3_run', runOrbsCollectedRef.current);
          const pm = POWERUP_META[orb.powerUp];
          if (orb.powerUp === 'PHASE_SHIELD') {
            runner.hasPhaseShield = true;
          } else {
            runner.activePowerUp = orb.powerUp;
            runner.powerUpTimer =
              orb.powerUp === 'COIN_MAGNET'
                ? magnetUpg.orbDurationSec
                : pm.duration;
          }
          gameAudio.playPowerupChime();
          spawnBurst(
            orb.x,
            orb.y,
            18,
            [pm.color, '#38bdf8', '#ffffff'],
            240,
            'shard',
            260,
            targetBottom,
          );
          spawnCallout(
            orb.x,
            orb.y - 34,
            `${pm.symbol} ${pm.label.toUpperCase()}!`,
            pm.color,
            1.1,
            targetBottom,
          );
        }
      }

      // Chunk Clear -> Flow Combo & Endless Milestones
      for (let i = 0; i < course.chunks.length; i++) {
        const ch = course.chunks[i];
        const alreadyCleared = isBotDual ? Boolean(ch.clearedBot) : ch.cleared;
        if (!alreadyCleared && runner.x > ch.endX - 30) {
          if (isBotDual) ch.clearedBot = true;
          else ch.cleared = true;
          incrementFlowCombo(
            runner.x + runner.width / 2,
            runner.y - 20,
            runner,
            targetBottom,
          );
          if (isEndless && !isBotDual) {
            endlessChunksClearedRef.current += 1;
            const newTier = Math.floor(endlessChunksClearedRef.current / 5);
            if (newTier > endlessTierRef.current) {
              endlessTierRef.current = newTier;
              const speedPct = Math.min(45, newTier * 5);
              milestoneBannerRef.current = {
                title: `⚡ SPEED UP! CHUNK ${endlessChunksClearedRef.current}`,
                subtitle: `+${speedPct}% SPEED · FASTER BRAIN SHIFTS!`,
                color: '#facc15',
                timer: 2.6,
                maxTimer: 2.6,
              };
              gameAudio.playLevelUpStinger();
              gameAudio.playTone({
                type: 'triangle',
                freq: 1046.5,
                freqTo: 1567.98,
                dur: 0.22,
                gain: 0.1,
              });
              triggerShake(7.0, 0.22);
              spawnBurst(
                pcx,
                pcy - 30,
                30,
                ['#facc15', '#38bdf8', '#e879f9', '#4ade80'],
                340,
                'rect',
                320,
                false,
              );
            }
          }
        }
      }

      // Checkpoints & Finish Tape
      for (let i = 0; i < course.checkpoints.length; i++) {
        const cp = course.checkpoints[i];
        if (cp.isStart) continue;
        const done = isBotDual ? Boolean(cp.shatteredBot) : cp.shattered;
        if (done) continue;
        if (runner.x + runner.width >= cp.x - 16) {
          if (isBotDual) cp.shatteredBot = true;
          else cp.shattered = true;

          if (cp.isFinish && !isEndless) {
            if (isDual) {
              if (isBotDual) dual.botFinished = true;
              else dual.topFinished = true;
              runner.x = cp.x + 12;
              runner.vx = 0;
              runner.vy = 0;
              spawnBurst(
                cp.x,
                cp.y - 100,
                42,
                CONFETTI_COLORS,
                380,
                'rect',
                340,
                targetBottom,
              );

              if (dual.topFinished && dual.botFinished) {
                finishTriggeredRef.current = true;
                finishSlowMoRef.current = 1.2;
                triggerShake(10, 0.35);
                spawnBurst(
                  cp.x,
                  cp.y - 100,
                  60,
                  CONFETTI_COLORS,
                  420,
                  'rect',
                  340,
                  false,
                );
                spawnBurst(
                  cp.x,
                  cp.y - 100,
                  60,
                  CONFETTI_COLORS,
                  420,
                  'rect',
                  340,
                  true,
                );
                spawnCallout(
                  cp.x,
                  cp.y - 155,
                  'DUAL FINISH! 1.5x 🪙',
                  '#facc15',
                  1.45,
                  false,
                );
                spawnCallout(
                  cp.x,
                  cp.y - 155,
                  'DUAL FINISH! 1.5x 🪙',
                  '#facc15',
                  1.45,
                  true,
                );
                gameAudio.playVictoryFanfare();
              } else {
                gameAudio.playLevelUpStinger();
                spawnCallout(
                  cp.x,
                  cp.y - 140,
                  'FINISHED! WAITING...',
                  isBotDual ? '#f0abfc' : '#7dd3fc',
                  1.2,
                  targetBottom,
                );
              }
            } else {
              finishTriggeredRef.current = true;
              finishSlowMoRef.current = 1.15;
              triggerShake(10, 0.35);
              spawnBurst(
                cp.x,
                cp.y - 100,
                65,
                CONFETTI_COLORS,
                420,
                'rect',
                340,
                false,
              );
              spawnCallout(cp.x, cp.y - 160, 'FINISH!', '#facc15', 1.6, false);
              gameAudio.playVictoryFanfare();
            }
          } else {
            rPhys.respawnX = cp.x + 12;
            rPhys.respawnY = cp.y - PLAYER_HITBOX_H_STAND;
            rPhys.checkpointsHit += 1;
            hitStopRef.current = 0.064;
            if (isBotDual) player2CamRef.current.zoom = 1.06;
            else playerCamRef.current.zoom = 1.06;
            triggerShake(8.5, 0.24);
            gameAudio.playLevelUpStinger();
            spawnBurst(
              cp.x,
              cp.y - 90,
              34,
              ['#38bdf8', '#7dd3fc', '#facc15', '#4ade80', '#ff2a6d'],
              340,
              'shard',
              420,
              targetBottom,
            );
            spawnCallout(
              cp.x,
              cp.y - 135,
              `CHECKPOINT ${cp.index}! +5 🪙`,
              '#4ade80',
              1.25,
              targetBottom,
            );

            const shieldUpg = getShieldUpgradeStats(
              profileRef.current.upgrades.shield_charge,
            );
            if (
              shieldUpg.rechargeEveryCheckpoints > 0 &&
              rPhys.checkpointsHit % shieldUpg.rechargeEveryCheckpoints === 0 &&
              !runner.hasPhaseShield
            ) {
              runner.hasPhaseShield = true;
              gameAudio.playGeneralShieldPickup();
              spawnBurst(
                cp.x,
                cp.y - 70,
                18,
                ['#c084fc', '#e9d5ff', '#ffffff'],
                240,
                'shard',
                260,
                targetBottom,
              );
              spawnCallout(
                cp.x,
                cp.y - 170,
                '◈ SHIELD RECHARGED!',
                '#e9d5ff',
                1.15,
                targetBottom,
              );
            }
          }
        }
      }

      // Hazards, Phase Shield, Collective 3-Heart Pool & Pitfalls
      const runnerInset = extraAssist ? 5 : generousOn ? 4 : 2;
      let hazardHit = false;
      if (runner.y > PIT_KILL_Y) {
        hazardHit = true;
      } else if (!wu.active && runner.shieldInvulnTimer <= 0) {
        for (let i = 0; i < course.hazards.length; i++) {
          const hz = course.hazards[i];
          if (hz.kind === 'vertical_sweep' && hz.sweep) {
            const sweep = getLaserSweepState(hz, simTimeRef.current);
            if (
              sweep.phase === 'ACTIVE' &&
              hz.sweep.lastPlayedCycle !== sweep.cycleIndex
            ) {
              hz.sweep.lastPlayedCycle = sweep.cycleIndex;
              if (Math.abs(hz.x - pcx) < 460) {
                gameAudio.playArcadeLaser();
              }
            }
            if (sweep.phase !== 'ACTIVE') continue;
          }

          // When Generous Hitbox Forgiveness is ON, trim every lethal hazard hitbox inward by 15%
          const hzTrimX = generousOn
            ? Math.min(hz.width * 0.35, Math.max(runnerInset, hz.width * 0.15))
            : runnerInset;
          const hzTrimY = generousOn
            ? Math.min(
                hz.height * 0.35,
                Math.max(runnerInset, hz.height * 0.15),
              )
            : runnerInset;

          const hit = rectsOverlap(
            runner.x + runnerInset,
            runner.y + runnerInset,
            Math.max(4, runner.width - runnerInset * 2),
            Math.max(4, runner.height - runnerInset * 2),
            hz.x + hzTrimX,
            hz.y + hzTrimY,
            Math.max(4, hz.width - hzTrimX * 2),
            Math.max(4, hz.height - hzTrimY * 2),
          );
          if (hit) {
            if (runner.hasPhaseShield) {
              const shieldUpg = getShieldUpgradeStats(
                profileRef.current.upgrades.shield_charge,
              );
              runner.hasPhaseShield = false;
              runner.shieldInvulnTimer = shieldUpg.postHitInvulnSec;
              if (runner.activePowerUp === 'PHASE_SHIELD') {
                runner.activePowerUp = null;
              }
              hz.grazed = true;
              runner.vy = -340;
              runner.isFastFalling = false;
              gameAudio.playShieldBlock();
              spawnBurst(
                pcx,
                pcy,
                22,
                ['#c084fc', '#e9d5ff', '#ffffff'],
                270,
                'shard',
                280,
                targetBottom,
              );
              spawnCallout(
                pcx,
                runner.y - 44,
                '◈ PHASE SAVED!',
                '#e9d5ff',
                1.12,
                targetBottom,
              );
              triggerShake(6, 0.18);
            } else {
              hazardHit = true;
            }
            break;
          } else if (!hz.grazed && rPhys.clutchCooldown <= 0) {
            const near = rectsOverlap(
              runner.x - 16,
              runner.y - 16,
              runner.width + 32,
              runner.height + 32,
              hz.x,
              hz.y,
              hz.width,
              hz.height,
            );
            if (near && Math.abs(runner.vx) > 120) {
              hz.grazed = true;
              triggerClutchSave(pcx, runner.y - 14, rPhys, targetBottom);
            }
          }
        }
      }

      if (hazardHit) {
        const prevFlow = runner.flowCombo;
        const retainedFlow = Math.min(prevFlow, flowRetentionStats.maxKeptStacks);
        if (prevFlow >= 3 && flowRetentionStats.zoomGraceSec > 0) {
          rPhys.flowZoomGraceTimer = flowRetentionStats.zoomGraceSec;
        }
        runner.flowCombo = isEndless ? 0 : retainedFlow;
        runner.vx = 0;
        runner.vy = 0;
        runner.isFastFalling = false;
        triggerShake(10, 0.28);
        spawnBurst(
          pcx,
          Math.min(pcy, WORLD_GROUND_Y + 90),
          42,
          CONFETTI_COLORS,
          360,
          'rect',
          420,
          targetBottom,
        );

        if (isEndless) {
          endlessFailTriggeredRef.current = true;
          endlessFailSlowMoRef.current = 0.72;
          runner.respawnTimer = 99;
          gameAudio.playChiptuneExplosion();
          gameAudio.playDefeatMotif();
          spawnCallout(
            pcx,
            Math.min(runner.y - 46, WORLD_GROUND_Y - 82),
            `RUN OVER · ${endlessDistanceMRef.current}m!`,
            '#ff66a3',
            1.25,
            false,
          );
        } else if (isDual) {
          // Shared collective 3-Heart life pool!
          dual.hearts = Math.max(0, dual.hearts - 1);
          dual.heartFlashTimer = 0.65;
          if (dual.hearts <= 0) {
            dual.failTriggered = true;
            dual.failSlowMo = 0.75;
            runner.respawnTimer = 99;
            gameAudio.playChiptuneExplosion();
            gameAudio.playDefeatMotif();
            spawnCallout(
              pcx,
              Math.min(runner.y - 46, WORLD_GROUND_Y - 86),
              'OUT OF HEARTS! 💔',
              '#fb7185',
              1.25,
              targetBottom,
            );
          } else {
            runner.respawnTimer = getConfig('respawnDelaySec');
            gameAudio.playGeneralDamage();
            gameAudio.playChiptuneExplosion();
            spawnCallout(
              pcx,
              Math.min(runner.y - 44, WORLD_GROUND_Y - 102),
              `POP! -1 ♥ (${dual.hearts} LEFT)`,
              '#fb7185',
              1.12,
              targetBottom,
            );
          }
        } else {
          runner.respawnTimer = getConfig('respawnDelaySec');
          gameAudio.playGeneralDamage();
          gameAudio.playChiptuneExplosion();
          spawnCallout(
            pcx,
            Math.min(runner.y - 44, WORLD_GROUND_Y - 102),
            'POP! RESPAWN',
            '#ff66a3',
            1.1,
            false,
          );
          if (retainedFlow > 0) {
            spawnCallout(
              pcx,
              Math.min(runner.y - 78, WORLD_GROUND_Y - 136),
              `✦ FLOW x${retainedFlow} KEPT!`,
              '#fde047',
              1.05,
              false,
            );
          }
        }
        return;
      }

      // Animation State, Pooled Afterimages & Pooled Skin Trails
      const desiredAction: RunnerRenderState['action'] = runner.isSliding
        ? 'slide'
        : !runner.isGrounded
        ? 'jump'
        : Math.abs(runner.vx) > 25
        ? 'run'
        : 'idle';

      runner.action = desiredAction;
      if (runner.animState.currentAction !== desiredAction) {
        runner.animState = {
          currentAction: desiredAction,
          currentFrame: 0,
          timer: 0,
        };
      }
      const renderer =
        spriteRenderersRef.current?.[runner.skinId] ??
        spriteRenderersRef.current?.['spark_hopper'];
      if (renderer) {
        runner.animState = renderer.getNextState(runner.animState, dt);
      }

      const showAfterimages =
        bs.current === 'TURBO_SPEED' ||
        runner.activePowerUp === 'HYPER_FOCUS' ||
        rPhys.superBoostTimer > 0;
      if (showAfterimages && (Math.abs(runner.vx) > 80 || !runner.isGrounded)) {
        const nextTimer =
          (isBotDual ? dual.botAfterimageTimer : afterimageTimerRef.current) +
          dt;
        if (nextTimer >= 0.036) {
          if (isBotDual) dual.botAfterimageTimer = 0;
          else afterimageTimerRef.current = 0;
          const aiPool = isBotDual
            ? player2AfterimagesPoolRef.current
            : afterimagesPoolRef.current;
          const ai = acquirePooledItem(aiPool);
          ai.x = runner.x;
          ai.y = runner.y;
          ai.width = runner.width;
          ai.height = runner.height;
          ai.facingRight = runner.facingRight;
          ai.squashX = runner.squashX;
          ai.squashY = runner.squashY;
          ai.action = runner.action;
          ai.animState = {...runner.animState};
          ai.skinId = runner.skinId;
          ai.color =
            runner.activePowerUp === 'HYPER_FOCUS'
              ? `hsl(${(simTimeRef.current * 360) % 360}, 98%, 64%)`
              : rPhys.superBoostTimer > 0
              ? isBotDual
                ? '#e879f9'
                : '#38bdf8'
              : Math.floor(simTimeRef.current * 24) % 2 === 0
              ? isBotDual
                ? '#e879f9'
                : '#22d3ee'
              : '#facc15';
          ai.life = 0.22;
          ai.maxLife = 0.22;
        } else {
          if (isBotDual) dual.botAfterimageTimer = nextTimer;
          else afterimageTimerRef.current = nextTimer;
        }
      } else {
        if (isBotDual) dual.botAfterimageTimer = 0;
        else afterimageTimerRef.current = 0;
      }

      if (Math.abs(runner.vx) > 70 || !runner.isGrounded) {
        const skin = SKINS.find((s) => s.id === runner.skinId) ?? SKINS[0];
        let trailColor = isBotDual ? '#e879f9' : skin.accentColor;
        if (runner.isFastFalling) {
          trailColor = '#fde047';
        } else if (
          skin.trailType === 'rainbow' ||
          runner.activePowerUp === 'HYPER_FOCUS' ||
          runner.flowCombo >= 3
        ) {
          trailColor = `hsl(${(simTimeRef.current * 320) % 360}, 95%, 64%)`;
        } else if (skin.trailType === 'confetti') {
          trailColor =
            CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)];
        } else if (skin.trailType === 'electric_sparks') {
          trailColor = Math.random() > 0.45 ? '#fde047' : '#38bdf8';
        }
        const tNode = acquirePooledItem(
          isBotDual ? shadowTrailPoolRef.current : trailPoolRef.current,
        );
        tNode.x =
          runner.x + runner.width / 2 - (runner.facingRight ? 10 : -10);
        tNode.y = runner.y + runner.height * (0.45 + Math.random() * 0.35);
        tNode.life = 0.28;
        tNode.maxLife = 0.28;
        tNode.color = trailColor;
        tNode.size = skin.trailType === 'smoke' ? 12 : 7;

        if (runner.skinId === 'spark_hopper') {
          const spT =
            (isBotDual ? dual.botSparkTimer : sparkTrailTimerRef.current) + dt;
          if (spT >= 0.04) {
            if (isBotDual) dual.botSparkTimer = 0;
            else sparkTrailTimerRef.current = 0;
            spawnElectricSparks(
              runner.x + runner.width / 2 - (runner.facingRight ? 14 : -14),
              runner.y + runner.height * 0.55,
              2,
              -runner.vx * 0.45,
              -25,
              targetBottom,
            );
          } else {
            if (isBotDual) dual.botSparkTimer = spT;
            else sparkTrailTimerRef.current = spT;
          }
        }
      }
    };

    // Run Top Runner (always)
    stepControlledRunner(
      player,
      phys,
      {rawLeft, rawRight, rawSlide, jumpJustPressed, jumpReleased},
      false,
    );

    // Run Bottom Runner (DUAL mode) OR Brain Shadow Rival (RACE/ENDLESS)
    if (isDual) {
      if (!dual.failTriggered && !finishTriggeredRef.current) {
        stepControlledRunner(
          player2,
          phys2,
          {
            rawLeft: botRawLeft,
            rawRight: botRawRight,
            rawSlide: botRawSlide,
            jumpJustPressed: botJumpJustPressed,
            jumpReleased: botJumpReleased,
          },
          true,
        );
      }
    } else {
      // Record Personal Best Ghost Frame every 0.08s in 20-Chunk Race mode
      if (!wu.active && !isEndless && player.respawnTimer <= 0) {
        phys.ghostRecordTimer += dt;
        if (phys.ghostRecordTimer >= 0.08) {
          phys.ghostRecordTimer = 0;
          phys.recordedFrames.push({
            t: Number(runElapsedRef.current.toFixed(2)),
            x: Math.round(player.x),
            y: Math.round(player.y),
            action: player.action,
            facingRight: player.facingRight,
          });
        }
      }
      updateShadowRival(dt);
    }

    updateCameras(dt);
    updateParticlesAndTexts(dt);
    syncHudThrottle(dt);
  };

  const incrementFlowCombo = (
    x: number,
    y: number,
    runner: RunnerRenderState = playerRef.current,
    targetBottom = false,
  ) => {
    runner.flowCombo += 1;
    runMaxFlowRef.current = Math.max(runMaxFlowRef.current, runner.flowCombo);
    reportChallengeMetric('flow_x4', runMaxFlowRef.current);
    const note =
      PENTATONIC_FREQS[
        Math.min(PENTATONIC_FREQS.length - 1, runner.flowCombo - 1)
      ];
    gameAudio.playTone({
      type: 'sine',
      freq: note,
      dur: 0.16,
      gain: 0.09,
    });
    if (runner.flowCombo >= 2) {
      spawnCallout(
        x,
        Math.min(y - 44, WORLD_GROUND_Y - 108),
        `+1 FLOW · x${runner.flowCombo}`,
        targetBottom ? '#e879f9' : '#38bdf8',
        1.04,
        targetBottom,
      );
    }
  };

  const triggerClutchSave = (
    x: number,
    y: number,
    rPhys: typeof playerPhysRef.current = playerPhysRef.current,
    targetBottom = false,
  ) => {
    rPhys.clutches += 1;
    rPhys.clutchCooldown = 0.75;
    const totalClutches =
      playerPhysRef.current.clutches +
      (activeModeRef.current === 'DUAL' ? player2PhysRef.current.clutches : 0);
    reportChallengeMetric('clutch_2_run', totalClutches);
    hitStopRef.current = 0.066;
    if (targetBottom) player2CamRef.current.zoom = 1.07;
    else playerCamRef.current.zoom = 1.07;
    triggerShake(7.5, 0.22);
    gameAudio.playShieldBlock();
    gameAudio.playConfirmSelect();
    spawnBurst(
      x,
      y,
      24,
      ['#facc15', '#fef08a', '#38bdf8', '#ff2a6d'],
      290,
      'rect',
      320,
      targetBottom,
    );
    spawnCallout(
      x,
      Math.min(y - 50, WORLD_GROUND_Y - 114),
      'CLUTCH SAVE! +10 🪙',
      '#facc15',
      1.18,
      targetBottom,
    );
  };

  const updateShadowRival = (dt: number) => {
    const wu = warmupRef.current;
    const shadow = shadowRef.current;
    const sSim = shadowSimRef.current;
    const course = courseRef.current;
    const bs = brainShiftRef.current;
    const isEndless = course.mode === 'ENDLESS';
    const t = runElapsedRef.current;

    if (wu.active || shadow.finished) {
      shadow.action = 'idle';
      shadow.stumbleTimer = 0;
      return;
    }

    const diffMeta = SHADOW_DIFFICULTY_META[shadow.difficulty];

    // 1. Handle Shadow's own 0.35s Checkpoint Respawn Countdown (never interrupts player!)
    if (shadow.respawnTimer > 0) {
      shadow.respawnTimer -= dt;
      shadow.stumbleTimer = 0;
      if (shadow.respawnTimer <= 0) {
        shadow.respawnTimer = 0;
        shadow.x = sSim.respawnX;
        shadow.y = sSim.respawnY;
        shadow.vx = 0;
        shadow.vy = 0;
        shadow.isGrounded = false;
        shadow.isSliding = false;
        shadow.isFastFalling = false;
        shadow.height = PLAYER_HITBOX_H_STAND;
        shadow.squashX = 1.25;
        shadow.squashY = 0.78;
        sSim.isGrounded = false;
        sSim.isSliding = false;
        sSim.isFastFalling = false;
        sSim.coyoteTimer = 0;
        sSim.didJumpSinceGround = false;
        sSim.slideHoldTimer = 0;
        sSim.superBoostTimer = 0;
        sSim.pendingJumpTimer = -1;
        sSim.pendingSlideTimer = -1;
        sSim.pendingWaitTimer = -1;
        sSim.sweepWaitHoldTimer = 0;
        sSim.shiftStumbleTimer = 0;
        sSim.stuckTimer = 0;
        sSim.seenObstacleIds.clear();
        sSim.mistakeCooldown = diffMeta.mistakeCooldownSec;

        spawnBurst(
          shadow.x + shadow.width / 2,
          shadow.y + shadow.height / 2,
          16,
          [diffMeta.color, '#c084fc', '#ffffff'],
          200,
          'circle',
          260,
          true,
        );
      }
      return;
    }

    if (shadow.isGhostReplay && sSim.ghostFrames.length > 1 && !isEndless) {
      // Smooth playback of recorded Personal Best Ghost (explicit Rematch Shadow)
      const frames = sSim.ghostFrames;
      let idx = 0;
      while (idx < frames.length - 2 && frames[idx + 1].t < t) {
        idx++;
      }
      const f0 = frames[idx];
      const f1 = frames[Math.min(frames.length - 1, idx + 1)];
      const span = Math.max(0.01, f1.t - f0.t);
      const alpha = clamp((t - f0.t) / span, 0, 1);
      shadow.x = f0.x + (f1.x - f0.x) * alpha;
      shadow.y = f0.y + (f1.y - f0.y) * alpha;
      shadow.action = f0.action;
      shadow.facingRight = f0.facingRight;
      shadow.isSliding = shadow.action === 'slide';
      shadow.height = shadow.isSliding
        ? PLAYER_HITBOX_H_SLIDE
        : PLAYER_HITBOX_H_STAND;
      shadow.squashX = 1;
      shadow.squashY = 1;
    } else {
      // === FAIR, REALISTIC PARKOUR AI WITH HUMAN REACTION DELAYS, MISTAKES & TRUE RUBBER-BANDING ===
      const chunkWidth = Math.max(1, getConfig('chunkWidth'));
      // Positive deltaChunks => Shadow is ahead; Negative => Shadow is trailing
      const deltaChunks = (shadow.x - playerRef.current.x) / chunkWidth;

      let targetRatio = diffMeta.basePace;
      if (deltaChunks > diffMeta.leadThresholdChunks) {
        const excess = deltaChunks - diffMeta.leadThresholdChunks;
        const easeT = clamp(excess / 0.9, 0, 1);
        targetRatio =
          diffMeta.basePace -
          (diffMeta.basePace - diffMeta.minSpeedRatio) * easeT;
      } else if (deltaChunks > 0) {
        const gentleT =
          deltaChunks / Math.max(0.1, diffMeta.leadThresholdChunks);
        targetRatio =
          diffMeta.basePace -
          (diffMeta.basePace - diffMeta.minSpeedRatio) * 0.22 * gentleT;
      } else if (deltaChunks < -diffMeta.trailThresholdChunks) {
        const deficit = -deltaChunks - diffMeta.trailThresholdChunks;
        const catchT = clamp(deficit / 1.1, 0, 1);
        targetRatio =
          diffMeta.basePace +
          (diffMeta.maxSpeedRatio - diffMeta.basePace) * catchT;
      } else if (deltaChunks < 0) {
        const gentleT =
          -deltaChunks / Math.max(0.1, diffMeta.trailThresholdChunks);
        targetRatio =
          diffMeta.basePace +
          (diffMeta.maxSpeedRatio - diffMeta.basePace) * 0.35 * gentleT;
      }

      if (assistOnRef.current) {
        targetRatio *= 0.88;
      }
      // Hard speed cap strictly < 1.0 of player's clean base horizontal speed
      targetRatio = clamp(
        targetRatio,
        diffMeta.minSpeedRatio * 0.92,
        diffMeta.maxSpeedRatio,
      );

      const endlessSpeedMult = isEndless
        ? 1 + Math.min(0.45, endlessTierRef.current * 0.05)
        : 1;
      const shiftSpeedMult =
        bs.current === 'TURBO_SPEED' ? getConfig('turboSpeedMultiplier') : 1;
      const playerCleanBaseSpeed =
        getConfig('playerMaxSpeedX') * endlessSpeedMult * shiftSpeedMult;

      let targetSpeedX = playerCleanBaseSpeed * targetRatio;
      // Preserve jump reach when airborne over a pitfall so CHILL eases on solid ground cleanly
      if (!sSim.isGrounded && targetSpeedX < playerCleanBaseSpeed * 0.78) {
        targetSpeedX = playerCleanBaseSpeed * 0.78;
      }

      if (sSim.mistakeCooldown > 0) {
        sSim.mistakeCooldown = Math.max(0, sSim.mistakeCooldown - dt);
      }
      if (sSim.superBoostTimer > 0) {
        sSim.superBoostTimer = Math.max(0, sSim.superBoostTimer - dt);
      }
      if (sSim.lowGravNoFastFallTimer > 0) {
        sSim.lowGravNoFastFallTimer = Math.max(
          0,
          sSim.lowGravNoFastFallTimer - dt,
        );
      }

      const sampleReaction = (allowMistake: boolean): number => {
        const base =
          diffMeta.reactionMinSec +
          Math.random() *
            Math.max(0.01, diffMeta.reactionMaxSec - diffMeta.reactionMinSec);
        if (
          allowMistake &&
          sSim.mistakeCooldown <= 0 &&
          Math.random() < diffMeta.mistakeChance
        ) {
          // Human-like late reaction / mistimed judgment
          sSim.mistakeCooldown = diffMeta.mistakeCooldownSec * 0.75;
          return base + 0.14 + Math.random() * 0.12;
        }
        return base;
      };

      // A. Brain Shift Reaction Delay & Brief Stumble (especially INVERTED & LOW_GRAVITY)
      if (bs.current !== sSim.lastObservedShift) {
        if (sSim.shiftReactTimer < 0) {
          sSim.shiftReactTimer = sampleReaction(false);
        } else {
          sSim.shiftReactTimer -= dt;
          if (sSim.shiftReactTimer <= 0) {
            sSim.lastObservedShift = bs.current;
            sSim.shiftReactTimer = -1;
            if (bs.current === 'INVERTED') {
              if (Math.random() < diffMeta.shiftStumbleChance) {
                const durBase =
                  shadow.difficulty === 'CHILL'
                    ? 0.32
                    : shadow.difficulty === 'RIVAL'
                    ? 0.22
                    : 0.14;
                sSim.shiftStumbleTimer = durBase + Math.random() * 0.18;
                sSim.shiftStumbleDir = Math.random() < 0.65 ? -1 : 0;
                spawnCallout(
                  shadow.x + shadow.width / 2,
                  shadow.y - 26,
                  '⇄ WHOA!',
                  '#f0abfc',
                  1.05,
                  true,
                );
              }
            } else if (bs.current === 'LOW_GRAVITY') {
              if (Math.random() < diffMeta.shiftStumbleChance * 0.75) {
                sSim.lowGravNoFastFallTimer = 1.6;
                if (shadow.difficulty === 'CHILL') {
                  sSim.shiftStumbleTimer = 0.22;
                  sSim.shiftStumbleDir = 0;
                }
              }
            }
          }
        }
      } else {
        sSim.shiftReactTimer = -1;
      }

      if (sSim.shiftStumbleTimer > 0) {
        sSim.shiftStumbleTimer = Math.max(0, sSim.shiftStumbleTimer - dt);
      }
      shadow.stumbleTimer = sSim.shiftStumbleTimer;

      // B. Track Shadow's own Checkpoint Gates for authentic respawns
      for (let i = 0; i < course.checkpoints.length; i++) {
        const cp = course.checkpoints[i];
        if (cp.isStart || cp.isFinish) continue;
        if (
          cp.index > sSim.lastCheckpointIdx &&
          shadow.x + shadow.width >= cp.x - 16
        ) {
          sSim.lastCheckpointIdx = cp.index;
          sSim.respawnX = cp.x + 12;
          sSim.respawnY = cp.y - PLAYER_HITBOX_H_STAND;
          spawnBurst(
            cp.x,
            cp.y - 80,
            14,
            [diffMeta.color, '#7dd3fc', '#ffffff'],
            220,
            'shard',
            320,
            true,
          );
        }
      }

      // C. Human-Like Lookahead Perception (with 0.25s-0.45s reaction timers)
      const speedEst = Math.max(240, Math.abs(shadow.vx), targetSpeedX * 0.85);
      const maxReactDist = speedEst * diffMeta.reactionMaxSec;
      const avgReactDist =
        speedEst * ((diffMeta.reactionMinSec + diffMeta.reactionMaxSec) * 0.5);

      if (sSim.seenObstacleIds.size > 90) {
        sSim.seenObstacleIds.clear();
      }

      // Check upcoming hazards: Overhead lasers, Floor / Thread lasers, Vertical Sweeps
      let activeSweepBlockingNow = false;
      for (let i = 0; i < course.hazards.length; i++) {
        const hz = course.hazards[i];
        const distAhead = hz.x - (shadow.x + shadow.width);
        if (distAhead < -24 || distAhead > maxReactDist + 75) continue;

        if (hz.kind === 'overhead') {
          if (
            distAhead <= maxReactDist + 42 &&
            distAhead > -10 &&
            !sSim.seenObstacleIds.has(hz.id)
          ) {
            sSim.seenObstacleIds.add(hz.id);
            const delay = sampleReaction(true);
            sSim.pendingSlideTimer = delay;
            sSim.pendingSlideDur =
              Math.max(0.32, (hz.width + 64) / Math.max(220, speedEst));
          }
        } else if (hz.kind === 'floor' || hz.kind === 'thread_lower') {
          if (
            distAhead <= maxReactDist + 34 &&
            distAhead > 0 &&
            !sSim.seenObstacleIds.has(hz.id)
          ) {
            sSim.seenObstacleIds.add(hz.id);
            const delay = sampleReaction(true);
            sSim.pendingJumpTimer = delay;
            if (hz.kind === 'thread_lower') {
              // Mid-air tuck to thread under thread_upper
              sSim.pendingSlideTimer = delay + 0.14;
              sSim.pendingSlideDur = 0.36;
            }
          }
        } else if (hz.kind === 'vertical_sweep' && hz.sweep) {
          const swNow = getLaserSweepState(hz, simTimeRef.current);
          const swSoon = getLaserSweepState(hz, simTimeRef.current + 0.34);
          const dangerous =
            swNow.phase === 'ACTIVE' ||
            swSoon.phase === 'ACTIVE' ||
            (swNow.phase === 'TELEGRAPH' && swNow.progress > 0.42);
          if (distAhead > 4 && distAhead <= 110 && dangerous) {
            activeSweepBlockingNow = true;
          }
          if (dangerous && distAhead > 8 && distAhead <= maxReactDist + 52) {
            const sweepKey = `${hz.id}_c${swNow.cycleIndex}`;
            if (!sSim.seenObstacleIds.has(sweepKey)) {
              sSim.seenObstacleIds.add(sweepKey);
              sSim.pendingWaitTimer = sampleReaction(true);
            }
          }
        }
      }

      // Detect current standing platform & upcoming pitfall gap
      let currentStandPlat: Platform | null = null;
      if (sSim.isGrounded) {
        const feetY = shadow.y + shadow.height;
        const centerX = shadow.x + shadow.width * 0.5;
        for (let i = 0; i < course.platforms.length; i++) {
          const pl = course.platforms[i];
          if (
            centerX >= pl.x - 16 &&
            centerX <= pl.x + pl.width + 16 &&
            Math.abs(pl.y - feetY) <= 10
          ) {
            currentStandPlat = pl;
            break;
          }
        }
      }

      if (currentStandPlat) {
        const edgeX = currentStandPlat.x + currentStandPlat.width;
        const distToEdge = edgeX - (shadow.x + shadow.width);
        if (distToEdge > -18 && distToEdge <= avgReactDist + 18) {
          // Check if a bounce pad sits on this platform ahead of Shadow (don't jump over it!)
          let bouncePadOnEdge = false;
          for (let i = 0; i < course.bouncePads.length; i++) {
            const pad = course.bouncePads[i];
            if (
              pad.x + pad.width >= shadow.x + 4 &&
              pad.x <= edgeX + 12 &&
              Math.abs(pad.y + pad.height - currentStandPlat.y) <= 18
            ) {
              bouncePadOnEdge = true;
              break;
            }
          }

          if (!bouncePadOnEdge) {
            // Check if another platform seamlessly continues past edgeX
            let continuedGround = false;
            for (let i = 0; i < course.platforms.length; i++) {
              const pl = course.platforms[i];
              if (pl.id === currentStandPlat.id) continue;
              if (
                pl.x <= edgeX + 46 &&
                pl.x + pl.width >= edgeX + 18 &&
                pl.y <= currentStandPlat.y + 44 &&
                pl.y >= currentStandPlat.y - 44
              ) {
                continuedGround = true;
                break;
              }
            }

            if (!continuedGround) {
              const gapKey = `gap_${currentStandPlat.id}`;
              if (!sSim.seenObstacleIds.has(gapKey)) {
                sSim.seenObstacleIds.add(gapKey);
                sSim.pendingJumpTimer = sampleReaction(true);
              }
            }
          }
        }
      }

      // Tick pending human reaction timers
      let triggerJumpNow = false;
      if (sSim.pendingJumpTimer >= 0) {
        sSim.pendingJumpTimer -= dt;
        if (sSim.pendingJumpTimer <= 0) {
          sSim.pendingJumpTimer = -1;
          triggerJumpNow = true;
        }
      }

      if (sSim.pendingSlideTimer >= 0) {
        sSim.pendingSlideTimer -= dt;
        if (sSim.pendingSlideTimer <= 0) {
          sSim.pendingSlideTimer = -1;
          sSim.slideHoldTimer = Math.max(
            sSim.slideHoldTimer,
            sSim.pendingSlideDur,
          );
        }
      }

      if (sSim.pendingWaitTimer >= 0) {
        sSim.pendingWaitTimer -= dt;
        if (sSim.pendingWaitTimer <= 0) {
          sSim.pendingWaitTimer = -1;
          sSim.sweepWaitHoldTimer = 0.48;
        }
      }

      if (sSim.sweepWaitHoldTimer > 0) {
        if (activeSweepBlockingNow) {
          // Hold patiently until the beam switches OFF
          sSim.sweepWaitHoldTimer = Math.max(sSim.sweepWaitHoldTimer, 0.14);
        } else {
          sSim.sweepWaitHoldTimer = Math.max(0, sSim.sweepWaitHoldTimer - dt);
        }
      }

      if (sSim.slideHoldTimer > 0) {
        sSim.slideHoldTimer = Math.max(0, sSim.slideHoldTimer - dt);
      }

      // Mid-air steering & Fast-Fall onto Chained Super Spring Pads (Double_Spring_Gap)
      let airSteerOverride: number | null = null;
      sSim.isFastFalling = false;
      if (!sSim.isGrounded) {
        const scx = shadow.x + shadow.width * 0.5;
        for (let i = 0; i < course.bouncePads.length; i++) {
          const pad = course.bouncePads[i];
          if (!pad.isChainedSuperPad) continue;
          const padCx = pad.x + pad.width * 0.5;
          const dxPad = padCx - scx;
          if (dxPad > -45 && dxPad < 140 && shadow.y < pad.y - 30) {
            if (dxPad < 25 && shadow.vx > 260) {
              // Gently air-brake so Shadow doesn't overshoot the mid-chasm island
              airSteerOverride = 0;
            }
            if (
              Math.abs(dxPad) < 62 &&
              shadow.vy > -120 &&
              sSim.lowGravNoFastFallTimer <= 0 &&
              Math.random() < diffMeta.superSpringChance * 0.35 + 0.08
            ) {
              sSim.isFastFalling = true;
            }
          }
        }
      }

      // D. Horizontal Movement using Same Accel/Decel Physics as Player
      const desiredDir =
        sSim.shiftStumbleTimer > 0
          ? sSim.shiftStumbleDir
          : sSim.sweepWaitHoldTimer > 0 && sSim.isGrounded
          ? 0
          : airSteerOverride !== null
          ? airSteerOverride
          : 1;

      const accel = sSim.isGrounded
        ? getConfig('groundAccel')
        : getConfig('airAccel');
      const decel = sSim.isGrounded
        ? getConfig('groundDecel')
        : getConfig('airDecel');
      const skidDecel = getConfig('skidDecel');

      if (desiredDir > 0) {
        if (sSim.isGrounded && shadow.vx < -60) {
          shadow.vx += skidDecel * dt;
        } else {
          shadow.vx += accel * dt;
        }
        shadow.facingRight = true;
      } else if (desiredDir < 0) {
        if (sSim.isGrounded && shadow.vx > 60) {
          shadow.vx -= skidDecel * dt;
        } else {
          shadow.vx -= accel * dt;
        }
        shadow.facingRight = false;
      } else {
        const drop = (sSim.isGrounded ? skidDecel * 0.85 : decel) * dt;
        if (Math.abs(shadow.vx) <= drop) {
          shadow.vx = 0;
        } else {
          shadow.vx -= Math.sign(shadow.vx) * drop;
        }
      }

      const effectiveShadowCap =
        sSim.superBoostTimer > 0
          ? Math.min(playerCleanBaseSpeed * 1.15, targetSpeedX * 1.24)
          : targetSpeedX;
      shadow.vx = clamp(shadow.vx, -effectiveShadowCap * 0.55, effectiveShadowCap);

      // E. Crouch / Slide Hitbox Resize (exact same 50% hitbox shrink as player)
      const wantsSlide = sSim.slideHoldTimer > 0;
      if (wantsSlide && !sSim.isSliding) {
        const diff = PLAYER_HITBOX_H_STAND - PLAYER_HITBOX_H_SLIDE;
        shadow.y += diff;
        shadow.height = PLAYER_HITBOX_H_SLIDE;
        sSim.isSliding = true;
        shadow.squashX = 1.22;
        shadow.squashY = 0.8;
      } else if (!wantsSlide && sSim.isSliding) {
        const diff = PLAYER_HITBOX_H_STAND - PLAYER_HITBOX_H_SLIDE;
        const testY = shadow.y - diff;
        let blockedAbove = false;
        for (let i = 0; i < course.platforms.length; i++) {
          const pl = course.platforms[i];
          if (
            rectsOverlap(
              shadow.x + 2,
              testY,
              shadow.width - 4,
              PLAYER_HITBOX_H_STAND,
              pl.x,
              pl.y,
              pl.width,
              pl.height,
            )
          ) {
            blockedAbove = true;
            break;
          }
        }
        if (!blockedAbove) {
          shadow.y = testY;
          shadow.height = PLAYER_HITBOX_H_STAND;
          sSim.isSliding = false;
          shadow.squashX = 0.88;
          shadow.squashY = 1.12;
        }
      }
      shadow.isSliding = sSim.isSliding;

      // F. Coyote Time & Jump Execution
      const coyoteLimit = getConfig('coyoteTimeGracePeriod');
      if (sSim.isGrounded) {
        sSim.coyoteTimer = 0;
        sSim.didJumpSinceGround = false;
      } else {
        sSim.coyoteTimer += dt;
      }

      const canJump =
        sSim.isGrounded ||
        (!sSim.didJumpSinceGround && sSim.coyoteTimer <= coyoteLimit);
      if (triggerJumpNow && canJump) {
        shadow.vy = -getConfig('playerJumpForce');
        sSim.isGrounded = false;
        sSim.isFastFalling = false;
        sSim.didJumpSinceGround = true;
        shadow.squashX = 0.78;
        shadow.squashY = 1.26;
        spawnBurst(
          shadow.x + shadow.width / 2,
          shadow.y + shadow.height,
          6,
          [diffMeta.color, '#ffffff'],
          130,
          'circle',
          240,
          true,
        );
      }

      // G. Asymmetric Gravity + Apex Hang + LOW_GRAVITY Shift + Fast-Fall (exact same rules as player!)
      if (sSim.isFastFalling && !sSim.isGrounded) {
        shadow.vy = Math.min(
          getConfig('fastFallTerminalVelocity'),
          shadow.vy + getConfig('fastFallGravity') * dt,
        );
      } else {
        const gravScale =
          bs.current === 'LOW_GRAVITY' ? getConfig('lowGravityScale') : 1;
        let currentGrav = getConfig('gravityFalling');
        if (shadow.vy < 0) {
          currentGrav =
            Math.abs(shadow.vy) < getConfig('apexThreshold')
              ? getConfig('gravityApex')
              : getConfig('gravityRising');
        } else if (Math.abs(shadow.vy) < getConfig('apexThreshold')) {
          currentGrav = getConfig('gravityApex');
        }
        shadow.vy = Math.min(
          getConfig('terminalVelocity'),
          shadow.vy + currentGrav * gravScale * dt,
        );
      }
      shadow.isFastFalling = sSim.isFastFalling;

      // H. Separate X-Axis Update & Solid Wall Resolution
      const prevShadowX = shadow.x;
      shadow.x += shadow.vx * dt;
      if (shadow.x < 20) {
        shadow.x = 20;
        shadow.vx = 0;
      }

      let hitWallRight = false;
      for (let i = 0; i < course.platforms.length; i++) {
        const pl = course.platforms[i];
        if (
          rectsOverlap(
            shadow.x,
            shadow.y + 4,
            shadow.width,
            shadow.height - 8,
            pl.x,
            pl.y,
            pl.width,
            pl.height,
          )
        ) {
          if (shadow.vx > 0) {
            shadow.x = pl.x - shadow.width;
            shadow.vx = 0;
            hitWallRight = true;
          } else if (shadow.vx < 0) {
            shadow.x = pl.x + pl.width;
            shadow.vx = 0;
          }
        }
      }

      // Anti-stall step-up hop if blocked by a platform face
      if (
        hitWallRight &&
        sSim.isGrounded &&
        sSim.sweepWaitHoldTimer <= 0 &&
        sSim.shiftStumbleTimer <= 0
      ) {
        sSim.stuckTimer += dt;
        if (sSim.stuckTimer >= diffMeta.reactionMinSec * 0.65) {
          sSim.stuckTimer = 0;
          shadow.vy = -getConfig('playerJumpForce');
          sSim.isGrounded = false;
          sSim.didJumpSinceGround = true;
        }
      } else if (Math.abs(shadow.x - prevShadowX) > 1) {
        sSim.stuckTimer = 0;
      }

      // I. Separate Y-Axis Update & Platform Resolution + Moving Platform Carry
      const wasShadowGrounded = sSim.isGrounded;
      const wasShadowFastFalling = sSim.isFastFalling;
      shadow.y += shadow.vy * dt;
      sSim.isGrounded = false;
      let shadowStandPlat: Platform | null = null;
      const cornerThresh = getConfig('cornerCorrectionThreshold');

      for (let i = 0; i < course.platforms.length; i++) {
        const pl = course.platforms[i];
        if (
          rectsOverlap(
            shadow.x,
            shadow.y,
            shadow.width,
            shadow.height,
            pl.x,
            pl.y,
            pl.width,
            pl.height,
          )
        ) {
          if (shadow.vy >= 0) {
            shadow.y = pl.y - shadow.height;
            if (!wasShadowGrounded && shadow.vy > 180) {
              shadow.squashX = 1.22;
              shadow.squashY = 0.8;
            }
            shadow.vy = 0;
            sSim.isGrounded = true;
            sSim.isFastFalling = false;
            shadowStandPlat = pl;
          } else if (shadow.vy < 0) {
            const overlapLeft = shadow.x + shadow.width - pl.x;
            const overlapRight = pl.x + pl.width - shadow.x;
            if (overlapLeft > 0 && overlapLeft < cornerThresh) {
              shadow.x -= overlapLeft;
            } else if (overlapRight > 0 && overlapRight < cornerThresh) {
              shadow.x += overlapRight;
            } else {
              shadow.y = pl.y + pl.height;
              shadow.vy = 0;
            }
          }
        }
      }

      if (shadowStandPlat?.moving) {
        shadow.x += shadowStandPlat.moving.dx;
        shadow.y += shadowStandPlat.moving.dy;
      }

      shadow.isGrounded = sSim.isGrounded;
      shadow.squashX = approach(shadow.squashX, 1, 14, dt);
      shadow.squashY = approach(shadow.squashY, 1, 14, dt);

      // J. Bounce Pad Collisions (same physics as player)
      for (let i = 0; i < course.bouncePads.length; i++) {
        const pad = course.bouncePads[i];
        if (
          rectsOverlap(
            shadow.x,
            shadow.y,
            shadow.width,
            shadow.height,
            pad.x,
            pad.y,
            pad.width,
            pad.height,
          ) &&
          shadow.vy >= -50
        ) {
          if (pad.isChainedSuperPad && (sSim.isFastFalling || wasShadowFastFalling)) {
            shadow.vy =
              -getConfig('bouncePadForce') *
              getConfig('superBounceForceMultiplier');
            sSim.superBoostTimer = 0.45;
            shadow.vx = Math.max(shadow.vx, targetSpeedX * 1.18);
            spawnBurst(
              pad.x + pad.width / 2,
              pad.y,
              14,
              [diffMeta.color, '#fde047', '#ffffff'],
              260,
              'circle',
              340,
              true,
            );
          } else {
            shadow.vy = -getConfig('bouncePadForce');
          }
          sSim.isGrounded = false;
          sSim.isFastFalling = false;
          sSim.didJumpSinceGround = true;
          shadow.squashX = 0.72;
          shadow.squashY = 1.34;
        }
      }

      // K. Authentic Hazard & Pitfall Collisions -> Holographic Confetti-Pop & 0.35s Checkpoint Respawn!
      let shadowHit = shadow.y > PIT_KILL_Y;
      if (!shadowHit) {
        const hzInset = 2;
        for (let i = 0; i < course.hazards.length; i++) {
          const hz = course.hazards[i];
          if (hz.kind === 'vertical_sweep' && hz.sweep) {
            const sw = getLaserSweepState(hz, simTimeRef.current);
            if (sw.phase !== 'ACTIVE') continue;
          }
          if (
            rectsOverlap(
              shadow.x + hzInset,
              shadow.y + hzInset,
              shadow.width - hzInset * 2,
              shadow.height - hzInset * 2,
              hz.x + hzInset,
              hz.y + hzInset,
              hz.width - hzInset * 2,
              hz.height - hzInset * 2,
            )
          ) {
            shadowHit = true;
            break;
          }
        }
      }

      if (shadowHit) {
        const scx = shadow.x + shadow.width / 2;
        const scy = Math.min(shadow.y + shadow.height / 2, WORLD_GROUND_Y + 80);
        shadow.respawnTimer = getConfig('respawnDelaySec');
        shadow.vx = 0;
        shadow.vy = 0;
        shadow.isFastFalling = false;
        shadow.isSliding = false;
        sSim.isFastFalling = false;
        sSim.isSliding = false;
        spawnBurst(
          scx,
          scy,
          30,
          [diffMeta.color, '#c084fc', '#ff66a3', '#facc15', '#ffffff'],
          320,
          'rect',
          400,
          true,
        );
        spawnCallout(
          scx,
          Math.min(shadow.y - 42, WORLD_GROUND_Y - 102),
          'POP! RESPAWN',
          diffMeta.color,
          1.08,
          true,
        );
        return;
      }

      shadow.action = sSim.isSliding
        ? 'slide'
        : !sSim.isGrounded
        ? 'jump'
        : Math.abs(shadow.vx) > 25
        ? 'run'
        : 'idle';
    }

    if (!isEndless && shadow.x >= course.finishX && !shadow.finished) {
      shadow.x = course.finishX;
      shadow.vx = 0;
      shadow.finished = true;
      sSim.finishTimeSec = runElapsedRef.current;
    }

    if (shadow.animState.currentAction !== shadow.action) {
      shadow.animState = {
        currentAction: shadow.action,
        currentFrame: 0,
        timer: 0,
      };
    }
    const renderer =
      spriteRenderersRef.current?.[playerRef.current.skinId] ??
      spriteRenderersRef.current?.['spark_hopper'];
    if (renderer) {
      shadow.animState = renderer.getNextState(shadow.animState, dt);
    }

    const sNode = acquirePooledItem(shadowTrailPoolRef.current);
    sNode.x = shadow.x + shadow.width / 2 - (shadow.facingRight ? 8 : -8);
    sNode.y = shadow.y + shadow.height * 0.55;
    sNode.life = 0.25;
    sNode.maxLife = 0.25;
    sNode.color = diffMeta.color;
    sNode.size = 7;
  };

  const updateCameras = (dt: number) => {
    const p = playerRef.current;
    const p2 = player2Ref.current;
    const s = shadowRef.current;

    const updateRunnerCam = (
      runner: RunnerRenderState,
      rPhys: typeof playerPhysRef.current,
      cam: {x: number; y: number; zoom: number},
    ) => {
      const lookAhead = runner.facingRight ? 275 : 80;
      const targetX = Math.max(
        -60,
        runner.x - canvasWidth * 0.26 + lookAhead * 0.36,
      );
      const targetY = clamp((runner.y - (WORLD_GROUND_Y - 120)) * 0.42, -160, 75);
      cam.x = approach(cam.x, targetX, 8.5, dt);
      cam.y = approach(cam.y, targetY, 6.5, dt);

      const effectiveZoomFlow =
        rPhys.flowZoomGraceTimer > 0
          ? Math.max(runner.flowCombo, 3)
          : runner.flowCombo;
      const flowZoom =
        effectiveZoomFlow >= 5
          ? 0.88
          : effectiveZoomFlow === 4
          ? 0.91
          : effectiveZoomFlow === 3
          ? 0.94
          : 1.0;
      const boostZoom =
        brainShiftRef.current.current === 'TURBO_SPEED' ||
        rPhys.superBoostTimer > 0
          ? 0.94
          : 1.0;
      const targetZoom = Math.min(flowZoom, boostZoom);
      cam.zoom = approach(cam.zoom, targetZoom, 3.8, dt);
    };

    updateRunnerCam(p, playerPhysRef.current, playerCamRef.current);
    if (activeModeRef.current === 'DUAL') {
      updateRunnerCam(p2, player2PhysRef.current, player2CamRef.current);
    } else {
      const targetSX = Math.max(-60, s.x - canvasWidth * 0.26 + 90);
      const targetSY = clamp((s.y - (WORLD_GROUND_Y - 120)) * 0.35, -140, 60);
      shadowCamRef.current.x = approach(shadowCamRef.current.x, targetSX, 7.5, dt);
      shadowCamRef.current.y = approach(shadowCamRef.current.y, targetSY, 6.0, dt);
    }

    if (shakeTimerRef.current > 0) {
      shakeTimerRef.current = Math.max(0, shakeTimerRef.current - dt);
      if (shakeTimerRef.current === 0) shakeMagRef.current = 0;
    }
  };

  const updateParticlesAndTexts = (dt: number) => {
    const stepParticles = (pool: ObjectPool<Particle>) => {
      const items = pool.items;
      for (let i = 0; i < items.length; i++) {
        const pt = items[i];
        if (!pt.active) continue;
        pt.life -= dt;
        if (pt.life <= 0) {
          pt.active = false;
          continue;
        }
        pt.vy += pt.gravity * dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.rotation += pt.vRot * dt;
      }
    };
    stepParticles(particlesPoolRef.current);
    stepParticles(shadowParticlesPoolRef.current);

    const stepTrails = (pool: ObjectPool<TrailNode>) => {
      const items = pool.items;
      for (let i = 0; i < items.length; i++) {
        const n = items[i];
        if (!n.active) continue;
        n.life -= dt;
        if (n.life <= 0) n.active = false;
      }
    };
    stepTrails(trailPoolRef.current);
    stepTrails(shadowTrailPoolRef.current);

    const stepAfterimages = (pool: ObjectPool<Afterimage>) => {
      const items = pool.items;
      for (let i = 0; i < items.length; i++) {
        const ai = items[i];
        if (!ai.active) continue;
        ai.life -= dt;
        if (ai.life <= 0) ai.active = false;
      }
    };
    stepAfterimages(afterimagesPoolRef.current);
    stepAfterimages(player2AfterimagesPoolRef.current);

    const stepTexts = (pool: ObjectPool<FloatingText>) => {
      const items = pool.items;
      for (let i = 0; i < items.length; i++) {
        const ft = items[i];
        if (!ft.active) continue;
        ft.life -= dt;
        ft.y += ft.vy * dt;
        if (ft.life <= 0) ft.active = false;
      }
    };
    stepTexts(floatingTextsPoolRef.current);
    stepTexts(shadowFloatingTextsPoolRef.current);
  };

  const syncHudThrottle = (dt: number) => {
    const bs = brainShiftRef.current;
    const interval = bs.incoming ? 0.032 : 0.08;
    hudSyncTimerRef.current += dt;
    if (hudSyncTimerRef.current < interval) return;
    hudSyncTimerRef.current = 0;

    const p = playerRef.current;
    const p2 = player2Ref.current;
    const isDual = activeModeRef.current === 'DUAL';
    const course = courseRef.current;
    const chunkWidth = getConfig('chunkWidth');
    const leadX = isDual ? Math.max(p.x, p2.x) : p.x;
    const zIdx =
      course.mode === 'ENDLESS'
        ? Math.floor(
            Math.max(0, (leadX - course.startGateX) / (chunkWidth * 5)),
          ) % 4
        : Math.max(
            0,
            Math.min(
              3,
              Math.floor(
                ((leadX - course.startGateX) / Math.max(1, course.totalLength)) *
                  4,
              ),
            ),
          );
    const warnBeat = bs.incoming
      ? Math.max(
          1,
          Math.min(
            3,
            Math.ceil(
              (Math.max(0, bs.warningRemaining) /
                Math.max(0.1, bs.warningDuration)) *
                3,
            ),
          ),
        )
      : 3;

    setHud({
      brainShift: bs.current,
      incomingShift: bs.incoming,
      warningSec: bs.warningRemaining,
      warningDuration: bs.warningDuration,
      warningBeat: warnBeat,
      flowCombo: isDual ? Math.max(p.flowCombo, p2.flowCombo) : p.flowCombo,
      runCoins:
        playerPhysRef.current.runCoins +
        (isDual ? player2PhysRef.current.runCoins : 0),
      elapsedSec: runElapsedRef.current,
      activePowerUp: p.activePowerUp,
      botActivePowerUp: isDual ? p2.activePowerUp : null,
      warmupActive: warmupRef.current.active,
      zoneIdx: zIdx,
      isAirborne: !p.isGrounded,
      botAirborne: isDual ? !p2.isGrounded : false,
      dualHearts: dualStateRef.current.hearts,
      endlessDistanceM: endlessDistanceMRef.current,
      endlessChunks: endlessChunksClearedRef.current,
      endlessTier: endlessTierRef.current,
    });
  };

  // --- CANVAS RENDER ---
  const draw = (ctx: CanvasRenderingContext2D) => {
    prepareCanvas(ctx, canvasWidth, canvasHeight);
    if (!courseRef.current) return;

    const shakeMag = shakeTimerRef.current > 0 ? shakeMagRef.current : 0;
    const shakeOffset =
      shakeMag > 0
        ? {
            x: (Math.random() - 0.5) * 2 * shakeMag,
            y: (Math.random() - 0.5) * 2 * shakeMag,
          }
        : {x: 0, y: 0};

    const isDual = activeModeRef.current === 'DUAL';
    const dualRender: DualRenderState | undefined = isDual
      ? {
          active: true,
          hearts: dualStateRef.current.hearts,
          maxHearts: dualStateRef.current.maxHearts,
          heartFlashTimer: dualStateRef.current.heartFlashTimer,
          topFinished: dualStateRef.current.topFinished,
          botFinished: dualStateRef.current.botFinished,
          player2: player2Ref.current,
          player2Camera: player2CamRef.current,
          player2Afterimages: player2AfterimagesPoolRef.current.items,
          isTouch: touchRef.current.usingTouch,
          warmupTopReady: dualStateRef.current.warmupTopReady,
          warmupBotReady: dualStateRef.current.warmupBotReady,
        }
      : undefined;

    renderSplitBrainScene(ctx, {
      canvasWidth,
      canvasHeight,
      time: simTimeRef.current,
      splitScreen: profileRef.current.splitScreen,
      gameMode: activeModeRef.current,
      course: courseRef.current,
      player: playerRef.current,
      shadow: shadowRef.current,
      dual: dualRender,
      playerCamera: playerCamRef.current,
      shadowCamera: shadowCamRef.current,
      particles: particlesPoolRef.current.items,
      shadowParticles: shadowParticlesPoolRef.current.items,
      trail: trailPoolRef.current.items,
      shadowTrail: shadowTrailPoolRef.current.items,
      afterimages: afterimagesPoolRef.current.items,
      floatingTexts: floatingTextsPoolRef.current.items,
      shadowFloatingTexts: shadowFloatingTextsPoolRef.current.items,
      warmup: warmupRef.current,
      brainShift: brainShiftRef.current,
      shakeOffset,
      assets,
      spriteRenderers: spriteRenderersRef.current ?? {},
      finishSlowMoTimer: finishSlowMoRef.current,
      endlessChunksCleared: endlessChunksClearedRef.current,
      endlessTier: endlessTierRef.current,
      endlessDistanceM: endlessDistanceMRef.current,
      milestoneBanner: milestoneBannerRef.current,
      accessibility: {
        highContrast: profileRef.current.highContrast,
        colorblindTelegraphs: profileRef.current.colorblindTelegraphs,
        reducedMotion: profileRef.current.screenShake,
        gameSpeedAssist: profileRef.current.gameSpeedAssist,
        generousAssists: profileRef.current.generousAssists,
      },
    });
  };

  // --- REF-CACHED RAF GAME LOOP (Zero reactive dependencies) ---
  const updateRef = useRef(update);
  const drawRef = useRef(draw);
  updateRef.current = update;
  drawRef.current = draw;

  useEffect(() => {
    let raf = 0;
    const loop = (time: number) => {
      if (inputRef.current) {
        const cancelPressed = inputRef.current.actions.cancel;
        if (cancelPressed && !lastCancelRef.current) {
          const currentStatus = gameStateRef.current.status;
          if (isAccessibilityOpenRef.current) {
            setIsAccessibilityOpen(false);
          } else if (isSettingsOpenRef.current) {
            setIsSettingsOpen(false);
          } else if (isHowToPlayOpenRef.current) {
            setIsHowToPlayOpen(false);
          } else if (isSkinShopOpenRef.current) {
            setIsSkinShopOpen(false);
          } else if (currentStatus === 'PLAYING') {
            setIsGameMenuOpen((open) => {
              if (open) resetFixedStepper();
              return !open;
            });
          } else if (currentStatus === 'START') {
            exitChat({}).catch(() => {});
          } else if (
            ['GAME_OVER', 'VICTORY', 'LEVEL_COMPLETE'].includes(currentStatus)
          ) {
            setGameState((prev) => ({...prev, status: 'START'}));
          }
        }
        lastCancelRef.current = cancelPressed;
      }

      stepperRef.current?.(time, (dt) => updateRef.current(dt));
      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) drawRef.current(ctx);

      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [resetFixedStepper]);

  // --- UI ACTION HANDLERS ---
  const handleToggleSplitScreen = () => {
    gameAudio.playCrispClick();
    updateProfile((prev) => ({...prev, splitScreen: !prev.splitScreen}));
  };

  const handleTogglePowerUps = () => {
    gameAudio.playCrispClick();
    updateProfile((prev) => ({
      ...prev,
      powerUpsEnabled: !prev.powerUpsEnabled,
    }));
  };

  const handleSetGameMode = (mode: GameMode) => {
    gameAudio.playCrispClick();
    updateProfile((prev) => ({...prev, gameMode: mode}));
  };

  const handleSetShadowDifficulty = (diff: ShadowDifficulty) => {
    gameAudio.playCrispClick();
    updateProfile((prev) => ({...prev, shadowDifficulty: diff}));
  };

  const openShop = (tab: 'SKINS' | 'UPGRADES' = 'SKINS') => {
    gameAudio.playCrispClick();
    setShopTab(tab);
    setIsSkinShopOpen(true);
  };

  const handleSkinAction = (skinId: SkinId, cost: number) => {
    const unlocked = profile.unlockedSkins.includes(skinId);
    if (unlocked) {
      gameAudio.playConfirmSelect();
      updateProfile((prev) => ({...prev, equippedSkin: skinId}));
    } else if (profile.coins >= cost) {
      gameAudio.playLevelUpStinger();
      updateProfile((prev) => ({
        ...prev,
        coins: prev.coins - cost,
        unlockedSkins: [...prev.unlockedSkins, skinId],
        equippedSkin: skinId,
      }));
    } else {
      gameAudio.playErrorBuzz();
    }
  };

  const handleUpgradePurchase = (upgradeId: UpgradeId) => {
    const def = UPGRADES.find((u) => u.id === upgradeId);
    if (!def) return;
    const currentLv = profile.upgrades[upgradeId];
    if (currentLv >= MAX_UPGRADE_LEVEL) return;
    const cost = def.costs[currentLv];
    if (profile.coins < cost) {
      gameAudio.playErrorBuzz();
      return;
    }

    // Celebratory upgrade synth chord + sparkling shimmer
    gameAudio.playLevelUpStinger();
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      gameAudio.playTone({
        type: 'triangle',
        freq,
        freqTo: freq * 1.02,
        dur: 0.22 + i * 0.04,
        gain: 0.075,
      });
    });

    const nextLv = currentLv + 1;
    updateProfile((prev) => ({
      ...prev,
      coins: prev.coins - cost,
      upgrades: {
        ...prev.upgrades,
        [upgradeId]: nextLv,
      },
    }));

    if (upgradeBurstTimerRef.current) {
      window.clearTimeout(upgradeBurstTimerRef.current);
    }
    setUpgradeBurst({id: upgradeId, key: Date.now()});
    upgradeBurstTimerRef.current = window.setTimeout(() => {
      setUpgradeBurst(null);
    }, 760);
  };

  const handleToggleMasterMute = () => {
    const currentlyMuted = sfxMuted && musicMuted;
    const nextMuted = !currentlyMuted;
    const nextMusicVol =
      !nextMuted && profileRef.current.musicVolume <= 0.001
        ? 0.65
        : profileRef.current.musicVolume;
    const nextSfxVol =
      !nextMuted && profileRef.current.sfxVolume <= 0.001
        ? 0.7
        : profileRef.current.sfxVolume;
    gameAudio.setVolume(nextSfxVol);
    gameAudio.setMuted(nextMuted);
    setSfxMuted(nextMuted);
    setMusicMuted(nextMuted);
    updateProfile((prev) => ({
      ...prev,
      audioMuted: nextMuted,
      musicVolume: nextMusicVol,
      sfxVolume: nextSfxVol,
    }));
    if (!nextMuted) {
      gameAudio.playCrispClick();
    }
  };

  const handleMusicVolumeChange = (vol: number) => {
    const clamped = clamp(vol, 0, 1);
    const nextMusicMuted = clamped <= 0.001;
    setMusicMuted(nextMusicMuted);
    updateProfile((prev) => ({
      ...prev,
      musicVolume: clamped,
      audioMuted: nextMusicMuted && sfxMuted,
    }));
    const now = performance.now();
    if (now - lastSliderPreviewRef.current > 110) {
      lastSliderPreviewRef.current = now;
      gameAudio.playCrispClick();
    }
  };

  const handleSfxVolumeChange = (vol: number) => {
    const clamped = clamp(vol, 0, 1);
    const nextSfxMuted = clamped <= 0.001;
    gameAudio.setVolume(clamped);
    gameAudio.setMuted(nextSfxMuted);
    setSfxMuted(nextSfxMuted);
    updateProfile((prev) => ({
      ...prev,
      sfxVolume: clamped,
      audioMuted: nextSfxMuted && musicMuted,
    }));
    const now = performance.now();
    if (!nextSfxMuted && now - lastSliderPreviewRef.current > 150) {
      lastSliderPreviewRef.current = now;
      gameAudio.playConfirmSelect();
    }
  };

  const handleScreenShakeChange = (level: ScreenShakeLevel) => {
    gameAudio.playCrispClick();
    updateProfile((prev) => ({...prev, screenShake: level}));
  };

  const handleToggleHighContrast = () => {
    gameAudio.playCrispClick();
    updateProfile((prev) => ({...prev, highContrast: !prev.highContrast}));
  };

  const handleToggleColorblindTelegraphs = () => {
    gameAudio.playCrispClick();
    updateProfile((prev) => ({
      ...prev,
      colorblindTelegraphs: !prev.colorblindTelegraphs,
    }));
  };

  const handleGameSpeedAssistChange = (speed: GameSpeedAssist) => {
    gameAudio.playCrispClick();
    updateProfile((prev) => ({...prev, gameSpeedAssist: speed}));
  };

  const handleToggleGenerousAssists = () => {
    gameAudio.playCrispClick();
    updateProfile((prev) => ({
      ...prev,
      generousAssists: !prev.generousAssists,
    }));
  };

  const handleResetAllProgress = () => {
    gameAudio.stopAllSfx();
    const fresh = resetAllSavedProgress(profileRef.current);
    profileRef.current = fresh;
    setProfile(fresh);
    playerRef.current.skinId = fresh.equippedSkin;
    player2Ref.current.skinId = fresh.equippedSkin;
    setVictorySummary(null);
    setEndlessSummary(null);
    setDualGameOverSummary(null);
    gameAudio.playConfirmSelect();
  };

  const handleCycleTouchOverride = () => {
    gameAudio.playCrispClick();
    setTouchOverride((prev) =>
      prev === 'auto' ? 'on' : prev === 'on' ? 'off' : 'auto',
    );
  };

  const handleResumeFromPause = () => {
    gameAudio.playCrispClick();
    resetFixedStepper();
    setIsGameMenuOpen(false);
  };

  const handleQuitToMenu = () => {
    gameAudio.stopAllSfx();
    gameAudio.playCrispClick();
    syncChallengeProgressToProfile();
    setBgmRestartToken((t) => t + 1);
    setIsGameMenuOpen(false);
    setIsHowToPlayOpen(false);
    setIsSkinShopOpen(false);
    setIsSettingsOpen(false);
    setIsAccessibilityOpen(false);
    setGameState((prev) => ({...prev, status: 'START'}));
  };

  const handleNewChallengeGoals = () => {
    gameAudio.playPowerupChime();
    updateProfile((prev) => ({
      ...prev,
      challenges: rotateChallengeBoard(prev.challenges),
    }));
  };

  const isMusicPlaying =
    gameState.status === 'PLAYING' &&
    !isGameMenuOpen &&
    !isHowToPlayOpen &&
    !isSettingsOpen &&
    !isAccessibilityOpen;
  const userMusicBase = profile.musicVolume * 0.45;
  const activeMusicVolume =
    hud.zoneIdx >= 3 || hud.endlessTier >= 2
      ? Math.min(0.55, userMusicBase * 1.18)
      : userMusicBase;
  const zonePlaybackRates = [1.0, 1.03, 1.07, 1.12];
  const baseZoneRate =
    zonePlaybackRates[Math.min(3, Math.max(0, hud.zoneIdx))] ?? 1.0;
  const endlessTempoBoost =
    profile.gameMode === 'ENDLESS' ? Math.min(0.06, hud.endlessTier * 0.02) : 0;
  const speedAssistAudioScale = 0.85 + 0.15 * profile.gameSpeedAssist;
  const activePlaybackRate = Math.min(
    1.2,
    (baseZoneRate +
      endlessTempoBoost +
      (hud.brainShift === 'TURBO_SPEED' ? 0.02 : 0)) *
      speedAssistAudioScale,
  );
  const isMasterMuted = sfxMuted && musicMuted;
  const hc = profile.highContrast;
  const cbSafe = profile.colorblindTelegraphs;
  const speedBadge =
    profile.gameSpeedAssist < 1
      ? GAME_SPEED_OPTIONS.find((o) => o.value === profile.gameSpeedAssist)
          ?.badge ?? `${Math.round(profile.gameSpeedAssist * 100)}% SPD`
      : null;

  const activeShiftMeta = BRAIN_SHIFT_META[hud.brainShift];
  const incomingShiftMeta = hud.incomingShift
    ? BRAIN_SHIFT_META[hud.incomingShift]
    : null;
  const equippedSkinDef =
    SKINS.find((s) => s.id === profile.equippedSkin) ?? SKINS[0];

  const startBtnRef = useAutoFocus<HTMLButtonElement>(
    gameState.status === 'START' &&
      !autoStartPending &&
      assetsReady &&
      !isSkinShopOpen &&
      !isHowToPlayOpen &&
      !isSettingsOpen &&
      !isAccessibilityOpen,
  );
  const resumeBtnRef = useAutoFocus<HTMLButtonElement>(
    isGameMenuOpen &&
      !isHowToPlayOpen &&
      !isSettingsOpen &&
      !isAccessibilityOpen,
  );
  const victoryBtnRef = useAutoFocus<HTMLButtonElement>(
    gameState.status === 'VICTORY' &&
      !isSkinShopOpen &&
      !isSettingsOpen &&
      !isAccessibilityOpen,
  );
  const endlessBtnRef = useAutoFocus<HTMLButtonElement>(
    gameState.status === 'GAME_OVER' &&
      !isSkinShopOpen &&
      !isSettingsOpen &&
      !isAccessibilityOpen,
  );

  return (
    <div
      className="fixed inset-0 w-screen h-screen overflow-hidden touch-none flex flex-col bg-[#141126] text-white select-none"
      style={{fontFamily: THEME.fontFamily}}>
      {!assetsReady && (
        <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-[#141126] text-white gap-3">
          <div className="w-12 h-12 rounded-2xl bg-sky-500/20 border-2 border-sky-400 flex items-center justify-center animate-bounce">
            <Zap size={24} className="text-sky-300" />
          </div>
          <div className="text-lg font-bold tracking-wide text-sky-200">
            Loading Split Brain...
          </div>
        </div>
      )}

      <DynamicSoundtrack
        url={BACKGROUND_MUSIC_URL}
        isPlaying={isMusicPlaying}
        isMuted={musicMuted}
        volume={activeMusicVolume}
        playbackRate={activePlaybackRate}
        restartToken={bgmRestartToken}
        onTrackUnavailable={(unavailable) => {
          bgmFallbackSynthRef.current = unavailable;
        }}
      />

      {/* COMPACT DEDICATED TOP HUD BAR (Zero overflow at 360px; max 1 row landscape / 2 compact rows portrait) */}
      <header
        className={`w-full max-w-full overflow-x-hidden flex flex-wrap items-center justify-between gap-x-1.5 gap-y-1 px-2 sm:px-3 py-1.5 border-b-2 z-20 shrink-0 ${
          hc
            ? 'bg-black border-white text-white'
            : 'bg-[#120e24]/95 border-[#2d2554]'
        }`}>
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          {/* Active or Incoming Brain Shift Pill (with crisp SVG geometric icon when Colorblind-Safe ON) */}
          <div
            className="px-1.5 py-0.5 rounded-lg border-2 text-[10px] sm:text-xs font-extrabold whitespace-nowrap flex items-center gap-1 shadow-sm"
            style={{
              backgroundColor: hc
                ? '#000000'
                : incomingShiftMeta
                ? incomingShiftMeta.bgColor
                : activeShiftMeta.bgColor,
              borderColor: hc
                ? '#ffffff'
                : incomingShiftMeta
                ? incomingShiftMeta.borderColor
                : activeShiftMeta.borderColor,
              color: hc ? '#fde047' : '#ffffff',
            }}>
            {cbSafe ? (
              <BrainShiftGlyph
                mode={hud.incomingShift ?? hud.brainShift}
                size={13}
              />
            ) : (
              <span>
                {incomingShiftMeta
                  ? incomingShiftMeta.symbol
                  : activeShiftMeta.symbol}
              </span>
            )}
            <span>
              {incomingShiftMeta
                ? `NEXT: ${incomingShiftMeta.shortLabel} ${Math.max(0.1, hud.warningSec).toFixed(1)}s`
                : activeShiftMeta.shortLabel}
            </span>
          </div>

          {/* Subtle Speed Assist HUD badge (only shown when < 100%) */}
          {speedBadge && (
            <div
              className={`px-1.5 py-0.5 rounded-lg border text-[10px] sm:text-xs font-black whitespace-nowrap ${
                hc
                  ? 'bg-black border-yellow-300 text-yellow-300'
                  : 'bg-amber-500/20 border-amber-300/80 text-amber-200'
              }`}>
              {speedBadge}
            </div>
          )}

          {/* Run Clock OR Endless Distance */}
          <div
            className={`px-1.5 py-0.5 rounded-lg border text-[10px] sm:text-xs font-bold whitespace-nowrap ${
              hc
                ? 'bg-black border-white text-white'
                : 'bg-slate-900/90 border-slate-700 text-sky-200'
            }`}>
            {activeModeRef.current === 'ENDLESS' && gameState.status === 'PLAYING'
              ? `∞ ${hud.endlessDistanceM}m`
              : formatRunClock(hud.elapsedSec)}
          </div>

          {/* Dual-Control Shared Hearts Pill */}
          {activeModeRef.current === 'DUAL' && gameState.status === 'PLAYING' && (
            <div className="px-1.5 py-0.5 rounded-lg bg-rose-500/20 border border-rose-400/70 text-[10px] sm:text-xs font-black text-rose-200 whitespace-nowrap flex items-center gap-0.5">
              <Heart size={11} className="fill-rose-400 text-rose-300" />
              <span>
                {hud.dualHearts}/{DUAL_START_HEARTS}
              </span>
            </div>
          )}

          {/* Coins */}
          <div className="px-1.5 py-0.5 rounded-lg bg-amber-500/20 border border-amber-400/60 text-[10px] sm:text-xs font-extrabold text-amber-200 whitespace-nowrap">
            🪙 {gameState.status === 'PLAYING' ? hud.runCoins : profile.coins}
          </div>

          {hud.flowCombo >= 2 && gameState.status === 'PLAYING' && (
            <div className="px-1.5 py-0.5 rounded-lg bg-fuchsia-600/35 border border-fuchsia-300 text-[10px] sm:text-xs font-extrabold text-fuchsia-100 whitespace-nowrap">
              x{hud.flowCombo}
            </div>
          )}

          {/* 1-Click Split-Screen / Fullscreen View Toggle (Race & Endless only) */}
          {gameState.status === 'PLAYING' && activeModeRef.current !== 'DUAL' && (
            <button
              type="button"
              onClick={handleToggleSplitScreen}
              className="px-1.5 py-0.5 rounded-lg bg-indigo-900/80 hover:bg-indigo-800 border border-indigo-400/60 text-[10px] sm:text-xs font-bold text-indigo-100 whitespace-nowrap">
              {profile.splitScreen ? 'SPLIT' : 'FULL'}
            </button>
          )}
        </div>

        {/* Dedicated Top-Right Audio Mute & Pause Triggers */}
        <div className="shrink-0 flex items-center gap-1 ml-1">
          <button
            type="button"
            onClick={handleToggleMasterMute}
            aria-label={isMasterMuted ? 'Unmute Audio' : 'Mute Audio'}
            title={isMasterMuted ? 'Unmute Audio' : 'Mute Audio'}
            className={`shrink-0 p-1.5 rounded-lg border-2 text-xs font-extrabold flex items-center justify-center shadow-md ${
              isMasterMuted
                ? 'bg-rose-950/90 border-rose-400/80 text-rose-200'
                : 'bg-[#251f47] hover:bg-[#352c66] border-indigo-400/70 text-sky-200'
            }`}>
            {isMasterMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
          </button>

          {gameState.status === 'PLAYING' ? (
            <button
              type="button"
              onClick={() => {
                gameAudio.playCrispClick();
                setIsGameMenuOpen((open) => {
                  if (open) resetFixedStepper();
                  return !open;
                });
              }}
              aria-label="Pause Game"
              title="Pause (Esc / P)"
              className="shrink-0 px-2.5 py-1 rounded-lg bg-[#251f47] hover:bg-[#352c66] border-2 border-sky-400/80 text-white text-xs font-extrabold flex items-center gap-1 shadow-md">
              <Pause size={14} />
              <span>PAUSE</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                gameAudio.playCrispClick();
                setIsSettingsOpen(true);
              }}
              aria-label="Open Settings"
              className="shrink-0 px-2.5 py-1 rounded-lg bg-[#251f47] hover:bg-[#352c66] border-2 border-sky-400/80 text-white text-xs font-extrabold flex items-center gap-1 shadow-md">
              <Settings size={14} />
              <span className="max-[400px]:hidden">Settings</span>
            </button>
          )}
        </div>
      </header>

      {/* MAIN RESPONSIVE CANVAS AREA */}
      {assetsReady && (
        <div className="flex-1 w-full min-h-0 relative flex items-center justify-center bg-[#0d0a1c]">
          <canvas
            ref={canvasRef}
            width={canvasWidth}
            height={canvasHeight}
            style={{
              aspectRatio: `${canvasWidth} / ${canvasHeight}`,
              width: `min(100%, calc(100vh * ${canvasWidth} / ${canvasHeight}))`,
            }}
            className="h-auto max-w-full max-h-full block shadow-2xl"
          />

          {/* Warmup Quick SKIP Pill */}
          {gameState.status === 'PLAYING' &&
            hud.warmupActive &&
            !isGameMenuOpen && (
              <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 pointer-events-auto">
                <button
                  type="button"
                  onClick={skipWarmupNow}
                  className="px-4 py-1.5 rounded-full bg-rose-500 hover:bg-rose-400 text-white border-2 border-[#16132b] font-extrabold text-xs sm:text-sm shadow-lg active:scale-95 transition-transform">
                  SKIP WARMUP ▶
                </button>
              </div>
            )}

          {/* Unmissable 1.5s Center-Top Brain Shift Warning Badge (clear of HUD corners & runner on all viewports) */}
          {gameState.status === 'PLAYING' &&
            incomingShiftMeta &&
            hud.warningSec > 0 &&
            !hud.warmupActive &&
            !isGameMenuOpen && (() => {
              const fracRemaining = clamp(
                hud.warningSec / Math.max(0.1, hud.warningDuration),
                0,
                1,
              );
              const ticksElapsed = Math.max(1, 4 - hud.warningBeat); // 1, 2, 3
              return (
                <div
                  className="absolute top-2 left-1/2 -translate-x-1/2 z-20 pointer-events-none px-2 w-full max-w-[290px] sm:max-w-[330px]"
                  role="status"
                  aria-live="polite">
                  <div
                    className="w-full rounded-xl border-2 px-3 py-1.5 shadow-2xl backdrop-blur-sm flex flex-col gap-1"
                    style={{
                      backgroundColor: hc
                        ? '#000000'
                        : 'rgba(10, 15, 30, 0.88)',
                      borderColor: hc
                        ? '#ffffff'
                        : incomingShiftMeta.borderColor,
                      boxShadow: hc
                        ? '0 0 0 2px #000000'
                        : `0 0 18px ${incomingShiftMeta.color}66`,
                    }}>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="w-6 h-6 rounded-md flex items-center justify-center text-xs font-black shrink-0"
                          style={{
                            backgroundColor: hc
                              ? '#facc15'
                              : incomingShiftMeta.bgColor,
                            color: hc ? '#000000' : incomingShiftMeta.color,
                            border: `1.5px solid ${
                              hc ? '#ffffff' : incomingShiftMeta.borderColor
                            }`,
                          }}>
                          {cbSafe && hud.incomingShift ? (
                            <BrainShiftGlyph
                              mode={hud.incomingShift}
                              size={15}
                            />
                          ) : (
                            incomingShiftMeta.symbol
                          )}
                        </span>
                        <span
                          className="text-[11px] sm:text-xs font-black uppercase tracking-wider truncate"
                          style={{color: '#ffffff'}}>
                          {incomingShiftMeta.incomingLabel}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {[1, 2, 3].map((dot) => (
                          <span
                            key={dot}
                            className="w-2 h-2 rounded-full transition-transform duration-75"
                            style={{
                              backgroundColor:
                                dot <= ticksElapsed
                                  ? incomingShiftMeta.color
                                  : 'rgba(148, 163, 184, 0.3)',
                              transform:
                                dot === ticksElapsed
                                  ? 'scale(1.25)'
                                  : 'scale(1)',
                            }}
                          />
                        ))}
                        <span
                          className="ml-1 text-[10px] sm:text-xs font-black tabular-nums"
                          style={{color: incomingShiftMeta.color}}>
                          {Math.max(0.1, hud.warningSec).toFixed(1)}s
                        </span>
                      </div>
                    </div>

                    {/* Crisp animated ticking progress bar with 3 beat-tick notch markers */}
                    <div className="relative w-full h-2 rounded-full bg-slate-900/95 border border-white/15 overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.round(fracRemaining * 100)}%`,
                          backgroundColor: incomingShiftMeta.color,
                          boxShadow: `0 0 8px ${incomingShiftMeta.color}`,
                        }}
                      />
                      {/* 3 Beat-Tick Notch Markers (synced to the 3 audio countdown ticks) */}
                      <div className="absolute inset-y-0 left-1/3 w-[2px] bg-[#0a0f1e]/90" />
                      <div className="absolute inset-y-0 left-2/3 w-[2px] bg-[#0a0f1e]/90" />
                    </div>
                  </div>
                </div>
              );
            })()}

          {/* Celebratory Non-Obstructive Challenge Complete Toast Banner */}
          {challengeToast && (
            <div
              key={challengeToast.key}
              className={`absolute left-1/2 -translate-x-1/2 z-30 pointer-events-none px-2 w-full max-w-[310px] sm:max-w-[350px] transition-all ${
                incomingShiftMeta && hud.warningSec > 0 && !hud.warmupActive
                  ? 'top-[68px]'
                  : 'top-2.5'
              }`}>
              <div className="w-full rounded-xl bg-[#0a0f1e]/92 border-2 border-emerald-400 px-3 py-1.5 shadow-2xl flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-6 h-6 rounded-full bg-emerald-400/20 border border-emerald-300 flex items-center justify-center text-emerald-300 text-xs font-black shrink-0">
                    ✓
                  </span>
                  <div className="min-w-0">
                    <div className="text-[10px] sm:text-[11px] font-black uppercase tracking-wider text-emerald-300 leading-tight">
                      CHALLENGE COMPLETE! +{challengeToast.reward} COINS
                    </div>
                    <div className="text-[10px] text-slate-200 font-bold truncate leading-tight">
                      {challengeToast.title}
                    </div>
                  </div>
                </div>
                <span className="shrink-0 px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-300 text-amber-200 font-black text-[10px]">
                  +{challengeToast.reward} 🪙
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* MULTI-TOUCH SPLIT-THUMB CONTROLS (Sibling of canvas; gated by useTouchMode + hybrid menu override) */}
      {showTouchControls &&
        gameState.status === 'PLAYING' &&
        !isGameMenuOpen &&
        !isHowToPlayOpen &&
        !isSkinShopOpen &&
        !isSettingsOpen &&
        !isAccessibilityOpen &&
        (activeModeRef.current === 'DUAL' ? (
          <DualControlTouchOverlay
            touch={touchRef}
            brainShift={hud.brainShift}
            topJetSpringActive={hud.activePowerUp === 'JET_SPRING'}
            botJetSpringActive={hud.botActivePowerUp === 'JET_SPRING'}
            topAirborne={hud.isAirborne}
            botAirborne={hud.botAirborne}
            highContrast={hc}
            colorblindTelegraphs={cbSafe}
          />
        ) : (
          <SplitBrainTouchOverlay
            touch={touchRef}
            brainShift={hud.brainShift}
            jetSpringActive={hud.activePowerUp === 'JET_SPRING'}
            isAirborne={hud.isAirborne}
            highContrast={hc}
            colorblindTelegraphs={cbSafe}
          />
        ))}

      {/* === TITLE SCREEN (START) === */}
      {gameState.status === 'START' && !autoStartPending && assetsReady && (
        <MenuOverlay tone="neutral" zIndex={40}>
          <div
            className={`w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center rounded-2xl p-3.5 sm:p-4 [@media(max-height:450px)]:p-2.5 gap-2 [@media(max-height:450px)]:gap-1.5 shadow-2xl ${
              hc
                ? 'bg-black border-2 border-white text-white'
                : 'bg-[#181336] border-2 border-sky-400/80'
            }`}>
            {/* Title Header + Top-Corner Accessibility / Touch / Mute / Settings Toolbar (>=44px tap targets) */}
            <div className="w-full flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-2 min-w-0">
                <div className="hidden sm:block [@media(max-height:450px)]:hidden shrink-0">
                  <SkinSpritePreview
                    skin={equippedSkinDef}
                    assets={assets}
                    size={42}
                    animate={true}
                  />
                </div>
                <div className="flex flex-col items-start text-left min-w-0">
                  <div className="[@media(max-height:450px)]:hidden inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-fuchsia-500/20 border border-fuchsia-400/60 text-fuchsia-200 text-[9px] font-bold max-w-full">
                    <Sparkles size={9} className="shrink-0" />
                    <span className="truncate">
                      {profile.gameMode === 'ENDLESS'
                        ? 'ENDLESS'
                        : profile.gameMode === 'DUAL'
                        ? 'DUAL (1P)'
                        : '20-CHUNK'}
                    </span>
                  </div>
                  <h1
                    className={`text-lg sm:text-2xl [@media(max-height:450px)]:text-xl font-black tracking-tight leading-tight truncate ${
                      hc
                        ? 'text-white'
                        : 'text-transparent bg-clip-text bg-gradient-to-r from-sky-300 via-amber-300 to-fuchsia-400'
                    }`}>
                    SPLIT BRAIN
                  </h1>
                </div>
              </div>

              {/* Cleanly aligned >=44px Top-Corner Utility Icons: Accessibility · Touch · Mute · Settings Gear */}
              <div className="shrink-0 flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    gameAudio.playCrispClick();
                    setIsAccessibilityOpen(true);
                  }}
                  aria-label="Open Accessibility"
                  title="ACCESSIBILITY"
                  className={`min-w-[44px] min-h-[44px] w-11 h-11 rounded-xl border-2 flex flex-col items-center justify-center shadow-md ${
                    hc
                      ? 'bg-yellow-300 border-white text-black'
                      : 'bg-emerald-500/25 hover:bg-emerald-500/40 border-emerald-300 text-emerald-100'
                  }`}>
                  <AccessibilityIcon size={17} />
                  <span className="text-[7px] font-black leading-none mt-0.5 uppercase tracking-tight">
                    ACCESS
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleCycleTouchOverride}
                  aria-label={`Touch Controls: ${touchOverride}`}
                  title={`Touch Pad: ${touchOverride.toUpperCase()}`}
                  className={`min-w-[44px] min-h-[44px] w-11 h-11 rounded-xl border-2 flex flex-col items-center justify-center shadow-md ${
                    hc
                      ? 'bg-black border-white text-white'
                      : touchOverride === 'on'
                      ? 'bg-emerald-500/25 border-emerald-300 text-emerald-200'
                      : touchOverride === 'off'
                      ? 'bg-slate-900/90 border-slate-600 text-slate-400'
                      : 'bg-[#241d4f] hover:bg-[#312869] border-indigo-400/60 text-sky-200'
                  }`}>
                  <Gamepad size={16} />
                  <span className="text-[8px] font-black leading-none mt-0.5 uppercase">
                    {touchOverride}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleToggleMasterMute}
                  aria-label={isMasterMuted ? 'Unmute Audio' : 'Mute Audio'}
                  title={isMasterMuted ? 'Unmute Audio' : 'Mute Audio'}
                  className={`min-w-[44px] min-h-[44px] w-11 h-11 rounded-xl border-2 flex items-center justify-center shadow-md ${
                    hc
                      ? 'bg-black border-white text-white'
                      : isMasterMuted
                      ? 'bg-rose-950/90 border-rose-400/80 text-rose-200'
                      : 'bg-[#241d4f] hover:bg-[#312869] border-indigo-400/60 text-sky-200'
                  }`}>
                  {isMasterMuted ? <VolumeX size={17} /> : <Volume2 size={17} />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    gameAudio.playCrispClick();
                    setIsSettingsOpen(true);
                  }}
                  aria-label="Open Settings"
                  title="Settings"
                  className={`min-w-[44px] min-h-[44px] w-11 h-11 rounded-xl border-2 flex items-center justify-center shadow-md ${
                    hc
                      ? 'bg-black border-white text-white'
                      : 'bg-[#241d4f] hover:bg-[#312869] border-sky-400/80 text-sky-200'
                  }`}>
                  <Settings size={18} />
                </button>
              </div>
            </div>

            {/* PRIMARY CTA ALWAYS ABOVE SECONDARY CONTROLS & CHALLENGES */}
            <button
              ref={startBtnRef}
              type="button"
              onClick={initGame}
              autoFocus
              data-testid="start-button"
              className={`w-full min-h-[48px] px-5 py-2 rounded-xl hover:brightness-110 font-black text-sm sm:text-base border-2 border-[#16132b] shadow-lg flex items-center justify-center gap-2 ${
                profile.gameMode === 'DUAL'
                  ? 'bg-gradient-to-r from-sky-400 via-fuchsia-400 to-amber-300 text-[#120e24]'
                  : profile.gameMode === 'ENDLESS'
                  ? 'bg-gradient-to-r from-amber-300 via-orange-400 to-rose-400 text-[#120e24]'
                  : 'bg-gradient-to-r from-emerald-400 via-sky-400 to-cyan-300 text-[#120e24]'
              }`}>
              <Play size={18} fill="currentColor" />
              <span>
                {profile.gameMode === 'ENDLESS'
                  ? 'PLAY ENDLESS'
                  : profile.gameMode === 'DUAL'
                  ? 'PLAY DUAL-CONTROL (1P)'
                  : 'PLAY 20-CHUNK RACE'}
              </span>
            </button>

            {/* 3-MODE SWITCH: 20-CHUNK RACE · ENDLESS SURVIVAL · DUAL-CONTROL (1P) */}
            <div className="w-full grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => handleSetGameMode('RACE')}
                className={`min-h-[46px] px-1.5 py-1 rounded-xl border-2 font-black text-[10px] sm:text-[11px] leading-tight text-center ${
                  profile.gameMode === 'RACE'
                    ? 'bg-sky-400/25 border-sky-300 text-white shadow-md'
                    : 'bg-[#211a47] border-indigo-500/40 text-indigo-300 hover:bg-[#2c235c]'
                }`}>
                20-CHUNK RACE
              </button>
              <button
                type="button"
                onClick={() => handleSetGameMode('ENDLESS')}
                className={`min-h-[46px] px-1.5 py-1 rounded-xl border-2 font-black text-[10px] sm:text-[11px] leading-tight text-center ${
                  profile.gameMode === 'ENDLESS'
                    ? 'bg-amber-400/25 border-amber-300 text-amber-100 shadow-md'
                    : 'bg-[#211a47] border-indigo-500/40 text-indigo-300 hover:bg-[#2c235c]'
                }`}>
                ENDLESS SURVIVAL
              </button>
              <button
                type="button"
                onClick={() => handleSetGameMode('DUAL')}
                className={`min-h-[46px] px-1.5 py-1 rounded-xl border-2 font-black text-[10px] sm:text-[11px] leading-tight text-center ${
                  profile.gameMode === 'DUAL'
                    ? 'bg-gradient-to-r from-sky-500/35 to-fuchsia-500/35 border-fuchsia-300 text-white shadow-md'
                    : 'bg-[#211a47] border-indigo-500/40 text-indigo-300 hover:bg-[#2c235c]'
                }`}>
                DUAL-CONTROL (1P)
              </button>
            </div>

            {/* CONTEXTUAL ROW: SHADOW TIER SELECTOR (Race/Endless) OR DUAL-CONTROL BRIEF (Dual 1P) */}
            {profile.gameMode === 'DUAL' ? (
              <div className="w-full rounded-xl bg-gradient-to-r from-sky-950/85 via-[#1f1442] to-fuchsia-950/85 border border-fuchsia-400/60 px-2.5 py-2 flex flex-col gap-0.5 text-center">
                <div className="text-[11px] font-black text-white">
                  {isMobileLayout
                    ? 'L-DECK: TOP RUNNER · R-DECK: BOT RUNNER'
                    : 'TOP: W/A/S/D · BOT: ARROW KEYS (1P SOLO)'}
                </div>
                <div className="text-[10px] font-bold text-amber-200">
                  ♥ 3 Shared Hearts · Both Cross Finish = 1.5x Bonus Coins!
                </div>
              </div>
            ) : (
              <div className="w-full flex flex-col gap-1">
                <div className="[@media(max-height:450px)]:hidden flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-indigo-300 px-0.5">
                  <span>Shadow Rival Tier</span>
                  <span
                    className="truncate ml-2"
                    style={{
                      color:
                        SHADOW_DIFFICULTY_META[profile.shadowDifficulty].color,
                    }}>
                    {SHADOW_DIFFICULTY_META[profile.shadowDifficulty].tagline}
                  </span>
                </div>
                <div className="w-full grid grid-cols-3 gap-1.5">
                  {DIFFICULTY_OPTIONS.map((tier) => {
                    const meta = SHADOW_DIFFICULTY_META[tier];
                    const active = profile.shadowDifficulty === tier;
                    return (
                      <button
                        key={tier}
                        type="button"
                        onClick={() => handleSetShadowDifficulty(tier)}
                        className={`min-h-[42px] px-2 py-1 rounded-xl border-2 font-black text-xs ${
                          active
                            ? 'text-white shadow-md'
                            : 'bg-[#211a47] border-indigo-500/40 text-indigo-300 hover:bg-[#2c235c]'
                        }`}
                        style={
                          active
                            ? {
                                backgroundColor: meta.bgColor,
                                borderColor: meta.borderColor,
                                color: '#ffffff',
                              }
                            : undefined
                        }>
                        {meta.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* COMPACT 2-COLUMN UTILITY GRID */}
            <div className="w-full grid grid-cols-2 gap-1.5">
              {profile.gameMode === 'DUAL' ? (
                <div className="min-h-[42px] sm:min-h-[44px] px-2.5 py-1 rounded-xl bg-fuchsia-950/50 border-2 border-fuchsia-400/50 text-fuchsia-200 font-bold text-xs flex items-center justify-center gap-1">
                  <span>50/50 DUAL SPLIT ✓</span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleToggleSplitScreen}
                  className="min-h-[42px] sm:min-h-[44px] px-2.5 py-1 rounded-xl bg-[#241d4f] hover:bg-[#312869] border-2 border-sky-400/60 text-sky-100 font-bold text-xs flex items-center justify-center gap-1">
                  <span>
                    {profile.splitScreen ? 'SPLIT-SCREEN' : 'FULLSCREEN'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={handleTogglePowerUps}
                className="min-h-[42px] sm:min-h-[44px] px-2.5 py-1 rounded-xl bg-[#241d4f] hover:bg-[#312869] border-2 border-amber-400/60 text-amber-100 font-bold text-xs flex items-center justify-center gap-1">
                <span>{profile.powerUpsEnabled ? 'ORBS: ON' : 'ORBS: OFF'}</span>
              </button>

              <button
                type="button"
                onClick={() => openShop('UPGRADES')}
                className="min-h-[42px] sm:min-h-[44px] px-2.5 py-1 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border-2 border-amber-300 text-amber-100 font-extrabold text-xs flex items-center justify-center gap-1.5">
                <Star size={14} />
                <span>SHOP (🪙 {profile.coins})</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setIsHowToPlayOpen(true);
                }}
                className="min-h-[42px] sm:min-h-[44px] px-2.5 py-1 rounded-xl bg-fuchsia-500/20 hover:bg-fuchsia-500/30 border-2 border-fuchsia-300/70 text-fuchsia-100 font-extrabold text-xs flex items-center justify-center gap-1.5">
                <HelpCircle size={14} />
                <span>HOW TO PLAY</span>
              </button>
            </div>

            {/* COMPACT LIFETIME STATS BADGE */}
            <div className="[@media(max-height:450px)]:hidden w-full rounded-xl bg-[#110d29]/95 border border-sky-400/40 px-2.5 py-1.5 flex flex-col gap-1">
              <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-sky-300">
                <span className="flex items-center gap-1">
                  <Activity size={11} />
                  <span>STATS</span>
                </span>
                <span className="text-indigo-300 font-bold">
                  UPGRADES{' '}
                  {profile.upgrades.magnet_radius +
                    profile.upgrades.shield_charge +
                    profile.upgrades.flow_retention}
                  /{MAX_UPGRADE_LEVEL * 3}
                </span>
              </div>
              {profile.gameMode === 'DUAL' ? (
                <div className="w-full grid grid-cols-3 gap-1.5 text-center">
                  <div className="rounded-lg bg-[#1d1740]/90 border border-fuchsia-400/35 px-1.5 py-1">
                    <div className="text-[9px] font-bold uppercase text-indigo-300 leading-none">
                      DUAL CLEARS
                    </div>
                    <div className="text-xs sm:text-sm font-black text-fuchsia-300 tabular-nums mt-0.5 leading-tight">
                      {profile.dualClears}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#1d1740]/90 border border-sky-400/35 px-1.5 py-1">
                    <div className="text-[9px] font-bold uppercase text-indigo-300 leading-none">
                      BEST DUAL
                    </div>
                    <div className="text-xs sm:text-sm font-black text-sky-200 tabular-nums mt-0.5 leading-tight">
                      {profile.bestDualTimeSec !== null
                        ? formatRunClock(profile.bestDualTimeSec)
                        : '--:--'}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#1d1740]/90 border border-amber-400/35 px-1.5 py-1">
                    <div className="text-[9px] font-bold uppercase text-indigo-300 leading-none">
                      PAYOUT
                    </div>
                    <div className="text-xs sm:text-sm font-black text-amber-300 mt-0.5 leading-tight">
                      1.5x 🪙
                    </div>
                  </div>
                </div>
              ) : (
                <div className="w-full grid grid-cols-3 gap-1.5 text-center">
                  <div className="rounded-lg bg-[#1d1740]/90 border border-emerald-400/35 px-1.5 py-1">
                    <div className="text-[9px] font-bold uppercase text-indigo-300 leading-none">
                      WINS
                    </div>
                    <div className="text-xs sm:text-sm font-black text-emerald-300 tabular-nums mt-0.5 leading-tight">
                      {profile.totalWins}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#1d1740]/90 border border-sky-400/35 px-1.5 py-1">
                    <div className="text-[9px] font-bold uppercase text-indigo-300 leading-none">
                      BEST RACE
                    </div>
                    <div className="text-xs sm:text-sm font-black text-sky-200 tabular-nums mt-0.5 leading-tight">
                      {profile.bestTimeSec !== null
                        ? formatRunClock(profile.bestTimeSec)
                        : '--:--'}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#1d1740]/90 border border-amber-400/35 px-1.5 py-1">
                    <div className="text-[9px] font-bold uppercase text-indigo-300 leading-none">
                      BEST DIST
                    </div>
                    <div className="text-xs sm:text-sm font-black text-amber-300 tabular-nums mt-0.5 leading-tight">
                      {profile.bestEndlessDistanceM}m
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* COMPACT TACTILE DAILY / SESSION CHALLENGES CARD (+75 Coins each) */}
            {(() => {
              const activeGoals = profile.challenges.active;
              const allDone =
                activeGoals.length > 0 &&
                activeGoals.every((g) => g.completed);
              const doneCount = activeGoals.filter((g) => g.completed).length;

              return (
                <div className="[@media(max-height:450px)]:hidden w-full rounded-xl bg-[#110d29]/95 border border-emerald-400/45 p-2.5 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Trophy size={13} className="text-amber-300 shrink-0" />
                      <span className="text-[11px] font-black uppercase tracking-wider text-sky-200">
                        CHALLENGES
                      </span>
                      <span className="text-[10px] font-bold text-indigo-300">
                        ({doneCount}/{activeGoals.length})
                      </span>
                    </div>
                    {allDone ? (
                      <button
                        type="button"
                        onClick={handleNewChallengeGoals}
                        className="px-2.5 py-0.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-[#0c1a14] font-black text-[10px] uppercase tracking-wide border border-[#16132b] active:scale-95 transition-transform">
                        NEW GOALS ↻
                      </button>
                    ) : (
                      <span className="text-[10px] font-extrabold text-amber-300 whitespace-nowrap">
                        +{CHALLENGE_REWARD_COINS} 🪙 each
                      </span>
                    )}
                  </div>

                  <div className="w-full flex flex-col gap-1">
                    {activeGoals.map((entry) => {
                      const def = getChallengeDef(entry.id);
                      const pct = Math.min(
                        100,
                        Math.round(
                          (entry.progress / Math.max(1, def.target)) * 100,
                        ),
                      );
                      return (
                        <div
                          key={entry.id}
                          className={`w-full rounded-lg px-2 py-1.5 border flex items-center justify-between gap-2 ${
                            entry.completed
                              ? 'bg-emerald-500/15 border-emerald-400/60'
                              : 'bg-[#1d1740]/85 border-indigo-500/35'
                          }`}>
                          <div className="flex flex-col min-w-0 flex-1 gap-0.5">
                            <span
                              className={`text-[11px] font-bold leading-tight truncate ${
                                entry.completed
                                  ? 'text-emerald-200'
                                  : 'text-indigo-100'
                              }`}>
                              {def.title}
                            </span>
                            {!entry.completed && def.target > 1 && (
                              <div className="w-full h-1.5 rounded-full bg-slate-900/90 overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-gradient-to-r from-sky-400 to-emerald-400"
                                  style={{width: `${pct}%`}}
                                />
                              </div>
                            )}
                          </div>
                          {entry.completed ? (
                            <span className="shrink-0 px-1.5 py-0.5 rounded-md bg-emerald-400/25 border border-emerald-300 text-emerald-200 font-black text-[10px] whitespace-nowrap">
                              ✓ +{def.reward}
                            </span>
                          ) : (
                            <span className="shrink-0 px-1.5 py-0.5 rounded-md bg-slate-900/90 border border-indigo-400/40 text-sky-200 font-extrabold text-[10px] tabular-nums whitespace-nowrap">
                              {formatChallengeProgress(def, entry.progress)}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

          </div>
        </MenuOverlay>
      )}

      {/* === PAUSE MENU OVERLAY (Esc / P / Pause Button; Does NOT change gameState.status) === */}
      {isGameMenuOpen && (
        <MenuOverlay tone="neutral" zIndex={45}>
          <div
            className={`w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center rounded-2xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-1.5 shadow-2xl ${
              hc
                ? 'bg-black border-2 border-white text-white'
                : 'bg-[#181336] border-2 border-sky-400/80'
            }`}>
            <div className="w-full flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setIsAccessibilityOpen(true);
                }}
                aria-label="Open Accessibility"
                title="ACCESSIBILITY"
                className={`min-w-[44px] min-h-[44px] px-2.5 h-11 rounded-xl border-2 font-black text-[10px] sm:text-xs flex items-center justify-center gap-1 ${
                  hc
                    ? 'bg-yellow-300 border-white text-black'
                    : 'bg-emerald-500/25 hover:bg-emerald-500/40 border-emerald-300 text-emerald-100'
                }`}>
                <AccessibilityIcon size={17} />
                <span>ACCESSIBILITY</span>
              </button>
              <h2
                className={`text-xl sm:text-2xl [@media(max-height:450px)]:text-xl font-black tracking-wide ${
                  hc ? 'text-white' : 'text-sky-300'
                }`}>
                PAUSED
              </h2>
              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setIsSettingsOpen(true);
                }}
                aria-label="Open Settings"
                title="Settings"
                className={`min-w-[44px] min-h-[44px] w-11 h-11 rounded-xl border-2 flex items-center justify-center ${
                  hc
                    ? 'bg-black border-white text-white'
                    : 'bg-[#241d4f] hover:bg-[#312869] border-sky-400/70 text-sky-200'
                }`}>
                <Settings size={18} />
              </button>
            </div>

            {/* ONLY Resume is full-width */}
            <button
              ref={resumeBtnRef}
              type="button"
              onClick={handleResumeFromPause}
              autoFocus
              className="w-full min-h-[48px] px-6 py-2.5 [@media(max-height:450px)]:py-2 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-[#0c1a14] font-black text-base sm:text-lg border-2 border-[#16132b] flex items-center justify-center gap-2">
              <Play size={18} fill="currentColor" />
              <span>RESUME</span>
            </button>

            {/* ALL secondary actions in compact 2-col grid (<= 4 button rows total!) */}
            <div className="w-full grid grid-cols-2 gap-2 [@media(max-height:450px)]:gap-1.5">
              <button
                type="button"
                onClick={() => {
                  syncChallengeProgressToProfile();
                  setIsGameMenuOpen(false);
                  startRun(
                    gameStateRef.current.level,
                    levelStartScoreRef.current,
                    courseSeedRef.current,
                  );
                }}
                className="min-h-[48px] px-3 py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/35 border-2 border-sky-300/70 text-sky-100 font-black text-xs sm:text-sm flex items-center justify-center gap-1.5">
                <RotateCw size={15} />
                <span>RESTART</span>
              </button>

              <button
                type="button"
                onClick={handleQuitToMenu}
                className="min-h-[48px] px-3 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 border-2 border-rose-300/70 text-rose-100 font-black text-xs sm:text-sm flex items-center justify-center gap-1.5">
                <Home size={15} />
                <span>QUIT TO TITLE</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setMusicMuted((m) => {
                    const nextMusic = !m;
                    updateProfile((prev) => ({
                      ...prev,
                      audioMuted: nextMusic && sfxMuted,
                    }));
                    return nextMusic;
                  });
                }}
                className="min-h-[48px] px-3 py-2 rounded-xl bg-[#241d4f] hover:bg-[#312869] border-2 border-indigo-400/60 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5">
                {musicMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                <span>Music: {musicMuted ? 'Off' : 'On'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const nextMuted = gameAudio.toggleMute();
                  setSfxMuted(nextMuted);
                  updateProfile((prev) => ({
                    ...prev,
                    audioMuted: nextMuted && musicMuted,
                  }));
                }}
                className="min-h-[48px] px-3 py-2 rounded-xl bg-[#241d4f] hover:bg-[#312869] border-2 border-indigo-400/60 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5">
                {sfxMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                <span>SFX: {sfxMuted ? 'Off' : 'On'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setAssistOn((a) => !a);
                }}
                className={`min-h-[48px] px-3 py-2 rounded-xl border-2 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 ${
                  assistOn
                    ? 'bg-emerald-500/30 border-emerald-300 text-emerald-100'
                    : 'bg-[#241d4f] hover:bg-[#312869] border-indigo-400/60 text-indigo-100'
                }`}>
                <Shield size={15} />
                <span>Assist: {assistOn ? 'On' : 'Off'}</span>
              </button>

              <button
                type="button"
                onClick={handleCycleTouchOverride}
                className="min-h-[48px] px-3 py-2 rounded-xl bg-[#241d4f] hover:bg-[#312869] border-2 border-indigo-400/60 text-sky-100 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5">
                <Gamepad size={15} />
                <span>
                  Pad:{' '}
                  {touchOverride === 'auto'
                    ? 'Auto'
                    : touchOverride === 'on'
                    ? 'On'
                    : 'Off'}
                </span>
              </button>
            </div>
          </div>
        </MenuOverlay>
      )}

      {/* === 20-CHUNK RACE & DUAL-CONTROL (1P) VICTORY CELEBRATION OVERLAY === */}
      {gameState.status === 'VICTORY' && victorySummary && (
        <MenuOverlay tone="victory" zIndex={40}>
          <CelebrationConfettiCanvas
            active={
              victorySummary.isNewBest ||
              victorySummary.allChallengesSwept ||
              Boolean(victorySummary.isDualMode)
            }
            motionLevel={profile.screenShake}
          />
          <div className="relative z-10 w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-[#151233] border-2 border-amber-300 rounded-2xl p-5 [@media(max-height:450px)]:p-3 gap-2.5 [@media(max-height:450px)]:gap-1.5 shadow-2xl">
            <div className="flex flex-col items-center text-center gap-0.5">
              <div
                className="text-xs font-extrabold uppercase tracking-wider"
                style={{
                  color: victorySummary.isDualMode
                    ? '#f0abfc'
                    : victorySummary.beatShadow
                    ? '#4ade80'
                    : SHADOW_DIFFICULTY_META[victorySummary.shadowDifficulty]
                        .color,
                }}>
                {victorySummary.isDualMode
                  ? `🏆 DUAL-CONTROL (1P) CLEARED! · ${'♥'.repeat(Math.max(1, victorySummary.heartsRemaining ?? 1))}`
                  : victorySummary.beatShadow
                  ? `🏆 DEFEATED SHADOW • ${victorySummary.shadowDifficulty}!`
                  : `🏁 FINISHED VS SHADOW • ${victorySummary.shadowDifficulty}`}
              </div>
              <h2 className="text-3xl sm:text-4xl [@media(max-height:450px)]:text-2xl font-black text-amber-300 leading-tight">
                {formatRunClock(victorySummary.timeSec)}
              </h2>
              <div className="flex flex-wrap items-center justify-center gap-1.5 mt-0.5">
                {victorySummary.isDualMode && (
                  <span className="px-3 py-0.5 rounded-full bg-gradient-to-r from-sky-300 via-fuchsia-300 to-amber-300 text-[#16132b] text-[10px] sm:text-[11px] font-black shadow-[0_0_14px_rgba(232,121,249,0.75)] border border-white/60">
                    ⚡ DUAL-CONTROL 1.5x BONUS!
                  </span>
                )}
                {victorySummary.isNewBest && (
                  <span className="px-3 py-0.5 rounded-full bg-gradient-to-r from-amber-300 via-yellow-300 to-orange-300 text-[#16132b] text-[10px] sm:text-[11px] font-black shadow-[0_0_14px_rgba(250,204,21,0.7)] border border-white/60">
                    ★ NEW PERSONAL BEST!
                  </span>
                )}
                {victorySummary.allChallengesSwept && (
                  <span className="px-3 py-0.5 rounded-full bg-gradient-to-r from-emerald-300 via-teal-300 to-sky-300 text-[#0c1a14] text-[10px] sm:text-[11px] font-black shadow-[0_0_14px_rgba(52,211,153,0.7)] border border-white/60">
                    🏆 ALL 3 CHALLENGES SWEPT!
                  </span>
                )}
              </div>
            </div>

            {/* Compact Coin Tally Breakdown */}
            <div className="[@media(max-height:450px)]:hidden w-full rounded-xl bg-[#211b4a] border border-indigo-400/50 p-2.5 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
              <div className="text-indigo-200">Course &amp; CPs:</div>
              <div className="text-right font-bold text-amber-200">
                +{victorySummary.courseCoins + victorySummary.checkpointBonus}{' '}
                🪙
              </div>
              <div className="text-indigo-200">Finish Bonus:</div>
              <div className="text-right font-bold text-amber-200">
                +{victorySummary.finishBonus} 🪙
              </div>
              {victorySummary.isDualMode ? (
                <>
                  <div className="text-fuchsia-200 font-extrabold">
                    DUAL-CONTROL 1.5x BONUS!
                  </div>
                  <div className="text-right font-black text-fuchsia-300">
                    +{victorySummary.dualBonus ?? 0} 🪙
                  </div>
                </>
              ) : (
                <>
                  <div className="text-indigo-200">
                    Shadow ({victorySummary.shadowDifficulty}):
                  </div>
                  <div className="text-right font-bold text-emerald-300">
                    +{victorySummary.shadowBonus} 🪙
                  </div>
                </>
              )}
              <div className="text-indigo-200">
                Clutches ({victorySummary.clutches}):
              </div>
              <div className="text-right font-bold text-sky-300">
                +{victorySummary.clutchBonus} 🪙
              </div>
              <div className="col-span-2 border-t border-indigo-400/40 pt-1 mt-0.5 flex justify-between font-black text-sm text-amber-300">
                <span>TOTAL EARNED</span>
                <span>+{victorySummary.totalEarned} 🪙</span>
              </div>
            </div>

            {victorySummary.completedChallenges.length > 0 && (
              <div className="w-full rounded-xl bg-emerald-500/15 border border-emerald-400/60 p-2 flex flex-col gap-1">
                <div className="text-[10px] font-black uppercase tracking-wider text-emerald-300">
                  ★ CHALLENGES COMPLETED THIS RUN
                </div>
                {victorySummary.completedChallenges.map((cid) => {
                  const def = getChallengeDef(cid);
                  return (
                    <div
                      key={cid}
                      className="flex items-center justify-between gap-2 text-[11px] font-bold text-emerald-100">
                      <span className="truncate">✓ {def.title}</span>
                      <span className="shrink-0 text-amber-300 font-black">
                        +{def.reward} 🪙
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="w-full grid grid-cols-1 [@media(max-height:450px)]:grid-cols-2 gap-2">
              <button
                ref={victoryBtnRef}
                type="button"
                onClick={resetGame}
                autoFocus
                data-testid="start-button"
                className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 hover:brightness-110 text-[#16132b] font-black text-sm sm:text-base border-2 border-[#16132b] flex items-center justify-center gap-1.5">
                <RotateCw size={17} />
                <span>NEW RANDOM MAP</span>
              </button>

              {victorySummary.isDualMode ? (
                <button
                  type="button"
                  onClick={() => startRun(1, 0, courseSeedRef.current, false)}
                  className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-fuchsia-500 hover:bg-fuchsia-400 text-white font-black text-sm sm:text-base border-2 border-[#16132b] flex items-center justify-center gap-1.5">
                  <Zap size={17} />
                  <span>REPLAY SAME COURSE</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={rematchShadow}
                  className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-fuchsia-500 hover:bg-fuchsia-400 text-white font-black text-sm sm:text-base border-2 border-[#16132b] flex items-center justify-center gap-1.5">
                  <Zap size={17} />
                  <span>REMATCH SHADOW</span>
                </button>
              )}
            </div>

            <div className="w-full grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => openShop('UPGRADES')}
                className="min-h-[48px] px-3 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/35 border-2 border-amber-300 text-amber-100 font-bold text-xs sm:text-sm">
                SHOP (🪙 {profile.coins})
              </button>
              <button
                type="button"
                onClick={handleQuitToMenu}
                className="min-h-[48px] px-3 py-2 rounded-xl bg-[#241d4f] hover:bg-[#312869] border-2 border-indigo-400/60 text-indigo-100 font-bold text-xs sm:text-sm">
                TITLE MENU
              </button>
            </div>
          </div>
        </MenuOverlay>
      )}

      {/* === DUAL-CONTROL (1P) OUT OF HEARTS GAME OVER SUMMARY === */}
      {gameState.status === 'GAME_OVER' && dualGameOverSummary && (
        <MenuOverlay tone="danger" zIndex={40}>
          <CelebrationConfettiCanvas
            active={dualGameOverSummary.allChallengesSwept}
            motionLevel={profile.screenShake}
          />
          <div className="relative z-10 w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-[#181130] border-2 border-rose-400 rounded-2xl p-5 [@media(max-height:450px)]:p-3 gap-2.5 [@media(max-height:450px)]:gap-1.5 shadow-2xl">
            <div className="flex flex-col items-center text-center gap-0.5">
              <div className="text-xs font-extrabold uppercase tracking-wider text-rose-300">
                💔 OUT OF HEARTS · DUAL-CONTROL (1P)
              </div>
              <h2 className="text-3xl sm:text-4xl [@media(max-height:450px)]:text-2xl font-black text-amber-300 leading-tight">
                {dualGameOverSummary.progressPct}% COURSE
              </h2>
              <div className="text-[11px] font-bold text-indigo-200">
                TOP: {dualGameOverSummary.topProgressPct}% · BOT:{' '}
                {dualGameOverSummary.botProgressPct}%
              </div>
            </div>

            <div className="w-full rounded-xl bg-[#231947] border border-rose-400/40 p-2.5 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
              <div className="text-indigo-200">Run Time:</div>
              <div className="text-right font-extrabold text-sky-300">
                {formatRunClock(dualGameOverSummary.elapsedSec)}
              </div>
              <div className="text-indigo-200">Course &amp; CPs:</div>
              <div className="text-right font-extrabold text-amber-200">
                +
                {dualGameOverSummary.courseCoins +
                  dualGameOverSummary.checkpointBonus}{' '}
                🪙
              </div>
              <div className="text-indigo-200">Clutch Bonus:</div>
              <div className="text-right font-extrabold text-emerald-300">
                +{dualGameOverSummary.clutchBonus} 🪙
              </div>
              <div className="col-span-2 border-t border-indigo-400/35 pt-1 mt-0.5 flex justify-between font-black text-sm text-amber-300">
                <span>COINS EARNED</span>
                <span>+{dualGameOverSummary.totalEarned} 🪙</span>
              </div>
            </div>

            <button
              ref={endlessBtnRef}
              type="button"
              onClick={() => startRun(1, 0, courseSeedRef.current, false)}
              autoFocus
              data-testid="start-button"
              className="w-full min-h-[48px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-sky-400 via-fuchsia-400 to-amber-300 hover:brightness-110 text-[#16132b] font-black text-base border-2 border-[#16132b] flex items-center justify-center gap-2">
              <RotateCw size={18} />
              <span>RETRY</span>
            </button>

            <div className="w-full grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => openShop('UPGRADES')}
                className="min-h-[48px] px-3 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/35 border-2 border-amber-300 text-amber-100 font-extrabold text-xs sm:text-sm">
                SHOP (🪙 {profile.coins})
              </button>
              <button
                type="button"
                onClick={handleQuitToMenu}
                className="min-h-[48px] px-3 py-2 rounded-xl bg-[#241d4f] hover:bg-[#312869] border-2 border-indigo-400/60 text-indigo-100 font-extrabold text-xs sm:text-sm">
                TITLE
              </button>
            </div>
          </div>
        </MenuOverlay>
      )}

      {/* === ENDLESS SURVIVAL RUN SUMMARY OVERLAY (GAME_OVER) === */}
      {gameState.status === 'GAME_OVER' && endlessSummary && (
        <MenuOverlay tone="danger" zIndex={40}>
          <CelebrationConfettiCanvas
            active={
              endlessSummary.isNewRecord || endlessSummary.allChallengesSwept
            }
            motionLevel={profile.screenShake}
          />
          <div className="relative z-10 w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-[#181130] border-2 border-rose-400 rounded-2xl p-5 [@media(max-height:450px)]:p-3 gap-2.5 [@media(max-height:450px)]:gap-1.5 shadow-2xl">
            <div className="flex flex-col items-center text-center gap-0.5">
              <div className="text-xs font-extrabold uppercase tracking-wider text-rose-300">
                ∞ ENDLESS SURVIVAL · SPEED TIER {endlessSummary.tierReached}
              </div>
              <h2 className="text-3xl sm:text-4xl [@media(max-height:450px)]:text-2xl font-black text-amber-300 leading-tight">
                {endlessSummary.distanceM}m
              </h2>
              <div className="flex flex-wrap items-center justify-center gap-1.5 mt-0.5">
                {endlessSummary.isNewRecord && (
                  <span className="px-3 py-0.5 rounded-full bg-gradient-to-r from-amber-300 via-yellow-300 to-orange-300 text-[#16132b] text-[10px] sm:text-[11px] font-black shadow-[0_0_14px_rgba(250,204,21,0.7)] border border-white/60">
                    ★ NEW PERSONAL BEST!
                  </span>
                )}
                {endlessSummary.allChallengesSwept && (
                  <span className="px-3 py-0.5 rounded-full bg-gradient-to-r from-emerald-300 via-teal-300 to-sky-300 text-[#0c1a14] text-[10px] sm:text-[11px] font-black shadow-[0_0_14px_rgba(52,211,153,0.7)] border border-white/60">
                    🏆 ALL 3 CHALLENGES SWEPT!
                  </span>
                )}
              </div>
            </div>

            {/* Endless Run Stats Breakdown */}
            <div className="w-full rounded-xl bg-[#231947] border border-rose-400/40 p-2.5 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
              <div className="text-indigo-200">Chunks Cleared:</div>
              <div className="text-right font-extrabold text-sky-300">
                {endlessSummary.chunksCleared}
              </div>
              <div className="text-indigo-200">Best Distance:</div>
              <div className="text-right font-extrabold text-emerald-300">
                {endlessSummary.bestDistanceM}m
              </div>
              <div className="text-indigo-200">Shadow Rival:</div>
              <div
                className="text-right font-extrabold"
                style={{
                  color:
                    SHADOW_DIFFICULTY_META[endlessSummary.shadowDifficulty]
                      .color,
                }}>
                SHADOW • {endlessSummary.shadowDifficulty}
              </div>
              <div className="col-span-2 border-t border-indigo-400/35 pt-1 mt-0.5 flex justify-between font-black text-sm text-amber-300">
                <span>COINS EARNED</span>
                <span>+{endlessSummary.totalEarned} 🪙</span>
              </div>
            </div>

            {endlessSummary.completedChallenges.length > 0 && (
              <div className="w-full rounded-xl bg-emerald-500/15 border border-emerald-400/60 p-2 flex flex-col gap-1">
                <div className="text-[10px] font-black uppercase tracking-wider text-emerald-300">
                  ★ CHALLENGES COMPLETED THIS RUN
                </div>
                {endlessSummary.completedChallenges.map((cid) => {
                  const def = getChallengeDef(cid);
                  return (
                    <div
                      key={cid}
                      className="flex items-center justify-between gap-2 text-[11px] font-bold text-emerald-100">
                      <span className="truncate">✓ {def.title}</span>
                      <span className="shrink-0 text-amber-300 font-black">
                        +{def.reward} 🪙
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            <button
              ref={endlessBtnRef}
              type="button"
              onClick={resetGame}
              autoFocus
              data-testid="start-button"
              className="w-full min-h-[48px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 via-orange-400 to-rose-400 hover:brightness-110 text-[#16132b] font-black text-base border-2 border-[#16132b] flex items-center justify-center gap-2 active:scale-95 transition-transform">
              <RotateCw size={18} />
              <span>RUN AGAIN</span>
            </button>

            <div className="w-full grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => openShop('UPGRADES')}
                className="min-h-[48px] px-3 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/35 border-2 border-amber-300 text-amber-100 font-extrabold text-xs sm:text-sm">
                SHOP (🪙 {profile.coins})
              </button>
              <button
                type="button"
                onClick={handleQuitToMenu}
                className="min-h-[48px] px-3 py-2 rounded-xl bg-[#241d4f] hover:bg-[#312869] border-2 border-indigo-400/60 text-indigo-100 font-extrabold text-xs sm:text-sm">
                TITLE
              </button>
            </div>
          </div>
        </MenuOverlay>
      )}

      {/* === 2-TAB SHOP MODAL: SKINS & PERMANENT UPGRADES (zIndex 50) === */}
      {isSkinShopOpen && (
        <MenuOverlay tone="neutral" zIndex={50}>
          <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-[#181336] border-2 border-amber-300 rounded-2xl p-4 [@media(max-height:450px)]:p-3 gap-2.5 shadow-2xl">
            <div className="w-full flex items-center justify-between gap-2">
              <h2 className="text-xl sm:text-2xl font-black text-amber-300">
                SPLIT BRAIN SHOP
              </h2>
              <div className="px-3 py-1 rounded-full bg-amber-400/20 border border-amber-300 text-amber-200 font-extrabold text-xs whitespace-nowrap">
                🪙 {profile.coins} Coins
              </div>
            </div>

            {/* Tactile 2-Tab Switcher: SKINS vs UPGRADES */}
            <div className="w-full grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#100c26] border border-indigo-500/40">
              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setShopTab('SKINS');
                }}
                className={`min-h-[44px] px-3 py-1.5 rounded-lg font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-all active:scale-95 ${
                  shopTab === 'SKINS'
                    ? 'bg-gradient-to-r from-sky-400 to-indigo-400 text-[#120e24] shadow-md'
                    : 'text-indigo-200 hover:bg-[#221b4a]'
                }`}>
                <Star size={14} />
                <span>SKINS ({profile.unlockedSkins.length}/{SKINS.length})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setShopTab('UPGRADES');
                }}
                className={`min-h-[44px] px-3 py-1.5 rounded-lg font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-all active:scale-95 ${
                  shopTab === 'UPGRADES'
                    ? 'bg-gradient-to-r from-amber-400 to-orange-400 text-[#16132b] shadow-md'
                    : 'text-indigo-200 hover:bg-[#221b4a]'
                }`}>
                <Zap size={14} />
                <span>
                  UPGRADES (
                  {profile.upgrades.magnet_radius +
                    profile.upgrades.shield_charge +
                    profile.upgrades.flow_retention}
                  /{MAX_UPGRADE_LEVEL * 3})
                </span>
              </button>
            </div>

            {shopTab === 'SKINS' ? (
              <div className="w-full max-h-[50dvh] [@media(max-height:450px)]:max-h-[42dvh] overflow-y-auto touch-auto pr-0.5 grid grid-cols-2 gap-2">
                {SKINS.map((skin) => {
                  const isUnlocked = profile.unlockedSkins.includes(skin.id);
                  const isEquipped = profile.equippedSkin === skin.id;
                  const canAfford = profile.coins >= skin.cost;
                  return (
                    <button
                      key={skin.id}
                      type="button"
                      onClick={() => handleSkinAction(skin.id, skin.cost)}
                      className={`min-h-[76px] p-2 rounded-xl border-2 text-left flex items-center gap-2 transition-transform active:scale-95 ${
                        isEquipped
                          ? 'bg-emerald-500/25 border-emerald-300'
                          : isUnlocked
                          ? 'bg-[#241d4f] hover:bg-[#312869] border-sky-400/50'
                          : canAfford
                          ? 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-300/70'
                          : 'bg-[#1c1738] border-slate-700 opacity-85'
                      }`}>
                      <SkinSpritePreview
                        skin={skin}
                        assets={assets}
                        size={48}
                        animate={true}
                      />
                      <div className="flex flex-col justify-between min-w-0 flex-1 gap-0.5">
                        <div className="flex items-center justify-between gap-1">
                          <span
                            className="font-extrabold text-[11px] sm:text-xs leading-tight truncate"
                            style={{color: skin.accentColor}}>
                            {skin.name}
                          </span>
                          {isEquipped && (
                            <span className="text-emerald-300 font-black text-xs shrink-0">
                              ✓
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-indigo-200 leading-tight line-clamp-2">
                          {skin.tagline}
                        </span>
                        <span
                          className={`mt-0.5 inline-block text-[10px] font-black uppercase ${
                            isEquipped
                              ? 'text-emerald-300'
                              : isUnlocked
                              ? 'text-sky-300'
                              : canAfford
                              ? 'text-amber-300'
                              : 'text-slate-400'
                          }`}>
                          {isEquipped
                            ? 'EQUIPPED'
                            : isUnlocked
                            ? 'EQUIP'
                            : `🪙 ${skin.cost}`}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="w-full max-h-[50dvh] [@media(max-height:450px)]:max-h-[42dvh] overflow-y-auto touch-auto pr-0.5 flex flex-col gap-2">
                {UPGRADES.map((upg) => {
                  const lv = profile.upgrades[upg.id];
                  const isMaxed = lv >= MAX_UPGRADE_LEVEL;
                  const nextCost = isMaxed ? 0 : upg.costs[lv];
                  const canAfford = !isMaxed && profile.coins >= nextCost;
                  const isBursting = upgradeBurst?.id === upg.id;

                  const UpgradeIcon =
                    upg.id === 'magnet_radius'
                      ? Sparkles
                      : upg.id === 'shield_charge'
                      ? Shield
                      : Zap;

                  return (
                    <div
                      key={upg.id}
                      className="relative overflow-hidden w-full rounded-xl border-2 p-2.5 flex flex-col gap-2 transition-all"
                      style={{
                        backgroundColor: isBursting
                          ? 'rgba(56, 40, 110, 0.95)'
                          : 'rgba(28, 22, 62, 0.94)',
                        borderColor: isMaxed
                          ? '#4ade80'
                          : isBursting
                          ? '#fde047'
                          : upg.borderColor,
                        boxShadow: isBursting
                          ? `0 0 22px ${upg.accentColor}99`
                          : undefined,
                      }}>
                      {isBursting && upgradeBurst && (
                        <UpgradeCardSparkBurst
                          burstKey={upgradeBurst.key}
                          color={upg.accentColor}
                        />
                      )}

                      <div className="relative z-10 flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5 min-w-0 flex-1">
                          <div
                            className="w-10 h-10 rounded-xl border-2 flex items-center justify-center shrink-0 shadow-md"
                            style={{
                              backgroundColor: upg.bgColor,
                              borderColor: upg.borderColor,
                              color: upg.accentColor,
                            }}>
                            <UpgradeIcon size={20} />
                          </div>
                          <div className="flex flex-col min-w-0 flex-1 gap-0.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span
                                className="font-black text-xs sm:text-sm tracking-wide"
                                style={{color: upg.accentColor}}>
                                {upg.name}
                              </span>
                              <span className="px-1.5 py-0.5 rounded-md bg-slate-900/90 border border-white/15 text-[10px] font-black text-indigo-100">
                                LV {lv}/{MAX_UPGRADE_LEVEL}
                              </span>
                            </div>
                            <p className="text-[11px] font-bold text-white leading-snug">
                              {upg.activeDesc[lv]}
                            </p>
                            {!isMaxed && (
                              <p className="text-[10px] font-semibold text-indigo-200/85 leading-snug">
                                {upg.nextDesc[lv]}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="relative z-10 flex items-center justify-between gap-2 pt-0.5">
                        {/* 3 Clean Progress Pips */}
                        <div
                          className="flex items-center gap-1.5"
                          aria-label={`Level ${lv} of ${MAX_UPGRADE_LEVEL}`}>
                          {[1, 2, 3].map((pip) => {
                            const filled = lv >= pip;
                            return (
                              <span
                                key={pip}
                                className="w-3.5 h-3.5 rounded-full border-2 transition-transform"
                                style={{
                                  backgroundColor: filled
                                    ? isMaxed
                                      ? '#4ade80'
                                      : upg.accentColor
                                    : 'rgba(15, 23, 42, 0.85)',
                                  borderColor: filled
                                    ? '#ffffff'
                                    : 'rgba(148, 163, 184, 0.45)',
                                  boxShadow: filled
                                    ? `0 0 8px ${isMaxed ? '#4ade80' : upg.accentColor}`
                                    : undefined,
                                }}
                              />
                            );
                          })}
                        </div>

                        {isMaxed ? (
                          <div className="min-h-[44px] px-4 py-1.5 rounded-xl bg-emerald-400/20 border-2 border-emerald-300 text-emerald-200 font-black text-xs flex items-center justify-center gap-1 shadow-[0_0_12px_rgba(74,222,128,0.35)]">
                            <span>★ MAXED</span>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleUpgradePurchase(upg.id)}
                            className={`min-h-[44px] px-3.5 py-1.5 rounded-xl border-2 font-black text-xs flex items-center justify-center gap-1.5 transition-transform active:scale-95 ${
                              canAfford
                                ? 'bg-gradient-to-r from-amber-400 to-yellow-300 hover:brightness-110 text-[#16132b] border-[#16132b] shadow-md'
                                : 'bg-slate-900/90 border-slate-600 text-slate-300'
                            }`}>
                            <span>UPGRADE • 🪙 {nextCost}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                gameAudio.playCrispClick();
                setIsSkinShopOpen(false);
              }}
              className="w-full min-h-[48px] px-4 py-2 rounded-xl bg-white hover:bg-amber-200 text-[#16132b] font-black text-sm sm:text-base active:scale-95 transition-transform">
              CLOSE SHOP
            </button>
          </div>
        </MenuOverlay>
      )}

      {/* === HOW TO PLAY MODAL (zIndex 55) === */}
      {isHowToPlayOpen && (
        <MenuOverlay tone="neutral" zIndex={55}>
          <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-[#15112e] border-2 border-fuchsia-400 rounded-2xl p-4 [@media(max-height:450px)]:p-3 gap-2.5 shadow-2xl">
            <h2 className="text-xl sm:text-2xl font-black text-fuchsia-300">
              HOW TO PLAY
            </h2>

            <div className="w-full space-y-2 text-xs text-indigo-100">
              <div className="p-2.5 rounded-xl bg-[#221b4a] border border-indigo-400/50 space-y-1">
                <div className="font-extrabold text-sky-300">
                  4 COLOR-CODED CONTROLS + FAST-FALL
                </div>
                <div>
                  <strong className="text-rose-300">
                    Red LEFT{isMobileLayout ? '' : ' (A / ◀)'}
                  </strong>{' '}
                  &amp;{' '}
                  <strong className="text-sky-300">
                    Blue RIGHT{isMobileLayout ? '' : ' (D / ▶)'}
                  </strong>
                  : Sprint &amp; steer (swaps during Inverted Brain Shift!).
                </div>
                <div>
                  <strong className="text-emerald-300">
                    Green JUMP{isMobileLayout ? '' : ' (W / ▲ / Space)'}
                  </strong>
                  : Spring leaps &amp; Jet-Spring mid-air hops.
                </div>
                <div>
                  <strong className="text-amber-300">
                    Yellow SLIDE / DIVE{isMobileLayout ? '' : ' (S / ▼ / Shift)'}
                  </strong>
                  : Crouch-slide under lasers, or press mid-air to{' '}
                  <strong>Fast-Fall Dive</strong> onto Spring Pads for a{' '}
                  <strong className="text-sky-300">SUPER BOOST!</strong>
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-[#221b4a] border border-indigo-400/50 space-y-1">
                <div className="font-extrabold text-amber-300">
                  3 SOLO MODES &amp; PAUSE
                </div>
                <div>
                  Pick <strong>20-Chunk Race</strong>,{' '}
                  <strong>Endless Survival</strong>, or{' '}
                  <strong className="text-fuchsia-300">
                    Dual-Control (1P)
                  </strong>{' '}
                  (control Top with <strong>WASD</strong> / Left Deck &amp;
                  Bottom with <strong>Arrows</strong> / Right Deck, sharing 3
                  Hearts for <strong>1.5x Bonus Coins</strong>!). Press{' '}
                  <strong>Esc</strong> or <strong>P</strong> anytime to Pause.
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                gameAudio.playCrispClick();
                setIsHowToPlayOpen(false);
              }}
              autoFocus
              className="w-full min-h-[48px] px-5 py-2 rounded-xl bg-fuchsia-400 hover:bg-fuchsia-300 text-[#16132b] font-black text-sm sm:text-base">
              BACK
            </button>
          </div>
        </MenuOverlay>
      )}

      {/* === QUICK SETTINGS MODAL (zIndex 60) === */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        musicVolume={profile.musicVolume}
        sfxVolume={profile.sfxVolume}
        musicMuted={musicMuted}
        sfxMuted={sfxMuted}
        screenShake={profile.screenShake}
        highContrast={hc}
        onMusicVolumeChange={handleMusicVolumeChange}
        onSfxVolumeChange={handleSfxVolumeChange}
        onScreenShakeChange={handleScreenShakeChange}
        onOpenAccessibility={() => setIsAccessibilityOpen(true)}
        onResetProgress={handleResetAllProgress}
        zIndex={60}
      />

      {/* === DEDICATED ACCESSIBILITY MODAL (zIndex 62) === */}
      <AccessibilityModal
        isOpen={isAccessibilityOpen}
        onClose={() => setIsAccessibilityOpen(false)}
        highContrast={profile.highContrast}
        colorblindTelegraphs={profile.colorblindTelegraphs}
        screenShake={profile.screenShake}
        gameSpeedAssist={profile.gameSpeedAssist}
        generousAssists={profile.generousAssists}
        musicVolume={profile.musicVolume}
        sfxVolume={profile.sfxVolume}
        musicMuted={musicMuted}
        sfxMuted={sfxMuted}
        onToggleHighContrast={handleToggleHighContrast}
        onToggleColorblindTelegraphs={handleToggleColorblindTelegraphs}
        onScreenShakeChange={handleScreenShakeChange}
        onGameSpeedAssistChange={handleGameSpeedAssistChange}
        onToggleGenerousAssists={handleToggleGenerousAssists}
        onMusicVolumeChange={handleMusicVolumeChange}
        onSfxVolumeChange={handleSfxVolumeChange}
        onToggleMasterMute={handleToggleMasterMute}
        zIndex={62}
      />
    </div>
  );
}
