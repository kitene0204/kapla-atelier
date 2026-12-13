import React from 'react';
import { Lightbulb, Sparkles, SunDim, X } from 'lucide-react';
import { LAMP_BASE_SPECS, LAMP_COLOR_PRESETS } from '../engine/constants';
import type {
  LampBaseType,
  LampColorPreset,
  MoodLampConfig,
  ThemeMode,
} from '../types/kapla';

interface MoodLampPanelProps {
  open: boolean;
  theme: ThemeMode;
  config: MoodLampConfig;
  onChange: (next: MoodLampConfig) => void;
  onClose: () => void;
}

/**
 * 실제 수업용 LED 베이스(Ø38 / Ø80 / Ø100mm) 배치 및 무드등 빛 시뮬레이션 조절 패널입니다.
 */
export const MoodLampPanel: React.FC<MoodLampPanelProps> = ({
  open,
  theme,
  config,
  onChange,
  onClose,
}) => {
  if (!open) return null;
  const isDark = theme === 'dark' || config.enabled;

  return (
    <div
      className={`pointer-events-auto fixed right-3 top-16 z-30 w-72 rounded-3xl border p-4 shadow-2xl backdrop-blur-md transition ${
        isDark
          ? 'border-zinc-700/80 bg-zinc-900/90 text-zinc-100'
          : 'border-amber-900/15 bg-white/92 text-stone-800'
      }`}
    >
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Lightbulb
            className={`h-4 w-4 ${config.enabled ? 'text-amber-400' : 'text-amber-600'}`}
          />
          <h3 className="font-display text-base">무드등 LED 스튜디오</h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="무드등 패널 닫기"
          className="rounded-lg p-1 opacity-65 hover:bg-black/10 hover:opacity-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* 무드등 점등 스위치 */}
      <button
        type="button"
        data-testid="moodlamp-power-btn"
        onClick={() => onChange({ ...config, enabled: !config.enabled })}
        className={`mb-3 flex w-full items-center justify-center gap-2 rounded-2xl py-2.5 text-xs font-bold shadow-sm transition ${
          config.enabled
            ? 'bg-amber-500 text-stone-950 hover:bg-amber-400'
            : 'bg-stone-800 text-amber-200 hover:bg-stone-700'
        }`}
      >
        <Sparkles className="h-4 w-4" />
        {config.enabled ? '무드등 불 끄기 (작업실 밝게)' : '어두운 밤 무드등 불 켜기'}
      </button>

      {/* 실측 LED 베이스 선택 */}
      <div className="mb-3">
        <div className="mb-1.5 text-[11px] font-semibold opacity-75">
          LED 받침대 실측 크기 (작업대 중앙)
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {(Object.keys(LAMP_BASE_SPECS) as LampBaseType[]).map((key) => {
            const spec = LAMP_BASE_SPECS[key];
            const active = config.baseType === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => onChange({ ...config, baseType: key })}
                className={`rounded-xl border px-2 py-1.5 text-[11px] font-semibold transition ${
                  active
                    ? 'border-amber-500 bg-amber-500/20 text-amber-600 dark:text-amber-300'
                    : 'border-current/15 opacity-80 hover:opacity-100'
                }`}
              >
                {spec.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 빛 색감 선택 */}
      <div className="mb-3">
        <div className="mb-1.5 text-[11px] font-semibold opacity-75">
          조명 색감
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {(Object.keys(LAMP_COLOR_PRESETS) as LampColorPreset[]).map((key) => {
            const preset = LAMP_COLOR_PRESETS[key];
            const active = config.colorPreset === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => onChange({ ...config, colorPreset: key })}
                className={`flex items-center gap-1.5 rounded-xl border px-2 py-1.5 text-[11px] font-medium transition ${
                  active
                    ? 'border-amber-500 bg-amber-500/15 font-bold'
                    : 'border-current/15 opacity-80 hover:opacity-100'
                }`}
              >
                <span
                  className="h-3 w-3 rounded-full border border-black/20"
                  style={{ backgroundColor: preset.hex }}
                />
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 전구 높이 & 밝기 슬라이더 */}
      <div className="space-y-2.5 text-[11px]">
        <div>
          <div className="mb-1 flex justify-between font-medium">
            <span>전구 높이</span>
            <span className="tabular-nums font-bold text-amber-500">
              {config.bulbHeightCm} cm
            </span>
          </div>
          <input
            type="range"
            min={2}
            max={16}
            step={1}
            value={config.bulbHeightCm}
            onChange={(e) =>
              onChange({ ...config, bulbHeightCm: Number(e.target.value) })
            }
            className="w-full accent-amber-500"
          />
        </div>

        <div>
          <div className="mb-1 flex justify-between font-medium">
            <span className="flex items-center gap-1">
              <SunDim className="h-3.5 w-3.5" /> 밝기
            </span>
            <span className="tabular-nums font-bold text-amber-500">
              {Math.round(config.intensity * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0.4}
            max={2.0}
            step={0.1}
            value={config.intensity}
            onChange={(e) =>
              onChange({ ...config, intensity: Number(e.target.value) })
            }
            className="w-full accent-amber-500"
          />
        </div>
      </div>
    </div>
  );
};
