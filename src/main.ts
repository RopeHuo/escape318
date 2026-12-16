import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import './style.css';

/* ============================================================
   出逃 318 · 两章灰盒原型
   成都出发 → 雅安茶馆 → 泸定大渡河 → 康定夜宿 → 折多山垭口 → 新都桥 → 高尔寺山隧道 → 理塘毛垭草原
   骑行段沿样条路线，停靠段下车步行对话，抉择记录 逃避/面对/连接
   ============================================================ */

// ---------- DOM ----------
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const appEl = $<HTMLDivElement>('app');
const speedEl = $<HTMLSpanElement>('speed');
const altitudeEl = $<HTMLDivElement>('altitude');
const distanceEl = $<HTMLDivElement>('distance');
const staminaFill = $<HTMLElement>('stamina-fill');
const bikeFill = $<HTMLElement>('bike-fill');
const tagEscapeEl = $<HTMLElement>('tag-escape');
const tagFaceEl = $<HTMLElement>('tag-face');
const tagConnectEl = $<HTMLElement>('tag-connect');
const progressBarEl = $<HTMLElement>('progress-bar');
const objectiveEl = $<HTMLElement>('objective');
const promptEl = $<HTMLElement>('prompt');
const flashEl = $<HTMLElement>('flash');
const dialogueEl = $<HTMLElement>('dialogue');
const dialogueNameEl = $<HTMLElement>('dialogue-name');
const dialogueTextEl = $<HTMLElement>('dialogue-text');
const dialogueChoicesEl = $<HTMLElement>('dialogue-choices');
const dialogueHintEl = $<HTMLElement>('dialogue-hint');
const endpanelEl = $<HTMLElement>('endpanel');
const endTextEl = $<HTMLElement>('end-text');
const endChoicesEl = $<HTMLElement>('end-choices');
const endStatsEl = $<HTMLElement>('end-stats');
const endActionsEl = $<HTMLElement>('end-actions');
const titleScreenEl = $<HTMLElement>('title-screen');
const titleImgEl = $<HTMLImageElement>('title-img');
const startBtnEl = $<HTMLButtonElement>('start-btn');
const dialogueBgEl = $<HTMLImageElement>('dialogue-bg');
const endImgEl = $<HTMLImageElement>('end-img');
const endKickerEl = $<HTMLElement>('end-kicker');
const endTitleEl = $<HTMLElement>('end-title');
const galleryEl = $<HTMLElement>('gallery');
const pauseScreenEl = $<HTMLElement>('pause-screen');
const resumeBtnEl = $<HTMLButtonElement>('resume-btn');
const restartBtnEl = $<HTMLButtonElement>('restart-btn');
const IMG = (name: string) => `${import.meta.env.BASE_URL}art/keyframes/${name}`;

// ---------- 渲染器 / 场景 ----------
const renderer = ((): THREE.WebGLRenderer => {
  try {
    return new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  } catch (err) {
    appEl.textContent = '当前浏览器不支持 WebGL，无法运行本游戏。请使用最新版桌面 Chrome / Edge 或 Safari。';
    throw err;
  }
})();
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
appEl.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8fa6b8);
scene.fog = new THREE.FogExp2(0x8fa6b8, 0.0016);
// 环境反射（低强度，让车漆/玻璃/金属有真实高光层次，户外不泛白）
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.32;

const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 3000);

const hemi = new THREE.HemisphereLight(0xbfd4e6, 0x44503e, 0.55);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffe3b3, 1.7);
sun.position.set(45, 80, 30);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -45;
sun.shadow.camera.right = 45;
sun.shadow.camera.top = 45;
sun.shadow.camera.bottom = -45;
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 260;
sun.shadow.bias = -0.0005;
scene.add(sun, sun.target);

// 渐变天空球（颜色由 updateSky 按行程阶段驱动）
const skyUniforms = {
  topColor: { value: new THREE.Color(0x7490ad) },
  horizonColor: { value: new THREE.Color(0xe3cda6) },
  bottomColor: { value: new THREE.Color(0x8b9aa5) },
  sunDirection: { value: new THREE.Vector3(-0.4, 0.62, -0.55).normalize() },
  sunsetMix: { value: 0 },
};
const skyMesh = new THREE.Mesh(
  new THREE.SphereGeometry(2400, 24, 12),
  new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec3 vWorldPosition;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPosition = wp.xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      uniform vec3 bottomColor;
      uniform vec3 sunDirection;
      uniform float sunsetMix;
      varying vec3 vWorldPosition;
      void main() {
        vec3 dir = normalize(vWorldPosition - cameraPosition);
        float h = dir.y;
        vec3 col = h >= 0.0
          ? mix(horizonColor, topColor, pow(h, 0.55))
          : mix(horizonColor, bottomColor, pow(-h, 0.6));
        float sd = max(dot(dir, sunDirection), 0.0);
        col += vec3(1.0, 0.86, 0.62) * pow(sd, 240.0) * (0.45 + sunsetMix * 0.95);
        col += mix(vec3(1.0, 0.9, 0.72), vec3(1.0, 0.55, 0.26), sunsetMix) * pow(sd, 6.0) * (0.09 + sunsetMix * 0.24);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }),
);
skyMesh.name = 'sky';
skyMesh.renderOrder = -1;
skyMesh.frustumCulled = false;
scene.add(skyMesh);

// ---------- 路线（成都 → 理塘，压缩呈现；海拔按 docs/318-real-route.md 调研值） ----------
// 控制点索引：17 折多山垭口(4298) / 20 新都桥(~3390) / 22 高尔寺山隧道口(~4014) /
// 25 雅江低点(~2526) / 27 剪子弯山隧道口(~4206) / 29 卡子拉山(~4710) / 31 理塘(4014)
const curve = new THREE.CatmullRomCurve3([
  new THREE.Vector3(0, 0, 0),
  new THREE.Vector3(0, 0, -120),
  new THREE.Vector3(30, 0, -260),
  new THREE.Vector3(-20, 2, -420),
  new THREE.Vector3(0, 4, -560),
  new THREE.Vector3(-40, 6, -720),
  new THREE.Vector3(10, 52, -880),
  new THREE.Vector3(50, 69, -1040),
  new THREE.Vector3(0, 58, -1200),
  new THREE.Vector3(-30, 30, -1360),
  new THREE.Vector3(20, 42, -1520),
  new THREE.Vector3(0, 56, -1680),
  new THREE.Vector3(-50, 72, -1840),
  new THREE.Vector3(0, 85, -2000),
  new THREE.Vector3(40, 108, -2160),
  new THREE.Vector3(0, 136, -2320),
  new THREE.Vector3(0, 150, -2480),
  new THREE.Vector3(10, 158, -2600),
  new THREE.Vector3(-30, 145, -2760),
  new THREE.Vector3(0, 128, -2920),
  new THREE.Vector3(20, 120, -3080),
  new THREE.Vector3(-40, 132, -3240),
  new THREE.Vector3(0, 146, -3400),
  new THREE.Vector3(30, 130, -3560),
  new THREE.Vector3(0, 98, -3720),
  new THREE.Vector3(-20, 84, -3880),
  new THREE.Vector3(30, 110, -4040),
  new THREE.Vector3(0, 154, -4200),
  new THREE.Vector3(-40, 168, -4360),
  new THREE.Vector3(0, 175, -4520),
  new THREE.Vector3(30, 160, -4680),
  new THREE.Vector3(0, 146, -4840),
  new THREE.Vector3(10, 146, -4960),
]);
const ROUTE_LEN = curve.getLength();
const CURVE_POINTS = 33;
const _lens = curve.getLengths(800);
function distAtParam(t: number): number {
  const f = THREE.MathUtils.clamp(t, 0, 1) * 800;
  const i = Math.min(799, Math.floor(f));
  const frac = f - i;
  return _lens[i] * (1 - frac) + _lens[i + 1] * frac;
}
const SUMMIT_S = distAtParam(17 / (CURVE_POINTS - 1));
const XINDUQIAO_S = distAtParam(20 / (CURVE_POINTS - 1));
const GAOERSI_S = distAtParam(22 / (CURVE_POINTS - 1));
const LITANG_S = distAtParam(31 / (CURVE_POINTS - 1));
const TOTAL_KM = 654; // 成都→理塘真实里程约数（原型压缩呈现）

const UP = new THREE.Vector3(0, 1, 0);
interface Sample { p: THREE.Vector3; tangent: THREE.Vector3; right: THREE.Vector3; u: number }
function sampleAtDist(d: number): Sample {
  const u = THREE.MathUtils.clamp(d / ROUTE_LEN, 0, 1);
  const p = curve.getPointAt(u, new THREE.Vector3());
  const tangent = curve.getTangentAt(u, new THREE.Vector3());
  const right = new THREE.Vector3().crossVectors(tangent, UP).normalize();
  return { p, tangent, right, u };
}
const _tmpV = new THREE.Vector3();
function heightAt(u: number, off: number): number {
  const baseY = curve.getPointAt(u, _tmpV).y;
  const a = Math.abs(off);
  let y = baseY - 1.0;
  if (a > 12) {
    const tRaw = (a - 12) / 128;
    const t = Math.min(tRaw, 1.5);
    // 成都平原段全程平坦，丘陵从名山/雅安一带才逐渐起伏
    const plain = THREE.MathUtils.smoothstep(u, 0.18, 0.45);
    y += plain * (t * t * (16 + 10 * Math.sin(u * 150 + off * 0.11)) + Math.sin(u * 330 + off * 0.9) * 1.2 * t);
    // 远边缘回落，避免地形带在天际线形成平顶悬崖切口
    if (a > 190) y -= (a - 190) * 0.45 * plain;
  } else {
    y -= a * 0.04;
  }
  return y;
}
function mulberry32(seed: number) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20261216);

// ---------- 地形 ----------
{
  const rows = 448;
  const offsets = [-260, -140, -60, -25, -11, 11, 25, 60, 140, 260];
  const cols = offsets.length;
  const positions: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  // 地面噪声贴图（中性灰斑点，与顶点色相乘增加近地细节）
  const gc = document.createElement('canvas');
  gc.width = gc.height = 256;
  const gctx = gc.getContext('2d')!;
  gctx.fillStyle = '#cfcfcf';
  gctx.fillRect(0, 0, 256, 256);
  const gr = mulberry32(2026);
  // 大斑块（软边）：打破平原整片平色，尺度约 1.5–6m
  for (let i = 0; i < 300; i++) {
    const bx = gr() * 256, by = gr() * 256, brad = 14 + gr() * 46;
    const bv = 105 + Math.floor(gr() * 85);
    const bgrad = gctx.createRadialGradient(bx, by, 0, bx, by, brad);
    bgrad.addColorStop(0, `rgba(${bv},${bv},${bv - 8},${0.16 + gr() * 0.22})`);
    bgrad.addColorStop(1, `rgba(${bv},${bv},${bv - 8},0)`);
    gctx.fillStyle = bgrad;
    gctx.beginPath();
    gctx.arc(bx, by, brad, 0, Math.PI * 2);
    gctx.fill();
  }
  for (let i = 0; i < 4200; i++) {
    const v = 110 + Math.floor(gr() * 130);
    gctx.fillStyle = `rgba(${v},${v},${v - 6},${0.3 + gr() * 0.5})`;
    gctx.fillRect(gr() * 256, gr() * 256, 2 + gr() * 3, 2 + gr() * 3);
  }
  const groundTex = new THREE.CanvasTexture(gc);
  groundTex.wrapS = groundTex.wrapT = THREE.RepeatWrapping;
  groundTex.colorSpace = THREE.SRGBColorSpace;
  const grassA = new THREE.Color(0x46613a);
  const grassB = new THREE.Color(0x71804f);
  const prairieC = new THREE.Color(0x8a8a5f);
  const alpineC = new THREE.Color(0x74755a);
  const rockC = new THREE.Color(0x66605a);
  const snowC = new THREE.Color(0xe8edf0);
  const tmpC = new THREE.Color();
  for (let i = 0; i < rows; i++) {
    const u = i / (rows - 1);
    const s = sampleAtDist(u * ROUTE_LEN);
    for (const off of offsets) {
      const x = s.p.x + s.right.x * off;
      const z = s.p.z + s.right.z * off;
      const y = heightAt(u, off);
      positions.push(x, y, z);
      const n = 0.5 + 0.5 * Math.sin(u * 820 + off * 2.1) * Math.sin(u * 260 - off * 0.7);
      tmpC.lerpColors(grassA, grassB, n * 0.55);
      // 高频斑块（~12m 尺度，与密排顶点同频，破高原大面平色）
      const n2 = 0.5 + 0.5 * Math.sin(u * 1600 + off * 4.7) * Math.sin(u * 1050 - off * 3.1);
      tmpC.multiplyScalar(0.91 + n2 * 0.16);
      const relH = y - s.p.y;
      const rockAmt = Math.min(0.85, THREE.MathUtils.smoothstep(relH, 4, 34) * 0.75 + THREE.MathUtils.smoothstep(y, 55, 120) * 0.5);
      tmpC.lerp(rockC, rockAmt);
      tmpC.lerp(alpineC, THREE.MathUtils.smoothstep(y, 105, 155) * 0.45);
      // 地面雪盖只作斑驳（垭口真实地面是碎石与残雪），雪峰本体由远山锥体承担
      let snowAmt = THREE.MathUtils.smoothstep(y, 122, 152) * 0.15;
      // 毛垭草原段（理塘一带，u>0.9）是高寒草甸而非积雪面
      if (u > 0.9) {
        const k = THREE.MathUtils.smoothstep(u, 0.9, 0.96);
        snowAmt *= 1 - k;
        tmpC.lerp(prairieC, k * 0.4);
      }
      tmpC.lerp(snowC, snowAmt);
      colors.push(tmpC.r, tmpC.g, tmpC.b);
      uvs.push(x / 11, z / 11);
    }
  }
  for (let i = 0; i < rows - 1; i++) {
    for (let j = 0; j < cols - 1; j++) {
      const a = i * cols + j, b = a + 1, c = a + cols, d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const terrainMesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, map: groundTex, roughness: 1 }));
  terrainMesh.name = 'terrain';
  scene.add(terrainMesh);
}

// 远景裙边：从地形带边缘向外缓降到远方，消除天际线的平顶切口
{
  const rowsS = 320;
  const offsS = [-900, -430, -255, 255, 430, 900];
  const posS: number[] = [];
  const colS: number[] = [];
  const uvS: number[] = [];
  const idxS: number[] = [];
  // 裙边噪声纹理（与主地形同思路：中性灰大斑+细斑，乘顶点色）
  const sc = document.createElement('canvas');
  sc.width = sc.height = 256;
  const sctx = sc.getContext('2d')!;
  sctx.fillStyle = '#c9c9c9';
  sctx.fillRect(0, 0, 256, 256);
  const sr = mulberry32(515);
  for (let i = 0; i < 220; i++) {
    const bx = sr() * 256, by = sr() * 256, brad = 16 + sr() * 52;
    const bv = 115 + Math.floor(sr() * 85);
    const bg = sctx.createRadialGradient(bx, by, 0, bx, by, brad);
    bg.addColorStop(0, `rgba(${bv},${bv},${bv - 6},${0.14 + sr() * 0.2})`);
    bg.addColorStop(1, `rgba(${bv},${bv},${bv - 6},0)`);
    sctx.fillStyle = bg;
    sctx.beginPath();
    sctx.arc(bx, by, brad, 0, Math.PI * 2);
    sctx.fill();
  }
  for (let i = 0; i < 3000; i++) {
    const v = 120 + Math.floor(sr() * 120);
    sctx.fillStyle = `rgba(${v},${v},${v - 5},${0.3 + sr() * 0.45})`;
    sctx.fillRect(sr() * 256, sr() * 256, 2 + sr() * 3, 2 + sr() * 3);
  }
  const skirtTex = new THREE.CanvasTexture(sc);
  skirtTex.wrapS = skirtTex.wrapT = THREE.RepeatWrapping;
  skirtTex.colorSpace = THREE.SRGBColorSpace;
  const skirtGrass = new THREE.Color(0x5d7050);
  const skirtRock = new THREE.Color(0x76706a);
  const skirtSnow = new THREE.Color(0xdfe5e8);
  const tmpS = new THREE.Color();
  for (let i = 0; i < rowsS; i++) {
    const u = i / (rowsS - 1);
    const sm = sampleAtDist(u * ROUTE_LEN);
    for (const off of offsS) {
      const ao = Math.abs(off);
      let y: number;
      if (ao <= 255) {
        y = heightAt(u, off) - 3.5;
      } else {
        const t = (ao - 255) / 645;
        y = sm.p.y - 4 - t * t * 46;
      }
      const sxv = sm.p.x + sm.right.x * off;
      const szv = sm.p.z + sm.right.z * off;
      posS.push(sxv, y, szv);
      uvS.push(sxv / 14, szv / 14);
      tmpS.lerpColors(skirtGrass, skirtRock, THREE.MathUtils.smoothstep(y, 60, 130));
      if (u < 0.9) tmpS.lerp(skirtSnow, THREE.MathUtils.smoothstep(y, 130, 170) * 0.3);
      colS.push(tmpS.r, tmpS.g, tmpS.b);
    }
  }
  const colsS = offsS.length;
  for (let i = 0; i < rowsS - 1; i++) {
    for (let j = 0; j < colsS - 1; j++) {
      const a = i * colsS + j, b = a + 1, c = a + colsS, d = c + 1;
      idxS.push(a, b, c, b, d, c);
    }
  }
  const geoS = new THREE.BufferGeometry();
  geoS.setAttribute('position', new THREE.Float32BufferAttribute(posS, 3));
  geoS.setAttribute('color', new THREE.Float32BufferAttribute(colS, 3));
  geoS.setAttribute('uv', new THREE.Float32BufferAttribute(uvS, 2));
  geoS.setIndex(idxS);
  geoS.computeVertexNormals();
  const skirt = new THREE.Mesh(geoS, new THREE.MeshStandardMaterial({ vertexColors: true, map: skirtTex, roughness: 1 }));
  skirt.name = 'terrain';
  scene.add(skirt);
}

// （远景山脊带曾在发卡弯横切路面造成白屏，已移除；纵深由裙边 + 雪峰 + 雾承担）

// ---------- 道路 ----------
function makeAsphaltTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#3a3f44';
  ctx.fillRect(0, 0, 256, 256);
  const r = mulberry32(42);
  for (let i = 0; i < 5000; i++) {
    const g = 50 + Math.floor(r() * 42);
    ctx.fillStyle = `rgba(${g},${g + 3},${g + 6},${0.25 + r() * 0.4})`;
    ctx.fillRect(r() * 256, r() * 256, 1.5, 1.5);
  }
  ctx.strokeStyle = 'rgba(20,22,25,0.28)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    let x = r() * 256, y = r() * 256;
    ctx.moveTo(x, y);
    for (let j = 0; j < 5; j++) { x += (r() - 0.5) * 34; y += (r() - 0.5) * 34; ctx.lineTo(x, y); }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const asphaltTexture = makeAsphaltTexture();
// 磨损标线漆：象牙白底 + 沥青色斑点/擦痕（边线与中线共用，破除纯色亮带）
function makeWornPaintTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ded9c8';
  ctx.fillRect(0, 0, 128, 128);
  const r = mulberry32(314);
  for (let i = 0; i < 60; i++) {
    ctx.fillStyle = `rgba(52,56,60,${0.12 + r() * 0.3})`;
    ctx.beginPath();
    ctx.ellipse(r() * 128, r() * 128, 2 + r() * 9, 1 + r() * 4, r() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 1400; i++) {
    const g = 60 + Math.floor(r() * 60);
    ctx.fillStyle = `rgba(${g},${g + 2},${g + 4},${0.25 + r() * 0.45})`;
    ctx.fillRect(r() * 128, r() * 128, 1.5, 1.5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const wornPaintTexture = makeWornPaintTexture();

function makeRibbon(centerOff: number, width: number, yOff: number, color: number, map?: THREE.Texture, samples = 420) {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i < samples; i++) {
    const s = sampleAtDist((i / (samples - 1)) * ROUTE_LEN);
    const v = (i / (samples - 1)) * ROUTE_LEN / 13;
    for (const side of [-1, 1]) {
      const off = centerOff + side * (width / 2);
      positions.push(
        s.p.x + s.right.x * off,
        s.p.y + yOff,
        s.p.z + s.right.z * off,
      );
      uvs.push(side < 0 ? 0 : 1, v);
    }
  }
  for (let i = 0; i < samples - 1; i++) {
    const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
    indices.push(a, b, c, b, d, c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 1, map }));
  mesh.name = 'road';
  return mesh;
}
scene.add(makeRibbon(0, 7.2, 0.06, 0xffffff, asphaltTexture));
scene.add(makeRibbon(-3.3, 0.18, 0.1, 0xffffff, wornPaintTexture));
scene.add(makeRibbon(3.3, 0.18, 0.1, 0xffffff, wornPaintTexture));
scene.add(makeRibbon(-4.35, 0.55, 0.03, 0xdcc7a4, asphaltTexture));
scene.add(makeRibbon(4.35, 0.55, 0.03, 0xdcc7a4, asphaltTexture));
// 轮胎抛光带（车辙磨亮区，比路面深一档，同沥青纹理）
scene.add(makeRibbon(-0.42, 0.55, 0.075, 0xa8adb0, asphaltTexture));
scene.add(makeRibbon(0.42, 0.55, 0.075, 0xa8adb0, asphaltTexture));

// 中线虚线
{
  const dashGeo = new THREE.PlaneGeometry(0.18, 3);
  const dashMat = new THREE.MeshStandardMaterial({ color: 0xd8d2b8, map: wornPaintTexture, roughness: 0.8 });
  const count = 140;
  const dashes = new THREE.InstancedMesh(dashGeo, dashMat, count);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const d = (i / count) * ROUTE_LEN;
    const s = sampleAtDist(d);
    dummy.position.set(s.p.x, s.p.y + 0.08, s.p.z);
    dummy.lookAt(s.p.x + s.tangent.x, s.p.y + 0.12, s.p.z + s.tangent.z);
    dummy.rotateX(-Math.PI / 2);
    dummy.updateMatrix();
    dashes.setMatrixAt(i, dummy.matrix);
  }
  scene.add(dashes);
}

// ---------- 树木（成都平原段的灰盒点缀） ----------
{
  // 多枝合并松树：6 簇错位倾斜的树冠 + 顶点抖动，去掉规则叠锥感（单网格实例化复用）
  const pineRand = mulberry32(4242);
  const pineParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 22; i++) {
    const tier = i / 21;
    const ang = i * 2.4 + pineRand() * 0.5;
    const rad = 1.0 - tier * 0.6;
    const eg = new THREE.ConeGeometry((0.34 + pineRand() * 0.22) * (1 - tier * 0.45), 1.85 + pineRand() * 0.7, 10, 3);
    const droopDir = new THREE.Vector3(Math.cos(ang) * 0.88, -0.85, Math.sin(ang) * 0.88).normalize();
    const m4 = new THREE.Matrix4().compose(
      new THREE.Vector3(Math.cos(ang) * rad * 0.55, 1.5 + i * 0.125 + (pineRand() - 0.5) * 0.12, Math.sin(ang) * rad * 0.55),
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), droopDir),
      new THREE.Vector3(1.05 + pineRand() * 0.5, 1, 1.05 + pineRand() * 0.5),
    );
    eg.applyMatrix4(m4);
    pineParts.push(eg);
  }
  const crown = new THREE.ConeGeometry(0.42, 1.1, 9);
  crown.translate(0, 4.75, 0);
  pineParts.push(crown);
  const foliageGeo = mergeGeometries(pineParts)!;
  const fp = foliageGeo.getAttribute('position');
  for (let vi = 0; vi < fp.count; vi++) {
    const vx = fp.getX(vi);
    const vy = fp.getY(vi);
    const vz = fp.getZ(vi);
    const n = Math.sin(vx * 12.3 + vy * 7.7 + vz * 9.1) * 0.2 + Math.sin(vy * 23.7 + vx * 5.3) * 0.12;
    const rl = Math.hypot(vx, vz) || 1;
    fp.setXYZ(vi, vx + (vx / rl) * n, vy + n * 0.5, vz + (vz / rl) * n);
  }
  foliageGeo.computeVertexNormals();
  // 顶点色明暗层次：下部垂枝深、上部新梢亮，破除整树同一平色
  {
    const cols = new Float32Array(fp.count * 3);
    for (let vi = 0; vi < fp.count; vi++) {
      const vx = fp.getX(vi), vy = fp.getY(vi), vz = fp.getZ(vi);
      const hgt = THREE.MathUtils.clamp((vy - 1.2) / 3.8, 0, 1);
      const patch = 0.5 + 0.5 * Math.sin(vx * 9.3 + vz * 7.1 + vy * 5.7);
      const lum = 0.62 + hgt * 0.5 + (patch - 0.5) * 0.22;
      cols[vi * 3] = lum * 0.92;
      cols[vi * 3 + 1] = lum * 1.06;
      cols[vi * 3 + 2] = lum * 0.88;
    }
    foliageGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  }
  const coneLayers = [new THREE.InstancedMesh(foliageGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, envMapIntensity: 0.15, vertexColors: true }), 170)];
  // 第二剪影变体（16 簇、垂度缓、冠更高窄）：与 A 交替种植，避免整路同模复刻
  const pineRandB = mulberry32(777);
  const partsB: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 16; i++) {
    const tierB = i / 15;
    const angB = i * 2.9 + pineRandB() * 0.7;
    const radB = 0.85 - tierB * 0.5;
    const egB = new THREE.ConeGeometry((0.4 + pineRandB() * 0.2) * (1 - tierB * 0.4), 1.45 + pineRandB() * 0.55, 9, 3);
    const droopB = new THREE.Vector3(Math.cos(angB) * 0.92, -0.62, Math.sin(angB) * 0.92).normalize();
    const m4B = new THREE.Matrix4().compose(
      new THREE.Vector3(Math.cos(angB) * radB * 0.5, 1.6 + i * 0.17 + (pineRandB() - 0.5) * 0.14, Math.sin(angB) * radB * 0.5),
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), droopB),
      new THREE.Vector3(1.15 + pineRandB() * 0.45, 1, 1.15 + pineRandB() * 0.45),
    );
    egB.applyMatrix4(m4B);
    partsB.push(egB);
  }
  const crownB = new THREE.ConeGeometry(0.5, 1.4, 9);
  crownB.translate(0, 4.35, 0);
  partsB.push(crownB);
  const foliageGeoB = mergeGeometries(partsB)!;
  const fpB = foliageGeoB.getAttribute('position');
  for (let vi = 0; vi < fpB.count; vi++) {
    const vx = fpB.getX(vi), vy = fpB.getY(vi), vz = fpB.getZ(vi);
    const n = Math.sin(vx * 9.1 + vy * 13.7 + vz * 6.3) * 0.26 + Math.sin(vy * 19.3 + vz * 4.1) * 0.14;
    const rl = Math.hypot(vx, vz) || 1;
    fpB.setXYZ(vi, vx + (vx / rl) * n, vy + n * 0.5, vz + (vz / rl) * n);
  }
  foliageGeoB.computeVertexNormals();
  {
    const colsB = new Float32Array(fpB.count * 3);
    for (let vi = 0; vi < fpB.count; vi++) {
      const vx = fpB.getX(vi), vy = fpB.getY(vi), vz = fpB.getZ(vi);
      const hgtB = THREE.MathUtils.clamp((vy - 1.3) / 3.6, 0, 1);
      const patchB = 0.5 + 0.5 * Math.sin(vx * 7.7 + vz * 11.1 + vy * 4.3);
      const lumB = 0.64 + hgtB * 0.48 + (patchB - 0.5) * 0.24;
      colsB[vi * 3] = lumB * 0.9;
      colsB[vi * 3 + 1] = lumB * 1.07;
      colsB[vi * 3 + 2] = lumB * 0.86;
    }
    foliageGeoB.setAttribute('color', new THREE.BufferAttribute(colsB, 3));
  }
  const coneLayerB = new THREE.InstancedMesh(foliageGeoB, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, envMapIntensity: 0.15, vertexColors: true }), 170);
  const trunkParts: THREE.BufferGeometry[] = [];
  const mainTrunk = new THREE.CylinderGeometry(0.13, 0.19, 1.5, 7);
  mainTrunk.translate(0, 0.75, 0);
  trunkParts.push(mainTrunk);
  for (let bi = 0; bi < 3; bi++) {
    const branch = new THREE.CylinderGeometry(0.04, 0.06, 1.1, 6);
    const bm = new THREE.Matrix4().compose(
      new THREE.Vector3(Math.cos(bi * 2.1) * 0.32, 1.45 + bi * 0.22, Math.sin(bi * 2.1) * 0.32),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(bi * 2.1) * 0.7, 0, -Math.cos(bi * 2.1) * 0.7)),
      new THREE.Vector3(1, 1, 1),
    );
    branch.applyMatrix4(bm);
    trunkParts.push(branch);
  }
  const trunkGeo = mergeGeometries(trunkParts)!;
  const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshStandardMaterial({ color: 0x4a3826, roughness: 1 }), 170);
  const dummy = new THREE.Object3D();
  let placedTrees = 0;
  let placedA = 0;
  let placedB = 0;
  for (let guard = 0; guard < 3000 && placedTrees < 170; guard++) {
    const u = rand();
    const s = sampleAtDist(u * ROUTE_LEN);
    if (s.p.y > 92) continue; // 雪线之上只有碎石与草甸，不种树
    const side = rand() < 0.5 ? -1 : 1;
    const off = side * (9 + rand() * 45);
    dummy.position.set(s.p.x + s.right.x * off, heightAt(u, off), s.p.z + s.right.z * off);
    dummy.rotation.set((rand() - 0.5) * 0.1, rand() * Math.PI * 2, (rand() - 0.5) * 0.1);
    const sc = 0.8 + rand() * 0.9;
    dummy.scale.set(sc * (0.88 + rand() * 0.3), sc * (0.9 + rand() * 0.3), sc * (0.88 + rand() * 0.3));
    dummy.updateMatrix();
    if (placedTrees % 2 === 1) coneLayerB.setMatrixAt(placedB++, dummy.matrix);
    else for (const layer of coneLayers) layer.setMatrixAt(placedA++, dummy.matrix);
    trunks.setMatrixAt(placedTrees, dummy.matrix);
    placedTrees++;
  }
  dummy.position.set(0, -50, 0);
  dummy.scale.set(0, 0, 0);
  dummy.updateMatrix();
  for (let i = placedA; i < 170; i++) for (const layer of coneLayers) layer.setMatrixAt(i, dummy.matrix);
  for (let i = placedB; i < 170; i++) coneLayerB.setMatrixAt(i, dummy.matrix);
  for (let i = placedTrees; i < 170; i++) trunks.setMatrixAt(i, dummy.matrix);
  const treeColor = new THREE.Color();
  for (let i = 0; i < 170; i++) {
    treeColor.setHSL(0.3 + rand() * 0.04, 0.52, 0.08 + rand() * 0.05);
    for (const layer of coneLayers) layer.setColorAt(i, treeColor);
  }
  for (let i = 0; i < 170; i++) {
    treeColor.setHSL(0.3 + rand() * 0.04, 0.52, 0.08 + rand() * 0.05);
    coneLayerB.setColorAt(i, treeColor);
  }
  for (const layer of coneLayers) {
    if (layer.instanceColor) layer.instanceColor.needsUpdate = true;
  }
  if (coneLayerB.instanceColor) coneLayerB.instanceColor.needsUpdate = true;
  scene.add(...coneLayers, coneLayerB, trunks);
}

// 路旁散石（近景地面不再光秃）
{
  const rockGeo = new THREE.DodecahedronGeometry(0.5, 1);
  const rocks = new THREE.InstancedMesh(rockGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true }), 240);
  const rd = new THREE.Object3D();
  const rCol = new THREE.Color();
  for (let i = 0; i < 240; i++) {
    const u = rand();
    const sm = sampleAtDist(u * ROUTE_LEN);
    const side = rand() < 0.5 ? -1 : 1;
    const off = side * (5 + rand() * 40);
    const sc = 0.35 + rand() * 1.1;
    rd.position.set(sm.p.x + sm.right.x * off, heightAt(u, off) + sc * 0.12, sm.p.z + sm.right.z * off);
    rd.rotation.set(rand() * 3, rand() * 3, rand() * 3);
    rd.scale.set(sc, sc * (0.6 + rand() * 0.5), sc);
    rd.updateMatrix();
    rocks.setMatrixAt(i, rd.matrix);
    rocks.setColorAt(i, rCol.setHSL(0.09 + rand() * 0.03, 0.08 + rand() * 0.08, 0.3 + rand() * 0.22));
  }
  if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
  scene.add(rocks);
}

// 路旁树桩与倒木（近景地面构件：侧皮深、截面浅）
{
  const stumpLeeGeo = new THREE.CylinderGeometry(0.17, 0.23, 0.52, 9);
  stumpLeeGeo.translate(0, 0.26, 0);
  const stumpTopGeo = new THREE.CylinderGeometry(0.175, 0.175, 0.05, 9);
  stumpTopGeo.translate(0, 0.53, 0);
  const stumpCount = 46;
  const stumpSides = new THREE.InstancedMesh(stumpLeeGeo, new THREE.MeshStandardMaterial({ color: 0x54402c, roughness: 1 }), stumpCount);
  const stumpTops = new THREE.InstancedMesh(stumpTopGeo, new THREE.MeshStandardMaterial({ color: 0xb99a6b, roughness: 1 }), stumpCount);
  const sd2 = new THREE.Object3D();
  let placedStumps = 0;
  for (let guard = 0; guard < 1200 && placedStumps < stumpCount; guard++) {
    const u = rand();
    const sm = sampleAtDist(u * ROUTE_LEN);
    if (sm.p.y > 92) continue;
    const side = rand() < 0.5 ? -1 : 1;
    const off = side * (5.5 + rand() * 24);
    sd2.position.set(sm.p.x + sm.right.x * off, heightAt(u, off) - 0.04, sm.p.z + sm.right.z * off);
    sd2.rotation.set((rand() - 0.5) * 0.16, rand() * Math.PI * 2, (rand() - 0.5) * 0.16);
    const sc = 0.7 + rand() * 0.8;
    sd2.scale.set(sc, sc * (0.8 + rand() * 0.5), sc);
    sd2.updateMatrix();
    stumpSides.setMatrixAt(placedStumps, sd2.matrix);
    stumpTops.setMatrixAt(placedStumps, sd2.matrix);
    placedStumps++;
  }
  sd2.position.set(0, -50, 0);
  sd2.scale.set(0, 0, 0);
  sd2.updateMatrix();
  for (let i = placedStumps; i < stumpCount; i++) {
    stumpSides.setMatrixAt(i, sd2.matrix);
    stumpTops.setMatrixAt(i, sd2.matrix);
  }
  scene.add(stumpSides, stumpTops);
}

// 路旁草丛（近景地面细节：交叉面片 + 绘制叶片纹理）
{
  const grassTex = canvasTex(128, 128, (ctx, r) => {
    ctx.clearRect(0, 0, 128, 128);
    for (let i = 0; i < 46; i++) {
      const x = 10 + r() * 108;
      const hgt = 46 + r() * 70;
      const lean = (r() - 0.5) * 36;
      ctx.fillStyle = `hsl(${82 + Math.floor(r() * 22)},42%,${22 + r() * 20}%)`;
      ctx.beginPath();
      ctx.moveTo(x - 3.5, 128);
      ctx.quadraticCurveTo(x + lean * 0.3, 128 - hgt * 0.6, x + lean, 128 - hgt);
      ctx.quadraticCurveTo(x + lean * 0.3 + 3, 128 - hgt * 0.55, x + 3.5, 128);
      ctx.fill();
    }
  }, 77);
  const planeA = new THREE.PlaneGeometry(0.75, 0.55);
  planeA.translate(0, 0.27, 0);
  const planeB = planeA.clone();
  planeB.rotateY(Math.PI / 2);
  const tuftGeo = mergeGeometries([planeA, planeB])!;
  const tufts = new THREE.InstancedMesh(
    tuftGeo,
    new THREE.MeshStandardMaterial({ map: grassTex, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 1 }),
    340,
  );
  tufts.name = 'terrain';
  const td = new THREE.Object3D();
  const tCol = new THREE.Color();
  let placedTufts = 0;
  for (let guard = 0; guard < 4000 && placedTufts < 340; guard++) {
    const u = rand();
    const sm = sampleAtDist(u * ROUTE_LEN);
    // 雪线以上不种草，但毛垭草甸段（u>0.88）放行干草丛
    if (sm.p.y > 100 && u < 0.88) continue;
    const side = rand() < 0.5 ? -1 : 1;
    const off = side * (4.5 + rand() * 26);
    td.position.set(sm.p.x + sm.right.x * off, heightAt(u, off), sm.p.z + sm.right.z * off);
    td.rotation.set(0, rand() * Math.PI, 0);
    const sc = (0.85 + rand() * 0.85) * (u > 0.88 ? 1.5 : 1);
    td.scale.set(sc, sc * (0.8 + rand() * 0.5), sc);
    td.updateMatrix();
    tufts.setMatrixAt(placedTufts, td.matrix);
    // 高海拔草丛转干黄（512 色相绿→草黄，饱和升、亮度略降）
    const dryAmt = THREE.MathUtils.smoothstep(sm.p.y, 68, 100);
    tufts.setColorAt(placedTufts, tCol.setHSL(0.25 - dryAmt * 0.12, 0.15 + dryAmt * 0.22, 0.72 + rand() * 0.25 - dryAmt * 0.09));
    placedTufts++;
  }
  for (let i = placedTufts; i < 340; i++) {
    td.position.set(0, -50, 0);
    td.scale.set(0, 0, 0);
    td.updateMatrix();
    tufts.setMatrixAt(i, td.matrix);
  }
  if (tufts.instanceColor) tufts.instanceColor.needsUpdate = true;
  scene.add(tufts);
}

// 远山（雪山）
{
  const mr = mulberry32(777);
  const mats = [0x5d7186, 0x516478, 0x687b8c].map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 1, vertexColors: true }),
  );
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xe8edf0, roughness: 1, vertexColors: true });
  function jitterMountainGeo(geo: THREE.BufferGeometry, amt: number) {
    const p = geo.getAttribute('position');
    for (let vi = 0; vi < p.count; vi++) {
      const vx = p.getX(vi), vy = p.getY(vi), vz = p.getZ(vi);
      const n = Math.sin(vx * 9.1 + vy * 5.3 + vz * 11.7) * amt + Math.sin(vy * 17.3 + vz * 7.9) * amt * 0.6;
      const rl = Math.hypot(vx, vz) || 1;
      p.setXYZ(vi, vx + (vx / rl) * n, vy + n * 0.4, vz + (vz / rl) * n);
    }
    geo.computeVertexNormals();
    return geo;
  }
  function makePeakGeo(radius: number, height: number, seed: number): THREE.BufferGeometry {
    // Lathe 凹面山形轮廓（坡面内收）+ 角向位移，避免直边棱锥感
    const profile: [number, number][] = [[1, 0], [0.96, 0.07], [0.88, 0.16], [0.8, 0.24], [0.7, 0.32], [0.74, 0.42], [0.6, 0.52], [0.66, 0.6], [0.48, 0.68], [0.52, 0.75], [0.34, 0.83], [0.22, 0.9], [0.12, 0.95], [0.01, 1]];
    const pts = profile.map(([rf, hf]) => new THREE.Vector2(Math.max(0.001, radius * rf), hf * height));
    const geo = new THREE.LatheGeometry(pts, 47);
    const p = geo.getAttribute('position');
    const cols = new Float32Array(p.count * 3);
    for (let vi = 0; vi < p.count; vi++) {
      const vx = p.getX(vi), vy = p.getY(vi), vz = p.getZ(vi);
      const ang = Math.atan2(vz, vx);
      const hgt = vy / height;
      const n = Math.sin(ang * 3 + seed) * 0.38 + Math.sin(ang * 7 + seed * 2.1 + vy * 0.12) * 0.16 + Math.sin(ang * 13 + seed * 4.7) * 0.07 + Math.sin(ang * 23 + seed * 7.3 + vy * 0.35) * 0.035;
      const radial = 1 + n * (1 - hgt * 0.4);
      p.setXYZ(vi, vx * radial, vy + Math.sin(ang * 5 + seed) * height * 0.03 * (1 - hgt), vz * radial);
      const patch = 0.5 + 0.5 * Math.sin(ang * 9 + seed * 3 + vy * 0.2);
      const lum = 0.72 + hgt * 0.4 + (patch - 0.5) * 0.18;
      const snowMix = THREE.MathUtils.smoothstep(hgt, 0.78, 0.97) * 0.75;
      cols[vi * 3] = THREE.MathUtils.lerp(lum * 0.98, 1.25, snowMix);
      cols[vi * 3 + 1] = THREE.MathUtils.lerp(lum, 1.28, snowMix);
      cols[vi * 3 + 2] = THREE.MathUtils.lerp(lum * 1.06, 1.32, snowMix);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    geo.computeVertexNormals();
    return geo;
  }
  for (let i = 0; i < 44; i++) {
    const u = THREE.MathUtils.clamp(0.44 + (i / 44) * 0.54 + (mr() - 0.5) * 0.02, 0, 1);
    // 雪峰只在两个真实观景点出没：折多山遥望贡嘎、理塘方向望格聂
    const inGongga = u >= 0.44 && u <= 0.62;
    const inLitang = u >= 0.9;
    if (!inGongga && !inLitang) continue;
    const sm = sampleAtDist(u * ROUTE_LEN);
    const side = i % 2 === 0 ? -1 : 1;
    const h = 45 + mr() * 95;
    const radius = h * (0.85 + mr() * 0.45);
    // 基底有效半径（含位移余量）距路面至少 70m，杜绝峰体压路/镜头入山
    const off = side * (radius * 1.35 + 70 + mr() * 120);
    // 基座锚定到路面高程下方——切勿用 heightAt 外推（远偏移会爆炸飘空）
    const baseY = sm.p.y - 16;
    const cone = new THREE.Mesh(makePeakGeo(radius, h, i * 1.7 + 3), mats[i % 3]);
    cone.position.set(sm.p.x + sm.right.x * off, baseY, sm.p.z + sm.right.z * off);
    cone.rotation.y = mr() * Math.PI;
    scene.add(cone);
    {
      const satH = h * (0.4 + mr() * 0.2);
      const sat = new THREE.Mesh(makePeakGeo(radius * 0.45, satH, i * 2.3 + 7), mats[(i + 1) % 3]);
      sat.position.set(
        cone.position.x + sm.right.x * side * radius * 0.4 + sm.tangent.x * (mr() - 0.5) * radius * 0.9,
        baseY,
        cone.position.z + sm.right.z * side * radius * 0.4 + sm.tangent.z * (mr() - 0.5) * radius * 0.9,
      );
      sat.rotation.y = mr() * Math.PI;
      scene.add(sat);
    }
    const capH = h * 0.34;
    const cap = new THREE.Mesh(makePeakGeo(radius * 0.27, capH, i * 1.7 + 3), snowMat);
    cap.position.set(cone.position.x, baseY + h - capH, cone.position.z);
    cap.rotation.y = cone.rotation.y;
    scene.add(cap);
  }
}

// ---------- 成都老小区（出发段建筑） ----------
function canvasTex(w: number, h: number, draw: (ctx: CanvasRenderingContext2D, r: () => number) => void, seed: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  draw(ctx, mulberry32(seed));
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const paintTex = canvasTex(256, 256, (ctx, r) => {
  ctx.fillStyle = '#4d5f45';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 260; i++) {
    ctx.fillStyle = r() < 0.5 ? 'rgba(150,160,130,0.5)' : 'rgba(38,48,34,0.5)';
    ctx.beginPath();
    ctx.arc(r() * 256, r() * 256, 1 + r() * 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(190,185,160,0.35)';
  for (let i = 0; i < 16; i++) {
    ctx.beginPath();
    const x = r() * 256, y = r() * 256;
    ctx.moveTo(x, y);
    ctx.lineTo(x + (r() - 0.5) * 60, y + (r() - 0.5) * 24);
    ctx.stroke();
  }
  const dust = ctx.createLinearGradient(0, 170, 0, 256);
  dust.addColorStop(0, 'rgba(178,158,120,0)');
  dust.addColorStop(1, 'rgba(178,158,120,0.4)');
  ctx.fillStyle = dust;
  ctx.fillRect(0, 170, 256, 86);
}, 11);
const jacketTex = canvasTex(256, 256, (ctx, r) => {
  ctx.fillStyle = '#454a50';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1400; i++) {
    ctx.fillStyle = `rgba(255,255,255,${r() * 0.05})`;
    ctx.fillRect(r() * 256, r() * 256, 2, 2);
  }
  ctx.strokeStyle = 'rgba(12,12,14,0.7)';
  ctx.lineWidth = 3;
  for (const x of [64, 128, 192]) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }
  // 横向绗缝线（与纵向接缝构成格子，与几何缝线条呼应）+ 磨痕斑
  ctx.strokeStyle = 'rgba(12,12,14,0.55)';
  ctx.lineWidth = 2;
  for (const y of [64, 128, 192]) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  for (let i = 0; i < 26; i++) {
    ctx.fillStyle = r() < 0.5 ? 'rgba(15,16,18,0.28)' : 'rgba(198,202,206,0.16)';
    ctx.beginPath();
    ctx.ellipse(r() * 256, r() * 256, 5 + r() * 16, 3 + r() * 8, r() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(205,205,205,0.3)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 22; i++) {
    ctx.beginPath();
    const x = r() * 256, y = r() * 256;
    ctx.moveTo(x, y);
    ctx.lineTo(x + (r() - 0.5) * 46, y + (r() - 0.5) * 30);
    ctx.stroke();
  }
}, 22);
const boxTex = canvasTex(256, 256, (ctx, r) => {
  ctx.fillStyle = '#3d4340';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = r() < 0.5 ? 'rgba(210,215,210,0.16)' : 'rgba(10,12,10,0.25)';
    ctx.fillRect(r() * 256, r() * 256, 6 + r() * 30, 1.5);
  }
  ctx.strokeStyle = 'rgba(215,218,210,0.5)';
  ctx.lineWidth = 5;
  ctx.strokeRect(4, 4, 248, 248);
  const dust = ctx.createLinearGradient(0, 180, 0, 256);
  dust.addColorStop(0, 'rgba(170,152,118,0)');
  dust.addColorStop(1, 'rgba(170,152,118,0.45)');
  ctx.fillStyle = dust;
  ctx.fillRect(0, 180, 256, 76);
}, 33);
const treadTex = canvasTex(128, 64, (ctx, r) => {
  ctx.fillStyle = '#17181a';
  ctx.fillRect(0, 0, 128, 64);
  ctx.fillStyle = '#2b2e31';
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 2; j++) {
      ctx.save();
      ctx.translate(16 + i * 32, 16 + j * 32);
      ctx.rotate((i % 2 === 0 ? -1 : 1) * 0.5);
      ctx.fillRect(-11, -4, 22, 8);
      ctx.restore();
    }
    void r;
  }
}, 44);
treadTex.repeat.set(18, 1);
const tileTex = canvasTex(256, 256, (ctx, r) => {
  ctx.fillStyle = '#424850';
  ctx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 8; row++) {
    for (let colI = 0; colI < 8; colI++) {
      const x = colI * 32;
      const y = row * 32;
      ctx.fillStyle = `rgba(${58 + Math.floor(r() * 22)},${64 + Math.floor(r() * 20)},${72 + Math.floor(r() * 18)},1)`;
      ctx.beginPath();
      ctx.arc(x + 16, y + 30, 15, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = 'rgba(8,10,12,0.55)';
      ctx.fillRect(x, y + 27, 32, 4);
    }
  }
}, 55);
tileTex.repeat.set(3, 2);
const plasterTex = canvasTex(256, 256, (ctx, r) => {
  ctx.fillStyle = '#ddd6c8';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) {
    const v = 175 + Math.floor(r() * 65);
    ctx.fillStyle = `rgba(${v},${v - 4},${v - 14},${0.12 + r() * 0.2})`;
    ctx.fillRect(r() * 256, r() * 256, 2, 2);
  }
  ctx.strokeStyle = 'rgba(90,82,70,0.2)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 10; i++) {
    ctx.beginPath();
    let x = r() * 256, y = r() * 200;
    ctx.moveTo(x, y);
    for (let j = 0; j < 4; j++) { x += (r() - 0.5) * 22; y += 12 + r() * 18; ctx.lineTo(x, y); }
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(90,82,70,0.1)';
  for (const y of [64, 128, 192]) ctx.fillRect(0, y, 256, 3);
}, 66);

function makeFacadeTexture(base: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = `#${base.toString(16).padStart(6, '0')}`;
  ctx.fillRect(0, 0, 128, 256);
  const r = mulberry32(base);
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = `rgba(0,0,0,${r() * 0.08})`;
    ctx.fillRect(r() * 128, r() * 256, 2, 2);
  }
  // 竖向雨痕（旧墙面时间感）
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = `rgba(20,18,16,${0.05 + r() * 0.09})`;
    ctx.fillRect(r() * 128, r() * 120, 2 + r() * 3, 40 + r() * 110);
  }
  // 补灰墙面斑块
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = `rgba(232,226,212,${0.06 + r() * 0.1})`;
    ctx.fillRect(r() * 100, r() * 200, 14 + r() * 30, 10 + r() * 22);
  }
  // 地面勒脚深色带
  ctx.fillStyle = 'rgba(28,26,24,0.4)';
  ctx.fillRect(0, 230, 128, 26);
  ctx.fillStyle = '#4a3826';
  ctx.fillRect(52, 196, 24, 60);
  ctx.fillStyle = 'rgba(20,16,12,0.8)';
  ctx.fillRect(52, 196, 24, 5);
  ctx.fillStyle = 'rgba(220,190,140,0.9)';
  ctx.fillRect(70, 226, 3, 3);
  for (let row = 0; row < 5; row++) {
    for (let colI = 0; colI < 3; colI++) {
      const x = 18 + colI * 38 + (r() - 0.5) * 5;
      const y = 18 + row * 44 + (r() - 0.5) * 14;
      const w = 15 + Math.floor(r() * 7);
      const h = 20 + Math.floor(r() * 8);
      const lit = r() < 0.16;
      if (r() < 0.38) continue;
      ctx.fillStyle = '#3a3f45';
      ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
      if (lit) {
        const grad = ctx.createLinearGradient(x, y, x, y + h);
        grad.addColorStop(0, '#f0b264');
        grad.addColorStop(1, '#c47f36');
        ctx.fillStyle = grad;
      } else {
        ctx.fillStyle = '#232b34';
      }
      ctx.fillRect(x, y, w, h);
      if (!lit && r() < 0.25) {
        ctx.fillStyle = 'rgba(96,88,76,0.92)';
        ctx.fillRect(x, y, w, h);
      }
      if (r() < 0.2) {
        ctx.fillStyle = 'rgba(120,124,128,0.85)';
        ctx.fillRect(x, y + h * 0.55, w, h * 0.45);
        ctx.fillStyle = 'rgba(60,64,68,0.8)';
        for (let sy = y + h * 0.55; sy < y + h; sy += 4) ctx.fillRect(x, sy, w, 1.5);
      }
      ctx.fillStyle = '#3a3f45';
      ctx.fillRect(x + w / 2 - 1, y, 2, h);
      ctx.fillRect(x, y + h / 2 - 1, w, 2);
      ctx.fillStyle = 'rgba(220,222,220,0.5)';
      ctx.fillRect(x - 2, y + h + 2, w + 4, 3);
      if (r() < 0.45) {
        ctx.fillStyle = 'rgba(74,64,50,0.85)';
        ctx.fillRect(x - 6, y - 1, 4, h + 2);
        ctx.fillRect(x + w + 2, y - 1, 4, h + 2);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
function makeSignTexture(title: string, sub: string, bg = '#e8e2d4', fg = '#2c2c2c'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, 484, 228);
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.font = 'bold 74px sans-serif';
  ctx.fillText(title, 256, 118);
  ctx.font = '44px sans-serif';
  ctx.fillText(sub, 256, 196);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
{
  const facades = [0xb5aca0, 0xc0b198, 0xa9b2b5].map((b) => makeFacadeTexture(b));
  // 真实路况：成都郊区段只有退距很大的低层自建房，路边是农田与绿化，不是贴路高楼
  for (let i = 0; i < 9; i++) {
    const u = 0.004 + i * 0.0075 + (rand() - 0.5) * 0.002;
    const s = sampleAtDist(u * ROUTE_LEN);
    const side = i % 2 === 0 ? -1 : 1;
    const off = side * (19 + rand() * 9);
    const h = 3.2 + rand() * 3.4;
    const bw = 6 + rand() * 3;
    const bd = 5 + rand() * 2;
    const ftex = facades[i % facades.length].clone();
    ftex.needsUpdate = true;
    ftex.offset.set(rand(), rand() * 0.3);
    ftex.repeat.set(Math.max(1, Math.round(bw / 3)), 1);
    // 多材质盒：朝路的 ±x 侧面改素墙（立面纹理只在 ±z 正面横向重复才不拉伸）
    const facadeMat = new THREE.MeshStandardMaterial({ map: ftex, roughness: 1 });
    const sideWallMat = new THREE.MeshStandardMaterial({ color: [0xb5aca0, 0xc0b198, 0xa9b2b5][i % 3], roughness: 1 });
    const topFaceMat = new THREE.MeshStandardMaterial({ color: 0x555250, roughness: 1 });
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(bw, h, bd),
      [sideWallMat, sideWallMat, topFaceMat, topFaceMat, facadeMat, facadeMat],
    );
    mesh.position.set(s.p.x + s.right.x * off, heightAt(u, off) + h / 2 - 0.35, s.p.z + s.right.z * off);
    mesh.rotation.y = Math.atan2(s.tangent.x, s.tangent.z) + (rand() - 0.5) * 0.36;
    const rtex = tileTex.clone();
    rtex.needsUpdate = true;
    rtex.repeat.set(Math.max(1, Math.round(bw / 1.6)), Math.max(1, Math.round(bd / 1.6)));
    const roofSlab = new THREE.Mesh(
      new THREE.BoxGeometry(bw + 0.5, 0.22, bd + 0.5),
      new THREE.MeshStandardMaterial({ map: rtex, color: 0x9aa0a2, roughness: 1 }),
    );
    roofSlab.position.set(mesh.position.x, mesh.position.y + h / 2 + 0.11, mesh.position.z);
    roofSlab.rotation.y = mesh.rotation.y;
    scene.add(mesh, roofSlab);
    // 朝路侧墙补窗（木框+深色玻璃），避免素墙大白面
    {
      const ry = mesh.rotation.y;
      const lxx = Math.cos(ry), lxz = -Math.sin(ry);
      const lzx = Math.sin(ry), lzz = Math.cos(ry);
      const frameMatS = new THREE.MeshStandardMaterial({ color: 0x4a3826, roughness: 1 });
      const paneMatS = new THREE.MeshStandardMaterial({ color: 0x1d242e, roughness: 0.3, metalness: 0.2 });
      for (const sx of [-1, 1]) {
        for (const zo of [-0.2, 0.2]) {
          const wx = mesh.position.x + lxx * sx * (bw / 2 + 0.03) + lzx * zo * bd;
          const wz = mesh.position.z + lxz * sx * (bw / 2 + 0.03) + lzz * zo * bd;
          const fr = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.95, 0.8), frameMatS);
          fr.position.set(wx, mesh.position.y + h * 0.1, wz);
          fr.rotation.y = ry;
          const pn = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.78), paneMatS);
          pn.position.set(
            mesh.position.x + lxx * sx * (bw / 2 + 0.07) + lzx * zo * bd,
            mesh.position.y + h * 0.1,
            mesh.position.z + lxz * sx * (bw / 2 + 0.07) + lzz * zo * bd,
          );
          pn.rotation.y = ry + sx * Math.PI / 2;
          scene.add(fr, pn);
        }
      }
    }
    // 空调外机（成都自建房标配，隔台挂一台，朝向 ±z 立面）
    if (i % 2 === 0) {
      const ry2 = mesh.rotation.y;
      const lxx2 = Math.cos(ry2), lxz2 = -Math.sin(ry2);
      const lzx2 = Math.sin(ry2), lzz2 = Math.cos(ry2);
      const fsign = i % 4 === 0 ? 1 : -1;
      const acOff = ((i % 3) - 1) * bw * 0.22;
      const acBase1 = lxx2 * acOff + lzx2 * fsign * (bd / 2 + 0.18);
      const acBase2 = lxz2 * acOff + lzz2 * fsign * (bd / 2 + 0.18);
      const acBox = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.55, 0.3), new THREE.MeshStandardMaterial({ color: 0xa8abad, roughness: 0.6, metalness: 0.3 }));
      acBox.position.set(mesh.position.x + acBase1, mesh.position.y - h * 0.02, mesh.position.z + acBase2);
      acBox.rotation.y = ry2;
      const acFan = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.03, 14), new THREE.MeshStandardMaterial({ color: 0x35383b, roughness: 0.9 }));
      acFan.position.set(
        mesh.position.x + lxx2 * acOff + lzx2 * fsign * (bd / 2 + 0.34),
        mesh.position.y - h * 0.02,
        mesh.position.z + lxz2 * acOff + lzz2 * fsign * (bd / 2 + 0.34),
      );
      acFan.rotation.x = Math.PI / 2;
      acFan.rotateY(ry2);
      scene.add(acBox, acFan);
    }
    if (rand() < 0.4) {
      const gableMat = new THREE.MeshStandardMaterial({ color: 0x4a4d4f, roughness: 1 });
      const gHalf = bw / 2 + 0.3;
      const gRise = 0.85;
      const gLen = Math.hypot(gHalf, gRise);
      const gAng = Math.atan2(gRise, gHalf);
      const cy = Math.cos(mesh.rotation.y);
      const sy = Math.sin(mesh.rotation.y);
      for (const sx of [-1, 1]) {
        const slab = new THREE.Mesh(new THREE.BoxGeometry(gLen, 0.09, bd + 0.5), gableMat);
        const lx = sx * gHalf / 2;
        slab.position.set(
          mesh.position.x + lx * cy,
          mesh.position.y + h / 2 + 0.18 + gRise / 2,
          mesh.position.z - lx * sy,
        );
        slab.rotation.y = mesh.rotation.y;
        slab.rotation.z = sx * -gAng;
        scene.add(slab);
      }
    }
    if (rand() < 0.75) {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.95, 10), new THREE.MeshStandardMaterial({ color: 0x9aa0a4, roughness: 0.6, metalness: 0.3 }));
      tank.position.set(mesh.position.x + (rand() - 0.5) * bw * 0.4, mesh.position.y + h / 2 + 0.65, mesh.position.z + (rand() - 0.5) * bd * 0.4);
      scene.add(tank);
    }
    if (rand() < 0.65) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.06, 1.35), new THREE.MeshStandardMaterial({ color: 0x1d2c4a, roughness: 0.25, metalness: 0.4 }));
      panel.position.set(mesh.position.x + (rand() - 0.5) * bw * 0.35, mesh.position.y + h / 2 + 0.45, mesh.position.z + (rand() - 0.5) * bd * 0.35);
      panel.rotation.y = mesh.rotation.y + (rand() - 0.5) * 0.3;
      panel.rotation.x = -0.28;
      scene.add(panel);
    }
    const stairwell = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.95, 1.3), new THREE.MeshStandardMaterial({ map: ftex, roughness: 1 }));
    stairwell.position.set(mesh.position.x + (rand() - 0.5) * bw * 0.45, mesh.position.y + h / 2 + 0.6, mesh.position.z + (rand() - 0.5) * bd * 0.45);
    stairwell.rotation.y = mesh.rotation.y;
    scene.add(stairwell);
    const awning = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.06, bd * 0.72), new THREE.MeshStandardMaterial({ color: 0x7a4a3a, roughness: 0.9 }));
    awning.position.set(mesh.position.x + s.right.x * side * (bw / 2 + 0.5), mesh.position.y - h / 2 + 2.45, mesh.position.z + s.right.z * side * (bw / 2 + 0.5));
    awning.rotation.y = mesh.rotation.y;
    scene.add(awning);
    if (rand() < 0.5) {
      const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.7, 0.35), new THREE.MeshStandardMaterial({ color: 0x8a857a, roughness: 1 }));
      chimney.position.set(
        mesh.position.x + s.right.x * side * (bw / 2 - 0.7),
        mesh.position.y + h / 2 + 0.55,
        mesh.position.z + s.right.z * side * (bw / 2 - 0.7),
      );
      chimney.rotation.y = mesh.rotation.y;
      scene.add(chimney);
    }
    const drainPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, h, 6), new THREE.MeshStandardMaterial({ color: 0x3c4145, roughness: 0.6, metalness: 0.4 }));
    drainPipe.position.set(
      mesh.position.x + s.right.x * side * (bw / 2 + 0.08) + s.tangent.x * (bd / 2 - 0.25),
      mesh.position.y,
      mesh.position.z + s.right.z * side * (bw / 2 + 0.08) + s.tangent.z * (bd / 2 - 0.25),
    );
    scene.add(drainPipe);
    const shopSigns = ['小吃', '商店', '茶馆', '旅店', '修理'];
    const signAlong = (rand() - 0.5) * bd * 0.4;
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(1.9, 0.5),
      new THREE.MeshStandardMaterial({ map: makeSignTexture(shopSigns[i % shopSigns.length], '', '#7a3b2e', '#f2e3c8'), side: THREE.DoubleSide, roughness: 0.8 }),
    );
    sign.position.set(
      mesh.position.x + s.right.x * side * (bw / 2 + 0.22) + s.tangent.x * signAlong,
      mesh.position.y - h / 2 + 2.3,
      mesh.position.z + s.right.z * side * (bw / 2 + 0.22) + s.tangent.z * signAlong,
    );
    sign.rotation.y = mesh.rotation.y + Math.PI / 2;
    scene.add(sign);
    if (rand() < 0.55) {
      const ac = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.52, 0.72), new THREE.MeshStandardMaterial({ color: 0xb9bcba, roughness: 0.55, metalness: 0.35 }));
      const along = (rand() - 0.5) * bd * 0.5;
      ac.position.set(
        mesh.position.x + s.right.x * side * (bw / 2 + 0.16) + s.tangent.x * along,
        mesh.position.y - h / 2 + 2.1 + rand() * 1.2,
        mesh.position.z + s.right.z * side * (bw / 2 + 0.16) + s.tangent.z * along,
      );
      ac.rotation.y = mesh.rotation.y;
      scene.add(ac);
    }
  }
}

// 沿线电线杆与护栏（国道真实路况元素）
{
  const poleGeo = new THREE.CylinderGeometry(0.09, 0.13, 7.5, 7);
  poleGeo.translate(0, 3.75, 0);
  const armGeo = new THREE.BoxGeometry(1.7, 0.09, 0.09);
  armGeo.translate(0, 6.9, 0);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x6a5f4f, roughness: 1 });
  const poleCount = 56;
  const poles = new THREE.InstancedMesh(poleGeo, poleMat, poleCount);
  const arms = new THREE.InstancedMesh(armGeo, poleMat, poleCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < poleCount; i++) {
    const d = (i + 0.5) * (ROUTE_LEN / poleCount);
    const sm = sampleAtDist(d);
    const side = i % 2 === 0 ? -1 : 1;
    const off = side * 6.4;
    dummy.position.set(sm.p.x + sm.right.x * off, sm.p.y - 0.2, sm.p.z + sm.right.z * off);
    dummy.lookAt(dummy.position.x + sm.tangent.x, dummy.position.y, dummy.position.z + sm.tangent.z);
    dummy.updateMatrix();
    poles.setMatrixAt(i, dummy.matrix);
    arms.setMatrixAt(i, dummy.matrix);
  }
  scene.add(poles, arms);
  // 同侧电杆间垂线（每跨两端各一根，沿路采样成点防弯道横切，中段下垂）
  {
    const wireMat = new THREE.LineBasicMaterial({ color: 0x2c2f33, transparent: true, opacity: 0.8 });
    for (let i = 0; i < poleCount - 2; i++) {
      const d0 = (i + 0.5) * (ROUTE_LEN / poleCount);
      const d1 = (i + 2.5) * (ROUTE_LEN / poleCount);
      const offSide = (i % 2 === 0 ? -1 : 1) * 6.4;
      for (const endOff of [-0.8, 0.8]) {
        const pts: THREE.Vector3[] = [];
        for (let k = 0; k <= 14; k++) {
          const t = k / 14;
          const smp = sampleAtDist(d0 + t * (d1 - d0));
          const oo = offSide + endOff;
          pts.push(new THREE.Vector3(
            smp.p.x + smp.right.x * oo,
            smp.p.y + 6.7 - Math.sin(t * Math.PI) * 1.35,
            smp.p.z + smp.right.z * oo,
          ));
        }
        const wgeo = new THREE.BufferGeometry().setFromPoints(pts);
        scene.add(new THREE.Line(wgeo, wireMat));
      }
    }
  }
  scene.add(makeRibbon(-4.05, 0.1, 0.62, 0x9aa4ab));
  scene.add(makeRibbon(4.05, 0.1, 0.62, 0x9aa4ab));
  const postGeo = new THREE.BoxGeometry(0.12, 0.75, 0.12);
  postGeo.translate(0, 0.37, 0);
  const postCount = 200;
  const posts = new THREE.InstancedMesh(
    postGeo,
    new THREE.MeshStandardMaterial({ color: 0x8b959c, roughness: 0.7, metalness: 0.4 }),
    postCount,
  );
  const reflGeo = new THREE.BoxGeometry(0.05, 0.1, 0.02);
  const refls = new THREE.InstancedMesh(reflGeo, new THREE.MeshStandardMaterial({ color: 0x9c2b1e, roughness: 0.35, emissive: 0x3a0d08 }), postCount);
  for (let i = 0; i < postCount; i++) {
    const d = (i / postCount) * ROUTE_LEN;
    const sm = sampleAtDist(d);
    const side = i % 2 === 0 ? -1 : 1;
    dummy.position.set(sm.p.x + sm.right.x * side * 4.05, sm.p.y, sm.p.z + sm.right.z * side * 4.05);
    dummy.rotation.set(0, Math.atan2(sm.tangent.x, sm.tangent.z), 0);
    dummy.updateMatrix();
    posts.setMatrixAt(i, dummy.matrix);
    // 反光钉：立柱朝路面侧小红片
    dummy.position.set(sm.p.x + sm.right.x * side * 3.97, sm.p.y + 0.52, sm.p.z + sm.right.z * side * 3.97);
    dummy.updateMatrix();
    refls.setMatrixAt(i, dummy.matrix);
  }
  scene.add(posts, refls);
  // 国道里程碑（左侧白桩+黑顶，间距约 145m）
  {
    const mileCount = 48;
    const mileGeo = new THREE.BoxGeometry(0.3, 0.8, 0.18);
    mileGeo.translate(0, 0.4, 0);
    const mileTopGeo = new THREE.BoxGeometry(0.32, 0.14, 0.2);
    mileTopGeo.translate(0, 0.73, 0);
    const miles = new THREE.InstancedMesh(mileGeo, new THREE.MeshStandardMaterial({ color: 0xd8d2c2, roughness: 1 }), mileCount);
    const mileTops = new THREE.InstancedMesh(mileTopGeo, new THREE.MeshStandardMaterial({ color: 0x2e2e2e, roughness: 1 }), mileCount);
    for (let i = 0; i < mileCount; i++) {
      const d = ((i + 0.5) / mileCount) * ROUTE_LEN;
      const sm = sampleAtDist(d);
      const off = -4.75;
      dummy.position.set(sm.p.x + sm.right.x * off, heightAt(sm.u, off), sm.p.z + sm.right.z * off);
      dummy.rotation.set(0, Math.atan2(sm.tangent.x, sm.tangent.z), 0);
      dummy.updateMatrix();
      miles.setMatrixAt(i, dummy.matrix);
      mileTops.setMatrixAt(i, dummy.matrix);
    }
    scene.add(miles, mileTops);
  }
}

// ---------- 摩托车 ----------
interface BikeBuild { group: THREE.Group; rider: THREE.Group; wheels: THREE.Group[]; tailMat: THREE.MeshBasicMaterial }
function buildBike(): BikeBuild {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ map: paintTex, roughness: 0.38, metalness: 0.3 });
  const tireMat = new THREE.MeshStandardMaterial({ map: treadTex, roughness: 0.95 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x22252a, roughness: 0.8 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0xb9c0c4, roughness: 0.35, metalness: 0.6 });
  const boxMat = new THREE.MeshStandardMaterial({ map: boxTex, roughness: 0.7 });
  const lidMat = new THREE.MeshStandardMaterial({ map: boxTex, color: 0xb8beb8, roughness: 0.65 });

  const wheels: THREE.Group[] = [];
  for (const z of [0.78, -0.72]) {
    const wg = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.09, 14, 36), tireMat);
    tire.rotation.y = Math.PI / 2;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.025, 8, 28), metalMat);
    rim.rotation.y = Math.PI / 2;
    wg.add(tire, rim);
    for (let sp = 0; sp < 6; sp++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.39, 0.016), metalMat);
      spoke.rotation.x = (sp * Math.PI) / 6;
      wg.add(spoke);
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.18, 10), metalMat);
    hub.rotation.z = Math.PI / 2;
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.02, 16), metalMat);
    disc.rotation.z = Math.PI / 2;
    disc.position.x = 0.06;
    wg.add(hub, disc);
    if (z > 0) {
      // 前轮双侧刹车盘 + 打孔（两侧各 6 孔深色圆点）
      const discL = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.02, 16), metalMat);
      discL.rotation.z = Math.PI / 2;
      discL.position.x = -0.06;
      wg.add(discL);
      for (const hx of [-0.062, 0.062]) {
        for (let hi = 0; hi < 6; hi++) {
          const ha = (hi / 6) * Math.PI * 2 + 0.3;
          const holeDot = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.026, 6), darkMat);
          holeDot.rotation.z = Math.PI / 2;
          holeDot.position.set(hx, Math.cos(ha) * 0.085, Math.sin(ha) * 0.085);
          wg.add(holeDot);
        }
      }
    }
    if (z < 0) {
      // 后链轮：左侧齿盘 + 12 齿（链条侧，步行侧视可见）
      const sprocket = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.015, 18), darkMat);
      sprocket.rotation.z = Math.PI / 2;
      sprocket.position.x = -0.075;
      wg.add(sprocket);
      for (let ti = 0; ti < 12; ti++) {
        const a = (ti / 12) * Math.PI * 2;
        const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.03, 0.026), darkMat);
        tooth.position.set(-0.075, Math.cos(a) * 0.105, Math.sin(a) * 0.105);
        tooth.rotation.x = -a;
        wg.add(tooth);
      }
    }
    wg.position.set(0, 0.34, z);
    g.add(wg);
    wheels.push(wg);
  }
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 1.35), bodyMat);
  body.position.set(0, 0.6, -0.05);
  const tank = new THREE.Mesh(new THREE.SphereGeometry(0.3, 18, 14), bodyMat);
  tank.scale.set(0.72, 0.52, 1.35);
  tank.position.set(0, 0.82, 0.22);
  const tankBag = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.13, 0.42), new THREE.MeshStandardMaterial({ color: 0x24272a, roughness: 0.95 }));
  tankBag.position.set(0, 0.99, 0.18);
  for (const sx of [-1, 1]) {
    const kneePadBike = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.16, 0.3), new THREE.MeshStandardMaterial({ color: 0x1e2022, roughness: 0.95 }));
    kneePadBike.position.set(sx * 0.19, 0.78, 0.3);
    kneePadBike.rotation.z = sx * -0.3;
    g.add(kneePadBike);
  }
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.11, 0.6), darkMat);
  seat.position.set(0, 0.8, -0.42);
  const pillion = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.08, 0.3), new THREE.MeshStandardMaterial({ color: 0x3a3d40, roughness: 0.9 }));
  pillion.position.set(0, 0.88, -0.55);
  const engine = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.3, 0.52), new THREE.MeshStandardMaterial({ color: 0x3a3f42, roughness: 0.45, metalness: 0.55 }));
  engine.position.set(0, 0.38, 0.05);
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.85, 8), metalMat);
  exhaust.rotation.x = Math.PI / 2 - 0.08;
  exhaust.position.set(0.24, 0.36, -0.25);
  const muffler = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.42, 10), metalMat);
  muffler.rotation.x = Math.PI / 2 - 0.08;
  muffler.position.set(0.27, 0.44, -0.68);
  const mufflerCap = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.064, 0.03, 10), darkMat);
  mufflerCap.rotation.x = Math.PI / 2 - 0.08;
  mufflerCap.position.set(0.27, 0.457, -0.895);
  const mufflerHole = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.036, 10), new THREE.MeshStandardMaterial({ color: 0x0c0d0e, roughness: 1 }));
  mufflerHole.rotation.x = Math.PI / 2 - 0.08;
  mufflerHole.position.set(0.27, 0.459, -0.9);
  const fork = new THREE.Group();
  for (const fx of [-0.09, 0.09]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.82, 8), metalMat);
    leg.position.set(fx, 0.68, 0.69);
    leg.rotation.x = -0.28;
    fork.add(leg);
  }
  const frontFender = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.55), bodyMat);
  frontFender.position.set(0, 0.7, 0.8);
  frontFender.rotation.x = -0.18;
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.62, 8), metalMat);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, 1.04, 0.6);
  const barBrace = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.2, 6), metalMat);
  barBrace.position.set(0, 1.13, 0.6);
  g.add(body, tank, tankBag, seat, pillion, engine, exhaust, muffler, mufflerCap, mufflerHole, fork, frontFender, bar, barBrace);
  // 侧整流罩 / 水箱 / 发动机下护板 / 左侧摇臂与链条 / 后挡泥板与牌照
  for (const sx of [-1, 1]) {
    const shroud = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.3, 0.55), bodyMat);
    shroud.position.set(sx * 0.21, 0.68, 0.38);
    shroud.rotation.z = sx * -0.32;
    g.add(shroud);
  }
  const radiator = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.06), darkMat);
  radiator.position.set(0, 0.62, 0.52);
  radiator.rotation.x = -0.2;
  const skid = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.05, 0.45), metalMat);
  skid.position.set(0, 0.2, 0.15);
  skid.rotation.x = 0.12;
  const swingarm = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.1, 0.75), darkMat);
  swingarm.position.set(-0.17, 0.37, -0.38);
  const chainRun = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 0.72), darkMat);
  chainRun.position.set(-0.21, 0.43, -0.38);
  const rearFender = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.5), bodyMat);
  rearFender.position.set(0, 0.72, -0.8);
  rearFender.rotation.x = 0.35;
  for (const sx of [-1, 1]) {
    const rackRail = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.5, 6), metalMat);
    rackRail.rotation.x = Math.PI / 2;
    rackRail.position.set(sx * 0.18, 0.78, -0.7);
    g.add(rackRail);
  }
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.15, 0.02), new THREE.MeshBasicMaterial({ color: 0xe8e6df }));
  plate.position.set(0, 0.6, -1.03);
  plate.rotation.x = 0.2;
  g.add(radiator, skid, swingarm, chainRun, rearFender, plate);
  // 防摔杠（ADV 标志：发动机两侧横杆+前后竖杆，黑色钢管）
  for (const sx of [-1, 1]) {
    const crashMain = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.52, 8), darkMat);
    crashMain.rotation.x = Math.PI / 2;
    crashMain.position.set(sx * 0.27, 0.48, 0.12);
    const crashFront = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.3, 8), darkMat);
    crashFront.position.set(sx * 0.27, 0.42, 0.36);
    const crashRear = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.3, 8), darkMat);
    crashRear.position.set(sx * 0.27, 0.42, -0.12);
    g.add(crashMain, crashFront, crashRear);
  }
  for (const sx of [-1, 1]) {
    const shock = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.34, 8), metalMat);
    shock.position.set(sx * 0.17, 0.52, -0.52);
    shock.rotation.x = 0.35;
    const spring = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.18, 8), new THREE.MeshStandardMaterial({ color: 0x8a3324, roughness: 0.6 }));
    spring.position.set(sx * 0.17, 0.47, -0.55);
    spring.rotation.x = 0.35;
    g.add(shock, spring);
  }
  const sideStand = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.45, 6), darkMat);
  sideStand.rotation.z = 0.5;
  sideStand.position.set(-0.3, 0.2, 0.05);
  sideStand.name = 'sideStand';
  sideStand.visible = false;
  g.add(sideStand);
  for (const sx of [-1, 1]) {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.13, 8), darkMat);
    grip.rotation.z = Math.PI / 2;
    grip.position.set(sx * 0.3, 1.04, 0.6);
    const indicatorF = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.05), new THREE.MeshBasicMaterial({ color: 0xff8c3a }));
    indicatorF.position.set(sx * 0.38, 1.02, 0.68);
    const handGuard = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.04), darkMat);
    handGuard.position.set(sx * 0.34, 1.06, 0.68);
    handGuard.rotation.x = -0.3;
    g.add(grip, indicatorF, handGuard);
  }
  for (const sx of [-1, 1]) {
    const pannier = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.34, 0.5), boxMat);
    pannier.position.set(sx * 0.34, 0.55, -0.62);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.06, 0.52), lidMat);
    lid.position.set(sx * 0.34, 0.74, -0.62);
    const rearStrip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.2, 0.02), new THREE.MeshStandardMaterial({ color: 0xc9cdc6, roughness: 0.5 }));
    rearStrip.position.set(sx * 0.34, 0.56, -0.89);
    const indicator = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.05), new THREE.MeshBasicMaterial({ color: 0xff8c3a }));
    indicator.position.set(sx * 0.44, 0.72, -0.95);
    g.add(pannier, lid, rearStrip, indicator);
    for (const ez of [-0.87, -0.37]) {
      const lidEdge = new THREE.Mesh(new THREE.BoxGeometry(0.215, 0.025, 0.03), darkMat);
      lidEdge.position.set(sx * 0.34, 0.75, ez);
      g.add(lidEdge);
    }
    for (const cx of [-0.085, 0.085]) {
      const cornerGuard = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.3, 0.02), metalMat);
      cornerGuard.position.set(sx * 0.34 + cx, 0.55, -0.88);
      g.add(cornerGuard);
    }
    for (const lz of [-0.78, -0.46]) {
      const latch = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.09, 0.06), metalMat);
      latch.position.set(sx * 0.45, 0.68, lz);
      g.add(latch);
    }
    const mirrorStalk = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.22, 6), darkMat);
    mirrorStalk.position.set(sx * 0.36, 1.14, 0.6);
    mirrorStalk.rotation.z = sx * -0.35;
    const mirror = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), darkMat);
    mirror.scale.set(1.45, 0.95, 0.45);
    mirror.position.set(sx * 0.4, 1.24, 0.58);
    g.add(mirrorStalk, mirror);
  }
  const topBox = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.26, 0.4), boxMat);
  topBox.position.set(0, 0.88, -0.8);
  const topLid = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.42), lidMat);
  topLid.position.set(0, 1.03, -0.8);
  g.add(topBox, topLid);
  // 尾箱背面凹板 + 反光条 + 锁扣（追逐镜头正对尾箱背面）
  const topRearPanel = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.17, 0.02), lidMat);
  topRearPanel.position.set(0, 0.89, -1.01);
  const topReflector = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.045, 0.02), new THREE.MeshBasicMaterial({ color: 0xff5544 }));
  topReflector.position.set(0, 0.89, -1.025);
  const topLatch = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, 0.03), metalMat);
  topLatch.position.set(0, 1.0, -1.01);
  g.add(topRearPanel, topReflector, topLatch);
  const rollBagTop = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.28, 4, 12), new THREE.MeshStandardMaterial({ color: 0x4a4d42, roughness: 1 }));
  rollBagTop.rotation.z = Math.PI / 2;
  rollBagTop.position.set(0, 1.2, -0.8);
  g.add(rollBagTop);
  for (const strapX of [-0.16, 0.16]) {
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.016, 6, 16), darkMat);
    strap.rotation.y = Math.PI / 2;
    strap.position.set(strapX, 1.2, -0.8);
    g.add(strap);
  }
  const windshield = new THREE.Mesh(
    new THREE.PlaneGeometry(0.36, 0.42),
    new THREE.MeshStandardMaterial({ color: 0xbfd4da, transparent: true, opacity: 0.3, roughness: 0.15, side: THREE.DoubleSide }),
  );
  windshield.position.set(0, 1.14, 0.76);
  windshield.rotation.x = -0.35;
  const shieldEdge = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.36, 6), darkMat);
  shieldEdge.rotation.z = Math.PI / 2;
  shieldEdge.rotation.x = -0.35;
  shieldEdge.position.set(0, 1.34, 0.69);
  g.add(shieldEdge);
  g.add(windshield);
  const lamp = new THREE.Mesh(new THREE.CircleGeometry(0.09, 12), new THREE.MeshBasicMaterial({ color: 0xffe9b0 }));
  lamp.position.set(0, 0.8, 0.87);
  const tailMat = new THREE.MeshBasicMaterial({ color: 0x8a241c });
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.07, 0.04), tailMat);
  tail.position.set(0, 0.74, -1.01);
  g.add(lamp, tail);

  const rider = new THREE.Group();
  const jacketMat = new THREE.MeshStandardMaterial({ map: jacketTex, roughness: 0.85 });
  const jacketLight = new THREE.MeshStandardMaterial({ map: jacketTex, color: 0xd8d8d8, roughness: 0.85 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x474d42, roughness: 0.95 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd9b48f, roughness: 0.8 });
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.26, 0.58, 14), jacketMat);
  torso.scale.set(1, 1, 0.78);
  torso.position.set(0, 1.18, -0.05);
  torso.rotation.x = 0.32;
  for (const sx of [-1, 1]) {
    const sidePanel = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 0.24), jacketLight);
    sidePanel.position.set(sx * 0.2, 1.18, -0.05);
    sidePanel.rotation.x = 0.32;
    rider.add(sidePanel);
  }
  const hips = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), pantsMat);
  hips.scale.set(1.05, 0.75, 1.1);
  hips.position.set(0, 0.92, -0.18);
  const jacketHem = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.14, 0.28), jacketMat);
  jacketHem.position.set(0, 0.98, -0.14);
  jacketHem.rotation.x = 0.32;
  const neckCurtain = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.16, 12), jacketMat);
  neckCurtain.position.set(0, 1.49, -0.1);
  neckCurtain.rotation.x = 0.32;
  const neckTail = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.17, 0.035), jacketMat);
  neckTail.position.set(0, 1.39, -0.2);
  neckTail.rotation.x = 0.5;
  const neckRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.22, 10), jacketMat);
  neckRoll.rotation.z = Math.PI / 2;
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.035, 8, 14), jacketMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 1.52, 0.0);
  rider.add(collar);
  neckRoll.position.set(0, 1.47, -0.13);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.155, 16, 12), skinMat);
  head.position.set(0, 1.58, 0.06);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.195, 16, 12), new THREE.MeshStandardMaterial({ color: 0x394047, roughness: 0.25, metalness: 0.15 }));
  helmet.position.set(0, 1.6, 0.03);
  helmet.scale.set(1, 0.92, 1.32);
  const helmetRim = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.19, 0.06, 14), helmet.material as THREE.MeshStandardMaterial);
  helmetRim.scale.set(1, 1, 1.28);
  helmetRim.position.set(0, 1.52, 0.03);
  const helmetRidge = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, 0.24), helmet.material as THREE.MeshStandardMaterial);
  helmetRidge.position.set(0, 1.79, 0.02);
  helmetRidge.rotation.x = 0.35;
  rider.add(helmetRidge);
  const helmetTrim = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.03, 0.02), new THREE.MeshBasicMaterial({ color: 0xc9cdc6 }));
  helmetTrim.position.set(0, 1.54, -0.23);
  helmetTrim.rotation.x = 0.35;
  rider.add(helmetTrim);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, 0.02), new THREE.MeshStandardMaterial({ color: 0x10151a, roughness: 0.15, metalness: 0.3 }));
  visor.position.set(0, 1.57, 0.21);
  visor.rotation.x = -0.15;
  const helmetPeak = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.025, 0.16), helmet.material as THREE.MeshStandardMaterial);
  helmetPeak.position.set(0, 1.7, 0.19);
  helmetPeak.rotation.x = -0.25;
  const chinBar = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.14), helmet.material as THREE.MeshStandardMaterial);
  chinBar.position.set(0, 1.5, 0.17);
  const rollBag = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.24, 4, 10), new THREE.MeshStandardMaterial({ color: 0x5a5c48, roughness: 1 }));
  rollBag.rotation.z = Math.PI / 2;
  rollBag.rotation.x = 0.32;
  rollBag.position.set(0, 1.0, -0.3);
  const backPanel = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.42, 0.06), jacketLight);
  backPanel.position.set(0, 1.22, -0.24);
  backPanel.rotation.x = 0.32;
  const backHump = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), jacketLight);
  backHump.scale.set(1.15, 0.75, 0.6);
  backHump.position.set(0, 1.4, -0.2);
  backHump.rotation.x = 0.32;
  const seamMat = new THREE.MeshStandardMaterial({ color: 0x1e2022, roughness: 0.95 });
  const seam1 = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.025, 0.02), seamMat);
  seam1.position.set(0, 1.32, -0.285);
  seam1.rotation.x = 0.32;
  const seam2 = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.025, 0.02), seamMat);
  seam2.position.set(0, 1.16, -0.295);
  seam2.rotation.x = 0.32;
  const zipperStrip = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.4, 0.015), new THREE.MeshStandardMaterial({ color: 0xc9cdc6, roughness: 0.35, metalness: 0.6 }));
  zipperStrip.position.set(0, 1.24, -0.29);
  zipperStrip.rotation.x = 0.32;
  rider.add(zipperStrip);
  for (const sx of [-1, 1]) {
    const sideStripe = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.05, 0.22), new THREE.MeshStandardMaterial({ color: 0xd8d8d8, roughness: 0.4 }));
    sideStripe.position.set(sx * 0.185, 1.62, 0.05);
    rider.add(sideStripe);
  }
  const reflector = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.05, 0.02), new THREE.MeshBasicMaterial({ color: 0xcfd6d8 }));
  reflector.position.set(0, 1.32, -0.29);
  reflector.rotation.x = 0.32;
  const helmetSpoiler = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.14), helmet.material as THREE.MeshStandardMaterial);
  helmetSpoiler.position.set(0, 1.7, -0.17);
  helmetSpoiler.rotation.x = 0.45;
  const helmetStripe = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.02, 0.3), new THREE.MeshStandardMaterial({ color: 0xd8d8d8, roughness: 0.4 }));
  helmetStripe.position.set(0, 1.775, -0.01);
  helmetStripe.rotation.x = 0.35;
  for (const sx of [-1, 1]) {
    const earPod = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), helmet.material as THREE.MeshStandardMaterial);
    earPod.scale.set(0.45, 0.85, 1.1);
    earPod.position.set(sx * 0.17, 1.57, 0.02);
    rider.add(earPod);
  }
  const helmetRearLight = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.035, 0.02), new THREE.MeshBasicMaterial({ color: 0xff5544 }));
  helmetRearLight.position.set(0, 1.6, -0.2);
  helmetRearLight.rotation.x = 0.35;
  for (const sx of [-1, 1]) {
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, 0.02), darkMat);
    vent.position.set(sx * 0.08, 1.68, -0.16);
    vent.rotation.x = 0.35;
    rider.add(vent);
  }
  const zipperPull = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.09, 0.015), new THREE.MeshBasicMaterial({ color: 0xc9cdc6 }));
  zipperPull.position.set(0, 1.42, -0.28);
  zipperPull.rotation.x = 0.32;
  rider.add(zipperPull);
  const strapMat = new THREE.MeshStandardMaterial({ color: 0x1e2022, roughness: 0.95 });
  const strapL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.42, 0.02), strapMat);
  strapL.position.set(-0.1, 1.24, -0.285);
  strapL.rotation.x = 0.32;
  const strapR = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.42, 0.02), strapMat);
  strapR.position.set(0.1, 1.24, -0.285);
  strapR.rotation.x = 0.32;
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.09, 0.03), strapMat);
  belt.position.set(0, 0.99, -0.27);
  belt.rotation.x = 0.32;
  rider.add(torso, hips, jacketHem, neckRoll, head, helmet, visor, chinBar, helmetPeak, rollBag, backPanel, backHump, seam1, seam2, reflector, helmetSpoiler, helmetStripe, helmetRim, helmetRearLight, strapL, strapR, belt, neckCurtain, neckTail);
  for (const sx of [-1, 1]) {
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), jacketLight);
    shoulder.scale.set(1.45, 0.85, 1);
    shoulder.position.set(sx * 0.28, 1.4, 0.02);
    const shoulderShell = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), seamMat);
    shoulderShell.scale.set(1.3, 0.55, 0.95);
    shoulderShell.position.set(sx * 0.28, 1.47, 0.03);
    shoulderShell.rotation.z = sx * -0.25;
    const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.26, 4, 10), jacketLight);
    upperArm.position.set(sx * 0.28, 1.28, 0.14);
    upperArm.rotation.x = 0.55;
    upperArm.rotation.z = sx * -0.18;
    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.3, 4, 10), jacketMat);
    forearm.position.set(sx * 0.3, 1.12, 0.4);
    forearm.rotation.x = 1.25;
    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), new THREE.MeshStandardMaterial({ color: 0x6b4a33, roughness: 0.8 }));
    glove.position.set(sx * 0.3, 1.05, 0.58);
    const gauntlet = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.12, 10), jacketMat);
    gauntlet.position.set(sx * 0.3, 1.12, 0.48);
    gauntlet.rotation.x = 1.25;
    rider.add(gauntlet);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.3, 4, 10), pantsMat);
    thigh.position.set(sx * 0.24, 0.8, 0.02);
    thigh.rotation.x = 1.35;
    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.28, 4, 10), pantsMat);
    shin.position.set(sx * 0.26, 0.55, 0.18);
    shin.rotation.x = 0.25;
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.17, 0.27), darkMat);
    boot.position.set(sx * 0.26, 0.44, 0.1);
    const elbowPad = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), jacketMat);
    elbowPad.position.set(sx * 0.33, 1.22, 0.3);
    const kneePad = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), jacketMat);
    kneePad.position.set(sx * 0.27, 0.72, 0.24);
    // 袖外侧反光条（追逐侧后视可见）
    const sleeveStripe = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.3, 0.018), new THREE.MeshStandardMaterial({ color: 0xcfd6d8, roughness: 0.4 }));
    sleeveStripe.position.set(sx * 0.345, 1.28, 0.14);
    sleeveStripe.rotation.x = 0.55;
    sleeveStripe.rotation.z = sx * -0.18;
    rider.add(shoulder, shoulderShell, upperArm, forearm, elbowPad, glove, thigh, shin, kneePad, boot, sleeveStripe);
  }
  g.add(rider);
  return { group: g, rider, wheels, tailMat };
}
const heroBike = buildBike();
scene.add(heroBike.group);
const headlight = new THREE.SpotLight(0xffe6b0, 26, 70, 0.55, 0.6, 1.2);
headlight.position.set(0, 0.82, 0.75);
headlight.target.position.set(0, 0.1, 9);
heroBike.group.add(headlight, headlight.target);

// ---------- 人物（灰盒） ----------
function makeFigure(bodyColor: number, withPack = false): THREE.Group {
  const g = new THREE.Group();
  const jacket = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.9 });
  const pants = new THREE.MeshStandardMaterial({ color: 0x2b2e33, roughness: 0.95 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xd9b48f, roughness: 0.8 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1a1714, roughness: 0.95 });
  for (const sx of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.5, 4, 10), pants);
    leg.position.set(sx * 0.11, 0.42, 0);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.09, 0.25), new THREE.MeshStandardMaterial({ color: 0x1e1c1a, roughness: 0.9 }));
    boot.position.set(sx * 0.11, 0.05, 0.05);
    const upperArmF = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.24, 4, 10), jacket);
    upperArmF.position.set(sx * 0.31, 1.2, 0.01);
    upperArmF.rotation.z = sx * 0.12;
    const elbowF = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), jacket);
    elbowF.position.set(sx * 0.335, 1.04, 0.03);
    const forearmF = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.22, 4, 10), jacket);
    forearmF.position.set(sx * 0.33, 0.92, 0.085);
    forearmF.rotation.x = -0.45;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), skin);
    hand.position.set(sx * 0.33, 0.8, 0.15);
    g.add(leg, boot, upperArmF, elbowF, forearmF, hand);
  }
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.45, 4, 12), jacket);
  torso.position.y = 1.08;
  const coatSkirt = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.22, 0.38, 12), jacket);
  coatSkirt.position.y = 0.78;
  const shoulders = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), jacket);
  shoulders.scale.set(1.2, 0.62, 0.85);
  shoulders.position.y = 1.34;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.12, 8), skin);
  neck.position.y = 1.5;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.135, 16, 12), skin);
  head.position.y = 1.66;
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.145, 16, 12), hairMat);
  hair.scale.set(1, 0.78, 1.02);
  hair.position.set(0, 1.72, -0.025);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1a1512 });
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.02, 0.012), eyeMat);
    eye.position.set(sx * 0.052, 1.69, 0.122);
    g.add(eye);
  }
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.014, 0.012), eyeMat);
  mouth.position.set(0, 1.595, 0.12);
  g.add(mouth);
  if (!withPack) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.16, 0.07, 12), hairMat);
    cap.position.y = 1.78;
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.02, 0.14), hairMat);
    brim.position.set(0, 1.76, 0.17);
    g.add(cap, brim);
  }
  g.add(torso, coatSkirt, shoulders, neck, head, hair);
  // 围巾 + coat 口袋 + 鼻（步行近景细节）
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.038, 8, 14), new THREE.MeshStandardMaterial({ color: 0x6e3a2c, roughness: 1 }));
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 1.5;
  const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.22, 0.03), scarf.material as THREE.MeshStandardMaterial);
  scarfTail.position.set(0.07, 1.36, 0.16);
  scarfTail.rotation.x = 0.15;
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.05, 0.035), skin);
  nose.position.set(0, 1.655, 0.132);
  g.add(scarf, scarfTail, nose);
  for (const sx of [-1, 1]) {
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.13, 0.03), pants);
    pocket.position.set(sx * 0.1, 0.84, 0.185);
    g.add(pocket);
  }
  if (withPack) {
    const packMat = new THREE.MeshStandardMaterial({ color: 0x5c4a33, roughness: 1 });
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.52, 0.2), packMat);
    pack.position.set(0, 1.12, -0.3);
    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.22), packMat);
    flap.position.set(0, 1.36, -0.3);
    g.add(pack, flap);
  }
  return g;
}
const playerFigure = makeFigure(0x1c1e20, true);
playerFigure.visible = false;
scene.add(playerFigure);

// ---------- 建筑 ----------
function makeBuilding(w: number, h: number, d: number, wall: number, roofColor: number, windows = false): THREE.Group {
  const g = new THREE.Group();
  const wallTex = plasterTex.clone();
  wallTex.needsUpdate = true;
  wallTex.repeat.set(Math.max(1, Math.round(w / 3)), Math.max(1, Math.round(h / 3)));
  const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, color: wall, roughness: 1 });
  const walls = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
  walls.position.y = h / 2;
  g.add(walls);
  const stoneBase = new THREE.Mesh(new THREE.BoxGeometry(w + 0.18, 0.5, d + 0.18), new THREE.MeshStandardMaterial({ color: 0x6e6a62, roughness: 1 }));
  stoneBase.position.y = 0.25;
  g.add(stoneBase);
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x4a3826, roughness: 1 });
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.9, 0.08), woodMat);
  door.position.set(-w * 0.22, 0.95, d / 2 + 0.04);
  const beam = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, 0.16, 0.1), woodMat);
  beam.position.set(0, h - 0.3, d / 2 + 0.05);
  g.add(door, beam);
  const doorStep = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.16, 0.55), new THREE.MeshStandardMaterial({ color: 0x8a857a, roughness: 1 }));
  doorStep.position.set(-w * 0.22, 0.08, d / 2 + 0.3);
  g.add(doorStep);
  const lantern = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.2, 0.1),
    new THREE.MeshStandardMaterial({ color: 0x3a2c1c, emissive: 0xff9a44, emissiveIntensity: 0.7, roughness: 0.6 }),
  );
  lantern.position.set(-w * 0.22 + 0.78, 1.9, d / 2 + 0.12);
  const lanternCap = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.04, 0.14), woodMat);
  lanternCap.position.set(-w * 0.22 + 0.78, 2.02, d / 2 + 0.12);
  g.add(lantern, lanternCap);
  const doorCanopy = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.05, 0.62), woodMat);
  doorCanopy.position.set(-w * 0.22, 2.05, d / 2 + 0.3);
  doorCanopy.rotation.x = -0.22;
  g.add(doorCanopy);
  for (const sx of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.15, h, 0.1), woodMat);
    post.position.set(sx * (w / 2 - 0.18), h / 2, d / 2 + 0.04);
    g.add(post);
  }
  // 双坡瓦屋顶（沿纵深方向起脊），替代之前的金字塔锥顶；瓦纹理按坡面尺寸克隆重复防拉伸
  const halfW = w / 2 + 0.35;
  const rise = 1.7;
  const slopeLen = Math.hypot(halfW, rise);
  const slopeAng = Math.atan2(rise, halfW);
  const roofTex = tileTex.clone();
  roofTex.needsUpdate = true;
  roofTex.repeat.set(Math.max(1, Math.round(slopeLen / 1.6)), Math.max(2, Math.round(d / 1.6)));
  const roofMat = new THREE.MeshStandardMaterial({ map: roofTex, color: 0xcccccc, roughness: 1, side: THREE.DoubleSide });
  for (const sx of [-1, 1]) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.09, d + 0.5), roofMat);
    slab.position.set(sx * halfW / 2, h + rise / 2, 0);
    slab.rotation.z = sx * -slopeAng;
    g.add(slab);
  }
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-w / 2, 0);
  gableShape.lineTo(w / 2, 0);
  gableShape.lineTo(0, rise);
  gableShape.lineTo(-w / 2, 0);
  for (const sz of [-1, 1]) {
    const gable = new THREE.Mesh(new THREE.ShapeGeometry(gableShape), wallMat);
    gable.position.set(0, h, sz * (d / 2));
    if (sz < 0) gable.rotation.y = Math.PI;
    g.add(gable);
  }
  const ridgeCap = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, d + 0.6), roofMat);
  ridgeCap.position.set(0, h + rise + 0.04, 0);
  g.add(ridgeCap);
  for (const sx of [-1, 1]) {
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.16, d + 0.5), woodMat);
    fascia.position.set(sx * (halfW - 0.02), h + 0.02, 0);
    g.add(fascia);
  }
  const gutterMat = new THREE.MeshStandardMaterial({ color: 0x3c4145, roughness: 0.6, metalness: 0.4 });
  for (const sx of [-1, 1]) {
    const gutter = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, d + 0.55), gutterMat);
    gutter.position.set(sx * (halfW + 0.05), h - 0.06, 0);
    const downspout = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, h, 8), gutterMat);
    downspout.position.set(sx * (halfW + 0.05), h / 2, d / 2 + 0.15);
    g.add(gutter, downspout);
  }
  const paneLit = new THREE.MeshStandardMaterial({ color: 0x3a2c1c, emissive: 0xff9a44, emissiveIntensity: 0.55, roughness: 0.4 });
  const paneDark = new THREE.MeshStandardMaterial({ color: 0x1d242e, roughness: 0.3, metalness: 0.2 });
  if (windows) {
    for (let fy = 0; fy < 2; fy++) {
      for (let fx = -1; fx <= 1; fx++) {
        const lit = (fx + fy + 2) % 3 === 0;
        const win = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.1), lit ? paneLit : paneDark);
        win.position.set(fx * (w / 3.2), 1.6 + fy * 2.1, d / 2 + 0.02);
        g.add(win);
      }
    }
  } else {
    for (const wx of [-w * 0.28, w * 0.24]) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.15, 0.06), woodMat);
      frame.position.set(wx, h * 0.62, d / 2 + 0.03);
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.0), wx < 0 ? paneLit : paneDark);
      pane.position.set(wx, h * 0.62, d / 2 + 0.07);
      const shutterL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.05, 0.04), woodMat);
      shutterL.position.set(wx - 0.62, h * 0.62, d / 2 + 0.05);
      const shutterR = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.05, 0.04), woodMat);
      shutterR.position.set(wx + 0.62, h * 0.62, d / 2 + 0.05);
      g.add(frame, pane, shutterL, shutterR);
    }
  }
  // 正面空调外机 + 排水管（步行近景）
  {
    const acBoxB = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.55, 0.3), new THREE.MeshStandardMaterial({ color: 0xa8abad, roughness: 0.6, metalness: 0.3 }));
    acBoxB.position.set(w * 0.3, h * 0.66, d / 2 + 0.18);
    const acFanB = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.03, 14), new THREE.MeshStandardMaterial({ color: 0x35383b, roughness: 0.9 }));
    acFanB.rotation.x = Math.PI / 2;
    acFanB.position.set(w * 0.3, h * 0.66, d / 2 + 0.34);
    const drain = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, h * 0.62, 6), new THREE.MeshStandardMaterial({ color: 0x8b959c, roughness: 0.7 }));
    drain.position.set(w * 0.3 + 0.45, h * 0.34, d / 2 + 0.08);
    g.add(acBoxB, acFanB, drain);
  }
  // 侧墙与背墙窗（避免步行视角看到整面空白墙）
  for (const sx of [-1, 1]) {
    const sFrame = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.92, 0.78), woodMat);
    sFrame.position.set(sx * (w / 2 + 0.03), h * 0.58, -d * 0.08);
    const sPane = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.78), sx < 0 ? paneDark : paneLit);
    sPane.position.set(sx * (w / 2 + 0.07), h * 0.58, -d * 0.08);
    sPane.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
    const mullV = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.78, 0.05), woodMat);
    mullV.position.set(sx * (w / 2 + 0.09), h * 0.58, -d * 0.08);
    const mullH = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 0.58), woodMat);
    mullH.position.set(sx * (w / 2 + 0.09), h * 0.58, -d * 0.08);
    const sideBeam = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, d * 0.9), woodMat);
    sideBeam.position.set(sx * (w / 2 + 0.04), h * 0.84, 0);
    const sideBoard = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, d * 0.9), woodMat);
    sideBoard.position.set(sx * (w / 2 + 0.03), h * 0.38, 0);
    g.add(sFrame, sPane, mullV, mullH, sideBeam, sideBoard);
  }
  const backPane = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.9), paneDark);
  backPane.position.set(w * 0.16, h * 0.6, -d / 2 - 0.02);
  backPane.rotation.y = Math.PI;
  g.add(backPane);
  return g;
}

// ---------- 对话与抉择数据 ----------
type TagKey = 'escape' | 'face' | 'connect';
interface ChoiceDef {
  label: string; tag?: TagKey; stamina?: number; bike?: number;
  reply: string[]; next?: EncounterDef;
}
interface EncounterDef { id: string; name: string; lines: string[]; choices: ChoiceDef[] }

const phoneEncounter: EncounterDef = {
  id: 'phone',
  name: '手机 · 未读消息',
  lines: [
    '（爬升的山道上，信号格忽然跳出来一格。屏幕亮起。）',
    '妈：「天冷了，山上更冷。到了给我打个电话。」',
  ],
  choices: [
    { label: '回一个字：好', tag: 'face', reply: ['（你盯着输入框看了很久，打出三个字：我很好。）'] },
    { label: '按灭屏幕，不读了', tag: 'escape', reply: ['（屏幕暗下去。山道还长，风还冷。）'] },
  ],
};

const ENCOUNTERS: Record<string, EncounterDef> = {
  teahouse: {
    id: 'teahouse',
    name: '雅安 · 茶馆老板',
    lines: ['雨刚停，坐下喝口热茶，盖碗茶不收钱。', '后生，看你这一身行头……去哪啊？'],
    choices: [
      { label: '「去拉萨。」', tag: 'face', reply: ['「哦……那地方远咧。山上冷，茶不够我再给你续。」'] },
      { label: '「随便走走。」', tag: 'escape', reply: ['「呵，茶要趁热，路也要趁热。年轻人，慢慢走吧。」'] },
    ],
  },
  bridge: {
    id: 'bridge',
    name: '泸定 · 女骑手',
    lines: ['「链条断了……我这车，唉。」', '「后生，你会修不？耽误你一会儿。」'],
    choices: [
      { label: '停下来搭把手（耗体力 +连接）', tag: 'connect', stamina: -12, bike: 4, reply: ['「谢谢你啊。高原上，停下来的人最难得。」'] },
      { label: '「赶路要紧，慢点骑。」', tag: 'escape', reply: ['「行吧。山里天黑得快，你自己当心。」'] },
    ],
  },
  inn: {
    id: 'inn',
    name: '康定 · 旅馆老板娘',
    lines: ['「看你脸色不好，高原反应吧？」', '「今晚住下。明早天亮，再上折多山。」'],
    choices: [
      { label: '住下，明早再走（+体力）', stamina: 28, reply: ['「热水在暖壶里。头疼就别硬撑，命比路金贵。」'], next: phoneEncounter },
      { label: '连夜赶路（-体力 +逃避）', tag: 'escape', stamina: -18, reply: ['「年轻人……山上云大，你自己当心吧。」'], next: phoneEncounter },
    ],
  },
  xinduqiao: {
    id: 'xinduqiao',
    name: '新都桥 · 摄影人',
    lines: ['「这光……等了半小时了。」', '「小伙子，贡嘎那边云开了。拍一张，比赶一百里路值。」'],
    choices: [
      { label: '停下来拍一张（+连接，稍歇）', tag: 'connect', stamina: 8, reply: ['「看，杨树、溪水、藏房都在发光。路要慢慢看。」'] },
      { label: '「赶路要紧，下次吧。」', tag: 'escape', reply: ['「唉……行吧。光是等人的，不是追人的。」'] },
    ],
  },
  gaersi: {
    id: 'gaersi',
    name: '高尔寺山 · 隧道口',
    lines: ['（前面是 5.7 公里长的高尔寺山隧道。老路在旁边，爬上垭口 4412 米，黑石城在云里。）', '「穿隧道，20 分钟进雅江。绕老路，风景好，但天黑前到不了。」路旁老人说。'],
    choices: [
      { label: '走隧道直穿（省时）', tag: 'face', reply: ['（头灯亮起，钻进山体。外面云雾翻滚，洞里只有呼吸声和胎噪。）'] },
      { label: '绕老垭口去黑石城（耗体力）', tag: 'connect', stamina: -14, reply: ['（玛尼石堆在垭口风里立着。贡嘎在云缝里露了一角。你站了很久。）'] },
    ],
  },
  litang: {
    id: 'litang',
    name: '理塘 · 外地骑友',
    lines: ['「老哥，毛垭草原这风……我在这躺两天了。」', '「我……家里等着我回去相亲呢。越骑越远，越远越不想回。」'],
    choices: [
      { label: '坐下喝酥油茶，听他说完（+连接）', tag: 'connect', stamina: 6, reply: ['「没人催你。路是骑出来的，回去也是回去。慢慢想。」他笑了，眼睛有点红。'] },
      { label: '「加油，路还长。」骑车离开', tag: 'escape', stamina: -6, reply: ['（后视镜里他还坐在草地上，车倒在旁边。风把草吹伏了一片。）'] },
    ],
  },
};

// ---------- 停靠点 ----------
interface Zone {
  id: string; name: string; s: number; u: number;
  samplePos: THREE.Vector3; right: THREE.Vector3;
  npcPos: THREE.Vector3; npcGroup: THREE.Group; ring: THREE.Mesh;
  status: 'todo' | 'done';
}
const zones: Zone[] = [];
function addZone(id: string, name: string, sDist: number, npcColor: number, lateralNpc: number) {
  const sm = sampleAtDist(sDist);
  const npcPos = sm.p.clone().addScaledVector(sm.right, lateralNpc);
  npcPos.y = heightAt(sm.u, lateralNpc);
  const npc = makeFigure(npcColor);
  npc.position.copy(npcPos);
  npc.lookAt(sm.p.x, npcPos.y, sm.p.z);
  scene.add(npc);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.15, 0.07, 8, 32),
    new THREE.MeshBasicMaterial({ color: 0xffb45c, transparent: true, opacity: 0.85 }),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.set(npcPos.x, npcPos.y + 0.18, npcPos.z);
  scene.add(ring);
  // 路边琥珀灯：远处就能看到停靠点
  const beaconPos = sm.p.clone().addScaledVector(sm.right, 5.2);
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, 4.4, 8),
    new THREE.MeshStandardMaterial({ color: 0x555b60, roughness: 0.8 }),
  );
  pole.position.set(beaconPos.x, sm.p.y + 2.2, beaconPos.z);
  const lamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xffb45c }),
  );
  lamp.position.set(beaconPos.x, sm.p.y + 4.5, beaconPos.z);
  scene.add(pole, lamp);
  const zone: Zone = { id, name, s: sDist, u: sm.u, samplePos: sm.p.clone(), right: sm.right.clone(), npcPos, npcGroup: npc, ring, status: 'todo' };
  zones.push(zone);
  return zone;
}

const teahouseZone = addZone('teahouse', '雅安茶馆', 680, 0x6b6f66, 8.5);
const bridgeZone = addZone('bridge', '泸定大渡河', 1320, 0x8a3b34, 5.4);
const innZone = addZone('inn', '康定旅馆', 1950, 0x7a5c48, 8.5);
const xinduqiaoZone = addZone('xinduqiao', '新都桥', XINDUQIAO_S, 0x7a6a4a, 8.5);
const gaersiZone = addZone('gaersi', '高尔寺山隧道口', GAOERSI_S - 150, 0x5c6066, 8.5);
const litangZone = addZone('litang', '理塘毛垭草原', LITANG_S, 0x8a5a3a, 8.5);
// 第二章停靠点统一存放在 zones 数组中调度

// NPC 标志道具（摄影机/拐杖/水壶，挂在人物组本地坐标正面 +z）
{
  // 新都桥摄影人：胸前相机+镜头+肩带
  const camBody = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.13, 0.12), new THREE.MeshStandardMaterial({ color: 0x1e2124, roughness: 0.5 }));
  camBody.position.set(0, 1.12, 0.24);
  const camLens = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.055, 0.1, 10), new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.35 }));
  camLens.rotation.x = Math.PI / 2;
  camLens.position.set(0.03, 1.12, 0.34);
  const camStrap = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.015, 6, 16), new THREE.MeshStandardMaterial({ color: 0x3a2c1e, roughness: 1 }));
  camStrap.position.set(0, 1.3, 0.13);
  camStrap.rotation.x = 0.55;
  xinduqiaoZone.npcGroup.add(camBody, camLens, camStrap);
  // 高尔寺山老人：手杖
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 1.15, 7), new THREE.MeshStandardMaterial({ color: 0x6b5136, roughness: 1 }));
  stick.position.set(0.35, 0.57, 0.16);
  stick.rotation.z = 0.14;
  stick.rotation.x = -0.1;
  gaersiZone.npcGroup.add(stick);
  // 康定老板娘：手提水壶
  const kettleMat = new THREE.MeshStandardMaterial({ color: 0x3d4145, roughness: 0.45, metalness: 0.5 });
  const kettle = new THREE.Group();
  const kBody = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), kettleMat);
  kBody.scale.set(1, 0.82, 1);
  const kLid = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.03, 8), kettleMat);
  kLid.position.y = 0.085;
  const kSpout = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.13, 8), kettleMat);
  kSpout.position.set(0.11, 0.03, 0);
  kSpout.rotation.z = -0.9;
  const kHandle = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.014, 6, 12, Math.PI), kettleMat);
  kHandle.position.y = 0.07;
  kettle.add(kBody, kLid, kSpout, kHandle);
  kettle.position.set(0.33, 0.78, 0.18);
  innZone.npcGroup.add(kettle);
  // 理塘骑友：脚边睡垫卷 + 背包（草地躺营装备）
  const bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.68, 10), new THREE.MeshStandardMaterial({ color: 0x5c6148, roughness: 1 }));
  bedroll.rotation.z = Math.PI / 2;
  bedroll.position.set(0.28, 0.1, 0.38);
  const kitPack = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.44, 0.2), new THREE.MeshStandardMaterial({ color: 0x5a4a33, roughness: 1 }));
  kitPack.position.set(-0.32, 0.24, 0.3);
  kitPack.rotation.y = 0.4;
  litangZone.npcGroup.add(bedroll, kitPack);
}

// 茶馆 / 旅馆建筑
{
  const t = teahouseZone;
  const b = makeBuilding(7, 3, 5, 0x8a7a63, 0x4a4d4f);
  const gy = heightAt(t.u, 12.5);
  b.position.set(t.samplePos.x + t.right.x * 12.5, gy, t.samplePos.z + t.right.z * 12.5);
  b.lookAt(t.samplePos.x, gy, t.samplePos.z);
  scene.add(b);

  const inn = innZone;
  const ib = makeBuilding(9, 5.5, 6, 0x9a8d78, 0x45484a, true);
  const igy = heightAt(inn.u, 13.5);
  ib.position.set(inn.samplePos.x + inn.right.x * 13.5, igy, inn.samplePos.z + inn.right.z * 13.5);
  ib.lookAt(inn.samplePos.x, igy, inn.samplePos.z);
  scene.add(ib);
}

// 泸定女骑手的故障车（链条断了停在路边，无骑手、支架放下、前轮带偏）
{
  const propBike = buildBike();
  propBike.rider.visible = false;
  const smB = sampleAtDist(bridgeZone.s);
  const bikePos = smB.p.clone().addScaledVector(smB.right, 7.6).addScaledVector(smB.tangent, 2.2);
  bikePos.y = heightAt(bridgeZone.u, 7.6);
  propBike.group.position.copy(bikePos);
  propBike.group.rotation.y = Math.atan2(smB.tangent.x, smB.tangent.z) + 0.55;
  propBike.group.rotation.z = 0.16;
  propBike.wheels[0].rotation.y = 0.4;
  propBike.group.traverse((o) => { if (o.name === 'sideStand') o.visible = true; });
  scene.add(propBike.group);
}

// 康定坡地民居（河谷台地城镇，按坡面错落）
{
  const hr = mulberry32(555);
  const hfacades = [0x9a8d7c, 0x8b8d90, 0x7d8590].map((b) => makeFacadeTexture(b));
  for (let i = 0; i < 12; i++) {
    const d = innZone.s - 140 + i * 24 + (hr() - 0.5) * 10;
    const sm = sampleAtDist(d);
    const off = -(16 + hr() * 16);
    const h = 3 + hr() * 3.2;
    const bwH = 5 + hr() * 3;
    const bdH = 4 + hr() * 2;
    const hfacTex = hfacades[i % hfacades.length].clone();
    hfacTex.needsUpdate = true;
    hfacTex.repeat.set(Math.max(1, Math.round(bwH / 3)), 1);
    const hfacMat = new THREE.MeshStandardMaterial({ map: hfacTex, roughness: 1 });
    const hsideMat = new THREE.MeshStandardMaterial({ color: [0x9a8d7c, 0x8b8d90, 0x7d8590][i % 3], roughness: 1 });
    const htopMat = new THREE.MeshStandardMaterial({ color: 0x5c564c, roughness: 1 });
    const house = new THREE.Mesh(
      new THREE.BoxGeometry(bwH, h, bdH),
      [hsideMat, hsideMat, htopMat, htopMat, hfacMat, hfacMat],
    );
    const gy = heightAt(sm.u, off);
    house.position.set(sm.p.x + sm.right.x * off, gy + h / 2 - 0.3, sm.p.z + sm.right.z * off);
    house.rotation.y = Math.atan2(sm.tangent.x, sm.tangent.z) + (hr() - 0.5) * 0.3;
    scene.add(house);
  }
}

// 大渡河与桥
{
  const sm = sampleAtDist(bridgeZone.s);
  const river = new THREE.Mesh(
    new THREE.PlaneGeometry(170, 42),
    new THREE.MeshStandardMaterial({ color: 0x2e7f8c, roughness: 0.35 }),
  );
  river.rotation.x = -Math.PI / 2;
  river.rotation.z = Math.atan2(sm.tangent.x, sm.tangent.z);
  river.position.set(sm.p.x, sm.p.y - 9, sm.p.z);
  river.name = 'road';
  scene.add(river);
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x6e6e6e, roughness: 1 });
  for (const along of [-20, -7, 7, 20]) {
    const ps = sampleAtDist(bridgeZone.s + along);
    const h = 9;
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.4, h, 1.4), pillarMat);
    pillar.position.set(ps.p.x, ps.p.y - h / 2, ps.p.z);
    scene.add(pillar);
  }
  // 女骑手的车（灰盒复用）
  const herBike = buildBike();
  herBike.rider.visible = false;
  herBike.group.traverse((o) => { if (o.name === 'sideStand') o.visible = true; });
  const hbPos = sm.p.clone().addScaledVector(sm.right, 4.2);
  herBike.group.position.set(hbPos.x, sm.p.y + 0.06, hbPos.z);
  herBike.group.rotation.y = Math.atan2(sm.tangent.x, sm.tangent.z) + 0.5;
  herBike.group.traverse((o) => {
    const m = o as THREE.Mesh;
    const mat = m.material as THREE.MeshStandardMaterial | undefined;
    if (mat && mat.map === paintTex) mat.color.setHex(0xa87f52);
  });
  scene.add(herBike.group);
}

// 二郎山隧道（G318 地面线：单洞双向 4176m，压缩呈现约 180m；与高尔寺山共用 buildTunnel）
buildTunnel(880, 1060, '二郎山隧道', 'G318 · 海拔约 2182m');

// 高尔寺山隧道（全长 5682m，洞口海拔约 4000m；原型压缩呈现约 190m）
function buildTunnel(s0: number, s1: number, signTitle: string, signSub: string) {
  const step = 15;
  const archSegs = 17;
  const positions: number[] = [];
  const uvsT: number[] = [];
  const indices: number[] = [];
  const rows: THREE.Vector3[][] = [];
  // 洞壁混凝土板纹理：环向拼缝+纵向拼缝+铆钉+雨痕（u 环绕×3，v 沿洞身每 8m 一重复）
  const tunnelTex = canvasTex(256, 256, (ctx, r) => {
    ctx.fillStyle = '#43484c';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1600; i++) {
      const v = 52 + Math.floor(r() * 46);
      ctx.fillStyle = `rgba(${v},${v + 3},${v + 5},${0.25 + r() * 0.4})`;
      ctx.fillRect(r() * 256, r() * 256, 2, 2);
    }
    for (let i = 0; i < 36; i++) {
      ctx.fillStyle = `rgba(18,20,22,${0.1 + r() * 0.22})`;
      ctx.fillRect(r() * 256, r() * 140, 2 + r() * 4, 30 + r() * 90);
    }
    ctx.strokeStyle = 'rgba(12,13,15,0.65)';
    ctx.lineWidth = 3;
    for (const y of [0, 128]) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 256); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(128, 0); ctx.lineTo(128, 256); ctx.stroke();
    ctx.fillStyle = 'rgba(190,196,200,0.5)';
    for (let i = 0; i < 256; i += 16) {
      ctx.fillRect(i, 3, 2, 2); ctx.fillRect(i, 131, 2, 2);
      ctx.fillRect(3, i, 2, 2); ctx.fillRect(131, i, 2, 2);
    }
  }, Math.round(s0));
  for (let d = s0; d <= s1 + 1; d += step) {
    const sm = sampleAtDist(d);
    const row: THREE.Vector3[] = [];
    for (let j = 0; j < archSegs; j++) {
      const th = Math.PI - (j / (archSegs - 1)) * Math.PI;
      const x = Math.cos(th) * 5.6;
      const y = Math.sin(th) * 4.4 + 0.05;
      row.push(new THREE.Vector3(sm.p.x + sm.right.x * x, sm.p.y + y, sm.p.z + sm.right.z * x));
    }
    rows.push(row);
  }
  rows.forEach((row, ri) => row.forEach((v, j) => {
    positions.push(v.x, v.y, v.z);
    uvsT.push((j / (archSegs - 1)) * 3, (s0 + ri * step) / 8);
  }));
  for (let i = 0; i < rows.length - 1; i++) {
    for (let j = 0; j < archSegs - 1; j++) {
      const a = i * archSegs + j, b = a + 1, c = a + archSegs, e = c + 1;
      indices.push(a, c, b, b, c, e);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvsT, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  scene.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tunnelTex, color: 0x9aa0a4, roughness: 0.95, side: THREE.DoubleSide })));
  // 洞内两侧混凝土边沟（盖住洞内路肩外的草皮带，与洞壁同纹理但压暗）
  {
    const walkMat = new THREE.MeshStandardMaterial({ map: tunnelTex, color: 0x6d7276, roughness: 1, side: THREE.DoubleSide });
    for (const sx of [-1, 1]) {
      const wpos: number[] = [];
      const wuv: number[] = [];
      const widx: number[] = [];
      let rowI = 0;
      for (let d = s0; d <= s1 + 1; d += step) {
        const smW = sampleAtDist(Math.min(d, ROUTE_LEN - 1));
        for (const oo of [3.55, 5.5]) {
          wpos.push(smW.p.x + smW.right.x * sx * oo, smW.p.y + 0.1, smW.p.z + smW.right.z * sx * oo);
          wuv.push(oo === 3.55 ? 0 : 1, d / 7);
        }
        if (rowI > 0) {
          const a = (rowI - 1) * 2, b = a + 1, c = a + 2, e = a + 3;
          widx.push(a, c, b, b, c, e);
        }
        rowI++;
      }
      const wgeo = new THREE.BufferGeometry();
      wgeo.setAttribute('position', new THREE.Float32BufferAttribute(wpos, 3));
      wgeo.setAttribute('uv', new THREE.Float32BufferAttribute(wuv, 2));
      wgeo.setIndex(widx);
      wgeo.computeVertexNormals();
      scene.add(new THREE.Mesh(wgeo, walkMat));
    }
  }
  // 拱顶线缆管（沿拱面内收的管线；检修道直段在弯道会弦切成翼片，已删）
  {
    const cableMat = new THREE.MeshStandardMaterial({ color: 0x2c2f33, roughness: 0.7 });
    for (const jIdx of [1, archSegs - 2]) {
      const pts: THREE.Vector3[] = rows.map((row) => {
        const cen = new THREE.Vector3();
        for (const v of row) cen.add(v);
        cen.multiplyScalar(1 / row.length);
        return row[jIdx].clone().lerp(cen, 0.035);
      });
      const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.045, 6), cableMat);
      scene.add(tube);
    }
  }
  // 洞口面浅色混凝土（纹理按米计坐标，克隆后以 repeat 缩放）
  const portalTexBase = canvasTex(256, 256, (ctx, r) => {
    ctx.fillStyle = '#8f959a';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1800; i++) {
      const v = 118 + Math.floor(r() * 52);
      ctx.fillStyle = `rgba(${v},${v + 2},${v + 4},${0.3 + r() * 0.4})`;
      ctx.fillRect(r() * 256, r() * 256, 2, 2);
    }
    for (let i = 0; i < 10; i++) {
      ctx.fillStyle = `rgba(70,74,68,${0.05 + r() * 0.1})`;
      ctx.fillRect(r() * 256, r() * 120, 6 + r() * 10, 40 + r() * 110);
    }
    ctx.strokeStyle = 'rgba(52,56,58,0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(128, 0); ctx.lineTo(128, 256); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, 170); ctx.lineTo(256, 170); ctx.stroke();
  }, Math.round(s0) + 5);
  for (const [pd, forward] of [[s0, false], [s1, true]] as const) {
    const sm = sampleAtDist(pd);
    // 单多边形 U 形洞口（外框+洞口一笔画）：旧 hole 底边与外框共线会让三角化吞洞、立面变实心墙
    const shape = new THREE.Shape();
    shape.moveTo(5.7, 0);
    shape.absarc(0, 0, 5.7, 0, Math.PI, false);
    shape.lineTo(-4.5, 0);
    shape.lineTo(-4.5, 4.3);
    shape.lineTo(4.5, 4.3);
    shape.lineTo(4.5, 0);
    shape.closePath();
    const portalTex = portalTexBase.clone();
    portalTex.needsUpdate = true;
    portalTex.repeat.set(0.16, 0.22);
    portalTex.offset.set(0.45, 0);
    const portal = new THREE.Mesh(
      new THREE.ShapeGeometry(shape, 24),
      new THREE.MeshStandardMaterial({ map: portalTex, color: 0xc2c6ca, roughness: 1, side: THREE.DoubleSide }),
    );
    portal.position.set(sm.p.x, sm.p.y + 0.05, sm.p.z);
    portal.scale.set(1, 0.79, 1);
    if (forward) portal.lookAt(sm.p.x + sm.tangent.x, sm.p.y + 0.05, sm.p.z + sm.tangent.z);
    else portal.lookAt(sm.p.x - sm.tangent.x, sm.p.y + 0.05, sm.p.z - sm.tangent.z);
    scene.add(portal);
  }
  const sm0 = sampleAtDist(s0);
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 1.15),
    new THREE.MeshBasicMaterial({ map: makeSignTexture(signTitle, signSub, '#3c4145', '#e8e2d4') }),
  );
  sign.position.set(sm0.p.x - sm0.tangent.x * 0.3, sm0.p.y + 4.9, sm0.p.z - sm0.tangent.z * 0.3);
  sign.lookAt(sm0.p.x - sm0.tangent.x * 3, sm0.p.y + 4.9, sm0.p.z - sm0.tangent.z * 3);
  scene.add(sign);
  const lightGeo = new THREE.PlaneGeometry(2.2, 0.55);
  const lightCount = Math.max(9, Math.round((s1 - s0) / 14));
  const lights = new THREE.InstancedMesh(lightGeo, new THREE.MeshBasicMaterial({ color: 0xffd9a0 }), lightCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < lightCount; i++) {
    const d = s0 + 12 + i * ((s1 - s0 - 24) / (lightCount - 1));
    const sm = sampleAtDist(d);
    dummy.position.set(sm.p.x, sm.p.y + 4.35, sm.p.z);
    dummy.lookAt(sm.p.x + sm.tangent.x, sm.p.y + 4.35, sm.p.z + sm.tangent.z);
    dummy.rotateX(Math.PI / 2);
    dummy.updateMatrix();
    lights.setMatrixAt(i, dummy.matrix);
  }
  scene.add(lights);
}
buildTunnel(GAOERSI_S - 95, GAOERSI_S + 95, '高尔寺山隧道', 'G318 · 海拔约 4000m');

// 泸定铁索桥意象（与车行道平行的大渡河另一侧）
{
  const sm = sampleAtDist(bridgeZone.s);
  const zDir = sm.tangent.clone(); zDir.y = 0; zDir.normalize();
  const deckY = sm.p.y - 2.5;
  const a = sm.p.clone().addScaledVector(zDir, -34).addScaledVector(sm.right, -15); a.y = deckY;
  const b = sm.p.clone().addScaledVector(zDir, 34).addScaledVector(sm.right, -15); b.y = deckY;
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x8a7f6d, roughness: 1 });
  const stoneDarkMat = new THREE.MeshStandardMaterial({ color: 0x776c5c, roughness: 1 });
  const boltMat = new THREE.MeshStandardMaterial({ color: 0x2c2e30, roughness: 0.6, metalness: 0.5 });
  const bridgeRy = Math.atan2(zDir.x, zDir.z);
  for (const [endP, inward] of [[a, 1], [b, -1]] as const) {
    const tw = new THREE.Mesh(new THREE.BoxGeometry(1.2, 3.4, 1.2), stoneMat);
    tw.position.copy(endP);
    tw.position.y += 1.2;
    tw.rotation.y = bridgeRy;
    scene.add(tw);
    const twCap = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.28, 1.5), stoneDarkMat);
    twCap.position.copy(endP);
    twCap.position.y += 2.95;
    twCap.rotation.y = bridgeRy;
    const twBand = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.3, 1.32), stoneDarkMat);
    twBand.position.copy(endP);
    twBand.position.y += 2.15;
    twBand.rotation.y = bridgeRy;
    scene.add(twCap, twBand);
    // 链锚栓：三股链在塔身内侧的锚固短柱
    for (const sideOff of [-1.15, 1.15]) {
      for (const dy of [0.98, 1.15, 1.32]) {
        const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.34, 6), boltMat);
        bolt.position.copy(endP).addScaledVector(sm.right, sideOff).addScaledVector(zDir, inward * 0.68);
        bolt.position.y = deckY + dy;
        bolt.rotation.x = Math.PI / 2;
        bolt.rotateY(bridgeRy);
        scene.add(bolt);
      }
    }
  }
  const plankTex = canvasTex(128, 128, (ctx, r) => {
    ctx.fillStyle = '#6e5a44';
    ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 70; i++) {
      ctx.fillStyle = r() < 0.5 ? 'rgba(38,28,18,0.35)' : 'rgba(168,140,104,0.3)';
      ctx.fillRect(0, r() * 128, 128, 1 + r() * 2);
    }
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = 'rgba(30,22,14,0.5)';
      ctx.beginPath();
      ctx.ellipse(r() * 128, r() * 128, 3 + r() * 4, 2 + r() * 3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }, 88);
  const plankMat = new THREE.MeshStandardMaterial({ map: plankTex, roughness: 1 });
  const segs = 22;
  for (let i = 0; i < segs; i++) {
    const tm = (i + 0.5) / segs;
    const p0 = a.clone().lerp(b, tm);
    p0.y -= Math.sin(Math.PI * tm) * 1.6;
    const len = a.distanceTo(b) / segs;
    const plank = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.12, len + 0.15), plankMat);
    plank.position.copy(p0);
    const ahead = a.clone().lerp(b, Math.min(1, tm + 0.02));
    plank.lookAt(ahead.x, p0.y, ahead.z);
    scene.add(plank);
  }
  const chainMat = new THREE.MeshStandardMaterial({ color: 0x2c2e30, roughness: 0.6, metalness: 0.5 });
  for (const sideOff of [-1.15, 1.15]) {
    // 三股链（泸定桥十三链形制）：主链粗、上下副链细，同步垂弯
    for (const [strandOff, strandR] of [[0, 0.055], [0.17, 0.038], [-0.17, 0.038]] as const) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 20; i++) {
        const t = i / 20;
        const p = a.clone().lerp(b, t);
        p.y += 1.15 + strandOff - Math.sin(Math.PI * t) * 0.55;
        p.addScaledVector(sm.right, sideOff);
        pts.push(p);
      }
      const tube = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, strandR, 6),
        chainMat,
      );
      scene.add(tube);
    }
  }
}

// 新都桥河谷藏房 + 理塘城镇民居（第二章）
{
  function villageHouses(zone: Zone, count: number, span: number, seed: number) {
    const vr = mulberry32(seed);
    const facs = [0xe9e2d2, 0xbfae96, 0xa9a49a].map((b) => makeFacadeTexture(b));
    for (let i = 0; i < count; i++) {
      const d = zone.s - span / 2 + (i / Math.max(1, count - 1)) * span + (vr() - 0.5) * 18;
      const sm = sampleAtDist(THREE.MathUtils.clamp(d, 0, ROUTE_LEN - 1));
      const side = i % 2 === 0 ? -1 : 1;
      const off = side * (15 + vr() * 14);
      const h = 2.8 + vr() * 2.6;
      const bw = 5 + vr() * 3;
      const bd = 4 + vr() * 2;
      // 多材质盒：朝路 ±x 侧素墙（藏房白/土墙），±z 正面立面纹理按面宽重复，顶面深土色
      const facTex = facs[i % facs.length].clone();
      facTex.needsUpdate = true;
      facTex.repeat.set(Math.max(1, Math.round(bw / 3)), 1);
      const facMat = new THREE.MeshStandardMaterial({ map: facTex, roughness: 1 });
      const sideMatV = new THREE.MeshStandardMaterial({ color: [0xe9e2d2, 0xbfae96, 0xa9a49a][i % 3], roughness: 1 });
      const topMatV = new THREE.MeshStandardMaterial({ color: 0x6b5d4c, roughness: 1 });
      const house = new THREE.Mesh(
        new THREE.BoxGeometry(bw, h, bd),
        [sideMatV, sideMatV, topMatV, topMatV, facMat, facMat],
      );
      house.position.set(sm.p.x + sm.right.x * off, heightAt(sm.u, off) + h / 2 - 0.55, sm.p.z + sm.right.z * off);
      house.rotation.y = Math.atan2(sm.tangent.x, sm.tangent.z) + (vr() - 0.5) * 0.35;
      const vtex = tileTex.clone();
      vtex.needsUpdate = true;
      vtex.repeat.set(Math.max(1, Math.round(bw / 1.6)), Math.max(1, Math.round(bd / 1.6)));
      const roofSlab = new THREE.Mesh(
        new THREE.BoxGeometry(bw + 0.45, 0.2, bd + 0.45),
        new THREE.MeshStandardMaterial({ map: vtex, color: 0xa89880, roughness: 1 }),
      );
      roofSlab.position.set(house.position.x, house.position.y + h / 2 + 0.1, house.position.z);
      roofSlab.rotation.y = house.rotation.y;
      scene.add(house, roofSlab);
      // 女儿墙（藏房平顶四周矮墙）
      {
        const ryV = house.rotation.y;
        const lxVx = Math.cos(ryV), lxVz = -Math.sin(ryV);
        const lzVx = Math.sin(ryV), lzVz = Math.cos(ryV);
        const parMat = new THREE.MeshStandardMaterial({ color: [0xd8cdb8, 0xbfae96, 0xa9a49a][i % 3], roughness: 1 });
        const parY = house.position.y + h / 2 + 0.26;
        for (const sz of [-1, 1]) {
          const par = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.45, 0.22, 0.14), parMat);
          par.position.set(
            house.position.x + lzVx * sz * (bd / 2 + 0.16),
            parY,
            house.position.z + lzVz * sz * (bd / 2 + 0.16),
          );
          par.rotation.y = ryV;
          scene.add(par);
        }
        for (const sx2 of [-1, 1]) {
          const par = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, bd + 0.45), parMat);
          par.position.set(
            house.position.x + lxVx * sx2 * (bw / 2 + 0.16),
            parY,
            house.position.z + lxVz * sx2 * (bw / 2 + 0.16),
          );
          par.rotation.y = ryV;
          scene.add(par);
        }
      }
      if (vr() < 0.45) {
        const upper = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.62, 1.1, bd * 0.62), house.material);
        upper.position.set(house.position.x + (vr() - 0.5) * 0.8, house.position.y + h / 2 + 0.55, house.position.z);
        upper.rotation.y = house.rotation.y;
        scene.add(upper);
        // 上房朝路小窗
        const ryV2 = house.rotation.y;
        const upWin = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.5), new THREE.MeshStandardMaterial({ color: 0x1d242e, roughness: 0.3, metalness: 0.2 }));
        upWin.position.set(
          upper.position.x + Math.cos(ryV2) * side * (bw * 0.31 + 0.03),
          upper.position.y,
          upper.position.z - Math.sin(ryV2) * side * (bw * 0.31 + 0.03),
        );
        upWin.rotation.y = ryV2 + side * Math.PI / 2;
        scene.add(upWin);
      }
    }
  }
  villageHouses(xinduqiaoZone, 9, 260, 1001);
  villageHouses(litangZone, 12, 320, 2002);

  function roadSignAt(sPos: number, title: string, sub: string) {
    const sm = sampleAtDist(sPos);
    const pos = sm.p.clone().addScaledVector(sm.right, 6.4);
    const poleM = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 2.6, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x555b60, roughness: 0.8 }),
    );
    poleM.position.set(pos.x, sm.p.y + 1.3, pos.z);
    const board = new THREE.Mesh(
      new THREE.PlaneGeometry(2.8, 1.4),
      new THREE.MeshBasicMaterial({ map: makeSignTexture(title, sub) }),
    );
    board.position.set(pos.x, sm.p.y + 2.4, pos.z);
    board.lookAt(pos.x - sm.tangent.x, sm.p.y + 2.4, pos.z - sm.tangent.z);
    scene.add(poleM, board);
  }
  roadSignAt(distAtParam(25 / (CURVE_POINTS - 1)), '雅江', '海拔约 2530m');
  roadSignAt(distAtParam(27 / (CURVE_POINTS - 1)), '天路十八弯', '剪子弯山观景台');
  roadSignAt(distAtParam(29 / (CURVE_POINTS - 1)), '卡子拉山垭口', '海拔 4718m');
}

// 雅安 318 零公里标志牌（川藏线起点，真实地标）
{
  const sm = sampleAtDist(teahouseZone.s);
  const pos = sm.p.clone().addScaledVector(sm.right, 6.4);
  const poleM = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 2.6, 0.14),
    new THREE.MeshStandardMaterial({ color: 0x555b60, roughness: 0.8 }),
  );
  poleM.position.set(pos.x, sm.p.y + 1.3, pos.z);
  scene.add(poleM);
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(2.8, 1.4),
    new THREE.MeshBasicMaterial({ map: makeSignTexture('国道318零公里', '川藏线起点 · 雅安') }),
  );
  board.position.set(pos.x, sm.p.y + 2.4, pos.z);
  board.lookAt(pos.x - sm.tangent.x, sm.p.y + 2.4, pos.z - sm.tangent.z);
  scene.add(board);
}

// 牦牛群（爬升段动态障碍）
interface Yak { group: THREE.Group; s: number; phase: number; lastHit: number }
const yaks: Yak[] = [];
for (let i = 0; i < 3; i++) {
  const g = new THREE.Group();
  const hideMat = new THREE.MeshStandardMaterial({ color: [0x2e2622, 0x4a3a2c, 0x3a3230][i], roughness: 1 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.62, 14, 12), hideMat);
  body.scale.set(0.85, 0.82, 1.45);
  body.position.y = 1.0;
  const hump = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 10), hideMat);
  hump.scale.set(0.9, 0.75, 1.1);
  hump.position.set(0, 1.42, 0.35);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), hideMat);
  head.scale.set(0.85, 0.8, 1.05);
  head.position.set(0, 0.78, 1.0);
  g.add(body, hump, head);
  // 裙毛（下摆长毛轮廓）+ 鼻吻 + 耳 + 项圈铃铛（近景可辨）
  const skirt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.58, 0.8, 0.6, 14, 1, true),
    new THREE.MeshStandardMaterial({ color: 0x241e1a, roughness: 1, side: THREE.DoubleSide }),
  );
  skirt.scale.set(0.88, 1, 1.42);
  skirt.position.y = 0.72;
  g.add(skirt);
  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.24, 0.22), new THREE.MeshStandardMaterial({ color: 0x6b5a4c, roughness: 0.9 }));
  snout.position.set(0, 0.66, 1.22);
  const muzzleBand = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.03), new THREE.MeshStandardMaterial({ color: 0x1c1713, roughness: 1 }));
  muzzleBand.position.set(0, 0.7, 1.34);
  g.add(snout, muzzleBand);
  const brassMat = new THREE.MeshStandardMaterial({ color: 0x9a7b3f, roughness: 0.4, metalness: 0.65 });
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.028, 8, 18), brassMat);
  collar.position.set(0, 0.94, 0.8);
  collar.rotation.x = 1.05;
  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), brassMat);
  bell.position.set(0, 0.68, 0.95);
  g.add(collar, bell);
  const hornMat = new THREE.MeshStandardMaterial({ color: 0xcfc4ae, roughness: 0.6 });
  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.16, 6), hideMat);
    ear.position.set(sx * 0.3, 0.98, 0.92);
    ear.rotation.z = sx * 1.2;
    g.add(ear);
    // 双段角：先外张再上挑（牦牛角形）
    const horn1 = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.3, 8), hornMat);
    horn1.position.set(sx * 0.36, 1.02, 0.98);
    horn1.rotation.z = sx * -1.05;
    const horn2 = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.24, 8), hornMat);
    horn2.position.set(sx * 0.5, 1.14, 0.98);
    horn2.rotation.z = sx * 0.45;
    g.add(horn1, horn2);
  }
  for (const [lx, lz] of [[-0.3, 0.55], [0.3, 0.55], [-0.3, -0.55], [0.3, -0.55]] as const) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.62, 8), hideMat);
    leg.position.set(lx, 0.31, lz);
    const hoof = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.08, 0.16), new THREE.MeshStandardMaterial({ color: 0x171310, roughness: 1 }));
    hoof.position.set(lx, 0.04, lz + 0.02);
    g.add(leg, hoof);
  }
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.55, 6), hideMat);
  tail.position.set(0, 1.05, -0.92);
  tail.rotation.x = 0.35;
  const tailTuft = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.24, 8), hideMat);
  tailTuft.position.set(0, 0.78, -1.02);
  tailTuft.rotation.x = Math.PI - 0.35;
  g.add(tail, tailTuft);
  g.scale.setScalar([0.94, 1.07, 1.0][i]);
  scene.add(g);
  yaks.push({ group: g, s: SUMMIT_S - 340 + i * 110, phase: i * 2.1, lastHit: -99 });
}

// 垭口经幡
{
  const end = sampleAtDist(SUMMIT_S - 10);
  const p1 = end.p.clone().addScaledVector(end.right, -7); p1.y += 3.4;
  const p2 = end.p.clone().addScaledVector(end.right, 7); p2.y += 3.4;
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x6b5a44, roughness: 1 });
  for (const pp of [p1, p2]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 4.2, 8), poleMat);
    pole.position.set(pp.x, pp.y - 2.1, pp.z);
    scene.add(pole);
  }
  const flagColors = [0x3a6ea5, 0xf2f0e6, 0xc44b3f, 0x4f8f5a, 0xe8c547];
  for (let i = 0; i < 19; i++) {
    const t = i / 18;
    const pos = p1.clone().lerp(p2, t);
    pos.y -= Math.sin(Math.PI * t) * 0.9;
    const flag = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.32, 0.02),
      new THREE.MeshBasicMaterial({ color: flagColors[i % flagColors.length] }),
    );
    flag.position.copy(pos);
    flag.rotation.y = Math.atan2(end.tangent.x, end.tangent.z);
    scene.add(flag);
  }
  // 垭口「西出折多」石碑（真实地标）
  const stelePos = end.p.clone().addScaledVector(end.right, -6.5);
  const stele = new THREE.Mesh(
    new THREE.BoxGeometry(1.7, 2.3, 0.45),
    new THREE.MeshStandardMaterial({ color: 0x8d8a80, roughness: 1 }),
  );
  stele.position.set(stelePos.x, end.p.y + 1.15, stelePos.z);
  stele.lookAt(stelePos.x - end.tangent.x, end.p.y + 1.15, stelePos.z - end.tangent.z);
  scene.add(stele);
  const steleFace = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 2.0),
    new THREE.MeshBasicMaterial({ map: makeSignTexture('西出折多', '折多山垭口 4298m', '#d8d2c2', '#333333') }),
  );
  steleFace.position.set(stelePos.x - end.tangent.x * 0.26, end.p.y + 1.2, stelePos.z - end.tangent.z * 0.26);
  steleFace.lookAt(stelePos.x - end.tangent.x * 2, end.p.y + 1.2, stelePos.z - end.tangent.z * 2);
  scene.add(steleFace);
}

// 云层（柔边精灵，缓慢漂移）
const clouds: THREE.Sprite[] = [];
{
  const cc = document.createElement('canvas');
  cc.width = 256; cc.height = 128;
  const ctx = cc.getContext('2d')!;
  const cr = mulberry32(99);
  for (let i = 0; i < 26; i++) {
    const x = 30 + cr() * 196, y = 44 + cr() * 44, rad = 18 + cr() * 30;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, rad);
    grad.addColorStop(0, 'rgba(255,255,255,0.55)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  const ctex = new THREE.CanvasTexture(cc);
  ctex.colorSpace = THREE.SRGBColorSpace;
  const cr2 = mulberry32(1234);
  for (let i = 0; i < 30; i++) {
    const u = cr2();
    const sm = sampleAtDist(u * ROUTE_LEN);
    const off = (cr2() - 0.5) * 520;
    const mat = new THREE.SpriteMaterial({ map: ctex, transparent: true, opacity: 0.42 + cr2() * 0.36, depthWrite: false, fog: false });
    const sp = new THREE.Sprite(mat);
    sp.position.set(sm.p.x + sm.right.x * off, sm.p.y + 95 + cr2() * 80, sm.p.z + sm.right.z * off);
    sp.scale.set(90 + cr2() * 90, 26 + cr2() * 20, 1);
    scene.add(sp);
    clouds.push(sp);
  }
}

// ---------- 状态 ----------
type Mode = 'ride' | 'walk' | 'dialogue' | 'ended';
let mode: Mode = 'ride';
let started = false;
let chapter1Done = false;
let paused = false;
let sDist = 10;
let speed = 0;
let lateral = 0;
let lean = 0;
let steerSmooth = 0;
let stamina = 80;
let bikeCond = 90;
const tags: Record<TagKey, number> = { escape: 0, face: 0, connect: 0 };
let rushed = false;
let currentZone: Zone | null = null;
const walkPos = new THREE.Vector3();
const parkPos = new THREE.Vector3();
let yakCooldown = 0;
let objectiveCache = '';

const keys = new Set<string>();
window.addEventListener('keydown', (e) => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  if (e.code === 'Escape') { togglePause(); return; }
  if (e.code === 'KeyP') { if (started && !paused) takePostcard(); return; }
  keys.add(e.code);
  if (e.code === 'Digit1' || e.code === 'Digit2') {
    const idx = e.code === 'Digit1' ? 0 : 1;
    const btns = dialogueChoicesEl.querySelectorAll('button');
    const b = btns[idx] as HTMLButtonElement | undefined;
    if (b) b.click();
  }
  if (e.code === 'KeyE' || e.code === 'Space' || e.code === 'Enter') handleInteractKey();
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
renderer.domElement.addEventListener('click', () => { if (mode === 'dialogue') advanceDialogue(); });
const down = (...codes: string[]) => codes.some((c) => keys.has(c));

function togglePause() {
  if (!started || mode === 'ended') return;
  paused = !paused;
  pauseScreenEl.hidden = !paused;
  if (paused) keys.clear();
}
resumeBtnEl.addEventListener('click', () => togglePause());
restartBtnEl.addEventListener('click', () => window.location.reload());

// 触屏按钮（pointer: coarse 时 CSS 才显示）：按住写键、松开删键，与键盘等价
function bindHold(id: string, code: string) {
  const el = $<HTMLButtonElement>(id);
  const on = (e: Event) => { e.preventDefault(); keys.add(code); };
  const off = (e: Event) => { e.preventDefault(); keys.delete(code); };
  el.addEventListener('pointerdown', on);
  el.addEventListener('pointerup', off);
  el.addEventListener('pointerleave', off);
  el.addEventListener('pointercancel', off);
}
bindHold('t-left', 'KeyA');
bindHold('t-right', 'KeyD');
bindHold('t-brake', 'KeyS');
bindHold('t-throttle', 'KeyW');
$('t-act').addEventListener('pointerdown', (e) => { e.preventDefault(); handleInteractKey(); });

function flash(text: string) {
  flashEl.textContent = text;
  flashEl.hidden = false;
  window.clearTimeout((flash as unknown as { _t?: number })._t);
  (flash as unknown as { _t?: number })._t = window.setTimeout(() => { flashEl.hidden = true; }, 2800);
}
function setObjective(text: string) {
  if (text !== objectiveCache) { objectiveCache = text; objectiveEl.textContent = text; }
}
function nearestTodoZone(): Zone | undefined {
  return zones.find((z) => z.status === 'todo');
}
function zoneNearPlayer(): Zone | undefined {
  return zones.find((z) => z.status === 'todo' && Math.abs(sDist - z.s) < 60);
}

// 关键帧与剧情节点对应（美术目标：写实电影感，见 art/ART_DIRECTION.md）
const KEYFRAME_BY_ID: Record<string, string> = {
  teahouse: '02-yaan-teahouse.jpg',
  bridge: '03-luding-repair.jpg',
  inn: '04-kangding-night.jpg',
  phone: '04-kangding-night.jpg',
  xinduqiao: '07-xinduqiao-valley.jpg',
  gaersi: '08-gaoershan-tunnel.jpg',
  litang: '09-litang-maoya.jpg',
};
const GALLERY: { file: string; label: string }[] = [
  { file: '01-dawn-departure-chengdu.jpg', label: '成都出发' },
  { file: '02-yaan-teahouse.jpg', label: '雅安茶馆' },
  { file: '03-luding-repair.jpg', label: '泸定大渡河' },
  { file: '04-kangding-night.jpg', label: '康定夜宿' },
  { file: '05-zhedduo-climb.jpg', label: '折多山爬升' },
  { file: '06-pass-summit-sunset.jpg', label: '垭口日落' },
  { file: '07-xinduqiao-valley.jpg', label: '新都桥河谷' },
  { file: '08-gaoershan-tunnel.jpg', label: '高尔寺山隧道' },
  { file: '09-litang-maoya.jpg', label: '理塘毛垭草原' },
];

// ---------- 对话系统 ----------
let dlgDef: EncounterDef | null = null;
let dlgZoneId = '';
let dlgPhase: 'lines' | 'choices' | 'reply' = 'lines';
let dlgIdx = 0;
let dlgReply: string[] = [];
let dlgReplyIdx = 0;
let dlgNext: EncounterDef | null = null;

function renderDialogueLine(text: string) {
  dialogueTextEl.textContent = text;
  dialogueChoicesEl.innerHTML = '';
  dialogueHintEl.hidden = false;
}
function showEncounter(def: EncounterDef, zoneId: string) {
  dlgDef = def;
  dlgZoneId = zoneId;
  dlgPhase = 'lines';
  dlgIdx = 0;
  mode = 'dialogue';
  dialogueEl.hidden = false;
  dialogueNameEl.textContent = def.name;
  const bg = KEYFRAME_BY_ID[def.id];
  if (bg) {
    dialogueBgEl.src = IMG(bg);
    dialogueBgEl.hidden = false;
  }
  renderDialogueLine(def.lines[0]);
}
function advanceDialogue() {
  if (mode !== 'dialogue' || !dlgDef) return;
  if (dlgPhase === 'lines') {
    dlgIdx++;
    if (dlgIdx < dlgDef.lines.length) renderDialogueLine(dlgDef.lines[dlgIdx]);
    else showChoices();
  } else if (dlgPhase === 'reply') {
    dlgReplyIdx++;
    if (dlgReplyIdx < dlgReply.length) renderDialogueLine(dlgReply[dlgReplyIdx]);
    else finishDialogue();
  }
}
function showChoices() {
  if (!dlgDef) return;
  dlgPhase = 'choices';
  dialogueTextEl.textContent = '……';
  dialogueHintEl.hidden = true;
  dialogueChoicesEl.innerHTML = '';
  for (const choice of dlgDef.choices) {
    const btn = document.createElement('button');
    btn.textContent = choice.label;
    btn.addEventListener('click', (e) => { e.stopPropagation(); pickChoice(choice); });
    dialogueChoicesEl.appendChild(btn);
  }
}
function pickChoice(choice: ChoiceDef) {
  if (choice.tag) tags[choice.tag]++;
  if (choice.stamina) stamina = THREE.MathUtils.clamp(stamina + choice.stamina, 0, 100);
  if (choice.bike) bikeCond = THREE.MathUtils.clamp(bikeCond + choice.bike, 0, 100);
  if (choice.label.includes('连夜赶路')) rushed = true;
  dlgReply = choice.reply;
  dlgNext = choice.next ?? null;
  if (dlgReply.length > 0) {
    dlgPhase = 'reply';
    dlgReplyIdx = 0;
    renderDialogueLine(dlgReply[0]);
  } else {
    finishDialogue();
  }
}
function finishDialogue() {
  dialogueEl.hidden = true;
  const zone = zones.find((z) => z.id === dlgZoneId);
  if (zone) zone.status = 'done';
  if (dlgNext) {
    const next = dlgNext;
    dlgNext = null;
    showEncounter(next, dlgZoneId);
  } else {
    dialogueBgEl.hidden = true;
    mode = 'walk';
    dlgDef = null;
  }
}

// ---------- 模式切换 ----------
function enterWalk(zone: Zone) {
  currentZone = zone;
  sDist = zone.s;
  const sm = sampleAtDist(zone.s);
  parkPos.copy(sm.p).addScaledVector(sm.right, 4.6);
  parkPos.y = sm.p.y + 0.06;
  heroBike.group.position.copy(parkPos);
  heroBike.group.lookAt(parkPos.x + sm.tangent.x, parkPos.y, parkPos.z + sm.tangent.z);
  heroBike.rider.visible = false;
  heroBike.group.traverse((o) => { if (o.name === 'sideStand') o.visible = true; });
  walkPos.copy(parkPos).addScaledVector(sm.right, 1.6);
  walkPos.y = heightAt(zone.u, 6.2);
  playerFigure.position.copy(walkPos);
  playerFigure.visible = true;
  mode = 'walk';
  promptEl.hidden = true;
}
function resumeRide() {
  if (!currentZone) return;
  sDist = currentZone.s;
  lateral = 2.0;
  speed = 0;
  heroBike.rider.visible = true;
  heroBike.group.traverse((o) => { if (o.name === 'sideStand') o.visible = false; });
  playerFigure.visible = false;
  mode = 'ride';
  promptEl.hidden = true;
}
function handleInteractKey() {
  if (mode === 'dialogue') { advanceDialogue(); return; }
  if (mode === 'ride') {
    const zone = zoneNearPlayer();
    if (zone && speed < 1.6) enterWalk(zone);
    return;
  }
  if (mode === 'walk' && currentZone) {
    const dNpc = walkPos.distanceTo(currentZone.npcPos);
    if (dNpc < 3.8 && currentZone.status === 'todo') {
      showEncounter(ENCOUNTERS[currentZone.id], currentZone.id);
      return;
    }
    if (walkPos.distanceTo(parkPos) < 3.4) resumeRide();
  }
}

// ---------- 结尾 ----------
function buildGallery(limit = 9) {
  galleryEl.innerHTML = '';
  for (const item of GALLERY.slice(0, limit)) {
    const fig = document.createElement('figure');
    const img = document.createElement('img');
    img.src = IMG(item.file);
    img.alt = item.label;
    img.loading = 'lazy';
    const cap = document.createElement('figcaption');
    cap.textContent = item.label;
    fig.append(img, cap);
    galleryEl.appendChild(fig);
  }
}
function triggerSummit() {
  chapter1Done = true;
  mode = 'ended';
  speed = 0;
  promptEl.hidden = true;
  dialogueEl.hidden = true;
  dialogueBgEl.hidden = true;
  endKickerEl.textContent = '折多山垭口 · 海拔 4298 m';
  endTitleEl.textContent = '云海之上';
  endImgEl.src = IMG('06-pass-summit-sunset.jpg');
  buildGallery(6);
  endpanelEl.hidden = false;
  endTextEl.textContent =
    '日落把云海染成玫瑰色。手机在口袋里震了一下——草稿箱里躺着一句话：「对不起，我先走了。」' +
    '三个月没说完的话，现在只差一个动作。';
  endChoicesEl.innerHTML = '';
  endStatsEl.textContent = '';
  endActionsEl.innerHTML = '';
  const endings: { label: string; tag: TagKey; text: string }[] = [
    { label: '删掉那条草稿', tag: 'escape', text: '你删掉了它。云海翻涌，风把经幡吹得猎猎响。有些话不用说完，路自己会接着往下走。' },
    { label: '发送：「我很好」', tag: 'face', text: '三个字发出去了。没有秒回，也没有爆炸。山外面的生活还在，只是从今天起，你打算好好面对它。' },
    { label: '拨给母亲', tag: 'connect', text: '电话响了两声……「妈？」对面愣了很久。「……嗯，我在曲靖呢，刚下过雨。」你笑了。4300 米的风，忽然就不冷了。' },
  ];
  for (const ending of endings) {
    const btn = document.createElement('button');
    btn.textContent = ending.label;
    btn.addEventListener('click', () => {
      tags[ending.tag]++;
      endTextEl.textContent = ending.text;
      endChoicesEl.innerHTML = '';
      endStatsEl.textContent =
        `旅程统计 · 逃避 ${tags.escape} / 面对 ${tags.face} / 连接 ${tags.connect} · 体力 ${Math.round(stamina)} · 车况 ${Math.round(bikeCond)} · 成都出发 ${Math.round((sDist / ROUTE_LEN) * TOTAL_KM)} km`;
      const again = document.createElement('button');
      again.textContent = '再骑一次';
      again.addEventListener('click', () => window.location.reload());
      endActionsEl.appendChild(again);
      const cont = document.createElement('button');
      cont.textContent = '继续西行 · 第二章 新都桥 → 理塘';
      cont.addEventListener('click', () => {
        endpanelEl.hidden = true;
        mode = 'ride';
        speed = 0;
        const sm = sampleAtDist(sDist);
        const pos = sm.p.clone().addScaledVector(sm.right, lateral);
        camPos.copy(pos).addScaledVector(sm.tangent, -9);
        camPos.y = pos.y + 3.4;
        setObjective('翻过折多山，下坡去新都桥 · 下一站 新都桥');
        flash('第二章开始 · 前方下坡进入新都桥河谷');
      });
      endActionsEl.appendChild(cont);
    });
    endChoicesEl.appendChild(btn);
  }
}

function triggerLitang() {
  mode = 'ended';
  speed = 0;
  promptEl.hidden = true;
  dialogueEl.hidden = true;
  dialogueBgEl.hidden = true;
  endKickerEl.textContent = '理塘毛垭草原 · 海拔 4014 m';
  endTitleEl.textContent = '天空之城';
  endImgEl.src = IMG('09-litang-maoya.jpg');
  buildGallery();
  endpanelEl.hidden = false;
  endTextEl.textContent =
    '毛垭草原在风里铺开，无量河蜿蜒，理塘的藏房在远处亮起灯。这一路的沉默，是时候有个回音了。';
  endChoicesEl.innerHTML = '';
  endStatsEl.textContent = '';
  endActionsEl.innerHTML = '';
  const endings: { label: string; tag: TagKey; text: string }[] = [
    { label: '留一晚，陪骑友把话说完', tag: 'connect', text: '酥油茶续了三碗。他说起家里、说起没寄出的信，最后自己笑了：「回去吧，慢慢骑。」——这句话，像是说给你听的。' },
    { label: '天黑前向巴塘赶路', tag: 'escape', text: '你跨上车继续向西。草原在后视镜里缩小，路在前方拉直。有些话听一半，也够了。' },
    { label: '给母亲打个电话：我到理塘了', tag: 'face', text: '「妈，我到理塘了，海拔四千多。……嗯，头不晕，草原老好看了。」电话那头静了两秒，然后笑了。' },
  ];
  for (const ending of endings) {
    const btn = document.createElement('button');
    btn.textContent = ending.label;
    btn.addEventListener('click', () => {
      tags[ending.tag]++;
      endTextEl.textContent = ending.text;
      endChoicesEl.innerHTML = '';
      endStatsEl.textContent =
        `旅程统计 · 逃避 ${tags.escape} / 面对 ${tags.face} / 连接 ${tags.connect} · 体力 ${Math.round(stamina)} · 车况 ${Math.round(bikeCond)} · 成都出发 ${Math.round((sDist / ROUTE_LEN) * TOTAL_KM)} km（全程约 2149 km，理塘为压缩呈现终点）`;
      const again = document.createElement('button');
      again.textContent = '再骑一次';
      again.addEventListener('click', () => window.location.reload());
      endActionsEl.appendChild(again);
    });
    endChoicesEl.appendChild(btn);
  }
}

// ---------- 照片模式（明信片生成） ----------
const LANDMARKS = [
  { s: 0, name: '成都出发', file: 'chengdu' },
  { s: 680, name: '雅安 · 318零公里', file: 'yaan' },
  { s: 1320, name: '泸定大渡河', file: 'luding' },
  { s: 1950, name: '康定', file: 'kangding' },
  { s: SUMMIT_S, name: '折多山垭口', file: 'zhedduo' },
  { s: XINDUQIAO_S, name: '新都桥', file: 'xinduqiao' },
  { s: GAOERSI_S, name: '高尔寺山', file: 'gaoershan' },
  { s: distAtParam(25 / (CURVE_POINTS - 1)), name: '雅江', file: 'yajiang' },
  { s: distAtParam(29 / (CURVE_POINTS - 1)), name: '卡子拉山', file: 'kazila' },
  { s: LITANG_S, name: '理塘毛垭草原', file: 'litang' },
];
function nearestLandmark() {
  let best = LANDMARKS[0];
  let bd = Infinity;
  for (const lm of LANDMARKS) {
    const d = Math.abs(sDist - lm.s);
    if (d < bd) { bd = d; best = lm; }
  }
  return best;
}
function takePostcard() {
  renderer.render(scene, camera);
  const src = renderer.domElement;
  const out = document.createElement('canvas');
  out.width = 1280;
  out.height = 720;
  const ctx = out.getContext('2d')!;
  const sw = src.width;
  const sh = src.height;
  let cw = sw;
  let ch = sw / (16 / 9);
  if (ch > sh) { ch = sh; cw = sh * (16 / 9); }
  ctx.drawImage(src, (sw - cw) / 2, (sh - ch) / 2, cw, ch, 0, 0, out.width, out.height);
  const grad = ctx.createLinearGradient(0, out.height - 180, 0, out.height);
  grad.addColorStop(0, 'rgba(8,12,16,0)');
  grad.addColorStop(1, 'rgba(8,12,16,0.82)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, out.height - 180, out.width, 180);
  const place = nearestLandmark();
  const alt = Math.round(510 + sampleAtDist(Math.min(sDist, ROUTE_LEN - 1)).p.y * 24);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f2e8d5';
  ctx.font = '600 34px sans-serif';
  ctx.fillText(`出逃318 · ${place.name}`, 36, out.height - 88);
  ctx.font = '26px sans-serif';
  ctx.fillStyle = '#d9c9a8';
  ctx.fillText(`海拔 ${alt} m · 成都出发 ${Math.round((sDist / ROUTE_LEN) * TOTAL_KM)} km · G318 川藏南线`, 36, out.height - 44);
  ctx.textAlign = 'right';
  ctx.font = '600 22px sans-serif';
  ctx.fillStyle = '#e8a34e';
  ctx.fillText('ROPEHUO', out.width - 36, out.height - 44);
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 2;
  ctx.strokeRect(10, 10, out.width - 20, out.height - 20);
  out.toBlob((blob) => {
    if (!blob) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `escape318-${place.file}-${alt}m.png`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    flash('明信片已生成 · 已保存为 PNG');
  }, 'image/png');
}
$('photo-btn').addEventListener('click', () => { if (started && !paused) takePostcard(); });

// ---------- 更新 ----------
const clock = new THREE.Clock();
const camPos = new THREE.Vector3(0, 6, 14);
// 天空色带见下方 SKY_STOPS（updateSky 按行程阶段混色）
const smoothstep = (a: number, b: number, x: number) => {
  const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

function groundYAt(pos: THREE.Vector3, zone: Zone): number {
  const dx = pos.x - zone.samplePos.x;
  const dz = pos.z - zone.samplePos.z;
  const lat = dx * zone.right.x + dz * zone.right.z;
  return heightAt(zone.u, lat);
}

function updateRide(dt: number) {
  if (!started) {
    setObjective('点击「出发」开始');
    promptEl.hidden = true;
    return;
  }
  const maxSpeed = 21 * (stamina < 25 ? 0.75 : 1) * (bikeCond < 30 ? 0.85 : 1);
  const throttle = down('KeyW', 'ArrowUp');
  if (throttle) speed += 7 * dt * (1 - speed / maxSpeed);
  if (down('KeyS', 'ArrowDown')) speed -= 26 * dt;
  if (!throttle && !down('KeyS', 'ArrowDown')) speed -= (1.1 + speed * 0.1) * dt;
  speed = THREE.MathUtils.clamp(speed, 0, maxSpeed);
  // 刹车灯：按下刹车时尾灯由暗红转亮（追逐镜头正对尾灯）
  if (down('KeyS', 'ArrowDown')) heroBike.tailMat.color.setRGB(2.4, 0.55, 0.42);
  else heroBike.tailMat.color.setHex(0x8a241c);

  const steerIn = (down('KeyD', 'ArrowRight') ? 1 : 0) - (down('KeyA', 'ArrowLeft') ? 1 : 0);
  lateral += steerIn * (2.8 + speed * 0.45) * dt;
  lateral = THREE.MathUtils.clamp(lateral, -3.1, 3.1);
  steerSmooth += (steerIn - steerSmooth) * Math.min(1, dt * 7);
  lean += (-steerSmooth * 0.5 - lean) * Math.min(1, dt * 7);

  sDist += speed * dt;
  if (!chapter1Done && sDist >= SUMMIT_S - 18) { triggerSummit(); return; }
  if (sDist >= ROUTE_LEN - 24) { triggerLitang(); return; }

  const sm = sampleAtDist(sDist);
  const pos = sm.p.clone().addScaledVector(sm.right, lateral);
  pos.y = sm.p.y + 0.06;
  heroBike.group.position.copy(pos);
  heroBike.group.lookAt(pos.x + sm.tangent.x, pos.y + sm.tangent.y, pos.z + sm.tangent.z);
  heroBike.group.rotateY(-steerSmooth * 0.16);
  heroBike.group.rotateZ(lean);
  for (const w of heroBike.wheels) w.rotation.x += (speed * dt) / 0.34;
  // 骑手随转速微颤（发动机振动，手感而非摆动）
  heroBike.rider.position.y = Math.sin(perfNow * 27) * 0.005 * (speed / maxSpeed);

  // 错过停靠点
  for (const zone of zones) {
    if (zone.status === 'todo' && sDist > zone.s + 110) {
      zone.status = 'done';
      tags.escape++;
      flash(`已经骑过 ${zone.name} 了——这次停靠错过了。`);
    }
  }
  // 牦牛碰撞（简化）
  yakCooldown -= dt;
  if (yakCooldown <= 0) {
    for (const yak of yaks) {
      const yd = Math.abs(sDist - yak.s);
      const yakLat = Math.sin(perfNow * 0.35 + yak.phase) * 2.4;
      if (yd < 3 && Math.abs(lateral - yakLat) < 1.4 && speed > 2) {
        speed *= 0.25;
        bikeCond = Math.max(0, bikeCond - 8);
        stamina = Math.max(0, stamina - 5);
        yakCooldown = 3;
        flash('撞到牦牛群边缘！慢速通过，车况受损。');
        break;
      }
    }
  }
  // 目标提示
  const next = nearestTodoZone();
  if (!next) {
    setObjective(sDist > LITANG_S - 200 ? '抵达理塘毛垭草原——向西到路的尽头' : '继续向西，前往下一站');
  } else if (Math.abs(sDist - next.s) < 60) {
    setObjective(speed < 1.6 ? `已抵达 ${next.name}，停车按 E 下车` : `前方 ${next.name}，松油门停靠`);
  } else if (next.s - sDist < 240) {
    setObjective(`前方 ${next.name} 约 ${Math.round(next.s - sDist)} m · 提前刹车，靠边停车`);
  } else {
    setObjective(!chapter1Done && next.s > SUMMIT_S ? '翻过折多山——在垭口日落前抵达' : `沿 318 向西 · 下一站 ${next.name}`);
  }
  // 提示符
  const near = zoneNearPlayer();
  if (near) {
    promptEl.textContent = speed < 1.6 ? `按 E 下车 · ${near.name}` : `松油门停稳 · ${near.name}（靠右侧停）`;
    promptEl.hidden = false;
  } else {
    promptEl.hidden = true;
  }
  // 相机：距离与 FOV 随速变化（速度感主要来自镜头，而不是极速）
  const speedT = speed / maxSpeed;
  const desired = pos.clone().addScaledVector(sm.tangent, -(5.6 + speedT * 1.0));
  desired.y = pos.y + 2.05 + speedT * 0.35;
  camPos.lerp(desired, 1 - Math.exp(-dt * 5));
  // 相机贴地钳制：弯道内侧山体可能高于相机位（高尔寺山弯道曾把相机埋进土里）
  {
    const camS = Math.max(0, sDist - (5.6 + speedT * 1.0));
    const camSm = sampleAtDist(camS);
    const groundY = heightAt(camSm.u, lateral);
    if (camPos.y < groundY + 0.6) camPos.y = groundY + 0.6;
  }
  camera.position.copy(camPos);
  const sway = rushed && sDist > innZone.s ? Math.sin(perfNow * 1.7) * 0.3 : 0;
  camera.lookAt(pos.x + sm.tangent.x * 5, pos.y + 1.1 + sway, pos.z + sm.tangent.z * 5);
  const targetFov = 56 + speedT * 6;
  if (Math.abs(camera.fov - targetFov) > 0.05) {
    camera.fov = targetFov;
    camera.updateProjectionMatrix();
  }
}

function updateWalk(dt: number) {
  const zone = currentZone;
  if (!zone) return;
  const mv = new THREE.Vector3(
    (down('KeyD', 'ArrowRight') ? 1 : 0) - (down('KeyA', 'ArrowLeft') ? 1 : 0),
    0,
    (down('KeyS', 'ArrowDown') ? 1 : 0) - (down('KeyW', 'ArrowUp') ? 1 : 0),
  );
  if (mode === 'walk' && mv.lengthSq() > 0) {
    mv.normalize();
    walkPos.addScaledVector(mv, 4.6 * dt);
    const dx = walkPos.x - zone.samplePos.x;
    const dz = walkPos.z - zone.samplePos.z;
    const distC = Math.hypot(dx - zone.right.x * 8, dz - zone.right.z * 8);
    if (distC > 18) {
      const remain = 18 / distC;
      walkPos.x = zone.samplePos.x + zone.right.x * 8 + (walkPos.x - (zone.samplePos.x + zone.right.x * 8)) * remain;
      walkPos.z = zone.samplePos.z + zone.right.z * 8 + (walkPos.z - (zone.samplePos.z + zone.right.z * 8)) * remain;
    }
    playerFigure.rotation.y = Math.atan2(mv.x, mv.z);
  }
  walkPos.y = groundYAt(walkPos, zone);
  playerFigure.position.copy(walkPos);
  // 步行/对话相机贴地钳制（坡地停靠点防相机埋进坡体）
  const clampWalkCam = () => {
    const latC = (camPos.x - zone.samplePos.x) * zone.right.x + (camPos.z - zone.samplePos.z) * zone.right.z;
    const gyC = heightAt(zone.u, latC);
    if (camPos.y < gyC + 0.5) camPos.y = gyC + 0.5;
  };

  if (mode === 'dialogue') {
    const mid = walkPos.clone().lerp(zone.npcPos, 0.5);
    const away = walkPos.clone().sub(zone.npcPos); away.y = 0;
    if (away.lengthSq() < 0.01) away.set(1, 0, 0);
    away.normalize();
    const desired = mid.clone().addScaledVector(away, 5.2);
    desired.y = mid.y + 2.3;
    camPos.lerp(desired, 1 - Math.exp(-dt * 3.5));
    clampWalkCam();
    camera.position.copy(camPos);
    camera.lookAt(mid.x, mid.y + 1.4, mid.z);
    promptEl.hidden = true;
    return;
  }

  // zone 相对偏移（路侧后方）：固定世界偏移会在某些停靠点把相机塞进建筑
  const zoneTan = sampleAtDist(zone.s).tangent;
  const desired = walkPos.clone().addScaledVector(zone.right, -3.4).addScaledVector(zoneTan, -6.8);
  desired.y = walkPos.y + 3.0;
  camPos.lerp(desired, 1 - Math.exp(-dt * 4));
  clampWalkCam();
  camera.position.copy(camPos);
  camera.lookAt(walkPos.x, walkPos.y + 1.3, walkPos.z);

  const dNpc = walkPos.distanceTo(zone.npcPos);
  const dBike = walkPos.distanceTo(parkPos);
  if (zone.status === 'todo' && dNpc < 3.8) {
    promptEl.textContent = `按 E 交谈 · ${zone.name}`;
    promptEl.hidden = false;
    setObjective('走到 NPC 身边，按 E 交谈');
  } else if (dBike < 3.4) {
    promptEl.textContent = '按 E 上车继续骑行';
    promptEl.hidden = false;
    setObjective(zone.status === 'done' ? '回到摩托车旁，继续向西' : '回到摩托车旁');
  } else {
    promptEl.hidden = true;
    setObjective(zone.status === 'done' ? '回到摩托车旁继续骑行（按 E 上车）' : `与 NPC 交谈（${zone.name}）`);
  }
}

let perfNow = 0;
function updateHud() {
  speedEl.textContent = String(Math.round(speed * 3.6));
  const sm = sampleAtDist(Math.min(sDist, ROUTE_LEN - 1));
  altitudeEl.textContent = `海拔 ${Math.round(510 + sm.p.y * 24)} m`;
  distanceEl.textContent = `成都出发 ${Math.round((sDist / ROUTE_LEN) * TOTAL_KM)} km`;
  staminaFill.style.width = `${stamina}%`;
  bikeFill.style.width = `${bikeCond}%`;
  tagEscapeEl.textContent = String(tags.escape);
  tagFaceEl.textContent = String(tags.face);
  tagConnectEl.textContent = String(tags.connect);
  progressBarEl.style.width = `${(sDist / ROUTE_LEN) * 100}%`;
}

const SKY_STOPS = [
  { top: new THREE.Color(0x7490ad), horizon: new THREE.Color(0xe3cda6), bottom: new THREE.Color(0x8b9aa5) },
  { top: new THREE.Color(0x6f9fc4), horizon: new THREE.Color(0xd4e2e6), bottom: new THREE.Color(0x9db3a8) },
  { top: new THREE.Color(0x54648c), horizon: new THREE.Color(0xf6a55c), bottom: new THREE.Color(0x8a7a68) },
];
const SUN_DAY = new THREE.Color(0xffe3b3);
const SUN_SET = new THREE.Color(0xff9a55);
const SUN_DIR_DAY = new THREE.Vector3(-0.4, 0.62, -0.55).normalize();
const SUN_DIR_SET = new THREE.Vector3(-0.22, 0.1, -1).normalize();
function updateSky() {
  // 两段日落：折多山垭口（第一章高潮）与理塘毛垭草原（第二章终点），中间回到白天
  const sunset1 = smoothstep(SUMMIT_S - 450, SUMMIT_S, sDist) * (1 - smoothstep(SUMMIT_S, SUMMIT_S + 500, sDist));
  const sunset2 = smoothstep(ROUTE_LEN - 550, ROUTE_LEN, sDist);
  const sunset = Math.max(sunset1, sunset2);
  let top: THREE.Color, horizon: THREE.Color, bottom: THREE.Color;
  if (sDist < SUMMIT_S) {
    const k = THREE.MathUtils.clamp(sDist / SUMMIT_S, 0, 1) * 0.75;
    top = SKY_STOPS[0].top.clone().lerp(SKY_STOPS[1].top, k).lerp(SKY_STOPS[2].top, sunset1);
    horizon = SKY_STOPS[0].horizon.clone().lerp(SKY_STOPS[1].horizon, k).lerp(SKY_STOPS[2].horizon, sunset1);
    bottom = SKY_STOPS[0].bottom.clone().lerp(SKY_STOPS[1].bottom, k).lerp(SKY_STOPS[2].bottom, sunset1);
  } else {
    top = SKY_STOPS[1].top.clone().lerp(SKY_STOPS[2].top, sunset2);
    horizon = SKY_STOPS[1].horizon.clone().lerp(SKY_STOPS[2].horizon, sunset2);
    bottom = SKY_STOPS[1].bottom.clone().lerp(SKY_STOPS[2].bottom, sunset2);
  }
  skyUniforms.topColor.value.copy(top);
  skyUniforms.horizonColor.value.copy(horizon);
  skyUniforms.bottomColor.value.copy(bottom);
  (scene.background as THREE.Color).copy(horizon);
  (scene.fog as THREE.FogExp2).color.copy(horizon);
  // 云层随天色染色（日落时云带暖橙，不再是纯白贴片）
  {
    const cloudTint = horizon.clone().lerp(new THREE.Color(0xffffff), 0.5);
    for (const cl of clouds) (cl.material as THREE.SpriteMaterial).color.copy(cloudTint);
  }
  // 雾随海拔：高垭口与爬升段浓雾，河谷低点通透
  const altY = heroBike.group.position.y;
  const climb = THREE.MathUtils.smoothstep(altY, 70, 150);
  let density = 0.001 + climb * 0.0016;
  if (rushed && sDist > innZone.s && sDist < SUMMIT_S + 200) density += 0.0012;
  if (sunset > 0.7) density = Math.min(density, 0.0016);
  (scene.fog as THREE.FogExp2).density = density;
  sun.intensity = 1.55 - sunset * 0.45;
  sun.color.lerpColors(SUN_DAY, SUN_SET, sunset);
  skyUniforms.sunsetMix.value = sunset;
  skyUniforms.sunDirection.value.lerpVectors(SUN_DIR_DAY, SUN_DIR_SET, sunset).normalize();
  headlight.intensity = 16 + sunset * 26;
}

const sunOffset = new THREE.Vector3(45, 80, 30);
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  if (paused) {
    renderer.render(scene, camera);
    return;
  }
  perfNow += dt;
  skyMesh.position.copy(camera.position);
  const focus = mode === 'walk' || mode === 'dialogue' ? playerFigure.position : heroBike.group.position;
  sun.position.copy(focus).add(sunOffset);
  sun.target.position.copy(focus);
  for (const cl of clouds) {
    cl.position.x += dt * 1.1;
    if (cl.position.x > 420) cl.position.x = -420;
  }

  // 标记环脉冲
  for (const zone of zones) {
    zone.ring.visible = zone.status === 'todo';
    const sc = 1 + Math.sin(perfNow * 3) * 0.08;
    zone.ring.scale.set(sc, sc, 1);
  }
  // 牦牛游走
  for (const yak of yaks) {
    const sm = sampleAtDist(yak.s);
    const lat = Math.sin(perfNow * 0.35 + yak.phase) * 2.4;
    const pos = sm.p.clone().addScaledVector(sm.right, lat);
    yak.group.position.set(pos.x, sm.p.y + 0.06, pos.z);
    const dir = Math.cos(perfNow * 0.35 + yak.phase) >= 0 ? 1 : -1;
    yak.group.rotation.y = Math.atan2(sm.right.x * dir, sm.right.z * dir);
  }

  if (mode === 'ride') updateRide(dt);
  else if (mode === 'walk' || mode === 'dialogue') updateWalk(dt);
  else if (mode === 'ended') {
    const center = heroBike.group.position;
    const ang = perfNow * 0.07;
    const desired = new THREE.Vector3(
      center.x + Math.sin(ang) * 10,
      center.y + 3.2,
      center.z + Math.cos(ang) * 10,
    );
    camPos.lerp(desired, 1 - Math.exp(-dt * 1.5));
    camera.position.copy(camPos);
    camera.lookAt(center.x, center.y + 1.2, center.z);
  }

  updateSky();
  updateHud();
  renderer.render(scene, camera);
}

// 进度标记定位
document.querySelectorAll<HTMLElement>('.marker').forEach((m) => {
  const id = m.dataset.zone;
  const zone = zones.find((z) => z.id === id);
  const frac = id === 'summit' ? SUMMIT_S / ROUTE_LEN : zone ? zone.s / ROUTE_LEN : 0;
  m.style.left = `${frac * 100}%`;
});

// 阴影总开关（地形/路面/天空只接收不投射）
scene.traverse((o) => {
  const m = o as THREE.Mesh;
  if (m.isMesh) {
    const noCast = m.name === 'terrain' || m.name === 'road' || m.name === 'sky';
    m.castShadow = !noCast;
    m.receiveShadow = true;
  }
});

// 初始机位
{
  const sm = sampleAtDist(sDist);
  heroBike.group.position.set(sm.p.x, sm.p.y + 0.06, sm.p.z);
  heroBike.group.lookAt(sm.p.x + sm.tangent.x, sm.p.y, sm.p.z + sm.tangent.z);
  camPos.copy(heroBike.group.position).add(new THREE.Vector3(0, 3.4, 9));
  camera.position.copy(camPos);
}
titleImgEl.src = IMG('06-pass-summit-sunset.jpg');
startBtnEl.addEventListener('click', () => {
  started = true;
  titleScreenEl.hidden = true;
  setObjective('按住 W 出发，沿 318 向西');
  flash(window.matchMedia('(pointer: coarse)').matches
    ? '按住右下角「油」出发 · 琥珀灯就是停靠点'
    : '按住 W 出发 · 认准路边琥珀灯，那就是停靠点');
});
setObjective('点击「出发」开始');
animate();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
