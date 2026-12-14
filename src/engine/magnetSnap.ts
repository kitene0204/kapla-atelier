import * as THREE from 'three';
import { BLOCK_LENGTH, BLOCK_THICKNESS, BLOCK_WIDTH } from './constants';

/**
 * 🧲 마그네틱(자석) 정렬 계산 모듈
 *
 * 카프라를 다른 블록 "윗면"에 올릴 때, 마우스가 대충 근처에만 있어도
 * 아래 블록을 기준으로 위치와 방향을 딱 맞춰 주는 순수 계산 함수입니다.
 * (화면·물리 엔진과 분리되어 있어서 Node에서도 숫자로 테스트할 수 있어요.)
 */

/** 자석이 끌어당기는 거리 (0.3 unit = 1.2cm) */
export const MAGNET_DISTANCE = 0.3;

/** 이 각도(도) 안쪽이면 아래 블록과 같은 방향/직각으로 회전을 맞춥니다 */
export const MAGNET_YAW_DEG = 15;

/** 블록의 3개 로컬 축(길이·두께·너비)과 각 축의 절반 길이 */
const LOCAL_AXES: { dir: THREE.Vector3; half: number }[] = [
  { dir: new THREE.Vector3(1, 0, 0), half: BLOCK_LENGTH / 2 },
  { dir: new THREE.Vector3(0, 1, 0), half: BLOCK_THICKNESS / 2 },
  { dir: new THREE.Vector3(0, 0, 1), half: BLOCK_WIDTH / 2 },
];

/** 회전이 적용된 블록의 월드 축 목록을 구합니다 */
function worldAxes(quat: THREE.Quaternion) {
  return LOCAL_AXES.map((a) => ({
    dir: a.dir.clone().applyQuaternion(quat),
    half: a.half,
  }));
}

/**
 * 블록이 "윗면이 평평하게 누워 있는" 상태인지 확인하고,
 * 수평 방향 두 축(긴 축 a1, 짧은 축 a2)과 위쪽 절반 높이를 돌려줍니다.
 * 기울어진 블록이면 null (자석 정렬을 하지 않음)
 */
function getFlatTopFrame(quat: THREE.Quaternion) {
  const axes = worldAxes(quat);
  // 세로(위쪽)를 가장 많이 향하는 축 = 윗면의 법선 축
  let upIdx = 0;
  axes.forEach((a, i) => {
    if (Math.abs(a.dir.y) > Math.abs(axes[upIdx].dir.y)) upIdx = i;
  });
  if (Math.abs(axes[upIdx].dir.y) < 0.97) return null;

  // 나머지 두 축 = 윗면을 이루는 수평 축 (길이가 긴 쪽을 a1로)
  const horiz = axes
    .filter((_, i) => i !== upIdx)
    .map((a) => {
      const flat = new THREE.Vector3(a.dir.x, 0, a.dir.z).normalize();
      return { dir: flat, half: a.half };
    })
    .sort((p, q) => q.half - p.half);

  return {
    a1: horiz[0].dir,
    e1: horiz[0].half,
    a2: horiz[1].dir,
    e2: horiz[1].half,
    halfUp: axes[upIdx].half,
  };
}

/** 회전된 블록이 어떤 수평 방향(dir)으로 차지하는 절반 길이 */
function halfExtentAlong(quat: THREE.Quaternion, dir: THREE.Vector3): number {
  return worldAxes(quat).reduce(
    (sum, a) => sum + Math.abs(a.dir.dot(dir)) * a.half,
    0,
  );
}

/** 후보 값들 중 value에 가장 가까운 것을 찾되, 자석 거리 안쪽일 때만 돌려줍니다 */
function nearestCandidate(
  value: number,
  candidates: { value: number; label: string }[],
  threshold: number,
) {
  let best: { value: number; label: string } | null = null;
  let bestDist = threshold;
  for (const c of candidates) {
    const d = Math.abs(value - c.value);
    if (d <= bestDist) {
      bestDist = d;
      best = c;
    }
  }
  return best;
}

/** 한 축 방향으로 붙을 수 있는 지점 목록 (중앙 · 양 끝 맞춤 · 1/3 지점) */
function buildCandidates(baseHalf: number, ghostHalf: number) {
  const list = [{ value: 0, label: '중앙' }];
  const flush = baseHalf - ghostHalf;
  if (Math.abs(flush) > 0.02) {
    list.push({ value: flush, label: '끝 맞춤' });
    list.push({ value: -flush, label: '끝 맞춤' });
  }
  // 1/3 지점은 긴 축(카프라 길이 방향)에서만 의미가 있어요
  if (baseHalf >= 0.9) {
    list.push({ value: baseHalf / 3, label: '1/3' });
    list.push({ value: -baseHalf / 3, label: '1/3' });
  }
  return list;
}

export interface MagnetSnapInput {
  /** 아래 블록 중심 위치 */
  belowPos: THREE.Vector3;
  /** 아래 블록 회전 */
  belowQuat: THREE.Quaternion;
  /** 지금 내가 놓으려는 블록의 회전 (자세 + 수평 회전) */
  ghostQuat: THREE.Quaternion;
  /** 마우스가 가리키는 아래 블록 윗면의 지점 */
  hitPoint: THREE.Vector3;
  threshold?: number;
  yawThresholdDeg?: number;
}

export interface MagnetSnapResult {
  /** 자석으로 맞춰진 최종 위치 */
  position: THREE.Vector3;
  /** 자석으로 맞춰진 최종 회전 */
  quaternion: THREE.Quaternion;
  /** 안내선: 두 점씩 짝지은 선분 목록 (윗면 테두리 4개 + 기준선 최대 2개) */
  guideSegments: [THREE.Vector3, THREE.Vector3][];
  /** 같은 자리에 머물 때 효과음이 반복되지 않도록 쓰는 구분 키 */
  key: string;
  /** 어떤 기준에 맞춰졌는지 (예: '중앙', '끝 맞춤', '1/3') */
  labels: string[];
}

/**
 * 🧲 아래 블록 기준 자석 정렬 계산
 * 자석이 붙지 않으면 null을 돌려주고, 그때는 기존 격자 스냅이 쓰입니다.
 */
export function computeMagnetSnap(input: MagnetSnapInput): MagnetSnapResult | null {
  const threshold = input.threshold ?? MAGNET_DISTANCE;
  const yawThreshold = THREE.MathUtils.degToRad(
    input.yawThresholdDeg ?? MAGNET_YAW_DEG,
  );

  // 1) 아래 블록과 내 블록 모두 윗면이 평평해야 자석이 동작합니다
  const base = getFlatTopFrame(input.belowQuat);
  const ghostFrame = getFlatTopFrame(input.ghostQuat);
  if (!base || !ghostFrame) return null;

  // 2) 방향 맞추기: 내 블록의 긴 수평 축이 아래 블록과 같은 방향/직각에 가까우면 착!
  const angleOf = (v: THREE.Vector3) => Math.atan2(v.z, v.x);
  const quarter = Math.PI / 2;
  let delta = angleOf(base.a1) - angleOf(ghostFrame.a1);
  // 90° 단위로 가장 가까운 차이(-45° ~ +45°)로 정리
  delta = ((((delta + quarter / 2) % quarter) + quarter) % quarter) - quarter / 2;

  const quat = input.ghostQuat.clone();
  let yawAligned = false;
  if (Math.abs(delta) <= yawThreshold) {
    // Y축 회전은 atan2(z, x) 각도를 반대로 돌리므로 -delta 만큼 회전합니다
    const qFix = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      -delta,
    );
    quat.premultiply(qFix);
    yawAligned = true;
  }

  // 3) 아래 블록 기준 좌표(a1, a2)로 마우스 위치를 바꿔서 생각합니다
  const offset = input.hitPoint.clone().sub(input.belowPos);
  const s1 = offset.dot(base.a1);
  const s2 = offset.dot(base.a2);

  // 방향이 맞춰졌을 때만 끝선·1/3선에 정확히 맞출 수 있어요
  let snap1: { value: number; label: string } | null = null;
  let snap2: { value: number; label: string } | null = null;
  if (yawAligned) {
    const g1 = halfExtentAlong(quat, base.a1);
    const g2 = halfExtentAlong(quat, base.a2);
    snap1 = nearestCandidate(s1, buildCandidates(base.e1, g1), threshold);
    snap2 = nearestCandidate(s2, buildCandidates(base.e2, g2), threshold);
  }

  if (!snap1 && !snap2) return null;

  const f1 = snap1 ? snap1.value : s1;
  const f2 = snap2 ? snap2.value : s2;

  // 4) 최종 위치: 아래 블록 윗면 바로 위
  const topY = input.belowPos.y + base.halfUp;
  const ghostHalfUp = ghostFrame.halfUp;
  const position = input.belowPos
    .clone()
    .addScaledVector(base.a1, f1)
    .addScaledVector(base.a2, f2);
  position.y = topY + ghostHalfUp + 0.001;

  // 5) 안내선 만들기 (윗면에서 아주 살짝 띄워서 겹쳐 보이지 않게)
  const lineY = topY + 0.004;
  const at = (u: number, v: number) => {
    const p = input.belowPos
      .clone()
      .addScaledVector(base.a1, u)
      .addScaledVector(base.a2, v);
    p.y = lineY;
    return p;
  };
  const { e1, e2 } = base;
  const guideSegments: [THREE.Vector3, THREE.Vector3][] = [
    [at(-e1, -e2), at(e1, -e2)],
    [at(e1, -e2), at(e1, e2)],
    [at(e1, e2), at(-e1, e2)],
    [at(-e1, e2), at(-e1, -e2)],
  ];
  const extend = 0.35;
  if (snap1) guideSegments.push([at(f1, -e2 - extend), at(f1, e2 + extend)]);
  if (snap2) guideSegments.push([at(-e1 - extend, f2), at(e1 + extend, f2)]);

  const labels = [snap1?.label, snap2?.label].filter(Boolean) as string[];
  const key = `${f1.toFixed(3)}|${f2.toFixed(3)}|${input.belowPos.x.toFixed(3)}|${input.belowPos.z.toFixed(3)}`;

  return { position, quaternion: quat, guideSegments, key, labels };
}

/**
 * 🧲 자석이 기준으로 삼을 "아래 블록" 찾기
 *
 * 井자(우물 정자)처럼 두 받침 블록 "사이 빈 공간"을 가리켜도 붙을 수 있도록,
 * 마우스 광선이 각 블록의 윗면 높이(수평면)를 지나는 지점을 계산해서
 * 내 블록이 그 위에 충분히 걸쳐지는 블록 중 "가장 높은" 블록을 고릅니다.
 */
export function findMagnetBase(
  rayOrigin: THREE.Vector3,
  rayDir: THREE.Vector3,
  blocks: { position: THREE.Vector3; quaternion: THREE.Quaternion }[],
  ghostQuat: THREE.Quaternion,
): { index: number; hitPoint: THREE.Vector3 } | null {
  // 광선이 아래로 내려가지 않으면(하늘을 보면) 윗면에 닿을 수 없어요
  if (rayDir.y > -1e-4) return null;

  // 겹쳐야 하는 최소 길이 (0.15 unit = 6mm) — 살짝 스치기만 하면 무시
  const MIN_OVERLAP = 0.15;
  let best: { index: number; hitPoint: THREE.Vector3; topY: number } | null = null;

  blocks.forEach((b, index) => {
    const frame = getFlatTopFrame(b.quaternion);
    if (!frame) return; // 기울어진 블록 위에는 자석 정렬 안 함

    const topY = b.position.y + frame.halfUp;
    if (best && topY <= best.topY) return; // 더 높은 후보가 이미 있음

    // 광선이 이 블록 윗면 높이(y = topY)를 지나는 지점
    const t = (topY - rayOrigin.y) / rayDir.y;
    if (t <= 0) return;
    const p = rayOrigin.clone().addScaledVector(rayDir, t);

    // 그 지점에 내 블록을 놓았을 때, 아래 블록 윗면과 겹치는지 확인
    const offset = p.clone().sub(b.position);
    const s1 = Math.abs(offset.dot(frame.a1));
    const s2 = Math.abs(offset.dot(frame.a2));
    const g1 = halfExtentAlong(ghostQuat, frame.a1);
    const g2 = halfExtentAlong(ghostQuat, frame.a2);
    if (s1 > frame.e1 + g1 - MIN_OVERLAP) return;
    if (s2 > frame.e2 + g2 - MIN_OVERLAP) return;

    p.y = topY;
    best = { index, hitPoint: p, topY };
  });

  if (!best) return null;
  const found = best as { index: number; hitPoint: THREE.Vector3; topY: number };
  return { index: found.index, hitPoint: found.hitPoint };
}
