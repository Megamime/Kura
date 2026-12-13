'use strict';
const KEY = 'kura.v1';
const MODES = [['team','Takım'],['winner','Kazanan'],['order','Sıra'],['pair','Eşleştir'],['gift','Gizli çekiliş'],['task','Görev'],['wheel','Çark'],['number','Sayı'],['coin','Yazı tura'],['dice','Zar']];
const NEEDS_PEOPLE = { team:2, winner:1, order:2, pair:2, gift:3, task:1, wheel:2 };
const TEAMS = [['Kırmızı','#e5383b'],['Mavi','#1d7cf2'],['Yeşil','#1fa866'],['Sarı','#f4b400'],['Mor','#8b4fd9'],['Turuncu','#f77f00'],['Pembe','#e857a0'],['Turkuaz','#12b5b0']];
const DEFAULTS = {
  people: [], rules: [], mode: 'team', lists: [], history: [],
  opts: { teamBy:'count', teamCount:2, teamSize:5, balance:false, teamNames:'', winners:1, reserves:0, remove:false, tasks:'', min:1, max:100, count:1, unique:true, dice:2 },
  settings: { theme:'blue', sound:true, anim:'normal', confetti:true, keep:true }
};

const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const fold = s => s.trim().toLocaleLowerCase('tr');

// Yanlılığı olmayan rastgele sayı: 0..n-1
function rnd(n) {
  const limit = Math.floor(4294967296 / n) * n, a = new Uint32Array(1);
  do crypto.getRandomValues(a); while (a[0] >= limit);
  return a[0] % n;
}
function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/* ---------- veri ---------- */
function clean(d) {
  const s = structuredClone(DEFAULTS);
  if (!d || typeof d !== 'object') return s;
  const str = v => typeof v === 'string' ? v.slice(0, 80) : '';
  const person = p => ({ id: str(p.id).replace(/\W/g, '') || uid(), name: str(p.name).trim(), on: p.on !== false, power: Math.min(5, Math.max(1, p.power | 0 || 3)), cap: !!p.cap });
  if (Array.isArray(d.people)) s.people = d.people.filter(p => p && str(p.name).trim()).map(person);
  if (Array.isArray(d.rules)) s.rules = d.rules.filter(r => r && (r.type === 'apart' || r.type === 'together')).map(r => ({ a: str(r.a), b: str(r.b), type: r.type }));
  if (Array.isArray(d.lists)) s.lists = d.lists.filter(l => l && Array.isArray(l.people)).map(l => ({ id: str(l.id).replace(/\W/g, '') || uid(), name: str(l.name), people: l.people.filter(p => p && str(p.name).trim()).map(person), rules: Array.isArray(l.rules) ? l.rules.map(r => ({ a: str(r.a), b: str(r.b), type: r.type === 'together' ? 'together' : 'apart' })) : [] }));
  if (Array.isArray(d.history)) s.history = d.history.filter(h => h && h.res && typeof h.res === 'object').map(h => ({ id: str(h.id).replace(/\W/g, '') || uid(), t: +h.t || Date.now(), fav: !!h.fav, res: h.res }));
  if (MODES.some(m => m[0] === d.mode)) s.mode = d.mode;
  for (const k of ['opts', 'settings']) for (const f in s[k]) if (typeof d[k]?.[f] === typeof s[k][f]) s[k][f] = d[k][f];
  return s;
}
let S;
try { S = clean(JSON.parse(localStorage.getItem(KEY))); } catch { S = clean(null); }
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); }
  catch { toast('Kaydedilemedi: depolama alanı dolu olabilir'); }
}
const active = () => S.people.filter(p => p.on);

/* ---------- küçük arayüz parçaları ---------- */
let toastTimer;
function toast(msg, undo) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button>Geri al</button>' : ''}`;
  if (undo) t.querySelector('button').onclick = () => { undo(); save(); render(); t.hidden = true; };
  t.hidden = false; clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.hidden = true, undo ? 6000 : 2500);
}
function sheet(html, bind) {
  const el = $('#sheet');
  el.innerHTML = `<div>${html}</div>`; el.hidden = false;
  el.onclick = e => { if (e.target === el) closeSheet(); };
  bind?.(el);
}
const closeSheet = () => { $('#sheet').hidden = true; };
const stepper = (key, label) => `<div class="opt"><span>${label}</span><div class="step"><button data-step="${key}" data-d="-1" aria-label="${label} azalt">−</button><b>${S.opts[key]}</b><button data-step="${key}" data-d="1" aria-label="${label} artır">+</button></div></div>`;
const toggle = (group, key, label) => `<div class="opt"><span>${label}</span><button class="sw ${S[group][key] ? 'on' : ''}" role="switch" aria-checked="${S[group][key]}" aria-label="${label}" data-toggle="${group}.${key}"></button></div>`;
const seg = (group, key, label, items) => `<div class="opt"><span>${label}</span><div class="seg">${items.map(([v, n]) => `<button class="${S[group][key] === v ? 'on' : ''}" data-seg="${group}.${key}" data-v="${v}">${n}</button>`).join('')}</div></div>`;

/* ---------- ekranlar ---------- */
let tab = 'draw', histFilter = 'all';

function render() {
  document.documentElement.dataset.theme = S.settings.theme;
  $('meta[name=theme-color]').content = { blue:'#2340c8', night:'#0d1030', light:'#e9ecfa' }[S.settings.theme] || '#2340c8';
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  const view = $('#view'), x = $('.modes')?.scrollLeft || 0;
  view.innerHTML = { draw: drawView, lists: listsView, history: historyView, settings: settingsView }[tab]();
  if ($('.modes')) $('.modes').scrollLeft = x;
}

function drawView() {
  const m = S.mode, o = S.opts, on = active();
  let html = `<h1>Kura</h1><div class="modes">${MODES.map(([id, n]) => `<button class="${id === m ? 'on' : ''}" data-mode="${id}">${n}</button>`).join('')}</div>`;

  if (NEEDS_PEOPLE[m]) {
    const all = S.people.length && on.length === S.people.length;
    html += `<section class="slip">
      <form id="add" class="row"><input class="field" name="names" aria-label="İsim ekle" autocomplete="off" autocapitalize="words" enterkeyhint="done"><button class="btn key">Ekle</button></form>
      <div class="chips">${S.people.map(p => `<span class="chip ${p.on ? 'on' : ''}"><button data-person="${p.id}" aria-pressed="${p.on}">${esc(p.name)}${p.cap && m === 'team' ? '<small>K</small>' : ''}${o.balance && m === 'team' ? `<small>${p.power}</small>` : ''}</button><button class="more" data-edit="${p.id}" aria-label="${esc(p.name)} düzenle">⋯</button></span>`).join('')}</div>
      <div class="row between" style="margin-top:12px"><b>${on.length} kişi</b><span>
        <button class="link" data-act="bulk">Toplu ekle</button>
        ${S.people.length ? `<button class="link" data-act="all">${all ? 'Hiçbiri' : 'Tümü'}</button><button class="link" data-act="savelist">Kaydet</button><button class="link" data-act="clear">Temizle</button>` : ''}
      </span></div></section>`;
  }

  let body = '';
  if (m === 'team') {
    body = seg('opts','teamBy','Bölme şekli',[['count','Takım sayısı'],['size','Kişi sayısı']])
      + (o.teamBy === 'count' ? stepper('teamCount','Takım') : stepper('teamSize','Takım başı kişi'))
      + (on.length >= 2 ? `<div class="opt"><span class="muted">Dağılım</span><span class="muted">${sizes(on.length).join(' + ')}</span></div>` : '')
      + toggle('opts','balance','Güce göre dengele')
      + `<div class="opt"><span>Birlikte / ayrı kuralları</span><button class="btn" data-act="rules">${S.rules.length || 'Ekle'}</button></div>`
      + `<div class="opt"><input class="field" data-opt="teamNames" value="${esc(o.teamNames)}" aria-label="Takım adları" placeholder="Takım adları, virgülle"></div>`;
  }
  if (m === 'winner') body = stepper('winners','Kazanan') + stepper('reserves','Yedek') + toggle('opts','remove','Kazananı listeden çıkar');
  if (m === 'task') body = `<h2>Görevler</h2><textarea class="field" data-opt="tasks" aria-label="Görevler, her satıra bir tane">${esc(o.tasks)}</textarea>`;
  if (m === 'number') body = `<div class="opt"><span>En küçük</span><input class="field" style="max-width:130px" inputmode="numeric" data-opt="min" value="${o.min}" aria-label="En küçük"></div>
    <div class="opt"><span>En büyük</span><input class="field" style="max-width:130px" inputmode="numeric" data-opt="max" value="${o.max}" aria-label="En büyük"></div>`
    + stepper('count','Kaç sayı') + toggle('opts','unique','Tekrar etmesin');
  if (m === 'dice') body = stepper('dice','Zar');
  if (body) html += `<section class="slip">${body}</section>`;

  const need = NEEDS_PEOPLE[m] || 0;
  const label = on.length < need ? `En az ${need} kişi seç` : { team:'Takımları kur', wheel:'Çarkı aç', coin:'Parayı at', dice:'Zarı at' }[m] || 'Kurayı çek';
  return html + `<button class="go" data-act="go" ${on.length < need ? 'disabled' : ''}>${label}</button>`;
}

function listsView() {
  return `<h1>Listeler</h1>` + (S.lists.length ? S.lists.map(l => `<section class="slip">
    <h2>${esc(l.name)}</h2><p class="muted">${l.people.length} kişi: ${esc(l.people.map(p => p.name).join(', '))}</p>
    <div class="row" style="margin-top:12px"><button class="btn key" data-load="${l.id}">Yükle</button><button class="btn" data-update="${l.id}">Güncelle</button><button class="btn" data-rename="${l.id}">Adı değiştir</button><button class="btn bad" data-dellist="${l.id}">Sil</button></div></section>`).join('')
    : `<div class="empty"><p>Kayıtlı liste yok.</p><p>Çek ekranında isimleri ekleyip “Kaydet”e dokun.</p></div>`);
}

const modeName = id => MODES.find(m => m[0] === id)?.[1] || 'Kura';
function historyView() {
  const items = S.history.filter(h => histFilter === 'all' || h.fav);
  return `<h1>Geçmiş</h1><div class="modes"><button class="${histFilter === 'all' ? 'on' : ''}" data-filter="all">Tümü</button><button class="${histFilter === 'fav' ? 'on' : ''}" data-filter="fav">Yıldızlılar</button></div>`
    + (items.length ? items.map(h => `<section class="slip"><button class="item" data-open="${h.id}"><h2>${h.fav ? '★ ' : ''}${esc(modeName(h.res.mode))}</h2>
      <p>${new Date(h.t).toLocaleString('tr-TR', { day:'numeric', month:'long', hour:'2-digit', minute:'2-digit' })}</p><p>${esc(summary(h.res))}</p></button></section>`).join('')
      + (histFilter === 'all' ? `<button class="btn" data-act="clearhist">Geçmişi temizle</button>` : '')
    : `<div class="empty"><p>${histFilter === 'fav' ? 'Yıldızlı kura yok.' : 'Henüz kura çekilmedi.'}</p></div>`);
}
function summary(r) {
  if (r.mode === 'gift') return `${r.pairs.length} kişi, sonuçlar gizli`;
  const t = asText(r).replace(/\n+/g, ' · ');
  return t.length > 110 ? t.slice(0, 110) + '…' : t;
}

function settingsView() {
  return `<h1>Ayarlar</h1><section class="slip">
    ${seg('settings','theme','Tema',[['blue','Mavi'],['night','Gece'],['light','Açık']])}
    ${seg('settings','anim','Animasyon',[['normal','Normal'],['fast','Hızlı'],['off','Kapalı']])}
    ${toggle('settings','sound','Ses')}${toggle('settings','confetti','Konfeti')}${toggle('settings','keep','Geçmişe kaydet')}
  </section><section class="slip"><h2>Yedek</h2><div class="row"><button class="btn key" data-act="export">Yedekle</button>
    <label class="btn">İçe aktar<input type="file" id="import" accept=".json,application/json" hidden></label></div></section>`;
}

/* ---------- çekiliş mantığı ---------- */
function sizes(n) {
  const o = S.opts;
  const k = Math.max(2, Math.min(n, o.teamBy === 'count' ? o.teamCount : Math.ceil(n / o.teamSize)));
  return Array.from({ length: k }, (_, i) => Math.floor(n / k) + (i < n % k ? 1 : 0));
}

function makeTeams(people) {
  const cap = sizes(people.length), k = cap.length;
  const byId = new Map(people.map(p => [p.id, p]));
  const rules = S.rules.filter(r => byId.has(r.a) && byId.has(r.b));
  // "birlikte" kuralları: kişileri tek grupta topla
  const root = new Map(people.map(p => [p.id, p.id]));
  const find = x => root.get(x) === x ? x : find(root.get(x));
  rules.filter(r => r.type === 'together').forEach(r => root.set(find(r.a), find(r.b)));
  const groups = new Map();
  people.forEach(p => { const g = find(p.id); groups.set(g, [...(groups.get(g) || []), p]); });
  const apart = rules.filter(r => r.type === 'apart').map(r => [r.a, r.b]);
  const caps = people.filter(p => p.cap);
  if (caps.length > k) return { error: `${caps.length} kaptan var ama ${k} takım kurulacak` };
  caps.forEach((a, i) => caps.slice(i + 1).forEach(b => apart.push([a.id, b.id])));
  const clash = (team, group) => group.some(p => team.some(q => apart.some(([a, b]) => (a === p.id && b === q.id) || (b === p.id && a === q.id))));
  if ([...groups.values()].some(g => clash(g, g))) return { error: 'Kurallar çelişiyor: aynı kişiler hem birlikte hem ayrı' };

  let best = null, bestScore = Infinity;
  const balance = S.opts.balance;
  for (let t = 0; t < 4000; t++) {
    const order = shuffle([...groups.values()]);
    order.sort((a, b) => b.length - a.length);
    const teams = cap.map(() => []);
    const slots = shuffle(cap); // fazla kişi alan takım da rastgele
    const ok = order.every(g => {
      const fit = shuffle(teams.map((_, i) => i)).filter(i => teams[i].length + g.length <= slots[i] && !clash(teams[i], g));
      if (!fit.length) return false;
      teams[fit[0]].push(...g); return true;
    });
    if (!ok) continue;
    if (!balance) { best = teams; break; }
    const sums = teams.map(tm => tm.reduce((s, p) => s + p.power, 0));
    const avgs = sums.map((s, i) => s / teams[i].length);
    const score = (Math.max(...sums) - Math.min(...sums)) + (Math.max(...avgs) - Math.min(...avgs));
    if (score < bestScore) { best = teams; bestScore = score; }
    if (t > 600 && best) break;
  }
  if (!best) return { error: 'Bu kurallarla takım kurulamadı. Bir kuralı kaldır ya da takım sayısını değiştir' };
  const names = S.opts.teamNames.split(',').map(s => s.trim()).filter(Boolean);
  const colors = shuffle(TEAMS);
  return { mode:'team', balance, teams: best.map((tm, i) => ({
    name: names[i] || (colors[i % colors.length][0] + (i >= colors.length ? ' 2' : '')),
    color: colors[i % colors.length][1],
    members: shuffle(tm).sort((a, b) => b.cap - a.cap).map(p => ({ name: p.name, power: p.power, cap: p.cap }))
  })) };
}

function compute() {
  const o = S.opts, people = active(), names = people.map(p => p.name);
  switch (S.mode) {
    case 'team': return makeTeams(people);
    case 'winner': {
      const s = shuffle(names), w = Math.min(o.winners, s.length);
      return { mode:'winner', winners: s.slice(0, w), reserves: s.slice(w, w + o.reserves) };
    }
    case 'order': return { mode:'order', order: shuffle(names) };
    case 'pair': {
      const s = shuffle(names), pairs = [];
      while (s.length) pairs.push(s.splice(0, s.length === 3 ? 3 : 2));
      return { mode:'pair', pairs };
    }
    case 'gift': { // Sattolo: tek döngü, kimse kendini çekmez
      const s = shuffle(names), to = s.slice();
      for (let i = to.length - 1; i > 0; i--) { const j = rnd(i); [to[i], to[j]] = [to[j], to[i]]; }
      return { mode:'gift', pairs: s.map((n, i) => [n, to[i]]) };
    }
    case 'task': {
      const tasks = o.tasks.split('\n').map(t => t.trim()).filter(Boolean);
      if (!tasks.length) return { error: 'En az bir görev yaz' };
      const got = shuffle(names).map(n => ({ name: n, tasks: [] }));
      shuffle(tasks).forEach((t, i) => got[i % got.length].tasks.push(t));
      return { mode:'task', got };
    }
    case 'number': {
      const min = Math.ceil(o.min), max = Math.floor(o.max), span = max - min + 1;
      if (!(span >= 1 && span <= 1e9)) return { error: 'En küçük ve en büyük sayıyı kontrol et' };
      if (o.unique && o.count > span) return { error: `Bu aralıkta yalnızca ${span} farklı sayı var` };
      const nums = [];
      while (nums.length < o.count) { const n = min + rnd(span); if (!o.unique || !nums.includes(n)) nums.push(n); }
      return { mode:'number', nums };
    }
    case 'coin': return { mode:'coin', side: rnd(2) ? 'Yazı' : 'Tura' };
    case 'dice': return { mode:'dice', dice: Array.from({ length: o.dice }, () => rnd(6) + 1) };
  }
}

function asText(r) {
  switch (r.mode) {
    case 'team': return r.teams.map(t => `${t.name}: ${t.members.map(m => m.name + (m.cap ? ' (K)' : '')).join(', ')}`).join('\n');
    case 'winner': return `Kazanan: ${r.winners.join(', ')}` + (r.reserves.length ? `\nYedek: ${r.reserves.join(', ')}` : '');
    case 'order': return r.order.map((n, i) => `${i + 1}. ${n}`).join('\n');
    case 'pair': return r.pairs.map(p => p.join(' & ')).join('\n');
    case 'gift': return r.pairs.map(p => `${p[0]} → ${p[1]}`).join('\n');
    case 'task': return r.got.map(g => `${g.name}: ${g.tasks.join(', ') || 'boşta'}`).join('\n');
    case 'wheel': return `Çark: ${r.pick}`;
    case 'number': return r.nums.join(', ');
    case 'coin': return r.side;
    case 'dice': return r.dice.join(' + ') + ' = ' + r.dice.reduce((a, b) => a + b, 0);
  }
  return '';
}

/* ---------- ses ve konfeti ---------- */
let audio;
function beep(freq, dur = 0.07, delay = 0) {
  if (!S.settings.sound) return;
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    audio.resume();
    const t = audio.currentTime + delay, o = audio.createOscillator(), g = audio.createGain();
    o.type = 'triangle'; o.frequency.value = freq;
    g.gain.setValueAtTime(0.15, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + dur);
  } catch {}
}
const fanfare = () => [523, 659, 784, 1047].forEach((f, i) => beep(f, 0.22, i * 0.09));
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const motion = () => reduced() ? 'off' : S.settings.anim;

function confetti() {
  if (!S.settings.confetti || motion() === 'off') return;
  const c = $('#fx'), x = c.getContext('2d');
  c.width = innerWidth; c.height = innerHeight;
  const bits = Array.from({ length: 140 }, () => ({ x: Math.random() * c.width, y: -Math.random() * c.height * .6, vx: Math.random() * 3 - 1.5, vy: 2 + Math.random() * 4, r: Math.random() * 6, c: TEAMS[rnd(TEAMS.length)][1] }));
  const start = performance.now();
  (function frame(now) {
    x.clearRect(0, 0, c.width, c.height);
    if (now - start > 2500) return;
    bits.forEach(b => { b.x += b.vx; b.y += b.vy; b.r += .12; x.fillStyle = b.c; x.fillRect(b.x, b.y, 9, 9 * Math.abs(Math.cos(b.r)) + 1); });
    requestAnimationFrame(frame);
  })(start);
}

/* ---------- sahne ---------- */
let timers = [], current = null, picked = null, removed = [];
const later = (fn, ms) => timers.push(setTimeout(fn, ms));
function openStage(html) {
  timers.forEach(clearTimeout); timers = [];
  const st = $('#stage'); st.innerHTML = `<div>${html}</div>`; st.hidden = false; st.scrollTop = 0;
  return st;
}
function closeStage() { timers.forEach(clearTimeout); timers = []; $('#stage').hidden = true; current = null; picked = null; render(); }

function record(res) {
  if (!S.settings.keep) return null;
  const h = { id: uid(), t: Date.now(), fav: false, res };
  S.history.unshift(h); S.history.length = Math.min(S.history.length, 200);
  save(); return h;
}

function go() {
  if (S.mode === 'wheel') return showWheel();
  const res = compute();
  if (res.error) return toast(res.error);
  const entry = record(res);
  removed = [];
  if (res.mode === 'winner' && S.opts.remove) {
    S.people.forEach(p => { if (p.on && res.winners.includes(p.name)) { p.on = false; removed.push(p.id); } });
    save();
  }
  current = { res, entry }; picked = null;
  if (res.mode === 'coin' || res.mode === 'dice' || motion() === 'off') return showResult(true);
  const n = Math.min(14, Math.max(7, active().length));
  const v = () => `${(Math.random() * 220 - 110) | 0}px`, a = () => `${(Math.random() * 80 - 40) | 0}deg`;
  const total = motion() === 'fast' ? 500 : 1500;
  const st = openStage(`<div class="bag">${Array.from({ length: n }, (_, i) => `<i style="--x1:${v()};--y1:${v()};--x2:${v()};--y2:${v()};--r1:${a()};--r2:${a()};animation-delay:-${i * 90}ms"></i>`).join('')}</div><p class="big">Karıştırılıyor</p>`);
  st.firstChild.onclick = () => showResult(true);
  for (let t = 0; t < total; t += 130) later(() => beep(220 + rnd(300), .04), t);
  later(() => showResult(true), total);
}

function actions(extra = '') {
  return `<div class="row" style="margin-top:16px;justify-content:center">${extra}
    <button class="btn" data-res="share">Paylaş</button><button class="btn" data-res="copy">Kopyala</button><button class="btn" data-res="image">Resim yap</button>
    ${current.entry ? `<button class="btn" data-res="fav">${current.entry.fav ? '★ Yıldızlı' : '☆ Yıldızla'}</button>` : ''}
    <button class="btn" data-res="close">Kapat</button></div>`;
}

function showResult(fresh) {
  const { res: r, old } = current;
  const anim = fresh && motion() !== 'off';
  const gap = motion() === 'fast' ? 40 : 130;
  let i = 0;
  const d = () => anim ? `style="animation-delay:${i++ * gap}ms"` : '';
  const cls = anim ? 'deal' : '';
  const slipLine = (lead, text) => `<div class="slip rank ${cls}" ${d()}><b>${lead}</b><span>${text}</span></div>`;
  let html = '';

  if (r.mode === 'team') {
    html = `<h1>Takımlar</h1><div class="teams">${r.teams.map((t, ti) => `<section class="team ${cls}" style="--c:${esc(t.color)};${anim ? `animation-delay:${ti * gap}ms` : ''}">
      <h2>${esc(t.name)}</h2><p class="muted">${t.members.length} kişi${r.balance ? `, güç ${t.members.reduce((s, m) => s + +m.power, 0)}` : ''}</p>
      <ul>${t.members.map((m, mi) => `<li class="${cls}" ${anim ? `style="animation-delay:${(mi * r.teams.length + ti) * gap + 200}ms"` : ''}><button data-swap="${ti}.${mi}" class="${picked === `${ti}.${mi}` ? 'picked' : ''}">${esc(m.name)}${m.cap ? ' (K)' : ''}</button></li>`).join('')}</ul></section>`).join('')}</div>`;
  }
  if (r.mode === 'winner') html = `<h1>Kazanan${r.winners.length > 1 ? 'lar' : ''}</h1>` + r.winners.map(n => `<div class="slip big ${cls}" ${d()}>${esc(n)}</div>`).join('')
    + (r.reserves.length ? `<h2>Yedekler</h2>` + r.reserves.map((n, k) => slipLine(k + 1, esc(n))).join('') : '');
  if (r.mode === 'order') html = `<h1>Sıra</h1>` + r.order.map((n, k) => slipLine(k + 1, esc(n))).join('');
  if (r.mode === 'pair') html = `<h1>Eşleşmeler</h1>` + r.pairs.map((p, k) => slipLine(k + 1, p.map(esc).join(' &amp; '))).join('');
  if (r.mode === 'task') html = `<h1>Görevler</h1>` + r.got.map(g => `<div class="slip ${cls}" ${d()}><h2>${esc(g.name)}</h2><p>${g.tasks.map(esc).join(', ') || 'Boşta'}</p></div>`).join('');
  if (r.mode === 'wheel') html = `<h1>Çark</h1><div class="slip big">${esc(r.pick)}</div>`;
  if (r.mode === 'number') html = `<h1>Sayı</h1>` + (r.nums.length === 1 ? `<div class="slip huge ${cls}">${r.nums[0]}</div>` : `<div class="slip big ${cls}">${r.nums.map(Number).join(', ')}</div>`);
  if (r.mode === 'coin') html = `<div class="coin ${anim ? 'spin' : ''}">${esc(r.side)}</div>`;
  if (r.mode === 'dice') {
    const dots = { 1:[5], 2:[3,7], 3:[3,5,7], 4:[1,3,7,9], 5:[1,3,5,7,9], 6:[1,3,4,6,7,9] };
    html = `<h1>Zar</h1><div class="dice">${r.dice.map(n => `<div class="die ${cls}" ${d()} role="img" aria-label="${+n}">${Array.from({ length: 9 }, (_, k) => dots[n]?.includes(k + 1) ? '<i></i>' : '<span></span>').join('')}</div>`).join('')}</div><p class="huge">${r.dice.reduce((a, b) => a + +b, 0)}</p>`;
  }
  if (r.mode === 'gift') return showGift();

  const again = old ? '' : `<button class="btn key" data-res="again">Tekrar çek</button>`;
  openStage(html + actions(again));
  if (fresh) {
    const wait = r.mode === 'coin' && anim ? 1100 : 0;
    later(() => { fanfare(); confetti(); }, wait);
  }
}

// Gizli çekiliş: telefon elden ele gezer, herkes yalnızca kendi sonucunu görür
function showGift(i = 0, open = false) {
  const { res: r } = current;
  if (i >= r.pairs.length) {
    openStage(`<h1>Herkes baktı</h1><div class="row" style="justify-content:center"><button class="btn key" data-gift="reveal">Tüm sonuçları aç</button><button class="btn" data-res="close">Kapat</button></div>`);
    return;
  }
  const [from, to] = r.pairs[i];
  openStage(`<p class="big" style="margin:12vh 0 16px">${esc(from)}</p>
    ${open ? `<div class="slip big deal">${esc(to)}</div>` : `<p style="text-align:center">Telefon sende. Başkası bakmasın.</p>`}
    <div class="row" style="justify-content:center;margin-top:24px"><button class="btn key" data-gift="${open ? i + 1 : 'open.' + i}">${open ? 'Gizle ve sıradakine ver' : 'Kimi çektim?'}</button><button class="btn" data-res="close">Kapat</button></div>`);
}

function showWheel() {
  let names = shuffle(active().map(p => p.name)), angle = 0, spinning = false;
  const st = openStage(`<h1>Çark</h1><div class="wheelbox"><canvas width="840" height="840"></canvas></div><p class="big" id="pick" aria-live="polite">&nbsp;</p>
    <div class="row" style="justify-content:center"><button class="btn key" id="spin">Çevir</button><button class="btn" id="drop" hidden>Bunu çıkar</button><button class="btn" data-res="close">Kapat</button></div>`);
  const cv = $('canvas', st), x = cv.getContext('2d');
  let last = null;
  function paint() {
    const n = names.length, a = Math.PI * 2 / n;
    x.clearRect(0, 0, 840, 840); x.save(); x.translate(420, 420); x.rotate(angle);
    names.forEach((name, i) => {
      x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, 410, i * a, (i + 1) * a);
      // son dilim ilk dilimle aynı renge denk gelmesin
      x.fillStyle = TEAMS[(i === n - 1 && i % TEAMS.length === 0 ? 3 : i) % TEAMS.length][1]; x.fill();
      x.strokeStyle = '#fff'; x.lineWidth = 3; x.stroke();
      x.save(); x.rotate((i + .5) * a); x.fillStyle = '#fff'; x.textAlign = 'right'; x.textBaseline = 'middle';
      x.font = `800 ${n > 16 ? 24 : 40}px "Avenir Next Condensed",sans-serif`;
      x.fillText(name.length > 14 ? name.slice(0, 13) + '…' : name, 385, 0); x.restore();
    });
    x.beginPath(); x.arc(0, 0, 55, 0, Math.PI * 2); x.fillStyle = '#fff'; x.fill(); x.restore();
  }
  paint();
  $('#spin', st).onclick = () => {
    if (spinning || names.length < 2) return;
    spinning = true; $('#drop', st).hidden = true; $('#pick', st).innerHTML = '&nbsp;';
    const n = names.length, a = Math.PI * 2 / n, win = rnd(n);
    const target = -Math.PI / 2 - (win + .15 + Math.random() * .7) * a;
    const from = angle, turn = Math.PI * 2;
    const delta = ((target - from) % turn + turn) % turn + turn * 5;
    const dur = { normal: 4200, fast: 1500, off: 0 }[motion()];
    const start = performance.now(); let slice = -1;
    const finish = () => {
      angle = from + delta; paint(); spinning = false; last = names[win];
      $('#pick', st).textContent = last; $('#drop', st).hidden = names.length <= 2;
      record({ mode:'wheel', pick: last }); fanfare(); confetti();
    };
    if (!dur) return finish();
    (function frame(now) {
      if (!st.contains(cv) || st.hidden) return;
      const t = Math.min(1, (now - start) / dur);
      if (t === 1) return finish();
      angle = from + delta * (1 - Math.pow(1 - t, 4)); paint();
      const s = Math.floor(angle / a); if (s !== slice) { slice = s; beep(700, .02); }
      requestAnimationFrame(frame);
    })(start);
  };
  $('#drop', st).onclick = () => { names = names.filter(n => n !== last); $('#drop', st).hidden = true; $('#pick', st).innerHTML = '&nbsp;'; paint(); };
}

/* ---------- paylaşım ---------- */
async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast('Kopyalandı'); }
  catch { toast('Kopyalanamadı'); }
}
async function share(data, fallback) {
  if (navigator.share && (!data.files || navigator.canShare?.(data))) {
    try { await navigator.share(data); } catch (e) { if (e.name !== 'AbortError') fallback(); }
  } else fallback();
}
function download(file) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function toImage(r) {
  const c = document.createElement('canvas'), x = c.getContext('2d'), W = 1080;
  const font = '600 42px -apple-system,system-ui,sans-serif';
  x.font = font;
  const lines = [];
  asText(r).split('\n').forEach((para, pi) => {
    let line = '';
    para.split(' ').forEach(word => {
      if (line && x.measureText(line + ' ' + word).width > W - 160) { lines.push([line, pi]); line = word; }
      else line = line ? line + ' ' + word : word;
    });
    lines.push([line, pi]);
  });
  let gaps = new Set(lines.map(l => l[1])).size;
  c.width = W; c.height = 260 + lines.length * 62 + gaps * 24;
  x.fillStyle = '#2340c8'; x.fillRect(0, 0, W, c.height);
  x.fillStyle = '#fff'; x.font = '800 90px "Avenir Next Condensed",sans-serif'; x.fillText(modeName(r.mode), 56, 130);
  x.fillStyle = '#fbfcff'; x.fillRect(40, 180, W - 80, c.height - 220);
  x.font = font;
  let y = 250, prev = 0;
  lines.forEach(([l, pi]) => {
    if (pi !== prev) { y += 24; prev = pi; }
    x.fillStyle = r.mode === 'team' ? r.teams[pi].color : '#2340c8'; x.fillRect(58, y - 36, 10, 46);
    x.fillStyle = '#141a45'; x.fillText(l, 90, y); y += 62;
  });
  const bin = atob(c.toDataURL('image/png').split(',')[1]);
  return new File([Uint8Array.from(bin, ch => ch.charCodeAt(0))], 'kura.png', { type:'image/png' });
}

/* ---------- pencereler ---------- */
function addNames(text) {
  let added = 0, dup = 0;
  text.split(/[\n,;]+/).map(s => s.replace(/^\s*\d+[.)-]\s*/, '').trim().slice(0, 40)).filter(Boolean).forEach(name => {
    const found = S.people.find(p => fold(p.name) === fold(name));
    if (found) { found.on = true; dup++; }
    else { S.people.push({ id: uid(), name, on: true, power: 3, cap: false }); added++; }
  });
  save(); render();
  if (dup && !added) toast('Bu isim zaten listede');
}

function editPerson(id) {
  const p = S.people.find(q => q.id === id);
  sheet(`<h2>Kişi</h2><input class="field" id="pname" style="width:100%" value="${esc(p.name)}" aria-label="İsim">
    <div class="opt"><span>Güç</span><div class="seg">${[1,2,3,4,5].map(n => `<button data-pow="${n}" class="${p.power === n ? 'on' : ''}">${n}</button>`).join('')}</div></div>
    <div class="opt"><span>Kaptan</span><button class="sw ${p.cap ? 'on' : ''}" id="pcap" role="switch" aria-checked="${p.cap}" aria-label="Kaptan"></button></div>
    <div class="row between"><button class="btn bad" id="pdel">Sil</button><button class="btn key" id="pok">Kaydet</button></div>`, el => {
    let power = p.power, cap = p.cap;
    el.querySelectorAll('[data-pow]').forEach(b => b.onclick = () => { power = +b.dataset.pow; el.querySelectorAll('[data-pow]').forEach(q => q.classList.toggle('on', q === b)); });
    $('#pcap', el).onclick = e => { cap = !cap; e.target.classList.toggle('on', cap); e.target.setAttribute('aria-checked', cap); };
    $('#pok', el).onclick = () => {
      const name = $('#pname', el).value.trim().slice(0, 40);
      if (!name) return toast('İsim boş olamaz');
      if (S.people.some(q => q !== p && fold(q.name) === fold(name))) return toast('Bu isim zaten listede');
      Object.assign(p, { name, power, cap }); save(); closeSheet(); render();
    };
    $('#pdel', el).onclick = () => {
      const people = S.people.slice(), rules = S.rules.slice();
      S.people = S.people.filter(q => q !== p); S.rules = S.rules.filter(r => r.a !== id && r.b !== id);
      save(); closeSheet(); render(); toast(`${p.name} silindi`, () => { S.people = people; S.rules = rules; });
    };
  });
}

function editRules() {
  const name = id => esc(S.people.find(p => p.id === id)?.name || '?');
  const options = S.people.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('');
  sheet(`<h2>Kurallar</h2>${S.rules.map((r, i) => `<div class="opt"><span>${name(r.a)} ve ${name(r.b)}: <b>${r.type === 'apart' ? 'ayrı' : 'birlikte'}</b></span><button class="btn bad" data-delrule="${i}">Sil</button></div>`).join('')}
    ${S.people.length > 1 ? `<div class="row" style="margin:12px 0"><select class="field" id="ra" aria-label="Birinci kişi">${options}</select><select class="field" id="rb" aria-label="İkinci kişi">${options}</select></div>
    <div class="row"><button class="btn" data-rule="together">Birlikte olsun</button><button class="btn" data-rule="apart">Ayrı olsun</button></div>` : '<p class="muted">Önce en az iki kişi ekle.</p>'}
    <div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn key" id="rok">Tamam</button></div>`, el => {
    if ($('#rb', el)) $('#rb', el).selectedIndex = 1;
    $('#rok', el).onclick = () => { closeSheet(); render(); };
    el.querySelectorAll('[data-delrule]').forEach(b => b.onclick = () => { S.rules.splice(+b.dataset.delrule, 1); save(); editRules(); });
    el.querySelectorAll('[data-rule]').forEach(b => b.onclick = () => {
      const a = $('#ra', el).value, c = $('#rb', el).value;
      if (a === c) return toast('İki farklı kişi seç');
      S.rules = S.rules.filter(r => !((r.a === a && r.b === c) || (r.a === c && r.b === a)));
      S.rules.push({ a, b: c, type: b.dataset.rule }); save(); editRules();
    });
  });
}

function ask(title, value, done, multi) {
  sheet(`<h2>${title}</h2><form>${multi ? `<textarea class="field" rows="7" aria-label="${title}">${esc(value)}</textarea>` : `<input class="field" style="width:100%" value="${esc(value)}" aria-label="${title}">`}
    <div class="row" style="justify-content:flex-end;margin-top:12px"><button type="button" class="btn" data-no>Vazgeç</button><button class="btn key">Tamam</button></div></form>`, el => {
    const input = $('.field', el);
    $('[data-no]', el).onclick = closeSheet;
    $('form', el).onsubmit = e => { e.preventDefault(); const v = input.value.trim(); if (!v) return; closeSheet(); done(v); };
    input.focus();
  });
}

const snapshot = () => ({ people: structuredClone(S.people), rules: structuredClone(S.rules) });

/* ---------- olaylar ---------- */
const ACTS = {
  go,
  bulk: () => ask('Toplu ekle', '', addNames, true),
  all: () => { const v = active().length !== S.people.length; S.people.forEach(p => p.on = v); save(); render(); },
  clear: () => { const old = snapshot(); S.people = []; S.rules = []; save(); render(); toast('Liste temizlendi', () => Object.assign(S, old)); },
  savelist: () => ask('Liste adı', '', name => { S.lists.unshift({ id: uid(), name: name.slice(0, 60), ...snapshot() }); save(); toast('Liste kaydedildi'); }),
  rules: editRules,
  clearhist: () => { const old = S.history; S.history = old.filter(h => h.fav); save(); render(); toast('Geçmiş temizlendi, yıldızlılar kaldı', () => S.history = old); },
  export: () => {
    const file = new File([JSON.stringify(S)], `kura-yedek-${new Date().toLocaleDateString('sv')}.json`, { type:'application/json' });
    share({ files:[file] }, () => download(file));
  },
};

document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (d.tab) { tab = d.tab; render(); scrollTo(0, 0); }
  else if (d.mode) { S.mode = d.mode; save(); render(); }
  else if (d.act) ACTS[d.act]();
  else if (d.person) { const p = S.people.find(q => q.id === d.person); p.on = !p.on; save(); render(); }
  else if (d.edit) editPerson(d.edit);
  else if (d.filter) { histFilter = d.filter; render(); }
  else if (d.step) {
    const limits = { teamCount:[2,16], teamSize:[1,30], winners:[1,50], reserves:[0,50], count:[1,50], dice:[1,6] }[d.step];
    S.opts[d.step] = Math.min(limits[1], Math.max(limits[0], S.opts[d.step] + +d.d)); save(); render();
  }
  else if (d.toggle) { const [g, k] = d.toggle.split('.'); S[g][k] = !S[g][k]; save(); render(); }
  else if (d.seg) { const [g, k] = d.seg.split('.'); S[g][k] = d.v; save(); render(); }
  else if (d.load) {
    const l = S.lists.find(q => q.id === d.load), old = snapshot();
    S.people = structuredClone(l.people); S.rules = structuredClone(l.rules || []); tab = 'draw'; save(); render();
    toast(`${l.name} yüklendi`, () => Object.assign(S, old));
  }
  else if (d.update) {
    const l = S.lists.find(q => q.id === d.update), old = structuredClone(l);
    if (!S.people.length) return toast('Çek ekranındaki liste boş');
    Object.assign(l, snapshot()); save(); render(); toast('Ekrandaki isimlerle güncellendi', () => Object.assign(l, old));
  }
  else if (d.rename) { const l = S.lists.find(q => q.id === d.rename); ask('Liste adı', l.name, v => { l.name = v.slice(0, 60); save(); render(); }); }
  else if (d.dellist) { const old = S.lists; S.lists = old.filter(q => q.id !== d.dellist); save(); render(); toast('Liste silindi', () => S.lists = old); }
  else if (d.open) {
    const entry = S.history.find(h => h.id === d.open);
    current = { res: entry.res, entry, old: true }; picked = null;
    const del = `<button class="btn bad" data-res="delete">Sil</button>`;
    try {
      if (entry.res.mode === 'gift') openStage(`<h1>Gizli çekiliş</h1><p>Sonuçlar gizli.</p><div class="row" style="margin-top:16px"><button class="btn key" data-gift="open-all">Sonuçları göster</button>${del}<button class="btn" data-res="close">Kapat</button></div>`);
      else { showResult(false); $('#stage [data-res=close]').insertAdjacentHTML('beforebegin', del); }
    } catch { openStage(`<p>Bu kayıt okunamadı.</p><div class="row">${del}<button class="btn" data-res="close">Kapat</button></div>`); }
  }
  else if (d.swap) {
    if (!picked) picked = d.swap;
    else {
      const [a, i] = picked.split('.').map(Number), [c, j] = d.swap.split('.').map(Number);
      const t = current.res.teams;
      if (a !== c) [t[a].members[i], t[c].members[j]] = [t[c].members[j], t[a].members[i]];
      picked = null; save();
    }
    const y = $('#stage').scrollTop, old = current.old; showResult(false);
    if (old) $('#stage [data-res=close]').insertAdjacentHTML('beforebegin', '<button class="btn bad" data-res="delete">Sil</button>');
    $('#stage').scrollTop = y;
  }
  else if (d.gift) {
    if (d.gift === 'reveal' || d.gift === 'open-all') {
      openStage(`<h1>Sonuçlar</h1>${current.res.pairs.map(p => `<div class="slip rank"><span>${esc(p[0])} → ${esc(p[1])}</span></div>`).join('')}${actions(current.old ? '<button class="btn bad" data-res="delete">Sil</button>' : '')}`);
    } else if (d.gift.startsWith('open.')) showGift(+d.gift.slice(5), true);
    else showGift(+d.gift);
  }
  else if (d.res) {
    const { res, entry } = current || {};
    if (d.res === 'close') closeStage();
    if (d.res === 'again') {
      // çıkarılan kazananlar havuza dönmez; "Tekrar çek" kalanlardan çeker
      if (active().length < NEEDS_PEOPLE[S.mode]) { closeStage(); toast('Çekilecek kişi kalmadı'); } else go();
    }
    if (d.res === 'copy') copy(asText(res));
    if (d.res === 'share') share({ text: asText(res) }, () => copy(asText(res)));
    if (d.res === 'image') { const file = toImage(res); share({ files:[file] }, () => download(file)); }
    if (d.res === 'fav') { entry.fav = !entry.fav; save(); b.textContent = entry.fav ? '★ Yıldızlı' : '☆ Yıldızla'; }
    if (d.res === 'delete') { const old = S.history; S.history = old.filter(h => h !== entry); save(); closeStage(); toast('Kayıt silindi', () => S.history = old); }
  }
});

document.addEventListener('submit', e => {
  if (e.target.id !== 'add') return;
  e.preventDefault();
  const v = e.target.names.value;
  if (!v.trim()) return;
  addNames(v); $('#add input').focus();
});
// iOS klavyesi düğmeye basınca kapanmasın
document.addEventListener('pointerdown', e => { if (e.target.closest('#add button')) e.preventDefault(); });

document.addEventListener('input', e => {
  const k = e.target.dataset.opt; if (!k) return;
  if (k === 'min' || k === 'max') { const n = parseInt(e.target.value, 10); if (!Number.isNaN(n)) S.opts[k] = n; }
  else S.opts[k] = e.target.value;
  save();
});

document.addEventListener('change', async e => {
  if (e.target.id !== 'import') return;
  try {
    const data = JSON.parse(await e.target.files[0].text());
    if (!Array.isArray(data.people) || !Array.isArray(data.history)) throw 0;
    const old = S; S = clean(data); save(); render();
    toast('Yedek yüklendi', () => S = old);
  } catch { toast('Bu dosya bir Kura yedeği değil'); }
});

render();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
