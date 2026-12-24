import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export type LightingPreset = 'obsidian';

export interface RunwayBackdropController {
  setTargetAngle: (angleRad: number) => void;
  setPointer: (nx: number, ny: number) => void;
  setLightingPreset: (preset: LightingPreset) => void;
  setActive: (active: boolean) => void;
  resize: (width: number, height: number) => void;
  dispose: () => void;
}

const PRESET_CONFIG: Record<
  LightingPreset,
  {
    bg: number;
    fog: number;
    fogDensity: number;
    keyColor: number;
    keyIntensity: number;
    hemiSky: number;
    hemiGround: number;
    hemiIntensity: number;
    rimColor: number;
    rimIntensity: number;
    coolRimColor: number;
    coolRimIntensity: number;
    ringColor: number;
    ringEmissive: number;
    ringEmissiveIntensity: number;
    exposure: number;
  }
> = {
  obsidian: {
    bg: 0x0b0b0c,
    fog: 0x0b0b0c,
    fogDensity: 0.055,
    keyColor: 0xffe8c8,
    keyIntensity: 2.35,
    hemiSky: 0x8ea0ba,
    hemiGround: 0x1a1612,
    hemiIntensity: 0.65,
    rimColor: 0xd9c2a0,
    rimIntensity: 1.65,
    coolRimColor: 0x9fb5cc,
    coolRimIntensity: 0.72,
    ringColor: 0xcab086,
    ringEmissive: 0xb89660,
    ringEmissiveIntensity: 0.48,
    exposure: 1.06,
  },
};

// Pre-allocated scratch math helpers (zero GC inside render loop)
const _dummy = new THREE.Object3D();
const _targetBg = new THREE.Color();
const _targetFog = new THREE.Color();
const _targetKey = new THREE.Color();
const _targetHemiSky = new THREE.Color();
const _targetHemiGround = new THREE.Color();
const _targetRim = new THREE.Color();
const _targetRing = new THREE.Color();
const _targetEmissive = new THREE.Color();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createRadialFloorTextures(maxAnisotropy: number): {
  albedo: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
} {
  const size = 512;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d');
  if (!aCtx) throw new Error('2D canvas context unavailable for runway floor albedo texture.');

  const cx = size / 2;
  const cy = size / 2;

  const baseGrad = aCtx.createRadialGradient(cx, cy, 8, cx, cy, size * 0.5);
  baseGrad.addColorStop(0, '#262320');
  baseGrad.addColorStop(0.45, '#191817');
  baseGrad.addColorStop(0.85, '#101011');
  baseGrad.addColorStop(1, '#0b0b0c');
  aCtx.fillStyle = baseGrad;
  aCtx.fillRect(0, 0, size, size);

  // Subtle concentric brushed slate lines
  for (let r = 24; r < size * 0.49; r += 3) {
    aCtx.beginPath();
    aCtx.arc(cx, cy, r, 0, Math.PI * 2);
    aCtx.strokeStyle =
      r % 36 === 0 ? 'rgba(218, 196, 158, 0.08)' : 'rgba(255, 255, 255, 0.018)';
    aCtx.lineWidth = r % 36 === 0 ? 1.2 : 0.7;
    aCtx.stroke();
  }

  // Fine radial champagne tick marks around outer dais border
  for (let i = 0; i < 72; i++) {
    const theta = (i / 72) * Math.PI * 2;
    const isMajor = i % 6 === 0;
    const r1 = size * (isMajor ? 0.37 : 0.388);
    const r2 = size * 0.405;
    aCtx.beginPath();
    aCtx.moveTo(cx + Math.cos(theta) * r1, cy + Math.sin(theta) * r1);
    aCtx.lineTo(cx + Math.cos(theta) * r2, cy + Math.sin(theta) * r2);
    aCtx.strokeStyle = isMajor ? 'rgba(214, 190, 148, 0.24)' : 'rgba(214, 190, 148, 0.09)';
    aCtx.lineWidth = isMajor ? 1.4 : 0.8;
    aCtx.stroke();
  }

  const albedo = new THREE.CanvasTexture(albedoCanvas);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.anisotropy = maxAnisotropy;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');
  if (!rCtx) throw new Error('2D canvas context unavailable for runway floor roughness texture.');
  const rGrad = rCtx.createRadialGradient(cx, cy, 12, cx, cy, size * 0.5);
  rGrad.addColorStop(0, '#5a5a5a'); // slightly satin center catching light
  rGrad.addColorStop(0.55, '#8c8c8c');
  rGrad.addColorStop(1, '#c8c8c8'); // matte outer apron
  rCtx.fillStyle = rGrad;
  rCtx.fillRect(0, 0, size, size);

  // Subtle concentric roughness modulation
  for (let r = 18; r < size * 0.49; r += 4) {
    rCtx.beginPath();
    rCtx.arc(cx, cy, r, 0, Math.PI * 2);
    rCtx.strokeStyle = r % 12 === 0 ? 'rgba(60,60,60,0.22)' : 'rgba(180,180,180,0.09)';
    rCtx.lineWidth = 1.2;
    rCtx.stroke();
  }

  const roughness = new THREE.CanvasTexture(roughCanvas);
  roughness.anisotropy = maxAnisotropy;

  return { albedo, roughness };
}

function createSoftShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas context unavailable for runway shadow texture.');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0,0,0,0.68)');
  grad.addColorStop(0.5, 'rgba(0,0,0,0.28)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function mountRunwayBackdropScene(
  container: HTMLElement,
  initialPreset: LightingPreset = 'obsidian'
): RunwayBackdropController {
  const probe = document.createElement('canvas');
  const hasWebGl = Boolean(
    probe.getContext('webgl2') ||
      probe.getContext('webgl') ||
      probe.getContext('experimental-webgl')
  );
  if (!hasWebGl) {
    throw new Error('WebGL unavailable in this browser; using CSS studio runway backdrop fallback.');
  }

  const isSoftwareGl = detectSoftwareGl();
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
    alpha: false,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = PRESET_CONFIG[initialPreset].exposure;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  container.appendChild(renderer.domElement);

  const width = Math.max(container.clientWidth, 1);
  const height = Math.max(container.clientHeight, 1);
  renderer.setSize(width, height, false);

  const scene = new THREE.Scene();
  const cfg0 = PRESET_CONFIG[initialPreset];
  scene.background = new THREE.Color(cfg0.bg);
  scene.fog = new THREE.FogExp2(cfg0.fog, cfg0.fogDensity);

  // Studio environment reflections (PMREM + RoomEnvironment)
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  pmremGenerator.dispose();

  const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 60);
  camera.position.set(0, 2.35, 9.6);
  camera.lookAt(0, 0.55, 0);

  // 3-point warm/cool studio lighting rig
  const hemiLight = new THREE.HemisphereLight(cfg0.hemiSky, cfg0.hemiGround, cfg0.hemiIntensity);
  hemiLight.position.set(0, 12, 0);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(cfg0.keyColor, cfg0.keyIntensity);
  keyLight.position.set(4.5, 9.2, 6.4);
  keyLight.castShadow = !isSoftwareGl;
  if (!isSoftwareGl) {
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 24;
    keyLight.shadow.camera.left = -7;
    keyLight.shadow.camera.right = 7;
    keyLight.shadow.camera.top = 7;
    keyLight.shadow.camera.bottom = -7;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
  }
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(cfg0.rimColor, cfg0.rimIntensity);
  rimLight.position.set(-5.5, 5.5, -6.5);
  scene.add(rimLight);

  // Subtle cool-slate opposite studio back-rim for crisp silhouette edge separation
  const coolRimLight = new THREE.DirectionalLight(cfg0.coolRimColor, cfg0.coolRimIntensity);
  coolRimLight.position.set(6.2, 4.4, -5.8);
  scene.add(coolRimLight);

  // Procedural textures
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const floorTextures = createRadialFloorTextures(maxAniso);
  const shadowTex = createSoftShadowTexture();

  // Shared materials with clear roughness/metalness contrast between adjacent parts
  const matteObsidianMat = new THREE.MeshStandardMaterial({
    color: 0x111112,
    roughness: 0.86,
    metalness: 0.08,
  });

  const floorTopMat = new THREE.MeshStandardMaterial({
    map: floorTextures.albedo,
    roughnessMap: floorTextures.roughness,
    roughness: 0.72,
    metalness: 0.22,
  });

  const brushedBrassMat = new THREE.MeshPhysicalMaterial({
    color: cfg0.ringColor,
    roughness: 0.24,
    metalness: 0.92,
    anisotropy: 0.7,
    emissive: cfg0.ringEmissive,
    emissiveIntensity: cfg0.ringEmissiveIntensity * 0.28,
  });

  const haloLightMat = new THREE.MeshStandardMaterial({
    color: cfg0.ringColor,
    roughness: 0.2,
    metalness: 0.1,
    emissive: cfg0.ringEmissive,
    emissiveIntensity: cfg0.ringEmissiveIntensity,
  });

  const darkColumnMat = new THREE.MeshStandardMaterial({
    color: 0x151517,
    roughness: 0.82,
    metalness: 0.15,
  });

  const geometries: THREE.BufferGeometry[] = [];
  const track = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };

  // --- Composite 9-Part Procedural Runway Atelier Group (pivoted at bottom-center y = 0) ---
  const atelierGroup = new THREE.Group();
  scene.add(atelierGroup);

  // 1. Extended studio floor plane so the horizon fades seamlessly into fog
  const studioPlaneGeo = track(new THREE.PlaneGeometry(54, 54));
  const studioPlane = new THREE.Mesh(studioPlaneGeo, matteObsidianMat);
  studioPlane.rotation.x = -Math.PI / 2;
  studioPlane.position.y = -0.34;
  studioPlane.receiveShadow = true;
  atelierGroup.add(studioPlane);

  // 2. Soft grounded contact shadow beneath the stepped podium
  const shadowGeo = track(new THREE.PlaneGeometry(12.2, 12.2));
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.55,
  });
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = -0.32;
  atelierGroup.add(shadowMesh);

  // 3. Lower stepped obsidian plinth (Cylinder)
  const lowerPlinthGeo = track(new THREE.CylinderGeometry(5.15, 5.45, 0.22, 64));
  const lowerPlinth = new THREE.Mesh(lowerPlinthGeo, matteObsidianMat);
  lowerPlinth.position.y = -0.23;
  lowerPlinth.receiveShadow = true;
  atelierGroup.add(lowerPlinth);

  // 4. Recessed champagne LED halo ring tucked under the upper bevel
  const haloGeo = track(new THREE.TorusGeometry(4.62, 0.025, 16, 96));
  const haloRing = new THREE.Mesh(haloGeo, haloLightMat);
  haloRing.rotation.x = Math.PI / 2;
  haloRing.position.y = -0.095;
  atelierGroup.add(haloRing);

  // 5. Rotating upper dais assembly (syncs smoothly with the runway ring angle)
  const daisRotor = new THREE.Group();
  atelierGroup.add(daisRotor);

  // Upper dais main slate surface
  const daisDiskGeo = track(new THREE.CylinderGeometry(4.55, 4.68, 0.12, 72));
  const daisDisk = new THREE.Mesh(daisDiskGeo, [matteObsidianMat, floorTopMat, matteObsidianMat]);
  daisDisk.position.y = -0.06;
  daisDisk.receiveShadow = true;
  daisRotor.add(daisDisk);

  // 6. Chamfered brushed champagne brass primary rim (LatheGeometry)
  const rimProfile: THREE.Vector2[] = [
    new THREE.Vector2(4.46, -0.01),
    new THREE.Vector2(4.58, -0.01),
    new THREE.Vector2(4.62, -0.03),
    new THREE.Vector2(4.62, -0.11),
    new THREE.Vector2(4.55, -0.11),
    new THREE.Vector2(4.46, -0.01),
  ];
  const brassRimGeo = track(new THREE.LatheGeometry(rimProfile, 84));
  brassRimGeo.computeVertexNormals();
  const brassRim = new THREE.Mesh(brassRimGeo, brushedBrassMat);
  brassRim.position.y = 0.015;
  daisRotor.add(brassRim);

  // 7. Inner inlaid brass compass ring flush on dais (polygonOffset avoids z-fighting)
  const innerRingGeo = track(new THREE.RingGeometry(2.58, 2.63, 72));
  const innerRingMat = brushedBrassMat.clone();
  innerRingMat.side = THREE.DoubleSide;
  innerRingMat.polygonOffset = true;
  innerRingMat.polygonOffsetFactor = -1;
  innerRingMat.polygonOffsetUnits = -1;
  const innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
  innerRing.rotation.x = -Math.PI / 2;
  innerRing.position.y = 0.004;
  daisRotor.add(innerRing);

  // 8. Architectural curved overhead studio light arch (TubeGeometry) behind models
  const archCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-6.4, -0.34, -4.4),
    new THREE.Vector3(-5.9, 2.6, -4.9),
    new THREE.Vector3(-3.3, 4.9, -5.2),
    new THREE.Vector3(0, 5.45, -5.3),
    new THREE.Vector3(3.3, 4.9, -5.2),
    new THREE.Vector3(5.9, 2.6, -4.9),
    new THREE.Vector3(6.4, -0.34, -4.4),
  ]);
  const archTubeGeo = track(new THREE.TubeGeometry(archCurve, 64, 0.055, 16, false));
  const archTube = new THREE.Mesh(archTubeGeo, brushedBrassMat);
  atelierGroup.add(archTube);

  // Secondary slender dark arch backing for layered silhouette depth
  const backArchCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-7.0, -0.34, -5.0),
    new THREE.Vector3(-6.4, 2.9, -5.45),
    new THREE.Vector3(0, 5.95, -5.8),
    new THREE.Vector3(6.4, 2.9, -5.45),
    new THREE.Vector3(7.0, -0.34, -5.0),
  ]);
  const backArchGeo = track(new THREE.TubeGeometry(backArchCurve, 56, 0.12, 12, false));
  const backArch = new THREE.Mesh(backArchGeo, darkColumnMat);
  atelierGroup.add(backArch);

  // 8b. Custom GLSL studio rim-lighting arch aura shader (soft warm-champagne + cool-slate falloff)
  const rimAuraUniforms = {
    uTime: { value: 0 },
    uWarmColor: { value: new THREE.Color(0xd9c2a0) },
    uCoolColor: { value: new THREE.Color(0x8ea4be) },
    uIntensity: { value: isSoftwareGl ? 0.24 : 0.32 },
  };
  const rimAuraMat = new THREE.ShaderMaterial({
    uniforms: rimAuraUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uWarmColor;
      uniform vec3 uCoolColor;
      uniform float uIntensity;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        // Grazing Fresnel edge accent + soft radial arch halo
        float fresnel = pow(1.0 - abs(dot(normalize(vNormalView), normalize(vViewDir))), 2.1);
        float centerDist = abs(vUv.x - 0.5) * 2.0;
        float arcEnv = smoothstep(1.0, 0.08, centerDist);
        float band = 0.5 + 0.5 * sin(vUv.x * 6.28318 + uTime * 0.28);
        vec3 tint = mix(uWarmColor, uCoolColor, smoothstep(0.15, 0.92, vUv.x) * 0.45);
        float pulse = 0.9 + 0.1 * sin(uTime * 0.65);
        float alpha = (0.35 + 0.65 * fresnel) * arcEnv * (0.72 + 0.28 * band) * pulse * uIntensity;
        gl_FragColor = vec4(tint * (0.85 + 0.35 * fresnel), alpha);
      }
    `,
  });
  const rimAuraGeo = track(new THREE.TubeGeometry(archCurve, 64, 0.36, 14, false));
  const rimAuraMesh = new THREE.Mesh(rimAuraGeo, rimAuraMat);
  rimAuraMesh.position.z = -0.18;
  atelierGroup.add(rimAuraMesh);

  // 8c. Custom GLSL studio floor rim-wash shader encircling the obsidian dais
  const floorRimUniforms = {
    uTime: { value: 0 },
    uWarmColor: { value: new THREE.Color(0xd8c39a) },
    uCoolColor: { value: new THREE.Color(0x7c93ad) },
  };
  const floorRimMat = new THREE.ShaderMaterial({
    uniforms: floorRimUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uWarmColor;
      uniform vec3 uCoolColor;
      varying vec2 vUv;
      void main() {
        vec2 centered = (vUv - 0.5) * 2.0;
        float dist = length(centered);
        // Tight soft grazing ring along dais perimeter + delicate back wash
        float rimRing = exp(-pow((dist - 0.72) * 8.5, 2.0));
        float backBias = smoothstep(0.35, -0.85, centered.y);
        float angleSweep = 0.75 + 0.25 * cos(atan(centered.y, centered.x) + uTime * 0.18);
        vec3 col = mix(uWarmColor, uCoolColor, smoothstep(-0.6, 0.65, centered.x) * 0.38);
        float alpha = rimRing * (0.14 + 0.22 * backBias) * angleSweep;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const floorRimGeo = track(new THREE.PlaneGeometry(14.8, 14.8));
  const floorRimMesh = new THREE.Mesh(floorRimGeo, floorRimMat);
  floorRimMesh.rotation.x = -Math.PI / 2;
  floorRimMesh.position.y = -0.31;
  atelierGroup.add(floorRimMesh);

  // 9. Fluted architectural backdrop columns via InstancedMesh
  const colCount = 7;
  const colGeo = track(new THREE.CylinderGeometry(0.18, 0.22, 8.6, 16));
  const columns = new THREE.InstancedMesh(colGeo, darkColumnMat, colCount);
  for (let i = 0; i < colCount; i++) {
    const t = i / (colCount - 1) - 0.5;
    const angle = t * 1.15;
    const dist = 7.6;
    _dummy.position.set(Math.sin(angle) * dist, 3.9, -Math.cos(angle) * dist);
    _dummy.rotation.set(0, angle, 0);
    _dummy.scale.set(1, 1, 1);
    _dummy.updateMatrix();
    columns.setMatrixAt(i, _dummy.matrix);
  }
  columns.instanceMatrix.needsUpdate = true;
  columns.computeBoundingSphere();
  atelierGroup.add(columns);

  // Subtle floating champagne dust motes using InstancedMesh (>20 items)
  const moteCount = 44;
  const moteGeo = track(new THREE.OctahedronGeometry(0.022, 0));
  const moteMat = new THREE.MeshBasicMaterial({
    color: 0xe6cfa4,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });
  const motes = new THREE.InstancedMesh(moteGeo, moteMat, moteCount);
  motes.frustumCulled = false;

  const moteSeeds = new Float32Array(moteCount * 4);
  for (let i = 0; i < moteCount; i++) {
    const a = (i / moteCount) * Math.PI * 2 + (i % 5) * 0.41;
    const r = 1.6 + ((i * 73) % 100) / 22;
    const y = 0.2 + ((i * 37) % 100) / 24;
    const spd = 0.2 + ((i * 19) % 100) / 200;
    moteSeeds[i * 4 + 0] = a;
    moteSeeds[i * 4 + 1] = r;
    moteSeeds[i * 4 + 2] = y;
    moteSeeds[i * 4 + 3] = spd;
  }
  atelierGroup.add(motes);

  // Pre-warm shaders on GPU
  if (!isSoftwareGl) {
    renderer.compile(scene, camera);
  }

  let active = true;
  let disposed = false;
  let targetAngle = 0;
  let currentAngle = 0;
  let pointerTargetX = 0;
  let pointerTargetY = 0;
  let pointerX = 0;
  let pointerY = 0;
  let currentPreset: LightingPreset = initialPreset;
  let frameId = 0;
  let lastTime = performance.now();
  let elapsed = 0;

  const updateMotes = (t: number) => {
    for (let i = 0; i < moteCount; i++) {
      const a0 = moteSeeds[i * 4 + 0];
      const r = moteSeeds[i * 4 + 1];
      const y0 = moteSeeds[i * 4 + 2];
      const spd = moteSeeds[i * 4 + 3];
      const a = a0 + t * spd * 0.14;
      const y = y0 + Math.sin(t * spd * 0.8 + a0) * 0.22;
      _dummy.position.set(Math.cos(a) * r, y, Math.sin(a) * r * 0.72 - 1.2);
      _dummy.rotation.set(t * 0.4 + a0, t * 0.3, 0);
      const s = 0.55 + Math.sin(t * 1.1 + i) * 0.35;
      _dummy.scale.setScalar(s);
      _dummy.updateMatrix();
      motes.setMatrixAt(i, _dummy.matrix);
    }
    motes.instanceMatrix.needsUpdate = true;
  };

  updateMotes(0);

  const afterDraw = (cb: () => void) => {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.ALREADY_SIGNALED;
      if (state === gl.UNSIGNALED) {
        frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        frameId = window.setTimeout(cb, 80);
      }
    };
    frameId = window.setTimeout(poll, 5);
  };

  const renderFrame = (now: number) => {
    if (disposed) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;

    if (!reducedMotion) {
      elapsed += dt;
    }

    // Damped dais rotation synced with runway carousel
    currentAngle = THREE.MathUtils.damp(currentAngle, targetAngle, 5.5, dt);
    daisRotor.rotation.y = currentAngle;

    // Subtle damped camera parallax
    pointerX = THREE.MathUtils.damp(pointerX, pointerTargetX, 3.2, dt);
    pointerY = THREE.MathUtils.damp(pointerY, pointerTargetY, 3.2, dt);
    camera.position.x = pointerX * 0.42;
    camera.position.y = 2.35 - pointerY * 0.14;
    camera.lookAt(0, 0.55, 0);

    // Smoothly transition lighting preset colors and intensities
    const p = PRESET_CONFIG[currentPreset];
    _targetBg.setHex(p.bg);
    _targetFog.setHex(p.fog);
    _targetKey.setHex(p.keyColor);
    _targetHemiSky.setHex(p.hemiSky);
    _targetHemiGround.setHex(p.hemiGround);
    _targetRim.setHex(p.rimColor);
    _targetRing.setHex(p.ringColor);
    _targetEmissive.setHex(p.ringEmissive);

    const k = 1 - Math.exp(-3.8 * dt);
    (scene.background as THREE.Color).lerp(_targetBg, k);
    (scene.fog as THREE.FogExp2).color.lerp(_targetFog, k);
    (scene.fog as THREE.FogExp2).density = THREE.MathUtils.damp(
      (scene.fog as THREE.FogExp2).density,
      p.fogDensity,
      3.8,
      dt
    );
    keyLight.color.lerp(_targetKey, k);
    keyLight.intensity = THREE.MathUtils.damp(keyLight.intensity, p.keyIntensity, 3.8, dt);
    hemiLight.color.lerp(_targetHemiSky, k);
    hemiLight.groundColor.lerp(_targetHemiGround, k);
    hemiLight.intensity = THREE.MathUtils.damp(hemiLight.intensity, p.hemiIntensity, 3.8, dt);
    rimLight.color.lerp(_targetRim, k);
    rimLight.intensity = THREE.MathUtils.damp(rimLight.intensity, p.rimIntensity, 3.8, dt);
    brushedBrassMat.color.lerp(_targetRing, k);
    brushedBrassMat.emissive.lerp(_targetEmissive, k);
    brushedBrassMat.emissiveIntensity = THREE.MathUtils.damp(
      brushedBrassMat.emissiveIntensity,
      p.ringEmissiveIntensity * 0.28,
      3.8,
      dt
    );
    innerRingMat.color.lerp(_targetRing, k);
    innerRingMat.emissive.lerp(_targetEmissive, k);
    innerRingMat.emissiveIntensity = brushedBrassMat.emissiveIntensity;
    haloLightMat.color.lerp(_targetRing, k);
    haloLightMat.emissive.lerp(_targetEmissive, k);
    haloLightMat.emissiveIntensity = THREE.MathUtils.damp(
      haloLightMat.emissiveIntensity,
      p.ringEmissiveIntensity,
      3.8,
      dt
    );
    renderer.toneMappingExposure = THREE.MathUtils.damp(
      renderer.toneMappingExposure,
      p.exposure,
      3.8,
      dt
    );

    if (!reducedMotion) {
      updateMotes(elapsed);
      rimAuraUniforms.uTime.value = elapsed;
      floorRimUniforms.uTime.value = elapsed;
    }

    renderer.render(scene, camera);
  };

  const tick = () => {
    if (disposed || !active) return;
    renderFrame(performance.now());
    if (reducedMotion) return;
    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }
  };

  const kick = () => {
    if (disposed || !active) return;
    cancelAnimationFrame(frameId);
    window.clearTimeout(frameId);
    lastTime = performance.now();
    if (reducedMotion) {
      renderFrame(performance.now());
    } else if (isSoftwareGl) {
      tick();
    } else {
      frameId = requestAnimationFrame(tick);
    }
  };

  const onContextLost = (e: Event) => {
    e.preventDefault();
    cancelAnimationFrame(frameId);
    window.clearTimeout(frameId);
  };
  const onContextRestored = () => kick();
  renderer.domElement.addEventListener('webglcontextlost', onContextLost);
  renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

  kick();

  return {
    setTargetAngle(angleRad: number) {
      targetAngle = angleRad;
      if (reducedMotion) kick();
    },
    setPointer(nx: number, ny: number) {
      pointerTargetX = THREE.MathUtils.clamp(nx, -1, 1);
      pointerTargetY = THREE.MathUtils.clamp(ny, -1, 1);
    },
    setLightingPreset(preset: LightingPreset) {
      currentPreset = preset;
      if (reducedMotion) kick();
    },
    setActive(nextActive: boolean) {
      if (active === nextActive) return;
      active = nextActive;
      if (active) {
        kick();
      } else {
        cancelAnimationFrame(frameId);
        window.clearTimeout(frameId);
      }
    },
    resize(nextW: number, nextH: number) {
      const w = Math.max(1, Math.round(nextW));
      const h = Math.max(1, Math.round(nextH));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      if (reducedMotion) renderFrame(performance.now());
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      geometries.forEach((g) => g.dispose());
      floorTextures.albedo.dispose();
      floorTextures.roughness.dispose();
      shadowTex.dispose();
      envTex.dispose();
      matteObsidianMat.dispose();
      floorTopMat.dispose();
      brushedBrassMat.dispose();
      innerRingMat.dispose();
      haloLightMat.dispose();
      darkColumnMat.dispose();
      shadowMat.dispose();
      moteMat.dispose();
      rimAuraMat.dispose();
      floorRimMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    },
  };
}
