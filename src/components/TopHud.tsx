import React from 'react';
import {
  Activity,
  BookOpen,
  Box,
  Camera,
  Download,
  HelpCircle,
  Image as ImageIcon,
  Layers,
  Lightbulb,
  Moon,
  Pencil,
  Ruler,
  Sun,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  CameraView,
  EngineStats,
  StabilityStatus,
  StudentProfile,
  ThemeMode,
  UnitMode,
} from '../types/kapla';

interface TopHudProps {
  stats: EngineStats;
  theme: ThemeMode;
  unitMode: UnitMode;
  moodLampEnabled: boolean;
  deskPropEnabled: boolean;
  muted: boolean;
  studentProfile: StudentProfile | null;
  classGalleryCount: number;
  onToggleUnitMode: () => void;
  onToggleMoodLampPanel: () => void;
  onToggleDeskPropPanel: () => void;
  onCaptureSketch: () => void;
  onToggleTheme: () => void;
  onToggleMute: () => void;
  onSelectCamera: (view: CameraView) => void;
  onOpenPresets: () => void;
  onOpenClassLogin: () => void;
  onOpenGallery: () => void;
  onOpenHelp: () => void;
}

const STABILITY_BADGE: Record<
  StabilityStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  stable: {
    label: '안정',
    badgeClass:
      'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    dotClass: 'bg-emerald-500',
  },
  tilting: {
    label: '흔들림',
    badgeClass:
      'bg-amber-500/20 text-amber-800 dark:text-amber-300 border-amber-500/40',
    dotClass: 'bg-amber-500 animate-pulse',
  },
  collapsing: {
    label: '무너지는 중!',
    badgeClass:
      'bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-500/40',
    dotClass: 'bg-rose-500 animate-ping',
  },
  paused: {
    label: '설계 중(정지)',
    badgeClass:
      'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
    dotClass: 'bg-sky-500',
  },
};

/**
 * 상단 플로팅 HUD:
 * 실측 치수(가로×세로×높이 cm/mm 전환), 무드등 스튜디오, 교재 도감, 스케치 도면 저장 버튼을 제공합니다.
 */
export const TopHud: React.FC<TopHudProps> = ({
  stats,
  theme,
  unitMode,
  moodLampEnabled,
  deskPropEnabled,
  muted,
  studentProfile,
  classGalleryCount,
  onToggleUnitMode,
  onToggleMoodLampPanel,
  onToggleDeskPropPanel,
  onCaptureSketch,
  onToggleTheme,
  onToggleMute,
  onSelectCamera,
  onOpenPresets,
  onOpenClassLogin,
  onOpenGallery,
  onOpenHelp,
}) => {
  const isDark = theme === 'dark' || moodLampEnabled;
  const badge = STABILITY_BADGE[stats.stability];

  const panelClass = isDark
    ? 'bg-zinc-900/82 border-zinc-700/70 text-zinc-100'
    : 'bg-white/85 border-amber-900/15 text-stone-800';

  const btnClass = isDark
    ? 'hover:bg-zinc-800 text-zinc-200 border-zinc-700/60'
    : 'hover:bg-amber-100/70 text-stone-700 border-amber-900/10';

  const mult = unitMode === 'mm' ? 10 : 1;
  const fmt = (cm: number) =>
    (cm * mult).toFixed(unitMode === 'mm' ? 0 : 1);

  return (
    <header className="pointer-events-none fixed top-3 left-3 right-3 z-20 flex flex-wrap items-start justify-between gap-2">
      {/* 좌측: 브랜드 로고 + 실시간 실측 계측 칩 */}
      <div className="pointer-events-auto flex flex-wrap items-center gap-2">
        <div
          className={`flex items-center gap-2.5 rounded-2xl border px-3 py-1.5 shadow-lg backdrop-blur-md ${panelClass}`}
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-600 text-white shadow-sm">
            <Layers className="h-4 w-4" />
          </div>
          <div className="leading-tight">
            <h1 className="font-display text-base tracking-wide">
              카프라 아틀리에
            </h1>
            <p
              className={`text-[10px] ${isDark ? 'text-zinc-400' : 'text-stone-500'}`}
            >
              실측 120×24×8mm 무드등 스케치 공방
            </p>
          </div>
        </div>

        {/* 실시간 블록 수 / 실측 치수(클릭 시 cm<->mm) / 안정도 */}
        <div
          className={`flex flex-wrap items-center gap-2 rounded-2xl border px-3 py-1.5 text-xs font-medium shadow-lg backdrop-blur-md ${panelClass}`}
        >
          <span className="flex items-center gap-1" title="현재 사용한 카프라 개수">
            <Box className="h-3.5 w-3.5 text-amber-600" />
            <span data-testid="block-count" className="tabular-nums font-bold">
              {stats.blockCount}
            </span>
            <span className="opacity-65">개</span>
          </span>

          <span className="opacity-25">|</span>

          <button
            type="button"
            data-testid="unit-toggle-btn"
            onClick={onToggleUnitMode}
            title="클릭하여 cm ↔ mm 실측 단위 전환"
            className="flex items-center gap-1 rounded-lg px-1.5 py-0.5 transition hover:bg-amber-500/15"
          >
            <Ruler className="h-3.5 w-3.5 text-amber-600" />
            <span data-testid="dimensions-text" className="tabular-nums font-semibold">
              {fmt(stats.dimensionsCm.width)}×{fmt(stats.dimensionsCm.depth)}×
              {fmt(stats.dimensionsCm.height)}
            </span>
            <span className="rounded bg-amber-500/20 px-1 text-[10px] font-bold text-amber-700 dark:text-amber-300">
              {unitMode}
            </span>
          </button>

          <span className="opacity-25">|</span>

          <span
            data-testid="stability-badge"
            className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badge.badgeClass}`}
          >
            <span className={`h-2 w-2 rounded-full ${badge.dotClass}`} />
            <Activity className="h-3 w-3" />
            {badge.label}
          </span>
        </div>
      </div>

      {/* 우측: 무드등, 도감·원리, 스케치 저장, 저장/열기, 시점, 유틸 */}
      <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
        <div
          className={`flex flex-wrap items-center gap-1 rounded-2xl border p-1 shadow-lg backdrop-blur-md ${panelClass}`}
        >
          <button
            type="button"
            data-testid="moodlamp-menu-btn"
            onClick={onToggleMoodLampPanel}
            className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-bold transition ${
              moodLampEnabled
                ? 'bg-amber-400 text-stone-950 shadow-md'
                : isDark
                  ? 'bg-zinc-800 text-amber-300 hover:bg-zinc-700'
                  : 'bg-amber-100 text-amber-900 hover:bg-amber-200'
            }`}
          >
            <Lightbulb className="h-3.5 w-3.5" />
            무드등
          </button>

          <button
            type="button"
            data-testid="deskprop-menu-btn"
            onClick={onToggleDeskPropPanel}
            title="연필꽂이·핸드폰 거치대용 실측 소품 피팅 가이드"
            className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-bold transition ${
              deskPropEnabled
                ? 'bg-emerald-500 text-white shadow-md'
                : isDark
                  ? 'bg-zinc-800 text-emerald-300 hover:bg-zinc-700'
                  : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
            }`}
          >
            <Pencil className="h-3.5 w-3.5" />
            소품 피팅
          </button>

          <button
            type="button"
            data-testid="presets-menu-btn"
            onClick={onOpenPresets}
            className="flex items-center gap-1.5 rounded-xl bg-amber-600 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-amber-700"
          >
            <BookOpen className="h-3.5 w-3.5" />
            도감 · 원리
          </button>

          <button
            type="button"
            data-testid="capture-sketch-btn"
            onClick={onCaptureSketch}
            title="현재 3D 화면과 실측 치수를 도면 이미지(PNG)로 저장"
            className={`flex items-center gap-1 rounded-xl border border-transparent px-2.5 py-1.5 text-xs font-medium transition ${btnClass}`}
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">스케치 저장</span>
          </button>

          <button
            type="button"
            data-testid="class-login-btn"
            onClick={onOpenClassLogin}
            title="우리반 클라우드 로그인 및 작품 자동 저장"
            className={`flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-bold transition ${
              studentProfile
                ? 'bg-indigo-600 text-white shadow-sm'
                : isDark
                  ? 'bg-zinc-800 text-indigo-300 hover:bg-zinc-700'
                  : 'bg-indigo-50 text-indigo-800 hover:bg-indigo-100'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>
              {studentProfile
                ? `${studentProfile.studentNumber}번 ${studentProfile.studentName}`
                : '우리반'}
            </span>
          </button>

          <button
            type="button"
            data-testid="gallery-menu-btn"
            onClick={onOpenGallery}
            title="우리반 공동 전시실 & 내 기기 보관함"
            className={`flex items-center gap-1 rounded-xl border border-transparent px-2.5 py-1.5 text-xs font-semibold transition ${btnClass}`}
          >
            <ImageIcon className="h-3.5 w-3.5 text-amber-600" />
            <span>전시실</span>
            {classGalleryCount > 0 && (
              <span className="rounded-full bg-indigo-500/20 px-1.5 text-[10px] font-bold text-indigo-700 dark:text-indigo-300">
                {classGalleryCount}
              </span>
            )}
          </button>
        </div>

        {/* 카메라 시점 프리셋 */}
        <div
          className={`hidden items-center gap-0.5 rounded-2xl border p-1 shadow-lg backdrop-blur-md lg:flex ${panelClass}`}
        >
          <Camera className="mx-1.5 h-3.5 w-3.5 text-amber-600" />
          {(
            [
              ['iso', '기본'],
              ['front', '정면'],
              ['side', '측면'],
              ['top', '위'],
            ] as [CameraView, string][]
          ).map(([view, label]) => (
            <button
              key={view}
              type="button"
              onClick={() => onSelectCamera(view)}
              className={`rounded-xl px-2 py-1 text-xs font-medium transition ${btnClass}`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* 사운드 / 테마 / 도움말 */}
        <div
          className={`flex items-center gap-1 rounded-2xl border p-1 shadow-lg backdrop-blur-md ${panelClass}`}
        >
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? '효과음 켜기' : '효과음 끄기'}
            title={muted ? '효과음 켜기' : '효과음 끄기'}
            className={`rounded-xl p-1.5 transition ${btnClass}`}
          >
            {muted ? (
              <VolumeX className="h-4 w-4 text-rose-500" />
            ) : (
              <Volume2 className="h-4 w-4 text-amber-600" />
            )}
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? '밝은 공방 모드' : '어두운 집중 모드'}
            title={isDark ? '밝은 공방 모드' : '어두운 집중 모드'}
            className={`rounded-xl p-1.5 transition ${btnClass}`}
          >
            {isDark ? (
              <Sun className="h-4 w-4 text-amber-400" />
            ) : (
              <Moon className="h-4 w-4 text-stone-600" />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenHelp}
            aria-label="조작방법"
            title="조작방법 (마우스·단축키 안내)"
            className={`flex items-center gap-1 rounded-xl px-2 py-1.5 text-xs font-bold transition ${btnClass}`}
          >
            <HelpCircle className="h-4 w-4 text-sky-600" />
            조작방법
          </button>
        </div>
      </div>
    </header>
  );
};
