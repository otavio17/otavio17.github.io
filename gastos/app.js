/* Minha Grana v3 — controle financeiro em modo jogo (herói, loja, jornada, batalhas).
 * Dados: localStorage deste aparelho (+ sincronização opcional com um repo PRIVADO do GitHub).
 * Nada pessoal fica no código publicado.
 */
const LS = 'grana.v2';
const LS_DEMO = 'grana.v2.demo';
const LS_MODE = 'grana.mode';
const LS_SYNC = 'grana.sync.v1';
const LS_PIN = 'grana.pin';
const LS_SEEN = 'grana.seenBadges';
const LISTS = ['expenses', 'categories', 'bills', 'cards', 'debts', 'dreams', 'incomes', 'pays', 'events', 'investments'];
const ACCENTS = ['#3b5bfd', '#7c5cff', '#12a571', '#f97316', '#e5487a', '#151826'];

// ---------------- utils ----------------
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const now = () => Date.now();
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const money = (c) => BRL.format((c || 0) / 100);
const moneyShort = (c) => { const v = (c || 0) / 100; return Math.abs(v) >= 10000 ? 'R$ ' + (v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil' : money(c).replace(/,00$/, ''); };
const parseMoney = (s) => {
  s = String(s ?? '').replace(/[R$\s]/g, '');
  if (!s) return NaN;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if ((s.match(/\./g) || []).length > 1) s = s.replace(/\./g, '');
  const v = Number(s); return Number.isFinite(v) ? Math.round(v * 100) : NaN;
};
const toInput = (c) => (c ? (c / 100).toFixed(2).replace('.', ',') : '');
const dstr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => dstr(new Date());
const parseD = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d || 1); };
const ymOf = (s) => s.slice(0, 7);
const ymAdd = (ym, n) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
const daysIn = (ym) => { const [y, m] = ym.split('-').map(Number); return new Date(y, m, 0).getDate(); };
const dayOf = (ym, d) => `${ym}-${pad(Math.min(d, daysIn(ym)))}`;
const diffDays = (a, b) => Math.round((parseD(a) - parseD(b)) / 864e5);
const MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MES3 = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const DOW = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const DOWL = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const ymLabel = (ym) => { const [y, m] = ym.split('-').map(Number); return `${MES[m - 1]} ${y}`; };
const weekStart = (s = today()) => { const d = parseD(s); const k = (d.getDay() + 6) % 7; d.setDate(d.getDate() - k); return dstr(d); };

// ---------------- dados ----------------
const DEFAULT_CATS = [
  ['mercado', 'Mercado', '#12a571'], ['delivery', 'Delivery / iFood', '#f97316'], ['alimentacao', 'Comer fora', '#f5b82e'],
  ['transporte', 'Transporte', '#3b82f6'], ['casa', 'Casa e contas', '#64748b'], ['saude', 'Saúde', '#e5487a'],
  ['remedios', 'Remédios', '#ec4899'], ['lazer', 'Lazer', '#7c5cff'], ['compras', 'Compras', '#0ea5e9'],
  ['assinaturas', 'Assinaturas', '#8b5cf6'], ['viagem', 'Viagem de trabalho', '#14b8a6'], ['outros', 'Outros', '#94a3b8'],
];
function blank() {
  const d = { v: 2, settings: { nome: 'Minha Grana', apelido: '', accent: ACCENTS[0], updatedAt: 0 } };
  LISTS.forEach((k) => (d[k] = []));
  d.categories = DEFAULT_CATS.map(([id, nome, cor], i) => ({ id, nome, cor, ordem: i, updatedAt: 0 }));
  return d;
}
function normalize(d) {
  const b = blank();
  const out = { ...b, ...d, settings: { ...b.settings, ...(d.settings || {}) } };
  LISTS.forEach((k) => { if (!Array.isArray(out[k])) out[k] = []; });
  b.categories.forEach((c) => { if (!out.categories.some((x) => x.id === c.id)) out.categories.push(c); });
  out.v = 2;
  return out;
}
function migrateV1() {
  try {
    const raw = localStorage.getItem('grana.data.v1'); if (!raw) return null;
    const o = JSON.parse(raw); const d = blank();
    const pagMap = { Pix: 'pix', 'Débito': 'debito', Dinheiro: 'dinheiro', Boleto: 'pix', 'Crédito': 'pix', Outro: 'pix' };
    d.expenses = (o.expenses || []).map((e) => ({ ...e, pag: pagMap[e.pag] || 'pix', parcelas: 1 }));
    (o.categories || []).forEach((c) => { if (!d.categories.some((x) => x.id === c.id)) d.categories.push({ id: c.id, nome: c.nome, cor: c.cor, ordem: 50, updatedAt: c.updatedAt || 0, deleted: c.deleted }); });
    if (o.settings) { d.settings.nome = o.settings.nome || d.settings.nome; d.settings.apelido = o.settings.apelido || ''; }
    return d;
  } catch { return null; }
}

let mode = localStorage.getItem(LS_MODE) === 'demo' ? 'demo' : 'real';
let data = loadData();
function loadData() {
  try {
    const raw = localStorage.getItem(mode === 'demo' ? LS_DEMO : LS);
    if (raw) return normalize(JSON.parse(raw));
  } catch (e) { console.warn(e); }
  if (mode === 'demo') return demoData();
  return migrateV1() || blank();
}
let sync = (() => { try { return JSON.parse(localStorage.getItem(LS_SYNC)) || {}; } catch { return {}; } })();
const saveSync = () => localStorage.setItem(LS_SYNC, JSON.stringify(sync));
function save(opts = {}) {
  try { localStorage.setItem(mode === 'demo' ? LS_DEMO : LS, JSON.stringify(data)); }
  catch (e) { toast('Sem espaço no aparelho. Tente fotos menores.'); }
  if (!opts.silent && mode === 'real') scheduleSync();
}
const live = (k) => data[k].filter((x) => !x.deleted);
const byId = (k, id) => data[k].find((x) => x.id === id);
function upsert(k, obj) {
  obj.updatedAt = now();
  const i = data[k].findIndex((x) => x.id === obj.id);
  if (i >= 0) data[k][i] = obj; else data[k].push(obj);
}
function remove(k, id) { const o = byId(k, id); if (o) { o.deleted = true; o.updatedAt = now(); } }
const cat = (id) => data.categories.find((c) => c.id === id) || { id, nome: 'Outros', cor: '#94a3b8' };

// ---------------- jogo: XP, nível, sequência ----------------
const LEVEL_TITLES = ['Novato', 'Aprendiz', 'Organizador', 'Estrategista', 'Guardião da Grana', 'Mestre das Contas', 'Lenda Financeira'];
const need = (n) => 150 + (n - 1) * 100;
function levelInfo(xp) {
  let n = 1, rest = xp;
  while (rest >= need(n)) { rest -= need(n); n++; }
  return { n, cur: rest, need: need(n), title: LEVEL_TITLES[Math.min(n - 1, LEVEL_TITLES.length - 1)] + (n > LEVEL_TITLES.length ? ` ${n}` : '') };
}
const totalXP = () => live('events').reduce((a, e) => a + (e.xp || 0), 0);
function eventDays() { return [...new Set(live('events').map((e) => dstr(new Date(e.t))))].sort(); }
function streakInfo() {
  const days = new Set(eventDays());
  let cur = 0; const d = new Date();
  if (!days.has(dstr(d))) d.setDate(d.getDate() - 1);
  while (days.has(dstr(d))) { cur++; d.setDate(d.getDate() - 1); }
  let best = 0, run = 0, prev = null;
  [...days].sort().forEach((s) => { run = prev && diffDays(s, prev) === 1 ? run + 1 : 1; best = Math.max(best, run); prev = s; });
  return { cur, best };
}
function addEvent(tipo, xp, { id, ref, x, y, silent, coins } = {}) {
  const before = levelInfo(totalXP()).n;
  const ev = { id: id || uid(), t: now(), tipo, xp, ref };
  if (coins !== undefined) ev.coins = coins;
  const old = byId('events', ev.id);
  if (old && !old.deleted) return false;
  upsert('events', ev);
  const c = evCoins(ev);
  if ((xp > 0 || c > 0) && !silent) { floatXP(`${xp > 0 ? `+${xp} XP` : ''}${c > 0 ? ` +${c} ${coinIco(1)}` : ''}`, x, y); sfx('coin'); }
  const after = levelInfo(totalXP()).n;
  if (after > before) setTimeout(() => levelUp(after), 700);
  return true;
}
function dropEvent(id) { const e = byId('events', id); if (e && !e.deleted) { e.deleted = true; e.updatedAt = now(); } }

// ---------------- cálculos ----------------
const cards = () => live('cards');
const cardName = (id) => byId('cards', id)?.nome || 'Cartão';
const isCard = (pag) => !!byId('cards', pag);
function invoiceYm(card, date) {
  const venc = card.venc || 10;
  const fecha = card.fecha || (venc > 7 ? venc - 7 : venc + 24);
  let ym = ymOf(date);
  if (parseD(date).getDate() > fecha) ym = ymAdd(ym, 1);
  if (venc <= fecha) ym = ymAdd(ym, 1);
  return ym;
}
function cardInstallments(cardId) {
  const card = byId('cards', cardId); if (!card) return [];
  const out = [];
  live('expenses').filter((e) => e.pag === cardId).forEach((e) => {
    const n = Math.max(1, e.parcelas || 1), first = invoiceYm(card, e.data);
    const per = Math.floor(e.valor / n), last = e.valor - per * (n - 1);
    for (let i = 0; i < n; i++) out.push({ ym: ymAdd(first, i), valor: i === n - 1 ? last : per, e, i: i + 1, n });
  });
  return out;
}
function invoice(cardId, ym) {
  const card = byId('cards', cardId);
  const manual = card?.manual?.[ym] || 0;
  return manual + cardInstallments(cardId).filter((p) => p.ym === ym).reduce((a, p) => a + p.valor, 0);
}
const payId = (kind, id, date) => `${kind}:${id}:${date}`;
const isPaid = (pid) => { const p = byId('pays', pid); return p && !p.deleted ? p : null; };
const debtPaid = (id) => live('pays').filter((p) => p.kind === 'debt' && p.ref === id).reduce((a, p) => a + p.valor, 0);
const dreamSaved = (id) => live('pays').filter((p) => p.kind === 'dream' && p.ref === id).reduce((a, p) => a + p.valor, 0);

function agenda(ym) {
  const items = [];
  live('bills').forEach((b) => {
    if (b.freq === 'semanal') {
      for (let d = 1; d <= daysIn(ym); d++) {
        const ds = `${ym}-${pad(d)}`;
        if (parseD(ds).getDay() === Number(b.dow ?? 5)) items.push({ kind: 'bill', ref: b, id: b.id, nome: b.nome, valor: b.valor, date: ds, out: true, meta: 'toda ' + DOWL[b.dow ?? 5] });
      }
    } else items.push({ kind: 'bill', ref: b, id: b.id, nome: b.nome, valor: b.valor, date: dayOf(ym, b.dia || 1), out: true, meta: b.variavel ? 'valor muda todo mês' : 'fixa' });
  });
  cards().forEach((c) => {
    const v = invoice(c.id, ym);
    if (v > 0) items.push({ kind: 'card', ref: c, id: c.id, nome: `Fatura ${c.nome}`, valor: v, date: dayOf(ym, c.venc || 10), out: true, meta: c.tipo === 'credito' ? 'crédito' : 'cartão' });
  });
  live('debts').forEach((d) => {
    if (!d.parcela || !d.dia) return;
    const left = d.total - debtPaid(d.id);
    const pid = payId('debt', d.id, dayOf(ym, d.dia));
    if (left <= 0 && !isPaid(pid)) return;
    const paidRec = isPaid(pid);
    items.push({ kind: 'debt', ref: d, id: d.id, nome: d.nome, valor: paidRec ? paidRec.valor : Math.min(d.parcela, left), date: dayOf(ym, d.dia), out: true, meta: 'parcela de chefão', boss: true });
  });
  live('incomes').forEach((i) => {
    if (i.tipo === 'fixo') items.push({ kind: 'inc', ref: i, id: i.id, nome: i.nome, valor: i.valor, date: dayOf(ym, i.dia || 5), out: false, meta: 'entrada fixa' });
    else if (i.data && ymOf(i.data) === ym && i.status !== 'proposta') items.push({ kind: 'extra', ref: i, id: i.id, nome: i.nome, valor: i.valor, date: i.data, out: false, meta: 'extra', paidOverride: i.status === 'recebido' });
  });
  const t = today();
  // não cobra o que venceu antes de você cadastrar (a não ser que já esteja marcado ou seja fatura informada à mão)
  const kept = items.filter((it) => {
    const c = it.ref.createdAt; if (!c || it.kind === 'extra') return true;
    if (it.kind === 'card' && it.ref.manual?.[ym]) return true;
    return it.date >= dstr(new Date(c)) || isPaid(payId(it.kind, it.id, it.date));
  });
  items.length = 0; items.push(...kept);
  items.forEach((it) => {
    it.pid = payId(it.kind, it.id, it.date);
    it.paid = it.kind === 'extra' ? it.paidOverride : !!isPaid(it.pid);
    it.status = it.paid ? 'done' : it.date < t ? 'late' : it.date === t ? 'today' : diffDays(it.date, t) <= 3 ? 'soon' : 'later';
  });
  return items.sort((a, b) => a.date.localeCompare(b.date) || (b.out - a.out));
}
function monthSummary(ym) {
  const ag = agenda(ym);
  const inc = ag.filter((i) => !i.out).reduce((a, i) => a + i.valor, 0);
  const outAg = ag.filter((i) => i.out).reduce((a, i) => a + i.valor, 0);
  const cash = live('expenses').filter((e) => ymOf(e.data) === ym && !isCard(e.pag) && !e.reemb).reduce((a, e) => a + e.valor, 0);
  const debtsExtra = live('pays').filter((p) => p.kind === 'debt' && p.date && ymOf(p.date) === ym && !p.id.startsWith('debt:')).reduce((a, p) => a + p.valor, 0);
  const dreams = live('pays').filter((p) => (p.kind === 'dream' || p.kind === 'inv') && p.date && ymOf(p.date) === ym).reduce((a, p) => a + p.valor, 0);
  const out = outAg + cash + debtsExtra;
  return { inc, outAg, cash, debtsExtra, dreams, out, sobra: inc - out - dreams, ag };
}
function debtsSorted() {
  const score = (d) => (d.serasa ? 0 : 10) + (d.urgente ? 0 : 5) + ({ pessoa: 1, juros: 2, banco: 3, loja: 3, emprestimo: 4, outro: 4 }[d.tipo] ?? 4);
  return live('debts').map((d) => ({ ...d, pago: debtPaid(d.id) })).sort((a, b) => {
    const da = a.pago >= a.total, db = b.pago >= b.total;
    if (da !== db) return da ? 1 : -1;
    return score(a) - score(b) || (a.total - a.pago) - (b.total - b.pago);
  });
}
function bossHpRatio() {
  const ds = live('debts'); const tot = ds.reduce((a, d) => a + d.total, 0);
  if (!tot) return 1;
  return Math.max(0, ds.reduce((a, d) => a + Math.max(0, d.total - debtPaid(d.id)), 0) / tot);
}
function dreamRatio() {
  const ds = live('dreams'); const meta = ds.reduce((a, d) => a + d.meta, 0);
  return meta ? Math.min(1, ds.reduce((a, d) => a + Math.min(d.meta, dreamSaved(d.id)), 0) / meta) : 0;
}
const fmtDay = (s) => { const d = parseD(s); const k = diffDays(s, today()); return k === 0 ? 'hoje' : k === 1 ? 'amanhã' : k === -1 ? 'ontem' : `${DOW[d.getDay()]}, ${d.getDate()}/${pad(d.getMonth() + 1)}`; };

function missions() {
  const t = today(), ym = ymOf(t);
  const ag = [...agenda(ymAdd(ym, -1)), ...agenda(ym), ...agenda(ymAdd(ym, 1))].filter((i) => !i.paid && i.out && diffDays(i.date, t) <= 3 && diffDays(i.date, t) >= -45);
  const ms = [];
  const rank = (i) => (i.boss && (i.ref.serasa || i.ref.urgente) ? 0 : 1);
  ag.filter((i) => i.status === 'late').sort((a, b) => a.date.localeCompare(b.date)).forEach((i) => ms.push({ p: rank(i) ? 2 : 0, kind: 'pay', it: i, titulo: `Pagar ${i.nome}`, sub: `Atrasada desde ${fmtDay(i.date)}. Quanto antes, menos juros.`, urgent: true }));
  debtsSorted().filter((d) => d.pago < d.total && (d.serasa || d.urgente) && !(d.parcela && d.dia)).forEach((d) => ms.push({ p: d.serasa ? 1 : 2.5, kind: 'attack', d, titulo: `Atacar o chefão ${d.nome}`, sub: d.serasa ? 'Está no Serasa. Pagar começa a limpar seu nome.' : 'Marcado como urgente.', urgent: true }));
  ag.filter((i) => i.status === 'today').forEach((i) => ms.push({ p: 1.5, kind: 'pay', it: i, titulo: `Pagar ${i.nome}`, sub: 'Vence hoje. Pagando hoje não tem multa.', urgent: true }));
  ag.filter((i) => i.status === 'soon').forEach((i) => ms.push({ p: 3, kind: 'pay', it: i, titulo: `Pagar ${i.nome}`, sub: `Vence ${fmtDay(i.date)}.` }));
  ms.sort((a, b) => a.p - b.p);
  const reemb = live('expenses').filter((e) => e.reemb && !e.reembOk);
  if (reemb.length) ms.push({ kind: 'reemb', titulo: 'Cobrar reembolso da empresa', sub: `${reemb.length} gasto(s) esperando: ${money(reemb.reduce((a, e) => a + e.valor, 0))}.` });
  if (!live('expenses').some((e) => e.data === t)) ms.push({ kind: 'add', titulo: 'Lançar os gastos de hoje', sub: 'Leva 10 segundos e mantém sua sequência.' });
  const dr = live('dreams').find((d) => dreamSaved(d.id) < d.meta);
  if (dr) ms.push({ kind: 'dream', d: dr, titulo: `Guardar um pouco pro sonho ${dr.nome}`, sub: `Faltam ${money(dr.meta - dreamSaved(dr.id))}.` });
  return ms;
}

function challenges() {
  const ws = weekStart(), we = dstr(new Date(parseD(ws).getTime() + 6 * 864e5 + 3600e3));
  const inWeek = (s) => s >= ws && s <= we;
  const cday = (e) => dstr(new Date(e.createdAt || parseD(e.data)));
  const days = new Set(live('expenses').filter((e) => inWeek(cday(e))).map(cday)).size;
  const paidOnTime = live('pays').filter((p) => ['bill', 'card', 'debt'].includes(p.kind) && p.date && inWeek(p.date) && p.onTime).length;
  const deliv = live('expenses').filter((e) => inWeek(e.data) && e.cat === 'delivery').length;
  const saved = live('pays').filter((p) => p.kind === 'dream' && p.date && inWeek(p.date)).reduce((a, p) => a + p.valor, 0);
  const hits = live('pays').filter((p) => p.kind === 'debt' && p.date && inWeek(p.date)).length;
  const isSunday = new Date().getDay() === 0;
  const list = [
    { key: 'lancar', nome: 'Lançar gastos em 5 dias diferentes', prog: Math.min(days, 5), max: 5, txt: `${Math.min(days, 5)}/5`, xp: 80, done: days >= 5, cor: '#3b5bfd', bg: '#eef1ff' },
    { key: 'emdia', nome: 'Pagar 3 contas até o vencimento', prog: Math.min(paidOnTime, 3), max: 3, txt: `${Math.min(paidOnTime, 3)}/3`, xp: 100, done: paidOnTime >= 3, cor: '#12a571', bg: '#e6f6ef' },
    { key: 'delivery', nome: 'Delivery no máximo 2x na semana', prog: Math.max(0, 2 - deliv), max: 2, txt: deliv > 2 ? '✕' : `${deliv}/2`, xp: 60, done: deliv <= 2 && isSunday, fail: deliv > 2, cor: '#f97316', bg: '#fff1e6', hint: deliv > 2 ? 'passou esta semana, segunda tem outra chance' : !isSunday ? 'segura até domingo pra resgatar' : '' },
    { key: 'sonho', nome: 'Guardar R$ 100 pros sonhos', prog: Math.min(saved, 10000), max: 10000, txt: saved >= 10000 ? '100' : String(Math.floor(saved / 100)), xp: 70, done: saved >= 10000, cor: '#d39314', bg: '#fff5d9' },
    { key: 'chefao', nome: 'Dar pelo menos 1 golpe num chefão', prog: Math.min(hits, 1), max: 1, txt: `${Math.min(hits, 1)}/1`, xp: 50, done: hits >= 1, cor: '#7c5cff', bg: '#f1edff' },
  ];
  list.forEach((c) => { c.id = `chal:${ws}:${c.key}`; const e = byId('events', c.id); c.claimed = !!(e && !e.deleted); });
  return list;
}
function badges() {
  const st = streakInfo(), lv = levelInfo(totalXP()).n;
  const onTime = live('pays').filter((p) => p.onTime && p.kind !== 'debt').length;
  const dead = live('debts').filter((d) => d.total > 0 && debtPaid(d.id) >= d.total);
  const ps = monthSummary(ymAdd(ymOf(today()), -1));
  return [
    { id: 'primeiro', nome: 'Primeiro passo', sub: 'lançou um gasto', ok: live('expenses').length > 0, s: '1º' },
    { id: 'seq7', nome: '7 dias seguidos', sub: `recorde: ${st.best}`, ok: st.best >= 7, s: '7d' },
    { id: 'emdia10', nome: 'Pontual', sub: `${Math.min(onTime, 10)}/10 em dia`, ok: onTime >= 10, s: '10' },
    { id: 'chefao', nome: 'Caçador', sub: 'derrotou um chefão', ok: dead.length > 0, s: 'KO' },
    { id: 'nomelimpo', nome: 'Nome limpo', sub: 'quitou dívida do Serasa', ok: dead.some((d) => d.serasa), s: 'OK' },
    { id: 'sonhador', nome: 'Sonhador', sub: 'criou um sonho', ok: live('dreams').length > 0, s: '★' },
    { id: 'meio', nome: 'Meio caminho', sub: 'sonho em 50%', ok: live('dreams').some((d) => dreamSaved(d.id) >= d.meta / 2), s: '½' },
    { id: 'azul', nome: 'Mês no azul', sub: 'fechou o mês sobrando', ok: ps.inc > 0 && ps.sobra > 0, s: '+' },
    { id: 'nivel5', nome: 'Nível 5', sub: 'chegou lá', ok: lv >= 5, s: 'V' },
    { id: 'reemb', nome: 'Cobrador', sub: 'recebeu reembolso', ok: live('expenses').some((e) => e.reembOk), s: 'R$' },
  ];
}
function quests() {
  return [
    { id: 'q:entradas', nome: 'Cadastrar o que entra (salário PJ, extras)', ok: live('incomes').length > 0, tab: 'entradas', xp: 40 },
    { id: 'q:contas', nome: 'Cadastrar as contas fixas (aluguel, luz, internet…)', ok: live('bills').length > 0, tab: 'contas', xp: 40 },
    { id: 'q:cartoes', nome: 'Cadastrar seus cartões e créditos', ok: live('cards').length > 0, tab: 'cartoes', xp: 40 },
    { id: 'q:chefoes', nome: 'Encarar os chefões (dívidas)', ok: live('debts').length > 0, tab: 'chefoes', xp: 40 },
    { id: 'q:sonhos', nome: 'Criar seu primeiro sonho com foto', ok: live('dreams').length > 0, tab: 'sonhos', xp: 40 },
  ];
}
function checkQuests() { quests().forEach((q) => { if (q.ok) addEvent('quest', q.xp, { id: q.id }); }); }

// ---------------- jogo v3: moedas, loja, herói, missões diárias, baú, jornada, sons ----------------
const LS_SOUND = 'grana.sound';
const evCoins = (e) => (e.coins ?? Math.round((e.xp || 0) / 5));
const totalCoins = () => live('events').reduce((a, e) => a + evCoins(e), 0);
const hasEvent = (id) => { const e = byId('events', id); return !!(e && !e.deleted); };
const hashStr = (s) => { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const coinIco = (sm) => `<span class="coin${sm ? ' sm' : ''}"></span>`;

const THEMES = [
  { id: 'auto', nome: 'Ao vivo: hora e clima', preco: 0, prev: 'linear-gradient(90deg, #ffd59a 0 25%, #8fc3ff 25% 50%, #c0507a 50% 75%, #0a1226 75%)' },
  { id: 'noite', nome: 'Noite', preco: 0, prev: 'radial-gradient(circle at 70% 30%, #4da8c3 0, transparent 40%), linear-gradient(160deg, #17406a, #0a1226)', dark: true },
  { id: 'ceu', nome: 'Céu claro', preco: 0, prev: 'linear-gradient(160deg, #dfe7ff, #f4f6fb)' },
  { id: 'por', nome: 'Pôr do sol', preco: 60, prev: 'linear-gradient(160deg, #ffb27a, #c0507a 45%, #1a0f2a)', dark: true },
  { id: 'menta', nome: 'Menta', preco: 60, prev: 'linear-gradient(160deg, #b6ecd6, #f1faf6)' },
  { id: 'algodao', nome: 'Algodão-doce', preco: 80, prev: 'linear-gradient(160deg, #f6c9e6, #e6d9fb)' },
  { id: 'dourado', nome: 'Dourado', preco: 150, prev: 'radial-gradient(circle at 70% 30%, #f5d27a 0, transparent 45%), linear-gradient(160deg, #4a3a12, #0e0c18)', dark: true },
];
const SKIN_LIST = [
  { id: 'azul', nome: 'Azul', preco: 0, cor: '#3b5bfd' }, { id: 'verde', nome: 'Verde', preco: 40, cor: '#12a571' },
  { id: 'vermelho', nome: 'Vermelho', preco: 40, cor: '#e5484d' }, { id: 'ninja', nome: 'Ninja', preco: 80, cor: '#262a3d' },
  { id: 'dourado', nome: 'Dourado', preco: 200, cor: '#f5b82e' },
];
const DECOR_LIST = [
  { id: 'baloes', nome: 'Balões', preco: 40, ico: '🎈' }, { id: 'fonte', nome: 'Fonte', preco: 50, ico: '⛲' },
  { id: 'lago', nome: 'Lago com pato', preco: 60, ico: '🦆' }, { id: 'cerejeiras', nome: 'Cerejeiras', preco: 70, ico: '🌸' },
  { id: 'moinho', nome: 'Moinho', preco: 90, ico: '🌾' }, { id: 'farol', nome: 'Farol', preco: 120, ico: '💡' },
];
const SHOP = { temas: THEMES, heroi: SKIN_LIST, ilha: DECOR_LIST };
const GEAR = [{ n: 2, nome: 'Boné' }, { n: 3, nome: 'Capa' }, { n: 4, nome: 'Espada e escudo' }, { n: 5, nome: 'Coroa' }, { n: 6, nome: 'Asas e aura' }];
const curTheme = () => (THEMES.some((t) => t.id === data.settings.theme) ? data.settings.theme : 'auto');
// ---------------- clima e hora do dia (tema "Ao vivo")
const LS_CLIMA = 'grana.clima', LS_GEO = 'grana.geo';
const DARK_THEMES = ['noite', 'por', 'dourado', 'nublado'];
const WX = { limpo: ['☀️', 'Céu limpo'], nublado: ['☁️', 'Nublado'], chuva: ['🌧️', 'Chovendo'], tempestade: ['⛈️', 'Tempestade'], neve: ['❄️', 'Frio com neve'] };
function wxKind(c) { if (c == null) return null; if (c <= 1) return 'limpo'; if (c === 2) return 'limpo'; if (c <= 48) return 'nublado'; if (c <= 67 || (c >= 80 && c <= 82)) return 'chuva'; if (c <= 77 || c === 85 || c === 86) return 'neve'; if (c >= 95) return 'tempestade'; return 'nublado'; }
function clima() { try { const c = JSON.parse(localStorage.getItem(LS_CLIMA) || 'null'); return c && Date.now() - c.at < 3 * 3600e3 ? c : null; } catch { return null; } }
function dayPhase(h = new Date().getHours() + new Date().getMinutes() / 60) { return h >= 5 && h < 7 ? 'amanhecer' : h >= 7 && h < 17 ? 'dia' : h >= 17 && h < 19 ? 'por' : 'noite'; }
function liveWeather() { const c = clima(), ph = dayPhase(); return { kind: wxKind(c?.code) || 'limpo', night: ph === 'noite', phase: ph, temp: c?.temp, has: !!c }; }
function liveTheme() { const w = liveWeather(); if (w.phase === 'noite') return 'noite'; if (w.phase === 'por') return w.kind === 'limpo' ? 'por' : 'nublado'; if (w.kind !== 'limpo') return 'nublado'; return w.phase === 'amanhecer' ? 'amanhecer' : 'ceu'; }
const effTheme = () => (curTheme() === 'auto' ? liveTheme() : curTheme());
let wxBusy = false;
function fetchClima(lat, lon) {
  const u = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(2)}&longitude=${lon.toFixed(2)}&current=temperature_2m,weather_code,is_day&timezone=auto`;
  return fetch(u).then((r) => r.json()).then((j) => { if (!j.current) throw new Error('sem clima'); localStorage.setItem(LS_CLIMA, JSON.stringify({ at: Date.now(), code: j.current.weather_code, temp: Math.round(j.current.temperature_2m), lat: +lat.toFixed(2), lon: +lon.toFixed(2) })); render(); });
}
function ensureClima(force) {
  if (wxBusy || !navigator.geolocation || curTheme() !== 'auto') return;
  if (!force && localStorage.getItem(LS_GEO) === 'no') return;
  if (!$('#login')?.hidden) return;
  let c = null; try { c = JSON.parse(localStorage.getItem(LS_CLIMA) || 'null'); } catch {}
  if (!force && c && Date.now() - c.at < 30 * 60e3) return;
  wxBusy = true;
  if (c && !force) { fetchClima(c.lat, c.lon).catch(() => {}).finally(() => { wxBusy = false; }); return; }
  navigator.geolocation.getCurrentPosition((pos) => { localStorage.setItem(LS_GEO, 'ok'); fetchClima(pos.coords.latitude, pos.coords.longitude).catch(() => toast('Não consegui ver o tempo agora.')).finally(() => { wxBusy = false; }); },
    (e) => { wxBusy = false; if (e.code === 1) { localStorage.setItem(LS_GEO, 'no'); if (force) toast('Localização bloqueada. Libere nas permissões do navegador pra ver o tempo.'); } },
    { enableHighAccuracy: false, timeout: 15000, maximumAge: 30 * 60e3 });
}
function wxSheet() {
  const w = liveWeather(), auto = curTheme() === 'auto';
  const ph = { amanhecer: '🌅 Amanhecendo', dia: '🌤️ Dia', por: '🌇 Pôr do sol', noite: '🌙 Noite' }[w.phase];
  openSheet(`<h3>Visual ao vivo</h3><p class="muted">${auto ? 'As cores e a ilha mudam com a hora do dia e o tempo da sua cidade. De manhã fica claro, no fim da tarde vira pôr do sol, à noite fica azul-noite. Se chover, chove na ilha também.' : 'Você está usando um tema fixo. Escolha "Ao vivo" pra cores mudarem com a hora e o tempo.'}</p>
    <div class="stat-grid" style="grid-template-columns:repeat(2,minmax(0,1fr));margin:14px 0"><div class="stat"><span>Agora</span><b>${ph}</b></div><div class="stat"><span>Tempo</span><b>${w.has ? `${WX[w.kind][0]} ${WX[w.kind][1]}${w.temp != null ? ' · ' + w.temp + '°' : ''}` : 'Sem localização'}</b></div></div>
    ${auto ? `<button class="btn primary block" data-act="wx-geo">${w.has ? 'Atualizar o tempo' : 'Usar minha localização'}</button><p class="small muted" style="margin-top:8px">🔒 A localização fica só neste aparelho. Só a cidade aproximada vai pro serviço de previsão do tempo.</p>` : `<button class="btn primary block" data-act="wx-auto">Ligar visual ao vivo</button>`}`);
}
const PELES = [{ id: 'negra', nome: 'Negra', cor: '#5a3825' }, { id: 'marrom', nome: 'Marrom', cor: '#7d4f33' }, { id: 'parda', nome: 'Parda', cor: '#b07a52' }, { id: 'clara', nome: 'Clara', cor: '#f1c7a1' }];
const curPele = () => (PELES.find((p) => p.id === data.settings.pele) || PELES[0]).cor;
const curSkin = () => (SKIN_LIST.some((t) => t.id === data.settings.skin) ? data.settings.skin : 'azul');
const curDecor = () => (Array.isArray(data.settings.decor) ? data.settings.decor : []);
const skinColor = () => SKIN_LIST.find((x) => x.id === curSkin()).cor;
const isOwned = (kind, id) => { const it = SHOP[kind].find((x) => x.id === id); return !!it && (it.preco === 0 || hasEvent(`compra:${kind}:${id}`)); };
function xpToLevel(n) { const li = levelInfo(totalXP()); let need_ = li.need - li.cur; for (let k = li.n + 1; k < n; k++) need_ += need(k); return need_; }

// sons sintetizados (sem arquivos)
let soundOn = localStorage.getItem(LS_SOUND) !== 'off';
let AC = null;
function actx() { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } } if (AC.state === 'suspended') AC.resume(); return AC; }
function tone(f, t0, dur, type = 'square', vol = 0.06, f2) {
  const a = actx(); if (!a) return;
  const o = a.createOscillator(), g = a.createGain(), s = a.currentTime + t0;
  o.type = type; o.frequency.setValueAtTime(f, s); if (f2) o.frequency.exponentialRampToValueAtTime(f2, s + dur);
  g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(vol, s + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, s + dur);
  o.connect(g).connect(a.destination); o.start(s); o.stop(s + dur + 0.03);
}
function noise(t0, dur, vol = 0.25) {
  const a = actx(); if (!a) return;
  const len = Math.floor(a.sampleRate * dur), b = a.createBuffer(1, len, a.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(), s = a.currentTime + t0;
  src.buffer = b; f.type = 'lowpass'; f.frequency.setValueAtTime(2400, s); f.frequency.exponentialRampToValueAtTime(200, s + dur);
  g.gain.value = vol; src.connect(f).connect(g).connect(a.destination); src.start(s);
}
const SFX = {
  coin() { tone(988, 0, 0.08, 'square', 0.045); tone(1319, 0.07, 0.24, 'square', 0.045); },
  hit() { noise(0, 0.2, 0.3); tone(260, 0, 0.28, 'sawtooth', 0.1, 55); },
  level() { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.18, 'square', 0.045)); tone(1568, 0.38, 0.5, 'triangle', 0.07); },
  chest() { tone(220, 0, 0.4, 'triangle', 0.07, 880); [1319, 1568, 2093, 2637].forEach((f, i) => tone(f, 0.35 + i * 0.07, 0.25, 'sine', 0.05)); },
  win() { [784, 988, 1175, 1568, 1976].forEach((f, i) => tone(f, i * 0.1, 0.26, 'square', 0.045)); },
  buy() { tone(880, 0, 0.06, 'square', 0.04); tone(1175, 0.06, 0.06, 'square', 0.04); tone(1760, 0.12, 0.22, 'triangle', 0.06); },
  tap() { tone(700, 0, 0.05, 'triangle', 0.025); },
};
function sfx(n) { if (!soundOn) return; try { SFX[n] && SFX[n](); } catch {} }
const SOUND_ICO = (on) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4Z"/>${on ? '<path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>' : '<path d="m17 9 5 6M22 9l-5 6"/>'}</svg>`;
function setSound(on) { soundOn = on; localStorage.setItem(LS_SOUND, on ? 'on' : 'off'); paintSoundBtn(); if (on) sfx('coin'); }
function paintSoundBtn() { const b = $('#soundBtn'); if (!b) return; b.innerHTML = SOUND_ICO(soundOn); b.setAttribute('aria-label', soundOn ? 'Som ligado (toque pra desligar)' : 'Som desligado (toque pra ligar)'); }

// vidas: 5 corações, cada conta atrasada tira um
function lateCount() { const ym = ymOf(today()); return [...agenda(ymAdd(ym, -1)), ...agenda(ym)].filter((i) => i.out && i.status === 'late').length; }

// missões diárias de 1 minuto
const visited = (k) => hasEvent(`visit:${k}:${today()}`);
const DAILY_POOL = [
  { key: 'gasto', ico: '+', nome: 'Lançar 1 gasto de hoje', sub: '10 segundos. Até o cafezinho conta.', auto: () => live('expenses').some((e) => e.data === today() || (e.createdAt && dstr(new Date(e.createdAt)) === today())), act: 'add', btn: 'Lançar' },
  { key: 'contas', ico: 'C', nome: 'Espiar as contas da semana', sub: 'Só abrir a aba Contas já vale.', auto: () => visited('contas'), go: 'contas', btn: 'Abrir' },
  { key: 'cartoes', ico: 'F', nome: 'Conferir as faturas', sub: 'Abra a aba Cartões e veja quanto já tem.', auto: () => visited('cartoes'), go: 'cartoes', btn: 'Abrir' },
  { key: 'chefoes', ico: '!', nome: 'Encarar os chefões', sub: 'Só olhar já é coragem.', auto: () => visited('chefoes'), go: 'chefoes', btn: 'Abrir' },
  { key: 'sonhos', ico: '★', nome: 'Visitar seus sonhos', sub: 'Olhe a foto e lembre por que você está nessa.', auto: () => visited('sonhos'), go: 'sonhos', btn: 'Abrir' },
  { key: 'jornada', ico: 'M', nome: 'Ver o mapa da jornada do mês', sub: 'Quantas fases faltam pro castelo?', auto: () => visited('jornada'), act: 'goto', to: 'journey', btn: 'Ver' },
  { key: 'saldo', ico: 'R$', nome: 'Abrir o app do banco e olhar o saldo', sub: 'Sem julgamento. Só olhar.', manual: true },
  { key: 'respira', ico: '~', nome: 'Antes de comprar algo, respirar 1 minuto', sub: 'Pergunte: eu preciso ou só quero agora?', manual: true },
  { key: 'guardar', ico: '$', nome: 'Guardar qualquer valor num sonho', sub: 'Até R$ 5 vale.', auto: () => live('pays').some((p) => p.kind === 'dream' && p.date === today()), need: () => live('dreams').length > 0, act: 'goto', to: 'dreams-go', btn: 'Guardar' },
];
function dailyList(day = today()) {
  const pool = DAILY_POOL.filter((x) => x.key !== 'gasto' && (!x.need || x.need()));
  const h = hashStr(day), picks = [DAILY_POOL[0]];
  const a = h % pool.length; let b = Math.floor(h / 7) % pool.length; if (b === a) b = (b + 1) % pool.length;
  picks.push(pool[a], pool[b]);
  return picks.map((x) => { const id = `daily:${day}:${x.key}`; return { ...x, id, claimed: hasEvent(id), ok: !x.manual && x.auto() }; });
}
const dailyAllId = (day = today()) => `dailyall:${day}`;

// baú semanal
function chestInfo() {
  const ws = weekStart(), id = `chest:${ws}`;
  const ch = challenges().filter((c) => c.claimed).length;
  const days = new Set(live('events').filter((e) => e.id.startsWith('dailyall:') && e.id.slice(9) >= ws).map((e) => e.id.slice(9))).size;
  const opened = hasEvent(id);
  return { id, opened, ready: !opened && (ch >= 2 || days >= 3), ch, days, coins: 40 + (hashStr(ws) % 51) };
}

// jornada: cada mês é um mundo
const MUNDOS = ['Pico Nevado', 'Ilha do Carnaval', 'Floresta das Águas', 'Vale do Outono', 'Campos Floridos', 'Vila Junina', 'Montanha Gelada', 'Planície dos Ventos', 'Jardim da Primavera', 'Bosque Assombrado', 'Cânion Dourado', 'Reino das Luzes'];
let jYm = ymOf(today());
const CASTLE = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 21V9h2v2h2V9h2v2h2V7h2v4h2V9h2v2h2V9h2v12h-7v-5a2 2 0 0 0-4 0v5H3Z"/></svg>';
function journeyHtml() {
  const ym = jYm, ag = agenda(ym).filter((i) => i.out), n = ag.length, t = today();
  const m = parseD(ym + '-01').getMonth(), wid = `world:${ym}`, claimed = hasEvent(wid);
  const nextIdx = ag.findIndex((i) => !i.paid), allPaid = n > 0 && nextIdx < 0, paidN = ag.filter((i) => i.paid).length;
  const W = 98, X0 = 56, H = 232;
  const pts = ag.map((_, i) => [X0 + i * W, i % 2 ? 66 : 150]);
  const cpt = [X0 + n * W + 10, 108];
  const all = [...pts, cpt];
  let segs = '';
  for (let i = 0; i < all.length - 1; i++) {
    const [x1, y1] = all[i], [x2, y2] = all[i + 1], mx = (x1 + x2) / 2;
    const done = ag[i]?.paid;
    segs += `<path d="M${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}" fill="none" stroke="${done ? '#12a571' : 'currentColor'}" stroke-width="${done ? 6 : 4}" stroke-linecap="round" ${done ? '' : 'stroke-dasharray="2 10" opacity=".45"'}/>`;
  }
  const width = cpt[0] + 70;
  const nodes = ag.map((it, i) => {
    const d = parseD(it.date), st = it.paid ? 'done' : i === nextIdx ? (it.status === 'late' ? 'late next' : 'next') : it.status === 'late' ? 'late' : 'future';
    return `<button class="jnode ${st}" style="left:${pts[i][0]}px;top:${pts[i][1]}px" data-act="pay" data-pid="${esc(it.pid)}" title="${esc(it.nome)} · ${money(it.valor)}"><span class="stone"><span>${it.paid ? '✓' : d.getDate()}<small>${it.paid ? 'pago' : DOW[d.getDay()]}</small></span></span><span class="jl">${esc(it.nome)}</span><span class="jv">${moneyShort(it.valor)}</span></button>`;
  }).join('');
  const hx = nextIdx >= 0 ? pts[nextIdx] : cpt;
  const castle = `<div class="jnode castle ${allPaid ? '' : 'locked'}" style="left:${cpt[0]}px;top:${cpt[1]}px"><span class="stone">${CASTLE}</span><span class="jl">${claimed ? 'Mundo conquistado!' : allPaid ? 'Castelo aberto' : 'Castelo do mês'}</span>${allPaid && !claimed ? `<button class="btn sm gold" data-act="world-claim" data-ym="${ym}" style="margin-top:2px">+50 ${coinIco(1)}</button>` : `<span class="jv">${claimed ? '✓' : '+50 moedas'}</span>`}</div>`;
  const body = n ? `<div class="jwrap" id="jwrap" data-hx="${hx[0]}"><div class="jmap" style="width:${width}px;color:var(--muted)"><svg class="path" width="${width}" height="${H}" viewBox="0 0 ${width} ${H}" aria-hidden="true">${segs}</svg>${nodes}${castle}<div class="jhero" style="left:${hx[0]}px;top:${hx[1] - 40}px;--skin:${skinColor()}"></div></div></div>`
    : `<div class="empty"><b>Mundo vazio</b>Cadastre contas fixas, cartões e parcelas: cada uma vira uma fase do mês.</div>`;
  return `<section class="card span-12" id="journey"><div class="journey-h"><h2>Mundo de ${MES[m]}<span class="wname">${MUNDOS[m]} · ${paidN}/${n} fases${ym === ymOf(t) ? '' : ' · ' + parseD(ym + '-01').getFullYear()}</span></h2><div style="display:flex;gap:6px"><button class="btn sm ghost" data-act="j-prev" aria-label="Mundo anterior">‹</button><button class="btn sm ghost" data-act="j-next" aria-label="Próximo mundo">›</button></div></div>
    <p class="small muted" style="margin:0 0 4px">Cada conta paga abre a próxima fase. Pague tudo e abra o castelo. Toque numa fase pra marcar como paga.</p>${body}</section>`;
}

// batalha contra o chefão
const BOSS_COLORS = { pessoa: '#f5b82e', juros: '#f97316', banco: '#3b5bfd', loja: '#e5487a', emprestimo: '#7c5cff', outro: '#64748b' };
function battle({ nome, cor, before, after, total, dmg }) {
  return new Promise((res) => {
    const pct = (v) => (total ? Math.max(0, v) / total * 100 : 0);
    const el = document.createElement('div'); el.className = 'battle';
    el.innerHTML = `<div class="arena" style="--skin:${skinColor()}"><div class="b-title">Batalha · ${esc(nome)}</div>
      <div class="b-hp"><div class="hp"><i style="width:${pct(before)}%"></i></div><small><span>Vida do chefão</span><span class="b-left">${money(before)}</span></small></div>
      <div class="b-hero"><div class="sw"></div><div class="bd"></div><div class="hd"></div></div>
      <div class="b-boss" style="background:${esc(cor)}"><i class="l"></i><i class="r"></i><em></em></div>
      <div class="b-slash"></div><div class="b-dmg">-${money(dmg)}</div>
      <div class="b-win"><h2>VITÓRIA!</h2><p>Chefão derrotado · +200 XP</p></div>
      <div class="b-tap">toque pra continuar</div></div>`;
    document.body.appendChild(el);
    const $b = (s) => el.querySelector(s);
    requestAnimationFrame(() => { $b('.b-hero').classList.add('atk'); $b('.b-slash').classList.add('go'); $b('.b-dmg').classList.add('go'); $b('.hp > i').style.width = pct(after) + '%'; });
    setTimeout(() => {
      sfx('hit'); $b('.b-boss').classList.add('hurt'); world?.hit();
      const f = document.createElement('div'); f.className = 'flash'; document.body.appendChild(f); setTimeout(() => f.remove(), 400);
      $b('.b-left').textContent = money(Math.max(0, after));
      if (navigator.vibrate) try { navigator.vibrate(60); } catch {}
    }, 380);
    if (after <= 0) setTimeout(() => { $b('.b-boss').classList.add('dead'); $b('.b-win').classList.add('go'); sfx('win'); lastPt = { x: innerWidth / 2, y: innerHeight / 2 }; confetti(220, ['#f5b82e', '#ffe38f', '#e5484d', '#7c5cff']); world?.cheer(); }, 1000);
    let done = false;
    const close = () => { if (done) return; done = true; el.remove(); res(); };
    setTimeout(() => el.addEventListener('click', close), 500);
    setTimeout(close, after <= 0 ? 4200 : 2500);
  });
}

// loja
let shopTab = 'temas';
function shopSheet(tb) {
  if (tb && SHOP[tb]) shopTab = tb;
  const bal = totalCoins();
  const items = SHOP[shopTab].map((it) => {
    const own = isOwned(shopTab, it.id);
    const eq = shopTab === 'temas' ? curTheme() === it.id : shopTab === 'heroi' ? curSkin() === it.id : curDecor().includes(it.id);
    const prev = shopTab === 'temas' ? `<div class="prev" style="background:${it.prev}"></div>`
      : shopTab === 'heroi' ? `<div class="prev" style="background:var(--soft2)"><div style="position:relative;width:50px;height:70px;--skin:${it.cor};--pele:${curPele()}"><div class="hp-body"></div><div class="hp-head"></div></div></div>`
        : `<div class="prev" style="background:var(--soft2);font-size:40px">${it.ico}</div>`;
    let btn;
    if (!own) btn = `<button class="btn sm gold" data-act="buy" data-kind="${shopTab}" data-id="${it.id}" ${bal < it.preco ? 'disabled' : ''}>${coinIco(1)} ${it.preco}</button>${bal < it.preco ? `<span class="small muted">faltam ${it.preco - bal}</span>` : ''}`;
    else if (shopTab === 'ilha') btn = `<button class="btn sm ${eq ? 'ghost' : 'primary'}" data-act="use" data-kind="ilha" data-id="${it.id}">${eq ? 'Guardar' : 'Colocar na ilha'}</button>`;
    else btn = eq ? `<button class="btn sm ghost" disabled>Usando</button>` : `<button class="btn sm primary" data-act="use" data-kind="${shopTab}" data-id="${it.id}">Usar</button>`;
    return `<div class="item ${eq ? 'eq' : ''}">${prev}<b>${esc(it.nome)}</b>${it.preco === 0 && !eq ? '<span class="small muted">grátis</span>' : ''}${btn}</div>`;
  }).join('');
  openSheet(`<h3>Loja</h3><div class="shop-bal"><span>Moedas vêm de pagar contas, missões, desafios e do baú da semana.</span><b>${coinIco()} ${bal}</b></div>
    <div class="shop-tabs">${[['temas', 'Temas'], ['heroi', 'Herói'], ['ilha', 'Ilha']].map(([k, l]) => `<button data-act="shop-tab" data-id="${k}" class="${k === shopTab ? 'on' : ''}">${l}</button>`).join('')}</div>
    ${shopTab === 'heroi' ? `<div class="pele-row"><span>Tom de pele</span>${PELES.map((p) => `<button class="pele ${curPele() === p.cor ? 'on' : ''}" data-act="pele" data-id="${p.id}" style="background:${p.cor}" title="${p.nome}" aria-label="Pele ${p.nome}"></button>`).join('')}</div>` : ''}
    <div class="shop-grid">${items}</div>
    <label class="toggle" style="margin-top:16px"><input type="checkbox" data-act="sound-toggle" ${soundOn ? 'checked' : ''}> Sons do jogo</label>
    <div class="sheet-actions"><button class="btn primary" data-close>Fechar</button></div>`);
}
function buyItem(kind, id) {
  const it = SHOP[kind]?.find((x) => x.id === id); if (!it || isOwned(kind, id)) return;
  if (totalCoins() < it.preco) { toast('Moedas insuficientes'); return; }
  addEvent('compra', 0, { id: `compra:${kind}:${id}`, ref: id, coins: -it.preco, silent: true });
  sfx('buy'); confetti(90, ['#f5b82e', '#ffe38f', '#4da8c3']); toast(`${it.nome} é seu!`);
  useItem(kind, id);
}
function useItem(kind, id) {
  if (!isOwned(kind, id)) return;
  const s = data.settings;
  if (kind === 'temas') s.theme = id;
  else if (kind === 'heroi') { s.skin = id; world?.cheer(); }
  else { const d = new Set(curDecor()); d.has(id) ? d.delete(id) : d.add(id); s.decor = [...d]; }
  s.updatedAt = now(); save(); render(); shopSheet();
}

// herói (card do QG)
function heroPortrait(n, cor) {
  return `<div class="hero-port"><div style="--skin:${cor};--pele:${curPele()}">${n >= 6 ? '<i class="hp-wing l"></i><i class="hp-wing r"></i>' : ''}<div class="hp-body"></div><div class="hp-head"></div>${n >= 5 ? '<div class="hp-crown"></div>' : n >= 2 ? '<div class="hp-cap"></div>' : ''}${n >= 4 ? '<div class="hp-sword"></div>' : ''}</div></div>`;
}
function heroCard() {
  const li = levelInfo(totalXP()), nx = GEAR.find((g) => g.n > li.n);
  return `<section class="card span-6 tilt" id="hero"><div class="hero-card">${heroPortrait(li.n, skinColor())}
    <div><div class="small muted">Seu herói · nível ${li.n}</div><div style="font:800 26px/1.1 var(--disp)">${esc(li.title)}</div>
    <div class="gear">${GEAR.map((g) => `<span class="${li.n >= g.n ? 'on' : ''}">${li.n >= g.n ? '✓' : 'nv ' + g.n} ${g.nome}</span>`).join('')}</div>
    <div class="small" style="margin-bottom:10px">${nx ? `Próximo: <b>${nx.nome}</b> no nível ${nx.n}. Faltam <b>${xpToLevel(nx.n)} XP</b>.` : 'Equipamento completo. Lenda!'}</div>
    <button class="btn sm gold" data-act="shop" data-id="heroi">Trocar visual</button></div></div></section>`;
}
function dailyCard() {
  const ds = dailyList(), all = ds.every((x) => x.claimed), allId = dailyAllId(), bonus = hasEvent(allId);
  return `<section class="card span-5 tilt" id="daily"><h2>Missões de hoje <span class="muted">1 minuto cada</span></h2><div class="daily">${ds.map((x) => {
    const btn = x.claimed ? '<span class="pill green">feito</span>'
      : x.manual ? `<button class="btn sm gold" data-act="daily-claim" data-id="${x.id}">Fiz! +15</button>`
        : x.ok ? `<button class="btn sm gold" data-act="daily-claim" data-id="${x.id}">Pegar +15</button>`
          : x.go ? `<a class="btn sm ghost" href="#${x.go}">${x.btn}</a>` : `<button class="btn sm ghost" data-act="${x.act}" data-to="${x.to || ''}">${x.btn}</button>`;
    return `<div class="dq ${x.claimed ? 'claimed' : ''} ${x.ok || x.claimed ? 'ok' : ''}"><span class="ico">${x.claimed || x.ok ? '✓' : esc(x.ico)}</span><div><b>${esc(x.nome)}</b><small>${esc(x.sub)}</small></div>${btn}</div>`;
  }).join('')}
  <div class="daily-all"><span>${bonus ? 'Bônus do dia pego. Volta amanhã!' : 'Fez as 3? Bônus +20 XP e +10 moedas'}</span>${bonus ? '<span class="pill green">✓</span>' : `<button class="btn sm gold" data-act="daily-all" ${all ? '' : 'disabled'}>Bônus</button>`}</div></div></section>`;
}
// ---------------- minijogo: Chuva de Moedas ----------------
const gameEarnedToday = () => live('events').filter((e) => e.tipo === 'jogo' && String(e.id).startsWith(`jogo:${today()}:`)).reduce((a, e) => a + evCoins(e), 0);
const gameRunsToday = () => live('events').filter((e) => e.tipo === 'jogo' && String(e.id).startsWith(`jogo:${today()}:`)).length;
function gameCap() {
  const gasto = live('expenses').some((e) => e.data === today() || dstr(new Date(e.createdAt || 0)) === today());
  const miss = dailyList().every((x) => x.claimed);
  return { cap: 15 + (gasto ? 10 : 0) + (miss ? 15 : 0), gasto, miss };
}
function gameCard() {
  const { cap, gasto, miss } = gameCap(), got = gameEarnedToday(), best = data.settings.gameBest || 0;
  return `<section class="card span-5 tilt game-card"><div class="game-card-in"><div class="game-ico">🪙</div><div><h2 style="margin:0 0 4px">Chuva de Moedas</h2>
    <div class="small muted">Recorde: <b>${best}</b> · moedas do jogo hoje: <b>${got}/${cap}</b></div></div></div>
    <div class="game-unlock"><span class="${gasto ? 'ok' : ''}">${gasto ? '✓' : '○'} Lançar um gasto hoje: +10 de limite</span><span class="${miss ? 'ok' : ''}">${miss ? '✓' : '○'} Fazer as 3 missões: +15 de limite</span></div>
    <div style="display:flex;gap:8px"><button class="btn gold" style="flex:1" data-act="game" data-id="chuva">${got >= cap ? 'Jogar pelo recorde' : 'Jogar'}</button><a class="btn ghost" href="#jogos">Todos os jogos (7)</a></div></section>`;
}
const JOGOS = [
  { k: 'praia3d', nome: 'Rolê na Praia 3D', emoji: '🌴', sub: 'Cidade de praia em 3D: ande, dirija, faça entregas, fuja dos fiscais ou resolva no soco 👊.', unit: 40, cor: 'linear-gradient(135deg,#ffb347,#ff3d8b 55%,#5b21b6)' },
  { k: 'cobra', nome: 'Cobrinha da Grana', emoji: '🐍', sub: 'NOVO! Pegue moedas e cresça sem bater. Fica cada vez mais rápida.', unit: 30, cor: 'linear-gradient(135deg,#4ade80,#15803d)' },
  { k: 'chuva', nome: 'Chuva de Moedas', emoji: '🪙', sub: 'Pegue moedas, fuja dos boletos. Combos e poderes.', unit: 30, cor: 'linear-gradient(135deg,#f5b82e,#c98a10)' },
  { k: 'voo', nome: 'Voo do Cofrinho', emoji: '🐷', sub: 'Toque pra voar entre as dívidas. Quanto longe você vai?', unit: 20, cor: 'linear-gradient(135deg,#f472b6,#9d174d)' },
  { k: 'torre', nome: 'Torre de Moedas', emoji: '🏛️', sub: 'Empilhe moedas bem certinho. Perfeito = bônus.', unit: 12, cor: 'linear-gradient(135deg,#38bdf8,#1d4ed8)' },
  { k: 'cidade', nome: 'Rolê na Praia', emoji: '🌴', sub: 'Cidade de praia: ande pela orla, entre num carro, faça entregas e fuja dos fiscais. (Prévia)', unit: 40, cor: 'linear-gradient(135deg,#ff8f6b,#ff3d8b 55%,#7c3aed)' },
  { k: 'quebra', nome: 'Quebra-Dívidas', emoji: '🧱', sub: 'Rebata a bolinha e destrua as dívidas, fase por fase.', unit: 30, cor: 'linear-gradient(135deg,#f97316,#b91c1c)' },
];
const gameBest = (k) => (k === 'chuva' ? data.settings.gameBest || 0 : (data.settings.gameBests || {})[k] || 0);
function setGameBest(k, v) { if (v <= gameBest(k)) return; if (k === 'chuva') data.settings.gameBest = v; else data.settings.gameBests = { ...(data.settings.gameBests || {}), [k]: v }; data.settings.updatedAt = now(); }
function gameReward(k, score) {
  const jg = JOGOS.find((j) => j.k === k), { cap } = gameCap(), got = gameEarnedToday(), can = Math.max(0, cap - got);
  const ganho = Math.min(can, Math.floor(score / jg.unit));
  setGameBest(k, score);
  if (ganho > 0) addEvent('jogo', 0, { id: `jogo:${today()}:${k}:${uid()}`, coins: ganho, silent: true });
  save();
  if (ganho > 0) return `<div class="g-reward">+${ganho} 🪙 moedas pro app!</div>`;
  if (can <= 0) { const c = gameCap(); return `<div class="g-reward off">Limite de moedas dos jogos hoje (${c.cap}). ${c.gasto ? '' : 'Lance um gasto (+10). '}${c.miss ? '' : 'Faça as 3 missões (+15). '}Pode continuar jogando pelo recorde!</div>`; }
  return `<div class="g-reward off">Faça ${jg.unit} pontos pra ganhar 1 moeda.</div>`;
}
async function openGame(k = 'chuva') {
  sfx('tap');
  try {
    if (k === 'chuva') { const { playGame } = await import('./game.js'); await playGame({ skin: skinColor(), pele: curPele(), best: gameBest('chuva'), sfx, onEnd: (res) => gameReward('chuva', res.score) }); }
    else if (k === 'praia3d') {
      const ld = document.createElement('div'); ld.className = 'g-load'; ld.innerHTML = '<div class="g-load-box"><div class="g-load-ico">🌴</div><b>Carregando a cidade 3D…</b><div class="g-load-bar"><i></i></div><span>0%</span><small>Na primeira vez demora mais (no gráfico Alto baixa uns 17 MB).</small></div>'; document.body.appendChild(ld);
      let runGame, m;
      try { [{ runGame }, m] = await Promise.all([import('./games2.js'), import('./game3d.js')]); await m.preload((f) => { ld.querySelector('i').style.width = Math.round(f * 100) + '%'; ld.querySelector('span').textContent = Math.round(f * 100) + '%'; }); await new Promise((r) => setTimeout(r, 60)); } finally { setTimeout(() => ld.remove(), 400); } await runGame(m.PRAIA3D, { best: gameBest(k), skin: skinColor(), pele: curPele(), sfx, onEnd: (res) => gameReward(k, res.score) }); }
    else { const { runGame } = await import('./games2.js'); await runGame(k, { best: gameBest(k), skin: skinColor(), pele: curPele(), sfx, onEnd: (res) => gameReward(k, res.score) }); }
    render();
  } catch (e) { console.warn(e); toast('Não deu pra abrir o jogo agora.'); }
}
function renderJogos() {
  const { cap, gasto, miss } = gameCap(), got = gameEarnedToday();
  return `<div class="view">
    ${sectionHead('Jogos', 'Jogue quanto quiser. As moedas que você ganha aqui valem na Loja.', '')}
    <section class="card span-12 tilt"><div class="jg-cap"><div><div class="small muted">Moedas dos jogos hoje</div><b class="num">${got} / ${cap} 🪙</b></div>
      <div class="bar" style="flex:1;min-width:140px"><i style="width:${Math.min(100, got / cap * 100)}%;background:var(--gold)"></i></div></div>
      <div class="game-unlock" style="margin:10px 0 0"><span class="${gasto ? 'ok' : ''}">${gasto ? '✓' : '○'} Lançar um gasto hoje: +10 de limite</span><span class="${miss ? 'ok' : ''}">${miss ? '✓' : '○'} Fazer as 3 missões: +15 de limite</span></div></section>
    <section class="span-12"><div class="jg-grid">${JOGOS.map((j) => `<button class="jg" data-act="game" data-id="${j.k}" style="--jg:${j.cor}"><span class="jg-art"><span style="transform:rotate(-45deg);font-size:36px">${j.emoji}</span></span><span class="jg-txt"><b>${j.nome}</b><span>${j.sub}</span><span class="jg-rec">🏆 Recorde: <b>${gameBest(j.k)}</b> · ${j.unit} pts = 1 🪙</span></span><span class="jg-play">Jogar</span></button>`).join('')}</div></section>
  </div>`;
}
function chestCard() {
  const c = chestInfo();
  const st = c.opened ? 'open' : c.ready ? 'ready' : 'locked';
  return `<section class="card span-5 tilt" id="chest"><h2>Baú da semana <span class="muted">renova segunda</span></h2><div class="chest-card"><div class="chest ${st}"><div class="lid"></div><div class="box"></div><div class="clasp"></div></div>
    <div>${c.opened ? '<b>Aberto!</b><div class="small muted">Semana que vem tem outro.</div>' : c.ready ? `<b>Pronto pra abrir!</b><div class="small muted" style="margin-bottom:8px">Tem entre 40 e 90 moedas dentro.</div><button class="btn gold" data-act="chest-open">Abrir baú</button>`
      : `<b>Como abrir</b><div class="small muted" style="margin:4px 0 8px">Resgate 2 desafios da semana <b>ou</b> complete as 3 missões diárias em 3 dias.</div><div class="small">Desafios: <b>${Math.min(c.ch, 2)}/2</b> · Dias completos: <b>${Math.min(c.days, 3)}/3</b></div>`}</div></div></section>`;
}
function openChest() {
  const c = chestInfo(); if (!c.ready) return;
  const el = $('#chest .chest'); if (el) { el.classList.remove('ready'); el.classList.add('open'); }
  sfx('chest');
  setTimeout(() => {
    addEvent('bau', 30, { id: c.id, coins: c.coins, silent: true });
    floatXP(`+${c.coins} ${coinIco(1)} +30 XP`); confetti(160, ['#f5b82e', '#ffe38f', '#d39314']); toast(`Baú aberto: ${c.coins} moedas!`); save(); render();
  }, 450);
}


// ---------------- v4: conta Google (Firebase), tutorial, mentor e investimentos ----------------
// Config pública do Firebase (é feita pra ficar no site). Quem protege os dados são as regras do Firestore:
// cada pessoa só lê/escreve users/{seu uid}, e só e-mails liberados no console.
const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyBlGKzQZ8uJHCLdoDkj9S4vPvgoGNt718k',
  authDomain: 'minha-grana-5c38d.firebaseapp.com',
  projectId: 'minha-grana-5c38d',
  storageBucket: 'minha-grana-5c38d.firebasestorage.app',
  messagingSenderId: '304010725255',
  appId: '1:304010725255:web:98760e7d051eeee6bfb522',
};
const LS_SKIP = 'grana.login.skip', LS_WAS = 'grana.fb.was', LS_TUT = 'grana.tutorial.v1';
let FB = null, fbUser = null, fbUnsub = null, fbBusy = false, fbAgain = false, fbT = null, fbReady = false;
const GOOGLE_G = '<svg viewBox="0 0 48 48" width="22" height="22" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';

function showLogin(msg) {
  const el = $('#login'); if (!el) return;
  el.hidden = false; document.body.classList.add('locked-login');
  $('#loginHero').innerHTML = heroPortrait(Math.max(2, levelInfo(totalXP()).n), skinColor());
  $('#gLogin').innerHTML = `${GOOGLE_G}<span>${fbReady ? 'Entrar com Google' : 'Carregando…'}</span>`;
  $('#gLogin').disabled = !fbReady;
  $('#loginMsg').textContent = msg || '';
}
function hideLogin() { const el = $('#login'); if (el) el.hidden = true; document.body.classList.remove('locked-login'); setTimeout(() => ensureClima(), 1200); }
async function doLogin() {
  if (!FB) { $('#loginMsg').textContent = 'Sem conexão com o Google agora. Tente de novo ou jogue sem conta.'; return; }
  $('#gLogin').disabled = true; $('#loginMsg').textContent = 'Abrindo o Google…';
  try { await FB.login(); }
  catch (e) {
    console.warn(e);
    const c = e.code || '';
    $('#loginMsg').textContent = c.includes('popup-closed') || c.includes('cancelled') ? 'Login cancelado. Tenta de novo quando quiser.' : c.includes('unauthorized-domain') ? 'Este endereço ainda não está liberado no Firebase.' : 'Não deu pra entrar agora (' + (c || 'erro') + ').';
  }
  $('#gLogin').disabled = false;
}
async function initFB() {
  try {
    FB = await import('./fb.js');
    await FB.initFirebase(FIREBASE_CONFIG);
    fbReady = true;
    if (!$('#login').hidden) showLogin($('#loginMsg').textContent);
    FB.onUser((u) => {
      fbUser = u;
      if (fbUnsub) { fbUnsub(); fbUnsub = null; }
      if (u) {
        localStorage.setItem(LS_WAS, '1'); localStorage.setItem(LS_SKIP, '1');
        hideLogin();
        if (mode === 'demo') { mode = 'real'; localStorage.setItem(LS_MODE, 'real'); data = loadData(); route(); }
        if (!data.settings.apelido && u.displayName) { data.settings.apelido = u.displayName.split(' ')[0]; data.settings.updatedAt = now(); save({ silent: true }); render(); }
        fbSync().then(() => migrateOldGitHub()).then(() => maybeTutorial());
        fbUnsub = FB.watch(u.uid, onRemote, (e) => { console.warn('watch', e); if (String(e.code).includes('permission')) { setDot('err'); toast('Esse e-mail não tem acesso. Fale comigo pra liberar.'); } });
      } else {
        localStorage.removeItem(LS_WAS);
        closeSheet(); showLogin();
      }
      if ($('#sheetBg') && !$('#sheetBg').hidden && $('#acctBox')) $('#acctBox').innerHTML = acctHtml();
    });
  } catch (e) {
    console.warn('firebase indisponível', e);
    showLogin('Sem internet pro login agora. Confira a conexão e toque no botão pra tentar de novo.');
    $('#gLogin').disabled = false; $('#gLogin').querySelector('span').textContent = 'Tentar de novo'; $('#gLogin').onclick = () => location.reload();
  }
}
function onRemote(d) {
  if (!d || !d.json || mode !== 'real') return;
  try {
    const m = merge(data, normalize(JSON.parse(d.json)));
    if (canon(m) !== canon(data)) { data = m; save({ silent: true }); render(); }
  } catch (e) { console.warn(e); }
}
async function fbSync() {
  if (!FB || !fbUser || mode !== 'real') return;
  if (fbBusy) { fbAgain = true; return; }
  fbBusy = true; setDot('busy');
  try {
    const r = await FB.pull(fbUser.uid);
    const remote = r && r.json ? normalize(JSON.parse(r.json)) : null;
    if (remote) { const m = merge(data, remote); if (canon(m) !== canon(data)) { data = m; save({ silent: true }); render(); } }
    if (!remote || canon(remote) !== canon(data)) {
      const js = JSON.stringify(data);
      if (js.length > 950000) toast('Seus dados passaram do limite da nuvem (fotos grandes). Troque alguma foto de sonho.');
      else await FB.push(fbUser.uid, js);
    }
    setDot('ok');
  } catch (e) {
    console.warn('fbSync', e); setDot('err');
    if (String(e.code || e.message).includes('permission')) toast('Esse e-mail não tem acesso aos dados.');
  }
  fbBusy = false;
  if (fbAgain) { fbAgain = false; fbSync(); }
}
const acctHtml = () => fbUser
  ? `<div class="acct"><div class="acct-av">${fbUser.photoURL ? `<img src="${esc(fbUser.photoURL)}" alt="" referrerpolicy="no-referrer">` : esc((fbUser.displayName || '?')[0])}</div><div><b>${esc(fbUser.displayName || 'Conectado')}</b><div class="small muted">${esc(fbUser.email || '')} · dados salvos na sua conta</div></div><button class="btn sm ghost" data-act="logout">Sair</button></div>`
  : `<div class="acct"><div><b>Sem conta conectada</b><div class="small muted">Os dados estão só neste aparelho.</div></div><button class="btn sm white g-btn" data-act="login">${GOOGLE_G} Entrar com Google</button></div>`;

// tutorial
const TUT = [
  { t: 'Bem-vindo ao jogo da sua grana', ico: '🎮', b: 'Aqui sua vida financeira vira um jogo. Cada coisa boa que você faz com o dinheiro dá <b>XP</b> e <b>moedas</b>. Bora entender em 1 minuto?' },
  { t: 'XP e nível', ico: '⭐', b: 'XP é a sua experiência. Você ganha fazendo coisas boas:<ul><li>Pagar conta em dia: <b>+30 XP</b> (fatura de cartão +40)</li><li>Lançar um gasto: <b>+5 XP</b></li><li>Guardar pro sonho: <b>+15</b> · investir: <b>+20</b></li><li>Golpe num chefão: <b>+20 a +100</b> · derrotar: <b>+200</b></li><li>Missão do dia: <b>+15</b> · desafio da semana: <b>+50 a +100</b></li></ul>Barra cheia = sobe de nível e o herói ganha equipamento novo (boné, capa, espada, coroa, asas).' },
  { t: 'Moedas', ico: '🪙', b: 'A cada <b>5 XP você ganha 1 moeda</b>. Tem bônus também: baú da semana (40 a 90), castelo do mês (+50) e chefão derrotado (+50).<br><br>Moeda é só do jogo, não é dinheiro de verdade. Você gasta na <b>Loja</b> com temas, roupas do herói e enfeites da ilha.' },
  { t: 'Corações (vidas)', ico: '❤️', b: 'Você tem <b>5 corações</b> no topo. Cada conta atrasada tira 1. Pagou, o coração volta na hora.<br><br>Meta: ficar sempre com os 5 cheios.' },
  { t: 'Chefões', ico: '👾', b: 'Cada dívida é um <b>chefão</b>. A vida dele é o valor que falta pagar. Cada pagamento é um golpe com animação.<br><br>A ordem já vem pronta: primeiro o que está no Serasa ou é urgente, depois pessoas, depois juros altos, e por último empréstimos (vale pedir acordo).' },
  { t: 'Ofensiva 🔥', ico: '🔥', b: 'O foguinho no topo conta quantos <b>dias seguidos</b> você fez alguma coisa no app. Igual Duolingo: um dia sem nada e a chama volta pro zero.<br><br>Dica: as 3 missões de 1 minuto do dia já mantêm a ofensiva.' },
  { t: 'Jornada, missões e baú', ico: '🗺️', b: '<b>Jornada:</b> cada conta do mês é uma fase. Pague todas e abra o castelo.<br><b>Missões de hoje:</b> 3 tarefas de 1 minuto.<br><b>Baú da semana:</b> abre com 2 desafios resgatados ou 3 dias com as missões completas.<br><br>E o <b>Mentor</b> no QG te diz o próximo passo. Bom jogo!' },
];
let tutI = 0;
function tutorialSheet(i = 0) {
  tutI = Math.max(0, Math.min(TUT.length - 1, i)); const s = TUT[tutI];
  openSheet(`<div class="tut"><div class="tut-ico">${s.ico}</div><h3>${s.t}</h3><div class="tut-b">${s.b}</div>
    <div class="tut-dots">${TUT.map((_, k) => `<i class="${k === tutI ? 'on' : ''}"></i>`).join('')}</div>
    <div class="sheet-actions">${tutI > 0 ? '<button class="btn ghost left" data-act="tut-prev">Voltar</button>' : '<button class="btn ghost left" data-close>Pular</button>'}${tutI < TUT.length - 1 ? '<button class="btn primary" data-act="tut-next">Próximo</button>' : '<button class="btn gold" data-act="tut-done">Bora jogar!</button>'}</div></div>`);
}
function maybeTutorial() { if (!localStorage.getItem(LS_TOUR) && !data.settings.tourVisto && $('#sheetBg').hidden && $('#login').hidden && !tourOn) { localStorage.setItem(LS_TOUR, '1'); localStorage.setItem(LS_TUT, '1'); if (mode === 'real') { data.settings.tourVisto = true; data.settings.updatedAt = now(); save(); } setTimeout(() => startTour(), 900); } }
// ---------------- tour guiado (balões apontando cada coisa) ----------------
const LS_TOUR = 'grana.tour.v1';
const TOUR = [
  { t: 'Bem-vindo, herói! 👋', b: 'Vou te mostrar onde fica cada coisa. Leva 1 minuto. Toque em <b>Próximo</b>.' },
  { sel: '#meBtn', t: 'Você e seus ajustes', b: 'Seu nível e seu título. Toque aqui pra mudar seu nome, criar um PIN, ver onde ficam seus dados ou sair da conta.' },
  { sel: '.xp', t: 'Barra de XP', b: 'Cada coisa boa que você faz enche essa barra. Encheu, sobe de nível e o herói ganha equipamento novo.' },
  { sel: '#hearts', t: 'Seus corações', b: 'Você tem 5. Cada conta atrasada tira um. Pagou, ele volta.' },
  { sel: '#streak', t: 'Ofensiva 🔥', b: 'Dias seguidos usando o app. Lance pelo menos um gasto por dia pra não perder.' },
  { sel: '#coinBtn', t: 'Moedas', b: 'Você ganha moedas pagando contas e fazendo missões. Toque aqui pra abrir a <b>Loja</b>: temas, roupas e cor de pele do herói, decoração da ilha.' },
  { sel: '#wxBtn', t: 'Clima ao vivo', b: 'As cores mudam com a hora do dia e o tempo da sua cidade. Se chove aí, chove na ilha. Toque pra ver ou atualizar.' },
  { sel: '#syncBtn', t: 'Salvar na nuvem', b: 'Seus dados ficam na sua conta Google. Isso salva sozinho, mas se quiser forçar, toque aqui.' },
  { sel: '#world', tab: 'qg', t: 'Sua ilha', b: 'Cada construção é uma área do app: Contas, Cartões, Chefões, Sonhos, Entradas. Toque nelas pra entrar. Arraste pra girar.' },
  { sel: '.world-side [data-act="daily"]', t: 'Missões de hoje', b: '3 tarefas rápidas por dia. Fez as 3, ganha bônus.' },
  { sel: '.world-side [data-act="journey"]', t: 'Jornada do mês', b: 'Cada conta do mês é uma fase. Pagou todas, chega no castelo e ganha moedas.' },
  { sel: '.world-side [data-act="chest"]', t: 'Baú da semana', b: 'Uma vez por semana tem um baú com prêmio. Quando brilhar, abra.' },
  { sel: '#tabs [data-act="nota"]', t: 'Bloco de notas 📝', b: 'Escreva os gastos do dia do seu jeito, tipo "almoço 25, uber 18 pix, mercado 120 nubank". Eu entendo valor, categoria e cartão, você confere e lança tudo de uma vez.' },
  { sel: '#tabs [data-tab="graficos"]', t: 'Gráficos 📊', b: 'Pra onde vai seu dinheiro: por categoria, mês a mês, ritmo do mês e como você paga.' },
  { sel: '#tabs [data-tab="jogos"]', t: 'Jogos 🎮', b: '4 minijogos: Chuva de Moedas, Voo do Cofrinho, Torre de Moedas e Quebra-Dívidas. Ganham moedas de verdade pro app. Lançar gasto e fazer as missões aumenta quanto dá pra ganhar por dia.' },
  { sel: '.world-side [data-act="tutorial"]', t: 'Guia', b: 'Esqueceu algo? Toque aqui e eu te mostro tudo de novo.' },
  { sel: '#fab', t: 'Lançar gasto ➕', b: 'O botão mais importante. Digite o valor, escolha <b>Como pagou</b> (Crédito, Débito, Pix ou Dinheiro). No crédito, toque no <b>cartão</b> que usou e escolha as <b>parcelas</b>. Ele joga cada parcela na fatura certa.' },
  { sel: '#tabs [data-tab="contas"]', t: 'Contas', b: 'Aluguel, luz, internet… tudo que tem data. O app te avisa antes de vencer.' },
  { sel: '#tabs [data-tab="cartoes"]', t: 'Cartões', b: 'Cadastre seus cartões (Itaú, Nubank…). Mostra a fatura de cada mês, o limite livre e as parcelas rodando.' },
  { sel: '#tabs [data-tab="chefoes"]', t: 'Chefões', b: 'Cada dívida é um chefão. Cada pagamento é um golpe. Comece pelo que está no Serasa.' },
  { sel: '#tabs [data-tab="sonhos"]', t: 'Sonhos e investimentos', b: 'Coloque a foto do sonho e guarde um pouco por vez. Aqui também ficam seus investimentos.' },
  { sel: '#tabs [data-tab="entradas"]', t: 'Entradas', b: 'O que entra: salário, extras e reembolsos. Assim o app calcula quanto sobra.' },
  { sel: '#mentor', tab: 'qg', t: 'Seu mentor 🦉', b: 'Ele comemora quando você vai bem, mostra sua ofensiva, dá uma dica por dia e diz qual o seu próximo passo.' },
  { t: 'Pronto! 🎉', b: 'Agora é só jogar. Quer entender como funcionam XP, moedas e chefões?', end: true },
];
let tourOn = false, tourI = 0;
function tourEl() {
  let el = $('#tour');
  if (!el) {
    el = document.createElement('div'); el.id = 'tour'; el.className = 'tour';
    el.innerHTML = '<div class="tour-hole"></div><div class="tour-bub" role="dialog" aria-live="polite"></div>';
    document.body.appendChild(el);
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-tour]'); if (!b) return;
      const a = b.dataset.tour; sfx('tap');
      if (a === 'next') tourGo(tourI + 1); else if (a === 'prev') tourGo(tourI - 1); else if (a === 'skip') endTour(); else if (a === 'rules') { endTour(); tutorialSheet(0); }
    });
    addEventListener('resize', () => tourOn && tourPlace());
    addEventListener('keydown', (e) => { if (!tourOn) return; if (e.key === 'Escape') endTour(); if (e.key === 'ArrowRight') tourGo(tourI + 1); if (e.key === 'ArrowLeft') tourGo(tourI - 1); });
  }
  return el;
}
const tourTarget = (st) => { if (!st.sel) return null; const t = document.querySelector(st.sel); if (!t || t.hidden) return null; const r = t.getBoundingClientRect(); return r.width && r.height ? t : null; };
function startTour() { closeSheet(); if (location.hash && location.hash !== '#qg') location.hash = '#qg'; tourOn = true; document.body.classList.add('touring'); tourEl().hidden = false; setTimeout(() => tourGo(0), 250); }
function endTour() { tourOn = false; document.body.classList.remove('touring'); const el = $('#tour'); if (el) el.hidden = true; localStorage.setItem(LS_TOUR, '1'); }
function tourGo(i) {
  if (i < 0) return;
  if (i >= TOUR.length) { endTour(); sfx('level'); world?.cheer(); return; }
  const dir = i >= tourI ? 1 : -1; tourI = i;
  const st = TOUR[i];
  if (st.tab && (location.hash || '#qg') !== '#' + st.tab) { location.hash = '#' + st.tab; setTimeout(() => tourGo(i), 450); return; }
  if (st.sel && !tourTarget(st)) { const n = i + dir; if (n >= 0 && n < TOUR.length) return tourGo(n); }
  const t = tourTarget(st);
  if (t) { const r = t.getBoundingClientRect(); if (r.height > innerHeight * 0.45) scrollBy({ top: r.top - 70, behavior: 'smooth' }); else if (r.top < 70 || r.bottom > innerHeight - 110) t.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  const real = TOUR.filter((x) => !x.sel || tourTarget(x)).length, pos = TOUR.slice(0, i + 1).filter((x) => !x.sel || tourTarget(x)).length;
  $('#tour .tour-bub').innerHTML = `<div class="tour-step">${pos} de ${real}</div><h4>${st.t}</h4><p>${st.b}</p>
    <div class="tour-act">${st.end ? '<button class="btn ghost" data-tour="skip">Bora jogar!</button><button class="btn gold" data-tour="rules">Ver regras do jogo</button>' : `<button class="btn sm tour-skip" data-tour="skip">Pular ⏭</button><span style="flex:1"></span>${i ? '<button class="btn ghost sm" data-tour="prev">Voltar</button>' : ''}<button class="btn primary" data-tour="next">${i === 0 ? 'Começar' : 'Próximo'}</button>`}</div>`;
  setTimeout(tourPlace, t ? 380 : 0);
}
function tourPlace() {
  const st = TOUR[tourI], t = tourTarget(st), hole = $('#tour .tour-hole'), bub = $('#tour .tour-bub');
  const bw = Math.min(340, innerWidth - 24); bub.style.width = bw + 'px';
  if (!t) { hole.style.cssText = `left:${innerWidth / 2}px;top:${innerHeight / 2}px;width:0;height:0`; bub.style.left = (innerWidth - bw) / 2 + 'px'; bub.style.top = Math.max(20, (innerHeight - bub.offsetHeight) / 2) + 'px'; bub.dataset.arrow = ''; return; }
  const r = t.getBoundingClientRect(), pad = 8;
  hole.style.cssText = `left:${r.left - pad}px;top:${r.top - pad}px;width:${r.width + pad * 2}px;height:${r.height + pad * 2}px;border-radius:${Math.min(22, (r.height + pad * 2) / 2)}px`;
  if (r.height > innerHeight * 0.45) { const bh2 = bub.offsetHeight; bub.style.left = (innerWidth - bw) / 2 + 'px'; bub.style.top = Math.max(8, innerHeight - bh2 - (innerWidth < 700 ? 96 : 110)) + 'px'; bub.dataset.arrow = ''; return; }
  const bh = bub.offsetHeight, below = r.bottom + pad + 14 + bh < innerHeight - 8;
  const top = below ? r.bottom + pad + 14 : Math.max(8, r.top - pad - 14 - bh);
  const left = Math.max(12, Math.min(innerWidth - bw - 12, r.left + r.width / 2 - bw / 2));
  bub.style.left = left + 'px'; bub.style.top = top + 'px';
  bub.dataset.arrow = below ? 'up' : 'down';
  bub.style.setProperty('--ax', Math.max(18, Math.min(bw - 18, r.left + r.width / 2 - left)) + 'px');
}

// investimentos
const INV_TIPOS = { reserva: 'Reserva de emergência', tesouro: 'Tesouro Direto', cdb: 'CDB / conta que rende', acoes: 'Ações', fii: 'Fundos imobiliários', cripto: 'Cripto', outro: 'Outro' };
const INV_CORES = { reserva: '#12a571', tesouro: '#3b82f6', cdb: '#4da8c3', acoes: '#7c5cff', fii: '#f97316', cripto: '#f5b82e', outro: '#94a3b8' };
const invAportado = (id) => (byId('investments', id)?.base || 0) + live('pays').filter((p) => p.kind === 'inv' && p.ref === id).reduce((a, p) => a + p.valor, 0);
const invSaldo = (i) => (i.saldo ?? invAportado(i.id));
const invTotal = () => live('investments').reduce((a, i) => a + invSaldo(i), 0);
function reservaTotal() { return live('investments').filter((i) => i.tipo === 'reserva').reduce((a, i) => a + invSaldo(i), 0) + live('dreams').filter((d) => /reserva|emerg/i.test(d.nome)).reduce((a, d) => a + dreamSaved(d.id), 0); }
function investForm(i) {
  i = i || { id: uid(), tipo: 'reserva', createdAt: now() };
  formSheet({ title: i.nome ? 'Editar investimento' : 'Novo investimento', obj: i, fields: [
    { k: 'nome', label: 'Nome (ex.: Reserva no Nubank, Tesouro Selic)', type: 'text' },
    { k: 'tipo', label: 'Tipo', type: 'select', options: Object.entries(INV_TIPOS) },
    { k: 'onde', label: 'Onde está (banco ou corretora)', type: 'text' },
    { k: 'saldo', label: 'Quanto tem lá hoje', type: 'money' },
    { k: 'meta', label: 'Meta (opcional)', type: 'money' },
  ], onSave: (v) => { if (!v.nome) { toast('Dá um nome'); return false; } const novo = !byId('investments', i.id); upsert('investments', { ...i, ...v, saldo: v.saldo || 0, saldoEm: today(), ...(novo ? { base: v.saldo || 0 } : {}) }); if (novo) addEvent('investiu', 30, { id: 'xp:inv:new:' + i.id }); },
    onDelete: byId('investments', i.id) ? () => remove('investments', i.id) : null });
}
function aporte(id) {
  const i = byId('investments', id); if (!i) return;
  amountSheet({ title: `Investir em ${esc(i.nome)}`, sub: 'Quanto você colocou agora?', btn: 'Investir +20 XP', cls: 'green', onOk: (v) => {
    const pid = 'aporte:' + uid();
    upsert('pays', { id: pid, kind: 'inv', ref: id, date: today(), valor: v });
    i.saldo = invSaldo(i) + v; i.saldoEm = today(); i.updatedAt = now();
    addEvent('investiu', 20, { id: 'xp:' + pid }); confetti(90, ['#12a571', '#4da8c3', '#f5b82e']); world?.cheer();
    save(); render(); toast(`${money(v)} investido. Seu dinheiro trabalhando pra você!`);
  } });
}
function atualizarSaldo(id) {
  const i = byId('investments', id); if (!i) return;
  amountSheet({ title: `Saldo de ${esc(i.nome)}`, sub: 'Olhe no app do banco e digite quanto tem hoje. A diferença pro que você colocou é o rendimento.', btn: 'Atualizar', preset: invSaldo(i), onOk: (v) => { i.saldo = v; i.saldoEm = today(); i.updatedAt = now(); addEvent('conferiu', 5, { id: `xp:saldo:${id}:${today()}` }); save(); render(); } });
}
function investHtml() {
  const is = live('investments'), tot = invTotal();
  const ap = is.reduce((a, i) => a + invAportado(i.id), 0);
  return `<section class="card span-12 tilt" id="invest"><h2>Investimentos <button class="btn sm green" data-act="new-inv">+ Investimento</button></h2>
    ${is.length ? `<div class="stat-grid" style="grid-template-columns:repeat(3,minmax(0,1fr));margin:0 0 14px"><div class="stat"><span>Total hoje</span><b>${moneyShort(tot)}</b></div><div class="stat"><span>Reserva</span><b>${moneyShort(reservaTotal())}</b></div><div class="stat"><span>Você colocou</span><b>${moneyShort(ap)}</b></div></div>
    <div class="list">${is.map((i) => { const s = invSaldo(i), a = invAportado(i.id), rend = i.saldo != null && a && Math.abs(s - a) >= 0.01 ? s - a : null, cor = INV_CORES[i.tipo] || '#94a3b8';
      return `<div class="row" style="grid-template-columns:46px minmax(0,1fr) auto"><div class="cat-ico" style="background:${cor}29;color:${cor};font:800 13px var(--disp)">${esc((INV_TIPOS[i.tipo] || 'Inv').slice(0, 2).toUpperCase())}</div>
        <div class="click" data-act="edit-inv" data-id="${esc(i.id)}"><div class="r-name">${esc(i.nome)}</div><div class="r-meta">${esc(INV_TIPOS[i.tipo] || '')}${i.onde ? ' · ' + esc(i.onde) : ''}${rend != null ? ` · <span class="${rend >= 0 ? 'pos' : 'neg'}">${rend >= 0 ? '+' : ''}${money(rend)} rendimento</span>` : ''}</div>${i.meta ? `<div class="bar" style="height:6px;margin-top:6px"><i style="width:${Math.min(100, s / i.meta * 100)}%;background:${cor}"></i></div>` : ''}</div>
        <div class="r-right"><span class="r-val">${money(s)}</span><span style="display:flex;gap:6px"><button class="btn sm ghost" data-act="inv-saldo" data-id="${esc(i.id)}">Saldo</button><button class="btn sm green" data-act="aporte" data-id="${esc(i.id)}">+ Investir</button></span></div></div>`; }).join('')}</div>`
      : `<div class="empty"><b>Nenhum investimento ainda</b>Comece pela reserva de emergência, mesmo com pouco. Cadastre onde ela está (ex.: conta que rende no Nubank) e registre cada vez que colocar dinheiro.</div>`}
  </section>`;
}

// mentor
const MENTOR_TIPS = [
  ['Antes de comprar, pergunte: isso coloca dinheiro no meu bolso ou tira? Quem enriquece junta coisas que pagam ele.', 'ideia de Pai Rico, Pai Pobre'],
  ['O que importa não é só quanto você ganha, é quanto fica com você no fim do mês.', 'ideia de Pai Rico, Pai Pobre'],
  ['Sua maior máquina de dinheiro é você. Aprender algo novo que aumenta sua renda também é investimento.', 'ideia de Pai Rico, Pai Pobre'],
  ['Pague você primeiro: quando o salário cair, separe uma parte pra você antes de pagar o resto.', 'ideia de O Homem Mais Rico da Babilônia'],
  ['Comece guardando 10% de tudo que entra. Se 10% está pesado, comece com 1%. O hábito vale mais que o valor.', 'ideia de O Homem Mais Rico da Babilônia'],
  ['Pequenas ações repetidas todo dia ganham de grandes promessas. Lançar 1 gasto por dia já muda o jogo.', 'ideia de Hábitos Atômicos'],
  ['Deixe o hábito ruim difícil: tire o cartão salvo do app de delivery. Deixe o bom fácil: transferência automática pro sonho.', 'ideia de Hábitos Atômicos'],
  ['Riqueza é o dinheiro que você não gastou e ninguém vê. Carro novo é visível, reserva no banco não é.', 'ideia de A Psicologia Financeira'],
  ['Ter uma reserva te dá liberdade de dizer não: pra um emprego ruim, pra um juros abusivo, pra uma pressão.', 'ideia de A Psicologia Financeira'],
  ['Gaste sem culpa com o que te faz feliz de verdade e corte sem dó o que não faz diferença.', 'ideia de Seu Dinheiro ou Sua Vida'],
  ['Automatize: programe o dinheiro do sonho e do investimento pra sair no dia que o salário entra.', 'ideia de Eu Te Ensino a Ficar Rico'],
  ['Juros compostos trabalham dos dois lados: a seu favor nos investimentos, contra você no cartão e no cheque especial.', 'conceito clássico de finanças'],
  ['Quitar cheque especial e cartão atrasado é o investimento que mais rende: você para de perder juros altíssimos.', 'conceito clássico de finanças'],
  ['Antes de investir em coisa arriscada, monte uma reserva de emergência de 3 a 6 meses das suas contas.', 'conceito clássico de finanças'],
  ['Compra por impulso? Espere 24 horas. Se depois de um dia ainda fizer sentido, aí sim.', 'dica de comportamento'],
  ['Você já vende sites. Que tal um pacote fixo mensal (manutenção, posts, ajustes)? Renda recorrente é ouro.', 'próximo passo pra mais renda'],
  ['Pra ganhar mais com sites: peça indicação pra cada cliente feliz e mostre o portfólio. Um cliente traz outro.', 'próximo passo pra mais renda'],
  ['Invista no que você entende. Pra começar, Tesouro Selic ou CDB com liquidez diária já ganham da poupança.', 'conceito clássico de finanças'],
  ['Quem sabe pra onde vai cada real manda no dinheiro. Quem não sabe é mandado por ele.', 'dica de organização'],
  ['Não compare sua vida com a de ninguém. Seu jogo é contra o você de ontem.', 'dica de mentalidade'],
];
const LADDER = [
  { k: 'azul', nome: 'Fechar o mês no azul', dica: 'Corte 1 gasto que não faz falta e busque 1 renda extra (um site a mais já resolve muita coisa).' },
  { k: 'nome', nome: 'Limpar o nome', dica: 'Ataque primeiro as dívidas do Serasa. Muitas lojas fazem acordo com desconto grande.' },
  { k: 'juros', nome: 'Matar dívidas de juros e com pessoas', dica: 'Cheque especial, limite estourado e quem te emprestou. Juros alto é o pior inimigo.' },
  { k: 'reserva', nome: 'Montar a reserva de emergência', dica: 'Meta: 3 meses das suas contas. Deixe num lugar que rende e dá pra sacar no mesmo dia.' },
  { k: 'investir', nome: 'Investir todo mês', dica: 'Coloque um valor fixo todo mês, mesmo pequeno. Constância vence valor.' },
  { k: 'crescer', nome: 'Fazer o dinheiro crescer', dica: 'Aumente a renda (pacotes de sites, clientes fixos) e aumente os aportes junto.' },
];
function ladderStep() {
  const ym = ymOf(today()), sm = monthSummary(ym);
  const ds = live('debts').map((d) => ({ ...d, left: d.total - debtPaid(d.id) })).filter((d) => d.left > 0);
  const contasMes = sm.outAg || 0;
  const done = {
    azul: sm.inc > 0 && sm.sobra >= 0,
    nome: !ds.some((d) => d.serasa),
    juros: !ds.some((d) => ['juros', 'pessoa'].includes(d.tipo) || d.urgente),
    reserva: contasMes > 0 ? reservaTotal() >= contasMes * 3 : reservaTotal() > 0,
    investir: live('pays').some((p) => p.kind === 'inv' && p.date && ymOf(p.date) === ym),
    crescer: false,
  };
  let cur = LADDER.findIndex((s) => !done[s.k]); if (cur < 0) cur = LADDER.length - 1;
  return { cur, done, sm, contasMes };
}
function savedVsLast() {
  const t = new Date(), d = t.getDate(), ym = ymOf(today()), pym = ymAdd(ym, -1);
  const spent = (m) => live('expenses').filter((e) => !e.reemb && ymOf(e.data) === m && parseD(e.data).getDate() <= d).reduce((a, e) => a + e.valor, 0);
  const a = spent(ym), b = spent(pym);
  return b > 0 && live('expenses').some((e) => ymOf(e.data) === pym) ? { a, b, pct: Math.round((1 - a / b) * 100) } : null;
}
function mentorMsgs() {
  const st = streakInfo(), today_ = today(), didToday = eventDays().includes(today_), late = lateCount();
  const out = [];
  if (st.cur >= 2 && didToday) out.push({ ico: '🔥', t: `${st.cur} dias seguidos!`, s: st.cur >= 7 ? 'Uma semana inteira de foco. Isso é raro, se orgulha disso.' : 'Tá criando o hábito. Amanhã volta pra não apagar a chama.' });
  else if (st.cur >= 1 && !didToday) out.push({ ico: '⚠️', t: `Sua ofensiva de ${st.cur} dia${st.cur > 1 ? 's' : ''} está em risco`, s: 'Faz 1 missão de 1 minuto hoje e a chama continua acesa.' });
  else if (!didToday) out.push({ ico: '👋', t: 'Bora começar a ofensiva de hoje?', s: 'Qualquer missão de 1 minuto acende o foguinho.' });
  const sv = savedVsLast();
  if (sv && sv.pct >= 5) out.push({ ico: '👏', t: `Você gastou ${sv.pct}% menos que no mês passado`, s: `Até hoje: ${money(sv.a)} contra ${money(sv.b)} no mesmo ponto do mês passado. Parabéns, isso é dinheiro que ficou com você!` });
  else if (sv && sv.pct <= -15) out.push({ ico: '🧭', t: 'Os gastos estão acima do mês passado', s: `${money(sv.a)} até hoje contra ${money(sv.b)}. Sem culpa: olha as categorias no QG e escolhe 1 pra segurar esta semana.` });
  const dels = live('expenses').filter((e) => e.cat === 'delivery' && e.data >= weekStart()).length;
  if (dels === 0 && new Date().getDay() >= 3) out.push({ ico: '🥗', t: 'Zero delivery na semana até agora!', s: 'Isso é economia de verdade. Continua assim.' });
  if (late > 0) out.push({ ico: '💪', t: `${late} conta${late > 1 ? 's' : ''} atrasada${late > 1 ? 's' : ''}`, s: 'Respira. Paga a menor primeiro: vitória rápida dá gás pra próxima.' });
  const dead = live('debts').filter((d) => d.total > 0 && debtPaid(d.id) >= d.total).length;
  if (dead) out.push({ ico: '🏆', t: `${dead} chefão${dead > 1 ? 'es' : ''} derrotado${dead > 1 ? 's' : ''}`, s: 'Cada dívida quitada é dinheiro que volta pro seu bolso todo mês.' });
  if (!out.length) out.push({ ico: '✨', t: 'Você está indo bem', s: 'Continua lançando e pagando em dia. O jogo é longo, e você já está jogando.' });
  return out;
}
function mentorCard() {
  const ms = mentorMsgs(), main = ms[0], tip = MENTOR_TIPS[hashStr(today()) % MENTOR_TIPS.length], L = ladderStep(), step = LADDER[L.cur];
  return `<section class="card span-12 mentor" id="mentor"><div class="mentor-grid">
    <div class="mentor-av"><span>🦉</span></div>
    <div class="mentor-main"><div class="small muted">Mentor da Grana</div><div class="mentor-t">${main.ico} ${esc(main.t)}</div><p>${esc(main.s)}</p>
      ${ms.length > 1 ? `<div class="mentor-more">${ms.slice(1, 3).map((m) => `<span>${m.ico} ${esc(m.t)}</span>`).join('')}</div>` : ''}
      <div class="mentor-tip"><b>Dica do dia:</b> ${esc(tip[0])} <span class="muted">(${esc(tip[1])})</span></div></div>
    <div class="mentor-steps"><div class="small muted" style="margin-bottom:6px">Sua escada financeira · degrau ${L.cur + 1} de ${LADDER.length}</div>
      <div class="ladder">${LADDER.map((s, i) => `<div class="lstep ${L.done[s.k] ? 'ok' : i === L.cur ? 'now' : ''}"><i>${L.done[s.k] ? '✓' : i + 1}</i><span>${esc(s.nome)}</span></div>`).join('')}</div>
      <div class="mentor-next"><b>Próximo passo:</b> ${esc(step.dica)}</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><button class="btn sm ghost" data-act="tutorial">Como funciona o jogo?</button>${['reserva', 'investir', 'crescer'].includes(step.k) ? '<a class="btn sm green" href="#sonhos">Investimentos</a>' : ''}</div></div>
  </div></section>`;
}

// ---------------- bloco de notas: escreve livre, o app entende e lança ----------------
const LS_NOTA = 'grana.nota.rascunho';
const CAT_WORDS = [
  ['compras', ['mercado livre', 'shopee', 'amazon', 'shein', 'roupa', 'roupas', 'tenis', 'sapato', 'camisa', 'calca', 'loja', 'shopping', 'presente', 'magalu', 'aliexpress']],
  ['delivery', ['ifood', 'delivery', 'rappi', 'pedido', 'ze delivery']],
  ['mercado', ['mercado', 'supermercado', 'feira', 'padaria', 'acougue', 'hortifruti', 'atacadao', 'assai', 'sacolao', 'carrefour', 'extra']],
  ['alimentacao', ['almoco', 'janta', 'jantar', 'cafe', 'lanche', 'restaurante', 'comida', 'marmita', 'salgado', 'acai', 'sorvete', 'pastel', 'hamburguer', 'pizza', 'cafezinho', 'agua de coco', 'refri']],
  ['transporte', ['uber', 'onibus', 'metro', 'gasolina', 'combustivel', 'estacionamento', 'pedagio', 'taxi', 'bilhete', 'passagem de onibus', 'trem', 'moto', 'patinete', 'posto']],
  ['casa', ['aluguel', 'luz', 'agua', 'internet', 'gas', 'condominio', 'energia', 'faxina', 'conta de']],
  ['remedios', ['remedio', 'farmacia', 'drogaria', 'drogasil', 'pague menos']],
  ['saude', ['medico', 'consulta', 'exame', 'dentista', 'academia', 'psicologo', 'terapia', 'plano de saude']],
  ['lazer', ['cinema', 'bar', 'cerveja', 'show', 'jogo', 'game', 'festa', 'role', 'balada', 'ingresso', 'steam', 'psn']],
  ['assinaturas', ['netflix', 'spotify', 'prime', 'assinatura', 'youtube', 'disney', 'hbo', 'max', 'icloud', 'chatgpt', 'globoplay', 'deezer']],
  ['viagem', ['hotel', 'viagem', 'airbnb', 'hospedagem', 'passagem aerea', 'aviao']],
];
const fold = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
function guessCat(desc) {
  const f = ' ' + fold(desc).replace(/[^a-z0-9 ]/g, ' ') + ' ';
  for (const [id, ws] of CAT_WORDS) if (ws.some((w) => f.includes(' ' + w + ' ') || f.includes(' ' + w + 's '))) if (data.categories.some((c) => c.id === id && !c.deleted)) return id;
  const byName = data.categories.find((c) => !c.deleted && f.includes(' ' + fold(c.nome).split(/[ /]/)[0] + ' '));
  if (byName) return byName.id;
  const prev = live('expenses').filter((e) => fold(e.desc) && f.includes(' ' + fold(e.desc) + ' ')).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))[0];
  return prev ? prev.cat : 'outros';
}
// tira forma de pagamento, cartão e parcelas do texto (mantém acentos do resto)
const GENERIC_CARD_W = ['cartao', 'credito', 'de', 'do', 'da', 'beneficio', 'card', 'o', 'a'];
function pickPay(txt) {
  let toks = String(txt || '').split(/\s+/).filter(Boolean), pag = null, parc = 1;
  const F = () => toks.map(fold).map((t) => t.replace(/[^a-z0-9]/g, ''));
  let f = F();
  const pi = f.findIndex((t, i) => /^\d{1,2}x$/.test(t) || (/^\d{1,2}$/.test(t) && /^(x|vezes)$/.test(f[i + 1] || '')));
  if (pi >= 0) { parc = Math.min(24, Math.max(1, parseInt(f[pi]))); toks.splice(pi, /x$/.test(f[pi]) ? 1 : 2); f = F(); }
  const cs = cards().map((c) => ({ c, w: fold(c.nome).split(/\s+/).map((t) => t.replace(/[^a-z0-9]/g, '')).filter(Boolean) }));
  // 1) nome completo do cartão
  for (const { c, w } of cs) { for (let i = 0; i + w.length <= f.length; i++) if (w.every((x, k) => f[i + k] === x)) { pag = c.id; toks.splice(i, w.length); f = F(); break; } if (pag) break; }
  // 2) palavra que só aquele cartão tem (itau, nubank, laranja…)
  if (!pag) for (const { c, w } of cs) { const uniq = w.filter((x) => x.length > 2 && !GENERIC_CARD_W.includes(x) && !cs.some((o) => o.c !== c && o.w.includes(x))); const i = f.findIndex((t) => uniq.includes(t)); if (i >= 0) { pag = c.id; toks.splice(i, 1); if (['cartao', 'credito', 'no', 'na'].includes(f[i - 1])) toks.splice(i - 1, 1); f = F(); break; } }
  const KW = { pix: 'pix', debito: 'debito', dinheiro: 'dinheiro', especie: 'dinheiro', credito: 'credito', cartao: 'credito' };
  const ki = f.findIndex((t) => KW[t]);
  if (ki >= 0) { const k = KW[f[ki]]; toks.splice(ki, 1); f = F(); if (!pag) pag = k === 'credito' ? (cards()[0]?.id || null) : k; }
  while (toks.length && /^(no|na|com|de|do|da|em|pelo|pela|via|e)$/i.test(fold(toks[toks.length - 1]))) toks.pop();
  if (parc > 1 && pag && !isCard(pag)) parc = 1;
  return { pag, parc, rest: toks.join(' ').trim() };
}
function parseNota(text, baseDate) {
  const out = [];
  String(text || '').split(/\n|;/).forEach((line) => {
    let ln = line.trim(); if (!ln) return;
    let date = baseDate;
    if (/\bontem\b/i.test(fold(ln))) { const d = parseD(baseDate); d.setDate(d.getDate() - 1); date = dstr(d); ln = ln.replace(/\bontem\b/i, ''); }
    else if (/\banteontem\b/i.test(fold(ln))) { const d = parseD(baseDate); d.setDate(d.getDate() - 2); date = dstr(d); ln = ln.replace(/\banteontem\b/i, ''); }
    const re = /(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?!\d)(\s*(?:x|vezes)\b)?/gi;
    let last = 0, mm, pend = '';
    const items = [];
    while ((mm = re.exec(ln))) {
      const before = ln.slice(last, mm.index); last = re.lastIndex;
      if (mm[2]) { if (items.length) items[items.length - 1].extra += ' ' + before + ' ' + mm[1] + 'x'; continue; }
      const txt = (pend + ' ' + before).replace(/^[\s,.\-+:e]+|[\s,.\-+:]+$/gi, '').replace(/^e\s+/i, '');
      pend = '';
      if (items.length && txt && !items[items.length - 1].desc.trim()) { items[items.length - 1].desc = txt; }
      const v = parseMoney(mm[1]);
      if (!(v > 0)) continue;
      const it = { desc: txt, valor: v, extra: '', date };
      // texto antes que é só forma de pagamento do item anterior? ("uber 18 pix, mercado 50")
      if (items.length) { const pp = pickPay(txt); if (pp.pag && pp.rest.split(' ').length > 0) { const prevIt = items[items.length - 1]; const head = txt.split(/,/); if (head.length > 1) { prevIt.extra += ' ' + head[0]; it.desc = head.slice(1).join(',').trim(); } } }
      items.push(it);
    }
    const tail = ln.slice(last).trim();
    if (tail && items.length) { const t2 = tail.replace(/^[,\s]+/, ''); if (pickPay(t2).pag || /\d+\s*x/i.test(t2)) items[items.length - 1].extra += ' ' + t2; else if (!items[items.length - 1].desc) items[items.length - 1].desc = t2; }
    items.forEach((it) => {
      const p1 = pickPay(it.desc + ' ' + it.extra);
      let desc = it.desc;
      const pd = pickPay(desc); desc = pd.rest || desc;
      desc = desc.replace(/\s+/g, ' ').replace(/^[,\s]+|[,\s]+$/g, '');
      desc = desc ? desc[0].toUpperCase() + desc.slice(1) : 'Gasto';
      out.push({ id: uid(), desc, valor: it.valor, cat: guessCat(desc), pag: p1.pag || localStorage.getItem('grana.lastPag') || 'pix', parcelas: p1.parc, data: it.date });
    });
  });
  return out.map((o) => ({ ...o, pag: o.pag === 'credito' ? (cards()[0]?.id || 'pix') : (['pix', 'debito', 'dinheiro'].includes(o.pag) || isCard(o.pag) ? o.pag : 'pix') }));
}
const payLabel = (p) => (isCard(p) ? cardName(p) : { pix: 'Pix', debito: 'Débito', dinheiro: 'Dinheiro' }[p] || 'Pix');
function notaSheet() {
  let items = [], dataNota = today();
  const draft = localStorage.getItem(LS_NOTA) || '';
  const pays = [['pix', 'Pix'], ['debito', 'Débito'], ['dinheiro', 'Dinheiro'], ...cards().map((c) => [c.id, '💳 ' + c.nome])];
  openSheet(`<h3>📝 Bloco de notas</h3>
    <p class="muted" style="margin:-6px 0 12px">Escreva do seu jeito, um gasto por linha ou separado por vírgula. Eu entendo o valor, a categoria e como pagou. Você confere e lança tudo de uma vez.</p>
    <textarea class="in nota-in" id="nTxt" rows="5" placeholder="almoço 25&#10;uber 18,50 pix&#10;mercado 120 nubank&#10;tênis 300 itaú 3x&#10;ontem farmácia 42">${esc(draft)}</textarea>
    <div class="nota-bar"><label class="field" style="margin:0"><span>Dia dos gastos</span><input class="in" id="nData" type="date" value="${today()}"></label><span class="small muted" id="nHint"></span></div>
    <div id="nList" class="nota-list"></div>
    <div class="sheet-actions"><button type="button" class="btn ghost left" id="nClear">Limpar</button><button type="button" class="btn ghost" data-close>Fechar</button><button type="button" class="btn gold" id="nGo" disabled>Lançar</button></div>`, (s) => {
    const txt = s.querySelector('#nTxt');
    const paint = () => {
      const tot = items.reduce((a, i) => a + i.valor, 0);
      s.querySelector('#nHint').textContent = items.length ? `${items.length} gasto(s) · ${money(tot)}` : 'Escreva acima que eu vou entendendo.';
      s.querySelector('#nGo').disabled = !items.length;
      s.querySelector('#nGo').textContent = items.length ? `Lançar ${items.length} · +${Math.min(items.length, 10) * 5} XP` : 'Lançar';
      s.querySelector('#nList').innerHTML = items.length ? `<div class="small muted" style="margin:4px 0 8px">O que eu entendi (dá pra corrigir):</div>` + items.map((it, k) => `<div class="nota-row" data-k="${k}">
        <i class="nota-dot" style="background:${esc(cat(it.cat).cor)}"></i>
        <input class="in nota-desc" data-f="desc" value="${esc(it.desc)}" aria-label="Descrição">
        <input class="in nota-val num" data-f="valor" inputmode="decimal" value="${esc(toInput(it.valor))}" aria-label="Valor">
        <select class="in" data-f="cat" aria-label="Categoria">${catOptions().map(([id, n]) => `<option value="${esc(id)}" ${id === it.cat ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
        <select class="in" data-f="pag" aria-label="Pagamento">${pays.map(([v, l]) => `<option value="${esc(v)}" ${v === it.pag ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
        <select class="in" data-f="parcelas" aria-label="Parcelas" ${isCard(it.pag) ? '' : 'hidden'}>${Array.from({ length: 24 }, (_, n) => `<option value="${n + 1}" ${n + 1 === it.parcelas ? 'selected' : ''}>${n ? n + 1 + 'x' : 'à vista'}</option>`).join('')}</select>
        <span class="small muted nota-meta">${it.data !== dataNota ? 'ontem' : ''}</span>
        <button type="button" class="nota-x" data-del="${k}" aria-label="Tirar">✕</button></div>`).join('') : '';
    };
    const parse = () => { dataNota = s.querySelector('#nData').value || today(); localStorage.setItem(LS_NOTA, txt.value); items = parseNota(txt.value, dataNota); paint(); };
    let tm; txt.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(parse, 250); });
    s.querySelector('#nData').addEventListener('change', parse);
    s.querySelector('#nList').addEventListener('change', (e) => {
      const row = e.target.closest('[data-k]'); if (!row) return; const it = items[+row.dataset.k], f = e.target.dataset.f;
      if (f === 'valor') it.valor = parseMoney(e.target.value) || 0; else if (f === 'parcelas') it.parcelas = +e.target.value; else it[f] = e.target.value;
      if (f === 'pag' && !isCard(it.pag)) it.parcelas = 1;
      paint();
    });
    s.querySelector('#nList').addEventListener('input', (e) => { if (e.target.dataset.f === 'desc') { const it = items[+e.target.closest('[data-k]').dataset.k]; it.desc = e.target.value; } });
    s.querySelector('#nList').addEventListener('click', (e) => { const b = e.target.closest('[data-del]'); if (!b) return; items.splice(+b.dataset.del, 1); paint(); });
    s.querySelector('#nClear').addEventListener('click', () => { txt.value = ''; parse(); txt.focus(); });
    s.querySelector('#nGo').addEventListener('click', () => {
      const ok = items.filter((i) => i.valor > 0); if (!ok.length) return;
      const todays = live('events').filter((ev) => ev.tipo === 'gasto' && dstr(new Date(ev.t)) === today()).length;
      ok.forEach((it, k) => {
        const o = { id: uid(), valor: it.valor, desc: it.desc, cat: it.cat, pag: it.pag, data: it.data, parcelas: isCard(it.pag) ? it.parcelas : 1, reemb: false, createdAt: now() + k };
        upsert('expenses', o); addEvent('gasto', todays + k < 10 ? 5 : 0, { id: 'xp:exp:' + o.id, silent: k > 0 });
      });
      localStorage.removeItem(LS_NOTA); closeSheet(); save(); render(); sfx('coin'); confetti(60);
      toast(`${ok.length} gasto(s) lançado(s): ${money(ok.reduce((a, i) => a + i.valor, 0))}`);
    });
    parse(); if (!draft) txt.focus();
  });
}

// ---------------- gráficos ----------------
const PAY_COLS = { credito: ['#257de0', '#338ced'], debito: ['#f47230', '#e76624'], pix: ['#00b894', '#00a888'], dinheiro: ['#f2a600', '#d28e05'] };
const isDarkNow = () => DARK_THEMES.includes(document.body.dataset.theme);
const payKind = (p) => (isCard(p) ? 'credito' : ['debito', 'pix', 'dinheiro'].includes(p) ? p : 'pix');
const expsOf = (ym) => live('expenses').filter((e) => ymOf(e.data) === ym);
function chartTipInit() {
  if ($('#vizTip')) return;
  const tip = document.createElement('div'); tip.id = 'vizTip'; tip.className = 'viz-tip'; tip.hidden = true; document.body.appendChild(tip);
  let lastT = null, pend = null;
  const show = (e) => { if (pend) { pend = e; return; } pend = e; requestAnimationFrame(() => { const ev = pend; pend = null; place(ev); }); };
  const place = (e) => { const t = e.target.closest?.('[data-tip]'); if (!t) { if (!tip.hidden) tip.hidden = true; lastT = null; return; } if (t !== lastT) { tip.innerHTML = t.dataset.tip; lastT = t; } tip.hidden = false; const x = (e.touches?.[0] || e).clientX, y = (e.touches?.[0] || e).clientY; tip.style.left = Math.min(innerWidth - tip.offsetWidth - 8, Math.max(8, x - tip.offsetWidth / 2)) + 'px'; tip.style.top = Math.max(8, y - tip.offsetHeight - 14) + 'px'; };
  document.addEventListener('pointermove', show); document.addEventListener('pointerdown', show);
  addEventListener('scroll', () => { tip.hidden = true; }, { passive: true });
}
function renderGraficos() {
  chartTipInit();
  const ym = ymOf(today()), prevYm = ymAdd(ym, -1), dNow = new Date().getDate(), dim = daysIn(ym);
  const ex = expsOf(ym), exPrev = expsOf(prevYm);
  const tot = ex.reduce((a, e) => a + e.valor, 0);
  const prevSame = exPrev.filter((e) => parseD(e.data).getDate() <= dNow).reduce((a, e) => a + e.valor, 0);
  const prevTot = exPrev.reduce((a, e) => a + e.valor, 0);
  const media = Math.round(tot / Math.max(1, dNow)), prev = Math.round(media * dim);
  const diff = prevSame ? (tot - prevSame) / prevSame : null;
  const mes = (m) => MES[parseD(m + '-01').getMonth()];
  // ritmo do mês: acumulado dia a dia, este mês x mês passado
  const cum = (list, n) => { const byDay = Array(n + 1).fill(0); list.forEach((e) => { byDay[parseD(e.data).getDate()] += e.valor; }); let a = 0; return byDay.map((v) => (a += v)); };
  const cNow = cum(ex, dim).slice(0, dNow + 1), cPrev = cum(exPrev, daysIn(prevYm));
  const narrow = innerWidth < 700, W = narrow ? 360 : 640, H = narrow ? 200 : 220, L = 8, R = 62, T = 14, B = 26, maxY = Math.max(1, ...cNow, ...cPrev) * 1.08, maxD = Math.max(dim, cPrev.length - 1);
  const X = (d) => L + (d - 1) / (maxD - 1) * (W - L - R), Y = (v) => T + (1 - v / maxY) * (H - T - B);
  const path = (arr) => arr.slice(1).map((v, i) => `${i ? 'L' : 'M'}${X(i + 1).toFixed(1)},${Y(v).toFixed(1)}`).join('');
  const raw = maxY / 1.08 / 4, mag = Math.pow(10, Math.floor(Math.log10(Math.max(1, raw)))), step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((k) => k >= raw) || raw;
  const ticks = []; for (let v = step; v <= maxY; v += step) ticks.push(v);
  const grid = ticks.map((v) => `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" class="viz-grid"/><text x="${W - R + 6}" y="${Y(v) + 4}" class="viz-ax">${moneyShort(v)}</text>`).join('');
  const hits = Array.from({ length: maxD }, (_, i) => i + 1).map((d) => `<rect x="${X(d) - (W - L - R) / maxD / 2}" y="${T}" width="${(W - L - R) / maxD}" height="${H - T - B}" fill="transparent" data-tip="<b>Dia ${d}</b><br>${mes(ym)}: ${d <= dNow ? money(cNow[d]) : '—'}<br>${mes(prevYm)}: ${d < cPrev.length ? money(cPrev[d]) : '—'}"/>`).join('');
  const ritmo = `<svg viewBox="0 0 ${W} ${H}" class="viz" role="img" aria-label="Gasto acumulado do mês, comparado com o mês passado">
    ${grid}<line x1="${L}" x2="${W - R}" y1="${Y(0)}" y2="${Y(0)}" class="viz-base"/>
    ${[1, 10, 20, maxD].map((d) => `<text x="${X(d)}" y="${H - 6}" class="viz-ax" text-anchor="middle">${d}</text>`).join('')}
    <path d="${path(cPrev)}" class="viz-line prev"/><path d="${path(cNow)}" class="viz-line now"/>
    <circle cx="${X(dNow)}" cy="${Y(cNow[dNow])}" r="5" class="viz-dot now"/>
    <text x="${Math.min(X(dNow) + 8, W - R - 4)}" y="${Y(cNow[dNow]) - 8}" class="viz-lab">${mes(ym)}</text>
    <text x="${X(cPrev.length - 1) - 4}" y="${Y(cPrev[cPrev.length - 1]) - 8}" class="viz-lab muted" text-anchor="end">${mes(prevYm)}</text>
    ${hits}</svg>`;
  // categorias
  const byCat = {}; ex.forEach((e) => { byCat[e.cat] = (byCat[e.cat] || 0) + e.valor; });
  let cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  if (cats.length > 7) { const rest = cats.slice(6).reduce((a, [, v]) => a + v, 0); cats = [...cats.slice(0, 6), ['__outros', rest]]; }
  const cMax = Math.max(1, ...cats.map(([, v]) => v));
  const catHtml = cats.map(([id, v]) => { const c = id === '__outros' ? { nome: 'Outras', cor: '#94a3b8' } : cat(id), pct = tot ? Math.round(v / tot * 100) : 0, n = ex.filter((e) => (id === '__outros' ? !cats.slice(0, 6).some(([k]) => k === e.cat) : e.cat === id)).length;
    return `<div class="hbar" data-tip="<b>${esc(c.nome)}</b><br>${money(v)} · ${pct}% do mês<br>${n} gasto(s)"><div class="hbar-top"><span><i style="background:${esc(c.cor)}"></i>${esc(c.nome)}</span><span class="num"><b>${money(v)}</b> <span class="muted">${pct}%</span></span></div><div class="hbar-track"><i style="width:${(v / cMax * 100).toFixed(1)}%;background:${esc(c.cor)}"></i></div></div>`; }).join('');
  // 6 meses
  const months = [-5, -4, -3, -2, -1, 0].map((k) => ymAdd(ym, k)), mv = months.map((m) => expsOf(m).reduce((a, e) => a + e.valor, 0));
  const mMax = Math.max(1, ...mv), avg6 = mv.slice(0, 5).filter(Boolean);
  const avgV = avg6.length ? Math.round(avg6.reduce((a, b) => a + b, 0) / avg6.length) : 0;
  const BW = innerWidth < 700 ? 360 : 640, BH = 200, bw = (BW - 20) / 6;
  const bars = `<svg viewBox="0 0 ${BW} ${BH}" class="viz" role="img" aria-label="Gasto total por mês, últimos 6 meses">
    ${avgV ? `<line x1="10" x2="${BW - 10}" y1="${20 + (1 - avgV / mMax) * (BH - 60)}" y2="${20 + (1 - avgV / mMax) * (BH - 60)}" class="viz-avg"/><text x="12" y="${14 + (1 - avgV / mMax) * (BH - 60)}" class="viz-ax">média ${moneyShort(avgV)}</text>` : ''}
    ${months.map((m, i) => { const h = Math.max(mv[i] ? 4 : 0, mv[i] / mMax * (BH - 60)), x = 10 + i * bw + bw * 0.2, y = BH - 40 - h; return `<g data-tip="<b>${mes(m)}</b><br>${money(mv[i])}${i === 5 ? ' (até hoje)' : ''}"><rect x="${10 + i * bw}" y="10" width="${bw}" height="${BH - 30}" fill="transparent"/><path d="M${x},${BH - 40}V${y + 4}q0,-4 4,-4h${bw * 0.6 - 8}q4,0 4,4V${BH - 40}Z" class="viz-bar ${i === 5 ? 'now' : ''}"/>${mv[i] ? `<text x="${x + bw * 0.3}" y="${y - 6}" class="viz-lab" text-anchor="middle">${moneyShort(mv[i])}</text>` : ''}<text x="${x + bw * 0.3}" y="${BH - 20}" class="viz-ax" text-anchor="middle">${MES3[parseD(m + '-01').getMonth()]}</text></g>`; }).join('')}
    <line x1="10" x2="${BW - 10}" y1="${BH - 40}" y2="${BH - 40}" class="viz-base"/></svg>`;
  // forma de pagamento
  const pk = { credito: 0, debito: 0, pix: 0, dinheiro: 0 }; ex.forEach((e) => { pk[payKind(e.pag)] += e.valor; });
  const pn = { credito: 'Crédito', debito: 'Débito', pix: 'Pix', dinheiro: 'Dinheiro' }, dk = isDarkNow() ? 1 : 0;
  const payOrder = Object.keys(pk).filter((k) => pk[k] > 0);
  const payHtml = tot ? `<div class="stack">${payOrder.map((k) => `<i style="flex:${pk[k]};background:${PAY_COLS[k][dk]}" data-tip="<b>${pn[k]}</b><br>${money(pk[k])} · ${Math.round(pk[k] / tot * 100)}%"></i>`).join('')}</div>
    <div class="stack-leg">${payOrder.map((k) => `<span><i style="background:${PAY_COLS[k][dk]}"></i>${pn[k]} <b class="num">${Math.round(pk[k] / tot * 100)}%</b> <span class="muted num">${moneyShort(pk[k])}</span></span>`).join('')}</div>` : '';
  const porCartao = cards().map((c) => [c, ex.filter((e) => e.pag === c.id).reduce((a, e) => a + e.valor, 0)]).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  // dia da semana (últimos 60 dias)
  const since = (() => { const d = new Date(); d.setDate(d.getDate() - 59); return dstr(d); })();
  const dw = Array(7).fill(0); live('expenses').filter((e) => e.data >= since && e.data <= today()).forEach((e) => { dw[parseD(e.data).getDay()] += e.valor; });
  const dwOrder = [1, 2, 3, 4, 5, 6, 0], dwMax = Math.max(1, ...dw), topDow = dw.indexOf(Math.max(...dw));
  const dwHtml = `<div class="dow">${dwOrder.map((d) => `<div class="dow-col" data-tip="<b>${DOWL[d]}</b><br>${money(dw[d])} nos últimos 60 dias"><div class="dow-track"><i class="${d === topDow && dw[d] ? 'top' : ''}" style="height:${(dw[d] / dwMax * 100).toFixed(1)}%"></i></div><span>${DOWL[d].slice(0, 3)}</span></div>`).join('')}</div>`;
  // maiores gastos
  const top = [...ex].sort((a, b) => b.valor - a.valor).slice(0, 5);
  // dicas
  const ins = [];
  if (diff !== null) ins.push(diff <= -0.05 ? `🏆 Você gastou <b>${Math.round(-diff * 100)}% menos</b> que no mesmo dia de ${mes(prevYm)}. Continua assim!` : diff >= 0.05 ? `⚠️ Você está <b>${Math.round(diff * 100)}% acima</b> de ${mes(prevYm)} no mesmo dia. Segura um pouco até o fim do mês.` : `👌 Você está no mesmo ritmo de ${mes(prevYm)}.`);
  if (cats[0] && tot) ins.push(`🍩 <b>${esc(cats[0][0] === '__outros' ? 'Outras' : cat(cats[0][0]).nome)}</b> levou ${Math.round(cats[0][1] / tot * 100)}% do que você gastou no mês.`);
  if (dw[topDow]) ins.push(`📅 <b>${DOWL[topDow][0].toUpperCase() + DOWL[topDow].slice(1)}</b> é o dia que você mais gasta. Vale planejar antes.`);
  const deliv = byCat.delivery || 0; if (deliv > 0 && tot) ins.push(`🛵 Delivery no mês: <b>${money(deliv)}</b>. Cozinhar 2x por semana já economiza um bom tanto.`);
  if (pk.credito && tot && pk.credito / tot > 0.6) ins.push(`💳 <b>${Math.round(pk.credito / tot * 100)}%</b> foi no crédito. Isso vira fatura mês que vem, fica de olho na aba Cartões.`);
  return `<div class="view">
    ${sectionHead('Gráficos', 'Pra onde seu dinheiro está indo, sem precisar fazer conta.', `<button class="btn gold" data-act="nota">📝 Bloco de notas</button>`)}
    <section class="span-12"><div class="stat-grid viz-kpis">
      <div class="stat"><span>Gasto em ${mes(ym)}</span><b>${moneyShort(tot)}</b></div>
      <div class="stat"><span>Média por dia</span><b>${moneyShort(media)}</b></div>
      <div class="stat"><span>Se continuar assim, fecha em</span><b>${moneyShort(prev)}</b></div>
      <div class="stat"><span>vs. ${mes(prevYm)} no mesmo dia</span><b class="${diff === null ? '' : diff > 0.05 ? 'neg' : diff < -0.05 ? 'pos' : ''}">${diff === null ? '—' : (diff > 0 ? '▲ ' : '▼ ') + Math.abs(Math.round(diff * 100)) + '%'}</b></div>
    </div></section>
    ${ex.length || exPrev.length ? `
    ${ins.length ? `<section class="card span-12 tilt"><h2>O que os números dizem</h2><div class="insights">${ins.map((t) => `<p>${t}</p>`).join('')}</div></section>` : ''}
    <section class="card span-7 tilt"><h2>Ritmo do mês <span class="muted">quanto já saiu, dia a dia</span></h2>${ritmo}<div class="viz-leg"><span><i class="now"></i>${mes(ym)}</span><span><i class="prev"></i>${mes(prevYm)} (${moneyShort(prevTot)} no total)</span></div></section>
    <section class="card span-5 tilt"><h2>Pra onde foi <span class="muted">${mes(ym)}</span></h2>${cats.length ? `<div class="hbars">${catHtml}</div>` : '<div class="empty">Nada lançado neste mês ainda.</div>'}</section>
    <section class="card span-7 tilt"><h2>Últimos 6 meses</h2>${bars}</section>
    <section class="card span-5 tilt"><h2>Como você paga</h2>${payHtml || '<div class="empty">Sem gastos no mês.</div>'}${porCartao.length ? `<div class="small muted" style="margin:14px 0 6px">No crédito, por cartão</div><div class="list">${porCartao.map(([c, v]) => `<div class="mini-row"><span><i style="background:${esc(c.cor || '#3b5bfd')}"></i>${esc(c.nome)}</span><b class="num">${money(v)}</b></div>`).join('')}</div>` : ''}</section>
    <section class="card span-5 tilt"><h2>Dia da semana <span class="muted">últimos 60 dias</span></h2>${dwHtml}</section>
    <section class="card span-7 tilt"><h2>Maiores gastos de ${mes(ym)}</h2>${top.length ? `<div class="list">${top.map(expRow).join('')}</div>` : '<div class="empty">Nada ainda.</div>'}</section>
    ` : `<section class="card span-12"><div class="empty"><b>Ainda não tem gráfico</b>Lance alguns gastos (pelo + ou pelo bloco de notas) e os gráficos aparecem aqui.</div></section>`}
  </div>`;
}

// ---------------- efeitos ----------------
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2600); }
let lastPt = { x: innerWidth / 2, y: innerHeight / 2 };
addEventListener('pointerdown', (e) => { lastPt = { x: e.clientX, y: e.clientY }; }, true);
function floatXP(txt, x = lastPt.x, y = lastPt.y) {
  const el = document.createElement('div'); el.className = 'float-xp'; el.innerHTML = txt;
  el.style.left = x + 'px'; el.style.top = (y - 20) + 'px';
  document.body.appendChild(el); setTimeout(() => el.remove(), 1400);
}
const fx = $('#fx'), fctx = fx.getContext('2d'); let parts = [], fxOn = false;
function confetti(n = 120, colors = ['#3b5bfd', '#f5b82e', '#12a571', '#e5487a', '#7c5cff']) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const dpr = Math.min(devicePixelRatio || 1, 2); fx.width = innerWidth * dpr; fx.height = innerHeight * dpr; fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  for (let i = 0; i < n; i++) parts.push({ x: lastPt.x, y: lastPt.y, vx: (Math.random() - .5) * 14, vy: -Math.random() * 14 - 4, r: Math.random() * 6 + 4, c: colors[i % colors.length], a: Math.random() * 6, va: (Math.random() - .5) * .4, life: 120 + Math.random() * 40 });
  if (!fxOn) { fxOn = true; requestAnimationFrame(tick); }
}
function tick() {
  fctx.clearRect(0, 0, innerWidth, innerHeight);
  parts = parts.filter((p) => p.life-- > 0 && p.y < innerHeight + 40);
  parts.forEach((p) => { p.vy += .42; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.a += p.va; fctx.save(); fctx.translate(p.x, p.y); fctx.rotate(p.a); fctx.fillStyle = p.c; fctx.globalAlpha = Math.min(1, p.life / 40); fctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); fctx.restore(); });
  if (parts.length) requestAnimationFrame(tick); else { fxOn = false; fctx.clearRect(0, 0, innerWidth, innerHeight); }
}
function levelUp(n) {
  const li = levelInfo(totalXP());
  const el = document.createElement('div'); el.className = 'levelup';
  const g = GEAR.find((x) => x.n === n);
  el.innerHTML = `<div class="levelup-box"><div class="lvl-big"><span>${n}</span></div><h2>Subiu de nível!</h2><p class="muted">Agora você é <b>${esc(li.title)}</b>.</p>${g ? `<div class="unlock">Novo equipamento: ${g.nome}! Olha seu herói na ilha.</div>` : ''}<button class="btn gold">Bora!</button></div>`;
  sfx('level'); world?.cheer();
  document.body.appendChild(el);
  lastPt = { x: innerWidth / 2, y: innerHeight / 2 }; confetti(180);
  el.addEventListener('click', () => el.remove());
}

// ---------------- render ----------------
const views = { jogos: renderJogos, graficos: renderGraficos, qg: renderQG, contas: renderContas, cartoes: renderCartoes, chefoes: renderChefoes, sonhos: renderSonhos, entradas: renderEntradas };
let tab = 'qg';
let calYm = ymOf(today()), calSel = null;
const seenBadges = new Set(JSON.parse(localStorage.getItem(LS_SEEN) || '[]'));
let firstRender = true;

function shade(hex, k) { const n = parseInt(hex.slice(1), 16); const f = (c) => Math.max(0, Math.min(255, Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k))); return '#' + [n >> 16, (n >> 8) & 255, n & 255].map(f).map((c) => c.toString(16).padStart(2, '0')).join(''); }

function render() {
  const s = data.settings;
  document.documentElement.style.setProperty('--acc', s.accent);
  document.documentElement.style.setProperty('--acc-d', shade(s.accent, -0.22));
  const th = effTheme(), dark = DARK_THEMES.includes(th);
  document.body.dataset.theme = th;
  document.documentElement.style.setProperty('--pele', curPele());
  const lw = liveWeather(), wxOn = curTheme() === 'auto';
  document.body.dataset.wx = wxOn ? lw.kind : 'limpo';
  document.body.dataset.phase = wxOn ? lw.phase : '';
  const wb = $('#wxBtn'); if (wb) { wb.hidden = !wxOn; wb.innerHTML = lw.has ? `<span>${lw.kind === 'limpo' ? { amanhecer: '🌅', dia: '☀️', por: '🌇', noite: '🌙' }[lw.phase] : WX[lw.kind][0]}</span><b>${lw.temp ?? ''}°</b>` : `<span>${{ amanhecer: '🌅', dia: '🌤️', por: '🌇', noite: '🌙' }[lw.phase]}</span>`; wb.title = lw.has ? WX[lw.kind][1] : 'Ver o tempo'; }
  if (wxOn) setTimeout(() => ensureClima(), 800);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0b1530' : '#f4f6fb');
  document.documentElement.style.setProperty('--acc-l', dark ? s.accent + '2e' : shade(s.accent, 0.9));
  document.documentElement.style.setProperty('--acc-t', dark ? shade(s.accent, 0.5) : shade(s.accent, -0.22));
  const xp = totalXP(), li = levelInfo(xp), st = streakInfo();
  $('#lvlNum').textContent = li.n;
  $('#lvlRing').style.setProperty('--p', Math.round(li.cur / li.need * 100) + '%');
  $('#lvlTitle').textContent = li.title;
  const h = new Date().getHours();
  $('#hello').textContent = `${h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'}${s.apelido ? ', ' + s.apelido : ''}`;
  $('#xpTxt').innerHTML = `${li.cur} / ${li.need} XP<span class="hide-m"> · nível ${li.n}</span>`;
  $('#xpFill').style.width = (li.cur / li.need * 100) + '%';
  $('#streakN').textContent = st.cur;
  const lives = Math.max(0, 5 - lateCount());
  $('#hearts').innerHTML = Array.from({ length: 5 }, (_, i) => `<i class="${i < lives ? '' : 'off'}"></i>`).join('');
  $('#hearts').title = lives === 5 ? 'Vidas cheias: nenhuma conta atrasada' : `${5 - lives} conta(s) atrasada(s) tirando vida`;
  $('#coinN').textContent = totalCoins();
  const dl = dailyList(); $('#dotDaily').hidden = !dl.some((x) => !x.claimed && x.ok) && !(dl.every((x) => x.claimed) && !hasEvent(dailyAllId()));
  $('#dotChest').hidden = !chestInfo().ready;
  document.title = s.nome || 'Minha Grana';
  document.body.dataset.tab = tab;
  $$('#tabs a').forEach((a) => a.classList.toggle('on', a.dataset.tab === tab));
  $('#main').innerHTML = (mode === 'demo' ? `<div class="card demo-bar"><span><b>Modo exemplo.</b> Esses dados são de mentira, só pra você ver como funciona.</span><button class="btn sm dark" data-act="exit-demo">Usar com meus dados</button></div>` : '') + views[tab]();
  bindTilt();
  const jw = $('#jwrap'); if (jw) jw.scrollLeft = Math.max(0, Number(jw.dataset.hx) - jw.clientWidth / 2);
  if (world) {
    const ag = agenda(ymOf(today()));
    world.update({ billsDue: ag.filter((i) => i.out && !i.paid && ['today', 'soon', 'late'].includes(i.status)).length, billsLate: ag.filter((i) => i.out && i.status === 'late').length, bossHp: bossHpRatio(), dreamPct: dreamRatio(), cards: cards().length || 3, accent: s.accent, level: li.n, skin: curSkin(), pele: curPele(), decor: curDecor(), theme: th, weather: curTheme() === 'auto' ? liveWeather() : null });
  }
  const fresh = badges().filter((b) => b.ok && !seenBadges.has(b.id));
  if (fresh.length) {
    fresh.forEach((b) => seenBadges.add(b.id)); localStorage.setItem(LS_SEEN, JSON.stringify([...seenBadges]));
    if (!firstRender && fresh.length < 4) setTimeout(() => { toast(`Conquista desbloqueada: ${fresh.map((b) => b.nome).join(', ')}`); confetti(90, ['#f5b82e', '#ffe38f', '#d39314']); }, 400);
  }
  firstRender = false;
}
const sectionHead = (t, p, btn) => `<div class="page-h"><div><h1>${t}</h1>${p ? `<p>${p}</p>` : ''}</div>${btn || ''}</div>`;

function renderQG() {
  const t = today(), ym = ymOf(t), sm = monthSummary(ym), ms = missions(), q = quests(), qDone = q.filter((x) => x.ok).length;
  const m = ms[0];
  let mission;
  if (!m) mission = `<div class="mission"><span class="kicker">Missão de agora</span><h3>Tudo em dia por aqui</h3><p>Nenhuma conta pra hoje. Que tal guardar algo pros sonhos?</p><div class="mission-actions"><a class="btn white" href="#sonhos">Ver sonhos</a></div></div>`;
  else {
    const btn = m.kind === 'pay' ? `<button class="btn ${m.urgent ? 'red' : 'primary'}" data-act="pay" data-pid="${esc(m.it.pid)}">${m.it.boss ? 'Atacar! (paguei)' : 'Paguei! +XP'}</button>`
      : m.kind === 'attack' ? `<button class="btn red" data-act="attack" data-id="${esc(m.d.id)}">Atacar</button>`
        : m.kind === 'add' ? `<button class="btn gold" data-act="add">Lançar agora</button>`
          : m.kind === 'reemb' ? `<a class="btn primary" href="#entradas">Ver reembolsos</a>`
            : `<button class="btn gold" data-act="deposit" data-id="${esc(m.d.id)}">Guardar</button>`;
    const val = m.it ? `<span class="val num">${money(m.it.valor)}</span>` : m.kind === 'attack' ? `<span class="val num">${money(m.d.total - m.d.pago)}</span>` : '';
    mission = `<div class="mission ${m.urgent ? 'urgent' : ''}"><span class="kicker">Missão principal · foca só nessa</span><h3>${esc(m.titulo)}</h3><p>${esc(m.sub)}</p><div class="mission-actions">${btn}${val}</div>
      ${ms.length > 1 ? `<div class="next-up">${ms.slice(1, 3).map((x) => `<div><span>Depois: ${esc(x.titulo)}</span><span>${x.it ? money(x.it.valor) : ''}</span></div>`).join('')}</div>` : ''}</div>`;
  }
  const ch = challenges();
  const chHtml = ch.map((c) => `<div class="chal ${c.claimed ? 'done' : ''}"><div class="chal-ico" style="background:${c.cor}29;color:${c.cor}">${c.claimed ? '✓' : esc(c.txt)}</div><div><div style="font-weight:600">${esc(c.nome)}</div><div class="bar"><i style="width:${c.fail ? 100 : Math.round(c.prog / c.max * 100)}%;background:${c.fail ? '#e5484d' : c.cor}"></i></div>${c.hint ? `<div class="small muted" style="margin-top:3px">${c.hint}</div>` : ''}</div>${c.claimed ? `<span class="pill green">feito</span>` : c.done ? `<button class="btn sm gold" data-act="claim" data-id="${c.id}" data-xp="${c.xp}">+${c.xp} XP</button>` : `<span class="xp-tag">+${c.xp} XP</span>`}</div>`).join('');
  const bd = badges();
  const onboarding = qDone < q.length ? `<section class="card span-12 tilt"><h2>Comece sua aventura <span class="muted">${qDone}/${q.length} · cada uma vale +40 XP</span></h2><div class="list">${q.map((x) => `<a class="row click" href="#${x.tab}" style="text-decoration:none;color:inherit;grid-template-columns:34px minmax(0,1fr) auto"><span class="check ${x.ok ? 'on' : ''}">✓</span><span class="r-name" style="white-space:normal">${esc(x.nome)}</span><span class="xp-tag">${x.ok ? 'feito' : '+40 XP'}</span></a>`).join('')}</div>${mode === 'real' && !live('bills').length && !live('debts').length ? `<p class="small muted" style="margin:12px 0 0">Quer ver antes como fica cheio? <button class="link-btn" data-act="enter-demo">Abrir modo exemplo</button></p>` : ''}</section>` : '';
  const catSpend = {};
  live('expenses').filter((e) => ymOf(e.data) === ym && !e.reemb).forEach((e) => { catSpend[e.cat] = (catSpend[e.cat] || 0) + e.valor; });
  const cs = Object.entries(catSpend).sort((a, b) => b[1] - a[1]); const csMax = cs[0]?.[1] || 1;
  const recent = live('expenses').sort((a, b) => b.data.localeCompare(a.data) || (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 6);
  return `<div class="view">
    ${onboarding}
    ${mentorCard()}
    <section class="span-7">${mission}</section>
    ${dailyCard()}
    ${journeyHtml()}
    ${heroCard()}
    <section class="card span-6 tilt"><h2>Sobra prevista em ${MES[new Date().getMonth()]}</h2>
      <div class="big num ${sm.sobra < 0 ? 'neg' : ''}">${money(sm.sobra)}</div>
      <div class="small muted" style="margin-top:6px">${sm.inc ? 'Entradas menos contas, faturas, parcelas, gastos à vista e o que foi pros sonhos.' : 'Cadastre suas entradas pra ver quanto sobra.'}</div>
      <div class="stat-grid">
        <div class="stat"><span>Entra</span><b class="pos">${moneyShort(sm.inc)}</b></div>
        <div class="stat"><span>Contas e faturas</span><b>${moneyShort(sm.outAg)}</b></div>
        <div class="stat"><span>Gastos à vista</span><b>${moneyShort(sm.cash + sm.debtsExtra)}</b></div>
        <div class="stat"><span>Sonhos e investimentos</span><b>${moneyShort(sm.dreams)}</b></div>
      </div></section>
    <section class="card span-7 tilt"><h2>Desafios da semana <span class="muted">renova toda segunda</span></h2>${chHtml}</section>
    ${chestCard()}
    ${gameCard()}
    <section class="card span-7 tilt"><h2>Conquistas <span class="muted">${bd.filter((b) => b.ok).length}/${bd.length}</span></h2><div class="badges">${bd.map((b) => `<div class="badge ${b.ok ? '' : 'locked'}"><div class="medal"><span>${esc(b.s)}</span></div><b>${esc(b.nome)}</b><small>${esc(b.sub)}</small></div>`).join('')}</div></section>
    <section class="card span-5 tilt"><h2>Gastos do mês por categoria <a class="link-btn" href="#graficos">ver gráficos</a></h2>${cs.length ? `<div class="list">${cs.slice(0, 6).map(([id, v]) => `<div><div style="display:flex;justify-content:space-between;font-size:14px;font-weight:600;margin-bottom:4px"><span>${esc(cat(id).nome)}</span><span class="num">${money(v)}</span></div><div class="bar"><i style="width:${(v / csMax * 100).toFixed(1)}%;background:${esc(cat(id).cor)}"></i></div></div>`).join('')}</div>` : `<div class="empty"><b>Nada lançado ainda</b>Toque no + dourado pra lançar seu primeiro gasto.</div>`}</section>
    <section class="card span-12 tilt"><h2>Últimos gastos <span style="display:flex;gap:12px"><button class="link-btn" data-act="nota">📝 bloco de notas</button><button class="link-btn" data-act="add">+ lançar</button></span></h2>${recent.length ? `<div class="list">${recent.map(expRow).join('')}</div>` : `<div class="empty">Seus gastos aparecem aqui.</div>`}</section>
  </div>`;
}
const CAT_ICONS = {
  mercado: '<path d="M3 4h2l2.4 10.4a1 1 0 0 0 1 .8h8.8a1 1 0 0 0 1-.8L20 8H6.2"/><circle cx="9" cy="19.5" r="1.3"/><circle cx="17" cy="19.5" r="1.3"/>',
  delivery: '<path d="M5 8h14l-1.2 11.2a1 1 0 0 1-1 .8H7.2a1 1 0 0 1-1-.8L5 8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
  alimentacao: '<path d="M7 3v8a2 2 0 0 0 2 2v8M11 3v8a2 2 0 0 1-2 2M7 3h4"/><path d="M17 21V3c-2 1.5-3 4-3 7h3"/>',
  transporte: '<path d="M5 16V11l2-5h10l2 5v5H5Z"/><path d="M5 11h14"/><circle cx="8" cy="17.5" r="1.5"/><circle cx="16" cy="17.5" r="1.5"/>',
  casa: '<path d="M4 11 12 4l8 7v9H4v-9Z"/><path d="M10 20v-5h4v5"/>',
  saude: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z"/>',
  remedios: '<rect x="3.5" y="9" width="17" height="6" rx="3" transform="rotate(-35 12 12)"/><path d="m9.5 8.5 5 7"/>',
  lazer: '<rect x="3" y="8" width="18" height="10" rx="4"/><path d="M8 11v4M6 13h4"/><circle cx="16" cy="12" r=".8"/><circle cx="17.5" cy="14.5" r=".8"/>',
  compras: '<path d="M6 7h12l1 13H5L6 7Z"/><path d="M9 10V6a3 3 0 0 1 6 0v4"/>',
  assinaturas: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="m10 9 4 2-4 2V9ZM8 20h8"/>',
  viagem: '<path d="M10 14 3 11l1.5-1.5L11 11l4-5.5c.8-1 2.6-1.7 3.3-1 .7.7 0 2.5-1 3.3L12 12l1.5 6.5L12 20l-3-7"/>',
  outros: '<circle cx="6" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18" cy="12" r="1.3"/>',
};
const catIcon = (id, cor) => `<div class="cat-ico" style="background:${esc(cor)}1f;color:${esc(cor)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${CAT_ICONS[id] || CAT_ICONS.outros}</svg></div>`;
function expRow(e) {
  const c = cat(e.cat);
  const pag = isCard(e.pag) ? cardName(e.pag) + (e.parcelas > 1 ? ` · ${e.parcelas}x` : '') : ({ pix: 'Pix', debito: 'Débito', dinheiro: 'Dinheiro' }[e.pag] || 'Pix');
  return `<div class="row click" data-act="edit-exp" data-id="${esc(e.id)}">${catIcon(c.id, c.cor)}<div><div class="r-name">${esc(e.desc || c.nome)}</div><div class="r-meta">${fmtDay(e.data)} · ${esc(pag)}${e.reemb ? ` · <span class="pill ${e.reembOk ? 'green' : 'blue'}">${e.reembOk ? 'reembolsado' : 'reembolsável'}</span>` : ''}</div></div><div class="r-val">${money(e.valor)}</div></div>`;
}
function agendaRow(it) {
  const d = parseD(it.date);
  const pill = it.paid ? `<span class="pill green">${it.out ? 'pago' : 'recebido'}</span>` : it.status === 'late' ? `<span class="pill red">atrasada</span>` : it.status === 'today' ? `<span class="pill blue">hoje</span>` : it.status === 'soon' ? `<span class="pill yellow">${fmtDay(it.date)}</span>` : '';
  return `<div class="row ${it.paid ? 'done' : it.status === 'late' ? 'late' : it.status === 'today' ? 'today' : ''}">
    <div class="date-chip"><b>${d.getDate()}</b><small>${DOW[d.getDay()]}</small></div>
    <div><div class="r-name">${esc(it.nome)}</div><div class="r-meta">${esc(it.meta)} ${pill}</div></div>
    <div class="r-right"><span class="r-val ${it.out ? '' : 'pos'}">${it.out ? '' : '+'}${money(it.valor)}</span>${it.kind === 'extra' ? '' : `<button class="check ${it.paid ? 'on' : ''}" data-act="pay" data-pid="${esc(it.pid)}" aria-label="${it.paid ? 'Desmarcar' : it.out ? 'Marcar como pago' : 'Marcar como recebido'}">✓</button>`}</div></div>`;
}
function renderContas() {
  const ag = agenda(calYm), t = today();
  const first = parseD(calYm + '-01').getDay();
  let cal = DOW.map((w) => `<div class="wd">${w[0].toUpperCase()}</div>`).join('');
  for (let i = 0; i < first; i++) cal += '<div></div>';
  for (let d = 1; d <= daysIn(calYm); d++) {
    const ds = `${calYm}-${pad(d)}`, its = ag.filter((i) => i.date === ds);
    const dots = its.slice(0, 3).map((i) => `<i style="background:${i.paid ? '#12a571' : !i.out ? '#3b82f6' : i.status === 'late' ? '#e5484d' : '#f5b82e'}"></i>`).join('');
    cal += `<button class="d ${ds < t ? 'past' : ''} ${ds === t ? 'now' : ''} ${calSel === ds ? 'sel' : ''}" data-act="cal-day" data-d="${ds}">${d}<span class="dots">${dots}</span></button>`;
  }
  const shown = calSel ? ag.filter((i) => i.date === calSel) : ag;
  const outs = ag.filter((i) => i.out), paid = outs.filter((i) => i.paid);
  const totalOut = outs.reduce((a, i) => a + i.valor, 0), paidV = paid.reduce((a, i) => a + i.valor, 0);
  const bills = live('bills');
  return `<div class="view">
    ${sectionHead('Contas', 'Tudo que tem data: contas fixas, faturas, parcelas de chefão e o que entra.', `<button class="btn primary" data-act="new-bill">+ Conta fixa</button>`)}
    <section class="card span-5 tilt">
      <h2><button class="link-btn" data-act="cal-prev" aria-label="Mês anterior">‹ ant.</button><span style="text-transform:capitalize">${ymLabel(calYm)}</span><button class="link-btn" data-act="cal-next" aria-label="Próximo mês">próx. ›</button></h2>
      <div class="cal">${cal}</div>
      <div class="legend"><span><i style="background:#e5484d"></i>atrasada</span><span><i style="background:#f5b82e"></i>a pagar</span><span><i style="background:#12a571"></i>paga</span><span><i style="background:#3b82f6"></i>entra</span></div>
      <div style="margin-top:14px"><div style="display:flex;justify-content:space-between;font-size:13px;font-weight:600;margin-bottom:5px"><span>${paid.length} de ${outs.length} pagas</span><span class="num">${money(paidV)} de ${money(totalOut)}</span></div><div class="bar"><i style="width:${totalOut ? paidV / totalOut * 100 : 0}%;background:var(--green)"></i></div></div>
    </section>
    <section class="card span-7 tilt"><h2>${calSel ? `Dia ${parseD(calSel).getDate()} <button class="link-btn" data-act="cal-all">ver mês todo</button>` : 'O mês inteiro'}</h2>
      ${shown.length ? `<div class="list">${shown.map(agendaRow).join('')}</div>` : `<div class="empty"><b>Nada ${calSel ? 'nesse dia' : 'ainda'}</b>${bills.length ? '' : 'Cadastre suas contas fixas e elas se repetem sozinhas todo mês.'}</div>`}
    </section>
    <section class="card span-12"><h2>Contas fixas cadastradas <span class="muted">toque pra editar</span></h2>
      ${bills.length ? `<div class="list">${bills.map((b) => `<div class="row click" data-act="edit-bill" data-id="${esc(b.id)}"><div class="date-chip"><b>${b.freq === 'semanal' ? DOW[b.dow ?? 5] : b.dia}</b><small>${b.freq === 'semanal' ? 'toda' : 'dia'}</small></div><div><div class="r-name">${esc(b.nome)}</div><div class="r-meta">${esc(cat(b.cat).nome)}${b.variavel ? ' · valor variável' : ''}</div></div><div class="r-val">${money(b.valor)}</div></div>`).join('')}</div>` : `<div class="empty"><b>Nenhuma conta fixa ainda</b>Aluguel, condomínio, luz, internet, psicólogo… cadastra uma vez e pronto.</div>`}
    </section>
  </div>`;
}
const BANDEIRAS = [['', 'Não sei / outra'], ['visa', 'Visa'], ['master', 'Mastercard'], ['elo', 'Elo'], ['amex', 'Amex'], ['hiper', 'Hipercard']];
function brandMark(b) {
  if (b === 'master') return '<span class="cc-brand master"><i></i><i></i></span>';
  const t = { visa: 'VISA', elo: 'elo', amex: 'AMEX', hiper: 'Hiper' }[b];
  return t ? `<span class="cc-brand txt ${b}">${t}</span>` : '';
}
function cardFace(c, i = 0, { mini, mid, bot, act } = {}) {
  const col = c.cor || CARD_COLORS[i % CARD_COLORS.length];
  return `<div class="cc ${mini ? 'mini' : ''}" style="--cc:${esc(col)};background:linear-gradient(135deg, ${esc(col)} 0%, ${shade(col, -0.18)} 55%, ${shade(col, -0.42)} 100%)" ${act || ''}>
    <div class="cc-top"><span class="cc-name">${esc(c.nome)}</span><span class="cc-nfc" aria-hidden="true"></span></div>
    <span class="cc-chip" aria-hidden="true"></span>
    ${mid || ''}
    <div class="cc-bot"><span class="cc-num">•••• ${esc(c.final || '····')}</span>${bot || ''}${brandMark(c.bandeira)}</div>
  </div>`;
}
const CARD_COLORS = ['#f97316', '#7c5cff', '#3b5bfd', '#e5487a', '#12a571', '#151826'];
function renderCartoes() {
  const ym = ymOf(today()), cs = cards();
  const colOf = (c, i) => c.cor || CARD_COLORS[i % CARD_COLORS.length];
  const cardHtml = cs.map((c, i) => {
    const inst = cardInstallments(c.id), col = colOf(c, i);
    const fat = invoice(c.id, ym), futuro = inst.filter((p) => p.ym > ym).reduce((a, p) => a + p.valor, 0);
    const pid = payId('card', c.id, dayOf(ym, c.venc || 10)), paid = !!isPaid(pid);
    const usado = (paid ? 0 : fat) + futuro, disp = c.limite ? c.limite - usado : null;
    const running = {};
    inst.filter((p) => p.n > 1 && p.ym >= ym).forEach((p) => { const k = p.e.id; if (!running[k] || p.ym < running[k].ym) running[k] = p; });
    const parc = Object.values(running);
    return `<div class="card tilt" style="padding:12px">
      ${cardFace(c, i, { act: `data-act="edit-card" data-id="${esc(c.id)}" role="button" tabindex="0"`, mid: `<div class="cc-mid"><span>Fatura de ${MES[parseD(ym + '-01').getMonth()]}${paid ? ' · paga ✓' : ''}</span><b class="num">${money(fat)}</b></div>`, bot: `<span>vence dia ${c.venc || 10}</span>` })}
      <div class="cc-info"><div><span>Disponível</span><b class="num">${disp !== null ? money(Math.max(0, disp)) : '—'}</b></div><div><span>Limite</span><b class="num">${c.limite ? money(c.limite) : 'não informado'}</b></div><div><span>Próximas faturas</span><b class="num">${money(futuro)}</b></div></div>
      ${c.limite ? `<div style="padding:12px 4px 0"><div class="bar"><i style="width:${Math.min(100, usado / c.limite * 100)}%;background:${usado / c.limite > .85 ? '#e5484d' : esc(col)}"></i></div><div class="small muted" style="margin-top:5px">${Math.round(usado / c.limite * 100)}% do limite comprometido${usado / c.limite > .85 ? ' · evita usar esse' : ''}</div></div>` : ''}
      ${c.onde ? `<div style="padding:10px 4px 0"><div class="small muted" style="margin-bottom:6px">Onde dá pra usar</div><div class="chips">${c.onde.split(',').map((x) => x.trim()).filter(Boolean).map((x) => `<span class="pill blue">${esc(x)}</span>`).join('')}</div></div>` : ''}
      ${parc.length ? `<div style="padding:12px 4px 0"><div class="small muted" style="margin-bottom:6px">Parcelinhas rodando</div>${parc.map((p) => `<div style="margin-bottom:8px"><div style="display:flex;justify-content:space-between;font-size:13.5px;font-weight:600;gap:8px"><span>${esc(p.e.desc || cat(p.e.cat).nome)}</span><span class="num">${money(p.valor)}/mês</span></div><div class="bar" style="height:6px;margin:4px 0 2px"><i style="width:${(p.i - 1) / p.n * 100}%"></i></div><div class="small muted">${p.i - 1} de ${p.n} pagas · última em ${MES3[parseD(ymAdd(p.ym, p.n - p.i) + '-01').getMonth()]}</div></div>`).join('')}</div>` : ''}
      <div style="display:flex;gap:8px;padding:12px 4px 4px;flex-wrap:wrap"><button class="btn sm ${paid ? 'ghost' : 'primary'}" data-act="pay" data-pid="${esc(pid)}">${paid ? 'Fatura paga ✓' : 'Paguei a fatura'}</button><button class="btn sm ghost" data-act="add" data-card="${esc(c.id)}">+ Compra</button></div>
    </div>`;
  }).join('');
  const months = [0, 1, 2, 3, 4, 5].map((k) => ymAdd(ym, k));
  const tot = months.map((m) => cs.map((c) => invoice(c.id, m)));
  const mx = Math.max(1, ...tot.map((r) => r.reduce((a, b) => a + b, 0)));
  const inc = monthSummary(ym).inc;
  return `<div class="view">
    ${sectionHead('Cartões e créditos', 'Quanto cada um já comeu dos próximos meses antes de você passar de novo.', `<button class="btn primary" data-act="new-card">+ Cartão ou crédito</button>`)}
    ${cs.length ? (() => { const fatT = cs.reduce((a, c) => a + invoice(c.id, ym), 0), limT = cs.reduce((a, c) => a + (c.limite || 0), 0), usoT = cs.reduce((a, c) => { const f = invoice(c.id, ym), pd = !!isPaid(payId('card', c.id, dayOf(ym, c.venc || 10))); return a + (pd ? 0 : f) + cardInstallments(c.id).filter((p) => p.ym > ym).reduce((x, p) => x + p.valor, 0); }, 0);
      return `<section class="span-12"><div class="stat-grid" style="grid-template-columns:repeat(3,minmax(0,1fr))"><div class="stat"><span>Faturas deste mês</span><b>${moneyShort(fatT)}</b></div><div class="stat"><span>Limite livre (todos)</span><b>${limT ? moneyShort(Math.max(0, limT - usoT)) : '—'}</b></div><div class="stat"><span>Cartões</span><b>${cs.length}</b></div></div></section>`; })() : ''}
    ${cs.length ? `<section class="span-12"><div class="cc-grid">${cardHtml}</div></section>
    <section class="card span-12 tilt"><h2>Já comprometido nos próximos meses ${inc ? `<span class="muted">sua entrada: ${moneyShort(inc)}</span>` : ''}</h2>
      <div class="proj">${months.map((m, i) => { const s = tot[i].reduce((a, b) => a + b, 0); return `<div class="proj-row"><span class="muted" style="font-weight:700">${MES3[parseD(m + '-01').getMonth()]}</span><div class="proj-bar">${tot[i].map((v, j) => `<i style="width:${v / mx * 100}%;background:${esc(colOf(cs[j], j))}"></i>`).join('')}</div><span class="num" style="text-align:right;font-weight:700;${inc && s > inc * .5 ? 'color:#e5484d' : ''}">${money(s)}</span></div>`; }).join('')}</div>
      <div class="legend">${cs.map((c, j) => `<span><i style="background:${esc(colOf(c, j))}"></i>${esc(c.nome)}</span>`).join('')}</div>
      <p class="small muted" style="margin:10px 0 0">Antes de parcelar algo novo, olhe aqui. Vermelho = mais da metade da sua entrada já presa em fatura naquele mês.</p>
    </section>` : `<section class="card span-12"><div class="empty"><b>Nenhum cartão ainda</b>Cadastre seus cartões (Itaú, Nubank…) e créditos que funcionam como cartão. O app calcula fatura, limite livre e parcelas futuras.</div></section>`}
  </div>`;
}
function renderChefoes() {
  const ds = debtsSorted();
  const total = ds.reduce((a, d) => a + d.total, 0), left = ds.reduce((a, d) => a + Math.max(0, d.total - d.pago), 0);
  const dead = ds.filter((d) => d.pago >= d.total).length;
  const colors = BOSS_COLORS;
  const tipos = { pessoa: 'pessoa', juros: 'juros todo dia', banco: 'banco', loja: 'loja / cartão de loja', emprestimo: 'empréstimo', outro: 'outro' };
  return `<div class="view">
    ${sectionHead('Chefões', 'Cada dívida é um chefão. Cada pagamento tira vida dele. A ordem já vem pensada.', `<button class="btn primary" data-act="new-debt">+ Chefão</button>`)}
    <section class="card span-4 tilt"><h2>Vida total dos chefões</h2><div class="big num">${money(left)}</div><div class="hp" style="margin-top:12px"><i style="width:${total ? left / total * 100 : 0}%"></i></div><div class="small muted" style="margin-top:8px">${dead} de ${ds.length} derrotados · ${money(total - left)} já pagos</div></section>
    <section class="card span-8 tilt"><h2>Por que essa ordem?</h2><div style="display:grid;gap:6px;color:var(--muted);font-size:14px">
      <span><b>1.</b> O que está no Serasa ou é urgente sai primeiro. Vitória rápida dá gás.</span>
      <span><b>2.</b> Pessoas antes de banco.</span>
      <span><b>3.</b> Depois o que cobra juros todo dia (cheque especial, limite estourado).</span>
      <span><b>4.</b> Empréstimos atrasados: peça proposta de acordo, costuma sair bem mais barato.</span></div></section>
    ${ds.length ? ds.map((d, i) => { const l = Math.max(0, d.total - d.pago), dd = d.pago >= d.total, cor = colors[d.tipo] || '#64748b'; return `<section class="card span-6 tilt" id="boss-${esc(d.id)}"><div class="boss ${dd ? 'dead' : ''}">
      <div class="boss-face" style="background:${cor}"><span class="rank">${i + 1}</span></div>
      <div><div class="boss-head"><div><div class="boss-name">${esc(d.nome)}</div><div class="small muted">${esc(tipos[d.tipo] || d.tipo)}${d.nota ? ' · ' + esc(d.nota) : ''}</div></div><div class="chips">${dd ? '<span class="pill green">derrotado</span>' : ''}${d.serasa && !dd ? '<span class="pill red">Serasa</span>' : ''}${d.urgente && !dd ? '<span class="pill red">urgente</span>' : ''}${d.tipo === 'pessoa' && !dd ? '<span class="pill yellow">pessoas 1º</span>' : ''}</div></div>
      <div class="hp-row"><span>Vida ${money(l)}</span><span class="muted">${d.parcela ? `parcela ${money(d.parcela)}${d.dia ? ' · dia ' + d.dia : ''}` : `de ${money(d.total)}`}</span></div>
      <div class="hp"><i style="width:${d.total ? l / d.total * 100 : 0}%"></i></div>
      <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">${dd ? '' : `<button class="btn sm red" data-act="attack" data-id="${esc(d.id)}">Atacar (paguei)</button>`}<button class="btn sm ghost" data-act="edit-debt" data-id="${esc(d.id)}">Editar</button></div></div></div></section>`; }).join('')
      : `<section class="card span-12"><div class="empty"><b>Nenhum chefão cadastrado</b>Coloque aqui tudo que você deve: lojas, bancos, empréstimos e pessoas. Dá pra marcar Serasa e urgente.</div></section>`}
  </div>`;
}
function renderSonhos() {
  const ds = live('dreams');
  return `<div class="view">
    ${sectionHead('Sonhos e investimentos', 'Coloque a foto do sonho e acompanhe cada investimento. Cada real guardado enche o anel.', `<button class="btn gold" data-act="new-dream">+ Sonho</button>`)}
    ${ds.length ? ds.map((d) => { const s = dreamSaved(d.id), p = Math.min(100, Math.round(s / d.meta * 100)); let perMonth = ''; if (d.prazo && s < d.meta) { const pz = parseD(d.prazo + '-01'), n = Math.max(1, (pz.getFullYear() - new Date().getFullYear()) * 12 + pz.getMonth() - new Date().getMonth()); perMonth = `<div class="small muted">Guardando ${money(Math.ceil((d.meta - s) / n))} por mês você chega lá.</div>`; } return `<section class="card dream span-4 tilt">
      <div class="dream-img">${d.foto ? `<img src="${esc(d.foto)}" alt="">` : `<div class="ph">Toque em "Foto" e coloque a imagem do seu sonho</div>`}
        <div class="ring" style="--p:${p}%"><b>${p}%</b></div>
        <label class="btn sm white">Foto<input type="file" accept="image/*" hidden data-act="dream-photo" data-id="${esc(d.id)}"></label></div>
      <div class="dream-body"><div style="display:flex;justify-content:space-between;gap:8px;align-items:baseline"><span class="dream-name">${esc(d.nome)}</span><button class="link-btn" data-act="edit-dream" data-id="${esc(d.id)}">editar</button></div>
        <div class="bar"><i style="width:${p}%;background:var(--green)"></i></div>
        <div style="display:flex;justify-content:space-between;font-size:13px" class="muted"><span><b class="num" style="color:var(--ink)">${money(s)}</b> de ${money(d.meta)}</span><span>${d.prazo ? 'meta: ' + MES3[parseD(d.prazo + '-01').getMonth()] + '/' + d.prazo.slice(2, 4) : ''}</span></div>
        ${perMonth}
        <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn sm gold" data-act="deposit" data-id="${esc(d.id)}">Guardar</button><button class="btn sm ghost" data-act="deposit" data-id="${esc(d.id)}" data-v="5000">+ R$ 50</button></div></div></section>`; }).join('')
      : `<section class="card span-12"><div class="empty"><b>Qual é o seu sonho?</b>Uma viagem, um lugar que você quer frequentar, uma compra, uma reserva de emergência. Coloca foto e valor.</div></section>`}
    ${investHtml()}
  </div>`;
}
function renderEntradas() {
  const ym = ymOf(today()), incs = live('incomes');
  const fixos = incs.filter((i) => i.tipo === 'fixo'), extras = incs.filter((i) => i.tipo !== 'fixo');
  const reemb = live('expenses').filter((e) => e.reemb).sort((a, b) => (a.reembOk - b.reembOk) || b.data.localeCompare(a.data));
  const pend = reemb.filter((e) => !e.reembOk).reduce((a, e) => a + e.valor, 0);
  const stages = { proposta: 'Proposta', fechado: 'Fechado', recebido: 'Recebido' };
  return `<div class="view">
    ${sectionHead('Entradas', 'Salário PJ, extras (venda de sites) e reembolsos da empresa.', `<button class="btn green" data-act="new-income">+ Entrada</button>`)}
    <section class="card span-6 tilt"><h2>Fixas</h2>${fixos.length ? `<div class="list">${fixos.map((i) => { const pid = payId('inc', i.id, dayOf(ym, i.dia || 5)); const ok = !!isPaid(pid); return `<div class="row ${ok ? 'done' : ''}"><div class="date-chip"><b>${i.dia || 5}</b><small>dia</small></div><div class="click" data-act="edit-income" data-id="${esc(i.id)}"><div class="r-name">${esc(i.nome)}</div><div class="r-meta">todo mês · toque pra editar</div></div><div class="r-right"><span class="r-val pos">+${money(i.valor)}</span><button class="check ${ok ? 'on' : ''}" data-act="pay" data-pid="${esc(pid)}" aria-label="Recebido">✓</button></div></div>`; }).join('')}</div>` : `<div class="empty"><b>Cadastre seu salário PJ</b>Valor e dia que cai.</div>`}</section>
    <section class="card span-6 tilt"><h2>Extras · vendas</h2>
      <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-bottom:12px">${Object.entries(stages).map(([k, l]) => { const xs = extras.filter((i) => (i.status || 'proposta') === k); return `<div class="stat" style="text-align:center"><span>${l}</span><b>${xs.length} · ${moneyShort(xs.reduce((a, i) => a + i.valor, 0))}</b></div>`; }).join('')}</div>
      ${extras.length ? `<div class="list">${[...extras].sort((a, b) => (a.data || '').localeCompare(b.data || '')).map((i) => `<div class="row click" data-act="edit-income" data-id="${esc(i.id)}"><div class="date-chip"><b>${i.data ? parseD(i.data).getDate() : '?'}</b><small>${i.data ? MES3[parseD(i.data).getMonth()] : 'data'}</small></div><div><div class="r-name">${esc(i.nome)}</div><div class="r-meta"><span class="pill ${i.status === 'recebido' ? 'green' : i.status === 'fechado' ? 'blue' : 'gray'}">${stages[i.status || 'proposta']}</span></div></div><div class="r-val pos">+${money(i.valor)}</div></div>`).join('')}</div>` : `<div class="empty">Cada site que você vender entra aqui: proposta, fechado, recebido.</div>`}
    </section>
    <section class="card span-12 tilt"><h2>Reembolsos da empresa <span class="muted">a receber: ${money(pend)}</span></h2>
      <p class="small muted" style="margin:-4px 0 12px">Ao lançar um gasto, marque "reembolsável" (ex.: Uber em SP). Ele não conta como gasto seu e fica aqui até a empresa pagar.</p>
      ${reemb.length ? `<div class="list">${reemb.map((e) => `<div class="row ${e.reembOk ? 'done' : ''}"><div class="date-chip"><b>${parseD(e.data).getDate()}</b><small>${MES3[parseD(e.data).getMonth()]}</small></div><div><div class="r-name">${esc(e.desc || cat(e.cat).nome)}</div><div class="r-meta">${esc(cat(e.cat).nome)}</div></div><div class="r-right"><span class="r-val">${money(e.valor)}</span><button class="check ${e.reembOk ? 'on' : ''}" data-act="reemb" data-id="${esc(e.id)}" aria-label="Recebi o reembolso">✓</button></div></div>`).join('')}</div>` : `<div class="empty">Nenhum gasto reembolsável lançado.</div>`}
    </section>
  </div>`;
}
function bindTilt() { /* efeito 3D nos cards removido: pesava muito ao mexer o mouse */ }

// ---------------- folhas / formulários ----------------
function openSheet(html, onMount) {
  $('#sheet').innerHTML = `<div class="grip"></div>${html}`;
  $('#sheetBg').hidden = false; document.body.style.overflow = 'hidden';
  onMount && onMount($('#sheet'));
  setTimeout(() => $('#sheet [autofocus]')?.focus(), 150);
}
function closeSheet() { $('#sheetBg').hidden = true; document.body.style.overflow = ''; }
$('#sheetBg').addEventListener('click', (e) => { if (e.target.id === 'sheetBg' || e.target.closest('[data-close]')) closeSheet(); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#sheetBg').hidden) closeSheet(); });

function fieldHtml(f, v) {
  const id = 'f_' + f.k;
  if (f.type === 'money') return `<label class="field"><span>${f.label}</span><input class="in" id="${id}" inputmode="decimal" placeholder="0,00" value="${esc(toInput(v))}"></label>`;
  if (f.type === 'select') return `<label class="field"><span>${f.label}</span><select class="in" id="${id}">${f.options.map(([val, l]) => `<option value="${esc(val)}" ${String(v) === String(val) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
  if (f.type === 'check') return `<label class="toggle"><input type="checkbox" id="${id}" ${v ? 'checked' : ''}> ${f.label}</label>`;
  if (f.type === 'color') return `<div class="field"><span>${f.label}</span><div class="swatches" data-color="${id}">${['#f97316', '#7c5cff', '#3b5bfd', '#e5487a', '#12a571', '#151826', '#ec7000', '#820ad1'].map((c) => `<button type="button" class="sw ${c === v ? 'on' : ''}" style="background:${c}" data-c="${c}" aria-label="Cor"></button>`).join('')}</div><input type="hidden" id="${id}" value="${esc(v || '#3b5bfd')}"></div>`;
  return `<label class="field"><span>${f.label}</span><input class="in" id="${id}" type="${f.type === 'int' ? 'number' : f.type || 'text'}" ${f.type === 'int' ? `inputmode="numeric" min="${f.min ?? 0}" max="${f.max ?? 999}"` : ''} placeholder="${esc(f.ph || '')}" value="${esc(v ?? '')}" ${f.auto ? 'autofocus' : ''}></label>`;
}
function readFields(fields, root) {
  const o = {};
  fields.forEach((f) => {
    const el = root.querySelector('#f_' + f.k); if (!el) return;
    if (f.type === 'money') o[f.k] = parseMoney(el.value) || 0;
    else if (f.type === 'int') o[f.k] = el.value === '' ? null : Number(el.value);
    else if (f.type === 'check') o[f.k] = el.checked;
    else o[f.k] = el.value.trim();
  });
  return o;
}
function formSheet({ title, fields, obj, onSave, onDelete, rows }) {
  const body = (rows || fields.map((f) => [f])).map((r) => r.length > 1 ? `<div class="two">${r.map((f) => fieldHtml(f, obj[f.k])).join('')}</div>` : fieldHtml(r[0], obj[r[0].k])).join('');
  openSheet(`<h3>${title}</h3><form id="genForm">${body}<div class="sheet-actions">${onDelete ? '<button type="button" class="btn ghost left" data-del style="color:#e5484d">Excluir</button>' : ''}<button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary">Salvar</button></div></form>`, (s) => {
    s.querySelectorAll('.swatches').forEach((sw) => sw.addEventListener('click', (e) => { const b = e.target.closest('.sw'); if (!b) return; sw.querySelectorAll('.sw').forEach((x) => x.classList.toggle('on', x === b)); s.querySelector('#' + sw.dataset.color).value = b.dataset.c; }));
    s.querySelector('#genForm').addEventListener('submit', (e) => { e.preventDefault(); const v = readFields(fields, s); if (onSave(v) !== false) { closeSheet(); checkQuests(); save(); render(); } });
    const del = s.querySelector('[data-del]');
    if (del) del.addEventListener('click', () => { if (del.dataset.sure) { onDelete(); closeSheet(); save(); render(); } else { del.dataset.sure = 1; del.textContent = 'Toque de novo pra excluir'; } });
  });
}
const catOptions = () => data.categories.filter((c) => !c.deleted).sort((a, b) => (a.ordem ?? 50) - (b.ordem ?? 50)).map((c) => [c.id, c.nome]);

function billForm(b) {
  const isNew = !b; b = b || { id: uid(), createdAt: now(), nome: '', valor: 0, dia: 10, cat: 'casa', freq: 'mensal', dow: 5 };
  const F = { nome: { k: 'nome', label: 'Nome', ph: 'Aluguel, luz, internet…', auto: true }, valor: { k: 'valor', label: 'Valor', type: 'money' }, freq: { k: 'freq', label: 'Repete', type: 'select', options: [['mensal', 'Todo mês'], ['semanal', 'Toda semana']] }, dia: { k: 'dia', label: 'Dia do mês', type: 'int', min: 1, max: 31 }, dow: { k: 'dow', label: 'Dia da semana (se semanal)', type: 'select', options: DOWL.map((d, i) => [i, d]) }, cat: { k: 'cat', label: 'Categoria', type: 'select', options: catOptions() }, variavel: { k: 'variavel', label: 'O valor muda todo mês (ex.: luz)', type: 'check' } };
  formSheet({ title: isNew ? 'Nova conta fixa' : 'Editar conta', obj: b, fields: Object.values(F), rows: [[F.nome], [F.valor, F.cat], [F.freq, F.dia], [F.dow], [F.variavel]],
    onSave: (v) => { if (!v.nome) { toast('Dá um nome pra conta'); return false; } upsert('bills', { ...b, ...v, dow: Number(v.dow), dia: v.dia || 1 }); toast('Conta salva'); },
    onDelete: isNew ? null : () => remove('bills', b.id) });
}
function cardForm(c) {
  const isNew = !c; c = c || { id: uid(), createdAt: now(), nome: '', tipo: 'cartao', venc: 10, fecha: null, limite: 0, cor: '#3b5bfd', onde: '' };
  const ym = ymOf(today());
  const F = { nome: { k: 'nome', label: 'Nome', ph: 'Itaú, Nubank, crédito da empresa…', auto: true }, tipo: { k: 'tipo', label: 'Tipo', type: 'select', options: [['cartao', 'Cartão de crédito'], ['credito', 'Crédito/benefício (funciona como cartão)']] }, venc: { k: 'venc', label: 'Vence dia', type: 'int', min: 1, max: 31 }, fecha: { k: 'fecha', label: 'Fecha dia (opcional)', type: 'int', min: 1, max: 31 }, limite: { k: 'limite', label: 'Limite total', type: 'money' }, bandeira: { k: 'bandeira', label: 'Bandeira', type: 'select', options: BANDEIRAS }, final: { k: 'final', label: 'Últimos 4 números (opcional)', ph: '1234' }, manual: { k: 'manual', label: `Fatura de ${MES[new Date().getMonth()]} que já existe`, type: 'money' }, manual2: { k: 'manual2', label: `Fatura de ${MES[parseD(ymAdd(ym, 1) + '-01').getMonth()]} que já existe`, type: 'money' }, onde: { k: 'onde', label: 'Onde dá pra usar (separe por vírgula)', ph: 'iFood, C&A, Airbnb…' }, cor: { k: 'cor', label: 'Cor', type: 'color' } };
  formSheet({ title: isNew ? 'Novo cartão ou crédito' : 'Editar cartão', obj: { ...c, manual: c.manual?.[ym] || 0, manual2: c.manual?.[ymAdd(ym, 1)] || 0 }, fields: Object.values(F), rows: [[F.nome], [F.tipo], [F.bandeira, F.final], [F.venc, F.fecha], [F.limite], [F.manual, F.manual2], [F.onde], [F.cor]],
    onSave: (v) => {
      if (!v.nome) { toast('Dá um nome pro cartão'); return false; }
      const manual = { ...(c.manual || {}) };
      [[ym, v.manual], [ymAdd(ym, 1), v.manual2]].forEach(([k, val]) => { if (val) manual[k] = val; else delete manual[k]; });
      const { manual2, ...rest } = v;
      rest.final = String(v.final || '').replace(/\D/g, '').slice(-4);
      upsert('cards', { ...c, ...rest, manual, venc: v.venc || 10 }); toast('Cartão salvo');
    },
    onDelete: isNew ? null : () => remove('cards', c.id) });
}
function debtForm(d) {
  const isNew = !d; d = d || { id: uid(), createdAt: now(), nome: '', tipo: 'loja', total: 0, parcela: 0, dia: null, serasa: false, urgente: false, nota: '' };
  const F = { nome: { k: 'nome', label: 'Quem / o quê', ph: 'Nome da loja, banco ou pessoa', auto: true }, tipo: { k: 'tipo', label: 'Tipo', type: 'select', options: [['pessoa', 'Pessoa'], ['loja', 'Loja / cartão de loja'], ['banco', 'Banco'], ['juros', 'Juros todo dia (cheque especial, limite)'], ['emprestimo', 'Empréstimo'], ['outro', 'Outro']] }, total: { k: 'total', label: 'Valor total da dívida', type: 'money' }, parcela: { k: 'parcela', label: 'Parcela mensal (opcional)', type: 'money' }, dia: { k: 'dia', label: 'Dia da parcela', type: 'int', min: 1, max: 31 }, serasa: { k: 'serasa', label: 'Está no Serasa', type: 'check' }, urgente: { k: 'urgente', label: 'Urgente', type: 'check' }, nota: { k: 'nota', label: 'Anotação', ph: 'ex.: 3 parcelas atrasadas, pedir acordo' } };
  formSheet({ title: isNew ? 'Novo chefão' : 'Editar chefão', obj: d, fields: Object.values(F), rows: [[F.nome], [F.tipo], [F.total], [F.parcela, F.dia], [F.serasa], [F.urgente], [F.nota]],
    onSave: (v) => { if (!v.nome || !(v.total > 0)) { toast('Preencha nome e valor'); return false; } upsert('debts', { ...d, ...v }); toast(isNew ? 'Chefão apareceu! Bora derrotar.' : 'Chefão atualizado'); },
    onDelete: isNew ? null : () => remove('debts', d.id) });
}
function dreamForm(d) {
  const isNew = !d; d = d || { id: uid(), nome: '', meta: 0, prazo: '' };
  const F = { nome: { k: 'nome', label: 'Qual é o sonho', ph: 'Viagem, lugar, compra, reserva…', auto: true }, meta: { k: 'meta', label: 'Quanto precisa', type: 'money' }, prazo: { k: 'prazo', label: 'Até quando (opcional)', type: 'month' } };
  formSheet({ title: isNew ? 'Novo sonho' : 'Editar sonho', obj: d, fields: Object.values(F), rows: [[F.nome], [F.meta, F.prazo]],
    onSave: (v) => { if (!v.nome || !(v.meta > 0)) { toast('Preencha nome e valor'); return false; } upsert('dreams', { ...d, ...v }); toast(isNew ? 'Sonho criado. Agora coloca uma foto!' : 'Sonho salvo'); },
    onDelete: isNew ? null : () => remove('dreams', d.id) });
}
function incomeForm(i) {
  const isNew = !i; i = i || { id: uid(), createdAt: now(), nome: '', tipo: 'fixo', valor: 0, dia: 5, data: today(), status: 'proposta' };
  const F = { nome: { k: 'nome', label: 'Nome', ph: 'Salário PJ, site do cliente X…', auto: true }, tipo: { k: 'tipo', label: 'Tipo', type: 'select', options: [['fixo', 'Fixa, todo mês'], ['extra', 'Extra (uma vez)']] }, valor: { k: 'valor', label: 'Valor', type: 'money' }, dia: { k: 'dia', label: 'Dia que cai (se fixa)', type: 'int', min: 1, max: 31 }, data: { k: 'data', label: 'Data prevista (se extra)', type: 'date' }, status: { k: 'status', label: 'Etapa (se extra)', type: 'select', options: [['proposta', 'Proposta enviada'], ['fechado', 'Fechado, falta receber'], ['recebido', 'Recebido']] } };
  formSheet({ title: isNew ? 'Nova entrada' : 'Editar entrada', obj: i, fields: Object.values(F), rows: [[F.nome], [F.tipo, F.valor], [F.dia, F.data], [F.status]],
    onSave: (v) => { if (!v.nome || !(v.valor > 0)) { toast('Preencha nome e valor'); return false; } const was = i.status; upsert('incomes', { ...i, ...v }); if (v.tipo === 'extra' && v.status === 'recebido' && was !== 'recebido') { addEvent('extra', 40, { id: 'xp:extra:' + i.id }); confetti(100, ['#12a571', '#f5b82e']); } toast('Entrada salva'); },
    onDelete: isNew ? null : () => remove('incomes', i.id) });
}
function expenseSheet(exp, presetCard) {
  const isNew = !exp;
  exp = exp || { id: uid(), valor: 0, desc: '', cat: 'alimentacao', data: today(), pag: presetCard || localStorage.getItem('grana.lastPag') || 'pix', parcelas: 1, reemb: false };
  if (!['pix', 'debito', 'dinheiro'].includes(exp.pag) && !isCard(exp.pag)) exp.pag = 'pix';
  let sel = exp.cat;
  const pays = [['pix', 'Pix'], ['debito', 'Débito'], ['dinheiro', 'Dinheiro'], ...cards().map((c) => [c.id, c.nome])];
  const presets = [['iFood', 'delivery'], ['Mercado', 'mercado'], ['Almoço', 'alimentacao'], ['Uber', 'transporte'], ['Remédio', 'remedios']];
  openSheet(`<h3 style="display:flex;justify-content:space-between;align-items:center;gap:8px">${isNew ? 'Lançar gasto' : 'Editar gasto'}${isNew ? '<button type="button" class="btn sm ghost" data-act="nota">📝 Vários de uma vez</button>' : ''}</h3>
    <form id="expForm"><label class="money-in"><span>R$</span><input id="eValor" inputmode="decimal" placeholder="0,00" value="${esc(toInput(exp.valor))}" autofocus></label>
    ${isNew ? `<div class="chips" style="margin-bottom:12px">${presets.map(([n, c]) => `<button type="button" class="chip" data-preset="${c}" data-n="${n}">${n}</button>`).join('')}</div>` : ''}
    <label class="field"><span>O que foi</span><input class="in" id="eDesc" maxlength="80" value="${esc(exp.desc)}" placeholder="ex.: mercado da semana"></label>
    <div class="field"><span>Categoria</span><div class="chips" id="eCats">${catOptions().map(([id, n]) => `<button type="button" class="chip ${id === sel ? 'on' : ''}" data-cat="${esc(id)}">${esc(n)}</button>`).join('')}</div></div>
    <div class="field"><span>Como pagou</span><div class="seg" id="eForma">${[['credito', '💳 Crédito'], ['debito', 'Débito'], ['pix', 'Pix'], ['dinheiro', 'Dinheiro']].map(([k, l]) => `<button type="button" data-f="${k}" class="${(isCard(exp.pag) ? 'credito' : exp.pag) === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>
    <div id="eCredito">
      <div class="field"><span>Qual cartão</span>${cards().length ? `<div class="cc-pick" id="eCards">${cards().map((c, i) => `<button type="button" class="cc-opt ${c.id === exp.pag ? 'on' : ''}" data-card="${esc(c.id)}">${cardFace(c, i, { mini: true })}</button>`).join('')}</div>` : `<div class="empty" style="padding:14px"><b>Nenhum cartão cadastrado</b><button type="button" class="btn sm primary" data-act="new-card" style="margin-top:8px">Cadastrar cartão</button></div>`}</div>
      <div class="field"><span>Parcelas</span><div class="chips" id="eParcs">${[1, 2, 3, 4, 5, 6, 8, 10, 12].map((n) => `<button type="button" class="chip ${n === (exp.parcelas || 1) ? 'on' : ''}" data-n="${n}">${n === 1 ? 'À vista' : n + 'x'}</button>`).join('')}<select class="in mini-sel" id="eParcMais" aria-label="Outro número de parcelas"><option value="">mais…</option>${Array.from({ length: 24 }, (_, i) => i + 1).filter((n) => n > 12 || [7, 9, 11].includes(n)).map((n) => `<option value="${n}" ${n === exp.parcelas && ![1, 2, 3, 4, 5, 6, 8, 10, 12].includes(n) ? 'selected' : ''}>${n}x</option>`).join('')}</select></div></div>
      <div class="parc-prev" id="eParcPrev"></div>
    </div>
    <label class="field"><span>Data da compra</span><input class="in" id="eData" type="date" value="${esc(exp.data)}"></label>
    <label class="toggle"><input type="checkbox" id="eReemb" ${exp.reemb ? 'checked' : ''}> Reembolsável pela empresa (ex.: transporte em SP)</label>
    <div class="sheet-actions">${isNew ? '' : '<button type="button" class="btn ghost left" data-del style="color:#e5484d">Excluir</button>'}<button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary">${isNew ? 'Lançar +5 XP' : 'Salvar'}</button></div></form>`, (s) => {
    let forma = isCard(exp.pag) ? 'credito' : exp.pag, cardSel = isCard(exp.pag) ? exp.pag : (cards()[0]?.id || null), nParc = exp.parcelas || 1;
    const upd = () => {
      s.querySelector('#eCredito').style.display = forma === 'credito' ? '' : 'none';
      s.querySelectorAll('#eForma button').forEach((b) => b.classList.toggle('on', b.dataset.f === forma));
      s.querySelectorAll('#eCards .cc-opt').forEach((b) => b.classList.toggle('on', b.dataset.card === cardSel));
      s.querySelectorAll('#eParcs .chip').forEach((b) => b.classList.toggle('on', Number(b.dataset.n) === nParc));
      const pv = s.querySelector('#eParcPrev'), c = byId('cards', cardSel), v = parseMoney(s.querySelector('#eValor').value);
      if (!pv) return;
      if (forma !== 'credito' || !c) { pv.innerHTML = ''; return; }
      const first = invoiceYm(c, s.querySelector('#eData').value || today()), last = ymAdd(first, nParc - 1), mes = (m) => MES[parseD(m + '-01').getMonth()];
      const disp = c.limite ? c.limite - (cardInstallments(c.id).filter((p) => p.ym >= ymOf(today())).reduce((a, p) => a + p.valor, 0) + (c.manual?.[ymOf(today())] || 0)) : null;
      pv.innerHTML = `${v > 0 ? `<b>${nParc > 1 ? `${nParc}x de ${money(Math.round(v / nParc))}` : money(v) + ' à vista'}</b> · ` : ''}${nParc > 1 ? `da fatura de ${mes(first)} até ${mes(last)}` : `cai na fatura de ${mes(first)}`} (vence dia ${c.venc || 10})${disp !== null ? `<br><span class="${v > disp ? 'red-t' : 'muted'}">Limite livre: ${money(Math.max(0, disp))}${v > disp ? ' · passa do limite!' : ''}</span>` : ''}`;
    };
    upd();
    s.querySelector('#eForma').addEventListener('click', (e) => { const b = e.target.closest('[data-f]'); if (!b) return; forma = b.dataset.f; sfx('tap'); upd(); });
    s.querySelector('#eCards')?.addEventListener('click', (e) => { const b = e.target.closest('[data-card]'); if (!b) return; cardSel = b.dataset.card; sfx('tap'); upd(); });
    s.querySelector('#eParcs').addEventListener('click', (e) => { const b = e.target.closest('[data-n]'); if (!b) return; nParc = Number(b.dataset.n); s.querySelector('#eParcMais').value = ''; upd(); });
    s.querySelector('#eParcMais').addEventListener('change', (e) => { if (e.target.value) { nParc = Number(e.target.value); upd(); } });
    s.querySelector('#eValor').addEventListener('input', upd); s.querySelector('#eData').addEventListener('change', upd);
    s.querySelector('#eCats').addEventListener('click', (e) => { const b = e.target.closest('[data-cat]'); if (!b) return; sel = b.dataset.cat; s.querySelectorAll('#eCats .chip').forEach((x) => x.classList.toggle('on', x === b)); });
    s.querySelectorAll('[data-preset]').forEach((b) => b.addEventListener('click', () => {
      sel = b.dataset.preset; s.querySelectorAll('#eCats .chip').forEach((x) => x.classList.toggle('on', x.dataset.cat === sel));
      if (!s.querySelector('#eDesc').value) s.querySelector('#eDesc').value = b.dataset.n;
      if (sel === 'delivery') { const cr = cards().find((c) => /ifood/i.test(c.onde || '')); if (cr) { forma = 'credito'; cardSel = cr.id; upd(); } }
      s.querySelector('#eValor').focus();
    }));
    s.querySelector('#expForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const valor = parseMoney(s.querySelector('#eValor').value);
      if (!(valor > 0)) { toast('Digite o valor'); s.querySelector('#eValor').focus(); return; }
      if (forma === 'credito' && !byId('cards', cardSel)) { toast('Escolha o cartão (ou cadastre um)'); return; }
      const pag = forma === 'credito' ? cardSel : forma; localStorage.setItem('grana.lastPag', pag);
      const o = { ...exp, valor, desc: s.querySelector('#eDesc').value.trim(), cat: sel, pag, data: s.querySelector('#eData').value || today(), parcelas: forma === 'credito' ? nParc : 1, reemb: s.querySelector('#eReemb').checked, createdAt: exp.createdAt || now() };
      upsert('expenses', o);
      if (isNew) {
        const todays = live('events').filter((ev) => ev.tipo === 'gasto' && dstr(new Date(ev.t)) === today()).length;
        addEvent('gasto', todays < 10 ? 5 : 0, { id: 'xp:exp:' + o.id });
        toast(`${money(valor)} lançado`);
      } else toast('Gasto atualizado');
      closeSheet(); save(); render();
    });
    const del = s.querySelector('[data-del]');
    if (del) del.addEventListener('click', () => { if (del.dataset.sure) { remove('expenses', exp.id); dropEvent('xp:exp:' + exp.id); closeSheet(); save(); render(); } else { del.dataset.sure = 1; del.textContent = 'Toque de novo pra excluir'; } });
  });
}
function amountSheet({ title, sub, btn, cls, preset, onOk }) {
  openSheet(`<h3>${title}</h3>${sub ? `<p class="muted" style="margin:-6px 0 14px">${sub}</p>` : ''}<form id="amtForm"><label class="money-in"><span>R$</span><input id="aV" inputmode="decimal" placeholder="0,00" value="${esc(toInput(preset))}" autofocus></label><div class="sheet-actions"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn ${cls || 'primary'}">${btn}</button></div></form>`, (s) => {
    s.querySelector('#amtForm').addEventListener('submit', (e) => { e.preventDefault(); const v = parseMoney(s.querySelector('#aV').value); if (!(v > 0)) { toast('Digite o valor'); return; } closeSheet(); onOk(v); });
  });
}

// ---------------- ações ----------------
function togglePay(pid) {
  const parts = pid.split(':'); const kind = parts[0], id = parts[1], date = parts[2];
  const ex = byId('pays', pid);
  if (ex && !ex.deleted) { ex.deleted = true; ex.updatedAt = now(); dropEvent('xp:' + pid); save(); render(); return; }
  const it = agenda(ymOf(date)).find((x) => x.pid === pid);
  const valor = it ? it.valor : 0;
  const onTime = today() <= date;
  const dBefore = kind === 'debt' && byId('debts', id) ? byId('debts', id).total - debtPaid(id) : 0;
  upsert('pays', { id: pid, kind, ref: id, date: today(), due: date, valor, onTime });
  if (kind === 'inc') { addEvent('recebi', 10, { id: 'xp:' + pid }); confetti(60, ['#12a571', '#f5b82e']); toast('Dinheiro na conta!'); }
  else {
    addEvent('pagar', onTime ? (kind === 'card' ? 40 : 30) : 10, { id: 'xp:' + pid });
    if (kind === 'debt') {
      const d = byId('debts', id);
      save(); render();
      if (d) battle({ nome: d.nome, cor: BOSS_COLORS[d.tipo] || '#7c5cff', before: dBefore, after: d.total - debtPaid(id), total: d.total, dmg: valor }).then(() => afterDebtHit(id));
      return;
    }
    confetti(onTime ? 90 : 40); world?.cheer();
    toast(onTime ? 'Paga em dia!' : 'Paga. Antes tarde do que nunca.');
  }
  save(); render();
}
function afterDebtHit(id) {
  const d = byId('debts', id); if (!d) return;
  if (debtPaid(id) >= d.total) {
    if (addEvent('derrotou', 200, { id: 'xp:defeat:' + id, coins: 50 })) { toast(`Chefão ${d.nome} derrotado! +50 moedas`); save(); render(); }
  }
  setTimeout(() => { const el = document.getElementById('boss-' + id); if (el) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); } }, 30);
}
function attack(id) {
  const d = byId('debts', id); if (!d) return;
  const left = d.total - debtPaid(id);
  amountSheet({ title: `Atacar ${esc(d.nome)}`, sub: `Vida restante: ${money(left)}. Quanto você pagou?`, btn: 'Atacar!', cls: 'red', preset: d.parcela ? Math.min(d.parcela, left) : left, onOk: (v) => {
    const pid = 'hit:' + uid(), dmg = Math.min(v, left);
    upsert('pays', { id: pid, kind: 'debt', ref: id, date: today(), valor: dmg, onTime: true });
    addEvent('golpe', Math.min(100, 20 + Math.floor(v / 5000) * 5), { id: 'xp:' + pid, silent: true });
    save(); render();
    battle({ nome: d.nome, cor: BOSS_COLORS[d.tipo] || '#7c5cff', before: left, after: left - dmg, total: d.total, dmg }).then(() => { floatXP(`+${Math.min(100, 20 + Math.floor(v / 5000) * 5)} XP`, innerWidth / 2, innerHeight / 2); sfx('coin'); afterDebtHit(id); });
  } });
}
function deposit(id, preset) {
  const d = byId('dreams', id); if (!d) return;
  const go = (v) => { const pid = 'dep:' + uid(); upsert('pays', { id: pid, kind: 'dream', ref: id, date: today(), valor: v }); addEvent('guardou', 15, { id: 'xp:' + pid }); confetti(80, ['#f5b82e', '#ffe38f', '#12a571']); save(); render(); toast(`${money(v)} guardado pro sonho ${d.nome}`); };
  if (preset) go(preset); else amountSheet({ title: `Guardar pro sonho ${esc(d.nome)}`, btn: 'Guardar +15 XP', cls: 'gold', onOk: go });
}
async function dreamPhoto(id, file) {
  const d = byId('dreams', id); if (!d || !file) return;
  try {
    const url = URL.createObjectURL(file);
    const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
    const s = Math.min(1, 640 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
    d.foto = c.toDataURL('image/jpeg', 0.62); d.updatedAt = now();
    save(); render(); toast('Foto salva');
  } catch { toast('Não consegui abrir essa imagem'); }
}

document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-act]'); if (!t || t.tagName === 'INPUT') return; if (t.tagName === 'A' && t.getAttribute('href')?.startsWith('#notas')) e.preventDefault();
  const a = t.dataset.act, id = t.dataset.id;
  if (a === 'pay') togglePay(t.dataset.pid);
  else if (a === 'add') expenseSheet(null, t.dataset.card);
  else if (a === 'nota') { sfx('tap'); notaSheet(); }
  else if (a === 'game') { if (id) openGame(id); else location.hash = '#jogos'; }
  else if (a === 'graficos') { location.hash = '#graficos'; }
  else if (a === 'edit-exp') expenseSheet(byId('expenses', id));
  else if (a === 'attack') attack(id);
  else if (a === 'deposit') deposit(id, t.dataset.v ? Number(t.dataset.v) : 0);
  else if (a === 'claim') { addEvent('desafio', Number(t.dataset.xp), { id }); confetti(120, ['#f5b82e', '#3b5bfd', '#12a571']); save(); render(); }
  else if (a === 'reemb') { const x = byId('expenses', id); x.reembOk = !x.reembOk; x.updatedAt = now(); if (x.reembOk) { addEvent('reembolso', 10, { id: 'xp:reemb:' + id }); confetti(60, ['#12a571']); } else dropEvent('xp:reemb:' + id); save(); render(); }
  else if (a === 'new-bill') billForm(); else if (a === 'edit-bill') billForm(byId('bills', id));
  else if (a === 'new-card') cardForm(); else if (a === 'edit-card') cardForm(byId('cards', id));
  else if (a === 'new-debt') debtForm(); else if (a === 'edit-debt') debtForm(byId('debts', id));
  else if (a === 'new-dream') dreamForm(); else if (a === 'edit-dream') dreamForm(byId('dreams', id));
  else if (a === 'new-income') incomeForm(); else if (a === 'edit-income') incomeForm(byId('incomes', id));
  else if (a === 'cal-prev') { calYm = ymAdd(calYm, -1); calSel = null; render(); }
  else if (a === 'cal-next') { calYm = ymAdd(calYm, 1); calSel = null; render(); }
  else if (a === 'cal-day') { calSel = calSel === t.dataset.d ? null : t.dataset.d; render(); }
  else if (a === 'cal-all') { calSel = null; render(); }
  else if (a === 'shop') shopSheet(id);
  else if (a === 'shop-tab') { sfx('tap'); shopSheet(id); }
  else if (a === 'buy') buyItem(t.dataset.kind, id);
  else if (a === 'use') { sfx('tap'); useItem(t.dataset.kind, id); }
  else if (a === 'daily-claim') { if (addEvent('diaria', 15, { id, coins: 5 })) { confetti(60, ['#f5b82e', '#4da8c3']); save(); render(); } }
  else if (a === 'daily-all') { if (dailyList().every((x) => x.claimed) && addEvent('diarias', 20, { id: dailyAllId(), coins: 10 })) { confetti(140, ['#f5b82e', '#ffe38f', '#12a571']); toast('Dia completo! Mais perto do baú.'); save(); render(); } }
  else if (a === 'chest-open') openChest();
  else if (a === 'chest' || a === 'daily' || a === 'goto' || a === 'journey') goTo(a === 'goto' ? t.dataset.to : a);
  else if (a === 'j-prev' || a === 'j-next') { jYm = ymAdd(jYm, a === 'j-prev' ? -1 : 1); markVisit('jornada'); sfx('tap'); render(); }
  else if (a === 'world-claim') { if (addEvent('mundo', 100, { id: `world:${t.dataset.ym}`, coins: 50 })) { lastPt = { x: innerWidth / 2, y: innerHeight / 2 }; confetti(200, ['#f5b82e', '#ffe38f', '#12a571', '#4da8c3']); sfx('win'); world?.cheer(); toast('Mundo conquistado!'); save(); render(); } }
  else if (a === 'login') { closeSheet(); if (fbReady) doLogin(); else showLogin(); }
  else if (a === 'pele') { sfx('tap'); data.settings.pele = id; data.settings.updatedAt = now(); save(); render(); world?.cheer(); shopSheet(); }
  else if (a === 'wx-geo') { closeSheet(); localStorage.removeItem(LS_GEO); ensureClima(true); toast('Vendo o tempo aí…'); }
  else if (a === 'wx-auto') { data.settings.theme = 'auto'; data.settings.updatedAt = now(); save(); render(); wxSheet(); }
  else if (a === 'logout') { if (FB) { localStorage.removeItem(LS_SKIP); localStorage.removeItem(LS_WAS); closeSheet(); FB.logout().then(() => { fbUser = null; showLogin('Você saiu da conta. Entre de novo quando quiser.'); }).catch(() => toast('Não deu pra sair agora. Tente de novo.')); } }
  else if (a === 'tutorial') startTour();
  else if (a === 'tut-prev') tutorialSheet(tutI - 1);
  else if (a === 'tut-next') { sfx('tap'); tutorialSheet(tutI + 1); }
  else if (a === 'tut-done') { localStorage.setItem(LS_TUT, '1'); closeSheet(); sfx('level'); world?.cheer(); }
  else if (a === 'new-inv') investForm(); else if (a === 'edit-inv') investForm(byId('investments', id));
  else if (a === 'aporte') aporte(id); else if (a === 'inv-saldo') atualizarSaldo(id);
  else if (a === 'enter-demo') setMode('demo');
  else if (a === 'exit-demo') setMode('real');
});
document.addEventListener('change', (e) => { const t = e.target; if (t.dataset?.act === 'dream-photo') dreamPhoto(t.dataset.id, t.files[0]); else if (t.dataset?.act === 'sound-toggle') setSound(t.checked); });
function markVisit(k) { if (addEvent('visita', 0, { id: `visit:${k}:${today()}`, silent: true })) { save(); return true; } return false; }
function goTo(where) {
  if (where === 'dreams-go') { location.hash = '#sonhos'; return; }
  const id = { journey: 'journey', daily: 'daily', chest: 'chest' }[where] || where;
  const go = () => { const el = document.getElementById(id); if (!el) return; el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); };
  if (id === 'journey' && markVisit('jornada')) render();
  if (tab !== 'qg') { location.hash = '#qg'; setTimeout(go, 350); } else go();
}
$('#coinBtn').addEventListener('click', () => shopSheet());
$('#soundBtn').addEventListener('click', () => setSound(!soundOn));
paintSoundBtn();
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches?.('[role="button"][data-act]')) e.target.click(); });
$('#fab').addEventListener('click', () => expenseSheet());

function setMode(m) {
  mode = m; localStorage.setItem(LS_MODE, m); data = loadData();
  if (m === 'demo') save({ silent: true });
  if (location.hash !== '#qg') location.hash = '#qg'; else route();
  toast(m === 'demo' ? 'Modo exemplo ligado' : 'Seus dados de volta');
}

// ---------------- ajustes ----------------
$('#meBtn').addEventListener('click', settingsSheet);
function settingsSheet() {
  const s = data.settings, st = streakInfo(), xp = totalXP();
  openSheet(`<h3>Perfil e ajustes</h3>
    <div id="acctBox">${acctHtml()}</div>
    <button class="btn sm ghost" data-act="tutorial" style="margin:0 0 14px">Como funciona o jogo?</button>
    <div class="stat-grid" style="margin:0 0 14px"><div class="stat"><span>XP total</span><b>${xp}</b></div><div class="stat"><span>Maior sequência</span><b>${st.best} dias</b></div></div>
    <div class="two"><label class="field"><span>Seu nome</span><input class="in" id="sApelido" value="${esc(s.apelido)}" maxlength="24"></label><label class="field"><span>Nome do app</span><input class="in" id="sNome" value="${esc(s.nome)}" maxlength="24"></label></div>
    <div class="field"><span>Cor do seu jogo</span><div class="swatches" id="sAcc">${ACCENTS.map((c) => `<button type="button" class="sw ${c === s.accent ? 'on' : ''}" style="background:${c}" data-c="${c}" aria-label="Cor"></button>`).join('')}</div></div>
    <label class="toggle"><input type="checkbox" data-act="sound-toggle" ${soundOn ? 'checked' : ''}> Sons do jogo (moeda, golpe, level up)</label>
    <p class="small muted" style="margin:-4px 0 0">Temas, roupas do herói e decorações ficam na <button class="link-btn" data-act="shop">Loja</button>.</p>
    <h3 style="font-size:17px;margin-top:20px">Segurança</h3>
    <p class="small muted" style="margin:-6px 0 10px">Um PIN pra abrir o app neste aparelho. Funciona sem internet.</p>
    <div class="two"><label class="field"><span>${localStorage.getItem(LS_PIN) ? 'Trocar PIN' : 'Criar PIN'} (4 a 8 números)</span><input class="in" id="sPin" inputmode="numeric" maxlength="8" type="password" autocomplete="new-password"></label><div class="field"><span>&nbsp;</span><div style="display:flex;gap:8px"><button class="btn sm primary" id="sPinSave">Salvar PIN</button>${localStorage.getItem(LS_PIN) ? '<button class="btn sm ghost" id="sPinDel">Remover</button>' : ''}</div></div></div>
    <h3 style="font-size:17px;margin-top:20px">Onde ficam seus dados</h3>
    <p class="small muted" style="margin:-6px 0 10px">${fbUser ? `Tudo fica salvo na sua conta Google (Firebase) e aparece igual no celular e no computador. Só você acessa.` : 'Entre com o Google pra salvar seus dados na sua conta.'} Nada fica no GitHub nem no código do site.</p>
    <h3 style="font-size:17px;margin-top:20px">Backup</h3>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn sm ghost" id="bJson">Baixar backup</button><button class="btn sm ghost" id="bCsv">Planilha de gastos</button><label class="btn sm ghost">Importar<input type="file" id="bImp" accept=".json,application/json" hidden></label><button class="btn sm ghost" id="bDemo">${mode === 'demo' ? 'Sair do modo exemplo' : 'Ver modo exemplo'}</button></div>
    <p class="small muted" style="margin-top:14px">${matchMedia('(display-mode: standalone)').matches ? '' : 'No celular: Compartilhar → "Adicionar à Tela de Início" (iPhone) ou menu ⋮ → "Instalar app" (Android). Aí ele abre como app e funciona offline.'}</p>
    <div class="sheet-actions"><button class="btn primary" data-close>Fechar</button></div>`, (r) => {
    const set = (k, v) => { data.settings[k] = v; data.settings.updatedAt = now(); save(); render(); };
    r.querySelector('#sApelido').addEventListener('change', (e) => set('apelido', e.target.value.trim()));
    r.querySelector('#sNome').addEventListener('change', (e) => set('nome', e.target.value.trim() || 'Minha Grana'));
    r.querySelector('#sAcc').addEventListener('click', (e) => { const b = e.target.closest('.sw'); if (!b) return; r.querySelectorAll('#sAcc .sw').forEach((x) => x.classList.toggle('on', x === b)); set('accent', b.dataset.c); });
    r.querySelector('#sPinSave').addEventListener('click', async () => { const p = r.querySelector('#sPin').value; if (!/^\d{4,8}$/.test(p)) { toast('Use de 4 a 8 números'); return; } localStorage.setItem(LS_PIN, await hashPin(p)); toast('PIN salvo'); closeSheet(); });
    r.querySelector('#sPinDel')?.addEventListener('click', () => { localStorage.removeItem(LS_PIN); toast('PIN removido'); closeSheet(); });
    r.querySelector('#bJson').addEventListener('click', () => download(`grana-backup-${today()}.json`, JSON.stringify(data), 'application/json'));
    r.querySelector('#bCsv').addEventListener('click', () => {
      const rows = [['Data', 'Descrição', 'Categoria', 'Pagamento', 'Parcelas', 'Reembolsável', 'Valor']].concat(live('expenses').sort((a, b) => a.data.localeCompare(b.data)).map((e) => [e.data, e.desc, cat(e.cat).nome, isCard(e.pag) ? cardName(e.pag) : e.pag, e.parcelas || 1, e.reemb ? 'sim' : '', (e.valor / 100).toFixed(2).replace('.', ',')]));
      download(`gastos-${today()}.csv`, '﻿' + rows.map((x) => x.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(';')).join('\r\n'), 'text/csv;charset=utf-8');
    });
    r.querySelector('#bImp').addEventListener('change', async (e) => { try { const inc = JSON.parse(await e.target.files[0].text()); if (mode === 'demo') { mode = 'real'; localStorage.setItem(LS_MODE, 'real'); data = loadData(); } data = merge(data, normalize(inc)); checkQuests(); save(); closeSheet(); render(); toast('Importado!'); } catch { toast('Arquivo inválido'); } });
    r.querySelector('#bDemo').addEventListener('click', () => { closeSheet(); setMode(mode === 'demo' ? 'real' : 'demo'); });
  });
}
function download(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); }

// ---------------- PIN ----------------
async function hashPin(p) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('grana:' + p)); return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join(''); }
function lockIfNeeded() {
  const h = localStorage.getItem(LS_PIN); if (!h) return;
  $('#lock').hidden = false; setTimeout(() => $('#pinIn').focus(), 100);
  let tries = 0;
  const go = async () => { if (await hashPin($('#pinIn').value) === h) { $('#lock').hidden = true; $('#pinIn').value = ''; $('#pinMsg').textContent = ''; } else { tries++; $('#pinIn').value = ''; $('#pinMsg').textContent = tries > 4 ? 'Muitas tentativas. Espere 30 segundos.' : 'PIN errado'; if (tries > 4) { $('#pinGo').disabled = true; setTimeout(() => { $('#pinGo').disabled = false; tries = 0; $('#pinMsg').textContent = ''; }, 30000); } } };
  $('#pinGo').onclick = go; $('#pinIn').onkeydown = (e) => { if (e.key === 'Enter') go(); };
}

// ---------------- dados: só Firebase ----------------
function mergeList(a = [], b = []) { const m = new Map(); [...a, ...b].forEach((it) => { const c = m.get(it.id); if (!c || (it.updatedAt || 0) > (c.updatedAt || 0)) m.set(it.id, it); }); return [...m.values()]; }
function merge(l, r) { const o = { ...l, v: 2 }; LISTS.forEach((k) => (o[k] = mergeList(l[k], r[k]))); o.settings = (r.settings?.updatedAt || 0) > (l.settings?.updatedAt || 0) ? { ...l.settings, ...r.settings } : l.settings; return o; }
const canon = (d) => JSON.stringify(LISTS.map((k) => [...(d[k] || [])].sort((a, b) => String(a.id).localeCompare(String(b.id))))) + JSON.stringify(d.settings);
const b64d = (b) => new TextDecoder().decode(Uint8Array.from(atob(b.replace(/\s/g, '')), (c) => c.charCodeAt(0)));
function setDot(s) { $('#syncDot').className = 'sync-dot ' + (s || ''); }
function scheduleSync() { if (mode !== 'real' || !fbUser) return; clearTimeout(fbT); fbT = setTimeout(fbSync, 1200); }
// Migração única: se este aparelho ainda tem a conexão antiga do GitHub, traz os dados pro Firebase e apaga o token.
async function migrateOldGitHub() {
  if (!sync.token || !fbUser) return;
  try {
    const res = await fetch(`https://api.github.com/repos/${encodeURIComponent(sync.owner)}/${encodeURIComponent(sync.repo)}/contents/gastos.json?t=${Date.now()}`, { cache: 'no-store', headers: { Authorization: `Bearer ${sync.token}`, Accept: 'application/vnd.github+json' } });
    if (res.ok) { const j = await res.json(); if (j.content) { data = merge(data, normalize(JSON.parse(b64d(j.content)))); save({ silent: true }); render(); } }
  } catch (e) { console.warn('migração', e); }
  sync = {}; localStorage.removeItem(LS_SYNC);
  await fbSync(); toast('Seus dados antigos agora estão no Firebase. O GitHub foi desligado.');
}
$('#syncBtn').addEventListener('click', () => { if (fbUser) fbSync().then(() => toast('Sincronizado com sua conta')); else showLogin('Entre com o Google pra salvar seus dados na nuvem e usar no celular e no computador.'); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { fbSync(); if (curTheme() === 'auto') render(); } });
addEventListener('online', () => fbSync());

// ---------------- dados de exemplo (genéricos, sem nada pessoal) ----------------
function demoData() {
  const d = blank(), ym = ymOf(today()), prev = ymAdd(ym, -1), dd = new Date().getDate();
  const ago = (n) => { const x = new Date(); x.setDate(x.getDate() - n); return dstr(x); };
  d.settings.apelido = '';
  d.incomes = [{ id: 'i1', nome: 'Salário PJ', tipo: 'fixo', valor: 520000, dia: 5 }, { id: 'i2', nome: 'Site da padaria', tipo: 'extra', valor: 120000, data: dayOf(ym, Math.min(28, dd + 8)), status: 'fechado' }, { id: 'i3', nome: 'Landing page', tipo: 'extra', valor: 80000, data: dayOf(ymAdd(ym, 1), 10), status: 'proposta' }];
  d.bills = [{ id: 'b1', nome: 'Aluguel', valor: 150000, dia: dd, cat: 'casa' }, { id: 'b2', nome: 'Condomínio', valor: 42000, dia: Math.min(28, dd + 2), cat: 'casa' }, { id: 'b3', nome: 'Luz', valor: 16000, dia: 12, cat: 'casa', variavel: true }, { id: 'b4', nome: 'Internet', valor: 10000, dia: 15, cat: 'casa' }, { id: 'b5', nome: 'Terapia', valor: 15000, freq: 'semanal', dow: 5, cat: 'saude' }];
  d.cards = [{ id: 'c1', nome: 'Cartão Laranja', tipo: 'cartao', venc: 10, limite: 300000, cor: '#f97316', manual: { [ym]: 42000 } }, { id: 'c2', nome: 'Cartão Roxo', tipo: 'cartao', venc: 20, limite: 250000, cor: '#7c5cff' }, { id: 'c3', nome: 'Crédito Benefício', tipo: 'credito', venc: 5, limite: 200000, cor: '#3b5bfd', onde: 'iFood, lojas de roupa, Airbnb, calçados' }];
  d.debts = [{ id: 'd1', nome: 'Cartão de loja', tipo: 'loja', total: 15800, parcela: 5800, serasa: true, urgente: true, nota: 'nome negativado' }, { id: 'd2', nome: 'Amigo(a)', tipo: 'pessoa', total: 64000, nota: 'compras online' }, { id: 'd3', nome: 'Limite emergencial', tipo: 'juros', total: 35800 }, { id: 'd4', nome: 'Empréstimo A', tipo: 'emprestimo', total: 180000, parcela: 30000, dia: 15, nota: 'parcelas atrasadas, pedir acordo' }];
  d.dreams = [{ id: 'r1', nome: 'Viagem', meta: 300000, prazo: ymAdd(ym, 7) }, { id: 'r2', nome: 'Reserva de emergência', meta: 500000, prazo: ymAdd(ym, 12) }];
  const ex = (id, valor, desc, c, data, pag, extra = {}) => ({ id, valor, desc, cat: c, data, pag, parcelas: 1, createdAt: parseD(data).getTime() + 3600e3, ...extra });
  d.expenses = [ex('e1', 3890, 'iFood', 'delivery', ago(0), 'c3'), ex('e2', 21240, 'Mercado', 'mercado', ago(1), 'pix'), ex('e3', 2740, 'Uber SP', 'transporte', ago(2), 'pix', { reemb: true }), ex('e4', 53400, 'Tênis', 'compras', `${ymAdd(ym, -2)}-08`, 'c3', { parcelas: 6 }), ex('e5', 8990, 'Remédio', 'remedios', ago(3), 'debito'), ex('e6', 26000, 'Roupas', 'compras', `${prev}-14`, 'c1', { parcelas: 4 }), ex('e7', 4590, 'Almoço', 'alimentacao', ago(4), 'c2'), ex('e8', 5990, 'Cinema', 'lazer', ago(5), 'c2')];
  d.pays = [{ id: 'dep:a', kind: 'dream', ref: 'r1', date: ago(6), valor: 62000 }, { id: 'dep:b', kind: 'dream', ref: 'r2', date: ago(20), valor: 90000 }, { id: 'hit:a', kind: 'debt', ref: 'd4', date: ago(25), valor: 30000, onTime: true }];
  d.events = Array.from({ length: 6 }, (_, i) => ({ id: 'ev' + i, t: parseD(ago(i)).getTime() + 7200e3, tipo: 'gasto', xp: 5 })).concat(['entradas', 'contas', 'cartoes', 'chefoes', 'sonhos'].map((k) => ({ id: 'q:' + k, t: parseD(ago(6)).getTime(), tipo: 'quest', xp: 40 })), [{ id: 'evx', t: parseD(ago(6)).getTime(), tipo: 'bonus', xp: 120 }]);
  const start = parseD(today()).getTime();
  ['bills', 'cards', 'incomes'].forEach((k) => d[k].forEach((x) => { x.createdAt = start; }));
  d.debts.forEach((x) => { x.createdAt = start - 40 * 864e5; });
  return normalize(d);
}

// ---------------- navegação + mundo 3D ----------------
let world = null;
function route() {
  const h = location.hash.replace('#', '');
  tab = views[h] ? h : 'qg';
  if (tab !== 'qg') markVisit(tab);
  if (!firstRender) sfx('tap');
  if (world) world.focus(tab);
  render();
}
addEventListener('hashchange', () => { route(); scrollTo({ top: 0, behavior: 'smooth' }); });
async function initWorld() {
  try {
    const t = document.createElement('canvas');
    if (!(t.getContext('webgl2') || t.getContext('webgl'))) throw new Error('sem webgl');
    const { createWorld } = await import('./world.js');
    world = createWorld($('#world'), { onPick: (tb) => { location.hash = '#' + tb; } });
    world.focus(tab);
    render();
  } catch (e) { console.warn('3D indisponível', e); $('#worldFallback').hidden = false; }
}

// ---------------- início ----------------
checkQuests();
route();
lockIfNeeded();
$('#gLogin').addEventListener('click', doLogin);
localStorage.removeItem(LS_SKIP);
showLogin(localStorage.getItem(LS_WAS) ? 'Entrando na sua conta…' : '');
$('#wxBtn')?.addEventListener('click', () => { sfx('tap'); wxSheet(); });
setInterval(() => { if (curTheme() === 'auto' && document.visibilityState === 'visible') render(); }, 5 * 60e3);
if (!localStorage.getItem('grana.auto.mig')) { localStorage.setItem('grana.auto.mig', '1'); if (!data.settings.theme || data.settings.theme === 'noite') { data.settings.theme = 'auto'; data.settings.updatedAt = now(); save({ silent: true }); render(); } }
initFB();
initWorld();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
