/**
 * 카프라 아틀리에(KAPLA Atelier) 핵심 데이터 타입 정의
 * 블록의 자세(교재 표준 3면), 실측 치수 단위, 무드등 LED 설정, 청사진 가이드 상태를 정의합니다.
 */

/** 카프라 블록을 놓는 3가지 기본 자세 (교재 표준 용어: 눕히기 / 가로 세우기 / 세로 세우기) */
export type BlockPose = 'flat' | 'edge' | 'upright';

/** 사용자가 선택할 수 있는 4가지 작업 도구 */
export type ToolMode = 'build' | 'select' | 'push' | 'remove' | 'marble';

/** 편집 선택 상태 (도구 막대 표시용) */
export interface SelectionInfo {
  count: number;
  grouped: boolean;
  mode: 'transform' | 'align' | 'mirror';
}

/** 현재 구조물의 물리적 안정 상태 */
export type StabilityStatus = 'stable' | 'tilting' | 'collapsing' | 'paused';

/** 화면 테마 (따뜻한 낮 작업실 / 집중 다크 모드) */
export type ThemeMode = 'light' | 'dark';

/** 카메라 프리셋 시점 */
export type CameraView = 'iso' | 'front' | 'side' | 'top';

/** 실측 치수 표시 단위 */
export type UnitMode = 'cm' | 'mm';

/** 작업대 중앙에 배치할 LED 무드등 받침대 규격 */
export type LampBaseType = 'none' | 'tealight' | 'wood80' | 'wood100';

/** 무드등 불빛 색감 프리셋 */
export type LampColorPreset = 'warm' | 'candle' | 'softwhite' | 'sunset';

/** 작업대 위에 실측 피팅 비교용으로 띄우는 책상 소품 종류 */
export type DeskPropType =
  | 'none'
  | 'pencils'
  | 'phone_portrait'
  | 'phone_landscape'
  | 'combo_desk';

/** 책상 소품 위치 및 방향 설정 */
export interface DeskPropConfig {
  type: DeskPropType;
  /** X축 오프셋 (cm) */
  offsetXCm: number;
  /** Z축 오프셋 (cm) */
  offsetZCm: number;
  /** 수평 회전 각도 (deg) */
  yawDeg: number;
}

/** 무드등 시뮬레이션 설정 */
export interface MoodLampConfig {
  enabled: boolean;
  baseType: LampBaseType;
  colorPreset: LampColorPreset;
  /** 빛 밝기 (0.4 ~ 2.0) */
  intensity: number;
  /** 전구 중심 높이 (cm, 2 ~ 16) */
  bulbHeightCm: number;
}

/** 프리셋 작품 카테고리 (무드등 + 데스크 소품 + 자유 건축물 + 교재 커리큘럼) */
export type PresetCategory =
  | 'moodlamp'
  | 'desk'
  | 'freebuild'
  | 'beginner'
  | 'intermediate'
  | 'advanced';

/** 프리셋 작품 ID */
export type PresetId =
  | 'octagon_lamp'
  | 'spiral_lamp'
  | 'lantern_lamp'
  | 'dome_lamp'
  | 'curved_tower_lamp'
  | 'spiral_pavilion_lamp'
  | 'multi_desk_organizer'
  | 'phone_stand'
  | 'pencil_cup'
  | 'slatted_pencil_cup'
  | 'tiered_desk_caddy'
  | 'zigzag_observatory'
  | 'wave_sculpture'
  | 'leaning_bastion'
  | 'pillar_dome_tower'
  | 'truss_citadel'
  | 'tower'
  | 'tree'
  | 'zigzag'
  | 'inverted_triangle'
  | 'pitched_roof'
  | 'pyramid'
  | 'arch'
  | 'temple'
  | 'domino';

/** 카프라 색상 정보 인터페이스 */
export interface KaplaColorOption {
  id: string;
  name: string;
  hex: string;
  /** 천연 소나무처럼 배치할 때마다 살짝 다른 나뭇결 톤을 섞을지 여부 */
  variants?: string[];
}

/** 저장 및 Undo 스냅샷용 블록 직렬화 데이터 */
export interface SerializedBlock {
  id: string;
  x: number;
  y: number;
  z: number;
  qx: number;
  qy: number;
  qz: number;
  qw: number;
  colorId: string;
  /** 그룹으로 묶인 블록끼리 같은 값 */
  groupId?: string;
}

/** 청사진 따라 쌓기 모드 진행률 */
export interface BlueprintProgress {
  active: boolean;
  title: string;
  currentLayer: number;
  totalLayers: number;
  placedInLayer: number;
  totalInLayer: number;
  placedTotal: number;
  totalBlocks: number;
  completed: boolean;
}

/** 엔진에서 React HUD로 주기적으로 전달하는 실시간 물리 및 실측 통계 */
export interface EngineStats {
  blockCount: number;
  maxHeightCm: number;
  /** 실제 사이즈 바운딩 치수 (cm) */
  dimensionsCm: {
    width: number;
    depth: number;
    height: number;
  };
  /** 쌓인 블록의 고유 층 수 */
  layerCount: number;
  stability: StabilityStatus;
  avgSpeed: number;
  centerOfMass: { x: number; y: number; z: number } | null;
  canUndo: boolean;
  canRedo: boolean;
  /** 블록을 옮기거나 고칠 때마다 1씩 증가 (자동 저장용) */
  revision: number;
  blueprint: BlueprintProgress | null;
}

/** 프리셋 작품 메타데이터 */
export interface PresetInfo {
  id: PresetId;
  category: PresetCategory;
  title: string;
  subtitle: string;
  difficulty: '입문' | '도전' | '고급';
  pageRef?: string;
  lampCompatible?: boolean;
  recommendedBase?: LampBaseType;
  recommendedDeskProp?: DeskPropConfig;
  tip: string;
  blocks: SerializedBlock[];
}

/** 브라우저 localStorage 저장 슬롯 구조 */
export interface SaveSlot {
  slotId: string;
  name: string;
  savedAt: string;
  blockCount: number;
  blocks: SerializedBlock[];
}

/** 우리반 클라우드 로그인 학생 정보 */
export interface StudentProfile {
  studentId: string;
  classCode: string;
  studentNumber: number;
  studentName: string;
}

/** 내 기기 보관함 저장 작품 구조 */
export interface LocalSavedCreation {
  id: string;
  title: string;
  thumbnail: string;
  blockCount: number;
  dimensionsText: string;
  blocks: SerializedBlock[];
  moodLamp?: MoodLampConfig;
  deskProp?: DeskPropConfig;
  createdAt: string;
}

/** 우리반 클라우드 공동 전시실 작품 구조 */
export interface ClassGalleryItem {
  id: string;
  classCode: string;
  studentId: string | null;
  studentNumber: number;
  studentName: string;
  title: string;
  thumbnail: string;
  blockCount: number;
  dimensionsText: string;
  blocks: SerializedBlock[];
  moodLamp?: MoodLampConfig;
  deskProp?: DeskPropConfig;
  likes: number;
  createdAt: string;
}
