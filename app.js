// «Гроші» — облік витрат, доходів і рахунків. Без збірки: звичайний ES-модуль.
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => iso(new Date());
const parse = s => new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
const fmtD = (s, o) => parse(s).toLocaleDateString('uk-UA', o);
const monthName = m => { const t = parse(m + '-01').toLocaleDateString('uk-UA', { month: 'long', year: 'numeric' }); return t[0].toUpperCase() + t.slice(1).replace(' р.', ''); };
const addMonth = (m, n) => { const d = parse(m + '-01'); d.setMonth(d.getMonth() + n); return iso(d).slice(0, 7); };

// ---------- валюти ----------
const CUR = { UAH: '₴', USD: '$', EUR: '€', USDT: 'USDT', PLN: 'zł' };
const num = (v, max = 2) => new Intl.NumberFormat('uk-UA', { maximumFractionDigits: max, minimumFractionDigits: 0 }).format(v);
const money = (v, cur = 'UAH') => { const s = num(Math.abs(v), cur === 'USDT' ? 2 : 2); const sign = v < 0 ? '−' : ''; return cur === 'USDT' ? `${sign}${s} USDT` : cur === 'UAH' ? `${sign}${s} ₴` : `${sign}${CUR[cur]}${s}`; };
let RATES = JSON.parse(localStorage.getItem('fin-rates') || 'null') || { date: '', r: { UAH: 1, USD: 41.5, EUR: 48.5, USDT: 41.5, PLN: 11.4 } };
const toUAH = (v, cur) => v * (RATES.r[cur] || 1);
async function loadRates() {
  if (RATES.date === today()) return;
  try {
    const j = await (await fetch('https://bank.gov.ua/NBUStatService/v1/statdirectory/exchange?json')).json();
    const r = { UAH: 1 }; for (const x of j) if (['USD', 'EUR', 'PLN'].includes(x.cc)) r[x.cc] = x.rate;
    r.USDT = r.USD; // USDT ≈ долар
    RATES = { date: today(), r }; localStorage.setItem('fin-rates', JSON.stringify(RATES)); render();
  } catch { /* офлайн — лишаються останні збережені курси */ }
}

// ---------- стартові дані ----------
const DEF_ACC = [['Monobank', '🐈‍⬛', 'UAH', '#1F1F24'], ['Готівка', '💵', 'UAH', '#1E6B4A'], ['Bybit', '🪙', 'USDT', '#C99A06'], ['Долари', '💲', 'USD', '#2F5D8A']];
const DEF_OUT = [['Продукти', '🛒'], ['Жінка', '👩'], ['Дитина', '🧸'], ['Аналізи й лікарі', '🩺'], ['Аптека', '💊'], ['Сервіси й підписки', '📱'], ['Комуналка', '💡'], ['Авто й транспорт', '🚗'],
  ['Кафе й доставка', '🍕'], ['Одяг', '👕'], ['Дім', '🏠'], ['Подарунки', '🎁'], ['Розваги', '🎬'], ['Навчання', '📚'], ['Робота / реклама', '💼'], ['Кредити', '🏦'], ['Інше', '📦']];
const DEF_IN = [['Зарплата', '💰'], ['Сайти й клієнти', '💻'], ['Крипта', '📈'], ['Подарунок', '🎁'], ['Інше', '➕']];
const COLORS = ['#FF6B6B', '#FFA94D', '#FFD43B', '#69DB7C', '#38D9A9', '#4DABF7', '#748FFC', '#DA77F2', '#F783AC', '#A9E34B', '#3BC9DB', '#FF8787', '#E599F7', '#FFC078', '#8CE99A', '#ADB5BD'];
const defaults = () => ({
  accounts: [BASE_ACC(), ...DEF_ACC.map(([name, icon, cur, color], i) => ({ id: uid(), name, icon, cur, color, start: 0, order: i }))],
  cats: [...BASE_CATS(), ...DEF_OUT.map(([name, icon], i) => ({ id: uid(), name, icon, type: 'out', color: COLORS[i % COLORS.length], order: i })),
    ...DEF_IN.map(([name, icon], i) => ({ id: uid(), name, icon, type: 'in', color: COLORS[(i + 4) % COLORS.length], order: i }))],
  tx: [],
});
const S = { accounts: [], cats: [], tx: [], pay: [] };
// Оплати учнів із «Розкладу» (колекція payments) — у «Гроші» потрапляють як доходи на рахунок «До розподілу».
// Їх не копіюємо: показуємо наживо, тож правка оплати в розкладі одразу видна тут.
const POOL = 'pool', LESSONS = 'lessons';
const BASE_ACC = () => ({ id: POOL, name: 'До розподілу', icon: '💼', cur: 'UAH', color: '#5B3FA0', start: 0, order: -1, from: today().slice(0, 7) + '-01' });
const BASE_CATS = () => [{ id: LESSONS, name: 'Уроки (розклад)', icon: '🎓', type: 'in', color: '#38D9A9', order: -1 }];
const payTx = () => { const from = acc(POOL)?.from || '0000';
  return S.pay.filter(x => x.date >= from && x.amount).map(x => ({ id: 'pay_' + x.id, type: 'in', amt: +x.amount, acc: POOL, cat: LESSONS, date: x.date, note: x.student || '', at: 0, src: 'rozklad', lessons: x.lessons })); };
let TXC = null; // кеш злиття; скидається в render()
const TX = () => TXC ||= S.tx.concat(payTx());
const COLS = ['accounts', 'cats', 'tx'];

// ---------- сховище: Firebase (синхронізація) або локально ----------
const LKEY = 'fin-local-v1';
const local = {
  async start() { Object.assign(S, JSON.parse(localStorage.getItem(LKEY) || 'null') || defaults()); this.save(); render(); },
  save() { localStorage.setItem(LKEY, JSON.stringify({ accounts: S.accounts, cats: S.cats, tx: S.tx })); },
  async put(col, o) { const a = S[col], i = a.findIndex(x => x.id === o.id); if (i < 0) a.push(o); else a[i] = o; this.save(); render(); },
  async del(col, id) { S[col] = S[col].filter(x => x.id !== id); this.save(); render(); },
  async putMany(col, list) { for (const o of list) { const i = S[col].findIndex(x => x.id === o.id); if (i < 0) S[col].push(o); else S[col][i] = o; } this.save(); render(); },
};
const FB = 'https://www.gstatic.com/firebasejs/10.12.2/';
let fb = null; // { auth, db, f: firestore-функції, a: auth-функції, user }
const cloud = {
  async start() {
    const [{ initializeApp }, a, f] = await Promise.all([import(FB + 'firebase-app.js'), import(FB + 'firebase-auth.js'), import(FB + 'firebase-firestore.js')]);
    const app = initializeApp(window.FB_CONFIG);
    const auth = a.getAuth(app);
    const db = f.initializeFirestore(app, { localCache: f.persistentLocalCache({ tabManager: f.persistentMultipleTabManager() }) }); // офлайн-кеш
    fb = { auth, db, a, f, unsub: [] };
    a.onAuthStateChanged(auth, user => {
      fb.unsub.forEach(u => u()); fb.unsub = []; fb.user = user; cloud.ready = false; based = false;
      if (!user) { COLS.forEach(c => S[c] = []); S.pay = []; showLogin(); return; }
      if (window.OWNER_EMAIL && user.email !== window.OWNER_EMAIL) { $('#loginErr').textContent = `Акаунт ${user.email} не має доступу. Увійдіть акаунтом викладача.`; a.signOut(auth); return; }
      showApp(); const seen = {};
      fb.unsub.push(f.onSnapshot(f.collection(db, 'payments'), snap => { S.pay = snap.docs.map(d => ({ id: d.id, ...d.data() })); render(); }, e => toast('⚠️ Оплати з розкладу: ' + e.code)));
      for (const c of COLS) fb.unsub.push(f.onSnapshot(f.collection(db, 'users', user.uid, c), { includeMetadataChanges: false }, snap => {
        S[c] = snap.docs.map(d => d.data());
        if (c === 'cats' && !snap.metadata.fromCache && !seen.seed) { seen.seed = 1; if (!snap.size) seedCloud(); else { cloud.ready = true; render(); } }
        render();
      }, e => toast('⚠️ ' + e.code)));
    });
    bindLogin();
  },
  ref(col, id) { return fb.f.doc(fb.db, 'fin', fb.user.uid, col, id); },
  async put(col, o) { await fb.f.setDoc(this.ref(col, o.id), o); },
  async del(col, id) { await fb.f.deleteDoc(this.ref(col, id)); },
  async putMany(col, list) { for (let i = 0; i < list.length; i += 400) { const b = fb.f.writeBatch(fb.db); list.slice(i, i + 400).forEach(o => b.set(this.ref(col, o.id), o)); await b.commit(); } },
};
// перший вхід: переносимо записи, зроблені на цьому пристрої без входу, або ставимо стартові рахунки й категорії
async function seedCloud() {
  const loc = JSON.parse(localStorage.getItem(LKEY) || 'null'), d = loc?.cats?.length ? loc : defaults();
  for (const c of COLS) await cloud.putMany(c, d[c] || []);
  cloud.ready = true; render();
  if (loc) { localStorage.removeItem(LKEY); toast('☁️ Записи з цього пристрою перенесено'); }
}
const DB = window.FB_CONFIG ? cloud : local;

function showLogin() { $('#boot')?.remove(); $('#app').hidden = true; $('#login').hidden = false; }
function showApp() { $('#boot')?.remove(); $('#login').hidden = true; $('#app').hidden = false; }
function bindLogin() {
  const MSG = { 'auth/unauthorized-domain': 'Домен сайту ще не дозволено у Firebase (Authentication → Settings → Authorized domains)', 'auth/network-request-failed': 'Немає інтернету',
    'auth/popup-closed-by-user': '', 'auth/cancelled-popup-request': '' };
  $('#google').onclick = async () => {
    $('#loginErr').textContent = '';
    try { await fb.a.signInWithPopup(fb.auth, new fb.a.GoogleAuthProvider()); }
    catch (e) { if (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment') return fb.a.signInWithRedirect(fb.auth, new fb.a.GoogleAuthProvider()); $('#loginErr').textContent = MSG[e.code] ?? e.code; }
  };
}

// ---------- розрахунки ----------
const acc = id => S.accounts.find(a => a.id === id);
const cat = id => S.cats.find(c => c.id === id);
const accOrder = () => [...S.accounts].filter(a => !a.hidden).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
function balance(a) {
  let b = +a.start || 0;
  for (const t of TX()) {
    if (t.acc === a.id) b += t.type === 'in' ? t.amt : -t.amt;
    if (t.type === 'tr' && t.to === a.id) b += t.amt2 ?? t.amt;
  }
  return b;
}
const totalUAH = () => S.accounts.reduce((s, a) => s + toUAH(balance(a), a.cur), 0);
const txUAH = t => toUAH(t.amt, acc(t.acc)?.cur || 'UAH');
const inMonth = m => TX().filter(t => t.date.startsWith(m));
function sums(list) { let i = 0, o = 0; for (const t of list) { if (t.type === 'in') i += txUAH(t); if (t.type === 'out') o += txUAH(t); } return { i, o }; }
function byCat(list, type = 'out') {
  const m = new Map(); for (const t of list) if (t.type === type) m.set(t.cat, (m.get(t.cat) || 0) + txUAH(t));
  return [...m].map(([id, v]) => ({ c: cat(id) || { name: 'Без категорії', icon: '❔', color: '#868E96' }, id, v })).sort((a, b) => b.v - a.v);
}

// ---------- UI-допоміжне ----------
function toast(t) { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => el.hidden = true, 2600); }
function sheet(html, onSubmit) {
  $('#sheetBody').innerHTML = `<button type="button" class="x" data-close aria-label="Закрити">✕</button>${html}`;
  const f = $('#sheetBody form');
  if (f) f.onsubmit = async e => { e.preventDefault(); if (await onSubmit(new FormData(f), f) !== false) $('#sheet').close(); };
  $('#sheet').showModal();
}
$('#sheet').addEventListener('click', e => { if (e.target.closest('[data-close]') || e.target === $('#sheet')) $('#sheet').close(); });
const ask = (text, ok = 'Видалити') => new Promise(res => {
  sheet(`<div class="ask"><h3>${esc(text)}</h3><div class="row2"><button type="button" class="btn ghost" data-close>Скасувати</button><button type="button" class="btn danger" id="askOk">${ok}</button></div></div>`);
  $('#askOk').onclick = () => { res(true); $('#sheet').close(); };
  $('#sheet').addEventListener('close', () => res(false), { once: true });
});
// рахунок «До розподілу» й категорія уроків мають існувати й у старих даних
let based = false;
function ensureBase() {
  if (based || (DB === cloud && !cloud.ready)) return; based = true;
  if (!acc(POOL)) DB.put('accounts', BASE_ACC());
  for (const c of BASE_CATS()) if (!cat(c.id)) DB.put('cats', c);
  if (!S.cats.some(c => c.name === 'Кредити')) DB.put('cats', { id: uid(), name: 'Кредити', icon: '🏦', type: 'out', color: '#FF8787', order: 99 });
}
function paySheet(t) {
  sheet(`<h3>🎓 Оплата з розкладу</h3><div class="card"><p><b>${esc(t.note)}</b>${t.lessons ? ` · ${t.lessons} ${t.lessons === 1 ? 'урок' : t.lessons < 5 ? 'уроки' : 'уроків'}` : ''}</p>
    <p class="big-in">+${money(t.amt)}</p><p class="muted small">${fmtD(t.date, { day: 'numeric', month: 'long', year: 'numeric' })} · на рахунок «До розподілу»</p></div>
    <p class="muted small">Оплати підтягуються з «Розкладу» автоматично. Змінити чи видалити — там, у картці учня.</p>
    <button class="btn wide" data-split>Розподілити гроші →</button>`);
}
const amtOf = (t, signed = true) => { const a = acc(t.acc), c = a?.cur || 'UAH'; return t.type === 'tr' ? money(t.amt, c) : (signed ? (t.type === 'in' ? '+' : '−') : '') + money(t.amt, c).replace('−', ''); };
function txRow(t) {
  const c = cat(t.cat), a = acc(t.acc), to = acc(t.to);
  const icon = t.type === 'tr' ? '🔁' : c?.icon || '❔', title = t.type === 'tr' ? `${a?.name || '?'} → ${to?.name || '?'}` : c?.name || 'Без категорії';
  return `<button class="tx ${t.type}${t.src ? ' auto' : ''}" data-tx="${t.id}"><span class="tx-i" style="--c:${t.type === 'tr' ? '#748FFC' : c?.color || '#868E96'}">${icon}</span>
    <span class="tx-t"><b>${esc(title)}</b><small>${t.src ? '🔗 ' : ''}${t.note ? esc(t.note) + ' · ' : ''}${t.type === 'tr' ? '' : esc(a?.name || '')}</small></span>
    <span class="tx-a">${amtOf(t)}${t.type === 'tr' && to && to.cur !== a?.cur ? `<small>→ ${money(t.amt2 ?? t.amt, to.cur)}</small>` : ''}</span></button>`;
}
const monthNav = (m, key) => `<div class="mnav"><button class="round sm" data-m="${key}:-1" aria-label="Попередній місяць">‹</button><b>${monthName(m)}</b><button class="round sm" data-m="${key}:1" aria-label="Наступний місяць" ${m >= today().slice(0, 7) ? 'disabled' : ''}>›</button></div>`;

// ---------- вкладки ----------
let tab = 'home', more = null, opsM = today().slice(0, 7), statM = today().slice(0, 7), opsF = { type: '', cat: '', acc: '', q: '' };
document.addEventListener('click', e => {
  const b = e.target.closest('[data-tab]'); if (b) { tab = b.dataset.tab; more = null; render(); scrollTo(0, 0); }
  const g = e.target.closest('[data-go]'); if (g) { if ($('#sheet').open) $('#sheet').close(); tab = 'more'; more = g.dataset.go; render(); scrollTo(0, 0); }
  if (e.target.closest('[data-back]')) { more = null; render(); }
  const m = e.target.closest('[data-m]'); if (m) { const [k, n] = m.dataset.m.split(':'); if (k === 'ops') opsM = addMonth(opsM, +n); else statM = addMonth(statM, +n); render(); }
  const t = e.target.closest('[data-tx]'); if (t) { const x = TX().find(y => y.id === t.dataset.tx); x?.src ? paySheet(x) : txSheet(x); }
  const ac = e.target.closest('[data-acc]'); if (ac) { opsF = { type: '', cat: '', acc: ac.dataset.acc, q: '' }; tab = 'ops'; render(); scrollTo(0, 0); }
  const cf = e.target.closest('[data-catf]'); if (cf) { opsF = { type: '', cat: cf.dataset.catf, acc: '', q: '' }; opsM = statM; tab = 'ops'; render(); scrollTo(0, 0); }
});
$('#addBtn').onclick = () => txSheet();
document.addEventListener('click', e => {
  if (e.target.closest('[data-split]')) txSheet({ type: 'tr', acc: POOL, to: accOrder().find(a => a.id !== POOL)?.id });
  if (e.target.closest('[data-spend]')) txSheet({ type: 'out', acc: POOL });
});

function render() {
  TXC = null;
  if (!S.cats.length) return;
  ensureBase();
  const tot = totalUAH();
  $('#total').textContent = money(tot);
  $('#totalUsd').textContent = `≈ $${num(tot / RATES.r.USD, 0)}${RATES.date ? '' : ' · курс приблизний'}`;
  $$('#tabs [data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  $$('.view').forEach(v => v.hidden = v.id !== 'v-' + tab);
  ({ home: rHome, ops: rOps, stats: rStats, more: rMore })[tab]();
}

// ---------- 🏠 Огляд ----------
function rHome() {
  const m = today().slice(0, 7), { i, o } = sums(inMonth(m)), top = byCat(inMonth(m)).slice(0, 5), last = [...TX()].sort((a, b) => (b.date + b.at).localeCompare(a.date + a.at)).slice(0, 6);
  const prev = sums(inMonth(addMonth(m, -1))), dayN = new Date().getDate(), perDay = o / dayN;
  const pool = acc(POOL), pb = pool ? balance(pool) : 0, pm = payTx().filter(t => t.date.startsWith(m)).reduce((s, t) => s + t.amt, 0);
  $('#v-home').innerHTML = `
    ${pool ? `<div class="card pool"><div class="card-h"><span class="muted small">💼 До розподілу · з уроків</span><button class="link" data-editacc="${POOL}">⚙️</button></div>
      <b class="pool-sum">${money(pb)}</b>
      <p class="muted small">${pm ? `За ${monthName(m).split(' ')[0].toLowerCase()} з розкладу прийшло <b class="pos">+${num(pm, 0)} ₴</b>` : 'Оплати учнів зʼявлятимуться тут автоматично'}${fb?.user ? '' : ' · увійдіть, щоб підтягнути оплати'}</p>
      <div class="row2"><button class="btn" data-split>↗ Розподілити</button><button class="btn ghost" data-spend>Витратити</button></div></div>` : ''}
    <div class="accs">${accOrder().filter(a => a.id !== POOL).map(a => `<button class="acc" data-acc="${a.id}" style="--c:${a.color || '#2B3040'}"><span class="acc-i">${a.icon}</span><small>${esc(a.name)}</small><b>${money(balance(a), a.cur)}</b>${a.cur !== 'UAH' ? `<em>≈ ${money(toUAH(balance(a), a.cur))}</em>` : ''}</button>`).join('')}
      <button class="acc add" data-go="accounts"><span class="acc-i">＋</span><small>Рахунок</small></button></div>
    <div class="card month">
      <div class="card-h"><h3>${monthName(m)}</h3><span class="muted small">${num(perDay, 0)} ₴ / день</span></div>
      <div class="io"><div class="in"><small>Доходи</small><b>+${num(i, 0)} ₴</b></div><div class="out"><small>Витрати</small><b>−${num(o, 0)} ₴</b></div></div>
      <div class="bar2"><i style="width:${i + o ? i / (i + o) * 100 : 50}%"></i></div>
      <p class="muted small">${i - o >= 0 ? `Залишається <b class="pos">+${num(i - o, 0)} ₴</b>` : `Витрачено більше, ніж зароблено, на <b class="neg">${num(o - i, 0)} ₴</b>`}${prev.o ? ` · минулого місяця витрати ${num(prev.o, 0)} ₴` : ''}</p>
    </div>
    ${top.length ? `<div class="card"><div class="card-h"><h3>На що йде найбільше</h3><button class="link" data-tab="stats">Усе →</button></div>
      ${top.map(x => `<button class="cbar" data-catf="${x.id}"><span>${x.c.icon} ${esc(x.c.name)}</span><b>${num(x.v, 0)} ₴</b><i style="width:${x.v / top[0].v * 100}%;background:${x.c.color}"></i></button>`).join('')}</div>` : ''}
    <div class="card"><div class="card-h"><h3>Останні операції</h3>${TX().length ? '<button class="link" data-tab="ops">Усі →</button>' : ''}</div>
      ${last.length ? last.map(txRow).join('') : `<div class="empty"><p>Натисніть <b>＋</b> внизу, щоб записати першу витрату чи дохід.</p></div>`}</div>
    ${!window.FB_CONFIG ? `<div class="card note">☁️ Синхронізація ще не налаштована — записи зберігаються лише на цьому пристрої. <button class="link" data-go="sync">Як підключити →</button></div>` : ''}`;
}

// ---------- 📋 Операції ----------
function rOps() {
  const q = opsF.q.toLowerCase();
  const list = inMonth(opsM).filter(t => (!opsF.type || t.type === opsF.type) && (!opsF.cat || t.cat === opsF.cat) && (!opsF.acc || t.acc === opsF.acc || t.to === opsF.acc)
    && (!q || (t.note || '').toLowerCase().includes(q) || (cat(t.cat)?.name || '').toLowerCase().includes(q) || String(t.amt).includes(q)))
    .sort((a, b) => (b.date + b.at).localeCompare(a.date + a.at));
  const days = new Map(); for (const t of list) { if (!days.has(t.date)) days.set(t.date, []); days.get(t.date).push(t); }
  const { i, o } = sums(list);
  const opt = (arr, cur, lbl) => `<option value="">${lbl}</option>` + arr.map(x => `<option value="${x.id}" ${x.id === cur ? 'selected' : ''}>${x.icon} ${esc(x.name)}${x.type ? (x.type === 'in' ? ' (дохід)' : '') : ''}</option>`).join('');
  $('#v-ops').innerHTML = `${monthNav(opsM, 'ops')}
    <div class="filters">
      <div class="seg">${[['', 'Усі'], ['out', 'Витрати'], ['in', 'Доходи'], ['tr', 'Перекази']].map(([k, l]) => `<button data-of="type:${k}" class="${opsF.type === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div class="row2"><select id="fCat">${opt([...S.cats].sort((a, b) => a.type.localeCompare(b.type) || a.order - b.order), opsF.cat, 'Усі категорії')}</select><select id="fAcc">${opt(accOrder(), opsF.acc, 'Усі рахунки')}</select></div>
      <input type="search" id="fQ" placeholder="🔍 Пошук: нотатка, категорія, сума" value="${esc(opsF.q)}">
    </div>
    <div class="io sm"><div class="in"><small>Доходи</small><b>+${num(i, 0)} ₴</b></div><div class="out"><small>Витрати</small><b>−${num(o, 0)} ₴</b></div></div>
    ${list.length ? [...days].map(([d, ts]) => { const s = sums(ts); return `<div class="day"><div class="day-h"><b>${d === today() ? 'Сьогодні' : fmtD(d, { weekday: 'short', day: 'numeric', month: 'long' })}</b><small>${s.o ? '−' + num(s.o, 0) + ' ₴' : ''}${s.i ? ' +' + num(s.i, 0) + ' ₴' : ''}</small></div>${ts.map(txRow).join('')}</div>`; }).join('')
      : `<div class="empty card"><p>За цей місяць ${opsF.type || opsF.cat || opsF.acc || opsF.q ? 'нічого не знайдено' : 'ще немає записів'}.</p></div>`}`;
  const fq = $('#fQ'); fq.oninput = () => { opsF.q = fq.value; const pos = fq.selectionStart; rOps(); const n = $('#fQ'); n.focus(); n.setSelectionRange(pos, pos); };
  $('#fCat').onchange = e => { opsF.cat = e.target.value; rOps(); };
  $('#fAcc').onchange = e => { opsF.acc = e.target.value; rOps(); };
}
document.addEventListener('click', e => { const f = e.target.closest('[data-of]'); if (f) { const [k, v] = f.dataset.of.split(':'); opsF[k] = v; rOps(); } });

// ---------- 📊 Статистика ----------
function donut(parts) {
  const tot = parts.reduce((s, p) => s + p.v, 0); if (!tot) return '';
  let a = -Math.PI / 2; const R = 70, r = 46, C = 90;
  const arcs = parts.map(p => { const da = p.v / tot * Math.PI * 2, a2 = a + Math.min(da, Math.PI * 2 - 1e-4), big = da > Math.PI ? 1 : 0;
    const P = (ang, rad) => `${(C + rad * Math.cos(ang)).toFixed(2)} ${(C + rad * Math.sin(ang)).toFixed(2)}`;
    const d = `M${P(a, R)}A${R} ${R} 0 ${big} 1 ${P(a2, R)}L${P(a2, r)}A${r} ${r} 0 ${big} 0 ${P(a, r)}Z`; a = a2; return `<path d="${d}" fill="${p.c.color}"/>`; });
  return `<svg viewBox="0 0 180 180" class="donut">${arcs.join('')}<text x="90" y="86" class="d1">${num(tot, 0)} ₴</text><text x="90" y="106" class="d2">витрати</text></svg>`;
}
function rStats() {
  const list = inMonth(statM), out = byCat(list, 'out'), inc = byCat(list, 'in'), { i, o } = sums(list);
  const months = Array.from({ length: 6 }, (_, k) => addMonth(statM, k - 5)), ms = months.map(m => sums(inMonth(m))), mx = Math.max(1, ...ms.flatMap(x => [x.i, x.o]));
  const totOut = out.reduce((s, x) => s + x.v, 0);
  $('#v-stats').innerHTML = `${monthNav(statM, 'stat')}
    <div class="card">${out.length ? `<div class="donut-w">${donut(out)}</div>
      ${out.map(x => `<button class="cbar" data-catf="${x.id}"><span>${x.c.icon} ${esc(x.c.name)}</span><b>${num(x.v, 0)} ₴ <small>${Math.round(x.v / totOut * 100)}%</small></b><i style="width:${x.v / out[0].v * 100}%;background:${x.c.color}"></i></button>`).join('')}`
      : '<p class="muted">Витрат за цей місяць немає.</p>'}</div>
    ${inc.length ? `<div class="card"><h3>Доходи · +${num(i, 0)} ₴</h3>${inc.map(x => `<button class="cbar" data-catf="${x.id}"><span>${x.c.icon} ${esc(x.c.name)}</span><b>${num(x.v, 0)} ₴</b><i style="width:${x.v / inc[0].v * 100}%;background:#38D9A9"></i></button>`).join('')}</div>` : ''}
    <div class="card"><h3>Пів року</h3><div class="bars">${months.map((m, k) => `<div class="bcol${m === statM ? ' on' : ''}"><div class="bpair"><i class="bi" style="height:${ms[k].i / mx * 100}%"></i><i class="bo" style="height:${ms[k].o / mx * 100}%"></i></div><small>${parse(m + '-01').toLocaleDateString('uk-UA', { month: 'short' }).replace('.', '')}</small></div>`).join('')}</div>
      <p class="legend"><span class="li">доходи</span><span class="lo">витрати</span></p>
      <p class="muted small">У середньому за 6 міс.: доходи ${num(ms.reduce((s, x) => s + x.i, 0) / 6, 0)} ₴, витрати ${num(ms.reduce((s, x) => s + x.o, 0) / 6, 0)} ₴ на місяць.</p></div>
    <p class="muted small center">Суми в інших валютах перераховано в гривні за курсом НБУ${RATES.date ? ' на ' + fmtD(RATES.date, { day: 'numeric', month: 'long' }) : ''}.</p>`;
}

// ---------- ➕ операція ----------
function txSheet(t) {
  const isNew = !t?.id; t = { type: 'out', acc: (S.tx.length ? [...S.tx].sort((a, b) => b.at - a.at)[0].acc : accOrder()[0]?.id), date: today(), ...t };
  let type = t.type;
  const draw = () => {
    const cats = S.cats.filter(c => c.type === type).sort((a, b) => a.order - b.order), a = acc(t.acc) || accOrder()[0];
    const accChips = (name, sel) => `<div class="chips">${accOrder().map(x => `<label class="chip"><input type="radio" name="${name}" value="${x.id}" ${x.id === sel ? 'checked' : ''} required><span>${x.icon} ${esc(x.name)}</span></label>`).join('')}</div>`;
    sheet(`<form class="form tx-form" id="txForm">
      <div class="seg big">${[['out', 'Витрата'], ['in', 'Дохід'], ['tr', 'Переказ']].map(([k, l]) => `<button type="button" data-tt="${k}" class="${type === k ? 'on ' + k : ''}">${l}</button>`).join('')}</div>
      <label class="amt ${type}"><input name="amt" inputmode="decimal" autocomplete="off" placeholder="0" value="${t.amt ?? ''}" required><span id="amtCur">${CUR[a?.cur] || '₴'}</span></label>
      ${type === 'tr' ? `<p class="lbl">З рахунку</p>${accChips('acc', t.acc)}<p class="lbl">На рахунок</p>${accChips('to', t.to || accOrder().find(x => x.id !== t.acc)?.id)}
        <label id="amt2W" hidden>Скільки прийшло на рахунок<input name="amt2" inputmode="decimal" placeholder="напр. після обміну" value="${t.amt2 ?? ''}"></label>`
        : `<p class="lbl">Категорія</p><div class="cats">${cats.map(c => `<label class="cat"><input type="radio" name="cat" value="${c.id}" ${c.id === t.cat ? 'checked' : ''} required><span style="--c:${c.color}"><i>${c.icon}</i>${esc(c.name)}</span></label>`).join('')}
          <button type="button" class="cat add" data-go="cats"><span><i>＋</i>Своя</span></button></div>
        <p class="lbl">Рахунок</p>${accChips('acc', t.acc)}`}
      <div class="row2"><label>Дата<input type="date" name="date" value="${t.date}" max="${today()}" required></label><label>Нотатка<input name="note" maxlength="120" value="${esc(t.note || '')}" placeholder="необовʼязково"></label></div>
      <button class="btn wide">${isNew ? 'Записати' : 'Зберегти'}</button>
      ${isNew ? '' : '<button type="button" class="btn ghost wide danger-t" id="txDel">Видалити операцію</button>'}</form>`, async fd => {
      const amt = parseAmt(fd.get('amt'));
      if (!(amt > 0)) { toast('Введіть суму'); return false; }
      const o = { id: t.id || uid(), type, amt, acc: fd.get('acc'), date: fd.get('date'), note: fd.get('note').trim(), at: t.at || Date.now() };
      if (type === 'tr') { o.to = fd.get('to'); if (o.to === o.acc) { toast('Оберіть різні рахунки'); return false; } const a2 = parseAmt(fd.get('amt2')); if (acc(o.to)?.cur !== acc(o.acc)?.cur) { if (!(a2 > 0)) { toast('Скільки прийшло на рахунок?'); return false; } o.amt2 = a2; } }
      else o.cat = fd.get('cat');
      await DB.put('tx', o); navigator.vibrate?.(15); toast(isNew ? '✓ Записано' : '✓ Збережено');
    });
    const f = $('#txForm');
    if (isNew) setTimeout(() => f.amt.focus(), 60);
    const sync = () => { const fa = acc(f.querySelector('[name=acc]:checked')?.value); $('#amtCur').textContent = CUR[fa?.cur] || '₴';
      if (type === 'tr') { const ta = acc(f.querySelector('[name=to]:checked')?.value); $('#amt2W').hidden = !ta || !fa || ta.cur === fa.cur; } };
    f.onchange = sync; sync();
    $$('[data-tt]').forEach(b => b.onclick = () => { t = { ...t, amt: f.amt.value, date: f.date.value, note: f.note.value, acc: f.querySelector('[name=acc]:checked')?.value || t.acc }; type = b.dataset.tt; draw(); });
    if (!isNew) $('#txDel').onclick = async () => { if (await ask('Видалити цю операцію?')) { await DB.del('tx', t.id); toast('Видалено'); } };
  };
  draw();
}
// «1 250,50» → 1250.5; також прості вирази: «120+45»
function parseAmt(s) {
  s = String(s || '').replace(/\s/g, '').replace(/,/g, '.');
  if (!/^[\d.+\-*/()]+$/.test(s)) return NaN;
  try { const v = Function('"use strict";return (' + s + ')')(); return Math.round(v * 100) / 100; } catch { return NaN; }
}

// ---------- ☰ Ще ----------
const MORE = [['accounts', '🏦', 'Рахунки', 'Monobank, Bybit, готівка…'], ['cats', '🏷', 'Категорії', 'Жінка, дитина, аналізи…'], ['rates', '💱', 'Курси валют', 'НБУ, щодня'],
  ['data', '💾', 'Експорт і копія', 'CSV для Excel, резервна копія'], ['sync', '☁️', 'Синхронізація', window.FB_CONFIG ? 'увімкнена' : 'не налаштована'], ['install', '📲', 'Встановити на телефон', 'як додаток']];
function rMore() {
  const el = $('#v-more');
  if (!more) { el.innerHTML = `<div class="grid">${MORE.map(([k, i, t, s]) => `<button class="tile" data-go="${k}"><i>${i}</i><b>${t}</b><small>${s}</small></button>`).join('')}</div>
    ${fb?.user ? `<div class="card"><p class="muted small">Ви увійшли як <b>${esc(fb.user.email)}</b></p><button class="btn ghost" id="logout">Вийти</button></div>` : ''}`; return; }
  el.innerHTML = `<button class="link back" data-back>‹ Назад</button>` + ({ accounts: rAccounts, cats: rCats, rates: rRates, data: rData, sync: rSync, install: rInstall })[more]();
}
function rAccounts() {
  return `<h2 class="pg">🏦 Рахунки</h2><p class="muted small">Де лежать гроші. Баланс = початкова сума + усі операції.</p>
    ${accOrder().map(a => `<button class="acc-row" data-editacc="${a.id}" style="--c:${a.color}"><span class="acc-i">${a.icon}</span><span><b>${esc(a.name)}</b><small>${a.cur}</small></span><b>${money(balance(a), a.cur)}</b></button>`).join('')}
    <button class="btn wide" data-editacc>＋ Додати рахунок</button>
    ${S.accounts.some(a => a.hidden) ? `<p class="muted small">Приховані: ${S.accounts.filter(a => a.hidden).map(a => `<button class="link" data-editacc="${a.id}">${esc(a.name)}</button>`).join(', ')}</p>` : ''}`;
}
function accSheet(a) {
  const isNew = !a; a = a || { icon: '💳', cur: 'UAH', color: '#2B3040', start: 0 };
  const cur = isNew ? 0 : balance(a);
  sheet(`<h3>${isNew ? 'Новий рахунок' : 'Рахунок'}</h3><form class="form">
    <div class="row-ic"><label>Іконка<input name="icon" value="${esc(a.icon)}" maxlength="4" class="ic"></label><label>Назва<input name="name" value="${esc(a.name || '')}" maxlength="30" required placeholder="Напр.: Приват, Сейф, Binance"></label></div>
    <div class="row2"><label>Валюта<select name="cur">${Object.keys(CUR).map(c => `<option ${c === a.cur ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
      <label>${isNew ? 'Зараз на рахунку' : 'Баланс зараз'}<input name="bal" inputmode="decimal" value="${isNew ? '' : Math.round(cur * 100) / 100}" placeholder="0"></label></div>
    <p class="muted small">${isNew ? 'Впишіть, скільки там лежить зараз — далі баланс рахуватиметься з операцій.' : 'Змінили баланс — і різниця врахується як коригування (без запису в доходи/витрати).'}</p>
    ${a.id === POOL ? `<label>Рахувати оплати з розкладу з дати<input type="date" name="from" value="${a.from || ''}"></label><p class="muted small">Раніші оплати вже розподілені — їх не враховуємо. Тут лежать гроші, які ще не розкладені по картці, готівці чи крипті.</p>` : ''}
    <p class="lbl">Колір картки</p><div class="chips">${['#1F1F24', '#2B3040', '#1E6B4A', '#2F5D8A', '#C99A06', '#8B2E4A', '#5B3FA0', '#B5562B'].map(c => `<label class="chip col"><input type="radio" name="color" value="${c}" ${c === a.color ? 'checked' : ''}><span style="--c:${c}"></span></label>`).join('')}</div>
    <button class="btn wide">Зберегти</button>
    ${isNew ? '' : `<button type="button" class="btn ghost wide" id="accHide">${a.hidden ? '👁 Показувати знову' : '🙈 Приховати (закритий рахунок)'}</button>`}</form>`, async fd => {
    const bal = parseAmt(fd.get('bal') || '0'); if (isNaN(bal)) { toast('Перевірте суму'); return false; }
    const o = { ...a, id: a.id || uid(), ...(a.id === POOL && fd.get('from') ? { from: fd.get('from') } : {}), name: fd.get('name').trim(), icon: fd.get('icon').trim() || '💳', cur: fd.get('cur'), color: fd.get('color') || a.color, order: a.order ?? S.accounts.length };
    o.start = Math.round(((+a.start || 0) + bal - (isNew ? 0 : cur)) * 100) / 100;
    if (a.id === POOL && o.from !== a.from) o.start = +a.start || 0; // змінили дату — баланс перерахується з оплат, без ручного коригування
    if (isNew) o.start = bal;
    await DB.put('accounts', o); toast('✓ Збережено');
  });
  if (!isNew) $('#accHide').onclick = async () => { await DB.put('accounts', { ...a, hidden: !a.hidden }); $('#sheet').close(); };
}
function rCats() {
  const grp = (type, title) => `<h3 class="sec">${title}</h3><div class="catlist">${S.cats.filter(c => c.type === type).sort((a, b) => a.order - b.order).map(c => `<button class="catrow" data-editcat="${c.id}"><span class="tx-i" style="--c:${c.color}">${c.icon}</span>${esc(c.name)}</button>`).join('')}
    <button class="catrow add" data-editcat data-type="${type}"><span class="tx-i">＋</span>Додати</button></div>`;
  return `<h2 class="pg">🏷 Категорії</h2>${grp('out', 'Витрати')}${grp('in', 'Доходи')}`;
}
function catSheet(c, type) {
  const isNew = !c; c = c || { icon: '📦', type, color: COLORS[S.cats.length % COLORS.length] };
  const used = isNew ? 0 : S.tx.filter(t => t.cat === c.id).length;
  sheet(`<h3>${isNew ? 'Нова категорія' : 'Категорія'}</h3><form class="form">
    <div class="row-ic"><label>Іконка<input name="icon" value="${esc(c.icon)}" maxlength="4" class="ic"></label><label>Назва<input name="name" value="${esc(c.name || '')}" maxlength="30" required placeholder="Напр.: Спорт"></label></div>
    <p class="lbl">Колір</p><div class="chips">${COLORS.map(x => `<label class="chip col"><input type="radio" name="color" value="${x}" ${x === c.color ? 'checked' : ''}><span style="--c:${x}"></span></label>`).join('')}</div>
    <button class="btn wide">Зберегти</button>${isNew ? '' : `<button type="button" class="btn ghost wide danger-t" id="catDel">Видалити${used ? ` (${used} операцій стануть «без категорії»)` : ''}</button>`}</form>`, async fd => {
    await DB.put('cats', { ...c, id: c.id || uid(), name: fd.get('name').trim(), icon: fd.get('icon').trim() || '📦', color: fd.get('color') || c.color, order: c.order ?? S.cats.filter(x => x.type === c.type).length });
  });
  if (!isNew) $('#catDel').onclick = async () => { if (await ask(`Видалити «${c.name}»?`)) await DB.del('cats', c.id); };
}
document.addEventListener('click', e => {
  const a = e.target.closest('[data-editacc]'); if (a) accSheet(acc(a.dataset.editacc));
  const c = e.target.closest('[data-editcat]'); if (c) catSheet(cat(c.dataset.editcat), c.dataset.type);
  if (e.target.closest('#logout')) fb.a.signOut(fb.auth);
  if (e.target.closest('#csv')) exportCsv();
  if (e.target.closest('#backup')) download(`groshi-${today()}.json`, JSON.stringify({ app: 'groshi', v: 1, accounts: S.accounts, cats: S.cats, tx: S.tx }), 'application/json');
  if (e.target.closest('#ratesNow')) { RATES.date = ''; loadRates(); }
});
function rRates() {
  return `<h2 class="pg">💱 Курси валют</h2><div class="card">${['USD', 'EUR', 'USDT', 'PLN'].map(c => `<div class="logrow"><b>${c}</b><span>${num(RATES.r[c], 4)} ₴</span></div>`).join('')}
    <p class="muted small">${RATES.date ? 'Офіційний курс НБУ на ' + fmtD(RATES.date, { day: 'numeric', month: 'long' }) : 'Курс ще не завантажено — показано приблизний.'} USDT рахується як долар.</p>
    <button class="btn ghost" id="ratesNow">Оновити</button></div>`;
}
function rData() {
  return `<h2 class="pg">💾 Експорт і копія</h2>
    <div class="card"><h3>📄 Таблиця CSV</h3><p class="muted small">Усі операції — відкривається в Excel чи Google Таблицях.</p><button class="btn ghost" id="csv">⬇️ Завантажити CSV</button></div>
    <div class="card"><h3>💾 Резервна копія</h3><p class="muted small">Файл з усіма рахунками, категоріями й операціями. Можна відновити на будь-якому пристрої.</p>
      <div class="row2"><button class="btn ghost" id="backup">⬇️ Зберегти</button><label class="btn ghost file">⬆️ Відновити<input type="file" id="imp" accept=".json,application/json" hidden></label></div></div>`;
}
function rSync() {
  if (window.FB_CONFIG) return `<h2 class="pg">☁️ Синхронізація</h2><div class="card"><p>✅ Увімкнена через базу «Розкладу» — оплати учнів підтягуються автоматично. Записи з телефону зʼявляються на компʼютері за секунду, і навпаки. Без інтернету теж можна записувати — синхронізується, щойно зʼявиться звʼязок.</p>${fb?.user ? `<p class="muted small">Акаунт: ${esc(fb.user.email)}</p>` : ''}</div>`;
  return `<h2 class="pg">☁️ Синхронізація</h2><div class="card"><p>Поки записи зберігаються лише на цьому пристрої. Щоб телефон і компʼютер бачили одне й те саме, треба один раз підключити безкоштовний Firebase — інструкція в README репозиторію.</p>
    <p class="muted small">Після підключення все, що ви вже записали тут, перенесеться автоматично при першому вході.</p></div>`;
}
function rInstall() {
  return `<h2 class="pg">📲 Встановити як додаток</h2>
    <div class="card"><h3>iPhone</h3><p>Відкрийте сайт у <b>Safari</b> → «Поділитися» ⬆︎ → <b>«На екран „Додому“»</b>.</p></div>
    <div class="card"><h3>Android</h3><p>У Chrome: меню ⋮ → <b>«Встановити додаток»</b>${installEvt ? ' — або просто натисніть:' : '.'}</p>${installEvt ? '<button class="btn" id="installNow">📲 Встановити</button>' : ''}</div>
    <div class="card"><h3>Компʼютер</h3><p>У Chrome чи Edge — значок встановлення ⊕ праворуч в адресному рядку.</p></div>`;
}
let installEvt = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; });
document.addEventListener('click', async e => { if (e.target.closest('#installNow') && installEvt) { installEvt.prompt(); installEvt = null; } });
document.addEventListener('change', async e => {
  if (e.target.id !== 'imp' || !e.target.files[0]) return;
  try {
    const j = JSON.parse(await e.target.files[0].text()); if (j.app !== 'groshi') throw 0;
    if (!await ask(`Відновити ${j.tx.length} операцій з копії? Записи з такими ж ID буде перезаписано.`, 'Відновити')) return;
    for (const c of COLS) await DB.putMany(c, j[c] || []);
    toast('✅ Відновлено');
  } catch { toast('⚠️ Це не файл копії «Гроші»'); }
});
function download(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }
function exportCsv() {
  const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = [['Дата', 'Тип', 'Сума', 'Валюта', 'Сума в ₴', 'Рахунок', 'Категорія / на рахунок', 'Нотатка']].concat([...TX()].sort((a, b) => a.date.localeCompare(b.date)).map(t => {
    const a = acc(t.acc); return [t.date, { out: 'Витрата', in: 'Дохід', tr: 'Переказ' }[t.type], String(t.type === 'out' ? -t.amt : t.amt).replace('.', ','), a?.cur, String(Math.round(txUAH(t) * 100) / 100).replace('.', ','), a?.name, t.type === 'tr' ? acc(t.to)?.name : cat(t.cat)?.name, t.note]; }));
  download(`groshi-${today()}.csv`, '﻿' + rows.map(r => r.map(q).join(';')).join('\n'), 'text/csv');
}

// ---------- старт ----------
document.addEventListener('visibilitychange', () => { if (!document.hidden) { loadRates(); render(); } });
DB.start().then(() => { if (DB === local) showApp(); loadRates(); }).catch(e => { console.error(e); $('#boot').innerHTML = '<p class="err">Не вдалося запустити. Перевірте інтернет і оновіть сторінку.</p>'; });
window.__fin = { S, parseAmt, balance, DB, render, TX }; // для тестів
