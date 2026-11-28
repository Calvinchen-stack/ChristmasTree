import * as THREE from 'three';

export interface AuroraMaterial extends THREE.ShaderMaterial {
  uniforms: {
    uTime: { value: number };
    uPrimaryColor: { value: THREE.Color };
    uSecondaryColor: { value: THREE.Color };
    uIntensity: { value: number };
  };
}

export function createAuroraShaderMaterial(
  primaryHex: string,
  secondaryHex: string,
): AuroraMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPrimaryColor: { value: new THREE.Color(primaryHex) },
      uSecondaryColor: { value: new THREE.Color(secondaryHex) },
      uIntensity: { value: 1.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vPos;
      uniform float uTime;

      void main() {
        vUv = uv;
        vec3 pos = position;
        float wave = sin(pos.x * 0.18 + uTime * 0.35) * 1.4
                   + cos(pos.z * 0.22 - uTime * 0.25) * 1.1;
        pos.y += wave * (0.4 + uv.y * 0.8);
        vPos = pos;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      varying vec3 vPos;
      uniform float uTime;
      uniform vec3 uPrimaryColor;
      uniform vec3 uSecondaryColor;
      uniform float uIntensity;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        float n1 = noise(vec2(vUv.x * 8.0 + uTime * 0.08, vUv.y * 2.5 - uTime * 0.04));
        float n2 = noise(vec2(vUv.x * 16.0 - uTime * 0.12, vUv.y * 4.0 + uTime * 0.05));
        float curtain = smoothstep(0.32, 0.85, n1 * 0.65 + n2 * 0.35);

        // Soft vertical fade at top & bottom edges of ribbon
        float verticalMask = sin(vUv.y * 3.14159265);
        verticalMask = pow(max(0.0, verticalMask), 1.35);

        // Horizontal taper at ends
        float edgeMask = smoothstep(0.0, 0.15, vUv.x) * smoothstep(1.0, 0.85, vUv.x);

        vec3 col = mix(uPrimaryColor, uSecondaryColor, smoothstep(0.25, 0.8, vUv.y + (n2 - 0.5) * 0.3));
        float alpha = curtain * verticalMask * edgeMask * 0.42 * uIntensity;

        gl_FragColor = vec4(col * 1.45, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  }) as AuroraMaterial;
}

export interface StardustSystem {
  points: THREE.Points;
  material: THREE.ShaderMaterial & {
    uniforms: {
      uTime: { value: number };
      uExplosion: { value: number };
      uPulseY: { value: number };
      uPulseIntensity: { value: number };
      uPixelRatio: { value: number };
      uColorA: { value: THREE.Color };
      uColorB: { value: THREE.Color };
      uColorC: { value: THREE.Color };
      uSprite: { value: THREE.Texture };
    };
  };
}

/**
 * Creates 4,200 GPU-animated spiral & canopy stardust particles that smoothly morph
 * from a glowing Christmas tree silhouette into a swirling 3D galaxy vortex on open-palm gesture.
 */
export function createStardustPointsSystem(
  spriteTexture: THREE.Texture,
  colorAHex: string,
  colorBHex: string,
  colorCHex: string,
  pixelRatio: number,
): StardustSystem {
  const count = 4200;
  const positions = new Float32Array(count * 3);
  const explodePositions = new Float32Array(count * 3);
  const phases = new Float32Array(count);
  const sizes = new Float32Array(count);
  const colorMix = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    // Normalized height from 0 (base y=0.75) to 1 (tip y=5.75)
    const hNorm = Math.pow(Math.random(), 0.92);
    const y = 0.72 + hNorm * 5.05;
    const maxRadius = (1.0 - hNorm) * 2.05 + 0.08;

    let x = 0;
    let z = 0;

    if (i < count * 0.55) {
      // Double luminous spiral ribbons wrapping the tree
      const strand = i % 2;
      const turns = 6.5;
      const angle = hNorm * Math.PI * 2 * turns + strand * Math.PI + (Math.random() - 0.5) * 0.35;
      const r = maxRadius * (0.94 + (Math.random() - 0.5) * 0.16);
      x = Math.cos(angle) * r;
      z = Math.sin(angle) * r;
      sizes[i] = 16 + Math.random() * 22;
      colorMix[i] = strand === 0 ? 0.1 : 0.55;
    } else {
      // Volumetric inner canopy stardust & outer floating aura
      const angle = Math.random() * Math.PI * 2;
      const r = maxRadius * Math.pow(Math.random(), 0.55) * 1.08;
      x = Math.cos(angle) * r;
      z = Math.sin(angle) * r;
      sizes[i] = 10 + Math.random() * 18;
      colorMix[i] = 0.25 + Math.random() * 0.75;
    }

    positions[i3] = x;
    positions[i3 + 1] = y;
    positions[i3 + 2] = z;

    // Galaxy / nebula target positions when tree explodes via Open Palm
    const galAngle = Math.atan2(z, x) + (1.0 - hNorm) * 2.6 + (Math.random() - 0.5) * 0.9;
    const galRadius = 2.6 + Math.pow(Math.random(), 0.65) * 5.8;
    const galY = 2.8 + (hNorm - 0.45) * 4.4 + (Math.random() - 0.5) * 1.6;
    explodePositions[i3] = Math.cos(galAngle) * galRadius;
    explodePositions[i3 + 1] = galY;
    explodePositions[i3 + 2] = Math.sin(galAngle) * galRadius;

    phases[i] = Math.random() * Math.PI * 2;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aExplodePos', new THREE.BufferAttribute(explodePositions, 3));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('aColorMix', new THREE.BufferAttribute(colorMix, 1));

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uExplosion: { value: 0 },
      uPulseY: { value: -2.0 },
      uPulseIntensity: { value: 0 },
      uPixelRatio: { value: pixelRatio },
      uColorA: { value: new THREE.Color(colorAHex) },
      uColorB: { value: new THREE.Color(colorBHex) },
      uColorC: { value: new THREE.Color(colorCHex) },
      uSprite: { value: spriteTexture },
    },
    vertexShader: `
      attribute vec3 aExplodePos;
      attribute float aPhase;
      attribute float aSize;
      attribute float aColorMix;

      uniform float uTime;
      uniform float uExplosion;
      uniform float uPulseY;
      uniform float uPulseIntensity;
      uniform float uPixelRatio;

      varying float vAlpha;
      varying float vColorMix;
      varying float vPulseBoost;

      void main() {
        // Smooth morph between tree spiral & cosmic nebula
        float t = smoothstep(0.0, 1.0, uExplosion);
        vec3 basePos = mix(position, aExplodePos, t);

        // Swirling vortex rotation during explosion
        float swirlAngle = t * (0.45 * uTime + (4.0 - length(basePos.xz)) * 0.25);
        float c = cos(swirlAngle);
        float s = sin(swirlAngle);
        basePos.xz = mat2(c, -s, s, c) * basePos.xz;

        // Gentle breathing & organic drift
        float drift = sin(uTime * 1.4 + aPhase) * (0.04 + t * 0.16);
        basePos.y += drift;
        basePos.x += cos(uTime * 1.1 + aPhase * 1.7) * (0.02 + t * 0.12);

        // Rising golden light pulse shockwave
        float distToPulse = abs(basePos.y - uPulseY);
        float pulse = exp(-distToPulse * distToPulse * 3.8) * uPulseIntensity;
        vPulseBoost = pulse;

        // Outward radial ripple from pulse wave
        vec2 radialDir = length(basePos.xz) > 0.001 ? normalize(basePos.xz) : vec2(1.0, 0.0);
        basePos.xz += radialDir * pulse * 0.24;

        vec4 mvPosition = modelViewMatrix * vec4(basePos, 1.0);
        gl_Position = projectionMatrix * mvPosition;

        float twinkle = 0.65 + 0.35 * sin(uTime * 2.8 + aPhase * 3.1);
        vAlpha = (0.55 + 0.45 * twinkle) + pulse * 0.7;
        vColorMix = aColorMix;

        float sizeScale = aSize * (0.85 + 0.35 * twinkle + pulse * 0.9) * uPixelRatio;
        gl_PointSize = clamp(sizeScale / max(1.0, -mvPosition.z), 1.5, 42.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uSprite;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      uniform vec3 uColorC;

      varying float vAlpha;
      varying float vColorMix;
      varying float vPulseBoost;

      void main() {
        vec4 tex = texture2D(uSprite, gl_PointCoord);
        if (tex.a < 0.02) discard;

        vec3 col = mix(uColorA, uColorB, smoothstep(0.0, 0.6, vColorMix));
        col = mix(col, uColorC, smoothstep(0.55, 1.0, vColorMix));

        // Bright golden-white core boost on pulse wave
        col = mix(col, vec3(1.0, 0.96, 0.85), clamp(vPulseBoost * 0.85, 0.0, 1.0));

        gl_FragColor = vec4(col * 1.55, tex.a * vAlpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }) as StardustSystem['material'];

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  return { points, material };
}

export interface SnowfallSystem {
  points: THREE.Points;
  material: THREE.ShaderMaterial & {
    uniforms: {
      uTime: { value: number };
      uOpacity: { value: number };
      uPixelRatio: { value: number };
      uSprite: { value: THREE.Texture };
    };
  };
}

/**
 * Creates 1,400 GPU-driven falling snow particles and floating winter sparkles.
 */
export function createSnowfallPointsSystem(
  spriteTexture: THREE.Texture,
  pixelRatio: number,
): SnowfallSystem {
  const count = 1400;
  const positions = new Float32Array(count * 3);
  const speeds = new Float32Array(count);
  const phases = new Float32Array(count);
  const sizes = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const radius = 1.5 + Math.random() * 14.5;
    const angle = Math.random() * Math.PI * 2;
    positions[i3] = Math.cos(angle) * radius;
    positions[i3 + 1] = Math.random() * 12.0;
    positions[i3 + 2] = Math.sin(angle) * radius;

    speeds[i] = 0.35 + Math.random() * 0.85;
    phases[i] = Math.random() * Math.PI * 2;
    sizes[i] = 8 + Math.random() * 16;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 1.0 },
      uPixelRatio: { value: pixelRatio },
      uSprite: { value: spriteTexture },
    },
    vertexShader: `
      attribute float aSpeed;
      attribute float aPhase;
      attribute float aSize;

      uniform float uTime;
      uniform float uPixelRatio;

      varying float vFade;

      void main() {
        vec3 pos = position;
        float heightSpan = 12.0;
        pos.y = mod(pos.y - uTime * aSpeed, heightSpan);
        pos.x += sin(uTime * 0.65 + aPhase) * 0.45;
        pos.z += cos(uTime * 0.55 + aPhase * 1.3) * 0.45;

        // Soft fade near ground and top ceiling
        vFade = smoothstep(0.0, 1.2, pos.y) * smoothstep(12.0, 9.5, pos.y);

        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = clamp((aSize * uPixelRatio) / max(1.0, -mvPosition.z), 1.0, 22.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uSprite;
      uniform float uOpacity;
      varying float vFade;

      void main() {
        vec4 tex = texture2D(uSprite, gl_PointCoord);
        if (tex.a < 0.02) discard;
        gl_FragColor = vec4(vec3(0.88, 0.94, 1.0), tex.a * vFade * 0.68 * uOpacity);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }) as SnowfallSystem['material'];

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  return { points, material };
}
