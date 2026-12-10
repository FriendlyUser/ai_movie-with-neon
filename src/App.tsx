import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FILM_ACTS } from './film/choreography';
import { FilmStage, type CameraMode, type FilmUiSnapshot } from './scene/FilmStage';
import { CinemaDock } from './components/CinemaDock';

const INITIAL_SNAPSHOT: FilmUiSnapshot = {
  time: 0,
  actIndex: 0,
  actTitle: FILM_ACTS[0].title,
  actSubtitle: FILM_ACTS[0].subtitle,
  isPlaying: true,
  fps: 24,
  cameraMode: 'director',
  soundEnabled: false,
};

export function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<FilmStage | null>(null);

  const [snapshot, setSnapshot] = useState<FilmUiSnapshot>(INITIAL_SNAPSHOT);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [letterbox, setLetterbox] = useState(true);
  const [webglError, setWebglError] = useState<string | null>(null);

  // Mount Three.js FilmStage once in an isolated ref container
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    try {
      const stage = new FilmStage(mount, (nextSnap) => {
        setSnapshot(nextSnap);
      });
      stageRef.current = stage;

      // Support optional query params (?t=16 or ?act=3) for direct chapter deep-linking
      const params = new URLSearchParams(window.location.search);
      const tParam = params.get('t');
      const actParam = params.get('act');
      if (tParam && !Number.isNaN(Number(tParam))) {
        stage.seekTo(Number(tParam));
      } else if (actParam) {
        const idx = Math.max(1, Math.min(FILM_ACTS.length, Number(actParam))) - 1;
        stage.seekTo(FILM_ACTS[idx].startTime);
      }

      return () => {
        stage.dispose();
        stageRef.current = null;
      };
    } catch (err) {
      setWebglError(
        err instanceof Error ? err.message : 'WebGL context could not be initialized.'
      );
      return undefined;
    }
  }, []);

  // Keyboard shortcuts for comfortable cinema viewing
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Space') {
        e.preventDefault();
        stageRef.current?.togglePlay();
      } else if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      } else if (e.key === 'b' || e.key === 'B') {
        stageRef.current?.triggerBoing();
      } else if (e.key >= '1' && e.key <= '6') {
        const act = FILM_ACTS[Number(e.key) - 1];
        if (act) {
          stageRef.current?.setCameraMode('director');
          stageRef.current?.seekTo(act.startTime);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleTogglePlay = useCallback(() => {
    stageRef.current?.togglePlay();
  }, []);

  const handleReplay = useCallback(() => {
    stageRef.current?.setCameraMode('director');
    stageRef.current?.seekTo(0);
    stageRef.current?.setPlaying(true);
  }, []);

  const handleSeek = useCallback((seconds: number) => {
    stageRef.current?.seekTo(seconds);
  }, []);

  const handleSelectAct = useCallback((startTime: number) => {
    stageRef.current?.setCameraMode('director');
    stageRef.current?.seekTo(startTime);
  }, []);

  const handleChangeCamera = useCallback((mode: CameraMode) => {
    stageRef.current?.setCameraMode(mode);
  }, []);

  const handleToggleFps = useCallback(() => {
    stageRef.current?.setFps(snapshot.fps === 24 ? 60 : 24);
  }, [snapshot.fps]);

  const handleToggleSound = useCallback(() => {
    stageRef.current?.setSoundEnabled(!snapshot.soundEnabled);
  }, [snapshot.soundEnabled]);

  const handleTriggerBoing = useCallback(() => {
    stageRef.current?.triggerBoing();
  }, []);

  return (
    <main
      className="relative h-screen w-screen overflow-hidden bg-[#f9ead4]"
      data-act={snapshot.actIndex + 1}
      data-playing={snapshot.isPlaying ? 'true' : 'false'}
      data-camera={snapshot.cameraMode}
    >
      {/* Dedicated Isolated WebGL Canvas Mount */}
      <div ref={canvasMountRef} className="absolute inset-0 h-full w-full" />

      {/* Graceful WebGL fallback if unavailable */}
      {webglError && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#f9ead4] p-6">
          <div className="max-w-md rounded-2xl border border-[#3a281c]/15 bg-[#fff9f0] p-6 text-center shadow-lg">
            <h1 className="font-display text-2xl font-bold text-[#3a281c]">Sunny Terrace</h1>
            <p className="mt-2 text-sm text-[#6b4f3d]">
              3D rendering is unavailable in this browser session ({webglError}).
            </p>
          </div>
        </div>
      )}

      {/* Optional Theatrical 2.39:1 Cinemascope Letterbox Bars */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-x-0 top-0 z-10 bg-[#231814] transition-transform duration-300 ease-out ${
          letterbox ? 'h-5 sm:h-7 translate-y-0' : 'h-5 sm:h-7 -translate-y-full'
        }`}
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-x-0 bottom-0 z-10 bg-[#231814] transition-transform duration-300 ease-out ${
          letterbox ? 'h-5 sm:h-7 translate-y-0' : 'h-5 sm:h-7 translate-y-full'
        }`}
      />

      {/* Minimal Top-Left Cinema Title & Current Act Caption (Unboxed Clean Typography) */}
      <header
        className={`pointer-events-none fixed left-5 z-20 max-w-[85vw] transition-all duration-300 ${
          letterbox ? 'top-8 sm:top-10' : 'top-5'
        }`}
      >
        <h1 className="font-display text-xl font-extrabold tracking-tight text-[#332014] [text-shadow:0_1px_12px_rgba(255,248,236,1),0_0_4px_rgba(255,248,236,0.95)] sm:text-2xl">
          Sunny Terrace
        </h1>
        <p
          className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs font-semibold text-[#472f1e] [text-shadow:0_1px_10px_rgba(255,248,236,1),0_0_4px_rgba(255,248,236,0.95)] sm:text-sm"
          data-testid="act-caption"
        >
          <span className="tabular-nums">0{snapshot.actIndex + 1}</span>
          <span aria-hidden="true">·</span>
          <span>{snapshot.actTitle}</span>
          <span className="hidden text-[#5a3d29] sm:inline" aria-hidden="true">
            —
          </span>
          <span className="hidden font-semibold text-[#5a3d29] sm:inline">
            {snapshot.actSubtitle}
          </span>
        </p>
      </header>

      {/* Unified Collapsible Bottom Cinema Dock */}
      <CinemaDock
        snapshot={snapshot}
        collapsed={dockCollapsed}
        letterbox={letterbox}
        onToggleCollapse={() => setDockCollapsed((c) => !c)}
        onTogglePlay={handleTogglePlay}
        onReplay={handleReplay}
        onSeek={handleSeek}
        onSelectAct={handleSelectAct}
        onChangeCamera={handleChangeCamera}
        onToggleFps={handleToggleFps}
        onToggleSound={handleToggleSound}
        onToggleLetterbox={() => setLetterbox((l) => !l)}
        onTriggerBoing={handleTriggerBoing}
      />
    </main>
  );
}

export default App;
