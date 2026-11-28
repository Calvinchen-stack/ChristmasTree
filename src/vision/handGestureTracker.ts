import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import type { GestureType } from '../types/tree';

export interface HandDetectionFrame {
  detected: boolean;
  gesture: GestureType;
  handX: number; // -1..1 (mirrored so right movement = positive)
  handY: number; // -1..1 (up = positive)
  pinchStrength: number; // 0..1
}

interface Landmark {
  x: number;
  y: number;
  z: number;
}

const HAND_CONNECTIONS: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

function dist2D(a: Landmark, b: Landmark): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

function classifyGesture(landmarks: Landmark[]): {
  gesture: GestureType;
  pinchStrength: number;
  handX: number;
  handY: number;
} {
  const wrist = landmarks[0];
  const thumbTip = landmarks[4];
  const indexMcp = landmarks[5];
  const indexPip = landmarks[6];
  const indexTip = landmarks[8];
  const middleMcp = landmarks[9];
  const middlePip = landmarks[10];
  const middleTip = landmarks[12];
  const ringPip = landmarks[14];
  const ringTip = landmarks[16];
  const pinkyPip = landmarks[18];
  const pinkyTip = landmarks[20];

  // Hand scale normalization based on palm size
  const palmSize = Math.max(0.05, dist2D(wrist, middleMcp));

  const indexExtended = dist2D(wrist, indexTip) > dist2D(wrist, indexPip) * 1.12;
  const middleExtended = dist2D(wrist, middleTip) > dist2D(wrist, middlePip) * 1.12;
  const ringExtended = dist2D(wrist, ringTip) > dist2D(wrist, ringPip) * 1.12;
  const pinkyExtended = dist2D(wrist, pinkyTip) > dist2D(wrist, pinkyPip) * 1.12;
  const thumbExtended = dist2D(indexMcp, thumbTip) > palmSize * 0.52;

  const pinchDist = dist2D(thumbTip, indexTip) / palmSize;
  const pinchStrength = Math.max(0, Math.min(1, 1 - (pinchDist - 0.16) / 0.36));

  const extendedCount =
    (indexExtended ? 1 : 0) +
    (middleExtended ? 1 : 0) +
    (ringExtended ? 1 : 0) +
    (pinkyExtended ? 1 : 0) +
    (thumbExtended ? 1 : 0);

  // Mirrored X so moving hand right on screen moves positive
  const centerX = (wrist.x + middleMcp.x) * 0.5;
  const centerY = (wrist.y + middleMcp.y) * 0.5;
  const handX = (0.5 - centerX) * 2.0;
  const handY = (0.5 - centerY) * 2.0;

  let gesture: GestureType = 'pointing';

  if (pinchDist < 0.34) {
    gesture = 'pinch';
  } else if (extendedCount >= 4 && indexExtended && middleExtended && ringExtended) {
    gesture = 'open_palm';
  } else if (!indexExtended && !middleExtended && !ringExtended && !pinkyExtended) {
    gesture = 'closed_fist';
  } else if (indexExtended && middleExtended && !ringExtended && !pinkyExtended) {
    gesture = 'victory';
  } else if (indexExtended && !ringExtended && !pinkyExtended) {
    gesture = 'pointing';
  } else {
    gesture = extendedCount >= 3 ? 'open_palm' : 'pointing';
  }

  return { gesture, pinchStrength, handX, handY };
}

export class HandGestureTracker {
  private landmarker: HandLandmarker | null = null;
  private initPromise: Promise<void> | null = null;

  public async initialize(): Promise<void> {
    if (this.landmarker) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      const vision = await FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm',
      );
      this.landmarker = await HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath:
            'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
          delegate: 'GPU',
        },
        runningMode: 'VIDEO',
        numHands: 1,
        minHandDetectionConfidence: 0.55,
        minHandPresenceConfidence: 0.55,
        minTrackingConfidence: 0.55,
      });
    })();

    return this.initPromise;
  }

  public detect(
    video: HTMLVideoElement,
    timestampMs: number,
    overlayCanvas?: HTMLCanvasElement | null,
  ): HandDetectionFrame {
    if (!this.landmarker || video.readyState < 2) {
      return {
        detected: false,
        gesture: 'none',
        handX: 0,
        handY: 0,
        pinchStrength: 0,
      };
    }

    const result = this.landmarker.detectForVideo(video, timestampMs);
    const landmarks = result.landmarks?.[0] as Landmark[] | undefined;

    if (overlayCanvas) {
      this.drawOverlay(overlayCanvas, landmarks);
    }

    if (!landmarks || landmarks.length < 21) {
      return {
        detected: false,
        gesture: 'none',
        handX: 0,
        handY: 0,
        pinchStrength: 0,
      };
    }

    const classified = classifyGesture(landmarks);
    return {
      detected: true,
      ...classified,
    };
  }

  private drawOverlay(canvas: HTMLCanvasElement, landmarks?: Landmark[]): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    if (!landmarks || landmarks.length < 21) return;

    ctx.save();
    // Mirror horizontally to match mirrored webcam preview
    ctx.translate(w, 0);
    ctx.scale(-1, 1);

    // Draw bones
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (const [start, end] of HAND_CONNECTIONS) {
      const a = landmarks[start];
      const b = landmarks[end];
      ctx.moveTo(a.x * w, a.y * h);
      ctx.lineTo(b.x * w, b.y * h);
    }
    ctx.stroke();

    // Draw joints
    for (let i = 0; i < landmarks.length; i++) {
      const pt = landmarks[i];
      const isTip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
      ctx.fillStyle = isTip ? '#fef08a' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(pt.x * w, pt.y * h, isTip ? 3.2 : 2.1, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  public dispose(): void {
    if (this.landmarker) {
      this.landmarker.close();
      this.landmarker = null;
    }
    this.initPromise = null;
  }
}
