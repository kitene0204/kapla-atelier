import React from 'react';
import {
  ArrowUpToLine,
  CircleDot,
  Crosshair,
  Eraser,
  Hammer,
  Hand,
  Layers,
  Magnet,
  Minus,
  MousePointer2,
  Redo2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Trash2,
  Undo2,
  Waves,
} from 'lucide-react';
import type { BlockPose, SelectionInfo, ThemeMode, ToolMode } from '../types/kapla';
import { SelectionBar, type EditCommand } from './SelectionBar';

interface BottomToolbarProps {
  theme: ThemeMode;
  moodLampEnabled: boolean;
  toolMode: ToolMode;
  pose: BlockPose;
  yawDeg: number;
  yawStep: number;
  pitchDeg: number;
  autoTurnDeg: number;
  snapEnabled: boolean;
  physicsEnabled: boolean;
  showCenterOfMass: boolean;
  layerInspectActive: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onRedo: () => void;
  selection: SelectionInfo;
  onEdit: (command: EditCommand) => void;
  blockCount: number;
  onSelectTool: (mode: ToolMode) => void;
  onSelectPose: (pose: BlockPose) => void;
  onRotateYaw: (deltaDeg: number) => void;
  onCycleYawStep: () => void;
  onChangePitch: (nextDeg: number) => void;
  onCycleAutoTurn: () => void;
  onStackAbove: () => void;
  onToggleSnap: () => void;
  onTogglePhysics: () => void;
  onToggleCenterOfMass: () => void;
  onToggleLayerInspect: () => void;
  onUndo: () => void;
  onEarthquake: () => void;
  onClearAll: () => void;
}

/**
 * 하단 메인 컨트롤 바:
 * 교재 표준 3면 용어(눕히기 / 가로 세우기 / 세로 세우기), 경사각 조절, 층별 설계도 보기, 물리 제어를 제공합니다.
 */
export const BottomToolbar: React.FC<BottomToolbarProps> = ({
  theme,
  moodLampEnabled,
  toolMode,
  pose,
  yawDeg,
  yawStep,
  pitchDeg,
  autoTurnDeg,
  snapEnabled,
  physicsEnabled,
  showCenterOfMass,
  layerInspectActive,
  canUndo,
  canRedo,
  onRedo,
  selection,
  onEdit,
  blockCount,
  onSelectTool,
  onSelectPose,
  onRotateYaw,
  onCycleYawStep,
  onChangePitch,
  onCycleAutoTurn,
  onStackAbove,
  onToggleSnap,
  onTogglePhysics,
  onToggleCenterOfMass,
  onToggleLayerInspect,
  onUndo,
  onEarthquake,
  onClearAll,
}) => {
  const isDark = theme === 'dark' || moodLampEnabled;

  const panelClass = isDark
    ? 'bg-zinc-900/86 border-zinc-700/75 text-zinc-100'
    : 'bg-white/90 border-amber-900/15 text-stone-800';

  const subBtnClass = isDark
    ? 'bg-zinc-800/80 hover:bg-zinc-700 text-zinc-200 border-zinc-700'
    : 'bg-stone-100/80 hover:bg-amber-100 text-stone-700 border-stone-200';

  const tools: { id: ToolMode; label: string; icon: React.ReactNode; desc: string }[] = [
    {
      id: 'build',
      label: '쌓기',
      icon: <Hammer className="h-4 w-4" />,
      desc: '표면 또는 청사진 위에 블록 놓기',
    },
    {
      id: 'select',
      label: '선택·이동',
      icon: <MousePointer2 className="h-4 w-4" />,
      desc: '팅커캐드처럼 선택·드래그 이동·회전 (V)',
    },
    {
      id: 'push',
      label: '톡 밀기',
      icon: <Hand className="h-4 w-4" />,
      desc: '블록을 살짝 밀어 균형·도미노 시험',
    },
    {
      id: 'remove',
      label: '빼기',
      icon: <Eraser className="h-4 w-4" />,
      desc: '블록 하나를 쏙 빼기',
    },
    {
      id: 'marble',
      label: '구슬',
      icon: <CircleDot className="h-4 w-4" />,
      desc: '클릭 방향으로 나무 구슬 던지기',
    },
  ];

  // 교재 p.9 표준 용어 적용
  const poses: { id: BlockPose; label: string; keyHint: string }[] = [
    { id: 'flat', label: '눕히기', keyHint: '1' },
    { id: 'edge', label: '가로 세우기', keyHint: '2' },
    { id: 'upright', label: '세로 세우기', keyHint: '3' },
  ];

  return (
    <div className="pointer-events-none fixed bottom-3 left-3 right-3 z-20 flex flex-col items-center gap-2">
      {(toolMode === 'select' || selection.count > 0) && (
        <SelectionBar
          panelClass={panelClass}
          subBtnClass={subBtnClass}
          selection={selection}
          onEdit={onEdit}
        />
      )}

      {/* '쌓기' 모드일 때 자세 · 수평 회전 · 경사각 · 스냅 컨트롤 */}
      {toolMode === 'build' && selection.count === 0 && (
        <div
          className={`pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-2xl border px-3 py-1.5 shadow-lg backdrop-blur-md ${panelClass}`}
        >
          <div className="flex items-center gap-1">
            {poses.map((p) => {
              const active = pose === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSelectPose(p.id)}
                  title={`${p.label} (단축키 ${p.keyHint})`}
                  className={`flex items-center gap-1 rounded-xl border px-2.5 py-1 text-xs font-semibold transition ${
                    active
                      ? 'border-amber-600 bg-amber-600 text-white shadow-sm'
                      : subBtnClass
                  }`}
                >
                  <span>{p.label}</span>
                  <kbd
                    className={`rounded px-1 text-[10px] ${
                      active ? 'bg-amber-700 text-amber-100' : 'opacity-60'
                    }`}
                  >
                    {p.keyHint}
                  </kbd>
                </button>
              );
            })}
          </div>

          <span className="hidden h-4 w-px bg-current opacity-15 sm:inline-block" />

          {/* 수평 회전 */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onRotateYaw(-yawStep)}
              title="반시계 회전 (Q)"
              className={`rounded-xl border p-1.5 transition ${subBtnClass}`}
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={onCycleYawStep}
              title="클릭하여 회전 단위(5°/15°/45°/90°) 변경"
              className={`min-w-[64px] rounded-xl border px-2 py-1 text-center text-xs font-semibold tabular-nums transition ${subBtnClass}`}
            >
              {yawDeg}° <span className="opacity-60">({yawStep}°)</span>
            </button>

            <button
              type="button"
              onClick={() => onRotateYaw(yawStep)}
              title="시계 회전 (E / R)"
              className={`rounded-xl border p-1.5 transition ${subBtnClass}`}
            >
              <RotateCw className="h-3.5 w-3.5" />
            </button>
          </div>

          <span className="hidden h-4 w-px bg-current opacity-15 sm:inline-block" />

          {/* 경사각(지붕·경사로 기울기) */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onChangePitch(Math.max(-60, pitchDeg - 15))}
              title="기울기 -15° (T)"
              className={`rounded-xl border p-1.5 transition ${subBtnClass}`}
            >
              <Minus className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => onChangePitch(0)}
              title="클릭하여 경사각 0°로 초기화"
              className={`min-w-[58px] rounded-xl border px-2 py-1 text-center text-xs font-semibold tabular-nums transition ${
                pitchDeg !== 0
                  ? 'border-amber-500 bg-amber-500/20 text-amber-700 dark:text-amber-300'
                  : subBtnClass
              }`}
            >
              경사 {pitchDeg}°
            </button>
            <button
              type="button"
              onClick={() => onChangePitch(Math.min(60, pitchDeg + 15))}
              title="기울기 +15° (G)"
              className={`rounded-xl border p-1.5 transition ${subBtnClass}`}
            >
              <Plus className="h-3 w-3" />
            </button>
          </div>

          <button
            type="button"
            data-testid="autoturn-btn"
            onClick={onCycleAutoTurn}
            title="블록을 놓을 때마다 자동으로 회전(0°/5°/10°/15°) — 파도·회오리 탑 제작용"
            className={`flex items-center gap-1 rounded-xl border px-2.5 py-1 text-xs font-semibold transition ${
              autoTurnDeg > 0
                ? 'border-amber-500 bg-amber-500/20 text-amber-800 dark:text-amber-300'
                : subBtnClass
            }`}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            자동회전 {autoTurnDeg}°
          </button>

          <button
            type="button"
            data-testid="stack-above-btn"
            onClick={onStackAbove}
            disabled={blockCount === 0}
            title="방금 놓은 블록 바로 위(+1층)에 연속 적층 (단축키 B)"
            className={`flex items-center gap-1 rounded-xl border px-2.5 py-1 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${subBtnClass}`}
          >
            <ArrowUpToLine className="h-3.5 w-3.5" />
            +1층 (B)
          </button>

          <button
            type="button"
            onClick={onToggleSnap}
            title="자석 정렬 ON/OFF — 블록 위에 쌓을 때 아래 블록의 중앙·끝·1/3 지점과 방향에 착 붙어요 (Shift 누른 채 자유 배치)"
            className={`flex items-center gap-1 rounded-xl border px-2.5 py-1 text-xs font-semibold transition ${
              snapEnabled
                ? 'border-emerald-600/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : subBtnClass
            }`}
          >
            <Magnet className="h-3.5 w-3.5" />
            자석 정렬 {snapEnabled ? 'ON' : 'OFF'}
          </button>
        </div>
      )}

      {/* 메인 하단 도크 */}
      <div
        className={`pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-2xl border p-1.5 shadow-xl backdrop-blur-md ${panelClass}`}
      >
        <div className="flex items-center gap-1">
          {tools.map((tool) => {
            const active = toolMode === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => onSelectTool(tool.id)}
                title={tool.desc}
                className={`flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-bold transition ${
                  active
                    ? 'bg-amber-600 text-white shadow-md'
                    : isDark
                      ? 'text-zinc-300 hover:bg-zinc-800'
                      : 'text-stone-700 hover:bg-amber-100/70'
                }`}
              >
                {tool.icon}
                <span>{tool.label}</span>
              </button>
            );
          })}
        </div>

        <span className="mx-0.5 hidden h-6 w-px bg-current opacity-15 sm:inline-block" />

        <div className="flex flex-wrap items-center justify-center gap-1">
          <button
            type="button"
            data-testid="layer-inspect-btn"
            onClick={onToggleLayerInspect}
            disabled={blockCount === 0}
            title="1층부터 한 층씩 단면으로 보며 실제 제작 참고"
            className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
              layerInspectActive
                ? 'border-amber-500 bg-amber-500/20 text-amber-800 dark:text-amber-300'
                : subBtnClass
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            층별 보기
          </button>

          <button
            type="button"
            onClick={onToggleCenterOfMass}
            title="전체 구조물의 무게중심(CoM)과 바닥 투영선 보기"
            className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-semibold transition ${
              showCenterOfMass
                ? 'border-amber-500 bg-amber-500/20 text-amber-800 dark:text-amber-300'
                : subBtnClass
            }`}
          >
            <Crosshair className="h-3.5 w-3.5" />
            무게중심
          </button>

          <button
            type="button"
            onClick={onTogglePhysics}
            title="중력 켜기(균형 테스트) / 설계 모드(정지) 전환 (Space)"
            className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-semibold transition ${
              physicsEnabled
                ? 'border-emerald-600/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'border-sky-600 bg-sky-600 text-white shadow-sm'
            }`}
          >
            {physicsEnabled ? (
              <>
                <Pause className="h-3.5 w-3.5" />
                중력 ON
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" />
                설계 중(정지)
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            title="직전 상태로 되돌리기 (Ctrl+Z)"
            className={`flex items-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${subBtnClass}`}
          >
            <Undo2 className="h-3.5 w-3.5" />
            되돌리기
          </button>

          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            title="되돌린 작업 다시 실행 (Ctrl+Y)"
            aria-label="다시 실행"
            className={`flex items-center rounded-xl border px-2.5 py-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${subBtnClass}`}
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onEarthquake}
            disabled={blockCount === 0}
            title="작업대를 흔들어 구조물 내진·균형 테스트"
            className={`flex items-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
              isDark
                ? 'border-orange-500/40 bg-orange-500/15 text-orange-300 hover:bg-orange-500/25'
                : 'border-orange-400/50 bg-orange-50 text-orange-700 hover:bg-orange-100'
            }`}
          >
            <Waves className="h-3.5 w-3.5" />
            지진
          </button>

          <button
            type="button"
            onClick={onClearAll}
            disabled={blockCount === 0}
            title="작업대 위의 모든 블록 비우기"
            className={`flex items-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
              isDark
                ? 'border-rose-500/30 text-rose-300 hover:bg-rose-500/20'
                : 'border-rose-200 text-rose-600 hover:bg-rose-50'
            }`}
          >
            <Trash2 className="h-3.5 w-3.5" />
            비우기
          </button>
        </div>
      </div>
    </div>
  );
};
