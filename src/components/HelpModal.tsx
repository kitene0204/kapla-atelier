import React from 'react';
import { HelpCircle, X } from 'lucide-react';
import type { ThemeMode } from '../types/kapla';

interface HelpModalProps {
  open: boolean;
  theme: ThemeMode;
  onClose: () => void;
}

/** [제목, [조작, 설명][]] */
const GUIDE: [string, [string, string][]][] = [
  [
    '🖱️ 마우스',
    [
      ['우클릭 드래그', '시점 돌려 보기'],
      ['휠 버튼 드래그 / Shift+우클릭 드래그', '화면 옮기기'],
      ['휠', '확대·축소'],
      ['블록 드래그', '바로 옮기기 (쌓기·선택 모드 모두)'],
      ['Shift + 드래그', '가로 또는 세로 한 방향으로만 옮기기'],
      ['Alt + 드래그', '복사본을 끌어내기'],
    ],
  ],
  [
    '🧱 선택하기 (선택·이동 도구, V)',
    [
      ['클릭', '블록 선택 (그룹은 통째로)'],
      ['Shift + 클릭', '여러 개 선택 / 선택에서 빼기'],
      ['빈 곳 드래그', '네모 안의 블록 한꺼번에 선택'],
      ['Ctrl + A', '모두 선택'],
      ['Esc', '드래그 취소 · 선택 해제'],
    ],
  ],
  [
    '🔄 돌리기 · 높이',
    [
      ['색 고리 드래그', '초록=수평, 빨강·파랑=세우고 눕히기 (15° 단위)'],
      ['고리 드래그 + Shift / Ctrl', '45° 단위 / 1° 단위'],
      ['검은 화살표(▲) 드래그', '위아래로 높이 조절'],
      ['Q · E · R', '선택한 블록 수평 회전 (R은 90°)'],
      ['T · G', '선택한 블록 기울이기'],
    ],
  ],
  [
    '⌨️ 편집 단축키',
    [
      ['Ctrl + G', '그룹 만들기'],
      ['Ctrl + Shift + G', '그룹 풀기'],
      ['L', '정렬 — 색 점을 눌러 끝·가운데 맞춤 (블록을 누르면 기준)'],
      ['M', '좌우·앞뒤·위아래 반전 — 화살표 클릭'],
      ['Ctrl + C / Ctrl + V', '복사 / 붙여넣기'],
      ['Ctrl + D', '복제 — 옮기거나 돌린 뒤 또 누르면 같은 간격으로 반복'],
      ['D', '아래로 내려놓기'],
      ['방향키 (+Shift)', '1mm (10mm) 이동'],
      ['Ctrl + ↑ ↓ / PageUp · PageDown', '높이 이동'],
      ['Delete', '선택 삭제'],
      ['Ctrl + Z / Ctrl + Y', '되돌리기 / 다시 실행'],
      ['F', '선택한 블록(없으면 전체) 가까이 보기'],
    ],
  ],
  [
    '🔨 쌓기 (쌓기 도구)',
    [
      ['1 · 2 · 3', '눕히기 / 가로 세우기 / 세로 세우기'],
      ['Q · E · R · T · G', '놓을 블록의 회전·기울기'],
      ['B', '바로 위 +1층 쌓기'],
      ['Shift (누른 채)', '자석 정렬 잠시 끄기'],
      ['Space', '중력 ON / 설계 중(정지)'],
    ],
  ],
];

/**
 * 마우스/키보드 조작방법과 실제 사이즈 무드등 스케치 팁 안내 모달입니다.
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
        className={`atelier-scroll max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-3xl border p-5 shadow-2xl ${
          isDark
            ? 'border-zinc-700 bg-zinc-900 text-zinc-100'
            : 'border-amber-900/15 bg-stone-50 text-stone-800'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display flex items-center gap-2 text-xl">
            <HelpCircle className="h-5 w-5 text-amber-600" />
            조작방법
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
          <p className="rounded-xl bg-sky-500/10 px-3 py-2 text-sky-700 dark:text-sky-300">
            💡 <b>중력 ON</b>이면 옮긴 블록이 아래 물건 위에 내려앉고, 받침이 없으면 떨어져요.
            공중에 띄우며 조립하려면 <b>Space</b>를 눌러 <b>설계 중(정지)</b>로 바꾸세요.
            그룹은 함께 선택·이동되지만 접착제는 아니라서, 중력을 켜면 물리 법칙은 그대로 받아요.
          </p>

          {GUIDE.map(([title, rows]) => (
            <section key={title} className="rounded-2xl border border-current/10 p-3.5">
              <h3 className="mb-2 text-sm font-bold text-amber-600">{title}</h3>
              <dl className="grid grid-cols-[minmax(9rem,auto)_1fr] gap-x-3 gap-y-1.5">
                {rows.map(([key, desc]) => (
                  <React.Fragment key={key}>
                    <dt>
                      <kbd className="rounded border px-1.5 py-0.5 font-sans font-semibold">{key}</kbd>
                    </dt>
                    <dd className="opacity-85">{desc}</dd>
                  </React.Fragment>
                ))}
              </dl>
            </section>
          ))}

          <p className="rounded-xl bg-sky-500/10 px-3 py-2 text-sky-700 dark:text-sky-300">
            🧲 <b>자석 정렬</b>: 다른 카프라 윗면에 올리면 아래 블록의 <b>중앙 · 양 끝 · 1/3 지점</b>에 &quot;착&quot; 붙고,
            방향도 아래 블록과 <b>같은 방향 또는 직각</b>으로 맞춰져요.
          </p>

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
        </div>
      </div>
    </div>
  );
};
