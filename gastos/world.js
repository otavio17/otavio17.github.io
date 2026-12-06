// Mundo 3D da Minha Grana: uma ilha flutuante onde cada construção é uma área do app.
// v3: temas (noite, céu, pôr do sol…), herói que evolui com o nível, skins e decorações compráveis.
import * as THREE from './vendor/three.module.min.js';

const C = {
  white: 0xffffff, blue: 0x3b5bfd, gold: 0xf5b82e, red: 0xef4444, purple: 0x7c5cff,
  orange: 0xf97316, ink: 0x1d2030, skin: 0xf1c7a1, silver: 0xdfe6f2, pink: 0xf6a5c8,
};

export const WORLD_THEMES = {
  noite: { grass: 0x3a8d74, rock: 0x5c4c52, rock2: 0x463a40, path: 0xb9afa6, tree: 0x2f8f76, tree2: 0x22705f, trunk: 0x7a5a48, build: 0xdfe7f5, hemi: [0x8cb8ff, 0x1c2b4a, 1.15], sun: [0xc4dcff, 1.5], exp: 1.1, flies: true, glow: 0.75 },
  ceu: { grass: 0xc7ecd2, rock: 0xeadfcb, rock2: 0xdccdb3, path: 0xf6efe2, tree: 0x63c486, tree2: 0x48ad74, trunk: 0xb98b62, build: 0xffffff, hemi: [0xffffff, 0xd9e2ff, 1.9], sun: [0xffffff, 2.4], exp: 1.05, flies: false, glow: 0 },
  por: { grass: 0x86b36b, rock: 0xc98b6b, rock2: 0xa06654, path: 0xf3d9b1, tree: 0x5f9e5a, tree2: 0x4a8448, trunk: 0x8a5a40, build: 0xfff1e2, hemi: [0xffc29a, 0x5a3a6a, 1.5], sun: [0xffa860, 2.3], exp: 1.05, flies: true, glow: 0.5 },
  menta: { grass: 0x9fe3c9, rock: 0xe6f3ee, rock2: 0xcfe6dd, path: 0xffffff, tree: 0x5cc7a0, tree2: 0x3fae88, trunk: 0xb08b6a, build: 0xffffff, hemi: [0xffffff, 0xd7f5ea, 1.9], sun: [0xffffff, 2.3], exp: 1.05, flies: false, glow: 0 },
  algodao: { grass: 0xf7cfe2, rock: 0xf3e6f5, rock2: 0xe2d1ea, path: 0xffffff, tree: 0xc6a3f2, tree2: 0xa985e4, trunk: 0xc9a3a3, build: 0xffffff, hemi: [0xffffff, 0xf6dcf0, 1.9], sun: [0xffffff, 2.3], exp: 1.05, flies: false, glow: 0 },
  nublado: { grass: 0x7fae94, rock: 0xa9a2a0, rock2: 0x8d8684, path: 0xd9d4cc, tree: 0x4f9a77, tree2: 0x3f8466, trunk: 0x7a5f4c, build: 0xeef2f7, hemi: [0xcfd9e8, 0x4a5568, 1.45], sun: [0xdde6f2, 1.1], exp: 1.0, flies: false, glow: 0.35 },
  amanhecer: { grass: 0x9ccf9a, rock: 0xe5c3a6, rock2: 0xcfa68a, path: 0xfbe8cf, tree: 0x6bb87c, tree2: 0x56a06a, trunk: 0x9a6c4c, build: 0xfff6ea, hemi: [0xffd9b8, 0x8a7aa8, 1.7], sun: [0xffc08a, 2.2], exp: 1.05, flies: false, glow: 0.2 },
  dourado: { grass: 0x2f6b5a, rock: 0x6b5a3a, rock2: 0x4f422a, path: 0xf5d27a, tree: 0xe3bb4c, tree2: 0xc99a2e, trunk: 0x6b4a2a, build: 0xfff4d6, hemi: [0xffe2a0, 0x2a2040, 1.3], sun: [0xffd27a, 2.1], exp: 1.1, flies: true, glow: 0.8 },
};
export const SKINS = { azul: 0x3b5bfd, verde: 0x12a571, vermelho: 0xe5484d, ninja: 0x1d2030, dourado: 0xf5b82e };

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, flatShading: true, ...extra });

function mesh(geo, m, { x = 0, y = 0, z = 0, cast = true, receive = false } = {}) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.castShadow = cast; o.receiveShadow = receive;
  return o;
}

export function createWorld(container, { onPick } = {}) {
  const canvas = document.createElement('canvas');
  canvas.className = 'world-canvas';
  container.appendChild(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 200);
  const camBase = new THREE.Vector3(13.5, 10.5, 13.5);
  camera.position.copy(camBase);
  camera.lookAt(0, 1.1, 0);

  const hemi = new THREE.HemisphereLight(0xffffff, 0xd9e2ff, 1.9);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 2.4);
  sun.position.set(7, 12, 5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 40 });
  sun.shadow.bias = -0.0008;
  scene.add(sun);
  // luz quente do QG à noite
  const lamp = new THREE.PointLight(0xffc56b, 0, 9, 1.6);
  lamp.position.set(0, 2.2, 0.8);
  scene.add(lamp);

  const island = new THREE.Group();
  scene.add(island);

  // ---- ilha
  const grassM = mat(0xc7ecd2), rockM = mat(0xeadfcb), rock2M = mat(0xdccdb3), pathM = mat(0xf6efe2), buildM = mat(0xffffff);
  island.add(mesh(new THREE.CylinderGeometry(6.4, 6.2, 0.6, 9), grassM, { y: 0, cast: false, receive: true }));
  island.add(mesh(new THREE.CylinderGeometry(6.2, 5.6, 0.5, 9), rockM, { y: -0.55 }));
  island.add(mesh(new THREE.CylinderGeometry(5.6, 1.6, 3.2, 9), rock2M, { y: -2.4 }));
  const tip = mesh(new THREE.ConeGeometry(1.6, 1.6, 9), rock2M, { y: -4.8 });
  tip.rotation.x = Math.PI;
  island.add(tip);
  [[-1.6, 0.9, 0.5], [1.6, 1.1, -0.5], [0.3, -1.5, 0.1], [-1.4, -1.2, -0.75]].forEach(([x, z, r]) => {
    const p = mesh(new THREE.BoxGeometry(2.6, 0.04, 0.7), pathM, { x, y: 0.31, z, cast: false, receive: true });
    p.rotation.y = r; island.add(p);
  });
  island.add(mesh(new THREE.CylinderGeometry(1.25, 1.25, 0.06, 18), pathM, { y: 0.32, z: 0.3, cast: false, receive: true }));

  // ---- árvores
  const treeM = [mat(0x63c486), mat(0x48ad74)], trunkM = mat(0xb98b62);
  const trees = [];
  [[4.6, -1.2], [5, 0.6], [-4.8, -0.4], [-4.3, 2.8], [1.6, 4.6], [-1.3, 4.8], [4.2, -3.4], [-1, -5], [2.6, -4.9], [-4.6, -2.6], [0.3, 5.3]].forEach(([x, z], i) => {
    const t = new THREE.Group();
    t.add(mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.5, 6), trunkM, { y: 0.55 }));
    const s = 0.75 + (i % 3) * 0.15;
    t.add(mesh(new THREE.ConeGeometry(0.55 * s, 1.3 * s, 7), treeM[i % 2], { y: 0.8 + 0.65 * s }));
    t.add(mesh(new THREE.ConeGeometry(0.42 * s, 0.9 * s, 7), treeM[(i + 1) % 2], { y: 1.25 + 0.8 * s }));
    t.position.set(x, 0, z);
    island.add(t); trees.push(t);
  });

  const pickables = [];
  const labels = [];
  function building(tab, label, x, z, labelY) {
    const g = new THREE.Group();
    g.position.set(x, 0.3, z);
    g.userData.tab = tab;
    island.add(g);
    pickables.push(g);
    const el = document.createElement('button');
    el.className = 'wlabel'; el.type = 'button'; el.textContent = label; el.dataset.tab = tab;
    el.addEventListener('click', () => onPick && onPick(tab));
    container.appendChild(el);
    labels.push({ el, g, y: labelY });
    return g;
  }

  // ---- QG: o herói (evolui com o nível)
  const qg = building('qg', 'QG', 0, 0.3, 2.9);
  const hero = new THREE.Group(); hero.scale.setScalar(1.45); qg.add(hero);
  const bodyM = mat(C.blue, { roughness: 0.6 });
  const accM = mat(C.blue, { roughness: 0.6 });
  const goldM = mat(C.gold, { metalness: 0.45, roughness: 0.35 });
  const body = mesh(new THREE.CapsuleGeometry(0.32, 0.5, 4, 10), bodyM, { y: 0.62 });
  hero.add(body);
  hero.add(mesh(new THREE.BoxGeometry(0.68, 0.1, 0.68), mat(0x5a3b2a), { y: 0.55 })); // cinto
  hero.add(mesh(new THREE.BoxGeometry(0.14, 0.12, 0.05), goldM, { y: 0.55, z: 0.34 }));
  const peleM = mat(0x5a3825, { roughness: 0.55 });
  hero.add(mesh(new THREE.SphereGeometry(0.3, 14, 12), peleM, { y: 1.35 }));
  const hair = mesh(new THREE.SphereGeometry(0.31, 14, 12, 0, Math.PI * 2, 0, Math.PI / 2.2), mat(C.ink), { y: 1.42 });
  hero.add(hair);
  const eyeM = mat(C.ink);
  [-0.1, 0.1].forEach((x) => hero.add(mesh(new THREE.SphereGeometry(0.045, 8, 6), eyeM, { x, y: 1.36, z: 0.27, cast: false })));
  const band = mesh(new THREE.TorusGeometry(0.3, 0.035, 6, 18), mat(C.red), { y: 1.47, cast: false }); band.rotation.x = Math.PI / 2; hero.add(band);
  // equipamentos
  const cap = new THREE.Group(); hero.add(cap);
  cap.add(mesh(new THREE.SphereGeometry(0.33, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), accM, { y: 1.45 }));
  const brim = mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.03, 14, 1, false, -Math.PI / 2, Math.PI), accM, { y: 1.46, z: 0.22 }); cap.add(brim);
  const crown = new THREE.Group(); crown.position.y = 1.6; hero.add(crown);
  crown.add(mesh(new THREE.CylinderGeometry(0.26, 0.24, 0.16, 10, 1, true), goldM));
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; crown.add(mesh(new THREE.ConeGeometry(0.06, 0.16, 5), goldM, { x: Math.cos(a) * 0.24, y: 0.14, z: Math.sin(a) * 0.24 })); }
  crown.add(mesh(new THREE.OctahedronGeometry(0.06, 0), mat(C.red, { emissive: new THREE.Color(C.red), emissiveIntensity: 0.4 }), { y: 0.02, z: 0.25 }));
  const capeM = mat(C.red, { side: THREE.DoubleSide });
  const cape = mesh(new THREE.BoxGeometry(0.56, 0.78, 0.04), capeM, { y: 0.78, z: -0.34 }); cape.rotation.x = 0.18; hero.add(cape);
  const sword = new THREE.Group(); sword.position.set(0.44, 0.7, 0.12); hero.add(sword);
  sword.add(mesh(new THREE.BoxGeometry(0.07, 0.62, 0.025), mat(C.silver, { metalness: 0.6, roughness: 0.25 }), { y: 0.38 }));
  sword.add(mesh(new THREE.BoxGeometry(0.26, 0.05, 0.06), goldM, { y: 0.06 }));
  sword.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.14, 6), mat(0x5a3b2a), { y: -0.04 }));
  sword.rotation.z = -0.25;
  const shield = new THREE.Group(); shield.position.set(-0.44, 0.68, 0.1); hero.add(shield);
  const shieldDisk = mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.06, 14), accM); shieldDisk.rotation.z = Math.PI / 2; shield.add(shieldDisk);
  const shieldBoss = mesh(new THREE.SphereGeometry(0.09, 10, 8), goldM, { x: -0.04 }); shield.add(shieldBoss);
  shield.rotation.y = -0.5;
  const wings = new THREE.Group(); wings.position.set(0, 0.95, -0.32); hero.add(wings);
  const wingM = mat(0xffffff, { emissive: new THREE.Color(0xbfe0ff), emissiveIntensity: 0.25 });
  const wl = mesh(new THREE.SphereGeometry(0.4, 10, 8), wingM, { x: -0.32 }); wl.scale.set(1, 0.55, 0.12); wings.add(wl);
  const wr = mesh(new THREE.SphereGeometry(0.4, 10, 8), wingM, { x: 0.32 }); wr.scale.set(1, 0.55, 0.12); wings.add(wr);
  const aura = mesh(new THREE.TorusGeometry(0.62, 0.035, 6, 40), mat(C.gold, { emissive: new THREE.Color(C.gold), emissiveIntensity: 0.7 }), { y: 0.06, cast: false }); aura.rotation.x = Math.PI / 2; hero.add(aura);
  function setGear(level, skin, accent) {
    cap.visible = level >= 2 && level < 5;
    cape.visible = level >= 3;
    sword.visible = shield.visible = level >= 4;
    crown.visible = level >= 5;
    wings.visible = aura.visible = level >= 6;
    hair.visible = !cap.visible;
    band.visible = skin === 'ninja';
    bodyM.color.set(SKINS[skin] ?? SKINS.azul);
    bodyM.metalness = skin === 'dourado' ? 0.5 : 0; bodyM.roughness = skin === 'dourado' ? 0.35 : 0.6;
    if (accent) { accM.color.set(accent); flagM.color.set(accent); roof.material.color.set(accent); }
  }
  qg.add(mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.4, 6), mat(C.white), { x: 0.85, y: 1.2 }));
  const flagM = mat(C.blue);
  const flag = mesh(new THREE.BoxGeometry(0.7, 0.42, 0.03), flagM, { x: 1.22, y: 2.15 });
  qg.add(flag);
  const lanternM = mat(0xffd68a, { emissive: new THREE.Color(0xffb84d), emissiveIntensity: 0 });
  [[-0.9, 0.55], [0.75, -0.6]].forEach(([x, z]) => {
    qg.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 6), mat(0x3a3036), { x, y: 0.45, z }));
    qg.add(mesh(new THREE.BoxGeometry(0.16, 0.2, 0.16), lanternM, { x, y: 0.98, z }));
  });

  // Casa (contas)
  const casa = building('contas', 'Contas', -3.1, 1.3, 2.7);
  casa.add(mesh(new THREE.BoxGeometry(1.8, 1.3, 1.6), buildM, { y: 0.65, receive: true }));
  const roof = mesh(new THREE.ConeGeometry(1.55, 1, 4), mat(C.blue), { y: 1.8 });
  roof.rotation.y = Math.PI / 4; casa.add(roof);
  casa.add(mesh(new THREE.BoxGeometry(0.4, 0.65, 0.05), mat(C.ink), { y: 0.33, z: 0.81 }));
  const winM = mat(0xdfe6ff, { emissive: new THREE.Color(0xffc53d), emissiveIntensity: 0 });
  casa.add(mesh(new THREE.BoxGeometry(0.34, 0.34, 0.05), winM, { x: -0.55, y: 0.85, z: 0.81 }));
  casa.add(mesh(new THREE.BoxGeometry(0.34, 0.34, 0.05), winM, { x: 0.55, y: 0.85, z: 0.81 }));
  const bell = mesh(new THREE.SphereGeometry(0.2, 12, 10), mat(C.red, { emissive: new THREE.Color(C.red), emissiveIntensity: 0.6 }), { y: 2.6 });
  casa.add(bell);

  // Cofre (sonhos)
  const cofre = building('sonhos', 'Sonhos', 3.2, 1.5, 2.6);
  cofre.add(mesh(new THREE.CylinderGeometry(1.05, 1.15, 1.5, 10), buildM, { y: 0.75, receive: true }));
  cofre.add(mesh(new THREE.CylinderGeometry(1.12, 1.12, 0.16, 10), goldM, { y: 1.55 }));
  const door = mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.08, 16), goldM, { y: 0.8, z: 1.08 });
  door.rotation.x = Math.PI / 2; cofre.add(door);
  const coins = new THREE.Group(); coins.position.set(0, 1.63, 0); cofre.add(coins);
  const coinGeo = new THREE.CylinderGeometry(0.26, 0.26, 0.09, 14);
  const coinM = mat(C.gold, { metalness: 0.45, roughness: 0.4, emissive: new THREE.Color(C.gold), emissiveIntensity: 0.1 });

  // Torre do chefão (dívidas)
  const torre = building('chefoes', 'Chefões', 0.6, -3.2, 4.7);
  torre.add(mesh(new THREE.CylinderGeometry(0.85, 1.05, 2.8, 8), buildM, { y: 1.4, receive: true }));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    torre.add(mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), buildM, { x: Math.cos(a) * 0.82, y: 2.95, z: Math.sin(a) * 0.82 }));
  }
  const boss = new THREE.Group(); boss.position.y = 3.9; torre.add(boss);
  const bossM = mat(C.purple, { emissive: new THREE.Color(C.purple), emissiveIntensity: 0 });
  boss.add(mesh(new THREE.BoxGeometry(1.1, 0.95, 1.1), bossM));
  const eyeW = mat(C.white), eyeB = mat(C.ink);
  [-0.24, 0.24].forEach((x) => {
    boss.add(mesh(new THREE.SphereGeometry(0.15, 10, 8), eyeW, { x, y: 0.08, z: 0.56 }));
    boss.add(mesh(new THREE.SphereGeometry(0.07, 8, 6), eyeB, { x, y: 0.06, z: 0.68 }));
  });
  [-0.38, 0.38].forEach((x) => { boss.add(mesh(new THREE.ConeGeometry(0.14, 0.4, 6), mat(C.red), { x, y: 0.62 })); });
  const trophy = new THREE.Group(); trophy.position.y = 3.4; trophy.visible = false; torre.add(trophy);
  trophy.add(mesh(new THREE.CylinderGeometry(0.4, 0.15, 0.6, 12), coinM, { y: 0.5 }));
  trophy.add(mesh(new THREE.CylinderGeometry(0.25, 0.3, 0.15, 12), coinM, { y: 0.1 }));

  // Cartões
  const cart = building('cartoes', 'Cartões', -2.7, -2.2, 2.5);
  const cardStack = new THREE.Group(); cardStack.position.y = 0.9; cart.add(cardStack);
  cart.add(mesh(new THREE.CylinderGeometry(0.9, 1, 0.35, 10), buildM, { y: 0.18, receive: true }));
  const cardColors = [C.orange, 0x8b5cf6, C.blue, 0xec4899, 0x10b981];
  let cardMeshes = [], cardN = -1;
  function setCards(n) {
    n = Math.max(1, Math.min(5, n || 3));
    if (n === cardN) return;
    cardN = n;
    cardMeshes.forEach((m) => cardStack.remove(m));
    cardMeshes = [];
    for (let i = 0; i < n; i++) {
      const m = mesh(new THREE.BoxGeometry(1.5, 0.06, 0.95), mat(cardColors[i % cardColors.length], { roughness: 0.5 }), { y: i * 0.16 });
      m.rotation.y = i * 0.32 - 0.3;
      cardStack.add(m); cardMeshes.push(m);
    }
  }
  setCards(3);

  // Entradas: pequena "mina" de moedas
  const mina = building('entradas', 'Entradas', 3.6, -1.9, 1.7);
  mina.add(mesh(new THREE.DodecahedronGeometry(0.75, 0), rockM, { y: 0.45 }));
  const gem = mesh(new THREE.OctahedronGeometry(0.3, 0), mat(0x34d399, { emissive: new THREE.Color(0x34d399), emissiveIntensity: 0.4, roughness: 0.3 }), { y: 1.25 });
  mina.add(gem);

  // marcador de foco
  const marker = mesh(new THREE.OctahedronGeometry(0.22, 0), mat(C.gold, { emissive: new THREE.Color(C.gold), emissiveIntensity: 0.5 }));
  island.add(marker);

  // ---- decorações da loja (criadas só quando compradas)
  const decor = {};
  const decorBuild = {
    fonte() {
      const g = new THREE.Group(); g.position.set(2.2, 0.3, 3.5);
      g.add(mesh(new THREE.CylinderGeometry(0.7, 0.75, 0.3, 14), rockM, { y: 0.15 }));
      const w = mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.05, 14), mat(0x6cc6ff, { emissive: new THREE.Color(0x3aa0ff), emissiveIntensity: 0.25, roughness: 0.2 }), { y: 0.3, cast: false }); g.add(w);
      g.add(mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.6, 8), rockM, { y: 0.55 }));
      const jet = mesh(new THREE.SphereGeometry(0.16, 10, 8), mat(0xa8e0ff, { emissive: new THREE.Color(0x6cc6ff), emissiveIntensity: 0.5 }), { y: 0.95, cast: false }); g.add(jet);
      g.userData.tick = (t) => { jet.scale.setScalar(1 + Math.sin(t * 6) * 0.15); jet.position.y = 0.95 + Math.sin(t * 6) * 0.04; };
      return g;
    },
    lago() {
      const g = new THREE.Group(); g.position.set(-2.1, 0.3, 3.5);
      const water = mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.04, 18), mat(0x5ab8f0, { emissive: new THREE.Color(0x2a80d0), emissiveIntensity: 0.2, roughness: 0.15 }), { y: 0.03, cast: false, receive: true });
      water.scale.z = 0.7; g.add(water);
      const duck = new THREE.Group(); g.add(duck);
      duck.add(mesh(new THREE.SphereGeometry(0.13, 10, 8), mat(0xffd84d), { y: 0.13 }));
      duck.add(mesh(new THREE.SphereGeometry(0.08, 10, 8), mat(0xffd84d), { y: 0.26, z: 0.08 }));
      const beak = mesh(new THREE.ConeGeometry(0.035, 0.08, 6), mat(C.orange), { y: 0.25, z: 0.17 }); beak.rotation.x = Math.PI / 2; duck.add(beak);
      g.userData.tick = (t) => { duck.position.set(Math.cos(t * 0.5) * 0.5, Math.sin(t * 3) * 0.01, Math.sin(t * 0.5) * 0.35); duck.rotation.y = -t * 0.5; };
      return g;
    },
    cerejeiras() {
      const g = new THREE.Group();
      const pinkM = mat(C.pink), pink2 = mat(0xf2c0dc);
      [[4.9, 2.6, 1], [4.1, 3.6, 0.85]].forEach(([x, z, s]) => {
        const t = new THREE.Group(); t.position.set(x, 0.3, z);
        t.add(mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.7, 6), trunkM, { y: 0.35 }));
        t.add(mesh(new THREE.IcosahedronGeometry(0.55 * s, 0), pinkM, { y: 0.95 }));
        t.add(mesh(new THREE.IcosahedronGeometry(0.4 * s, 0), pink2, { x: 0.3, y: 1.2, z: 0.1 }));
        g.add(t);
      });
      return g;
    },
    baloes() {
      const g = new THREE.Group(); g.position.set(-1.6, 3.4, 1.8);
      [[C.red, 0, 0], [C.gold, 0.35, 0.2], [0x34d399, -0.3, 0.25], [0x60a5fa, 0.1, 0.45]].forEach(([c, x, y]) => {
        const b = mesh(new THREE.SphereGeometry(0.22, 12, 10), mat(c, { roughness: 0.35 }), { x, y }); b.scale.y = 1.2; g.add(b);
        g.add(mesh(new THREE.CylinderGeometry(0.008, 0.008, 1.1, 4), mat(0xffffff), { x: x * 0.5, y: y - 0.75, cast: false }));
      });
      g.userData.tick = (t) => { g.position.y = 3.4 + Math.sin(t * 1.1) * 0.18; g.rotation.y = Math.sin(t * 0.4) * 0.4; };
      return g;
    },
    moinho() {
      const g = new THREE.Group(); g.position.set(-3.9, 0.3, -3.9);
      g.add(mesh(new THREE.CylinderGeometry(0.38, 0.55, 1.6, 8), buildM, { y: 0.8 }));
      g.add(mesh(new THREE.ConeGeometry(0.5, 0.55, 8), mat(0xb45a3c), { y: 1.85 }));
      const blades = new THREE.Group(); blades.position.set(0.35, 1.5, 0.35); blades.rotation.y = Math.PI / 4; g.add(blades);
      for (let i = 0; i < 4; i++) { const b = mesh(new THREE.BoxGeometry(0.14, 0.95, 0.03), mat(0xf6efe2), { y: 0.48 }); const h = new THREE.Group(); h.rotation.z = (i / 4) * Math.PI * 2; h.add(b); blades.add(h); }
      g.userData.tick = (t) => { blades.rotation.z = t * 1.2; };
      return g;
    },
    farol() {
      const g = new THREE.Group(); g.position.set(2.6, 0.3, -4.9);
      const red = mat(C.red), wh = mat(0xffffff);
      [0, 1, 2, 3].forEach((i) => g.add(mesh(new THREE.CylinderGeometry(0.38 - i * 0.05, 0.43 - i * 0.05, 0.5, 10), i % 2 ? wh : red, { y: 0.25 + i * 0.5 })));
      const lampM = mat(0xfff1a8, { emissive: new THREE.Color(0xffd84d), emissiveIntensity: 1 });
      g.add(mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.3, 10), lampM, { y: 2.15 }));
      g.add(mesh(new THREE.ConeGeometry(0.28, 0.3, 10), red, { y: 2.45 }));
      const beam = mesh(new THREE.ConeGeometry(0.35, 2.4, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff1a8, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide }), { y: 2.15, cast: false });
      beam.rotation.z = Math.PI / 2; beam.position.x = 1.2;
      const pivot = new THREE.Group(); pivot.position.y = 0; pivot.add(beam); g.add(pivot);
      g.userData.tick = (t) => { pivot.rotation.y = t * 0.9; };
      return g;
    },
  };
  function setDecor(list = []) {
    Object.keys(decorBuild).forEach((k) => {
      const on = list.includes(k);
      if (on && !decor[k]) { decor[k] = decorBuild[k](); island.add(decor[k]); }
      if (decor[k]) decor[k].visible = on;
    });
    trees[8].visible = !list.includes('farol');
  }

  // vaga-lumes (temas escuros)
  const NF = 46;
  const fpos = new Float32Array(NF * 3), fseed = [];
  for (let i = 0; i < NF; i++) { const a = Math.random() * Math.PI * 2, r = 1.5 + Math.random() * 6; fseed.push({ a, r, y: 0.6 + Math.random() * 3.2, s: 0.2 + Math.random() * 0.6 }); }
  const fgeo = new THREE.BufferGeometry(); fgeo.setAttribute('position', new THREE.BufferAttribute(fpos, 3));
  const flies = new THREE.Points(fgeo, new THREE.PointsMaterial({ color: 0xffe9a0, size: 0.13, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(flies);

  // nuvens
  const clouds = [];
  const cloudM = mat(0xffffff, { roughness: 1, transparent: true, opacity: 1 });
  for (let i = 0; i < 4; i++) {
    const c = new THREE.Group();
    [[0, 0, 0, 0.7], [0.65, -0.1, 0.1, 0.5], [-0.6, -0.12, 0, 0.5], [0.2, 0.25, -0.1, 0.45]].forEach(([x, y, z, r]) => c.add(mesh(new THREE.SphereGeometry(r, 10, 8), cloudM, { x, y, z, cast: false })));
    c.userData = { a: (i / 4) * Math.PI * 2, r: 8 + (i % 2) * 1.5, y: 3.6 + (i % 3) * 0.7, s: 0.00035 + i * 0.00008 };
    c.scale.setScalar(0.9 + (i % 2) * 0.3);
    scene.add(c); clouds.push(c);
  }

  // clima: chuva, sol, lua e raios
  const NR = 420, rpos = new Float32Array(NR * 6), rseed = [];
  for (let i = 0; i < NR; i++) rseed.push({ x: (Math.random() - 0.5) * 18, z: (Math.random() - 0.5) * 18, y: Math.random() * 12, v: 0.16 + Math.random() * 0.1 });
  const rgeo = new THREE.BufferGeometry(); rgeo.setAttribute('position', new THREE.BufferAttribute(rpos, 3));
  const rainM = new THREE.LineBasicMaterial({ color: 0xbcd4ff, transparent: true, opacity: 0.55, depthWrite: false });
  const rain = new THREE.LineSegments(rgeo, rainM); rain.visible = false; rain.frustumCulled = false; scene.add(rain);
  const orbM = new THREE.MeshBasicMaterial({ color: 0xffe08a });
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.9, 24, 18), orbM);
  const halo = new THREE.Mesh(new THREE.SphereGeometry(1.5, 24, 18), new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0.22, depthWrite: false }));
  orb.add(halo); orb.position.set(-6, 8.5, -7); orb.visible = false; scene.add(orb);
  let wx = { kind: 'limpo', night: false }, flash = 0, flashT = 3;

  let themeKey = '', glow = 0;
  function setTheme(k) {
    const th = WORLD_THEMES[k] || WORLD_THEMES.noite;
    if (k === themeKey) return; themeKey = k;
    grassM.color.set(th.grass); rockM.color.set(th.rock); rock2M.color.set(th.rock2); pathM.color.set(th.path);
    treeM[0].color.set(th.tree); treeM[1].color.set(th.tree2); trunkM.color.set(th.trunk); buildM.color.set(th.build);
    hemi.color.set(th.hemi[0]); hemi.groundColor.set(th.hemi[1]); hemi.intensity = th.hemi[2];
    sun.color.set(th.sun[0]); sun.intensity = th.sun[1];
    renderer.toneMappingExposure = th.exp;
    flies.visible = th.flies; glow = th.glow;
    lamp.intensity = glow * 6;
    lanternM.emissiveIntensity = glow * 1.6;
    cloudM.opacity = th.flies ? 0.35 : 1;
  }
  setTheme('noite');
  function setWeather(w) {
    wx = { kind: w?.kind || 'limpo', night: !!w?.night };
    const th = WORLD_THEMES[themeKey] || WORLD_THEMES.noite;
    sun.intensity = th.sun[1]; hemi.intensity = th.hemi[2]; cloudM.opacity = th.flies ? 0.35 : 1;
    const k = wx.kind, wet = k === 'chuva' || k === 'tempestade' || k === 'neve';
    rain.visible = wet;
    rainM.color.set(k === 'neve' ? 0xffffff : 0xbcd4ff);
    const grey = k === 'nublado' || wet;
    cloudM.color.set(k === 'tempestade' ? 0x6b7280 : grey ? 0xb9c2cf : 0xffffff);
    if (grey) cloudM.opacity = 0.95;
    clouds.forEach((c, i) => { c.visible = k !== 'limpo' || i < 2; c.scale.setScalar((grey ? 1.35 : 0.9) + (i % 2) * 0.3); c.userData.y = (grey ? 4.6 : 3.6) + (i % 3) * 0.7; });
    orb.visible = !grey;
    orbM.color.set(wx.night ? 0xe8eeff : 0xffe08a);
    halo.material.color.set(wx.night ? 0xbcd0ff : 0xffd36b);
    orb.scale.setScalar(wx.night ? 0.6 : 1);
    if (grey) sun.intensity = Math.min(sun.intensity, 1.1);
  }

  // ---- interação
  const ray = new THREE.Raycaster();
  const ptr = new THREE.Vector2();
  let hovered = null, parX = 0, parY = 0;
  function pickAt(ev) {
    const r = canvas.getBoundingClientRect();
    ptr.x = ((ev.clientX - r.left) / r.width) * 2 - 1;
    ptr.y = -((ev.clientY - r.top) / r.height) * 2 + 1;
    ray.setFromCamera(ptr, camera);
    const hit = ray.intersectObjects(pickables, true)[0];
    let o = hit && hit.object;
    while (o && !o.userData.tab) o = o.parent;
    return o || null;
  }
  let hoverEv = null, hoverT = 0;
  canvas.addEventListener('pointermove', (ev) => {
    const r = canvas.getBoundingClientRect();
    parX = ((ev.clientX - r.left) / r.width - 0.5); parY = ((ev.clientY - r.top) / r.height - 0.5);
    if (ev.pointerType === 'mouse' && !downAt) hoverEv = ev; // o raycast roda no máximo 1x a cada ~80ms, dentro do frame
  });
  canvas.addEventListener('pointerleave', () => { hovered = null; parX = parY = 0; });
  let downAt = null;
  canvas.addEventListener('pointerdown', (ev) => { downAt = { x: ev.clientX, y: ev.clientY, t: performance.now(), rot: island.rotation.y }; });
  window.addEventListener('pointermove', (ev) => {
    if (!downAt) return;
    const dx = ev.clientX - downAt.x;
    if (Math.abs(dx) > 6) { targetRot = null; manualUntil = performance.now() + 5000; island.rotation.y = downAt.rot + dx * 0.008; }
  });
  window.addEventListener('pointerup', (ev) => {
    if (!downAt) return;
    const moved = Math.hypot(ev.clientX - downAt.x, ev.clientY - downAt.y);
    const d = downAt; downAt = null;
    if (moved < 8 && performance.now() - d.t < 600 && ev.target === canvas) {
      const o = pickAt(ev);
      if (o && onPick) onPick(o.userData.tab);
      else { heroJump = 1; }
    }
  });

  // ---- animação
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let targetRot = null, manualUntil = 0, focusTab = 'qg', bossHp = 1, bossHit = 0, heroJump = 0, cheer = 0, running = true, visible = true, billsDue = 0;
  const camAz = Math.atan2(camBase.x, camBase.z);
  function focus(tab) {
    focusTab = tab;
    const g = pickables.find((p) => p.userData.tab === tab);
    if (!g || tab === 'qg') { targetRot = null; return; }
    const a = Math.atan2(g.position.x, g.position.z);
    let t = camAz - a;
    const cur = island.rotation.y;
    while (t - cur > Math.PI) t -= Math.PI * 2;
    while (t - cur < -Math.PI) t += Math.PI * 2;
    targetRot = t; manualUntil = performance.now() + 7000;
  }

  const v = new THREE.Vector3();
  const clock = new THREE.Clock();
  function frame() {
    if (!running) return;
    requestAnimationFrame(frame);
    if (!visible || document.body.classList.contains('gaming') || document.hidden) return;
    const t = clock.getElapsedTime();
    if (hoverEv && performance.now() - hoverT > 80) { hoverT = performance.now(); hovered = pickAt(hoverEv); canvas.style.cursor = hovered ? 'pointer' : 'grab'; hoverEv = null; }
    if (targetRot !== null) {
      island.rotation.y += (targetRot - island.rotation.y) * 0.06;
      if (Math.abs(targetRot - island.rotation.y) < 0.001) targetRot = null;
    } else if (!reduce && performance.now() > manualUntil) island.rotation.y += 0.0016;
    island.position.y = reduce ? 0 : Math.sin(t * 0.8) * 0.12;

    camera.position.set(camBase.x + parX * 1.6, camBase.y - parY * 1.2, camBase.z - parX * 1.6);
    camera.lookAt(0, 1.1, 0);

    // herói: anda, pula quando toca, comemora
    const jump = heroJump > 0 ? Math.sin((1 - heroJump) * Math.PI) * 0.9 : 0;
    heroJump = Math.max(0, heroJump - 0.025);
    const c = cheer > 0 ? Math.abs(Math.sin(t * 9)) * 0.35 : 0;
    cheer = Math.max(0, cheer - 0.01);
    hero.position.y = (reduce ? 0 : Math.abs(Math.sin(t * 2.2)) * 0.1) + jump + c;
    hero.rotation.y = heroJump > 0 ? (1 - heroJump) * Math.PI * 2 : Math.sin(t * 0.7) * 0.6;
    cape.rotation.x = 0.18 + Math.sin(t * 3) * 0.08 + jump * 0.4;
    wl.rotation.y = 0.3 + Math.sin(t * 4) * 0.3; wr.rotation.y = -0.3 - Math.sin(t * 4) * 0.3;
    aura.rotation.z = t; aura.scale.setScalar(1 + Math.sin(t * 2) * 0.06);
    sword.rotation.z = -0.25 + (cheer > 0 ? Math.sin(t * 9) * 0.6 : 0);
    flag.rotation.y = Math.sin(t * 3) * 0.15;
    const shake = bossHit > 0 ? Math.sin(t * 60) * 0.12 * bossHit : 0;
    bossM.emissiveIntensity = bossHit * 0.9;
    bossHit = Math.max(0, bossHit - 0.02);
    boss.position.set(shake, 3.9 + (reduce ? 0 : Math.sin(t * 1.6) * 0.15), 0);
    boss.rotation.y = Math.sin(t * 0.9) * 0.5;
    cardStack.rotation.y = reduce ? 0 : t * 0.4;
    cardStack.position.y = 0.9 + Math.sin(t * 1.3) * 0.08;
    gem.rotation.y = t * 1.2; gem.position.y = 1.25 + Math.sin(t * 2) * 0.08;
    bell.scale.setScalar(bell.visible ? 1 + Math.sin(t * 5) * 0.12 : 1);
    winM.emissiveIntensity = billsDue > 0 ? 0.6 + Math.abs(Math.sin(t * 2.5)) * 0.6 : glow * 0.9;
    door.rotation.z = t * 0.3;
    trophy.rotation.y = t;
    Object.values(decor).forEach((d) => d.visible && d.userData.tick && d.userData.tick(t));

    if (flies.visible) {
      for (let i = 0; i < NF; i++) {
        const f = fseed[i]; const a = f.a + t * f.s * 0.3;
        fpos[i * 3] = Math.cos(a) * f.r; fpos[i * 3 + 1] = f.y + Math.sin(t * f.s * 2 + i) * 0.3; fpos[i * 3 + 2] = Math.sin(a) * f.r;
      }
      fgeo.attributes.position.needsUpdate = true;
      flies.material.opacity = 0.65 + Math.sin(t * 3) * 0.25;
    }

    pickables.forEach((g) => {
      const s = g === hovered ? 1.07 : 1;
      g.scale.x += (s - g.scale.x) * 0.15; g.scale.y = g.scale.z = g.scale.x;
    });
    const fg = pickables.find((p) => p.userData.tab === focusTab) || qg;
    const lab = labels.find((l) => l.g === fg);
    marker.position.set(fg.position.x, (lab ? lab.y : 2.5) + 0.75 + Math.sin(t * 3) * 0.1, fg.position.z);
    marker.rotation.y = t * 2;

    if (rain.visible) {
      const snow = wx.kind === 'neve', len = snow ? 0.06 : 0.45, sp = snow ? 0.25 : 1;
      for (let i = 0; i < NR; i++) {
        const r = rseed[i]; r.y -= r.v * sp * (wx.kind === 'tempestade' ? 1.4 : 1); if (r.y < -1) r.y = 11 + Math.random() * 2;
        const dx = snow ? Math.sin(t + i) * 0.02 : 0.05;
        r.x += snow ? dx : 0;
        rpos.set([r.x, r.y, r.z, r.x - dx, r.y + len, r.z], i * 6);
      }
      rgeo.attributes.position.needsUpdate = true;
    }
    if (wx.kind === 'tempestade' && !reduce) {
      flashT -= 0.016; if (flashT < 0) { flash = 1; flashT = 3 + Math.random() * 6; }
      hemi.intensity = (WORLD_THEMES[themeKey] || WORLD_THEMES.noite).hemi[2] + flash * 3; flash = Math.max(0, flash - 0.08);
    }
    if (orb.visible) halo.scale.setScalar(1 + Math.sin(t * 1.5) * 0.05);
    clouds.forEach((cl) => {
      cl.userData.a += cl.userData.s * 16;
      cl.position.set(Math.cos(cl.userData.a) * cl.userData.r, cl.userData.y, Math.sin(cl.userData.a) * cl.userData.r);
    });

    renderer.render(scene, camera);

    const w = canvas.clientWidth, h = canvas.clientHeight;
    labels.forEach((l) => {
      l.g.getWorldPosition(v); v.y += l.y;
      v.project(camera);
      const behind = v.z > 1;
      l.el.style.transform = `translate(-50%,-100%) translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px)`;
      l.el.style.opacity = behind ? 0 : 1;
      l.el.classList.toggle('on', l.g.userData.tab === focusTab);
    });
  }

  function resize() {
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const k = w / h < 1 ? 1 + (1 - w / h) * 0.9 : 1;
    camBase.set(13.5 * k, 10.5 * k, 13.5 * k);
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize); ro.observe(container); resize();
  const io = new IntersectionObserver((es) => { visible = es[0].isIntersecting; }); io.observe(container);
  document.addEventListener('visibilitychange', () => { visible = document.visibilityState === 'visible'; });
  frame();

  return {
    focus,
    hit() { bossHit = 1; },
    cheer() { cheer = 1; heroJump = 1; },
    update(s) {
      setTheme(s.theme || 'noite');
      setWeather(s.weather);
      billsDue = s.billsDue || 0;
      bell.visible = s.billsLate > 0;
      const n = Math.round(Math.max(0, Math.min(1, s.dreamPct || 0)) * 24);
      while (coins.children.length > n) coins.remove(coins.children[coins.children.length - 1]);
      while (coins.children.length < n) {
        const i = coins.children.length, stack = i % 3, lvl = Math.floor(i / 3);
        coins.add(mesh(coinGeo, coinM, { x: [-0.38, 0.38, 0][stack], y: lvl * 0.1, z: [0.15, 0.15, -0.4][stack] }));
      }
      bossHp = s.bossHp ?? 1;
      boss.visible = bossHp > 0.001;
      trophy.visible = !boss.visible;
      boss.scale.setScalar(0.55 + 0.6 * bossHp);
      bossM.color.set(bossHp > 0.6 ? C.purple : bossHp > 0.3 ? 0xa78bfa : 0xc4b5fd);
      setCards(s.cards);
      if (s.pele) peleM.color.set(s.pele);
      setGear(s.level || 1, s.skin || 'azul', s.accent);
      setDecor(s.decor || []);
    },
    destroy() { running = false; ro.disconnect(); io.disconnect(); renderer.dispose(); },
  };
}
