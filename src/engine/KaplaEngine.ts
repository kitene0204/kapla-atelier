import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import RAPIER from '@dimforge/rapier3d-compat';
import type {
  BlockPose,
  BlueprintProgress,
  CameraView,
  DeskPropConfig,
  EngineStats,
  MoodLampConfig,
  PresetInfo,
  SelectionInfo,
  SerializedBlock,
  StabilityStatus,
  ThemeMode,
  ToolMode,
  UnitMode,
} from '../types/kapla';
import {
  ANGULAR_DAMPING,
  BLOCK_DENSITY,
  BLOCK_FRICTION,
  BLOCK_LENGTH,
  BLOCK_RESTITUTION,
  BLOCK_THICKNESS,
  BLOCK_WIDTH,
  FIXED_TIMESTEP,
  FLOOR_FRICTION,
  FLOOR_HALF_SIZE,
  FLOOR_HALF_THICKNESS,
  GRAVITY_Y,
  LAMP_BASE_SPECS,
  LAMP_COLOR_PRESETS,
  LINEAR_DAMPING,
  MARBLE_DENSITY,
  MARBLE_RADIUS,
  MAX_MARBLES,
  MAX_SUBSTEPS,
  MAX_UNDO_HISTORY,
  SNAP_GRID_STEP,
  SOLVER_ITERATIONS,
  UNIT_TO_CM,
} from './constants';
import { createWorkbenchTexture, getBlockMaterial } from './woodTexture';
import { getBlockQuaternion, getRotatedHalfHeight } from './presets';
import { woodSound } from './sound';
import { computeMagnetSnap, findMagnetBase } from './magnetSnap';
import { EditController } from './editController';

/** 🧲 자석 안내선에 쓰는 선분 최대 개수 (윗면 테두리 4개 + 기준선 2개) */
const MAGNET_GUIDE_MAX_SEGMENTS = 6;

/**
 * Rapier WASM 모듈을 단 한 번만 초기화하기 위한 싱글톤 Promise입니다.
 * React StrictMode 등에서 init()이 동시에 두 번 호출되어 WASM 메모리가 덮어써지는 문제를 방지합니다.
 */
let rapierInitPromise: Promise<void> | null = null;
function ensureRapierInitialized(): Promise<void> {
  if (!rapierInitPromise) {
    rapierInitPromise = RAPIER.init();
  }
  return rapierInitPromise;
}

interface KaplaBlockEntity {
  id: string;
  colorId: string;
  variationSeed: number;
  groupId?: string;
  mesh: THREE.Mesh;
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
}

interface MarbleEntity {
  mesh: THREE.Mesh;
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
}

interface GhostPlacement {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  valid: boolean;
  /** 청사진 가이드 슬롯에 자석 스냅된 경우 해당 인덱스 */
  blueprintSlotIndex?: number;
}

interface BlueprintSlot {
  data: SerializedBlock;
  placed: boolean;
  guideMesh?: THREE.Mesh;
}

interface BlueprintSession {
  title: string;
  layers: BlueprintSlot[][];
  currentLayerIdx: number;
  completed: boolean;
}

/**
 * Three.js(3D 그래픽 + 무드등 광원)와 Rapier3D(현실 강체 물리)를 통합 관리하는 엔진 클래스입니다.
 */
export class KaplaEngine {
  private container: HTMLElement;
  private onStatsChange: (stats: EngineStats) => void;

  // Three.js 핵심 객체
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private renderer!: THREE.WebGLRenderer;
  private controls!: OrbitControls;
  private floorMesh!: THREE.Mesh;
  private floorMaterial!: THREE.MeshStandardMaterial;
  private hemiLight!: THREE.HemisphereLight;
  private dirLight!: THREE.DirectionalLight;
  private fillLight!: THREE.DirectionalLight;

  // 무드등(LED) 시뮬레이션 오브젝트
  private lampGroup!: THREE.Group;
  private lampBaseMesh!: THREE.Mesh;
  private lampLedDiscMesh!: THREE.Mesh;
  private lampLedDiscMat!: THREE.MeshStandardMaterial;
  private lampRingMesh!: THREE.Mesh;
  private lampBulbMesh!: THREE.Mesh;
  private lampBulbMat!: THREE.MeshStandardMaterial;
  private lampPointLight!: THREE.PointLight;
  private onBlockPlaced: (() => void) | null = null;
  private moodLampConfig: MoodLampConfig = {
    enabled: false,
    baseType: 'wood80',
    colorPreset: 'warm',
    intensity: 1.35,
    bulbHeightCm: 7,
  };
  private themeMode: ThemeMode = 'light';

  // 책상 소품 실측 피팅 가이드 (연필 다발, 스마트폰 등 - 물리 충돌 없음)
  private deskPropGroup!: THREE.Group;
  private deskPropConfig: DeskPropConfig = {
    type: 'none',
    offsetXCm: 0,
    offsetZCm: 0,
    yawDeg: 0,
  };

  // 공유 지오메트리
  private blockGeometry!: THREE.BoxGeometry;
  private blockEdgesGeometry!: THREE.EdgesGeometry;
  private marbleGeometry!: THREE.SphereGeometry;
  private marbleMaterial!: THREE.MeshStandardMaterial;

  // 고스트 / 호버 / 청사진 재질
  private ghostMesh!: THREE.Mesh;
  private ghostValidMat!: THREE.MeshStandardMaterial;
  private ghostInvalidMat!: THREE.MeshStandardMaterial;
  private hoverOutline!: THREE.LineSegments;
  private hoverOutlineMat!: THREE.LineBasicMaterial;

  private blueprintGroup!: THREE.Group;
  private blueprintMat!: THREE.MeshStandardMaterial;
  private blueprintEdgeMat!: THREE.LineBasicMaterial;
  private blueprintSession: BlueprintSession | null = null;

  // 무게중심(Center of Mass) 시각화 그룹
  private comGroup!: THREE.Group;
  private comSphere!: THREE.Mesh;
  private comLine!: THREE.Line;
  private comTargetRing!: THREE.Mesh;

  // Rapier3D 물리 월드
  private world!: RAPIER.World;
  private eventQueue!: RAPIER.EventQueue;
  private floorBody!: RAPIER.RigidBody;
  private overlapShape!: RAPIER.Cuboid;

  // 엔티티 저장소
  private blocks: KaplaBlockEntity[] = [];
  private meshToBlock = new Map<THREE.Object3D, KaplaBlockEntity>();
  private colliderHandleToBlock = new Map<number, KaplaBlockEntity>();
  private marbles: MarbleEntity[] = [];
  private nextIdCounter = 1;

  // 실행 취소(Undo) 스냅샷 스택
  private undoStack: SerializedBlock[][] = [];
  private redoStack: SerializedBlock[][] = [];
  private revision = 0;

  // 팅커캐드식 편집 조작
  private editor!: EditController;
  private onSelectionChange: ((info: SelectionInfo) => void) | null = null;
  private onNotice: ((message: string) => void) | null = null;

  // 사용자 인터랙션 상태
  private toolMode: ToolMode = 'build';
  private pose: BlockPose = 'flat';
  private yawDeg = 0;
  private pitchDeg = 0;
  private colorId = 'natural';
  private snapEnabled = true;
  private physicsEnabled = true;
  private showCenterOfMass = false;
  private shiftPressed = false;
  private layerInspectMax: number | null = null;

  // 포인터 / 레이캐스트 상태
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private pointerInside = false;
  private pointerDownPos = { x: 0, y: 0 };
  private currentGhost: GhostPlacement | null = null;
  // 🧲 자석 정렬: 붙었을 때 미리보기 색 · 하늘색 점선 안내선 · 효과음 중복 방지 키
  private ghostMagnetMat!: THREE.MeshStandardMaterial;
  private magnetGuide!: THREE.LineSegments;
  private lastMagnetKey: string | null = null;
  private hoveredBlock: KaplaBlockEntity | null = null;

  // 카메라 부드러운 전환 목표
  private cameraLerpTarget: { pos: THREE.Vector3; look: THREE.Vector3 } | null = null;

  // 지진(Earthquake) 애니메이션 상태
  private quakeRemainingSec = 0;
  private quakeDurationSec = 3.2;
  private quakeAmplitude = 0.25;

  // 루프 및 라이프사이클
  private disposed = false;
  private initialized = false;
  private rafId: number | null = null;
  private lastFrameTime = 0;
  private accumulator = 0;
  private lastStatsEmitTime = 0;
  private pendingInitialBlocks: SerializedBlock[] | null = null;

  constructor(
    container: HTMLElement,
    onStatsChange: (stats: EngineStats) => void,
    initialBlocks?: SerializedBlock[],
  ) {
    this.container = container;
    this.onStatsChange = onStatsChange;
    this.pendingInitialBlocks = initialBlocks ?? null;
  }

  public async init(): Promise<void> {
    await ensureRapierInitialized();
    if (this.disposed) return;

    this.initThreeScene();
    this.initPhysicsWorld();
    this.initEditor();
    this.bindEvents();

    this.initialized = true;
    this.applyLightingAndLamp();

    if (this.pendingInitialBlocks && this.pendingInitialBlocks.length > 0) {
      this.loadBlocksInternal(this.pendingInitialBlocks, false);
      this.pendingInitialBlocks = null;
    }

    this.emitStats(true);
    this.lastFrameTime = performance.now();
    this.animate(this.lastFrameTime);
  }

  private initThreeScene(): void {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#f7f1e5');
    this.scene.fog = new THREE.Fog('#f7f1e5', 26, 60);

    this.camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 150);
    this.camera.position.set(10.5, 8.8, 12.2);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.target.set(0, 1.5, 0);
    this.controls.minDistance = 3.5;
    this.controls.maxDistance = 36;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.03;
    // 팅커캐드와 같게: 우클릭 드래그 = 시점 회전, 휠 버튼 드래그 = 화면 이동, 휠 = 확대
    this.controls.mouseButtons = {
      LEFT: THREE.MOUSE.ROTATE,
      MIDDLE: THREE.MOUSE.PAN,
      RIGHT: THREE.MOUSE.ROTATE,
    };

    // 작업실 기본 조명
    this.hemiLight = new THREE.HemisphereLight('#fffdf8', '#cbb89d', 0.85);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight('#fff8ed', 1.45);
    this.dirLight.position.set(12, 22, 14);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.width = 2048;
    this.dirLight.shadow.mapSize.height = 2048;
    this.dirLight.shadow.camera.near = 2;
    this.dirLight.shadow.camera.far = 55;
    const shadowBound = 14;
    this.dirLight.shadow.camera.left = -shadowBound;
    this.dirLight.shadow.camera.right = shadowBound;
    this.dirLight.shadow.camera.top = shadowBound;
    this.dirLight.shadow.camera.bottom = -shadowBound;
    this.dirLight.shadow.bias = -0.0005;
    this.scene.add(this.dirLight);

    this.fillLight = new THREE.DirectionalLight('#dfe9f5', 0.36);
    this.fillLight.position.set(-14, 10, -10);
    this.scene.add(this.fillLight);

    // 공유 지오메트리
    this.blockGeometry = new THREE.BoxGeometry(
      BLOCK_LENGTH,
      BLOCK_THICKNESS,
      BLOCK_WIDTH,
    );
    this.blockEdgesGeometry = new THREE.EdgesGeometry(this.blockGeometry);

    this.marbleGeometry = new THREE.SphereGeometry(MARBLE_RADIUS, 24, 24);
    this.marbleMaterial = new THREE.MeshStandardMaterial({
      color: '#a86938',
      roughness: 0.35,
      metalness: 0.08,
    });

    // 실측 100cm × 100cm 커팅매트 바닥
    const floorGeo = new THREE.BoxGeometry(
      FLOOR_HALF_SIZE * 2,
      FLOOR_HALF_THICKNESS * 2,
      FLOOR_HALF_SIZE * 2,
    );
    this.floorMaterial = new THREE.MeshStandardMaterial({
      map: createWorkbenchTexture('light', false),
      roughness: 0.88,
      metalness: 0.02,
    });
    this.floorMesh = new THREE.Mesh(floorGeo, this.floorMaterial);
    this.floorMesh.position.set(0, -FLOOR_HALF_THICKNESS, 0);
    this.floorMesh.receiveShadow = true;
    this.scene.add(this.floorMesh);

    // 무드등(LED) 베이스 + 점광원 그룹
    this.initMoodLampObjects();

    // 책상 소품 실측 피팅 가이드 그룹
    this.deskPropGroup = new THREE.Group();
    this.scene.add(this.deskPropGroup);

    // 고스트 미리보기
    this.ghostValidMat = new THREE.MeshStandardMaterial({
      color: '#4ea868',
      transparent: true,
      opacity: 0.55,
      roughness: 0.6,
      depthWrite: false,
    });
    this.ghostInvalidMat = new THREE.MeshStandardMaterial({
      color: '#e04f44',
      transparent: true,
      opacity: 0.55,
      roughness: 0.6,
      depthWrite: false,
    });
    this.ghostMesh = new THREE.Mesh(this.blockGeometry, this.ghostValidMat);
    this.ghostMesh.visible = false;
    this.scene.add(this.ghostMesh);

    // 🧲 자석에 붙었을 때의 미리보기 색 (더 밝은 초록 + 은은한 발광)
    this.ghostMagnetMat = new THREE.MeshStandardMaterial({
      color: '#22c55e',
      emissive: '#16a34a',
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.68,
      roughness: 0.5,
      depthWrite: false,
    });

    // 🧲 하늘색 점선 안내선 (선분 6개를 미리 만들어 두고 위치만 바꿔 씁니다)
    const guideGeometry = new THREE.BufferGeometry();
    guideGeometry.setAttribute(
      'position',
      new THREE.BufferAttribute(
        new Float32Array(MAGNET_GUIDE_MAX_SEGMENTS * 2 * 3),
        3,
      ),
    );
    const guideMaterial = new THREE.LineDashedMaterial({
      color: '#38bdf8',
      dashSize: 0.12,
      gapSize: 0.07,
      depthTest: false,
      transparent: true,
      opacity: 0.95,
    });
    this.magnetGuide = new THREE.LineSegments(guideGeometry, guideMaterial);
    this.magnetGuide.visible = false;
    this.magnetGuide.renderOrder = 10;
    this.magnetGuide.frustumCulled = false;
    this.scene.add(this.magnetGuide);

    // 호버 아웃라인
    this.hoverOutlineMat = new THREE.LineBasicMaterial({ color: '#ff6a00' });
    this.hoverOutline = new THREE.LineSegments(
      this.blockEdgesGeometry,
      this.hoverOutlineMat,
    );
    this.hoverOutline.scale.setScalar(1.015);
    this.hoverOutline.visible = false;
    this.scene.add(this.hoverOutline);

    // 청사진 가이드 그룹
    this.blueprintGroup = new THREE.Group();
    this.blueprintMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.32,
      roughness: 0.4,
      depthWrite: false,
    });
    this.blueprintEdgeMat = new THREE.LineBasicMaterial({
      color: '#7dd3fc',
      transparent: true,
      opacity: 0.85,
    });
    this.scene.add(this.blueprintGroup);

    // 무게중심 시각화
    this.comGroup = new THREE.Group();
    this.comGroup.visible = false;
    const comGeo = new THREE.SphereGeometry(0.18, 20, 20);
    const comMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      emissive: '#d97706',
      emissiveIntensity: 0.65,
      roughness: 0.2,
    });
    this.comSphere = new THREE.Mesh(comGeo, comMat);
    this.comGroup.add(this.comSphere);

    const lineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 1, 0),
    ]);
    const lineMat = new THREE.LineDashedMaterial({
      color: '#ea580c',
      dashSize: 0.22,
      gapSize: 0.14,
    });
    this.comLine = new THREE.Line(lineGeo, lineMat);
    this.comGroup.add(this.comLine);

    const ringGeo = new THREE.RingGeometry(0.22, 0.34, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#ea580c',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    });
    this.comTargetRing = new THREE.Mesh(ringGeo, ringMat);
    this.comGroup.add(this.comTargetRing);

    this.scene.add(this.comGroup);
  }

  /**
   * 작업대 중앙에 놓이는 수업용 LED 베이스, 전구, 그림자 투사용 PointLight를 초기화합니다.
   */
  private initMoodLampObjects(): void {
    this.lampGroup = new THREE.Group();

    const baseGeo = new THREE.CylinderGeometry(1, 1, 1, 36);
    const baseMat = new THREE.MeshStandardMaterial({
      color: '#b88652',
      roughness: 0.65,
      metalness: 0.05,
    });
    this.lampBaseMesh = new THREE.Mesh(baseGeo, baseMat);
    this.lampBaseMesh.receiveShadow = true;
    this.lampGroup.add(this.lampBaseMesh);

    const discGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.02, 32);
    this.lampLedDiscMat = new THREE.MeshStandardMaterial({
      color: '#fff8e1',
      emissive: '#ffaa44',
      emissiveIntensity: 0.3,
      roughness: 0.25,
    });
    this.lampLedDiscMesh = new THREE.Mesh(discGeo, this.lampLedDiscMat);
    this.lampGroup.add(this.lampLedDiscMesh);

    const ringGeo = new THREE.RingGeometry(0.98, 1.05, 48);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#f59e0b',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.5,
    });
    this.lampRingMesh = new THREE.Mesh(ringGeo, ringMat);
    this.lampRingMesh.position.y = 0.012;
    this.lampGroup.add(this.lampRingMesh);

    const bulbGeo = new THREE.SphereGeometry(0.24, 20, 20);
    this.lampBulbMat = new THREE.MeshStandardMaterial({
      color: '#fff6e0',
      emissive: '#ff9933',
      emissiveIntensity: 0.25,
      roughness: 0.2,
    });
    this.lampBulbMesh = new THREE.Mesh(bulbGeo, this.lampBulbMat);
    this.lampGroup.add(this.lampBulbMesh);

    // 실제 카프라 틈새로 빛과 나무 그림자를 방사형으로 투사하는 점광원
    this.lampPointLight = new THREE.PointLight('#ffb55a', 18, 26, 1.35);
    this.lampPointLight.castShadow = true;
    this.lampPointLight.shadow.mapSize.width = 1024;
    this.lampPointLight.shadow.mapSize.height = 1024;
    this.lampPointLight.shadow.camera.near = 0.25;
    this.lampPointLight.shadow.camera.far = 26;
    this.lampPointLight.shadow.bias = -0.0025;
    this.lampPointLight.shadow.normalBias = 0.025;
    this.lampPointLight.visible = false;
    this.lampGroup.add(this.lampPointLight);

    this.scene.add(this.lampGroup);
  }

  private initPhysicsWorld(): void {
    this.world = new RAPIER.World({ x: 0, y: GRAVITY_Y, z: 0 });
    this.world.numSolverIterations = SOLVER_ITERATIONS;
    this.world.integrationParameters.numInternalPgsIterations = 3;

    this.eventQueue = new RAPIER.EventQueue(true);

    const floorBodyDesc = RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
      0,
      -FLOOR_HALF_THICKNESS,
      0,
    );
    this.floorBody = this.world.createRigidBody(floorBodyDesc);

    const floorColliderDesc = RAPIER.ColliderDesc.cuboid(
      FLOOR_HALF_SIZE,
      FLOOR_HALF_THICKNESS,
      FLOOR_HALF_SIZE,
    )
      .setFriction(FLOOR_FRICTION)
      .setRestitution(BLOCK_RESTITUTION);
    this.world.createCollider(floorColliderDesc, this.floorBody);

    this.overlapShape = new RAPIER.Cuboid(
      (BLOCK_LENGTH / 2) * 0.94,
      (BLOCK_THICKNESS / 2) * 0.94,
      (BLOCK_WIDTH / 2) * 0.94,
    );
  }

  private initEditor(): void {
    this.editor = new EditController({
      container: this.container,
      dom: this.renderer.domElement,
      scene: this.scene,
      camera: this.camera,
      controls: this.controls,
      blockGeometry: this.blockGeometry,
      blockEdges: this.blockEdgesGeometry,
      blocks: () => this.blocks,
      toolMode: () => this.toolMode,
      snapEnabled: () => this.snapEnabled,
      physicsEnabled: () => this.physicsEnabled,
      snapshot: () => this.exportBlocks(),
      commit: (before) => this.pushUndoSnapshot(before),
      spawn: (data) => this.spawnBlockEntity(data),
      remove: (block) => this.removeBlockEntity(block as KaplaBlockEntity),
      repaint: (block, colorId) => {
        const entity = block as KaplaBlockEntity;
        entity.colorId = colorId;
        entity.mesh.material = getBlockMaterial(colorId, entity.variationSeed);
      },
      afterEdit: () => {
        this.revision++;
        this.applyLayerVisibility();
        this.world.propagateModifiedBodyPositionsToColliders();
        this.emitStats(true);
      },
      notice: (message) => this.onNotice?.(message),
      selectionChanged: (info) => this.onSelectionChange?.(info),
      focus: (center, radius) => {
        const dir = this.camera.position.clone().sub(this.controls.target).normalize();
        const dist = THREE.MathUtils.clamp(radius * 3.2, 7, 34);
        this.cameraLerpTarget = {
          pos: center.clone().addScaledVector(dir, dist),
          look: center.clone(),
        };
      },
      hidePlacementPreview: () => {
        this.ghostMesh.visible = false;
        this.currentGhost = null;
        this.hideMagnetGuide();
      },
    });
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    // 블록을 잡을 때는 시점 회전보다 먼저 처리해야 해서 capture 단계에서 받습니다
    dom.addEventListener('pointerdown', this.handleEditPointerDown, { capture: true });
    dom.addEventListener('pointercancel', this.handlePointerCancel);
    dom.addEventListener('pointermove', this.handlePointerMove);
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('pointerleave', this.handlePointerLeave);

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
  }

  private unbindEvents(): void {
    if (this.renderer?.domElement) {
      const dom = this.renderer.domElement;
      dom.removeEventListener('pointerdown', this.handleEditPointerDown, { capture: true });
      dom.removeEventListener('pointercancel', this.handlePointerCancel);
      dom.removeEventListener('pointermove', this.handlePointerMove);
      dom.removeEventListener('pointerdown', this.handlePointerDown);
      dom.removeEventListener('pointerup', this.handlePointerUp);
      dom.removeEventListener('pointerleave', this.handlePointerLeave);
    }
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
  }

  private handleResize = (): void => {
    if (!this.renderer || !this.camera) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (e.key === 'Shift') {
      this.shiftPressed = true;
      this.updateHoverAndGhost();
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    if (e.key === 'Shift') {
      this.shiftPressed = false;
      this.updateHoverAndGhost();
    }
  };

  private updatePointerNdc(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private handlePointerMove = (e: PointerEvent): void => {
    this.pointerInside = true;
    this.updatePointerNdc(e);
    if (this.editor.pointerMove(e)) return;
    this.updateHoverAndGhost();
  };

  private handleEditPointerDown = (e: PointerEvent): void => {
    this.editor.pointerDown(e);
  };

  private handlePointerCancel = (): void => {
    this.editor.cancelDrag();
  };

  private handlePointerDown = (e: PointerEvent): void => {
    woodSound.unlock();
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
    this.cameraLerpTarget = null;
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (this.editor.pointerUp(e)) return;
    if (e.button !== 0) return;

    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    if (Math.hypot(dx, dy) > 5) return;

    this.pointerInside = true;
    this.updatePointerNdc(e);
    this.updateHoverAndGhost();

    if (this.toolMode === 'build') {
      this.placeGhostBlock();
    } else if (this.toolMode === 'push') {
      this.pushHoveredBlock();
    } else if (this.toolMode === 'remove') {
      this.removeHoveredBlock();
    } else if (this.toolMode === 'marble') {
      this.launchMarble();
    }
  };

  private handlePointerLeave = (): void => {
    this.pointerInside = false;
    this.ghostMesh.visible = false;
    this.hideMagnetGuide();
    this.hoverOutline.visible = false;
    this.currentGhost = null;
    this.hoveredBlock = null;
  };

  private updateHoverAndGhost(): void {
    if (!this.initialized || this.disposed || !this.pointerInside) return;
    if (this.editor.isDragging()) return;

    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    if (this.toolMode === 'build') {
      this.hoverOutline.visible = false;
      this.hoveredBlock = null;
      this.computeGhostPlacement();
      return;
    }

    this.ghostMesh.visible = false;
    this.currentGhost = null;
    this.hideMagnetGuide();

    if (this.toolMode === 'push' || this.toolMode === 'remove') {
      const visibleMeshes = this.blocks
        .filter((b) => b.mesh.visible)
        .map((b) => b.mesh);
      const hits = this.raycaster.intersectObjects(visibleMeshes, false);
      if (hits.length > 0) {
        const hitBlock = this.meshToBlock.get(hits[0].object) ?? null;
        if (hitBlock) {
          this.hoveredBlock = hitBlock;
          this.hoverOutline.position.copy(hitBlock.mesh.position);
          this.hoverOutline.quaternion.copy(hitBlock.mesh.quaternion);
          this.hoverOutlineMat.color.set(
            this.toolMode === 'push' ? '#f59e0b' : '#ef4444',
          );
          this.hoverOutline.visible = true;
          return;
        }
      }
    }

    this.hoveredBlock = null;
    this.hoverOutline.visible = false;
  }

  /**
   * 레이캐스트 히트 표면 또는 청사진 슬롯에 맞춰 고스트(미리보기) 위치를 계산합니다.
   */
  private computeGhostPlacement(): void {
    // 매번 새로 계산하므로 일단 안내선은 숨기고 시작합니다 (자석이 붙으면 다시 켜짐)
    this.hideMagnetGuide();

    const visibleBlockMeshes = this.blocks
      .filter((b) => b.mesh.visible)
      .map((b) => b.mesh);

    const targets: THREE.Object3D[] = [this.floorMesh, ...visibleBlockMeshes];

    // 청사진 가이드 모드일 때는 현재 층의 미완성 가이드 메시도 레이캐스트 대상으로 포함
    const activeLayerSlots =
      this.blueprintSession && !this.blueprintSession.completed
        ? this.blueprintSession.layers[this.blueprintSession.currentLayerIdx]
        : null;

    if (activeLayerSlots) {
      for (const slot of activeLayerSlots) {
        if (!slot.placed && slot.guideMesh) {
          targets.push(slot.guideMesh);
        }
      }
    }

    const hits = this.raycaster.intersectObjects(targets, false);
    if (hits.length === 0) {
      this.ghostMesh.visible = false;
      this.currentGhost = null;
      return;
    }

    const hit = hits[0];

    // 1. 청사진 따라 쌓기 자석 스냅 체크
    if (activeLayerSlots) {
      let bestIdx = -1;
      let bestDist = 1.45;

      activeLayerSlots.forEach((slot, idx) => {
        if (slot.placed) return;
        if (slot.guideMesh && hit.object === slot.guideMesh) {
          bestIdx = idx;
          bestDist = 0;
          return;
        }
        const d = hit.point.distanceTo(
          new THREE.Vector3(slot.data.x, slot.data.y, slot.data.z),
        );
        if (d < bestDist) {
          bestDist = d;
          bestIdx = idx;
        }
      });

      if (bestIdx !== -1) {
        const slot = activeLayerSlots[bestIdx];
        const pos = new THREE.Vector3(slot.data.x, slot.data.y, slot.data.z);
        const quat = new THREE.Quaternion(
          slot.data.qx,
          slot.data.qy,
          slot.data.qz,
          slot.data.qw,
        );

        this.currentGhost = {
          position: pos,
          quaternion: quat,
          valid: true,
          blueprintSlotIndex: bestIdx,
        };
        this.ghostMesh.position.copy(pos);
        this.ghostMesh.quaternion.copy(quat);
        this.ghostMesh.material = this.ghostValidMat;
        this.ghostMesh.visible = true;
        return;
      }
    }

    // 2. 일반 자유/스냅 배치 계산 (자세 + 수평 회전 + 경사각 반영)
    const quat = getBlockQuaternion(this.pose, this.yawDeg, this.pitchDeg);
    const halfHeight = getRotatedHalfHeight(quat);

    const worldNormal = new THREE.Vector3(0, 1, 0);
    if (hit.face) {
      worldNormal
        .copy(hit.face.normal)
        .transformDirection(hit.object.matrixWorld)
        .normalize();
    }

    const pos = hit.point.clone();
    const useSnap = this.snapEnabled && !this.shiftPressed;

    // 🧲 3. 윗면(바닥·블록 윗면)을 가리키고 있다면 → 아래 블록 기준 자석 정렬을 먼저 시도
    //    (井자처럼 두 받침 사이 빈 곳을 가리켜도 받침 블록을 찾아 줍니다)
    const magnetBase =
      useSnap && worldNormal.y > 0.55 && visibleBlockMeshes.length > 0
        ? findMagnetBase(
            this.raycaster.ray.origin,
            this.raycaster.ray.direction,
            this.blocks
              .filter((b) => b.mesh.visible)
              .map((b) => ({
                position: b.mesh.position,
                quaternion: b.mesh.quaternion,
              })),
            quat,
          )
        : null;
    const baseBlock = magnetBase
      ? this.blocks.filter((b) => b.mesh.visible)[magnetBase.index]
      : null;
    if (magnetBase && baseBlock) {
      const magnet = computeMagnetSnap({
        belowPos: baseBlock.mesh.position,
        belowQuat: baseBlock.mesh.quaternion,
        ghostQuat: quat,
        hitPoint: magnetBase.hitPoint,
      });
      if (magnet) {
        this.world.propagateModifiedBodyPositionsToColliders();
        const magnetHit = this.world.intersectionWithShape(
          { x: magnet.position.x, y: magnet.position.y, z: magnet.position.z },
          {
            x: magnet.quaternion.x,
            y: magnet.quaternion.y,
            z: magnet.quaternion.z,
            w: magnet.quaternion.w,
          },
          this.overlapShape,
        );
        const magnetValid = magnetHit === null;

        this.currentGhost = {
          position: magnet.position,
          quaternion: magnet.quaternion,
          valid: magnetValid,
        };
        this.ghostMesh.position.copy(magnet.position);
        this.ghostMesh.quaternion.copy(magnet.quaternion);
        this.ghostMesh.material = magnetValid
          ? this.ghostMagnetMat
          : this.ghostInvalidMat;
        this.ghostMesh.visible = true;
        this.showMagnetGuide(magnet.guideSegments);

        // 새 자리에 "착" 붙는 순간에만 딸깍 소리 (같은 자리에선 반복하지 않음)
        if (magnetValid && magnet.key !== this.lastMagnetKey) {
          woodSound.playSnapClick();
        }
        this.lastMagnetKey = magnet.key;
        return;
      }
    }
    this.lastMagnetKey = null;

    if (worldNormal.y > 0.55) {
      pos.y = hit.point.y + halfHeight + 0.001;
      if (useSnap) {
        pos.x = Math.round(pos.x / SNAP_GRID_STEP) * SNAP_GRID_STEP;
        pos.z = Math.round(pos.z / SNAP_GRID_STEP) * SNAP_GRID_STEP;
      }
    } else {
      const ux = new THREE.Vector3(1, 0, 0).applyQuaternion(quat);
      const uy = new THREE.Vector3(0, 1, 0).applyQuaternion(quat);
      const uz = new THREE.Vector3(0, 0, 1).applyQuaternion(quat);

      const pushDist =
        Math.abs(ux.dot(worldNormal)) * (BLOCK_LENGTH / 2) +
        Math.abs(uy.dot(worldNormal)) * (BLOCK_THICKNESS / 2) +
        Math.abs(uz.dot(worldNormal)) * (BLOCK_WIDTH / 2);

      pos.addScaledVector(worldNormal, pushDist + 0.002);
      if (useSnap) {
        pos.x = Math.round(pos.x / SNAP_GRID_STEP) * SNAP_GRID_STEP;
        pos.y = Math.round(pos.y / SNAP_GRID_STEP) * SNAP_GRID_STEP;
        pos.z = Math.round(pos.z / SNAP_GRID_STEP) * SNAP_GRID_STEP;
      }
      pos.y = Math.max(pos.y, halfHeight + 0.001);
    }

    this.world.propagateModifiedBodyPositionsToColliders();
    const hitCollider = this.world.intersectionWithShape(
      { x: pos.x, y: pos.y, z: pos.z },
      { x: quat.x, y: quat.y, z: quat.z, w: quat.w },
      this.overlapShape,
    );
    const valid = hitCollider === null;

    this.currentGhost = { position: pos, quaternion: quat, valid };
    this.ghostMesh.position.copy(pos);
    this.ghostMesh.quaternion.copy(quat);
    this.ghostMesh.material = valid ? this.ghostValidMat : this.ghostInvalidMat;
    this.ghostMesh.visible = true;
  }

  /** 🧲 자석 안내선 숨기기 */
  private hideMagnetGuide(): void {
    if (this.magnetGuide) this.magnetGuide.visible = false;
  }

  /** 🧲 자석 안내선 그리기: 선분(두 점 짝) 목록을 미리 만든 선 객체에 채워 넣습니다 */
  private showMagnetGuide(segments: [THREE.Vector3, THREE.Vector3][]): void {
    const attr = this.magnetGuide.geometry.getAttribute(
      'position',
    ) as THREE.BufferAttribute;
    for (let i = 0; i < MAGNET_GUIDE_MAX_SEGMENTS; i++) {
      // 남는 칸은 길이 0짜리 선분으로 만들어 보이지 않게 합니다
      const seg = segments[i] ?? [segments[0][0], segments[0][0]];
      attr.setXYZ(i * 2, seg[0].x, seg[0].y, seg[0].z);
      attr.setXYZ(i * 2 + 1, seg[1].x, seg[1].y, seg[1].z);
    }
    attr.needsUpdate = true;
    this.magnetGuide.geometry.computeBoundingSphere();
    // 점선 무늬는 선 길이 정보가 있어야 그려집니다
    this.magnetGuide.computeLineDistances();
    this.magnetGuide.visible = true;
  }

  private placeGhostBlock(): void {
    if (!this.currentGhost || !this.currentGhost.valid) return;

    this.pushUndoSnapshot();

    const { position, quaternion, blueprintSlotIndex } = this.currentGhost;
    const id = `blk_${Date.now()}_${this.nextIdCounter++}`;
    this.spawnBlockEntity({
      id,
      x: position.x,
      y: position.y,
      z: position.z,
      qx: quaternion.x,
      qy: quaternion.y,
      qz: quaternion.z,
      qw: quaternion.w,
      colorId: this.colorId,
    });

    // 청사진 슬롯에 맞춘 경우 해당 슬롯 완료 처리 및 다음 층 체크
    if (
      blueprintSlotIndex !== undefined &&
      this.blueprintSession &&
      !this.blueprintSession.completed
    ) {
      const layer =
        this.blueprintSession.layers[this.blueprintSession.currentLayerIdx];
      const slot = layer[blueprintSlotIndex];
      if (slot && !slot.placed) {
        slot.placed = true;
        if (slot.guideMesh) {
          this.blueprintGroup.remove(slot.guideMesh);
          slot.guideMesh = undefined;
        }
        this.advanceBlueprintIfLayerDone();
      }
    }

    woodSound.playPlaceSound();
    this.onBlockPlaced?.();
    this.updateHoverAndGhost();
    this.emitStats(true);
  }

  private pushHoveredBlock(): void {
    const visibleMeshes = this.blocks
      .filter((b) => b.mesh.visible)
      .map((b) => b.mesh);
    const hits = this.raycaster.intersectObjects(visibleMeshes, false);
    if (hits.length === 0) return;

    const hit = hits[0];
    const target = this.meshToBlock.get(hit.object);
    if (!target) return;

    if (!this.physicsEnabled) {
      this.physicsEnabled = true;
    }

    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    dir.y = Math.max(-0.25, Math.min(0.15, dir.y));
    dir.normalize();

    const impulseStrength = 1.65;
    target.body.wakeUp();
    target.body.applyImpulseAtPoint(
      {
        x: dir.x * impulseStrength,
        y: dir.y * impulseStrength,
        z: dir.z * impulseStrength,
      },
      { x: hit.point.x, y: hit.point.y, z: hit.point.z },
      true,
    );

    woodSound.playWoodImpact(0.75);
  }

  private removeHoveredBlock(): void {
    if (!this.hoveredBlock) return;
    this.pushUndoSnapshot();

    const target = this.hoveredBlock;
    this.removeBlockEntity(target);
    this.hoveredBlock = null;
    this.hoverOutline.visible = false;

    for (const block of this.blocks) {
      block.body.wakeUp();
    }

    woodSound.playRemoveSound();
    this.emitStats(true);
  }

  private launchMarble(): void {
    if (!this.physicsEnabled) {
      this.physicsEnabled = true;
    }

    if (this.marbles.length >= MAX_MARBLES) {
      const oldest = this.marbles.shift();
      if (oldest) {
        this.scene.remove(oldest.mesh);
        this.world.removeRigidBody(oldest.body);
      }
    }

    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const origin = this.raycaster.ray.origin
      .clone()
      .addScaledVector(this.raycaster.ray.direction, 1.8);
    const dir = this.raycaster.ray.direction.clone().normalize();
    const speed = 22.0;

    const mesh = new THREE.Mesh(this.marbleGeometry, this.marbleMaterial);
    mesh.position.copy(origin);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);

    const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(origin.x, origin.y, origin.z)
      .setLinvel(dir.x * speed, dir.y * speed + 1.2, dir.z * speed)
      .setCcdEnabled(true);
    const body = this.world.createRigidBody(bodyDesc);

    const colliderDesc = RAPIER.ColliderDesc.ball(MARBLE_RADIUS)
      .setDensity(MARBLE_DENSITY)
      .setFriction(0.45)
      .setRestitution(0.32)
      .setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS)
      .setContactForceEventThreshold(0.5);
    const collider = this.world.createCollider(colliderDesc, body);

    this.marbles.push({ mesh, body, collider });
    woodSound.playMarbleSound();
  }

  private spawnBlockEntity(data: SerializedBlock): KaplaBlockEntity {
    const variationSeed = this.nextIdCounter++;
    const mat = getBlockMaterial(data.colorId, variationSeed);
    const mesh = new THREE.Mesh(this.blockGeometry, mat);
    mesh.position.set(data.x, data.y, data.z);
    mesh.quaternion.set(data.qx, data.qy, data.qz, data.qw);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);

    const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(data.x, data.y, data.z)
      .setRotation({ x: data.qx, y: data.qy, z: data.qz, w: data.qw })
      .setLinearDamping(LINEAR_DAMPING)
      .setAngularDamping(ANGULAR_DAMPING)
      .setCanSleep(true);
    const body = this.world.createRigidBody(bodyDesc);

    const colliderDesc = RAPIER.ColliderDesc.cuboid(
      BLOCK_LENGTH / 2,
      BLOCK_THICKNESS / 2,
      BLOCK_WIDTH / 2,
    )
      .setDensity(BLOCK_DENSITY)
      .setFriction(BLOCK_FRICTION)
      .setRestitution(BLOCK_RESTITUTION)
      .setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS)
      .setContactForceEventThreshold(0.6);
    const collider = this.world.createCollider(colliderDesc, body);

    const entity: KaplaBlockEntity = {
      id: data.id,
      colorId: data.colorId,
      groupId: data.groupId,
      variationSeed,
      mesh,
      body,
      collider,
    };

    this.blocks.push(entity);
    this.meshToBlock.set(mesh, entity);
    this.colliderHandleToBlock.set(collider.handle, entity);
    return entity;
  }

  private removeBlockEntity(entity: KaplaBlockEntity): void {
    this.scene.remove(entity.mesh);
    this.meshToBlock.delete(entity.mesh);
    this.colliderHandleToBlock.delete(entity.collider.handle);
    this.world.removeRigidBody(entity.body);
    this.blocks = this.blocks.filter((b) => b !== entity);
  }

  public exportBlocks(): SerializedBlock[] {
    return this.blocks.map((b) => {
      const t = b.body.translation();
      const r = b.body.rotation();
      return {
        id: b.id,
        x: Number(t.x.toFixed(4)),
        y: Number(t.y.toFixed(4)),
        z: Number(t.z.toFixed(4)),
        qx: Number(r.x.toFixed(5)),
        qy: Number(r.y.toFixed(5)),
        qz: Number(r.z.toFixed(5)),
        qw: Number(r.w.toFixed(5)),
        colorId: b.colorId,
        ...(b.groupId ? { groupId: b.groupId } : {}),
      };
    });
  }

  private pushUndoSnapshot(snap: SerializedBlock[] = this.exportBlocks()): void {
    this.redoStack = [];
    this.undoStack.push(snap);
    if (this.undoStack.length > MAX_UNDO_HISTORY) {
      this.undoStack.shift();
    }
  }

  private loadBlocksInternal(
    data: SerializedBlock[],
    recordUndo: boolean,
  ): void {
    if (recordUndo && this.blocks.length > 0) {
      this.pushUndoSnapshot();
    }

    this.clearEntitiesOnly();

    for (const item of data) {
      this.spawnBlockEntity(item);
    }

    this.layerInspectMax = null;
    this.world.propagateModifiedBodyPositionsToColliders();
    this.updateHoverAndGhost();
    this.emitStats(true);
  }

  private clearEntitiesOnly(): void {
    this.editor.clearSelection();
    for (const block of this.blocks) {
      this.scene.remove(block.mesh);
      this.world.removeRigidBody(block.body);
    }
    this.blocks = [];
    this.meshToBlock.clear();
    this.colliderHandleToBlock.clear();

    for (const marble of this.marbles) {
      this.scene.remove(marble.mesh);
      this.world.removeRigidBody(marble.body);
    }
    this.marbles = [];

    this.hoveredBlock = null;
    this.hoverOutline.visible = false;
  }

  // ==================== 청사진 따라 쌓기 로직 ====================

  /**
   * 프리셋 작품을 1층부터 반투명 청사진 가이드로 따라 쌓는 모드를 시작합니다.
   */
  public startBlueprint(preset: PresetInfo): void {
    this.startCustomBlueprint(preset.title, preset.blocks);
  }

  /**
   * 임의의 블록 배열(전시실 친구 작품 또는 내 저장 작품 포함)을 청사진 가이드로 따라 쌓습니다.
   */
  public startCustomBlueprint(title: string, blocks: SerializedBlock[]): void {
    if (!this.initialized) return;

    this.cancelBlueprint();
    if (this.blocks.length > 0) {
      this.pushUndoSnapshot();
    }
    this.clearEntitiesOnly();
    this.layerInspectMax = null;

    // Y 높이 기준으로 층 그룹핑 (0.16 unit 이내면 같은 층)
    const sorted = [...blocks].sort((a, b) => a.y - b.y);
    const layers: BlueprintSlot[][] = [];
    let currentY = -Infinity;

    for (const blk of sorted) {
      if (layers.length === 0 || Math.abs(blk.y - currentY) > 0.16) {
        layers.push([]);
        currentY = blk.y;
      }
      layers[layers.length - 1].push({ data: blk, placed: false });
    }

    this.blueprintSession = {
      title,
      layers,
      currentLayerIdx: 0,
      completed: layers.length === 0,
    };

    this.renderCurrentBlueprintLayer();
    this.emitStats(true);
  }

  private renderCurrentBlueprintLayer(): void {
    while (this.blueprintGroup.children.length > 0) {
      this.blueprintGroup.remove(this.blueprintGroup.children[0]);
    }

    if (!this.blueprintSession || this.blueprintSession.completed) return;

    const layer =
      this.blueprintSession.layers[this.blueprintSession.currentLayerIdx];
    for (const slot of layer) {
      if (slot.placed) continue;

      const mesh = new THREE.Mesh(this.blockGeometry, this.blueprintMat);
      mesh.position.set(slot.data.x, slot.data.y, slot.data.z);
      mesh.quaternion.set(slot.data.qx, slot.data.qy, slot.data.qz, slot.data.qw);

      const edges = new THREE.LineSegments(
        this.blockEdgesGeometry,
        this.blueprintEdgeMat,
      );
      mesh.add(edges);

      slot.guideMesh = mesh;
      this.blueprintGroup.add(mesh);
    }
  }

  private advanceBlueprintIfLayerDone(): void {
    if (!this.blueprintSession) return;
    const layer =
      this.blueprintSession.layers[this.blueprintSession.currentLayerIdx];
    const allDone = layer.every((s) => s.placed);

    if (allDone) {
      if (
        this.blueprintSession.currentLayerIdx + 1 <
        this.blueprintSession.layers.length
      ) {
        this.blueprintSession.currentLayerIdx++;
        this.renderCurrentBlueprintLayer();
      } else {
        this.blueprintSession.completed = true;
        this.renderCurrentBlueprintLayer();
      }
    }
  }

  /** 현재 청사진 층의 남은 블록들을 한 번에 채우고 다음 층으로 넘어갑니다. */
  public completeCurrentBlueprintLayer(): void {
    if (!this.initialized || !this.blueprintSession || this.blueprintSession.completed) {
      return;
    }

    this.pushUndoSnapshot();
    const layer =
      this.blueprintSession.layers[this.blueprintSession.currentLayerIdx];

    for (const slot of layer) {
      if (!slot.placed) {
        this.spawnBlockEntity({
          ...slot.data,
          id: `bp_${Date.now()}_${this.nextIdCounter++}`,
        });
        slot.placed = true;
        if (slot.guideMesh) {
          this.blueprintGroup.remove(slot.guideMesh);
          slot.guideMesh = undefined;
        }
      }
    }

    woodSound.playPlaceSound();
    this.advanceBlueprintIfLayerDone();
    this.world.propagateModifiedBodyPositionsToColliders();
    this.emitStats(true);
  }

  public cancelBlueprint(): void {
    this.blueprintSession = null;
    while (this.blueprintGroup.children.length > 0) {
      this.blueprintGroup.remove(this.blueprintGroup.children[0]);
    }
    if (this.initialized) {
      this.emitStats(true);
    }
  }

  // ==================== 층별 설계도 보기 ====================

  /**
   * 1층 ~ maxVisibleLayer 까지만 보이도록 단면을 잘라 보여줍니다. (null이면 전체 보기)
   */
  public setLayerInspect(maxVisibleLayer: number | null): void {
    this.layerInspectMax = maxVisibleLayer;
    this.applyLayerVisibility();
  }

  private applyLayerVisibility(): void {
    if (this.layerInspectMax === null) {
      for (const b of this.blocks) {
        b.mesh.visible = true;
      }
      return;
    }

    const sorted = [...this.blocks].sort(
      (a, b) => a.body.translation().y - b.body.translation().y,
    );
    let layerNum = 0;
    let lastY = -Infinity;

    for (const b of sorted) {
      const y = b.body.translation().y;
      if (layerNum === 0 || Math.abs(y - lastY) > 0.16) {
        layerNum++;
        lastY = y;
      }
      b.mesh.visible = layerNum <= this.layerInspectMax;
    }
  }

  // ==================== 무드등 & 조명 관리 ====================

  public setMoodLampConfig(config: MoodLampConfig): void {
    this.moodLampConfig = { ...config };
    if (this.initialized) {
      this.applyLightingAndLamp();
    }
  }

  private applyLightingAndLamp(): void {
    const cfg = this.moodLampConfig;
    const spec = LAMP_BASE_SPECS[cfg.baseType];
    const colorSpec = LAMP_COLOR_PRESETS[cfg.colorPreset];

    // 1. 받침대(LED 베이스) 실측 메쉬 업데이트
    if (cfg.baseType === 'none') {
      this.lampBaseMesh.visible = false;
      this.lampLedDiscMesh.visible = false;
      this.lampRingMesh.visible = false;
      this.lampBulbMesh.visible = cfg.enabled;
    } else {
      this.lampBaseMesh.visible = true;
      this.lampBaseMesh.scale.set(
        spec.radiusUnit,
        spec.heightUnit,
        spec.radiusUnit,
      );
      this.lampBaseMesh.position.y = spec.heightUnit / 2;
      (this.lampBaseMesh.material as THREE.MeshStandardMaterial).color.set(
        spec.color,
      );

      this.lampLedDiscMesh.visible = true;
      this.lampLedDiscMesh.scale.set(spec.radiusUnit, 1, spec.radiusUnit);
      this.lampLedDiscMesh.position.y = spec.heightUnit + 0.012;

      this.lampRingMesh.visible = true;
      this.lampRingMesh.scale.setScalar(spec.radiusUnit);
      this.lampBulbMesh.visible = true;
    }

    // 2. 전구 및 PointLight 위치/색상 업데이트
    const bulbY = Math.max(0.25, cfg.bulbHeightCm / UNIT_TO_CM);
    this.lampBulbMesh.position.set(0, bulbY, 0);
    this.lampPointLight.position.set(0, bulbY, 0);
    this.lampPointLight.color.set(colorSpec.hex);
    this.lampBulbMat.color.set(colorSpec.hex);
    this.lampBulbMat.emissive.set(colorSpec.emissive);
    this.lampLedDiscMat.color.set(colorSpec.hex);
    this.lampLedDiscMat.emissive.set(colorSpec.emissive);

    // 3. 주변 조명 및 배경 전환 (무드등 ON vs 일반 작업실)
    if (cfg.enabled) {
      const nightHex = '#0c0d12';
      this.scene.background = new THREE.Color(nightHex);
      this.scene.fog = new THREE.Fog(nightHex, 24, 58);
      this.hemiLight.intensity = 0.14;
      this.dirLight.intensity = 0.16;
      this.fillLight.intensity = 0.08;
      this.lampPointLight.visible = true;
      this.lampPointLight.intensity = cfg.intensity * 20;
      this.lampBulbMat.emissiveIntensity = 2.6;
      this.lampLedDiscMat.emissiveIntensity = 2.2;
    } else {
      const bgHex = this.themeMode === 'light' ? '#f7f1e5' : '#181a20';
      this.scene.background = new THREE.Color(bgHex);
      this.scene.fog = new THREE.Fog(bgHex, 26, 60);
      this.hemiLight.intensity = this.themeMode === 'light' ? 0.85 : 0.65;
      this.dirLight.intensity = this.themeMode === 'light' ? 1.45 : 1.25;
      this.fillLight.intensity = 0.36;
      this.lampPointLight.visible = false;
      this.lampBulbMat.emissiveIntensity = 0.25;
      this.lampLedDiscMat.emissiveIntensity = 0.3;
    }

    if (this.floorMaterial.map) {
      this.floorMaterial.map.dispose();
    }
    this.floorMaterial.map = createWorkbenchTexture(
      this.themeMode,
      cfg.enabled,
    );
    this.floorMaterial.needsUpdate = true;
  }

  // ==================== 책상 소품 실측 피팅 가이드 ====================

  /**
   * 작업대 위에 연필 다발(175mm) 또는 스마트폰(74×152×9mm) 실측 모형을 띄웁니다.
   * 블록을 밀어내지 않도록 물리 충돌 없는 반투명/실측 가이드로 렌더링됩니다.
   */
  public setDeskPropConfig(config: DeskPropConfig): void {
    this.deskPropConfig = { ...config };
    if (this.initialized) {
      this.rebuildDeskPropMeshes();
    }
  }

  private clearDeskPropMeshes(): void {
    if (!this.deskPropGroup) return;
    this.deskPropGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
    while (this.deskPropGroup.children.length > 0) {
      this.deskPropGroup.remove(this.deskPropGroup.children[0]);
    }
  }

  private rebuildDeskPropMeshes(): void {
    this.clearDeskPropMeshes();
    const cfg = this.deskPropConfig;
    if (cfg.type === 'none') {
      this.deskPropGroup.visible = false;
      return;
    }

    this.deskPropGroup.visible = true;
    this.deskPropGroup.position.set(
      cfg.offsetXCm / UNIT_TO_CM,
      0,
      cfg.offsetZCm / UNIT_TO_CM,
    );
    this.deskPropGroup.rotation.set(0, THREE.MathUtils.degToRad(cfg.yawDeg), 0);

    if (cfg.type === 'pencils') {
      this.deskPropGroup.add(this.createPencilBundleMesh());
    } else if (cfg.type === 'phone_portrait') {
      this.deskPropGroup.add(this.createSmartphoneMesh(false));
    } else if (cfg.type === 'phone_landscape') {
      this.deskPropGroup.add(this.createSmartphoneMesh(true));
    } else if (cfg.type === 'combo_desk') {
      const pencils = this.createPencilBundleMesh();
      pencils.position.set(-1.6, 0, 0);
      this.deskPropGroup.add(pencils);

      const phone = this.createSmartphoneMesh(false);
      phone.position.set(1.6, 0, 0.85);
      this.deskPropGroup.add(phone);
    }
  }

  /** 실제 길이 175mm(4.375 units) 연필 5자루 다발 메쉬 생성 */
  private createPencilBundleMesh(): THREE.Group {
    const bundle = new THREE.Group();
    const palette = ['#eab308', '#22c55e', '#3b82f6', '#ef4444', '#a16207'];
    const tilts: [number, number, number, number][] = [
      [0, 0, 0.06, -0.05],
      [-0.22, 0.14, -0.1, 0.08],
      [0.24, -0.1, 0.11, 0.09],
      [-0.14, -0.22, -0.08, -0.11],
      [0.16, 0.22, 0.09, -0.07],
    ];

    tilts.forEach(([ox, oz, rx, rz], idx) => {
      const pencil = new THREE.Group();
      const bodyLen = 3.65; // 몸통
      const tipLen = 0.55; // 깎인 나무
      const leadLen = 0.175; // 흑연 심 (합계 4.375 units = 175mm)

      const bodyGeo = new THREE.CylinderGeometry(0.095, 0.095, bodyLen, 6);
      const bodyMat = new THREE.MeshStandardMaterial({
        color: palette[idx % palette.length],
        roughness: 0.55,
      });
      const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
      bodyMesh.position.y = bodyLen / 2;
      bodyMesh.castShadow = true;
      pencil.add(bodyMesh);

      const coneGeo = new THREE.ConeGeometry(0.095, tipLen, 6);
      const coneMat = new THREE.MeshStandardMaterial({
        color: '#e5c496',
        roughness: 0.75,
      });
      const coneMesh = new THREE.Mesh(coneGeo, coneMat);
      coneMesh.position.y = bodyLen + tipLen / 2;
      coneMesh.castShadow = true;
      pencil.add(coneMesh);

      const leadGeo = new THREE.ConeGeometry(0.032, leadLen, 6);
      const leadMat = new THREE.MeshStandardMaterial({
        color: '#1f2937',
        roughness: 0.4,
      });
      const leadMesh = new THREE.Mesh(leadGeo, leadMat);
      leadMesh.position.y = bodyLen + tipLen + leadLen / 2;
      pencil.add(leadMesh);

      pencil.position.set(ox, 0.22, oz);
      pencil.rotation.set(rx, idx * 0.6, rz);
      bundle.add(pencil);
    });

    return bundle;
  }

  /** 실제 크기 74×152×9mm 스마트폰 실측 가이드 메쉬 생성 (거치각 68°) */
  private createSmartphoneMesh(landscape: boolean): THREE.Group {
    const group = new THREE.Group();
    const w = landscape ? 3.8 : 1.85; // 152mm vs 74mm
    const h = landscape ? 1.85 : 3.8; // 74mm vs 152mm
    const d = 0.225; // 9mm
    const leanRad = THREE.MathUtils.degToRad(22); // 수직에서 뒤로 22도 (= 바닥과 68도)

    const phone = new THREE.Group();

    const frameGeo = new THREE.BoxGeometry(w, h, d);
    const frameMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.3,
      metalness: 0.55,
    });
    const frameMesh = new THREE.Mesh(frameGeo, frameMat);
    frameMesh.castShadow = true;
    phone.add(frameMesh);

    const screenGeo = new THREE.PlaneGeometry(w * 0.9, h * 0.92);
    const screenMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.82,
      roughness: 0.15,
    });
    const screenMesh = new THREE.Mesh(screenGeo, screenMat);
    screenMesh.position.z = d / 2 + 0.005;
    phone.add(screenMesh);

    const centerY =
      0.22 + (h / 2) * Math.cos(leanRad) + (d / 2) * Math.sin(leanRad);
    phone.position.set(0, centerY, 0);
    phone.rotation.x = -leanRad;

    group.add(phone);
    return group;
  }

  // ==================== 스케치 도면 PNG 캡처 ====================

  /**
   * 현재 3D 화면과 실측 치수·필요 카프라 개수를 합성한 PNG Data URL을 반환합니다.
   */
  public captureSketchImage(unitMode: UnitMode): string {
    this.renderer.render(this.scene, this.camera);
    const glCanvas = this.renderer.domElement;

    const out = document.createElement('canvas');
    out.width = glCanvas.width;
    out.height = glCanvas.height;
    const ctx = out.getContext('2d')!;
    ctx.drawImage(glCanvas, 0, 0);

    // 하단 실측 치수 캡션 바
    const stats = this.computeStatsSnapshot();
    const barHeight = Math.max(68, Math.round(out.height * 0.085));
    ctx.fillStyle = 'rgba(24, 20, 16, 0.86)';
    ctx.fillRect(0, out.height - barHeight, out.width, barHeight);

    const mult = unitMode === 'mm' ? 10 : 1;
    const unitLabel = unitMode;
    const w = (stats.dimensionsCm.width * mult).toFixed(unitMode === 'mm' ? 0 : 1);
    const d = (stats.dimensionsCm.depth * mult).toFixed(unitMode === 'mm' ? 0 : 1);
    const h = (stats.dimensionsCm.height * mult).toFixed(unitMode === 'mm' ? 0 : 1);

    const pad = 28;
    const midY = out.height - barHeight / 2;

    ctx.fillStyle = '#f59e0b';
    ctx.font = `700 ${Math.round(barHeight * 0.30)}px "Noto Sans KR", sans-serif`;
    ctx.textBaseline = 'middle';
    ctx.fillText('카프라 아틀리에 · 실측 스케치 도면', pad, midY - barHeight * 0.16);

    ctx.fillStyle = '#f5f0e6';
    ctx.font = `500 ${Math.round(barHeight * 0.25)}px "Noto Sans KR", sans-serif`;
    ctx.fillText(
      `실측 크기: ${w} × ${d} × ${h} ${unitLabel}   |   사용 블록: ${stats.blockCount}개 (${stats.layerCount}층)   |   카프라 규격: 120×24×8mm`,
      pad,
      midY + barHeight * 0.2,
    );

    return out.toDataURL('image/png');
  }

  /**
   * 전시실·보관함 카드용 1:1 정사각형 썸네일(JPEG Data URL)을 생성합니다.
   */
  public captureSquareThumbnail(size = 360): string {
    if (!this.initialized) return '';
    try {
      this.renderer.render(this.scene, this.camera);
      const glCanvas = this.renderer.domElement;
      const tmp = document.createElement('canvas');
      tmp.width = size;
      tmp.height = size;
      const ctx = tmp.getContext('2d');
      if (!ctx) return '';
      const srcMin = Math.min(glCanvas.width, glCanvas.height);
      const sx = (glCanvas.width - srcMin) / 2;
      const sy = (glCanvas.height - srcMin) / 2;
      ctx.drawImage(glCanvas, sx, sy, srcMin, srcMin, 0, 0, size, size);
      return tmp.toDataURL('image/jpeg', 0.78);
    } catch {
      return '';
    }
  }

  // ==================== 외부 UI 제어 메서드 ====================

  public loadBlocks(data: SerializedBlock[]): void {
    this.cancelBlueprint();
    if (!this.initialized) {
      this.pendingInitialBlocks = data;
      return;
    }
    this.quakeRemainingSec = 0;
    this.resetFloorPosition();
    this.loadBlocksInternal(data, true);
  }

  public clearAll(): void {
    if (!this.initialized) return;
    this.cancelBlueprint();
    if (this.blocks.length > 0) {
      this.pushUndoSnapshot();
    }
    this.clearEntitiesOnly();
    this.layerInspectMax = null;
    this.emitStats(true);
  }

  public undo(): void {
    this.stepHistory(this.undoStack, this.redoStack);
  }

  public redo(): void {
    this.stepHistory(this.redoStack, this.undoStack);
  }

  private stepHistory(from: SerializedBlock[][], to: SerializedBlock[][]): void {
    if (!this.initialized || from.length === 0) return;
    this.editor.cancelDrag();
    this.cancelBlueprint();
    const selected = this.editor.selectedIds();
    to.push(this.exportBlocks());
    this.quakeRemainingSec = 0;
    this.resetFloorPosition();
    this.revision++;
    this.loadBlocksInternal(from.pop()!, false);
    this.editor.setSelection(selected);
  }

  // ==================== 팅커캐드식 편집 ====================

  public setEditListeners(
    onSelection: (info: SelectionInfo) => void,
    onNotice: (message: string) => void,
  ): void {
    this.onSelectionChange = onSelection;
    this.onNotice = onNotice;
  }

  /** 편집 단축키를 처리했으면 true */
  public handleEditKey(e: KeyboardEvent): boolean {
    return this.initialized ? this.editor.keyDown(e) : false;
  }

  public get edit(): EditController | null {
    return this.initialized ? this.editor : null;
  }

  public setToolMode(mode: ToolMode): void {
    this.toolMode = mode;
    if (this.initialized && mode !== 'build' && mode !== 'select') {
      this.editor.clearSelection();
    }
    this.updateHoverAndGhost();
  }

  public setPose(pose: BlockPose): void {
    this.pose = pose;
    this.updateHoverAndGhost();
  }

  public setYawDeg(deg: number): void {
    this.yawDeg = ((deg % 360) + 360) % 360;
    this.updateHoverAndGhost();
  }

  public setPitchDeg(deg: number): void {
    this.pitchDeg = Math.max(-60, Math.min(60, deg));
    this.updateHoverAndGhost();
  }

  public setOnBlockPlaced(cb: (() => void) | null): void {
    this.onBlockPlaced = cb;
  }

  /**
   * 마지막으로 놓은 블록의 바로 위 층에 동일한 자세(필요 시 autoTurnDeg 회전)로 1개 연속 적층합니다.
   */
  public stackAboveLastBlock(autoTurnDeg = 0): boolean {
    if (!this.initialized || this.blocks.length === 0) return false;

    const last = this.blocks[this.blocks.length - 1];
    const t = last.body.translation();
    const r = last.body.rotation();
    const lastQ = new THREE.Quaternion(r.x, r.y, r.z, r.w);

    const nextQ =
      autoTurnDeg !== 0
        ? new THREE.Quaternion()
            .setFromAxisAngle(
              new THREE.Vector3(0, 1, 0),
              THREE.MathUtils.degToRad(autoTurnDeg),
            )
            .multiply(lastQ)
        : lastQ.clone();

    const lastHalfH = getRotatedHalfHeight(lastQ);
    const nextHalfH = getRotatedHalfHeight(nextQ);
    const nextY = t.y + lastHalfH + nextHalfH + 0.002;

    this.world.propagateModifiedBodyPositionsToColliders();
    const hitCollider = this.world.intersectionWithShape(
      { x: t.x, y: nextY, z: t.z },
      { x: nextQ.x, y: nextQ.y, z: nextQ.z, w: nextQ.w },
      this.overlapShape,
    );
    if (hitCollider !== null) return false;

    this.pushUndoSnapshot();
    const id = `blk_${Date.now()}_${this.nextIdCounter++}`;
    this.spawnBlockEntity({
      id,
      x: t.x,
      y: nextY,
      z: t.z,
      qx: nextQ.x,
      qy: nextQ.y,
      qz: nextQ.z,
      qw: nextQ.w,
      colorId: this.colorId,
    });

    woodSound.playPlaceSound();
    this.onBlockPlaced?.();
    this.updateHoverAndGhost();
    this.emitStats(true);
    return true;
  }

  public setColorId(colorId: string): void {
    this.colorId = colorId;
  }

  public setSnapEnabled(enabled: boolean): void {
    this.snapEnabled = enabled;
    this.updateHoverAndGhost();
  }

  public setShowCenterOfMass(show: boolean): void {
    this.showCenterOfMass = show;
    if (this.comGroup) {
      this.comGroup.visible = show && this.blocks.length > 0;
    }
  }

  public setPhysicsEnabled(enabled: boolean): void {
    if (!this.physicsEnabled && enabled && this.blocks.length > 0) {
      this.pushUndoSnapshot();
      for (const b of this.blocks) {
        b.body.wakeUp();
      }
    }
    this.physicsEnabled = enabled;
    this.emitStats(true);
  }

  public triggerEarthquake(strength: 'mild' | 'strong' = 'mild'): void {
    if (!this.initialized) return;
    if (this.blocks.length > 0) {
      this.pushUndoSnapshot();
    }
    this.editor.clearSelection();
    if (!this.physicsEnabled) {
      this.physicsEnabled = true;
    }
    for (const b of this.blocks) {
      b.body.wakeUp();
    }
    this.quakeDurationSec = strength === 'strong' ? 3.8 : 2.8;
    this.quakeRemainingSec = this.quakeDurationSec;
    this.quakeAmplitude = strength === 'strong' ? 0.36 : 0.18;
  }

  public setTheme(theme: ThemeMode): void {
    this.themeMode = theme;
    if (!this.initialized) return;
    this.applyLightingAndLamp();
  }

  public setCameraView(view: CameraView): void {
    if (!this.initialized) return;
    const look = new THREE.Vector3(0, 1.8, 0);
    let pos = new THREE.Vector3(10.5, 8.8, 12.2);

    if (view === 'front') {
      pos = new THREE.Vector3(0, 4.0, 15.0);
    } else if (view === 'side') {
      pos = new THREE.Vector3(15.0, 4.0, 0);
    } else if (view === 'top') {
      pos = new THREE.Vector3(0, 18.5, 0.01);
      look.set(0, 0, 0);
    }

    this.cameraLerpTarget = { pos, look };
  }

  private resetFloorPosition(): void {
    if (!this.floorBody || !this.floorMesh) return;
    this.floorBody.setNextKinematicTranslation({
      x: 0,
      y: -FLOOR_HALF_THICKNESS,
      z: 0,
    });
    this.floorMesh.position.set(0, -FLOOR_HALF_THICKNESS, 0);
  }

  // ==================== 메인 애니메이션 & 물리 루프 ====================

  private animate = (now: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const frameDt = Math.min((now - this.lastFrameTime) / 1000, 0.05);
    this.lastFrameTime = now;

    if (this.cameraLerpTarget) {
      this.camera.position.lerp(this.cameraLerpTarget.pos, 0.12);
      this.controls.target.lerp(this.cameraLerpTarget.look, 0.12);
      if (this.camera.position.distanceTo(this.cameraLerpTarget.pos) < 0.05) {
        this.cameraLerpTarget = null;
      }
    }
    this.controls.update();

    // 무드등 '촛불 일렁임' 모드일 때 부드러운 밝기 변화
    if (
      this.moodLampConfig.enabled &&
      this.moodLampConfig.colorPreset === 'candle'
    ) {
      const t = now * 0.001;
      const flicker =
        1 + Math.sin(t * 7.3) * 0.13 + Math.sin(t * 16.7) * 0.06;
      this.lampPointLight.intensity =
        this.moodLampConfig.intensity * 20 * flicker;
      this.lampBulbMat.emissiveIntensity = 2.4 * flicker;
    }

    if (this.physicsEnabled) {
      this.accumulator += frameDt;
      let substeps = 0;

      while (this.accumulator >= FIXED_TIMESTEP && substeps < MAX_SUBSTEPS) {
        this.stepEarthquake(FIXED_TIMESTEP);
        this.world.step(this.eventQueue);
        this.processCollisionAudio();
        this.accumulator -= FIXED_TIMESTEP;
        substeps++;
      }

      this.syncVisualTransforms();
    }

    this.updateCenterOfMassVisual();
    this.editor.refresh();
    if (now - this.lastStatsEmitTime > 150) {
      this.emitStats(false);
      this.lastStatsEmitTime = now;
    }

    this.renderer.render(this.scene, this.camera);
  };

  private stepEarthquake(dt: number): void {
    if (this.quakeRemainingSec <= 0) return;

    this.quakeRemainingSec = Math.max(0, this.quakeRemainingSec - dt);
    const elapsed = this.quakeDurationSec - this.quakeRemainingSec;
    const envelope = Math.sin(
      (this.quakeRemainingSec / this.quakeDurationSec) * Math.PI,
    );

    const offsetX = Math.sin(elapsed * 22) * this.quakeAmplitude * envelope;
    const offsetZ = Math.cos(elapsed * 17) * this.quakeAmplitude * 0.65 * envelope;

    this.floorBody.setNextKinematicTranslation({
      x: offsetX,
      y: -FLOOR_HALF_THICKNESS,
      z: offsetZ,
    });
    this.floorMesh.position.set(offsetX, -FLOOR_HALF_THICKNESS, offsetZ);

    if (this.quakeRemainingSec === 0) {
      this.resetFloorPosition();
    }
  }

  private processCollisionAudio(): void {
    this.eventQueue.drainContactForceEvents((event) => {
      const magnitude = event.totalForceMagnitude();
      if (magnitude > 2.2) {
        const intensity = Math.min(1, (magnitude - 2.2) / 28);
        woodSound.playWoodImpact(intensity);
      }
    });
  }

  private syncVisualTransforms(): void {
    for (let i = this.blocks.length - 1; i >= 0; i--) {
      const b = this.blocks[i];
      const t = b.body.translation();
      const r = b.body.rotation();
      b.mesh.position.set(t.x, t.y, t.z);
      b.mesh.quaternion.set(r.x, r.y, r.z, r.w);

      if (t.y < -15) {
        this.removeBlockEntity(b);
      }
    }

    for (let i = this.marbles.length - 1; i >= 0; i--) {
      const m = this.marbles[i];
      const t = m.body.translation();
      const r = m.body.rotation();
      m.mesh.position.set(t.x, t.y, t.z);
      m.mesh.quaternion.set(r.x, r.y, r.z, r.w);

      if (t.y < -15) {
        this.scene.remove(m.mesh);
        this.world.removeRigidBody(m.body);
        this.marbles.splice(i, 1);
      }
    }
  }

  private updateCenterOfMassVisual(): void {
    if (!this.showCenterOfMass || this.blocks.length === 0) {
      this.comGroup.visible = false;
      return;
    }

    let sumX = 0;
    let sumY = 0;
    let sumZ = 0;
    for (const b of this.blocks) {
      const t = b.body.translation();
      sumX += t.x;
      sumY += t.y;
      sumZ += t.z;
    }

    const n = this.blocks.length;
    const cx = sumX / n;
    const cy = Math.max(0.25, sumY / n);
    const cz = sumZ / n;

    this.comGroup.visible = true;
    this.comSphere.position.set(cx, cy, cz);
    this.comTargetRing.position.set(cx, 0.015, cz);

    const posAttr = this.comLine.geometry.getAttribute(
      'position',
    ) as THREE.BufferAttribute;
    posAttr.setXYZ(0, cx, 0.015, cz);
    posAttr.setXYZ(1, cx, cy, cz);
    posAttr.needsUpdate = true;
    this.comLine.computeLineDistances();
  }

  private getBlueprintProgress(): BlueprintProgress | null {
    if (!this.blueprintSession) return null;
    const s = this.blueprintSession;
    const totalLayers = s.layers.length;
    const currentLayer = s.completed ? totalLayers : s.currentLayerIdx + 1;
    const layer = s.layers[Math.min(s.currentLayerIdx, totalLayers - 1)] ?? [];
    const placedInLayer = layer.filter((x) => x.placed).length;
    const totalInLayer = layer.length;
    let placedTotal = 0;
    let totalBlocks = 0;
    for (const l of s.layers) {
      totalBlocks += l.length;
      placedTotal += l.filter((x) => x.placed).length;
    }

    return {
      active: true,
      title: s.title,
      currentLayer,
      totalLayers,
      placedInLayer,
      totalInLayer,
      placedTotal,
      totalBlocks,
      completed: s.completed,
    };
  }

  private computeStatsSnapshot(): EngineStats {
    const count = this.blocks.length;
    const blueprint = this.getBlueprintProgress();

    if (count === 0) {
      return {
        blockCount: 0,
        maxHeightCm: 0,
        dimensionsCm: { width: 0, depth: 0, height: 0 },
        layerCount: 0,
        stability: this.physicsEnabled ? 'stable' : 'paused',
        avgSpeed: 0,
        centerOfMass: null,
        canUndo: this.undoStack.length > 0,
        canRedo: this.redoStack.length > 0,
        revision: this.revision,
        blueprint,
      };
    }

    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    let maxTopY = 0;
    let speedSum = 0;
    let maxSpeed = 0;
    let sumX = 0;
    let sumY = 0;
    let sumZ = 0;

    const hx = BLOCK_LENGTH / 2;
    const hy = BLOCK_THICKNESS / 2;
    const hz = BLOCK_WIDTH / 2;
    const q = new THREE.Quaternion();
    const ux = new THREE.Vector3();
    const uy = new THREE.Vector3();
    const uz = new THREE.Vector3();

    const yValues: number[] = [];

    for (const b of this.blocks) {
      const t = b.body.translation();
      const r = b.body.rotation();
      const lv = b.body.linvel();
      const av = b.body.angvel();

      sumX += t.x;
      sumY += t.y;
      sumZ += t.z;
      yValues.push(t.y);

      const speed =
        Math.hypot(lv.x, lv.y, lv.z) + Math.hypot(av.x, av.y, av.z) * 0.5;
      speedSum += speed;
      if (speed > maxSpeed) maxSpeed = speed;

      q.set(r.x, r.y, r.z, r.w);
      ux.set(1, 0, 0).applyQuaternion(q);
      uy.set(0, 1, 0).applyQuaternion(q);
      uz.set(0, 0, 1).applyQuaternion(q);

      const halfX = Math.abs(ux.x) * hx + Math.abs(uy.x) * hy + Math.abs(uz.x) * hz;
      const halfY = Math.abs(ux.y) * hx + Math.abs(uy.y) * hy + Math.abs(uz.y) * hz;
      const halfZ = Math.abs(ux.z) * hx + Math.abs(uy.z) * hy + Math.abs(uz.z) * hz;

      if (t.x - halfX < minX) minX = t.x - halfX;
      if (t.x + halfX > maxX) maxX = t.x + halfX;
      if (t.z - halfZ < minZ) minZ = t.z - halfZ;
      if (t.z + halfZ > maxZ) maxZ = t.z + halfZ;
      if (t.y + halfY > maxTopY) maxTopY = t.y + halfY;
    }

    // 고유 층 수 클러스터링 계산
    yValues.sort((a, b) => a - b);
    let layerCount = 0;
    let prevY = -Infinity;
    for (const y of yValues) {
      if (layerCount === 0 || Math.abs(y - prevY) > 0.16) {
        layerCount++;
        prevY = y;
      }
    }

    let stability: StabilityStatus = 'stable';
    if (!this.physicsEnabled) {
      stability = 'paused';
    } else if (maxSpeed >= 1.6) {
      stability = 'collapsing';
    } else if (maxSpeed >= 0.18) {
      stability = 'tilting';
    }

    const round1 = (v: number) => Math.round(v * UNIT_TO_CM * 10) / 10;

    return {
      blockCount: count,
      maxHeightCm: round1(maxTopY),
      dimensionsCm: {
        width: round1(maxX - minX),
        depth: round1(maxZ - minZ),
        height: round1(maxTopY),
      },
      layerCount,
      stability,
      avgSpeed: speedSum / count,
      centerOfMass: {
        x: sumX / count,
        y: sumY / count,
        z: sumZ / count,
      },
      canUndo: this.undoStack.length > 0,
      canRedo: this.redoStack.length > 0,
      revision: this.revision,
      blueprint,
    };
  }

  private emitStats(force: boolean): void {
    if (!force && this.disposed) return;
    this.onStatsChange(this.computeStatsSnapshot());
  }

  public dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.unbindEvents();
    this.editor?.dispose();

    if (this.controls) this.controls.dispose();
    if (this.blockGeometry) this.blockGeometry.dispose();
    if (this.blockEdgesGeometry) this.blockEdgesGeometry.dispose();
    if (this.marbleGeometry) this.marbleGeometry.dispose();
    if (this.marbleMaterial) this.marbleMaterial.dispose();
    if (this.ghostValidMat) this.ghostValidMat.dispose();
    if (this.ghostMagnetMat) this.ghostMagnetMat.dispose();
    if (this.magnetGuide) {
      this.magnetGuide.geometry.dispose();
      (this.magnetGuide.material as THREE.Material).dispose();
    }
    if (this.ghostInvalidMat) this.ghostInvalidMat.dispose();
    if (this.hoverOutlineMat) this.hoverOutlineMat.dispose();
    if (this.blueprintMat) this.blueprintMat.dispose();
    if (this.blueprintEdgeMat) this.blueprintEdgeMat.dispose();
    if (this.lampBulbMat) this.lampBulbMat.dispose();
    if (this.lampLedDiscMat) this.lampLedDiscMat.dispose();
    this.clearDeskPropMeshes();
    if (this.floorMaterial?.map) this.floorMaterial.map.dispose();
    if (this.floorMaterial) this.floorMaterial.dispose();

    if (this.renderer) {
      this.renderer.dispose();
      if (this.renderer.domElement.parentNode) {
        this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
      }
    }

    if (this.eventQueue) this.eventQueue.free();
    if (this.world) this.world.free();
  }
}
