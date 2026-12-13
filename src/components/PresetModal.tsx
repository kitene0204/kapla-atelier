import React, { useState } from 'react';
import { BookOpen, FlaskConical, Lightbulb, Pencil, Play, Sparkles, X } from 'lucide-react';
import { KAPLA_PRESETS } from '../engine/presets';
import type { PresetCategory, PresetInfo, ThemeMode } from '../types/kapla';

interface PresetModalProps {
  open: boolean;
  theme: ThemeMode;
  onClose: () => void;
  onSelectPreset: (preset: PresetInfo) => void;
  onStartBlueprint: (preset: PresetInfo) => void;
  onStartFreeBuild: () => void;
}

type ModalTab = PresetCategory | 'science';

const TABS: { id: ModalTab; label: string }[] = [
  { id: 'moodlamp', label: '💡 무드등 스페셜' },
  { id: 'desk', label: '✏️ 데스크 소품' },
  { id: 'freebuild', label: '🏛️ 자유 건축물' },
  { id: 'beginner', label: '🌱 초급편' },
  { id: 'intermediate', label: '🌿 중급편' },
  { id: 'advanced', label: '🌳 고급편' },
  { id: 'science', label: '🔬 과학 원리' },
];

const DIFFICULTY_COLOR: Record<PresetInfo['difficulty'], string> = {
  입문: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  도전: 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
  고급: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
};

/**
 * 교재 커리큘럼(초급/중급/고급) + 무드등 스페셜 13종 작품 도감 및 과학 원리(교재 p.7~8) 모달입니다.
 */
export const PresetModal: React.FC<PresetModalProps> = ({
  open,
  theme,
  onClose,
  onSelectPreset,
  onStartBlueprint,
  onStartFreeBuild,
}) => {
  const [activeTab, setActiveTab] = useState<ModalTab>('moodlamp');

  if (!open) return null;
  const isDark = theme === 'dark';

  const filteredPresets = KAPLA_PRESETS.filter((p) => p.category === activeTab);

  const launchExperiment = (presetId: PresetInfo['id']) => {
    const found = KAPLA_PRESETS.find((p) => p.id === presetId);
    if (found) {
      onSelectPreset(found);
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className={`atelier-scroll max-h-[88vh] w-full max-w-3xl overflow-y-auto rounded-3xl border p-5 shadow-2xl ${
          isDark
            ? 'border-zinc-700 bg-zinc-900 text-zinc-100'
            : 'border-amber-900/15 bg-stone-50 text-stone-800'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="font-display flex items-center gap-2 text-xl">
              <BookOpen className="h-5 w-5 text-amber-600" />
              카프라 작품 도감 & 과학 원리
            </h2>
            <p
              className={`mt-0.5 text-xs ${isDark ? 'text-zinc-400' : 'text-stone-500'}`}
            >
              완성품으로 균형을 실험하거나, "따라 쌓기"로 1층부터 직접 스케치해 보세요.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="rounded-xl p-1.5 opacity-70 transition hover:bg-black/10 hover:opacity-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 카테고리 탭 */}
        <div className="mb-4 flex flex-wrap gap-1.5 border-b border-current/10 pb-3">
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                  active
                    ? 'bg-amber-600 text-white shadow-sm'
                    : isDark
                      ? 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
                      : 'bg-white text-stone-700 hover:bg-amber-100'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* 과학 원리 탭 (교재 p.7~8) */}
        {activeTab === 'science' ? (
          <div className="space-y-3 text-xs leading-relaxed">
            <div
              className={`rounded-2xl border p-4 ${
                isDark
                  ? 'border-zinc-700 bg-zinc-800/70'
                  : 'border-amber-900/15 bg-white'
              }`}
            >
              <div className="mb-1.5 flex items-center gap-2 text-sm font-bold text-amber-600">
                <FlaskConical className="h-4 w-4" />
                카프라 황금 비율 1 : 3 : 15 (8mm : 24mm : 120mm)
              </div>
              <p className="opacity-85">
                두께(8mm) <strong>3장</strong>을 포개면 너비(24mm)와 같고, 너비(24mm) <strong>5개</strong>를 나란히 붙이면 길이(120mm)와 정확히 같아집니다.
                이 완벽한 정수 비율 덕분에 접착제나 자석 없이도 수십만 가지의 입체 구조물을 정교하게 맞물려 쌓을 수 있습니다.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div
                className={`flex flex-col justify-between rounded-2xl border p-4 ${
                  isDark ? 'border-zinc-700 bg-zinc-800/60' : 'border-amber-900/15 bg-white'
                }`}
              >
                <div>
                  <h3 className="mb-1 text-sm font-bold">1. 무게중심의 원리 (기울기 전환)</h3>
                  <p className="opacity-80">
                    한쪽 방향으로 계속 이동하며 쌓으면 무게중심이 바닥 지지면 바깥으로 벗어나 무너지게 됩니다.
                    한계에 다다르기 직전 반대 방향으로 꺾어 쌓으면 무게중심이 다시 안쪽으로 돌아와 균형을 유지합니다.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => launchExperiment('zigzag')}
                  className="mt-3 self-start rounded-xl bg-amber-600/15 px-3 py-1.5 font-bold text-amber-700 hover:bg-amber-600/25 dark:text-amber-300"
                >
                  비스듬히 꺾어쌓기로 실험하기 →
                </button>
              </div>

              <div
                className={`flex flex-col justify-between rounded-2xl border p-4 ${
                  isDark ? 'border-zinc-700 bg-zinc-800/60' : 'border-amber-900/15 bg-white'
                }`}
              >
                <div>
                  <h3 className="mb-1 text-sm font-bold">2. 힘의 분산의 원리 (팔각탑)</h3>
                  <p className="opacity-80">
                    팔각탑 한 층에는 4개의 블록이 힘을 나누어 받으며 서로 연결되어 있습니다.
                    각 블록이 전체 중력의 1/4씩만 부담하기 때문에 중간 층 블록 1개를 조심스럽게 빼내어도 탑이 무너지지 않습니다!
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => launchExperiment('octagon_lamp')}
                  className="mt-3 self-start rounded-xl bg-amber-600/15 px-3 py-1.5 font-bold text-amber-700 hover:bg-amber-600/25 dark:text-amber-300"
                >
                  팔각 무드등에서 블록 빼보기 →
                </button>
              </div>

              <div
                className={`flex flex-col justify-between rounded-2xl border p-4 ${
                  isDark ? 'border-zinc-700 bg-zinc-800/60' : 'border-amber-900/15 bg-white'
                }`}
              >
                <div>
                  <h3 className="mb-1 text-sm font-bold">3. 중심축과 좌우 균형</h3>
                  <p className="opacity-80">
                    블록 1개 위에 양쪽으로 2개를 걸쳐 놓으려면, 반대쪽이나 위쪽 중앙에 균형을 잡아줄 무게가 필요합니다.
                    나뭇가지가 사방으로 뻗은 나무도 중심축이 일치하면 거뜬히 서 있습니다.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => launchExperiment('tree')}
                  className="mt-3 self-start rounded-xl bg-amber-600/15 px-3 py-1.5 font-bold text-amber-700 hover:bg-amber-600/25 dark:text-amber-300"
                >
                  원목 나무 무게중심 확인하기 →
                </button>
              </div>

              <div
                className={`flex flex-col justify-between rounded-2xl border p-4 ${
                  isDark ? 'border-zinc-700 bg-zinc-800/60' : 'border-amber-900/15 bg-white'
                }`}
              >
                <div>
                  <h3 className="mb-1 text-sm font-bold">4. 무게추와 외팔보 아치</h3>
                  <p className="opacity-80">
                    허공으로 다리를 뻗을 때 바깥쪽에 무거운 블록(무게추)을 눌러주면 지렛대 원리 덕분에 중앙 다리가 허공에 뜰 수 있습니다.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => launchExperiment('arch')}
                  className="mt-3 self-start rounded-xl bg-amber-600/15 px-3 py-1.5 font-bold text-amber-700 hover:bg-amber-600/25 dark:text-amber-300"
                >
                  외팔보 아치 다리 실험하기 →
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* 작품 프리셋 카드 그리드 */
          <div className="space-y-3">
            {activeTab === 'freebuild' && (
              <div
                className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border p-3.5 ${
                  isDark
                    ? 'border-amber-500/30 bg-amber-500/10'
                    : 'border-amber-500/30 bg-amber-50'
                }`}
              >
                <div className="text-xs">
                  <div className="font-bold text-amber-800 dark:text-amber-300">
                    나만의 자유 건축물 만들기
                  </div>
                  <div className="mt-0.5 opacity-80">
                    깨끗한 100cm 작업대에서 시작해 <strong>자동회전</strong>과 <strong>+1층 (B)</strong>으로 자유롭게 쌓아보세요!
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="start-freebuild-btn"
                  onClick={() => {
                    onStartFreeBuild();
                    onClose();
                  }}
                  className="shrink-0 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-amber-700"
                >
                  ✨ 빈 작업대에서 시작하기
                </button>
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              {filteredPresets.map((preset) => (
              <div
                key={preset.id}
                className={`flex flex-col justify-between rounded-2xl border p-4 transition ${
                  isDark
                    ? 'border-zinc-700/80 bg-zinc-800/70'
                    : 'border-amber-900/15 bg-white shadow-xs'
                }`}
              >
                <div>
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1.5">
                    <span className="font-display text-base">{preset.title}</span>
                    <div className="flex items-center gap-1">
                      {preset.lampCompatible && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                          <Lightbulb className="h-3 w-3" /> LED 추천
                        </span>
                      )}
                      {preset.recommendedDeskProp && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                          <Pencil className="h-3 w-3" /> 실측 피팅
                        </span>
                      )}
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${DIFFICULTY_COLOR[preset.difficulty]}`}
                      >
                        {preset.difficulty} · {preset.blocks.length}개
                      </span>
                    </div>
                  </div>

                  {preset.pageRef && (
                    <div className="mb-1 text-[10px] font-semibold text-amber-600">
                      📖 {preset.pageRef}
                    </div>
                  )}

                  <p
                    className={`text-xs leading-relaxed ${
                      isDark ? 'text-zinc-300' : 'text-stone-600'
                    }`}
                  >
                    {preset.subtitle}
                  </p>
                </div>

                <div className="mt-3 space-y-2">
                  <p className="rounded-xl bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                    💡 {preset.tip}
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectPreset(preset);
                        onClose();
                      }}
                      className="flex flex-1 items-center justify-center gap-1 rounded-xl bg-amber-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-amber-700"
                    >
                      <Play className="h-3.5 w-3.5" />
                      완성품 보기
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onStartBlueprint(preset);
                        onClose();
                      }}
                      className={`flex flex-1 items-center justify-center gap-1 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                        isDark
                          ? 'border-sky-500/40 bg-sky-500/15 text-sky-300 hover:bg-sky-500/25'
                          : 'border-sky-500/40 bg-sky-50 text-sky-700 hover:bg-sky-100'
                      }`}
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      따라 쌓기
                    </button>
                  </div>
                </div>
              </div>
            ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
