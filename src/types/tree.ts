export type ThemeId = 'classic' | 'aurora' | 'champagne' | 'solstice';

export type GestureType =
  | 'none'
  | 'open_palm'
  | 'closed_fist'
  | 'pinch'
  | 'victory'
  | 'pointing';

export interface ThemePalette {
  id: ThemeId;
  name: string;
  swatch: string;
  skyTop: string;
  fogColor: string;
  foliageBase: string;
  foliageTip: string;
  baubleColors: [string, string, string, string];
  lightColors: [string, string, string];
  starColor: string;
  starEmissive: string;
  auroraPrimary: string;
  auroraSecondary: string;
  garlandColor: string;
  giftColors: [string, string, string];
  ribbonColor: string;
}

export interface HandTrackingState {
  cameraActive: boolean;
  cameraLoading: boolean;
  cameraError: string | null;
  handDetected: boolean;
  gesture: GestureType;
  /** Normalized hand position [-1, 1] for X (horizontal) and Y (vertical) */
  handX: number;
  handY: number;
  /** Pinch closeness 0..1 */
  pinchStrength: number;
}

export interface SceneControlBridge {
  triggerPulse: () => void;
  setExplosionTarget: (value: number) => void;
  resetCamera: () => void;
}
