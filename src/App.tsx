import { useCallback, useEffect, useRef, useState } from 'react';
import { KaplaEngine } from './engine/KaplaEngine';
import { KAPLA_PRESETS } from './engine/presets';
import { woodSound } from './engine/sound';
import { TopHud } from './components/TopHud';
import { BottomToolbar } from './components/BottomToolbar';
import { ColorPalette } from './components/ColorPalette';
import { MoodLampPanel } from './components/MoodLampPanel';
import { DeskPropPanel } from './components/DeskPropPanel';
import { LayerInspectBar } from './components/LayerInspectBar';
import { PresetModal } from './components/PresetModal';
import { ClassLoginModal } from './components/ClassLoginModal';
import { GalleryModal } from './components/GalleryModal';
import { HelpModal } from './components/HelpModal';
import {
  countClassCreations,
  getUrlClassCode,
  isSupabaseConfigured,
  saveStudentDraft,
} from './utils/supabaseClient';
import type {
  BlockPose,
  CameraView,
  DeskPropConfig,
  EngineStats,
  MoodLampConfig,
  PresetInfo,
  SelectionInfo,
  SerializedBlock,
  StudentProfile,
  ThemeMode,
  ToolMode,
  UnitMode,
} from './types/kapla';

const YAW_STEPS = [5, 15, 45, 90];
const AUTO_TURN_STEPS = [0, 5, 10, 15];

const INITIAL_STATS: EngineStats = {
  blockCount: 0,
  maxHeightCm: 0,
  dimensionsCm: { width: 0, depth: 0, height: 0 },
  layerCount: 0,
  stability: 'stable',
  avgSpeed: 0,
  centerOfMass: null,
  canUndo: false,
  canRedo: false,
  revision: 0,
  blueprint: null,
};

/**
 * 카프라 아틀리에 v2 메인 애플리케이션 컴포넌트
 * 실제 사이즈(120×24×8mm) 무드등 스케치, LED 시뮬레이션, 청사진 따라 쌓기를 통합합니다.
 */
export function App() {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<KaplaEngine | null>(null);

  const [ready, setReady] = useState(false);
  const [initError, setInitError] = useState<string | null>(null);
  const [stats, setStats] = useState<EngineStats>(INITIAL_STATS);
  const [selection, setSelection] = useState<SelectionInfo>({
    count: 0,
    grouped: false,
    mode: 'transform',
  });

  const [theme, setTheme] = useState<ThemeMode>('light');
  const [unitMode, setUnitMode] = useState<UnitMode>('cm');
  const [muted, setMuted] = useState(false);
  const [toolMode, setToolMode] = useState<ToolMode>('build');
  const [pose, setPose] = useState<BlockPose>('flat');
  const [yawDeg, setYawDeg] = useState(0);
  const [yawStepIdx, setYawStepIdx] = useState(1);
  const [pitchDeg, setPitchDeg] = useState(0);
  const [autoTurnIdx, setAutoTurnIdx] = useState(0);
  const [colorId, setColorId] = useState('natural');
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [physicsEnabled, setPhysicsEnabled] = useState(true);
  const [showCenterOfMass, setShowCenterOfMass] = useState(false);

  // 무드등 LED 스튜디오 상태
  const [moodLampOpen, setMoodLampOpen] = useState(false);
  const [moodLampConfig, setMoodLampConfig] = useState<MoodLampConfig>({
    enabled: false,
    baseType: 'wood80',
    colorPreset: 'warm',
    intensity: 1.35,
    bulbHeightCm: 7,
  });

  // 책상 소품 실측 피팅 가이드 상태
  const [deskPropOpen, setDeskPropOpen] = useState(false);
  const [deskPropConfig, setDeskPropConfig] = useState<DeskPropConfig>({
    type: 'none',
    offsetXCm: 0,
    offsetZCm: 0,
    yawDeg: 0,
  });

  // 층별 설계도 단면 보기 상태
  const [layerInspectActive, setLayerInspectActive] = useState(false);
  const [layerInspectValue, setLayerInspectValue] = useState(1);

  const [presetModalOpen, setPresetModalOpen] = useState(false);
  const [classLoginOpen, setClassLoginOpen] = useState(false);
  const [galleryModalOpen, setGalleryModalOpen] = useState(false);
  const [helpModalOpen, setHelpModalOpen] = useState(false);
  const [studentProfile, setStudentProfile] = useState<StudentProfile | null>(null);
  const [classGalleryCount, setClassGalleryCount] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  const yawStep = YAW_STEPS[yawStepIdx];
  const autoTurnDeg = AUTO_TURN_STEPS[autoTurnIdx];

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // 첫 화면: 팔각 빛틈 무드등 + Ø80mm LED 우드 베이스로 시작
  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;

    const initialPreset = KAPLA_PRESETS[0]; // octagon_lamp
    const engine = new KaplaEngine(
      host,
      (nextStats) => setStats(nextStats),
      initialPreset.blocks,
    );
    engineRef.current = engine;
    engine.setEditListeners(setSelection, setToast);

    engine
      .init()
      .then(() => {
        setReady(true);
      })
      .catch((err) => {
        console.error('카프라 물리 엔진 초기화 실패:', err);
        setInitError(
          '3D WebGL 또는 물리 엔진을 초기화할 수 없습니다. 최신 브라우저에서 다시 시도해 주세요.',
        );
      });

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleSelectTool = useCallback((mode: ToolMode) => {
    setToolMode(mode);
    engineRef.current?.setToolMode(mode);
  }, []);

  const handleSelectPose = useCallback((nextPose: BlockPose) => {
    setPose(nextPose);
    engineRef.current?.setPose(nextPose);
  }, []);

  const handleRotateYaw = useCallback((delta: number) => {
    setYawDeg((prev) => {
      const next = ((prev + delta) % 360 + 360) % 360;
      engineRef.current?.setYawDeg(next);
      return next;
    });
  }, []);

  const handleCycleYawStep = useCallback(() => {
    setYawStepIdx((prev) => (prev + 1) % YAW_STEPS.length);
  }, []);

  const handleCycleAutoTurn = useCallback(() => {
    setAutoTurnIdx((prev) => (prev + 1) % AUTO_TURN_STEPS.length);
  }, []);

  const handleStackAbove = useCallback(() => {
    const ok = engineRef.current?.stackAboveLastBlock(autoTurnDeg);
    if (!ok) {
      showToast('위에 쌓을 수 있는 공간이 없거나 블록이 없습니다.');
    }
  }, [autoTurnDeg, showToast]);

  const handleStartFreeBuild = useCallback(() => {
    setLayerInspectActive(false);
    setToolMode('build');
    engineRef.current?.setToolMode('build');
    setPhysicsEnabled(true);
    engineRef.current?.setPhysicsEnabled(true);

    const offLamp = { ...moodLampConfig, enabled: false, baseType: 'none' as const };
    setMoodLampConfig(offLamp);
    engineRef.current?.setMoodLampConfig(offLamp);

    const offProp: DeskPropConfig = { type: 'none', offsetXCm: 0, offsetZCm: 0, yawDeg: 0 };
    setDeskPropConfig(offProp);
    engineRef.current?.setDeskPropConfig(offProp);

    engineRef.current?.clearAll();
    showToast('빈 작업대에서 자유 건축을 시작하세요! (+1층 B, 자동회전 지원)');
  }, [moodLampConfig, showToast]);

  useEffect(() => {
    if (!ready) return;
    engineRef.current?.setOnBlockPlaced(() => {
      if (autoTurnDeg > 0) {
        handleRotateYaw(autoTurnDeg);
      }
    });
  }, [autoTurnDeg, handleRotateYaw, ready]);

  const handleChangePitch = useCallback((nextDeg: number) => {
    const clamped = Math.max(-60, Math.min(60, nextDeg));
    setPitchDeg(clamped);
    engineRef.current?.setPitchDeg(clamped);
  }, []);

  const handleSelectColor = useCallback((id: string) => {
    setColorId(id);
    engineRef.current?.setColorId(id);
    engineRef.current?.edit?.recolor(id);
  }, []);

  const handleToggleSnap = useCallback(() => {
    setSnapEnabled((prev) => {
      const next = !prev;
      engineRef.current?.setSnapEnabled(next);
      return next;
    });
  }, []);

  const handleTogglePhysics = useCallback(() => {
    setPhysicsEnabled((prev) => {
      const next = !prev;
      engineRef.current?.setPhysicsEnabled(next);
      showToast(
        next ? '중력 ON: 구조물의 균형을 시험합니다!' : '설계 중(정지): 중력을 멈추고 자유롭게 배치하세요.',
      );
      return next;
    });
  }, [showToast]);

  const handleToggleCenterOfMass = useCallback(() => {
    setShowCenterOfMass((prev) => {
      const next = !prev;
      engineRef.current?.setShowCenterOfMass(next);
      return next;
    });
  }, []);

  const handleUpdateMoodLamp = useCallback((next: MoodLampConfig) => {
    setMoodLampConfig(next);
    engineRef.current?.setMoodLampConfig(next);
  }, []);

  const handleToggleMoodLampPanel = useCallback(() => {
    setMoodLampOpen((prev) => {
      const next = !prev;
      if (next) setDeskPropOpen(false);
      return next;
    });
  }, []);

  const handleUpdateDeskProp = useCallback((next: DeskPropConfig) => {
    setDeskPropConfig(next);
    engineRef.current?.setDeskPropConfig(next);
  }, []);

  const handleToggleDeskPropPanel = useCallback(() => {
    setDeskPropOpen((prev) => {
      const next = !prev;
      if (next) setMoodLampOpen(false);
      return next;
    });
  }, []);

  const handleToggleLayerInspect = useCallback(() => {
    setLayerInspectActive((prev) => {
      const next = !prev;
      if (next) {
        const initLayer = Math.max(1, stats.layerCount);
        setLayerInspectValue(initLayer);
        engineRef.current?.setLayerInspect(initLayer);
      } else {
        engineRef.current?.setLayerInspect(null);
      }
      return next;
    });
  }, [stats.layerCount]);

  const handleChangeLayerInspect = useCallback((layer: number) => {
    setLayerInspectValue(layer);
    engineRef.current?.setLayerInspect(layer);
  }, []);

  const handleCloseLayerInspect = useCallback(() => {
    setLayerInspectActive(false);
    engineRef.current?.setLayerInspect(null);
  }, []);

  const handleUndo = useCallback(() => {
    setLayerInspectActive(false);
    engineRef.current?.setLayerInspect(null);
    engineRef.current?.undo();
    showToast('직전 상태로 되돌렸습니다.');
  }, [showToast]);

  const handleRedo = useCallback(() => {
    setLayerInspectActive(false);
    engineRef.current?.setLayerInspect(null);
    engineRef.current?.redo();
    showToast('되돌린 작업을 다시 실행했습니다.');
  }, [showToast]);

  const handleEarthquake = useCallback(() => {
    setLayerInspectActive(false);
    engineRef.current?.setLayerInspect(null);
    setPhysicsEnabled(true);
    engineRef.current?.triggerEarthquake('mild');
    showToast('지진 테스트 시작! 구조물이 버틸 수 있을까요?');
  }, [showToast]);

  const handleClearAll = useCallback(() => {
    setLayerInspectActive(false);
    engineRef.current?.clearAll();
    showToast('작업대를 깨끗이 비웠습니다.');
  }, [showToast]);

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: ThemeMode = prev === 'light' ? 'dark' : 'light';
      engineRef.current?.setTheme(next);
      return next;
    });
  }, []);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      woodSound.setMuted(next);
      return next;
    });
  }, []);

  const handleSelectCamera = useCallback((view: CameraView) => {
    engineRef.current?.setCameraView(view);
  }, []);

  const applyPresetAssistProps = useCallback(
    (preset: PresetInfo) => {
      if (preset.lampCompatible && preset.recommendedBase) {
        const nextLamp = {
          ...moodLampConfig,
          baseType: preset.recommendedBase,
        };
        setMoodLampConfig(nextLamp);
        engineRef.current?.setMoodLampConfig(nextLamp);

        const offProp: DeskPropConfig = {
          type: 'none',
          offsetXCm: 0,
          offsetZCm: 0,
          yawDeg: 0,
        };
        setDeskPropConfig(offProp);
        engineRef.current?.setDeskPropConfig(offProp);
      } else if (preset.recommendedDeskProp) {
        const nextLamp = {
          ...moodLampConfig,
          enabled: false,
          baseType: 'none' as const,
        };
        setMoodLampConfig(nextLamp);
        engineRef.current?.setMoodLampConfig(nextLamp);

        const nextProp = { ...preset.recommendedDeskProp };
        setDeskPropConfig(nextProp);
        engineRef.current?.setDeskPropConfig(nextProp);
      } else {
        const offProp: DeskPropConfig = {
          type: 'none',
          offsetXCm: 0,
          offsetZCm: 0,
          yawDeg: 0,
        };
        setDeskPropConfig(offProp);
        engineRef.current?.setDeskPropConfig(offProp);
      }
    },
    [moodLampConfig],
  );

  const handleSelectPreset = useCallback(
    (preset: PresetInfo) => {
      setLayerInspectActive(false);
      setPhysicsEnabled(true);
      engineRef.current?.setPhysicsEnabled(true);
      engineRef.current?.loadBlocks(preset.blocks);
      applyPresetAssistProps(preset);
      showToast(`"${preset.title}" 작품을 불러왔습니다.`);
    },
    [applyPresetAssistProps, showToast],
  );

  const handleStartBlueprint = useCallback(
    (preset: PresetInfo) => {
      setLayerInspectActive(false);
      setToolMode('build');
      engineRef.current?.setToolMode('build');
      setPhysicsEnabled(true);
      engineRef.current?.setPhysicsEnabled(true);
      applyPresetAssistProps(preset);
      engineRef.current?.startBlueprint(preset);
      showToast(`"${preset.title}" 따라 쌓기를 시작합니다! 파란 청사진을 클릭하세요.`);
    },
    [applyPresetAssistProps, showToast],
  );

  const handleLoadRemoteBuild = useCallback(
    (
      blocks: SerializedBlock[],
      nextLamp?: MoodLampConfig,
      nextProp?: DeskPropConfig,
    ) => {
      setLayerInspectActive(false);
      setPhysicsEnabled(true);
      engineRef.current?.setPhysicsEnabled(true);
      engineRef.current?.loadBlocks(blocks);

      if (nextLamp) {
        setMoodLampConfig(nextLamp);
        engineRef.current?.setMoodLampConfig(nextLamp);
      }
      if (nextProp) {
        setDeskPropConfig(nextProp);
        engineRef.current?.setDeskPropConfig(nextProp);
      }
      showToast(`작품(${blocks.length}개 블록)을 불러왔습니다.`);
    },
    [showToast],
  );

  const handleStartCustomBlueprint = useCallback(
    (title: string, blocks: SerializedBlock[]) => {
      setLayerInspectActive(false);
      setToolMode('build');
      engineRef.current?.setToolMode('build');
      setPhysicsEnabled(true);
      engineRef.current?.setPhysicsEnabled(true);
      engineRef.current?.startCustomBlueprint(title, blocks);
      showToast(`"${title}" 따라 쌓기를 시작합니다! 파란 청사진을 클릭하세요.`);
    },
    [showToast],
  );

  // 우리반 전시실 작품 개수 초기 조회
  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    const code = studentProfile?.classCode ?? getUrlClassCode() ?? 'kapla1';
    void countClassCreations(code).then((cnt) => setClassGalleryCount(cnt));
  }, [studentProfile?.classCode]);

  // 우리반 로그인 상태에서 블록 변경 시 3초 디바운스 클라우드 자동 저장
  useEffect(() => {
    if (!ready || !studentProfile || stats.blockCount === 0) return;
    const timer = window.setTimeout(() => {
      const blocks = engineRef.current?.exportBlocks() ?? [];
      if (blocks.length > 0) {
        void saveStudentDraft(
          studentProfile.studentId,
          blocks,
          moodLampConfig,
          deskPropConfig,
        );
      }
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [deskPropConfig, moodLampConfig, ready, stats.blockCount, stats.revision, studentProfile]);

  const handleCaptureSketch = useCallback(() => {
    if (!engineRef.current) return;
    const dataUrl = engineRef.current.captureSketchImage(unitMode);
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `kapla-sketch-${Date.now()}.png`;
    a.click();
    showToast('실측 치수가 담긴 스케치 도면을 PNG로 저장했습니다!');
  }, [showToast, unitMode]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')
      ) {
        return;
      }

      const modalOpen = presetModalOpen || classLoginOpen || galleryModalOpen || helpModalOpen;
      if (!modalOpen && engineRef.current?.handleEditKey(e)) {
        e.preventDefault();
        return;
      }

      if (e.key === 'Escape') {
        setPresetModalOpen(false);
        setClassLoginOpen(false);
        setGalleryModalOpen(false);
        setHelpModalOpen(false);
        setMoodLampOpen(false);
        setDeskPropOpen(false);
        return;
      }

      if (modalOpen) return;

      if (e.ctrlKey || e.metaKey) {
        if (e.code === 'KeyZ' && !e.shiftKey) handleUndo();
        else if (e.code === 'KeyY' || (e.code === 'KeyZ' && e.shiftKey)) handleRedo();
        else if (e.code === 'KeyA') {
          handleSelectTool('select');
          engineRef.current?.edit?.selectAll();
        } else return;
        e.preventDefault();
        return;
      }

      if (e.key === ' ') {
        e.preventDefault();
        handleTogglePhysics();
        return;
      }

      // 선택한 블록이 있으면 회전 키는 그 블록을 돌립니다
      const edit = engineRef.current?.edit;
      const turn = (axis: 'x' | 'y' | 'z', deg: number) => {
        if (!edit?.hasSelection()) return false;
        edit.rotate(axis, deg);
        return true;
      };

      // 한글 입력 상태에서도 동작하도록 자판 위치(code)로 판별합니다
      if (e.key === '1') handleSelectPose('flat');
      else if (e.key === '2') handleSelectPose('edge');
      else if (e.key === '3') handleSelectPose('upright');
      else if (e.code === 'KeyV') handleSelectTool(toolMode === 'select' ? 'build' : 'select');
      else if (e.code === 'KeyQ') {
        if (!turn('y', yawStep)) handleRotateYaw(-yawStep);
      } else if (e.code === 'KeyE') {
        if (!turn('y', -yawStep)) handleRotateYaw(yawStep);
      } else if (e.code === 'KeyR') {
        if (!turn('y', 90)) handleRotateYaw(90);
      } else if (e.code === 'KeyT') {
        if (!turn('x', -15)) handleChangePitch(pitchDeg - 15);
      } else if (e.code === 'KeyG') {
        if (!turn('x', 15)) handleChangePitch(pitchDeg + 15);
      } else if (e.code === 'KeyB') handleStackAbove();
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    classLoginOpen,
    galleryModalOpen,
    helpModalOpen,
    presetModalOpen,
    toolMode,
    handleRedo,
    handleSelectTool,
    handleChangePitch,
    handleRotateYaw,
    handleSelectPose,
    handleStackAbove,
    handleTogglePhysics,
    handleUndo,
    pitchDeg,
    yawStep,
  ]);

  return (
    <div
      data-theme={theme}
      className={`relative h-screen w-screen overflow-hidden ${
        theme === 'dark' || moodLampConfig.enabled
          ? 'dark bg-[#0c0d12]'
          : 'bg-[#f7f1e5]'
      }`}
    >
      {/* 3D Three.js 캔버스 컨테이너 */}
      <div
        ref={canvasHostRef}
        className="h-full w-full cursor-crosshair"
        aria-label="카프라 3D 실측 작업대"
      />

      {!ready && !initError && (
        <div className="pointer-events-none fixed inset-0 z-30 flex items-center justify-center bg-[#f7f1e5]/85 backdrop-blur-xs">
          <div className="rounded-3xl border border-amber-900/15 bg-white px-6 py-4 text-center shadow-xl">
            <p className="font-display text-lg text-stone-800">
              실측 작업대와 무드등 물리 엔진을 준비하는 중...
            </p>
            <p className="mt-1 text-xs text-stone-500">
              120×24×8mm 카프라 블록과 중력 시뮬레이션을 불러오고 있습니다.
            </p>
          </div>
        </div>
      )}

      {initError && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4">
          <div className="max-w-md rounded-3xl bg-white p-6 text-center shadow-2xl">
            <h2 className="font-display text-lg text-rose-600">초기화 오류</h2>
            <p className="mt-2 text-sm text-stone-600">{initError}</p>
          </div>
        </div>
      )}

      <TopHud
        stats={stats}
        theme={theme}
        unitMode={unitMode}
        moodLampEnabled={moodLampConfig.enabled}
        deskPropEnabled={deskPropConfig.type !== 'none'}
        muted={muted}
        studentProfile={studentProfile}
        classGalleryCount={classGalleryCount}
        onToggleUnitMode={() =>
          setUnitMode((u) => (u === 'cm' ? 'mm' : 'cm'))
        }
        onToggleMoodLampPanel={handleToggleMoodLampPanel}
        onToggleDeskPropPanel={handleToggleDeskPropPanel}
        onCaptureSketch={handleCaptureSketch}
        onToggleTheme={handleToggleTheme}
        onToggleMute={handleToggleMute}
        onSelectCamera={handleSelectCamera}
        onOpenPresets={() => setPresetModalOpen(true)}
        onOpenClassLogin={() => setClassLoginOpen(true)}
        onOpenGallery={() => setGalleryModalOpen(true)}
        onOpenHelp={() => setHelpModalOpen(true)}
      />

      <MoodLampPanel
        open={moodLampOpen}
        theme={theme}
        config={moodLampConfig}
        onChange={handleUpdateMoodLamp}
        onClose={() => setMoodLampOpen(false)}
      />

      <DeskPropPanel
        open={deskPropOpen}
        theme={theme}
        moodLampEnabled={moodLampConfig.enabled}
        config={deskPropConfig}
        onChange={handleUpdateDeskProp}
        onClose={() => setDeskPropOpen(false)}
      />

      <LayerInspectBar
        theme={theme}
        moodLampEnabled={moodLampConfig.enabled}
        blueprint={stats.blueprint}
        layerInspectActive={layerInspectActive}
        layerInspectValue={layerInspectValue}
        totalLayers={stats.layerCount}
        onChangeLayerInspect={handleChangeLayerInspect}
        onCloseLayerInspect={handleCloseLayerInspect}
        onCompleteBlueprintLayer={() =>
          engineRef.current?.completeCurrentBlueprintLayer()
        }
        onCancelBlueprint={() => engineRef.current?.cancelBlueprint()}
      />

      <ColorPalette
        theme={theme}
        selectedColorId={colorId}
        onSelectColor={handleSelectColor}
      />

      <BottomToolbar
        theme={theme}
        moodLampEnabled={moodLampConfig.enabled}
        toolMode={toolMode}
        pose={pose}
        yawDeg={yawDeg}
        yawStep={yawStep}
        pitchDeg={pitchDeg}
        autoTurnDeg={autoTurnDeg}
        snapEnabled={snapEnabled}
        physicsEnabled={physicsEnabled}
        showCenterOfMass={showCenterOfMass}
        layerInspectActive={layerInspectActive}
        canUndo={stats.canUndo}
        canRedo={stats.canRedo}
        onRedo={handleRedo}
        selection={selection}
        onEdit={(command) => engineRef.current?.edit?.[command]()}
        blockCount={stats.blockCount}
        onSelectTool={handleSelectTool}
        onSelectPose={handleSelectPose}
        onRotateYaw={handleRotateYaw}
        onCycleYawStep={handleCycleYawStep}
        onChangePitch={handleChangePitch}
        onCycleAutoTurn={handleCycleAutoTurn}
        onStackAbove={handleStackAbove}
        onToggleSnap={handleToggleSnap}
        onTogglePhysics={handleTogglePhysics}
        onToggleCenterOfMass={handleToggleCenterOfMass}
        onToggleLayerInspect={handleToggleLayerInspect}
        onUndo={handleUndo}
        onEarthquake={handleEarthquake}
        onClearAll={handleClearAll}
      />

      {toast && (
        <div className={`pointer-events-none fixed ${toolMode === 'select' || selection.count > 0 ? 'bottom-44' : 'bottom-28'} left-1/2 z-30 -translate-x-1/2 rounded-full border border-amber-500/30 bg-stone-900/90 px-4 py-1.5 text-xs font-medium text-amber-100 shadow-lg backdrop-blur-md`}>
          {toast}
        </div>
      )}

      <PresetModal
        open={presetModalOpen}
        theme={theme}
        onClose={() => setPresetModalOpen(false)}
        onSelectPreset={handleSelectPreset}
        onStartBlueprint={handleStartBlueprint}
        onStartFreeBuild={handleStartFreeBuild}
      />

      <ClassLoginModal
        open={classLoginOpen}
        theme={theme}
        studentProfile={studentProfile}
        currentBlocks={
          classLoginOpen ? (engineRef.current?.exportBlocks() ?? []) : []
        }
        moodLampConfig={moodLampConfig}
        deskPropConfig={deskPropConfig}
        onClose={() => setClassLoginOpen(false)}
        onSetStudentProfile={setStudentProfile}
        onLoadRemoteBuild={handleLoadRemoteBuild}
      />

      <GalleryModal
        open={galleryModalOpen}
        theme={theme}
        studentProfile={studentProfile}
        currentBlocks={
          galleryModalOpen ? (engineRef.current?.exportBlocks() ?? []) : []
        }
        dimensionsText={`${stats.dimensionsCm.width.toFixed(1)}×${stats.dimensionsCm.depth.toFixed(1)}×${stats.dimensionsCm.height.toFixed(1)}cm`}
        moodLampConfig={moodLampConfig}
        deskPropConfig={deskPropConfig}
        onCaptureThumbnail={() =>
          engineRef.current?.captureSquareThumbnail(360) ?? ''
        }
        onClose={() => setGalleryModalOpen(false)}
        onOpenClassLogin={() => setClassLoginOpen(true)}
        onLoadBuild={handleLoadRemoteBuild}
        onStartCustomBlueprint={handleStartCustomBlueprint}
        onUpdateClassCount={setClassGalleryCount}
      />

      <HelpModal
        open={helpModalOpen}
        theme={theme}
        onClose={() => setHelpModalOpen(false)}
      />
    </div>
  );
}

export default App;
