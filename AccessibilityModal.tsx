import {Shield, Volume2, VolumeX, X, Zap} from 'lucide-react';
import React from 'react';
import {
  BrainShiftMode,
  GAME_SPEED_OPTIONS,
  GameSpeedAssist,
  ScreenShakeLevel,
} from './constants';
import {gameAudio, MenuOverlay} from './utils/helper';

/**
 * Universal Accessibility Icon (crisp figure-in-circle SVG) for Title Screen,
 * Pause Menu, and Accessibility Panel header.
 */
export function AccessibilityIcon({
  size = 18,
  className = '',
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <circle cx="12" cy="7.2" r="1.4" fill="currentColor" stroke="none" />
      <path d="M7.5 10.6h9" />
      <path d="M12 10.6v3.6" />
      <path d="M12 14.2 9.4 18.2" />
      <path d="M12 14.2 14.6 18.2" />
    </svg>
  );
}

/**
 * Unmistakable colorblind-safe geometric SVG icons for every Brain Shift & Hazard.
 */
export function BrainShiftGlyph({
  mode,
  size = 15,
}: {
  mode: BrainShiftMode;
  size?: number;
}) {
  if (mode === 'LOW_GRAVITY') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true">
        <path d="M6 12l6-6 6 6" />
        <path d="M6 19l6-6 6 6" />
      </svg>
    );
  }
  if (mode === 'TURBO_SPEED') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true">
        <path d="M13 2L4 14h7l-1 8 10-12h-7l0-8z" />
      </svg>
    );
  }
  if (mode === 'INVERTED') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true">
        <path d="M4 8h15" />
        <path d="M15 4l4 4-4 4" />
        <path d="M20 16H5" />
        <path d="M9 12l-4 4 4 4" />
      </svg>
    );
  }
  // NORMAL: balanced target circle
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      aria-hidden="true">
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="3" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function HazardWarningIcon({size = 15}: {size?: number}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true">
      <path
        d="M12 3L2.5 20h19L12 3z"
        fill="#facc15"
        stroke="#0f172a"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path
        d="M12 9v5.2"
        stroke="#0f172a"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <circle cx="12" cy="17.2" r="1.3" fill="#0f172a" />
    </svg>
  );
}

export interface AccessibilityModalProps {
  isOpen: boolean;
  onClose: () => void;
  highContrast: boolean;
  colorblindTelegraphs: boolean;
  screenShake: ScreenShakeLevel;
  gameSpeedAssist: GameSpeedAssist;
  generousAssists: boolean;
  musicVolume: number;
  sfxVolume: number;
  musicMuted: boolean;
  sfxMuted: boolean;
  onToggleHighContrast: () => void;
  onToggleColorblindTelegraphs: () => void;
  onScreenShakeChange: (level: ScreenShakeLevel) => void;
  onGameSpeedAssistChange: (speed: GameSpeedAssist) => void;
  onToggleGenerousAssists: () => void;
  onMusicVolumeChange: (vol: number) => void;
  onSfxVolumeChange: (vol: number) => void;
  onToggleMasterMute: () => void;
  zIndex?: number;
}

const MOTION_OPTIONS: {
  value: ScreenShakeLevel;
  label: string;
  desc: string;
}[] = [
  {value: 'ON', label: 'FULL', desc: '100% shake & effects'},
  {value: 'REDUCED', label: 'REDUCED', desc: '30% gentle · no strobes'},
  {value: 'OFF', label: 'OFF', desc: '0% shake & flashes'},
];

export function AccessibilityModal({
  isOpen,
  onClose,
  highContrast,
  colorblindTelegraphs,
  screenShake,
  gameSpeedAssist,
  generousAssists,
  musicVolume,
  sfxVolume,
  musicMuted,
  sfxMuted,
  onToggleHighContrast,
  onToggleColorblindTelegraphs,
  onScreenShakeChange,
  onGameSpeedAssistChange,
  onToggleGenerousAssists,
  onMusicVolumeChange,
  onSfxVolumeChange,
  onToggleMasterMute,
  zIndex = 62,
}: AccessibilityModalProps) {
  if (!isOpen) return null;

  const musicPct = Math.round((musicMuted ? 0 : musicVolume) * 100);
  const sfxPct = Math.round((sfxMuted ? 0 : sfxVolume) * 100);
  const isMasterMuted = musicMuted && sfxMuted;

  const cardSurface = highContrast
    ? 'bg-black border-2 border-white text-white'
    : 'bg-[#161133] border-2 border-emerald-400 text-white';

  const sectionSurface = highContrast
    ? 'bg-[#0a0a0f] border-2 border-white/85'
    : 'bg-[#1f1847] border border-indigo-400/45';

  return (
    <MenuOverlay tone="neutral" zIndex={zIndex}>
      <div
        className={`w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center rounded-2xl p-4 [@media(max-height:450px)]:p-3 gap-2.5 [@media(max-height:450px)]:gap-2 shadow-2xl ${cardSurface}`}>
        {/* Header */}
        <div className="w-full flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl border-2 flex items-center justify-center shrink-0 ${
                highContrast
                  ? 'bg-white text-black border-white'
                  : 'bg-emerald-500/20 border-emerald-300/80 text-emerald-300'
              }`}>
              <AccessibilityIcon size={20} />
            </div>
            <div className="flex flex-col min-w-0">
              <h2 className="text-lg sm:text-xl font-black tracking-wide leading-tight text-white truncate">
                ACCESSIBILITY
              </h2>
              <span
                className={`text-[10px] font-bold leading-tight ${
                  highContrast ? 'text-yellow-300' : 'text-emerald-200/90'
                }`}>
                Saved automatically · live mid-run
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              gameAudio.playCrispClick();
              onClose();
            }}
            aria-label="Close Accessibility"
            className={`min-w-[44px] min-h-[44px] rounded-xl border-2 flex items-center justify-center shrink-0 ${
              highContrast
                ? 'bg-black border-white text-white hover:bg-neutral-800'
                : 'bg-[#251d52] hover:bg-[#342970] border-indigo-400/60 text-indigo-100'
            }`}>
            <X size={18} />
          </button>
        </div>

        {/* 1. VISUAL & COLORBLIND SUPPORT */}
        <div className={`w-full rounded-xl p-3 flex flex-col gap-2.5 ${sectionSurface}`}>
          <div className="text-[11px] font-black uppercase tracking-wider text-emerald-300">
            Visual &amp; Colorblind Support
          </div>

          {/* High Contrast Mode */}
          <button
            type="button"
            role="switch"
            aria-checked={highContrast}
            onClick={onToggleHighContrast}
            className={`w-full min-h-[48px] px-3 py-2 rounded-xl border-2 flex items-center justify-between gap-2 text-left ${
              highContrast
                ? 'bg-white text-black border-white shadow-md'
                : 'bg-[#151033] hover:bg-[#241c54] border-indigo-400/50 text-white'
            }`}>
            <div className="flex flex-col min-w-0">
              <span className="text-xs sm:text-sm font-black leading-tight">
                HIGH CONTRAST MODE
              </span>
              <span
                className={`text-[10px] font-bold leading-snug ${
                  highContrast ? 'text-neutral-800' : 'text-indigo-200'
                }`}>
                Darken backgrounds · crisp outlines on runners &amp; hazards
              </span>
            </div>
            <span
              className={`shrink-0 px-2.5 py-1 rounded-lg border-2 text-[11px] font-black ${
                highContrast
                  ? 'bg-black text-yellow-300 border-black'
                  : 'bg-slate-900 text-slate-300 border-slate-600'
              }`}>
              {highContrast ? 'ON' : 'OFF'}
            </span>
          </button>

          {/* Colorblind-Safe Telegraphs */}
          <button
            type="button"
            role="switch"
            aria-checked={colorblindTelegraphs}
            onClick={onToggleColorblindTelegraphs}
            className={`w-full min-h-[48px] px-3 py-2 rounded-xl border-2 flex items-center justify-between gap-2 text-left ${
              colorblindTelegraphs
                ? highContrast
                  ? 'bg-yellow-300 text-black border-white'
                  : 'bg-sky-500/25 border-sky-300 text-white'
                : highContrast
                ? 'bg-black text-white border-white/70'
                : 'bg-[#151033] hover:bg-[#241c54] border-indigo-400/50 text-white'
            }`}>
            <div className="flex flex-col min-w-0">
              <span className="text-xs sm:text-sm font-black leading-tight">
                COLORBLIND-SAFE TELEGRAPHS
              </span>
              <span
                className={`text-[10px] font-bold leading-snug ${
                  colorblindTelegraphs && highContrast
                    ? 'text-neutral-900'
                    : 'text-indigo-200'
                }`}>
                Geometric icons &amp; labels on Brain Shifts &amp; ⚠ laser hazards
              </span>
            </div>
            <span
              className={`shrink-0 px-2.5 py-1 rounded-lg border-2 text-[11px] font-black ${
                colorblindTelegraphs
                  ? highContrast
                    ? 'bg-black text-yellow-300 border-black'
                    : 'bg-sky-400 text-[#0c1428] border-white/70'
                  : 'bg-slate-900 text-slate-300 border-slate-600'
              }`}>
              {colorblindTelegraphs ? 'ON' : 'OFF'}
            </span>
          </button>

          {/* Live Instant Visual Preview Strip */}
          {colorblindTelegraphs && (
            <div
              className={`w-full rounded-lg p-2 border flex flex-wrap items-center justify-between gap-1.5 ${
                highContrast
                  ? 'bg-black border-white'
                  : 'bg-[#110c2b]/90 border-sky-400/40'
              }`}
              aria-label="Colorblind-safe symbol preview">
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-teal-950 border border-teal-300 text-teal-200 text-[10px] font-black">
                <BrainShiftGlyph mode="LOW_GRAVITY" size={12} />
                <span>LOW-GRAV</span>
              </span>
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-950 border border-amber-300 text-amber-200 text-[10px] font-black">
                <BrainShiftGlyph mode="TURBO_SPEED" size={12} />
                <span>TURBO</span>
              </span>
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-fuchsia-950 border border-fuchsia-300 text-fuchsia-200 text-[10px] font-black">
                <BrainShiftGlyph mode="INVERTED" size={12} />
                <span>INVERTED</span>
              </span>
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-rose-950 border border-yellow-300 text-yellow-200 text-[10px] font-black">
                <HazardWarningIcon size={13} />
                <span>LASER</span>
              </span>
            </div>
          )}

          {/* Reduced Motion / Screen Shake (3-Way) */}
          <div className="flex flex-col gap-1.5 pt-0.5">
            <div className="flex items-center justify-between text-xs font-extrabold gap-2">
              <span className="text-fuchsia-200">
                REDUCED MOTION / SHAKE
              </span>
              <span className="text-[10px] font-bold text-indigo-200 text-right">
                {MOTION_OPTIONS.find((o) => o.value === screenShake)?.desc}
              </span>
            </div>
            <div className="w-full grid grid-cols-3 gap-1.5">
              {MOTION_OPTIONS.map((opt) => {
                const active = screenShake === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onScreenShakeChange(opt.value)}
                    className={`min-h-[44px] px-2 py-1 rounded-xl border-2 font-black text-xs ${
                      active
                        ? highContrast
                          ? 'bg-white text-black border-white'
                          : 'bg-fuchsia-500/35 border-fuchsia-300 text-white shadow-md'
                        : highContrast
                        ? 'bg-black border-white/60 text-white hover:bg-neutral-900'
                        : 'bg-[#151033] border-indigo-500/40 text-indigo-200 hover:bg-[#272059]'
                    }`}>
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* 2. ASSIST & DIFFICULTY OPTIONS */}
        <div className={`w-full rounded-xl p-3 flex flex-col gap-2.5 ${sectionSurface}`}>
          <div className="text-[11px] font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
            <Zap size={13} />
            <span>Gameplay Assist</span>
          </div>

          {/* Game Speed Assist (70% / 85% / 100%) */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-xs font-extrabold gap-2">
              <span className="text-amber-200">GAME SPEED ASSIST</span>
              <span className="text-[10px] font-bold text-indigo-200">
                {
                  GAME_SPEED_OPTIONS.find((o) => o.value === gameSpeedAssist)
                    ?.desc
                }
              </span>
            </div>
            <div className="w-full grid grid-cols-3 gap-1.5">
              {GAME_SPEED_OPTIONS.map((opt) => {
                const active = gameSpeedAssist === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onGameSpeedAssistChange(opt.value)}
                    className={`min-h-[44px] px-2 py-1 rounded-xl border-2 font-black text-xs ${
                      active
                        ? highContrast
                          ? 'bg-yellow-300 text-black border-white'
                          : 'bg-amber-400 text-[#16132b] border-amber-100 shadow-md'
                        : highContrast
                        ? 'bg-black border-white/60 text-white hover:bg-neutral-900'
                        : 'bg-[#151033] border-indigo-500/40 text-indigo-200 hover:bg-[#272059]'
                    }`}>
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Generous Coyote Time & Hitbox Forgiveness */}
          <button
            type="button"
            role="switch"
            aria-checked={generousAssists}
            onClick={onToggleGenerousAssists}
            className={`w-full min-h-[48px] px-3 py-2 rounded-xl border-2 flex items-center justify-between gap-2 text-left ${
              generousAssists
                ? highContrast
                  ? 'bg-emerald-300 text-black border-white'
                  : 'bg-emerald-500/25 border-emerald-300 text-white'
                : highContrast
                ? 'bg-black border-white/65 text-white'
                : 'bg-[#151033] hover:bg-[#241c54] border-indigo-400/50 text-white'
            }`}>
            <div className="flex items-start gap-2 min-w-0">
              <Shield
                size={16}
                className={`mt-0.5 shrink-0 ${
                  generousAssists
                    ? highContrast
                      ? 'text-black'
                      : 'text-emerald-300'
                    : 'text-indigo-300'
                }`}
              />
              <div className="flex flex-col min-w-0">
                <span className="text-xs sm:text-sm font-black leading-tight">
                  GENEROUS COYOTE &amp; HITBOXES
                </span>
                <span
                  className={`text-[10px] font-bold leading-snug ${
                    generousAssists && highContrast
                      ? 'text-neutral-900'
                      : 'text-indigo-200'
                  }`}>
                  15-frame ledge jump grace · 15% smaller laser hitboxes
                </span>
              </div>
            </div>
            <span
              className={`shrink-0 px-2.5 py-1 rounded-lg border-2 text-[11px] font-black ${
                generousAssists
                  ? highContrast
                    ? 'bg-black text-emerald-300 border-black'
                    : 'bg-emerald-400 text-[#052e16] border-white/70'
                  : 'bg-slate-900 text-slate-300 border-slate-600'
              }`}>
              {generousAssists ? 'ON' : 'OFF'}
            </span>
          </button>
        </div>

        {/* 3. AUDIO & CONTROLS ACCESSIBILITY */}
        <div className={`w-full rounded-xl p-3 flex flex-col gap-2.5 ${sectionSurface}`}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-black uppercase tracking-wider text-sky-300">
              Audio &amp; Controls
            </span>
            <button
              type="button"
              onClick={onToggleMasterMute}
              aria-pressed={isMasterMuted}
              className={`min-h-[44px] px-3 py-1 rounded-xl border-2 text-xs font-black flex items-center gap-1.5 ${
                isMasterMuted
                  ? 'bg-rose-600 border-rose-200 text-white'
                  : highContrast
                  ? 'bg-white text-black border-white'
                  : 'bg-sky-500/20 border-sky-300 text-sky-100 hover:bg-sky-500/35'
              }`}>
              {isMasterMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
              <span>{isMasterMuted ? 'MUTED' : 'MUTE ALL'}</span>
            </button>
          </div>

          {/* Music Volume */}
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-xs font-extrabold">
              <span className="text-sky-200">MUSIC VOLUME</span>
              <span className="px-2 py-0.5 rounded-md bg-slate-900 border border-sky-400/60 text-sky-200 tabular-nums">
                {musicPct}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={musicPct}
              aria-label="Music Volume"
              onChange={(e) => onMusicVolumeChange(Number(e.target.value) / 100)}
              className="w-full h-2.5 rounded-lg appearance-none cursor-pointer bg-slate-900 accent-sky-400"
            />
          </div>

          {/* SFX Volume */}
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-xs font-extrabold">
              <span className="text-amber-200">SFX &amp; SHIFT CHIMES</span>
              <span className="px-2 py-0.5 rounded-md bg-slate-900 border border-amber-400/60 text-amber-200 tabular-nums">
                {sfxPct}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={sfxPct}
              aria-label="SFX Volume"
              onChange={(e) => onSfxVolumeChange(Number(e.target.value) / 100)}
              className="w-full h-2.5 rounded-lg appearance-none cursor-pointer bg-slate-900 accent-amber-400"
            />
          </div>

          {/* One-Handed & Dual-Handed Keyboard Reference */}
          <div
            className={`w-full rounded-lg px-2.5 py-2 border text-[10px] sm:text-[11px] font-bold leading-snug ${
              highContrast
                ? 'bg-black border-white/75 text-white'
                : 'bg-[#120d2e]/90 border-indigo-400/40 text-indigo-100'
            }`}>
            <span className="text-emerald-300 font-black">1-HAND / 2-HAND KEYS: </span>
            WASD or Arrows move · Space/W/▲ Jump · Shift/S/▼ Slide &amp; Fast-Fall.
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            gameAudio.playCrispClick();
            onClose();
          }}
          className={`w-full min-h-[48px] px-5 py-2 rounded-xl font-black text-sm sm:text-base border-2 ${
            highContrast
              ? 'bg-white hover:bg-yellow-300 text-black border-white'
              : 'bg-emerald-400 hover:bg-emerald-300 text-[#0c1a14] border-[#16132b]'
          }`}>
          DONE
        </button>
      </div>
    </MenuOverlay>
  );
}
