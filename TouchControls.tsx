import React, {useEffect, useRef, useState} from 'react';
import {BrainShiftMode} from './constants';

export interface TouchState {
  stickX: number;
  stickY: number;
  stickActive: boolean;
  held: Record<string, boolean>;
  taps: Record<string, number>;
  usingTouch: boolean;
}

const isCoarsePointer = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(pointer: coarse)').matches ?? false);

export const createTouchState = (
  usingTouch = isCoarsePointer(),
): TouchState => ({
  stickX: 0,
  stickY: 0,
  stickActive: false,
  held: {},
  taps: {},
  usingTouch,
});

export function shapeAxis(raw: number, deadZone = 0.15, expo = 1.5): number {
  const a = Math.abs(raw);
  if (a <= deadZone) return 0;
  return (
    Math.sign(raw) *
    Math.pow(Math.min(1, (a - deadZone) / (1 - deadZone)), expo)
  );
}

export function approach(
  current: number,
  target: number,
  rate: number,
  dt: number,
): number {
  return current + (target - current) * (1 - Math.exp(-rate * dt));
}

export function useTouchMode(
  touch: React.MutableRefObject<TouchState>,
): boolean {
  const [showTouchControls, setShowTouchControls] = useState(isCoarsePointer);

  useEffect(() => {
    touch.current.usingTouch = isCoarsePointer();
    let deferredTouch: boolean | null = null;
    let flushTimer = 0;

    const clearDeferred = () => {
      deferredTouch = null;
      if (flushTimer) {
        window.clearTimeout(flushTimer);
        flushTimer = 0;
      }
    };

    const clearActiveTouches = () => {
      Object.assign(touch.current, {
        stickX: 0,
        stickY: 0,
        stickActive: false,
        held: {},
        taps: {},
      });
    };

    const onPointerDown = (e: PointerEvent) => {
      const isTouch = e.pointerType === 'touch' || e.pointerType === 'pen';
      touch.current.usingTouch = isTouch;
      if (!isTouch) clearActiveTouches();
      const inModal = (e.target as Element | null)?.closest?.(
        '[data-playground-modal="true"], [data-overlay-container], dialog, [role="dialog"]',
      );
      if (inModal) {
        if (flushTimer) {
          window.clearTimeout(flushTimer);
          flushTimer = 0;
        }
        deferredTouch = isTouch;
        return;
      }
      clearDeferred();
      setShowTouchControls(isTouch);
    };

    const flushNow = () => {
      if (deferredTouch === null) return;
      const next = deferredTouch;
      clearDeferred();
      if (!next) clearActiveTouches();
      setShowTouchControls(next);
    };

    const scheduleFallbackFlush = () => {
      if (deferredTouch === null) return;
      if (flushTimer) window.clearTimeout(flushTimer);
      flushTimer = window.setTimeout(flushNow, 120);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (
        e.isComposing ||
        e.keyCode === 229 ||
        el?.isContentEditable ||
        el?.closest?.('input, textarea, select')
      ) {
        return;
      }
      if (
        e.key === 'Unidentified' ||
        e.key.startsWith('AudioVolume') ||
        e.key.startsWith('Media')
      ) {
        return;
      }
      clearDeferred();
      touch.current.usingTouch = false;
      clearActiveTouches();
      setShowTouchControls(false);
    };

    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('click', flushNow, false);
    window.addEventListener('pointerup', scheduleFallbackFlush, true);
    window.addEventListener('pointercancel', scheduleFallbackFlush, true);
    window.addEventListener('blur', flushNow);
    window.addEventListener('keydown', onKeyDown, true);

    return () => {
      clearDeferred();
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('click', flushNow, false);
      window.removeEventListener('pointerup', scheduleFallbackFlush, true);
      window.removeEventListener('pointercancel', scheduleFallbackFlush, true);
      window.removeEventListener('blur', flushNow);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [touch]);

  return showTouchControls;
}

export function useTouchReset(
  touch: React.MutableRefObject<TouchState>,
  resetKey?: unknown,
  showTouchControls?: boolean,
  isGameMenuOpen?: boolean,
) {
  useEffect(() => {
    touch.current = createTouchState(touch.current.usingTouch);
  }, [touch, resetKey, isGameMenuOpen]);

  useEffect(() => {
    if (showTouchControls === false) {
      touch.current = createTouchState(touch.current.usingTouch);
    }
  }, [touch, showTouchControls]);

  useEffect(() => {
    const reset = () => {
      touch.current = createTouchState(touch.current.usingTouch);
    };
    const onVisibility = () => {
      if (document.hidden) reset();
    };
    window.addEventListener('blur', reset);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('blur', reset);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [touch]);
}

const applyPressedVisual = (
  el: HTMLElement,
  pressed: boolean,
  highContrast = false,
) => {
  el.style.opacity = pressed ? (highContrast ? '1' : '0.92') : '';
  el.style.transform = pressed ? 'scale(0.92)' : '';
};

export function HoldButton({
  touch,
  name,
  highContrast = false,
  className = '',
  children,
}: {
  touch: React.MutableRefObject<TouchState>;
  name: string;
  highContrast?: boolean;
  className?: string;
  children?: React.ReactNode;
}) {
  const pointerId = useRef<number | null>(null);

  useEffect(
    () => () => {
      touch.current.held[name] = false;
    },
    [touch, name],
  );

  const release = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerId !== pointerId.current) return;
    pointerId.current = null;
    touch.current.held[name] = false;
    applyPressedVisual(e.currentTarget, false, highContrast);
  };

  return (
    <button
      type="button"
      className={`touch-none select-none pointer-events-auto ${
        highContrast ? 'opacity-95' : 'opacity-65'
      } transition-transform duration-75 ${className}`}
      style={{WebkitTouchCallout: 'none'}}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        e.stopPropagation();
        pointerId.current = e.pointerId;
        if (e.currentTarget.isConnected) {
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {}
        }
        touch.current.held[name] = true;
        touch.current.taps[name] = (touch.current.taps[name] ?? 0) + 1;
        applyPressedVisual(e.currentTarget, true, highContrast);
        try {
          navigator.vibrate?.(8);
        } catch {}
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}>
      {children}
    </button>
  );
}

export function TapButton({
  touch,
  name,
  highContrast = false,
  className = '',
  children,
}: {
  touch: React.MutableRefObject<TouchState>;
  name: string;
  highContrast?: boolean;
  className?: string;
  children?: React.ReactNode;
}) {
  const unpress = (e: React.PointerEvent<HTMLButtonElement>) =>
    applyPressedVisual(e.currentTarget, false, highContrast);

  return (
    <button
      type="button"
      className={`touch-none select-none pointer-events-auto ${
        highContrast ? 'opacity-95' : 'opacity-65'
      } transition-transform duration-75 ${className}`}
      style={{WebkitTouchCallout: 'none'}}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        e.stopPropagation();
        if (e.currentTarget.isConnected) {
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {}
        }
        touch.current.taps[name] = (touch.current.taps[name] ?? 0) + 1;
        applyPressedVisual(e.currentTarget, true, highContrast);
        try {
          navigator.vibrate?.(10);
        } catch {}
      }}
      onPointerUp={unpress}
      onPointerCancel={unpress}
      onLostPointerCapture={unpress}>
      {children}
    </button>
  );
}

export function SplitBrainTouchOverlay({
  touch,
  brainShift,
  jetSpringActive,
  isAirborne = false,
  highContrast = false,
  colorblindTelegraphs = true,
}: {
  touch: React.MutableRefObject<TouchState>;
  brainShift: BrainShiftMode;
  jetSpringActive: boolean;
  isAirborne?: boolean;
  highContrast?: boolean;
  colorblindTelegraphs?: boolean;
}) {
  const isInverted = brainShift === 'INVERTED';
  const showSwapGlyph = isInverted && (colorblindTelegraphs || highContrast);

  return (
    <div className="absolute inset-0 z-30 pointer-events-none">
      {/* Left Thumb Cluster: Red LEFT & Blue RIGHT (mutually exclusive holds; physically swap during INVERTED!) */}
      <div
        className={`absolute left-8 flex items-end gap-3 max-w-[calc(50%-40px)] ${
          isInverted ? 'flex-row-reverse' : 'flex-row'
        }`}
        style={{bottom: 'calc(28px + env(safe-area-inset-bottom, 0px))'}}>
        <HoldButton
          touch={touch}
          name="left"
          highContrast={highContrast}
          className={`min-w-[48px] min-h-[48px] w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-2xl font-black shadow-lg flex flex-col items-center justify-center shrink-0 ${
            highContrast
              ? 'border-[3px] border-white bg-black text-white ring-2 ring-black shadow-[0_0_0_2px_#000]'
              : isInverted
              ? 'border-2 border-fuchsia-300 bg-rose-600/85 text-white ring-2 ring-fuchsia-400/70'
              : 'border-2 border-rose-200 bg-rose-600/75 text-white'
          }`}>
          <span className="text-lg leading-none">
            {showSwapGlyph ? '⇄ ◀' : isInverted ? '⇄' : '◀'}
          </span>
          <span className="text-[10px] tracking-wider mt-0.5">LEFT</span>
        </HoldButton>
        <HoldButton
          touch={touch}
          name="right"
          highContrast={highContrast}
          className={`min-w-[48px] min-h-[48px] w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-2xl font-black shadow-lg flex flex-col items-center justify-center shrink-0 ${
            highContrast
              ? 'border-[3px] border-white bg-black text-yellow-300 ring-2 ring-black shadow-[0_0_0_2px_#000]'
              : isInverted
              ? 'border-2 border-fuchsia-300 bg-blue-600/85 text-white ring-2 ring-fuchsia-400/70'
              : 'border-2 border-sky-200 bg-blue-600/75 text-white'
          }`}>
          <span className="text-lg leading-none">
            {showSwapGlyph ? '▶ ⇄' : isInverted ? '⇄' : '▶'}
          </span>
          <span className="text-[10px] tracking-wider mt-0.5">RIGHT</span>
        </HoldButton>
      </div>

      {/* Right Thumb Cluster: Yellow SLIDE/DIVE (sole right HoldButton) & Green JUMP (TapButton) */}
      <div
        className="absolute right-8 flex flex-wrap justify-end items-end gap-3 max-w-[calc(50%-40px)]"
        style={{bottom: 'calc(28px + env(safe-area-inset-bottom, 0px))'}}>
        <HoldButton
          touch={touch}
          name="slide"
          highContrast={highContrast}
          className={`min-w-[48px] min-h-[48px] w-14 h-14 sm:w-16 sm:h-16 rounded-2xl font-black shadow-lg flex flex-col items-center justify-center shrink-0 ${
            highContrast
              ? 'border-[3px] border-black bg-yellow-300 text-black ring-2 ring-white shadow-[0_0_0_2px_#fff]'
              : 'border-2 border-amber-200 bg-amber-500/80 text-slate-950'
          }`}>
          <span className="text-base leading-none">▼</span>
          <span className="text-[10px] tracking-wider mt-0.5">
            {isAirborne ? 'DIVE' : 'SLIDE'}
          </span>
        </HoldButton>
        <TapButton
          touch={touch}
          name="jump"
          highContrast={highContrast}
          className={`min-w-[48px] min-h-[48px] w-16 h-16 sm:w-20 sm:h-20 rounded-full font-black shadow-xl flex flex-col items-center justify-center shrink-0 ${
            highContrast
              ? 'border-[3px] border-black bg-white text-black ring-2 ring-white shadow-[0_0_0_2px_#000]'
              : jetSpringActive
              ? 'border-2 border-lime-100 bg-emerald-400/90 text-slate-950 ring-4 ring-lime-300/70'
              : 'border-2 border-emerald-100 bg-emerald-500/80 text-slate-950'
          }`}>
          <span className="text-xl leading-none">▲</span>
          <span className="text-[10px] tracking-wider mt-0.5">
            {jetSpringActive ? 'JET' : 'JUMP'}
          </span>
        </TapButton>
      </div>
    </div>
  );
}

/**
 * Dual-Control (1P) Multi-Touch Overlay:
 * - Left Touch Deck (left-8, cyan/gold): controls Top Runner (L-BRAIN)
 * - Right Touch Deck (right-8, magenta-violet): controls Bottom Runner (R-BRAIN)
 * Strictly <= 2 compact >=48px controls per thumb (1 HoldButton + 1 TapButton),
 * full independent pointerId tracking, safe edge insets (>=32px L/R, >=28px bottom).
 */
export function DualControlTouchOverlay({
  touch,
  brainShift,
  topJetSpringActive,
  botJetSpringActive,
  topAirborne = false,
  botAirborne = false,
  highContrast = false,
  colorblindTelegraphs = true,
}: {
  touch: React.MutableRefObject<TouchState>;
  brainShift: BrainShiftMode;
  topJetSpringActive: boolean;
  botJetSpringActive: boolean;
  topAirborne?: boolean;
  botAirborne?: boolean;
  highContrast?: boolean;
  colorblindTelegraphs?: boolean;
}) {
  const isInverted = brainShift === 'INVERTED';
  const showSwapGlyph = isInverted && (colorblindTelegraphs || highContrast);

  return (
    <div className="absolute inset-0 z-30 pointer-events-none">
      {/* Left Touch Deck -> TOP RUNNER (L-BRAIN) */}
      <div
        className="absolute left-8 flex flex-col items-start gap-1.5 max-w-[calc(50%-40px)]"
        style={{bottom: 'calc(28px + env(safe-area-inset-bottom, 0px))'}}>
        <span
          className={`px-2 py-0.5 rounded-full text-[9px] font-black tracking-wider uppercase ${
            highContrast
              ? 'bg-black border-2 border-white text-white'
              : 'bg-[#0f172a]/80 border border-sky-300/80 text-sky-200'
          }`}>
          TOP · L-BRAIN {showSwapGlyph ? '⇄' : ''}
        </span>
        <div
          className={`flex items-end gap-2.5 ${
            isInverted ? 'flex-row-reverse' : 'flex-row'
          }`}>
          <HoldButton
            touch={touch}
            name="dualTopSlide"
            highContrast={highContrast}
            className={`min-w-[48px] min-h-[48px] w-14 h-14 sm:w-16 sm:h-16 rounded-2xl font-black shadow-lg flex flex-col items-center justify-center shrink-0 ${
              highContrast
                ? 'border-[3px] border-black bg-yellow-300 text-black ring-2 ring-white'
                : isInverted
                ? 'border-2 border-fuchsia-300 bg-amber-500/85 text-slate-950 ring-2 ring-fuchsia-400/70'
                : 'border-2 border-sky-200 bg-amber-400/85 text-slate-950'
            }`}>
            <span className="text-base leading-none">
              {showSwapGlyph ? '⇄ ▼' : isInverted ? '⇄' : '▼'}
            </span>
            <span className="text-[10px] tracking-wider mt-0.5">
              {topAirborne ? 'DIVE' : 'SLIDE'}
            </span>
          </HoldButton>
          <TapButton
            touch={touch}
            name="dualTopJump"
            highContrast={highContrast}
            className={`min-w-[48px] min-h-[48px] w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-full font-black shadow-xl flex flex-col items-center justify-center shrink-0 ${
              highContrast
                ? 'border-[3px] border-black bg-white text-black ring-2 ring-white'
                : topJetSpringActive
                ? 'border-2 border-amber-100 bg-sky-300/95 text-slate-950 ring-4 ring-amber-300/80'
                : isInverted
                ? 'border-2 border-fuchsia-200 bg-sky-500/85 text-white ring-2 ring-fuchsia-400/70'
                : 'border-2 border-sky-100 bg-sky-500/85 text-white'
            }`}>
            <span className="text-xl leading-none">▲</span>
            <span className="text-[10px] tracking-wider mt-0.5">
              {topJetSpringActive ? 'JET' : 'JUMP'}
            </span>
          </TapButton>
        </div>
      </div>

      {/* Right Touch Deck -> BOTTOM RUNNER (R-BRAIN) */}
      <div
        className="absolute right-8 flex flex-col items-end gap-1.5 max-w-[calc(50%-40px)]"
        style={{bottom: 'calc(28px + env(safe-area-inset-bottom, 0px))'}}>
        <span
          className={`px-2 py-0.5 rounded-full text-[9px] font-black tracking-wider uppercase ${
            highContrast
              ? 'bg-black border-2 border-yellow-300 text-yellow-300'
              : 'bg-[#1f0c33]/85 border border-fuchsia-300/80 text-fuchsia-200'
          }`}>
          BOT · R-BRAIN {showSwapGlyph ? '⇄' : ''}
        </span>
        <div
          className={`flex items-end justify-end gap-2.5 ${
            isInverted ? 'flex-row-reverse' : 'flex-row'
          }`}>
          <HoldButton
            touch={touch}
            name="dualBotSlide"
            highContrast={highContrast}
            className={`min-w-[48px] min-h-[48px] w-14 h-14 sm:w-16 sm:h-16 rounded-2xl font-black shadow-lg flex flex-col items-center justify-center shrink-0 ${
              highContrast
                ? 'border-[3px] border-black bg-yellow-300 text-black ring-2 ring-white'
                : isInverted
                ? 'border-2 border-sky-200 bg-amber-500/85 text-slate-950 ring-2 ring-fuchsia-400/70'
                : 'border-2 border-fuchsia-200 bg-amber-400/85 text-slate-950'
            }`}>
            <span className="text-base leading-none">
              {showSwapGlyph ? '⇄ ▼' : isInverted ? '⇄' : '▼'}
            </span>
            <span className="text-[10px] tracking-wider mt-0.5">
              {botAirborne ? 'DIVE' : 'SLIDE'}
            </span>
          </HoldButton>
          <TapButton
            touch={touch}
            name="dualBotJump"
            highContrast={highContrast}
            className={`min-w-[48px] min-h-[48px] w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-full font-black shadow-xl flex flex-col items-center justify-center shrink-0 ${
              highContrast
                ? 'border-[3px] border-white bg-black text-yellow-300 ring-2 ring-black'
                : botJetSpringActive
                ? 'border-2 border-amber-100 bg-fuchsia-400/95 text-slate-950 ring-4 ring-amber-300/80'
                : isInverted
                ? 'border-2 border-sky-200 bg-fuchsia-600/85 text-white ring-2 ring-sky-300/70'
                : 'border-2 border-fuchsia-100 bg-fuchsia-600/85 text-white'
            }`}>
            <span className="text-xl leading-none">▲</span>
            <span className="text-[10px] tracking-wider mt-0.5">
              {botJetSpringActive ? 'JET' : 'JUMP'}
            </span>
          </TapButton>
        </div>
      </div>
    </div>
  );
}
