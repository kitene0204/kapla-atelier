import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Download,
  FolderOpen,
  Heart,
  Image as ImageIcon,
  KeyRound,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  UploadCloud,
  Users,
  X,
} from 'lucide-react';
import type {
  ClassGalleryItem,
  DeskPropConfig,
  LocalSavedCreation,
  MoodLampConfig,
  SerializedBlock,
  StudentProfile,
  ThemeMode,
} from '../types/kapla';
import { verifyTeacherPin } from '../utils/crypto';
import {
  deleteClassCreation,
  deleteClassCreationAsTeacher,
  getUrlClassCode,
  isSupabaseConfigured,
  likeClassCreation,
  listClassCreations,
  publishClassCreation,
} from '../utils/supabaseClient';

interface GalleryModalProps {
  open: boolean;
  theme: ThemeMode;
  studentProfile: StudentProfile | null;
  currentBlocks: SerializedBlock[];
  dimensionsText: string;
  moodLampConfig: MoodLampConfig;
  deskPropConfig: DeskPropConfig;
  onCaptureThumbnail: () => string;
  onClose: () => void;
  onOpenClassLogin: () => void;
  onLoadBuild: (
    blocks: SerializedBlock[],
    moodLamp?: MoodLampConfig,
    deskProp?: DeskPropConfig,
  ) => void;
  onStartCustomBlueprint: (title: string, blocks: SerializedBlock[]) => void;
  onUpdateClassCount: (count: number) => void;
}

const LOCAL_GALLERY_KEY = 'kapla_atelier_local_gallery_v1';

function readLocalCreations(): LocalSavedCreation[] {
  try {
    const raw = localStorage.getItem(LOCAL_GALLERY_KEY);
    return raw ? (JSON.parse(raw) as LocalSavedCreation[]) : [];
  } catch {
    return [];
  }
}

/**
 * 카프라 아틀리에 전시실 & 내 기기 보관함 모달
 * - 🏫 우리반 전시실 (Supabase): 친구들과 작품 전시, 좋아요, 불러오기, 따라 쌓기!
 * - 💾 내 기기 보관함: 3D 썸네일 저장 및 JSON 파일 백업/불러오기
 */
export const GalleryModal: React.FC<GalleryModalProps> = ({
  open,
  theme,
  studentProfile,
  currentBlocks,
  dimensionsText,
  moodLampConfig,
  deskPropConfig,
  onCaptureThumbnail,
  onClose,
  onOpenClassLogin,
  onLoadBuild,
  onStartCustomBlueprint,
  onUpdateClassCount,
}) => {
  const [tab, setTab] = useState<'class' | 'local'>(() =>
    isSupabaseConfigured() ? 'class' : 'local',
  );
  const [title, setTitle] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  // 내 기기 보관함
  const [localItems, setLocalItems] = useState<LocalSavedCreation[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // 우리반 전시실
  const [classItems, setClassItems] = useState<ClassGalleryItem[]>([]);
  const [classLoading, setClassLoading] = useState(false);
  const [classError, setClassError] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);

  const defaultClassCode =
    studentProfile?.classCode ?? getUrlClassCode() ?? 'kapla1';
  const [customClassCode, setCustomClassCode] = useState<string | null>(null);
  const [classInput, setClassInput] = useState(defaultClassCode);
  const activeClassCode = customClassCode ?? defaultClassCode;

  // 담임 관리 모드
  const [teacherMode, setTeacherMode] = useState(false);
  const [teacherPinOpen, setTeacherPinOpen] = useState(false);
  const [teacherPinInput, setTeacherPinInput] = useState('');
  const [teacherPinError, setTeacherPinError] = useState(false);

  const fetchClassGallery = useCallback(async () => {
    if (!isSupabaseConfigured()) return;
    setClassLoading(true);
    setClassError(null);
    const res = await listClassCreations(activeClassCode);
    setClassItems(res.items);
    if (!res.error) onUpdateClassCount(res.items.length);
    if (res.error) setClassError(res.error);
    setClassLoading(false);
  }, [activeClassCode, onUpdateClassCount]);

  useEffect(() => {
    if (!open) return;
    setLocalItems(readLocalCreations());
    setNotice(null);
    if (tab === 'class' && isSupabaseConfigured()) {
      void fetchClassGallery();
    }
  }, [open, tab, fetchClassGallery]);

  if (!open) return null;
  const isDark = theme === 'dark';
  const blockCount = currentBlocks.length;

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 2600);
  };

  const handleSaveLocal = () => {
    if (blockCount === 0) return;
    const item: LocalSavedCreation = {
      id: `loc_${Date.now()}`,
      title: title.trim() || `내 카프라 작품 #${localItems.length + 1}`,
      thumbnail: onCaptureThumbnail(),
      blockCount,
      dimensionsText,
      blocks: currentBlocks,
      moodLamp: moodLampConfig,
      deskProp: deskPropConfig,
      createdAt: new Date().toLocaleDateString('ko-KR'),
    };
    const next = [item, ...localItems];
    setLocalItems(next);
    localStorage.setItem(LOCAL_GALLERY_KEY, JSON.stringify(next));
    setTitle('');
    showNotice('✅ 내 기기 보관함에 저장되었어요!');
  };

  const handleDeleteLocal = (id: string) => {
    const next = localItems.filter((item) => item.id !== id);
    setLocalItems(next);
    localStorage.setItem(LOCAL_GALLERY_KEY, JSON.stringify(next));
  };

  const handlePublishToClass = async () => {
    if (blockCount === 0 || !studentProfile) return;
    setPublishing(true);
    setClassError(null);
    const cleanTitle =
      title.trim() || `${studentProfile.studentName}의 카프라 작품`;
    const thumb = onCaptureThumbnail();
    const res = await publishClassCreation(
      studentProfile,
      cleanTitle,
      thumb,
      dimensionsText,
      currentBlocks,
      moodLampConfig,
      deskPropConfig,
    );
    setPublishing(false);
    if (res.ok) {
      setTitle('');
      showNotice('🏫 우리반 전시실에 작품이 올라갔어요!');
      await fetchClassGallery();
    } else {
      setClassError(`올리기 실패: ${res.error}`);
    }
  };

  const handleLike = async (item: ClassGalleryItem) => {
    setClassItems((prev) =>
      prev.map((c) => (c.id === item.id ? { ...c, likes: c.likes + 1 } : c)),
    );
    await likeClassCreation(item.id, item.likes);
  };

  const handleDeleteClassItem = async (item: ClassGalleryItem) => {
    const isMine = Boolean(
      studentProfile && studentProfile.studentId === item.studentId,
    );
    if (!teacherMode && !isMine) return;

    const okConfirm = window.confirm(
      `'${item.title}' (${item.studentNumber}번 ${item.studentName}) 작품을 전시실에서 삭제할까요?`,
    );
    if (!okConfirm) return;

    const ok = teacherMode
      ? await deleteClassCreationAsTeacher(item.id)
      : await deleteClassCreation(item.id, studentProfile!.studentId);

    if (ok) {
      setClassItems((prev) => {
        const next = prev.filter((c) => c.id !== item.id);
        onUpdateClassCount(next.length);
        return next;
      });
    }
  };

  const handleTeacherUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    const valid = await verifyTeacherPin(teacherPinInput);
    if (valid) {
      setTeacherMode(true);
      setTeacherPinOpen(false);
      setTeacherPinInput('');
      setTeacherPinError(false);
    } else {
      setTeacherPinError(true);
    }
  };

  const handleDownloadJson = () => {
    if (blockCount === 0) return;
    const blob = new Blob(
      [JSON.stringify({ version: 2, blocks: currentBlocks, moodLamp: moodLampConfig, deskProp: deskPropConfig }, null, 2)],
      { type: 'application/json' },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kapla-atelier-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showNotice('JSON 도면 파일로 내보냈습니다.');
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const blocks = Array.isArray(parsed) ? parsed : parsed?.blocks;
        if (Array.isArray(blocks) && blocks.length > 0) {
          onLoadBuild(
            blocks as SerializedBlock[],
            parsed?.moodLamp,
            parsed?.deskProp,
          );
          onClose();
        } else {
          showNotice('유효한 카프라 블록 데이터가 없습니다.');
        }
      } catch {
        showNotice('JSON 파일을 읽는 중 오류가 발생했습니다.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 backdrop-blur-xs sm:p-6"
      onClick={onClose}
    >
      <div
        className={`flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border shadow-2xl ${
          isDark
            ? 'border-zinc-700 bg-zinc-900 text-zinc-100'
            : 'border-amber-900/15 bg-stone-50 text-stone-800'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* 헤더 */}
        <div
          className={`flex items-center justify-between border-b px-5 py-4 ${
            isDark
              ? 'border-zinc-800 bg-zinc-800/70'
              : 'border-amber-900/10 bg-amber-50/80'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-600 text-white shadow-sm">
              <ImageIcon className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-xl">카프라 아틀리에 전시실</h2>
              <p className="text-xs opacity-70">
                우리반 친구들의 작품을 구경·따라 쌓기 하고 내 작품도 전시해 보세요!
              </p>
            </div>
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

        {/* 탭 바 */}
        <div
          className={`flex flex-wrap items-center gap-2 border-b px-5 py-2.5 ${
            isDark ? 'border-zinc-800 bg-zinc-900' : 'border-stone-200 bg-white'
          }`}
        >
          <button
            type="button"
            onClick={() => setTab('class')}
            className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              tab === 'class'
                ? 'bg-indigo-600 text-white shadow-sm'
                : isDark
                  ? 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
                  : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>🏫 우리반 전시실</span>
            {classItems.length > 0 && (
              <span className="rounded-full bg-white/25 px-1.5 text-[10px]">
                {classItems.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setTab('local')}
            className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              tab === 'local'
                ? 'bg-amber-600 text-white shadow-sm'
                : isDark
                  ? 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
                  : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
            }`}
          >
            <Save className="h-3.5 w-3.5" />
            <span>💾 내 기기 보관함 ({localItems.length})</span>
          </button>

          {tab === 'class' && (
            <div className="ml-auto flex flex-wrap items-center gap-1.5 text-xs">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setCustomClassCode(
                    classInput.trim().toLowerCase() || 'kapla1',
                  );
                }}
                className="flex items-center gap-1"
              >
                <span className="opacity-65">반:</span>
                <input
                  type="text"
                  value={classInput}
                  onChange={(e) => setClassInput(e.target.value)}
                  className={`w-20 rounded-xl border px-2 py-1 text-xs font-bold outline-none focus:border-indigo-500 ${
                    isDark
                      ? 'border-zinc-700 bg-zinc-800'
                      : 'border-indigo-200 bg-indigo-50/50 text-indigo-900'
                  }`}
                />
                <button
                  type="submit"
                  className="rounded-xl bg-indigo-500/15 px-2.5 py-1 font-bold text-indigo-700 hover:bg-indigo-500/25 dark:text-indigo-300"
                >
                  보기
                </button>
              </form>

              <button
                type="button"
                onClick={() => {
                  if (teacherMode) setTeacherMode(false);
                  else {
                    setTeacherPinOpen((v) => !v);
                    setTeacherPinError(false);
                  }
                }}
                className={`flex items-center gap-1 rounded-xl px-2.5 py-1 font-bold transition ${
                  teacherMode
                    ? 'bg-amber-400 text-stone-950'
                    : 'bg-current/10 opacity-80 hover:opacity-100'
                }`}
              >
                {teacherMode ? (
                  <>
                    <ShieldCheck className="h-3.5 w-3.5" /> 담임 ON
                  </>
                ) : (
                  <>
                    <KeyRound className="h-3.5 w-3.5" /> 담임 관리
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => void fetchClassGallery()}
                disabled={classLoading}
                className="flex items-center gap-1 rounded-xl bg-current/10 px-2.5 py-1 font-semibold opacity-80 hover:opacity-100"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${classLoading ? 'animate-spin' : ''}`}
                />
                <span className="hidden sm:inline">새로고침</span>
              </button>
            </div>
          )}
        </div>

        {/* 담임 비밀번호 바 */}
        {tab === 'class' && teacherPinOpen && !teacherMode && (
          <form
            onSubmit={(e) => void handleTeacherUnlock(e)}
            className="flex flex-wrap items-center gap-2 border-b border-amber-500/20 bg-amber-500/10 px-5 py-2 text-xs"
          >
            <span className="font-bold">🔑 담임 비밀번호:</span>
            <input
              type="password"
              inputMode="numeric"
              value={teacherPinInput}
              onChange={(e) => {
                setTeacherPinInput(e.target.value);
                setTeacherPinError(false);
              }}
              placeholder="4자리 숫자"
              className={`w-28 rounded-xl border px-2.5 py-1 outline-none ${
                isDark
                  ? 'border-zinc-700 bg-zinc-800'
                  : 'border-amber-300 bg-white'
              }`}
            />
            <button
              type="submit"
              className="rounded-xl bg-amber-600 px-3 py-1 font-bold text-white"
            >
              확인
            </button>
            {teacherPinError && (
              <span className="font-bold text-rose-500">비밀번호가 달라요!</span>
            )}
          </form>
        )}

        {/* 저장 / 전시실 올리기 바 */}
        <div
          className={`flex flex-wrap items-center gap-2 border-b px-5 py-3 ${
            isDark
              ? 'border-zinc-800 bg-zinc-800/40'
              : 'border-stone-200 bg-stone-100/60'
          }`}
        >
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="작품 제목 입력 (예: 무지개 팔각 무드등)"
            className={`min-w-[180px] flex-1 rounded-xl border px-3.5 py-2 text-xs font-semibold outline-none focus:border-amber-500 ${
              isDark
                ? 'border-zinc-700 bg-zinc-800'
                : 'border-stone-300 bg-white'
            }`}
          />

          {tab === 'local' ? (
            <>
              <button
                type="button"
                onClick={handleSaveLocal}
                disabled={blockCount === 0}
                className="flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-amber-700 disabled:opacity-40"
              >
                <Save className="h-3.5 w-3.5" />
                내 기기에 저장 ({blockCount}개)
              </button>
              <button
                type="button"
                onClick={handleDownloadJson}
                disabled={blockCount === 0}
                className="flex items-center gap-1 rounded-xl border border-current/15 px-3 py-2 text-xs font-semibold disabled:opacity-40"
              >
                <Download className="h-3.5 w-3.5" /> JSON
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-1 rounded-xl border border-current/15 px-3 py-2 text-xs font-semibold"
              >
                <Upload className="h-3.5 w-3.5" /> 가져오기
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json"
                onChange={handleImportJson}
                className="hidden"
              />
            </>
          ) : studentProfile ? (
            <button
              type="button"
              onClick={() => void handlePublishToClass()}
              disabled={blockCount === 0 || publishing}
              className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-40"
            >
              <UploadCloud className="h-4 w-4" />
              {publishing
                ? '올리는 중...'
                : `${studentProfile.studentNumber}번 ${studentProfile.studentName} 이름으로 올리기`}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenClassLogin();
              }}
              className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-indigo-700"
            >
              <Users className="h-4 w-4" />
              우리반 로그인하고 전시실에 올리기
            </button>
          )}

          {notice && (
            <span className="rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-300">
              {notice}
            </span>
          )}
        </div>

        {/* 작품 카드 리스트 */}
        <div className="atelier-scroll grid flex-1 auto-rows-max grid-cols-1 gap-4 overflow-y-auto p-4 sm:grid-cols-2 lg:grid-cols-3">
          {tab === 'local' ? (
            localItems.length === 0 ? (
              <div className="col-span-full py-12 text-center text-xs opacity-65">
                아직 내 기기에 저장된 작품이 없어요. 멋진 카프라를 만든 뒤 제목을 적어 저장해 보세요!
              </div>
            ) : (
              localItems.map((item) => (
                <div
                  key={item.id}
                  className={`flex flex-col overflow-hidden rounded-2xl border shadow-xs ${
                    isDark
                      ? 'border-zinc-700 bg-zinc-800/70'
                      : 'border-stone-200 bg-white'
                  }`}
                >
                  <div className="relative aspect-square w-full bg-amber-950/10">
                    {item.thumbnail ? (
                      <img
                        src={item.thumbnail}
                        alt={item.title}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-3xl">
                        🪵
                      </div>
                    )}
                    <span className="absolute right-2 bottom-2 rounded-full bg-black/70 px-2.5 py-0.5 text-[10px] font-bold text-white">
                      {item.blockCount}개 · {item.dimensionsText}
                    </span>
                  </div>
                  <div className="flex flex-1 flex-col p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="line-clamp-1 text-sm font-bold">
                          {item.title}
                        </h3>
                        <p className="text-[11px] opacity-60">{item.createdAt}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteLocal(item.id)}
                        className="rounded-lg p-1 text-rose-500 hover:bg-rose-500/15"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="mt-2.5 grid grid-cols-2 gap-1.5 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          onLoadBuild(item.blocks, item.moodLamp, item.deskProp);
                          onClose();
                        }}
                        className="flex items-center justify-center gap-1 rounded-xl bg-amber-600 py-1.5 font-bold text-white hover:bg-amber-700"
                      >
                        <FolderOpen className="h-3.5 w-3.5" /> 불러오기
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onStartCustomBlueprint(item.title, item.blocks);
                          onClose();
                        }}
                        className="flex items-center justify-center gap-1 rounded-xl bg-sky-500/15 py-1.5 font-bold text-sky-700 hover:bg-sky-500/25 dark:text-sky-300"
                      >
                        <Sparkles className="h-3.5 w-3.5" /> 따라 쌓기
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )
          ) : (
            <>
              {classError && (
                <div className="col-span-full rounded-2xl bg-rose-500/15 p-4 text-xs font-semibold text-rose-600 dark:text-rose-300">
                  ⚠️ {classError} (Supabase SQL Editor에서 <code>supabase/migrations/001_create_kapla_gallery_tables.sql</code>을 먼저 실행해 주세요!)
                </div>
              )}

              {!classLoading && classItems.length === 0 && !classError && (
                <div className="col-span-full py-12 text-center text-xs opacity-65">
                  아직 우리반 전시실({activeClassCode})에 올라온 작품이 없어요. 첫 번째로 멋진 작품을 올려 친구들에게 자랑해 보세요!
                </div>
              )}

              {classItems.map((item) => {
                const isMine = Boolean(
                  studentProfile && studentProfile.studentId === item.studentId,
                );
                const canDelete = teacherMode || isMine;
                return (
                  <div
                    key={item.id}
                    className={`flex flex-col overflow-hidden rounded-2xl border shadow-xs ${
                      isDark
                        ? 'border-zinc-700 bg-zinc-800/70'
                        : 'border-indigo-100 bg-white'
                    }`}
                  >
                    <div className="relative aspect-square w-full bg-amber-950/10">
                      {item.thumbnail ? (
                        <img
                          src={item.thumbnail}
                          alt={item.title}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center text-3xl">
                          🪵
                        </div>
                      )}
                      <span className="absolute top-2 left-2 rounded-full bg-indigo-600/90 px-2.5 py-0.5 text-[10px] font-bold text-white shadow">
                        {item.studentNumber}번 {item.studentName}
                      </span>
                      <span className="absolute right-2 bottom-2 rounded-full bg-black/70 px-2.5 py-0.5 text-[10px] font-bold text-white">
                        {item.blockCount}개{item.dimensionsText ? ` · ${item.dimensionsText}` : ''}
                      </span>
                    </div>

                    <div className="flex flex-1 flex-col p-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="line-clamp-1 text-sm font-bold">
                            {item.title}
                          </h3>
                          <p className="text-[11px] opacity-60">{item.createdAt}</p>
                        </div>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteClassItem(item)}
                            className="rounded-lg p-1 text-rose-500 hover:bg-rose-500/15"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>

                      <div className="mt-2.5 flex items-center gap-1.5 text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            onLoadBuild(item.blocks, item.moodLamp, item.deskProp);
                            onClose();
                          }}
                          className="flex flex-1 items-center justify-center gap-1 rounded-xl bg-amber-600 py-1.5 font-bold text-white hover:bg-amber-700"
                        >
                          <FolderOpen className="h-3.5 w-3.5" /> 불러오기
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onStartCustomBlueprint(item.title, item.blocks);
                            onClose();
                          }}
                          title="친구 작품을 청사진 가이드로 직접 따라 쌓아보기"
                          className="flex flex-1 items-center justify-center gap-1 rounded-xl bg-sky-500/15 py-1.5 font-bold text-sky-700 hover:bg-sky-500/25 dark:text-sky-300"
                        >
                          <Sparkles className="h-3.5 w-3.5" /> 따라 쌓기
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleLike(item)}
                          className="flex items-center gap-1 rounded-xl bg-pink-500/15 px-2.5 py-1.5 font-bold text-pink-600 hover:bg-pink-500/25 dark:text-pink-300"
                        >
                          <Heart className="h-3.5 w-3.5 fill-current" />
                          <span>{item.likes}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
