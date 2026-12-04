/* Minha Grana — controle de gastos pessoal.
 * Os dados ficam no aparelho (localStorage) e, se configurado,
 * sincronizam com um arquivo JSON num repositório PRIVADO do GitHub.
 */
(() => {
  'use strict';

  const LS_DATA = 'grana.data.v1';
  const LS_SYNC = 'grana.sync.v1';
  const DEFAULT_OWNER = 'otavio17';
  const DEFAULT_REPO = 'meus-gastos-dados';
  const DATA_PATH = 'gastos.json';

  const ACCENTS = ['#c6ff3d', '#ff7a59', '#38e1ff', '#b78cff', '#ffd23d', '#ff4fa3', '#3ddc84'];

  const DEFAULT_CATS = [
    ['mercado', 'Mercado', '🛒', '#3ddc84'],
    ['comida', 'Comida & delivery', '🍔', '#ff7a59'],
    ['transporte', 'Transporte', '🚗', '#38e1ff'],
    ['casa', 'Casa & contas', '🏠', '#ffd23d'],
    ['lazer', 'Lazer', '🎮', '#b78cff'],
    ['saude', 'Saúde', '💊', '#ff4fa3'],
    ['assinaturas', 'Assinaturas', '📺', '#7aa2ff'],
    ['compras', 'Compras', '🛍️', '#ffa53d'],
    ['outros', 'Outros', '✨', '#8b93a1'],
  ];

  // ---------- utils ----------
  const $ = (s) => document.querySelector(s);
  const now = () => Date.now();
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const BRL0 = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
  const money = (c) => BRL.format((c || 0) / 100);
  const money0 = (c) => BRL0.format(Math.round((c || 0) / 100));
  const short = (c) => {
    const v = (c || 0) / 100;
    if (v >= 1000) return 'R$' + (v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + 'k';
    return 'R$' + Math.round(v);
  };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const pad = (n) => String(n).padStart(2, '0');
  const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const monthKey = (y, m) => `${y}-${pad(m + 1)}`;
  const parseMoney = (s) => {
    s = String(s || '').replace(/[R$\s]/g, '');
    if (!s) return NaN;
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    else if ((s.match(/\./g) || []).length > 1) s = s.replace(/\./g, '');
    const v = Number(s);
    return Number.isFinite(v) ? Math.round(v * 100) : NaN;
  };
  const centsToInput = (c) => (c / 100).toFixed(2).replace('.', ',');
  const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const MONTHS_S = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const WEEK = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

  let toastT;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.remove('show'), 2400);
  }

  // ---------- state ----------
  function freshData() {
    const t = now();
    return {
      v: 1,
      expenses: [],
      categories: DEFAULT_CATS.map(([id, nome, emoji, cor], i) => ({ id, nome, emoji, cor, ordem: i, updatedAt: 0 })),
      settings: { nome: 'Minha Grana', apelido: 'Otávio', emoji: '💸', accent: ACCENTS[0], tema: 'dark', orcamento: 0, updatedAt: 0 },
      createdAt: t,
    };
  }

  function load() {
    try {
      const raw = localStorage.getItem(LS_DATA);
      if (raw) {
        const d = JSON.parse(raw);
        const base = freshData();
        return { ...base, ...d, settings: { ...base.settings, ...(d.settings || {}) } };
      }
    } catch (e) { console.warn(e); }
    return freshData();
  }

  let data = load();
  let sync = (() => { try { return JSON.parse(localStorage.getItem(LS_SYNC)) || {}; } catch { return {}; } })();
  const view = { y: new Date().getFullYear(), m: new Date().getMonth(), filterCat: null, q: '' };

  function save({ silent } = {}) {
    localStorage.setItem(LS_DATA, JSON.stringify(data));
    if (!silent) scheduleSync();
  }
  const saveSync = () => localStorage.setItem(LS_SYNC, JSON.stringify(sync));

  const cats = () => data.categories.filter((c) => !c.deleted).sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0));
  const catById = (id) => data.categories.find((c) => c.id === id) || { id, nome: 'Sem categoria', emoji: '❔', cor: '#8b93a1' };
  const liveExpenses = () => data.expenses.filter((e) => !e.deleted);
  const inMonth = (y, m) => { const k = monthKey(y, m); return liveExpenses().filter((e) => e.data.startsWith(k)); };
  const sum = (arr) => arr.reduce((a, e) => a + e.valor, 0);

  // ---------- theme ----------
  function applyTheme() {
    const s = data.settings;
    const root = document.documentElement;
    let tema = s.tema;
    if (tema === 'auto') tema = matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    root.dataset.theme = tema;
    root.style.setProperty('--acc', s.accent);
    root.style.setProperty('--acc-ink', inkFor(s.accent));
    document.querySelector('meta[name=theme-color]').content = tema === 'light' ? '#f4f2ee' : '#0d0f12';
    $('#appName').textContent = s.nome || 'Minha Grana';
    document.title = s.nome || 'Minha Grana';
    $('#brandEmoji').textContent = s.emoji || '💸';
    const h = new Date().getHours();
    const saud = h < 5 ? 'Boa madrugada' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
    $('#hello').textContent = s.apelido ? `${saud}, ${s.apelido}` : saud;
  }
  function inkFor(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
    if (!m) return '#0d0f12';
    const n = parseInt(m[1], 16);
    const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    const L = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return L > 0.55 ? '#0d0f12' : '#ffffff';
  }

  // ---------- render ----------
  function render() {
    applyTheme();
    const { y, m } = view;
    $('#monthLabel').textContent = `${MONTHS[m]} ${y}`;

    const list = inMonth(y, m);
    const total = sum(list);
    const pm = m === 0 ? [y - 1, 11] : [y, m - 1];
    const prevTotal = sum(inMonth(pm[0], pm[1]));

    $('#heroTotal').textContent = money(total);
    let sub = '';
    if (prevTotal > 0) {
      const diff = (total - prevTotal) / prevTotal * 100;
      const isCur = y === new Date().getFullYear() && m === new Date().getMonth();
      sub = `${diff >= 0 ? '▲' : '▼'} ${Math.abs(diff).toFixed(0)}% vs ${MONTHS[pm[1]]}${isCur ? ' (mês ainda rolando)' : ''}`;
    } else if (!list.length) sub = 'Nenhum gasto ainda. Toque no + pra lançar.';
    $('#heroSub').textContent = sub;

    // orçamento
    const orc = data.settings.orcamento || 0;
    $('#budgetBox').hidden = !orc;
    if (orc) {
      const pct = Math.min(100, total / orc * 100);
      const fill = $('#budgetFill');
      fill.style.width = pct + '%';
      fill.classList.toggle('over', total > orc);
      $('#budgetText').textContent = total > orc
        ? `Estourou o orçamento em ${money(total - orc)} 😬`
        : `Sobram ${money(orc - total)} de ${money0(orc)} (${(total / orc * 100).toFixed(0)}% usado)`;
    }

    // stats
    const isCur = y === new Date().getFullYear() && m === new Date().getMonth();
    const days = isCur ? new Date().getDate() : new Date(y, m + 1, 0).getDate();
    $('#statCount').textContent = list.length;
    $('#statAvg').textContent = short(Math.round(total / days));
    const byCat = {};
    list.forEach((e) => { byCat[e.cat] = (byCat[e.cat] || 0) + e.valor; });
    const catRows = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
    $('#statTop').textContent = catRows.length ? `${catById(catRows[0][0]).emoji} ${catById(catRows[0][0]).nome}` : '—';

    renderDonut(catRows, total);
    renderBars();
    renderList(list);
    $('#foot').textContent = sync.token
      ? (sync.lastSync ? `Sincronizado ${new Date(sync.lastSync).toLocaleString('pt-BR')}` : 'Sincronização configurada')
      : 'Dados salvos só neste aparelho. Configure a sincronização em Ajustes ⚙️';
  }

  function renderDonut(rows, total) {
    const svg = $('#donut');
    const R = 48, C = 2 * Math.PI * R;
    let off = 0;
    let html = `<circle cx="60" cy="60" r="${R}" fill="none" stroke="var(--card2)" stroke-width="16"/>`;
    rows.forEach(([id, v]) => {
      const c = catById(id);
      const len = total ? v / total * C : 0;
      const gap = rows.length > 1 ? Math.min(2, len / 2) : 0;
      const op = view.filterCat && view.filterCat !== id ? 0.25 : 1;
      html += `<circle data-cat="${esc(id)}" cx="60" cy="60" r="${R}" fill="none" stroke="${esc(c.cor)}" stroke-width="16" stroke-linecap="butt"
        stroke-dasharray="${Math.max(0, len - gap)} ${C}" stroke-dashoffset="${-off}" opacity="${op}"/>`;
      off += len;
    });
    svg.innerHTML = html;
    const f = view.filterCat ? catById(view.filterCat) : null;
    $('#donutCenter').innerHTML = f
      ? `<div>${esc(f.emoji)}<br>${money(rows.find((r) => r[0] === f.id)?.[1] || 0)}<small>${esc(f.nome)}</small></div>`
      : `<div>${money(total)}<small>${rows.length} categorias</small></div>`;

    const lg = $('#legend');
    if (!rows.length) { lg.innerHTML = '<li class="empty" style="display:block;cursor:default">Sem gastos neste mês</li>'; }
    else {
      const max = rows[0][1];
      lg.innerHTML = rows.map(([id, v]) => {
        const c = catById(id);
        return `<li data-cat="${esc(id)}" class="${view.filterCat === id ? 'active' : ''}">
          <span class="lg-emoji">${esc(c.emoji)}</span>
          <div><div class="lg-name">${esc(c.nome)}</div><div class="lg-bar" style="width:${(v / max * 100).toFixed(1)}%;background:${esc(c.cor)}"></div></div>
          <div class="lg-val">${money(v)}<small>${(v / total * 100).toFixed(0)}%</small></div></li>`;
      }).join('');
    }
    $('#clearFilter').hidden = !view.filterCat;
  }

  function renderBars() {
    const months = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(view.y, view.m - i, 1);
      months.push([d.getFullYear(), d.getMonth()]);
    }
    const totals = months.map(([y, m]) => sum(inMonth(y, m)));
    const max = Math.max(1, ...totals);
    $('#bars').innerHTML = months.map(([y, m], i) => `
      <button class="bar ${i === 5 ? 'cur' : ''}" data-y="${y}" data-m="${m}" aria-label="${MONTHS[m]} ${y}: ${money(totals[i])}">
        <span class="bar-val">${totals[i] ? short(totals[i]) : ''}</span>
        <span class="bar-col" style="height:${(totals[i] / max * 100).toFixed(1)}%"></span>
        <span class="bar-lbl">${MONTHS_S[m]}</span>
      </button>`).join('');
  }

  function renderList(list) {
    let items = list;
    if (view.filterCat) items = items.filter((e) => e.cat === view.filterCat);
    if (view.q) {
      const q = view.q.toLowerCase();
      items = items.filter((e) => (e.desc || '').toLowerCase().includes(q) || catById(e.cat).nome.toLowerCase().includes(q) || (e.pag || '').toLowerCase().includes(q));
    }
    items = [...items].sort((a, b) => b.data.localeCompare(a.data) || b.createdAt - a.createdAt);
    $('#listTitle').textContent = view.filterCat ? `${catById(view.filterCat).emoji} ${catById(view.filterCat).nome}` : 'Lançamentos';
    if (!items.length) { $('#list').innerHTML = '<div class="empty">Nada por aqui.</div>'; return; }
    const groups = {};
    items.forEach((e) => (groups[e.data] ||= []).push(e));
    $('#list').innerHTML = Object.entries(groups).map(([d, arr]) => {
      const [yy, mm, dd] = d.split('-').map(Number);
      const wd = WEEK[new Date(yy, mm - 1, dd).getDay()];
      const label = d === todayStr() ? 'hoje' : `${wd}, ${dd}`;
      return `<div class="day"><div class="day-head"><span>${label}</span><span>${money(sum(arr))}</span></div>
        ${arr.map((e) => { const c = catById(e.cat); return `
          <div class="item" data-id="${esc(e.id)}" role="button" tabindex="0">
            <div class="item-ico" style="background:${esc(c.cor)}22">${esc(c.emoji)}</div>
            <div style="min-width:0"><div class="item-desc">${esc(e.desc || c.nome)}</div><div class="item-meta">${esc(c.nome)} · ${esc(e.pag || '')}</div></div>
            <div class="item-val">${money(e.valor)}</div>
          </div>`; }).join('')}</div>`;
    }).join('');
  }

  // ---------- expense sheet ----------
  let editing = null;
  let selCat = null;
  function openSheet(id) { const el = $(id); el.hidden = false; document.body.style.overflow = 'hidden'; }
  function closeSheet(id) { $(id).hidden = true; document.body.style.overflow = ''; }

  function openExpense(exp) {
    editing = exp || null;
    $('#expenseTitle').textContent = exp ? 'Editar gasto' : 'Novo gasto';
    $('#fValor').value = exp ? centsToInput(exp.valor) : '';
    $('#fDesc').value = exp?.desc || '';
    const isCurView = view.y === new Date().getFullYear() && view.m === new Date().getMonth();
    $('#fData').value = exp?.data || (isCurView ? todayStr() : `${monthKey(view.y, view.m)}-01`);
    $('#fPag').value = exp?.pag || localStorage.getItem('grana.lastPag') || 'Pix';
    selCat = exp?.cat || view.filterCat || cats()[0]?.id;
    $('#fDelete').hidden = !exp;
    renderCatChips();
    openSheet('#expenseSheet');
    setTimeout(() => $('#fValor').focus(), 120);
  }
  function renderCatChips() {
    $('#fCats').innerHTML = cats().map((c) =>
      `<button type="button" class="chip ${c.id === selCat ? 'on' : ''}" data-cat="${esc(c.id)}">${esc(c.emoji)} ${esc(c.nome)}</button>`).join('');
  }

  $('#fCats').addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-cat]'); if (!b) return;
    selCat = b.dataset.cat; renderCatChips();
  });
  $('#expenseForm').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const valor = parseMoney($('#fValor').value);
    if (!(valor > 0)) { toast('Digite um valor válido'); $('#fValor').focus(); return; }
    const d = $('#fData').value;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) { toast('Escolha a data'); return; }
    const pag = $('#fPag').value;
    localStorage.setItem('grana.lastPag', pag);
    const t = now();
    if (editing) {
      Object.assign(editing, { valor, desc: $('#fDesc').value.trim(), cat: selCat, data: d, pag, updatedAt: t });
      toast('Gasto atualizado ✓');
    } else {
      data.expenses.push({ id: uid(), valor, desc: $('#fDesc').value.trim(), cat: selCat, data: d, pag, createdAt: t, updatedAt: t });
      toast(`${money(valor)} lançado ✓`);
    }
    const [yy, mm] = d.split('-').map(Number);
    view.y = yy; view.m = mm - 1;
    save(); closeSheet('#expenseSheet'); render();
  });
  $('#fDelete').addEventListener('click', () => {
    if (!editing) return;
    if (!confirm('Excluir este gasto?')) return;
    Object.assign(editing, { deleted: true, updatedAt: now() });
    save(); closeSheet('#expenseSheet'); render(); toast('Gasto excluído');
  });
  $('#fCancel').addEventListener('click', () => closeSheet('#expenseSheet'));

  // ---------- main events ----------
  $('#fab').addEventListener('click', () => openExpense());
  $('#prevMonth').addEventListener('click', () => { const d = new Date(view.y, view.m - 1, 1); view.y = d.getFullYear(); view.m = d.getMonth(); render(); });
  $('#nextMonth').addEventListener('click', () => { const d = new Date(view.y, view.m + 1, 1); view.y = d.getFullYear(); view.m = d.getMonth(); render(); });
  $('#monthLabel').addEventListener('click', () => { view.y = new Date().getFullYear(); view.m = new Date().getMonth(); render(); });
  $('#bars').addEventListener('click', (ev) => { const b = ev.target.closest('.bar'); if (!b) return; view.y = +b.dataset.y; view.m = +b.dataset.m; render(); });
  const toggleFilter = (id) => { view.filterCat = view.filterCat === id ? null : id; render(); };
  $('#legend').addEventListener('click', (ev) => { const li = ev.target.closest('[data-cat]'); if (li) toggleFilter(li.dataset.cat); });
  $('#donut').addEventListener('click', (ev) => { const c = ev.target.closest('[data-cat]'); if (c) toggleFilter(c.dataset.cat); });
  $('#clearFilter').addEventListener('click', () => { view.filterCat = null; render(); });
  $('#search').addEventListener('input', (ev) => { view.q = ev.target.value.trim(); renderList(inMonth(view.y, view.m)); });
  $('#list').addEventListener('click', (ev) => {
    const it = ev.target.closest('.item'); if (!it) return;
    const e = data.expenses.find((x) => x.id === it.dataset.id); if (e) openExpense(e);
  });
  $('#list').addEventListener('keydown', (ev) => { if (ev.key === 'Enter') ev.target.closest('.item')?.click(); });
  document.querySelectorAll('.sheet-backdrop').forEach((bd) => {
    bd.addEventListener('click', (ev) => { if (ev.target === bd || ev.target.closest('[data-close]')) { closeSheet('#' + bd.id); if (bd.id === 'settingsSheet') render(); } });
  });
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') document.querySelectorAll('.sheet-backdrop:not([hidden])').forEach((b) => closeSheet('#' + b.id));
  });

  // ---------- settings ----------
  function touchSettings() { data.settings.updatedAt = now(); save(); applyTheme(); }
  function openSettings() {
    const s = data.settings;
    $('#sNome').value = s.nome || '';
    $('#sApelido').value = s.apelido || '';
    $('#sEmoji').value = s.emoji || '';
    $('#sOrc').value = s.orcamento ? centsToInput(s.orcamento) : '';
    renderSwatches(); renderThemeSeg(); renderCatList();
    $('#gOwner').value = sync.owner || DEFAULT_OWNER;
    $('#gRepo').value = sync.repo || DEFAULT_REPO;
    $('#gToken').value = sync.token ? '••••••••••••' : '';
    updateLinks();
    $('#gStatus').textContent = sync.token ? `Conectado a ${sync.owner}/${sync.repo}.` : 'Não conectado — os dados estão só neste aparelho.';
    const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    $('#install').textContent = standalone ? '' : '📱 Dica: no celular, use "Adicionar à tela inicial" (Safari: botão Compartilhar · Chrome: menu ⋮) pra abrir como app.';
    openSheet('#settingsSheet');
  }
  function updateLinks() {
    const owner = $('#gOwner').value.trim() || DEFAULT_OWNER;
    const repo = $('#gRepo').value.trim() || DEFAULT_REPO;
    $('#lnkRepo').href = `https://github.com/new?name=${encodeURIComponent(repo)}&visibility=private&description=${encodeURIComponent('Dados do meu app de gastos')}`;
    $('#lnkToken').href = `https://github.com/settings/personal-access-tokens/new?name=${encodeURIComponent('Minha Grana')}&description=${encodeURIComponent('Sincroniza o app de gastos com ' + repo)}&target_name=${encodeURIComponent(owner)}&expires_in=366&contents=write`;
  }
  $('#gOwner').addEventListener('input', updateLinks);
  $('#gRepo').addEventListener('input', updateLinks);
  $('#settingsBtn').addEventListener('click', openSettings);

  $('#sNome').addEventListener('change', (e) => { data.settings.nome = e.target.value.trim() || 'Minha Grana'; touchSettings(); });
  $('#sApelido').addEventListener('change', (e) => { data.settings.apelido = e.target.value.trim(); touchSettings(); });
  $('#sEmoji').addEventListener('change', (e) => { data.settings.emoji = e.target.value.trim() || '💸'; touchSettings(); });
  $('#sOrc').addEventListener('change', (e) => { const v = parseMoney(e.target.value); data.settings.orcamento = v > 0 ? v : 0; touchSettings(); });

  function renderSwatches() {
    const cur = data.settings.accent;
    $('#swatches').innerHTML = ACCENTS.map((c) => `<button class="swatch ${c === cur ? 'on' : ''}" data-c="${c}" style="background:${c}" aria-label="Cor ${c}"></button>`).join('')
      + `<input type="color" id="customAccent" value="${esc(cur)}" aria-label="Outra cor">`;
    $('#customAccent').addEventListener('input', (e) => { data.settings.accent = e.target.value; touchSettings(); });
  }
  $('#swatches').addEventListener('click', (e) => {
    const b = e.target.closest('.swatch'); if (!b) return;
    data.settings.accent = b.dataset.c; touchSettings(); renderSwatches();
  });
  function renderThemeSeg() {
    document.querySelectorAll('#themeSeg button').forEach((b) => b.classList.toggle('on', b.dataset.theme === data.settings.tema));
  }
  $('#themeSeg').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    data.settings.tema = b.dataset.theme; touchSettings(); renderThemeSeg();
  });
  matchMedia('(prefers-color-scheme: light)').addEventListener?.('change', applyTheme);

  function renderCatList() {
    $('#catList').innerHTML = cats().map((c) => `
      <li data-id="${esc(c.id)}">
        <input class="field emoji-in" data-f="emoji" value="${esc(c.emoji)}" maxlength="4" aria-label="Emoji">
        <input class="field" data-f="nome" value="${esc(c.nome)}" maxlength="24" aria-label="Nome">
        <input type="color" data-f="cor" value="${esc(c.cor)}" aria-label="Cor">
        <button class="del-btn" data-del aria-label="Remover categoria">✕</button>
      </li>`).join('');
  }
  $('#catList').addEventListener('change', (e) => {
    const li = e.target.closest('li'); const f = e.target.dataset.f; if (!li || !f) return;
    const c = data.categories.find((x) => x.id === li.dataset.id); if (!c) return;
    const v = e.target.value.trim(); if (!v) { renderCatList(); return; }
    c[f] = v; c.updatedAt = now(); save();
  });
  $('#catList').addEventListener('click', (e) => {
    if (!e.target.closest('[data-del]')) return;
    const li = e.target.closest('li');
    const c = data.categories.find((x) => x.id === li.dataset.id); if (!c) return;
    const n = liveExpenses().filter((x) => x.cat === c.id).length;
    if (!confirm(n ? `Remover "${c.nome}"? Os ${n} gastos dela continuam salvos, mas aparecem como "sem categoria".` : `Remover "${c.nome}"?`)) return;
    c.deleted = true; c.updatedAt = now(); save(); renderCatList();
  });
  $('#addCat').addEventListener('click', () => {
    const nome = $('#newCatName').value.trim();
    if (!nome) { toast('Dá um nome pra categoria'); return; }
    const t = now();
    data.categories.push({ id: uid(), nome, emoji: $('#newCatEmoji').value.trim() || '🏷️', cor: $('#newCatColor').value, ordem: data.categories.length, createdAt: t, updatedAt: t });
    $('#newCatName').value = ''; $('#newCatEmoji').value = '';
    save(); renderCatList(); toast('Categoria criada ✓');
  });

  // ---------- export / import ----------
  function download(name, text, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  $('#expCsv').addEventListener('click', () => {
    const rows = [['Data', 'Descrição', 'Categoria', 'Pagamento', 'Valor']];
    liveExpenses().sort((a, b) => a.data.localeCompare(b.data)).forEach((e) =>
      rows.push([e.data, e.desc || '', catById(e.cat).nome, e.pag || '', (e.valor / 100).toFixed(2).replace('.', ',')]));
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\r\n');
    download(`gastos-${todayStr()}.csv`, '﻿' + csv, 'text/csv;charset=utf-8');
  });
  $('#expJson').addEventListener('click', () => download(`grana-backup-${todayStr()}.json`, JSON.stringify(data, null, 1), 'application/json'));
  $('#impJson').addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const incoming = JSON.parse(await f.text());
      if (!Array.isArray(incoming.expenses)) throw new Error('arquivo inválido');
      data = merge(data, incoming); save(); render(); openSettings();
      toast('Backup importado ✓');
    } catch (err) { toast('Não consegui ler esse arquivo'); }
    e.target.value = '';
  });

  // ---------- merge (last write wins por item) ----------
  function mergeList(a = [], b = []) {
    const map = new Map();
    [...a, ...b].forEach((it) => {
      const cur = map.get(it.id);
      if (!cur || (it.updatedAt || 0) > (cur.updatedAt || 0)) map.set(it.id, it);
    });
    return [...map.values()];
  }
  function merge(local, remote) {
    const ls = local.settings || {}, rs = remote.settings || {};
    return {
      ...local,
      v: 1,
      expenses: mergeList(local.expenses, remote.expenses),
      categories: mergeList(local.categories, remote.categories),
      settings: (rs.updatedAt || 0) > (ls.updatedAt || 0) ? { ...ls, ...rs } : ls,
    };
  }
  const canon = (d) => JSON.stringify({
    e: [...d.expenses].sort((a, b) => a.id.localeCompare(b.id)),
    c: [...d.categories].sort((a, b) => a.id.localeCompare(b.id)),
    s: d.settings,
  });

  // ---------- GitHub sync ----------
  const b64encode = (str) => { const bytes = new TextEncoder().encode(str); let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(bin); };
  const b64decode = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, '')), (c) => c.charCodeAt(0)));

  async function gh(method, body) {
    const url = `https://api.github.com/repos/${encodeURIComponent(sync.owner)}/${encodeURIComponent(sync.repo)}/contents/${DATA_PATH}`;
    const res = await fetch(url + (method === 'GET' ? `?t=${Date.now()}` : ''), {
      method,
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${sync.token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    return res;
  }

  function setDot(state) { const d = $('#syncDot'); d.className = 'sync-dot ' + (state || ''); }

  let syncing = false, pending = false, syncTimer;
  function scheduleSync() {
    if (!sync.token) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => doSync(), 1500);
  }

  async function doSync({ manual } = {}) {
    if (!sync.token) { if (manual) openSettings(); return; }
    if (!navigator.onLine) { setDot('err'); if (manual) toast('Sem internet — sincroniza quando voltar'); return; }
    if (syncing) { pending = true; return; }
    syncing = true; setDot('busy');
    try {
      for (let attempt = 0; attempt < 3; attempt++) {
        const res = await gh('GET');
        let remote = null, sha;
        if (res.status === 404) {
          // arquivo ainda não existe (ou repo/token errado — checado abaixo no PUT)
        } else if (res.ok) {
          const j = await res.json();
          sha = j.sha;
          remote = JSON.parse(b64decode(j.content || '') || '{}');
        } else {
          throw await ghError(res);
        }
        const merged = remote ? merge(data, remote) : data;
        data = merged;
        save({ silent: true });
        if (remote && canon(merged) === canon(remote)) break; // nada a enviar
        const put = await gh('PUT', {
          message: `atualiza gastos (${new Date().toISOString()})`,
          content: b64encode(JSON.stringify(merged, null, 1)),
          ...(sha ? { sha } : {}),
        });
        if (put.ok) break;
        if (put.status === 409 || put.status === 422) continue; // alguém salvou junto, tenta de novo
        throw await ghError(put);
      }
      sync.lastSync = now(); saveSync();
      setDot('ok'); render();
      if (manual) toast('Sincronizado ✓');
    } catch (err) {
      console.warn(err);
      setDot('err');
      toast(err.message || 'Falha ao sincronizar');
    } finally {
      syncing = false;
      if (pending) { pending = false; scheduleSync(); }
    }
  }
  async function ghError(res) {
    let msg = '';
    try { msg = (await res.json()).message || ''; } catch {}
    if (res.status === 401) return new Error('Token inválido ou expirado. Gere outro em Ajustes.');
    if (res.status === 403) return new Error('O token não tem permissão de escrita nesse repositório.');
    if (res.status === 404) return new Error('Repositório não encontrado (ou o token não tem acesso a ele).');
    return new Error(`GitHub: ${res.status} ${msg}`);
  }

  $('#gConnect').addEventListener('click', async () => {
    const owner = $('#gOwner').value.trim(), repo = $('#gRepo').value.trim(), tok = $('#gToken').value.trim();
    if (!owner || !repo) { toast('Preencha usuário e repositório'); return; }
    const token = tok && !tok.startsWith('••') ? tok : sync.token;
    if (!token) { toast('Cole o token'); return; }
    $('#gStatus').textContent = 'Testando conexão…';
    try {
      const r = await fetch(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`, {
        cache: 'no-store', headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' },
      });
      if (!r.ok) throw await ghError(r);
      const info = await r.json();
      if (!info.private && !confirm('Atenção: esse repositório é PÚBLICO e qualquer pessoa veria seus gastos. Conectar mesmo assim?')) {
        $('#gStatus').textContent = 'Cancelado. Deixe o repositório como Private.'; return;
      }
      if (info.permissions && !info.permissions.push) throw new Error('O token não tem permissão de escrita (Contents: Read and write).');
      Object.assign(sync, { owner, repo, token, lastSync: 0 });
      saveSync();
      $('#gToken').value = '••••••••••••';
      $('#gStatus').textContent = `Conectado a ${owner}/${repo} ${info.private ? '🔒' : ''}`;
      await doSync({ manual: true });
    } catch (err) {
      $('#gStatus').textContent = '⚠️ ' + err.message;
    }
  });
  $('#gDisconnect').addEventListener('click', () => {
    if (!sync.token) return;
    if (!confirm('Desconectar este aparelho? Os dados continuam aqui e no GitHub, só para de sincronizar.')) return;
    sync = {}; saveSync(); setDot(''); openSettings(); render();
  });
  $('#syncBtn').addEventListener('click', () => doSync({ manual: true }));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') doSync(); });
  window.addEventListener('online', () => doSync());

  // ---------- boot ----------
  render();
  if (sync.token) { setDot('ok'); doSync(); }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
