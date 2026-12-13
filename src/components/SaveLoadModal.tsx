import React, { useEffect, useRef, useState } from 'react';
import { Download, FolderOpen, Save, Trash2, Upload, X } from 'lucide-react';
import type { SaveSlot, SerializedBlock, ThemeMode } from '../types/kapla';

interface SaveLoadModalProps {
  open: boolean;
  theme: ThemeMode;
  onClose: () => void;
  onExportCurrent: () => SerializedBlock[];
  onLoadBlocks: (blocks: SerializedBlock[]) => void;
}

const STORAGE_KEY = 'kapla_atelier_save_slots_v1';
const SLOT_IDS = ['slot_1', 'slot_2', 'slot_3'];

function readSlotsFromStorage(): Record<string, SaveSlot> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, SaveSlot>) : {};
  } catch {
    return {};
  }
}

/**
 * 브라우저 로컬 저장소 3개 슬롯 + JSON 파일 내보내기/불러오기 모달입니다.
 */
export const SaveLoadModal: React.FC<SaveLoadModalProps> = ({
  open,
  theme,
  onClose,
  onExportCurrent,
  onLoadBlocks,
}) => {
  const [slots, setSlots] = useState<Record<string, SaveSlot>>({});
  const [slotName, setSlotName] = useState('내 카프라 작품');
  const [message, setMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setSlots(readSlotsFromStorage());
      setMessage(null);
    }
  }, [open]);

  if (!open) return null;
  const isDark = theme === 'dark';

  const persistSlots = (next: Record<string, SaveSlot>) => {
    setSlots(next);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  };

  const handleSaveSlot = (slotId: string) => {
    const blocks = onExportCurrent();
    if (blocks.length === 0) {
      setMessage('저장할 블록이 작업대에 없습니다.');
      return;
    }

    const next: Record<string, SaveSlot> = {
      ...slots,
      [slotId]: {
        slotId,
        name: slotName.trim() || '내 카프라 작품',
        savedAt: new Date().toLocaleString('ko-KR'),
        blockCount: blocks.length,
        blocks,
      },
    };
    persistSlots(next);
    setMessage('슬롯에 안전하게 저장되었습니다.');
  };

  const handleLoadSlot = (slot: SaveSlot) => {
    onLoadBlocks(slot.blocks);
    onClose();
  };

  const handleDeleteSlot = (slotId: string) => {
    const next = { ...slots };
    delete next[slotId];
    persistSlots(next);
  };

  const handleDownloadJson = () => {
    const blocks = onExportCurrent();
    if (blocks.length === 0) {
      setMessage('내보낼 블록이 작업대에 없습니다.');
      return;
    }
    const blob = new Blob([JSON.stringify({ version: 1, blocks }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kapla-atelier-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setMessage('JSON 파일로 내보냈습니다.');
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const blocks = Array.isArray(parsed) ? parsed : parsed?.blocks;
        if (Array.isArray(blocks) && blocks.length > 0) {
          onLoadBlocks(blocks as SerializedBlock[]);
          onClose();
        } else {
          setMessage('유효한 카프라 블록 데이터가 없습니다.');
        }
      } catch {
        setMessage('JSON 파일을 읽는 중 오류가 발생했습니다.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className={`w-full max-w-lg rounded-3xl border p-5 shadow-2xl ${
          isDark
            ? 'border-zinc-700 bg-zinc-900 text-zinc-100'
            : 'border-amber-900/15 bg-stone-50 text-stone-800'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-xl">작품 저장 및 불러오기</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="rounded-xl p-1.5 opacity-70 transition hover:bg-black/10 hover:opacity-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mb-3">
          <label className="mb-1 block text-xs font-semibold opacity-75">
            저장할 작품 이름
          </label>
          <input
            type="text"
            value={slotName}
            onChange={(e) => setSlotName(e.target.value)}
            maxLength={28}
            className={`w-full rounded-xl border px-3 py-2 text-sm outline-none focus:border-amber-500 ${
              isDark
                ? 'border-zinc-700 bg-zinc-800 text-zinc-100'
                : 'border-stone-300 bg-white text-stone-800'
            }`}
          />
        </div>

        <div className="space-y-2">
          {SLOT_IDS.map((id, idx) => {
            const slot = slots[id];
            return (
              <div
                key={id}
                className={`flex items-center justify-between rounded-2xl border px-3.5 py-2.5 ${
                  isDark
                    ? 'border-zinc-700/80 bg-zinc-800/70'
                    : 'border-stone-200 bg-white'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold">
                    {slot ? slot.name : `빈 슬롯 ${idx + 1}`}
                  </div>
                  <div className="text-[11px] opacity-65">
                    {slot
                      ? `${slot.blockCount}개 블록 · ${slot.savedAt}`
                      : '저장된 작품 없음'}
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleSaveSlot(id)}
                    className="flex items-center gap-1 rounded-xl bg-amber-600 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-amber-700"
                  >
                    <Save className="h-3.5 w-3.5" />
                    저장
                  </button>
                  {slot && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleLoadSlot(slot)}
                        className="flex items-center gap-1 rounded-xl border border-emerald-600/30 bg-emerald-500/15 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-500/25 dark:text-emerald-300"
                      >
                        <FolderOpen className="h-3.5 w-3.5" />
                        열기
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSlot(id)}
                        aria-label="슬롯 삭제"
                        className="rounded-xl p-1.5 text-rose-500 transition hover:bg-rose-500/15"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* JSON 파일 내보내기 / 가져오기 */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-current/10 pt-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadJson}
              className="flex items-center gap-1.5 rounded-xl border border-current/15 px-3 py-1.5 text-xs font-semibold transition hover:bg-black/5"
            >
              <Download className="h-3.5 w-3.5" />
              JSON 내보내기
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1.5 rounded-xl border border-current/15 px-3 py-1.5 text-xs font-semibold transition hover:bg-black/5"
            >
              <Upload className="h-3.5 w-3.5" />
              JSON 불러오기
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              onChange={handleFileImport}
              className="hidden"
            />
          </div>

          {message && (
            <span className="text-xs font-medium text-amber-600">{message}</span>
          )}
        </div>
      </div>
    </div>
  );
};
