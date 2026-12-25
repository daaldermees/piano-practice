'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('piano.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('piano.' + k, JSON.stringify(v)); return true; } catch { return false; } }
};
const SHARP = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const FLAT = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
let flats = false;
const letter = n => (flats ? FLAT : SHARP)[n % 12], oct = n => Math.floor(n / 12) - 1, full = n => letter(n) + oct(n);
const isBlack = n => [1, 3, 6, 8, 10].includes(n % 12);
const opt = Object.assign({ hands: 'both', easy: false, names: true, strict: false }, store.get('opt', {}));

/* ---------- library ---------- */
document.querySelector('.keystrip').innerHTML = [1, 2, 4, 5, 6, 8, 9, 11, 12, 13].map(i => `<i style="left:${i * 100 / 14}%"></i>`).join('');
function rollSVG(steps) {
  const s = steps.slice(0, 18), all = s.flatMap(x => [...x.r, ...x.l]), lo = Math.min(...all), hi = Math.max(...all), t0 = s[0].t, t1 = s.at(-1).t + 480;
  const bar = (n, t, d, c) => `<rect x="${(t - t0) / (t1 - t0) * 104}" y="${2 + (hi - n) / (hi - lo) * 32}" width="${Math.max(3, d * 480 / (t1 - t0) * 104 - 1.5)}" height="3.5" rx="1.5" fill="${c}"/>`;
  return `<svg viewBox="0 0 104 38" aria-hidden="true">${s.map(x => x.l.map(n => bar(n, x.t, x.ld, '#d9480f')).join('') + x.r.map(n => bar(n, x.t, x.rd, '#1f6bff')).join('')).join('')}</svg>`;
}
const LEVEL = ['', 'Easy', 'A bit harder', 'Harder'];
$('starter').innerHTML = SONGS.map(s => `<button class="song" data-id="${s.id}"><b>${esc(s.title)}</b><span>${esc(s.by)} · ${LEVEL[s.level]}</span>${rollSVG(Midi.steps(buildSong(s), { right: 0, left: 1 }))}</button>`).join('');
$('starter').onclick = e => { const b = e.target.closest('.song'); if (b) openStarter(b.dataset.id); };
function openStarter(id) { const s = SONGS.find(x => x.id === id); openSong({ key: 'b:' + id, title: s.title, song: buildSong(s), right: 0, left: 1 }); }

function showRecent() {
  const r = store.get('recent', []);
  $('recent').hidden = !r.length;
  $('recentList').innerHTML = r.map((x, i) => `<button class="song" data-i="${i}"><b>${esc(x.title)}</b><span>${x.pos ? `Stopped at ${Math.round(x.pos * 100)}%` : 'Start from the beginning'}</span></button>`).join('');
}
$('recentList').onclick = async e => {
  const b = e.target.closest('.song'); if (!b) return;
  const x = store.get('recent', [])[b.dataset.i];
  if (x.key.startsWith('b:')) return openStarter(x.key.slice(2));
  try {
    const buf = x.data ? Uint8Array.from(atob(x.data), c => c.charCodeAt(0)).buffer : await download(x.url);
    openFile(buf, x.title, x.key, x.url, x);
  } catch (err) { b.querySelector('span').textContent = 'Could not open this song: ' + err.message; }
};
function remember(patch) {
  let r = store.get('recent', []); const old = r.find(x => x.key === cur.key) || {};
  r = [{ ...old, key: cur.key, title: cur.title, url: cur.url, data: cur.data, right: cur.right, left: cur.left, ...patch }, ...r.filter(x => x.key !== cur.key)].slice(0, 12);
  while (!store.set('recent', r) && r.length > 1) r.pop();
}

/* song search: BitMidi, a free public library of MIDI files */
const pretty = s => s.replace(/\.(midi?|kar)$/i, '').replace(/[_]+/g, ' ').replace(/([a-z])-(?=[A-Za-z])/g, '$1 ').replace(/\s+/g, ' ').trim();
const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
let searchNo = 0;
$('search').onsubmit = async e => {
  e.preventDefault(); $('q').blur();
  const q = $('q').value.trim(), no = ++searchNo; if (!q) { $('results').hidden = true; return; }
  $('results').hidden = false; $('resTitle').textContent = 'Searching…'; $('resList').innerHTML = '';
  const words = plain(q).split(' ');
  const own = SONGS.filter(s => words.every(w => plain(s.title + ' ' + s.by).includes(w)));
  let found = [], failed = false;
  try {
    const pages = await Promise.all([0, 1].map(p => fetch(`https://bitmidi.com/api/midi/search?page=${p}&q=${encodeURIComponent(q)}`).then(r => { if (!r.ok) throw new Error(); return r.json(); }).catch(err => { if (p) return { result: { results: [] } }; throw err; })));
    found = pages.flatMap(p => p.result.results);
  } catch { failed = true; }
  if (no !== searchNo) return;
  const seen = new Set();
  const score = x => { const n = plain(pretty(x.name)), l = ` ${n} `; return words.filter(w => l.includes(` ${w} `)).length * 3 + words.filter(w => l.includes(w)).length + (n.replace(/ /g, '').includes(words.join('')) ? 6 : 0) + Math.min(2, Math.log10(1 + (x.plays || 0)) / 3); };
  found = found.filter(x => !seen.has(x.id) && seen.add(x.id)).map(x => ({ ...x, s: score(x) })).sort((a, b) => b.s - a.s);
  const good = found.filter(x => { const n = plain(pretty(x.name)); return words.every(w => ` ${n} `.includes(` ${w} `)) || n.replace(/ /g, '').includes(words.join('')); });
  const list = (good.length ? good : found).slice(0, 20);
  $('resTitle').textContent = failed ? 'Song search is not reachable' : own.length + list.length ? (good.length || own.length ? `Found for “${q}”` : `No exact match for “${q}”. Closest songs:`) : `Nothing found for “${q}”`;
  $('resList').innerHTML = own.map(s => `<button class="song" data-id="${s.id}"><b>${esc(s.title)}</b><span>${esc(s.by)} · Starter song</span></button>`).join('')
    + list.map(x => `<button class="song" data-url="${esc(x.downloadUrl)}" data-title="${esc(pretty(x.name))}"><b>${esc(pretty(x.name))}</b><span>${(x.plays || 0).toLocaleString()} plays on BitMidi</span></button>`).join('')
    + `<p class="note">${failed ? 'Check your internet connection and try again. The starter songs still work.' : 'Results come from BitMidi, where people upload their own versions, so quality differs. If one sounds wrong, try another.'}</p><p class="note">Not there? <a href="https://www.google.com/search?q=${encodeURIComponent(q + ' piano midi file')}" target="_blank" rel="noopener">Look for a MIDI file on the web</a>, then open it with “Open MIDI file” below.</p>`;
};
$('resList').onclick = async e => {
  const b = e.target.closest('.song'); if (!b) return;
  if (b.dataset.id) return openStarter(b.dataset.id);
  const info = b.querySelector('span'); info.textContent = 'Opening…';
  try { const url = 'https://bitmidi.com' + b.dataset.url; openFile(await download(url), b.dataset.title, url, url); }
  catch (err) { info.textContent = 'Could not open this one: ' + err.message; }
};
async function download(url) {
  if (!/^https:\/\/bitmidi\.com\/uploads\//.test(url)) throw new Error('unknown address');
  const r = await fetch(url); if (!r.ok) throw new Error('the download failed'); return r.arrayBuffer();
}
$('file').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { openFile(await f.arrayBuffer(), pretty(f.name), 'f:' + f.name + f.size); }
  catch (err) { $('results').hidden = false; $('resTitle').textContent = 'Could not open ' + f.name; $('resList').innerHTML = `<p class="note">${esc(err.message)}</p>`; $('results').scrollIntoView(); }
};
function openFile(buf, title, key, url, saved) {
  const song = Midi.parse(buf), g = Midi.guessHands(song.parts);
  const ok = i => i === -1 || song.parts[i];
  if (saved && ok(saved.right) && ok(saved.left)) { g.right = saved.right; g.left = saved.left; }
  let data; if (buf.byteLength < 250000) { let s = ''; for (const b of new Uint8Array(buf)) s += String.fromCharCode(b); data = btoa(s); }
  openSong({ key, title, song, url, data, ...g });
}

/* ---------- practice ---------- */
let cur = null, steps = [], k = 0, got = new Set(), missed = new Set(), xs = [], view = null, lenient = 0, firstHit = 0;
const need = () => steps[k] ? [...steps[k].l, ...steps[k].r] : [];
function openSong(s) {
  cur = s; $('title').textContent = s.title;
  $('library').hidden = true; $('practice').hidden = false;
  if (!history.state?.practice) history.pushState({ practice: 1 }, '');
  $('partsBox').hidden = s.song.parts.length < 2 || s.key.startsWith('b:');
  const o = s.song.parts.map(x => `<option value="${x.id}">${esc(Midi.partLabel(x))} (${x.notes.length} notes)</option>`).join('');
  $('pR').innerHTML = o + '<option value="-1">Nothing</option>'; $('pL').innerHTML = o + '<option value="-1">Nothing</option>';
  $('pR').value = s.right; $('pL').value = s.left;
  const old = store.get('recent', []).find(x => x.key === s.key);
  build(old?.pos || 0); startMic(); wake();
}
function build(pos) {
  steps = Midi.steps(cur.song, { right: cur.right, left: cur.left, hands: opt.hands, easy: opt.easy });
  if (!steps.length) { cur.right = cur.song.parts[0].id; $('pR').value = cur.right; steps = Midi.steps(cur.song, { right: cur.right, left: -1 }); }
  flats = Midi.usesFlats(steps); missed.clear();
  $('seek').max = steps.length - 1;
  layoutSheet(); layoutBoards();
  go(Math.min(steps.length - 1, Math.floor(pos * steps.length)));
}
function go(i) {
  k = Math.max(0, Math.min(steps.length, i)); got = new Set(); clearTimeout(lenient);
  if (k < steps.length) { listenFor(); draw(); }
}
function save() { if (cur && steps.length) remember({ pos: k >= steps.length ? 0 : k / steps.length }); }
function say(t, bad) { $('msg').textContent = t; $('msg').className = bad ? 'bad' : ''; }

function draw() {
  const s = steps[k], n = need();
  $('seek').value = k; $('seek').style.setProperty('--p', k / Math.max(1, steps.length - 1) * 100 + '%');
  $('where').textContent = `Bar ${s.bar} of ${steps.at(-1).bar}`;
  drawChips(); drawSheet(); drawBoards(); drawMap(n);
}
function drawChips() {
  const s = steps[k], set = (a, h) => a.length ? `<em style="--c:var(--${h})">${h === 'left' ? 'Left' : 'Right'}</em>` + a.map(n => `<span class="chip${got.has(n) ? ' got' : ''}" style="--c:var(--${h})">${got.has(n) && !opt.names ? '✓' : opt.names ? letter(n) + `<sub>${oct(n)}</sub>` : '?'}</span>`).join('') : '';
  $('chips').innerHTML = set(s.l, 'left') + set(s.r, 'right'); $('chips').className = need().length > 3 ? 'many' : '';
}

/* a note was heard (microphone), received (MIDI) or tapped (screen) */
function hit(n, exact) {
  if (demo || k >= steps.length) return;
  const want = need();
  if (!want.includes(n)) { if (exact) wrong(n); return; }
  if (got.has(n)) return;
  if (!got.size) firstHit = Date.now();
  got.add(n); say(want.length > got.size ? 'Good. Now the rest of the notes.' : '');
  if (got.size === want.length) return next();
  drawChips(); drawBoards(); drawSheet();
  if (!opt.strict && !exact && want.length >= 3 && got.size >= want.length - 1) { const at = k; clearTimeout(lenient); lenient = setTimeout(() => { if (k === at && got.size >= want.length - 1) next(); }, 350); }
}
function wrong(n) {
  clearTimeout(lenient);
  if (demo || k >= steps.length) return; missed.add(k);
  const left = need().filter(x => !got.has(x)), twin = left.find(x => x % 12 === n % 12);
  const near = left.slice().sort((a, b) => Math.abs(a - n) - Math.abs(b - n))[0];
  const name = opt.names ? full(n) : 'That';
  say(twin !== undefined ? `Right note, wrong octave. Go ${twin > n ? 'higher' : 'lower'}.` : opt.names ? `You played ${name}. Go ${near > n ? 'higher' : 'lower'}, to ${full(near)}.` : `Not that one. Go ${near > n ? 'higher' : 'lower'}.`, true);
  flash(n, 'bad');
}
function next() {
  clearTimeout(lenient);
  const done = need(); say('');
  k++; got = new Set();
  if (k >= steps.length) { finish(); done.forEach(n => flash(n, 'flash')); return; }
  listenFor(); draw(); done.forEach(n => flash(n, 'flash'));
  if (k % 8 === 0) save();
}
function finish() {
  $('seek').value = steps.length; $('seek').style.setProperty('--p', '100%'); save();
  const clean = steps.length - missed.size;
  $('score').textContent = missed.size ? `${clean} of ${steps.length} steps right the first time.` : 'No wrong notes at all.';
  $('done').showModal();
}

/* ---------- keyboards ---------- */
const whiteIdx = n => Math.floor(n / 12) * 7 + [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6][n % 12];
const whiteNote = w => Math.floor(w / 7) * 12 + [0, 2, 4, 5, 7, 9, 11][((w % 7) + 7) % 7];
let boards = [];
function layoutBoards() {
  boards = [['left', 'l'], ['right', 'r']].filter(([, h]) => steps.some(s => s[h].length)).map(([hand, h]) => {
    const all = steps.flatMap(s => s[h].map(whiteIdx)), lo = Math.min(...all), hi = Math.max(...all);
    const el = document.createElement('div'); el.className = 'board'; el.style.setProperty('--c', `var(--${hand})`);
    const span = hi - lo + 1, count = span <= 10 ? 10 : span <= 12 ? 12 : 15;
    const b = { hand, h, el, count, start: null, fixed: span <= count ? lo - Math.floor((count - span) / 2) : null, keys: new Map() };
    el.onpointerdown = e => { const key = e.target.closest('.k'); if (key) { const n = +key.dataset.n; beep(n, 0.5); quietUntil = performance.now() + 700; hit(n, true); } };
    return b;
  });
  $('boards').replaceChildren(...boards.map(b => b.el)); $('boards').className = boards.length === 1 ? 'one' : '';
}
function aim(b) {
  if (b.fixed !== null) return b.fixed;
  const now = steps[k][b.h].map(whiteIdx);
  if (!now.length) return b.start ?? whiteIdx(Math.min(...(steps.slice(k).find(s => s[b.h].length)?.[b.h] || [60]))) - 3;
  const lo = Math.min(...now), hi = Math.max(...now);
  if (b.start !== null && lo >= b.start && hi < b.start + b.count) return b.start;
  // move the view so that it also covers as many of the coming notes as possible
  let L = lo, H = hi;
  for (const s of steps.slice(k + 1, k + 40)) { const w = s[b.h].map(whiteIdx); if (!w.length) continue; const l = Math.min(L, ...w), h = Math.max(H, ...w); if (h - l >= b.count) break; L = l; H = h; }
  return L - Math.floor((b.count - (H - L + 1)) / 2);
}
function drawBoards() {
  for (const b of boards) {
    const st = aim(b);
    if (st !== b.start) {
      b.start = st; b.keys.clear(); const w = 100 / b.count; let html = `<span>${b.hand === 'left' ? 'Left hand' : 'Right hand'}</span>`;
      for (let i = 0; i < b.count; i++) html += `<button tabindex="-1" class="k w" data-n="${whiteNote(st + i)}" style="left:${i * w}%;width:${w}%"></button>`;
      for (let i = 0; i <= b.count; i++) { const n = whiteNote(st + i) - 1; if (isBlack(n) && i > 0 && i < b.count) html += `<button tabindex="-1" class="k b" data-n="${n}" style="left:${i * w - w * .32}%;width:${w * .64}%"></button>`; }
      b.el.innerHTML = html; b.el.querySelectorAll('.k').forEach(e => { b.keys.set(+e.dataset.n, e); e.setAttribute('aria-label', full(+e.dataset.n)); });
    }
    for (const [n, e] of b.keys) {
      const t = steps[k][b.h].includes(n), g = t && got.has(n);
      e.classList.toggle('t', t); e.classList.toggle('got', g);
      e.innerHTML = g ? '✓' : t && opt.names ? letter(n) : n % 12 === 0 ? `<small>C${oct(n)}</small>` : '';
    }
  }
}
function flash(n, cls) { for (const b of boards) { const e = b.keys.get(n); if (e) { e.classList.remove('flash', 'bad'); void e.offsetWidth; e.classList.add(cls); setTimeout(() => e.classList.remove(cls), cls === 'bad' ? 800 : 450); } } }
function drawMap(now) {
  // the whole 88-key piano, to find the right place for each hand
  const W = 52, x = n => whiteIdx(n) - whiteIdx(21) + (isBlack(n) ? 1 : .5);
  let h = `<svg viewBox="0 0 ${W} 4" preserveAspectRatio="none"><rect width="${W}" height="4" fill="#8b91a0"/>`;
  for (const b of boards) h += `<rect x="${b.start - whiteIdx(21)}" y="0" width="${b.count}" height="4" fill="#fff"/>`;
  for (let n = 22; n < 108; n++) if (isBlack(n)) h += `<rect x="${x(n) - .3}" width=".6" height="2.3" fill="#14161b"/>`;
  for (const n of now) h += `<rect x="${x(n) - .55}" width="1.1" height="4" fill="${steps[k].l.includes(n) ? '#ff6a2b' : '#1f6bff'}"/>`;
  $('map').innerHTML = h + '</svg>';
}

/* ---------- sheet music ---------- */
const G = 10; // distance between staff lines
let sh = null;
const LET = { C: 0, D: 1, E: 2, F: 3, G: 4, A: 5, B: 6 };
const dia = n => { const l = letter(n); return oct(n) * 7 + LET[l[0]]; };
function layoutSheet() {
  const staves = [];
  for (const h of ['r', 'l']) {
    const ns = steps.flatMap(s => s[h]); if (!ns.length) continue;
    const m = ns.slice().sort((a, b) => a - b)[ns.length >> 1], treble = h === 'r' ? m >= 55 : m >= 62;
    const bottom = treble ? 30 : 18, d = ns.map(dia); // E4 / G2 on the bottom line
    staves.push({ h, treble, bottom, up: Math.max(1.7, (Math.max(...d) - bottom - 8) / 2 + 1) * G, down: Math.max(1.3, (bottom - Math.min(...d)) / 2 + 1) * G });
  }
  let y = 12;
  for (const s of staves) { y += s.up; s.top = y; s.y0 = y + 4 * G; y = s.y0 + s.down; }
  xs = []; let x = 0;
  steps.forEach((s, i) => {
    const p = steps[i - 1];
    if (p) { const beats = (s.t - p.t) / cur.song.ppq; x += 40 + Math.min(56, beats * 16) + (s.bar !== p.bar ? 14 : 0); }
    if ([...s.r, ...s.l].some(n => letter(n).length > 1)) x += 8;
    xs.push(x);
  });
  sh = { staves, height: y + 4 };
  $('sheet').innerHTML = '<svg><g class="all"><g class="band"></g><g class="run"></g><g class="fix"></g></g></svg>';
  sh.svg = $('sheet').firstChild; sizeSheet();
}
function sizeSheet() {
  if (!sh) return;
  const w = $('sheet').clientWidth, h = $('sheet').clientHeight, sc = Math.min(1.5, h / sh.height); if (!w || !h) return;
  sh.now = Math.max(92, w / sc * .3); sh.w = w / sc;
  sh.svg.querySelector('.all').setAttribute('transform', `translate(0 ${Math.max(0, (h - sh.height * sc) / 2)}) scale(${sc})`);
  const S = sh.staves, a = S[0].top, z = S.at(-1).y0;
  sh.svg.querySelector('.band').innerHTML = `<rect x="${sh.now - 21}" y="2" width="42" height="${sh.height - 4}" rx="9" fill="#ffe27a"/>` + S.map(s => [0, 1, 2, 3, 4].map(i => `<path d="M0 ${s.top + i * G}H${sh.w}" stroke="#4a4f5c" stroke-width="1"/>`).join('')).join('');
  sh.svg.querySelector('.fix').innerHTML = `<rect x="0" y="0" width="38" height="${sh.height}" fill="#fff"/>` + S.map(s => [0, 1, 2, 3, 4].map(i => `<path d="M6 ${s.top + i * G}H38" stroke="#4a4f5c"/>`).join('') + `<text class="m" x="8" y="${s.treble ? s.top + 3 * G : s.top + G}" font-size="${G * 4}">${s.treble ? '\u{1D11E}' : '\u{1D122}'}</text>`).join('') + `<path d="M6 ${a}V${z}" stroke="#14161b" stroke-width="2"/>`;
  drawSheet();
}
function drawSheet() {
  if (!sh?.now || !steps[k]) return;
  const S = sh.staves, a = S[0].top, z = S.at(-1).y0; let o = '';
  for (let i = Math.max(0, k - 6); i < Math.min(steps.length, k + 18); i++) {
    const s = steps[i], x = xs[i], p = steps[i - 1];
    if (!p || p.bar !== s.bar) { const bx = x - 25; if (p) o += `<path d="M${bx} ${a}V${z}" stroke="#14161b" stroke-width="1.3"/>`; o += `<text class="bn" x="${bx + 3}" y="${a - 5}">${s.bar}</text>`; }
    for (const st of S) {
      const ns = s[st.h]; if (!ns.length) continue;
      const beats = st.h === 'r' ? s.rd : s.ld, col0 = i < k ? '#0a9f5b' : i === k ? (st.h === 'r' ? '#1f6bff' : '#d9480f') : '#14161b';
      const Y = n => st.y0 - (dia(n) - st.bottom) * G / 2, ys = ns.map(Y), mid = st.top + 2 * G;
      const up = (Math.min(...ys) + Math.max(...ys)) / 2 >= mid, open = beats >= 1.7, whole = beats >= 3.5;
      let last = null, side = false;
      ns.forEach((n, j) => {
        const y = ys[j], c = i === k && got.has(n) ? '#0a9f5b' : col0;
        side = last !== null && last - y <= G / 2 + .1 && !side; last = y; const nx = x + (side ? 12 : 0);
        for (let l = st.y0 + G; l <= y + .1; l += G) o += `<path d="M${nx - 10} ${l}h20" stroke="#4a4f5c"/>`;
        for (let l = st.top - G; l >= y - .1; l -= G) o += `<path d="M${nx - 10} ${l}h20" stroke="#4a4f5c"/>`;
        o += `<ellipse cx="${nx}" cy="${y}" rx="6.4" ry="4.6" transform="rotate(-20 ${nx} ${y})" fill="${open ? '#fff' : c}" stroke="${c}" stroke-width="${open ? 2.4 : 1}"/>`;
        const acc = letter(n)[1]; if (acc) o += `<text class="m" x="${x - 19}" y="${y + (acc === '♯' ? 5 : 4)}" font-size="21" fill="${c}">${acc}</text>`;
        if ([.75, 1.5, 3].some(d => Math.abs(beats - d) < .08)) o += `<circle cx="${nx + 11}" cy="${y - 2.5}" r="1.9" fill="${c}"/>`;
      });
      if (!whole) {
        const sx = x + (up ? 6 : -6), tip = up ? Math.min(...ys) - 31 : Math.max(...ys) + 31, base = up ? Math.max(...ys) : Math.min(...ys), dir = up ? 1 : -1;
        o += `<path d="M${sx} ${base}V${tip}" stroke="${col0}" stroke-width="1.6"/>`;
        const fl = beats < .3 ? 2 : beats < .8 ? 1 : 0;
        for (let f = 0; f < fl; f++) o += `<path d="M${sx} ${tip + f * 8 * dir}q2 ${7 * dir} 7 ${10 * dir}q3 ${4 * dir} 0 ${9 * dir}" fill="none" stroke="${col0}" stroke-width="2"/>`;
      }
    }
  }
  const run = sh.svg.querySelector('.run'); run.innerHTML = o; run.style.transform = `translateX(${sh.now - xs[k]}px)`;
}
new ResizeObserver(sizeSheet).observe($('sheet'));

/* ---------- listening ---------- */
let ctx = null, stream = null, analyser = null, worker = null, timer = 0, busy = false, stepNo = 0, quietUntil = 0, buf = null, midiOn = false, micWanted = false;
const audio = () => { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); return ctx; };
function micState(text, off) { $('micText').textContent = text; $('mic').classList.toggle('off', !!off); if (off) $('level').style.transform = 'scaleX(0)'; }
async function startMic() {
  if (midiOn) return; micWanted = true; audio();
  if (stream) return;
  if (!navigator.mediaDevices?.getUserMedia) { micState('No microphone', true); say('The microphone only works on an https address. You can still tap the keys.', true); return; }
  try {
    micState('Starting…');
    const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    if (!micWanted || stream) { s.getTracks().forEach(t => t.stop()); return; }
    stream = s;
    listenTo(ctx.createMediaStreamSource(s));
    s.getTracks()[0].onended = () => { stopMic(); micState('Mic off', true); };
    micState('Listening');
  } catch (e) {
    micState('Mic off', true);
    say(e.name === 'NotAllowedError' ? 'Allow the microphone for this site, then tap “Mic off”. You can also tap the keys.' : 'No microphone found. You can still tap the keys.', true);
  }
}
function listenTo(source) {
  const size = ctx.sampleRate > 60000 ? 16384 : 8192;
  analyser = ctx.createAnalyser(); analyser.fftSize = size; source.connect(analyser);
  if (!worker) {
    worker = new Worker('worker.js'); worker.onmessage = heard;
    worker.onerror = () => { busy = false; micState('Mic error', true); };
    worker.postMessage({ type: 'init', rate: ctx.sampleRate, size });
  }
  buf = new Float32Array(size); busy = false; listenFor();
  clearInterval(timer);
  timer = setInterval(() => {
    if (busy || !analyser || demo || performance.now() < quietUntil || !buf.length) return;
    analyser.getFloatTimeDomainData(buf); busy = true;
    worker.postMessage({ type: 'audio', buf, t: ctx.currentTime, step: stepNo }, [buf.buffer]);
  }, 40);
}
function heard({ data: r }) {
  busy = false; buf = r.buf;
  $('level').style.transform = `scaleX(${Math.min(1, Math.max(0, Math.log10(r.level / .0006) / 2.2))})`;
  if (r.step !== stepNo || demo || $('done').open || $('opts').open) return;
  if (r.wrong !== null) wrong(r.wrong);
  for (const n of r.hits) { if (r.step !== stepNo) break; hit(n, false); }
}
function listenFor() { stepNo++; if (worker) worker.postMessage({ type: 'expect', notes: need() }); }
function stopMic() { clearInterval(timer); stream?.getTracks().forEach(t => t.stop()); stream = null; analyser?.disconnect(); analyser = null; }
$('mic').onclick = () => { if (midiOn) return; if (stream) { micWanted = false; stopMic(); micState('Mic off', true); } else startMic(); };

async function connectMidi() {
  if (!navigator.requestMIDIAccess) { $('midiMsg').textContent = 'This browser cannot connect to a piano. Use Chrome on Android.'; return; }
  try {
    const acc = await navigator.requestMIDIAccess();
    const wire = () => {
      const ins = [...acc.inputs.values()].filter(i => i.state === 'connected');
      ins.forEach(i => { i.onmidimessage = m => { const [s, n, v] = m.data; if ((s & 240) === 144 && v && !$('done').open && !$('opts').open) hit(n, true); }; });
      const was = midiOn; midiOn = ins.length > 0;
      $('midiMsg').textContent = midiOn ? 'Connected to ' + ins.map(i => i.name).join(', ') + '. The microphone is off.' : 'No piano found. Plug it in and switch it on; it connects by itself.';
      if (midiOn) { stopMic(); micState('Piano connected'); } else if (was && !$('practice').hidden) startMic();
    };
    acc.onstatechange = wire; wire();
  } catch { $('midiMsg').textContent = 'The browser did not allow the connection.'; }
}
$('midi').onclick = connectMidi;

/* ---------- playing sound ---------- */
let demo = null;
function beep(n, len, at = 0) {
  const c = audio(), t = c.currentTime + at, f = 440 * 2 ** ((n - 69) / 12), g = c.createGain();
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.2, t + .006); g.gain.exponentialRampToValueAtTime(.05, t + .5); g.gain.exponentialRampToValueAtTime(.0005, t + Math.max(.3, len) + .35); g.connect(c.destination);
  [[1, 1], [2, .45], [3, .2], [4, .1]].forEach(([h, a]) => { const o = c.createOscillator(), q = c.createGain(); o.frequency.value = f * h; q.gain.value = a; o.connect(q).connect(g); o.start(t); o.stop(t + Math.max(.3, len) + .4); });
}
function startDemo() {
  const from = k; demo = { from }; $('hear').textContent = 'Stop'; $('hear').classList.add('on'); say('Listen. Your turn when it stops.');
  const play = () => {
    if (!demo) return;
    const s = steps[k]; [...s.l, ...s.r].forEach(n => beep(n, (s.l.includes(n) ? s.ld : s.rd) * .5)); draw();
    if (k + 1 >= steps.length || k - from >= 60) { demo.timer = setTimeout(stopDemo, 1200); return; }
    const wait = Math.min(4, (Midi.seconds(cur.song, steps[k + 1].t) - Midi.seconds(cur.song, s.t)) * 1.25);
    demo.timer = setTimeout(() => { if (demo) { k++; got.clear(); play(); } }, wait * 1000);
  };
  play();
}
function stopDemo() {
  if (!demo) return; clearTimeout(demo.timer); const f = demo.from; demo = null; $('hear').textContent = 'Hear it'; $('hear').classList.remove('on');
  quietUntil = performance.now() + 900; say('Your turn.'); go(f); setTimeout(() => { if (k === f && !got.size) listenFor(); }, 1000);
}

/* ---------- controls ---------- */
$('hear').onclick = () => demo ? stopDemo() : startDemo();
$('restart').onclick = () => { stopDemo(); missed.clear(); say(''); go(0); };
$('prev').onclick = () => { stopDemo(); say(''); go(k - 1); };
$('skip').onclick = () => { stopDemo(); say(''); if (k < steps.length - 1) go(k + 1); };
$('seek').oninput = e => { stopDemo(); say(''); go(+e.target.value); };
$('back').onclick = () => history.back();
window.onpopstate = () => { if (!$('practice').hidden) leave(); };
function leave() {
  stopDemo(); save(); micWanted = false; stopMic(); $('opts').close(); $('done').close(); lock?.release?.().catch(() => { }); lock = null;
  $('practice').hidden = true; $('library').hidden = false; cur = null; showRecent();
}
function showOpts() { document.querySelectorAll('.seg').forEach(g => [...g.children].forEach(b => b.setAttribute('aria-pressed', String(opt[g.dataset.opt]) === b.value))); }
document.querySelectorAll('.seg').forEach(g => g.onclick = e => {
  const v = e.target.value; if (!v) return; const o = g.dataset.opt;
  opt[o] = v === 'true' ? true : v === 'false' ? false : v; store.set('opt', opt); showOpts();
  if (o === 'hands' || o === 'easy') build(k / steps.length); else if (steps[k]) draw();
});
$('options').onclick = () => { stopDemo(); showOpts(); $('opts').showModal(); };
$('closeOpts').onclick = () => $('opts').close();
$('opts').onclose = () => { if (cur) { say(''); listenFor(); } };
$('pR').onchange = $('pL').onchange = () => { cur.right = +$('pR').value; cur.left = +$('pL').value; build(k / steps.length); save(); };
$('again').onclick = () => { $('done').close(); missed.clear(); go(0); };
$('other').onclick = () => { $('done').close(); history.back(); };
$('done').addEventListener('cancel', () => { missed.clear(); go(0); });

let lock = null;
async function wake() { try { lock = await navigator.wakeLock?.request('screen'); } catch { } }
document.addEventListener('visibilitychange', () => {
  if (!cur) return;
  if (document.hidden) { stopDemo(); save(); stopMic(); } else { wake(); if (micWanted && !midiOn) startMic(); }
});
if (history.state?.practice) history.replaceState(null, '');
showRecent();
