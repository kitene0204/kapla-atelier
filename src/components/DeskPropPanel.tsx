import React from 'react';
import { Pencil, RotateCcw, Smartphone, X } from 'lucide-react';
import { DESK_PROP_SPECS } from '../engine/constants';
import type { DeskPropConfig, DeskPropType, ThemeMode } from '../types/kapla';

interface DeskPropPanelProps {
  open: boolean;
  theme: ThemeMode;
  moodLampEnabled: boolean;
  config: DeskPropConfig;
  onChange: (next: DeskPropConfig) => void;
  onClose: () => void;
}

/**
 * 책상 소품 실측 피팅 가이드 조절 패널입니다.
 * 연필 다발(175mm), 스마트폰 세로/가로(74×152×9mm) 실측 모형을 띄우고 위치를 조정합니다.
 */
export const DeskPropPanel: React.FC<DeskPropPanelProps> = ({
  open,
  theme,
  moodLampEnabled,
  config,
  onChange,
  onClose,
}) => {
  if (!open) return null;
  const isDark = theme === 'dark' || moodLampEnabled;
  const currentSpec = DESK_PROP_SPECS[config.type];

  return (
    <div
      data-testid="deskprop-panel"
      className={`pointer-events-auto fixed right-3 top-16 z-30 w-72 rounded-3xl border p-4 shadow-2xl backdrop-blur-md transition ${
        isDark
          ? 'border-zinc-700/80 bg-zinc-900/92 text-zinc-100'
          : 'border-amber-900/15 bg-white/94 text-stone-800'
      }`}
    >
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Pencil className="h-4 w-4 text-emerald-600" />
          <h3 className="font-display text-base">책상 소품 실측 피팅</h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="소품 피팅 패널 닫기"
          className="rounded-lg p-1 opacity-65 hover:bg-black/10 hover:opacity-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* 소품 종류 선택 */}
      <div className="mb-3">
        <div className="mb-1.5 text-[11px] font-semibold opacity-75">
          맞춰볼 실측 소품
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {(Object.keys(DESK_PROP_SPECS) as DeskPropType[]).map((key) => {
            const spec = DESK_PROP_SPECS[key];
            const active = config.type === key;
            return (
              <button
                key={key}
                type="button"
                data-testid={`deskprop-type-${key}`}
                onClick={() => onChange({ ...config, type: key })}
                className={`flex items-center justify-center gap-1 rounded-xl border px-2 py-1.5 text-[11px] font-semibold transition ${
                  key === 'combo_desk' ? 'col-span-2' : ''
                } ${
                  active
                    ? 'border-emerald-500 bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                    : 'border-current/15 opacity-80 hover:opacity-100'
                }`}
              >
                {(key === 'phone_portrait' || key === 'phone_landscape') && (
                  <Smartphone className="h-3 w-3" />
                )}
                {spec.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* 선택 소품 규격 배지 */}
      <div className="mb-3 rounded-xl bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-medium text-emerald-800 dark:text-emerald-300">
        📏 {currentSpec.specText}
      </div>

      {/* 위치 및 회전 슬라이더 */}
      {config.type !== 'none' && (
        <div className="space-y-2.5 text-[11px]">
          <div>
            <div className="mb-0.5 flex justify-between font-medium">
              <span>좌우 위치 (X)</span>
              <span className="tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                {config.offsetXCm > 0 ? `+${config.offsetXCm}` : config.offsetXCm} cm
              </span>
            </div>
            <input
              type="range"
              data-testid="deskprop-x-slider"
              min={-15}
              max={15}
              step={0.5}
              value={config.offsetXCm}
              onChange={(e) =>
                onChange({ ...config, offsetXCm: Number(e.target.value) })
              }
              className="w-full accent-emerald-500"
            />
          </div>

          <div>
            <div className="mb-0.5 flex justify-between font-medium">
              <span>앞뒤 위치 (Z)</span>
              <span className="tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                {config.offsetZCm > 0 ? `+${config.offsetZCm}` : config.offsetZCm} cm
              </span>
            </div>
            <input
              type="range"
              min={-15}
              max={15}
              step={0.5}
              value={config.offsetZCm}
              onChange={(e) =>
                onChange({ ...config, offsetZCm: Number(e.target.value) })
              }
              className="w-full accent-emerald-500"
            />
          </div>

          <div>
            <div className="mb-0.5 flex justify-between font-medium">
              <span>방향 회전</span>
              <span className="tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                {config.yawDeg}°
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={345}
              step={15}
              value={config.yawDeg}
              onChange={(e) =>
                onChange({ ...config, yawDeg: Number(e.target.value) })
              }
              className="w-full accent-emerald-500"
            />
          </div>

          <button
            type="button"
            onClick={() =>
              onChange({ ...config, offsetXCm: 0, offsetZCm: 0, yawDeg: 0 })
            }
            className="flex w-full items-center justify-center gap-1 rounded-xl border border-current/15 py-1.5 text-[11px] font-semibold opacity-80 hover:opacity-100"
          >
            <RotateCcw className="h-3 w-3" />
            위치 중앙 초기화
          </button>
        </div>
      )}
    </div>
  );
};
