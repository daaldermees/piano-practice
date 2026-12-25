/* Works out which piano notes are sounding in a block of microphone audio.
   Each frame's spectrum is explained as a mix of 88 "piano note" templates,
   so chords can be separated and overtones are not mistaken for notes. */
(function (root) {
  const LO = 28, HI = 96;            // detectable range (E1..C7)
  const BIN_LO = 28, BIN_HI = 110, PER = 3; // log-frequency bins: 3 per semitone
  const NB = (BIN_HI - BIN_LO) * PER;
  const NN = HI - LO + 1;
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);

  function makeFFT(n) {
    const cos = new Float32Array(n / 2), sin = new Float32Array(n / 2);
    for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / n); sin[i] = Math.sin(2 * Math.PI * i / n); }
    const rev = new Uint32Array(n), bits = Math.log2(n);
    for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b); rev[i] = r; }
    const re = new Float32Array(n), im = new Float32Array(n), mag = new Float32Array(n / 2);
    return (x, win) => {
      for (let i = 0; i < n; i++) { re[rev[i]] = x[i] * win[i]; im[i] = 0; }
      for (let s = 2; s <= n; s <<= 1) {
        const h = s >> 1, step = n / s;
        for (let i = 0; i < n; i += s) for (let j = 0, k = 0; j < h; j++, k += step) {
          const a = i + j, b = a + h;
          const tr = re[b] * cos[k] + im[b] * sin[k], ti = im[b] * cos[k] - re[b] * sin[k];
          re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        }
      }
      for (let i = 0; i < n / 2; i++) mag[i] = Math.hypot(re[i], im[i]) * 4 / n;
      return mag;
    };
  }
  const hann = n => Float32Array.from({ length: n }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n));

  class Detector {
    constructor(sampleRate, size = 8192) {
      this.sr = sampleRate; this.size = size;
      this.fft = makeFFT(size); this.win = hann(size);
      this.sFFT = makeFFT(1024); this.sWin = hann(1024);
      this.prevShort = null;
      this.binPos = Float32Array.from({ length: NB * 2 + 1 }, (_, i) => hz(BIN_LO + (i / 2 - 0.5) / PER) * size / sampleRate);
      this.T = []; for (let n = LO; n <= HI; n++) this.T.push(this.template(n));
      this.reset();
    }
    reset() {
      this.expected = []; this.hits = new Set(); this.hist = []; this.t = 0;
      this.onsets = []; this.lastConsumed = -1; this.stepStart = 0; this.fluxAvg = 0.0005;
      this.noise = 0.0008; this.wrongRun = new Map(); this.reported = new Map(); this.atStep = new Float32Array(NN);
      this.strongRun = new Map(); this.prevShort = null;
    }
    toLog(mag) {
      const out = new Float32Array(NB), p = this.binPos;
      const at = x => { const i = x | 0; return i + 1 < mag.length ? mag[i] + (mag[i + 1] - mag[i]) * (x - i) : 0; };
      for (let b = 0; b < NB; b++) {
        const lo = p[2 * b], hi = p[2 * b + 2];
        let m = Math.max(at(lo), at(p[2 * b + 1]), at(hi));
        for (let i = Math.ceil(lo); i <= hi && i < mag.length; i++) if (mag[i] > m) m = mag[i];
        out[b] = Math.sqrt(m);
      }
      return out;
    }
    template(n) {
      const mag = new Float32Array(this.size / 2), f0 = hz(n), B = 0.0003;
      for (let h = 1; h <= 14; h++) {
        const f = h * f0 * Math.sqrt(1 + B * h * h);
        if (f > 5000) break;
        const amp = Math.pow(h, -1.2) * Math.min(1, Math.pow(f / 180, 1.2));
        const c = f * this.size / this.sr;
        for (let i = Math.max(0, Math.ceil(c - 2)); i <= c + 2; i++) {
          const d = Math.abs(i - c);
          const w = d < 1e-4 ? 1 : Math.abs(d - 1) < 1e-4 ? 0.5 : Math.abs(Math.sin(Math.PI * d) / (Math.PI * d) / (1 - d * d));
          mag[i] = Math.max(mag[i], amp * w);
        }
      }
      const v = this.toLog(mag); let s = 0; for (const x of v) s += x;
      const idx = [], val = []; v.forEach((x, i) => { if (x / s > 1e-4) { idx.push(i); val.push(x / s); } });
      return { idx, val, sum: val.reduce((a, b) => a + b, 0) };
    }
    /* KL non-negative decomposition of the spectrum over the note templates */
    activations(spec) {
      const A = new Float32Array(NN).fill(1), R = new Float32Array(NB);
      for (let it = 0; it < 40; it++) {
        if (it === 8 || it === 20) { let m = 0; for (const a of A) if (a > m) m = a; for (let n = 0; n < NN; n++) if (A[n] < m * 0.01) A[n] = 0; }
        R.fill(1e-4);
        for (let n = 0; n < NN; n++) { const a = A[n]; if (a < 1e-5) continue; const t = this.T[n]; for (let k = 0; k < t.idx.length; k++) R[t.idx[k]] += a * t.val[k]; }
        for (let n = 0; n < NN; n++) {
          if (A[n] < 1e-5) continue;
          const t = this.T[n]; let s = 0;
          for (let k = 0; k < t.idx.length; k++) s += t.val[k] * spec[t.idx[k]] / R[t.idx[k]];
          A[n] *= s / (t.sum + 0.004);
        }
      }
      return A;
    }
    /* Which notes must be played next. */
    expect(notes) {
      this.expected = notes.slice(); this.hits = new Set(); this.stepStart = this.t;
      this.lastConsumed = this.onsets.length ? this.onsets[this.onsets.length - 1] : -1;
      const last = this.hist[this.hist.length - 1];
      this.atStep = last ? last.A.slice() : new Float32Array(NN);
      this.wrongRun.clear(); this.strongRun.clear();
    }
    /* Feed the newest `size` samples; `time` in seconds. */
    process(buf, time) {
      this.t = time;
      let rms = 0; const tail = buf.length - 2048;
      for (let i = tail; i < buf.length; i++) rms += buf[i] * buf[i];
      rms = Math.sqrt(rms / 2048);
      // attack detector on short windows
      const s = this.sFFT(buf.subarray(buf.length - 1024), this.sWin);
      let flux = 0; const cur = new Float32Array(200);
      for (let i = 2; i < 200; i++) { cur[i] = Math.sqrt(s[i]); if (this.prevShort) flux += Math.max(0, cur[i] - this.prevShort[i]); }
      this.prevShort = cur; flux /= 200;
      const lastOn = this.onsets.length ? this.onsets[this.onsets.length - 1] : -1;
      if (flux > this.fluxAvg * 1.8 + 0.0009 && rms > this.noise * 2 && time - lastOn > 0.09) { this.onsets.push(time); if (this.onsets.length > 20) this.onsets.shift(); }
      this.fluxAvg += (Math.min(flux, this.fluxAvg * 2 + 0.0002) - this.fluxAvg) * 0.08;
      // room noise: falls fast, rises slowly
      this.noise = Math.min(0.02, Math.max(0.0002, rms < this.noise ? this.noise + (rms - this.noise) * 0.2 : this.noise * 1.004));

      const loud = rms > Math.max(0.0007, this.noise * 2.2);
      const res = { level: rms, loud, hits: [], wrong: null, heard: [] };
      if (!loud) { this.push(time, new Float32Array(NN)); this.wrongRun.clear(); return res; }
      const A = this.activations(this.toLog(this.fft(buf, this.win)));
      let max = 0; for (const a of A) if (a > max) max = a;
      const onset = this.onsets.length ? this.onsets[this.onsets.length - 1] : -1;
      const freshOnset = onset > this.lastConsumed && onset > this.stepStart - 0.02;
      // level of each note just before the newest attack
      let before = null;
      if (freshOnset) for (const h of this.hist) if (h.t < onset - 0.005) before = h.A;
      const rose = i => {
        if (freshOnset && time - onset > 0.045) {
          // smallest level since the step began, so a re-struck note counts
          let min = before ? before[i] : 0;
          for (const h of this.hist) if (h.t >= this.stepStart && h.A[i] < min) min = h.A[i];
          if (A[i] > min * 1.12 + max * 0.03) return true;
        }
        // attack missed, but a note that was silent is now clearly there
        return time - this.stepStart > 0.3 && this.atStep[i] < max * 0.06 && A[i] > max * 0.3;
      };
      for (const n of this.expected) {
        if (this.hits.has(n) || n < LO || n > HI) continue;
        // an octave (or octave + fifth) above another played note hides in its overtones
        const doubled = [12, 19, 24].some(d => this.expected.includes(n - d));
        const i = n - LO, need = (n < 48 ? 0.1 : 0.14) * (doubled ? 0.4 : 1);
        // a neighbouring key or the octave below explains the sound better
        const beside = [i - 1, i + 1].some(j => j >= 0 && j < NN && !this.expected.includes(j + LO) && A[j] > A[i] * 0.8 && rose(j));
        const under = i >= 12 && !this.expected.includes(n - 12) && A[i - 12] > A[i] * 0.7 && rose(i - 12);
        const ok = A[i] > max * need && !beside && !under && rose(i);
        const run = ok ? (this.strongRun.get(n) || 0) + 1 : 0; this.strongRun.set(n, run);
        if (run >= 2) { this.hits.add(n); res.hits.push(n); }
      }
      // the clearest unexpected note, if a new attack brought one
      let best = -1;
      for (let i = 0; i < NN; i++) {
        const n = i + LO;
        if (A[i] > max * 0.3) res.heard.push(n);
        if (this.expected.includes(n) || A[i] < max * 0.6) continue;
        if (this.expected.some(e => this.hits.has(e) && [12, 19, 24, 28, 31].includes(Math.abs(n - e)))) continue;
        if (freshOnset && time - onset > 0.13 && rose(i) && this.reported.get(n) !== onset && (best < 0 || A[i] > A[best])) best = i;
      }
      if (best >= 0) {
        const n = best + LO, r = (this.wrongRun.get(n) || 0) + 1; this.wrongRun.clear(); this.wrongRun.set(n, r);
        if (r >= 3) { this.reported.set(n, onset); res.wrong = n; this.wrongRun.clear(); }
      } else this.wrongRun.clear();
      this.push(time, A);
      this.A = A;
      return res;
    }
    push(t, A) { this.hist.push({ t, A }); while (this.hist.length > 60) this.hist.shift(); }
  }
  root.PianoDetector = Detector;
  if (typeof module !== 'undefined') module.exports = Detector;
})(typeof window !== 'undefined' ? window : globalThis);
