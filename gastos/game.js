// Minha Grana — minijogo "Chuva de Moedas".
// Pegue moedas e joias com o cofrinho, fuja dos boletos. Combos, poderes e velocidade crescente.
// Sem dependências: canvas 2D. Exporta playGame({ skin, pele, best, sfx, onEnd }) -> Promise<{ best }>. onEnd(resultado) devolve HTML do prêmio.

const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function playGame({ skin = '#3b5bfd', pele = '#5a3825', best = 0, sfx = () => {}, vibrate = true, onEnd = () => '' } = {}) {
  return new Promise((resolve) => {
    const root = document.createElement('div');
    root.className = 'game';
    root.innerHTML = `<canvas></canvas>
      <div class="g-hud"><div class="g-hearts"></div><div class="g-score"><b>0</b><span>pontos</span></div><button class="g-x" aria-label="Sair do jogo">✕</button></div>
      <div class="g-combo"></div><div class="g-power"></div>
      <div class="g-start"><div class="g-card"><div class="g-logo">🪙</div><h2>Chuva de Moedas</h2>
        <p>Arraste o cofrinho pra pegar <b>moedas</b> 🪙 e <b>joias</b> 💎.<br>Fuja dos <b>boletos</b> 🧾: cada um tira um coração.</p>
        <div class="g-tips"><span>🔥 Pegue seguidas = combo</span><span>🧲 Ímã puxa tudo</span><span>⚡ x2 pontos</span><span>🛡️ Escudo</span></div>
        <p class="g-best">Seu recorde: <b>${best}</b></p>
        <button class="g-go">Jogar!</button><p class="g-hint">No computador: setas ou mouse</p></div></div>`;
    document.body.appendChild(root);
    document.body.classList.add('gaming');
    const cv = root.querySelector('canvas'), ctx = cv.getContext('2d');
    const $ = (s) => root.querySelector(s);
    let W = 0, H = 0, dpr = 1;
    const resize = () => { dpr = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px'; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
    resize(); addEventListener('resize', resize);

    // estado
    const P = { x: 0, w: 74, tx: null, vx: 0 };
    let items = [], parts = [], floats = [], stars = [];
    let score = 0, lives = 3, combo = 0, maxCombo = 0, coins = 0, gems = 0, t = 0, spawnT = 0, running = false, over = false, shake = 0, flash = 0;
    let magnet = 0, dbl = 0, shield = 0, slow = 0, last = 0, keys = {};
    for (let i = 0; i < 60; i++) stars.push({ x: Math.random(), y: Math.random(), r: rnd(0.5, 1.8), s: rnd(0.2, 1) });
    P.x = W / 2;

    const hearts = () => { $('.g-hearts').innerHTML = [0, 1, 2].map((i) => `<i class="${i < lives ? '' : 'off'}">❤</i>`).join('') + (shield > 0 ? '<i class="sh">🛡️</i>' : ''); };
    const setScore = () => { $('.g-score b').textContent = score; };
    hearts();

    const level = () => 1 + t / 18; // fica mais rápido com o tempo
    const KINDS = [
      { k: 'coin', w: 60, pts: 10 }, { k: 'coin2', w: 16, pts: 25 }, { k: 'gem', w: 4, pts: 60 },
      { k: 'bill', w: 22 }, { k: 'bill2', w: 0 },
      { k: 'magnet', w: 1.6 }, { k: 'x2', w: 1.6 }, { k: 'shield', w: 1.2 }, { k: 'clock', w: 1 }, { k: 'heart', w: 0.6 },
    ];
    function spawn() {
      const lv = level();
      const ws = KINDS.map((k) => (k.k === 'bill' ? k.w * Math.min(2.2, 0.7 + lv * 0.25) : k.k === 'bill2' ? (lv > 2.2 ? 6 : 0) : k.k === 'heart' && lives >= 3 ? 0 : k.w));
      let r = Math.random() * ws.reduce((a, b) => a + b, 0), i = 0;
      while (r > ws[i]) r -= ws[i++];
      const kind = KINDS[i].k, size = kind === 'gem' ? 26 : kind.startsWith('bill') ? 30 : ['magnet', 'x2', 'shield', 'clock', 'heart'].includes(kind) ? 28 : kind === 'coin2' ? 24 : 20;
      const sp = rnd(150, 230) * (0.85 + lv * 0.2) * (kind === 'bill2' ? 1.35 : 1);
      items.push({ kind, x: rnd(size + 6, W - size - 6), y: -size, r: size, vy: sp, vx: kind === 'bill2' ? rnd(-60, 60) : 0, rot: rnd(0, 6), vr: rnd(-3, 3), wob: rnd(0, 6) });
      // às vezes uma chuva de moedas em fileira
      if (Math.random() < 0.06 * Math.min(2, lv)) { const x0 = rnd(60, W - 60); for (let k = 1; k <= 5; k++) items.push({ kind: 'coin', x: clamp(x0 + Math.sin(k) * 40, 30, W - 30), y: -20 - k * 46, r: 20, vy: sp, vx: 0, rot: 0, vr: 2, wob: k }); }
    }
    const burst = (x, y, col, n = 14, sp = 260) => { for (let i = 0; i < n; i++) { const a = rnd(0, Math.PI * 2), v = rnd(sp * 0.3, sp); parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 80, life: rnd(0.4, 0.8), max: 0.8, col, r: rnd(2, 4.5) }); } };
    const floatTxt = (x, y, txt, col = '#ffd84d', big = false) => floats.push({ x, y, txt, col, life: 0.9, big });
    const comboMul = () => (combo >= 30 ? 5 : combo >= 20 ? 4 : combo >= 10 ? 3 : combo >= 5 ? 2 : 1);
    function showCombo() {
      const m = comboMul(), el = $('.g-combo');
      el.innerHTML = combo >= 3 ? `<b>${combo}</b> combo${m > 1 ? ` <span>x${m}</span>` : ''}` : '';
      el.classList.remove('pop'); void el.offsetWidth; if (combo >= 3) el.classList.add('pop');
    }
    function showPower() {
      $('.g-power').innerHTML = [magnet > 0 && `🧲 ${Math.ceil(magnet)}s`, dbl > 0 && `⚡ x2 ${Math.ceil(dbl)}s`, slow > 0 && `⏳ ${Math.ceil(slow)}s`].filter(Boolean).map((s) => `<span>${s}</span>`).join('');
    }
    function catchIt(it) {
      const py = H - 96;
      if (it.kind.startsWith('coin') || it.kind === 'gem') {
        combo++; maxCombo = Math.max(maxCombo, combo);
        const base = it.kind === 'gem' ? 60 : it.kind === 'coin2' ? 25 : 10, pts = base * comboMul() * (dbl > 0 ? 2 : 1);
        score += pts; if (it.kind === 'gem') gems++; else coins++;
        burst(it.x, py, it.kind === 'gem' ? '#7dd3fc' : '#ffd84d', it.kind === 'gem' ? 22 : 10);
        floatTxt(it.x, py - 20, '+' + pts, it.kind === 'gem' ? '#7dd3fc' : '#ffd84d', pts >= 50);
        sfx('coin');
        if ([5, 10, 20, 30].includes(combo)) { floatTxt(W / 2, H * 0.38, `COMBO x${comboMul()}!`, '#ff9f43', true); flash = 0.25; sfx('level'); }
        showCombo();
      } else if (it.kind.startsWith('bill')) {
        if (shield > 0) { shield = 0; burst(it.x, py, '#60a5fa', 20); floatTxt(it.x, py - 20, 'bloqueado!', '#93c5fd'); sfx('tap'); hearts(); return; }
        lives--; combo = 0; showCombo(); shake = 0.35; flash = 0.3; burst(it.x, py, '#ef4444', 24, 320);
        floatTxt(it.x, py - 24, 'boleto! -1 ❤', '#ff7b7b', true); sfx('hit'); if (vibrate && navigator.vibrate) navigator.vibrate(120);
        hearts(); if (lives <= 0) end();
      } else {
        burst(it.x, py, '#c4b5fd', 18);
        if (it.kind === 'magnet') { magnet = 7; floatTxt(it.x, py - 20, 'ÍMÃ!', '#c4b5fd', true); }
        if (it.kind === 'x2') { dbl = 8; floatTxt(it.x, py - 20, 'PONTOS x2!', '#fde047', true); }
        if (it.kind === 'shield') { shield = 1; floatTxt(it.x, py - 20, 'ESCUDO!', '#93c5fd', true); hearts(); }
        if (it.kind === 'clock') { slow = 5; floatTxt(it.x, py - 20, 'CÂMERA LENTA', '#a7f3d0', true); }
        if (it.kind === 'heart') { lives = Math.min(3, lives + 1); floatTxt(it.x, py - 20, '+1 ❤', '#fb7185', true); hearts(); }
        sfx('chest'); showPower();
      }
    }
    function end() {
      if (over) return; over = true; running = false;
      const rec = score > best;
      setTimeout(() => {
        let reward = ''; try { reward = onEnd({ score, coins, gems, maxCombo }) || ''; } catch (e) { console.warn(e); }
        const box = document.createElement('div'); box.className = 'g-start g-end';
        box.innerHTML = `<div class="g-card"><div class="g-logo">${rec ? '🏆' : '💥'}</div><h2>${rec ? 'Novo recorde!' : 'Fim de jogo'}</h2>
          <div class="g-final"><b>${score}</b><span>pontos</span></div>
          <div class="g-tips"><span>🪙 ${coins} moedas</span><span>💎 ${gems} joias</span><span>🔥 maior combo ${maxCombo}</span></div>
          ${reward}
          <p class="g-best">${rec ? `Antes era ${best}.` : `Recorde: <b>${best}</b>. Faltaram ${best - score + 1}!`}</p>
          <button class="g-go" data-again>Jogar de novo</button><button class="g-out" data-out>Pegar prêmio e sair</button></div>`;
        root.appendChild(box);
        resultCb({ score, coins, gems, maxCombo, box });
      }, 700);
    }
    let resultCb = () => {};
    function reset() {
      items = []; parts = []; floats = []; score = 0; lives = 3; combo = 0; maxCombo = 0; coins = 0; gems = 0; t = 0; spawnT = 0;
      magnet = dbl = shield = slow = 0; over = false; P.x = W / 2; hearts(); setScore(); showCombo(); showPower();
    }
    function start() { root.querySelectorAll('.g-start').forEach((e) => e.remove()); reset(); running = true; last = performance.now(); sfx('tap'); }

    // controles
    const toX = (e) => { const p = e.touches ? e.touches[0] : e; return p.clientX; };
    const move = (e) => { if (!running) return; P.tx = toX(e); };
    cv.addEventListener('pointerdown', (e) => { move(e); cv.setPointerCapture?.(e.pointerId); });
    cv.addEventListener('pointermove', move);
    const kd = (e) => { keys[e.key] = true; if (e.key === 'Escape') quit(); if ((e.key === ' ' || e.key === 'Enter') && !running) { e.preventDefault(); const b = root.querySelector('.g-go'); b && b.click(); } };
    const ku = (e) => { keys[e.key] = false; };
    addEventListener('keydown', kd); addEventListener('keyup', ku);

    // desenho
    function drawCoin(x, y, r, rot, big) {
      const sx = Math.abs(Math.cos(rot)) * 0.75 + 0.25;
      ctx.save(); ctx.translate(x, y); ctx.scale(sx, 1);
      const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
      g.addColorStop(0, big ? '#fff3b0' : '#fff1a6'); g.addColorStop(0.55, big ? '#ffb020' : '#f5b82e'); g.addColorStop(1, '#b7791f');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(120,70,0,.55)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(120,70,0,.75)'; ctx.font = `900 ${r}px Baloo 2, system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('$', 0, 1);
      ctx.restore();
    }
    function drawGem(x, y, r, rot) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(rot) * 0.3);
      ctx.shadowColor = '#7dd3fc'; ctx.shadowBlur = 18;
      const g = ctx.createLinearGradient(0, -r, 0, r); g.addColorStop(0, '#e0f2fe'); g.addColorStop(0.5, '#38bdf8'); g.addColorStop(1, '#6366f1');
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(r * 0.85, -r * 0.2); ctx.lineTo(0, r); ctx.lineTo(-r * 0.85, -r * 0.2); ctx.closePath(); ctx.fill();
      ctx.shadowBlur = 0; ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-r * 0.85, -r * 0.2); ctx.lineTo(r * 0.85, -r * 0.2); ctx.moveTo(0, -r); ctx.lineTo(-r * 0.3, -r * 0.2); ctx.lineTo(0, r); ctx.lineTo(r * 0.3, -r * 0.2); ctx.closePath(); ctx.stroke();
      ctx.restore();
    }
    function drawBill(x, y, r, rot, fast) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(rot) * 0.35);
      ctx.shadowColor = 'rgba(239,68,68,.6)'; ctx.shadowBlur = 14;
      ctx.fillStyle = fast ? '#ffe4e6' : '#fff'; const w = r * 1.5, h = r * 1.9;
      ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2, w, h, 4); ctx.fill(); ctx.shadowBlur = 0;
      ctx.fillStyle = '#ef4444'; ctx.fillRect(-w / 2, -h / 2, w, h * 0.24);
      ctx.fillStyle = '#fff'; ctx.font = `800 ${r * 0.42}px Inter, system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(fast ? 'JUROS' : 'BOLETO', 0, -h / 2 + h * 0.12);
      ctx.fillStyle = '#cbd5e1'; for (let i = 0; i < 3; i++) ctx.fillRect(-w / 2 + 5, -h * 0.12 + i * h * 0.17, w - 10 - (i === 2 ? 10 : 0), 3);
      ctx.fillStyle = '#1f2937'; for (let i = 0; i < 9; i++) ctx.fillRect(-w / 2 + 5 + i * (w - 10) / 9, h / 2 - 9, (i % 3 ? 1.2 : 2.4), 6);
      ctx.restore();
    }
    function drawPower(x, y, r, kind, t2) {
      ctx.save(); ctx.translate(x, y);
      const col = { magnet: '#a78bfa', x2: '#facc15', shield: '#60a5fa', clock: '#34d399', heart: '#fb7185' }[kind];
      ctx.shadowColor = col; ctx.shadowBlur = 20 + Math.sin(t2 * 8) * 6;
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0; ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.beginPath(); ctx.arc(-r * 0.3, -r * 0.35, r * 0.45, 0, Math.PI * 2); ctx.fill();
      ctx.font = `${r * 1.05}px system-ui, Apple Color Emoji, Segoe UI Emoji`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText({ magnet: '🧲', x2: '⚡', shield: '🛡️', clock: '⏳', heart: '❤️' }[kind], 0, 2);
      ctx.restore();
    }
    function drawPlayer() {
      const x = P.x, y = H - 70, w = P.w;
      ctx.save(); ctx.translate(x, y); ctx.rotate(clamp(P.vx / 4000, -0.25, 0.25));
      // ímã
      if (magnet > 0) { ctx.strokeStyle = `rgba(167,139,250,${0.35 + Math.sin(t * 10) * 0.15})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, -10, 120 + Math.sin(t * 6) * 8, Math.PI, 0); ctx.stroke(); }
      if (shield > 0) { ctx.strokeStyle = 'rgba(96,165,250,.85)'; ctx.lineWidth = 4; ctx.shadowColor = '#60a5fa'; ctx.shadowBlur = 16; ctx.beginPath(); ctx.arc(0, -18, w * 0.78, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke(); ctx.shadowBlur = 0; }
      // herói atrás do cofre
      ctx.fillStyle = skin; ctx.beginPath(); ctx.roundRect(-16, -62, 32, 34, 12); ctx.fill();
      ctx.fillStyle = pele; ctx.beginPath(); ctx.arc(0, -72, 15, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1d2030'; ctx.beginPath(); ctx.arc(0, -76, 15.5, Math.PI, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-5, -70, 3, 0, 7); ctx.arc(5, -70, 3, 0, 7); ctx.fill();
      ctx.fillStyle = '#1d2030'; ctx.beginPath(); ctx.arc(-5, -70, 1.6, 0, 7); ctx.arc(5, -70, 1.6, 0, 7); ctx.fill();
      // cofrinho/cesto dourado
      const g = ctx.createLinearGradient(0, -34, 0, 10); g.addColorStop(0, '#ffe08a'); g.addColorStop(1, '#c98a10');
      ctx.fillStyle = g; ctx.shadowColor = 'rgba(245,184,46,.6)'; ctx.shadowBlur = 18;
      ctx.beginPath(); ctx.moveTo(-w / 2, -30); ctx.lineTo(w / 2, -30); ctx.lineTo(w / 2 - 10, 8); ctx.quadraticCurveTo(0, 16, -w / 2 + 10, 8); ctx.closePath(); ctx.fill();
      ctx.shadowBlur = 0; ctx.fillStyle = '#7c4a03'; ctx.fillRect(-w / 2 - 3, -34, w + 6, 7);
      ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(-w / 2 + 8, -24, 6, 22);
      ctx.restore();
    }

    let raf;
    function frame(now) {
      raf = requestAnimationFrame(frame);
      let dt = Math.min(0.033, (now - last) / 1000 || 0); last = now;
      const slowK = slow > 0 ? 0.5 : 1;
      if (running) {
        t += dt;
        // controle
        const kdir = (keys.ArrowRight || keys.d ? 1 : 0) - (keys.ArrowLeft || keys.a ? 1 : 0);
        if (kdir) P.tx = clamp((P.tx ?? P.x) + kdir * 900 * dt, 0, W);
        const tx = P.tx ?? P.x, nx = P.x + (tx - P.x) * Math.min(1, dt * 18);
        P.vx = (nx - P.x) / Math.max(dt, 0.001); P.x = clamp(nx, P.w / 2, W - P.w / 2);
        // spawn
        spawnT -= dt; if (spawnT <= 0) { spawn(); spawnT = Math.max(0.2, 0.55 - level() * 0.05) * rnd(0.7, 1.2); }
        magnet = Math.max(0, magnet - dt); dbl = Math.max(0, dbl - dt); slow = Math.max(0, slow - dt);
        if (Math.floor((magnet + dbl + slow) * 2) !== Math.floor((magnet + dbl + slow + dt) * 2)) showPower();
        const py = H - 96;
        items.forEach((it) => {
          it.y += it.vy * dt * slowK; it.x += it.vx * dt * slowK; it.rot += it.vr * dt * 2 + dt * 3;
          if (it.x < it.r || it.x > W - it.r) it.vx *= -1;
          if (magnet > 0 && !it.kind.startsWith('bill')) { const dx = P.x - it.x, dy = py - it.y, d = Math.hypot(dx, dy); if (d < 260) { it.x += dx / d * 520 * dt; it.y += dy / d * 520 * dt; } }
          if (!it.done && it.y > py - 34 && it.y < py + 20 && Math.abs(it.x - P.x) < P.w / 2 + it.r * 0.6) { it.done = true; catchIt(it); }
          if (!it.done && it.y > H + 40) { it.done = true; if (it.kind.startsWith('coin') || it.kind === 'gem') { if (combo >= 5) floatTxt(it.x, H - 30, 'combo perdido', '#94a3b8'); combo = 0; showCombo(); } }
        });
        items = items.filter((it) => !it.done);
        setScore();
      }
      parts.forEach((p) => { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 600 * dt; p.life -= dt; });
      parts = parts.filter((p) => p.life > 0);
      floats.forEach((f) => { f.y -= 60 * dt; f.life -= dt; });
      floats = floats.filter((f) => f.life > 0);
      shake = Math.max(0, shake - dt); flash = Math.max(0, flash - dt);

      // render
      ctx.save();
      if (shake > 0) ctx.translate(rnd(-8, 8) * shake * 3, rnd(-8, 8) * shake * 3);
      const bg = ctx.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#0b1530'); bg.addColorStop(0.6, '#1a2b5c'); bg.addColorStop(1, '#2b1a4a');
      ctx.fillStyle = bg; ctx.fillRect(-20, -20, W + 40, H + 40);
      stars.forEach((s) => { const y = ((s.y * H + t * 20 * s.s) % H); ctx.fillStyle = `rgba(255,255,255,${0.25 + s.s * 0.5})`; ctx.beginPath(); ctx.arc(s.x * W, y, s.r, 0, 7); ctx.fill(); });
      // chão
      ctx.fillStyle = '#16264f'; ctx.beginPath(); ctx.ellipse(W / 2, H + 40, W * 0.8, 90, 0, 0, Math.PI * 2); ctx.fill();
      items.forEach((it) => {
        if (it.kind === 'coin' || it.kind === 'coin2') drawCoin(it.x, it.y, it.r, it.rot, it.kind === 'coin2');
        else if (it.kind === 'gem') drawGem(it.x, it.y, it.r, it.rot);
        else if (it.kind.startsWith('bill')) drawBill(it.x, it.y, it.r, it.rot, it.kind === 'bill2');
        else drawPower(it.x, it.y, it.r, it.kind, t);
      });
      drawPlayer();
      parts.forEach((p) => { ctx.globalAlpha = Math.max(0, p.life / p.max); ctx.fillStyle = p.col; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill(); });
      ctx.globalAlpha = 1;
      floats.forEach((f) => { ctx.globalAlpha = Math.min(1, f.life * 2); ctx.fillStyle = f.col; ctx.font = `900 ${f.big ? 30 : 20}px Baloo 2, system-ui`; ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.strokeText(f.txt, f.x, f.y); ctx.fillText(f.txt, f.x, f.y); });
      ctx.globalAlpha = 1;
      if (dbl > 0) { ctx.strokeStyle = `rgba(250,204,21,${0.25 + Math.sin(t * 8) * 0.1})`; ctx.lineWidth = 8; ctx.strokeRect(4, 4, W - 8, H - 8); }
      if (flash > 0) { ctx.fillStyle = `rgba(255,255,255,${flash * 0.6})`; ctx.fillRect(0, 0, W, H); }
      ctx.restore();
    }
    raf = requestAnimationFrame(frame);

    resultCb = (r) => {
      if (r.score > best) best = r.score;
      r.box.querySelector('[data-again]').addEventListener('click', start);
      r.box.querySelector('[data-out]').addEventListener('click', quit);
    };
    function quit() {
      cancelAnimationFrame(raf); removeEventListener('resize', resize); removeEventListener('keydown', kd); removeEventListener('keyup', ku);
      document.body.classList.remove('gaming'); root.remove();
      running = false;
      resolve({ best });
    }
    $('.g-x').addEventListener('click', quit);
    $('.g-go').addEventListener('click', start);
  });
}
