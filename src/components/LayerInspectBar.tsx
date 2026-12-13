import React from 'react';
import { CheckCircle2, Layers, Sparkles, X } from 'lucide-react';
import type { BlueprintProgress, ThemeMode } from '../types/kapla';

interface LayerInspectBarProps {
  theme: ThemeMode;
  moodLampEnabled: boolean;
  blueprint: BlueprintProgress | null;
  layerInspectActive: boolean;
  layerInspectValue: number;
  totalLayers: number;
  onChangeLayerInspect: (layer: number) => void;
  onCloseLayerInspect: () => void;
  onCompleteBlueprintLayer: () => void;
  onCancelBlueprint: () => void;
}

/**
 * 상단 중앙 아래에 표시되는:
 * 1) 청사진 따라 쌓기 진행 바, 또는
 * 2) 층별 설계도 단면 보기 슬라이더
 */
export const LayerInspectBar: React.FC<LayerInspectBarProps> = ({
  theme,
  moodLampEnabled,
  blueprint,
  layerInspectActive,
  layerInspectValue,
  totalLayers,
  onChangeLayerInspect,
  onCloseLayerInspect,
  onCompleteBlueprintLayer,
  onCancelBlueprint,
}) => {
  const isDark = theme === 'dark' || moodLampEnabled;
  const panelClass = isDark
    ? 'border-zinc-700/80 bg-zinc-900/88 text-zinc-100'
    : 'border-amber-900/15 bg-white/90 text-stone-800';

  if (blueprint?.active) {
    const percent =
      blueprint.totalBlocks > 0
        ? Math.round((blueprint.placedTotal / blueprint.totalBlocks) * 100)
        : 100;

    return (
      <div
        data-testid="blueprint-bar"
        className={`pointer-events-auto fixed top-16 left-1/2 z-20 flex w-[92vw] max-w-md -translate-x-1/2 flex-col gap-2 rounded-2xl border px-4 py-2.5 shadow-xl backdrop-blur-md ${panelClass}`}
      >
        <div className="flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5 font-bold">
            {blueprint.completed ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            ) : (
              <Sparkles className="h-4 w-4 text-sky-500" />
            )}
            <span>
              {blueprint.completed
                ? `${blueprint.title} 완성!`
                : `따라 쌓기: ${blueprint.title}`}
            </span>
          </div>
          <span className="tabular-nums text-[11px] font-semibold text-sky-600 dark:text-sky-400">
            {blueprint.currentLayer}/{blueprint.totalLayers}층 · {percent}%
          </span>
        </div>

        <div className="h-1.5 w-full overflow-hidden rounded-full bg-current/10">
          <div
            className="h-full rounded-full bg-sky-500 transition-all"
            style={{ width: `${percent}%` }}
          />
        </div>

        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="opacity-75">
            {blueprint.completed
              ? '축하합니다! 무드등이나 지진으로 완성작을 시험해 보세요.'
              : `파란 청사진에 마우스를 대고 클릭하세요 (${blueprint.placedInLayer}/${blueprint.totalInLayer}개)`}
          </span>
          <div className="flex shrink-0 items-center gap-1.5">
            {!blueprint.completed && (
              <button
                type="button"
                onClick={onCompleteBlueprintLayer}
                className="rounded-xl bg-sky-600 px-2.5 py-1 font-semibold text-white transition hover:bg-sky-500"
              >
                이 층 자동 채우기
              </button>
            )}
            <button
              type="button"
              onClick={onCancelBlueprint}
              className="rounded-xl border border-current/15 px-2 py-1 font-medium opacity-80 hover:opacity-100"
            >
              종료
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (layerInspectActive && totalLayers > 0) {
    return (
      <div
        data-testid="layer-inspect-bar"
        className={`pointer-events-auto fixed top-16 left-1/2 z-20 flex w-[90vw] max-w-sm -translate-x-1/2 items-center gap-3 rounded-2xl border px-3.5 py-2 text-xs shadow-xl backdrop-blur-md ${panelClass}`}
      >
        <Layers className="h-4 w-4 shrink-0 text-amber-500" />
        <div className="flex-1">
          <div className="mb-1 flex justify-between font-semibold">
            <span>층별 설계도 단면</span>
            <span className="tabular-nums text-amber-600 dark:text-amber-400">
              1 ~ {layerInspectValue}층 / {totalLayers}층
            </span>
          </div>
          <input
            type="range"
            min={1}
            max={totalLayers}
            step={1}
            value={Math.min(layerInspectValue, totalLayers)}
            onChange={(e) => onChangeLayerInspect(Number(e.target.value))}
            className="w-full accent-amber-500"
          />
        </div>
        <button
          type="button"
          onClick={onCloseLayerInspect}
          aria-label="층별 보기 닫기"
          className="rounded-lg p-1 opacity-70 hover:bg-black/10 hover:opacity-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    );
  }

  return null;
};
