// Minha Grana — mais minijogos: Voo do Cofrinho, Torre de Moedas, Quebra-Dívidas.
// Todos usam a mesma "casca" (tela inicial, placar, fim de jogo, partículas). Canvas 2D, sem dependências.
// runGame(key, { best, sfx, onEnd, skin, pele }) -> Promise<{ best }>

const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pick = (a) => a[Math.floor(Math.random() * a.length)];

function coin(ctx, x, y, r, rot = 0) {
  const sx = Math.abs(Math.cos(rot)) * 0.7 + 0.3;
  ctx.save(); ctx.translate(x, y); ctx.scale(sx, 1);
  const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
  g.addColorStop(0, '#fff1a6'); g.addColorStop(0.55, '#f5b82e'); g.addColorStop(1, '#b7791f');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(120,70,0,.5)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, 0, r * 0.7, 0, 7); ctx.stroke();
  ctx.fillStyle = 'rgba(120,70,0,.75)'; ctx.font = `900 ${r}px Baloo 2, system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('$', 0, 1);
  ctx.restore();
}
function sky(ctx, W, H, t, stars, top = '#0b1530', mid = '#1a2b5c', bot = '#2b1a4a') {
  const bg = ctx.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, top); bg.addColorStop(0.6, mid); bg.addColorStop(1, bot);
  ctx.fillStyle = bg; ctx.fillRect(-20, -20, W + 40, H + 40);
  stars.forEach((s) => { ctx.fillStyle = `rgba(255,255,255,${0.2 + s.s * 0.5})`; ctx.beginPath(); ctx.arc(s.x * W, (s.y * H + t * 12 * s.s) % H, s.r, 0, 7); ctx.fill(); });
}
function heroFace(ctx, x, y, s, skin, pele) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.fillStyle = skin; ctx.beginPath(); ctx.roundRect(-14, 4, 28, 26, 10); ctx.fill();
  ctx.fillStyle = pele; ctx.beginPath(); ctx.arc(0, -6, 14, 0, 7); ctx.fill();
  ctx.fillStyle = '#1d2030'; ctx.beginPath(); ctx.arc(0, -10, 14.5, Math.PI, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-5, -5, 3, 0, 7); ctx.arc(5, -5, 3, 0, 7); ctx.fill();
  ctx.fillStyle = '#1d2030'; ctx.beginPath(); ctx.arc(-4, -5, 1.5, 0, 7); ctx.arc(6, -5, 1.5, 0, 7); ctx.fill();
  ctx.restore();
}

// ---------------- Voo do Cofrinho ----------------
const VOO = {
  title: 'Voo do Cofrinho', emoji: '🐷', unit: 20,
  intro: 'Toque (ou espaço) pra dar impulso. Passe entre as <b>dívidas</b> e pegue as moedas no caminho.',
  tips: ['👆 Toque = sobe', '🪙 Moeda = +5', '🧱 Cada dívida passada = +10', '⚡ Fica mais rápido'],
  make(api) {
    const { W, H } = api;
    const NAMES = ['JUROS', 'CHEQUE ESP.', 'FATURA', 'BOLETO', 'EMPRÉSTIMO', 'ROTATIVO'];
    const s = { y: H * 0.45, vy: 0, x: Math.min(W * 0.28, 160), pipes: [], coins: [], t: 0, next: 0.6, passed: 0, started: false, rot: 0 };
    const speed = () => Math.min(360, 190 + s.passed * 6);
    const gap = () => Math.max(Math.min(H * 0.24, 175), 150 - s.passed * 1.2 + 25);
    const flap = () => { s.started = true; s.vy = -Math.max(420, H * 0.62); api.sfx('tap'); api.burst(s.x - 18, s.y + 10, '#ffd84d', 5, 120); };
    return {
      press: flap,
      update(dt) {
        s.t += dt;
        if (!s.started) { s.y = H * 0.45 + Math.sin(s.t * 3) * 10; return; }
        s.vy += Math.max(1300, H * 1.9) * dt; s.y += s.vy * dt; s.rot = clamp(s.vy / 900, -0.5, 1.1);
        s.next -= dt;
        if (s.next <= 0) {
          const g = gap(), cy = rnd(H * 0.2 + g / 2, H * 0.86 - g / 2);
          s.pipes.push({ x: W + 40, w: 72, cy, g, name: pick(NAMES), scored: false });
          for (let i = 0; i < 3; i++) s.coins.push({ x: W + 40 + 36, y: cy + (i - 1) * 28, r: 11, rot: rnd(0, 6), got: false });
          s.next = clamp(1.55 - s.passed * 0.012, 1.05, 1.55) * (300 / speed()) * 0.95 + 0.5;
        }
        const v = speed() * dt;
        s.pipes.forEach((p) => { p.x -= v; if (!p.scored && p.x + p.w < s.x) { p.scored = true; s.passed++; api.add(10, s.x, s.y - 30); } });
        s.coins.forEach((c) => { c.x -= v; c.rot += dt * 5; if (!c.got && Math.hypot(c.x - s.x, c.y - s.y) < 26) { c.got = true; api.add(5, s.x, s.y - 30, '#ffd84d'); api.sfx('coin'); api.burst(s.x, s.y, '#ffd84d', 8); api.combo(); } });
        s.pipes = s.pipes.filter((p) => p.x > -100); s.coins = s.coins.filter((c) => c.x > -40 && !c.got);
        // colisão
        const r = 17;
        if (s.y > H - 30 || s.y < -40) return api.die(s.x, s.y);
        for (const p of s.pipes) if (s.x + r > p.x && s.x - r < p.x + p.w && (s.y - r < p.cy - p.g / 2 || s.y + r > p.cy + p.g / 2)) return api.die(s.x, s.y);
      },
      draw(ctx, t) {
        sky(ctx, W, H, t, api.stars, '#0d1b3d', '#23407a', '#3b2a6a');
        // morros
        ctx.fillStyle = '#16264f'; for (let i = 0; i < 4; i++) { const x = ((i * 320 - s.t * 30) % (W + 320) + W + 320) % (W + 320) - 160; ctx.beginPath(); ctx.ellipse(x, H, 220, 90, 0, Math.PI, 0); ctx.fill(); }
        s.pipes.forEach((p) => {
          [[0, p.cy - p.g / 2, true], [p.cy + p.g / 2, H, false]].forEach(([y0, y1, top]) => {
            const g = ctx.createLinearGradient(p.x, 0, p.x + p.w, 0); g.addColorStop(0, '#b91c1c'); g.addColorStop(0.5, '#ef4444'); g.addColorStop(1, '#991b1b');
            ctx.fillStyle = g; ctx.fillRect(p.x, y0, p.w, y1 - y0);
            ctx.fillStyle = '#7f1d1d'; ctx.fillRect(p.x - 5, top ? y1 - 18 : y0, p.w + 10, 18);
            ctx.save(); ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.font = '800 12px Inter, system-ui'; ctx.textAlign = 'center';
            ctx.translate(p.x + p.w / 2, top ? y1 - 40 : y0 + 40); ctx.rotate(-Math.PI / 2); ctx.fillText(p.name, 0, 4); ctx.restore();
          });
        });
        s.coins.forEach((c) => coin(ctx, c.x, c.y, c.r, c.rot));
        // cofrinho voador
        ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.rot);
        const wing = Math.sin(t * 22) * 0.6;
        ctx.fillStyle = '#fbcfe8'; ctx.beginPath(); ctx.ellipse(-4, -14, 12, 6 + wing * 6, -0.4, 0, 7); ctx.fill();
        const g = ctx.createRadialGradient(-6, -6, 3, 0, 0, 22); g.addColorStop(0, '#ffd1e8'); g.addColorStop(1, '#f472b6');
        ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, 22, 17, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#ec4899'; ctx.beginPath(); ctx.ellipse(20, 2, 6, 7, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#9d174d'; ctx.beginPath(); ctx.arc(19, 0, 1.3, 0, 7); ctx.arc(21.5, 4, 1.3, 0, 7); ctx.fill();
        ctx.fillStyle = '#1d2030'; ctx.beginPath(); ctx.arc(9, -5, 2.6, 0, 7); ctx.fill();
        ctx.fillStyle = '#9d174d'; ctx.fillRect(-6, -17, 10, 3);
        ctx.fillStyle = '#f472b6'; [[-12, 14], [8, 14]].forEach(([x, y]) => ctx.fillRect(x, y, 5, 6));
        ctx.restore();
        if (!s.started) api.hint('Toque pra voar!');
      },
    };
  },
};

// ---------------- Torre de Moedas ----------------
const TORRE = {
  title: 'Torre de Moedas', emoji: '🏛️', unit: 12,
  intro: 'A moeda vai e volta. Toque pra soltar <b>bem em cima</b> da pilha. O que sobrar pra fora cai. Quanto mais alto, mais rápido.',
  tips: ['🎯 Encaixe perfeito = bônus', '🔥 3 perfeitos = moeda cresce', '📏 Fica mais estreito', '⚡ Fica mais rápido'],
  make(api) {
    const { W, H } = api;
    const BH = 26, base = Math.min(220, W * 0.55);
    const s = { stack: [{ x: W / 2 - base / 2, w: base }], cur: null, dir: 1, cam: 0, camT: 0, fall: [], perfect: 0, t: 0, dead: false };
    const topY = (i) => H - 120 - i * BH;
    const spawn = () => { const last = s.stack[s.stack.length - 1], lv = s.stack.length; s.dir = lv % 2 ? 1 : -1; s.cur = { x: s.dir > 0 ? -last.w : W, w: last.w, v: Math.min(560, 190 + lv * 9) }; };
    spawn();
    const hue = (i) => `hsl(${(42 + i * 7) % 360} 90% ${58 - (i % 2) * 6}%)`;
    return {
      press() {
        if (!s.cur || s.dead) return;
        const last = s.stack[s.stack.length - 1], c = s.cur;
        const l = Math.max(c.x, last.x), r = Math.min(c.x + c.w, last.x + last.w), w = r - l;
        if (w <= 0) { s.fall.push({ x: c.x, y: topY(s.stack.length), w: c.w, vy: 0, i: s.stack.length }); s.cur = null; s.dead = true; return setTimeout(() => api.die(W / 2, topY(s.stack.length)), 500); }
        const perfect = Math.abs(c.x - last.x) < 6;
        if (perfect) {
          s.perfect++; const grow = s.perfect >= 3 ? Math.min(12, base - last.w) : 0;
          s.stack.push({ x: last.x - grow / 2, w: last.w + grow }); api.add(20 + s.perfect * 5, W / 2, topY(s.stack.length) - 30 + s.cam, '#7dd3fc');
          api.floatBig(s.perfect >= 3 ? 'PERFEITO! +largura' : 'PERFEITO!', '#7dd3fc'); api.sfx('level'); api.burst(W / 2, topY(s.stack.length - 1) + s.cam, '#7dd3fc', 18);
        } else {
          s.perfect = 0;
          s.stack.push({ x: l, w });
          const cutX = c.x < last.x ? c.x : r, cutW = c.w - w;
          s.fall.push({ x: cutX, y: topY(s.stack.length - 1), w: cutW, vy: 0, i: s.stack.length - 1, vr: (c.x < last.x ? -1 : 1) * 2, rot: 0 });
          api.add(10, W / 2, topY(s.stack.length) - 30 + s.cam); api.sfx('coin');
        }
        api.combo();
        if (s.stack.length > 6) s.camT = (s.stack.length - 6) * BH;
        spawn();
      },
      update(dt) {
        s.t += dt; s.cam += (s.camT - s.cam) * Math.min(1, dt * 6);
        if (s.cur) { s.cur.x += s.cur.v * s.dir * dt; if (s.cur.x + s.cur.w > W + 10 && s.dir > 0) s.dir = -1; if (s.cur.x < -10 && s.dir < 0) s.dir = 1; }
        s.fall.forEach((f) => { f.vy += 1400 * dt; f.y += f.vy * dt; f.rot = (f.rot || 0) + (f.vr || 0) * dt; });
        s.fall = s.fall.filter((f) => f.y < H + s.cam + 200);
      },
      draw(ctx, t) {
        const lv = s.stack.length;
        sky(ctx, W, H, t, api.stars, `hsl(${225 - Math.min(lv, 60)} 55% 12%)`, `hsl(${230 - Math.min(lv * 1.5, 80)} 45% 24%)`, '#3b2a6a');
        ctx.save(); ctx.translate(0, s.cam);
        // chão
        ctx.fillStyle = '#16264f'; ctx.fillRect(0, H - 120 + BH, W, 400);
        const slab = (x, y, w, i, a = 1) => {
          ctx.globalAlpha = a;
          ctx.fillStyle = '#9a6b10'; ctx.beginPath(); ctx.roundRect(x, y + 6, w, BH - 6, 6); ctx.fill();
          const g = ctx.createLinearGradient(0, y, 0, y + BH); g.addColorStop(0, '#fff3b0'); g.addColorStop(0.5, hue(i)); g.addColorStop(1, '#b7791f');
          ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(x, y, w, BH - 6, 7); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(x + 6, y + 4, Math.max(0, w - 12), 3);
          ctx.globalAlpha = 1;
        };
        s.stack.forEach((b, i) => slab(b.x, topY(i), b.w, i));
        if (s.cur) slab(s.cur.x, topY(s.stack.length), s.cur.w, s.stack.length);
        s.fall.forEach((f) => { ctx.save(); ctx.translate(f.x + f.w / 2, f.y + BH / 2); ctx.rotate(f.rot || 0); slab(-f.w / 2, -BH / 2, f.w, f.i, 0.9); ctx.restore(); });
        ctx.restore();
        ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.font = '800 14px Inter, system-ui'; ctx.textAlign = 'center';
        ctx.fillText(`${lv - 1} andares`, W / 2, H - 30);
        if (lv === 1) api.hint('Toque pra soltar a moeda!');
      },
    };
  },
};

// ---------------- Quebra-Dívidas ----------------
const QUEBRA = {
  title: 'Quebra-Dívidas', emoji: '🧱', unit: 30,
  intro: 'Arraste a barra pra rebater a bolinha e <b>quebrar as dívidas</b>. Pegue as moedas que caem. Limpou tudo? Próxima fase.',
  tips: ['💥 Tijolo escuro = mais forte', '🪙 Moeda caindo = +25', '🟩 Verde = barra maior', '❤ 3 vidas'],
  make(api) {
    const { W, H } = api;
    const s = { pw: Math.min(130, W * 0.3), px: W / 2, balls: [], bricks: [], drops: [], wave: 0, lives: 3, wide: 0, stuck: true, t: 0 };
    const LBL = ['Juros', 'Fatura', 'Boleto', 'Multa', 'Taxa', 'Parcela', 'Serasa'];
    const COLS = ['#f97316', '#ef4444', '#a855f7'];
    const top = 120;
    function wave() {
      s.wave++; s.bricks = [];
      const cols = W < 500 ? 6 : 9, rows = Math.min(8, 3 + s.wave), gap = 6, bw = (Math.min(W, 720) - 24 - gap * (cols - 1)) / cols, x0 = (W - (bw * cols + gap * (cols - 1))) / 2;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        if (s.wave > 1 && Math.random() < 0.12) continue;
        const hp = Math.min(3, 1 + Math.floor(Math.random() * Math.min(3, 1 + s.wave * 0.6)) + (r < s.wave - 2 ? 1 : 0));
        s.bricks.push({ x: x0 + c * (bw + gap), y: top + r * 30, w: bw, h: 24, hp, max: hp, lbl: pick(LBL) });
      }
      s.stuck = true; s.balls = [{ x: s.px, y: H - 92, vx: 0, vy: 0 }];
    }
    wave();
    const sp = () => Math.min(820, 430 + s.wave * 45);
    const launch = () => { if (!s.stuck) return; s.stuck = false; const a = rnd(-0.5, 0.5); s.balls.forEach((b) => { b.vx = Math.sin(a) * sp(); b.vy = -Math.cos(a) * sp(); }); api.sfx('tap'); };
    return {
      press: launch,
      move(x) { s.px = clamp(x, s.pw / 2, W - s.pw / 2); },
      keys(dir, dt) { s.px = clamp(s.px + dir * 700 * dt, s.pw / 2, W - s.pw / 2); },
      update(dt) {
        s.t += dt; s.wide = Math.max(0, s.wide - dt);
        const pw = s.pw * (s.wide > 0 ? 1.5 : 1), py = H - 70;
        s.balls.forEach((b) => {
          if (s.stuck) { b.x = s.px; b.y = py - 14; return; }
          const steps = 3;
          for (let k = 0; k < steps; k++) {
            b.x += b.vx * dt / steps; b.y += b.vy * dt / steps;
            if (b.x < 8) { b.x = 8; b.vx = Math.abs(b.vx); } if (b.x > W - 8) { b.x = W - 8; b.vx = -Math.abs(b.vx); }
            if (b.y < 70) { b.y = 70; b.vy = Math.abs(b.vy); }
            if (b.vy > 0 && b.y > py - 8 && b.y < py + 10 && Math.abs(b.x - s.px) < pw / 2 + 6) {
              const off = (b.x - s.px) / (pw / 2), a = off * 1.05, v = sp();
              b.vx = Math.sin(a) * v; b.vy = -Math.abs(Math.cos(a) * v); b.y = py - 9; api.sfx('tap');
            }
            for (const br of s.bricks) {
              if (br.hp <= 0) continue;
              if (b.x > br.x - 7 && b.x < br.x + br.w + 7 && b.y > br.y - 7 && b.y < br.y + br.h + 7) {
                const ox = Math.min(b.x - (br.x - 7), br.x + br.w + 7 - b.x), oy = Math.min(b.y - (br.y - 7), br.y + br.h + 7 - b.y);
                if (ox < oy) b.vx *= -1; else b.vy *= -1;
                br.hp--; api.combo();
                if (br.hp <= 0) {
                  api.add(10 * br.max, br.x + br.w / 2, br.y, '#ffd84d'); api.burst(br.x + br.w / 2, br.y + 12, COLS[br.max - 1], 14); api.sfx('hit');
                  if (Math.random() < 0.22) s.drops.push({ x: br.x + br.w / 2, y: br.y, k: Math.random() < 0.8 ? 'coin' : 'wide', rot: 0 });
                } else api.sfx('coin');
                break;
              }
            }
          }
        });
        s.balls = s.balls.filter((b) => b.y < H + 20);
        if (!s.balls.length) { s.lives--; api.lives(s.lives); api.shake(); api.sfx('hit'); if (s.lives <= 0) return api.die(s.px, py); s.stuck = true; s.balls = [{ x: s.px, y: py - 14, vx: 0, vy: 0 }]; }
        s.drops.forEach((d) => { d.y += 200 * dt; d.rot += dt * 5; if (!d.got && d.y > py - 14 && d.y < py + 12 && Math.abs(d.x - s.px) < pw / 2 + 10) { d.got = true; if (d.k === 'coin') { api.add(25, d.x, py - 30, '#ffd84d'); api.sfx('coin'); } else { s.wide = 10; api.floatBig('BARRA MAIOR!', '#4ade80'); api.sfx('chest'); } } });
        s.drops = s.drops.filter((d) => !d.got && d.y < H + 20);
        if (!s.bricks.some((b) => b.hp > 0)) { api.add(100 * s.wave, W / 2, H / 2, '#7dd3fc'); api.floatBig(`FASE ${s.wave + 1}!`, '#7dd3fc'); api.sfx('level'); wave(); }
      },
      draw(ctx, t) {
        sky(ctx, W, H, t, api.stars, '#0b1530', '#172a55', '#1d1640');
        s.bricks.forEach((br) => {
          if (br.hp <= 0) return;
          const c = COLS[br.hp - 1];
          ctx.fillStyle = c; ctx.beginPath(); ctx.roundRect(br.x, br.y, br.w, br.h, 6); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.fillRect(br.x + 4, br.y + 3, br.w - 8, 4);
          if (br.hp < br.max) { ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(br.x + br.w * 0.3, br.y); ctx.lineTo(br.x + br.w * 0.45, br.y + br.h * 0.6); ctx.lineTo(br.x + br.w * 0.6, br.y + br.h); ctx.stroke(); }
          if (br.w > 46) { ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.font = '700 10.5px Inter, system-ui'; ctx.textAlign = 'center'; ctx.fillText(br.lbl, br.x + br.w / 2, br.y + 16); }
        });
        s.drops.forEach((d) => { if (d.k === 'coin') coin(ctx, d.x, d.y, 11, d.rot); else { ctx.fillStyle = '#4ade80'; ctx.beginPath(); ctx.roundRect(d.x - 16, d.y - 7, 32, 14, 7); ctx.fill(); ctx.fillStyle = '#052e16'; ctx.font = '900 11px Inter'; ctx.textAlign = 'center'; ctx.fillText('↔', d.x, d.y + 4); } });
        const pw = s.pw * (s.wide > 0 ? 1.5 : 1), py = H - 70;
        const g = ctx.createLinearGradient(0, py - 6, 0, py + 10); g.addColorStop(0, '#ffe08a'); g.addColorStop(1, '#c98a10');
        ctx.fillStyle = g; ctx.shadowColor = 'rgba(245,184,46,.6)'; ctx.shadowBlur = 16; ctx.beginPath(); ctx.roundRect(s.px - pw / 2, py - 6, pw, 14, 7); ctx.fill(); ctx.shadowBlur = 0;
        s.balls.forEach((b) => { ctx.fillStyle = '#fff'; ctx.shadowColor = '#7dd3fc'; ctx.shadowBlur = 14; ctx.beginPath(); ctx.arc(b.x, b.y, 7, 0, 7); ctx.fill(); ctx.shadowBlur = 0; });
        ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.font = '800 13px Inter, system-ui'; ctx.textAlign = 'center'; ctx.fillText(`Fase ${s.wave}`, W / 2, H - 26);
        if (s.stuck) api.hint('Toque pra lançar a bolinha');
      },
    };
  },
};


// ---------------- Rolê na Praia (prévia) ----------------
// Cidade de praia vista de cima: o herói anda pelas ruas, pode entrar num carro, faz entregas contra o tempo e foge dos fiscais.
const CIDADE = {
  title: 'Rolê na Praia', emoji: '🌴', unit: 40, lives: 3,
  intro: 'Cidade de praia, sol e palmeira. Ande pela orla, pegue a <b>encomenda 📦</b> e leve até a <b>casa 🏠</b> antes do tempo acabar. Ache um carro e entre pra ir mais rápido. Fuja dos <b>fiscais</b>!',
  tips: ['👆 Segure o dedo = anda pra lá', '🚗 Perto do carro = Entrar', '📦→🏠 = +100 e +15s', '🚨 Fiscal = perde ❤'],
  make(api) {
    const { W, H } = api;
    const C = 320, R = 96, HB = R / 2; // tamanho do quarteirão e da rua
    const hash = (a, b) => { let h = (a * 374761393 + b * 668265263) ^ 0x5bd1e995; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
    const md = (v) => ((v % C) + C) % C;
    const SAND = 2 * C + HB, SEA = SAND + 300;
    const solid = (x, y) => { if (y > SAND) return y > SEA; const a = md(x), b = md(y); return a > HB && a < C - HB && b > HB && b < C - HB; };
    const hitAt = (x, y, r) => solid(x - r, y - r) || solid(x + r, y - r) || solid(x - r, y + r) || solid(x + r, y + r);
    const roadPt = (cx, cy, dmin, dmax) => { for (let i = 0; i < 40; i++) { const a = rnd(0, 7), d = rnd(dmin, dmax); let x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d; if (Math.random() < 0.5) x = Math.round(x / C) * C + rnd(-20, 20); else y = Math.round(y / C) * C + rnd(-20, 20); if (!hitAt(x, y, 16)) return { x, y }; } return { x: cx, y: cy }; };
    const COLS = ['#ff6fa8', '#2ec4b6', '#ffb36b', '#9b8cff', '#5ee0a0', '#ff8f6b', '#4cc9f0', '#ffd166'];
    const s = { x: 0, y: 2 * C, a: 0, v: 0, car: null, cars: [], coins: [], cops: [], time: 45, dels: 0, has: false, tgt: null, ptr: null, inv: 0, t: 0, walk: 0, btn: null };
    for (let i = 0; i < 6; i++) { const p = roadPt(0, 2 * C, 80, 900); s.cars.push({ x: p.x, y: p.y, a: Math.round(rnd(0, 4)) * Math.PI / 2, col: pick(['#ef4444', '#3b82f6', '#22c55e', '#f5b82e', '#e5e7eb']) }); }
    const newTarget = () => { s.tgt = roadPt(s.x, s.y, 550, 1100); };
    newTarget();

    const palmTree = (x, y, t, seed) => {
      ctx_.fillStyle = 'rgba(0,0,0,.2)'; ctx_.beginPath(); ctx_.ellipse(x + 14, y + 16, 28, 14, 0.4, 0, 7); ctx_.fill();
      for (let k = 0; k < 7; k++) { const a = k * 0.9 + seed + Math.sin(t * 1.5 + k) * 0.06; ctx_.fillStyle = k % 2 ? '#1f9d55' : '#2fbf6b'; ctx_.beginPath(); ctx_.ellipse(x + Math.cos(a) * 16, y + Math.sin(a) * 16, 20, 6, a, 0, 7); ctx_.fill(); }
      ctx_.fillStyle = '#8b5a2b'; ctx_.beginPath(); ctx_.arc(x, y, 6, 0, 7); ctx_.fill();
    };
    let ctx_ = null;
    const lose = () => { if (s.inv > 0) return; s.inv = 1.6; api.lives(--s.lv); api.shake(); api.sfx('hit'); s.time = Math.max(0, s.time - 5); api.floatBig('-5s', '#ef4444'); if (s.lv <= 0) api.die(W / 2, H / 2); };
    s.lv = 3;
    const toggleCar = () => {
      if (s.car) { const c = s.car; c.x = s.x; c.y = s.y; c.a = s.a; s.cars.push(c); s.car = null; s.v = 0; const p = [[0, 34], [0, -34], [34, 0], [-34, 0]].find(([dx, dy]) => !hitAt(s.x + dx, s.y + dy, 10)) || [0, 0]; s.x += p[0]; s.y += p[1]; api.sfx('tap'); return; }
      const c = s.cars.find((c) => Math.hypot(c.x - s.x, c.y - s.y) < 60); if (!c) return;
      s.cars = s.cars.filter((k) => k !== c); s.car = c; s.x = c.x; s.y = c.y; s.a = c.a; api.sfx('chest'); api.floatBig('PARTIU! 🚗', '#7dd3fc');
    };
    return {
      pointer(x, y, down) {
        if (down && s.btn && x > s.btn.x && x < s.btn.x + s.btn.w && y > s.btn.y && y < s.btn.y + s.btn.h) { if (!s.ptr) toggleCar(); s.ptr = null; s.btnHold = true; return; }
        if (!down) s.btnHold = false;
        s.ptr = down && !s.btnHold ? { x, y } : null;
      },
      press() {},
      key(k) { if (k === 'e' || k === 'E' || k === 'Enter') toggleCar(); },
      update(dt) {
        s.t += dt; s.time -= dt; s.inv = Math.max(0, s.inv - dt);
        if (s.time <= 0) { s.time = 0; return api.die(W / 2, H / 2); }
        const k = api.keys, kx = (k.ArrowRight || k.d ? 1 : 0) - (k.ArrowLeft || k.a ? 1 : 0), ky = (k.ArrowDown || k.s ? 1 : 0) - (k.ArrowUp || k.w ? 1 : 0);
        let dx = kx, dy = ky;
        if (s.ptr) { dx = s.ptr.x - W / 2; dy = s.ptr.y - H / 2; }
        const want = Math.hypot(dx, dy) > 12;
        const max = s.car ? 380 + Math.min(120, s.dels * 10) : 165;
        if (want) {
          const ta = Math.atan2(dy, dx);
          let d = ta - s.a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
          s.a += clamp(d, -(s.car ? 4.2 : 14) * dt, (s.car ? 4.2 : 14) * dt);
          s.v = Math.min(max, s.v + (s.car ? 420 : 900) * dt);
        } else s.v = Math.max(0, s.v - (s.car ? 380 : 1400) * dt);
        const nx = s.x + Math.cos(s.a) * s.v * dt, ny = s.y + Math.sin(s.a) * s.v * dt, r = s.car ? 15 : 9;
        if (!hitAt(nx, s.y, r)) s.x = nx; else { if (s.car && s.v > 200) { api.shake(); api.sfx('hit'); } s.v *= 0.4; }
        if (!hitAt(s.x, ny, r)) s.y = ny; else s.v *= 0.4;
        if (!s.car && s.v > 10) s.walk += dt * 12;
        // moedas
        while (s.coins.length < 26) { const p = roadPt(s.x, s.y, 250, 950); s.coins.push({ x: p.x, y: p.y, rot: rnd(0, 6) }); }
        s.coins.forEach((c) => { c.rot += dt * 4; if (!c.got && Math.hypot(c.x - s.x, c.y - s.y) < (s.car ? 30 : 24)) { c.got = true; api.add(5, W / 2, H / 2 - 30, '#ffd84d'); api.sfx('coin'); api.combo(); } });
        s.coins = s.coins.filter((c) => !c.got && Math.hypot(c.x - s.x, c.y - s.y) < 1300);
        // entregas
        if (Math.hypot(s.tgt.x - s.x, s.tgt.y - s.y) < 40) {
          if (!s.has) { s.has = true; api.sfx('chest'); api.floatBig('Encomenda pega! 📦', '#ffd84d'); }
          else { s.has = false; s.dels++; api.add(100, W / 2, H / 2 - 40, '#4ade80'); s.time += 15; api.sfx('level'); api.floatBig(`ENTREGUE! +15s`, '#4ade80'); api.burst(W / 2, H / 2, '#4ade80', 22); }
          newTarget();
        }
        // fiscais: andam pelas ruas, escolhem a esquina que chega mais perto de você
        const nCops = Math.min(5, 1 + Math.floor(s.dels / 2) + (s.t > 20 ? 1 : 0));
        while (s.cops.length < nCops) { const p = roadPt(s.x, s.y, 650, 900); const gx = Math.round(p.x / C) * C, gy = Math.round(p.y / C) * C; s.cops.push({ x: gx, y: gy, dx: 1, dy: 0, tx: gx, ty: gy }); }
        const cs = 150 + Math.min(120, s.dels * 12 + s.t * 1.2);
        s.cops.forEach((c) => {
          let step = cs * dt;
          while (step > 0) {
            const dist = Math.hypot(c.tx - c.x, c.ty - c.y);
            if (dist <= step) {
              c.x = c.tx; c.y = c.ty; step -= dist;
              const opts = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, b]) => !(a === -c.dx && b === -c.dy) && c.y + b * C <= 2 * C);
              opts.sort((p, q) => Math.hypot(c.x + p[0] * C - s.x, c.y + p[1] * C - s.y) - Math.hypot(c.x + q[0] * C - s.x, c.y + q[1] * C - s.y));
              const o = Math.random() < 0.8 ? opts[0] : pick(opts); c.dx = o[0]; c.dy = o[1]; c.tx = c.x + c.dx * C; c.ty = c.y + c.dy * C;
            } else { c.x += (c.tx - c.x) / dist * step; c.y += (c.ty - c.y) / dist * step; step = 0; }
          }
          if (Math.hypot(c.x - s.x, c.y - s.y) < (s.car ? 30 : 24)) lose();
        });
        s.cops = s.cops.filter((c) => Math.hypot(c.x - s.x, c.y - s.y) < 1500);
      },
      draw(ctx, t) {
        ctx_ = ctx;
        const cx = s.x - W / 2, cy = s.y - H / 2;
        ctx.fillStyle = '#34323f'; ctx.fillRect(-20, -20, W + 40, H + 40);
        ctx.save(); ctx.translate(-cx, -cy);
        const i0 = Math.floor(cx / C) - 1, i1 = Math.floor((cx + W) / C) + 1, j0 = Math.floor(cy / C) - 1, j1 = Math.floor((cy + H) / C) + 1;
        // faixas das ruas
        ctx.strokeStyle = 'rgba(255,220,120,.45)'; ctx.lineWidth = 3; ctx.setLineDash([22, 18]); ctx.beginPath();
        for (let i = i0; i <= i1; i++) { ctx.moveTo(i * C, j0 * C); ctx.lineTo(i * C, j1 * C + C); }
        for (let j = j0; j <= j1; j++) { ctx.moveTo(i0 * C, j * C); ctx.lineTo(i1 * C + C, j * C); }
        ctx.stroke(); ctx.setLineDash([]);
        for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
          if (j >= 2) continue;
          const bx = i * C + HB, by = j * C + HB, bw = C - R, h = hash(i, j);
          ctx.fillStyle = '#8b93a5'; ctx.beginPath(); ctx.roundRect(bx - 8, by - 8, bw + 16, bw + 16, 10); ctx.fill(); // calçada
          if (h < 0.16) { // praça
            ctx.fillStyle = '#3f8f4f'; ctx.beginPath(); ctx.roundRect(bx, by, bw, bw, 8); ctx.fill();
            for (let k = 0; k < 6; k++) { const tx = bx + 30 + hash(i * 7 + k, j) * (bw - 60), ty = by + 30 + hash(i, j * 7 + k) * (bw - 60); ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.arc(tx + 5, ty + 6, 20, 0, 7); ctx.fill(); ctx.fillStyle = '#2f7a3d'; ctx.beginPath(); ctx.arc(tx, ty, 20, 0, 7); ctx.fill(); ctx.fillStyle = '#4caf5f'; ctx.beginPath(); ctx.arc(tx - 5, ty - 5, 10, 0, 7); ctx.fill(); }
            continue;
          } else { // 1 a 4 prédios
            const n = h < 0.5 ? 1 : h < 0.8 ? 2 : 4, g = 10;
            for (let k = 0; k < n; k++) {
              const w = n === 4 ? (bw - g) / 2 : n === 2 ? (bw - g) / 2 : bw, hh = n === 4 ? (bw - g) / 2 : bw;
              const x = bx + (n === 1 ? 0 : (k % 2) * (w + g)), y = by + (n === 4 ? Math.floor(k / 2) * (hh + g) : 0);
              const col = COLS[Math.floor(hash(i * 3 + k, j * 5) * COLS.length)];
              ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(x + 10, y + 12, w, hh);
              ctx.fillStyle = col; ctx.fillRect(x, y, w, hh);
              ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(x + 8, y + 8, w - 16, hh - 16);
              ctx.fillStyle = 'rgba(255,240,170,.35)'; for (let q = 0; q < 3; q++) ctx.fillRect(x + 16 + q * ((w - 40) / 2), y + 16, 8, 8);
            }
          }
        }

        // orla: calçadão, areia, mar e palmeiras
        if (SAND - 20 < cy + H) {
          const L = cx - 40, Wd = W + 80;
          ctx.fillStyle = '#f4f1ea'; ctx.fillRect(L, SAND - 8, Wd, 44);
          ctx.strokeStyle = '#2b2b33'; ctx.lineWidth = 5; ctx.beginPath();
          for (let x = Math.floor(L / 8) * 8; x < L + Wd; x += 8) { const yy = SAND + 14 + Math.sin(x / 26) * 9; x === Math.floor(L / 8) * 8 ? ctx.moveTo(x, yy) : ctx.lineTo(x, yy); }
          ctx.stroke();
          ctx.fillStyle = '#f3d9a4'; ctx.fillRect(L, SAND + 36, Wd, SEA - SAND - 36 + 30);
          for (let x = Math.floor(L / 37) * 37; x < L + Wd; x += 37) { ctx.fillStyle = 'rgba(190,150,90,.35)'; ctx.beginPath(); ctx.arc(x + hash(x, 1) * 30, SAND + 60 + hash(x, 2) * 220, 2, 0, 7); ctx.fill(); }
          for (let x = Math.floor(L / 260) * 260; x < L + Wd; x += 260) { const ux = x + 90, uy = SAND + 140 + hash(x, 3) * 90; ctx.fillStyle = ['#ff6fa8', '#2ec4b6', '#ffd166'][Math.abs(Math.floor(x / 260)) % 3]; ctx.beginPath(); ctx.arc(ux, uy, 26, 0, 7); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.arc(ux, uy, 26, 0, 1); ctx.lineTo(ux, uy); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillRect(ux + 30, uy - 6, 26, 12); }
          const sg = ctx.createLinearGradient(0, SEA, 0, SEA + 500); sg.addColorStop(0, '#22d3c5'); sg.addColorStop(0.3, '#0ea5c6'); sg.addColorStop(1, '#0b4f8a');
          ctx.fillStyle = sg; ctx.beginPath(); ctx.moveTo(L, SEA + 10);
          for (let x = L; x <= L + Wd; x += 20) ctx.lineTo(x, SEA + Math.sin(x / 40 + t * 2) * 8);
          ctx.lineTo(L + Wd, cy + H + 40); ctx.lineTo(L, cy + H + 40); ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 4; ctx.beginPath();
          for (let x = L; x <= L + Wd; x += 20) { const yy = SEA + Math.sin(x / 40 + t * 2) * 8; x === L ? ctx.moveTo(x, yy) : ctx.lineTo(x, yy); } ctx.stroke();
          ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 2;
          for (let k = 1; k < 5; k++) { ctx.beginPath(); for (let x = L; x <= L + Wd; x += 24) { const yy = SEA + k * 70 + Math.sin(x / 55 + t * 1.3 + k) * 10; x === L ? ctx.moveTo(x, yy) : ctx.lineTo(x, yy); } ctx.stroke(); }
          for (let x = Math.floor(L / 150) * 150; x < L + Wd; x += 150) palmTree(x + 40, SAND + 52, t, x);
        }
        // moedas
        s.coins.forEach((c) => coin(ctx, c.x, c.y, 10, c.rot));
        // alvo
        const pulse = 1 + Math.sin(t * 6) * 0.12, tc = s.has ? '#4ade80' : '#ffd84d';
        ctx.strokeStyle = tc; ctx.lineWidth = 4; ctx.globalAlpha = 0.8; ctx.beginPath(); ctx.arc(s.tgt.x, s.tgt.y, 34 * pulse, 0, 7); ctx.stroke(); ctx.globalAlpha = 0.2; ctx.fillStyle = tc; ctx.fill(); ctx.globalAlpha = 1;
        ctx.font = '28px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(s.has ? '🏠' : '📦', s.tgt.x, s.tgt.y); ctx.textBaseline = 'alphabetic';
        // carros parados
        const car = (x, y, a, col, cop) => {
          ctx.save(); ctx.translate(x, y); ctx.rotate(a);
          ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.roundRect(-20, -9, 44, 24, 6); ctx.fill();
          ctx.fillStyle = col; ctx.beginPath(); ctx.roundRect(-22, -12, 44, 24, 7); ctx.fill();
          ctx.fillStyle = 'rgba(20,30,50,.85)'; ctx.fillRect(4, -9, 8, 18); ctx.fillRect(-14, -9, 6, 18);
          ctx.fillStyle = '#fff7c2'; ctx.fillRect(19, -10, 3, 5); ctx.fillRect(19, 5, 3, 5);
          if (cop) { ctx.fillStyle = Math.sin(t * 16) > 0 ? '#ef4444' : '#3b82f6'; ctx.fillRect(-4, -11, 6, 22); }
          ctx.restore();
        };
        s.cars.forEach((c) => car(c.x, c.y, c.a, c.col));
        s.cops.forEach((c) => { car(c.x, c.y, Math.atan2(c.dy, c.dx), '#1f2937', true); ctx.fillStyle = '#fff'; ctx.font = '800 9px Inter, system-ui'; ctx.textAlign = 'center'; ctx.fillText('FISCAL', c.x, c.y - 18); });
        // herói
        if (s.inv > 0 && Math.sin(t * 30) > 0) ctx.globalAlpha = 0.4;
        if (s.car) car(s.x, s.y, s.a, s.car.col);
        else {
          ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.a);
          const sw = Math.sin(s.walk) * 7 * Math.min(1, s.v / 60);
          ctx.fillStyle = '#1d2030'; ctx.beginPath(); ctx.ellipse(sw, -5, 6, 3.5, 0, 0, 7); ctx.ellipse(-sw, 5, 6, 3.5, 0, 0, 7); ctx.fill(); // pés
          ctx.fillStyle = api.skin || '#2563eb'; ctx.beginPath(); ctx.ellipse(0, 0, 8, 13, 0, 0, 7); ctx.fill(); // ombros
          ctx.fillStyle = api.pele || '#5a3825'; ctx.beginPath(); ctx.arc(-sw * 0.6, -13, 4, 0, 7); ctx.arc(sw * 0.6, 13, 4, 0, 7); ctx.fill(); // mãos
          ctx.beginPath(); ctx.arc(1, 0, 7, 0, 7); ctx.fill(); // cabeça
          ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(-1, 0, 6.5, Math.PI * 0.5, Math.PI * 1.5); ctx.fill(); // cabelo
          if (s.has) { ctx.fillStyle = '#c08a4a'; ctx.fillRect(7, -6, 9, 12); }
          ctx.restore();
        }
        ctx.globalAlpha = 1;
        ctx.restore();
        // luz de fim de tarde
        const sun = ctx.createLinearGradient(0, 0, W, H); sun.addColorStop(0, 'rgba(255,140,90,.18)'); sun.addColorStop(1, 'rgba(255,80,160,.08)'); ctx.fillStyle = sun; ctx.fillRect(0, 0, W, H);
        // seta pro alvo
        const ang = Math.atan2(s.tgt.y - s.y, s.tgt.x - s.x), dist = Math.hypot(s.tgt.x - s.x, s.tgt.y - s.y);
        if (dist > 120) {
          ctx.save(); ctx.translate(W / 2 + Math.cos(ang) * 62, H / 2 + Math.sin(ang) * 62); ctx.rotate(ang);
          ctx.fillStyle = tc; ctx.shadowColor = tc; ctx.shadowBlur = 12; ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-8, -11); ctx.lineTo(-3, 0); ctx.lineTo(-8, 11); ctx.closePath(); ctx.fill(); ctx.restore();
        }
        // painel
        ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(11,21,48,.75)'; ctx.beginPath(); ctx.roundRect(W / 2 - 120, 92, 240, 34, 17); ctx.fill();
        ctx.fillStyle = s.time < 10 ? '#ef4444' : '#fff'; ctx.font = '800 15px Inter, system-ui';
        ctx.fillText(`⏱ ${Math.ceil(s.time)}s   ${s.has ? '🏠 Entregar' : '📦 Buscar'} ${Math.round(dist / 10)}m   ✅ ${s.dels}`, W / 2, 114);
        // botão carro
        const near = !s.car && s.cars.some((c) => Math.hypot(c.x - s.x, c.y - s.y) < 60);
        s.btn = near || s.car ? { x: W - 150, y: H - 96, w: 134, h: 54 } : null;
        if (s.btn) {
          const b = s.btn; ctx.fillStyle = s.car ? 'rgba(255,255,255,.18)' : '#f5b82e'; ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, 16); ctx.fill();
          ctx.fillStyle = s.car ? '#fff' : '#3a2600'; ctx.font = '900 17px Baloo 2, system-ui'; ctx.fillText(s.car ? '🚶 Sair' : '🚗 Entrar', b.x + b.w / 2, b.y + 34);
        }
        if (s.t < 4 && !s.ptr) api.hint('Segure o dedo na tela pra andar');
      },
    };
  },
};

// ---------------- Cobrinha da Grana ----------------
const COBRA = {
  title: 'Cobrinha da Grana', emoji: '🐍', unit: 30,
  intro: 'Deslize o dedo (ou setas) pra virar. Pegue <b>moedas</b> e cresça. Não bata na parede nem em você mesmo!',
  tips: ['👆 Deslize = vira', '🪙 Moeda = +10 e cresce', '💎 Joia = +40 (some rápido)', '⚡ Fica mais rápida'],
  make(api) {
    const W = api.W, H = api.H;
    const top = 140, bottom = 40, cell = Math.floor(Math.min((W - 24) / 11, (H - top - bottom) / 13, 46));
    const cols = Math.floor((W - 24) / cell), rows = Math.floor((H - top - bottom) / cell);
    const ox = (W - cols * cell) / 2, oy = top + (H - top - bottom - rows * cell) / 2;
    const cx = Math.floor(cols / 2), cy = Math.floor(rows / 2);
    const s = { body: [{ x: cx, y: cy + 1 }, { x: cx, y: cy + 2 }, { x: cx, y: cy + 3 }], prev: null, dir: { x: 0, y: -1 }, queue: [], acc: 0, grow: 0, coin: null, gem: null, eaten: 0, t: 0, started: false, sw: null, dead: false };
    s.prev = s.body.map((b) => ({ ...b }));
    const free = () => { for (let i = 0; i < 200; i++) { const p = { x: Math.floor(rnd(0, cols)), y: Math.floor(rnd(0, rows)) }; if (!s.body.some((b) => b.x === p.x && b.y === p.y) && !(s.coin && s.coin.x === p.x && s.coin.y === p.y)) return p; } return { x: 0, y: 0 }; };
    s.coin = free();
    const stepTime = () => Math.max(0.065, 0.16 - s.eaten * 0.003);
    const turn = (dx, dy) => {
      s.started = true;
      const last = s.queue.length ? s.queue[s.queue.length - 1] : s.dir;
      if ((dx === -last.x && dy === -last.y) || (dx === last.x && dy === last.y)) return;
      if (s.queue.length < 3) s.queue.push({ x: dx, y: dy });
    };
    const px = (c) => ox + c.x * cell + cell / 2, py = (c) => oy + c.y * cell + cell / 2;
    return {
      press() { s.started = true; },
      key(k) { const m = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0] }[k]; if (m) turn(m[0], m[1]); },
      pointer(x, y, down) {
        if (!down) { s.sw = null; return; }
        if (!s.sw) { s.sw = { x, y }; s.started = true; return; }
        const dx = x - s.sw.x, dy = y - s.sw.y;
        if (Math.hypot(dx, dy) > 22) { if (Math.abs(dx) > Math.abs(dy)) turn(Math.sign(dx), 0); else turn(0, Math.sign(dy)); s.sw = { x, y }; }
      },
      update(dt) {
        s.t += dt;
        if (!s.started) return;
        if (s.gem) { s.gem.life -= dt; if (s.gem.life <= 0) s.gem = null; }
        s.acc += dt;
        const st = stepTime();
        while (s.acc >= st) {
          s.acc -= st;
          if (s.queue.length) s.dir = s.queue.shift();
          s.prev = s.body.map((b) => ({ ...b }));
          const h = { x: s.body[0].x + s.dir.x, y: s.body[0].y + s.dir.y };
          const tailFree = s.grow === 0;
          const hitSelf = s.body.some((b, i) => b.x === h.x && b.y === h.y && !(tailFree && i === s.body.length - 1));
          if (h.x < 0 || h.y < 0 || h.x >= cols || h.y >= rows || hitSelf) { s.dead = true; return api.die(px(s.body[0]), py(s.body[0])); }
          s.body.unshift(h);
          if (s.grow > 0) { s.grow--; s.prev.push({ ...s.prev[s.prev.length - 1] }); } else s.body.pop();
          s.prev.unshift({ ...s.prev[0] });
          if (s.prev.length > s.body.length) s.prev.length = s.body.length;
          if (h.x === s.coin.x && h.y === s.coin.y) {
            s.eaten++; s.grow += 1; api.add(10, px(h), py(h) - 20, '#ffd84d'); api.combo(); api.sfx('coin'); api.burst(px(h), py(h), '#ffd84d', 10);
            s.coin = free();
            if (s.eaten % 10 === 0) { api.floatBig('MAIS RÁPIDA! ⚡', '#7dd3fc'); api.sfx('level'); }
            if (!s.gem && Math.random() < 0.22) s.gem = { ...free(), life: 6 };
          }
          if (s.gem && h.x === s.gem.x && h.y === s.gem.y) { s.grow += 2; api.add(40, px(h), py(h) - 20, '#7dd3fc'); api.sfx('chest'); api.burst(px(h), py(h), '#7dd3fc', 18); api.floatBig('JOIA! +40', '#7dd3fc'); s.gem = null; }
        }
      },
      draw(ctx, t) {
        sky(ctx, W, H, t, api.stars, '#0b1530', '#14284f', '#1d1640');
        // tabuleiro
        ctx.fillStyle = 'rgba(255,255,255,.05)'; ctx.beginPath(); ctx.roundRect(ox - 6, oy - 6, cols * cell + 12, rows * cell + 12, 18); ctx.fill();
        ctx.strokeStyle = 'rgba(125,211,252,.35)'; ctx.lineWidth = 2; ctx.stroke();
        for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if ((x + y) % 2 === 0) { ctx.fillStyle = 'rgba(255,255,255,.035)'; ctx.fillRect(ox + x * cell, oy + y * cell, cell, cell); }
        // moeda e joia
        const bob = Math.sin(t * 5) * 2;
        ctx.fillStyle = 'rgba(255,216,77,.18)'; ctx.beginPath(); ctx.arc(px(s.coin), py(s.coin), cell * 0.7 + Math.sin(t * 4) * 3, 0, 7); ctx.fill();
        coin(ctx, px(s.coin), py(s.coin) + bob, cell * 0.38, t * 3);
        if (s.gem) {
          const gx = px(s.gem), gy = py(s.gem) + bob, r = cell * 0.4;
          ctx.globalAlpha = s.gem.life < 2 ? 0.4 + Math.abs(Math.sin(t * 12)) * 0.6 : 1;
          ctx.fillStyle = '#7dd3fc'; ctx.shadowColor = '#7dd3fc'; ctx.shadowBlur = 16; ctx.beginPath(); ctx.moveTo(gx, gy - r); ctx.lineTo(gx + r, gy - r * 0.2); ctx.lineTo(gx, gy + r); ctx.lineTo(gx - r, gy - r * 0.2); ctx.closePath(); ctx.fill(); ctx.shadowBlur = 0;
          ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.beginPath(); ctx.moveTo(gx, gy - r); ctx.lineTo(gx + r * 0.4, gy - r * 0.2); ctx.lineTo(gx - r * 0.4, gy - r * 0.2); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
        }
        // cobra (suave entre as casas)
        const f = s.started && !s.dead ? clamp(s.acc / stepTime(), 0, 1) : 1;
        const pts = s.body.map((b, i) => { const p = s.prev[i] || b; return { x: ox + (p.x + (b.x - p.x) * f) * cell + cell / 2, y: oy + (p.y + (b.y - p.y) * f) * cell + cell / 2 }; });
        const n = pts.length;
        for (let i = n - 1; i >= 0; i--) {
          const k = i / Math.max(1, n - 1), r = cell * (0.46 - k * 0.14);
          const g = ctx.createRadialGradient(pts[i].x - r * 0.3, pts[i].y - r * 0.3, r * 0.1, pts[i].x, pts[i].y, r);
          g.addColorStop(0, i % 2 ? '#b6f7c9' : '#d9fbe2'); g.addColorStop(0.6, i % 2 ? '#22c55e' : '#34d27a'); g.addColorStop(1, '#13803f');
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(pts[i].x, pts[i].y, r, 0, 7); ctx.fill();
          if (i < n - 1) { const a = pts[i], b = pts[i + 1]; ctx.fillStyle = '#22c55e'; ctx.beginPath(); ctx.arc((a.x + b.x) / 2, (a.y + b.y) / 2, r * 0.92, 0, 7); ctx.fill(); }
          if (i % 3 === 1) { ctx.fillStyle = 'rgba(255,216,77,.9)'; ctx.beginPath(); ctx.arc(pts[i].x, pts[i].y, r * 0.28, 0, 7); ctx.fill(); }
        }
        // cabeça
        const hd = pts[0], d = s.dir, R = cell * 0.52;
        ctx.fillStyle = '#16a34a'; ctx.shadowColor = 'rgba(74,222,128,.7)'; ctx.shadowBlur = 14; ctx.beginPath(); ctx.arc(hd.x, hd.y, R, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
        const ex = -d.y, ey = d.x;
        for (const sg of [-1, 1]) {
          const x = hd.x + d.x * R * 0.3 + ex * sg * R * 0.42, y = hd.y + d.y * R * 0.3 + ey * sg * R * 0.42;
          ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, R * 0.3, 0, 7); ctx.fill();
          ctx.fillStyle = '#0b1530'; ctx.beginPath(); ctx.arc(x + d.x * R * 0.1, y + d.y * R * 0.1, R * 0.15, 0, 7); ctx.fill();
        }
        if (Math.sin(t * 6) > 0.3) { ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(hd.x + d.x * R, hd.y + d.y * R); ctx.lineTo(hd.x + d.x * R * 1.5, hd.y + d.y * R * 1.5); ctx.stroke(); }
        ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.font = '800 14px Inter, system-ui'; ctx.textAlign = 'center';
        ctx.fillText(`Tamanho ${n}  ·  🪙 ${s.eaten}`, W / 2, top - 22);
        if (!s.started) api.hint('Deslize o dedo pra começar');
      },
    };
  },
};

export const GAMES = { voo: VOO, torre: TORRE, quebra: QUEBRA, cidade: CIDADE, cobra: COBRA };

export function runGame(key, { best = 0, sfx = () => {}, onEnd = () => '', skin, pele } = {}) {
  const def = typeof key === 'object' ? key : GAMES[key];
  return new Promise((resolve) => {
    const root = document.createElement('div'); root.className = 'game';
    root.innerHTML = `<canvas></canvas>
      <div class="g-hud"><div class="g-hearts"></div><div class="g-score"><b>0</b><span>pontos</span></div><button class="g-x" aria-label="Sair do jogo">✕</button></div>
      <div class="g-combo"></div>
      <div class="g-start"><div class="g-card"><div class="g-logo">${def.emoji}</div><h2>${def.title}</h2><p>${def.intro}</p>
        <div class="g-tips">${def.tips.map((x) => `<span>${x}</span>`).join('')}</div>
        <p class="g-best">Seu recorde: <b>${best}</b></p><button class="g-go">Jogar!</button><p class="g-hint">No computador: espaço, setas ou mouse</p></div></div>`;
    document.body.appendChild(root); document.body.classList.add('gaming');
    const cv = root.querySelector('canvas'), ctx = cv.getContext('2d'), $ = (q) => root.querySelector(q);
    if (def.three) { cv.style.position = 'absolute'; cv.style.inset = '0'; cv.style.zIndex = '1'; }
    let W = innerWidth, H = innerHeight;
    const dpr = Math.min(2, devicePixelRatio || 1);
    const size = () => { W = innerWidth; H = innerHeight; cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px'; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
    size();
    const stars = Array.from({ length: 60 }, () => ({ x: Math.random(), y: Math.random(), r: rnd(0.5, 1.8), s: rnd(0.2, 1) }));
    let game = null, score = 0, combo = 0, comboT = 0, maxCombo = 0, running = false, over = false, parts = [], floats = [], shake = 0, flash = 0, hintTxt = '', t = 0, last = performance.now(), keys = {};
    const hearts = (n) => { $('.g-hearts').innerHTML = n == null ? '' : [0, 1, 2].map((i) => `<i class="${i < n ? '' : 'off'}">❤</i>`).join(''); };
    const showCombo = () => { const el = $('.g-combo'); el.innerHTML = combo >= 3 ? `<b>${combo}</b> combo${combo >= 5 ? ` <span>x${mul()}</span>` : ''}` : ''; };
    const mul = () => (combo >= 25 ? 4 : combo >= 15 ? 3 : combo >= 5 ? 2 : 1);
    const api = {
      get W() { return W; }, get H() { return H; }, stars, sfx, skin, pele, root, get keys() { return keys; },
      add(p, x, y, col = '#fff') { const v = p * mul(); score += v; $('.g-score b').textContent = score; if (x != null) floats.push({ x, y, txt: '+' + v, col, life: 0.8 }); },
      combo() { combo++; comboT = 2.2; maxCombo = Math.max(maxCombo, combo); if ([5, 15, 25].includes(combo)) { api.floatBig(`COMBO x${mul()}!`, '#ff9f43'); flash = 0.2; } showCombo(); },
      burst(x, y, col, n = 12, sp = 240) { for (let i = 0; i < n; i++) { const a = rnd(0, 7), v = rnd(sp * 0.3, sp); parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: rnd(0.4, 0.8), col, r: rnd(2, 4.5) }); } },
      floatBig(txt, col) { floats.push({ x: W / 2, y: H * 0.36, txt, col, life: 1.1, big: true }); },
      hint(txt) { hintTxt = txt; },
      lives(n) { hearts(n); combo = 0; showCombo(); },
      shake() { shake = 0.35; flash = 0.25; if (navigator.vibrate) navigator.vibrate(100); },
      die(x, y) { if (over) return; over = true; running = false; api.shake(); api.burst(x, y, '#ef4444', 26, 320); sfx('hit'); setTimeout(end, 650); },
    };
    function start() {
      root.querySelectorAll('.g-start').forEach((e) => e.remove());
      score = 0; combo = 0; maxCombo = 0; parts = []; floats = []; over = false; $('.g-score b').textContent = '0'; showCombo();
      if (game?.destroy) game.destroy();
      game = def.make(api); hearts(key === 'quebra' ? 3 : def.lives || null); running = true; sfx('tap');
    }
    function end() {
      const rec = score > best;
      let reward = ''; try { reward = onEnd({ score, maxCombo }) || ''; } catch (e) { console.warn(e); }
      const box = document.createElement('div'); box.className = 'g-start g-end';
      box.innerHTML = `<div class="g-card"><div class="g-logo">${rec ? '🏆' : '💥'}</div><h2>${rec ? 'Novo recorde!' : 'Fim de jogo'}</h2>
        <div class="g-final"><b>${score}</b><span>pontos</span></div><div class="g-tips"><span>🔥 maior combo ${maxCombo}</span></div>${reward}
        <p class="g-best">${rec ? `Antes era ${best}.` : `Recorde: <b>${best}</b>. Faltaram ${best - score + 1}!`}</p>
        <button class="g-go" data-again>Jogar de novo</button><button class="g-out" data-out>Sair</button></div>`;
      root.appendChild(box);
      if (rec) best = score;
      box.querySelector('[data-again]').addEventListener('click', start);
      box.querySelector('[data-out]').addEventListener('click', quit);
    }
    // entrada
    const press = (e) => { if (!running || !game) return; if (e && e.target.closest && e.target.closest('button')) return; game.press && game.press(); };
    cv.addEventListener('pointerdown', (e) => { if (game?.move) game.move(e.clientX); if (running && game?.pointer) game.pointer(e.clientX, e.clientY, true); press(e); });
    cv.addEventListener('pointermove', (e) => { if (running && game?.move && (e.pointerType === 'mouse' || e.buttons)) game.move(e.clientX); if (running && game?.pointer && e.buttons) game.pointer(e.clientX, e.clientY, true); });
    const up = (e) => { if (game?.pointer) game.pointer(e.clientX, e.clientY, false); };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('pointerleave', up);
    const kd = (e) => {
      keys[e.key] = true; keys[e.code] = true;
      if (e.key === 'Escape') return quit();
      if (running && game?.key) game.key(e.key);
      if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowUp') { e.preventDefault(); if (running) press(); else { const b = root.querySelector('.g-go'); b && b.click(); } }
    };
    const ku = (e) => { keys[e.key] = false; keys[e.code] = false; if (e.key.length === 1) { keys[e.key.toLowerCase()] = false; keys[e.key.toUpperCase()] = false; } };
    const blurK = () => { for (const k in keys) keys[k] = false; }; addEventListener('blur', blurK);
    addEventListener('keydown', kd); addEventListener('keyup', ku); addEventListener('resize', size);
    let raf;
    function frame(now) {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.033, (now - last) / 1000); last = now; t += dt;
      hintTxt = '';
      if (running && game) {
        const dir = (keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0); if (dir && game.keys) game.keys(dir, dt);
        game.update(dt);
        comboT -= dt; if (comboT <= 0 && combo) { combo = 0; showCombo(); }
      }
      parts.forEach((p) => { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 600 * dt; p.life -= dt; }); parts = parts.filter((p) => p.life > 0);
      floats.forEach((f) => { f.y -= 55 * dt; f.life -= dt; }); floats = floats.filter((f) => f.life > 0);
      shake = Math.max(0, shake - dt); flash = Math.max(0, flash - dt);
      ctx.save(); if (shake > 0) ctx.translate(rnd(-8, 8) * shake * 3, rnd(-8, 8) * shake * 3);
      if (game) game.draw(ctx, t); else sky(ctx, W, H, t, stars);
      parts.forEach((p) => { ctx.globalAlpha = Math.max(0, p.life / 0.8); ctx.fillStyle = p.col; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill(); }); ctx.globalAlpha = 1;
      floats.forEach((f) => { ctx.globalAlpha = Math.min(1, f.life * 2); ctx.fillStyle = f.col; ctx.font = `900 ${f.big ? 30 : 19}px Baloo 2, system-ui`; ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.strokeText(f.txt, f.x, f.y); ctx.fillText(f.txt, f.x, f.y); }); ctx.globalAlpha = 1;
      if (hintTxt && running) { ctx.fillStyle = `rgba(255,255,255,${0.6 + Math.sin(t * 5) * 0.3})`; ctx.font = '800 18px Inter, system-ui'; ctx.textAlign = 'center'; ctx.fillText(hintTxt, W / 2, H * 0.62); }
      if (flash > 0) { ctx.fillStyle = `rgba(255,255,255,${flash * 0.5})`; ctx.fillRect(0, 0, W, H); }
      ctx.restore();
    }
    raf = requestAnimationFrame(frame);
    function quit() {
      cancelAnimationFrame(raf); if (game?.destroy) game.destroy(); removeEventListener('blur', blurK); removeEventListener('keydown', kd); removeEventListener('keyup', ku); removeEventListener('resize', size);
      document.body.classList.remove('gaming'); root.remove(); resolve({ best });
    }
    $('.g-x').addEventListener('click', quit);
    $('.g-go').addEventListener('click', start);
  });
}
