import React from 'react';
import { HelpCircle, X } from 'lucide-react';
import type { ThemeMode } from '../types/kapla';

interface HelpModalProps {
  open: boolean;
  theme: ThemeMode;
  onClose: () => void;
}

/**
 * 마우스/키보드 단축키, 실제 사이즈 무드등 스케치 팁 안내 모달입니다.
 */
export const HelpModal: React.FC<HelpModalProps> = ({ open, theme, onClose }) => {
  if (!open) return null;
  const isDark = theme === 'dark';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className={`atelier-scroll max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-3xl border p-5 shadow-2xl ${
          isDark
            ? 'border-zinc-700 bg-zinc-900 text-zinc-100'
            : 'border-amber-900/15 bg-stone-50 text-stone-800'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display flex items-center gap-2 text-xl">
            <HelpCircle className="h-5 w-5 text-amber-600" />
            카프라 아틀리에 사용 안내
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="rounded-xl p-1.5 opacity-70 transition hover:bg-black/10 hover:opacity-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 text-xs leading-relaxed">
          <section className="rounded-2xl border border-current/10 p-3.5">
            <h3 className="mb-2 text-sm font-bold text-amber-600">
              실제 사이즈(120 × 24 × 8 mm) 무드등 스케치 팁
            </h3>
            <ul className="space-y-1 opacity-85">
              <li>• 바닥 커팅매트는 <strong>100cm × 100cm</strong> 실측이며, 굵은 눈금 1칸이 <strong>10cm</strong>입니다.</li>
              <li>• 상단 <strong>💡 무드등</strong> 패널에서 수업에 쓸 <strong>LED 받침대(Ø38 / Ø80 / Ø100mm)</strong>를 먼저 바닥에 두고, 둘레에 닿지 않게 쌓아 보세요.</li>
              <li>• 상단 치수 숫자를 클릭하면 <strong>cm ↔ mm</strong> 단위를 즉시 바꿀 수 있고, <strong>스케치 저장</strong>으로 도면 이미지를 저장할 수 있습니다.</li>
            </ul>
          </section>

          <section className="rounded-2xl border border-current/10 p-3.5">
            <h3 className="mb-2 text-sm font-bold text-amber-600">
              마우스 & 키보드 단축키
            </h3>
            <div className="grid grid-cols-2 gap-1.5 opacity-90">
              <div><kbd className="rounded border px-1.5 py-0.5">1</kbd> / <kbd className="rounded border px-1.5 py-0.5">2</kbd> / <kbd className="rounded border px-1.5 py-0.5">3</kbd> : 눕히기/가로/세로</div>
              <div><kbd className="rounded border px-1.5 py-0.5">Q</kbd> / <kbd className="rounded border px-1.5 py-0.5">E</kbd> / <kbd className="rounded border px-1.5 py-0.5">R</kbd> : 수평 회전</div>
              <div><kbd className="rounded border px-1.5 py-0.5">T</kbd> / <kbd className="rounded border px-1.5 py-0.5">G</kbd> : 경사 기울기 조절</div>
              <div><kbd className="rounded border px-1.5 py-0.5">B</kbd> : 바로 위 +1층 연속 쌓기</div>
              <div><kbd className="rounded border px-1.5 py-0.5">Shift</kbd> (누른 채) : 자석 정렬 잠시 끄기(자유 배치)</div>
              <div><kbd className="rounded border px-1.5 py-0.5">Space</kbd> : 중력 ON / 설계 중(정지)</div>
              <div><kbd className="rounded border px-1.5 py-0.5">Ctrl+Z</kbd> : 직전 상태로 되돌리기</div>
            </div>
            <p className="mt-2.5 rounded-xl bg-sky-500/10 px-3 py-2 text-xs leading-relaxed text-sky-700 dark:text-sky-300">
              🧲 <b>자석 정렬</b>: 다른 카프라 윗면에 올리면 아래 블록의 <b>중앙 · 양 끝 · 1/3 지점</b>에 &quot;착&quot; 붙고,
              방향도 아래 블록과 <b>같은 방향 또는 직각</b>으로 맞춰져요. 붙으면 미리보기가 밝은 초록빛이 되고 하늘색 점선 안내선이 보여요.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
};
