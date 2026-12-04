// Mundo 3D da Minha Grana: uma ilha flutuante onde cada construção é uma área do app.
import * as THREE from './vendor/three.module.min.js';

const C = {
  grass: 0xc7ecd2, grass2: 0xb3e3c2, rock: 0xeadfcb, rock2: 0xdccdb3, path: 0xf6efe2,
  white: 0xffffff, blue: 0x3b5bfd, gold: 0xf5b82e, red: 0xef4444, purple: 0x7c5cff,
  orange: 0xf97316, ink: 0x1d2030, skin: 0xf1c7a1, tree: 0x63c486, tree2: 0x48ad74, trunk: 0xb98b62,
};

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

  scene.add(new THREE.HemisphereLight(0xffffff, 0xd9e2ff, 1.9));
  const sun = new THREE.DirectionalLight(0xffffff, 2.4);
  sun.position.set(7, 12, 5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 40 });
  sun.shadow.bias = -0.0008;
  scene.add(sun);

  const island = new THREE.Group();
  scene.add(island);

  // ---- ilha
  const top = mesh(new THREE.CylinderGeometry(6.4, 6.2, 0.6, 9), mat(C.grass), { y: 0, cast: false, receive: true });
  island.add(top);
  const rim = mesh(new THREE.CylinderGeometry(6.2, 5.6, 0.5, 9), mat(C.rock), { y: -0.55 });
  island.add(rim);
  const under = mesh(new THREE.CylinderGeometry(5.6, 1.6, 3.2, 9), mat(C.rock2), { y: -2.4 });
  island.add(under);
  const tip = mesh(new THREE.ConeGeometry(1.6, 1.6, 9), mat(C.rock2), { y: -4.8 });
  tip.rotation.x = Math.PI;
  island.add(tip);
  // caminhos
  const pathM = mat(C.path);
  [[-1.6, 0.9, 0.5], [1.6, 1.1, -0.5], [0.3, -1.5, 0.1], [-1.4, -1.2, -0.75]].forEach(([x, z, r]) => {
    const p = mesh(new THREE.BoxGeometry(2.6, 0.04, 0.7), pathM, { x, y: 0.31, z, cast: false, receive: true });
    p.rotation.y = r; island.add(p);
  });
  const plaza = mesh(new THREE.CylinderGeometry(1.25, 1.25, 0.06, 18), pathM, { y: 0.32, z: 0.3, cast: false, receive: true });
  island.add(plaza);

  // ---- árvores
  const treeM = [mat(C.tree), mat(C.tree2)], trunkM = mat(C.trunk);
  [[4.6, -1.2], [5, 0.6], [-4.8, -0.4], [-4.3, 2.8], [1.6, 4.6], [-1.3, 4.8], [4.2, -3.4], [-1, -5], [2.6, -4.9], [-4.6, -2.6], [0.3, 5.3]].forEach(([x, z], i) => {
    const t = new THREE.Group();
    t.add(mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.5, 6), trunkM, { y: 0.55 }));
    const s = 0.75 + (i % 3) * 0.15;
    t.add(mesh(new THREE.ConeGeometry(0.55 * s, 1.3 * s, 7), treeM[i % 2], { y: 0.8 + 0.65 * s }));
    t.position.set(x, 0, z);
    island.add(t);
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

  // QG: avatar + bandeira
  const qg = building('qg', 'QG', 0, 0.3, 2.6);
  const avatar = new THREE.Group();
  avatar.add(mesh(new THREE.CapsuleGeometry(0.32, 0.5, 4, 10), mat(C.blue), { y: 0.62 }));
  avatar.add(mesh(new THREE.SphereGeometry(0.3, 14, 12), mat(C.skin), { y: 1.35 }));
  avatar.add(mesh(new THREE.SphereGeometry(0.31, 14, 12, 0, Math.PI * 2, 0, Math.PI / 2.2), mat(C.ink), { y: 1.42 }));
  qg.add(avatar);
  qg.add(mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.4, 6), mat(C.white), { x: 0.75, y: 1.2 }));
  const flagM = mat(C.blue);
  const flag = mesh(new THREE.BoxGeometry(0.7, 0.42, 0.03), flagM, { x: 1.12, y: 2.15 });
  qg.add(flag);

  // Casa (contas)
  const casa = building('contas', 'Contas', -3.1, 1.3, 2.7);
  casa.add(mesh(new THREE.BoxGeometry(1.8, 1.3, 1.6), mat(C.white), { y: 0.65, receive: true }));
  const roof = mesh(new THREE.ConeGeometry(1.55, 1, 4), mat(C.blue), { y: 1.8 });
  roof.rotation.y = Math.PI / 4; casa.add(roof);
  casa.add(mesh(new THREE.BoxGeometry(0.4, 0.65, 0.05), mat(C.ink), { y: 0.33, z: 0.81 }));
  const winM = mat(0xdfe6ff, { emissive: new THREE.Color(0xffc53d), emissiveIntensity: 0 });
  casa.add(mesh(new THREE.BoxGeometry(0.34, 0.34, 0.05), winM, { x: -0.55, y: 0.85, z: 0.81 }));
  casa.add(mesh(new THREE.BoxGeometry(0.34, 0.34, 0.05), winM, { x: 0.55, y: 0.85, z: 0.81 }));
  const bell = mesh(new THREE.SphereGeometry(0.2, 12, 10), mat(C.red, { emissive: new THREE.Color(C.red), emissiveIntensity: 0.4 }), { y: 2.6 });
  casa.add(bell);

  // Cofre (sonhos)
  const cofre = building('sonhos', 'Sonhos', 3.2, 1.5, 2.6);
  const vault = mesh(new THREE.CylinderGeometry(1.05, 1.15, 1.5, 10), mat(0xf4f1ea), { y: 0.75, receive: true });
  cofre.add(vault);
  cofre.add(mesh(new THREE.CylinderGeometry(1.12, 1.12, 0.16, 10), mat(C.gold, { metalness: 0.3, roughness: 0.5 }), { y: 1.55 }));
  const door = mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.08, 16), mat(C.gold, { metalness: 0.4, roughness: 0.45 }), { y: 0.8, z: 1.08 });
  door.rotation.x = Math.PI / 2; cofre.add(door);
  const coins = new THREE.Group(); coins.position.set(0, 1.63, 0); cofre.add(coins);
  const coinGeo = new THREE.CylinderGeometry(0.26, 0.26, 0.09, 14);
  const coinM = mat(C.gold, { metalness: 0.45, roughness: 0.4 });

  // Torre do chefão (dívidas)
  const torre = building('chefoes', 'Chefões', 0.6, -3.2, 4.7);
  torre.add(mesh(new THREE.CylinderGeometry(0.85, 1.05, 2.8, 8), mat(0xf1eef8), { y: 1.4, receive: true }));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    torre.add(mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), mat(0xf1eef8), { x: Math.cos(a) * 0.82, y: 2.95, z: Math.sin(a) * 0.82 }));
  }
  const boss = new THREE.Group(); boss.position.y = 3.9; torre.add(boss);
  const bossM = mat(C.purple);
  boss.add(mesh(new THREE.BoxGeometry(1.1, 0.95, 1.1), bossM));
  const eyeW = mat(C.white), eyeB = mat(C.ink);
  [-0.24, 0.24].forEach((x) => {
    boss.add(mesh(new THREE.SphereGeometry(0.15, 10, 8), eyeW, { x, y: 0.08, z: 0.56 }));
    boss.add(mesh(new THREE.SphereGeometry(0.07, 8, 6), eyeB, { x, y: 0.06, z: 0.68 }));
  });
  [-0.38, 0.38].forEach((x) => { const h = mesh(new THREE.ConeGeometry(0.14, 0.4, 6), mat(C.red), { x, y: 0.62 }); boss.add(h); });
  const trophy = new THREE.Group(); trophy.position.y = 3.4; trophy.visible = false; torre.add(trophy);
  trophy.add(mesh(new THREE.CylinderGeometry(0.4, 0.15, 0.6, 12), coinM, { y: 0.5 }));
  trophy.add(mesh(new THREE.CylinderGeometry(0.25, 0.3, 0.15, 12), coinM, { y: 0.1 }));

  // Cartões
  const cart = building('cartoes', 'Cartões', -2.7, -2.2, 2.5);
  const cardStack = new THREE.Group(); cardStack.position.y = 0.9; cart.add(cardStack);
  cart.add(mesh(new THREE.CylinderGeometry(0.9, 1, 0.35, 10), mat(0xf4f1ea), { y: 0.18, receive: true }));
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
  mina.add(mesh(new THREE.DodecahedronGeometry(0.75, 0), mat(0xd9d2c3), { y: 0.45 }));
  const gem = mesh(new THREE.OctahedronGeometry(0.3, 0), mat(0x34d399, { emissive: new THREE.Color(0x34d399), emissiveIntensity: 0.25, roughness: 0.3 }), { y: 1.25 });
  mina.add(gem);

  // marcador de foco
  const marker = mesh(new THREE.OctahedronGeometry(0.22, 0), mat(C.gold, { emissive: new THREE.Color(C.gold), emissiveIntensity: 0.35 }));
  island.add(marker);

  // nuvens
  const clouds = [];
  const cloudM = mat(0xffffff, { roughness: 1 });
  for (let i = 0; i < 4; i++) {
    const c = new THREE.Group();
    [[0, 0, 0, 0.7], [0.65, -0.1, 0.1, 0.5], [-0.6, -0.12, 0, 0.5], [0.2, 0.25, -0.1, 0.45]].forEach(([x, y, z, r]) => c.add(mesh(new THREE.SphereGeometry(r, 10, 8), cloudM, { x, y, z, cast: false })));
    c.userData = { a: (i / 4) * Math.PI * 2, r: 8 + (i % 2) * 1.5, y: 3.6 + (i % 3) * 0.7, s: 0.00035 + i * 0.00008 };
    c.scale.setScalar(0.9 + (i % 2) * 0.3);
    scene.add(c); clouds.push(c);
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
  canvas.addEventListener('pointermove', (ev) => {
    const r = canvas.getBoundingClientRect();
    parX = ((ev.clientX - r.left) / r.width - 0.5); parY = ((ev.clientY - r.top) / r.height - 0.5);
    if (ev.pointerType === 'mouse') { hovered = pickAt(ev); canvas.style.cursor = hovered ? 'pointer' : 'grab'; }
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
    }
  });

  // ---- animação
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let targetRot = null, manualUntil = 0, focusTab = 'qg', bossHp = 1, bossHit = 0, running = true, visible = true;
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
    if (!visible) return;
    const t = clock.getElapsedTime();
    if (targetRot !== null) {
      island.rotation.y += (targetRot - island.rotation.y) * 0.06;
      if (Math.abs(targetRot - island.rotation.y) < 0.001) targetRot = null;
    } else if (!reduce && performance.now() > manualUntil) island.rotation.y += 0.0016;
    island.position.y = reduce ? 0 : Math.sin(t * 0.8) * 0.12;

    camera.position.set(camBase.x + parX * 1.6, camBase.y - parY * 1.2, camBase.z - parX * 1.6);
    camera.lookAt(0, 1.1, 0);

    avatar.position.y = reduce ? 0 : Math.abs(Math.sin(t * 2.2)) * 0.12;
    avatar.rotation.y = Math.sin(t * 0.7) * 0.6;
    flag.rotation.y = Math.sin(t * 3) * 0.15;
    const shake = bossHit > 0 ? Math.sin(t * 60) * 0.12 * bossHit : 0;
    bossHit = Math.max(0, bossHit - 0.02);
    boss.position.set(shake, 3.9 + (reduce ? 0 : Math.sin(t * 1.6) * 0.15), 0);
    boss.rotation.y = Math.sin(t * 0.9) * 0.5;
    cardStack.rotation.y = reduce ? 0 : t * 0.4;
    cardStack.position.y = 0.9 + Math.sin(t * 1.3) * 0.08;
    gem.rotation.y = t * 1.2; gem.position.y = 1.25 + Math.sin(t * 2) * 0.08;
    bell.scale.setScalar(bell.visible ? 1 + Math.sin(t * 5) * 0.12 : 1);
    door.rotation.z = t * 0.3;
    trophy.rotation.y = t;

    pickables.forEach((g) => {
      const s = g === hovered ? 1.07 : 1;
      g.scale.x += (s - g.scale.x) * 0.15; g.scale.y = g.scale.z = g.scale.x;
    });
    const fg = pickables.find((p) => p.userData.tab === focusTab) || qg;
    const lab = labels.find((l) => l.g === fg);
    marker.position.set(fg.position.x, (lab ? lab.y : 2.5) + 0.75 + Math.sin(t * 3) * 0.1, fg.position.z);
    marker.rotation.y = t * 2;

    clouds.forEach((c) => {
      c.userData.a += c.userData.s * 16;
      c.position.set(Math.cos(c.userData.a) * c.userData.r, c.userData.y, Math.sin(c.userData.a) * c.userData.r);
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
    // em telas estreitas afasta a câmera pra ilha caber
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
    update(s) {
      winM.emissiveIntensity = s.billsDue > 0 ? 0.9 : 0;
      bell.visible = s.billsLate > 0;
      const n = Math.round(Math.max(0, Math.min(1, s.dreamPct || 0)) * 24);
      while (coins.children.length > n) coins.remove(coins.children[coins.children.length - 1]);
      while (coins.children.length < n) {
        const i = coins.children.length, stack = i % 3, lvl = Math.floor(i / 3);
        const c = mesh(coinGeo, coinM, { x: [-0.38, 0.38, 0][stack], y: lvl * 0.1, z: [0.15, 0.15, -0.4][stack] });
        coins.add(c);
      }
      bossHp = s.bossHp ?? 1;
      boss.visible = bossHp > 0.001;
      trophy.visible = !boss.visible;
      boss.scale.setScalar(0.55 + 0.6 * bossHp);
      bossM.color.set(bossHp > 0.6 ? C.purple : bossHp > 0.3 ? 0xa78bfa : 0xc4b5fd);
      setCards(s.cards);
      if (s.accent) { flagM.color.set(s.accent); roof.material.color.set(s.accent); }
    },
    destroy() { running = false; ro.disconnect(); io.disconnect(); renderer.dispose(); },
  };
}
