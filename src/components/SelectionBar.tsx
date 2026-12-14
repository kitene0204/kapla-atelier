import React from 'react';
import {
  AlignCenterVertical,
  ArrowDownToLine,
  Copy,
  FlipHorizontal2,
  Group,
  Trash2,
  Ungroup,
} from 'lucide-react';
import type { SelectionInfo } from '../types/kapla';

export type EditCommand =
  | 'group'
  | 'ungroup'
  | 'toggleAlign'
  | 'toggleMirror'
  | 'duplicate'
  | 'drop'
  | 'remove';

interface SelectionBarProps {
  panelClass: string;
  subBtnClass: string;
  selection: SelectionInfo;
  onEdit: (command: EditCommand) => void;
}

/** 블록을 선택했을 때 뜨는 팅커캐드식 편집 버튼 줄 */
export const SelectionBar: React.FC<SelectionBarProps> = ({
  panelClass,
  subBtnClass,
  selection,
  onEdit,
}) => {
  const { count, grouped, mode } = selection;

  const buttons: {
    command: EditCommand;
    label: string;
    keys: string;
    icon: React.ReactNode;
    disabled: boolean;
    active?: boolean;
  }[] = [
    { command: 'group', label: '그룹', keys: 'Ctrl+G', icon: <Group className="h-3.5 w-3.5" />, disabled: count < 2 },
    { command: 'ungroup', label: '해제', keys: 'Ctrl+Shift+G', icon: <Ungroup className="h-3.5 w-3.5" />, disabled: !grouped },
    { command: 'toggleAlign', label: '정렬', keys: 'L', icon: <AlignCenterVertical className="h-3.5 w-3.5" />, disabled: count < 2, active: mode === 'align' },
    { command: 'toggleMirror', label: '반전', keys: 'M', icon: <FlipHorizontal2 className="h-3.5 w-3.5" />, disabled: count < 1, active: mode === 'mirror' },
    { command: 'duplicate', label: '복제', keys: 'Ctrl+D', icon: <Copy className="h-3.5 w-3.5" />, disabled: count < 1 },
    { command: 'drop', label: '내려놓기', keys: 'D', icon: <ArrowDownToLine className="h-3.5 w-3.5" />, disabled: count < 1 },
    { command: 'remove', label: '삭제', keys: 'Del', icon: <Trash2 className="h-3.5 w-3.5" />, disabled: count < 1 },
  ];

  const hint =
    mode === 'align'
      ? '색 점을 누르면 정렬 · 블록을 누르면 기준 지정 · Esc 닫기'
      : mode === 'mirror'
        ? '화살표를 누르면 그 방향으로 뒤집기 · Esc 닫기'
        : count === 0
          ? '블록을 클릭하거나 빈 곳을 드래그해 여러 개 선택'
          : '끌기=이동 · 색 고리=회전 · 검은 화살표=높이';

  return (
    <div
      className={`pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-2xl border px-3 py-1.5 shadow-lg backdrop-blur-md ${panelClass}`}
    >
      <span className="text-xs font-bold tabular-nums">{count}개 선택</span>
      {buttons.map((b) => (
        <button
          key={b.command}
          type="button"
          onClick={() => onEdit(b.command)}
          disabled={b.disabled}
          title={`${b.label} (${b.keys})`}
          className={`flex items-center gap-1 rounded-xl border px-2.5 py-1 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
            b.active ? 'border-sky-600 bg-sky-600 text-white' : subBtnClass
          }`}
        >
          {b.icon}
          {b.label}
        </button>
      ))}
      <span className="w-full text-center text-[11px] opacity-65">{hint}</span>
    </div>
  );
};
