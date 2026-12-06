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

export const GAMES = { voo: VOO, torre: TORRE, quebra: QUEBRA };

export function runGame(key, { best = 0, sfx = () => {}, onEnd = () => '' } = {}) {
  const def = GAMES[key];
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
      get W() { return W; }, get H() { return H; }, stars, sfx,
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
      game = def.make(api); hearts(key === 'quebra' ? 3 : null); running = true; sfx('tap');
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
    cv.addEventListener('pointerdown', (e) => { if (game?.move) game.move(e.clientX); press(e); });
    cv.addEventListener('pointermove', (e) => { if (running && game?.move && (e.pointerType === 'mouse' || e.buttons)) game.move(e.clientX); });
    const kd = (e) => {
      keys[e.key] = true;
      if (e.key === 'Escape') return quit();
      if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowUp') { e.preventDefault(); if (running) press(); else { const b = root.querySelector('.g-go'); b && b.click(); } }
    };
    const ku = (e) => { keys[e.key] = false; };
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
      cancelAnimationFrame(raf); removeEventListener('keydown', kd); removeEventListener('keyup', ku); removeEventListener('resize', size);
      document.body.classList.remove('gaming'); root.remove(); resolve({ best });
    }
    $('.g-x').addEventListener('click', quit);
    $('.g-go').addEventListener('click', start);
  });
}
