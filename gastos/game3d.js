// Minha Grana — "Rolê na Praia 3D": cidade de praia original em 3D (three.js).
// Céu com espalhamento atmosférico, reflexos por mapa de ambiente, sombras suaves, brilho (bloom), mar com ondulação,
// pessoas com esqueleto e animação, fiscais que saem da viatura e correm atrás, soco, trânsito e vida na orla.
// Modelos humanos: "Xbot" e "Soldier" (Mixamo, dos exemplos do three.js). Todo o resto é gerado aqui no código.
import * as THREE from './vendor/three.module.min.js';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import * as SkeletonUtils from './vendor/SkeletonUtils.js';
import { mergeGeometries } from './vendor/BufferGeometryUtils.js';
import { Sky } from './vendor/Sky.js';
import { EffectComposer } from './vendor/EffectComposer.js';
import { RenderPass } from './vendor/RenderPass.js';
import { UnrealBloomPass } from './vendor/UnrealBloomPass.js';
import { OutputPass } from './vendor/OutputPass.js';
import { ShaderPass } from './vendor/ShaderPass.js';
import { GTAOPass } from './vendor/GTAOPass.js';
import { Water } from './vendor/Water.js';

// acabamento de cinema (modo Alto): nitidez, contraste, saturação e tons quentes na luz / azulados na sombra
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, px: { value: new THREE.Vector2(1 / 1280, 1 / 720) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 px; varying vec2 vUv;
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      vec3 b = (texture2D(tDiffuse, vUv + vec2(px.x, 0.0)).rgb + texture2D(tDiffuse, vUv - vec2(px.x, 0.0)).rgb + texture2D(tDiffuse, vUv + vec2(0.0, px.y)).rgb + texture2D(tDiffuse, vUv - vec2(0.0, px.y)).rgb) * 0.25;
      c = max(c + (c - b) * 0.45, 0.0);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, 1.14);
      c = mix(c, c * vec3(0.93, 1.0, 1.1), (1.0 - smoothstep(0.0, 0.35, l)) * 0.5);
      c = mix(c, c * vec3(1.07, 1.0, 0.92), smoothstep(0.35, 1.2, l) * 0.6);
      c = (c - 0.18) * 1.07 + 0.18;
      gl_FragColor = vec4(max(c, 0.0), 1.0);
    }`,
};

const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };

export const VER = 'v21';
const coarse = () => matchMedia('(pointer: coarse)').matches;
const savedQ = () => { let q = +(localStorage.getItem('grana.g3.q') ?? (coarse() ? 1 : 2)); return [0, 1, 2].includes(q) ? q : 1; };
const CAR = ['./models/carro.glb', 11778688];
const ASSETS = { homem: ['./models/homem.glb', 2930032], fiscal: ['./models/fiscal.glb', 2160468], water: ['./models/water.jpg', 248813] };
let LOADED = null;
export async function preload(onProgress = () => {}) {
  const wantCar = savedQ() === 2;
  if (LOADED && (LOADED.car || !wantCar)) return LOADED;
  if (wantCar) ASSETS.car = CAR;
  const got = {}, total = Object.values(ASSETS).reduce((a, b) => a + b[1], 0);
  const prog = (k) => (ev) => { got[k] = Math.min(ASSETS[k][1], ev.loaded || 0); onProgress(Object.values(got).reduce((a, b) => a + b, 0) / total); };
  const url = (k) => new URL(ASSETS[k][0], import.meta.url).href;
  const gl = new GLTFLoader();
  const load = (k) => new Promise((res, rej) => gl.load(url(k), res, prog(k), rej));
  const [homem, fiscal, water] = await Promise.all([load('homem'), load('fiscal'), new Promise((res, rej) => new THREE.TextureLoader().load(url('water'), (t) => { got.water = ASSETS.water[1]; res(t); }, undefined, rej))]);
  let car = null; if (wantCar) { try { car = await load('car'); } catch (er) { console.warn('carro', er); } }
  onProgress(1);
  LOADED = { homem, fiscal, water, car };
  return LOADED;
}

function canvasTex(w, h, fn, rep = [1, 1], srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
// fachada: cor, brilho das janelas (rugosidade/metal) e janelas acesas
function facade(kind) {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = kind === 'map' ? '#f3efe8' : kind === 'orm' ? 'rgb(0,225,0)' : '#000'; g.fillRect(0, 0, w, h);
    for (let fl = 0; fl < 4; fl++) {
      const y = fl * 64;
      if (kind === 'map') { g.fillStyle = '#d8d2c8'; g.fillRect(0, y + 56, w, 8); g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(0, y + 52, w, 4); }
      for (let x = 0; x < 4; x++) {
        const lit = ((x * 5 + fl * 3) % 7) === 0 || ((x + fl * 2) % 9) === 4, wx = x * 64 + 10, wy = y + 10;
        if (kind === 'map') { const gr = g.createLinearGradient(0, wy, 0, wy + 38); gr.addColorStop(0, lit ? '#ffe2a6' : '#6f8fb0'); gr.addColorStop(1, lit ? '#ffc56e' : '#2c3e58'); g.fillStyle = gr; g.fillRect(wx, wy, 44, 38); g.fillStyle = '#e9e4da'; g.fillRect(wx + 21, wy, 2, 38); g.fillStyle = 'rgba(40,40,50,.85)'; g.fillRect(wx - 2, wy + 38, 48, 3); }
        else if (kind === 'orm') { g.fillStyle = lit ? 'rgb(0,120,0)' : 'rgb(0,18,235)'; g.fillRect(wx, wy, 44, 38); }
        else if (lit) { g.fillStyle = '#ffc878'; g.fillRect(wx, wy, 44, 38); }
      }
    }
  }, [1, 1], kind !== 'orm');
}

export const PRAIA3D = {
  three: true, title: 'Rolê na Praia 3D', emoji: '🌴', unit: 40, lives: 3,
  intro: 'Cidade de praia em 3D no pôr do sol. Pegue a <b>encomenda 📦</b> e leve até a <b>casa 🏠</b>. Os <b>fiscais</b> saem da viatura e correm atrás de você: fuja, entre num carro ou resolva no <b>soco 👊</b>!',
  tips: ['🕹️ Arraste = anda / corre', '👊 Soco (+25) · 🔫 Moeda (+15)', '🚗 Perto do carro = Entrar', '🎥 Câmera · ✨ Gráfico'],
  make(api) {
    const mobile = matchMedia('(pointer: coarse)').matches;
    const A = LOADED;
    const C = 40, R = 12, HB = R / 2;
    const XMIN = -3 * C - HB + 1, XMAX = 4 * C + HB - 1, ZMIN = -3 * C - HB + 1;
    const SAND = 2 * C + HB, SEA = SAND + 32;
    const LOT = [0, 1]; // quarteirão do estacionamento (aberto)
    const hash = (a, b) => { let h = (a * 374761393 + b * 668265263) ^ 0x5bd1e995; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
    const md = (v) => ((v % C) + C) % C;
    const solid = (x, z) => {
      if (x < XMIN || x > XMAX || z < ZMIN) return true;
      if (z > SAND) return z > SEA - 1;
      const a = md(x), b = md(z);
      if (!(a > HB && a < C - HB && b > HB && b < C - HB)) return false;
      return !(Math.floor(x / C) === LOT[0] && Math.floor(z / C) === LOT[1]);
    };
    const hitAt = (x, z, r) => solid(x - r, z - r) || solid(x + r, z - r) || solid(x - r, z + r) || solid(x + r, z + r);
    const los = (x1, z1, x2, z2) => { const d = Math.hypot(x2 - x1, z2 - z1), n = Math.ceil(d / 2.5); for (let i = 1; i < n; i++) { const t = i / n; if (solid(x1 + (x2 - x1) * t, z1 + (z2 - z1) * t)) return false; } return true; };
    const roadPt = (cx, cz, dmin, dmax) => {
      for (let i = 0; i < 60; i++) {
        const a = rnd(0, 7), d = rnd(dmin, dmax); let x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
        if (Math.random() < 0.5) x = Math.round(x / C) * C + rnd(-3, 3); else z = Math.round(z / C) * C + rnd(-3, 3);
        if (z < SAND - 1 && !hitAt(x, z, 2.5)) return { x, z };
      }
      return { x: 0, z: 2 * C };
    };
    const nodeOk = (gx, gz) => gx >= -3 * C && gx <= 4 * C && gz >= -3 * C && gz <= 2 * C;
    // anda com colisão (desliza nas paredes); devolve true se bateu
    const slide = (o, dx, dz, r) => { let hit = false; if (!hitAt(o.x + dx, o.z, r)) o.x += dx; else hit = true; if (!hitAt(o.x, o.z + dz, r)) o.z += dz; else hit = true; return hit; };

    // ---------- renderer / cena ----------
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.62;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const gl = renderer.domElement; gl.style.cssText = 'position:absolute;inset:0;z-index:0;display:block';
    api.root.insertBefore(gl, api.root.firstChild);
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2('#e9a78c', 0.0042);
    const camera = new THREE.PerspectiveCamera(58, api.W / api.H, 0.3, 1400);

    // céu físico (espalhamento atmosférico) + sol baixo sobre o mar
    const sunDir = new THREE.Vector3(0.32, 0.085, 1).normalize();
    const sky = new Sky(); sky.scale.setScalar(4000);
    sky.material.uniforms.turbidity.value = 6; sky.material.uniforms.rayleigh.value = 2.6; sky.material.uniforms.mieCoefficient.value = 0.006; sky.material.uniforms.mieDirectionalG.value = 0.86;
    sky.material.uniforms.sunPosition.value.copy(sunDir);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene(); envScene.add(sky);
    const envRT = pmrem.fromScene(envScene, 0, 0.1, 2000);
    scene.environment = envRT.texture; scene.environmentIntensity = 0.55;
    scene.add(sky);

    scene.add(new THREE.HemisphereLight('#ffd9c2', '#57466e', 1.6));
    const dl = new THREE.DirectionalLight('#ffb27a', 5.2);
    dl.castShadow = true; Object.assign(dl.shadow.camera, { left: -55, right: 55, top: 55, bottom: -55, near: 1, far: 420 }); dl.shadow.bias = -0.0004; dl.shadow.normalBias = 0.05;
    const lightDir = new THREE.Vector3(0.32, 0.3, 1).normalize(); // um pouco mais alto que o sol pra sombra não ficar infinita
    scene.add(dl, dl.target);

    // qualidade
    let Q = savedQ();
    const QN = ['Leve', 'Médio', 'Alto'];
    let composer = null, bloom = null, grade = null, gtao = null, water = null;
    const applyQ = () => {
      const pr = Math.min(devicePixelRatio || 1, [1, 1.5, 2][Q]);
      renderer.setPixelRatio(pr); renderer.setSize(api.W, api.H);
      renderer.shadowMap.enabled = Q > 0; dl.castShadow = Q > 0; dl.shadow.mapSize.set(Q === 2 ? 2048 : 1024, Q === 2 ? 2048 : 1024); if (dl.shadow.map) { dl.shadow.map.dispose(); dl.shadow.map = null; }
      scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { m.needsUpdate = true; }); });
      sea.visible = Q < 2; if (Q === 2 && !water) { try { const wnW = A.water.clone(); wnW.repeat.set(1, 1); wnW.needsUpdate = true; water = new Water(new THREE.PlaneGeometry(2400, 1400), { textureWidth: 512, textureHeight: 512, waterNormals: wnW, sunDirection: sunDir.clone(), sunColor: 0xffb27a, waterColor: 0x0a5a70, distortionScale: 3.4, fog: true }); water.rotation.x = -Math.PI / 2; water.position.copy(sea.position); water.material.uniforms.size.value = 0.6; scene.add(water); } catch (er) { console.warn('water', er); water = null; sea.visible = true; } } if (water) water.visible = Q === 2;
      if (Q === 2) {
        if (!composer) { composer = new EffectComposer(renderer); composer.addPass(new RenderPass(scene, camera)); try { gtao = new GTAOPass(scene, camera, api.W, api.H); gtao.updateGtaoMaterial({ radius: 1.1, distanceExponent: 1.2, thickness: 1.4, scale: 1.15, samples: 12 }); gtao.blendIntensity = 0.9; composer.addPass(gtao); } catch (er) { console.warn('gtao', er); gtao = null; } bloom = new UnrealBloomPass(new THREE.Vector2(api.W, api.H), 0.42, 0.7, 0.82); composer.addPass(bloom); grade = new ShaderPass(GradeShader); composer.addPass(grade); composer.addPass(new OutputPass()); }
        composer.setPixelRatio(pr); composer.setSize(api.W, api.H); grade.uniforms.px.value.set(1 / (api.W * pr), 1 / (api.H * pr));
      }
    };

    // ---------- chão e ruas ----------
    const roadTex = canvasTex(512, 512, (g, w, h) => {
      g.fillStyle = '#4a4853'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${Math.random() * 0.09})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
      for (let i = 0; i < 14; i++) { g.strokeStyle = 'rgba(20,20,25,.25)'; g.lineWidth = 1; g.beginPath(); let x = Math.random() * w, y = Math.random() * h; g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += rnd(-30, 30); y += rnd(-30, 30); g.lineTo(x, y); } g.stroke(); }
      g.fillStyle = '#f2c84b';
      for (let y = 96; y < h - 96; y += 44) { g.fillRect(-2, y, 4, 24); g.fillRect(w - 2, y, 4, 24); }
      for (let x = 96; x < w - 96; x += 44) { g.fillRect(x, -2, 24, 4); g.fillRect(x, h - 2, 24, 4); }
      g.fillStyle = 'rgba(245,245,245,.9)';
      for (let k = 0; k < 6; k++) { g.fillRect(84, 20 + k * 11, 6, 7); g.fillRect(w - 90, 20 + k * 11, 6, 7); g.fillRect(84, h - 86 + k * 11, 6, 7); g.fillRect(w - 90, h - 86 + k * 11, 6, 7); g.fillRect(20 + k * 11, 84, 7, 6); g.fillRect(20 + k * 11, w - 90, 7, 6); g.fillRect(w - 86 + k * 11, 84, 7, 6); g.fillRect(w - 86 + k * 11, h - 90, 7, 6); }
    }, [16, 12]);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(16 * C, 12 * C), new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.78, metalness: 0.02 }));
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v3 = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color(), e = new THREE.Euler();
    const blocks = [];
    for (let i = -5; i <= 4; i++) for (let j = -5; j <= 1; j++) if (!(i === LOT[0] && j === LOT[1])) blocks.push([i, j]);
    const paveTex = canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#d6cfdc'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(90,80,100,.35)'; g.lineWidth = 1; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 32, 0); g.lineTo(i * 32, h); g.moveTo(0, i * 32); g.lineTo(w, i * 32); g.stroke(); } }, [10, 10]);
    const walk = new THREE.InstancedMesh(new THREE.BoxGeometry(C - R + 2, 0.35, C - R + 2), new THREE.MeshStandardMaterial({ map: paveTex, roughness: 0.9 }), blocks.length);
    walk.receiveShadow = true;
    blocks.forEach(([i, j], n) => { m4.makeTranslation(i * C + C / 2, 0.17, j * C + C / 2); walk.setMatrixAt(n, m4); });
    scene.add(walk);
    const COLS = ['#ff8fb8', '#49d6c7', '#ffc78a', '#b3a6ff', '#7fe8b6', '#ffa58a', '#77d6f7', '#ffe08a', '#f7f4ff', '#ffffff'];
    const groups = {}; // por altura e largura
    const palms = [], parks = [];
    blocks.forEach(([i, j]) => {
      const h = hash(i + 50, j + 50), bx = i * C + HB + 2, bz = j * C + HB + 2, bw = C - R - 4;
      if (h < 0.14 && i > -4 && j > -4) { parks.push([i * C + C / 2, j * C + C / 2]); for (let k = 0; k < 5; k++) palms.push([bx + 3 + hash(i * 9 + k, j) * (bw - 6), bz + 3 + hash(i, j * 9 + k) * (bw - 6)]); return; }
      const n = h < 0.45 ? 1 : h < 0.75 ? 2 : 4, g = 2;
      for (let k = 0; k < n; k++) {
        const w = n === 1 ? bw : (bw - g) / 2, d = n === 4 ? (bw - g) / 2 : bw;
        const x = bx + (n === 1 ? 0 : (k % 2) * (w + g)) + w / 2, z = bz + (n === 4 ? Math.floor(k / 2) * (d + g) : 0) + d / 2;
        const hh = hash(i * 5 + k, j * 3 + k), cls = j === 1 ? (hh < 0.5 ? 1 : 2) : hh < 0.4 ? 0 : hh < 0.8 ? 1 : 2;
        const key = cls + (w > 15 ? 'w' : 'n');
        (groups[key] = groups[key] || { h: [12.8, 25.6, 38.4][cls], rx: w > 15 ? 3 : 1.5, list: [] }).list.push({ x, z, w, d, c: COLS[Math.floor(hash(i * 3 + k, j * 7) * COLS.length)] });
      }
    });
    const fMap = facade('map'), fOrm = facade('orm'), fEm = facade('em');
    const shopTex = canvasTex(256, 64, (g, w, h) => { g.fillStyle = '#2a2d38'; g.fillRect(0, 0, w, h); const cs = ['#ffcf8a', '#9fe8ff', '#ffb3d1', '#fff2c4']; for (let x = 0; x < 4; x++) { const gr = g.createLinearGradient(0, 14, 0, 58); gr.addColorStop(0, cs[x]); gr.addColorStop(1, '#5a4a3a'); g.fillStyle = gr; g.fillRect(x * 64 + 6, 16, 52, 42); g.fillStyle = ['#e63946', '#2a9d8f', '#f4a261', '#7c5cff'][x]; g.fillRect(x * 64 + 2, 4, 60, 10); } }, [2, 1]);
    const shopM = new THREE.MeshStandardMaterial({ map: shopTex, emissiveMap: shopTex, emissive: '#ffffff', emissiveIntensity: 0.9, roughness: 0.35, metalness: 0.2 });
    Object.values(groups).forEach((cl) => {
      const mk = (t) => { const c = t.clone(); c.repeat.set(cl.rx, cl.h / 12.8); c.needsUpdate = true; return c; };
      const side = new THREE.MeshStandardMaterial({ map: mk(fMap), roughnessMap: mk(fOrm), metalnessMap: mk(fOrm), roughness: 1, metalness: 1, emissiveMap: mk(fEm), emissive: '#ffb45a', emissiveIntensity: 1.4 });
      const roof = new THREE.MeshStandardMaterial({ color: '#bdb6c6', roughness: 0.95 });
      const geo = new THREE.BoxGeometry(1, cl.h, 1); geo.translate(0, cl.h / 2, 0);
      const im = new THREE.InstancedMesh(geo, [side, side, roof, roof, side, side], cl.list.length);
      cl.list.forEach((b, n) => { m4.compose(v3.set(b.x, 0.3, b.z), q.identity(), sc.set(b.w, 1, b.d)); im.setMatrixAt(n, m4); im.setColorAt(n, col.set(b.c)); });
      im.castShadow = im.receiveShadow = true; scene.add(im);
      // beiral no topo
      const cap = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.5, 1), roof, cl.list.length);
      cl.list.forEach((b, n) => { m4.compose(v3.set(b.x, 0.3 + cl.h + 0.25, b.z), q.identity(), sc.set(b.w + 0.6, 1, b.d + 0.6)); cap.setMatrixAt(n, m4); });
      cap.castShadow = true; scene.add(cap);
      // térreo com vitrine iluminada + caixas d'água no telhado
      const shop = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 3.4, 1), shopM, cl.list.length), tank = new THREE.InstancedMesh(new THREE.BoxGeometry(2.4, 1.8, 2.4), roof, cl.list.length);
      cl.list.forEach((b, n) => { m4.compose(v3.set(b.x, 0.3 + 1.7, b.z), q.identity(), sc.set(b.w + 0.25, 1, b.d + 0.25)); shop.setMatrixAt(n, m4); m4.makeTranslation(b.x + (hash(n, 3) - 0.5) * b.w * 0.5, 0.3 + cl.h + 1.4, b.z + (hash(n, 9) - 0.5) * b.d * 0.5); tank.setMatrixAt(n, m4); });
      tank.castShadow = true; scene.add(shop, tank);
    });
    const grassTex = canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#3f9a56'; g.fillRect(0, 0, w, h); for (let i = 0; i < 2500; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(20,90,40,.35)' : 'rgba(150,220,120,.25)'; g.fillRect(Math.random() * w, Math.random() * h, 1.5, 3); } }, [6, 6]);
    const parkM = new THREE.MeshStandardMaterial({ map: grassTex, roughness: 1 });
    parks.forEach(([x, z]) => { const p = new THREE.Mesh(new THREE.BoxGeometry(C - R - 2, 0.5, C - R - 2), parkM); p.position.set(x, 0.25, z); p.receiveShadow = true; scene.add(p); });
    // estacionamento
    const lotTex = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#55535f'; g.fillRect(0, 0, w, h); for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.06})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); } g.fillStyle = '#f5f5f5'; for (let k = 0; k <= 7; k++) { g.fillRect(16 + k * 32, 8, 3, 70); g.fillRect(16 + k * 32, h - 78, 3, 70); } g.fillRect(16, 8, 227, 3); g.fillRect(16, h - 11, 227, 3); g.font = '900 26px Inter, system-ui'; g.textAlign = 'center'; g.fillText('P', w / 2, h / 2 + 9); });
    const lot = new THREE.Mesh(new THREE.PlaneGeometry(C - R, C - R), new THREE.MeshStandardMaterial({ map: lotTex, roughness: 0.85 }));
    lot.rotation.x = -Math.PI / 2; lot.position.set(LOT[0] * C + C / 2, 0.03, LOT[1] * C + C / 2); lot.receiveShadow = true; scene.add(lot);
    // morros ao fundo
    const hillM = new THREE.MeshStandardMaterial({ color: '#5b4a78', roughness: 1, flatShading: true });
    for (let k = 0; k < 9; k++) { const r = rnd(90, 170), hm = new THREE.Mesh(new THREE.ConeGeometry(r, rnd(60, 130), 7), hillM); hm.position.set(-420 + k * 105 + rnd(-30, 30), 20, -330 - rnd(0, 120)); scene.add(hm); }

    // ---------- orla ----------
    const boardTex = canvasTex(256, 64, (g, w, h) => {
      g.fillStyle = '#f4efe4'; g.fillRect(0, 0, w, h); g.strokeStyle = '#2a2932'; g.lineWidth = 9;
      for (const off of [14, 44]) { g.beginPath(); for (let x = 0; x <= w; x += 4) { const y = off + Math.sin((x / w) * Math.PI * 4) * 9; x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
    }, [60, 1]);
    const board = new THREE.Mesh(new THREE.PlaneGeometry(16 * C, 7), new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.7 }));
    board.rotation.x = -Math.PI / 2; board.position.set(0, 0.04, SAND + 3.5); board.receiveShadow = true; scene.add(board);
    const sandTex = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#eccb96'; g.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(170,120,70,.2)' : 'rgba(255,250,235,.3)'; g.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5); } for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(150,105,60,.12)'; g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h, rnd(6, 16), rnd(3, 6), rnd(0, 3), 0, 7); g.fill(); } }, [60, 8]);
    const sand = new THREE.Mesh(new THREE.PlaneGeometry(16 * C, 80), new THREE.MeshStandardMaterial({ map: sandTex, roughness: 1 }));
    sand.rotation.x = -Math.PI / 2; sand.position.set(0, 0.03, SAND + 7 + 40); sand.receiveShadow = true; scene.add(sand);
    const wn = A.water; wn.wrapS = wn.wrapT = THREE.RepeatWrapping; wn.repeat.set(40, 40);
    const wn2 = wn.clone(); wn2.repeat.set(17, 17); wn2.needsUpdate = true;
    const seaM = new THREE.MeshStandardMaterial({ color: '#0f7d95', roughness: 0.06, metalness: 0.55, normalMap: wn, normalScale: new THREE.Vector2(0.55, 0.55), envMapIntensity: 1.6 });
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(2400, 1400), seaM); sea.rotation.x = -Math.PI / 2; sea.position.set(0, 0.22, SEA + 700); scene.add(sea);
    const shoreM = new THREE.MeshStandardMaterial({ color: '#38c8cf', roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.55, normalMap: wn2, envMapIntensity: 1.2 });
    const shore = new THREE.Mesh(new THREE.PlaneGeometry(16 * C + 400, 14), shoreM); shore.rotation.x = -Math.PI / 2; shore.position.set(0, 0.2, SEA - 2); scene.add(shore);
    const foamTex = canvasTex(256, 32, (g, w, h) => { g.clearRect(0, 0, w, h); for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(255,255,255,${rnd(0.3, 0.9)})`; g.beginPath(); g.ellipse(Math.random() * w, 16 + rnd(-8, 8), rnd(3, 12), rnd(1.5, 4), 0, 0, 7); g.fill(); } }, [40, 1]);
    const foam = new THREE.Mesh(new THREE.PlaneGeometry(16 * C + 400, 3), new THREE.MeshBasicMaterial({ map: foamTex, transparent: true, opacity: 0.8, depthWrite: false }));
    foam.rotation.x = -Math.PI / 2; foam.position.set(0, 0.26, SEA - 6); scene.add(foam);
    // guarda-sóis
    const umbC = ['#ff4f8b', '#22c3b5', '#ffc23a', '#8b7bff', '#ff7a45', '#ffffff'];
    const poleM = new THREE.MeshStandardMaterial({ color: '#f1f1f1', roughness: 0.4, metalness: 0.6 });
    for (let x = -300; x < 300; x += rnd(15, 28)) {
      const z = SAND + 12 + rnd(0, 13), g = new THREE.Group(), c1 = pick(umbC);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.6), poleM); pole.position.y = 1.3;
      const top = new THREE.Mesh(new THREE.ConeGeometry(1.8, 0.65, 12, 1, true), new THREE.MeshStandardMaterial({ color: c1, roughness: 0.8, side: THREE.DoubleSide })); top.position.y = 2.6; top.castShadow = true;
      const towel = new THREE.Mesh(new THREE.BoxGeometry(1, 0.04, 2), new THREE.MeshStandardMaterial({ color: pick(umbC), roughness: 1 })); towel.position.set(1.4, 0.05, 0.4); towel.receiveShadow = true;
      g.add(pole, top, towel); g.rotation.z = rnd(-0.08, 0.08); g.position.set(x, 0, z); scene.add(g);
    }
    // palmeiras (folhas curvas, instanciadas)
    for (let x = -300; x < 300; x += 12) palms.push([x + rnd(-1, 1), SAND + 8.5]);
    for (let x = -3 * C; x <= 4 * C; x += C) for (let j = -3; j <= 1; j++) palms.push([x + 7.5, j * C + 7.5]);
    const barkTex = canvasTex(32, 64, (g, w, h) => { g.fillStyle = '#8a5f3a'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 8) { g.fillStyle = 'rgba(50,30,15,.45)'; g.fillRect(0, y, w, 2); } }, [1, 6]);
    const trunkG = new THREE.CylinderGeometry(0.2, 0.36, 8, 8, 6); trunkG.translate(0, 4, 0);
    { const p = trunkG.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 8; p.setX(i, p.getX(i) + y * y * 0.9); } trunkG.computeVertexNormals(); }
    const trunk = new THREE.InstancedMesh(trunkG, new THREE.MeshStandardMaterial({ map: barkTex, roughness: 1 }), palms.length);
    const leafG = new THREE.PlaneGeometry(1.1, 4.2, 2, 6); leafG.rotateX(-Math.PI / 2); leafG.translate(0, 0, 2.1);
    { const p = leafG.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i) / 4.2, x = p.getX(i); p.setY(i, -z * z * 1.7 - Math.abs(x) * 0.35); p.setX(i, x * (1 - z * 0.85)); } leafG.computeVertexNormals(); }
    const leafTex = canvasTex(64, 128, (g, w, h) => { g.fillStyle = '#2c9a52'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 5) { g.strokeStyle = 'rgba(10,60,25,.5)'; g.beginPath(); g.moveTo(w / 2, y); g.lineTo(0, y + 10); g.moveTo(w / 2, y); g.lineTo(w, y + 10); g.stroke(); } g.fillStyle = '#d7e9a0'; g.fillRect(w / 2 - 1, 0, 2, h); });
    const LEAVES = 9, leaves = new THREE.InstancedMesh(leafG, new THREE.MeshStandardMaterial({ map: leafTex, roughness: 0.75, side: THREE.DoubleSide }), palms.length * LEAVES);
    palms.forEach(([x, z], n) => {
      const hgt = rnd(0.85, 1.2), rot = rnd(0, 7);
      m4.compose(v3.set(x, 0, z), q.setFromEuler(e.set(0, rot, 0)), sc.set(1, hgt, 1)); trunk.setMatrixAt(n, m4);
      const top = new THREE.Vector3(0.9, 8 * hgt, 0).applyEuler(e).add(new THREE.Vector3(x, 0, z));
      for (let k = 0; k < LEAVES; k++) {
        m4.compose(top, q.setFromEuler(e.set(rnd(-0.25, 0.35), k * (Math.PI * 2 / LEAVES) + rnd(-0.2, 0.2), 0, 'YXZ')), sc.set(1, 1, rnd(0.8, 1.15)));
        leaves.setMatrixAt(n * LEAVES + k, m4); leaves.setColorAt(n * LEAVES + k, col.setHSL(0.36 + rnd(-0.03, 0.03), 0.6, rnd(0.42, 0.6)));
      }
      e.set(0, 0, 0, 'XYZ');
    });
    trunk.castShadow = leaves.castShadow = true; scene.add(trunk, leaves);
    // postes de luz na avenida da praia
    const lampXs = []; for (let x = -3 * C + 10; x < 4 * C; x += 20) lampXs.push(x);
    const lampP = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.09, 0.13, 6.5, 8).translate(0, 3.25, 0), new THREE.MeshStandardMaterial({ color: '#3a3d48', roughness: 0.4, metalness: 0.8 }), lampXs.length);
    const lampB = new THREE.InstancedMesh(new THREE.SphereGeometry(0.32, 12, 8), new THREE.MeshStandardMaterial({ color: '#fff3d0', emissive: '#ffd9a0', emissiveIntensity: 6 }), lampXs.length);
    lampXs.forEach((x, n) => { m4.makeTranslation(x, 0, SAND + 0.6); lampP.setMatrixAt(n, m4); m4.makeTranslation(x, 6.7, SAND + 0.6); lampB.setMatrixAt(n, m4); });
    lampP.castShadow = true; scene.add(lampP, lampB);

    // poças de luz dos postes, nuvens, areia molhada
    const glowTex = canvasTex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,215,150,.85)'); r.addColorStop(0.4, 'rgba(255,190,110,.3)'); r.addColorStop(1, 'rgba(255,180,100,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
    const pool = new THREE.InstancedMesh(new THREE.PlaneGeometry(13, 13).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.55 }), lampXs.length);
    lampXs.forEach((x, n) => { m4.makeTranslation(x, 0.07, SAND + 0.6); pool.setMatrixAt(n, m4); }); scene.add(pool);
    const cloudTex = canvasTex(256, 128, (g) => { for (let i = 0; i < 26; i++) { const x = rnd(40, 216), y = rnd(50, 90), r = rnd(18, 40), gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); } });
    for (let k = 0; k < 14; k++) { const a = rnd(0, Math.PI * 2), d = rnd(500, 800), sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex, color: pick(['#ffb59a', '#ff9db0', '#ffd0a8', '#e6a0c8']), transparent: true, opacity: rnd(0.5, 0.9), fog: false, depthWrite: false })); sp.scale.set(rnd(260, 460), rnd(70, 130), 1); sp.position.set(Math.sin(a) * d, rnd(90, 230), Math.cos(a) * d); scene.add(sp); }
    const wet = new THREE.Mesh(new THREE.PlaneGeometry(16 * C + 400, 9), new THREE.MeshStandardMaterial({ color: '#b08e62', roughness: 0.12, metalness: 0.3, envMapIntensity: 1.4 })); wet.rotation.x = -Math.PI / 2; wet.position.set(0, 0.05, SEA - 6.5); wet.receiveShadow = true; scene.add(wet);

    // ---------- carros (perfil extrudado, pintura brilhante) ----------
    const profile = (pts) => { const sh = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? sh.lineTo(x, y) : sh.moveTo(x, y))); return sh; };
    const carGeo = (pts, width, bevel) => { const g = new THREE.ExtrudeGeometry(profile(pts), { depth: width - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3 }); g.translate(0, 0, -(width - bevel * 2) / 2); g.rotateY(-Math.PI / 2); return g; };
    const bodyG = carGeo([[-2.15, 0.42], [-2.2, 0.82], [-1.95, 0.98], [-1.25, 1.02], [1.15, 1.02], [1.95, 0.9], [2.2, 0.72], [2.18, 0.42]], 1.95, 0.08);
    const cabG = carGeo([[-1.22, 1.0], [-0.78, 1.5], [0.42, 1.5], [1.08, 1.0]], 1.72, 0.06);
    const roofG = carGeo([[-0.8, 1.49], [-0.74, 1.56], [0.4, 1.56], [0.46, 1.49]], 1.6, 0.05);
    const tireG = new THREE.CylinderGeometry(0.4, 0.4, 0.3, 18).rotateZ(Math.PI / 2), rimG = new THREE.CylinderGeometry(0.24, 0.24, 0.32, 12).rotateZ(Math.PI / 2);
    const tireM = new THREE.MeshStandardMaterial({ color: '#15151a', roughness: 0.9 }), rimM = new THREE.MeshStandardMaterial({ color: '#d5d8de', roughness: 0.25, metalness: 1 });
    const glassM = new THREE.MeshPhysicalMaterial({ color: '#0d141f', roughness: 0.05, metalness: 0.9, envMapIntensity: 2 });
    const lightM = new THREE.MeshStandardMaterial({ color: '#fff7d0', emissive: '#fff0c0', emissiveIntensity: 5 });
    const tailM = new THREE.MeshStandardMaterial({ color: '#ff2030', emissive: '#ff1020', emissiveIntensity: 3.5 });
    const darkM = new THREE.MeshStandardMaterial({ color: '#17181d', roughness: 0.7 });
    // carro realista (modelo "Car Concept", CC-BY 4.0, Eric Chadwick / Darmstadt Graphics Group; logos removidos): só no modo Alto, nos carros perto do começo
    let carTpl = null, premium = 0;
    if (A.car) {
      try {
        const src = A.car.scene; src.updateMatrixWorld(true); const by = new Map();
        src.traverse((o) => {
          if (!o.isMesh || /^Interior(Pedal|Floormat|Cage|RearHatch|Steering(Emblem|Handle))|^Engine|WipersBase|BrakePad/.test(o.name || '')) return;
          const m = [].concat(o.material)[0], g0 = o.geometry.clone().applyMatrix4(o.matrixWorld), g2 = new THREE.BufferGeometry();
          if (!g0.attributes.normal) g0.computeVertexNormals();
          g2.setAttribute('position', g0.attributes.position); g2.setAttribute('normal', g0.attributes.normal); g2.setAttribute('uv', g0.attributes.uv || new THREE.BufferAttribute(new Float32Array(g0.attributes.position.count * 2), 2)); g2.setIndex(g0.index);
          if (!by.has(m)) by.set(m, []); by.get(m).push(g2);
        });
        carTpl = [...by].map(([m, gs]) => ({ m, g: mergeGeometries(gs) })).filter((p) => p.g);
      } catch (er) { console.warn('carro tpl', er); carTpl = null; }
    }
    const glassT = new THREE.MeshPhysicalMaterial({ color: '#1a2633', roughness: 0.04, metalness: 0.85, transparent: true, opacity: 0.42, envMapIntensity: 2.2 });
    const plateM = new THREE.MeshStandardMaterial({ color: '#e9e9e9', roughness: 0.6 });
    function makeCar(color, cop) {
      const g = new THREE.Group();
      if (carTpl && !cop && premium < 5) {
        premium++;
        const p1 = new THREE.MeshPhysicalMaterial({ color, roughness: 0.3, metalness: 0.6, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.6 }), p2 = new THREE.MeshPhysicalMaterial({ color: '#15171c', roughness: 0.35, metalness: 0.5, clearcoat: 0.6, envMapIntensity: 1.3 });
        for (const { m, g: geo } of carTpl) {
          const n = m.name || '', mat = n.startsWith('Paint 1') ? p1 : n.startsWith('Paint 2') ? p2 : n === 'Glass' ? glassT : n === 'License' ? plateM : m;
          const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = /^Paint|^Tire|^Mechanical|^Panel/.test(n); mesh.receiveShadow = n.startsWith('Paint'); if (mat === glassT) mesh.renderOrder = 2; g.add(mesh);
        }
        scene.add(g); return g;
      }
      const paint = new THREE.MeshPhysicalMaterial({ color, roughness: 0.32, metalness: 0.55, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.5 });
      g.add(new THREE.Mesh(bodyG, paint), new THREE.Mesh(cabG, glassM), new THREE.Mesh(roofG, paint));
      const under = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.2, 4.2), darkM); under.position.y = 0.38; g.add(under);
      for (const [x, z] of [[-0.9, 1.38], [0.9, 1.38], [-0.9, -1.38], [0.9, -1.38]]) { const w = new THREE.Mesh(tireG, tireM), r = new THREE.Mesh(rimG, rimM); w.position.set(x, 0.4, z); r.position.set(x, 0.4, z); g.add(w, r); }
      for (const x of [-0.68, 0.68]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.08), lightM); l.position.set(x, 0.8, 2.2); const t = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 0.08), tailM); t.position.set(x, 0.86, -2.2); g.add(l, t); }
      if (cop) {
        const red = new THREE.MeshStandardMaterial({ color: '#ff2a3a', emissive: '#ff2a3a', emissiveIntensity: 6 }), blue = new THREE.MeshStandardMaterial({ color: '#2a6bff', emissive: '#2a6bff', emissiveIntensity: 6 });
        const a = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.16, 0.3), red), b = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.16, 0.3), blue);
        a.position.set(-0.3, 1.66, -0.15); b.position.set(0.3, 1.66, -0.15); g.add(a, b); g.userData.siren = [red, blue];
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.22, 2.3), new THREE.MeshStandardMaterial({ color: '#f5f5f5', roughness: 0.4 })); stripe.position.set(0, 0.74, -0.1); g.add(stripe);
      }
      g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      scene.add(g); return g;
    }

    // ---------- pessoas ----------
    // "veste" o manequim pintando os vértices pela posição no corpo: tênis, bermuda, camiseta, pele e cabelo
    const regionCache = new Map();
    const regions = (geo) => {
      if (regionCache.has(geo)) return regionCache.get(geo);
      const p = geo.attributes.position, r = new Uint8Array(p.count);
      for (let i = 0; i < p.count; i++) { const x = Math.abs(p.getX(i)), y = p.getY(i), z = p.getZ(i); r[i] = y < 0.1 ? 1 : y < 0.52 ? 0 : y < 1.0 ? 2 : (y < 1.5 && x < 0.34) ? 3 : (y > 1.71 || (y > 1.6 && z < -0.02)) ? 4 : 0; }
      regionCache.set(geo, r); return r;
    };
    function dress(mesh, pal) { // pal: [pele, tênis, bermuda, camiseta, cabelo]
      const src = mesh.geometry, r = regions(src), g = new THREE.BufferGeometry();
      for (const k in src.attributes) g.setAttribute(k, src.attributes[k]);
      g.index = src.index; g.boundingSphere = src.boundingSphere; g.boundingBox = src.boundingBox;
      const cols = new Float32Array(r.length * 3), pc = pal.map((c) => new THREE.Color(c));
      for (let i = 0; i < r.length; i++) { const c = pc[r[i]]; cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b; }
      g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      mesh.geometry = g; mesh.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0 });
    }
    const people = [];
    const LIMBS = [['RightArm', 'RightForeArm', [-0.8, 0.55, 0.3]], ['RightForeArm', 'RightHand', [-0.45, 0.9, 0.2]], ['LeftArm', 'LeftForeArm', [0.85, 0.5, -0.1]], ['LeftForeArm', 'LeftHand', [0.6, 0.75, 0.35]], ['RightUpLeg', 'RightLeg', [-0.3, -1, 0.4]], ['RightLeg', 'RightFoot', [-0.2, -0.75, -0.55]], ['LeftUpLeg', 'LeftLeg', [0.35, -1, -0.05]], ['LeftLeg', 'LeftFoot', [0.2, -1, 0.3]]];
    const tmpQ3 = new THREE.Quaternion(), vL = new THREE.Vector3();
    function makePerson(kind, pal) {
      const src = kind === 'fiscal' ? A.fiscal : A.homem;
      const model = SkeletonUtils.clone(src.scene), root = new THREE.Group(), tilt = new THREE.Group();
      if (kind === 'fiscal') model.rotation.y = Math.PI;
      model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; if (kind !== 'fiscal') dress(o, pal); } });
      tilt.add(model); root.add(tilt); scene.add(root);
      const mixer = new THREE.AnimationMixer(model), acts = {};
      for (const clip of src.animations) { const n = clip.name.toLowerCase(); if (['idle', 'walk', 'run', 'agree', 'headshake'].includes(n)) { acts[n] = mixer.clipAction(clip); acts[n].play(); acts[n].setEffectiveWeight(n === 'idle' ? 1 : 0); } }
      const p = {
        kind, root, tilt, model, mixer, acts, cur: 'idle', fall: 0, fallMax: 1, x: 0, z: 0,
        set(name) { if (name === p.cur || !acts[name]) return; acts[name].reset().setEffectiveWeight(1).play(); acts[name].crossFadeFrom(acts[p.cur], 0.22, true); p.cur = name; },
        // queda "física": leva um empurrão pra trás, quica no chão, braços e pernas soltos, depois levanta
        knock(t, fx = s.x, fz = s.z, force = 5.5) { p.fall = t; p.fallMax = t; const a = Math.atan2(p.x - fx, p.z - fz); p.kvx = Math.sin(a) * force; p.kvz = Math.cos(a) * force; p.roll = rnd(-0.55, 0.55); p.flip = Math.random() < 0.5 ? 1 : -1; p.root.rotation.y = a + Math.PI; p.set('idle'); },
        tick(dt, near) {
          if (p.fall > 0) {
            p.fall -= dt; const el = p.fallMax - p.fall;
            if (Math.abs(p.kvx) + Math.abs(p.kvz) > 0.05) { slide(p, p.kvx * dt, p.kvz * dt, 0.4); const f = Math.pow(0.03, dt); p.kvx *= f; p.kvz *= f; }
            const x = el / 0.55, dn = x < 0.7 ? (x / 0.7) ** 2 : x < 1 ? 1 - 0.13 * Math.sin((x - 0.7) / 0.3 * Math.PI) : 1, u = Math.min(1, p.fall / 0.8), up = u * u * (3 - 2 * u), k = Math.min(dn, up);
            tilt.rotation.x = -Math.PI / 2 * k; tilt.rotation.z = p.roll * k; tilt.position.y = 0.14 * k + (x < 1 ? Math.sin(Math.PI * x) * 0.35 : 0);
            mixer.update(dt * 0.4);
            if (!p.limbs) p.limbs = LIMBS.map(([b, c, d]) => [model.getObjectByName('mixamorig' + b), model.getObjectByName('mixamorig' + c), d]).filter((l) => l[0] && l[1]);
            const w = Math.min(1, el / 0.22) * Math.min(1, p.fall / 0.7);
            if (w > 0.01) { root.updateMatrixWorld(true); model.getWorldQuaternion(tmpQ3); for (const [b, c, d] of p.limbs) { vL.set(d[0] * p.flip, d[1], d[2]).normalize().applyQuaternion(tmpQ3); aim(b, c, vL, w); } }
            if (p.fall <= 0) { tilt.rotation.x = tilt.rotation.z = 0; tilt.position.y = 0; }
            return;
          }
          if (near) mixer.update(dt);
        },
        remove() { scene.remove(root); mixer.stopAllAction(); const i = people.indexOf(p); if (i >= 0) people.splice(i, 1); },
      };
      people.push(p); return p;
    }
    const PELES = ['#5a3825', '#7d4f33', '#b07a52', '#e9bd97', '#3d2518', '#9a6845'];
    const ROUPAS = ['#ff4f8b', '#ffd23f', '#22c3b5', '#ffffff', '#7c5cff', '#ff7a45', '#1f2937', '#e63946', '#2a9d8f'];
    const civil = () => makePerson('civil', [pick(PELES), pick(['#ffffff', '#111827', '#e63946']), pick(['#1f2937', '#284b8f', '#c2b280', '#111827', '#2a9d8f']), pick(ROUPAS), pick(['#111111', '#2b1a0e', '#111111', '#5a3a1a'])]);
    const hero = makePerson('hero', [api.pele || '#5a3825', '#ffffff', '#1f2937', api.skin || '#2563eb', '#0d0d0d']);
    const bone = (n) => hero.model.getObjectByName(n);
    const armB = bone('mixamorigRightArm'), foreB = bone('mixamorigRightForeArm'), handB = bone('mixamorigRightHand');
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.42, 0.45), new THREE.MeshStandardMaterial({ color: '#c58b4c', roughness: 0.9 })); box.position.set(0, 1.12, 0.42); box.visible = false; box.castShadow = true; hero.tilt.add(box);

    // civis: passeando, correndo, conversando em roda, jogando bola
    const npcs = [];
    const addNpc = (mode, x, z, extra = {}) => { const p = civil(); p.x = x; p.z = z; p.mode = mode; p.dir = Math.random() < 0.5 ? 1 : -1; p.speed = rnd(1.2, 1.8); p.pause = 0; p.flee = 0; p.t = rnd(0, 5); Object.assign(p, extra); p.root.position.set(x, 0, z); p.mixer.update(rnd(0, 3)); npcs.push(p); return p; };
    const NW = mobile ? 4 : 7;
    for (let k = 0; k < NW; k++) addNpc('walk', rnd(-150, 180), k % 3 === 0 ? SAND + rnd(12, 24) : SAND + rnd(1.5, 5.5)).set('walk');
    for (let k = 0; k < (mobile ? 2 : 3); k++) addNpc('jog', rnd(-150, 180), SAND + rnd(2, 5), { speed: rnd(4.6, 5.6) }).set('run');
    const chatSpots = [[18, SAND + 3.5, 3], [-22, SAND + 15, 2], [56, SAND + 4, 2], [LOT[0] * C + 12, LOT[1] * C + 20, 2]].slice(0, mobile ? 3 : 4);
    chatSpots.forEach(([cx, cz, n]) => { for (let k = 0; k < n; k++) { const a = k * (Math.PI * 2 / n) + rnd(-0.2, 0.2); const p = addNpc('chat', cx + Math.sin(a) * 0.95, cz + Math.cos(a) * 0.95, { cx, cz }); p.root.rotation.y = a + Math.PI; } });
    const ballM = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5 });
    const games = [[34, SAND + 20], [-46, SAND + 22]].slice(0, mobile ? 1 : 2).map(([cx, cz]) => {
      const a = addNpc('ball', cx - 3.5, cz), b = addNpc('ball', cx + 3.5, cz); a.root.rotation.y = Math.PI / 2; b.root.rotation.y = -Math.PI / 2;
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 10), ballM); ball.castShadow = true; scene.add(ball);
      return { a, b, ball, t: rnd(0, 1), dirAB: true };
    });

    // ---------- estado ----------
    const s = { x: 6, z: 2 * C + 2, a: Math.PI / 2, face: Math.PI / 2, v: 0, car: null, cars: [], coins: [], cops: [], officers: [], traffic: [], time: 75, dels: 0, has: false, tgt: null, joy: null, inv: 0, t: 0, lv: 3, camMode: 0, camYaw: Math.PI / 2, btns: [], punch: 0, punchCd: 0, punched: false, kos: 0, shots: [], shootCd: 0, aimT: 0, y: 0, vy: 0, chatT: 3, heat: 0, heatCd: 0 };
    hero.x = s.x; hero.z = s.z;
    const CAR_COLS = ['#d7263d', '#1b6fd1', '#f2a900', '#18a76a', '#f2f2f2', '#ff5c9a', '#15181f', '#7b4bd8'];
    const parkAt = (x, z, ry) => { const m = makeCar(pick(CAR_COLS)); m.position.set(x, 0, z); m.rotation.y = ry; s.cars.push(m); };
    for (let k = 0; k < 6; k++) if (k !== 2) parkAt(LOT[0] * C + HB + 4.2 + k * 3.95, LOT[1] * C + (k % 2 ? HB + 4 : C - HB - 4), k % 2 ? 0 : Math.PI);
    parkAt(16, 2 * C + 4, Math.PI / 2); parkAt(-18, 2 * C - 4, -Math.PI / 2);
    for (let k = 0; k < 5; k++) { const p = roadPt(0, 0, 30, 170), onV = Math.abs(md(p.x + HB) - HB) < 3.5; parkAt(onV ? Math.round(p.x / C) * C + 4 : p.x, onV ? p.z : Math.round(p.z / C) * C + 4, onV ? 0 : Math.PI / 2); }
    // trânsito
    for (let k = 0; k < (mobile ? 3 : 5); k++) { const gx = Math.round(rnd(-3, 4)) * C, gz = Math.round(rnd(-3, 2)) * C; const m = makeCar(pick(CAR_COLS)); s.traffic.push({ m, x: gx, z: gz, dx: 1, dz: 0, tx: gx, tz: gz, sp: rnd(9, 13) }); }
    // moedas
    const coinG = new THREE.CylinderGeometry(0.55, 0.55, 0.12, 24); coinG.rotateX(Math.PI / 2);
    const coinM = new THREE.MeshStandardMaterial({ color: '#ffcf3a', metalness: 1, roughness: 0.22, emissive: '#b37700', emissiveIntensity: 0.9, envMapIntensity: 2 });
    // alvo
    const beamM = new THREE.MeshBasicMaterial({ color: '#ffd84d', transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 70, 28, 1, true), beamM); beam.position.y = 35; scene.add(beam);
    const ringM = new THREE.MeshBasicMaterial({ color: '#ffd84d', transparent: true, opacity: 0.85, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.1, 2.6, 36), ringM); ring.rotation.x = -Math.PI / 2; scene.add(ring);
    const iconTex = (em) => canvasTex(128, 128, (g) => { g.font = '96px system-ui, Apple Color Emoji, Segoe UI Emoji'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(em, 64, 72); });
    const icons = { box: iconTex('📦'), home: iconTex('🏠') };
    const icon = new THREE.Sprite(new THREE.SpriteMaterial({ map: icons.box, depthTest: false, fog: false })); icon.scale.set(3.5, 3.5, 1); scene.add(icon);
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.8, 3).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffd84d', fog: false, transparent: true, opacity: 0.85, depthWrite: false })); arrow.scale.y = 0.06; scene.add(arrow);
    const newTarget = () => { s.tgt = roadPt(s.x, s.z, 70, 150); beam.position.x = ring.position.x = icon.position.x = s.tgt.x; beam.position.z = ring.position.z = icon.position.z = s.tgt.z; ring.position.y = 0.4; };
    newTarget();
    applyQ();

    // ---------- som: vozes em português (fala do navegador) + efeitos sintetizados ----------
    const soundOn = !['off', '0'].includes(localStorage.getItem('grana.sound'));
    let ac = null, sirenG = null, sirenO = null, seaG = null, lastSay = 0;
    const FALAS = {
      fiscalChase: ['Parado aí!', 'Volta aqui!', 'Pega ele!', 'Fiscalização! Parado!', 'Não corre não!'],
      fiscalFine: ['Tá multado!', 'Toma a multa!', 'Peguei você!'],
      fiscalHit: ['Ai!', 'Aaai, minhas costas!', 'Ui!', 'Reforço! Reforço!'],
      civHit: ['Ai! Tá maluco?', 'Socorro!', 'Ei! Que isso?', 'Aaai!'],
      civScare: ['Cuidado!', 'Corre!', 'Sai da frente!', 'Olha o carro!', 'Socorro!'],
      chat: ['E aí, beleza?', 'Que sol, hein?', 'Bora pro mar!', 'Tá caro tudo, né?', 'Hoje eu não gasto nada!', 'Viu o jogo ontem?', 'Passa a bola!', 'Olha a água de coco!', 'Kkkk, mentira!'],
      deliver: ['Entregue!', 'Mais uma!', 'Valeu, chefe!'],
    };
    let vz = null; const pickVoice = () => { try { const v = speechSynthesis.getVoices(); vz = v.find((x) => /pt[-_]BR/i.test(x.lang)) || v.find((x) => /^pt/i.test(x.lang)) || null; } catch {} };
    if (soundOn && 'speechSynthesis' in window) { pickVoice(); try { speechSynthesis.addEventListener('voiceschanged', pickVoice); } catch {} }
    const voice = (kind, p) => {
      if (!soundOn) return;
      const urgent = kind !== 'chat', now = performance.now();
      if (kind === 'civHit' || kind === 'fiscalHit' || kind === 'civScare') fx.yell(kind === 'fiscalHit' ? 150 : pick([190, 230, 270]));
      if (!('speechSynthesis' in window) || now - lastSay < (urgent ? 1100 : 5000)) return;
      try {
        if (speechSynthesis.speaking) { if (!urgent) return; speechSynthesis.cancel(); }
        const u = new SpeechSynthesisUtterance(pick(FALAS[kind])); u.lang = 'pt-BR'; if (vz) u.voice = vz;
        u.pitch = kind.startsWith('fiscal') ? 0.6 : p ? 0.8 + ((p.x * 7 + 3) % 10) / 10 * 0.9 : 1; u.rate = urgent ? 1.25 : 1.05; u.volume = kind === 'chat' ? 0.55 : 1;
        speechSynthesis.speak(u); lastSay = now;
      } catch {}
    };
    const noiseBuf = () => { const b = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; };
    const fx = {
      init() {
        if (!soundOn || ac) return;
        try {
          ac = new (window.AudioContext || window.webkitAudioContext)(); fx.nb = noiseBuf();
          const n = ac.createBufferSource(); n.buffer = fx.nb; n.loop = true; const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520; seaG = ac.createGain(); seaG.gain.value = 0; n.connect(lp).connect(seaG).connect(ac.destination); n.start();
          sirenO = ac.createOscillator(); sirenO.type = 'square'; const sf = ac.createBiquadFilter(); sf.type = 'lowpass'; sf.frequency.value = 1400; sirenG = ac.createGain(); sirenG.gain.value = 0; sirenO.connect(sf).connect(sirenG).connect(ac.destination); sirenO.start();
        } catch { ac = null; }
      },
      thud() { if (!ac) return; const t = ac.currentTime, n = ac.createBufferSource(); n.buffer = fx.nb; const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380; const g = ac.createGain(); g.gain.setValueAtTime(0.9, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.16); n.connect(lp).connect(g).connect(ac.destination); n.start(t); n.stop(t + 0.18); const o = ac.createOscillator(), g2 = ac.createGain(); o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.15); g2.gain.setValueAtTime(0.7, t); g2.gain.exponentialRampToValueAtTime(0.001, t + 0.18); o.connect(g2).connect(ac.destination); o.start(t); o.stop(t + 0.2); },
      pew() { if (!ac) return; const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(700, t); o.frequency.exponentialRampToValueAtTime(1900, t + 0.07); g.gain.setValueAtTime(0.22, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.14); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + 0.15); },
      yell(base) { if (!ac) return; const t = ac.currentTime, bp = ac.createBiquadFilter(), g = ac.createGain(); bp.type = 'bandpass'; bp.frequency.value = 1050; bp.Q.value = 1.6; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.2, t + 0.04); g.gain.exponentialRampToValueAtTime(0.001, t + 0.42); bp.connect(g).connect(ac.destination); for (const dt of [0, 7]) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.detune.value = dt; o.frequency.setValueAtTime(base * 1.5, t); o.frequency.linearRampToValueAtTime(base * 1.9, t + 0.08); o.frequency.exponentialRampToValueAtTime(base * 0.9, t + 0.4); o.connect(bp); o.start(t); o.stop(t + 0.45); } },
      jump() { if (!ac) return; const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(260, t); o.frequency.exponentialRampToValueAtTime(520, t + 0.12); g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.16); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + 0.17); },
      ambient(copDist, seaDist, t) { if (!ac) return; const now = ac.currentTime; seaG.gain.setTargetAtTime(clamp(1 - seaDist / 70, 0, 1) * (0.05 + 0.04 * Math.sin(t * 0.9)), now, 0.2); sirenG.gain.setTargetAtTime(clamp(1 - copDist / 75, 0, 1) * 0.035, now, 0.15); sirenO.frequency.setTargetAtTime(Math.sin(t * 5.5) > 0 ? 880 : 660, now, 0.04); },
      stop() { try { if ('speechSynthesis' in window) speechSynthesis.cancel(); if (ac) ac.close(); } catch {} ac = null; },
    };
    fx.init();
    const lose = (txt = '-5s') => { if (s.inv > 0) return; s.inv = 2; api.lives(--s.lv); api.shake(); api.sfx('hit'); s.time = Math.max(0, s.time - 5); api.floatBig(txt, '#ef4444'); if (s.lv <= 0) api.die(api.W / 2, api.H / 2); };
    const toggleCar = () => {
      if (s.car) {
        s.cars.push(s.car); s.car = null; s.v = 0;
        const side = [[Math.cos(s.a) * 2.4, -Math.sin(s.a) * 2.4], [-Math.cos(s.a) * 2.4, Math.sin(s.a) * 2.4], [0, 0]].find(([dx, dz]) => !hitAt(s.x + dx, s.z + dz, 0.5));
        s.x += side[0]; s.z += side[1]; s.face = s.a; api.sfx('tap'); return;
      }
      const c = s.cars.find((c) => Math.hypot(c.position.x - s.x, c.position.z - s.z) < 4.5); if (!c) return;
      s.cars = s.cars.filter((k) => k !== c); s.car = c; s.x = c.position.x; s.z = c.position.z; s.a = c.rotation.y; s.camYaw = s.a; api.sfx('chest'); api.floatBig('PARTIU! 🚗', '#7dd3fc');
    };
    const CAMS = ['Atrás', 'Aberta', 'De cima', 'Cinema'];
    const nextCam = () => { s.camMode = (s.camMode + 1) % CAMS.length; api.floatBig('🎥 ' + CAMS[s.camMode], '#fff'); api.sfx('tap'); };
    const nextQ = () => { Q = (Q + 1) % 3; localStorage.setItem('grana.g3.q', Q); applyQ(); api.floatBig('✨ Gráfico ' + QN[Q], '#fff'); };
    const doPunch = () => { if (s.car || s.punchCd > 0) return; s.punch = 0.36; s.punchCd = 0.42; s.punched = false; api.sfx('tap'); };
    const alertCops = (txt) => { if (s.heatCd > 0) return; s.heat = 35; s.heatCd = 6; api.floatBig(txt, '#ff6b6b'); voice('fiscalChase'); };
    const doJump = () => { if (s.car || s.y > 0.01) return; s.vy = 7.6; s.y = 0.02; fx.jump(); };
    const doShoot = () => { // lançador de moedas: mira sozinho no fiscal mais perto que estiver na frente
      if (s.car || s.shootCd > 0) return;
      let dir = s.face, best = 0.6;
      for (const o of s.officers) { if (o.fall > 0) continue; const dx = o.x - s.x, dz = o.z - s.z, d = Math.hypot(dx, dz), a = Math.atan2(dx, dz), df = Math.abs(angDiff(a, s.face)); if (d < 45 && df < best && los(s.x, s.z, o.x, o.z)) { best = df; dir = a; } }
      s.face = s.a = dir; s.shootCd = 0.32; s.aimT = 0.3;
      const m = new THREE.Mesh(coinG, coinM); m.scale.setScalar(0.5); m.position.set(s.x + Math.sin(dir) * 0.9, 1.35, s.z + Math.cos(dir) * 0.9); scene.add(m);
      s.shots.push({ m, x: m.position.x, z: m.position.z, dx: Math.sin(dir), dz: Math.cos(dir), life: 1.1 }); fx.pew();
    };
    const inBtn = (x, y) => s.btns.find((b) => x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h);
    const spawnOfficer = (cop) => {
      const o = makePerson('fiscal'); const sx = cop.x + Math.cos(cop.a) * 1.8, sz = cop.z - Math.sin(cop.a) * 1.8, bad = hitAt(sx, sz, 0.5);
      o.x = bad ? cop.x : sx; o.z = bad ? cop.z : sz; o.cop = cop; o.cd = 0.6; o.stuck = 0; o.jump = 0.45; cop.officer = o; s.officers.push(o); o.set('run');
      api.floatBig('🚨 FISCAL NA COLA!', '#ff6b6b'); api.sfx('hit'); voice('fiscalChase');
    };

    const camPos = new THREE.Vector3(s.x - 6, 3, s.z), look = new THREE.Vector3(), tmpQ = new THREE.Quaternion(), tmpQ2 = new THREE.Quaternion(), va = new THREE.Vector3(), vb = new THREE.Vector3(), vd = new THREE.Vector3(), want = new THREE.Vector3();
    const aim = (b, child, dir, w) => { // aponta o osso para uma direção no mundo (soco)
      b.getWorldPosition(va); child.getWorldPosition(vb); vb.sub(va).normalize();
      tmpQ.setFromUnitVectors(vb, dir); tmpQ2.identity().slerp(tmpQ, w);
      b.getWorldQuaternion(tmpQ); tmpQ2.multiply(tmpQ); b.parent.getWorldQuaternion(tmpQ).invert(); b.quaternion.copy(tmpQ.multiply(tmpQ2)); b.updateMatrixWorld(true);
    };
    let lastW = 0, lastH = 0, lastT = 0;
    const K = (...c) => c.some((k) => api.keys[k]);

    return {
      destroy() { fx.stop(); envRT.dispose(); pmrem.dispose(); if (composer) composer.dispose(); renderer.dispose(); renderer.forceContextLoss(); gl.remove(); },
      pointer(x, y, down) {
        if (!down) { s.joy = null; s.btnHold = false; return; }
        if (!s.joy && !s.btnHold) { const b = inBtn(x, y); if (b) { s.btnHold = true; b.fn(); return; } s.joy = { ox: x, oy: y, x, y }; return; }
        if (s.joy) { s.joy.x = x; s.joy.y = y; }
      },
      key(k) { const l = k.toLowerCase(); if (l === 'e') toggleCar(); else if (l === 'c') nextCam(); else if (l === 'q') nextQ(); else if (k === ' ') doJump(); else if (l === 'f') doPunch(); else if (l === 'g' || l === 't') doShoot(); },
      update(dt) {
        s.t += dt; s.time -= dt; s.inv = Math.max(0, s.inv - dt); s.punchCd = Math.max(0, s.punchCd - dt); s.shootCd = Math.max(0, s.shootCd - dt); s.aimT = Math.max(0, s.aimT - dt); s.heat = Math.max(0, s.heat - dt); s.heatCd = Math.max(0, s.heatCd - dt);
        if (s.time <= 0) { s.time = 0; return api.die(api.W / 2, api.H / 2); }
        // entrada: teclado (pelo código da tecla, não trava com Shift) ou dedo
        let ix = (K('ArrowRight', 'KeyD') ? 1 : 0) - (K('ArrowLeft', 'KeyA') ? 1 : 0), iy = (K('ArrowUp', 'KeyW') ? 1 : 0) - (K('ArrowDown', 'KeyS') ? 1 : 0), im = ix || iy ? 1 : 0, sprint = K('ShiftLeft', 'ShiftRight', 'KeyR');
        if (ix && iy) { ix *= 0.707; iy *= 0.707; }
        if (s.joy) { const dx = s.joy.x - s.joy.ox, dy = s.joy.y - s.joy.oy, m = Math.hypot(dx, dy); if (m > 8) { im = Math.min(1, m / 62); ix = dx / m * im; iy = -dy / m * im; sprint = sprint || m > 105; } }
        if (s.car) {
          const max = 31 + Math.min(9, s.dels);
          if (iy > 0.1) s.v = Math.min(max * Math.max(0.55, iy), s.v + 17 * dt); else if (iy < -0.1) s.v = Math.max(-10, s.v - 26 * dt); else s.v *= Math.pow(0.45, dt);
          s.a -= ix * 2.3 * dt * clamp(s.v / 11, -1, 1);
          const o = { x: s.x, z: s.z };
          if (slide(o, Math.sin(s.a) * s.v * dt, Math.cos(s.a) * s.v * dt, 1.7)) { if (Math.abs(s.v) > 14) { api.shake(); api.sfx('hit'); } s.v *= 0.35; }
          s.x = o.x; s.z = o.z;
          // batida em outro carro: empurra, faz barulho e chama os fiscais (de viatura e a pé)
          for (const m of [...s.cars, ...s.traffic.map((c) => c.m)]) {
            const dx = m.position.x - s.x, dz = m.position.z - s.z, d = Math.hypot(dx, dz);
            if (d < 3 && d > 0.01) { const push = (3 - d); s.x -= dx / d * push; s.z -= dz / d * push; if (Math.abs(s.v) > 6) { api.shake(); fx.thud(); api.sfx('hit'); if (s.cars.includes(m) && !hitAt(m.position.x + dx / d * 0.8, m.position.z + dz / d * 0.8, 1.6)) { m.position.x += dx / d * 0.8; m.position.z += dz / d * 0.8; m.rotation.y += rnd(-0.25, 0.25); } alertCops('💥 BATEU! Fiscais a caminho'); s.v *= -0.3; } }
          }
          s.car.position.set(s.x, 0, s.z); s.car.rotation.y = s.a; s.car.rotation.z = clamp(-ix * s.v * 0.003, -0.05, 0.05);
          s.camYaw += angDiff(s.a, s.camYaw) * Math.min(1, dt * 3.2);
        } else {
          // andar relativo à câmera: frente = pra onde a câmera olha; esquerda/direita viram junto
          if (s.camMode !== 2) s.camYaw -= ix * 1.9 * dt;
          const cy = s.camMode === 2 ? Math.PI : s.camYaw, fx = Math.sin(cy), fz = Math.cos(cy), rx = -Math.cos(cy), rz = Math.sin(cy);
          if (im > 0.05 && s.punch <= 0.2) {
            const wx = fx * iy + rx * ix, wz = fz * iy + rz * ix; s.a = Math.atan2(wx, wz);
            const sp = sprint ? 9.2 : im > 0.55 ? 6.2 : 2.6; s.v += (sp - s.v) * Math.min(1, dt * 7);
          } else s.v = Math.max(0, s.v - 26 * dt);
          s.face += angDiff(s.a, s.face) * Math.min(1, dt * 13);
          const o = { x: s.x, z: s.z }; slide(o, Math.sin(s.a) * s.v * dt, Math.cos(s.a) * s.v * dt, 0.45); s.x = o.x; s.z = o.z;
        }
        if (s.y > 0 || s.vy > 0) { s.vy -= 21 * dt; s.y += s.vy * dt; if (s.y <= 0) { s.y = 0; s.vy = 0; } }
        if (s.car) { s.y = 0; s.vy = 0; }
        hero.x = s.x; hero.z = s.z; hero.root.position.set(s.x, s.y, s.z); hero.root.rotation.y = s.car ? s.a : s.face;
        hero.set(s.v > 4.6 ? 'run' : s.v > 0.5 ? 'walk' : 'idle'); hero.acts.walk.timeScale = clamp(s.v / 1.9, 0.8, 1.7); hero.acts.run.timeScale = clamp(s.v / 6.2, 0.85, 1.45);
        hero.mixer.update(dt);
        // soco
        if (s.punch > 0) {
          s.punch -= dt; const k = Math.sin(clamp(1 - s.punch / 0.36, 0, 1) * Math.PI);
          hero.root.updateMatrixWorld(true);
          vd.set(Math.sin(s.face), 0.12, Math.cos(s.face)).normalize();
          if (armB && foreB && handB) { aim(armB, foreB, vd, k); aim(foreB, handB, vd, k); }
          hero.tilt.rotation.x = 0.16 * k;
          if (!s.punched && s.punch < 0.22) {
            s.punched = true; let hit = false;
            for (const p of [...s.officers, ...npcs]) {
              if (p.fall > 0) continue; const dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz);
              if (d < 2.3 && Math.abs(angDiff(Math.atan2(dx, dz), s.face)) < 1.2) {
                hit = true; p.root.rotation.y = Math.atan2(-dx, -dz);
                if (p.kind === 'fiscal') { p.knock(5); voice('fiscalHit'); s.kos++; api.add(25, api.W / 2, api.H / 2 - 60, '#ff9f43'); api.combo(); api.floatBig('POW! 💥 FISCAL NO CHÃO', '#ff9f43'); }
                else { p.knock(2.8); p.flee = 7; voice('civHit', p); api.floatBig('POW! 💥', '#fff'); alertCops('👀 Viram a confusão! Fiscais a caminho'); }
              }
            }
            if (hit) { fx.thud(); api.shake(); api.sfx('hit'); api.burst(api.W / 2, api.H / 2 - 30, '#ffd84d', 16); }
          }
          if (s.punch <= 0) hero.tilt.rotation.x = 0;
        }
        // tiros de moeda
        if (s.aimT > 0 && s.punch <= 0 && armB && foreB && handB) { hero.root.updateMatrixWorld(true); vd.set(Math.sin(s.face), 0.05, Math.cos(s.face)).normalize(); const k = Math.min(1, s.aimT / 0.12); aim(armB, foreB, vd, k); aim(foreB, handB, vd, k); }
        s.shots = s.shots.filter((b) => {
          b.life -= dt; b.x += b.dx * 42 * dt; b.z += b.dz * 42 * dt; b.m.position.set(b.x, 1.35, b.z); b.m.rotation.y += dt * 20;
          let hit = b.life <= 0 || solid(b.x, b.z);
          if (!hit) for (const p of [...s.officers, ...npcs]) {
            if (p.fall > 0 || Math.hypot(p.x - b.x, p.z - b.z) > 1.1) continue; hit = true;
            if (p.kind === 'fiscal') { p.knock(4, b.x - b.dx * 3, b.z - b.dz * 3, 4); voice('fiscalHit'); fx.thud(); s.kos++; api.add(15, api.W / 2, api.H / 2 - 60, '#ffd84d'); api.combo(); api.floatBig('NA MOSCA! 🪙', '#ffd84d'); api.sfx('hit'); }
            else { p.flee = 6; voice('civScare', p); }
            break;
          }
          if (hit) scene.remove(b.m);
          return !hit;
        });
        // civis
        npcs.forEach((p) => {
          p.t += dt; const dH = Math.hypot(p.x - s.x, p.z - s.z), near = dH < 80;
          if (p.fall <= 0) {
            const carNear = s.car && dH < 7 && Math.abs(s.v) > 6;
            if (carNear && p.flee <= 0) { p.flee = 4; voice('civScare', p); }
            if (p.flee > 0) {
              p.flee -= dt; p.set('run'); const a = Math.atan2(p.x - s.x, p.z - s.z); p.root.rotation.y += angDiff(a, p.root.rotation.y) * Math.min(1, dt * 8);
              const nx = p.x + Math.sin(a) * 6 * dt, nz = clamp(p.z + Math.cos(a) * 6 * dt, SAND + 1, SEA - 3); if (!hitAt(nx, nz, 0.4)) { p.x = nx; p.z = nz; }
              if (p.flee <= 0) { if (p.mode === 'chat' || p.mode === 'ball') p.mode = 'walk'; p.set(p.mode === 'jog' ? 'run' : 'walk'); }
            } else if (p.mode === 'walk' || p.mode === 'jog') {
              if (p.pause > 0) { p.pause -= dt; if (p.pause <= 0) p.set('walk'); }
              else {
                p.x += p.dir * p.speed * dt; const ta = p.dir > 0 ? Math.PI / 2 : -Math.PI / 2; p.root.rotation.y += angDiff(ta, p.root.rotation.y) * Math.min(1, dt * 5);
                if (p.mode === 'walk' && Math.random() < dt * 0.04) { p.pause = rnd(2, 5); p.set('idle'); }
                if (Math.abs(p.x - s.x) > 170) p.x = s.x - Math.sign(p.x - s.x) * 160;
                if (Math.random() < dt * 0.02 || p.x < XMIN + 5 || p.x > XMAX - 5) p.dir = p.x < XMIN + 5 ? 1 : p.x > XMAX - 5 ? -1 : -p.dir;
              }
            } else if (p.mode === 'chat') {
              const ta = Math.atan2(p.cx - p.x, p.cz - p.z); p.root.rotation.y += angDiff(ta, p.root.rotation.y) * Math.min(1, dt * 4);
              if (p.t > 2.6) { p.t = rnd(0, 1.2); p.set(pick(['agree', 'headshake', 'idle', 'agree'])); }
            }
          }
          p.root.position.x = p.x; p.root.position.z = p.z; p.tick(dt, near);
        });
        games.forEach((g) => {
          if (g.a.mode !== 'ball' || g.b.mode !== 'ball' || g.a.fall > 0 || g.b.fall > 0) { g.ball.position.set((g.a.x + g.b.x) / 2, 0.28, g.a.z + 1.5); return; }
          g.t += dt / 1.25; if (g.t >= 1) { g.t = 0; g.dirAB = !g.dirAB; const r = g.dirAB ? g.a : g.b; r.tilt.position.y = 0.25; }
          const from = g.dirAB ? g.a : g.b, to = g.dirAB ? g.b : g.a;
          g.ball.position.set(from.x + (to.x - from.x) * g.t, 1.5 + Math.sin(g.t * Math.PI) * 2.6, from.z + (to.z - from.z) * g.t); g.ball.rotation.x += dt * 6;
          for (const p of [g.a, g.b]) if (p.fall <= 0) p.tilt.position.y = Math.max(0, p.tilt.position.y - dt * 0.9);
        });
        // moedas
        while (s.coins.length < 28) { const p = roadPt(s.x, s.z, 25, 110), m = new THREE.Mesh(coinG, coinM); m.position.set(p.x, 1.2, p.z); m.castShadow = true; scene.add(m); s.coins.push(m); }
        s.coins = s.coins.filter((c) => {
          c.rotation.y += dt * 3; c.position.y = 1.2 + Math.sin(s.t * 3 + c.position.x) * 0.2;
          const d = Math.hypot(c.position.x - s.x, c.position.z - s.z);
          if (d < (s.car ? 2.6 : 1.4)) { api.add(5, api.W / 2, api.H / 2 - 40, '#ffd84d'); api.sfx('coin'); api.combo(); scene.remove(c); return false; }
          if (d > 140) { scene.remove(c); return false; }
          return true;
        });
        // entregas
        if (Math.hypot(s.tgt.x - s.x, s.tgt.z - s.z) < 3.2) {
          if (!s.has) { s.has = true; api.sfx('chest'); api.floatBig('Encomenda pega! 📦', '#ffd84d'); }
          else { s.has = false; s.dels++; api.add(100, api.W / 2, api.H / 2 - 50, '#4ade80'); s.time += 15; api.sfx('level'); api.floatBig('ENTREGUE! +15s', '#4ade80'); voice('deliver'); api.burst(api.W / 2, api.H / 2, '#4ade80', 22); }
          newTarget();
          const c = s.has ? '#4ade80' : '#ffd84d'; beamM.color.set(c); ringM.color.set(c); arrow.material.color.set(c); icon.material.map = s.has ? icons.home : icons.box; icon.material.needsUpdate = true;
        }
        box.visible = s.has && !s.car;
        // trânsito (anda pelas ruas na faixa da direita, para se você estiver na frente)
        s.traffic.forEach((c) => {
          const px = c.m.position.x, pz = c.m.position.z, ahead = (s.x - px) * c.dx + (s.z - pz) * c.dz, lat = Math.abs((s.x - px) * c.dz - (s.z - pz) * c.dx);
          let step = (ahead > 0 && ahead < 9 && lat < 2.6) ? 0 : c.sp * dt;
          while (step > 0) {
            const dist = Math.hypot(c.tx - c.x, c.tz - c.z);
            if (dist <= step) { c.x = c.tx; c.z = c.tz; step -= dist; const opts = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, b]) => !(a === -c.dx && b === -c.dz) && nodeOk(c.x + a * C, c.z + b * C)); const o = pick(opts.length ? opts : [[-c.dx, -c.dz]]); c.dx = o[0]; c.dz = o[1]; c.tx = c.x + c.dx * C; c.tz = c.z + c.dz * C; }
            else { c.x += (c.tx - c.x) / dist * step; c.z += (c.tz - c.z) / dist * step; step = 0; }
          }
          c.m.rotation.y += angDiff(Math.atan2(c.dx, c.dz), c.m.rotation.y) * Math.min(1, dt * 5); c.m.position.set(c.x - c.dz * 3, 0, c.z + c.dx * 3);
        });
        // viaturas: perseguem de verdade (se enxergam você vão direto; senão cortam pelas ruas até a esquina mais perto)
        const nCops = Math.min(6, 2 + Math.floor(s.dels / 2) + (s.t > 40 ? 1 : 0) + (s.heat > 0 ? 1 : 0));
        while (s.cops.length < nCops) {
          const p = roadPt(s.x, s.z, 80, 130), gx = clamp(Math.round(p.x / C), -3, 4) * C, gz = clamp(Math.round(p.z / C), -3, 2) * C;
          const m = makeCar('#14161c', true); m.position.set(gx, 0, gz); s.cops.push({ m, x: gx, z: gz, wx: gx, wz: gz, v: 0, officer: null, wait: s.t < 3 ? 7 : 0, a: 0 });
        }
        const cs = Math.min(28, 19 + s.dels * 0.7 + s.t * 0.03);
        s.cops.forEach((c) => {
          const d = Math.hypot(c.x - s.x, c.z - s.z), see = d < 110 && los(c.x, c.z, s.x, s.z);
          const on = Math.sin(s.t * 14) > 0; c.m.userData.siren[0].emissiveIntensity = on ? 8 : 0.3; c.m.userData.siren[1].emissiveIntensity = on ? 0.3 : 8;
          c.wait = Math.max(0, c.wait - dt);
          if (c.officer) { if (!s.officers.includes(c.officer)) c.officer = null; return; }
          if (c.wait > 0) return;
          // fiscal salta da viatura quando chega perto e você está a pé (ou devagar)
          if (see && d < 15 && (!s.car || Math.abs(s.v) < 9)) { c.v = 0; spawnOfficer(c); return; }
          if (see) { c.wx = s.x; c.wz = s.z; c.seen = true; }
          else if (c.seen || Math.hypot(c.wx - c.x, c.wz - c.z) < 1.5) {
            c.seen = false;
            const gx = clamp(Math.round(c.x / C), -3, 4) * C, gz = clamp(Math.round(c.z / C), -3, 2) * C;
            if (Math.hypot(gx - c.x, gz - c.z) > 2) { c.wx = gx; c.wz = gz; }
            else { const opts = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, b]) => nodeOk(gx + a * C, gz + b * C)); opts.sort((p, o) => Math.hypot(gx + p[0] * C - s.x, gz + p[1] * C - s.z) - Math.hypot(gx + o[0] * C - s.x, gz + o[1] * C - s.z)); c.wx = gx + opts[0][0] * C; c.wz = gz + opts[0][1] * C; }
          }
          const ta = Math.atan2(c.wx - c.x, c.wz - c.z); c.a += clamp(angDiff(ta, c.a), -3.2 * dt, 3.2 * dt);
          const turn = Math.abs(angDiff(ta, c.a)); c.v += ((turn > 0.9 ? cs * 0.45 : cs) - c.v) * Math.min(1, dt * 2.2);
          if (slide(c, Math.sin(c.a) * c.v * dt, Math.cos(c.a) * c.v * dt, 1.6)) c.v *= 0.6;
          c.m.position.set(c.x, 0, c.z); c.m.rotation.y = c.a;
          if (d < (s.car ? 3.3 : 2.3)) { lose(s.car ? 'BATIDA! -5s' : 'ATROPELADO! -5s'); c.wait = 1.6; c.v = 0; }
        });
        // fiscais a pé: correm atrás, multam se encostam, caem com soco
        s.officers = s.officers.filter((o) => {
          const dx = s.x - o.x, dz = s.z - o.z, d = Math.hypot(dx, dz); o.cd = Math.max(0, o.cd - dt);
          if (o.jump > 0) { o.jump -= dt; o.tilt.position.y = Math.sin(clamp(o.jump / 0.45, 0, 1) * Math.PI) * 0.9; }
          if (o.fall <= 0) {
            if (d > 75 || o.stuck > 4) { o.remove(); if (o.cop) { o.cop.officer = null; o.cop.wait = 0.5; } return false; }
            if (s.car && d < 2.6 && Math.abs(s.v) > 8) { o.knock(5, s.x, s.z, 9); fx.thud(); voice('fiscalHit'); api.add(10, api.W / 2, api.H / 2 - 50, '#ff9f43'); api.floatBig('STRIKE! 🎳', '#ff9f43'); api.sfx('hit'); }
            else if (d > 1.15) {
              const a = Math.atan2(dx, dz); o.root.rotation.y += angDiff(a, o.root.rotation.y) * Math.min(1, dt * 9);
              const sp = Math.min(8.4, 7 + s.dels * 0.15), bx = o.x, bz = o.z; slide(o, Math.sin(a) * sp * dt, Math.cos(a) * sp * dt, 0.45);
              o.stuck = Math.hypot(o.x - bx, o.z - bz) < sp * dt * 0.3 ? o.stuck + dt : 0; o.set('run');
            } else { o.set('idle'); if (o.cd <= 0 && !s.car && s.y < 0.9) { o.cd = 2.4; lose('MULTADO! -5s'); voice('fiscalFine'); } }
          }
          o.root.position.x = o.x; o.root.position.z = o.z; o.tick(dt, true);
          return true;
        });
      },
      ambient() {
        let cd = 999; for (const c of s.cops) cd = Math.min(cd, Math.hypot(c.x - s.x, c.z - s.z));
        fx.ambient(cd, Math.abs(SEA - s.z), s.t);
        s.chatT -= 1 / 60; if (s.chatT <= 0) { s.chatT = rnd(5, 9); const p = npcs.find((n) => (n.mode === 'chat' || n.mode === 'ball') && n.fall <= 0 && Math.hypot(n.x - s.x, n.z - s.z) < 16); if (p) voice('chat', p); }
      },
      draw(ctx, t) {
        this.ambient();
        const W = api.W, H = api.H, fdt = clamp(t - lastT, 0.001, 0.05); lastT = t;
        if (W !== lastW || H !== lastH) { renderer.setSize(W, H); if (composer) composer.setSize(W, H); camera.aspect = W / H; camera.updateProjectionMatrix(); lastW = W; lastH = H; }
        const cy = s.camMode === 2 ? Math.PI : s.camYaw;
        const [dist, hgt, lk] = s.car ? [[10.5, 4.2, 1.5], [20, 10, 1], [0.1, 44, 0], [6.5, 1.9, 1.1]][s.camMode] : [[5.6, 2.7, 1.45], [12, 7, 1], [0.1, 30, 0], [3.4, 1.5, 1.5]][s.camMode];
        want.set(s.x - Math.sin(cy) * dist, hgt, s.z - Math.cos(cy) * dist);
        if (s.camMode === 3) { const side = s.camYaw + 2.3; want.set(s.x + Math.sin(side) * dist, hgt, s.z + Math.cos(side) * dist); }
        if (s.camMode === 2) want.set(s.x, hgt, s.z + 6);
        // não deixa a câmera entrar em prédio
        if (s.camMode !== 2) { let k = 1; while (k > 0.25 && solid(s.x + (want.x - s.x) * k, s.z + (want.z - s.z) * k)) k -= 0.12; if (k < 1) { want.x = s.x + (want.x - s.x) * k; want.z = s.z + (want.z - s.z) * k; want.y += (1 - k) * 2.5; } }
        camPos.lerp(want, Math.min(1, fdt * 7));
        camera.position.copy(camPos); look.set(s.x, lk + s.y * 0.6, s.z); camera.lookAt(look);
        dl.position.set(s.x + lightDir.x * 160, lightDir.y * 160, s.z + lightDir.z * 160); dl.target.position.set(s.x, 0, s.z);
        if (water && water.visible) water.material.uniforms.time.value = t * 0.6;
        wn.offset.x = t * 0.012; wn.offset.y = t * 0.02; wn2.offset.x = -t * 0.02; wn2.offset.y = t * 0.035;
        foam.position.z = SEA - 6 + Math.sin(t * 0.9) * 1.6; foam.material.opacity = 0.55 + Math.sin(t * 0.9 + 1) * 0.3; foamTex.offset.x = t * 0.004;
        ring.scale.setScalar(1 + Math.sin(t * 5) * 0.08); icon.position.y = 6 + Math.sin(t * 2.5) * 0.5;
        const ang = Math.atan2(s.tgt.x - s.x, s.tgt.z - s.z), dist2 = Math.hypot(s.tgt.x - s.x, s.tgt.z - s.z);
        arrow.visible = dist2 > 8; { const ad = (s.car ? 3.6 : 1.5) + Math.sin(t * 5) * 0.15; arrow.position.set(s.x + Math.sin(ang) * ad, 0.12, s.z + Math.cos(ang) * ad); } arrow.rotation.set(0, ang, 0);
        hero.root.visible = !s.car && !(s.inv > 0 && Math.sin(t * 30) > 0);
        if (Q === 2 && composer) composer.render(); else renderer.render(scene, camera);
        // HUD 2D
        ctx.clearRect(-50, -50, W + 100, H + 100);
        { const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.45, W / 2, H / 2, Math.max(W, H) * 0.75); vg.addColorStop(0, 'rgba(20,8,30,0)'); vg.addColorStop(1, 'rgba(20,8,30,.42)'); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H); }
        ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(11,21,48,.7)'; ctx.beginPath(); ctx.roundRect(W / 2 - 150, 92, 300, 34, 17); ctx.fill();
        ctx.fillStyle = s.time < 10 ? '#ff6b6b' : '#fff'; ctx.font = '800 15px Inter, system-ui';
        ctx.fillText(`⏱ ${Math.ceil(s.time)}s   ${s.has ? '🏠 Entregar' : '📦 Buscar'} ${Math.round(dist2)}m   ✅ ${s.dels}   👊 ${s.kos}`, W / 2, 114);
        ctx.textAlign = 'left'; ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.font = '700 11px Inter, system-ui'; ctx.fillText(`${VER} · gráfico ${QN[Q]}${A.car ? ' · carros HD' : ''}`, 16, 84); ctx.textAlign = 'center';
        s.btns = [];
        const btn = (x, y, w, h, txt, gold, fn, fs = 15) => { s.btns.push({ x, y, w, h, fn }); ctx.fillStyle = gold ? '#f5b82e' : 'rgba(11,21,48,.62)'; ctx.beginPath(); ctx.roundRect(x, y, w, h, Math.min(18, h / 2)); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.28)'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.fillStyle = gold ? '#3a2600' : '#fff'; ctx.font = `900 ${fs}px Baloo 2, system-ui`; ctx.fillText(txt, x + w / 2, y + h / 2 + fs * 0.36); };
        btn(W - 128, 138, 114, 38, '🎥 ' + CAMS[s.camMode], false, nextCam);
        btn(W - 128, 182, 114, 38, '✨ ' + QN[Q], false, nextQ);
        const near = !s.car && s.cars.some((c) => Math.hypot(c.position.x - s.x, c.position.z - s.z) < 4.5);
        if (near || s.car) btn(W - 150, H - 96, 134, 54, s.car ? '🚶 Sair' : '🚗 Entrar', !s.car, toggleCar, 17);
        if (!s.car) { btn(W - 96, H - 190, 80, 80, '👊', false, doPunch, 34); btn(W - 186, H - 190, 80, 80, '🔫', false, doShoot, 34); btn(W - 96, H - 280, 80, 80, '⤴️', false, doJump, 32); }
        if (!mobile && W > 760) { // mapa das teclas
          const rows = [['W A S D', 'andar'], ['R / Shift', 'correr'], ['Espaço', 'pular'], ['F', 'soco'], ['G / T', 'atirar moeda'], ['E', 'carro'], ['C', 'câmera'], ['Q', 'gráfico']];
          ctx.fillStyle = 'rgba(11,21,48,.6)'; ctx.beginPath(); ctx.roundRect(14, H - 30 - rows.length * 22, 196, rows.length * 22 + 16, 14); ctx.fill();
          rows.forEach(([k, d], i) => { const y = H - 30 - rows.length * 22 + 24 + i * 22; ctx.textAlign = 'left'; ctx.fillStyle = '#ffd84d'; ctx.font = '800 13px Inter, system-ui'; ctx.fillText(k, 26, y); ctx.fillStyle = '#fff'; ctx.font = '600 13px Inter, system-ui'; ctx.fillText(d, 110, y); });
          ctx.textAlign = 'center';
        }
        if (s.joy) {
          ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(s.joy.ox, s.joy.oy, 62, 0, 7); ctx.stroke();
          const dx = s.joy.x - s.joy.ox, dy = s.joy.y - s.joy.oy, m = Math.hypot(dx, dy), f = m > 62 ? 62 / m : 1;
          ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.beginPath(); ctx.arc(s.joy.ox + dx * f, s.joy.oy + dy * f, 26, 0, 7); ctx.fill();
        }
        if (s.t < 6 && !s.joy) api.hint(mobile ? 'Arraste o dedo pra andar · 👊 soco · 🔫 moeda · ⤴️ pulo' : 'Teclas no cantinho de baixo 👇');
      },
    };
  },
};
