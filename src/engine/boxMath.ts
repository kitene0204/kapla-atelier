import * as THREE from 'three';
import { BLOCK_LENGTH, BLOCK_THICKNESS, BLOCK_WIDTH } from './constants';

/**
 * 블록(직육면체)끼리의 겹침을 직접 계산하는 순수 함수 모음입니다.
 * 물리 엔진 상태(중력 정지 등)와 상관없이 항상 같은 결과가 나와서
 * 드래그 이동·회전·복제 때 "어디까지 내려놓을 수 있는지" 계산에 씁니다.
 */

export interface Box {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
}

const HALF = [BLOCK_LENGTH / 2, BLOCK_THICKNESS / 2, BLOCK_WIDTH / 2];

/** 이 깊이(0.5mm)보다 얕게 닿은 것은 "맞닿음"으로 보고 겹침으로 치지 않습니다 */
export const CONTACT_EPS = 0.012;

/** 겹치지 않게 올려놓을 때 남기는 아주 작은 틈 */
export const REST_GAP = 0.001;

function axesOf(q: THREE.Quaternion): THREE.Vector3[] {
  return [
    new THREE.Vector3(1, 0, 0).applyQuaternion(q),
    new THREE.Vector3(0, 1, 0).applyQuaternion(q),
    new THREE.Vector3(0, 0, 1).applyQuaternion(q),
  ];
}

/** 회전된 블록이 월드 x·y·z 방향으로 차지하는 절반 크기 */
export function halfExtents(q: THREE.Quaternion): THREE.Vector3 {
  const out = new THREE.Vector3();
  axesOf(q).forEach((a, i) => {
    out.x += Math.abs(a.x) * HALF[i];
    out.y += Math.abs(a.y) * HALF[i];
    out.z += Math.abs(a.z) * HALF[i];
  });
  return out;
}

/** 여러 블록을 감싸는 상자 */
export function boundsOf(boxes: Box[]): THREE.Box3 {
  const bounds = new THREE.Box3();
  for (const b of boxes) {
    const h = halfExtents(b.quaternion);
    bounds.expandByPoint(b.position.clone().sub(h));
    bounds.expandByPoint(b.position.clone().add(h));
  }
  return bounds;
}

/**
 * a를 위아래로 dy만큼 옮겼을 때 b와 겹치게 되는 dy 구간 (분리축 정리, 15개 축).
 * 어떤 높이에서도 겹치지 않으면 null.
 */
export function overlapInterval(a: Box, b: Box): [number, number] | null {
  const ax = axesOf(a.quaternion);
  const bx = axesOf(b.quaternion);
  const axes = [...ax, ...bx];
  for (const u of ax) {
    for (const v of bx) {
      const c = new THREE.Vector3().crossVectors(u, v);
      if (c.lengthSq() > 1e-6) axes.push(c.normalize());
    }
  }

  const d = a.position.clone().sub(b.position);
  let lo = -Infinity;
  let hi = Infinity;

  for (const axis of axes) {
    let reach = -CONTACT_EPS;
    for (let i = 0; i < 3; i++) {
      reach += Math.abs(ax[i].dot(axis)) * HALF[i];
      reach += Math.abs(bx[i].dot(axis)) * HALF[i];
    }
    const s = d.dot(axis);
    if (Math.abs(axis.y) < 1e-6) {
      if (Math.abs(s) >= reach) return null;
      continue;
    }
    const t1 = (-reach - s) / axis.y;
    const t2 = (reach - s) / axis.y;
    lo = Math.max(lo, Math.min(t1, t2));
    hi = Math.min(hi, Math.max(t1, t2));
    if (lo >= hi) return null;
  }

  return [lo, hi];
}

/** 바닥을 뚫지 않으려면 최소 얼마나 올려야 하는지 */
function floorOffset(moving: Box[]): number {
  return Math.max(
    ...moving.map((m) => halfExtents(m.quaternion).y + REST_GAP - m.position.y),
  );
}

/**
 * 지금 높이에서부터, 겹치지 않는 가장 낮은 곳까지 올리는 양(dy ≥ 0).
 * 여러 블록은 한 덩어리로 함께 올립니다.
 */
export function liftToFree(moving: Box[], obstacles: Box[]): number {
  if (moving.length === 0) return 0;
  const intervals: [number, number][] = [];
  for (const m of moving) {
    for (const o of obstacles) {
      const range = overlapInterval(m, o);
      if (range) intervals.push(range);
    }
  }
  intervals.sort((p, q) => p[0] - q[0]);

  const floor = floorOffset(moving);
  let dy = floor > 0 ? floor : 0;
  for (const [lo, hi] of intervals) {
    if (dy > lo && dy < hi) dy = hi + REST_GAP;
  }
  return dy;
}

/**
 * 위에서 툭 떨어뜨렸을 때 처음 닿는 높이까지의 이동량(dy, 음수 가능).
 */
export function dropOffset(moving: Box[], obstacles: Box[]): number {
  if (moving.length === 0) return 0;
  let dy = floorOffset(moving);
  for (const m of moving) {
    for (const o of obstacles) {
      const range = overlapInterval(m, o);
      if (range) dy = Math.max(dy, range[1] + REST_GAP);
    }
  }
  return dy;
}

export type Axis = 'x' | 'y' | 'z';

/** 거울에 비춘 회전 (직육면체는 좌우 대칭이라 회전만 바꾸면 됩니다) */
export function mirrorQuaternion(q: THREE.Quaternion, axis: Axis): THREE.Quaternion {
  const sx = axis === 'x' ? 1 : -1;
  const sy = axis === 'y' ? 1 : -1;
  const sz = axis === 'z' ? 1 : -1;
  return new THREE.Quaternion(q.x * sx, q.y * sy, q.z * sz, q.w);
}
