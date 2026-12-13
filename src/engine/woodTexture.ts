import * as THREE from 'three';
import { KAPLA_COLORS } from './constants';

/**
 * 절차적 소나무 나뭇결 텍스처 및 100cm × 100cm 실측 커팅매트 생성기
 * 판자 외곽에 미세한 테두리 음영을 넣어 여러 장이 겹쳐도 각 블록의 경계가 선명히 보입니다.
 */

interface MaterialBundle {
  colorMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  materials: Map<string, THREE.MeshStandardMaterial>;
}

let cachedBundle: MaterialBundle | null = null;

function seededRandom(seed: number): () => number {
  let state = seed % 2147483647;
  if (state <= 0) state += 2147483646;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

/**
 * 블록의 긴 축(가로 X축)을 따라 흐르는 소나무 나뭇결 텍스처와 모서리 음영을 생성합니다.
 */
function createWoodTextureMaps(): {
  colorMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const width = 512;
  const height = 128;
  const rand = seededRandom(20261213);

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = width;
  colorCanvas.height = height;
  const ctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = width;
  bumpCanvas.height = height;
  const bCtx = bumpCanvas.getContext('2d')!;

  ctx.fillStyle = '#f6f3ec';
  ctx.fillRect(0, 0, width, height);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, width, height);

  // 가로 방향 나뭇결 선 그리기
  for (let i = 0; i < 65; i++) {
    const baseY = rand() * height;
    const thickness = 0.8 + rand() * 2.2;
    const waveAmp = 1.5 + rand() * 4.0;
    const waveFreq = 0.008 + rand() * 0.016;
    const phase = rand() * Math.PI * 2;
    const darkness = 0.04 + rand() * 0.08;

    ctx.beginPath();
    bCtx.beginPath();
    for (let x = 0; x <= width; x += 8) {
      const y = baseY + Math.sin(x * waveFreq + phase) * waveAmp;
      if (x === 0) {
        ctx.moveTo(x, y);
        bCtx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
        bCtx.lineTo(x, y);
      }
    }
    ctx.strokeStyle = `rgba(110, 75, 40, ${darkness.toFixed(3)})`;
    ctx.lineWidth = thickness;
    ctx.stroke();

    const bumpShade = Math.floor(110 - darkness * 250);
    bCtx.strokeStyle = `rgb(${bumpShade}, ${bumpShade}, ${bumpShade})`;
    bCtx.lineWidth = thickness;
    bCtx.stroke();
  }

  // 미세한 목재 섬유 점질(Pore) 추가
  for (let i = 0; i < 400; i++) {
    const x = rand() * width;
    const y = rand() * height;
    const len = 6 + rand() * 24;
    ctx.fillStyle = `rgba(95, 65, 35, ${(0.03 + rand() * 0.05).toFixed(3)})`;
    ctx.fillRect(x, y, len, 1);
  }

  // 판자 경계를 또렷하게 살리는 외곽 베벨(모서리) 음영
  ctx.strokeStyle = 'rgba(72, 46, 20, 0.20)';
  ctx.lineWidth = 4;
  ctx.strokeRect(1, 1, width - 2, height - 2);

  bCtx.strokeStyle = 'rgb(65, 65, 65)';
  bCtx.lineWidth = 3;
  bCtx.strokeRect(1, 1, width - 2, height - 2);

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.wrapS = THREE.ClampToEdgeWrapping;
  colorMap.wrapT = THREE.ClampToEdgeWrapping;
  colorMap.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.ClampToEdgeWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  bumpMap.anisotropy = 4;

  return { colorMap, bumpMap };
}

function ensureBundle(): MaterialBundle {
  if (cachedBundle) return cachedBundle;

  const { colorMap, bumpMap } = createWoodTextureMaps();
  const materials = new Map<string, THREE.MeshStandardMaterial>();

  for (const option of KAPLA_COLORS) {
    if (option.variants && option.variants.length > 0) {
      option.variants.forEach((hex, idx) => {
        const key = `${option.id}_${idx}`;
        materials.set(
          key,
          new THREE.MeshStandardMaterial({
            color: new THREE.Color(hex),
            map: colorMap,
            bumpMap,
            bumpScale: 0.013,
            roughness: 0.72,
            metalness: 0.02,
          }),
        );
      });
    } else {
      materials.set(
        option.id,
        new THREE.MeshStandardMaterial({
          color: new THREE.Color(option.hex),
          map: colorMap,
          bumpMap,
          bumpScale: 0.015,
          roughness: 0.64,
          metalness: 0.03,
        }),
      );
    }
  }

  cachedBundle = { colorMap, bumpMap, materials };
  return cachedBundle;
}

export function getBlockMaterial(
  colorId: string,
  variationSeed = 0,
): THREE.MeshStandardMaterial {
  const bundle = ensureBundle();

  if (colorId === 'natural') {
    const idx = Math.abs(variationSeed) % 3;
    return (
      bundle.materials.get(`natural_${idx}`) ??
      bundle.materials.get('natural_0')!
    );
  }

  return bundle.materials.get(colorId) ?? bundle.materials.get('natural_0')!;
}

/**
 * 100cm × 100cm 실측 커팅매트 작업대 텍스처를 생성합니다.
 * - 1cm / 5cm / 10cm 실제 눈금 및 숫자 라벨 표기
 * - 카프라 1개 실측(120mm × 24mm × 8mm) 기준자 표시
 * - 무드등이 켜졌을 때는 빛과 그림자가 선명하게 비치는 어두운 테이블 톤으로 전환
 */
export function createWorkbenchTexture(
  theme: 'light' | 'dark',
  moodLampOn = false,
): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // 100cm 기준 1cm 당 픽셀
  const pxPerCm = size / 100;
  const center = size / 2;

  // 배경 색상
  if (moodLampOn) {
    ctx.fillStyle = '#1b1815';
  } else if (theme === 'dark') {
    ctx.fillStyle = '#23262e';
  } else {
    ctx.fillStyle = '#f2e8d7';
  }
  ctx.fillRect(0, 0, size, size);

  // 1cm 미세 눈금
  ctx.strokeStyle = moodLampOn
    ? 'rgba(255, 220, 175, 0.04)'
    : theme === 'dark'
      ? 'rgba(220, 195, 160, 0.05)'
      : 'rgba(130, 96, 56, 0.07)';
  ctx.lineWidth = 1;
  for (let cm = 0; cm <= 100; cm += 1) {
    if (cm % 5 === 0) continue;
    const p = cm * pxPerCm;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  // 5cm 중간 눈금
  ctx.strokeStyle = moodLampOn
    ? 'rgba(255, 220, 175, 0.08)'
    : theme === 'dark'
      ? 'rgba(220, 195, 160, 0.10)'
      : 'rgba(130, 96, 56, 0.14)';
  ctx.lineWidth = 1;
  for (let cm = 0; cm <= 100; cm += 5) {
    if (cm % 10 === 0) continue;
    const p = cm * pxPerCm;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  // 10cm 굵은 눈금
  ctx.strokeStyle = moodLampOn
    ? 'rgba(255, 210, 150, 0.14)'
    : theme === 'dark'
      ? 'rgba(220, 195, 160, 0.19)'
      : 'rgba(120, 82, 42, 0.24)';
  ctx.lineWidth = 1.6;
  for (let cm = 0; cm <= 100; cm += 10) {
    const p = cm * pxPerCm;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  // 중심 0cm 십자선
  ctx.strokeStyle = moodLampOn
    ? 'rgba(245, 158, 11, 0.25)'
    : 'rgba(194, 108, 32, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(center, 0);
  ctx.lineTo(center, size);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, center);
  ctx.lineTo(size, center);
  ctx.stroke();

  // 중심으로부터 실측 cm 라벨 (+10cm ~ +40cm)
  ctx.fillStyle = moodLampOn
    ? 'rgba(255, 224, 180, 0.32)'
    : theme === 'dark'
      ? 'rgba(225, 205, 175, 0.42)'
      : 'rgba(105, 70, 35, 0.55)';
  ctx.font = '600 13px "Noto Sans KR", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (const offsetCm of [-40, -30, -20, -10, 10, 20, 30, 40]) {
    const label = `${Math.abs(offsetCm)}cm`;
    ctx.fillText(label, center + offsetCm * pxPerCm, center + 12);
    ctx.fillText(label, center + 22, center + offsetCm * pxPerCm);
  }

  // 앞쪽(Z+) 가장자리에 실측 120mm 카프라 기준자 그리기
  const barWidth = 12 * pxPerCm; // 12cm = 120mm
  const barHeight = 2.4 * pxPerCm; // 2.4cm = 24mm
  const barX = center - barWidth / 2;
  const barY = size - 56;

  ctx.fillStyle = moodLampOn
    ? 'rgba(227, 195, 150, 0.12)'
    : 'rgba(180, 128, 70, 0.16)';
  ctx.fillRect(barX, barY, barWidth, barHeight);
  ctx.strokeStyle = moodLampOn
    ? 'rgba(245, 185, 100, 0.35)'
    : 'rgba(140, 92, 42, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(barX, barY, barWidth, barHeight);

  ctx.font = '700 12px "Noto Sans KR", sans-serif';
  ctx.fillStyle = moodLampOn
    ? 'rgba(255, 225, 175, 0.55)'
    : theme === 'dark'
      ? 'rgba(235, 215, 185, 0.7)'
      : 'rgba(95, 60, 25, 0.8)';
  ctx.fillText('실측 기준: 카프라 1개 (120mm × 24mm × 8mm)', center, barY - 12);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.anisotropy = 8;
  return texture;
}
