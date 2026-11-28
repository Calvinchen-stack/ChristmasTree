/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { holidayAudio } from './audio/holidayChime';
import { ChristmasTreeCanvas } from './components/ChristmasTreeCanvas';
import { ControlDock } from './components/ControlDock';
import { THEME_ORDER } from './constants/themes';
import type {
  GestureType,
  HandTrackingState,
  SceneControlBridge,
  ThemeId,
} from './types/tree';
import { HandGestureTracker } from './vision/handGestureTracker';

export default function App() {
  const [themeId, setThemeId] = useState<ThemeId>('classic');
  const [explosion, setExplosion] = useState<number>(0);
  const [snowEnabled, setSnowEnabled] = useState<boolean>(true);
  const [audioEnabled, setAudioEnabled] = useState<boolean>(true);

  const [handState, setHandState] = useState<HandTrackingState>({
    cameraActive: false,
    cameraLoading: false,
    cameraError: null,
    handDetected: false,
    gesture: 'none',
    handX: 0,
    handY: 0,
    pinchStrength: 0,
  });

  const bridgeRef = useRef<SceneControlBridge | null>(null);
  const gestureStateRef = useRef<{
    handDetected: boolean;
    gesture: GestureType;
    handX: number;
    handY: number;
    pinchStrength: number;
  }>({
    handDetected: false,
    gesture: 'none',
    handX: 0,
    handY: 0,
    pinchStrength: 0,
  });

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const trackerRef = useRef<HandGestureTracker | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const detectRafRef = useRef<number>(0);

  // Cooldown timestamps for discrete gesture actions
  const lastPinchAtRef = useRef<number>(0);
  const lastVictoryAtRef = useRef<number>(0);
  const lastGestureRef = useRef<GestureType>('none');

  const handleSelectTheme = useCallback((id: ThemeId) => {
    setThemeId(id);
    holidayAudio.playThemeSwitch();
  }, []);

  const handleTriggerPulse = useCallback(() => {
    bridgeRef.current?.triggerPulse();
    holidayAudio.playArpeggio();
  }, []);

  const handleChangeExplosion = useCallback((val: number) => {
    setExplosion(val);
    bridgeRef.current?.setExplosionTarget(val);
  }, []);

  const handleToggleAudio = useCallback(() => {
    setAudioEnabled((prev) => {
      const next = !prev;
      holidayAudio.setEnabled(next);
      if (next) holidayAudio.playChime(5);
      return next;
    });
  }, []);

  const stopCamera = useCallback(() => {
    cancelAnimationFrame(detectRafRef.current);
    detectRafRef.current = 0;

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    gestureStateRef.current = {
      handDetected: false,
      gesture: 'none',
      handX: 0,
      handY: 0,
      pinchStrength: 0,
    };
    setHandState((prev) => ({
      ...prev,
      cameraActive: false,
      cameraLoading: false,
      handDetected: false,
      gesture: 'none',
    }));
  }, []);

  const startCamera = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setHandState((prev) => ({
        ...prev,
        cameraError: '当前浏览器不支持摄像头访问，请使用鼠标或触控板交互。',
      }));
      return;
    }

    setHandState((prev) => ({
      ...prev,
      cameraLoading: true,
      cameraError: null,
    }));

    try {
      if (!trackerRef.current) {
        trackerRef.current = new HandGestureTracker();
      }
      await trackerRef.current.initialize();

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
        audio: false,
      });
      streamRef.current = stream;

      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play();
      }

      setHandState((prev) => ({
        ...prev,
        cameraActive: true,
        cameraLoading: false,
        cameraError: null,
      }));

      let lastUiSync = 0;
      const detectLoop = (now: number) => {
        if (!streamRef.current || !videoRef.current || !trackerRef.current) return;

        const frame = trackerRef.current.detect(
          videoRef.current,
          now,
          overlayCanvasRef.current,
        );

        gestureStateRef.current = {
          handDetected: frame.detected,
          gesture: frame.gesture,
          handX: frame.handX,
          handY: frame.handY,
          pinchStrength: frame.pinchStrength,
        };

        if (frame.detected) {
          // Continuous & discrete gesture responses
          if (frame.gesture === 'open_palm') {
            if (lastGestureRef.current !== 'open_palm') {
              holidayAudio.playChime(7, 0.9);
            }
            setExplosion(1);
            bridgeRef.current?.setExplosionTarget(1);
          } else if (frame.gesture === 'closed_fist') {
            if (lastGestureRef.current !== 'closed_fist') {
              holidayAudio.playChime(0, 0.8);
            }
            setExplosion(0);
            bridgeRef.current?.setExplosionTarget(0);
          } else if (frame.gesture === 'pinch') {
            if (now - lastPinchAtRef.current > 850) {
              lastPinchAtRef.current = now;
              bridgeRef.current?.triggerPulse();
              holidayAudio.playArpeggio();
            }
          } else if (frame.gesture === 'victory') {
            if (now - lastVictoryAtRef.current > 1250) {
              lastVictoryAtRef.current = now;
              setThemeId((curr) => {
                const idx = THEME_ORDER.indexOf(curr);
                const next = THEME_ORDER[(idx + 1) % THEME_ORDER.length];
                return next;
              });
              holidayAudio.playThemeSwitch();
            }
          }
          lastGestureRef.current = frame.gesture;
        } else {
          lastGestureRef.current = 'none';
        }

        // Throttle React state sync (~12 Hz) while 3D loop reads ref at 60 FPS
        if (now - lastUiSync > 85) {
          lastUiSync = now;
          setHandState((prev) => {
            if (
              prev.handDetected === frame.detected &&
              prev.gesture === frame.gesture
            ) {
              return prev;
            }
            return {
              ...prev,
              handDetected: frame.detected,
              gesture: frame.gesture,
              handX: frame.handX,
              handY: frame.handY,
              pinchStrength: frame.pinchStrength,
            };
          });
        }

        detectRafRef.current = requestAnimationFrame(detectLoop);
      };

      detectRafRef.current = requestAnimationFrame(detectLoop);
    } catch (err) {
      stopCamera();
      const message =
        err instanceof Error && err.name === 'NotAllowedError'
          ? '未获得摄像头权限，您仍可使用拖拽与下方控制栏畅玩所有特效。'
          : '摄像头或手势模型加载失败，已切换至鼠标交互模式。';
      setHandState((prev) => ({
        ...prev,
        cameraLoading: false,
        cameraActive: false,
        cameraError: message,
      }));
    }
  }, [stopCamera]);

  const handleToggleCamera = useCallback(() => {
    if (handState.cameraActive) {
      stopCamera();
    } else {
      startCamera();
    }
  }, [handState.cameraActive, startCamera, stopCamera]);

  // Keyboard shortcut: Space triggers starlight pulse
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && e.target === document.body) {
        e.preventDefault();
        handleTriggerPulse();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleTriggerPulse]);

  useEffect(() => {
    return () => {
      stopCamera();
      trackerRef.current?.dispose();
    };
  }, [stopCamera]);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#050811]">
      <ChristmasTreeCanvas
        themeId={themeId}
        explosionTarget={explosion}
        snowEnabled={snowEnabled}
        autoRotate={!handState.handDetected}
        gestureStateRef={gestureStateRef}
        bridgeRef={bridgeRef}
      />

      <ControlDock
        themeId={themeId}
        onSelectTheme={handleSelectTheme}
        explosion={explosion}
        onChangeExplosion={handleChangeExplosion}
        snowEnabled={snowEnabled}
        onToggleSnow={() => setSnowEnabled((v) => !v)}
        audioEnabled={audioEnabled}
        onToggleAudio={handleToggleAudio}
        onTriggerPulse={handleTriggerPulse}
        onResetCamera={() => bridgeRef.current?.resetCamera()}
        handState={handState}
        onToggleCamera={handleToggleCamera}
        videoRef={videoRef}
        overlayCanvasRef={overlayCanvasRef}
      />
    </main>
  );
}
