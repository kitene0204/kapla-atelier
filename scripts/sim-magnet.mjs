// 자석 정렬로 쌓은 탑이 실제 물리(중력)에서 안정적인지 확인하는 스크립트
// 마우스 대신 "위에서 아래로 쏜 광선"으로 대충 가리킨 지점을 흉내 냅니다.
import { createServer } from 'vite';

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
try {
  const THREE = await server.ssrLoadModule('three');
  const RAPIER = (await server.ssrLoadModule('@dimforge/rapier3d-compat')).default;
  const { computeMagnetSnap, findMagnetBase } = await server.ssrLoadModule('/src/engine/magnetSnap.ts');
  const { getBlockQuaternion, getRotatedHalfHeight } = await server.ssrLoadModule('/src/engine/presets.ts');
  const C = await server.ssrLoadModule('/src/engine/constants.ts');
  await RAPIER.init();

  // 각 층마다 [대충 가리킨 x, z] 목록과 비뚤어진 회전각
  const scenarios = [
    {
      name: '井자 교차 탑 12층 (받침 사이 빈 곳을 가리킴)',
      first: [[0, -1.2], [0, 1.2]],
      layers: 11,
      plan: (i) => (i % 2 === 1
        ? { yaw: 87, targets: [[1.13, 0.08], [-1.16, -0.06]] }
        : { yaw: 4, targets: [[0.07, 1.14], [-0.05, -1.17]] }),
      expect: (i) => (i % 2 === 1 ? [[1.2, 0], [-1.2, 0]] : [[0, 1.2], [0, -1.2]]),
    },
    {
      name: '같은 위치 위로 쌓기 15층 (17° 돌린 블록, 대충 가리킴)',
      firstYaw: 17,
      first: [[0.3, 0.2]],
      layers: 14,
      plan: () => ({ yaw: 22, targets: [[0.42, 0.31]] }),
      expect: () => [[0.3, 0.2]],
    },
  ];

  for (const sc of scenarios) {
    const world = new RAPIER.World({ x: 0, y: C.GRAVITY_Y, z: 0 });
    world.timestep = C.FIXED_TIMESTEP;
    const floor = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    world.createCollider(RAPIER.ColliderDesc.cuboid(50, 0.5, 50).setTranslation(0, -0.5, 0).setFriction(0.6), floor);

    const placed = []; // { position, quaternion, body }
    const add = (pos, quat) => {
      const b = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(pos.x, pos.y, pos.z).setRotation({ x: quat.x, y: quat.y, z: quat.z, w: quat.w }));
      world.createCollider(RAPIER.ColliderDesc.cuboid(C.BLOCK_LENGTH / 2, C.BLOCK_THICKNESS / 2, C.BLOCK_WIDTH / 2).setFriction(0.6).setDensity(0.5), b);
      placed.push({ position: pos.clone(), quaternion: quat.clone(), body: b });
    };

    const q0 = getBlockQuaternion('flat', sc.firstYaw ?? 0, 0);
    const h0 = getRotatedHalfHeight(q0);
    sc.first.forEach(([x, z]) => add(new THREE.Vector3(x, h0, z), q0));

    let snapFails = 0;
    let posErr = 0;
    for (let i = 1; i <= sc.layers; i++) {
      const { yaw, targets } = sc.plan(i);
      const ghostQ = getBlockQuaternion('flat', yaw, 0);
      const exp = sc.expect(i);
      const newOnes = [];
      targets.forEach(([x, z], k) => {
        const origin = new THREE.Vector3(x, 50, z);
        const dir = new THREE.Vector3(0, -1, 0);
        const base = findMagnetBase(origin, dir, placed, ghostQ);
        if (!base) { snapFails++; return; }
        const b = placed[base.index];
        const r = computeMagnetSnap({ belowPos: b.position, belowQuat: b.quaternion, ghostQuat: ghostQ, hitPoint: base.hitPoint });
        if (!r) { snapFails++; return; }
        posErr = Math.max(posErr, Math.hypot(r.position.x - exp[k][0], r.position.z - exp[k][1]));
        newOnes.push(r);
      });
      // 같은 층은 한꺼번에 추가 (같은 층 블록끼리 서로를 받침으로 고르지 않도록)
      newOnes.forEach((r) => add(r.position, r.quaternion));
    }

    const starts = placed.map((p) => p.position.clone());
    for (let s = 0; s < 420; s++) world.step();
    let maxMove = 0;
    placed.forEach((p, i) => {
      const t = p.body.translation();
      maxMove = Math.max(maxMove, Math.hypot(t.x - starts[i].x, t.y - starts[i].y, t.z - starts[i].z));
    });
    const cm = maxMove * C.UNIT_TO_CM;
    console.log(`${sc.name}\n  블록 ${placed.length}개 | 자석 실패 ${snapFails} | 목표 위치 최대 오차 ${(posErr * C.UNIT_TO_CM).toFixed(3)}cm | 3.5초 후 최대 이동 ${cm.toFixed(2)}cm → ${cm < 1 ? 'STABLE' : 'UNSTABLE'}`);
  }
} finally {
  await server.close();
}
