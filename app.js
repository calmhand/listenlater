'use strict';
(() => {
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const fold = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const CHEVRON = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 7.5 5 5 5-5"/></svg>';
const CROSS = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5.5 5.5 9 9m0-9-9 9"/></svg>';
const TICK = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10.5 8.2 15 16 5.5"/></svg>';
const calm = matchMedia('(prefers-reduced-motion:reduce)');

/* ---------- motion (all of it is skipped under prefers-reduced-motion) ---------- */
const SLOW = 550, MID = 380, EASE = 'cubic-bezier(.3,.2,.2,1)';
// the first few items rise in one after another
const rise = els => els.slice(0, 12).forEach((e, i) => { e.classList.add('rise'); e.style.setProperty('--d', Math.min(i, 8)); });
function restartClass(e, cls) { e.classList.remove(cls); void e.offsetWidth; e.classList.add(cls); }
// run a layout change, then glide what is on screen from its old place to its new one
function glide(els, change) {
  if (calm.matches) return change();
  const near = els.map(e => [e, e.getBoundingClientRect()]).filter(([, r]) => r.bottom > -300 && r.top < innerHeight + 300);
  change();
  for (const [e] of near) for (const a of e.getAnimations()) if (a.id === 'glide') a.cancel();
  for (const [e, was] of near) {
    if (!e.isConnected) continue;
    const now = e.getBoundingClientRect(), x = was.left - now.left, y = was.top - now.top;
    if (x || y) e.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: 'none' }], { duration: SLOW, easing: EASE, id: 'glide' });
  }
}

/* ---------- storage ---------- */
const load = key => { try { const v = JSON.parse(localStorage.getItem(key)); return isObj(v) ? v : {}; } catch { return {}; } };
const save = (key, v) => {
  try { localStorage.setItem(key, JSON.stringify(v)); }
  catch { $('note').textContent = 'This browser is blocking storage, so checkmarks will be lost when the page closes.'; }
};
const DEFAULTS = { tab: 0, q: '', who: 'new', cul: '', genre: '', sort: 'genre', open: [] };
// done: album id -> time checked. 't' + id -> 1 (added to Black & POC) or 2 (removed from it)
let done = load('al-done');
const ui = { ...DEFAULTS, ...load('al-ui') };
if (![0, 1, 2].includes(ui.tab)) ui.tab = 0;
if (typeof ui.q !== 'string') ui.q = '';
if (!Array.isArray(ui.open)) ui.open = [];
const saveUi = () => save('al-ui', ui);

/* ---------- data ---------- */
let albums = [], byId = {}, genres = [], mix = {};
let edit = false, last = null, toastTimer, searchTimer;
let closedInSearch = new Set(); // sections closed by hand during the current search
const shuffle = () => { for (const x of albums) mix[x.i] = Math.random(); };

const cul = x => done['t' + x.i] === 2 ? '' : x.c || (done['t' + x.i] === 1 ? 'u' : '');
const inCul = x => { const c = cul(x); return !!c && (!ui.cul || c === ui.cul || c === 'u'); };
const inWho = x => !ui.who || (ui.who === 'mine' ? !!x.m : x.s === ui.who);
const inView = x => ui.tab === 1 ? true : ui.tab === 2 ? edit || inCul(x) : inWho(x);
const query = () => fold(ui.q);
const grouped = () => ui.sort === 'genre' && ui.tab !== 1;
const isOpen = g => query() ? !closedInSearch.has(g) : ui.open.includes(g);

function visible() {
  const q = query();
  const v = albums.filter(x => !!done[x.i] === (ui.tab === 1) && inView(x) && (!ui.genre || x.g === ui.genre) && (!q || x.k.includes(q)));
  const az = (a, b) => a.ak.localeCompare(b.ak);
  const by = { genre: ui.tab === 1 ? (a, b) => done[b.i] - done[a.i] : () => 0, new: (a, b) => b.y - a.y || az(a, b), old: (a, b) => a.y - b.y || az(a, b), az, mix: (a, b) => mix[a.i] - mix[b.i] };
  return v.sort(by[ui.sort]);
}

/* ---------- tiles ---------- */
const covers = new IntersectionObserver(entries => {
  for (const e of entries) if (e.isIntersecting) {
    const c = e.target, src = `./img/${c.dataset.s}.webp`, img = new Image();
    covers.unobserve(c);
    img.onload = () => { c.style.backgroundImage = `url(${src})`; c.classList.add('in'); };
    img.src = src;
  }
}, { rootMargin: '600px' });

// each cover is drawn 2% oversize, to trim the thin lines at the edges of the sheets
const ZOOM = 1.02;
const place = (at, of) => ((at + .5) * ZOOM - .5) / (of * ZOOM - 1) * 100 + '%';

function tile(x) {
  const url = 'https://music.apple.com/us/album/' + x.i, on = !!done[x.i], k = x.n % 18;
  const box = el('article', 'al'); box.dataset.i = x.i;
  const cover = el('a', 'cv');
  cover.setAttribute('aria-label', `Open ${x.t} by ${x.a} in Apple Music`);
  cover.dataset.s = String(Math.floor(x.n / 18)).padStart(2, '0');
  cover.style.backgroundPosition = `${place(k % 6, 6)} ${place(Math.floor(k / 6), 3)}`;
  covers.observe(cover);
  const text = el('a', 'tx'); text.tabIndex = -1;
  text.append(el('b', '', x.t), el('span', '', `${x.y} · ${x.a}`));
  for (const a of [cover, text]) { a.href = url; a.target = '_blank'; a.rel = 'noopener'; }
  const check = el('button', 'ck'); check.type = 'button'; check.innerHTML = TICK;
  check.setAttribute('aria-pressed', on);
  check.setAttribute('aria-label', 'Listened: ' + x.t);
  const row = el('div', 'row'); row.append(text, check);
  box.append(cover, row);
  if (edit && ui.tab === 2) { const t = el('button', 'pill tag'); t.type = 'button'; label(t, x); box.append(t); }
  return box;
}
function label(btn, x) {
  const word = cul(x) ? 'Remove' : 'Add';
  btn.textContent = word; btn.setAttribute('aria-label', `${word} ${x.a}`);
}

/* ---------- genre sections ---------- */
function section(g, items) {
  const s = el('section'); s.dataset.g = g; s.items = items;
  const h = el('h2'), b = el('button', 'gh'), grid = el('div', 'grid');
  grid.id = 'genre-' + genres.indexOf(g);
  b.type = 'button'; b.setAttribute('aria-controls', grid.id);
  const count = el('span', '', items.length);
  b.append(el('b', '', g), count); b.insertAdjacentHTML('beforeend', CHEVRON);
  h.append(b); s.append(h, grid);
  show(s, isOpen(g));
  return s;
}
// tiles only exist while their section is open
function show(s, open, animate) {
  const grid = s.lastChild;
  s.anim?.cancel(); s.anim = null;
  s.querySelector('.gh').setAttribute('aria-expanded', open);
  const fill = () => {
    grid.hidden = !open;
    for (const c of grid.querySelectorAll('.cv')) covers.unobserve(c);
    grid.replaceChildren(...(open ? s.items.map(tile) : []));
  };
  if (!animate || calm.matches) return fill();
  if (open) { fill(); rise([...grid.children]); }
  // a long section only needs to move by about a screen; the rest is out of sight
  const tall = { height: Math.min(grid.offsetHeight, innerHeight) + 'px', overflow: 'hidden' };
  const shut = { height: '0px', paddingTop: '0px', paddingBottom: '0px', overflow: 'hidden' };
  s.anim = grid.animate(open ? [shut, tall] : [{ ...tall, opacity: 1 }, { ...shut, opacity: 0 }], { duration: SLOW, easing: EASE });
  if (!open) s.anim.onfinish = fill;
}
function remember(g, open) {
  if (query()) { open ? closedInSearch.delete(g) : closedInSearch.add(g); return; }
  ui.open = ui.open.filter(x => x !== g); if (open) ui.open.push(g);
}
const sections = () => [...$('list').querySelectorAll('section')];
const allOpen = () => { const s = sections(); return s.length > 0 && s.every(x => isOpen(x.dataset.g)); };

/* ---------- drawing ---------- */
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

function chrome() {
  const n = albums.filter(x => done[x.i]).length;
  $('prog').textContent = `${n} of ${albums.length} listened`;
  $('fill').style.width = 100 * n / albums.length + '%';
  const counts = [albums.filter(x => !done[x.i] && inWho(x)).length, n, albums.filter(x => !done[x.i] && cul(x)).length];
  for (const t of [0, 1, 2]) {
    const b = $('t' + t), on = ui.tab === t;
    const badge = b.lastElementChild, was = badge.textContent;
    badge.textContent = counts[t];
    if (was && was !== String(counts[t])) restartClass(badge, 'bump');
    b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1;
    if (on) $('panel').setAttribute('aria-labelledby', b.id);
  }
  for (const p of document.querySelectorAll('.pick')) {
    const k = p.dataset.k, s = $(k), on = k !== 'sort' && ui[k] !== DEFAULTS[k];
    p.hidden = (k === 'who' && ui.tab !== 0) || (k === 'cul' && ui.tab !== 2);
    p.classList.toggle('on', on);
    s.value = ui[k];
    const lab = p.querySelector('.lab');
    lab.textContent = s.selectedOptions[0].textContent; lab.insertAdjacentHTML('beforeend', CHEVRON);
    let x = p.querySelector('.x');
    if (on && !x) {
      x = el('button', 'x'); x.type = 'button'; x.innerHTML = CROSS;
      x.setAttribute('aria-label', 'Clear filter: ' + s.getAttribute('aria-label')); p.append(x);
    } else if (!on && x) x.remove();
  }
  $('q-clear').hidden = !ui.q;
  $('about').hidden = $('edit').hidden = ui.tab !== 2;
  $('edit').textContent = edit ? 'Done' : 'Edit list';
  $('edit').setAttribute('aria-pressed', edit);
  const secs = sections(), shown = secs.length ? secs.reduce((t, s) => t + s.items.length, 0) : $('list').querySelectorAll('.al').length;
  $('sum').textContent = secs.length ? `${plural(shown, 'album')} in ${plural(secs.length, 'genre')}` : plural(shown, 'album');
  $('all').hidden = !secs.length;
  $('all').textContent = allOpen() ? 'Collapse all' : 'Expand all';
  slide();
}

function draw(enter) {
  covers.disconnect();
  $('sort').options[0].textContent = ui.tab === 1 ? 'Recently listened' : 'By genre';
  const v = visible(), list = $('list');
  if (!v.length) {
    const filtered = ui.q || ui.genre || (ui.tab === 0 && ui.who !== 'new') || (ui.tab === 2 && ui.cul);
    const p = el('p', 'none', filtered ? 'Nothing here matches. Try clearing the search or filters.'
      : ui.tab === 1 ? 'Tap the circle on an album once you’ve heard it, and it shows up here.'
      : 'All done here. Try a different filter or view for more.');
    list.replaceChildren(p);
  } else if (grouped()) {
    list.replaceChildren(...genres.map(g => [g, v.filter(x => x.g === g)]).filter(p => p[1].length).map(p => section(...p)));
  } else {
    const grid = el('div', 'grid'); grid.append(...v.map(tile)); list.replaceChildren(grid);
  }
  if (enter) rise([...(list.querySelector(':scope > .grid') || list).children]);
  chrome();
}
function redraw() { const y = scrollY; draw(); scrollTo(0, y); }
// after a filter change, go back to the start of the list if it has scrolled past
function restart(enter) {
  draw(enter);
  const bar = innerWidth >= 860 ? document.querySelector('.controls').offsetHeight : document.querySelector('.views').offsetHeight + document.querySelector('.filters').offsetHeight;
  const y = $('panel').getBoundingClientRect().top + scrollY - bar;
  if (scrollY > y) scrollTo(0, y);
}
function slide() {
  const b = $('t' + ui.tab), t = $('thumb');
  t.style.width = b.offsetWidth + 'px'; t.style.transform = `translateX(${b.offsetLeft}px)`;
  if (!t.classList.contains('on')) requestAnimationFrame(() => t.classList.add('on'));
}

/* ---------- actions ---------- */
const put = (key, v) => { if (v) done[key] = v; else delete done[key]; };

function toast(msg, undo) {
  $('toast').firstElementChild.textContent = msg;
  $('undo').hidden = !undo; $('toast').classList.toggle('plain', !undo);
  $('toast').hidden = false; $('toast').classList.remove('out');
  clearTimeout(toastTimer); toastTimer = setTimeout(hideToast, 5000);
}
function hideToast() {
  last = null; clearTimeout(toastTimer);
  $('toast').classList.add('out');
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, calm.matches ? 0 : MID);
}

function check(btn, byKeyboard) {
  const box = btn.closest('.al'), i = box.dataset.i, on = !done[i];
  if (box.classList.contains('go')) return;
  last = { i, at: done[i] || 0 };
  put(i, on ? Date.now() : 0); save('al-done', done);
  btn.setAttribute('aria-pressed', on);
  box.classList.add('go');
  setTimeout(() => {
    if (!box.isConnected) return;
    const s = box.closest('section'), rest = [...box.parentElement.children].filter(e => !e.classList.contains('go') || e === box);
    const near = rest[rest.indexOf(box) + 1] || rest[rest.indexOf(box) - 1];
    glide([...box.parentElement.children, ...sections().filter(x => x !== s)], () => {
      box.remove();
      if (s) {
        s.items = s.items.filter(x => x.i !== i);
        s.querySelector('.gh span').textContent = s.items.length;
        if (!s.items.length) s.remove();
      }
      if ($('list').querySelector('.al, section')) chrome(); else draw(true);
    });
    if (byKeyboard) (near ? near.querySelector('.ck') : $('panel')).focus();
  }, calm.matches ? 0 : SLOW + 60);
  toast((on ? 'Listened: ' : 'Back to To listen: ') + byId[i].t, true);
}

function tag(btn) {
  const x = byId[btn.closest('.al').dataset.i], add = !cul(x);
  // an edit covers every album by the artist; it is only stored where it differs from the built-in list
  for (const z of albums) if (z.a === x.a) put('t' + z.i, add ? (z.c ? 0 : 1) : (z.c ? 2 : 0));
  save('al-done', done);
  for (const b of $('list').querySelectorAll('.al')) { const z = byId[b.dataset.i]; if (z.a === x.a) label(b.querySelector('.tag'), z); }
  chrome();
}

$('list').addEventListener('click', e => {
  const head = e.target.closest('.gh'), ck = e.target.closest('.ck'), tg = e.target.closest('.tag');
  if (head) {
    const s = head.closest('section'), open = !isOpen(s.dataset.g);
    remember(s.dataset.g, open); saveUi(); show(s, open, true); chrome();
  } else if (ck) check(ck, e.detail === 0);
  else if (tg) tag(tg);
});
$('all').onclick = () => {
  const open = !allOpen();
  for (const s of sections()) { remember(s.dataset.g, open); show(s, open); if (open) rise([...s.lastChild.children]); }
  saveUi(); chrome();
};
$('undo').onclick = () => {
  if (!last) return;
  const { i, at } = last;
  put(i, at); save('al-done', done); hideToast(); redraw();
  const back = $('list').querySelector(`.al[data-i="${i}"]`);
  if (back) rise([back]);
  $('panel').focus({ preventScroll: true });
};
$('edit').onclick = () => { edit = !edit; redraw(); };

for (const t of [0, 1, 2]) $('t' + t).onclick = () => { ui.tab = t; edit = false; saveUi(); draw(true); scrollTo(0, 0); };
document.querySelector('.track').addEventListener('keydown', e => {
  const order = [0, 2, 1], at = order.indexOf(ui.tab);
  const to = { ArrowRight: (at + 1) % 3, ArrowLeft: (at + 2) % 3, Home: 0, End: 2 }[e.key];
  if (to === undefined) return;
  e.preventDefault(); const b = $('t' + order[to]); b.click(); b.focus();
});

function search(v, now) {
  ui.q = v; closedInSearch = new Set(); saveUi(); $('q-clear').hidden = !v;
  clearTimeout(searchTimer);
  if (now) restart(true); else searchTimer = setTimeout(restart, 140);
}
$('q').oninput = () => search($('q').value);
$('q').onkeydown = e => { if (e.key === 'Enter') $('q').blur(); };
$('q-clear').onclick = () => { $('q').value = ''; search('', true); $('q').focus(); };

function pick(k, v) {
  ui[k] = v;
  if (k === 'sort' && v === 'mix') shuffle();
  if (k === 'genre' && v) { closedInSearch.delete(v); if (!ui.open.includes(v)) ui.open.push(v); }
  saveUi(); restart(true);
}
for (const k of ['who', 'cul', 'genre', 'sort']) $(k).onchange = () => pick(k, $(k).value);
document.querySelector('.filters').addEventListener('click', e => {
  if (!e.target.closest('.x')) return;
  const k = e.target.closest('.pick').dataset.k; pick(k, DEFAULTS[k]); $(k).focus({ preventScroll: true });
});

/* ---------- backup ---------- */
const menu = open => { $('menu').hidden = !open; $('menu-btn').setAttribute('aria-expanded', open); };
$('menu-btn').onclick = () => menu($('menu').hidden);
document.addEventListener('click', e => { if (!e.target.closest('.menu')) menu(false); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('menu').hidden) { menu(false); $('menu-btn').focus(); } });

$('export').onclick = () => {
  const d = new Date(), day = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-');
  const a = el('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(done, null, 1)], { type: 'application/json' }));
  a.download = `listenlater-${day}.json`;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  menu(false);
};
// a file picked from cloud storage may not be readable straight away, so try a few times
async function read(f) {
  for (let tries = 5; ; tries--) {
    try { return await f.text(); }
    catch (e) { if (!tries) throw e; await new Promise(r => setTimeout(r, 150)); }
  }
}
$('import').onclick = () => $('file').click();
$('file').onchange = async () => {
  const f = $('file').files[0]; $('file').value = ''; if (!f) return;
  menu(false);
  let text, data;
  try { text = await read(f); } catch { return toast('Couldn’t read that file. Please try again.'); }
  try { data = JSON.parse(text); } catch { /* handled below */ }
  if (!isObj(data)) return toast('That file isn’t a ListenLater! backup.');
  let known = 0, added = 0;
  for (const [key, v] of Object.entries(data)) {
    const isTag = key[0] === 't', id = isTag ? key.slice(1) : key;
    if (!Object.hasOwn(byId, id) || !(isTag ? v === 1 || v === 2 : Number.isFinite(v) && v > 0)) continue;
    known++;
    if (isTag) done[key] = v;
    else { if (!done[key]) added++; done[key] = Math.max(done[key] || 0, v); }
  }
  if (!known && Object.keys(data).length) return toast('That file isn’t a ListenLater! backup.');
  last = null; save('al-done', done); redraw();
  toast(added ? `Imported ${plural(added, 'checkmark')}.` : 'Backup imported. No new checkmarks.');
};

/* ---------- start ---------- */
// keep a second open tab in step
addEventListener('storage', e => { if (e.key === 'al-done' && albums.length) { done = load('al-done'); redraw(); } });
new ResizeObserver(() => { if (albums.length) slide(); }).observe(document.querySelector('.track'));
document.fonts?.addEventListener('loadingdone', () => { if (albums.length) slide(); });

async function start() {
  $('prog').textContent = 'Loading albums…'; $('list').replaceChildren();
  try {
    const r = await fetch('./albums.json'); if (!r.ok) throw new Error('HTTP ' + r.status);
    albums = await r.json();
  } catch {
    $('prog').textContent = 'Albums didn’t load';
    const p = el('div', 'none', 'Check your connection and try again.'), b = el('button', 'pill', 'Try again');
    b.type = 'button'; b.onclick = start; p.append(el('br'), b); $('list').replaceChildren(p); return;
  }
  for (const x of albums) { x.k = fold(`${x.t} ${x.a} ${x.y}`); x.ak = fold(x.a); }
  byId = Object.fromEntries(albums.map(x => [x.i, x]));
  genres = [...new Set(albums.map(x => x.g))];
  $('genre').append(...genres.map(g => { const o = el('option', '', g); o.value = g; return o; }));
  for (const k of ['who', 'cul', 'genre', 'sort']) if (![...$(k).options].some(o => o.value === ui[k])) ui[k] = DEFAULTS[k];
  $('q').value = ui.q;
  shuffle(); draw(true);
}
start();
})();
