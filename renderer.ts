import {
  AccessibilityConfig,
  BRAIN_SHIFT_META,
  BrainShiftMode,
  GameMode,
  getConfig,
  PIXELS_PER_METER,
  PLAYER_HITBOX_H_SLIDE,
  PLAYER_HITBOX_H_STAND,
  POWERUP_META,
  PowerUpType,
  ScreenShakeLevel,
  SHADOW_DIFFICULTY_META,
  ShadowDifficulty,
  SkinId,
  SKINS,
  THEME,
  WORLD_GROUND_Y,
} from './constants';
import {CourseData, getLaserSweepState} from './courseGenerator';
import {SpriteAnimationState, SpriteRenderer} from './SpriteRenderer';
import {drawAsset} from './utils/helper';

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  shape: 'circle' | 'rect' | 'shard' | 'star' | 'ring' | 'spark' | 'dust';
  rotation: number;
  vRot: number;
  gravity: number;
}

export interface Afterimage {
  active: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
  facingRight: boolean;
  squashX: number;
  squashY: number;
  action: 'idle' | 'run' | 'jump' | 'slide';
  animState: SpriteAnimationState;
  skinId: SkinId;
  color: string;
  life: number;
  maxLife: number;
}

export interface FloatingText {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface TrailNode {
  active: boolean;
  x: number;
  y: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

/**
 * Bounded zero-allocation Object Pool for 60fps particles, trails, afterimages & callouts.
 * Recycles inactive slots in-place with zero per-frame heap churn or .filter()/.splice() GC spikes.
 */
export interface ObjectPool<T extends {active: boolean}> {
  items: T[];
  cursor: number;
}

export function acquirePooledItem<T extends {active: boolean}>(
  pool: ObjectPool<T>,
): T {
  const {items} = pool;
  const len = items.length;
  for (let i = 0; i < len; i++) {
    const idx = (pool.cursor + i) % len;
    if (!items[idx].active) {
      pool.cursor = (idx + 1) % len;
      items[idx].active = true;
      return items[idx];
    }
  }
  const slot = items[pool.cursor];
  pool.cursor = (pool.cursor + 1) % len;
  slot.active = true;
  return slot;
}

export function clearObjectPool<T extends {active: boolean}>(
  pool: ObjectPool<T>,
): void {
  const {items} = pool;
  for (let i = 0; i < items.length; i++) {
    items[i].active = false;
  }
  pool.cursor = 0;
}

export function createParticlePool(capacity = 240): ObjectPool<Particle> {
  const items: Particle[] = new Array(capacity);
  for (let i = 0; i < capacity; i++) {
    items[i] = {
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 6,
      color: '#ffffff',
      alpha: 1,
      life: 0,
      maxLife: 1,
      shape: 'rect',
      rotation: 0,
      vRot: 0,
      gravity: 0,
    };
  }
  return {items, cursor: 0};
}

export function createTrailPool(capacity = 48): ObjectPool<TrailNode> {
  const items: TrailNode[] = new Array(capacity);
  for (let i = 0; i < capacity; i++) {
    items[i] = {
      active: false,
      x: 0,
      y: 0,
      life: 0,
      maxLife: 0.28,
      color: '#38bdf8',
      size: 7,
    };
  }
  return {items, cursor: 0};
}

export function createAfterimagePool(capacity = 18): ObjectPool<Afterimage> {
  const items: Afterimage[] = new Array(capacity);
  for (let i = 0; i < capacity; i++) {
    items[i] = {
      active: false,
      x: 0,
      y: 0,
      width: 36,
      height: 68,
      facingRight: true,
      squashX: 1,
      squashY: 1,
      action: 'run',
      animState: {currentAction: 'run', currentFrame: 0, timer: 0},
      skinId: 'hyper_runner',
      color: '#38bdf8',
      life: 0,
      maxLife: 0.22,
    };
  }
  return {items, cursor: 0};
}

export function createFloatingTextPool(
  capacity = 24,
): ObjectPool<FloatingText> {
  const items: FloatingText[] = new Array(capacity);
  for (let i = 0; i < capacity; i++) {
    items[i] = {
      active: false,
      x: 0,
      y: 0,
      vy: -44,
      text: '',
      color: '#ffffff',
      life: 0,
      maxLife: 1,
      scale: 1,
    };
  }
  return {items, cursor: 0};
}

export interface RunnerRenderState {
  x: number;
  y: number;
  width: number;
  height: number;
  vx: number;
  vy: number;
  facingRight: boolean;
  isGrounded: boolean;
  isSliding: boolean;
  isFastFalling: boolean;
  squashX: number;
  squashY: number;
  action: 'idle' | 'run' | 'jump' | 'slide';
  animState: SpriteAnimationState;
  skinId: SkinId;
  activePowerUp: PowerUpType | null;
  powerUpTimer: number;
  hasPhaseShield: boolean;
  shieldInvulnTimer: number;
  magnetRadiusPx: number;
  passiveMagnetRadiusPx: number;
  flowCombo: number;
  respawnTimer: number;
  thrustLeft: boolean;
  thrustRight: boolean;
  jumpPulse: number;
}

export interface ShadowRenderState {
  x: number;
  y: number;
  width: number;
  height: number;
  vx: number;
  vy: number;
  facingRight: boolean;
  isGrounded: boolean;
  isSliding: boolean;
  isFastFalling: boolean;
  squashX: number;
  squashY: number;
  action: 'idle' | 'run' | 'jump' | 'slide';
  animState: SpriteAnimationState;
  isGhostReplay: boolean;
  difficulty: ShadowDifficulty;
  finished: boolean;
  respawnTimer: number;
  stumbleTimer: number;
}

export interface WarmupRenderState {
  active: boolean;
  charged: {left: boolean; right: boolean; jump: boolean; slide: boolean};
  launchingBannerTimer: number;
  timeRemaining: number;
  isTouch: boolean;
}

export interface BrainShiftRenderState {
  current: BrainShiftMode;
  prevMode: BrainShiftMode;
  modeBlend: number;
  incoming: BrainShiftMode | null;
  warningRemaining: number;
  warningDuration: number;
  flashAlpha: number;
}

export interface MilestoneBannerState {
  title: string;
  subtitle: string;
  color: string;
  timer: number;
  maxTimer: number;
}

export interface DualRenderState {
  active: boolean;
  hearts: number;
  maxHearts: number;
  heartFlashTimer: number;
  topFinished: boolean;
  botFinished: boolean;
  player2: RunnerRenderState;
  player2Camera: {x: number; y: number; zoom: number};
  player2Afterimages: Afterimage[];
  isTouch: boolean;
  warmupTopReady: boolean;
  warmupBotReady: boolean;
}

export interface RenderContextData {
  canvasWidth: number;
  canvasHeight: number;
  time: number;
  splitScreen: boolean;
  gameMode: GameMode;
  course: CourseData;
  player: RunnerRenderState;
  shadow: ShadowRenderState;
  dual?: DualRenderState;
  playerCamera: {x: number; y: number; zoom: number};
  shadowCamera: {x: number; y: number};
  particles: Particle[];
  shadowParticles: Particle[];
  trail: TrailNode[];
  shadowTrail: TrailNode[];
  afterimages: Afterimage[];
  floatingTexts: FloatingText[];
  shadowFloatingTexts: FloatingText[];
  warmup: WarmupRenderState;
  brainShift: BrainShiftRenderState;
  shakeOffset: {x: number; y: number};
  assets: Record<string, HTMLImageElement | null>;
  spriteRenderers: Record<string, SpriteRenderer>;
  finishSlowMoTimer: number;
  endlessChunksCleared: number;
  endlessTier: number;
  endlessDistanceM: number;
  milestoneBanner: MilestoneBannerState | null;
  accessibility: AccessibilityConfig;
}

const ZONE_BG_IDS = [
  'bg_zone1_coral',
  'bg_zone2_mint',
  'bg_zone3_magenta',
  'bg_zone4_golden',
];

// Reusable tiny offscreen canvas for CORS-safe neon silhouette tinting (zero getImageData!)
let silhouetteCanvas: HTMLCanvasElement | null = null;
let silhouetteCtx: CanvasRenderingContext2D | null = null;

function getSilhouetteSurface(): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} | null {
  if (typeof document === 'undefined') return null;
  if (!silhouetteCanvas) {
    silhouetteCanvas = document.createElement('canvas');
    silhouetteCanvas.width = 128;
    silhouetteCanvas.height = 128;
    silhouetteCtx = silhouetteCanvas.getContext('2d');
  }
  if (!silhouetteCtx) return null;
  return {canvas: silhouetteCanvas, ctx: silhouetteCtx};
}

/**
 * Articulated compact bipedal modern-vector default starter skin ("Hyper Runner")
 * featuring the 4 glowing color-coded attachments (Red Left Thruster, Blue Right Thruster,
 * Green Spring Boots, Yellow Visor Helmet) and bold dark vector outlines.
 * Drawn anchored at (0, 0) = bottom-center (feet), facing right (+X).
 */
export function drawProceduralHyperRunner(
  ctx: CanvasRenderingContext2D,
  action: 'idle' | 'run' | 'jump' | 'slide',
  time: number,
  scale = 1,
  tintColor?: string,
) {
  ctx.save();
  if (scale !== 1) ctx.scale(scale, scale);

  const outline = tintColor ?? THEME.outlineDark;
  const suitMain = tintColor ?? '#282356';
  const suitAccent = tintColor ?? '#38bdf8';
  const visorGold = tintColor ?? '#facc15';
  const bootGreen = tintColor ?? '#22c55e';
  const thrustRed = tintColor ?? '#ef4444';
  const thrustBlue = tintColor ?? '#3b82f6';

  const runCycle = action === 'run' ? time * 16 : time * 3.5;
  const stride =
    action === 'run'
      ? Math.sin(runCycle) * 12
      : action === 'jump'
      ? 9
      : 0;
  const armSwing =
    action === 'run'
      ? -Math.sin(runCycle) * 11
      : action === 'jump'
      ? -10
      : Math.sin(runCycle) * 2;
  const bob =
    action === 'run'
      ? Math.abs(Math.sin(runCycle)) * 4
      : action === 'idle'
      ? Math.sin(time * 4.5) * 1.8
      : 0;

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (action === 'slide') {
    // Low kinetic crouch-slide pose (compact 34px profile)
    ctx.translate(0, -16);
    ctx.rotate(-0.34);

    // Rear Red/Blue Thruster Pack
    ctx.fillStyle = thrustRed;
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2.8;
    roundedRectPath(ctx, -20, -11, 10, 14, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = thrustBlue;
    roundedRectPath(ctx, -16, -9, 9, 13, 4);
    ctx.fill();
    ctx.stroke();

    // Articulated extended legs + Green Spring Boots forward
    ctx.fillStyle = suitMain;
    roundedRectPath(ctx, -4, 0, 22, 9, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = bootGreen;
    roundedRectPath(ctx, 13, -1, 13, 11, 4);
    ctx.fill();
    ctx.stroke();

    // Compact Torso
    ctx.fillStyle = suitMain;
    roundedRectPath(ctx, -11, -13, 21, 18, 6);
    ctx.fill();
    ctx.stroke();

    // Chest Neon Stripe
    ctx.fillStyle = suitAccent;
    roundedRectPath(ctx, -5, -8, 11, 4, 2);
    ctx.fill();

    // Yellow Visor Helmet
    ctx.fillStyle = '#1e1b3a';
    ctx.beginPath();
    ctx.arc(3, -18, 12.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = visorGold;
    roundedRectPath(ctx, 2, -24, 13, 10, 4);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
    return;
  }

  // Upright articulated bipedal athletic stance (68px tall)
  ctx.translate(0, -bob);

  // Back Leg + Green Spring Boot
  ctx.save();
  ctx.translate(-3, -24);
  ctx.rotate((-stride * 0.045));
  ctx.fillStyle = '#1d1842';
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.8;
  roundedRectPath(ctx, -4.5, 0, 9, 16, 4);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = bootGreen;
  roundedRectPath(ctx, -5, 13, 13, 9, 3.5);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Back Arm
  ctx.save();
  ctx.translate(0, -41);
  ctx.rotate(armSwing * 0.055);
  ctx.fillStyle = '#1d1842';
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.6;
  roundedRectPath(ctx, -3.5, 0, 7.5, 15, 3.5);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Dual Color-Coded Jetpack Thrusters (Red Left / Blue Right)
  ctx.fillStyle = thrustRed;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.8;
  roundedRectPath(ctx, -18, -45, 9, 17, 4);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = thrustBlue;
  roundedRectPath(ctx, -13, -43, 9, 16, 4);
  ctx.fill();
  ctx.stroke();

  // Articulated Athletic Torso
  ctx.fillStyle = suitMain;
  roundedRectPath(ctx, -10, -45, 20, 23, 6);
  ctx.fill();
  ctx.stroke();

  // Glowing Cyan Kinetic Core Bar
  ctx.fillStyle = suitAccent;
  roundedRectPath(ctx, -3, -40, 10, 5, 2.5);
  ctx.fill();

  // Front Leg + Green Spring Boot
  ctx.save();
  ctx.translate(3, -24);
  ctx.rotate(stride * 0.055);
  ctx.fillStyle = suitMain;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.8;
  roundedRectPath(ctx, -4.5, 0, 9, 16, 4);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = bootGreen;
  roundedRectPath(ctx, -4, 13, 14, 9.5, 3.5);
  ctx.fill();
  ctx.stroke();
  if (!tintColor) {
    ctx.fillStyle = '#bbf7d0';
    ctx.fillRect(-1, 15.5, 8, 2.5);
  }
  ctx.restore();

  // Front Arm
  ctx.save();
  ctx.translate(2, -41);
  ctx.rotate(-armSwing * 0.06);
  ctx.fillStyle = suitMain;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.6;
  roundedRectPath(ctx, -3.5, 0, 8, 15, 3.5);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Head + Yellow Visor Helmet
  ctx.fillStyle = '#1e1b3a';
  ctx.strokeStyle = outline;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(1, -55, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Helmet Crest Fin
  ctx.fillStyle = suitAccent;
  ctx.beginPath();
  ctx.moveTo(-7, -65);
  ctx.lineTo(3, -72);
  ctx.lineTo(8, -65);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Glossy Yellow Visor
  ctx.fillStyle = visorGold;
  roundedRectPath(ctx, 1, -61, 14, 10.5, 4.5);
  ctx.fill();
  ctx.stroke();
  if (!tintColor) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    roundedRectPath(ctx, 4, -59, 6, 3, 1.5);
    ctx.fill();
  }

  ctx.restore();
}

function drawWarningTriangle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  highContrast: boolean,
) {
  const halfW = size * 0.56;
  const topY = cy - size * 0.52;
  const botY = cy + size * 0.44;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, topY);
  ctx.lineTo(cx + halfW, botY);
  ctx.lineTo(cx - halfW, botY);
  ctx.closePath();

  if (highContrast) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4.6;
    ctx.stroke();
  }
  ctx.fillStyle = '#facc15';
  ctx.fill();
  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = 2.4;
  ctx.stroke();

  // Exclamation mark inside warning triangle
  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = Math.max(2, size * 0.14);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, topY + size * 0.34);
  ctx.lineTo(cx, botY - size * 0.3);
  ctx.stroke();

  ctx.fillStyle = '#09090b';
  ctx.beginPath();
  ctx.arc(cx, botY - size * 0.14, Math.max(1.2, size * 0.085), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawHazardHatchPattern(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  highContrast: boolean,
) {
  ctx.save();
  roundedRectPath(ctx, x, y, w, h, 5);
  ctx.clip();
  ctx.strokeStyle = highContrast
    ? 'rgba(0, 0, 0, 0.72)'
    : 'rgba(15, 10, 28, 0.55)';
  ctx.lineWidth = 3.5;
  const step = 12;
  const span = w + h + 24;
  for (let d = -h; d < span; d += step) {
    ctx.beginPath();
    ctx.moveTo(x + d, y);
    ctx.lineTo(x + d - h, y + h);
    ctx.stroke();
  }
  ctx.restore();
}

function drawShiftGeometricBadge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  mode: BrainShiftMode,
  isIncoming: boolean,
  highContrast: boolean,
) {
  const meta = BRAIN_SHIFT_META[mode];
  const label = `${meta.symbol} ${meta.shortLabel}`;
  ctx.save();
  ctx.font = '900 11px "Fredoka", sans-serif';
  const tw = ctx.measureText(label).width;
  const pillW = Math.max(76, tw + 20);
  const pillH = 22;
  const px = cx - pillW / 2;
  const py = cy - pillH / 2;

  ctx.fillStyle = highContrast
    ? '#000000'
    : isIncoming
    ? 'rgba(10, 15, 30, 0.92)'
    : 'rgba(15, 12, 36, 0.86)';
  roundedRectPath(ctx, px, py, pillW, pillH, 11);
  ctx.fill();

  ctx.strokeStyle = highContrast ? '#ffffff' : meta.borderColor;
  ctx.lineWidth = highContrast ? 2.5 : 2;
  roundedRectPath(ctx, px, py, pillW, pillH, 11);
  ctx.stroke();

  ctx.fillStyle = highContrast ? '#fde047' : meta.color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, cx, cy + 0.5);
  ctx.restore();
}

function drawZoneBackground(
  ctx: CanvasRenderingContext2D,
  assets: Record<string, HTMLImageElement | null>,
  vpW: number,
  vpH: number,
  camX: number,
  zoneFloat: number,
  loopZones: boolean,
  isShadowViewport: boolean,
  highContrast: boolean,
) {
  if (highContrast) {
    ctx.fillStyle = '#05050a';
    ctx.fillRect(0, 0, vpW, vpH);
  }
  const safeZone = Math.max(0, zoneFloat);
  const baseIdx = loopZones
    ? Math.floor(safeZone) % 4
    : Math.max(0, Math.min(3, Math.floor(safeZone)));
  const nextIdx = loopZones ? (baseIdx + 1) % 4 : Math.min(3, baseIdx + 1);
  const blend = Math.max(0, Math.min(1, safeZone - Math.floor(safeZone)));
  const bgOpacityMult = highContrast ? 0.36 : 1;

  const drawLayer = (zoneIdx: number, alpha: number) => {
    if (alpha <= 0.01) return;
    const bgId = ZONE_BG_IDS[zoneIdx];
    const img = assets[bgId];
    const fallback = THEME.platformZones[zoneIdx]?.bgFallback ?? '#1e1b4b';

    ctx.save();
    ctx.globalAlpha = alpha * bgOpacityMult;
    if (img && img.complete && img.naturalWidth > 0) {
      // Zone 1 has soft blurred vertical edge margins (~13.5% each side)
      // Zone 4 has a mirrored bottom reflection below y=64% -> crop to clean upper stadium!
      const cropX = zoneIdx === 0 ? Math.floor(img.naturalWidth * 0.135) : 0;
      const srcW =
        zoneIdx === 0
          ? Math.floor(img.naturalWidth * 0.73)
          : img.naturalWidth;
      const srcH =
        zoneIdx === 3
          ? Math.floor(img.naturalHeight * 0.64)
          : img.naturalHeight;

      const effectiveRatio = srcW / Math.max(1, srcH);
      const drawH = Math.ceil(vpH + 4);
      const drawW = Math.max(
        Math.ceil(vpW * 0.65),
        Math.ceil(drawH * effectiveRatio),
      );
      const worldScroll = camX * 0.22;
      const firstTileIdx = Math.floor(worldScroll / drawW);
      const offsetX = -(worldScroll - firstTileIdx * drawW);

      for (let t = -1; offsetX + t * drawW < vpW + drawW; t++) {
        const tileIndex = firstTileIdx + t;
        const drawX = Math.floor(offsetX + t * drawW);
        const tileW = drawW + 2;
        const flipTile = Math.abs(tileIndex) % 2 === 1;

        ctx.save();
        if (flipTile) {
          ctx.translate(drawX + tileW, -2);
          ctx.scale(-1, 1);
          ctx.drawImage(img, cropX, 0, srcW, srcH, 0, 0, tileW, drawH);
        } else {
          ctx.drawImage(img, cropX, 0, srcW, srcH, drawX, -2, tileW, drawH);
        }
        ctx.restore();
      }
    } else {
      ctx.fillStyle = fallback;
      ctx.fillRect(0, 0, vpW, vpH);
    }
    ctx.restore();
  };

  drawLayer(baseIdx, 1);
  if (nextIdx !== baseIdx && blend > 0.02) {
    drawLayer(nextIdx, blend);
  }

  // Subtle atmospheric veil (or deep High Contrast scrim) so foreground elements pop immediately
  ctx.fillStyle = highContrast
    ? isShadowViewport
      ? 'rgba(4, 3, 12, 0.8)'
      : 'rgba(4, 3, 12, 0.7)'
    : isShadowViewport
    ? 'rgba(15, 10, 38, 0.42)'
    : 'rgba(14, 12, 30, 0.16)';
  ctx.fillRect(0, 0, vpW, vpH);
}

function drawAfterimages(
  ctx: CanvasRenderingContext2D,
  afterimages: Afterimage[],
  assets: Record<string, HTMLImageElement | null>,
  spriteRenderers: Record<string, SpriteRenderer>,
  time: number,
) {
  if (!afterimages.length) return;
  const surf = getSilhouetteSurface();

  for (let i = 0; i < afterimages.length; i++) {
    const ai = afterimages[i];
    if (!ai.active) continue;
    const ratio = Math.max(0, ai.life / Math.max(0.01, ai.maxLife));
    if (ratio <= 0.02) continue;

    const feetX = ai.x + ai.width / 2;
    const feetY = ai.y + ai.height;
    const skin = SKINS.find((s) => s.id === ai.skinId) ?? SKINS[0];

    ctx.save();
    ctx.globalAlpha = ratio * 0.56;
    ctx.shadowColor = ai.color;
    ctx.shadowBlur = 14;

    if (skin.isProcedural) {
      ctx.translate(feetX, feetY);
      ctx.scale(
        (ai.facingRight ? 1 : -1) * ai.squashX,
        ai.squashY,
      );
      drawProceduralHyperRunner(ctx, ai.action, time, 1, ai.color);
    } else if (surf) {
      const sctx = surf.ctx;
      sctx.setTransform(1, 0, 0, 1, 0, 0);
      sctx.clearRect(0, 0, 128, 128);
      sctx.globalCompositeOperation = 'source-over';

      if (skin.isStaticSprite) {
        const w = getConfig('assetRunnerToastieWidth');
        const h =
          getConfig('assetRunnerToastieHeight') *
          (ai.action === 'slide' ? 0.62 : 1);
        drawAsset(
          sctx,
          assets['runner_toastie'],
          64 - w / 2,
          118 - h,
          w,
          h,
          () => {},
        );
      } else {
        const renderer =
          spriteRenderers[ai.skinId] ?? spriteRenderers['spark_hopper'];
        const drawSize = getConfig('assetRunnerDrawSize');
        const slideOffset = ai.action === 'slide' ? 7 : 3;
        if (renderer) {
          renderer.draw(
            sctx,
            ai.animState,
            Math.round(64 - drawSize / 2),
            Math.round(118 - drawSize + slideOffset),
            drawSize,
            drawSize,
            assets,
          );
        }
      }

      // Tint the exact silhouette cleanly using source-in (100% CORS-safe, zero getImageData!)
      sctx.globalCompositeOperation = 'source-in';
      sctx.fillStyle = ai.color;
      sctx.fillRect(0, 0, 128, 128);
      sctx.globalCompositeOperation = 'source-over';

      ctx.translate(feetX, feetY);
      ctx.scale(
        (ai.facingRight ? 1 : -1) * ai.squashX,
        ai.squashY,
      );
      ctx.drawImage(surf.canvas, -64, -118, 128, 128);
    }

    ctx.restore();
  }
}

function drawCourseWorld(
  ctx: CanvasRenderingContext2D,
  data: RenderContextData,
  camX: number,
  camY: number,
  vpW: number,
  vpH: number,
  zoom: number,
  isShadowViewport: boolean,
  isDualBottom = false,
) {
  const {course, assets, time, brainShift, accessibility} = data;
  const isDual = Boolean(data.dual?.active);
  const hc = accessibility.highContrast;
  const cbSafe = accessibility.colorblindTelegraphs;
  const motionLevel = accessibility.reducedMotion;

  ctx.save();
  const safeZoom = Math.max(0.65, zoom);
  if (Math.abs(safeZoom - 1) > 0.001) {
    ctx.translate(vpW / 2, vpH / 2);
    ctx.scale(safeZoom, safeZoom);
    ctx.translate(-vpW / 2, -vpH / 2);
  }

  ctx.translate(-Math.round(camX), -Math.round(camY));

  // Widen culling bounds when zoomed out (e.g. Flow Combo x5 at 0.88 zoom) so zero pop-in occurs
  const invZoom = 1 / safeZoom;
  const halfW = vpW * 0.5;
  const viewLeft = camX + halfW - halfW * invZoom - 220;
  const viewRight = camX + halfW + halfW * invZoom + 260;

  // 1. Pitfall danger glow along bottom edge (extended for zoomed-out safety)
  const pitGradY0 = WORLD_GROUND_Y + 60;
  const pitGradY1 = WORLD_GROUND_Y + 340;
  if (Number.isFinite(pitGradY0) && Number.isFinite(pitGradY1)) {
    const pitGrad = ctx.createLinearGradient(0, pitGradY0, 0, pitGradY1);
    pitGrad.addColorStop(0, 'rgba(255, 42, 109, 0)');
    pitGrad.addColorStop(0.55, 'rgba(255, 42, 109, 0.28)');
    pitGrad.addColorStop(1, 'rgba(255, 42, 109, 0.72)');
    ctx.fillStyle = pitGrad;
    ctx.fillRect(viewLeft, pitGradY0, viewRight - viewLeft, 340);
  }

  // 2. Solid & Moving Platforms (High-contrast toybox bevels & bold dark/white outline)
  for (let i = 0; i < course.platforms.length; i++) {
    const p = course.platforms[i];
    if (p.x + p.width < viewLeft || p.x > viewRight) continue;
    const zColors = THEME.platformZones[p.zone % 4] ?? THEME.platformZones[0];
    const radius = Math.min(10, p.height / 2);

    ctx.save();
    roundedRectPath(ctx, p.x, p.y, p.width, p.height, radius);
    ctx.fillStyle = hc ? '#0c0c18' : zColors.body;
    ctx.fill();

    ctx.save();
    ctx.clip();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
    for (let sx = p.x - 20; sx < p.x + p.width + 20; sx += 36) {
      ctx.beginPath();
      ctx.moveTo(sx, p.y);
      ctx.lineTo(sx + 14, p.y);
      ctx.lineTo(sx - 8, p.y + Math.min(p.height, 90));
      ctx.lineTo(sx - 22, p.y + Math.min(p.height, 90));
      ctx.closePath();
      ctx.fill();
    }

    const capH = Math.min(14, p.height * 0.55);
    ctx.fillStyle = p.moving ? zColors.accent : zColors.top;
    ctx.fillRect(p.x, p.y, p.width, capH);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.44)';
    ctx.fillRect(p.x + 4, p.y + 2, Math.max(0, p.width - 8), 4);
    ctx.restore();

    if (p.moving) {
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        p.moving.axis === 'x' ? '◀  ▶' : '▲  ▼',
        p.x + p.width / 2,
        p.y + p.height * 0.65,
      );
    }

    if (hc) {
      roundedRectPath(ctx, p.x, p.y, p.width, p.height, radius);
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 6.5;
      ctx.stroke();
      roundedRectPath(ctx, p.x, p.y, p.width, p.height, radius);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.8;
      ctx.stroke();
    } else {
      roundedRectPath(ctx, p.x, p.y, p.width, p.height, radius);
      ctx.strokeStyle = THEME.outlineDark;
      ctx.lineWidth = 3.5;
      ctx.stroke();
    }
    ctx.restore();
  }

  // 3. Spring Bounce Pads (crisp outline contrast + Chained SUPER BOOST cue)
  for (let i = 0; i < course.bouncePads.length; i++) {
    const pad = course.bouncePads[i];
    if (pad.x + pad.width < viewLeft || pad.x > viewRight) continue;
    const bounceScale =
      pad.squashTimer > 0
        ? 1 + Math.sin(pad.squashTimer * Math.PI * 6) * 0.28
        : 1;
    const drawH = pad.height * bounceScale;
    const drawY = pad.y + pad.height - drawH + 2;

    ctx.save();
    if (pad.isChainedSuperPad) {
      // Electric golden-cyan aura behind chained Super Bounce Pad
      const glowPulse = 0.55 + 0.35 * Math.sin(time * 9);
      ctx.fillStyle = `rgba(56, 189, 248, ${glowPulse * 0.32})`;
      ctx.beginPath();
      ctx.ellipse(
        pad.x + pad.width / 2,
        pad.y + pad.height * 0.45,
        Math.max(0, pad.width * 0.66),
        Math.max(0, pad.height * 0.72),
        0,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }

    ctx.shadowColor = pad.isChainedSuperPad
      ? 'rgba(56, 189, 248, 0.9)'
      : 'rgba(12, 10, 28, 0.8)';
    ctx.shadowBlur = pad.isChainedSuperPad ? 10 : 6;
    ctx.shadowOffsetY = 2;
    drawAsset(
      ctx,
      assets['bounce_pad'],
      pad.x,
      drawY,
      pad.width,
      drawH,
      (c) => {
        c.fillStyle = '#84cc16';
        c.strokeStyle = THEME.outlineDark;
        c.lineWidth = 3;
        c.fillRect(pad.x, drawY, pad.width, drawH);
        c.strokeRect(pad.x, drawY, pad.width, drawH);
      },
    );

    if (hc) {
      ctx.shadowBlur = 0;
      roundedRectPath(ctx, pad.x - 2, drawY - 2, pad.width + 4, drawH + 4, 8);
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 5.5;
      ctx.stroke();
      roundedRectPath(ctx, pad.x - 2, drawY - 2, pad.width + 4, drawH + 4, 8);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }

    if (pad.isChainedSuperPad && !isShadowViewport) {
      const bob = Math.sin(time * 8) * 4;
      ctx.shadowBlur = 0;
      ctx.font = '900 11px "Fredoka", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = THEME.outlineDark;
      ctx.fillStyle = '#fde047';
      ctx.strokeText(
        '▼ DIVE BOOST!',
        pad.x + pad.width / 2,
        pad.y - 16 + bob,
      );
      ctx.fillText('▼ DIVE BOOST!', pad.x + pad.width / 2, pad.y - 16 + bob);
    }
    ctx.restore();
  }

  // 4. Pulsing Crimson-Magenta Neon Laser Hazards + Rhythmic Vertical Laser_Sweep Gates
  const pulse =
    motionLevel === 'OFF'
      ? 0.9
      : motionLevel === 'REDUCED'
      ? 0.86 + 0.08 * Math.sin(time * 6)
      : 0.78 + 0.22 * Math.sin(time * 12);
  for (let i = 0; i < course.hazards.length; i++) {
    const h = course.hazards[i];
    if (h.x + h.width < viewLeft || h.x > viewRight) continue;

    if (h.kind === 'vertical_sweep' && h.sweep) {
      const sweep = getLaserSweepState(h, time);
      const cx = h.x + h.width / 2;

      ctx.save();
      if (sweep.phase === 'OFF') {
        // Subtle standby emitter dotted sightline so players spot the gate immediately
        ctx.strokeStyle = hc
          ? 'rgba(255, 255, 255, 0.45)'
          : 'rgba(255, 102, 163, 0.22)';
        ctx.lineWidth = hc ? 2.5 : 2;
        ctx.setLineDash([6, 8]);
        ctx.beginPath();
        ctx.moveTo(cx, h.y + 8);
        ctx.lineTo(cx, h.y + h.height - 8);
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (sweep.phase === 'TELEGRAPH') {
        // >= 0.5s (0.6s) FAIR TELEGRAPH: faint glowing beam corridor, dashed warning line & emitter charge halos
        const flash =
          motionLevel === 'ON'
            ? 0.55 + 0.45 * Math.sin(time * 36)
            : 0.75 + 0.25 * sweep.progress;
        const teleColor = sweep.progress > 0.68 ? '#ff2a6d' : '#fde047';

        // Subtle translucent telegraph corridor showing exact upcoming lethal hitbox width
        ctx.fillStyle =
          sweep.progress > 0.68
            ? `rgba(255, 42, 109, ${0.1 + sweep.progress * 0.14})`
            : `rgba(250, 204, 21, ${0.08 + sweep.progress * 0.12})`;
        roundedRectPath(ctx, h.x + 2, h.y + 8, Math.max(4, h.width - 4), h.height - 16, 4);
        ctx.fill();

        // Crisp faint dashed/glowing telegraph center line
        const beamW = 2.5 + sweep.progress * 5.5;
        ctx.shadowColor = teleColor;
        ctx.shadowBlur = 10 + sweep.progress * 12;
        ctx.strokeStyle = teleColor;
        ctx.lineWidth = beamW;
        ctx.globalAlpha = 0.45 + 0.45 * flash;
        ctx.setLineDash([10, 7]);
        ctx.lineDashOffset = -time * 150;
        ctx.beginPath();
        ctx.moveTo(cx, h.y + 10);
        ctx.lineTo(cx, h.y + h.height - 10);
        ctx.stroke();
        ctx.setLineDash([]);

        // Pulsing emitter charge glow halos at both ends
        const chargeR = Math.max(0, 10 + sweep.progress * 18 + flash * 4);
        for (const ey of [h.y + 4, h.y + h.height - 4]) {
          if (Number.isFinite(cx) && Number.isFinite(ey) && chargeR > 0) {
            const halo = ctx.createRadialGradient(cx, ey, 1, cx, ey, chargeR);
            halo.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
            halo.addColorStop(
              0.45,
              sweep.progress > 0.68
                ? 'rgba(255, 42, 109, 0.55)'
                : 'rgba(250, 204, 21, 0.55)',
            );
            halo.addColorStop(1, 'rgba(250, 204, 21, 0)');
            ctx.globalAlpha = 0.88;
            ctx.fillStyle = halo;
            ctx.beginPath();
            ctx.arc(cx, ey, chargeR, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // Charge-up sparks converging along the laser axis
        ctx.globalAlpha = 0.92;
        ctx.fillStyle = '#ffffff';
        for (let sp = 0; sp < 4; sp++) {
          const sy =
            h.y +
            18 +
            ((sp * 38 + time * 160) % Math.max(20, h.height - 36));
          const spread = (1 - sweep.progress) * 16;
          const sx = cx + Math.sin(time * 30 + sp * 2.1) * spread;
          ctx.beginPath();
          ctx.arc(sx, sy, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }

        // Crisp visual charge bar above top emitter
        if (!isShadowViewport) {
          ctx.shadowBlur = 0;
          ctx.globalAlpha = 1;
          const barW = 46;
          const barX = cx - barW / 2;
          const barY = h.y - 24;
          ctx.fillStyle = 'rgba(10, 15, 30, 0.86)';
          roundedRectPath(ctx, barX, barY, barW, 12, 4);
          ctx.fill();
          ctx.fillStyle = teleColor;
          roundedRectPath(
            ctx,
            barX + 2,
            barY + 2,
            Math.max(2, (barW - 4) * sweep.progress),
            8,
            3,
          );
          ctx.fill();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.5;
          roundedRectPath(ctx, barX, barY, barW, 12, 4);
          ctx.stroke();
        }
        // Colorblind-Safe Warning Triangle on telegraphing Laser_Sweep gate
        if (cbSafe || hc) {
          ctx.shadowBlur = 0;
          ctx.globalAlpha = 1;
          drawWarningTriangle(ctx, cx, h.y + h.height * 0.5, 22, hc);
        }
      } else {
        // ACTIVE: Full lethal neon crimson-magenta vertical beam + brief snap-in bloom!
        const snapBoost =
          motionLevel === 'ON' && sweep.progress < 0.14 ? 1.35 : 1;
        ctx.shadowColor = THEME.hazardCore;
        ctx.shadowBlur = motionLevel === 'OFF' ? 8 : 20 * pulse * snapBoost;
        ctx.fillStyle = THEME.hazardCore;
        roundedRectPath(ctx, h.x, h.y + 6, h.width, h.height - 12, 6);
        ctx.fill();

        ctx.shadowBlur = 0;
        ctx.fillStyle = '#fff5f9';
        roundedRectPath(
          ctx,
          h.x + h.width * 0.25,
          h.y + 8,
          Math.max(3, h.width * 0.5),
          h.height - 16,
          3,
        );
        ctx.fill();

        if (cbSafe) {
          drawHazardHatchPattern(ctx, h.x, h.y + 6, h.width, h.height - 12, hc);
        }

        if (hc) {
          ctx.strokeStyle = '#000000';
          ctx.lineWidth = 5.5;
          roundedRectPath(ctx, h.x, h.y + 6, h.width, h.height - 12, 6);
          ctx.stroke();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2.4;
          roundedRectPath(ctx, h.x, h.y + 6, h.width, h.height - 12, 6);
          ctx.stroke();
        } else {
          ctx.strokeStyle = THEME.outlineDark;
          ctx.lineWidth = 2.5;
          roundedRectPath(ctx, h.x, h.y + 6, h.width, h.height - 12, 6);
          ctx.stroke();
        }

        if (cbSafe || hc) {
          drawWarningTriangle(ctx, cx, h.y + h.height * 0.5, 22, hc);
        }
      }

      // Top & Bottom Emitter Caps (glowing color reflects OFF / TELEGRAPH / ACTIVE)
      const capGlow =
        sweep.phase === 'ACTIVE'
          ? '#ff2a6d'
          : sweep.phase === 'TELEGRAPH'
          ? sweep.progress > 0.68
            ? '#ff2a6d'
            : '#facc15'
          : '#475569';
      ctx.shadowBlur = sweep.phase === 'OFF' ? 0 : 12;
      ctx.shadowColor = capGlow;

      const drawEmitterCap = (ey: number) => {
        ctx.fillStyle = hc ? '#09090b' : '#1e1b33';
        ctx.strokeStyle = hc ? '#ffffff' : THEME.outlineDark;
        ctx.lineWidth = hc ? 2.8 : 2.5;
        roundedRectPath(ctx, h.x - 6, ey, h.width + 12, 14, 5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = capGlow;
        roundedRectPath(ctx, h.x + 2, ey + 3, h.width - 4, 8, 3);
        ctx.fill();
      };
      drawEmitterCap(h.y - 4);
      drawEmitterCap(h.y + h.height - 10);

      ctx.restore();
      continue;
    }

    // Static Neon Laser Barriers (Low_Slide, Laser_Thread, Floor): unmistakable neon core & warning emitters
    ctx.save();
    // Subtle outer lethal danger aura aligned to exact hitbox
    ctx.shadowColor = THEME.hazardCore;
    ctx.shadowBlur = motionLevel === 'OFF' ? 6 : 16 * pulse;
    ctx.fillStyle = THEME.hazardCore;
    roundedRectPath(ctx, h.x, h.y, h.width, h.height, 6);
    ctx.fill();

    // Hot white-pink inner core
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fff5f9';
    roundedRectPath(
      ctx,
      h.x + 7,
      h.y + h.height * 0.28,
      Math.max(2, h.width - 14),
      h.height * 0.44,
      3,
    );
    ctx.fill();

    if (cbSafe) {
      drawHazardHatchPattern(ctx, h.x, h.y, h.width, h.height, hc);
    }

    // Crisp hitbox border around beam (double black/white in High Contrast Mode)
    if (hc) {
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 5.5;
      roundedRectPath(ctx, h.x, h.y, h.width, h.height, 6);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.4;
      roundedRectPath(ctx, h.x, h.y, h.width, h.height, 6);
      ctx.stroke();
    } else {
      ctx.strokeStyle = THEME.outlineDark;
      ctx.lineWidth = 2.5;
      roundedRectPath(ctx, h.x, h.y, h.width, h.height, 6);
      ctx.stroke();
    }

    // Left & Right Warning Emitters with pulsing amber/crimson charge LEDs
    const drawStaticEmitter = (ex: number) => {
      ctx.fillStyle = hc ? '#09090b' : '#1e1b2e';
      ctx.strokeStyle = hc ? '#ffffff' : THEME.outlineDark;
      ctx.lineWidth = hc ? 2.6 : 2.5;
      roundedRectPath(ctx, ex, h.y - 4, 14, h.height + 8, 4);
      ctx.fill();
      ctx.stroke();

      // Warning LED dot on emitter body
      ctx.fillStyle = pulse > 0.86 ? '#fde047' : '#ff2a6d';
      ctx.beginPath();
      ctx.arc(ex + 7, h.y + h.height / 2, 3.2, 0, Math.PI * 2);
      ctx.fill();
    };
    drawStaticEmitter(h.x - 6);
    drawStaticEmitter(h.x + h.width - 8);

    // Bold Colorblind-Safe Warning Triangle directly on every active static laser beam
    if (cbSafe || hc) {
      drawWarningTriangle(
        ctx,
        h.x + h.width / 2,
        h.y + h.height / 2,
        Math.max(17, Math.min(22, h.height + 4)),
        hc,
      );
    }

    if (h.kind === 'overhead') {
      // Compact tucked dark pill right on the overhead laser so runner callouts float cleanly above
      const lblX = h.x + h.width / 2;
      const lblY = h.y - 14;
      ctx.fillStyle = 'rgba(10, 15, 30, 0.8)';
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.85)';
      ctx.lineWidth = 1.5;
      roundedRectPath(ctx, lblX - 31, lblY - 9, 62, 18, 9);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fde047';
      ctx.font = '800 10px "Fredoka", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('▼ SLIDE', lblX, lblY + 0.5);
    }
    ctx.restore();
  }

  // 5. Collectible Gold Coins (proportional aspect ratio + contrast shadow)
  const coinW = getConfig('assetGoldCoinWidth');
  const coinH = getConfig('assetGoldCoinHeight');
  for (let i = 0; i < course.coins.length; i++) {
    const c = course.coins[i];
    if (c.collected && (!isShadowViewport || isDualBottom)) continue;
    if (c.x + coinW < viewLeft || c.x - coinW > viewRight) continue;
    const bobY = Math.sin(time * 4.5 + c.x * 0.02) * 5;
    const spinScale =
      0.72 + 0.28 * Math.abs(Math.cos(time * 3.8 + c.x * 0.015));

    ctx.save();
    if (c.collected && isShadowViewport && !isDualBottom) ctx.globalAlpha = 0.28;
    ctx.translate(c.x, c.y + bobY);
    ctx.scale(spinScale, 1);
    ctx.shadowColor = 'rgba(14, 10, 28, 0.78)';
    ctx.shadowBlur = 5;
    ctx.shadowOffsetY = 2;
    if (hc) {
      ctx.shadowBlur = 0;
      const r = Math.max(0, coinW * 0.52);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }
    drawAsset(
      ctx,
      assets['gold_coin'],
      -coinW / 2,
      -coinH / 2,
      coinW,
      coinH,
      (gc) => {
        gc.fillStyle = '#facc15';
        gc.strokeStyle = THEME.outlineDark;
        gc.lineWidth = 2.5;
        gc.beginPath();
        gc.arc(0, 0, Math.max(0, coinW * 0.45), 0, Math.PI * 2);
        gc.fill();
        gc.stroke();
      },
    );
    ctx.restore();
  }

  // 6. Mystery Power Orbs (proportional aspect ratio + prismatic halo)
  const orbW = getConfig('assetMysteryOrbWidth');
  const orbH = getConfig('assetMysteryOrbHeight');
  for (let i = 0; i < course.orbs.length; i++) {
    const o = course.orbs[i];
    const orbTaken = isDualBottom ? Boolean(o.collectedBot) : o.collected;
    if (orbTaken && (!isShadowViewport || isDualBottom)) continue;
    if (o.x + orbW < viewLeft || o.x - orbW > viewRight) continue;
    const bobY = Math.sin(time * 3.6 + o.x * 0.01) * 7;

    ctx.save();
    if (orbTaken && isShadowViewport && !isDualBottom) ctx.globalAlpha = 0.25;
    ctx.translate(o.x, o.y + bobY);
    ctx.beginPath();
    ctx.arc(
      0,
      0,
      Math.max(0, orbW * 0.65 + Math.sin(time * 7) * 3),
      0,
      Math.PI * 2,
    );
    ctx.fillStyle = 'rgba(56, 189, 248, 0.26)';
    ctx.fill();
    if (hc) {
      const r = Math.max(0, orbW * 0.54);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 5.5;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }
    ctx.shadowColor = 'rgba(12, 10, 28, 0.8)';
    ctx.shadowBlur = 8;
    drawAsset(
      ctx,
      assets['mystery_orb'],
      -orbW / 2,
      -orbH / 2,
      orbW,
      orbH,
      (oc) => {
        oc.fillStyle = '#a855f7';
        oc.beginPath();
        oc.arc(0, 0, Math.max(0, orbW * 0.45), 0, Math.PI * 2);
        oc.fill();
      },
    );
    ctx.restore();
  }

  // 7. Start Gate, Checkpoint Crystal Gates & Finish Tape Archway
  const cpW = getConfig('assetCheckpointGateWidth');
  const cpH = getConfig('assetCheckpointGateHeight');
  const finW = getConfig('assetFinishGateWidth');
  const finH = getConfig('assetFinishGateHeight');

  for (let i = 0; i < course.checkpoints.length; i++) {
    const cp = course.checkpoints[i];
    if (cp.x + 120 < viewLeft || cp.x - 120 > viewRight) continue;

    if (cp.isFinish) {
      ctx.save();
      ctx.shadowColor = 'rgba(12, 10, 28, 0.78)';
      ctx.shadowBlur = 10;
      if (hc) {
        roundedRectPath(
          ctx,
          cp.x - finW / 2 - 3,
          cp.y - finH + 1,
          finW + 6,
          finH + 2,
          10,
        );
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 6;
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.6;
        ctx.stroke();
      }
      drawAsset(
        ctx,
        assets['finish_gate'],
        cp.x - finW / 2,
        cp.y - finH + 4,
        finW,
        finH,
        (fc) => {
          fc.fillStyle = '#facc15';
          fc.fillRect(cp.x - 12, cp.y - finH, 24, finH);
        },
      );
      ctx.restore();

      ctx.save();
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = THEME.outlineDark;
      ctx.lineWidth = 3;
      roundedRectPath(ctx, cp.x - 46, cp.y - finH - 30, 92, 24, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#16132b';
      ctx.font = '900 12px "Fredoka", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('FINISH!', cp.x, cp.y - finH - 18);
      ctx.restore();
    } else {
      const cpDone = isDualBottom && !cp.isStart ? Boolean(cp.shatteredBot) : cp.shattered;
      ctx.save();
      if (cpDone) {
        ctx.globalAlpha = 0.34;
      } else {
        ctx.shadowColor = isDualBottom
          ? 'rgba(232, 121, 249, 0.7)'
          : 'rgba(56, 189, 248, 0.65)';
        ctx.shadowBlur = 10;
      }
      if (hc && !cpDone) {
        roundedRectPath(
          ctx,
          cp.x - cpW / 2 - 2,
          cp.y - cpH + 2,
          cpW + 4,
          cpH + 2,
          8,
        );
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 5.5;
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.4;
        ctx.stroke();
      }
      drawAsset(
        ctx,
        assets['checkpoint_gate'],
        cp.x - cpW / 2,
        cp.y - cpH + 4,
        cpW,
        cpH,
        (cc) => {
          cc.fillStyle = isDualBottom ? '#e879f9' : '#38bdf8';
          cc.fillRect(cp.x - 10, cp.y - cpH, 20, cpH);
        },
      );
      ctx.restore();

      if (!cp.isStart) {
        ctx.save();
        ctx.fillStyle = cpDone
          ? '#22c55e'
          : isDualBottom
          ? '#e879f9'
          : '#38bdf8';
        ctx.strokeStyle = THEME.outlineDark;
        ctx.lineWidth = 2.5;
        roundedRectPath(ctx, cp.x - 38, cp.y - cpH - 26, 76, 20, 7);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#0f172a';
        ctx.font = '800 11px "Fredoka", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          cpDone ? `CP ${cp.index} ✓` : `CP ${cp.index}`,
          cp.x,
          cp.y - cpH - 16,
        );
        ctx.restore();
      }
    }
  }

  // 8. Draw Trails, Neon Afterimage Silhouettes & Runners
  const drawTrails = (nodes: TrailNode[], ghostAlpha = 1) => {
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (!n.active) continue;
      const ratio = Math.max(0, n.life / Math.max(0.01, n.maxLife));
      ctx.save();
      ctx.globalAlpha = ratio * 0.68 * ghostAlpha;
      ctx.fillStyle = n.color;
      ctx.beginPath();
      ctx.arc(n.x, n.y, Math.max(0, n.size * ratio), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  };

  const drawRunnerHelpers = (activeRunner: RunnerRenderState) => {
    // Coin Magnet tether beams (reflects upgraded Magnet Radius & Lv 2-3 passive mini-magnet aura)
    const activeMagnetRange =
      activeRunner.activePowerUp === 'COIN_MAGNET'
        ? Math.max(250, activeRunner.magnetRadiusPx)
        : activeRunner.passiveMagnetRadiusPx;
    if (activeMagnetRange > 0 && activeRunner.respawnTimer <= 0) {
      const px = activeRunner.x + activeRunner.width / 2;
      const py = activeRunner.y + activeRunner.height / 2;
      const isFullOrb = activeRunner.activePowerUp === 'COIN_MAGNET';
      ctx.save();
      if (isFullOrb) {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 8]);
        ctx.beginPath();
        ctx.arc(
          px,
          py,
          Math.max(0, Math.min(activeMagnetRange * 0.48, 180)),
          0,
          Math.PI * 2,
        );
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.strokeStyle = isFullOrb
        ? 'rgba(56, 189, 248, 0.65)'
        : 'rgba(125, 211, 252, 0.38)';
      ctx.lineWidth = isFullOrb ? 2.2 : 1.5;
      for (let i = 0; i < course.coins.length; i++) {
        const c = course.coins[i];
        if (c.collected) continue;
        const d = Math.hypot(c.x - px, c.y - py);
        if (d < activeMagnetRange) {
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(c.x, c.y);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // 1.5s Brain Shift Shrinking Radial Telegraph Ring around runner
    if (brainShift.incoming && brainShift.warningRemaining > 0) {
      const meta = BRAIN_SHIFT_META[brainShift.incoming];
      const tNorm = Math.max(
        0,
        Math.min(
          1,
          brainShift.warningRemaining /
            Math.max(0.1, brainShift.warningDuration),
        ),
      );
      const px = activeRunner.x + activeRunner.width / 2;
      const py = activeRunner.y + activeRunner.height / 2;
      const ringRadius = Math.max(24, 34 + tNorm * 58);

      ctx.save();
      ctx.strokeStyle = meta.color;
      ctx.lineWidth = 4.5;
      ctx.globalAlpha = 0.82;
      ctx.beginPath();
      ctx.arc(px, py, ringRadius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(
        px,
        py,
        Math.max(0, ringRadius - 6),
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * (1 - tNorm),
      );
      ctx.stroke();
      ctx.restore();

      // Colorblind-safe geometric icon + label right above runner during 1.5s Brain Shift telegraph
      if (cbSafe || hc) {
        drawShiftGeometricBadge(
          ctx,
          px,
          activeRunner.y - 26,
          brainShift.incoming,
          true,
          hc,
        );
      }
    } else if (
      (cbSafe || hc) &&
      brainShift.current !== 'NORMAL' &&
      !data.warmup.active &&
      activeRunner.respawnTimer <= 0
    ) {
      // Crisp active Brain Shift geometric indicator badge above runner (never relies on edge color alone)
      drawShiftGeometricBadge(
        ctx,
        activeRunner.x + activeRunner.width / 2,
        activeRunner.y - 22,
        brainShift.current,
        false,
        hc,
      );
    }
  };

  if (isDual && isDualBottom && data.dual) {
    const p2 = data.dual.player2;
    if (Math.abs(data.player.x - p2.x) < vpW) {
      drawLivePlayer(
        ctx,
        data.player,
        assets,
        data.spriteRenderers,
        time,
        brainShift,
        0.34,
        'TOP',
        hc,
      );
    }
    drawTrails(data.shadowTrail, 1);
    drawAfterimages(
      ctx,
      data.dual.player2Afterimages,
      assets,
      data.spriteRenderers,
      time,
    );
    drawLivePlayer(
      ctx,
      p2,
      assets,
      data.spriteRenderers,
      time,
      brainShift,
      1,
      'BOT',
      hc,
    );
    drawRunnerHelpers(p2);
    if (data.warmup.active) {
      drawDualWarmupBadge(
        ctx,
        p2,
        'BOT',
        data.dual.warmupBotReady,
        data.dual.isTouch,
        data.warmup.launchingBannerTimer > 0,
        time,
      );
    }
  } else if (isShadowViewport) {
    drawTrails(data.shadowTrail, 0.9);
    drawShadowRunner(
      ctx,
      data.shadow,
      data.player.skinId,
      assets,
      data.spriteRenderers,
      time,
      0.9,
      hc,
    );
    if (Math.abs(data.player.x - data.shadow.x) < vpW) {
      drawLivePlayer(
        ctx,
        data.player,
        assets,
        data.spriteRenderers,
        time,
        brainShift,
        0.35,
        undefined,
        hc,
      );
    }
  } else {
    if (isDual && data.dual) {
      if (Math.abs(data.dual.player2.x - data.player.x) < vpW * 1.15) {
        drawLivePlayer(
          ctx,
          data.dual.player2,
          assets,
          data.spriteRenderers,
          time,
          brainShift,
          0.34,
          'BOT',
          hc,
        );
      }
    } else if (Math.abs(data.shadow.x - data.player.x) < vpW * 1.15) {
      drawShadowRunner(
        ctx,
        data.shadow,
        data.player.skinId,
        assets,
        data.spriteRenderers,
        time,
        0.46,
        hc,
      );
    }
    drawTrails(data.trail, 1);
    drawAfterimages(
      ctx,
      data.afterimages,
      assets,
      data.spriteRenderers,
      time,
    );
    drawLivePlayer(
      ctx,
      data.player,
      assets,
      data.spriteRenderers,
      time,
      brainShift,
      1,
      isDual ? 'TOP' : undefined,
      hc,
    );
    drawRunnerHelpers(data.player);

    // 5-Second Zero-Text Start-Gate Warmup Floating Prompts
    if (data.warmup.active) {
      if (isDual && data.dual) {
        drawDualWarmupBadge(
          ctx,
          data.player,
          'TOP',
          data.dual.warmupTopReady,
          data.dual.isTouch,
          data.warmup.launchingBannerTimer > 0,
          time,
        );
      } else {
        drawWarmupPrompts(ctx, data.player, data.warmup, time);
      }
    }
  }

  // 9. Particles (including Electric Sparks & Directional Dust Puffs)
  const pList =
    isShadowViewport || isDualBottom ? data.shadowParticles : data.particles;
  for (let i = 0; i < pList.length; i++) {
    const pt = pList[i];
    if (!pt.active) continue;
    if (pt.x < viewLeft || pt.x > viewRight) continue;
    const ratio = Math.max(0, pt.life / Math.max(0.01, pt.maxLife));
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, pt.alpha * ratio));
    ctx.translate(pt.x, pt.y);
    ctx.rotate(pt.rotation);
    ctx.fillStyle = pt.color;
    if (pt.shape === 'circle') {
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(0, pt.size * ratio), 0, Math.PI * 2);
      ctx.fill();
    } else if (pt.shape === 'dust') {
      // Expanding soft vector dust puff with subtle outline
      const puffR = Math.max(0, pt.size * (1.35 - ratio * 0.45));
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(0, 0, puffR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(22, 19, 43, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else if (pt.shape === 'spark') {
      // Crackling electric zig-zag spark bolt
      const len = Math.max(3, pt.size * (0.7 + ratio * 0.8));
      ctx.strokeStyle = pt.color;
      ctx.shadowColor = pt.color;
      ctx.shadowBlur = 7;
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-len, 0);
      ctx.lineTo(-len * 0.25, -len * 0.35);
      ctx.lineTo(len * 0.25, len * 0.35);
      ctx.lineTo(len, 0);
      ctx.stroke();
    } else if (pt.shape === 'ring') {
      ctx.strokeStyle = pt.color;
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      ctx.ellipse(
        0,
        0,
        Math.max(0, pt.size * (2.4 - ratio * 1.4)),
        Math.max(0, pt.size * 0.44 * (2.4 - ratio * 1.4)),
        0,
        0,
        Math.PI * 2,
      );
      ctx.stroke();
    } else if (pt.shape === 'shard') {
      ctx.beginPath();
      ctx.moveTo(0, -pt.size);
      ctx.lineTo(pt.size * 0.7, 0);
      ctx.lineTo(0, pt.size);
      ctx.lineTo(-pt.size * 0.6, 0);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillRect(-pt.size / 2, -pt.size * 0.35, pt.size, pt.size * 0.7);
    }
    ctx.restore();
  }

  // 10. Floating Callouts (Crisp dark pill backdrop with neon border for 100% legibility across all 4 zones)
  const ftList =
    isShadowViewport || isDualBottom
      ? data.shadowFloatingTexts
      : data.floatingTexts;
  for (let i = 0; i < ftList.length; i++) {
    const ft = ftList[i];
    if (!ft.active) continue;
    const ratio = Math.max(0, ft.life / Math.max(0.01, ft.maxLife));
    const fontSize = Math.round(15 * ft.scale);
    ctx.save();
    ctx.globalAlpha = Math.min(1, ratio * 1.5);
    ctx.font = `900 ${fontSize}px "Fredoka", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const textW = ctx.measureText(ft.text).width;
    const padX = Math.round(11 * ft.scale);
    const pillW = textW + padX * 2;
    const pillH = Math.round(26 * ft.scale);
    const pillX = ft.x - pillW / 2;
    const pillY = ft.y - pillH / 2;
    const pillR = pillH / 2;

    // Subtle dark pill backdrop (rgba(10, 15, 30, 0.78)) + matching neon accent border
    ctx.fillStyle = 'rgba(10, 15, 30, 0.78)';
    roundedRectPath(ctx, pillX, pillY, pillW, pillH, pillR);
    ctx.fill();

    ctx.shadowColor = ft.color;
    ctx.shadowBlur = 7;
    ctx.strokeStyle = ft.color;
    ctx.lineWidth = 1.8;
    roundedRectPath(ctx, pillX, pillY, pillW, pillH, pillR);
    ctx.stroke();

    // Crisp bold text inside pill
    ctx.shadowBlur = 0;
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(10, 15, 30, 0.92)';
    ctx.strokeText(ft.text, ft.x, ft.y + 0.5);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y + 0.5);
    ctx.restore();
  }

  ctx.restore();
}

function drawWarmupPrompts(
  ctx: CanvasRenderingContext2D,
  player: RunnerRenderState,
  warmup: WarmupRenderState,
  time: number,
) {
  const cx = player.x + player.width / 2;
  const cy = player.y - 34;

  if (warmup.launchingBannerTimer > 0) {
    ctx.save();
    const pop = 1 + Math.sin(time * 24) * 0.06;
    ctx.translate(cx + 40, cy - 36);
    ctx.scale(pop, pop);
    ctx.fillStyle = '#ff2a6d';
    ctx.strokeStyle = THEME.outlineDark;
    ctx.lineWidth = 4;
    roundedRectPath(ctx, -130, -22, 260, 44, 14);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 18px "Fredoka", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('⚡ BRAIN SHIFT INCOMING!', 0, 0);
    ctx.restore();
    return;
  }

  const badges = [
    {
      key: 'left' as const,
      ox: -72,
      oy: -18,
      label: warmup.isTouch ? '◀' : 'A/◀',
      color: THEME.attachments.left.color,
    },
    {
      key: 'right' as const,
      ox: 72,
      oy: -18,
      label: warmup.isTouch ? '▶' : 'D/▶',
      color: THEME.attachments.right.color,
    },
    {
      key: 'jump' as const,
      ox: -24,
      oy: -64,
      label: warmup.isTouch ? '▲' : 'W/SPC',
      color: THEME.attachments.jump.color,
    },
    {
      key: 'slide' as const,
      ox: 34,
      oy: -64,
      label: warmup.isTouch ? '▼' : 'S/▼',
      color: THEME.attachments.slide.color,
    },
  ];

  for (let i = 0; i < badges.length; i++) {
    const b = badges[i];
    const done = warmup.charged[b.key];
    const pulse = done ? 1 : 1 + Math.sin(time * 9 + i) * 0.1;
    ctx.save();
    ctx.translate(cx + b.ox, cy + b.oy);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = done ? '#22c55e' : b.color;
    ctx.strokeStyle = THEME.outlineDark;
    ctx.lineWidth = 3;
    roundedRectPath(ctx, -24, -15, 48, 30, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = done ? '#052e16' : '#ffffff';
    ctx.font = '900 12px "Fredoka", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(done ? '✓' : b.label, 0, 1);
    ctx.restore();
  }
}

function drawDualWarmupBadge(
  ctx: CanvasRenderingContext2D,
  runner: RunnerRenderState,
  role: 'TOP' | 'BOT',
  ready: boolean,
  isTouch: boolean,
  launching: boolean,
  time: number,
) {
  const cx = runner.x + runner.width / 2;
  const cy = runner.y - 42;
  const accent = role === 'TOP' ? '#38bdf8' : '#e879f9';
  const label = launching
    ? '⚡ SYNC LAUNCH!'
    : ready
    ? role === 'TOP'
      ? '✓ L-BRAIN READY!'
      : '✓ R-BRAIN READY!'
    : role === 'TOP'
    ? isTouch
      ? 'TAP LEFT DECK'
      : 'PRESS W/A/S/D'
    : isTouch
    ? 'TAP RIGHT DECK'
    : 'PRESS ARROWS';

  ctx.save();
  const pop = 1 + Math.sin(time * 14) * 0.05;
  ctx.translate(cx + 12, cy);
  ctx.scale(pop, pop);
  ctx.fillStyle = launching
    ? '#facc15'
    : ready
    ? '#22c55e'
    : 'rgba(14, 12, 34, 0.9)';
  ctx.strokeStyle = launching ? '#16132b' : ready ? '#bbf7d0' : accent;
  ctx.lineWidth = 3;
  roundedRectPath(ctx, -84, -17, 168, 34, 12);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = launching || ready ? '#0f172a' : '#ffffff';
  ctx.font = '900 13px "Fredoka", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 0, 1);
  ctx.restore();
}

function drawLivePlayer(
  ctx: CanvasRenderingContext2D,
  player: RunnerRenderState,
  assets: Record<string, HTMLImageElement | null>,
  spriteRenderers: Record<string, SpriteRenderer>,
  time: number,
  brainShift: BrainShiftRenderState,
  alphaOverride: number,
  dualRole?: 'TOP' | 'BOT',
  highContrast = false,
) {
  if (player.respawnTimer > 0) return;

  const skin = SKINS.find((s) => s.id === player.skinId) ?? SKINS[0];
  const feetX = player.x + player.width / 2;
  const feetY = player.y + player.height;
  const blinkFactor =
    player.shieldInvulnTimer > 0 && Math.floor(time * 18) % 2 === 0 ? 0.55 : 1;

  ctx.save();
  ctx.globalAlpha = alphaOverride * blinkFactor;

  // High Contrast Mode: bold crisp black + white runner outline capsule
  if (highContrast) {
    ctx.save();
    const rx = Math.max(24, player.width * 0.72);
    const ry = Math.max(20, player.height * 0.56);
    const cy = feetY - player.height * 0.5;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.beginPath();
    ctx.ellipse(feetX, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 6.5;
    ctx.stroke();
    ctx.strokeStyle = dualRole === 'BOT' ? '#fde047' : '#ffffff';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }

  // Dual-Control visual distinction: cyan/gold halo for Top (L-BRAIN) & vibrant magenta-violet halo/outline for Bottom (R-BRAIN)
  if (dualRole) {
    const isBot = dualRole === 'BOT';
    const ringColor = isBot ? '#e879f9' : '#38bdf8';
    const innerTint = isBot
      ? 'rgba(217, 70, 239, 0.24)'
      : 'rgba(56, 189, 248, 0.16)';
    ctx.save();
    ctx.fillStyle = innerTint;
    ctx.beginPath();
    ctx.ellipse(
      feetX,
      feetY - player.height * 0.5,
      25,
      Math.max(0, player.height * 0.56),
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.strokeStyle = ringColor;
    ctx.lineWidth = isBot ? 3 : 2.2;
    ctx.beginPath();
    ctx.ellipse(
      feetX,
      feetY - player.height * 0.5,
      27,
      Math.max(0, player.height * 0.58),
      0,
      0,
      Math.PI * 2,
    );
    ctx.stroke();
    ctx.restore();
  }

  // Fast-Fall / Ground-Pound Downward Neon Motion Streaks
  if (player.isFastFalling && !player.isGrounded) {
    ctx.save();
    for (let s = 0; s < 5; s++) {
      const sx = feetX + (s - 2) * 11;
      const streakLen = 36 + ((s * 17) % 24) + Math.sin(time * 45 + s) * 8;
      const sy = feetY - player.height * 0.65 - (s % 2) * 14;
      const grad = ctx.createLinearGradient(sx, sy, sx, sy - streakLen);
      grad.addColorStop(0, s % 2 === 0 ? '#facc15' : '#38bdf8');
      grad.addColorStop(1, 'rgba(250, 204, 21, 0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = s === 2 ? 4 : 2.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx, sy - streakLen);
      ctx.stroke();
    }
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(feetX - 15, feetY - 2);
    ctx.lineTo(feetX, feetY + 10);
    ctx.lineTo(feetX + 15, feetY - 2);
    ctx.stroke();
    ctx.restore();
  }

  // Spark Hopper Electric Crackling Aura Ring
  if (player.skinId === 'spark_hopper') {
    ctx.save();
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.55)';
    ctx.lineWidth = 2;
    const r = Math.max(0, 28 + Math.sin(time * 22) * 3);
    ctx.beginPath();
    ctx.arc(feetX, feetY - player.height * 0.5, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Rainbow Flow Combo Aura
  if (player.flowCombo >= 2 || player.activePowerUp === 'HYPER_FOCUS') {
    const hue = (time * 240) % 360;
    ctx.save();
    ctx.strokeStyle = `hsla(${hue}, 95%, 65%, 0.72)`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(
      feetX,
      feetY - player.height * 0.5,
      Math.max(0, 26),
      Math.max(0, player.height * 0.58),
      0,
      0,
      Math.PI * 2,
    );
    ctx.stroke();
    ctx.restore();
  }

  // Purple Inverted Aura
  if (brainShift.current === 'INVERTED') {
    ctx.save();
    ctx.fillStyle = 'rgba(217, 70, 239, 0.24)';
    ctx.beginPath();
    ctx.arc(
      feetX,
      feetY - player.height * 0.5,
      Math.max(0, 40 + Math.sin(time * 12) * 3),
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.restore();
  }

  // Transform anchored at bottom-center (feet) with squash-and-stretch + facing flip
  ctx.translate(feetX, feetY);
  const flip = player.facingRight ? 1 : -1;
  ctx.scale(flip * player.squashX, player.squashY);

  // Color-coded Thruster Flame Flares (Red Left / Blue Right)
  if (player.thrustLeft || player.thrustRight) {
    const flareColor = player.thrustRight
      ? THEME.attachments.right.color
      : THEME.attachments.left.color;
    const flareLen = 14 + Math.sin(time * 40) * 5;
    ctx.save();
    ctx.fillStyle = flareColor;
    ctx.beginPath();
    ctx.moveTo(-16, -player.height * 0.58);
    ctx.lineTo(-16 - flareLen, -player.height * 0.52);
    ctx.lineTo(-16, -player.height * 0.44);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Green Spring Boots flash on jump
  if (player.jumpPulse > 0) {
    ctx.save();
    ctx.strokeStyle = THEME.attachments.jump.glow;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(
      0,
      -4,
      Math.max(0, 22 * (1.2 - player.jumpPulse)),
      6,
      0,
      0,
      Math.PI * 2,
    );
    ctx.stroke();
    ctx.restore();
  }

  // Crisp dark vector outline contrast for runner sprite against all 4 zones (magenta-violet accent glow on BOT twin)
  ctx.save();
  ctx.shadowColor =
    dualRole === 'BOT'
      ? 'rgba(217, 70, 239, 0.92)'
      : dualRole === 'TOP'
      ? 'rgba(56, 189, 248, 0.85)'
      : 'rgba(12, 10, 28, 0.92)';
  ctx.shadowBlur = dualRole === 'BOT' ? 10 : player.skinId === 'spark_hopper' ? 6 : 5;
  ctx.shadowOffsetY = 2;

  if (skin.isProcedural) {
    drawProceduralHyperRunner(ctx, player.action, time, 1);
  } else if (skin.isStaticSprite) {
    const baseW = getConfig('assetRunnerToastieWidth');
    const baseH = getConfig('assetRunnerToastieHeight');
    const slideFactor = player.isSliding ? 0.62 : 1;
    const bob =
      player.isGrounded && Math.abs(player.vx) > 20
        ? Math.abs(Math.sin(time * 16)) * 5
        : 0;
    const tilt = player.isFastFalling
      ? 0.24
      : player.isSliding
      ? -0.35
      : Math.max(-0.22, Math.min(0.22, (player.vx / 500) * 0.16));

    ctx.save();
    ctx.translate(0, -bob);
    ctx.rotate(tilt);
    const drawH = baseH * slideFactor;
    const drawW = baseW * (player.isSliding ? 1.18 : 1);
    drawAsset(
      ctx,
      assets['runner_toastie'],
      -drawW / 2,
      -drawH,
      drawW,
      drawH,
      (tc) => {
        tc.fillStyle = '#fbbf24';
        tc.fillRect(-20, -drawH, 40, drawH);
      },
    );
    ctx.restore();
  } else {
    const renderer =
      spriteRenderers[player.skinId] ?? spriteRenderers['spark_hopper'];
    const drawSize = getConfig('assetRunnerDrawSize');
    const slideOffset = player.isSliding ? 7 : 3;
    if (renderer) {
      renderer.draw(
        ctx,
        player.animState,
        Math.round(-drawSize / 2),
        Math.round(-drawSize + slideOffset),
        drawSize,
        drawSize,
        assets,
      );
    }
  }
  ctx.restore();

  // Distinct magenta-violet visor streak accent on Bottom Runner in Dual-Control (1P)
  if (dualRole === 'BOT') {
    ctx.save();
    ctx.fillStyle = '#e879f9';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    const visorY = player.isSliding ? -PLAYER_HITBOX_H_SLIDE * 0.72 : -player.height * 0.83;
    roundedRectPath(ctx, 2, visorY - 4, 13, 8, 3.5);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Yellow Visor Helmet slide-shield streak when crouching/sliding
  if (player.isSliding) {
    ctx.save();
    ctx.strokeStyle = THEME.attachments.slide.glow;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(
      8,
      -PLAYER_HITBOX_H_SLIDE * 0.65,
      16,
      -Math.PI * 0.45,
      Math.PI * 0.35,
    );
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();

  // Phase Shield Glossy Bubble Overlay
  if (player.hasPhaseShield) {
    ctx.save();
    const shieldR = Math.max(0, player.height * 0.66 + Math.sin(time * 8) * 2);
    ctx.beginPath();
    ctx.arc(feetX, feetY - player.height * 0.5, shieldR, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(192, 132, 252, 0.22)';
    ctx.fill();
    ctx.strokeStyle = '#e9d5ff';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }

  // Post-Hit Phase Shield Invulnerability Shimmer (Shield Charge Lv 2-3!)
  if (player.shieldInvulnTimer > 0) {
    ctx.save();
    const shimmer = 0.45 + 0.45 * Math.sin(time * 32);
    const invR = Math.max(0, player.height * 0.72 + Math.sin(time * 22) * 3);
    ctx.beginPath();
    ctx.arc(feetX, feetY - player.height * 0.5, invR, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(233, 213, 255, ${0.14 * shimmer})`;
    ctx.fill();
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.85 * shimmer})`;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([7, 5]);
    ctx.lineDashOffset = -time * 90;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }
}

function drawShadowRunner(
  ctx: CanvasRenderingContext2D,
  shadow: ShadowRenderState,
  skinId: SkinId,
  assets: Record<string, HTMLImageElement | null>,
  spriteRenderers: Record<string, SpriteRenderer>,
  time: number,
  alpha: number,
  highContrast = false,
) {
  if (shadow.respawnTimer > 0) return;

  const feetX = shadow.x + shadow.width / 2;
  const feetY = shadow.y + shadow.height;
  const drawSize = getConfig('assetRunnerDrawSize');
  const diffMeta = SHADOW_DIFFICULTY_META[shadow.difficulty];

  ctx.save();
  ctx.globalAlpha = alpha * (0.88 + 0.12 * Math.sin(time * 18));

  // Fast-fall downward holographic streaks when Shadow dives onto a spring pad
  if (shadow.isFastFalling && !shadow.isGrounded) {
    ctx.save();
    for (let s = 0; s < 3; s++) {
      const sx = feetX + (s - 1) * 12;
      const sy = feetY - shadow.height * 0.6;
      ctx.strokeStyle = diffMeta.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx, sy - 28);
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.fillStyle = 'rgba(192, 132, 252, 0.35)';
  ctx.beginPath();
  ctx.ellipse(
    feetX,
    feetY - shadow.height * 0.5,
    24,
    Math.max(0, shadow.height * 0.54),
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();

  ctx.translate(feetX, feetY);
  const flip = shadow.facingRight ? 1 : -1;
  ctx.scale(flip * shadow.squashX, shadow.squashY);

  const skin = SKINS.find((s) => s.id === skinId);
  if (skin?.isProcedural) {
    drawProceduralHyperRunner(ctx, shadow.action, time, 1, diffMeta.color);
  } else if (skin?.isStaticSprite) {
    const w = getConfig('assetRunnerToastieWidth');
    const h =
      getConfig('assetRunnerToastieHeight') *
      (shadow.action === 'slide' ? 0.62 : 1);
    drawAsset(ctx, assets['runner_toastie'], -w / 2, -h, w, h, () => {});
  } else {
    const renderer =
      spriteRenderers[skinId] ?? spriteRenderers['spark_hopper'];
    if (renderer) {
      renderer.draw(
        ctx,
        shadow.animState,
        Math.round(-drawSize / 2),
        Math.round(-drawSize + (shadow.action === 'slide' ? 7 : 3)),
        drawSize,
        drawSize,
        assets,
      );
    }
  }

  // Holographic ring outline tinted with Shadow Difficulty color (double black/white in High Contrast)
  if (highContrast) {
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, -shadow.height * 0.5, 31, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(0, -shadow.height * 0.5, 31, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.strokeStyle = diffMeta.color;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, -shadow.height * 0.5, 30, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();

  // Brief readable Brain Shift hesitation/stumble indicator above Shadow
  if (shadow.stumbleTimer > 0 && alpha > 0.6) {
    ctx.save();
    const bob = Math.sin(time * 26) * 3;
    ctx.fillStyle = '#581c87';
    ctx.strokeStyle = '#f0abfc';
    ctx.lineWidth = 2;
    roundedRectPath(ctx, feetX - 24, shadow.y - 34 + bob, 48, 20, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 11px "Fredoka", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('⇄ ?!', feetX, shadow.y - 24 + bob);
    ctx.restore();
  }
}

function drawSpeedLines(
  ctx: CanvasRenderingContext2D,
  vpW: number,
  vpH: number,
  time: number,
  color: string,
  alphaScale = 1,
) {
  if (alphaScale <= 0.02) return;
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < 18; i++) {
    const seed = i * 137.5;
    const isTopBand = i % 2 === 0;
    const bandFrac = ((seed * 0.618) % 1) * 0.21;
    const y = isTopBand ? 10 + bandFrac * vpH : vpH - 10 - bandFrac * vpH;
    const len = 85 + ((i * 41) % 135);
    const speed = 1350 + (i % 5) * 240;
    const x = vpW + len - ((time * speed + seed * 17) % (vpW + len * 1.4));
    ctx.strokeStyle = i % 3 === 0 ? '#ffffff' : color;
    ctx.lineWidth = i % 3 === 0 ? 1.8 : 2.8;
    ctx.globalAlpha = (i % 3 === 0 ? 0.34 : 0.44) * alphaScale;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - len, y);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Subtle directional screen-edge tinting & peripheral motion cues during active Brain Shifts:
 * - INVERTED: Soft pulsing purple neon edge vignette along left/right edges + subtle opposing chevron pulses
 * - LOW_GRAVITY: Soft cyan screen-edge glow + gentle upward-drifting cyan sparkle/float particles along edges
 * - TURBO_SPEED: Warm golden screen-edge tint + crisp horizontal golden anime speed lines across edges
 * - NORMAL: Cleanly fades out previous shift tinting
 */
function drawActiveShiftEdgeEffects(
  ctx: CanvasRenderingContext2D,
  mode: BrainShiftMode,
  strength: number,
  vpW: number,
  vpH: number,
  time: number,
  motionLevel: ScreenShakeLevel,
) {
  if (mode === 'NORMAL' || strength <= 0.02) return;
  if (motionLevel === 'OFF') return;
  const s = Math.max(0, Math.min(1, strength));
  const isReduced = motionLevel === 'REDUCED';

  ctx.save();
  if (mode === 'INVERTED') {
    const pulse = isReduced ? 0.55 : 0.72 + 0.28 * Math.sin(time * 5.5);
    const edgeW = Math.min(115, vpW * 0.11);

    const leftGrad = ctx.createLinearGradient(0, 0, edgeW, 0);
    leftGrad.addColorStop(0, `rgba(192, 38, 211, ${0.34 * pulse * s})`);
    leftGrad.addColorStop(0.55, `rgba(168, 85, 247, ${0.12 * pulse * s})`);
    leftGrad.addColorStop(1, 'rgba(168, 85, 247, 0)');
    ctx.fillStyle = leftGrad;
    ctx.fillRect(0, 0, edgeW, vpH);

    const rightGrad = ctx.createLinearGradient(vpW, 0, vpW - edgeW, 0);
    rightGrad.addColorStop(0, `rgba(192, 38, 211, ${0.34 * pulse * s})`);
    rightGrad.addColorStop(0.55, `rgba(168, 85, 247, ${0.12 * pulse * s})`);
    rightGrad.addColorStop(1, 'rgba(168, 85, 247, 0)');
    ctx.fillStyle = rightGrad;
    ctx.fillRect(vpW - edgeW, 0, edgeW, vpH);

    if (!isReduced) {
      // Subtle opposing chevron pulse cues along left & right peripheral edges
      const drift = ((time * 24) % 16) - 8;
      ctx.strokeStyle = `rgba(240, 171, 252, ${0.36 * pulse * s})`;
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const rows = [vpH * 0.3, vpH * 0.52, vpH * 0.74];
      for (let r = 0; r < rows.length; r++) {
        const cy = rows[r];
        const lx = 22 + drift * 0.6;
        ctx.beginPath();
        ctx.moveTo(lx + 7, cy - 8);
        ctx.lineTo(lx, cy);
        ctx.lineTo(lx + 7, cy + 8);
        ctx.stroke();

        const rx = vpW - 22 - drift * 0.6;
        ctx.beginPath();
        ctx.moveTo(rx - 7, cy - 8);
        ctx.lineTo(rx, cy);
        ctx.lineTo(rx - 7, cy + 8);
        ctx.stroke();
      }
    }
  } else if (mode === 'LOW_GRAVITY') {
    const pulse = isReduced ? 0.55 : 0.78 + 0.22 * Math.sin(time * 3.8);
    const edgeW = Math.min(100, vpW * 0.095);
    const edgeH = Math.min(54, vpH * 0.14);

    // Soft cyan edge vignette around perimeter
    const leftGrad = ctx.createLinearGradient(0, 0, edgeW, 0);
    leftGrad.addColorStop(0, `rgba(45, 212, 191, ${0.26 * pulse * s})`);
    leftGrad.addColorStop(1, 'rgba(45, 212, 191, 0)');
    ctx.fillStyle = leftGrad;
    ctx.fillRect(0, 0, edgeW, vpH);

    const rightGrad = ctx.createLinearGradient(vpW, 0, vpW - edgeW, 0);
    rightGrad.addColorStop(0, `rgba(45, 212, 191, ${0.26 * pulse * s})`);
    rightGrad.addColorStop(1, 'rgba(45, 212, 191, 0)');
    ctx.fillStyle = rightGrad;
    ctx.fillRect(vpW - edgeW, 0, edgeW, vpH);

    const topGrad = ctx.createLinearGradient(0, 0, 0, edgeH);
    topGrad.addColorStop(0, `rgba(34, 211, 238, ${0.2 * pulse * s})`);
    topGrad.addColorStop(1, 'rgba(34, 211, 238, 0)');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, vpW, edgeH);

    if (!isReduced) {
      // Gentle upward-drifting cyan sparkle/float particles along left & right edges
      for (let i = 0; i < 16; i++) {
        const onRight = i % 2 === 1;
        const laneOffset =
          10 + ((i * 29) % Math.max(24, Math.floor(edgeW * 0.78)));
        const baseX = onRight ? vpW - laneOffset : laneOffset;
        const sway = Math.sin(time * 2.2 + i * 1.7) * 6;
        const speed = 38 + (i % 4) * 16;
        const y = vpH - (((time * speed + i * 67) % (vpH + 24)) - 12);
        const sparkleAlpha = (0.38 + 0.32 * Math.sin(time * 6 + i * 2.3)) * s;
        const sz = 2.4 + (i % 3) * 1.1;

        ctx.globalAlpha = Math.max(0, sparkleAlpha);
        ctx.fillStyle = i % 3 === 0 ? '#ffffff' : '#5eead4';
        if (i % 2 === 0) {
          ctx.beginPath();
          ctx.moveTo(baseX + sway, y - sz * 1.6);
          ctx.lineTo(baseX + sway + sz * 0.85, y);
          ctx.lineTo(baseX + sway, y + sz * 1.6);
          ctx.lineTo(baseX + sway - sz * 0.85, y);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(baseX + sway, y, Math.max(0, sz), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  } else if (mode === 'TURBO_SPEED') {
    const pulse = isReduced ? 0.55 : 0.8 + 0.2 * Math.sin(time * 8);
    const edgeW = Math.min(95, vpW * 0.09);
    const edgeH = Math.min(58, vpH * 0.15);

    // Warm golden screen-edge tint along top, bottom, left, right edges
    const topGrad = ctx.createLinearGradient(0, 0, 0, edgeH);
    topGrad.addColorStop(0, `rgba(250, 204, 21, ${0.24 * pulse * s})`);
    topGrad.addColorStop(1, 'rgba(251, 146, 60, 0)');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, vpW, edgeH);

    const botGrad = ctx.createLinearGradient(0, vpH, 0, vpH - edgeH);
    botGrad.addColorStop(0, `rgba(251, 146, 60, ${0.22 * pulse * s})`);
    botGrad.addColorStop(1, 'rgba(250, 204, 21, 0)');
    ctx.fillStyle = botGrad;
    ctx.fillRect(0, vpH - edgeH, vpW, edgeH);

    const leftGrad = ctx.createLinearGradient(0, 0, edgeW, 0);
    leftGrad.addColorStop(0, `rgba(250, 204, 21, ${0.2 * pulse * s})`);
    leftGrad.addColorStop(1, 'rgba(250, 204, 21, 0)');
    ctx.fillStyle = leftGrad;
    ctx.fillRect(0, 0, edgeW, vpH);

    const rightGrad = ctx.createLinearGradient(vpW, 0, vpW - edgeW, 0);
    rightGrad.addColorStop(0, `rgba(250, 204, 21, ${0.2 * pulse * s})`);
    rightGrad.addColorStop(1, 'rgba(250, 204, 21, 0)');
    ctx.fillStyle = rightGrad;
    ctx.fillRect(vpW - edgeW, 0, edgeW, vpH);

    if (!isReduced) {
      drawSpeedLines(ctx, vpW, vpH, time, '#fde047', s);
    }
  }
  ctx.restore();
}

function drawHeartIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  filled: boolean,
  flash: boolean,
) {
  ctx.save();
  ctx.translate(cx, cy);
  const s = size;
  ctx.beginPath();
  ctx.moveTo(0, s * 0.72);
  ctx.bezierCurveTo(-s * 1.15, s * 0.05, -s * 1.1, -s * 0.92, 0, -s * 0.3);
  ctx.bezierCurveTo(s * 1.1, -s * 0.92, s * 1.15, s * 0.05, 0, s * 0.72);
  ctx.closePath();

  if (filled) {
    ctx.shadowColor = flash ? '#ffffff' : '#fb7185';
    ctx.shadowBlur = flash ? 12 : 7;
    ctx.fillStyle = flash ? '#ffffff' : '#f43f5e';
    ctx.fill();
    ctx.strokeStyle = '#ffe4e6';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  } else {
    ctx.fillStyle = 'rgba(30, 27, 58, 0.9)';
    ctx.fill();
    ctx.strokeStyle = flash ? '#fb7185' : 'rgba(148, 163, 184, 0.55)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
  ctx.restore();
}

function drawProgressTrackBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  data: RenderContextData,
) {
  const {course, player, shadow, gameMode, warmup, dual} = data;

  ctx.save();
  const isDualFlash = Boolean(dual?.active && dual.heartFlashTimer > 0);
  ctx.fillStyle = isDualFlash ? '#3b0a22' : '#0f0c24';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle =
    gameMode === 'ENDLESS'
      ? '#facc15'
      : gameMode === 'DUAL'
      ? '#38bdf8'
      : '#38bdf8';
  ctx.fillRect(x, y, w, 2);
  ctx.fillStyle = gameMode === 'DUAL' ? '#e879f9' : '#c084fc';
  ctx.fillRect(x, y + h - 2, w, 2);

  const cy = y + h / 2;

  // === DUAL-CONTROL (1P) COLLECTIVE 3-HEART DIVIDER BAR ===
  if (gameMode === 'DUAL' && dual?.active) {
    const span = Math.max(1, course.finishX - course.startGateX);
    const topProg = warmup.active
      ? 0
      : Math.max(0, Math.min(1, (player.x - course.startGateX) / span));
    const botProg = warmup.active
      ? 0
      : Math.max(0, Math.min(1, (dual.player2.x - course.startGateX) / span));

    // Left: Collective 3-Heart Life Pool pill
    const heartPillW = 148;
    const heartPillH = Math.min(26, h - 6);
    ctx.save();
    ctx.fillStyle = isDualFlash
      ? 'rgba(244, 63, 94, 0.35)'
      : 'rgba(18, 14, 40, 0.9)';
    ctx.strokeStyle = isDualFlash ? '#fda4af' : '#fb7185';
    ctx.lineWidth = 1.8;
    roundedRectPath(ctx, x + 10, cy - heartPillH / 2, heartPillW, heartPillH, 9);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fda4af';
    ctx.font = '900 11px "Fredoka", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('LIVES', x + 20, cy + 0.5);

    const flashPulse =
      isDualFlash && Math.floor(data.time * 24) % 2 === 0;
    for (let hIdx = 0; hIdx < dual.maxHearts; hIdx++) {
      drawHeartIcon(
        ctx,
        x + 76 + hIdx * 26,
        cy + 0.5,
        8.5,
        hIdx < dual.hearts,
        flashPulse,
      );
    }
    ctx.restore();

    // Middle: Synced 20-Chunk Race Track with both Cyan (TOP) & Magenta (BOT) runner icons
    const leftPad = 176;
    const rightPad = 116;
    const trackX = x + leftPad;
    const trackW = Math.max(80, w - leftPad - rightPad);

    const segW = trackW / 4;
    for (let z = 0; z < 4; z++) {
      ctx.fillStyle = THEME.platformZones[z].top;
      ctx.globalAlpha = 0.28;
      ctx.fillRect(trackX + z * segW, cy - 4.5, segW - 2, 9);
    }
    ctx.globalAlpha = 1;

    // Checkpoint diamonds
    for (let i = 1; i <= 3; i++) {
      const cpObj = course.checkpoints.find((c) => c.index === i);
      const cpRatio = cpObj
        ? Math.max(0, Math.min(1, (cpObj.x - course.startGateX) / span))
        : i / 4;
      const cx = trackX + trackW * cpRatio;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle =
        cpObj?.shattered && cpObj?.shatteredBot ? '#4ade80' : '#f8fafc';
      ctx.strokeStyle = THEME.outlineDark;
      ctx.lineWidth = 2;
      ctx.fillRect(-5, -5, 10, 10);
      ctx.strokeRect(-5, -5, 10, 10);
      ctx.restore();
    }

    // Finish marker
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(trackX + trackW, cy, 6.5, 0, Math.PI * 2);
    ctx.fill();

    // Bottom Runner icon (Magenta)
    const bx = trackX + trackW * botProg;
    ctx.fillStyle = '#e879f9';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(bx, cy + 4.5, 6.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Top Runner icon (Cyan)
    const tx = trackX + trackW * topProg;
    ctx.fillStyle = '#38bdf8';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(tx, cy - 4.5, 6.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Right: 1.5x Bonus Coins badge
    const pillW = 92;
    const pillH = Math.min(24, h - 6);
    const pillX = x + w - 12 - pillW;
    ctx.fillStyle = 'rgba(250, 204, 21, 0.2)';
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 1.6;
    roundedRectPath(ctx, pillX, cy - pillH / 2, pillW, pillH, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fde047';
    ctx.font = '900 12px "Fredoka", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('1.5x 🪙 DUAL', pillX + pillW / 2, cy + 0.5);

    ctx.restore();
    return;
  }

  // Real-time lead/deficit distance directly from world X progress using unified PIXELS_PER_METER (30px = 1m)
  const rawGapPx = warmup.active ? 0 : player.x - shadow.x;
  const gapMeters = Math.round(rawGapPx / PIXELS_PER_METER);
  const gapText =
    gapMeters > 0
      ? `+${gapMeters}m`
      : gapMeters < 0
      ? `${gapMeters}m`
      : '0m';
  const gapColor =
    gapMeters > 0
      ? '#34d399'
      : gapMeters < 0
      ? '#fb7185'
      : '#e0f2fe';
  const gapPillBg =
    gapMeters > 0
      ? 'rgba(16, 185, 129, 0.18)'
      : gapMeters < 0
      ? 'rgba(244, 63, 94, 0.2)'
      : 'rgba(56, 189, 248, 0.16)';

  const drawGapPill = (pillRightX: number, pillW: number) => {
    const pillH = Math.min(24, h - 6);
    const pillX = pillRightX - pillW;
    const pillY = cy - pillH / 2;
    ctx.save();
    ctx.fillStyle = gapPillBg;
    ctx.strokeStyle = gapColor;
    ctx.lineWidth = 1.6;
    roundedRectPath(ctx, pillX, pillY, pillW, pillH, 7);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = gapColor;
    ctx.font = '900 14px "Space Grotesk", "Fredoka", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(gapText, pillX + pillW / 2, cy + 0.5);
    ctx.restore();
  };

  if (gameMode === 'ENDLESS') {
    const leftPad = 220;
    const rightPad = 114;
    const trackX = x + leftPad;
    const trackW = Math.max(80, w - leftPad - rightPad);

    const speedBonusPct = Math.min(45, data.endlessTier * 5);
    ctx.fillStyle = '#facc15';
    ctx.font = '900 13px "Fredoka", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      speedBonusPct > 0
        ? `∞ ${data.endlessDistanceM}m · +${speedBonusPct}% SPD`
        : `∞ ${data.endlessDistanceM}m · CHUNK ${data.endlessChunksCleared}`,
      x + 14,
      cy,
    );

    // Unified real-time chunk progress inside current 5-chunk Speed-Up & Checkpoint cycle
    const chunkWidth = Math.max(1, getConfig('chunkWidth'));
    const pChunksFloat = warmup.active
      ? 0
      : Math.max(0, (player.x - course.startGateX) / chunkWidth);
    const sChunksFloat = warmup.active
      ? 0
      : Math.max(0, (shadow.x - course.startGateX) / chunkWidth);
    const cycleBase = Math.floor(pChunksFloat / 5) * 5;
    const pProg = Math.max(0, Math.min(1, (pChunksFloat - cycleBase) / 5));
    const sProg = Math.max(0, Math.min(1, (sChunksFloat - cycleBase) / 5));
    const filledSegs = Math.floor(pChunksFloat - cycleBase);

    const segGap = 6;
    const segW = (trackW - segGap * 4) / 5;
    for (let s = 0; s < 5; s++) {
      const sx = trackX + s * (segW + segGap);
      const filled = s < filledSegs;
      ctx.fillStyle = filled
        ? s === 4
          ? '#facc15'
          : '#38bdf8'
        : 'rgba(148, 163, 184, 0.24)';
      roundedRectPath(ctx, sx, cy - 5, Math.max(2, segW), 10, 3);
      ctx.fill();
    }

    // 5-Chunk Speed-Up & Checkpoint Gate diamond at cycle end
    ctx.save();
    ctx.translate(trackX + trackW, cy);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = THEME.outlineDark;
    ctx.lineWidth = 2;
    ctx.fillRect(-5.5, -5.5, 11, 11);
    ctx.strokeRect(-5.5, -5.5, 11, 11);
    ctx.restore();

    // Shadow Rival icon (exact synced 5-chunk window position)
    const sx = trackX + trackW * sProg;
    ctx.fillStyle = SHADOW_DIFFICULTY_META[shadow.difficulty].color;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx, cy + 4, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Player Runner icon (exact synced 5-chunk window position)
    const px = trackX + trackW * pProg;
    ctx.fillStyle = '#38bdf8';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(px, cy - 4, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    drawGapPill(x + w - 12, 90);
    ctx.restore();
    return;
  }

  // === 20-CHUNK RACE TRACK DIVIDER ===
  const span = Math.max(1, course.finishX - course.startGateX);
  const pProg = warmup.active
    ? 0
    : Math.max(0, Math.min(1, (player.x - course.startGateX) / span));
  const sProg = warmup.active
    ? 0
    : Math.max(0, Math.min(1, (shadow.x - course.startGateX) / span));

  const leftPad = 128;
  const rightPad = 114;
  const trackX = x + leftPad;
  const trackW = Math.max(80, w - leftPad - rightPad);

  ctx.fillStyle = '#7dd3fc';
  ctx.font = '900 13px "Fredoka", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('RACE TRACK', x + 14, cy);

  const segW = trackW / 4;
  for (let z = 0; z < 4; z++) {
    ctx.fillStyle = THEME.platformZones[z].top;
    ctx.globalAlpha = 0.28;
    ctx.fillRect(trackX + z * segW, cy - 4.5, segW - 2, 9);
  }
  ctx.globalAlpha = 1;

  ctx.fillStyle = '#38bdf8';
  if (trackW * pProg > 1) {
    roundedRectPath(ctx, trackX, cy - 3.5, trackW * pProg, 7, 3.5);
    ctx.fill();
  }

  // Checkpoint diamonds positioned at their exact course world ratios
  for (let i = 1; i <= 3; i++) {
    const cpObj = course.checkpoints.find((c) => c.index === i);
    const cpRatio = cpObj
      ? Math.max(0, Math.min(1, (cpObj.x - course.startGateX) / span))
      : i / 4;
    const cx = trackX + trackW * cpRatio;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = cpObj?.shattered ? '#4ade80' : '#f8fafc';
    ctx.strokeStyle = THEME.outlineDark;
    ctx.lineWidth = 2;
    ctx.fillRect(-5, -5, 10, 10);
    ctx.strokeRect(-5, -5, 10, 10);
    ctx.restore();
  }

  // Finish marker
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.arc(trackX + trackW, cy, 6.5, 0, Math.PI * 2);
  ctx.fill();

  // Shadow Rival icon (exact synced 0..100% race progress)
  const sx = trackX + trackW * sProg;
  ctx.fillStyle = SHADOW_DIFFICULTY_META[shadow.difficulty].color;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(sx, cy + 4, 6.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Player Runner icon (exact synced 0..100% race progress)
  const px = trackX + trackW * pProg;
  ctx.fillStyle = '#38bdf8';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(px, cy - 4, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  drawGapPill(x + w - 12, 90);
  ctx.restore();
}

function drawFinishedWaitingBanner(
  ctx: CanvasRenderingContext2D,
  vpW: number,
  vpH: number,
  accentColor: string,
  time: number,
) {
  ctx.save();
  const pop = 1 + Math.sin(time * 8) * 0.03;
  ctx.translate(vpW / 2, vpH * 0.34);
  ctx.scale(pop, pop);
  ctx.fillStyle = 'rgba(14, 12, 34, 0.9)';
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 3.5;
  ctx.shadowColor = accentColor;
  ctx.shadowBlur = 16;
  roundedRectPath(ctx, -185, -24, 370, 48, 14);
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#fde047';
  ctx.font = '900 16px "Fredoka", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('★ FINISHED! WAITING FOR TWIN...', 0, 1);
  ctx.restore();
}

export function renderSplitBrainScene(
  ctx: CanvasRenderingContext2D,
  data: RenderContextData,
) {
  const {
    canvasWidth: W,
    canvasHeight: H,
    splitScreen,
    gameMode,
    course,
    brainShift,
    time,
    dual,
    accessibility,
  } = data;

  const hc = accessibility.highContrast;
  const motionLevel = accessibility.reducedMotion;

  ctx.clearRect(0, 0, W, H);

  const chunkWidth = getConfig('chunkWidth');
  const isEndless = gameMode === 'ENDLESS';
  const isDual = gameMode === 'DUAL' && Boolean(dual?.active);
  const effectiveSplit = isDual ? true : splitScreen;

  const playerZoneFloat = isEndless
    ? Math.max(0, (data.player.x - course.startGateX) / (chunkWidth * 5))
    : Math.max(
        0,
        Math.min(
          3,
          ((data.player.x - course.startGateX) /
            Math.max(1, course.totalLength)) *
            3.6,
        ),
      );
  const bottomX = isDual && dual ? dual.player2.x : data.shadow.x;
  const shadowZoneFloat = isEndless
    ? Math.max(0, (bottomX - course.startGateX) / (chunkWidth * 5))
    : Math.max(
        0,
        Math.min(
          3,
          ((bottomX - course.startGateX) / Math.max(1, course.totalLength)) *
            3.6,
        ),
      );

  const dividerH = isDual ? 38 : 34;
  const topH = isDual
    ? Math.floor((H - dividerH) / 2)
    : effectiveSplit
    ? Math.round(H * 0.575)
    : H;
  const botY = topH + dividerH;
  const botH = Math.max(0, H - botY);

  // === TOP (OR FULLSCREEN) VIEWPORT: LIVE PLAYER ===
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, W, topH);
  ctx.clip();

  drawZoneBackground(
    ctx,
    data.assets,
    W,
    topH,
    data.playerCamera.x,
    playerZoneFloat,
    isEndless,
    false,
    hc,
  );

  const topCamY = isDual
    ? data.playerCamera.y - (topH - 360) * 0.46 + 44
    : data.playerCamera.y - (topH - 420) * 0.48;
  drawCourseWorld(
    ctx,
    data,
    data.playerCamera.x + data.shakeOffset.x,
    topCamY + data.shakeOffset.y,
    W,
    topH,
    isDual ? data.playerCamera.zoom * 0.9 : data.playerCamera.zoom,
    false,
    false,
  );

  // Subtle directional screen-edge tinting & peripheral cues for active shifts (respecting Reduced Motion)
  if (brainShift.modeBlend < 0.99 && brainShift.prevMode !== brainShift.current) {
    drawActiveShiftEdgeEffects(
      ctx,
      brainShift.prevMode,
      1 - brainShift.modeBlend,
      W,
      topH,
      time,
      motionLevel,
    );
  }
  drawActiveShiftEdgeEffects(
    ctx,
    brainShift.current,
    brainShift.modeBlend,
    W,
    topH,
    time,
    motionLevel,
  );

  // Additional golden speed lines in HYPER-FOCUS, Zone 4, or Endless Tier 2+ (respecting Reduced Motion)
  const inZone4 = isEndless
    ? Math.floor(playerZoneFloat) % 4 === 3 || data.endlessTier >= 1
    : playerZoneFloat >= 2.6;
  if (
    motionLevel !== 'OFF' &&
    brainShift.current !== 'TURBO_SPEED' &&
    (data.player.activePowerUp === 'HYPER_FOCUS' || inZone4)
  ) {
    drawSpeedLines(
      ctx,
      W,
      topH,
      time,
      '#fef08a',
      motionLevel === 'REDUCED' ? 0.24 : 0.72,
    );
  }

  // Screen-edge mode border during Brain Shift 1.5s warning countdown (static when Reduced/Off to prevent strobes)
  if (brainShift.incoming && brainShift.warningRemaining > 0) {
    const meta = BRAIN_SHIFT_META[brainShift.incoming];
    const pulse =
      motionLevel === 'ON'
        ? 0.26 + 0.22 * Math.sin(time * 18)
        : motionLevel === 'REDUCED'
        ? 0.28
        : 0.32;
    ctx.strokeStyle = hc ? '#ffffff' : meta.color;
    ctx.lineWidth = motionLevel === 'ON' ? 9 : 6;
    ctx.globalAlpha = pulse;
    ctx.strokeRect(4.5, 4.5, W - 9, topH - 9);
    ctx.globalAlpha = 1;
  } else if (brainShift.current !== 'NORMAL') {
    const meta = BRAIN_SHIFT_META[brainShift.current];
    ctx.strokeStyle = hc ? '#ffffff' : meta.color;
    ctx.lineWidth = 4;
    ctx.globalAlpha = (hc ? 0.55 : 0.28) * brainShift.modeBlend;
    ctx.strokeRect(2, 2, W - 4, topH - 4);
    ctx.globalAlpha = 1;
  }

  if (brainShift.flashAlpha > 0.01 && motionLevel !== 'OFF') {
    ctx.fillStyle = BRAIN_SHIFT_META[brainShift.current].color;
    ctx.globalAlpha =
      brainShift.flashAlpha * (motionLevel === 'REDUCED' ? 0.07 : 0.26);
    ctx.fillRect(0, 0, W, topH);
    ctx.globalAlpha = 1;
  }

  // Active Power-Up & Persistent Phase Shield pills inside top-left of viewport (strictly above touch zones!)
  let pillY = effectiveSplit ? 12 : 42;
  if (isDual && dual) {
    const topBadgeText = dual.isTouch
      ? '● TOP • L-DECK · L-BRAIN'
      : '● TOP • WASD · L-BRAIN';
    ctx.save();
    ctx.fillStyle = 'rgba(12, 20, 46, 0.88)';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    roundedRectPath(ctx, 14, pillY, 178, 24, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#7dd3fc';
    ctx.font = '900 11px "Fredoka", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(topBadgeText, 23, pillY + 12.5);
    ctx.restore();
    pillY += 30;
  }
  if (data.player.activePowerUp && data.player.activePowerUp !== 'PHASE_SHIELD') {
    const pm = POWERUP_META[data.player.activePowerUp];
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
    ctx.strokeStyle = pm.color;
    ctx.lineWidth = 2.5;
    roundedRectPath(ctx, 14, pillY, 172, 28, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = pm.color;
    ctx.font = '800 12px "Fredoka", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const secLabel = `${Math.max(0, data.player.powerUpTimer).toFixed(1)}s`;
    ctx.fillText(
      `${pm.symbol} ${pm.label.toUpperCase()} ${secLabel}`,
      24,
      pillY + 14,
    );
    ctx.restore();
    pillY += 34;
  }
  if (data.player.hasPhaseShield) {
    const pm = POWERUP_META.PHASE_SHIELD;
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
    ctx.strokeStyle = pm.color;
    ctx.lineWidth = 2.5;
    roundedRectPath(ctx, 14, pillY, 152, 26, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e9d5ff';
    ctx.font = '800 11px "Fredoka", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${pm.symbol} PHASE SHIELD READY`, 24, pillY + 13);
    ctx.restore();
  }

  // Bold Endless Escalation Milestone Callout Banner (auto-dismisses cleanly)
  if (data.milestoneBanner && data.milestoneBanner.timer > 0) {
    const mb = data.milestoneBanner;
    const alpha = Math.min(1, mb.timer * 2.5);
    const pop = 1 + Math.sin(time * 22) * 0.03;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(W / 2, splitScreen ? 46 : 68);
    ctx.scale(pop, pop);
    ctx.fillStyle = 'rgba(18, 14, 36, 0.92)';
    ctx.strokeStyle = mb.color;
    ctx.lineWidth = 3.5;
    roundedRectPath(ctx, -195, -26, 390, 52, 14);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = mb.color;
    ctx.font = '900 17px "Fredoka", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(mb.title, 0, -7);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 11px "Fredoka", sans-serif';
    ctx.fillText(mb.subtitle, 0, 12);
    ctx.restore();
  }

  if (isDual && dual && dual.topFinished && !dual.botFinished) {
    drawFinishedWaitingBanner(ctx, W, topH, '#38bdf8', time);
  }

  // Fullscreen compact progress bar docked cleanly at top edge
  if (!effectiveSplit) {
    drawProgressTrackBar(ctx, 0, 0, W, 32, data);
  }

  ctx.restore();

  // === SPLIT-SCREEN DIVIDER & BOTTOM VIEWPORT: LIVE BRAIN SHADOW OR DUAL BOTTOM RUNNER ===
  if (effectiveSplit && botH > 20) {
    drawProgressTrackBar(ctx, 0, topH, W, dividerH, data);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, botY, W, botH);
    ctx.clip();
    ctx.translate(0, botY);

    if (isDual && dual) {
      drawZoneBackground(
        ctx,
        data.assets,
        W,
        botH,
        dual.player2Camera.x,
        shadowZoneFloat,
        false,
        false,
        hc,
      );

      const botCamY = dual.player2Camera.y - (botH - 360) * 0.46 + 44;
      drawCourseWorld(
        ctx,
        data,
        dual.player2Camera.x + data.shakeOffset.x,
        botCamY + data.shakeOffset.y,
        W,
        botH,
        dual.player2Camera.zoom * 0.9,
        false,
        true,
      );

      // Matching Brain Shift directional edge cues on Bottom Runner's live viewport
      if (
        brainShift.modeBlend < 0.99 &&
        brainShift.prevMode !== brainShift.current
      ) {
        drawActiveShiftEdgeEffects(
          ctx,
          brainShift.prevMode,
          1 - brainShift.modeBlend,
          W,
          botH,
          time,
          motionLevel,
        );
      }
      drawActiveShiftEdgeEffects(
        ctx,
        brainShift.current,
        brainShift.modeBlend,
        W,
        botH,
        time,
        motionLevel,
      );

      if (brainShift.incoming && brainShift.warningRemaining > 0) {
        const meta = BRAIN_SHIFT_META[brainShift.incoming];
        const pulse =
          motionLevel === 'ON'
            ? 0.24 + 0.2 * Math.sin(time * 18)
            : 0.28;
        ctx.strokeStyle = hc ? '#ffffff' : meta.color;
        ctx.lineWidth = motionLevel === 'ON' ? 8 : 5;
        ctx.globalAlpha = pulse;
        ctx.strokeRect(4, 4, W - 8, botH - 8);
        ctx.globalAlpha = 1;
      } else {
        // Subtle vibrant magenta-violet perimeter accent to distinguish Bottom viewport at a glance
        ctx.strokeStyle = hc
          ? 'rgba(253, 224, 71, 0.55)'
          : 'rgba(232, 121, 249, 0.35)';
        ctx.lineWidth = 4;
        ctx.strokeRect(2, 2, W - 4, botH - 4);
      }

      if (brainShift.flashAlpha > 0.01 && motionLevel !== 'OFF') {
        ctx.fillStyle = BRAIN_SHIFT_META[brainShift.current].color;
        ctx.globalAlpha =
          brainShift.flashAlpha * (motionLevel === 'REDUCED' ? 0.06 : 0.24);
        ctx.fillRect(0, 0, W, botH);
        ctx.globalAlpha = 1;
      }

      // Bottom Runner badge + Power-up pills in top-left of Bottom viewport
      let botPillY = 12;
      const botBadgeText = dual.isTouch
        ? '◆ BOT • R-DECK · R-BRAIN'
        : '◆ BOT • ARROWS · R-BRAIN';
      ctx.save();
      ctx.fillStyle = 'rgba(36, 12, 54, 0.9)';
      ctx.strokeStyle = '#e879f9';
      ctx.lineWidth = 2;
      roundedRectPath(ctx, 14, botPillY, 188, 24, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f0abfc';
      ctx.font = '900 11px "Fredoka", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(botBadgeText, 23, botPillY + 12.5);
      ctx.restore();
      botPillY += 30;

      if (
        dual.player2.activePowerUp &&
        dual.player2.activePowerUp !== 'PHASE_SHIELD'
      ) {
        const pm = POWERUP_META[dual.player2.activePowerUp];
        ctx.save();
        ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
        ctx.strokeStyle = pm.color;
        ctx.lineWidth = 2.5;
        roundedRectPath(ctx, 14, botPillY, 172, 26, 10);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = pm.color;
        ctx.font = '800 11px "Fredoka", sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          `${pm.symbol} ${pm.label.toUpperCase()} ${Math.max(0, dual.player2.powerUpTimer).toFixed(1)}s`,
          24,
          botPillY + 13,
        );
        ctx.restore();
        botPillY += 32;
      }
      if (dual.player2.hasPhaseShield) {
        const pm = POWERUP_META.PHASE_SHIELD;
        ctx.save();
        ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
        ctx.strokeStyle = pm.color;
        ctx.lineWidth = 2.5;
        roundedRectPath(ctx, 14, botPillY, 152, 24, 10);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#e9d5ff';
        ctx.font = '800 10.5px "Fredoka", sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${pm.symbol} PHASE SHIELD READY`, 24, botPillY + 12);
        ctx.restore();
      }

      if (dual.botFinished && !dual.topFinished) {
        drawFinishedWaitingBanner(ctx, W, botH, '#e879f9', time);
      }
    } else {
      drawZoneBackground(
        ctx,
        data.assets,
        W,
        botH,
        data.shadowCamera.x,
        shadowZoneFloat,
        isEndless,
        true,
        hc,
      );

      const botCamY = data.shadowCamera.y - (botH - 360) * 0.45 + 56;
      drawCourseWorld(
        ctx,
        data,
        data.shadowCamera.x,
        botCamY,
        W,
        botH,
        0.86,
        true,
        false,
      );

      // Subtle holographic scanlines on Brain Shadow viewport
      ctx.fillStyle = 'rgba(56, 189, 248, 0.05)';
      for (let sy = 0; sy < botH; sy += 6) {
        ctx.fillRect(0, sy, W, 2);
      }

      // Compact, non-intrusive Shadow Tier Badge in top-left of Shadow viewport
      const diffMeta = SHADOW_DIFFICULTY_META[data.shadow.difficulty];
      const badgeLabel = data.shadow.isGhostReplay
        ? `◈ PB GHOST • ${diffMeta.label}`
        : `◈ SHADOW • ${diffMeta.label}`;
      ctx.save();
      ctx.fillStyle = 'rgba(15, 12, 36, 0.86)';
      ctx.strokeStyle = diffMeta.color;
      ctx.lineWidth = 2;
      roundedRectPath(ctx, 12, 10, 168, 24, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = diffMeta.color;
      ctx.font = '800 11px "Fredoka", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(badgeLabel, 22, 22);
      ctx.restore();
    }

    ctx.restore();
  }
}
