import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { THEMES } from '../constants/themes';
import { buildChristmasTreeAssembly } from '../scene/christmasTree';
import type { GestureType, SceneControlBridge, ThemeId } from '../types/tree';

interface ChristmasTreeCanvasProps {
  themeId: ThemeId;
  explosionTarget: number;
  snowEnabled: boolean;
  autoRotate: boolean;
  gestureStateRef: React.MutableRefObject<{
    handDetected: boolean;
    gesture: GestureType;
    handX: number;
    handY: number;
    pinchStrength: number;
  }>;
  bridgeRef: React.MutableRefObject<SceneControlBridge | null>;
}

function detectSoftwareGl(): boolean {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

export function ChristmasTreeCanvas({
  themeId,
  explosionTarget,
  snowEnabled,
  autoRotate,
  gestureStateRef,
  bridgeRef,
}: ChristmasTreeCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);

  // Store reactive props in refs so WebGL lifecycle never tears down on UI updates
  const themeRef = useRef<ThemeId>(themeId);
  const explosionTargetRef = useRef<number>(explosionTarget);
  const snowEnabledRef = useRef<boolean>(snowEnabled);
  const autoRotateRef = useRef<boolean>(autoRotate);
  const applyThemeCallbackRef = useRef<((id: ThemeId) => void) | null>(null);

  useEffect(() => {
    themeRef.current = themeId;
    applyThemeCallbackRef.current?.(themeId);
  }, [themeId]);

  useEffect(() => {
    explosionTargetRef.current = explosionTarget;
  }, [explosionTarget]);

  useEffect(() => {
    snowEnabledRef.current = snowEnabled;
  }, [snowEnabled]);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
  }, [autoRotate]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const pixelRatio = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const initialPalette = THEMES[themeRef.current];
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(initialPalette.skyTop);
    scene.fog = new THREE.FogExp2(initialPalette.fogColor, 0.036);

    // Mandatory studio environment reflection via RoomEnvironment
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // Camera positioned for heroic centered framing of the 6m tall Christmas tree
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 120);
    const defaultCamPos = new THREE.Vector3(0, 3.3, 10.6);
    const defaultTarget = new THREE.Vector3(0, 2.75, 0);
    camera.position.copy(defaultCamPos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(defaultTarget);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 4.6;
    controls.maxDistance = 17.5;
    controls.minPolarAngle = 0.25;
    controls.maxPolarAngle = Math.PI * 0.49;

    // 3-Point Warm/Cool Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x1e1b2e, 0.65);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffe8c2, 1.85);
    keyLight.position.set(6.5, 10.5, 7.0);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 28;
    const d = 6.5;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x60a5fa, 1.15);
    rimLight.position.set(-6.0, 6.0, -7.5);
    scene.add(rimLight);

    // Build Composite 3D Christmas Tree Assembly
    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    const assembly = buildChristmasTreeAssembly(initialPalette, maxAnisotropy, pixelRatio);
    scene.add(assembly.root);

    // Post-processing Bloom on GPU (skipped on software WebGL per skill directives)
    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    if (!isSoftwareGl) {
      composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.72, 0.55, 0.72);
      composer.addPass(bloomPass);
    } else {
      renderer.compile(scene, camera);
    }

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Dynamic animation state
    let currentExplosion = explosionTargetRef.current;
    let pulseY = -3.0;
    let pulseIntensity = 0.0;
    let pulseActive = false;
    let treeSpinAngle = 0;
    let cameraElevationOffset = 0;
    let resettingCamera = false;

    applyThemeCallbackRef.current = (id: ThemeId) => {
      const pal = THEMES[id];
      (scene.background as THREE.Color).set(pal.skyTop);
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.set(pal.fogColor);
      }
      assembly.applyTheme(pal);
    };

    bridgeRef.current = {
      triggerPulse: () => {
        pulseY = 0.2;
        pulseIntensity = 1.4;
        pulseActive = true;
      },
      setExplosionTarget: (val: number) => {
        explosionTargetRef.current = THREE.MathUtils.clamp(val, 0, 1);
      },
      resetCamera: () => {
        resettingCamera = true;
      },
    };

    const onControlsStart = () => {
      resettingCamera = false;
    };
    controls.addEventListener('start', onControlsStart);

    const onContextLost = (e: Event) => {
      e.preventDefault();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (composer) composer.setSize(w, h);
      if (bloomPass) bloomPass.resolution.set(w, h);
    };
    window.addEventListener('resize', onResize);

    // Animation loop with software WebGL afterDraw pacing
    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const delta = Math.min(clock.getDelta(), 0.1);
      const elapsed = clock.getElapsedTime();

      // Smooth exponential damping for Stardust Bloom explosion
      currentExplosion = THREE.MathUtils.damp(
        currentExplosion,
        explosionTargetRef.current,
        4.5,
        delta,
      );

      // Rising Light Pulse wave physics
      if (pulseActive) {
        pulseY += delta * 4.8;
        pulseIntensity = THREE.MathUtils.damp(pulseIntensity, 0, 1.4, delta);
        if (pulseY > 7.2) {
          pulseActive = false;
          pulseIntensity = 0;
          pulseY = -3.0;
        }
      }

      // Hand gesture spatial orbit & tilt
      const gs = gestureStateRef.current;
      if (gs.handDetected) {
        // Horizontal hand movement steers tree spin speed
        const spinVel = Math.abs(gs.handX) > 0.12 ? gs.handX * 2.1 : 0.18;
        treeSpinAngle += delta * spinVel;

        // Vertical hand movement gently tilts camera elevation
        const targetElev = THREE.MathUtils.clamp(gs.handY * 1.8, -1.2, 2.2);
        cameraElevationOffset = THREE.MathUtils.damp(cameraElevationOffset, targetElev, 4.0, delta);
        camera.position.y = THREE.MathUtils.damp(
          camera.position.y,
          defaultCamPos.y + cameraElevationOffset,
          4.0,
          delta,
        );
      } else if (autoRotateRef.current) {
        treeSpinAngle += delta * 0.24;
      }

      assembly.treeGroup.rotation.y = treeSpinAngle;

      // Smooth camera reset when requested
      if (resettingCamera) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, defaultCamPos.x, 5.0, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, defaultCamPos.y, 5.0, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, defaultCamPos.z, 5.0, delta);
        controls.target.lerp(defaultTarget, 1 - Math.exp(-5.0 * delta));
        if (camera.position.distanceTo(defaultCamPos) < 0.04) {
          resettingCamera = false;
        }
      }

      controls.update();
      assembly.update(
        elapsed,
        delta,
        currentExplosion,
        pulseY,
        pulseIntensity,
        snowEnabledRef.current,
      );

      if (composer && !isSoftwareGl) {
        composer.render();
      } else {
        renderer.render(scene, camera);
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      controls.removeEventListener('start', onControlsStart);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      controls.dispose();
      assembly.dispose();
      envTarget.dispose();
      composer?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      bridgeRef.current = null;
      applyThemeCallbackRef.current = null;
    };
  }, [bridgeRef, gestureStateRef]);

  return <div ref={mountRef} className="fixed inset-0 w-full h-full z-0" />;
}
