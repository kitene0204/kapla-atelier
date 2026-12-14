// 자석 정렬 순수 함수 숫자 검증 스크립트 (Vite ssrLoadModule로 TS 직접 실행)
import { createServer } from 'vite';

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
try {
  const THREE = await server.ssrLoadModule('three');
  const { computeMagnetSnap } = await server.ssrLoadModule('/src/engine/magnetSnap.ts');
  const { getBlockQuaternion } = await server.ssrLoadModule('/src/engine/presets.ts');

  const results = [];
  const check = (name, cond, info) => { results.push({ name, ok: !!cond, info }); };
  const angleDeg = (q) => { const v = new THREE.Vector3(1, 0, 0).applyQuaternion(q); return THREE.MathUtils.radToDeg(Math.atan2(v.z, v.x)); };

  // 1) 아래 블록 17° 회전 → 내 블록 20° 로 근처 → 17°, 중앙에 붙어야 함
  const bq = getBlockQuaternion('flat', 17, 0);
  const bp = new THREE.Vector3(1.234, 0.1, -0.567);
  const hit = bp.clone().add(new THREE.Vector3(0.15, 0.1, 0.1));
  const r1 = computeMagnetSnap({ belowPos: bp, belowQuat: bq, ghostQuat: getBlockQuaternion('flat', 20, 0), hitPoint: hit });
  check('17° 블록 위 중앙 정렬', r1 && Math.abs(r1.position.x - bp.x) < 1e-6 && Math.abs(r1.position.z - bp.z) < 1e-6, r1 && { x: r1.position.x, z: r1.position.z, labels: r1.labels });
  check('17° 방향 맞춤', r1 && Math.abs(angleDeg(r1.quaternion) - angleDeg(bq)) < 1e-4, r1 && { ghost: angleDeg(r1.quaternion), base: angleDeg(bq) });
  check('높이 = 0.2(아래 윗면) + 0.1 + 0.001', r1 && Math.abs(r1.position.y - 0.301) < 1e-6, r1 && r1.position.y);
  check('안내선 6개(테두리4+기준선2)', r1 && r1.guideSegments.length === 6, r1 && r1.guideSegments.length);

  // 2) 직각(90°)으로 교차: 아래 0°, 내 블록 85° → 95°? 아래 a1 기준 90° 맞춤, 끝 근처 → 끝 맞춤
  const bq2 = getBlockQuaternion('flat', 0, 0);
  const bp2 = new THREE.Vector3(0, 0.1, 0);
  const r2 = computeMagnetSnap({ belowPos: bp2, belowQuat: bq2, ghostQuat: getBlockQuaternion('flat', 85, 0), hitPoint: new THREE.Vector3(1.15, 0.2, 0.05) });
  // 내 블록 너비 0.6 → 끝 맞춤 중심 = 1.5 - 0.3 = 1.2
  check('직각 교차 끝 맞춤 x=1.2', r2 && Math.abs(r2.position.x - 1.2) < 1e-6, r2 && { x: r2.position.x, z: r2.position.z, labels: r2.labels });
  check('직각 방향 정확히 90°', r2 && Math.abs(Math.abs(angleDeg(r2.quaternion)) - 90) < 1e-4, r2 && angleDeg(r2.quaternion));

  // 3) 1/3 지점: 아래 0°, 내 블록 90°, x=0.45 근처 → 0.5
  const r3 = computeMagnetSnap({ belowPos: bp2, belowQuat: bq2, ghostQuat: getBlockQuaternion('flat', 90, 0), hitPoint: new THREE.Vector3(0.45, 0.2, 0) });
  check('1/3 지점 x=0.5', r3 && Math.abs(r3.position.x - 0.5) < 1e-6, r3 && { x: r3.position.x, labels: r3.labels });

  // 4) 방향 차이가 크면(40°) 자석 안 붙음
  const r4 = computeMagnetSnap({ belowPos: bp2, belowQuat: bq2, ghostQuat: getBlockQuaternion('flat', 40, 0), hitPoint: new THREE.Vector3(0.05, 0.2, 0) });
  check('40° 차이는 자석 해제', r4 === null, r4 && r4.labels);

  // 5) 기울인 블록(경사 20°)은 자석 해제
  const r5 = computeMagnetSnap({ belowPos: bp2, belowQuat: bq2, ghostQuat: getBlockQuaternion('flat', 0, 20), hitPoint: new THREE.Vector3(0.05, 0.2, 0) });
  check('경사 블록은 자석 해제', r5 === null);

  // 6) 세워진(edge) 블록 위에 같은 edge 블록 → 중앙 정렬, 높이 0.6 + 0.3
  const bq6 = getBlockQuaternion('edge', 0, 0);
  const bp6 = new THREE.Vector3(0, 0.3, 0);
  const r6 = computeMagnetSnap({ belowPos: bp6, belowQuat: bq6, ghostQuat: getBlockQuaternion('edge', 3, 0), hitPoint: new THREE.Vector3(0.1, 0.6, 0.03) });
  check('세운 블록 위 중앙 + 높이 0.901', r6 && Math.abs(r6.position.x) < 1e-6 && Math.abs(r6.position.z) < 1e-6 && Math.abs(r6.position.y - 0.901) < 1e-6, r6 && r6.position);

  // 7) 멀리(자석 범위 밖) → null
  const r7 = computeMagnetSnap({ belowPos: bp2, belowQuat: bq2, ghostQuat: getBlockQuaternion('flat', 0, 0), hitPoint: new THREE.Vector3(0.85, 0.2, 0.25) });
  check('범위 밖 x는 자유, z만 중앙', r7 && Math.abs(r7.position.x - 0.85) < 1e-6 && Math.abs(r7.position.z) < 1e-6, r7 && { x: r7.position.x, z: r7.position.z, labels: r7.labels });

  for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}  ${r.info !== undefined ? JSON.stringify(r.info) : ''}`);
  console.log(`결과: ${results.filter((r) => r.ok).length}/${results.length} 통과`);
} finally {
  await server.close();
}
