import React from 'react';
import {
  ChevronDown,
  ChevronUp,
  Film,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { FILM_ACTS, FILM_DURATION } from '../film/choreography';
import type { CameraMode, FilmUiSnapshot } from '../scene/FilmStage';

interface CinemaDockProps {
  snapshot: FilmUiSnapshot;
  collapsed: boolean;
  letterbox: boolean;
  onToggleCollapse: () => void;
  onTogglePlay: () => void;
  onReplay: () => void;
  onSeek: (seconds: number) => void;
  onSelectAct: (startTime: number) => void;
  onChangeCamera: (mode: CameraMode) => void;
  onToggleFps: () => void;
  onToggleSound: () => void;
  onToggleLetterbox: () => void;
  onTriggerBoing: () => void;
}

const CAMERA_OPTIONS: { mode: CameraMode; label: string }[] = [
  { mode: 'director', label: 'Director Cut' },
  { mode: 'orbit', label: 'Free Orbit' },
  { mode: 'poko', label: 'Poko' },
  { mode: 'mochi', label: 'Mochi' },
  { mode: 'bloop', label: 'Bloop' },
  { mode: 'diorama', label: 'Island' },
];

function formatTimecode(sec: number): string {
  const clamped = Math.max(0, Math.min(FILM_DURATION, sec));
  const mins = Math.floor(clamped / 60);
  const secs = Math.floor(clamped % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export const CinemaDock: React.FC<CinemaDockProps> = ({
  snapshot,
  collapsed,
  letterbox,
  onToggleCollapse,
  onTogglePlay,
  onReplay,
  onSeek,
  onSelectAct,
  onChangeCamera,
  onToggleFps,
  onToggleSound,
  onToggleLetterbox,
  onTriggerBoing,
}) => {
  return (
    <div
      className={`pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col items-center px-2.5 sm:px-5 transition-all duration-200 ${
        letterbox ? 'pb-6 sm:pb-8' : 'pb-2.5 sm:pb-4'
      }`}
      data-testid="cinema-dock-wrapper"
    >
      {/* Attached Collapse / Expand Tab */}
      <button
        type="button"
        onClick={onToggleCollapse}
        aria-expanded={!collapsed}
        aria-controls="cinema-dock-panel"
        className="pointer-events-auto mb-1 inline-flex items-center gap-1.5 rounded-t-xl rounded-b-lg border border-[#3a281c]/12 bg-[#fff9f0]/95 px-3 py-1 text-xs font-semibold text-[#4e3627] shadow-sm transition-colors hover:bg-[#fff3e2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e0643b] whitespace-nowrap shrink-0"
      >
        {collapsed ? (
          <>
            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Show Controls</span>
          </>
        ) : (
          <>
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Hide Controls</span>
          </>
        )}
      </button>

      {/* Main Collapsible Cinema Dock (Solid warm cream surface, zero backdrop-blur) */}
      <section
        id="cinema-dock-panel"
        aria-label="Film playback and camera controls"
        className={`pointer-events-auto w-full max-w-[1060px] rounded-2xl border border-[#3a281c]/12 bg-[#fff9f0]/96 px-3 py-2.5 sm:px-4 sm:py-3 text-[#3a281c] shadow-[0_14px_34px_rgba(68,42,24,0.16)] transition-all duration-200 ease-out ${
          collapsed
            ? 'pointer-events-none translate-y-[120%] opacity-0 max-h-0 overflow-hidden py-0 border-transparent'
            : 'translate-y-0 opacity-100'
        }`}
      >
        {/* Row 1: Playback transport + Scrubber + Quick Film Toggles */}
        <div className="flex items-center gap-2 sm:gap-3">
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={snapshot.isPlaying ? 'Pause film' : 'Play film'}
              className="inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-xl bg-[#e0643b] text-[#fffaf4] transition-colors hover:bg-[#cc552e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e0643b]"
            >
              {snapshot.isPlaying ? (
                <Pause className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Play className="h-4 w-4 translate-x-0.5" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={onReplay}
              aria-label="Replay from start"
              className="inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-xl bg-[#f3e6d3] text-[#4e3627] transition-colors hover:bg-[#ead8bf] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e0643b]"
            >
              <RotateCcw className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
            </button>
          </div>

          {/* Interactive Timeline Scrubber */}
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <span className="font-mono text-[11px] sm:text-xs font-medium text-[#6e5240] tabular-nums whitespace-nowrap shrink-0">
              {formatTimecode(snapshot.time)}
            </span>
            <input
              type="range"
              min={0}
              max={FILM_DURATION}
              step={0.04}
              value={snapshot.time}
              aria-label="Film timeline scrubber"
              onChange={(e) => onSeek(Number(e.target.value))}
              className="cinema-scrubber w-full"
            />
            <span className="hidden sm:inline font-mono text-xs text-[#8a6d59] tabular-nums whitespace-nowrap shrink-0">
              {formatTimecode(FILM_DURATION)}
            </span>
          </div>

          {/* Right-side Film Controls */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onTriggerBoing}
              className="inline-flex items-center gap-1 rounded-xl bg-[#f7d979] px-2.5 py-1.5 sm:px-3 sm:py-2 text-xs font-bold text-[#4a3016] transition-colors hover:bg-[#f2cc59] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e0643b] whitespace-nowrap shrink-0"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Boing!</span>
            </button>

            <button
              type="button"
              onClick={onToggleFps}
              aria-pressed={snapshot.fps === 24}
              className={`hidden sm:inline-flex items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                snapshot.fps === 24
                  ? 'bg-[#3a281c] text-[#fff8ee]'
                  : 'bg-[#f3e6d3] text-[#4e3627] hover:bg-[#ead8bf]'
              }`}
            >
              <Film className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="tabular-nums">{snapshot.fps} fps</span>
            </button>

            <button
              type="button"
              onClick={onToggleLetterbox}
              aria-pressed={letterbox}
              aria-label={letterbox ? 'Disable cinema letterbox' : 'Enable cinema letterbox'}
              className={`hidden md:inline-flex items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                letterbox
                  ? 'bg-[#3a281c] text-[#fff8ee]'
                  : 'bg-[#f3e6d3] text-[#4e3627] hover:bg-[#ead8bf]'
              }`}
            >
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Scope</span>
            </button>

            <button
              type="button"
              onClick={onToggleSound}
              aria-pressed={snapshot.soundEnabled}
              aria-label={snapshot.soundEnabled ? 'Mute sound' : 'Enable sound'}
              className={`inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-xl transition-colors shrink-0 ${
                snapshot.soundEnabled
                  ? 'bg-[#54a87e] text-white'
                  : 'bg-[#f3e6d3] text-[#4e3627] hover:bg-[#ead8bf]'
              }`}
            >
              {snapshot.soundEnabled ? (
                <Volume2 className="h-4 w-4" aria-hidden="true" />
              ) : (
                <VolumeX className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Hairline Divider */}
        <div className="my-2 h-px w-full bg-[#3a281c]/8" aria-hidden="true" />

        {/* Row 2: 6 Storyboard Chapters + Camera Selector */}
        <div className="flex flex-col gap-1.5 lg:flex-row lg:items-center lg:justify-between">
          {/* 6 Act Chapter Buttons */}
          <div
            role="group"
            aria-label="Story chapters"
            className="flex flex-nowrap items-center gap-1 overflow-x-auto pb-0.5 lg:overflow-visible lg:pb-0"
          >
            {FILM_ACTS.map((act) => {
              const active = snapshot.actIndex === act.index;
              return (
                <button
                  key={act.id}
                  type="button"
                  onClick={() => onSelectAct(act.startTime)}
                  aria-current={active ? 'step' : undefined}
                  className={`rounded-lg px-2 py-1 text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#e0643b] text-[#fffaf4]'
                      : 'bg-[#f5ebd9] text-[#5c4232] hover:bg-[#ecdec5]'
                  }`}
                >
                  {act.index + 1}. {act.shortLabel}
                </button>
              );
            })}
          </div>

          {/* Camera Framing Selector */}
          <div
            role="group"
            aria-label="Camera views"
            className="flex flex-nowrap items-center gap-1 overflow-x-auto rounded-xl bg-[#f3e8d6] p-1 lg:overflow-visible"
          >
            {CAMERA_OPTIONS.map((opt) => {
              const active = snapshot.cameraMode === opt.mode;
              return (
                <button
                  key={opt.mode}
                  type="button"
                  onClick={() => onChangeCamera(opt.mode)}
                  aria-pressed={active}
                  className={`rounded-lg px-2 py-1 text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#fffaf2] text-[#3a281c] shadow-xs'
                      : 'text-[#6c5241] hover:text-[#3a281c]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
};
