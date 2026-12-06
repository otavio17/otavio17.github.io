// Minha Grana — "Rolê na Praia 3D": cidade de praia original em 3D (three.js).
// Herói com animação de caminhada de verdade (modelo humano com esqueleto), carros, fiscais, pessoas andando na orla.
// Modelo humano: "Xbot" (Mixamo, dos exemplos do three.js). Tudo o resto é desenhado aqui no código.
import * as THREE from './vendor/three.module.min.js';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import * as SkeletonUtils from './vendor/SkeletonUtils.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };

let MODEL = null;
export async function preload() {
  if (MODEL) return MODEL;
  const g = await new GLTFLoader().loadAsync(new URL('./models/homem.glb', import.meta.url).href);
  MODEL = g;
  return g;
}

// ---------- texturas feitas no canvas ----------
function canvasTex(w, h, fn, rep = [1, 1]) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function windowTex(lit) {
  return canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = lit ? '#000' : '#f6f2fa'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const on = ((x * 7 + y * 13) % 5) === 0;
      g.fillStyle = lit ? (on ? '#ffcf7a' : '#000') : (on ? '#ffe3a8' : '#36405e');
      g.fillRect(x * 32 + 7, y * 32 + 8, 18, 18);
      if (!lit) { g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(x * 32 + 7, y * 32 + 8, 18, 3); }
    }
  });
}

export const PRAIA3D = {
  three: true, title: 'Rolê na Praia 3D', emoji: '🌴', unit: 40, lives: 3,
  intro: 'Cidade de praia em 3D no pôr do sol. Ande pela orla, pegue a <b>encomenda 📦</b> e leve até a <b>casa 🏠</b>. Entre num carro pra correr. Fuja dos <b>fiscais</b>!',
  tips: ['🕹️ Arraste o dedo = anda', '🚗 Perto do carro = Entrar', '🎥 Troque a câmera', '📦→🏠 = +100 e +15s'],
  make(api) {
    const mobile = matchMedia('(pointer: coarse)').matches;
    const C = 40, R = 12, HB = R / 2;
    const XMIN = -3 * C - HB + 1, XMAX = 4 * C + HB - 1, ZMIN = -3 * C - HB + 1;
    const SAND = 2 * C + HB, SEA = SAND + 30;
    const hash = (a, b) => { let h = (a * 374761393 + b * 668265263) ^ 0x5bd1e995; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
    const md = (v) => ((v % C) + C) % C;
    const solid = (x, z) => { if (x < XMIN || x > XMAX || z < ZMIN) return true; if (z > SAND) return z > SEA - 1; const a = md(x), b = md(z); return a > HB && a < C - HB && b > HB && b < C - HB; };
    const hitAt = (x, z, r) => solid(x - r, z - r) || solid(x + r, z - r) || solid(x - r, z + r) || solid(x + r, z + r);
    const roadPt = (cx, cz, dmin, dmax) => {
      for (let i = 0; i < 60; i++) {
        const a = rnd(0, 7), d = rnd(dmin, dmax); let x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
        if (Math.random() < 0.5) x = Math.round(x / C) * C + rnd(-3, 3); else z = Math.round(z / C) * C + rnd(-3, 3);
        if (!hitAt(x, z, 2)) return { x, z };
      }
      return { x: 0, z: 2 * C };
    };

    // ---------- renderer / cena ----------
    const renderer = new THREE.WebGLRenderer({ antialias: !mobile, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, mobile ? 1.5 : 2));
    renderer.setSize(api.W, api.H);
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const gl = renderer.domElement; gl.style.cssText = 'position:absolute;inset:0;z-index:0;display:block';
    api.root.insertBefore(gl, api.root.firstChild);
    const scene = new THREE.Scene();
    const FOG = new THREE.Color('#f59a87');
    scene.fog = new THREE.Fog(FOG, 70, 260);
    const camera = new THREE.PerspectiveCamera(60, api.W / api.H, 0.3, 700);

    // céu com degradê de pôr do sol + sol
    const sky = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color('#3b2a78') }, mid: { value: new THREE.Color('#ff7a8a') }, hor: { value: new THREE.Color('#ffc27a') } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 hor; varying vec3 vP; void main(){ float h = vP.y; vec3 c = h > 0.0 ? mix(mix(hor, mid, smoothstep(0.0, 0.18, h)), top, smoothstep(0.18, 0.75, h)) : hor; float s = pow(max(dot(normalize(vP), normalize(vec3(0.15, 0.06, 1.0))), 0.0), 60.0); c += vec3(1.0, 0.75, 0.45) * s * 0.8; gl_FragColor = vec4(c, 1.0); }',
    }));
    scene.add(sky);
    const sun = new THREE.Mesh(new THREE.CircleGeometry(26, 40), new THREE.MeshBasicMaterial({ color: '#fff1c4', fog: false }));
    scene.add(sun);

    scene.add(new THREE.HemisphereLight('#ffd2b8', '#4a3a66', 1.25));
    const dl = new THREE.DirectionalLight('#ffc58f', 2.6);
    dl.castShadow = true; dl.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048);
    Object.assign(dl.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 220 }); dl.shadow.bias = -0.0005; dl.shadow.normalBias = 0.04;
    scene.add(dl, dl.target);

    // ---------- chão e ruas ----------
    const roadTex = canvasTex(512, 512, (g, w, h) => {
      g.fillStyle = '#44414f'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${Math.random() * 0.08})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
      g.fillStyle = '#ffd36b';
      for (let y = 96; y < h - 96; y += 44) { g.fillRect(-3, y, 6, 24); g.fillRect(w - 3, y, 6, 24); }
      for (let x = 96; x < w - 96; x += 44) { g.fillRect(x, -3, 24, 6); g.fillRect(x, h - 3, 24, 6); }
      g.fillStyle = 'rgba(255,255,255,.85)'; // faixas de pedestre
      for (let k = 0; k < 6; k++) { g.fillRect(84, 20 + k * 11, 6, 7); g.fillRect(w - 90, 20 + k * 11, 6, 7); g.fillRect(84, h - 86 + k * 11, 6, 7); g.fillRect(w - 90, h - 86 + k * 11, 6, 7); }
    }, [16, 12]);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(16 * C, 12 * C), new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.85 }));
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

    // quarteirões: calçada + prédios (instanciados = leve)
    const blocks = [];
    for (let i = -5; i <= 4; i++) for (let j = -5; j <= 1; j++) blocks.push([i, j]);
    const walkM = new THREE.MeshStandardMaterial({ color: '#d9d2e3', roughness: 0.9 });
    const walk = new THREE.InstancedMesh(new THREE.BoxGeometry(C - R + 2, 0.35, C - R + 2), walkM, blocks.length);
    walk.receiveShadow = true;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v3 = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
    blocks.forEach(([i, j], n) => { m4.makeTranslation(i * C + C / 2, 0.17, j * C + C / 2); walk.setMatrixAt(n, m4); });
    scene.add(walk);
    const COLS = ['#ff7fb0', '#36d0c0', '#ffbe7a', '#a99bff', '#6fe3ab', '#ff9a7a', '#5fd0f5', '#ffd977', '#f4f1ff'];
    const classes = [{ h: 10, n: 0, list: [] }, { h: 20, list: [] }, { h: 34, list: [] }];
    const palms = [];
    const parks = [];
    blocks.forEach(([i, j]) => {
      const h = hash(i + 50, j + 50), bx = i * C + HB + 2, bz = j * C + HB + 2, bw = C - R - 4;
      if (h < 0.14 && i > -4 && j > -4) { parks.push([i * C + C / 2, j * C + C / 2]); for (let k = 0; k < 5; k++) palms.push([bx + 3 + hash(i * 9 + k, j) * (bw - 6), bz + 3 + hash(i, j * 9 + k) * (bw - 6)]); return; }
      const n = h < 0.45 ? 1 : h < 0.75 ? 2 : 4, g = 2;
      for (let k = 0; k < n; k++) {
        const w = n === 1 ? bw : (bw - g) / 2, d = n === 4 ? (bw - g) / 2 : bw;
        const x = bx + (n === 1 ? 0 : (k % 2) * (w + g)) + w / 2, z = bz + (n === 4 ? Math.floor(k / 2) * (d + g) : 0) + d / 2;
        const hh = hash(i * 5 + k, j * 3 + k), cls = j === 1 ? (hh < 0.5 ? 1 : 2) : hh < 0.4 ? 0 : hh < 0.8 ? 1 : 2; // prédios altos de frente pro mar
        classes[cls].list.push({ x, z, w, d, sy: rnd(0.85, 1.2), c: COLS[Math.floor(hash(i * 3 + k, j * 7) * COLS.length)] });
      }
    });
    const wt = windowTex(false), wl = windowTex(true);
    classes.forEach((cl) => {
      if (!cl.list.length) return;
      const side = new THREE.MeshStandardMaterial({ map: wt.clone(), emissiveMap: wl.clone(), emissive: '#ffb45a', emissiveIntensity: 0.55, roughness: 0.6, metalness: 0.05 });
      side.map.repeat.set(2, cl.h / 6); side.emissiveMap.repeat.set(2, cl.h / 6); side.map.needsUpdate = side.emissiveMap.needsUpdate = true;
      const roof = new THREE.MeshStandardMaterial({ color: '#cfc8d8', roughness: 0.9 });
      const geo = new THREE.BoxGeometry(1, cl.h, 1); geo.translate(0, cl.h / 2, 0);
      const im = new THREE.InstancedMesh(geo, [side, side, roof, roof, side, side], cl.list.length);
      cl.list.forEach((b, n) => { m4.compose(v3.set(b.x, 0.3, b.z), q.identity(), sc.set(b.w, b.sy, b.d)); im.setMatrixAt(n, m4); im.setColorAt(n, col.set(b.c)); });
      im.castShadow = true; im.receiveShadow = true; scene.add(im);
    });
    // praças
    const parkM = new THREE.MeshStandardMaterial({ color: '#4cae62', roughness: 1 });
    parks.forEach(([x, z]) => { const p = new THREE.Mesh(new THREE.BoxGeometry(C - R - 2, 0.5, C - R - 2), parkM); p.position.set(x, 0.25, z); p.receiveShadow = true; scene.add(p); });

    // ---------- orla: calçadão ondulado, areia, mar ----------
    const boardTex = canvasTex(256, 64, (g, w, h) => {
      g.fillStyle = '#f7f3ea'; g.fillRect(0, 0, w, h); g.strokeStyle = '#26252e'; g.lineWidth = 9;
      for (const off of [14, 44]) { g.beginPath(); for (let x = 0; x <= w; x += 4) { const y = off + Math.sin((x / w) * Math.PI * 2 * 2) * 9; x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
    }, [60, 1]);
    const board = new THREE.Mesh(new THREE.PlaneGeometry(16 * C, 7), new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.8 }));
    board.rotation.x = -Math.PI / 2; board.position.set(0, 0.04, SAND + 3.5); board.receiveShadow = true; scene.add(board);
    const sandTex = canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#f1cf98'; g.fillRect(0, 0, w, h); for (let i = 0; i < 1500; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(190,140,80,.18)' : 'rgba(255,255,255,.25)'; g.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5); } }, [80, 8]);
    const sand = new THREE.Mesh(new THREE.PlaneGeometry(16 * C, 80), new THREE.MeshStandardMaterial({ map: sandTex, roughness: 1 }));
    sand.rotation.x = -Math.PI / 2; sand.position.set(0, 0.03, SAND + 7 + 40); sand.receiveShadow = true; scene.add(sand);
    const seaGeo = new THREE.PlaneGeometry(16 * C + 200, 500, mobile ? 50 : 90, mobile ? 30 : 50); seaGeo.rotateX(-Math.PI / 2);
    const seaBase = seaGeo.attributes.position.array.slice();
    const seaM = new THREE.MeshStandardMaterial({ color: '#16b4c8', roughness: 0.18, metalness: 0.25, transparent: true, opacity: 0.94 });
    const sea = new THREE.Mesh(seaGeo, seaM); sea.position.set(0, 0.2, SEA + 250); sea.receiveShadow = true; scene.add(sea);
    const foam = new THREE.Mesh(new THREE.PlaneGeometry(16 * C + 200, 2.2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.7 }));
    foam.rotation.x = -Math.PI / 2; foam.position.set(0, 0.25, SEA + 0.3); scene.add(foam);

    // guarda-sóis e cadeiras
    const umbC = ['#ff4f8b', '#22c3b5', '#ffc23a', '#8b7bff', '#ff7a45'];
    for (let x = -300; x < 300; x += rnd(16, 30)) {
      const z = SAND + 12 + rnd(0, 14), g = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.6), new THREE.MeshStandardMaterial({ color: '#eee' })); pole.position.y = 1.3;
      const top = new THREE.Mesh(new THREE.ConeGeometry(1.7, 0.7, 10), new THREE.MeshStandardMaterial({ color: pick(umbC), roughness: 0.7 })); top.position.y = 2.6; top.castShadow = true;
      const towel = new THREE.Mesh(new THREE.BoxGeometry(1, 0.04, 2), new THREE.MeshStandardMaterial({ color: pick(umbC) })); towel.position.set(1.4, 0.03, 0.4); towel.receiveShadow = true;
      g.add(pole, top, towel); g.position.set(x, 0, z); scene.add(g);
    }
    // palmeiras (instanciadas)
    for (let x = -300; x < 300; x += 12) palms.push([x + rnd(-1, 1), SAND + 8.5]);
    for (let x = -3 * C; x <= 4 * C; x += C) for (let j = -3; j <= 1; j++) palms.push([x + 7.5, j * C + 7.5]);
    const trunkG = new THREE.CylinderGeometry(0.22, 0.38, 8, 7); trunkG.translate(0, 4, 0);
    const trunk = new THREE.InstancedMesh(trunkG, new THREE.MeshStandardMaterial({ color: '#8a5a32', roughness: 1 }), palms.length);
    const leafG = new THREE.BoxGeometry(0.9, 0.08, 3.6); leafG.translate(0, 0, 1.8);
    const LEAVES = 7, leaves = new THREE.InstancedMesh(leafG, new THREE.MeshStandardMaterial({ color: '#2fb35f', roughness: 0.8 }), palms.length * LEAVES);
    const e = new THREE.Euler();
    palms.forEach(([x, z], n) => {
      const tilt = rnd(-0.12, 0.12), tilt2 = rnd(-0.12, 0.12), hgt = rnd(0.8, 1.15);
      m4.compose(v3.set(x, 0, z), q.setFromEuler(e.set(tilt, 0, tilt2)), sc.set(1, hgt, 1)); trunk.setMatrixAt(n, m4);
      const top = new THREE.Vector3(0, 8 * hgt, 0).applyEuler(e).add(new THREE.Vector3(x, 0, z));
      for (let k = 0; k < LEAVES; k++) {
        m4.compose(top, q.setFromEuler(e.set(0.45 + rnd(-0.1, 0.2), k * (Math.PI * 2 / LEAVES) + rnd(-0.2, 0.2), 0, 'YXZ')), sc.set(1, 1, rnd(0.85, 1.15)));
        leaves.setMatrixAt(n * LEAVES + k, m4); leaves.setColorAt(n * LEAVES + k, col.set(k % 2 ? '#2fb35f' : '#239a4e'));
      }
      e.set(0, 0, 0);
    });
    trunk.castShadow = leaves.castShadow = true; scene.add(trunk, leaves);

    // ---------- carros ----------
    const wheelG = new THREE.CylinderGeometry(0.42, 0.42, 0.32, 14); wheelG.rotateZ(Math.PI / 2);
    const wheelM = new THREE.MeshStandardMaterial({ color: '#111', roughness: 0.8 });
    const glassM = new THREE.MeshStandardMaterial({ color: '#1b2638', roughness: 0.1, metalness: 0.6 });
    const lightM = new THREE.MeshStandardMaterial({ color: '#fff7d0', emissive: '#fff3c0', emissiveIntensity: 1.5 });
    const tailM = new THREE.MeshStandardMaterial({ color: '#ff3040', emissive: '#ff2030', emissiveIntensity: 1.2 });
    function makeCar(color, cop) {
      const g = new THREE.Group();
      const bodyM = new THREE.MeshStandardMaterial({ color, roughness: 0.3, metalness: 0.1 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.75, 4.4), bodyM); body.position.y = 0.72;
      const cab = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.62, 2.2), glassM); cab.position.set(0, 1.4, -0.25);
      const roofM = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.08, 2.0), bodyM); roofM.position.set(0, 1.74, -0.25);
      g.add(body, cab, roofM);
      for (const [x, z] of [[-1.02, 1.4], [1.02, 1.4], [-1.02, -1.4], [1.02, -1.4]]) { const w = new THREE.Mesh(wheelG, wheelM); w.position.set(x, 0.42, z); g.add(w); }
      for (const x of [-0.7, 0.7]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.2, 0.08), lightM); l.position.set(x, 0.85, 2.21); const t = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.18, 0.08), tailM); t.position.set(x, 0.85, -2.21); g.add(l, t); }
      if (cop) {
        const red = new THREE.MeshStandardMaterial({ color: '#ff2a3a', emissive: '#ff2a3a', emissiveIntensity: 2 }), blue = new THREE.MeshStandardMaterial({ color: '#2a6bff', emissive: '#2a6bff', emissiveIntensity: 2 });
        const a = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.2, 0.35), red), b = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.2, 0.35), blue);
        a.position.set(-0.32, 1.88, -0.25); b.position.set(0.32, 1.88, -0.25); g.add(a, b); g.userData.siren = [red, blue];
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.2, 2.6), new THREE.MeshStandardMaterial({ color: '#f5f5f5', roughness: 0.4 })); stripe.position.y = 0.8; g.add(stripe);
      }
      g.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
      scene.add(g); return g;
    }

    // ---------- pessoas (modelo humano animado) ----------
    const PELES = ['#5a3825', '#7d4f33', '#b07a52', '#f1c7a1', '#3d2518'];
    function makePerson(skinColor, clothColor) {
      const root = SkeletonUtils.clone(MODEL.scene);
      root.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = true; o.frustumCulled = false;
          const joint = /Joints/i.test(o.material.name);
          o.material = new THREE.MeshStandardMaterial({ color: joint ? clothColor : skinColor, roughness: joint ? 0.7 : 0.55, metalness: 0.05 });
        }
      });
      const mixer = new THREE.AnimationMixer(root), acts = {};
      for (const clip of MODEL.animations) if (['idle', 'walk', 'run'].includes(clip.name)) { acts[clip.name] = mixer.clipAction(clip); acts[clip.name].play(); acts[clip.name].setEffectiveWeight(0); }
      acts.idle.setEffectiveWeight(1);
      const p = { root, mixer, acts, cur: 'idle', set(name) { if (name === p.cur) return; acts[name].reset().setEffectiveWeight(1).play(); acts[name].crossFadeFrom(acts[p.cur], 0.25, true); p.cur = name; } };
      scene.add(root); return p;
    }
    const hero = makePerson(api.pele || '#5a3825', api.skin || '#2563eb');
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.45, 0.5), new THREE.MeshStandardMaterial({ color: '#c58b4c', roughness: 0.9 })); box.position.set(0, 1.15, 0.45); box.visible = false; box.castShadow = true; hero.root.add(box);
    // gente passeando na orla e na areia
    const npcs = [];
    for (let k = 0; k < (mobile ? 7 : 12); k++) {
      const p = makePerson(pick(PELES), pick(['#ff4f8b', '#ffd23f', '#22c3b5', '#ffffff', '#7c5cff', '#ff7a45', '#1f2937']));
      const z = k % 3 === 0 ? SAND + rnd(12, 26) : SAND + rnd(1.5, 5.5);
      p.root.position.set(rnd(-150, 180), 0, z); p.dir = Math.random() < 0.5 ? 1 : -1; p.speed = rnd(1.1, 1.8); p.pause = 0;
      p.set('walk'); p.mixer.update(rnd(0, 3)); npcs.push(p);
    }

    // ---------- estado ----------
    const s = { x: 2, z: 2 * C, a: Math.PI / 2, v: 0, car: null, cars: [], coins: [], cops: [], time: 60, dels: 0, has: false, tgt: null, joy: null, inv: 0, t: 0, lv: 3, camMode: 0, camYaw: Math.PI / 2, btns: [] };
    hero.root.position.set(s.x, 0, s.z);
    const CAR_COLS = ['#e63946', '#1d7fe0', '#f4b400', '#1fbf75', '#f5f5f5', '#ff6aa8', '#111827'];
    for (let k = 0; k < 9; k++) {
      const p = k < 2 ? { x: 10 + k * 8, z: 2 * C + 3.5 } : roadPt(0, 0, 20, 170);
      const along = Math.abs(md(p.x + HB) - HB) < 3 ? 0 : Math.PI / 2; // estaciona no sentido da rua
      const m = makeCar(pick(CAR_COLS)); m.position.set(p.x, 0, p.z); m.rotation.y = k < 2 ? Math.PI / 2 : along; s.cars.push(m);
    }
    // moedas
    const coinG = new THREE.CylinderGeometry(0.55, 0.55, 0.14, 20); coinG.rotateX(Math.PI / 2);
    const coinM = new THREE.MeshStandardMaterial({ color: '#ffc928', metalness: 0.35, roughness: 0.3, emissive: '#c98a00', emissiveIntensity: 0.45 });
    // alvo (feixe de luz)
    const beamM = new THREE.MeshBasicMaterial({ color: '#ffd84d', transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 60, 28, 1, true), beamM); beam.position.y = 30; scene.add(beam);
    const ringM = new THREE.MeshBasicMaterial({ color: '#ffd84d', transparent: true, opacity: 0.8, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.1, 2.6, 36), ringM); ring.rotation.x = -Math.PI / 2; scene.add(ring);
    const iconTex = (e) => canvasTex(128, 128, (g) => { g.font = '96px system-ui, Apple Color Emoji, Segoe UI Emoji'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(e, 64, 72); });
    const icons = { box: iconTex('📦'), home: iconTex('🏠') };
    const icon = new THREE.Sprite(new THREE.SpriteMaterial({ map: icons.box, depthTest: false, fog: false })); icon.scale.set(3.5, 3.5, 1); scene.add(icon);
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.7, 12).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffd84d', fog: false, transparent: true, opacity: 0.9 })); scene.add(arrow);
    const newTarget = () => { s.tgt = roadPt(s.x, s.z, 70, 150); beam.position.x = ring.position.x = icon.position.x = s.tgt.x; beam.position.z = ring.position.z = icon.position.z = s.tgt.z; ring.position.y = 0.4; };
    newTarget();

    const lose = () => { if (s.inv > 0) return; s.inv = 1.8; api.lives(--s.lv); api.shake(); api.sfx('hit'); s.time = Math.max(0, s.time - 5); api.floatBig('-5s', '#ef4444'); if (s.lv <= 0) api.die(api.W / 2, api.H / 2); };
    const toggleCar = () => {
      if (s.car) {
        s.cars.push(s.car); s.car = null; s.v = 0;
        const side = [[Math.cos(s.a) * 2.6, -Math.sin(s.a) * 2.6], [-Math.cos(s.a) * 2.6, Math.sin(s.a) * 2.6], [0, 0]].find(([dx, dz]) => !hitAt(s.x + dx, s.z + dz, 0.5));
        s.x += side[0]; s.z += side[1]; hero.root.visible = true; api.sfx('tap'); return;
      }
      const c = s.cars.find((c) => Math.hypot(c.position.x - s.x, c.position.z - s.z) < 4.5); if (!c) return;
      s.cars = s.cars.filter((k) => k !== c); s.car = c; s.x = c.position.x; s.z = c.position.z; s.a = c.rotation.y; hero.root.visible = false; api.sfx('chest'); api.floatBig('PARTIU! 🚗', '#7dd3fc');
    };
    const CAMS = ['Atrás', 'Aberta', 'De cima', 'Cinema'];
    const nextCam = () => { s.camMode = (s.camMode + 1) % CAMS.length; api.floatBig('🎥 ' + CAMS[s.camMode], '#fff'); api.sfx('tap'); };
    const inBtn = (x, y) => s.btns.find((b) => x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h);

    let lastW = 0, lastH = 0, seaTick = 0, lastT = 0;
    const camPos = new THREE.Vector3(s.x, 6, s.z - 8), look = new THREE.Vector3();
    return {
      destroy() { renderer.dispose(); renderer.forceContextLoss(); gl.remove(); },
      pointer(x, y, down) {
        if (!down) { s.joy = null; s.btnHold = false; return; }
        if (!s.joy && !s.btnHold) { const b = inBtn(x, y); if (b) { s.btnHold = true; b.fn(); return; } s.joy = { ox: x, oy: y, x, y }; return; }
        if (s.joy) { s.joy.x = x; s.joy.y = y; }
      },
      key(k) { if (k === 'e' || k === 'E' || k === 'f' || k === 'F') toggleCar(); if (k === 'c' || k === 'C' || k === 'v' || k === 'V') nextCam(); },
      update(dt) {
        s.t += dt; s.time -= dt; s.inv = Math.max(0, s.inv - dt);
        if (s.time <= 0) { s.time = 0; return api.die(api.W / 2, api.H / 2); }
        const k = api.keys;
        const kx = (k.ArrowRight || k.d || k.D ? 1 : 0) - (k.ArrowLeft || k.a || k.A ? 1 : 0), ky = (k.ArrowUp || k.w || k.W ? 1 : 0) - (k.ArrowDown || k.s || k.S ? 1 : 0);
        let jx = 0, jy = 0, jm = 0;
        if (s.joy) { const dx = s.joy.x - s.joy.ox, dy = s.joy.y - s.joy.oy, m = Math.hypot(dx, dy); if (m > 8) { jm = Math.min(1, m / 60); jx = dx / m * jm; jy = -dy / m * jm; } }
        if (s.car) {
          const steer = kx || jx, gas = ky || jy, max = 30 + Math.min(10, s.dels);
          if (gas > 0.1) s.v = Math.min(max * Math.max(0.5, gas), s.v + 16 * dt); else if (gas < -0.1) s.v = Math.max(-10, s.v - 24 * dt); else s.v *= Math.pow(0.4, dt);
          s.a -= steer * 2.2 * dt * clamp(s.v / 12, -1, 1);
        } else {
          let want = 0, ta = s.a;
          if (kx || ky) { s.a -= kx * 3 * dt; ta = ky < 0 ? s.a + Math.PI : s.a; want = ky ? 1 : 0; }
          if (jm > 0) { // relativo à câmera
            const cy = s.camYaw, fx = Math.sin(cy), fz = Math.cos(cy), rx = -Math.cos(cy), rz = Math.sin(cy);
            const wx = fx * jy + rx * jx, wz = fz * jy + rz * jx; ta = Math.atan2(wx, wz); want = jm;
          }
          if (want) { if (!(kx || ky) || jm) s.a += clamp(angDiff(ta, s.a), -10 * dt, 10 * dt); s.mv = jm ? s.a : ta; const sp = want > 0.75 || k.Shift ? 7.5 : 3.4; s.v += (sp - s.v) * Math.min(1, dt * 8); }
          else s.v = Math.max(0, s.v - 20 * dt);
          hero.root.rotation.y += angDiff(s.mv ?? s.a, hero.root.rotation.y) * Math.min(1, dt * 14);
        }
        const mvA = s.car ? s.a : (s.mv ?? s.a);
        const r = s.car ? 1.7 : 0.45, nx = s.x + Math.sin(mvA) * s.v * dt, nz = s.z + Math.cos(mvA) * s.v * dt;
        if (!hitAt(nx, s.z, r)) s.x = nx; else { if (s.car && Math.abs(s.v) > 14) { api.shake(); api.sfx('hit'); } s.v *= s.car ? 0.3 : 0; }
        if (!hitAt(s.x, nz, r)) s.z = nz; else s.v *= s.car ? 0.3 : 0;
        if (s.car) { s.car.position.set(s.x, 0, s.z); s.car.rotation.y = s.a; s.car.rotation.z = clamp(-(kx || jx) * s.v * 0.003, -0.05, 0.05); }
        hero.root.position.set(s.x, 0, s.z);
        const anim = s.v > 5 ? 'run' : s.v > 0.6 ? 'walk' : 'idle';
        hero.set(anim); hero.acts.walk.timeScale = clamp(s.v / 2.2, 0.8, 1.6); hero.acts.run.timeScale = clamp(s.v / 7, 0.8, 1.3);
        hero.mixer.update(dt);
        // NPCs
        npcs.forEach((p) => {
          if (p.pause > 0) { p.pause -= dt; if (p.pause <= 0) p.set('walk'); }
          else { p.root.position.x += p.dir * p.speed * dt; p.root.rotation.y = p.dir > 0 ? Math.PI / 2 : -Math.PI / 2; if (Math.random() < dt * 0.04) { p.pause = rnd(2, 5); p.set('idle'); } if (Math.abs(p.root.position.x - s.x) > 160) { p.root.position.x = s.x - Math.sign(p.root.position.x - s.x) * 150; } if (Math.random() < dt * 0.02) p.dir *= -1; }
          if (Math.abs(p.root.position.x - s.x) < 70) p.mixer.update(dt);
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
          else { s.has = false; s.dels++; api.add(100, api.W / 2, api.H / 2 - 50, '#4ade80'); s.time += 15; api.sfx('level'); api.floatBig('ENTREGUE! +15s', '#4ade80'); api.burst(api.W / 2, api.H / 2, '#4ade80', 22); }
          newTarget();
          const c = s.has ? '#4ade80' : '#ffd84d'; beamM.color.set(c); ringM.color.set(c); arrow.material.color.set(c); icon.material.map = s.has ? icons.home : icons.box; icon.material.needsUpdate = true;
        }
        box.visible = s.has && !s.car;
        // fiscais: seguem as ruas e escolhem a esquina mais perto de você
        const nCops = Math.min(5, 1 + Math.floor(s.dels / 2) + (s.t > 25 ? 1 : 0));
        while (s.cops.length < nCops) {
          const p = roadPt(s.x, s.z, 90, 140); let gx = clamp(Math.round(p.x / C), -3, 4) * C, gz = clamp(Math.round(p.z / C), -3, 2) * C;
          const m = makeCar('#1f2937', true); m.position.set(gx, 0, gz); s.cops.push({ m, x: gx, z: gz, dx: 1, dz: 0, tx: gx, tz: gz });
        }
        const cs = Math.min(22, 11 + s.dels * 0.8 + s.t * 0.04);
        s.cops.forEach((c) => {
          let step = cs * dt;
          while (step > 0) {
            const dist = Math.hypot(c.tx - c.x, c.tz - c.z);
            if (dist <= step) {
              c.x = c.tx; c.z = c.tz; step -= dist;
              const opts = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, b]) => !(a === -c.dx && b === -c.dz) && c.x + a * C >= -3 * C && c.x + a * C <= 4 * C && c.z + b * C >= -3 * C && c.z + b * C <= 2 * C);
              opts.sort((p, o) => Math.hypot(c.x + p[0] * C - s.x, c.z + p[1] * C - s.z) - Math.hypot(c.x + o[0] * C - s.x, c.z + o[1] * C - s.z));
              const o = Math.random() < 0.8 ? opts[0] : pick(opts); c.dx = o[0]; c.dz = o[1]; c.tx = c.x + c.dx * C; c.tz = c.z + c.dz * C;
            } else { c.x += (c.tx - c.x) / dist * step; c.z += (c.tz - c.z) / dist * step; step = 0; }
          }
          const ta = Math.atan2(c.dx, c.dz); c.m.rotation.y += angDiff(ta, c.m.rotation.y) * Math.min(1, dt * 8);
          c.m.position.set(c.x + c.dz * 3, 0, c.z - c.dx * 3);
          const on = Math.sin(s.t * 14) > 0; c.m.userData.siren[0].emissiveIntensity = on ? 3 : 0.2; c.m.userData.siren[1].emissiveIntensity = on ? 0.2 : 3;
          if (Math.hypot(c.m.position.x - s.x, c.m.position.z - s.z) < (s.car ? 3.4 : 2.2)) lose();
        });
      },
      draw(ctx, t) {
        const W = api.W, H = api.H;
        if (W !== lastW || H !== lastH) { renderer.setSize(W, H); camera.aspect = W / H; camera.updateProjectionMatrix(); lastW = W; lastH = H; }
        // câmera
        const fdt = clamp(t - lastT, 0.001, 0.05); lastT = t;
        const moving = Math.abs(s.v) > 0.5;
        if (moving || s.car) s.camYaw += angDiff(s.a, s.camYaw) * Math.min(1, fdt * (s.car ? 3 : 1.6));
        const cy = s.camMode === 2 ? 0 : s.camYaw;
        const [dist, hgt, lk] = s.car ? [[11, 4.6, 1.6], [20, 10, 1], [0.1, 42, 0], [7, 2.2, 1.2]][s.camMode] : [[6.2, 2.8, 1.5], [13, 7.5, 1], [0.1, 30, 0], [3.6, 1.6, 1.6]][s.camMode];
        const want = new THREE.Vector3(s.x - Math.sin(cy) * dist, hgt, s.z - Math.cos(cy) * dist);
        if (s.camMode === 3) { const side = s.camYaw + 2.2; want.set(s.x + Math.sin(side) * dist, hgt, s.z + Math.cos(side) * dist); }
        if (s.camMode === 2) want.set(s.x, hgt, s.z + 8);
        camPos.lerp(want, Math.min(1, fdt * 6));
        camera.position.copy(camPos); look.set(s.x, lk, s.z); camera.lookAt(look);
        sky.position.copy(camera.position);
        sun.position.set(camera.position.x + 60, 26, camera.position.z + 420); sun.lookAt(camera.position);
        dl.position.set(s.x + 35, 55, s.z + 80); dl.target.position.set(s.x, 0, s.z);
        // mar
        if (++seaTick % (mobile ? 2 : 1) === 0) {
          const p = seaGeo.attributes.position.array;
          for (let i = 0; i < p.length; i += 3) p[i + 1] = Math.sin(seaBase[i] * 0.08 + t * 1.6) * 0.25 + Math.cos(seaBase[i + 2] * 0.12 + t * 1.2) * 0.3;
          seaGeo.attributes.position.needsUpdate = true; seaGeo.computeVertexNormals();
        }
        foam.material.opacity = 0.45 + Math.sin(t * 1.6) * 0.25; foam.position.z = SEA + 0.3 + Math.sin(t * 1.6) * 0.6;
        // alvo
        ring.scale.setScalar(1 + Math.sin(t * 5) * 0.08); icon.position.y = 6 + Math.sin(t * 2.5) * 0.5;
        const ang = Math.atan2(s.tgt.x - s.x, s.tgt.z - s.z), dist2 = Math.hypot(s.tgt.x - s.x, s.tgt.z - s.z);
        arrow.visible = dist2 > 8; arrow.position.set(s.x + Math.sin(ang) * 0.5, s.car ? 2.6 : 2.45 + Math.sin(t * 4) * 0.08, s.z + Math.cos(ang) * 0.5); arrow.rotation.set(0, ang, 0);
        hero.root.visible = !s.car && !(s.inv > 0 && Math.sin(t * 30) > 0);
        renderer.render(scene, camera);
        // HUD 2D
        ctx.clearRect(-50, -50, W + 100, H + 100);
        ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(11,21,48,.7)'; ctx.beginPath(); ctx.roundRect(W / 2 - 130, 92, 260, 34, 17); ctx.fill();
        ctx.fillStyle = s.time < 10 ? '#ff6b6b' : '#fff'; ctx.font = '800 15px Inter, system-ui';
        ctx.fillText(`⏱ ${Math.ceil(s.time)}s   ${s.has ? '🏠 Entregar' : '📦 Buscar'} ${Math.round(dist2)}m   ✅ ${s.dels}`, W / 2, 114);
        s.btns = [];
        const btn = (x, y, w, h, txt, gold, fn) => { s.btns.push({ x, y, w, h, fn }); ctx.fillStyle = gold ? '#f5b82e' : 'rgba(11,21,48,.6)'; ctx.beginPath(); ctx.roundRect(x, y, w, h, 16); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.fillStyle = gold ? '#3a2600' : '#fff'; ctx.font = '900 16px Baloo 2, system-ui'; ctx.fillText(txt, x + w / 2, y + h / 2 + 6); };
        btn(W - 132, 140, 116, 42, '🎥 ' + CAMS[s.camMode], false, nextCam);
        const near = !s.car && s.cars.some((c) => Math.hypot(c.position.x - s.x, c.position.z - s.z) < 4.5);
        if (near || s.car) btn(W - 150, H - 100, 134, 56, s.car ? '🚶 Sair' : '🚗 Entrar', !s.car, toggleCar);
        if (s.joy) {
          ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(s.joy.ox, s.joy.oy, 60, 0, 7); ctx.stroke();
          const dx = s.joy.x - s.joy.ox, dy = s.joy.y - s.joy.oy, m = Math.hypot(dx, dy), f = m > 60 ? 60 / m : 1;
          ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.beginPath(); ctx.arc(s.joy.ox + dx * f, s.joy.oy + dy * f, 26, 0, 7); ctx.fill();
        }
        if (s.t < 5 && !s.joy) api.hint(mobile ? 'Arraste o dedo pra andar' : 'Setas/WASD pra andar · E entra no carro · C câmera');
      },
    };
  },
};
