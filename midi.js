/* Reads MIDI files and turns them into practice steps. */
const Midi = (() => {
  function parse(buffer) {
    const d = new DataView(buffer), u = new Uint8Array(buffer);
    const tag = p => String.fromCharCode(u[p], u[p + 1], u[p + 2], u[p + 3]);
    let base = 0;
    if (u.length > 20 && tag(0) === 'RIFF') while (base < u.length - 14 && tag(base) !== 'MThd') base++;
    if (u.length < 14 || tag(base) !== 'MThd') throw new Error('This is not a MIDI file.');
    const ppq = d.getUint16(base + 12);
    if (ppq & 0x8000 || !ppq) throw new Error('This MIDI file uses a time format the app cannot read.');
    let p = base + 8 + d.getUint32(base + 4), trk = 0;
    const parts = new Map(), tempos = [], meters = [];
    while (p + 8 <= u.length) {
      const id = tag(p), end = Math.min(u.length, p + 8 + d.getUint32(p + 4)); p += 8;
      if (id !== 'MTrk') { p = end; continue; }
      let t = 0, status = 0, name = ''; const prog = {}, open = {}, mine = [];
      const vlq = () => { let v = 0, b; do { b = u[p++]; v = v * 128 + (b & 127); } while (b & 128 && p < end); return v; };
      while (p < end) {
        t += vlq();
        if (u[p] & 128) status = u[p++];
        if (status === 0xff) {
          const type = u[p++], len = vlq();
          if (type === 3 && !name) name = new TextDecoder('latin1').decode(u.subarray(p, p + len)).replace(/[^\x20-\x7e\xa0-\xff]/g, '').trim();
          if (type === 0x51 && len === 3) tempos.push({ t, us: u[p] << 16 | u[p + 1] << 8 | u[p + 2] });
          if (type === 0x58) meters.push({ t, n: u[p] || 4, d: 2 ** u[p + 1] });
          p += len; if (type === 0x2f) break;
        } else if (status === 0xf0 || status === 0xf7) p += vlq();
        else {
          const k = status >> 4, ch = status & 15, a = u[p++], b = k === 12 || k === 13 ? 0 : u[p++];
          if (k === 12) prog[ch] = a;
          if (k === 9 && b || k === 8 || k === 9) {
            const key = ch * 128 + a, was = open[key];
            if (was) { was.dur = Math.max(1, t - was.t); delete open[key]; }
            if (k === 9 && b) {
              const n = { t, n: a, dur: ppq, v: b }; open[key] = n;
              const pk = trk + ':' + ch;
              if (!parts.has(pk)) { parts.set(pk, { ch, notes: [], prog: 0 }); mine.push(pk); }
              parts.get(pk).notes.push(n);
            }
          }
        }
      }
      for (const pk of mine) { parts.get(pk).name = name; parts.get(pk).prog = prog[parts.get(pk).ch] || 0; }
      p = end; trk++;
    }
    const list = [...parts.values()].filter(x => x.ch !== 9 && x.notes.length > 3).map((x, id) => {
      x.notes.sort((a, b) => a.t - b.t || a.n - b.n);
      const starts = new Set(x.notes.map(n => n.t)).size;
      return { ...x, id, avg: x.notes.reduce((s, n) => s + n.n, 0) / x.notes.length, chord: x.notes.length / starts, starts };
    });
    if (!list.length) throw new Error('There are no playable notes in this file.');
    tempos.sort((a, b) => a.t - b.t); meters.sort((a, b) => a.t - b.t);
    return { ppq, parts: list, tempos: tempos.length ? tempos : [{ t: 0, us: 5e5 }], meters: meters.length ? meters : [{ t: 0, n: 4, d: 4 }] };
  }

  const FAMILY = ['Piano', 'Bells', 'Organ', 'Guitar', 'Bass', 'Strings', 'Ensemble', 'Brass', 'Reed', 'Flute', 'Synth lead', 'Synth pad', 'Effects', 'World', 'Percussion', 'Sound effects'];
  const partLabel = x => (x.name ? x.name + ' · ' : '') + FAMILY[x.prog >> 3];

  /* Pick which parts the right and left hand play. */
  function guessHands(parts) {
    const max = Math.max(...parts.map(x => x.starts));
    const named = re => parts.filter(x => re.test(x.name || '') && x.starts > max * 0.1);
    const R = named(/right|\brh\b|r\.h|treble|upper|droite|rechts/i)[0], L = named(/left|\blh\b|l\.h|lower|gauche|links/i)[0];
    if (R && L && R !== L) return { right: R.id, left: L.id };
    const piano = parts.filter(x => x.prog < 8 && x.starts > max * 0.15).sort((a, b) => b.starts - a.starts);
    if (piano.length && piano.length === parts.filter(x => x.starts > max * 0.15).length) {
      if (piano.length === 1) return { right: piano[0].id, left: piano[0].id };
      const two = piano.slice(0, 2).sort((a, b) => b.avg - a.avg);
      return { right: two[0].id, left: two[1].id };
    }
    // a band arrangement: melody in the right hand, bass (or piano) in the left
    const score = x => (/vocal|voice|melod|lead|sing|gesang/i.test(x.name || '') ? 3 : 0) + (x.prog >> 3 === 4 ? -4 : 0)
      + (x.chord < 1.15 ? 1 : 0) + Math.min(1, x.starts / max) + (x.avg > 57 && x.avg < 82 ? 1 : 0) + (x.prog >= 88 ? -1 : 0);
    const mel = parts.slice().sort((a, b) => score(b) - score(a))[0];
    const rest = parts.filter(x => x !== mel && x.avg < mel.avg);
    const bass = rest.filter(x => x.prog >> 3 === 4 || /bass/i.test(x.name || '')).sort((a, b) => b.starts - a.starts)[0] || rest.sort((a, b) => a.avg - b.avg)[0];
    return { right: mel.id, left: bass ? bass.id : -1 };
  }

  /* song + chosen parts -> steps: [{t, dur, r:[notes], l:[notes]}] */
  function steps(song, { right, left, hands = 'both', easy = false }) {
    let R = [], L = [];
    if (right === left && right >= 0) {
      // one part holds both hands: split each moment at its widest gap, near middle C
      for (const g of group(song.parts[right].notes, song.ppq)) {
        const ns = g.sort((a, b) => a.n - b.n);
        let cut = ns.findIndex(n => n.n >= 60); if (cut < 0) cut = ns.length;
        if (cut > 0 && cut < ns.length) {
          let best = -1; for (let i = 1; i < ns.length; i++) { const gap = ns[i].n - ns[i - 1].n - Math.abs((ns[i].n + ns[i - 1].n) / 2 - 60) * 0.4; if (best < 0 || gap > best) { best = gap; cut = i; } }
        }
        L.push(...ns.slice(0, cut)); R.push(...ns.slice(cut));
      }
    } else { if (right >= 0) R = song.parts[right].notes; if (left >= 0) L = song.parts[left].notes; }
    if (hands === 'left' && L.length) R = []; else if (hands === 'right' && R.length) L = [];
    // too high or low for a comfortable, detectable reach: move by octaves
    const fit = (ns, lo, hi) => { if (!ns.length) return ns; const s = ns.map(n => n.n).sort((a, b) => a - b), m = s[s.length >> 1]; let o = 0; while (m + o < lo) o += 12; while (m + o > hi) o -= 12; return ns.map(n => { let k = n.n + o; while (k < 33) k += 12; while (k > 93) k -= 12; return { ...n, n: k }; }); };
    R = fit(R, 55, 84); L = fit(L, 36, 67);
    const all = [...R.map(n => ({ ...n, h: 'r' })), ...L.map(n => ({ ...n, h: 'l' }))].sort((a, b) => a.t - b.t);
    const out = [];
    for (const g of group(all, song.ppq)) {
      const pick = h => {
        let ns = [...new Set(g.filter(n => n.h === h).map(n => n.n))].sort((a, b) => a - b);
        if (easy) ns = h === 'r' ? ns.slice(-1) : ns.slice(0, 1);
        else if (h === 'r') { const top = ns[ns.length - 1]; ns = ns.filter(n => top - n <= 14).slice(-4); }
        else { const low = ns[0]; ns = ns.filter(n => n - low <= 16).slice(0, 4); }
        return ns;
      };
      const l = pick('l'), r = pick('r').filter(n => !l.includes(n));
      const d = h => { const x = g.filter(n => n.h === h); return x.length ? Math.max(...x.map(n => n.dur)) : 0; };
      out.push({ t: g[0].t, r, l, rd: d('r') / song.ppq, ld: d('l') / song.ppq });
    }
    // bar numbers
    let mi = 0, bar = 1, barT = 0;
    const len = m => song.ppq * 4 * m.n / m.d;
    for (const s of out) {
      for (;;) {
        const next = song.meters[mi + 1];
        if (next && next.t <= barT + 1 && next.t <= s.t) { mi++; continue; }
        const e = barT + len(song.meters[mi]);
        if (s.t + song.ppq / 12 >= e) { barT = e; bar++; } else break;
      }
      s.bar = bar; s.meter = song.meters[mi];
    }
    if (out.length) { const b0 = out[0].bar - 1; for (const s of out) s.bar -= b0; }
    return out;
  }
  function group(notes, ppq) {
    const out = [], tol = ppq / 9;
    for (const n of notes) { const g = out[out.length - 1]; if (g && n.t - g[0].t <= tol) g.push(n); else out.push([n]); }
    return out;
  }
  const seconds = (song, t) => { let s = 0, us = song.tempos[0].us, at = 0; for (const x of song.tempos) { if (x.t >= t) break; s += (x.t - at) / song.ppq * us / 1e6; at = x.t; us = x.us; } return s + (t - at) / song.ppq * us / 1e6; };

  /* Key guess, only used to choose between sharps and flats. */
  function usesFlats(steps) {
    const w = new Array(12).fill(0); for (const s of steps) for (const n of [...s.r, ...s.l]) w[n % 12]++;
    const maj = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88], min = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
    let best = -1, flat = false;
    const mean = a => a.reduce((x, y) => x + y) / 12, mw = mean(w);
    for (const [prof, isMin] of [[maj, 0], [min, 1]]) for (let k = 0; k < 12; k++) {
      let c = 0, v = 0; const mp = mean(prof);
      for (let i = 0; i < 12; i++) { const a = w[(i + k) % 12] - mw, b = prof[i] - mp; c += a * b; v += b * b; }
      c /= Math.sqrt(v); const major = isMin ? (k + 3) % 12 : k;
      if (c > best) { best = c; flat = [5, 10, 3, 8, 1].includes(major); }
    }
    return flat;
  }
  return { parse, steps, guessHands, partLabel, seconds, usesFlats };
})();
if (typeof module !== 'undefined') module.exports = Midi;
