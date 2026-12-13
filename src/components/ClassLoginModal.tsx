import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Cloud,
  CloudDownload,
  CloudUpload,
  Link2,
  LogOut,
  Shield,
  Users,
  X,
} from 'lucide-react';
import type {
  DeskPropConfig,
  MoodLampConfig,
  SerializedBlock,
  StudentProfile,
  ThemeMode,
} from '../types/kapla';
import {
  getUrlClassCode,
  isSupabaseConfigured,
  loadStudentDraft,
  loginOrRegisterStudent,
  saveStudentDraft,
} from '../utils/supabaseClient';

interface ClassLoginModalProps {
  open: boolean;
  theme: ThemeMode;
  studentProfile: StudentProfile | null;
  currentBlocks: SerializedBlock[];
  moodLampConfig: MoodLampConfig;
  deskPropConfig: DeskPropConfig;
  onClose: () => void;
  onSetStudentProfile: (profile: StudentProfile | null) => void;
  onLoadRemoteBuild: (
    blocks: SerializedBlock[],
    moodLamp?: MoodLampConfig,
    deskProp?: DeskPropConfig,
  ) => void;
}

/**
 * 우리반 학생 로그인 & 클라우드 이어서 하기 모달
 * 반 코드 + 출석 번호 + 이름 + 4자리 PIN(SHA-256 암호화)으로 작품을 저장하고 이어서 만듭니다.
 */
export const ClassLoginModal: React.FC<ClassLoginModalProps> = ({
  open,
  theme,
  studentProfile,
  currentBlocks,
  moodLampConfig,
  deskPropConfig,
  onClose,
  onSetStudentProfile,
  onLoadRemoteBuild,
}) => {
  const urlClassCode = getUrlClassCode();
  const [classCode, setClassCode] = useState(urlClassCode ?? 'kapla1');
  const [studentNumber, setStudentNumber] = useState(1);
  const [studentName, setStudentName] = useState('');
  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);

  if (!open) return null;

  const isDark = theme === 'dark';
  const configured = isSupabaseConfigured();

  const handleCopyClassLink = async (code: string) => {
    const clean = code.trim().toLowerCase() || 'kapla1';
    const url = `${window.location.origin}${window.location.pathname}?class=${encodeURIComponent(clean)}`;
    try {
      await navigator.clipboard.writeText(url);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2000);
    } catch {
      // 클립보드 권한 없는 환경 무시
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    setStatusMsg(null);

    const res = await loginOrRegisterStudent(
      classCode,
      studentNumber,
      studentName,
      pin,
    );
    if (res.error || !res.profile) {
      setErrorMsg(res.error ?? '로그인에 실패했어요.');
      setLoading(false);
      return;
    }

    const draft = await loadStudentDraft(res.profile.studentId);
    if (draft.blocks && draft.blocks.length > 0) {
      onLoadRemoteBuild(draft.blocks, draft.moodLamp, draft.deskProp);
      onSetStudentProfile(res.profile);
      setStatusMsg(
        `환영해요 ${res.profile.studentName}! 저장해 둔 작품(${draft.blocks.length}개)을 불러왔어요!`,
      );
    } else if (currentBlocks.length > 0) {
      onSetStudentProfile(res.profile);
      await saveStudentDraft(
        res.profile.studentId,
        currentBlocks,
        moodLampConfig,
        deskPropConfig,
      );
      setStatusMsg(
        `환영해요 ${res.profile.studentName}! 만들던 작품을 클라우드에 저장했어요!`,
      );
    } else {
      onSetStudentProfile(res.profile);
      setStatusMsg(
        `환영해요 ${res.profile.studentName}! 이제 쌓으면 자동으로 저장돼요!`,
      );
    }

    setLoading(false);
  };

  const handleManualSave = async () => {
    if (!studentProfile) return;
    setLoading(true);
    setErrorMsg(null);
    const res = await saveStudentDraft(
      studentProfile.studentId,
      currentBlocks,
      moodLampConfig,
      deskPropConfig,
    );
    if (res.ok) {
      setStatusMsg(`지금 상태(${currentBlocks.length}개)를 클라우드에 저장했어요!`);
    } else {
      setErrorMsg(`저장 실패: ${res.error}`);
    }
    setLoading(false);
  };

  const handleManualLoad = async () => {
    if (!studentProfile) return;
    setLoading(true);
    setErrorMsg(null);
    const draft = await loadStudentDraft(studentProfile.studentId);
    if (draft.error) {
      setErrorMsg(`불러오기 실패: ${draft.error}`);
    } else if (draft.blocks && draft.blocks.length > 0) {
      onLoadRemoteBuild(draft.blocks, draft.moodLamp, draft.deskProp);
      setStatusMsg(`저장된 작품(${draft.blocks.length}개)을 이어서 불러왔어요!`);
    } else {
      setStatusMsg('아직 클라우드에 저장된 작업이 없어요.');
    }
    setLoading(false);
  };

  const handleLogout = () => {
    onSetStudentProfile(null);
    setPin('');
    setStatusMsg(null);
    setErrorMsg(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className={`w-full max-w-md overflow-hidden rounded-3xl border shadow-2xl ${
          isDark
            ? 'border-zinc-700 bg-zinc-900 text-zinc-100'
            : 'border-amber-900/15 bg-stone-50 text-stone-800'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className={`flex items-center justify-between border-b px-5 py-4 ${
            isDark
              ? 'border-zinc-800 bg-zinc-800/70'
              : 'border-amber-900/10 bg-amber-50/80'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-sm">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg">우리반 클라우드 저장</h2>
              <p className="text-[11px] opacity-70">
                학교에서 만들던 카프라를 집에서도 이어서 만들어요!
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

        <div className="p-5">
          {!configured ? (
            <div className="rounded-2xl bg-amber-500/15 p-4 text-xs font-semibold text-amber-800 dark:text-amber-300">
              ⚠️ 아직 Supabase 환경 변수(`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`)가 연결되지 않았어요.
            </div>
          ) : studentProfile ? (
            <div className="flex flex-col gap-3">
              <div
                className={`flex items-center justify-between rounded-2xl border p-4 ${
                  isDark
                    ? 'border-emerald-500/30 bg-emerald-500/10'
                    : 'border-emerald-200 bg-emerald-50'
                }`}
              >
                <div>
                  <span className="inline-block rounded-full bg-indigo-600 px-2.5 py-0.5 text-[10px] font-bold text-white">
                    반 코드: {studentProfile.classCode}
                  </span>
                  <p className="mt-1 text-base font-bold">
                    {studentProfile.studentNumber}번 {studentProfile.studentName}
                  </p>
                  <p className="flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                    <Cloud className="h-3.5 w-3.5" />
                    작품을 수정하면 3초마다 자동 저장됩니다!
                  </p>
                </div>
                <CheckCircle2 className="h-8 w-8 text-emerald-500" />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => void handleManualSave()}
                  disabled={loading}
                  className="flex items-center justify-center gap-1.5 rounded-2xl bg-sky-600 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-sky-700 disabled:opacity-50"
                >
                  <CloudUpload className="h-4 w-4" />
                  지금 저장하기
                </button>
                <button
                  type="button"
                  onClick={() => void handleManualLoad()}
                  disabled={loading}
                  className="flex items-center justify-center gap-1.5 rounded-2xl bg-indigo-600 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-50"
                >
                  <CloudDownload className="h-4 w-4" />
                  이어서 불러오기
                </button>
              </div>

              {statusMsg && (
                <p className="rounded-xl bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  {statusMsg}
                </p>
              )}
              {errorMsg && (
                <p className="rounded-xl bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-600 dark:text-rose-300">
                  {errorMsg}
                </p>
              )}

              <button
                type="button"
                onClick={() => void handleCopyClassLink(studentProfile.classCode)}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-current/15 py-2 text-xs font-semibold transition hover:bg-indigo-500/10"
              >
                {linkCopied ? (
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                ) : (
                  <Link2 className="h-3.5 w-3.5" />
                )}
                <span>
                  {linkCopied
                    ? '전용 링크가 복사되었어요!'
                    : `우리반(${studentProfile.classCode}) 전용 접속 링크 복사`}
                </span>
              </button>

              <button
                type="button"
                onClick={handleLogout}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-rose-500/10 py-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-500/20 dark:text-rose-300"
              >
                <LogOut className="h-3.5 w-3.5" />
                다른 친구로 바꾸기 (로그아웃)
              </button>
            </div>
          ) : (
            <form onSubmit={handleLogin} className="flex flex-col gap-3 text-xs">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block font-bold opacity-75">
                    반 코드
                  </label>
                  <input
                    type="text"
                    value={classCode}
                    onChange={(e) => setClassCode(e.target.value)}
                    placeholder="예: kapla1"
                    className={`w-full rounded-xl border px-3 py-2 text-sm font-semibold outline-none focus:border-indigo-500 ${
                      isDark
                        ? 'border-zinc-700 bg-zinc-800'
                        : 'border-stone-300 bg-white'
                    }`}
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold opacity-75">
                    출석 번호
                  </label>
                  <select
                    value={studentNumber}
                    onChange={(e) => setStudentNumber(Number(e.target.value))}
                    className={`w-full rounded-xl border px-3 py-2 text-sm font-semibold outline-none focus:border-indigo-500 ${
                      isDark
                        ? 'border-zinc-700 bg-zinc-800'
                        : 'border-stone-300 bg-white'
                    }`}
                  >
                    {Array.from({ length: 30 }, (_, i) => i + 1).map((num) => (
                      <option key={num} value={num}>
                        {num}번
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block font-bold opacity-75">내 이름</label>
                <input
                  type="text"
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  placeholder="예: 김민수"
                  required
                  className={`w-full rounded-xl border px-3 py-2 text-sm font-semibold outline-none focus:border-indigo-500 ${
                    isDark
                      ? 'border-zinc-700 bg-zinc-800'
                      : 'border-stone-300 bg-white'
                  }`}
                />
              </div>

              <div>
                <label className="mb-1 flex items-center gap-1 font-bold opacity-75">
                  <Shield className="h-3 w-3 text-emerald-600" />
                  나만의 비밀번호 (숫자 4자리 · SHA-256 암호화)
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={8}
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="처음 입력한 숫자가 내 비밀번호가 돼요!"
                  required
                  className={`w-full rounded-xl border px-3 py-2 text-sm font-semibold outline-none focus:border-indigo-500 ${
                    isDark
                      ? 'border-zinc-700 bg-zinc-800'
                      : 'border-stone-300 bg-white'
                  }`}
                />
              </div>

              {errorMsg && (
                <p className="rounded-xl bg-rose-500/15 px-3 py-2 font-semibold text-rose-600 dark:text-rose-300">
                  {errorMsg}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="mt-1 flex items-center justify-center gap-2 rounded-2xl bg-indigo-600 py-3 text-sm font-bold text-white shadow-md transition hover:bg-indigo-700 disabled:opacity-50"
              >
                <Cloud className="h-4 w-4" />
                {loading ? '연결 중...' : '우리반 로그인 & 이어서 하기!'}
              </button>

              <button
                type="button"
                onClick={() => void handleCopyClassLink(classCode)}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-current/15 py-2 text-[11px] font-semibold opacity-80 hover:opacity-100"
              >
                {linkCopied ? (
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                ) : (
                  <Link2 className="h-3.5 w-3.5" />
                )}
                <span>
                  {linkCopied
                    ? '전용 링크 복사됨! 학생들에게 공유해 주세요'
                    : `선생님용: '${classCode.trim() || 'kapla1'}' 반 전용 링크 복사`}
                </span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
