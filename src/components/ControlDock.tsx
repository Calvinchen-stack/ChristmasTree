import {
  Camera,
  CameraOff,
  ChevronDown,
  ChevronUp,
  Hand,
  HelpCircle,
  RotateCcw,
  Snowflake,
  Sparkles,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { useState } from 'react';
import { GESTURE_LABELS, THEME_ORDER, THEMES } from '../constants/themes';
import type { HandTrackingState, ThemeId } from '../types/tree';

interface ControlDockProps {
  themeId: ThemeId;
  onSelectTheme: (id: ThemeId) => void;
  explosion: number;
  onChangeExplosion: (val: number) => void;
  snowEnabled: boolean;
  onToggleSnow: () => void;
  audioEnabled: boolean;
  onToggleAudio: () => void;
  onTriggerPulse: () => void;
  onResetCamera: () => void;
  handState: HandTrackingState;
  onToggleCamera: () => void;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  overlayCanvasRef: React.RefObject<HTMLCanvasElement | null>;
}

export function ControlDock({
  themeId,
  onSelectTheme,
  explosion,
  onChangeExplosion,
  snowEnabled,
  onToggleSnow,
  audioEnabled,
  onToggleAudio,
  onTriggerPulse,
  onResetCamera,
  handState,
  onToggleCamera,
  videoRef,
  overlayCanvasRef,
}: ControlDockProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [showGuide, setShowGuide] = useState(false);

  const gestureInfo = handState.cameraActive
    ? handState.handDetected
      ? GESTURE_LABELS[handState.gesture]
      : GESTURE_LABELS.none
    : {
        title: '鼠标 / 触控交互',
        hint: '拖拽旋转 · 滚轮缩放 · 开启摄像头即可手势操控',
      };

  return (
    <>
      {/* Minimal Top-Left Header (no pills, no pulsating dots, 100% unobstructed center) */}
      <header className="fixed top-5 left-6 z-20 pointer-events-none select-none">
        <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-50">
          星穹圣诞树
        </h1>
        <p className="mt-1 text-xs sm:text-sm text-slate-400 tracking-wide">
          {gestureInfo.title}
          <span className="mx-2 text-slate-600" aria-hidden="true">·</span>
          <span className="hidden sm:inline text-slate-400/90">{gestureInfo.hint}</span>
        </p>
      </header>

      {/* Camera Feed + Hand Skeleton Preview tucked cleanly above bottom-right of dock only when camera is active */}
      <div
        className={`fixed right-5 bottom-28 z-20 transition-all duration-200 ${
          handState.cameraActive
            ? 'opacity-100 translate-y-0 pointer-events-auto'
            : 'opacity-0 translate-y-4 pointer-events-none'
        }`}
      >
        <div className="relative w-44 h-32 rounded-xl overflow-hidden border border-white/15 bg-[#090e1c] shadow-2xl">
          <video
            ref={videoRef}
            playsInline
            muted
            className="w-full h-full object-cover scale-x-[-1]"
          />
          <canvas
            ref={overlayCanvasRef}
            width={176}
            height={128}
            className="absolute inset-0 w-full h-full pointer-events-none"
          />
          <div className="absolute inset-x-0 bottom-0 px-2.5 py-1 bg-gradient-to-t from-black/85 to-transparent flex items-center justify-between text-[11px] text-slate-200">
            <span className="truncate font-medium">
              {handState.handDetected ? gestureInfo.title.split(' · ')[0] : '请伸出手掌'}
            </span>
          </div>
        </div>
      </div>

      {/* Gesture Guide Popover (anchored cleanly above the dock when toggled) */}
      {showGuide && !collapsed && (
        <div className="fixed bottom-28 left-1/2 -translate-x-1/2 z-30 w-[min(92vw,540px)] rounded-xl border border-white/12 bg-[#080d1b]/95 p-5 shadow-2xl text-slate-200">
          <div className="flex items-center justify-between pb-3 border-b border-white/10">
            <div className="flex items-center gap-2">
              <Hand className="w-4 h-4 text-amber-400" />
              <h2 className="text-sm font-semibold text-slate-100">手势控制指南</h2>
            </div>
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="text-xs text-slate-400 hover:text-slate-100 px-2 py-1 rounded transition-colors cursor-pointer"
            >
              关闭
            </button>
          </div>
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 text-xs">
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-medium text-amber-300 whitespace-nowrap">张开五指</span>
              <span className="text-slate-400 text-right">圣诞树星尘银河绽放</span>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-medium text-amber-300 whitespace-nowrap">握紧拳头</span>
              <span className="text-slate-400 text-right">星尘重新凝聚归位</span>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-medium text-amber-300 whitespace-nowrap">拇指食指捏合</span>
              <span className="text-slate-400 text-right">点燃星光脉冲与铃音</span>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-medium text-amber-300 whitespace-nowrap">比耶手势 ✌️</span>
              <span className="text-slate-400 text-right">切换节日光影主题</span>
            </div>
            <div className="flex items-baseline justify-between gap-2 sm:col-span-2 pt-1 border-t border-white/5">
              <span className="font-medium text-sky-300 whitespace-nowrap">手掌左右/上下移动</span>
              <span className="text-slate-400 text-right">控制树体自旋方向与观赏俯仰角</span>
            </div>
          </div>
        </div>
      )}

      {/* Camera error toast if permission denied or model failed */}
      {handState.cameraError && (
        <div className="fixed top-5 right-5 z-30 max-w-xs rounded-lg border border-rose-500/30 bg-[#1a0b12]/95 px-4 py-2.5 text-xs text-rose-200 shadow-lg">
          {handState.cameraError}
        </div>
      )}

      {/* Unified Collapsible Bottom Control Dock (Zero backdrop-filter over WebGL) */}
      <div
        className={`fixed bottom-4 left-1/2 -translate-x-1/2 z-20 w-[min(94vw,920px)] transition-transform duration-300 ease-out ${
          collapsed ? 'translate-y-[calc(100%-34px)]' : 'translate-y-0'
        }`}
      >
        {/* Collapse / Expand Handle */}
        <div className="flex justify-center mb-1.5">
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            className="flex items-center gap-1.5 px-3 py-1 rounded-t-lg border border-b-0 border-white/12 bg-[#080d1b]/92 text-[11px] font-medium text-slate-300 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            {collapsed ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                <span>展开控制栏</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                <span>收起控制栏</span>
              </>
            )}
          </button>
        </div>

        {/* Main Control Strip */}
        <div className="rounded-xl border border-white/12 bg-[#080d1b]/92 px-3.5 py-2.5 shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Primary Action: Enable/Disable Hand Gesture Camera */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onToggleCamera}
                disabled={handState.cameraLoading}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  handState.cameraActive
                    ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                    : 'bg-white/10 text-slate-100 hover:bg-white/18 border border-white/10'
                }`}
              >
                {handState.cameraActive ? (
                  <CameraOff className="w-3.5 h-3.5" />
                ) : (
                  <Camera className="w-3.5 h-3.5" />
                )}
                <span>
                  {handState.cameraLoading
                    ? '加载手势模型...'
                    : handState.cameraActive
                      ? '关闭手势摄像头'
                      : '开启手势识别'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setShowGuide((v) => !v)}
                aria-label="手势说明"
                title="手势说明"
                className={`p-2 rounded-lg border transition-colors cursor-pointer shrink-0 ${
                  showGuide
                    ? 'bg-white/18 border-amber-400/50 text-amber-300'
                    : 'bg-white/5 border-white/10 text-slate-300 hover:text-white hover:bg-white/12'
                }`}
              >
                <HelpCircle className="w-4 h-4" />
              </button>
            </div>

            {/* Stardust Bloom Slider */}
            <div className="flex items-center gap-2.5 min-w-[165px] flex-1 max-w-[230px]">
              <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="text-xs text-slate-300 whitespace-nowrap shrink-0">星尘绽放</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={explosion}
                onChange={(e) => onChangeExplosion(parseFloat(e.target.value))}
                aria-label="星尘绽放程度"
                className="dock-slider w-full cursor-pointer"
              />
            </div>

            {/* Theme Swatches */}
            <div className="flex items-center gap-1 p-1 rounded-lg bg-white/5 border border-white/8 shrink-0">
              {THEME_ORDER.map((id) => {
                const pal = THEMES[id];
                const active = themeId === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectTheme(id)}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-white/16 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: pal.swatch }}
                    />
                    <span className="hidden md:inline">{pal.name}</span>
                  </button>
                );
              })}
            </div>

            {/* Quick Effects & Audio Toggles */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onTriggerPulse}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-500/15 border border-amber-400/30 text-amber-200 hover:bg-amber-500/25 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>星光脉冲</span>
              </button>

              <button
                type="button"
                onClick={onToggleSnow}
                title={snowEnabled ? '关闭飘雪' : '开启飘雪'}
                aria-label="切换飘雪"
                className={`p-2 rounded-lg border transition-colors cursor-pointer shrink-0 ${
                  snowEnabled
                    ? 'bg-sky-500/18 border-sky-400/40 text-sky-200'
                    : 'bg-white/5 border-white/10 text-slate-400 hover:text-slate-200'
                }`}
              >
                <Snowflake className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={onToggleAudio}
                title={audioEnabled ? '静音铃音' : '开启铃音'}
                aria-label="切换铃音"
                className={`p-2 rounded-lg border transition-colors cursor-pointer shrink-0 ${
                  audioEnabled
                    ? 'bg-white/12 border-white/18 text-slate-100'
                    : 'bg-white/5 border-white/10 text-slate-400 hover:text-slate-200'
                }`}
              >
                {audioEnabled ? (
                  <Volume2 className="w-4 h-4" />
                ) : (
                  <VolumeX className="w-4 h-4" />
                )}
              </button>

              <button
                type="button"
                onClick={onResetCamera}
                title="重置视角"
                aria-label="重置视角"
                className="p-2 rounded-lg bg-white/5 border border-white/10 text-slate-300 hover:text-white hover:bg-white/12 transition-colors cursor-pointer shrink-0"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
