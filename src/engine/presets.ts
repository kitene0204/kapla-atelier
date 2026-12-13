import * as THREE from 'three';
import type { BlockPose, PresetInfo, SerializedBlock } from '../types/kapla';
import {
  BLOCK_LENGTH,
  BLOCK_THICKNESS,
  BLOCK_WIDTH,
} from './constants';

/**
 * 카프라 자세(pose), 경사각(pitchDeg), 수평 회전각(yawDeg)으로 3D 회전 쿼터니언을 계산합니다.
 * - flat(눕히기): 넓은 면이 바닥을 향함 (높이 8mm)
 * - edge(가로 세우기): 좁은 옆면으로 세움 (높이 24mm)
 * - upright(세로 세우기): 길게 세로로 세움 (높이 120mm)
 */
export function getBlockQuaternion(
  pose: BlockPose,
  yawDeg: number,
  pitchDeg = 0,
): THREE.Quaternion {
  const qPose = new THREE.Quaternion();
  if (pose === 'edge') {
    qPose.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
  } else if (pose === 'upright') {
    qPose.setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
  }

  const qPitch = new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(0, 0, 1),
    THREE.MathUtils.degToRad(pitchDeg),
  );

  const qYaw = new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(0, 1, 0),
    THREE.MathUtils.degToRad(yawDeg),
  );

  // 자세 -> 경사각 -> 수평 회전 순서로 결합
  return qYaw.multiply(qPitch).multiply(qPose);
}

/**
 * 각 기본 자세에서의 절반 높이를 반환합니다.
 */
export function getPoseHalfHeight(pose: BlockPose): number {
  if (pose === 'flat') return BLOCK_THICKNESS / 2;
  if (pose === 'edge') return BLOCK_WIDTH / 2;
  return BLOCK_LENGTH / 2;
}

/**
 * 임의의 회전(경사각 포함)을 적용한 블록의 월드 Y축 기준 절반 높이를 계산합니다.
 */
export function getRotatedHalfHeight(quat: THREE.Quaternion): number {
  const ux = new THREE.Vector3(1, 0, 0).applyQuaternion(quat);
  const uy = new THREE.Vector3(0, 1, 0).applyQuaternion(quat);
  const uz = new THREE.Vector3(0, 0, 1).applyQuaternion(quat);

  return (
    Math.abs(ux.y) * (BLOCK_LENGTH / 2) +
    Math.abs(uy.y) * (BLOCK_THICKNESS / 2) +
    Math.abs(uz.y) * (BLOCK_WIDTH / 2)
  );
}

function makeBlock(
  id: string,
  x: number,
  y: number,
  z: number,
  pose: BlockPose,
  yawDeg: number,
  colorId = 'natural',
  pitchDeg = 0,
): SerializedBlock {
  const q = getBlockQuaternion(pose, yawDeg, pitchDeg);
  return {
    id,
    x: Number(x.toFixed(4)),
    y: Number(y.toFixed(4)),
    z: Number(z.toFixed(4)),
    qx: Number(q.x.toFixed(5)),
    qy: Number(q.y.toFixed(5)),
    qz: Number(q.z.toFixed(5)),
    qw: Number(q.w.toFixed(5)),
    colorId,
  };
}

// ==================== 1. 무드등 스페셜 (중앙 LED 수납 가능) ====================

/** 1-1. 팔각 빛틈 무드등 (교재 p.13 팔각탑 응용, 내부 직경 12.4cm -> Ø100mm LED 베이스 수납) */
function buildOctagonLampPreset(): SerializedBlock[] {
  const blocks: SerializedBlock[] = [];
  const layers = 8;
  const r = 1.65;

  for (let layer = 0; layer < layers; layer++) {
    const y = 0.3 + layer * BLOCK_WIDTH;
    const baseYaw = layer % 2 === 0 ? 0 : 45;

    for (let side = 0; side < 4; side++) {
      const yaw = baseYaw + side * 90;
      const rad = THREE.MathUtils.degToRad(yaw);
      // yaw 회전 시 로컬 Z축(0, 0, r) 방향에 1변 배치
      const x = r * Math.sin(rad);
      const z = r * Math.cos(rad);
      blocks.push(makeBlock(`oct_${layer}_${side}`, x, y, z, 'edge', yaw));
    }
  }
  return blocks;
}

/** 1-2. 회오리 스파이럴 무드등 (교재 p.16 돌려 쌓기, 중앙 티라이트 Ø38mm 수납) */
function buildSpiralLampPreset(): SerializedBlock[] {
  const blocks: SerializedBlock[] = [];
  const layers = 16;
  const offset = 1.1;

  for (let layer = 0; layer < layers; layer++) {
    const y = 0.1 + layer * BLOCK_THICKNESS;
    const yawDeg = layer * 97;
    const yawRad = THREE.MathUtils.degToRad(yawDeg);
    const dx = offset * Math.sin(yawRad);
    const dz = offset * Math.cos(yawRad);

    blocks.push(makeBlock(`sp_lamp_${layer}_a`, dx, y, dz, 'flat', yawDeg));
    blocks.push(makeBlock(`sp_lamp_${layer}_b`, -dx, y, -dz, 'flat', yawDeg));
  }
  return blocks;
}

/** 1-3. 한옥 창살 무드등 (교재 p.13 사각탑 + 처마 지붕, 내부 폭 9.2cm -> Ø80mm 수납) */
function buildLanternLampPreset(): SerializedBlock[] {
  const blocks: SerializedBlock[] = [];
  const layers = 6;
  const offset = 1.25;

  for (let layer = 0; layer < layers; layer++) {
    const y = 0.3 + layer * BLOCK_WIDTH;
    if (layer % 2 === 0) {
      blocks.push(makeBlock(`lant_${layer}_a`, 0, y, -offset, 'edge', 0));
      blocks.push(makeBlock(`lant_${layer}_b`, 0, y, offset, 'edge', 0));
    } else {
      blocks.push(makeBlock(`lant_${layer}_a`, -offset, y, 0, 'edge', 90));
      blocks.push(makeBlock(`lant_${layer}_b`, offset, y, 0, 'edge', 90));
    }
  }

  // 상단 처마 지붕 (y = 3.6 이후 flat 적층)
  const roofBaseY = layers * BLOCK_WIDTH; // 3.6
  blocks.push(makeBlock('lant_roof_1a', 0, roofBaseY + 0.1, -1.0, 'flat', 0));
  blocks.push(makeBlock('lant_roof_1b', 0, roofBaseY + 0.1, 1.0, 'flat', 0));
  blocks.push(makeBlock('lant_roof_2a', -0.8, roofBaseY + 0.3, 0, 'flat', 90));
  blocks.push(makeBlock('lant_roof_2b', 0.8, roofBaseY + 0.3, 0, 'flat', 90));
  blocks.push(makeBlock('lant_roof_3a', 0, roofBaseY + 0.5, -0.45, 'flat', 0));
  blocks.push(makeBlock('lant_roof_3b', 0, roofBaseY + 0.5, 0.45, 'flat', 0));
  blocks.push(makeBlock('lant_roof_top', 0, roofBaseY + 0.7, 0, 'flat', 90));

  return blocks;
}

/** 1-4. 아치 돔 연꽃 무드등 (교재 p.25 아치형 구조물, 중앙 Ø100mm 수납) */
function buildDomeLampPreset(): SerializedBlock[] {
  const blocks: SerializedBlock[] = [];
  const radii = [1.86, 1.96, 2.06, 2.14, 2.16, 2.10, 2.02, 1.92, 1.84, 1.82];

  radii.forEach((r, layer) => {
    const y = 0.1 + layer * BLOCK_THICKNESS;
    const baseYaw = layer % 2 === 0 ? 0 : 45;
    for (let side = 0; side < 4; side++) {
      const yaw = baseYaw + side * 90;
      const rad = THREE.MathUtils.degToRad(yaw);
      const x = r * Math.sin(rad);
      const z = r * Math.cos(rad);
      blocks.push(makeBlock(`dome_${layer}_${side}`, x, y, z, 'flat', yaw));
    }
  });

  return blocks;
}

// ==================== 2. 초급편 (원리 익히기) ====================

/** 2-1. 우물 정자 탑 (교재 p.13) */
function buildWellTowerPreset(): SerializedBlock[] {
  const blocks: SerializedBlock[] = [];
  const layers = 10;
  const offset = 0.9;

  for (let layer = 0; layer < layers; layer++) {
    const y = 0.1 + layer * BLOCK_THICKNESS;
    if (layer % 2 === 0) {
      blocks.push(makeBlock(`tower_${layer}_a`, 0, y, -offset, 'flat', 0));
      blocks.push(makeBlock(`tower_${layer}_b`, 0, y, offset, 'flat', 0));
    } else {
      blocks.push(makeBlock(`tower_${layer}_a`, -offset, y, 0, 'flat', 90));
      blocks.push(makeBlock(`tower_${layer}_b`, offset, y, 0, 'flat', 90));
    }
  }
  return blocks;
}

/** 2-2. 무게중심 원목 나무 (교재 p.14 왼쪽: 무게중심이 낮은 나무만들기) */
function buildCenterTreePreset(): SerializedBlock[] {
  const blocks: SerializedBlock[] = [];
  const branchLayers = 12;

  for (let i = 0; i < branchLayers; i++) {
    const y = 0.1 + i * BLOCK_THICKNESS;
    blocks.push(makeBlock(`tree_branch_${i}`, 0, y, 0, 'flat', i * 30));
  }

  // 꼭대기 기둥 줄기 (12층 높이 2.4 + 절반 1.5 = 3.9)
  blocks.push(
    makeBlock(
      'tree_trunk_top',
      0,
      branchLayers * BLOCK_THICKNESS + BLOCK_LENGTH / 2,
      0,
      'upright',
      0,
    ),
  );

  return blocks;
}

/** 2-3. 비스듬히 꺾어쌓기 (교재 p.15 & p.7 무게중심 원리 2) */
function buildZigzagTowerPreset(): SerializedBlock[] {
  const blocks: SerializedBlock[] = [];
  const shifts = [0, 0, 0.22, 0.22, 0.44, 0.44, 0.66, 0.66, 0.44, 0.44, 0.22, 0.22, 0, 0];
  const offset = 0.9;

  shifts.forEach((shiftX, layer) => {
    const y = 0.1 + layer * BLOCK_THICKNESS;
    if (layer % 2 === 0) {
      blocks.push(makeBlock(`zig_${layer}_a`, shiftX, y, -offset, 'flat', 0));
      blocks.push(makeBlock(`zig_${layer}_b`, shiftX, y, offset, 'flat', 0));
    } else {
      blocks.push(makeBlock(`zig_${layer}_a`, shiftX - offset, y, 0, 'flat', 90));
      blocks.push(makeBlock(`zig_${layer}_b`, shiftX + offset, y, 0, 'flat', 90));
    }
  });

  return blocks;
}

/** 2-4. X형 균형 구조물 (교재 p.17) */
function buildXShapePreset(): SerializedBlock[] {
  const blocks: SerializedBlock[] = [];
  // 아래 넓은 기초 -> 가운데 좁아짐 -> 위로 다시 넓어지는 X형 (총 11층, 끝단 ±1.42 < 1.50으로 완전 자립)
  const halfSpans = [1.42, 1.22, 1.02, 0.82, 0.64, 0.52, 0.64, 0.82, 1.02, 1.22, 1.42];

  halfSpans.forEach((span, layer) => {
    const y = 0.1 + layer * BLOCK_THICKNESS;
    if (layer % 2 === 0) {
      blocks.push(makeBlock(`xshape_${layer}_a`, -span, y, 0, 'flat', 90));
      blocks.push(makeBlock(`xshape_${layer}_b`, span, y, 0, 'flat', 90));
    } else {
      // 바깥쪽 날개를 받치면서 가운데는 교차 판자로 연결
      blocks.push(makeBlock(`xshape_${layer}_a`, 0, y, -0.95, 'flat', 0));
      blocks.push(makeBlock(`xshape_${layer}_b`, 0, y, 0.95, 'flat', 0));
    }
  });

  return blocks;
}

// ==================== 3. 중급편 (기본 만들기) ====================

/** 3-1. 가파른 지붕 집 (교재 p.18~19: 처마 스톱퍼와 경사 지붕 조합) */
function buildPitchedRoofPreset(): SerializedBlock[] {
  const blocks: SerializedBlock[] = [];

  // 1층 받침 기둥 4개 (edge, y = 0.3, 상단 0.6)
  blocks.push(makeBlock('house_base_L1', -1.55, 0.3, -1.1, 'edge', 0));
  blocks.push(makeBlock('house_base_L2', -1.55, 0.3, 1.1, 'edge', 0));
  blocks.push(makeBlock('house_base_R1', 1.55, 0.3, -1.1, 'edge', 0));
  blocks.push(makeBlock('house_base_R2', 1.55, 0.3, 1.1, 'edge', 0));

  // 1층 바닥 상판 3개 (y = 0.7, 상단 y = 0.8)
  blocks.push(makeBlock('house_deck_L', -1.55, 0.7, 0, 'flat', 90));
  blocks.push(makeBlock('house_deck_C', 0, 0.7, 0, 'flat', 90));
  blocks.push(makeBlock('house_deck_R', 1.55, 0.7, 0, 'flat', 90));

  // 처마 스톱퍼 (양쪽 끝 edge, y = 0.8 + 0.3 = 1.1 -> 경사 지붕이 미끄러지는 것을 방지)
  blocks.push(makeBlock('house_stop_L', -1.92, 1.1, 0, 'edge', 90));
  blocks.push(makeBlock('house_stop_R', 1.92, 1.1, 0, 'edge', 90));

  // 중앙 지붕 지지 기둥 (y = 0.8부터 12층 -> 상단 y = 3.2)
  for (let i = 0; i < 12; i++) {
    blocks.push(makeBlock(`house_core_${i}`, 0, 0.9 + i * BLOCK_THICKNESS, 0, 'flat', 90));
  }

  // 경사 지붕 (좌/우 각각 4장씩 나란히 배치, 경사각 ±58도)
  const zRows = [-0.96, -0.32, 0.32, 0.96];
  zRows.forEach((z, idx) => {
    blocks.push(makeBlock(`house_roof_L_${idx}`, -1.06, 2.13, z, 'flat', 0, 'natural', 58));
    blocks.push(makeBlock(`house_roof_R_${idx}`, 1.06, 2.13, z, 'flat', 0, 'natural', -58));
  });

  // 지붕 용마루 마감 (y = 3.2 + 0.3 = 3.5)
  blocks.push(makeBlock('house_ridge', 0, 3.5, 0, 'edge', 90));

  return blocks;
}

/** 3-2. 카프라 피라미드 (교재 p.24) */
function buildPyramidPreset(): SerializedBlock[] {
  const blocks: SerializedBlock[] = [];
  const stepX = 0.7;

  // 0단 바닥판 (y = 0.1)
  [-1.55, 1.55].forEach((bx, bi) => {
    [-0.75, 0.75].forEach((bz, zi) => {
      blocks.push(makeBlock(`pyr_floor_${bi}_${zi}`, bx, 0.1, bz, 'flat', 0));
    });
  });

  // 1단 ~ 6단 기둥 + 상판 (1단당 높이 0.6 + 0.2 = 0.8)
  const pillarCounts = [7, 6, 5, 4, 3, 2];
  pillarCounts.forEach((count, tier) => {
    const pillarY = 0.2 + tier * 0.8 + 0.3;
    const deckY = 0.2 + tier * 0.8 + 0.7;
    const startX = -((count - 1) * stepX) / 2;

    for (let i = 0; i < count; i++) {
      blocks.push(
        makeBlock(`pyr_col_${tier}_${i}`, startX + i * stepX, pillarY, 0, 'edge', 90),
      );
    }

    if (tier <= 1) {
      [-1.55, 1.55].forEach((bx, bi) => {
        [-0.75, 0.75].forEach((bz, zi) => {
          blocks.push(makeBlock(`pyr_deck_${tier}_${bi}_${zi}`, bx, deckY, bz, 'flat', 0));
        });
      });
    } else if (tier <= 4) {
      [-0.75, 0.75].forEach((bz, zi) => {
        blocks.push(makeBlock(`pyr_deck_${tier}_${zi}`, 0, deckY, bz, 'flat', 0));
      });
    } else {
      blocks.push(makeBlock(`pyr_deck_${tier}_top`, 0, deckY, 0, 'flat', 0));
    }
  });

  // 꼭대기 장식
  blocks.push(makeBlock('pyr_crown', 0, 5.3, 0, 'edge', 90));

  return blocks;
}

// ==================== 4. 고급편 (대작 도전 & 실험) ====================

/** 4-1. 외팔보 균형 아치 다리 (교재 p.28 응용) */
function buildCantileverArchPreset(): SerializedBlock[] {
  const blocks: SerializedBlock[] = [];
  const zRail = 0.75;
  const xCenters = [4.5, 4.2, 3.85, 3.5, 3.15, 2.8, 2.45];

  xCenters.forEach((absX, layer) => {
    const y = 0.1 + layer * BLOCK_THICKNESS;
    blocks.push(makeBlock(`arch_L_${layer}_a`, -absX, y, -zRail, 'flat', 0));
    blocks.push(makeBlock(`arch_L_${layer}_b`, -absX, y, zRail, 'flat', 0));
    blocks.push(makeBlock(`arch_R_${layer}_a`, absX, y, -zRail, 'flat', 0));
    blocks.push(makeBlock(`arch_R_${layer}_b`, absX, y, zRail, 'flat', 0));
  });

  const y7 = 0.1 + 7 * BLOCK_THICKNESS;
  blocks.push(makeBlock('arch_bridge_a', 0, y7, -zRail, 'flat', 0));
  blocks.push(makeBlock('arch_bridge_b', 0, y7, zRail, 'flat', 0));
  blocks.push(makeBlock('arch_cw_L_1', -3.6, y7, 0, 'flat', 90));
  blocks.push(makeBlock('arch_cw_R_1', 3.6, y7, 0, 'flat', 90));

  const y8 = 0.1 + 8 * BLOCK_THICKNESS;
  blocks.push(makeBlock('arch_top_a', 0, y8, -zRail, 'flat', 0));
  blocks.push(makeBlock('arch_top_b', 0, y8, zRail, 'flat', 0));
  blocks.push(makeBlock('arch_cw_L_2', -3.6, y8, 0, 'flat', 90));
  blocks.push(makeBlock('arch_cw_R_2', 3.6, y8, 0, 'flat', 90));

  return blocks;
}

/** 4-2. 교재 표지 사원 (교재 p.1 & p.42) */
function buildTemplePreset(): SerializedBlock[] {
  const blocks: SerializedBlock[] = [];

  // 1층 좌/우 회랑 바닥 (y = 0.1)
  [-2.15, 2.15].forEach((bx, bi) => {
    [-0.75, 0.75].forEach((bz, zi) => {
      blocks.push(makeBlock(`tmp_f0_${bi}_${zi}`, bx, 0.1, bz, 'flat', 0));
    });
  });

  // 1층 회랑 2단 기둥 (0단: y=0.5, 중간판: y=0.9, 1단: y=1.3)
  const wingCols = [-3.1, -2.4, -1.7, -1.0, 1.0, 1.7, 2.4, 3.1];
  wingCols.forEach((cx, ci) => {
    blocks.push(makeBlock(`tmp_c1_${ci}`, cx, 0.5, 0, 'edge', 90));
  });
  [-2.15, 2.15].forEach((bx, bi) => {
    [-0.75, 0.75].forEach((bz, zi) => {
      blocks.push(makeBlock(`tmp_m1_${bi}_${zi}`, bx, 0.9, bz, 'flat', 0));
    });
  });
  wingCols.forEach((cx, ci) => {
    blocks.push(makeBlock(`tmp_c2_${ci}`, cx, 1.3, 0, 'edge', 90));
  });

  // 2층 전체 상판 (중앙 문 상부까지 연결: y=1.7 & y=1.9)
  [-2.15, 2.15].forEach((bx, bi) => {
    [-0.75, 0.75].forEach((bz, zi) => {
      blocks.push(makeBlock(`tmp_f2_${bi}_${zi}`, bx, 1.7, bz, 'flat', 0));
    });
  });
  // 중앙 문 위를 가로지르는 보 (y = 1.9)
  [-0.75, 0.75].forEach((bz, zi) => {
    blocks.push(makeBlock(`tmp_lintel_${zi}`, 0, 1.9, bz, 'flat', 0));
  });
  // 양 날개 높이 맞춤 (y = 1.9)
  [-2.6, 2.6].forEach((bx, bi) => {
    [-0.75, 0.75].forEach((bz, zi) => {
      blocks.push(makeBlock(`tmp_w2_${bi}_${zi}`, bx, 1.9, bz, 'flat', 0));
    });
  });

  // 2층 상단 기둥 회랑 (y = 2.3)
  [-2.4, -1.7, -1.0, -0.35, 0.35, 1.0, 1.7, 2.4].forEach((cx, ci) => {
    blocks.push(makeBlock(`tmp_c3_${ci}`, cx, 2.3, 0, 'edge', 90));
  });

  // 지붕 1층 판 (y = 2.7)
  [-1.55, 1.55].forEach((bx, bi) => {
    [-0.75, 0.75].forEach((bz, zi) => {
      blocks.push(makeBlock(`tmp_r1_${bi}_${zi}`, bx, 2.7, bz, 'flat', 0));
    });
  });

  // 계단식 지붕 단 (y = 3.1 ~ 4.5)
  const roofTiers = [5, 4, 3, 2];
  roofTiers.forEach((cnt, t) => {
    const colY = 2.8 + t * 0.8 + 0.3;
    const deckY = 2.8 + t * 0.8 + 0.7;
    const startX = -((cnt - 1) * 0.7) / 2;
    for (let i = 0; i < cnt; i++) {
      blocks.push(makeBlock(`tmp_rc_${t}_${i}`, startX + i * 0.7, colY, 0, 'edge', 90));
    }
    if (t < 3) {
      [-0.75, 0.75].forEach((bz, zi) => {
        blocks.push(makeBlock(`tmp_rd_${t}_${zi}`, 0, deckY, bz, 'flat', 0));
      });
    } else {
      blocks.push(makeBlock('tmp_rd_top', 0, deckY, 0, 'flat', 0));
    }
  });
  blocks.push(makeBlock('tmp_spire', 0, 6.3, 0, 'edge', 90));

  // 앞쪽 현관 계단 (z = +1.9, +2.6)
  blocks.push(makeBlock('tmp_step_1', 0, 0.1, 2.15, 'flat', 0));
  blocks.push(makeBlock('tmp_step_2', 0, 0.3, 1.9, 'flat', 0));

  return blocks;
}

/** 4-3. S자 도미노 웨이브 */
function buildDominoWavePreset(): SerializedBlock[] {
  const blocks: SerializedBlock[] = [];
  const count = 18;
  const stepDist = 1.25;

  let x = -7.8;
  let z = 0;

  for (let i = 0; i < count; i++) {
    const heading = Math.sin(i * 0.42) * 0.62;
    const yawDeg = -THREE.MathUtils.radToDeg(heading);
    const colorId = i === 0 ? 'orange' : 'natural';

    blocks.push(makeBlock(`domino_${i}`, x, 1.5, z, 'upright', yawDeg, colorId));
    x += Math.cos(heading) * stepDist;
    z += Math.sin(heading) * stepDist;
  }

  return blocks;
}

// ==================== 1-B. 데스크 소품 (연필꽂이 · 핸드폰 거치대) ====================

/** 1-B-1. 3-in-1 다용도 연필꽂이 · 폰 거치대 (24.8 × 12.2 × 9.6 cm, 총 43개) */
function buildMultiDeskOrganizerPreset(): SerializedBlock[] {
  const blocks: SerializedBlock[] = [];
  const floorZ = [-1.22, -0.61, 0, 0.61, 1.22];

  // 좌측 연필꽂이 구획 (중심 x = -1.60)
  floorZ.forEach((z, idx) => {
    blocks.push(makeBlock(`org_L_floor_${idx}`, -1.6, 0.1, z, 'flat', 0));
  });
  for (let layer = 0; layer < 10; layer++) {
    const y = 0.3 + layer * BLOCK_THICKNESS;
    if (layer % 2 === 0) {
      blocks.push(makeBlock(`org_L_w_${layer}_a`, -1.6, y, -1.2, 'flat', 0));
      blocks.push(makeBlock(`org_L_w_${layer}_b`, -1.6, y, 1.2, 'flat', 0));
    } else {
      blocks.push(makeBlock(`org_L_w_${layer}_a`, -2.8, y, 0, 'flat', 90));
      blocks.push(makeBlock(`org_L_w_${layer}_b`, -0.4, y, 0, 'flat', 90));
    }
  }

  // 우측 핸드폰 거치대 + 소품 트레이 구획 (중심 x = +1.60)
  floorZ.forEach((z, idx) => {
    blocks.push(makeBlock(`org_R_floor_${idx}`, 1.6, 0.1, z, 'flat', 0));
  });
  // 앞쪽 스마트폰 미끄럼 방지 턱 (edge)
  blocks.push(makeBlock('org_R_stopper', 1.6, 0.5, 1.3, 'edge', 0));
  // 중앙 계단식 폰 등받이 (무게중심이 지지 폭 24mm 안에 남도록 층당 0.055씩 후퇴)
  for (let layer = 0; layer < 8; layer++) {
    const y = 0.3 + layer * BLOCK_THICKNESS;
    const z = 0.30 - layer * 0.055;
    blocks.push(makeBlock(`org_R_back_${layer}`, 1.6, y, z, 'flat', 0));
  }
  // 뒤쪽 지우개/클립 소품 트레이 뒷벽
  for (let layer = 0; layer < 4; layer++) {
    const y = 0.3 + layer * BLOCK_THICKNESS;
    blocks.push(makeBlock(`org_R_tray_${layer}`, 1.6, y, -1.22, 'flat', 0));
  }

  return blocks;
}

/** 1-B-2. 원목 핸드폰 거치대 (12.0 × 9.8 × 8.0 cm, 총 13개) */
function buildPhoneStandPreset(): SerializedBlock[] {
  const blocks: SerializedBlock[] = [];
  const floorZ = [-1.22, -0.61, 0, 0.61];

  floorZ.forEach((z, idx) => {
    blocks.push(makeBlock(`pstand_floor_${idx}`, 0, 0.1, z, 'flat', 0));
  });
  // 앞쪽 거치 턱
  blocks.push(makeBlock('pstand_stopper', 0, 0.5, 0.76, 'edge', 0));
  // 뒤쪽 계단식 등받이 8층 (floor 1 [-0.91, -0.31] 위에서 시작해 무게중심이 지지면 안에 남도록 0.045씩 후퇴)
  for (let layer = 0; layer < 8; layer++) {
    const y = 0.3 + layer * BLOCK_THICKNESS;
    const z = -0.52 - layer * 0.045;
    blocks.push(makeBlock(`pstand_back_${layer}`, 0, y, z, 'flat', 0));
  }

  return blocks;
}

/** 1-B-3. 우물형 원목 연필꽂이 (12.0 × 12.2 × 10.4 cm, 총 29개) */
function buildPencilCupPreset(): SerializedBlock[] {
  const blocks: SerializedBlock[] = [];
  const floorZ = [-1.22, -0.61, 0, 0.61, 1.22];

  floorZ.forEach((z, idx) => {
    blocks.push(makeBlock(`pcup_floor_${idx}`, 0, 0.1, z, 'flat', 0));
  });
  for (let layer = 0; layer < 12; layer++) {
    const y = 0.3 + layer * BLOCK_THICKNESS;
    if (layer % 2 === 0) {
      blocks.push(makeBlock(`pcup_w_${layer}_a`, 0, y, -1.2, 'flat', 0));
      blocks.push(makeBlock(`pcup_w_${layer}_b`, 0, y, 1.2, 'flat', 0));
    } else {
      blocks.push(makeBlock(`pcup_w_${layer}_a`, -1.2, y, 0, 'flat', 90));
      blocks.push(makeBlock(`pcup_w_${layer}_b`, 1.2, y, 0, 'flat', 90));
    }
  }

  return blocks;
}

/** 1-B-4. 창살 원목 연필꽂이 (12.0 × 12.2 × 12.8 cm, 총 15개) */
function buildSlattedPencilCupPreset(): SerializedBlock[] {
  const blocks: SerializedBlock[] = [];
  const floorZ = [-1.22, -0.61, 0, 0.61, 1.22];

  floorZ.forEach((z, idx) => {
    blocks.push(makeBlock(`scup_floor_${idx}`, 0, 0.1, z, 'flat', 0));
  });
  for (let layer = 0; layer < 5; layer++) {
    const y = 0.5 + layer * BLOCK_WIDTH;
    if (layer % 2 === 0) {
      blocks.push(makeBlock(`scup_w_${layer}_a`, 0, y, -1.25, 'edge', 0));
      blocks.push(makeBlock(`scup_w_${layer}_b`, 0, y, 1.25, 'edge', 0));
    } else {
      blocks.push(makeBlock(`scup_w_${layer}_a`, -1.25, y, 0, 'edge', 90));
      blocks.push(makeBlock(`scup_w_${layer}_b`, 1.25, y, 0, 'edge', 90));
    }
  }

  return blocks;
}

/** 1-B-5. 2단 계단식 학용품 정리함 (12.0 × 24.8 × 12.0 cm, 총 52개) */
function buildTieredDeskCaddyPreset(): SerializedBlock[] {
  const blocks: SerializedBlock[] = [];
  const floorX = [-1.22, -0.61, 0, 0.61, 1.22];

  // 뒤쪽 높은 칸 (z = -1.60, 연필·자 수납)
  floorX.forEach((x, idx) => {
    blocks.push(makeBlock(`caddy_B_floor_${idx}`, x, 0.1, -1.6, 'flat', 90));
  });
  for (let layer = 0; layer < 14; layer++) {
    const y = 0.3 + layer * BLOCK_THICKNESS;
    if (layer % 2 === 0) {
      blocks.push(makeBlock(`caddy_B_w_${layer}_a`, 0, y, -2.8, 'flat', 0));
      blocks.push(makeBlock(`caddy_B_w_${layer}_b`, 0, y, -0.4, 'flat', 0));
    } else {
      blocks.push(makeBlock(`caddy_B_w_${layer}_a`, -1.2, y, -1.6, 'flat', 90));
      blocks.push(makeBlock(`caddy_B_w_${layer}_b`, 1.2, y, -1.6, 'flat', 90));
    }
  }

  // 앞쪽 낮은 칸 (z = +1.60, 지우개·포스트잇·클립 수납)
  floorX.forEach((x, idx) => {
    blocks.push(makeBlock(`caddy_F_floor_${idx}`, x, 0.1, 1.6, 'flat', 90));
  });
  for (let layer = 0; layer < 7; layer++) {
    const y = 0.3 + layer * BLOCK_THICKNESS;
    if (layer % 2 === 0) {
      blocks.push(makeBlock(`caddy_F_w_${layer}_a`, 0, y, 0.4, 'flat', 0));
      blocks.push(makeBlock(`caddy_F_w_${layer}_b`, 0, y, 2.8, 'flat', 0));
    } else {
      blocks.push(makeBlock(`caddy_F_w_${layer}_a`, -1.2, y, 1.6, 'flat', 90));
      blocks.push(makeBlock(`caddy_F_w_${layer}_b`, 1.2, y, 1.6, 'flat', 90));
    }
  }

  return blocks;
}

// ==================== 1-C. 교실 우수작 무드등 2종 & 자유 건축물 5종 ====================

/** 1-C-1. 기울어진 곡선 타워 무드등 (교실 사진 기반, Ø80mm LED 수납) */
function buildCurvedTowerLampPreset(): SerializedBlock[] {
  const blocks: SerializedBlock[] = [];
  const baseOff = 1.25;

  // 바닥 2층 (y = 0.1, 0.3)
  blocks.push(makeBlock('clmp_b0_a', 0, 0.1, -baseOff, 'flat', 0));
  blocks.push(makeBlock('clmp_b0_b', 0, 0.1, baseOff, 'flat', 0));
  blocks.push(makeBlock('clmp_b1_a', -baseOff, 0.3, 0, 'flat', 90));
  blocks.push(makeBlock('clmp_b1_b', baseOff, 0.3, 0, 'flat', 90));

  // 1층 빛 창틀 2층 (edge, y = 0.7, 1.3 -> 상단 y = 1.6)
  blocks.push(makeBlock('clmp_w0_a', 0, 0.7, -baseOff, 'edge', 0));
  blocks.push(makeBlock('clmp_w0_b', 0, 0.7, baseOff, 'edge', 0));
  blocks.push(makeBlock('clmp_w1_a', -baseOff, 1.3, 0, 'edge', 90));
  blocks.push(makeBlock('clmp_w1_b', baseOff, 1.3, 0, 'edge', 90));

  // 상단 14층 곡선 타워 (오른쪽으로 완만하게 휘어 올라감)
  const off = 1.05;
  for (let layer = 0; layer < 14; layer++) {
    const y = 1.7 + layer * BLOCK_THICKNESS;
    const shiftX = Math.pow(layer / 13, 1.35) * 0.78;
    if (layer % 2 === 0) {
      blocks.push(makeBlock(`clmp_t_${layer}_a`, shiftX, y, -off, 'flat', 0));
      blocks.push(makeBlock(`clmp_t_${layer}_b`, shiftX, y, off, 'flat', 0));
    } else {
      blocks.push(makeBlock(`clmp_t_${layer}_a`, shiftX - off, y, 0, 'flat', 90));
      blocks.push(makeBlock(`clmp_t_${layer}_b`, shiftX + off, y, 0, 'flat', 90));
    }
  }

  return blocks;
}

/** 1-C-2. 나선형 정자 LED 무드등 (교실 사진 기반, Ø80mm LED 수납) */
function buildSpiralPavilionLampPreset(): SerializedBlock[] {
  const blocks: SerializedBlock[] = [];
  const spOff = 1.15;

  // 하단 8층 회전 나선 기단 (y = 0.1..1.5 -> 상단 1.6)
  for (let layer = 0; layer < 8; layer++) {
    const y = 0.1 + layer * BLOCK_THICKNESS;
    const yawDeg = layer * 97;
    const rad = THREE.MathUtils.degToRad(yawDeg);
    const dx = spOff * Math.sin(rad);
    const dz = spOff * Math.cos(rad);
    blocks.push(makeBlock(`splmp_s_${layer}_a`, dx, y, dz, 'flat', yawDeg));
    blocks.push(makeBlock(`splmp_s_${layer}_b`, -dx, y, -dz, 'flat', yawDeg));
  }

  // 중단 사각 받침 2층 (y = 1.7, 1.9 -> 상단 2.0)
  const pOff = 1.1;
  blocks.push(makeBlock('splmp_p0_a', 0, 1.7, -pOff, 'flat', 0));
  blocks.push(makeBlock('splmp_p0_b', 0, 1.7, pOff, 'flat', 0));
  blocks.push(makeBlock('splmp_p1_a', -pOff, 1.9, 0, 'flat', 90));
  blocks.push(makeBlock('splmp_p1_b', pOff, 1.9, 0, 'flat', 90));

  // 세로 4기둥 빛 창 정자 (y = 2.0 + 1.5 = 3.5 -> 상단 5.0)
  [-pOff, pOff].forEach((px, xi) => {
    [-pOff, pOff].forEach((pz, zi) => {
      blocks.push(makeBlock(`splmp_col_${xi}_${zi}`, px, 3.5, pz, 'upright', 0));
    });
  });

  // 상단 4층 지붕 (y = 5.1, 5.3, 5.5, 5.7)
  blocks.push(makeBlock('splmp_r0_a', 0, 5.1, -pOff, 'flat', 0));
  blocks.push(makeBlock('splmp_r0_b', 0, 5.1, pOff, 'flat', 0));
  blocks.push(makeBlock('splmp_r1_a', -0.85, 5.3, 0, 'flat', 90));
  blocks.push(makeBlock('splmp_r1_b', 0.85, 5.3, 0, 'flat', 90));
  blocks.push(makeBlock('splmp_r2_a', 0, 5.5, -0.45, 'flat', 0));
  blocks.push(makeBlock('splmp_r2_b', 0, 5.5, 0.45, 'flat', 0));
  blocks.push(makeBlock('splmp_r3_top', 0, 5.7, 0, 'flat', 90));

  return blocks;
}

/** 1-C-3. S자 지그재그 전망대 (교실 사진 1 기반, 높이 약 47cm 초고층) */
function buildZigzagObservatoryPreset(): SerializedBlock[] {
  const blocks: SerializedBlock[] = [];
  const off = 0.9;
  const layers = 24;

  for (let layer = 0; layer < layers; layer++) {
    const y = 0.1 + layer * BLOCK_THICKNESS;
    // 0층(0)에서 출발해 S자로 왕복한 뒤 23층(0)에 중앙 복귀
    const shiftX = Math.sin((layer / (layers - 1)) * Math.PI * 3) * 0.54;
    if (layer % 2 === 0) {
      blocks.push(makeBlock(`zobs_${layer}_a`, shiftX, y, -off, 'flat', 0));
      blocks.push(makeBlock(`zobs_${layer}_b`, shiftX, y, off, 'flat', 0));
    } else {
      blocks.push(makeBlock(`zobs_${layer}_a`, shiftX - off, y, 0, 'flat', 90));
      blocks.push(makeBlock(`zobs_${layer}_b`, shiftX + off, y, 0, 'flat', 90));
    }
  }

  // 전망대 바닥판 2층 (y = 4.9, 5.1 -> 상단 5.2)
  blocks.push(makeBlock('zobs_deck_0a', 0, 4.9, -off, 'flat', 0));
  blocks.push(makeBlock('zobs_deck_0b', 0, 4.9, off, 'flat', 0));
  blocks.push(makeBlock('zobs_deck_1a', -off, 5.1, 0, 'flat', 90));
  blocks.push(makeBlock('zobs_deck_1b', off, 5.1, 0, 'flat', 90));

  // 4기둥 전망대 정자 (y = 5.2 + 1.5 = 6.7 -> 상단 8.2)
  [-off, off].forEach((px, xi) => {
    [-off, off].forEach((pz, zi) => {
      blocks.push(makeBlock(`zobs_col_${xi}_${zi}`, px, 6.7, pz, 'upright', 0));
    });
  });

  // 지붕 3층 + 꼭대기 중앙 첨탑 (y = 8.3, 8.5, 8.7 -> 8.8 + 1.5 = 10.3)
  blocks.push(makeBlock('zobs_roof_0a', 0, 8.3, -off, 'flat', 0));
  blocks.push(makeBlock('zobs_roof_0b', 0, 8.3, off, 'flat', 0));
  blocks.push(makeBlock('zobs_roof_1a', -0.65, 8.5, 0, 'flat', 90));
  blocks.push(makeBlock('zobs_roof_1b', 0.65, 8.5, 0, 'flat', 90));
  blocks.push(makeBlock('zobs_roof_top', 0, 8.7, 0, 'flat', 0));
  blocks.push(makeBlock('zobs_spire', 0, 10.3, 0, 'upright', 0));

  return blocks;
}

/** 1-C-4. 파도 곡선 조형물 (교실 사진 3 기반) */
function buildWaveSculpturePreset(): SerializedBlock[] {
  const blocks: SerializedBlock[] = [];
  const totalLayers = 21;

  for (let layer = 0; layer < totalLayers; layer++) {
    const y = 0.1 + layer * BLOCK_THICKNESS;
    const yawDeg = layer * 2.4;
    const rad = THREE.MathUtils.degToRad(yawDeg);

    // 0층 앞쪽(+0.80)에서 시작해 뒤쪽(-0.30)으로 파도처럼 휘었다가 끝이 다시 앞(+0.10)으로 말림
    let cx = 0.8;
    if (layer <= 4) {
      cx = 0.8 - layer * 0.14;
    } else if (layer <= 14) {
      cx = 0.24 - (layer - 4) * 0.06;
    } else {
      cx = -0.36 + (layer - 14) * 0.08;
    }

    const zOffsets =
      layer <= 3
        ? [-0.93, -0.31, 0.31, 0.93]
        : layer <= 14
          ? [-0.62, 0, 0.62]
          : [-0.31, 0.31];

    zOffsets.forEach((zLoc, idx) => {
      const wx = cx + zLoc * Math.sin(rad);
      const wz = zLoc * Math.cos(rad);
      blocks.push(makeBlock(`wave_${layer}_${idx}`, wx, y, wz, 'flat', yawDeg));
    });
  }

  return blocks;
}

/** 1-C-5. 기울어진 소용돌이 망루 (교실 사진 2 기반) */
function buildLeaningBastionPreset(): SerializedBlock[] {
  const blocks: SerializedBlock[] = [];

  // 0~5층: 넓게 비틀린 다각 소용돌이 기단
  for (let layer = 0; layer < 6; layer++) {
    const y = 0.1 + layer * BLOCK_THICKNESS;
    const yawDeg = layer * 109;
    const rad = THREE.MathUtils.degToRad(yawDeg);
    const off = 1.05;
    const dx = off * Math.sin(rad);
    const dz = off * Math.cos(rad);
    blocks.push(makeBlock(`bast_b_${layer}_a`, dx, y, dz, 'flat', yawDeg));
    blocks.push(makeBlock(`bast_b_${layer}_b`, -dx, y, -dz, 'flat', yawDeg));
  }

  // 6~13층: 12° 틀어진 중단 사각 탑
  for (let layer = 6; layer < 14; layer++) {
    const y = 0.1 + layer * BLOCK_THICKNESS;
    const yawDeg = 12 + (layer % 2) * 90;
    const rad = THREE.MathUtils.degToRad(yawDeg);
    const off = 0.9;
    const cx = 0.16;
    const dx = off * Math.sin(rad);
    const dz = off * Math.cos(rad);
    blocks.push(makeBlock(`bast_m_${layer}_a`, cx + dx, y, dz, 'flat', yawDeg));
    blocks.push(makeBlock(`bast_m_${layer}_b`, cx - dx, y, -dz, 'flat', yawDeg));
  }

  // 14~21층: -8° 반대 각도로 균형을 잡은 상단 망루
  for (let layer = 14; layer < 22; layer++) {
    const y = 0.1 + layer * BLOCK_THICKNESS;
    const yawDeg = -8 + (layer % 2) * 90;
    const rad = THREE.MathUtils.degToRad(yawDeg);
    const off = 0.9;
    const dx = off * Math.sin(rad);
    const dz = off * Math.cos(rad);
    blocks.push(makeBlock(`bast_t_${layer}_a`, dx, y, dz, 'flat', yawDeg));
    blocks.push(makeBlock(`bast_t_${layer}_b`, -dx, y, -dz, 'flat', yawDeg));
  }

  return blocks;
}

/** 1-C-6. 기둥 위 항아리 아치 돔 (교실 사진 5·8 기반) */
function buildPillarDomeTowerPreset(): SerializedBlock[] {
  const blocks: SerializedBlock[] = [];
  const baseOff = 1.15;

  // 하단 4층 사각 우물 기단 (y = 0.1..0.7 -> 상단 0.8)
  for (let layer = 0; layer < 4; layer++) {
    const y = 0.1 + layer * BLOCK_THICKNESS;
    if (layer % 2 === 0) {
      blocks.push(makeBlock(`pdome_b_${layer}_a`, 0, y, -baseOff, 'flat', 0));
      blocks.push(makeBlock(`pdome_b_${layer}_b`, 0, y, baseOff, 'flat', 0));
    } else {
      blocks.push(makeBlock(`pdome_b_${layer}_a`, -baseOff, y, 0, 'flat', 90));
      blocks.push(makeBlock(`pdome_b_${layer}_b`, baseOff, y, 0, 'flat', 90));
    }
  }

  // 중단 4기둥 다리 (y = 0.8 + 1.5 = 2.3 -> 상단 3.8)
  [-baseOff, baseOff].forEach((px, xi) => {
    [-baseOff, baseOff].forEach((pz, zi) => {
      blocks.push(makeBlock(`pdome_col_${xi}_${zi}`, px, 2.3, pz, 'upright', 0));
    });
  });

  // 기둥 상단 연결판 + 45°/0° 확장 턱 (y = 3.9, 4.1 -> edge 팔각 2단 y = 4.5, 4.9 -> 상단 y = 5.2)
  blocks.push(makeBlock('pdome_p0_a', 0, 3.9, -1.15, 'flat', 0));
  blocks.push(makeBlock('pdome_p0_b', 0, 3.9, 1.15, 'flat', 0));
  blocks.push(makeBlock('pdome_p1_a', -1.15, 4.1, 0, 'flat', 90));
  blocks.push(makeBlock('pdome_p1_b', 1.15, 4.1, 0, 'flat', 90));

  for (let side = 0; side < 4; side++) {
    const yaw45 = 45 + side * 90;
    const rad45 = THREE.MathUtils.degToRad(yaw45);
    blocks.push(
      makeBlock(
        `pdome_e0_${side}`,
        1.6 * Math.sin(rad45),
        4.5,
        1.6 * Math.cos(rad45),
        'edge',
        yaw45,
      ),
    );

    const yaw0 = side * 90;
    const rad0 = THREE.MathUtils.degToRad(yaw0);
    blocks.push(
      makeBlock(
        `pdome_e1_${side}`,
        1.7 * Math.sin(rad0),
        4.9,
        1.7 * Math.cos(rad0),
        'edge',
        yaw0,
      ),
    );
  }

  // 상단 팔각 항아리 아치 돔 7층 (y = 5.3..6.5 -> 상단 6.6)
  const radii = [1.82, 1.92, 2.0, 2.04, 1.98, 1.88, 1.8];
  radii.forEach((r, layer) => {
    const y = 5.3 + layer * BLOCK_THICKNESS;
    const baseYaw = layer % 2 === 0 ? 45 : 0;
    for (let side = 0; side < 4; side++) {
      const yaw = baseYaw + side * 90;
      const rad = THREE.MathUtils.degToRad(yaw);
      blocks.push(
        makeBlock(
          `pdome_d_${layer}_${side}`,
          r * Math.sin(rad),
          y,
          r * Math.cos(rad),
          'flat',
          yaw,
        ),
      );
    }
  });

  // 상단 덮개 + 꼭대기 첨탑 (y = 6.7, 6.9, 7.1 -> 7.2 + 1.5 = 8.7)
  blocks.push(makeBlock('pdome_cap_0a', 0, 6.7, -1.1, 'flat', 0));
  blocks.push(makeBlock('pdome_cap_0b', 0, 6.7, 1.1, 'flat', 0));
  blocks.push(makeBlock('pdome_cap_1a', -0.6, 6.9, 0, 'flat', 90));
  blocks.push(makeBlock('pdome_cap_1b', 0.6, 6.9, 0, 'flat', 90));
  blocks.push(makeBlock('pdome_cap_2', 0, 7.1, 0, 'flat', 0));
  blocks.push(makeBlock('pdome_spire', 0, 8.7, 0, 'upright', 0));

  return blocks;
}

/** 1-C-7. 트러스 버팀대 전망대 (교실 사진 10·14 기반) */
function buildTrussCitadelPreset(): SerializedBlock[] {
  const blocks: SerializedBlock[] = [];
  const coreOff = 0.9;

  // 중앙 1층 받침 (y = 0.1, 0.3 -> 상단 0.4)
  blocks.push(makeBlock('truss_c0_a', 0, 0.1, -coreOff, 'flat', 0));
  blocks.push(makeBlock('truss_c0_b', 0, 0.1, coreOff, 'flat', 0));
  blocks.push(makeBlock('truss_c1_a', -coreOff, 0.3, 0, 'flat', 90));
  blocks.push(makeBlock('truss_c1_b', coreOff, 0.3, 0, 'flat', 90));

  // 중앙 1층 4기둥 (y = 0.4 + 1.5 = 1.9 -> 상단 3.4)
  [-coreOff, coreOff].forEach((px, xi) => {
    [-coreOff, coreOff].forEach((pz, zi) => {
      blocks.push(makeBlock(`truss_col1_${xi}_${zi}`, px, 1.9, pz, 'upright', 0));
    });
  });

  // 좌/우 날개 받침 (x = ±2.45, y = 0.1, 0.3, 0.5 -> 상단 0.6) + 바깥 스톱퍼 (x = ±2.65, y = 0.7)
  [-1, 1].forEach((dir, si) => {
    const tag = si === 0 ? 'L' : 'R';
    blocks.push(makeBlock(`truss_wing_${tag}_0`, dir * 2.45, 0.1, 0, 'flat', 90));
    blocks.push(makeBlock(`truss_wing_${tag}_1`, dir * 2.45, 0.3, 0, 'flat', 90));
    blocks.push(makeBlock(`truss_wing_${tag}_2`, dir * 2.45, 0.5, 0, 'flat', 90));
    blocks.push(makeBlock(`truss_stop_${tag}`, dir * 2.65, 0.7, 0, 'flat', 90));
  });

  // 좌/우에서 중앙 기둥으로 기대는 대각선 트러스 버팀대 (pitch = ±60°, z = ±0.90)
  [-coreOff, coreOff].forEach((pz, zi) => {
    blocks.push(makeBlock(`truss_brace_L_${zi}`, -1.58, 1.96, pz, 'flat', 0, 'natural', 60));
    blocks.push(makeBlock(`truss_brace_R_${zi}`, 1.58, 1.96, pz, 'flat', 0, 'natural', -60));
  });

  // 중앙 2층 상판 (y = 3.5, 3.7 -> 상단 3.8)
  blocks.push(makeBlock('truss_d2_0a', 0, 3.5, -coreOff, 'flat', 0));
  blocks.push(makeBlock('truss_d2_0b', 0, 3.5, coreOff, 'flat', 0));
  blocks.push(makeBlock('truss_d2_1a', -coreOff, 3.7, 0, 'flat', 90));
  blocks.push(makeBlock('truss_d2_1b', coreOff, 3.7, 0, 'flat', 90));

  // 중앙 2층 우물 코어 6층 (y = 3.9..4.9 -> 상단 5.0)
  for (let layer = 0; layer < 6; layer++) {
    const y = 3.9 + layer * BLOCK_THICKNESS;
    if (layer % 2 === 0) {
      blocks.push(makeBlock(`truss_core_${layer}_a`, 0, y, -coreOff, 'flat', 0));
      blocks.push(makeBlock(`truss_core_${layer}_b`, 0, y, coreOff, 'flat', 0));
    } else {
      blocks.push(makeBlock(`truss_core_${layer}_a`, -coreOff, y, 0, 'flat', 90));
      blocks.push(makeBlock(`truss_core_${layer}_b`, coreOff, y, 0, 'flat', 90));
    }
  }

  // 최상단 4기둥 전망대 정자 (y = 5.0 + 1.5 = 6.5 -> 상단 8.0)
  [-coreOff, coreOff].forEach((px, xi) => {
    [-coreOff, coreOff].forEach((pz, zi) => {
      blocks.push(makeBlock(`truss_col2_${xi}_${zi}`, px, 6.5, pz, 'upright', 0));
    });
  });

  // 지붕 3층 (y = 8.1, 8.3, 8.5)
  blocks.push(makeBlock('truss_r0_a', 0, 8.1, -coreOff, 'flat', 0));
  blocks.push(makeBlock('truss_r0_b', 0, 8.1, coreOff, 'flat', 0));
  blocks.push(makeBlock('truss_r1_a', -0.65, 8.3, 0, 'flat', 90));
  blocks.push(makeBlock('truss_r1_b', 0.65, 8.3, 0, 'flat', 90));
  blocks.push(makeBlock('truss_r_top', 0, 8.5, 0, 'flat', 0));

  return blocks;
}

/** UI에서 카테고리별로 선택할 수 있는 25종 프리셋 전체 목록 */
export const KAPLA_PRESETS: PresetInfo[] = [
  // ---- 무드등 스페셜 ----
  {
    id: 'octagon_lamp',
    category: 'moodlamp',
    title: '팔각 빛틈 무드등',
    subtitle: '가로 세우기 8층 팔각 구조로 빛이 8방향으로 은은하게 퍼집니다.',
    difficulty: '입문',
    pageRef: '교재 p.13 팔각탑',
    lampCompatible: true,
    recommendedBase: 'wood80',
    tip: '오른쪽 위 "💡 무드등" 버튼을 켜고, 블록 1개를 빼도 무너지지 않는 힘의 분산을 체험해 보세요!',
    blocks: buildOctagonLampPreset(),
  },
  {
    id: 'spiral_lamp',
    category: 'moodlamp',
    title: '회오리 스파이럴 무드등',
    subtitle: '매 층 7도씩 비틀어 올린 소용돌이 틈새로 빛줄기가 뻗어나갑니다.',
    difficulty: '도전',
    pageRef: '교재 p.16 돌려 쌓기',
    lampCompatible: true,
    recommendedBase: 'tealight',
    tip: '티라이트(Ø38mm)가 안에 쏙 들어갑니다. 무드등을 켜고 "전구 높이"를 조절해 보세요.',
    blocks: buildSpiralLampPreset(),
  },
  {
    id: 'lantern_lamp',
    category: 'moodlamp',
    title: '한옥 창살 무드등',
    subtitle: '전통 등불 모양의 사각 창살과 계단식 처마 지붕이 어우러진 무드등입니다.',
    difficulty: '입문',
    pageRef: '교재 p.13 사각탑 응용',
    lampCompatible: true,
    recommendedBase: 'wood80',
    tip: '처마 지붕이 빛을 아래로 모아주어 은은한 침실 무드등 스케치에 제격입니다.',
    blocks: buildLanternLampPreset(),
  },
  {
    id: 'dome_lamp',
    category: 'moodlamp',
    title: '아치 돔 연꽃 무드등',
    subtitle: '배가 볼록하게 부풀었다가 좁아지는 우아한 항아리 갓 무드등입니다.',
    difficulty: '고급',
    pageRef: '교재 p.25 아치형 구조물',
    lampCompatible: true,
    recommendedBase: 'wood100',
    tip: 'Ø100mm 큰 우드 베이스도 여유롭게 들어갑니다. "따라 쌓기"로 한 층씩 도전해 보세요!',
    blocks: buildDomeLampPreset(),
  },
  {
    id: 'curved_tower_lamp',
    category: 'moodlamp',
    title: '기울어진 곡선 타워 무드등',
    subtitle: '1층 빛 창틀 위에 한쪽으로 휘어지며 올라가는 조형 무드등입니다.',
    difficulty: '도전',
    lampCompatible: true,
    recommendedBase: 'wood80',
    tip: '어두운 밤 모드로 불을 켜면 기울어진 틈새마다 빛줄기가 층층이 퍼집니다.',
    blocks: buildCurvedTowerLampPreset(),
  },
  {
    id: 'spiral_pavilion_lamp',
    category: 'moodlamp',
    title: '나선형 정자 LED 무드등',
    subtitle: '회전 나선 기단 위에 세로 4기둥 빛 창 정자와 지붕을 올린 무드등입니다.',
    difficulty: '도전',
    lampCompatible: true,
    recommendedBase: 'wood80',
    tip: '전구 높이를 10~14cm로 올리면 위쪽 정자 창으로 빛이 환하게 퍼져 나갑니다.',
    blocks: buildSpiralPavilionLampPreset(),
  },

  // ---- 데스크 소품 (연필꽂이 · 핸드폰 거치대) ----
  {
    id: 'multi_desk_organizer',
    category: 'desk',
    title: '3-in-1 다용도 연필꽂이 · 폰 거치대',
    subtitle: '왼쪽엔 연필꽂이, 오른쪽엔 스마트폰 거치대와 지우개 트레이를 합친 실측 책상 정리함입니다.',
    difficulty: '도전',
    recommendedDeskProp: { type: 'combo_desk', offsetXCm: 0, offsetZCm: 0, yawDeg: 0 },
    tip: '상단 "✏️ 소품 피팅"으로 폰 가로 모드 전환이나 위치 이동을 테스트해 보세요!',
    blocks: buildMultiDeskOrganizerPreset(),
  },
  {
    id: 'phone_stand',
    category: 'desk',
    title: '원목 핸드폰 거치대',
    subtitle: '앞쪽 미끄럼 방지 턱과 계단식 등받이로 스마트폰을 안정감 있게 받쳐줍니다.',
    difficulty: '입문',
    recommendedDeskProp: { type: 'phone_portrait', offsetXCm: 0, offsetZCm: 0.4, yawDeg: 0 },
    tip: '가로 영상 시청용으로 넓게 쓰려면 등받이 옆에 1칸을 더 이어 붙여 확장해 보세요.',
    blocks: buildPhoneStandPreset(),
  },
  {
    id: 'pencil_cup',
    category: 'desk',
    title: '우물형 원목 연필꽂이',
    subtitle: '바닥판과 12층 우물형 벽체로 튼튼하게 짠 실측 12×12.2cm 연필꽂이입니다.',
    difficulty: '입문',
    recommendedDeskProp: { type: 'pencils', offsetXCm: 0, offsetZCm: 0, yawDeg: 0 },
    tip: '175mm 연필 다발이 내부 7.2×7.2cm 공간에 넉넉히 들어가는지 바로 확인해 보세요.',
    blocks: buildPencilCupPreset(),
  },
  {
    id: 'slatted_pencil_cup',
    category: 'desk',
    title: '창살 원목 연필꽂이',
    subtitle: '가로 세우기 5층만으로 빠르게 높이(12.8cm)를 올리는 초등학생 추천 연필꽂이입니다.',
    difficulty: '입문',
    recommendedDeskProp: { type: 'pencils', offsetXCm: 0, offsetZCm: 0, yawDeg: 0 },
    tip: '단 15개의 카프라로 튼튼하고 통풍이 잘되는 연필꽂이를 완성할 수 있습니다.',
    blocks: buildSlattedPencilCupPreset(),
  },
  {
    id: 'tiered_desk_caddy',
    category: 'desk',
    title: '2단 계단식 학용품 정리함',
    subtitle: '뒤쪽 깊은 연필칸(12cm)과 앞쪽 낮은 소품칸(6.4cm)으로 나눈 다용도 정리함입니다.',
    difficulty: '도전',
    recommendedDeskProp: { type: 'pencils', offsetXCm: 0, offsetZCm: -6.4, yawDeg: 0 },
    tip: '앞칸에는 지우개·클립·메모지를, 뒤칸에는 연필·자·가위를 꽂는 구상도입니다.',
    blocks: buildTieredDeskCaddyPreset(),
  },

  // ---- 자유 건축물 (교실 학생 우수작) ----
  {
    id: 'zigzag_observatory',
    category: 'freebuild',
    title: 'S자 지그재그 전망대',
    subtitle: '좌우 S자 곡선으로 꺾어 올라가 꼭대기에 4기둥 전망대와 첨탑을 올린 초고층 타워입니다.',
    difficulty: '고급',
    tip: '무게중심 보기를 켜면 S자로 휘어져도 전체 중심축이 바닥 기단 안에 머무는 걸 볼 수 있습니다.',
    blocks: buildZigzagObservatoryPreset(),
  },
  {
    id: 'wave_sculpture',
    category: 'freebuild',
    title: '파도 곡선 조형물',
    subtitle: '넓은 계단식 기단에서 시작해 한 층씩 미세 회전하며 파도처럼 솟아오르는 조형물입니다.',
    difficulty: '도전',
    tip: '하단 툴바의 "자동회전" 기능을 켜면 이와 같은 곡선 조형물을 직접 쉽게 쌓을 수 있습니다!',
    blocks: buildWaveSculpturePreset(),
  },
  {
    id: 'leaning_bastion',
    category: 'freebuild',
    title: '기울어진 소용돌이 망루',
    subtitle: '불규칙 회전 기단 위에 각도가 다른 두 사각 탑을 겹쳐 쌓은 역동적인 망루입니다.',
    difficulty: '도전',
    tip: '층마다 다른 각도로 비틀어 올려도 바닥 지지면이 넓어 안정적으로 버팁니다.',
    blocks: buildLeaningBastionPreset(),
  },
  {
    id: 'pillar_dome_tower',
    category: 'freebuild',
    title: '기둥 위 항아리 아치 돔',
    subtitle: '4개의 세로 기둥 다리 위에 둥근 팔각 항아리 돔과 첨탑을 올린 건축물입니다.',
    difficulty: '고급',
    tip: '기둥 위에서 바깥으로 넓혀주는 4층 확장 받침 덕분에 둥근 돔이 공중에서 안정됩니다.',
    blocks: buildPillarDomeTowerPreset(),
  },
  {
    id: 'truss_citadel',
    category: 'freebuild',
    title: '트러스 버팀대 전망대',
    subtitle: '좌우 날개에서 대각선 경사 버팀대로 중앙 타워를 받친 웅장한 전망대입니다.',
    difficulty: '고급',
    tip: '양옆 경사 버팀대와 바깥쪽 스톱퍼가 구조물을 단단하게 지지하는 트러스 원리를 확인해 보세요.',
    blocks: buildTrussCitadelPreset(),
  },

  // ---- 초급편 ----
  {
    id: 'tower',
    category: 'beginner',
    title: '우물 정자 탑',
    subtitle: '가장 기본이 되는 10층 교차 적층 탑입니다.',
    difficulty: '입문',
    pageRef: '교재 p.13',
    tip: '기초 위쪽으로 직접 블록을 더 높이 쌓아 최고 높이에 도전해 보세요.',
    blocks: buildWellTowerPreset(),
  },
  {
    id: 'tree',
    category: 'beginner',
    title: '무게중심 원목 나무',
    subtitle: '별 모양으로 뻗은 12개의 나뭇가지 위에 줄기를 세운 균형 나무입니다.',
    difficulty: '입문',
    pageRef: '교재 p.14',
    tip: '"무게중심" 보기를 켜고, 중심축에서 무게가 어떻게 일치하는지 관찰해 보세요.',
    blocks: buildCenterTreePreset(),
  },
  {
    id: 'zigzag',
    category: 'beginner',
    title: '비스듬히 꺾어쌓기',
    subtitle: '한쪽으로 기울어지다 반대쪽으로 방향을 틀어 균형을 잡는 탑입니다.',
    difficulty: '도전',
    pageRef: '교재 p.15',
    tip: '무게중심이 바닥 받침 범위를 벗어나기 직전에 방향을 전환하는 원리를 보여줍니다.',
    blocks: buildZigzagTowerPreset(),
  },
  {
    id: 'inverted_triangle',
    category: 'beginner',
    title: 'X형 균형 구조물',
    subtitle: '넓은 바닥에서 좁아졌다가 다시 넓어지며 대칭을 이루는 구조물입니다.',
    difficulty: '도전',
    pageRef: '교재 p.17',
    tip: '대칭 구조 덕분에 양쪽 날개가 바깥으로 뻗어도 무너지지 않습니다.',
    blocks: buildXShapePreset(),
  },

  // ---- 중급편 ----
  {
    id: 'pitched_roof',
    category: 'intermediate',
    title: '가파른 지붕 집',
    subtitle: '경사각 58° 지붕판과 처마 스톱퍼를 결합한 원목 오두막입니다.',
    difficulty: '도전',
    pageRef: '교재 p.18~19',
    tip: '지붕 양끝의 "가로 세우기" 스톱퍼가 경사 판자가 미끄러지지 않도록 잡아줍니다.',
    blocks: buildPitchedRoofPreset(),
  },
  {
    id: 'pyramid',
    category: 'intermediate',
    title: '카프라 피라미드',
    subtitle: '가로 세우기와 눕히기를 번갈아 쌓아 올린 6단 계단식 피라미드입니다.',
    difficulty: '도전',
    pageRef: '교재 p.24',
    tip: '"층별 보기" 슬라이더를 켜서 1층부터 꼭대기까지 어떻게 맞물리는지 확인해 보세요.',
    blocks: buildPyramidPreset(),
  },

  // ---- 고급편 ----
  {
    id: 'arch',
    category: 'advanced',
    title: '외팔보 균형 아치 다리',
    subtitle: '양끝의 무게추로 허공 다리의 균형을 맞춘 코벨 아치입니다.',
    difficulty: '고급',
    pageRef: '교재 p.28 응용',
    tip: '양옆 꼭대기의 무게추 블록을 "빼기" 도구로 제거하면 균형이 어떻게 변할까요?',
    blocks: buildCantileverArchPreset(),
  },
  {
    id: 'temple',
    category: 'advanced',
    title: '교재 표지 대칭 사원',
    subtitle: '교재 표지를 장식한 좌우 대칭 2층 회랑과 계단식 지붕의 대작입니다.',
    difficulty: '고급',
    pageRef: '교재 p.1 · p.42',
    lampCompatible: true,
    recommendedBase: 'tealight',
    tip: '1층 문 안쪽에 LED가 들어갑니다! "💡 무드등" 불을 켜고, "따라 쌓기"로도 도전해 보세요.',
    blocks: buildTemplePreset(),
  },
  {
    id: 'domino',
    category: 'advanced',
    title: 'S자 도미노 웨이브',
    subtitle: '세로 세우기 18개로 만든 연쇄 도미노 물리 실험 코스입니다.',
    difficulty: '입문',
    tip: '"톡 밀기" 도구로 맨 앞 주황색 블록을 살짝 눌러 연쇄 반응을 일으켜 보세요!',
    blocks: buildDominoWavePreset(),
  },
];
