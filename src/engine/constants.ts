import type {
  DeskPropType,
  KaplaColorOption,
  LampBaseType,
  LampColorPreset,
} from '../types/kapla';

/**
 * 카프라(KAPLA) 황금 비율 1 : 3 : 15 규격 및 물리 시뮬레이션 상수
 * 실제 카프라 나무 조각(8mm × 24mm × 120mm)을 3D 월드 단위로 정확히 환산했습니다.
 * 1 unit = 4.0 cm = 40 mm
 */

/** 두께 (1 비율 = 0.8cm = 8mm) */
export const BLOCK_THICKNESS = 0.2;
/** 너비 (3 비율 = 2.4cm = 24mm) */
export const BLOCK_WIDTH = 0.6;
/** 길이 (15 비율 = 12.0cm = 120mm) */
export const BLOCK_LENGTH = 3.0;

/** 3D 월드 1단위를 실제 센티미터(cm)로 환산하는 계수 (3.0 * 4 = 12.0cm) */
export const UNIT_TO_CM = 4.0;

/** 현실적인 중력 가속도 */
export const GRAVITY_Y = -18.0;

/** 고정 물리 타임스텝 (초당 120회 정밀 계산) */
export const FIXED_TIMESTEP = 1 / 120;

/** 한 프레임당 최대 물리 서브스텝 수 */
export const MAX_SUBSTEPS = 4;

/** 물리 솔버 정밀도 (높을수록 높은 탑이 단단히 버팀) */
export const SOLVER_ITERATIONS = 14;

/** 원목 블록의 물리 특성 */
export const BLOCK_FRICTION = 0.80;
export const FLOOR_FRICTION = 0.88;
export const BLOCK_RESTITUTION = 0.06;
export const BLOCK_DENSITY = 0.65;
export const LINEAR_DAMPING = 0.14;
export const ANGULAR_DAMPING = 0.22;

/** 나무 구슬 물리 특성 */
export const MARBLE_RADIUS = 0.45;
export const MARBLE_DENSITY = 2.5;
export const MAX_MARBLES = 10;

/** 스냅 격자 간격 (0.10 unit = 4mm, Shift 키를 누르면 자유 배치) */
export const SNAP_GRID_STEP = 0.1;

/** 실행 취소(Undo) 최대 보관 단계 */
export const MAX_UNDO_HISTORY = 30;

/**
 * 작업대 실측 크기: 반경 12.5 units = 전체 25 × 25 units = 실제 100cm × 100cm 커팅매트!
 */
export const FLOOR_HALF_SIZE = 12.5;
export const FLOOR_HALF_THICKNESS = 0.5;

/** 수업용 실제 LED 무드등 받침대(베이스) 규격 */
export const LAMP_BASE_SPECS: Record<
  LampBaseType,
  { label: string; diameterMm: number; radiusUnit: number; heightUnit: number; color: string }
> = {
  none: {
    label: '없음',
    diameterMm: 0,
    radiusUnit: 0,
    heightUnit: 0,
    color: '#000000',
  },
  tealight: {
    label: '티라이트 Ø38mm',
    diameterMm: 38,
    radiusUnit: 0.475, // 38mm / 2 = 19mm = 0.475 unit
    heightUnit: 0.45, // 18mm
    color: '#f5f2eb',
  },
  wood80: {
    label: '우드 소 Ø80mm',
    diameterMm: 80,
    radiusUnit: 1.0, // 80mm / 2 = 40mm = 1.0 unit
    heightUnit: 0.5, // 20mm
    color: '#b88652',
  },
  wood100: {
    label: '우드 대 Ø100mm',
    diameterMm: 100,
    radiusUnit: 1.25, // 100mm / 2 = 50mm = 1.25 unit
    heightUnit: 0.5, // 20mm
    color: '#9c6d3e',
  },
};

/** 무드등 불빛 색감 프리셋 */
export const LAMP_COLOR_PRESETS: Record<
  LampColorPreset,
  { label: string; hex: string; emissive: string }
> = {
  warm: { label: '전구색 2700K', hex: '#ffb55a', emissive: '#ff9933' },
  candle: { label: '촛불 일렁임', hex: '#ff9638', emissive: '#ff7711' },
  softwhite: { label: '은은한 주백색', hex: '#fff0d4', emissive: '#ffe4b5' },
  sunset: { label: '노을 오렌지', hex: '#ff6e3a', emissive: '#ff521c' },
};

/** 책상 소품 실측 피팅 가이드 규격 (1 unit = 40mm = 4.0cm) */
export const DESK_PROP_SPECS: Record<
  DeskPropType,
  { label: string; shortLabel: string; specText: string }
> = {
  none: {
    label: '소품 끄기',
    shortLabel: '없음',
    specText: '실측 소품 가이드 표시 안 함',
  },
  pencils: {
    label: '연필 다발 (175mm)',
    shortLabel: '연필 다발',
    specText: '표준 연필 5자루 · 길이 175mm / 지름 7.5mm',
  },
  phone_portrait: {
    label: '스마트폰 세로 (74×152mm)',
    shortLabel: '폰 세로',
    specText: '스마트폰 세로 거치 · 74 × 152 × 9 mm (68°)',
  },
  phone_landscape: {
    label: '스마트폰 가로 (152×74mm)',
    shortLabel: '폰 가로',
    specText: '스마트폰 가로 거치 · 152 × 74 × 9 mm (68°)',
  },
  combo_desk: {
    label: '연필 + 스마트폰 세트',
    shortLabel: '연필+폰 세트',
    specText: '좌측 연필 다발(175mm) + 우측 스마트폰(74×152mm)',
  },
};

/** 카프라 팔레트: 천연 소나무(3톤 변주) + 컬러 에디션 8종 */
export const KAPLA_COLORS: KaplaColorOption[] = [
  {
    id: 'natural',
    name: '천연 소나무',
    hex: '#E3C396',
    variants: ['#E3C396', '#DCBA88', '#E8CCA3'],
  },
  { id: 'red', name: '루비 레드', hex: '#D94A3D' },
  { id: 'orange', name: '탠저린 오렌지', hex: '#E8833A' },
  { id: 'yellow', name: '선샤인 옐로우', hex: '#EBC146' },
  { id: 'green', name: '포레스트 그린', hex: '#4E9A62' },
  { id: 'sky', name: '스카이 블루', hex: '#5BA7D1' },
  { id: 'blue', name: '코발트 블루', hex: '#3B65B0' },
  { id: 'purple', name: '라벤더 퍼플', hex: '#7D5BA6' },
  { id: 'charcoal', name: '차콜 블랙', hex: '#3D4047' },
];
