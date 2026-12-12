import {
  RotateCw,
  Settings,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import React, {useEffect, useState} from 'react';
import {AccessibilityIcon} from './AccessibilityModal';
import {ScreenShakeLevel} from './constants';
import {gameAudio, MenuOverlay} from './utils/helper';

export interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  musicVolume: number; // 0..1
  sfxVolume: number; // 0..1
  musicMuted: boolean;
  sfxMuted: boolean;
  screenShake: ScreenShakeLevel;
  highContrast?: boolean;
  onMusicVolumeChange: (vol: number) => void;
  onSfxVolumeChange: (vol: number) => void;
  onScreenShakeChange: (level: ScreenShakeLevel) => void;
  onOpenAccessibility?: () => void;
  onResetProgress: () => void;
  zIndex?: number;
}

const SHAKE_OPTIONS: {value: ScreenShakeLevel; label: string; desc: string}[] =
  [
    {value: 'ON', label: 'FULL', desc: '100% punch'},
    {value: 'REDUCED', label: 'REDUCED', desc: '30% soft · no strobes'},
    {value: 'OFF', label: 'OFF', desc: '0% steady'},
  ];

export function SettingsModal({
  isOpen,
  onClose,
  musicVolume,
  sfxVolume,
  musicMuted,
  sfxMuted,
  screenShake,
  highContrast = false,
  onMusicVolumeChange,
  onSfxVolumeChange,
  onScreenShakeChange,
  onOpenAccessibility,
  onResetProgress,
  zIndex = 60,
}: SettingsModalProps) {
  const [confirmResetStep, setConfirmResetStep] = useState(false);
  const [resetDoneNotice, setResetDoneNotice] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setConfirmResetStep(false);
      setResetDoneNotice(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const musicPct = Math.round((musicMuted ? 0 : musicVolume) * 100);
  const sfxPct = Math.round((sfxMuted ? 0 : sfxVolume) * 100);

  const cardSurface = highContrast
    ? 'bg-black border-2 border-white text-white'
    : 'bg-[#161133] border-2 border-sky-400';

  const sectionSurface = highContrast
    ? 'bg-[#0a0a0f] border-2 border-white/85'
    : 'bg-[#1f1847] border border-indigo-400/45';

  return (
    <MenuOverlay tone="neutral" zIndex={zIndex}>
      <div
        className={`w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center rounded-2xl p-4 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-2 shadow-2xl ${cardSurface}`}>
        {/* Header */}
        <div className="w-full flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-sky-500/20 border border-sky-300/80 flex items-center justify-center text-sky-300">
              <Settings size={18} />
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-sky-200 tracking-wide">
              SETTINGS
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              gameAudio.playCrispClick();
              onClose();
            }}
            aria-label="Close Settings"
            className="min-w-[44px] min-h-[44px] rounded-xl bg-[#251d52] hover:bg-[#342970] border-2 border-indigo-400/60 text-indigo-100 flex items-center justify-center">
            <X size={18} />
          </button>
        </div>

        {/* Audio Sliders */}
        <div className={`w-full rounded-xl p-3 flex flex-col gap-3 ${sectionSurface}`}>
          {/* Music Volume */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-xs font-extrabold">
              <span className="flex items-center gap-1.5 text-sky-200">
                {musicPct === 0 ? (
                  <VolumeX size={14} className="text-rose-300" />
                ) : (
                  <Volume2 size={14} className="text-sky-300" />
                )}
                <span>MUSIC VOLUME</span>
              </span>
              <span className="px-2 py-0.5 rounded-md bg-slate-900/90 border border-sky-400/50 text-sky-200 tabular-nums">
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
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-xs font-extrabold">
              <span className="flex items-center gap-1.5 text-amber-200">
                {sfxPct === 0 ? (
                  <VolumeX size={14} className="text-rose-300" />
                ) : (
                  <Volume2 size={14} className="text-amber-300" />
                )}
                <span>SFX VOLUME</span>
              </span>
              <span className="px-2 py-0.5 rounded-md bg-slate-900/90 border border-amber-400/50 text-amber-200 tabular-nums">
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
        </div>

        {/* Reduced Motion / Screen Shake Toggle (synced with Accessibility Panel) */}
        <div className={`w-full rounded-xl p-3 flex flex-col gap-2 ${sectionSurface}`}>
          <div className="flex items-center justify-between text-xs font-extrabold">
            <span className="text-fuchsia-200">MOTION / SCREEN SHAKE</span>
            <span className="text-[11px] font-bold text-indigo-300">
              {SHAKE_OPTIONS.find((o) => o.value === screenShake)?.desc}
            </span>
          </div>
          <div className="w-full grid grid-cols-3 gap-1.5">
            {SHAKE_OPTIONS.map((opt) => {
              const active = screenShake === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onScreenShakeChange(opt.value)}
                  className={`min-h-[44px] px-2 py-1 rounded-xl border-2 font-black text-xs transition-all ${
                    active
                      ? highContrast
                        ? 'bg-white text-black border-white'
                        : 'bg-fuchsia-500/30 border-fuchsia-300 text-white shadow-md'
                      : highContrast
                      ? 'bg-black border-white/60 text-white hover:bg-neutral-900'
                      : 'bg-[#151033] border-indigo-500/40 text-indigo-300 hover:bg-[#272059]'
                  }`}>
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Quick Jump to Dedicated Accessibility Panel */}
        {onOpenAccessibility && (
          <button
            type="button"
            onClick={() => {
              gameAudio.playCrispClick();
              onClose();
              onOpenAccessibility();
            }}
            className={`w-full min-h-[46px] px-4 py-2 rounded-xl border-2 font-black text-xs sm:text-sm flex items-center justify-center gap-2 ${
              highContrast
                ? 'bg-yellow-300 hover:bg-yellow-200 text-black border-white'
                : 'bg-emerald-500/20 hover:bg-emerald-500/35 border-emerald-300/80 text-emerald-100'
            }`}>
            <AccessibilityIcon size={17} />
            <span>OPEN ACCESSIBILITY OPTIONS</span>
          </button>
        )}

        {/* 2-Step Reset Progress Section */}
        <div className="w-full rounded-xl bg-[#24122d] border border-rose-400/50 p-3 flex flex-col gap-2">
          {resetDoneNotice ? (
            <div className="w-full rounded-lg bg-emerald-500/20 border border-emerald-400/70 px-3 py-2 text-center text-xs font-black text-emerald-200">
              ✓ PROGRESS CLEARED! COINS, SKINS &amp; STATS RESET.
            </div>
          ) : !confirmResetStep ? (
            <button
              type="button"
              onClick={() => {
                gameAudio.playErrorBuzz();
                setConfirmResetStep(true);
              }}
              className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 border-2 border-rose-400/80 text-rose-200 font-black text-xs sm:text-sm flex items-center justify-center gap-2">
              <RotateCw size={15} />
              <span>RESET PROGRESS</span>
            </button>
          ) : (
            <div className="w-full flex flex-col gap-2">
              <div className="text-center text-[11px] sm:text-xs font-black text-rose-200 leading-snug">
                CONFIRM RESET? THIS CLEARS COINS, SKINS &amp; STATS
              </div>
              <div className="w-full grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onResetProgress();
                    setConfirmResetStep(false);
                    setResetDoneNotice(true);
                  }}
                  className="min-h-[44px] px-2.5 py-1.5 rounded-xl bg-rose-500 hover:bg-rose-400 border-2 border-[#16132b] text-white font-black text-[11px] sm:text-xs">
                  YES, RESET EVERYTHING
                </button>
                <button
                  type="button"
                  onClick={() => {
                    gameAudio.playCrispClick();
                    setConfirmResetStep(false);
                  }}
                  className="min-h-[44px] px-2.5 py-1.5 rounded-xl bg-[#262052] hover:bg-[#352d70] border-2 border-indigo-400/60 text-indigo-100 font-black text-xs">
                  CANCEL
                </button>
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            gameAudio.playCrispClick();
            onClose();
          }}
          className="w-full min-h-[48px] px-5 py-2 rounded-xl bg-sky-400 hover:bg-sky-300 text-[#120e24] font-black text-sm sm:text-base border-2 border-[#16132b]">
          DONE
        </button>
      </div>
    </MenuOverlay>
  );
}
