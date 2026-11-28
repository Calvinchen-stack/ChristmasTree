import * as THREE from 'three';
import type { ThemePalette } from '../types/tree';
import {
  createAuroraShaderMaterial,
  createSnowfallPointsSystem,
  createStardustPointsSystem,
  type AuroraMaterial,
  type SnowfallSystem,
  type StardustSystem,
} from './shaders';
import {
  createBarkTexture,
  createContactShadowTexture,
  createGlowSpriteTexture,
  createStageFloorTexture,
} from './textures';

// Pre-allocated zero-GC math helpers for animation loop
const _dummy = new THREE.Object3D();
const _vec3 = new THREE.Vector3();
const _color = new THREE.Color();
const _tmpColorA = new THREE.Color();
const _tmpColorB = new THREE.Color();

interface FrondRecord {
  basePos: THREE.Vector3;
  explodePos: THREE.Vector3;
  baseRot: THREE.Euler;
  baseScale: THREE.Vector3;
  hNorm: number;
  phase: number;
}

interface OrnamentRecord {
  basePos: THREE.Vector3;
  explodePos: THREE.Vector3;
  baseScale: number;
  hNorm: number;
  phase: number;
  paletteIndex: number;
}

export interface ChristmasTreeAssembly {
  root: THREE.Group;
  treeGroup: THREE.Group;
  starGroup: THREE.Group;
  starHaloInner: THREE.Mesh;
  starHaloOuter: THREE.Mesh;
  starLight: THREE.PointLight;
  stardust: StardustSystem;
  snowfall: SnowfallSystem;
  auroras: AuroraMaterial[];
  applyTheme: (palette: ThemePalette) => void;
  update: (
    elapsed: number,
    delta: number,
    explosion: number,
    pulseY: number,
    pulseIntensity: number,
    snowEnabled: boolean,
  ) => void;
  dispose: () => void;
}

function createStarShape(outerRadius: number, innerRadius: number, pointsCount: number): THREE.Shape {
  const shape = new THREE.Shape();
  const totalSteps = pointsCount * 2;
  for (let i = 0; i <= totalSteps; i++) {
    const angle = (i / totalSteps) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 === 0 ? outerRadius : innerRadius;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  return shape;
}

function createGiftBoxGroup(
  width: number,
  height: number,
  depth: number,
  boxMaterial: THREE.MeshStandardMaterial,
  ribbonMaterial: THREE.MeshStandardMaterial,
): THREE.Group {
  const group = new THREE.Group();

  // 1. Box body seated at y = 0
  const body = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), boxMaterial);
  body.position.y = height * 0.5;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // 2. Slightly overhanging lid
  const lidH = Math.max(0.06, height * 0.22);
  const lid = new THREE.Mesh(
    new THREE.BoxGeometry(width * 1.07, lidH, depth * 1.07),
    boxMaterial,
  );
  lid.position.y = height - lidH * 0.35;
  lid.castShadow = true;
  lid.receiveShadow = true;
  group.add(lid);

  // 3. Crossed satin ribbons
  const ribbonThickness = 0.028;
  const ribbon1 = new THREE.Mesh(
    new THREE.BoxGeometry(width * 1.08, height + lidH * 0.3, ribbonThickness),
    ribbonMaterial,
  );
  ribbon1.position.y = (height + lidH * 0.2) * 0.5;
  group.add(ribbon1);

  const ribbon2 = new THREE.Mesh(
    new THREE.BoxGeometry(ribbonThickness, height + lidH * 0.3, depth * 1.08),
    ribbonMaterial,
  );
  ribbon2.position.y = (height + lidH * 0.2) * 0.5;
  group.add(ribbon2);

  // 4. Bow loops on top
  const bowGeo = new THREE.TorusGeometry(width * 0.14, 0.018, 8, 18);
  const bowLeft = new THREE.Mesh(bowGeo, ribbonMaterial);
  bowLeft.position.set(-width * 0.1, height + lidH * 0.35, 0);
  bowLeft.rotation.set(Math.PI * 0.35, 0, Math.PI * 0.22);
  group.add(bowLeft);

  const bowRight = new THREE.Mesh(bowGeo, ribbonMaterial);
  bowRight.position.set(width * 0.1, height + lidH * 0.35, 0);
  bowRight.rotation.set(Math.PI * 0.35, 0, -Math.PI * 0.22);
  group.add(bowRight);

  return group;
}

export function buildChristmasTreeAssembly(
  initialPalette: ThemePalette,
  maxAnisotropy: number,
  pixelRatio: number,
): ChristmasTreeAssembly {
  const disposables: Array<{ dispose: () => void }> = [];
  const root = new THREE.Group();
  const treeGroup = new THREE.Group();
  root.add(treeGroup);

  // --- Procedural Textures ---
  const glowSpriteTex = createGlowSpriteTexture(maxAnisotropy);
  const contactShadowTex = createContactShadowTexture();
  const stageFloorTex = createStageFloorTexture(maxAnisotropy);
  const barkTex = createBarkTexture(maxAnisotropy);
  disposables.push(glowSpriteTex, contactShadowTex, stageFloorTex, barkTex);

  // --- 1. Grounded Winter Stage & Contact Shadow ---
  const stageGeo = new THREE.CylinderGeometry(5.6, 5.9, 0.22, 64);
  const stageMat = new THREE.MeshStandardMaterial({
    map: stageFloorTex,
    roughness: 0.26,
    metalness: 0.35,
  });
  const stageMesh = new THREE.Mesh(stageGeo, stageMat);
  stageMesh.position.y = -0.11;
  stageMesh.receiveShadow = true;
  root.add(stageMesh);
  disposables.push(stageGeo, stageMat);

  // Brass / frost perimeter trim ring around stage
  const trimRingGeo = new THREE.TorusGeometry(5.62, 0.035, 12, 96);
  const trimRingMat = new THREE.MeshStandardMaterial({
    color: 0xd4a373,
    roughness: 0.25,
    metalness: 0.85,
  });
  const trimRing = new THREE.Mesh(trimRingGeo, trimRingMat);
  trimRing.rotation.x = Math.PI / 2;
  trimRing.position.y = 0.0;
  root.add(trimRing);
  disposables.push(trimRingGeo, trimRingMat);

  // Soft radial contact shadow beneath the tree & gifts
  const contactGeo = new THREE.PlaneGeometry(6.8, 6.8);
  const contactMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.72,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const contactShadow = new THREE.Mesh(contactGeo, contactMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.01;
  root.add(contactShadow);
  disposables.push(contactGeo, contactMat);

  // --- 2. Composite Pedestal, Velvet Tree Skirt & Bark Trunk ---
  const pedestalPoints = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(1.15, 0.0),
    new THREE.Vector2(1.05, 0.14),
    new THREE.Vector2(0.62, 0.24),
    new THREE.Vector2(0.45, 0.36),
    new THREE.Vector2(0.0, 0.36),
  ];
  const pedestalGeo = new THREE.LatheGeometry(pedestalPoints, 48);
  const pedestalMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.32,
    metalness: 0.78,
  });
  const pedestalMesh = new THREE.Mesh(pedestalGeo, pedestalMat);
  pedestalMesh.castShadow = true;
  pedestalMesh.receiveShadow = true;
  treeGroup.add(pedestalMesh);
  disposables.push(pedestalGeo, pedestalMat);

  // Velvet tree skirt ring seated on stage
  const skirtPoints = [
    new THREE.Vector2(0.42, 0.02),
    new THREE.Vector2(1.38, 0.04),
    new THREE.Vector2(1.62, 0.02),
    new THREE.Vector2(1.68, 0.0),
    new THREE.Vector2(0.42, 0.0),
  ];
  const skirtGeo = new THREE.LatheGeometry(skirtPoints, 48);
  const skirtMat = new THREE.MeshStandardMaterial({
    color: 0x7f1d1d,
    roughness: 0.88,
    metalness: 0.05,
  });
  const skirtMesh = new THREE.Mesh(skirtGeo, skirtMat);
  skirtMesh.position.y = 0.015;
  skirtMesh.receiveShadow = true;
  treeGroup.add(skirtMesh);
  disposables.push(skirtGeo, skirtMat);

  // Trunk
  const trunkGeo = new THREE.CylinderGeometry(0.14, 0.34, 4.4, 20);
  const trunkMat = new THREE.MeshStandardMaterial({
    map: barkTex,
    roughness: 0.9,
    metalness: 0.02,
  });
  const trunkMesh = new THREE.Mesh(trunkGeo, trunkMat);
  trunkMesh.position.y = 2.4;
  trunkMesh.castShadow = true;
  treeGroup.add(trunkMesh);
  disposables.push(trunkGeo, trunkMat);

  // --- 3. Sculpted Foliage Fronds (InstancedMesh with Wind Sway Shader Extension) ---
  const frondGeo = new THREE.ConeGeometry(0.32, 0.92, 6, 1);
  frondGeo.translate(0, 0.35, 0);
  const frondMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.62,
    metalness: 0.14,
    flatShading: true,
  });

  frondMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = { value: 0 };
    frondMat.userData.shader = shader;
    shader.vertexShader =
      'uniform float uTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        float sway = sin(uTime * 1.4 + position.y * 2.2) * 0.03 * max(0.0, position.y);
        transformed.x += sway;
        transformed.z += cos(uTime * 1.1 + position.x * 2.0) * 0.02 * max(0.0, position.y);
        `,
      );
  };

  const fronds: FrondRecord[] = [];
  const tierCount = 9;
  for (let tier = 0; tier < tierCount; tier++) {
    const tNorm = tier / (tierCount - 1); // 0 bottom .. 1 top
    const tierY = 0.85 + tNorm * 4.55;
    const tierRadius = (1.0 - tNorm * 0.86) * 1.95;
    const countInTier = Math.max(14, Math.round(92 * (1.0 - tNorm * 0.72)));

    for (let i = 0; i < countInTier; i++) {
      const angle = (i / countInTier) * Math.PI * 2 + tier * 0.43 + (Math.random() - 0.5) * 0.22;
      const radialJitter = 0.76 + Math.random() * 0.34;
      const r = tierRadius * radialJitter;
      const y = tierY + (Math.random() - 0.5) * 0.28;

      const basePos = new THREE.Vector3(Math.cos(angle) * r * 0.52, y, Math.sin(angle) * r * 0.52);

      // Outward radial & upward explosion target
      const galAngle = angle + (1.0 - tNorm) * 1.8;
      const galRadius = 2.6 + Math.random() * 4.2;
      const explodePos = new THREE.Vector3(
        Math.cos(galAngle) * galRadius,
        1.2 + tNorm * 4.4 + (Math.random() - 0.5) * 1.8,
        Math.sin(galAngle) * galRadius,
      );

      // Orient frond cone outward and slightly downward like natural spruce boughs
      const tiltOut = 0.92 + (1.0 - tNorm) * 0.36 + (Math.random() - 0.5) * 0.14;
      const baseRot = new THREE.Euler(0, -angle + Math.PI / 2, tiltOut, 'YXZ');

      const s = (0.72 + (1.0 - tNorm) * 0.52) * (0.85 + Math.random() * 0.3);
      const baseScale = new THREE.Vector3(s * 0.95, s * 1.15, s * 0.95);

      fronds.push({
        basePos,
        explodePos,
        baseRot,
        baseScale,
        hNorm: tNorm,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  const frondInstanced = new THREE.InstancedMesh(frondGeo, frondMat, fronds.length);
  frondInstanced.castShadow = true;
  frondInstanced.receiveShadow = true;
  frondInstanced.frustumCulled = false;
  frondInstanced.instanceColor = new THREE.InstancedBufferAttribute(
    new Float32Array(fronds.length * 3),
    3,
  );
  treeGroup.add(frondInstanced);
  disposables.push(frondGeo, frondMat);

  // --- 4. Instanced Glossy Ornaments (Baubles) & Glowing Fairy Light Bulbs ---
  const baubleGeo = new THREE.SphereGeometry(0.095, 18, 18);
  const baubleMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.14,
    metalness: 0.88,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });

  const baubles: OrnamentRecord[] = [];
  const baubleCount = 136;
  for (let i = 0; i < baubleCount; i++) {
    const hNorm = Math.pow(i / baubleCount, 0.88) * 0.92;
    const y = 0.92 + hNorm * 4.55;
    const r = ((1.0 - hNorm) * 1.98 + 0.16) * (0.9 + Math.random() * 0.16);
    const angle = i * 2.3999632 + Math.random() * 0.25; // Golden angle distribution

    const basePos = new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r);
    const explodePos = new THREE.Vector3(
      Math.cos(angle + 1.4) * (3.2 + Math.random() * 4.6),
      1.0 + hNorm * 4.8 + (Math.random() - 0.5) * 1.6,
      Math.sin(angle + 1.4) * (3.2 + Math.random() * 4.6),
    );

    baubles.push({
      basePos,
      explodePos,
      baseScale: 0.78 + Math.random() * 0.55,
      hNorm,
      phase: Math.random() * Math.PI * 2,
      paletteIndex: i % 4,
    });
  }

  const baubleInstanced = new THREE.InstancedMesh(baubleGeo, baubleMat, baubles.length);
  baubleInstanced.castShadow = true;
  baubleInstanced.frustumCulled = false;
  baubleInstanced.instanceColor = new THREE.InstancedBufferAttribute(
    new Float32Array(baubles.length * 3),
    3,
  );
  treeGroup.add(baubleInstanced);
  disposables.push(baubleGeo, baubleMat);

  // Glowing Fairy Lights (emissive orbs triggering Bloom)
  const lightGeo = new THREE.SphereGeometry(0.052, 12, 12);
  const lightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xffffff,
    emissiveIntensity: 2.2,
    roughness: 0.2,
    metalness: 0.1,
    toneMapped: false,
  });

  const fairyLights: OrnamentRecord[] = [];
  const lightCount = 110;
  for (let i = 0; i < lightCount; i++) {
    const hNorm = (i / lightCount) * 0.95;
    const y = 0.85 + hNorm * 4.75;
    const r = (1.0 - hNorm) * 2.02 + 0.14;
    const angle = hNorm * Math.PI * 2 * 6.0 + (i % 2) * Math.PI;

    const basePos = new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r);
    const explodePos = new THREE.Vector3(
      Math.cos(angle + 2.2) * (2.8 + Math.random() * 5.0),
      0.9 + hNorm * 5.2 + (Math.random() - 0.5) * 1.8,
      Math.sin(angle + 2.2) * (2.8 + Math.random() * 5.0),
    );

    fairyLights.push({
      basePos,
      explodePos,
      baseScale: 0.8 + Math.random() * 0.45,
      hNorm,
      phase: Math.random() * Math.PI * 2,
      paletteIndex: i % 3,
    });
  }

  const lightInstanced = new THREE.InstancedMesh(lightGeo, lightMat, fairyLights.length);
  lightInstanced.frustumCulled = false;
  lightInstanced.instanceColor = new THREE.InstancedBufferAttribute(
    new Float32Array(fairyLights.length * 3),
    3,
  );
  treeGroup.add(lightInstanced);
  disposables.push(lightGeo, lightMat);

  // --- 5. Spiral Metallic Garland Ribbon ---
  const garlandPoints: THREE.Vector3[] = [];
  const garlandSteps = 140;
  for (let i = 0; i <= garlandSteps; i++) {
    const t = i / garlandSteps;
    const y = 0.88 + t * 4.68;
    const r = (1.0 - t) * 2.04 + 0.16;
    const angle = t * Math.PI * 2 * 5.2;
    garlandPoints.push(new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r));
  }
  const garlandCurve = new THREE.CatmullRomCurve3(garlandPoints);
  const garlandGeo = new THREE.TubeGeometry(garlandCurve, 180, 0.022, 8, false);
  const garlandMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(initialPalette.garlandColor),
    emissive: new THREE.Color(initialPalette.garlandColor),
    emissiveIntensity: 0.35,
    roughness: 0.22,
    metalness: 0.92,
  });
  const garlandMesh = new THREE.Mesh(garlandGeo, garlandMat);
  treeGroup.add(garlandMesh);
  disposables.push(garlandGeo, garlandMat);

  // --- 6. Multi-Part Beveled 3D Star Topper ---
  const starGroup = new THREE.Group();
  starGroup.position.set(0, 5.88, 0);
  treeGroup.add(starGroup);

  const starShape = createStarShape(0.46, 0.19, 5);
  const starGeo = new THREE.ExtrudeGeometry(starShape, {
    depth: 0.11,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.035,
    bevelSegments: 3,
  });
  starGeo.center();
  const starMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(initialPalette.starColor),
    emissive: new THREE.Color(initialPalette.starEmissive),
    emissiveIntensity: 1.45,
    roughness: 0.14,
    metalness: 0.92,
    clearcoat: 1.0,
    toneMapped: false,
  });
  const starMesh = new THREE.Mesh(starGeo, starMat);
  starGroup.add(starMesh);
  disposables.push(starGeo, starMat);

  // Inner crystalline gem core
  const gemGeo = new THREE.OctahedronGeometry(0.14, 0);
  const gemMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: new THREE.Color(initialPalette.starEmissive),
    emissiveIntensity: 2.4,
    roughness: 0.1,
    metalness: 0.4,
    toneMapped: false,
  });
  const gemMesh = new THREE.Mesh(gemGeo, gemMat);
  gemMesh.position.z = 0.08;
  starGroup.add(gemMesh);
  disposables.push(gemGeo, gemMat);

  // Dual orbital halo rings around the star
  const haloInnerGeo = new THREE.TorusGeometry(0.56, 0.013, 8, 48);
  const haloMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(initialPalette.starColor),
    emissive: new THREE.Color(initialPalette.starEmissive),
    emissiveIntensity: 1.2,
    roughness: 0.2,
    metalness: 0.9,
  });
  const starHaloInner = new THREE.Mesh(haloInnerGeo, haloMat);
  starGroup.add(starHaloInner);

  const haloOuterGeo = new THREE.TorusGeometry(0.72, 0.01, 8, 56);
  const starHaloOuter = new THREE.Mesh(haloOuterGeo, haloMat);
  starGroup.add(starHaloOuter);
  disposables.push(haloInnerGeo, haloOuterGeo, haloMat);

  const starLight = new THREE.PointLight(new THREE.Color(initialPalette.starEmissive), 3.2, 10, 1.8);
  starGroup.add(starLight);

  // --- 7. Wrapped Gift Boxes Around Base ---
  const giftGroupRoot = new THREE.Group();
  root.add(giftGroupRoot);
  const giftMats: THREE.MeshStandardMaterial[] = initialPalette.giftColors.map(
    (c) =>
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(c),
        roughness: 0.62,
        metalness: 0.12,
      }),
  );
  const ribbonMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(initialPalette.ribbonColor),
    roughness: 0.24,
    metalness: 0.78,
  });
  disposables.push(...giftMats, ribbonMat);

  const giftSpecs = [
    { x: 1.55, z: 1.15, w: 0.62, h: 0.48, d: 0.56, rot: 0.42, matIdx: 0 },
    { x: -1.48, z: 1.3, w: 0.54, h: 0.64, d: 0.54, rot: -0.35, matIdx: 1 },
    { x: 0.45, z: 1.88, w: 0.72, h: 0.42, d: 0.52, rot: 0.15, matIdx: 2 },
    { x: -1.78, z: -0.78, w: 0.65, h: 0.52, d: 0.65, rot: 0.75, matIdx: 0 },
    { x: 1.82, z: -0.65, w: 0.5, h: 0.58, d: 0.48, rot: -0.62, matIdx: 1 },
    { x: -0.25, z: -1.85, w: 0.68, h: 0.45, d: 0.58, rot: 0.22, matIdx: 2 },
  ];

  giftSpecs.forEach((spec) => {
    const gift = createGiftBoxGroup(spec.w, spec.h, spec.d, giftMats[spec.matIdx], ribbonMat);
    gift.position.set(spec.x, 0.0, spec.z);
    gift.rotation.y = spec.rot;
    giftGroupRoot.add(gift);
  });

  // --- 8. Custom GLSL Stardust Spirals, Falling Snow & Aurora Curtains ---
  const stardust = createStardustPointsSystem(
    glowSpriteTex,
    initialPalette.lightColors[0],
    initialPalette.lightColors[1],
    initialPalette.starColor,
    pixelRatio,
  );
  treeGroup.add(stardust.points);
  disposables.push(stardust.points.geometry, stardust.material);

  const snowfall = createSnowfallPointsSystem(glowSpriteTex, pixelRatio);
  root.add(snowfall.points);
  disposables.push(snowfall.points.geometry, snowfall.material);

  // Two sweeping Northern Lights ribbons high behind the tree
  const auroraGeo1 = new THREE.PlaneGeometry(34, 10, 48, 12);
  const auroraMat1 = createAuroraShaderMaterial(
    initialPalette.auroraPrimary,
    initialPalette.auroraSecondary,
  );
  const auroraMesh1 = new THREE.Mesh(auroraGeo1, auroraMat1);
  auroraMesh1.position.set(-2, 9.5, -14);
  auroraMesh1.rotation.set(0.18, 0.12, -0.08);
  root.add(auroraMesh1);

  const auroraGeo2 = new THREE.PlaneGeometry(32, 9, 48, 12);
  const auroraMat2 = createAuroraShaderMaterial(
    initialPalette.auroraSecondary,
    initialPalette.auroraPrimary,
  );
  const auroraMesh2 = new THREE.Mesh(auroraGeo2, auroraMat2);
  auroraMesh2.position.set(4, 10.8, -16);
  auroraMesh2.rotation.set(0.24, -0.22, 0.1);
  root.add(auroraMesh2);
  disposables.push(auroraGeo1, auroraMat1, auroraGeo2, auroraMat2);

  // --- Theme Application Helper ---
  function applyTheme(palette: ThemePalette): void {
    // Foliage gradient per instance
    _tmpColorA.set(palette.foliageBase);
    _tmpColorB.set(palette.foliageTip);
    for (let i = 0; i < fronds.length; i++) {
      const f = fronds[i];
      _color.copy(_tmpColorA).lerp(_tmpColorB, f.hNorm * 0.82 + (f.phase / (Math.PI * 2)) * 0.18);
      frondInstanced.setColorAt(i, _color);
    }
    if (frondInstanced.instanceColor) frondInstanced.instanceColor.needsUpdate = true;

    // Baubles palette per instance
    const baublePalette = palette.baubleColors.map((hex) => new THREE.Color(hex));
    for (let i = 0; i < baubles.length; i++) {
      baubleInstanced.setColorAt(i, baublePalette[baubles[i].paletteIndex]);
    }
    if (baubleInstanced.instanceColor) baubleInstanced.instanceColor.needsUpdate = true;

    // Fairy lights palette per instance
    const lightPalette = palette.lightColors.map((hex) => new THREE.Color(hex));
    for (let i = 0; i < fairyLights.length; i++) {
      lightInstanced.setColorAt(i, lightPalette[fairyLights[i].paletteIndex]);
    }
    if (lightInstanced.instanceColor) lightInstanced.instanceColor.needsUpdate = true;

    // Skirt, garland, star, gifts, aurora, stardust
    skirtMat.color.set(palette.giftColors[0]);
    garlandMat.color.set(palette.garlandColor);
    garlandMat.emissive.set(palette.garlandColor);

    starMat.color.set(palette.starColor);
    starMat.emissive.set(palette.starEmissive);
    gemMat.emissive.set(palette.starEmissive);
    haloMat.color.set(palette.starColor);
    haloMat.emissive.set(palette.starEmissive);
    starLight.color.set(palette.starEmissive);

    palette.giftColors.forEach((hex, idx) => {
      if (giftMats[idx]) giftMats[idx].color.set(hex);
    });
    ribbonMat.color.set(palette.ribbonColor);

    stardust.material.uniforms.uColorA.value.set(palette.lightColors[0]);
    stardust.material.uniforms.uColorB.value.set(palette.lightColors[1]);
    stardust.material.uniforms.uColorC.value.set(palette.starColor);

    auroraMat1.uniforms.uPrimaryColor.value.set(palette.auroraPrimary);
    auroraMat1.uniforms.uSecondaryColor.value.set(palette.auroraSecondary);
    auroraMat2.uniforms.uPrimaryColor.value.set(palette.auroraSecondary);
    auroraMat2.uniforms.uSecondaryColor.value.set(palette.auroraPrimary);
  }

  // Initialize theme colors immediately
  applyTheme(initialPalette);

  // --- Per-Frame Update (Zero GC) ---
  function update(
    elapsed: number,
    _delta: number,
    explosion: number,
    pulseY: number,
    pulseIntensity: number,
    snowEnabled: boolean,
  ): void {
    // Update shader uniforms
    if (frondMat.userData.shader) {
      frondMat.userData.shader.uniforms.uTime.value = elapsed;
    }

    stardust.material.uniforms.uTime.value = elapsed;
    stardust.material.uniforms.uExplosion.value = explosion;
    stardust.material.uniforms.uPulseY.value = pulseY;
    stardust.material.uniforms.uPulseIntensity.value = pulseIntensity;

    snowfall.material.uniforms.uTime.value = elapsed;
    snowfall.material.uniforms.uOpacity.value = snowEnabled ? 1.0 : 0.0;

    auroraMat1.uniforms.uTime.value = elapsed;
    auroraMat2.uniforms.uTime.value = elapsed + 4.2;

    const smoothExp = THREE.MathUtils.smoothstep(explosion, 0, 1);

    // Update Foliage Fronds (morph outward + gentle hover when exploded)
    for (let i = 0; i < fronds.length; i++) {
      const f = fronds[i];
      _vec3.lerpVectors(f.basePos, f.explodePos, smoothExp);
      if (smoothExp > 0.01) {
        _vec3.y += Math.sin(elapsed * 1.4 + f.phase) * 0.14 * smoothExp;
      }
      _dummy.position.copy(_vec3);
      _dummy.rotation.set(
        f.baseRot.x + smoothExp * Math.sin(elapsed + f.phase) * 0.45,
        f.baseRot.y + smoothExp * (elapsed * 0.4 + f.phase),
        f.baseRot.z * (1.0 - smoothExp * 0.35),
        'YXZ',
      );
      const shrink = 1.0 - smoothExp * 0.38;
      _dummy.scale.set(
        f.baseScale.x * shrink,
        f.baseScale.y * shrink,
        f.baseScale.z * shrink,
      );
      _dummy.updateMatrix();
      frondInstanced.setMatrixAt(i, _dummy.matrix);
    }
    frondInstanced.instanceMatrix.needsUpdate = true;

    // Update Baubles
    for (let i = 0; i < baubles.length; i++) {
      const b = baubles[i];
      _vec3.lerpVectors(b.basePos, b.explodePos, smoothExp);
      const bob = Math.sin(elapsed * 1.6 + b.phase) * (0.012 + smoothExp * 0.18);
      _vec3.y += bob;
      const distPulse = Math.abs(_vec3.y - pulseY);
      const waveBoost = Math.exp(-distPulse * distPulse * 4.0) * pulseIntensity;
      _dummy.position.copy(_vec3);
      _dummy.rotation.set(0, elapsed * 0.6 + b.phase, 0);
      _dummy.scale.setScalar(b.baseScale * (1.0 + waveBoost * 0.45));
      _dummy.updateMatrix();
      baubleInstanced.setMatrixAt(i, _dummy.matrix);
    }
    baubleInstanced.instanceMatrix.needsUpdate = true;

    // Update Fairy Lights (twinkle + light pulse scale surge)
    for (let i = 0; i < fairyLights.length; i++) {
      const l = fairyLights[i];
      _vec3.lerpVectors(l.basePos, l.explodePos, smoothExp);
      _vec3.y += Math.cos(elapsed * 1.8 + l.phase) * (0.01 + smoothExp * 0.16);
      const twinkle = 0.72 + 0.42 * Math.sin(elapsed * 3.4 + l.phase * 2.3);
      const distPulse = Math.abs(_vec3.y - pulseY);
      const waveBoost = Math.exp(-distPulse * distPulse * 3.5) * pulseIntensity;

      _dummy.position.copy(_vec3);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.setScalar(l.baseScale * (twinkle + waveBoost * 1.1));
      _dummy.updateMatrix();
      lightInstanced.setMatrixAt(i, _dummy.matrix);
    }
    lightInstanced.instanceMatrix.needsUpdate = true;

    // Fade/scale garland smoothly during explosion
    const garlandScale = Math.max(0.001, 1.0 - smoothExp * 0.92);
    garlandMesh.scale.setScalar(garlandScale);
    garlandMesh.visible = smoothExp < 0.95;

    // Star topper animation & pulse flare
    const starDist = Math.abs(5.88 - pulseY);
    const starPulse = Math.exp(-starDist * starDist * 2.5) * pulseIntensity;
    starGroup.position.y = 5.88 + Math.sin(elapsed * 1.6) * 0.05 + smoothExp * 0.45;
    starMesh.rotation.y = elapsed * 0.65;
    gemMesh.rotation.y = -elapsed * 1.2;
    gemMesh.rotation.x = elapsed * 0.8;

    starHaloInner.rotation.x = Math.PI * 0.35 + Math.sin(elapsed * 0.9) * 0.25;
    starHaloInner.rotation.y = elapsed * 1.1;
    starHaloOuter.rotation.x = -Math.PI * 0.25 + Math.cos(elapsed * 0.7) * 0.22;
    starHaloOuter.rotation.y = -elapsed * 0.75;

    const starScale = 1.0 + starPulse * 0.35 + smoothExp * 0.2;
    starGroup.scale.setScalar(starScale);
    starMat.emissiveIntensity = 1.45 + starPulse * 2.2 + Math.sin(elapsed * 2.5) * 0.15;
    starLight.intensity = 3.2 + starPulse * 5.5;
  }

  function dispose(): void {
    disposables.forEach((d) => d.dispose());
  }

  return {
    root,
    treeGroup,
    starGroup,
    starHaloInner,
    starHaloOuter,
    starLight,
    stardust,
    snowfall,
    auroras: [auroraMat1, auroraMat2],
    applyTheme,
    update,
    dispose,
  };
}
