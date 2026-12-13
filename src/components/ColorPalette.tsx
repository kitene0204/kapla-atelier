import React from 'react';
import { KAPLA_COLORS } from '../engine/constants';
import type { ThemeMode } from '../types/kapla';

interface ColorPaletteProps {
  theme: ThemeMode;
  selectedColorId: string;
  onSelectColor: (colorId: string) => void;
}

/**
 * 원목·컬러 카프라 색상 선택 바입니다.
 * 데스크톱에서는 좌측 세로 플로팅 바, 좁은 화면에서는 우측 상단 아래 가로 컴팩트 바로 표시됩니다.
 */
export const ColorPalette: React.FC<ColorPaletteProps> = ({
  theme,
  selectedColorId,
  onSelectColor,
}) => {
  const isDark = theme === 'dark';

  return (
    <aside
      aria-label="카프라 색상 팔레트"
      className={`pointer-events-auto fixed left-3 top-24 z-20 flex flex-row flex-wrap items-center gap-1.5 rounded-2xl border p-1.5 shadow-lg backdrop-blur-md md:top-1/2 md:-translate-y-1/2 md:flex-col md:p-2 ${
        isDark
          ? 'border-zinc-700/75 bg-zinc-900/80'
          : 'border-amber-900/15 bg-white/82'
      }`}
    >
      {KAPLA_COLORS.map((c) => {
        const active = selectedColorId === c.id;
        return (
          <button
            key={c.id}
            type="button"
            onClick={() => onSelectColor(c.id)}
            title={c.name}
            aria-label={c.name}
            className={`relative h-6 w-6 rounded-full border transition-transform md:h-7 md:w-7 ${
              active
                ? 'scale-115 ring-2 ring-amber-500 ring-offset-2 ring-offset-transparent'
                : 'hover:scale-110'
            }`}
            style={{
              backgroundColor: c.hex,
              borderColor:
                c.id === 'natural' ? '#b89463' : 'rgba(0,0,0,0.18)',
            }}
          >
            {c.id === 'natural' && (
              <span className="sr-only">천연 소나무</span>
            )}
          </button>
        );
      })}
    </aside>
  );
};
