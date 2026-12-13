import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  ClassGalleryItem,
  DeskPropConfig,
  MoodLampConfig,
  SerializedBlock,
  StudentProfile,
} from '../types/kapla';
import { hashStudentPin } from './crypto';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as
  | string
  | undefined;

let cachedClient: SupabaseClient | null = null;

export function isSupabaseConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

/** URL 쿼리(?class=6-2)로 지정된 반 코드를 읽어옵니다. */
export function getUrlClassCode(): string | null {
  if (typeof window === 'undefined') return null;
  const raw = new URLSearchParams(window.location.search).get('class');
  const cleaned = raw?.trim().toLowerCase();
  return cleaned ? cleaned : null;
}

export function getSupabaseClient(): SupabaseClient | null {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return null;
  if (!cachedClient) {
    cachedClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  }
  return cachedClient;
}

/**
 * 우리반 학생 로그인 또는 첫 접속 시 자동 등록
 * 비밀번호(PIN)는 전달 전 SHA-256 해시로 암호화하여 비교·저장합니다.
 */
export async function loginOrRegisterStudent(
  classCodeRaw: string,
  studentNumber: number,
  studentNameRaw: string,
  pinRaw: string,
): Promise<{ profile?: StudentProfile; isNew?: boolean; error?: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { error: 'Supabase 환경 변수가 설정되지 않았어요.' };
  }

  const classCode = classCodeRaw.trim().toLowerCase() || 'kapla1';
  const studentName = studentNameRaw.trim();
  const pin = pinRaw.trim();

  if (!studentName) return { error: '이름을 입력해 주세요!' };
  if (pin.length < 4) {
    return { error: '비밀번호(PIN)는 4자리 이상 숫자로 입력해 주세요!' };
  }

  const pinHash = await hashStudentPin(classCode, studentNumber, pin);

  const { data: existing, error: selectErr } = await client
    .from('kapla_students')
    .select('id, class_code, student_number, student_name, pin_hash')
    .eq('class_code', classCode)
    .eq('student_number', studentNumber)
    .maybeSingle();

  if (selectErr) {
    return { error: `연결 오류: ${selectErr.message}` };
  }

  if (existing) {
    if (existing.pin_hash !== pinHash) {
      return {
        error: `${studentNumber}번 친구의 비밀번호(PIN)가 달라요! 다시 확인해 주세요.`,
      };
    }
    if (existing.student_name !== studentName) {
      await client
        .from('kapla_students')
        .update({ student_name: studentName })
        .eq('id', existing.id);
    }
    return {
      isNew: false,
      profile: {
        studentId: String(existing.id),
        classCode: String(existing.class_code),
        studentNumber: Number(existing.student_number),
        studentName,
      },
    };
  }

  const { data: inserted, error: insertErr } = await client
    .from('kapla_students')
    .insert({
      class_code: classCode,
      student_number: studentNumber,
      student_name: studentName,
      pin_hash: pinHash,
    })
    .select('id, class_code, student_number, student_name')
    .single();

  if (insertErr || !inserted) {
    return { error: `등록 실패: ${insertErr?.message ?? '알 수 없는 오류'}` };
  }

  return {
    isNew: true,
    profile: {
      studentId: String(inserted.id),
      classCode: String(inserted.class_code),
      studentNumber: Number(inserted.student_number),
      studentName: String(inserted.student_name),
    },
  };
}

/** 작업 중인 작품을 클라우드에 자동/수동 저장 (이어서 하기용) */
export async function saveStudentDraft(
  studentId: string,
  blocks: SerializedBlock[],
  moodLamp?: MoodLampConfig,
  deskProp?: DeskPropConfig,
): Promise<{ ok: boolean; error?: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase 미설정' };

  const { error } = await client.from('kapla_drafts').upsert(
    {
      student_id: studentId,
      blocks,
      mood_lamp: moodLamp ?? null,
      desk_prop: deskProp ?? null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'student_id' },
  );

  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

/** 클라우드에 저장해 둔 내 작업 이어서 불러오기 */
export async function loadStudentDraft(studentId: string): Promise<{
  blocks?: SerializedBlock[];
  moodLamp?: MoodLampConfig;
  deskProp?: DeskPropConfig;
  updatedAt?: string;
  error?: string;
}> {
  const client = getSupabaseClient();
  if (!client) return { error: 'Supabase 미설정' };

  const { data, error } = await client
    .from('kapla_drafts')
    .select('blocks, mood_lamp, desk_prop, updated_at')
    .eq('student_id', studentId)
    .maybeSingle();

  if (error) return { error: error.message };
  if (!data) return {};

  return {
    blocks: Array.isArray(data.blocks) ? (data.blocks as SerializedBlock[]) : [],
    moodLamp: (data.mood_lamp as MoodLampConfig | null) ?? undefined,
    deskProp: (data.desk_prop as DeskPropConfig | null) ?? undefined,
    updatedAt: String(data.updated_at ?? ''),
  };
}

/** 우리반 전시실에 올라온 전체 작품 수만 가볍게 조회 */
export async function countClassCreations(classCodeRaw: string): Promise<number> {
  const client = getSupabaseClient();
  if (!client) return 0;
  const classCode = classCodeRaw.trim().toLowerCase() || 'kapla1';
  const { count, error } = await client
    .from('kapla_gallery')
    .select('id', { count: 'exact', head: true })
    .eq('class_code', classCode);
  if (error || typeof count !== 'number') return 0;
  return count;
}

/** 우리반 공동 전시실 작품 목록 불러오기 */
export async function listClassCreations(classCodeRaw: string): Promise<{
  items: ClassGalleryItem[];
  error?: string;
}> {
  const client = getSupabaseClient();
  if (!client) {
    return { items: [], error: 'Supabase 환경 변수가 설정되지 않았어요.' };
  }

  const classCode = classCodeRaw.trim().toLowerCase() || 'kapla1';
  const { data, error } = await client
    .from('kapla_gallery')
    .select('*')
    .eq('class_code', classCode)
    .order('created_at', { ascending: false })
    .limit(60);

  if (error) return { items: [], error: error.message };

  const items: ClassGalleryItem[] = (data ?? []).map((row) => ({
    id: String(row.id),
    classCode: String(row.class_code),
    studentId: row.student_id ? String(row.student_id) : null,
    studentNumber: Number(row.student_number) || 0,
    studentName: String(row.student_name || '친구'),
    title: String(row.title || '멋진 카프라 작품'),
    thumbnail: String(row.thumbnail || ''),
    blockCount: Number(row.block_count) || 0,
    dimensionsText: String(row.dimensions_text || ''),
    blocks: Array.isArray(row.blocks) ? (row.blocks as SerializedBlock[]) : [],
    moodLamp: (row.mood_lamp as MoodLampConfig | null) ?? undefined,
    deskProp: (row.desk_prop as DeskPropConfig | null) ?? undefined,
    likes: Number(row.likes) || 0,
    createdAt: new Date(String(row.created_at)).toLocaleDateString('ko-KR'),
  }));

  return { items };
}

/** 우리반 전시실에 내 카프라 작품 올리기 */
export async function publishClassCreation(
  profile: StudentProfile,
  title: string,
  thumbnail: string,
  dimensionsText: string,
  blocks: SerializedBlock[],
  moodLamp?: MoodLampConfig,
  deskProp?: DeskPropConfig,
): Promise<{ ok: boolean; error?: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Supabase 미설정' };

  const { error } = await client.from('kapla_gallery').insert({
    class_code: profile.classCode,
    student_id: profile.studentId,
    student_number: profile.studentNumber,
    student_name: profile.studentName,
    title: title.trim() || `${profile.studentName}의 카프라 작품`,
    thumbnail,
    block_count: blocks.length,
    dimensions_text: dimensionsText,
    blocks,
    mood_lamp: moodLamp ?? null,
    desk_prop: deskProp ?? null,
  });

  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

/** 친구 작품에 좋아요 +1 */
export async function likeClassCreation(
  id: string,
  currentLikes: number,
): Promise<boolean> {
  const client = getSupabaseClient();
  if (!client) return false;
  const { error } = await client
    .from('kapla_gallery')
    .update({ likes: currentLikes + 1 })
    .eq('id', id);
  return !error;
}

/** 내가 올린 우리반 전시실 작품 삭제 */
export async function deleteClassCreation(
  id: string,
  studentId: string,
): Promise<boolean> {
  const client = getSupabaseClient();
  if (!client) return false;
  const { error } = await client
    .from('kapla_gallery')
    .delete()
    .eq('id', id)
    .eq('student_id', studentId);
  return !error;
}

/** 담임 선생님 권한으로 우리반 전시실 작품 삭제 */
export async function deleteClassCreationAsTeacher(id: string): Promise<boolean> {
  const client = getSupabaseClient();
  if (!client) return false;
  const { error } = await client.from('kapla_gallery').delete().eq('id', id);
  return !error;
}
