import * as THREE from 'three';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type RAPIER from '@dimforge/rapier3d-compat';
import type { SelectionInfo, SerializedBlock, ToolMode } from '../types/kapla';
import {
  boundsOf,
  dropOffset,
  halfExtents,
  liftToFree,
  mirrorQuaternion,
  type Axis,
  type Box,
} from './boxMath';
import { BLOCK_WIDTH, SNAP_GRID_STEP, UNIT_TO_CM } from './constants';
import { computeMagnetSnap, findMagnetBase } from './magnetSnap';
import { woodSound } from './sound';

/**
 * 팅커캐드식 편집 조작(선택 · 드래그 이동 · 회전 링 · 높이 화살표 · 정렬 · 반전 · 복제 · 그룹)을
 * 담당합니다.
 */

export interface EditableBlock {
  id: string;
  colorId: string;
  groupId?: string;
  mesh: THREE.Mesh;
  body: RAPIER.RigidBody;
}

export interface EditHost {
  container: HTMLElement;
  dom: HTMLCanvasElement;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  blockGeometry: THREE.BufferGeometry;
  blockEdges: THREE.BufferGeometry;
  blocks(): EditableBlock[];
  toolMode(): ToolMode;
  snapEnabled(): boolean;
  physicsEnabled(): boolean;
  snapshot(): SerializedBlock[];
  commit(before: SerializedBlock[]): void;
  spawn(data: SerializedBlock): EditableBlock;
  remove(block: EditableBlock): void;
  repaint(block: EditableBlock, colorId: string): void;
  afterEdit(): void;
  notice(message: string): void;
  selectionChanged(info: SelectionInfo): void;
  focus(center: THREE.Vector3, radius: number): void;
  hidePlacementPreview(): void;
}

type HandleData =
  | { kind: 'rotate'; axis: Axis }
  | { kind: 'lift' }
  | { kind: 'align'; axis: Axis; side: -1 | 0 | 1 }
  | { kind: 'mirror'; axis: Axis };

interface Pose {
  block: EditableBlock;
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
}

type Drag =
  | {
      kind: 'press';
      block: EditableBlock;
      grab: THREE.Vector3;
      startX: number;
      startY: number;
      additive: boolean;
      duplicate: boolean;
    }
  | {
      kind: 'move';
      poses: Pose[];
      before: SerializedBlock[];
      grab: THREE.Vector3;
      height: number;
    }
  | {
      kind: 'rotate';
      axis: Axis;
      poses: Pose[];
      before: SerializedBlock[];
      center: THREE.Vector3;
      startAngle: number;
      turned: number;
    }
  | {
      kind: 'lift';
      poses: Pose[];
      before: SerializedBlock[];
      startY: number;
      unitsPerPixel: number;
    }
  | { kind: 'marquee'; startX: number; startY: number; additive: boolean; box: HTMLDivElement };

const AXIS_VECTORS: Record<Axis, THREE.Vector3> = {
  x: new THREE.Vector3(1, 0, 0),
  y: new THREE.Vector3(0, 1, 0),
  z: new THREE.Vector3(0, 0, 1),
};

const AXIS_COLORS: Record<Axis, string> = { x: '#ef4444', y: '#22c55e', z: '#3b82f6' };

/** 1mm 를 월드 단위로 */
const MM = 1 / (UNIT_TO_CM * 10);

const newGroupId = () => `grp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
const newBlockId = () => `blk_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

export class EditController {
  private selected = new Set<string>();
  private handleMode: 'transform' | 'align' | 'mirror' = 'transform';
  private anchorIds: string[] = [];
  private drag: Drag | null = null;
  private clipboard: SerializedBlock[] = [];
  private lastDuplicate: { sources: SerializedBlock[]; copies: string[] } | null = null;

  private raycaster = new THREE.Raycaster();
  private outlineGroup = new THREE.Group();
  private outlineMat = new THREE.LineBasicMaterial({ color: '#0ea5e9', depthTest: false });
  private anchorMat = new THREE.LineBasicMaterial({ color: '#111827', depthTest: false });
  private gizmo = new THREE.Group();
  private gizmoKey = '';
  private label: HTMLDivElement;
  private lastInfoKey = '';

  private host: EditHost;

  constructor(host: EditHost) {
    this.host = host;
    host.scene.add(this.outlineGroup);
    host.scene.add(this.gizmo);

    host.container.style.position = 'relative';
    this.label = document.createElement('div');
    this.label.style.cssText =
      'position:absolute;display:none;pointer-events:none;z-index:10;padding:2px 8px;border-radius:8px;' +
      'background:rgba(17,24,39,.9);color:#fff;font-size:12px;font-weight:700;white-space:nowrap;';
    host.container.appendChild(this.label);
  }

  public dispose(): void {
    this.endMarquee();
    this.label.remove();
    this.clearGizmo();
    this.outlineMat.dispose();
    this.anchorMat.dispose();
  }

  // ==================== 선택 상태 ====================

  private selectedBlocks(): EditableBlock[] {
    return this.host.blocks().filter((b) => this.selected.has(b.id));
  }

  public hasSelection(): boolean {
    return this.selected.size > 0;
  }

  public selectedIds(): string[] {
    return [...this.selected];
  }

  public isDragging(): boolean {
    return this.drag !== null;
  }

  /** 그룹에 속한 블록이면 그룹 전체 id */
  private unitIds(block: EditableBlock): string[] {
    if (!block.groupId) return [block.id];
    return this.host
      .blocks()
      .filter((b) => b.groupId === block.groupId)
      .map((b) => b.id);
  }

  public setSelection(ids: Iterable<string>): void {
    this.selected = new Set(ids);
    this.handleMode = 'transform';
    this.anchorIds = [];
    this.refresh();
  }

  public clearSelection(): void {
    if (this.drag) this.cancelDrag();
    this.setSelection([]);
  }

  public selectAll(): void {
    this.setSelection(
      this.host
        .blocks()
        .filter((b) => b.mesh.visible)
        .map((b) => b.id),
    );
  }

  private toggleUnit(block: EditableBlock): void {
    const ids = this.unitIds(block);
    const next = new Set(this.selected);
    const all = ids.every((id) => next.has(id));
    for (const id of ids) {
      if (all) next.delete(id);
      else next.add(id);
    }
    this.setSelection(next);
  }

  private info(): SelectionInfo {
    const blocks = this.selectedBlocks();
    return {
      count: blocks.length,
      grouped: blocks.some((b) => !!b.groupId),
      mode: this.handleMode,
    };
  }

  /** 매 프레임 호출: 외곽선과 손잡이가 블록을 따라가게 합니다 */
  public refresh(): void {
    const blocks = this.selectedBlocks();
    if (blocks.length !== this.selected.size) {
      this.selected = new Set(blocks.map((b) => b.id));
    }

    while (this.outlineGroup.children.length < blocks.length) {
      const line = new THREE.LineSegments(this.host.blockEdges, this.outlineMat);
      line.renderOrder = 8;
      this.outlineGroup.add(line);
    }
    this.outlineGroup.children.forEach((child, i) => {
      const line = child as THREE.LineSegments;
      const block = blocks[i];
      line.visible = !!block;
      if (!block) return;
      line.position.copy(block.mesh.position);
      line.quaternion.copy(block.mesh.quaternion);
      line.scale.setScalar(1.012);
      line.material = this.anchorIds.includes(block.id) ? this.anchorMat : this.outlineMat;
    });

    this.updateGizmo(blocks);

    const info = this.info();
    const key = `${info.count}|${info.grouped}|${info.mode}`;
    if (key !== this.lastInfoKey) {
      this.lastInfoKey = key;
      this.host.selectionChanged(info);
    }
  }

  // ==================== 손잡이(회전 링 · 높이 화살표 · 정렬 점 · 반전 화살표) ====================

  private clearGizmo(): void {
    this.gizmo.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
    });
    this.gizmo.clear();
    this.gizmoKey = '';
  }

  private handleMesh(
    geometry: THREE.BufferGeometry,
    color: string,
    data: HandleData,
    opacity = 0.95,
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(
      geometry,
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        depthTest: false,
        depthWrite: false,
      }),
    );
    mesh.renderOrder = 20;
    mesh.userData.handle = data;
    return mesh;
  }

  private updateGizmo(blocks: EditableBlock[]): void {
    const moving = this.drag?.kind === 'move';
    if (blocks.length === 0 || moving) {
      this.gizmo.visible = false;
      return;
    }
    this.gizmo.visible = true;

    const bounds = boundsOf(blocks.map((b) => b.mesh));
    const center = bounds.getCenter(new THREE.Vector3());
    const size = bounds.getSize(new THREE.Vector3());
    // 회전 중에는 링 크기를 고정해서 흔들리지 않게 합니다
    if (this.drag?.kind === 'rotate') return;

    const dist = this.host.camera.position.distanceTo(center);
    const scale = THREE.MathUtils.clamp(dist / 16, 0.6, 2);
    const key = [
      this.handleMode,
      ...[center.x, center.y, center.z, size.x, size.y, size.z, scale].map((v) => v.toFixed(2)),
    ].join('|');
    if (key === this.gizmoKey) return;
    this.clearGizmo();
    this.gizmoKey = key;

    const { min, max } = bounds;

    if (this.handleMode === 'transform') {
      const radius = (a: number, b: number) =>
        THREE.MathUtils.clamp(Math.hypot(a, b) / 2 + 0.2, 1.1, 14);
      const rings: [Axis, number][] = [
        ['y', radius(size.x, size.z)],
        ['x', radius(size.y, size.z)],
        ['z', radius(size.x, size.y)],
      ];
      for (const [axis, r] of rings) {
        const ring = new THREE.Group();
        const visible = this.handleMesh(
          new THREE.TorusGeometry(r, 0.022 * scale, 8, 72),
          AXIS_COLORS[axis],
          { kind: 'rotate', axis },
          0.75,
        );
        // 잡기 쉽도록 보이지 않는 두꺼운 고리를 겹쳐 둡니다
        const hit = this.handleMesh(
          new THREE.TorusGeometry(r, 0.13 * scale, 6, 48),
          AXIS_COLORS[axis],
          { kind: 'rotate', axis },
          0,
        );
        const knob = this.handleMesh(
          new THREE.SphereGeometry(0.13 * scale, 16, 12),
          AXIS_COLORS[axis],
          { kind: 'rotate', axis },
        );
        knob.position.set(r * Math.SQRT1_2, r * Math.SQRT1_2, 0);
        ring.add(visible, hit, knob);
        if (axis === 'y') ring.rotation.x = Math.PI / 2;
        if (axis === 'x') ring.rotation.y = Math.PI / 2;
        ring.position.copy(center);
        this.gizmo.add(ring);
      }

      const cone = this.handleMesh(
        new THREE.ConeGeometry(0.2 * scale, 0.45 * scale, 20),
        '#111827',
        { kind: 'lift' },
      );
      const top = Math.max(size.y / 2 + 0.55, radius(size.x, size.y) + 0.45, radius(size.y, size.z) + 0.45);
      cone.position.set(center.x, center.y + Math.min(top, size.y / 2 + 2.4), center.z);
      this.gizmo.add(cone);
      return;
    }

    if (this.handleMode === 'align') {
      const pick = (axis: Axis, side: -1 | 0 | 1) =>
        side < 0 ? min[axis] : side > 0 ? max[axis] : center[axis];
      for (const side of [-1, 0, 1] as const) {
        const spots: [Axis, THREE.Vector3][] = [
          ['x', new THREE.Vector3(pick('x', side), min.y + 0.05, max.z + 0.5)],
          ['z', new THREE.Vector3(max.x + 0.5, min.y + 0.05, pick('z', side))],
          ['y', new THREE.Vector3(min.x - 0.5, pick('y', side), max.z + 0.5)],
        ];
        for (const [axis, at] of spots) {
          const dot = this.handleMesh(
            new THREE.SphereGeometry(0.14 * scale, 16, 12),
            AXIS_COLORS[axis],
            { kind: 'align', axis, side },
          );
          dot.position.copy(at);
          this.gizmo.add(dot);
        }
      }
      return;
    }

    const arrows: [Axis, THREE.Vector3][] = [
      ['x', new THREE.Vector3(center.x, min.y + 0.1, max.z + 0.8)],
      ['z', new THREE.Vector3(max.x + 0.8, min.y + 0.1, center.z)],
      ['y', new THREE.Vector3(min.x - 0.8, center.y + 0.3, max.z + 0.8)],
    ];
    for (const [axis, at] of arrows) {
      const arrow = new THREE.Group();
      for (const dir of [1, -1]) {
        const head = this.handleMesh(
          new THREE.ConeGeometry(0.17 * scale, 0.34 * scale, 16),
          AXIS_COLORS[axis],
          { kind: 'mirror', axis },
        );
        head.position.y = dir * 0.36 * scale;
        if (dir < 0) head.rotation.z = Math.PI;
        arrow.add(head);
      }
      arrow.add(
        this.handleMesh(
          new THREE.CylinderGeometry(0.05 * scale, 0.05 * scale, 0.5 * scale, 8),
          AXIS_COLORS[axis],
          { kind: 'mirror', axis },
        ),
      );
      if (axis === 'x') arrow.rotation.z = -Math.PI / 2;
      if (axis === 'z') arrow.rotation.x = Math.PI / 2;
      arrow.position.copy(at);
      this.gizmo.add(arrow);
    }
  }

  // ==================== 화면 좌표 도구 ====================

  private setRay(e: { clientX: number; clientY: number }): void {
    const rect = this.host.dom.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.host.camera.updateMatrixWorld();
    this.raycaster.setFromCamera(ndc, this.host.camera);
  }

  private toScreen(point: THREE.Vector3): THREE.Vector2 {
    const rect = this.host.dom.getBoundingClientRect();
    const p = point.clone().project(this.host.camera);
    return new THREE.Vector2(
      rect.left + ((p.x + 1) / 2) * rect.width,
      rect.top + ((1 - p.y) / 2) * rect.height,
    );
  }

  private pickHandle(): HandleData | null {
    if (!this.gizmo.visible) return null;
    this.gizmo.updateMatrixWorld(true);
    const hits = this.raycaster.intersectObject(this.gizmo, true);
    return hits.length > 0 ? (hits[0].object.userData.handle as HandleData) : null;
  }

  private pickBlock(): { block: EditableBlock; point: THREE.Vector3 } | null {
    const visible = this.host.blocks().filter((b) => b.mesh.visible);
    const hits = this.raycaster.intersectObjects(
      visible.map((b) => b.mesh),
      false,
    );
    if (hits.length === 0) return null;
    const block = visible.find((b) => b.mesh === hits[0].object);
    return block ? { block, point: hits[0].point } : null;
  }

  private showLabel(e: PointerEvent, text: string): void {
    const rect = this.host.container.getBoundingClientRect();
    this.label.style.display = 'block';
    this.label.style.left = `${e.clientX - rect.left + 16}px`;
    this.label.style.top = `${e.clientY - rect.top - 28}px`;
    this.label.textContent = text;
  }

  // ==================== 포인터 처리 (true = 이 이벤트를 여기서 처리함) ====================

  public pointerDown(e: PointerEvent): boolean {
    const tool = this.host.toolMode();
    if (e.button !== 0 || !e.isPrimary || (tool !== 'build' && tool !== 'select')) return false;

    this.setRay(e);
    const handle = this.pickHandle();
    if (handle) {
      this.capture(e);
      this.startHandle(handle, e);
      return true;
    }

    const hit = this.pickBlock();
    if (hit) {
      this.capture(e);
      this.drag = {
        kind: 'press',
        block: hit.block,
        grab: hit.point,
        startX: e.clientX,
        startY: e.clientY,
        additive: tool === 'select' && (e.shiftKey || e.ctrlKey || e.metaKey),
        duplicate: e.altKey,
      };
      return true;
    }

    if (tool === 'select') {
      this.capture(e);
      const box = document.createElement('div');
      box.style.cssText =
        'position:absolute;pointer-events:none;z-index:9;border:1.5px dashed #0ea5e9;background:rgba(14,165,233,.12);';
      this.host.container.appendChild(box);
      this.drag = {
        kind: 'marquee',
        startX: e.clientX,
        startY: e.clientY,
        additive: e.shiftKey,
        box,
      };
      return true;
    }

    return false;
  }

  private capture(e: PointerEvent): void {
    this.host.controls.enabled = false;
    try {
      this.host.dom.setPointerCapture(e.pointerId);
    } catch {
      /* 이미 끝난 포인터 */
    }
    this.host.hidePlacementPreview();
  }

  private posesOf(blocks: EditableBlock[]): Pose[] {
    return blocks.map((block) => ({
      block,
      position: block.mesh.position.clone(),
      quaternion: block.mesh.quaternion.clone(),
    }));
  }

  /** 드래그하는 동안에는 선택한 블록을 물리 계산에서 잠시 빼 둡니다 */
  private lock(poses: Pose[]): void {
    for (const p of poses) p.block.body.setEnabled(false);
    for (const b of this.host.blocks()) b.body.wakeUp();
  }

  private unlock(poses: Pose[]): void {
    for (const p of poses) {
      p.block.body.setEnabled(true);
      p.block.body.setLinvel({ x: 0, y: 0, z: 0 }, false);
      p.block.body.setAngvel({ x: 0, y: 0, z: 0 }, false);
    }
    for (const b of this.host.blocks()) b.body.wakeUp();
  }

  private place(block: EditableBlock, position: THREE.Vector3, quaternion: THREE.Quaternion): void {
    block.mesh.position.copy(position);
    block.mesh.quaternion.copy(quaternion);
    block.body.setTranslation({ x: position.x, y: position.y, z: position.z }, false);
    block.body.setRotation(
      { x: quaternion.x, y: quaternion.y, z: quaternion.z, w: quaternion.w },
      false,
    );
    block.body.setLinvel({ x: 0, y: 0, z: 0 }, false);
    block.body.setAngvel({ x: 0, y: 0, z: 0 }, false);
  }

  private obstacles(excluding: Set<string>): Box[] {
    return this.host
      .blocks()
      .filter((b) => !excluding.has(b.id))
      .map((b) => b.mesh);
  }

  /** 주어진 자리에서 겹치면 위로 올려서 내려놓습니다. 올린 높이를 돌려줍니다. */
  private settle(items: Pose[]): number {
    const ids = new Set(items.map((i) => i.block.id));
    const dy = liftToFree(items, this.obstacles(ids));
    for (const item of items) {
      item.position.y += dy;
      this.place(item.block, item.position, item.quaternion);
    }
    return dy;
  }

  private startHandle(handle: HandleData, e: PointerEvent): void {
    if (handle.kind === 'align') {
      this.align(handle.axis, handle.side);
      return;
    }
    if (handle.kind === 'mirror') {
      this.mirror(handle.axis);
      return;
    }

    const blocks = this.selectedBlocks();
    const poses = this.posesOf(blocks);
    const center = boundsOf(poses).getCenter(new THREE.Vector3());
    const before = this.host.snapshot();

    if (handle.kind === 'rotate') {
      const c = this.toScreen(center);
      this.drag = {
        kind: 'rotate',
        axis: handle.axis,
        poses,
        before,
        center,
        startAngle: Math.atan2(c.y - e.clientY, e.clientX - c.x),
        turned: 0,
      };
    } else {
      const dist = this.host.camera.position.distanceTo(center);
      const viewHeight = 2 * dist * Math.tan(THREE.MathUtils.degToRad(this.host.camera.fov / 2));
      this.drag = {
        kind: 'lift',
        poses,
        before,
        startY: e.clientY,
        unitsPerPixel: viewHeight / this.host.dom.clientHeight,
      };
    }
    this.lock(poses);
  }

  private beginMove(press: Extract<Drag, { kind: 'press' }>): void {
    if (!this.selected.has(press.block.id)) {
      const ids = this.unitIds(press.block);
      this.setSelection(press.additive ? [...this.selected, ...ids] : ids);
    }
    const before = this.host.snapshot();
    let blocks = this.selectedBlocks();
    let grabbed = press.block;

    // Alt + 드래그 = 복제해서 끌어내기
    if (press.duplicate) {
      const copies = this.spawnCopies(blocks.map((b) => this.serialize(b)));
      grabbed = copies[blocks.indexOf(press.block)] ?? copies[0];
      blocks = copies;
      this.setSelection(copies.map((b) => b.id));
    }

    const poses = this.posesOf(blocks);
    poses.sort((a, b) => Number(b.block === grabbed) - Number(a.block === grabbed));
    this.drag = { kind: 'move', poses, before, grab: press.grab.clone(), height: 0 };
    this.lock(poses);
  }

  public pointerMove(e: PointerEvent): boolean {
    const drag = this.drag;
    if (!drag) {
      const tool = this.host.toolMode();
      if (tool !== 'build' && tool !== 'select') {
        this.host.dom.style.cursor = '';
        return false;
      }
      if (e.buttons !== 0) return false;
      this.setRay(e);
      const handle = this.pickHandle();
      const overBlock = !handle && !!this.pickBlock();
      this.host.dom.style.cursor = handle
        ? handle.kind === 'lift'
          ? 'ns-resize'
          : 'pointer'
        : overBlock
          ? 'grab'
          : '';
      if (handle) this.host.hidePlacementPreview();
      return !!handle;
    }

    if (drag.kind === 'press') {
      if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 5) this.beginMove(drag);
      return true;
    }

    if (drag.kind === 'marquee') {
      const rect = this.host.container.getBoundingClientRect();
      Object.assign(drag.box.style, {
        left: `${Math.min(drag.startX, e.clientX) - rect.left}px`,
        top: `${Math.min(drag.startY, e.clientY) - rect.top}px`,
        width: `${Math.abs(e.clientX - drag.startX)}px`,
        height: `${Math.abs(e.clientY - drag.startY)}px`,
      });
      return true;
    }

    this.host.dom.style.cursor = drag.kind === 'lift' ? 'ns-resize' : 'grabbing';
    if (drag.kind === 'move') this.dragMove(drag, e);
    else if (drag.kind === 'rotate') this.dragRotate(drag, e);
    else this.dragLift(drag, e);
    return true;
  }

  private dragMove(drag: Extract<Drag, { kind: 'move' }>, e: PointerEvent): void {
    this.setRay(e);
    let result = this.solveMove(drag, e.shiftKey, drag.height);
    if (!result) return;
    // 내려앉거나 올라타서 높이가 달라지면, 그 높이에서 다시 계산해 블록이 마우스를 따라오게 합니다
    if (Math.abs(result.dy - drag.height) > 0.01) {
      const again = this.solveMove(drag, e.shiftKey, result.dy);
      if (again && Math.abs(again.dy - result.dy) <= 0.01) result = again;
    }
    drag.height = result.dy;
    for (const m of result.moved) this.place(m.block, m.position, m.quaternion);

    const mm = (v: number) => Math.round(v / MM);
    this.showLabel(e, `가로 ${mm(result.delta.x)} · 세로 ${mm(result.delta.z)} mm`);
  }

  /** 잡은 점이 height 만큼 오르내렸다고 보고, 마우스 위치에 해당하는 배치를 계산합니다 */
  private solveMove(
    drag: Extract<Drag, { kind: 'move' }>,
    straight: boolean,
    height: number,
  ): { moved: Pose[]; dy: number; delta: THREE.Vector3 } | null {
    const delta = new THREE.Vector3();
    const plane = new THREE.Plane(AXIS_VECTORS.y, -(drag.grab.y + height));
    if (!this.raycaster.ray.intersectPlane(plane, delta)) return null;

    delta.sub(drag.grab);
    delta.y = 0;
    // Shift: 가로나 세로 한 방향으로만 (팅커캐드와 같음)
    if (straight) {
      if (Math.abs(delta.x) > Math.abs(delta.z)) delta.z = 0;
      else delta.x = 0;
    }
    delta.clampLength(0, 30);

    const lead = drag.poses[0];
    const useSnap = this.host.snapEnabled();
    if (useSnap) {
      delta.x = Math.round((lead.position.x + delta.x) / SNAP_GRID_STEP) * SNAP_GRID_STEP - lead.position.x;
      delta.z = Math.round((lead.position.z + delta.z) / SNAP_GRID_STEP) * SNAP_GRID_STEP - lead.position.z;
    }

    const moved: Pose[] = drag.poses.map((p) => ({
      block: p.block,
      position: p.position.clone().add(delta),
      quaternion: p.quaternion.clone(),
    }));
    const ids = new Set(moved.map((m) => m.block.id));
    const others = this.host.blocks().filter((b) => !ids.has(b.id));
    const otherBoxes: Box[] = others.map((b) => b.mesh);

    // 🧲 블록 하나를 옮길 때는 아래 블록의 중앙·끝·1/3 지점에 붙습니다
    if (moved.length === 1 && useSnap && !straight && others.length > 0) {
      const one = moved[0];
      const base = findMagnetBase(
        new THREE.Vector3(one.position.x, 60, one.position.z),
        new THREE.Vector3(0, -1, 0),
        otherBoxes,
        one.quaternion,
      );
      if (base) {
        const magnet = computeMagnetSnap({
          belowPos: otherBoxes[base.index].position,
          belowQuat: otherBoxes[base.index].quaternion,
          ghostQuat: one.quaternion,
          hitPoint: base.hitPoint,
        });
        if (magnet) {
          one.position.x = magnet.position.x;
          one.position.z = magnet.position.z;
          one.quaternion.copy(magnet.quaternion);
        }
      }
    }

    // 중력 ON: 아래에 있는 것 위에 내려앉음 / 설계 모드: 높이를 그대로 유지
    const dy = this.host.physicsEnabled()
      ? dropOffset(moved, otherBoxes)
      : liftToFree(moved, otherBoxes);
    for (const m of moved) m.position.y += dy;
    return { moved, dy, delta };
  }

  private dragRotate(drag: Extract<Drag, { kind: 'rotate' }>, e: PointerEvent): void {
    const c = this.toScreen(drag.center);
    const angle = Math.atan2(c.y - e.clientY, e.clientX - c.x);
    let delta = angle - drag.startAngle;
    delta = Math.atan2(Math.sin(delta), Math.cos(delta));
    // 축이 화면 뒤를 향하면 도는 방향이 반대로 보입니다
    const facing = this.host.camera.position.clone().sub(drag.center).dot(AXIS_VECTORS[drag.axis]);
    if (facing < 0) delta = -delta;

    const step = e.shiftKey ? 45 : e.ctrlKey || e.metaKey ? 1 : 15;
    const deg = Math.round(THREE.MathUtils.radToDeg(delta) / step) * step;
    this.showLabel(e, `${deg}°`);
    if (deg === drag.turned) return;
    drag.turned = deg;
    this.applyRotation(drag.poses, drag.center, drag.axis, deg);
    woodSound.playSnapClick();
  }

  private applyRotation(poses: Pose[], center: THREE.Vector3, axis: Axis, deg: number): number {
    const q = new THREE.Quaternion().setFromAxisAngle(
      AXIS_VECTORS[axis],
      THREE.MathUtils.degToRad(deg),
    );
    return this.settle(
      poses.map((p) => ({
        block: p.block,
        position: p.position.clone().sub(center).applyQuaternion(q).add(center),
        quaternion: q.clone().multiply(p.quaternion),
      })),
    );
  }

  private dragLift(drag: Extract<Drag, { kind: 'lift' }>, e: PointerEvent): void {
    let dy = (drag.startY - e.clientY) * drag.unitsPerPixel;
    const step = e.shiftKey ? MM : SNAP_GRID_STEP;
    dy = Math.round(dy / step) * step;
    const lowest = Math.max(
      ...drag.poses.map((p) => halfExtents(p.quaternion).y + 0.001 - p.position.y),
    );
    dy = Math.max(dy, lowest);
    this.settle(
      drag.poses.map((p) => ({
        block: p.block,
        position: p.position.clone().setY(p.position.y + dy),
        quaternion: p.quaternion,
      })),
    );
    const bottom = Math.min(
      ...drag.poses.map((p) => p.block.mesh.position.y - halfExtents(p.quaternion).y),
    );
    this.showLabel(e, `바닥에서 ${Math.max(0, Math.round(bottom / MM))} mm`);
  }

  public pointerUp(e: PointerEvent): boolean {
    const drag = this.drag;
    if (!drag) return false;
    if (e.button !== 0) return true;
    this.drag = null;
    this.releaseControls(e);

    if (drag.kind === 'press') {
      if (drag.additive) {
        this.toggleUnit(drag.block);
        return true;
      }
      if (this.handleMode === 'align' && this.selected.has(drag.block.id)) {
        this.anchorIds = this.unitIds(drag.block);
        this.host.notice('기준 블록을 정했어요. 점을 누르면 이 블록에 맞춰 정렬해요.');
        this.refresh();
        return true;
      }
      if (this.host.toolMode() === 'select') {
        this.setSelection(this.unitIds(drag.block));
        return true;
      }
      // 쌓기 모드: 선택이 있으면 해제만 하고, 없으면 평소처럼 블록을 쌓습니다
      if (this.hasSelection()) {
        this.clearSelection();
        return true;
      }
      return false;
    }

    if (drag.kind === 'marquee') {
      drag.box.remove();
      const left = Math.min(drag.startX, e.clientX);
      const right = Math.max(drag.startX, e.clientX);
      const top = Math.min(drag.startY, e.clientY);
      const bottom = Math.max(drag.startY, e.clientY);
      const next = new Set(drag.additive ? this.selected : []);
      if (right - left > 5 || bottom - top > 5) {
        for (const block of this.host.blocks()) {
          if (!block.mesh.visible) continue;
          const p = this.toScreen(block.mesh.position);
          if (p.x >= left && p.x <= right && p.y >= top && p.y <= bottom) {
            for (const id of this.unitIds(block)) next.add(id);
          }
        }
      }
      this.setSelection(next);
      return true;
    }

    this.unlock(drag.poses);
    this.host.commit(drag.before);
    this.host.afterEdit();
    woodSound.playPlaceSound();
    this.refresh();
    return true;
  }

  private releaseControls(e?: PointerEvent): void {
    this.host.controls.enabled = true;
    this.label.style.display = 'none';
    this.host.dom.style.cursor = '';
    if (e && this.host.dom.hasPointerCapture(e.pointerId)) {
      this.host.dom.releasePointerCapture(e.pointerId);
    }
  }

  private endMarquee(): void {
    if (this.drag?.kind === 'marquee') this.drag.box.remove();
  }

  /** 드래그를 취소하고 원래 자리로 */
  public cancelDrag(): void {
    const drag = this.drag;
    if (!drag) return;
    this.endMarquee();
    this.drag = null;
    this.releaseControls();
    if (drag.kind === 'move' || drag.kind === 'rotate' || drag.kind === 'lift') {
      const saved = new Map(drag.before.map((d) => [d.id, d]));
      for (const p of drag.poses) {
        const d = saved.get(p.block.id);
        if (!d) {
          this.host.remove(p.block); // Alt-드래그로 만든 복사본
          continue;
        }
        this.place(
          p.block,
          new THREE.Vector3(d.x, d.y, d.z),
          new THREE.Quaternion(d.qx, d.qy, d.qz, d.qw),
        );
      }
      this.unlock(drag.poses.filter((p) => saved.has(p.block.id)));
      this.host.afterEdit();
    }
    this.refresh();
  }

  // ==================== 편집 명령 ====================

  /** 선택한 블록에 변화를 주고 실행 취소 기록까지 남기는 공통 틀 */
  private edit(change: (blocks: EditableBlock[]) => void): boolean {
    const blocks = this.selectedBlocks();
    if (blocks.length === 0 || this.drag) return false;
    const before = this.host.snapshot();
    change(blocks);
    for (const b of this.host.blocks()) b.body.wakeUp();
    this.host.commit(before);
    this.host.afterEdit();
    this.refresh();
    return true;
  }

  public nudge(x: number, y: number, z: number): void {
    this.edit((blocks) => {
      this.settle(
        this.posesOf(blocks).map((p) => ({
          ...p,
          position: p.position.add(new THREE.Vector3(x, y, z)),
        })),
      );
    });
  }

  public rotate(axis: Axis, deg: number): void {
    this.edit((blocks) => {
      const poses = this.posesOf(blocks);
      this.applyRotation(poses, boundsOf(poses).getCenter(new THREE.Vector3()), axis, deg);
      woodSound.playSnapClick();
    });
  }

  /** D: 아래로 떨어뜨려 바닥(또는 아래 블록)에 붙이기 */
  public drop(): void {
    this.edit((blocks) => {
      const poses = this.posesOf(blocks);
      const dy = dropOffset(poses, this.obstacles(new Set(blocks.map((b) => b.id))));
      for (const p of poses) {
        p.position.y += dy;
        this.place(p.block, p.position, p.quaternion);
      }
      woodSound.playPlaceSound();
    });
  }

  public remove(): void {
    const removed = this.edit((blocks) => {
      for (const b of blocks) this.host.remove(b);
      woodSound.playRemoveSound();
    });
    if (removed) this.setSelection([]);
  }

  public recolor(colorId: string): void {
    this.edit((blocks) => {
      for (const b of blocks) this.host.repaint(b, colorId);
    });
  }

  public group(): void {
    if (this.selected.size < 2) {
      this.host.notice('그룹을 만들려면 블록을 2개 이상 선택하세요. (Shift+클릭 또는 드래그)');
      return;
    }
    const id = newGroupId();
    this.edit((blocks) => {
      for (const b of blocks) b.groupId = id;
    });
    this.host.notice(`${this.selected.size}개를 그룹으로 묶었어요. 이제 함께 움직여요.`);
  }

  public ungroup(): void {
    if (!this.selectedBlocks().some((b) => b.groupId)) return;
    this.edit((blocks) => {
      for (const b of blocks) b.groupId = undefined;
    });
    this.host.notice('그룹을 풀었어요.');
  }

  public toggleAlign(): void {
    if (this.selected.size < 2) {
      this.host.notice('정렬하려면 블록을 2개 이상 선택하세요.');
      return;
    }
    this.handleMode = this.handleMode === 'align' ? 'transform' : 'align';
    this.anchorIds = [];
    this.refresh();
  }

  public toggleMirror(): void {
    if (this.selected.size === 0) {
      this.host.notice('반전할 블록을 먼저 선택하세요.');
      return;
    }
    this.handleMode = this.handleMode === 'mirror' ? 'transform' : 'mirror';
    this.anchorIds = [];
    this.refresh();
  }

  /** 정렬: 그룹은 한 덩어리로, 최소(-1)·가운데(0)·최대(1) 면에 맞춥니다 */
  public align(axis: Axis, side: -1 | 0 | 1): void {
    let lifted = false;
    this.edit((blocks) => {
      const units = new Map<string, Pose[]>();
      for (const pose of this.posesOf(blocks)) {
        const key = pose.block.groupId ?? pose.block.id;
        units.set(key, [...(units.get(key) ?? []), pose]);
      }
      const anchor = this.posesOf(blocks.filter((b) => this.anchorIds.includes(b.id)));
      const whole = boundsOf(anchor.length > 0 ? anchor : this.posesOf(blocks));
      const at = (box: THREE.Box3) =>
        side < 0 ? box.min[axis] : side > 0 ? box.max[axis] : (box.min[axis] + box.max[axis]) / 2;
      const target = at(whole);

      const list = [...units.values()].sort((a, b) => boundsOf(a).min.y - boundsOf(b).min.y);
      for (const unit of list) {
        const delta = target - at(boundsOf(unit));
        for (const p of unit) p.position[axis] += delta;
      }

      // 겹치게 된 덩어리는 위로 올려 쌓습니다
      const ids = new Set(blocks.map((b) => b.id));
      const placed: Box[] = this.obstacles(ids);
      for (const unit of list) {
        const dy = liftToFree(unit, placed);
        if (dy > 0.01) lifted = true;
        for (const p of unit) {
          p.position.y += dy;
          this.place(p.block, p.position, p.quaternion);
          placed.push(p);
        }
      }
      woodSound.playSnapClick();
    });
    if (lifted) this.host.notice('겹치는 블록은 위로 올려 쌓았어요.');
  }

  /** 반전: 선택 전체의 가운데를 기준으로 거울처럼 뒤집기 */
  public mirror(axis: Axis): void {
    this.edit((blocks) => {
      const poses = this.posesOf(blocks);
      const center = boundsOf(poses).getCenter(new THREE.Vector3());
      this.settle(
        poses.map((p) => {
          const position = p.position.clone();
          position[axis] = 2 * center[axis] - position[axis];
          return { block: p.block, position, quaternion: mirrorQuaternion(p.quaternion, axis) };
        }),
      );
      woodSound.playSnapClick();
    });
  }

  private serialize(b: EditableBlock): SerializedBlock {
    const p = b.mesh.position;
    const q = b.mesh.quaternion;
    return {
      id: b.id,
      x: p.x,
      y: p.y,
      z: p.z,
      qx: q.x,
      qy: q.y,
      qz: q.z,
      qw: q.w,
      colorId: b.colorId,
      groupId: b.groupId,
    };
  }

  /** 새 id와 새 그룹 id로 블록을 만듭니다 */
  private spawnCopies(data: SerializedBlock[]): EditableBlock[] {
    const groups = new Map<string, string>();
    return data.map((d) => {
      let groupId: string | undefined;
      if (d.groupId) {
        groupId = groups.get(d.groupId) ?? newGroupId();
        groups.set(d.groupId, groupId);
      }
      return this.host.spawn({ ...d, id: newBlockId(), groupId });
    });
  }

  /**
   * Ctrl+D 복제. 복제한 뒤 옮기거나 돌리고 다시 누르면 같은 간격·각도로 반복합니다
   * (팅커캐드의 스마트 복제).
   */
  public duplicate(): void {
    const made: string[] = [];
    let sources: SerializedBlock[] = [];
    const ok = this.edit((blocks) => {
      sources = blocks.map((b) => this.serialize(b));
      const move = new THREE.Vector3();
      const turn = new THREE.Quaternion();
      const poses = this.posesOf(blocks);
      const center = boundsOf(poses).getCenter(new THREE.Vector3());

      const last = this.lastDuplicate;
      if (last && blocks.length === last.copies.length && blocks.every((b, i) => b.id === last.copies[i])) {
        const from = last.sources.map((s) => ({
          block: blocks[0],
          position: new THREE.Vector3(s.x, s.y, s.z),
          quaternion: new THREE.Quaternion(s.qx, s.qy, s.qz, s.qw),
        }));
        move.copy(center).sub(boundsOf(from).getCenter(new THREE.Vector3()));
        turn.copy(poses[0].quaternion).multiply(from[0].quaternion.clone().invert());
      }

      const copies = this.spawnCopies(sources);
      this.settle(
        copies.map((block, i) => ({
          block,
          position: poses[i].position.clone().sub(center).applyQuaternion(turn).add(center).add(move),
          quaternion: turn.clone().multiply(poses[i].quaternion),
        })),
      );
      made.push(...copies.map((c) => c.id));
      woodSound.playPlaceSound();
    });
    if (!ok) return;
    this.lastDuplicate = { sources, copies: made };
    this.setSelection(made);
  }

  public copy(): void {
    const blocks = this.selectedBlocks();
    if (blocks.length === 0) return;
    this.clipboard = blocks.map((b) => this.serialize(b));
    this.host.notice(`${blocks.length}개를 복사했어요. Ctrl+V로 붙여넣으세요.`);
  }

  public paste(): void {
    if (this.clipboard.length === 0 || this.drag) return;
    const before = this.host.snapshot();
    const copies = this.spawnCopies(this.clipboard);
    const poses = this.posesOf(copies);
    // 원본 바로 옆(2cm 앞)에 붙여넣기 — 겹치면 위로 올라갑니다
    for (const p of poses) p.position.z += BLOCK_WIDTH + 0.2;
    this.settle(poses);
    this.clipboard = copies.map((c) => this.serialize(c));
    this.host.commit(before);
    this.host.afterEdit();
    this.setSelection(copies.map((c) => c.id));
    woodSound.playPlaceSound();
  }

  public focusSelection(): void {
    const blocks = this.selectedBlocks();
    const targets = blocks.length > 0 ? blocks : this.host.blocks();
    if (targets.length === 0) return;
    const bounds = boundsOf(targets.map((b) => b.mesh));
    this.host.focus(
      bounds.getCenter(new THREE.Vector3()),
      bounds.getSize(new THREE.Vector3()).length() / 2,
    );
  }

  /** 키보드 단축키. 처리했으면 true */
  public keyDown(e: KeyboardEvent): boolean {
    if (e.key === 'Escape') {
      if (this.drag) {
        this.cancelDrag();
        return true;
      }
      if (this.handleMode !== 'transform') {
        this.handleMode = 'transform';
        this.anchorIds = [];
        this.refresh();
        return true;
      }
      if (this.hasSelection()) {
        this.clearSelection();
        return true;
      }
      return false;
    }
    if (this.drag) return true; // 끄는 중에는 다른 단축키를 막습니다

    const ctrl = e.ctrlKey || e.metaKey;
    // 한글 입력 상태에서도 동작하도록 글자가 아닌 자판 위치(code)를 봅니다
    if (ctrl) {
      if (e.code === 'KeyC' && this.hasSelection()) this.copy();
      else if (e.code === 'KeyV' && this.clipboard.length > 0) this.paste();
      else if (e.code === 'KeyD') this.duplicate();
      else if (e.code === 'KeyG') {
        if (e.shiftKey) this.ungroup();
        else this.group();
      } else if (this.hasSelection() && e.code === 'ArrowUp') this.nudge(0, e.shiftKey ? 10 * MM : MM, 0);
      else if (this.hasSelection() && e.code === 'ArrowDown') this.nudge(0, e.shiftKey ? -10 * MM : -MM, 0);
      else return false;
      return true;
    }

    if (e.code === 'KeyF') {
      this.focusSelection();
      return true;
    }
    if (!this.hasSelection()) return false;

    if (e.code.startsWith('Arrow')) {
      const forward = this.host.camera.getWorldDirection(new THREE.Vector3());
      forward.y = 0;
      // 위에서 내려다볼 때는 화면 위쪽 방향을 앞으로 삼습니다
      if (forward.lengthSq() < 0.01) {
        forward.set(0, 1, 0).applyQuaternion(this.host.camera.quaternion).setY(0);
      }
      const f =
        Math.abs(forward.x) > Math.abs(forward.z)
          ? new THREE.Vector3(Math.sign(forward.x), 0, 0)
          : new THREE.Vector3(0, 0, Math.sign(forward.z));
      const r = new THREE.Vector3(-f.z, 0, f.x);
      const dir =
        e.code === 'ArrowUp'
          ? f
          : e.code === 'ArrowDown'
            ? f.negate()
            : e.code === 'ArrowRight'
              ? r
              : r.negate();
      dir.multiplyScalar(e.shiftKey ? 10 * MM : MM);
      this.nudge(dir.x, 0, dir.z);
    } else if (e.code === 'PageUp') this.nudge(0, 10 * MM, 0);
    else if (e.code === 'PageDown') this.nudge(0, -10 * MM, 0);
    else if (e.code === 'Delete' || e.code === 'Backspace') this.remove();
    else if (e.code === 'KeyD') this.drop();
    else if (e.code === 'KeyL') this.toggleAlign();
    else if (e.code === 'KeyM') this.toggleMirror();
    else return false;
    return true;
  }
}
