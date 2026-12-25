/* Built-in songs, all long out of copyright.
   Notation: note:beats, + joins a chord, r is a rest, | is only for reading. */
const SONGS = [
  { id: 'ode', title: 'Ode to Joy', by: 'Beethoven', level: 1, bpm: 100, meter: [4, 4],
    r: 'E4 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | E4:1.5 D4:.5 D4:2 | E4 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | D4:1.5 C4:.5 C4:2 | D4 D4 E4 C4 | D4 E4:.5 F4:.5 E4 C4 | D4 E4:.5 F4:.5 E4 D4 | C4 D4 G3:2 | E4 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | D4:1.5 C4:.5 C4:2',
    l: 'C3+G3:4 | G2+D3:4 | C3+G3:4 | G2+D3:4 | C3+G3:4 | G2+D3:4 | C3+G3:4 | G2+D3:2 C3+G3:2 | G2+D3:4 | G2+D3:4 | G2+D3:4 | A2:2 G2:2 | C3+G3:4 | G2+D3:4 | C3+G3:4 | G2+D3:2 C3+G3:2' },
  { id: 'twinkle', title: 'Twinkle Twinkle Little Star', by: 'Traditional', level: 1, bpm: 96, meter: [4, 4],
    r: 'C4 C4 G4 G4 | A4 A4 G4:2 | F4 F4 E4 E4 | D4 D4 C4:2 | G4 G4 F4 F4 | E4 E4 D4:2 | G4 G4 F4 F4 | E4 E4 D4:2 | C4 C4 G4 G4 | A4 A4 G4:2 | F4 F4 E4 E4 | D4 D4 C4:2',
    l: 'C3:2 E3:2 | F3:2 E3:2 | D3:2 C3:2 | G2:2 C3:2 | E3:2 D3:2 | C3:2 G2:2 | E3:2 D3:2 | C3:2 G2:2 | C3:2 E3:2 | F3:2 E3:2 | D3:2 C3:2 | G2:2 C3:2' },
  { id: 'birthday', title: 'Happy Birthday', by: 'Traditional', level: 1, bpm: 100, meter: [3, 4], pickup: 1,
    r: 'C4:.75 C4:.25 | D4 C4 F4 | E4:2 C4:.75 C4:.25 | D4 C4 G4 | F4:2 C4:.75 C4:.25 | C5 A4 F4 | E4 D4 Bb4:.75 Bb4:.25 | A4 F4 G4 | F4:3',
    l: 'r | F3+A3:3 | C3+G3:3 | C3+G3:3 | F3+A3:3 | F3+A3:3 | Bb2+F3:3 | F3+A3:2 C3+G3 | F2+F3:3' },
  { id: 'jingle', title: 'Jingle Bells (chorus)', by: 'J. Pierpont', level: 1, bpm: 120, meter: [4, 4],
    r: 'E4 E4 E4:2 | E4 E4 E4:2 | E4 G4 C4:1.5 D4:.5 | E4:4 | F4 F4 F4:1.5 F4:.5 | F4 E4 E4 E4:.5 E4:.5 | E4 D4 D4 E4 | D4:2 G4:2 | E4 E4 E4:2 | E4 E4 E4:2 | E4 G4 C4:1.5 D4:.5 | E4:4 | F4 F4 F4:1.5 F4:.5 | F4 E4 E4 E4:.5 E4:.5 | G4 G4 F4 D4 | C4:4',
    l: 'C3+G3:4 | C3+G3:4 | C3+G3:4 | C3+G3:4 | F2+C3:4 | C3+G3:4 | D3+A3:4 | G2+D3:4 | C3+G3:4 | C3+G3:4 | C3+G3:4 | C3+G3:4 | F2+C3:4 | C3+G3:4 | G2+D3:4 | C3+G3:4' },
  { id: 'grace', title: 'Amazing Grace', by: 'Traditional', level: 2, bpm: 80, meter: [3, 4], pickup: 1,
    r: 'D4 | G4:2 B4:.5 G4:.5 | B4:2 A4 | G4:2 E4 | D4:2 D4 | G4:2 B4:.5 G4:.5 | B4:2 A4 | D5:3 | D5:2 B4 | D5:2 B4:.5 G4:.5 | B4:2 A4 | G4:2 E4 | D4:2 D4 | G4:2 B4:.5 G4:.5 | B4:2 A4 | G4:3',
    l: 'r | G2+D3:3 | G2+D3:3 | C3+G3:3 | G2+D3:3 | G2+D3:3 | E3+G3:3 | D3+F#3:3 | D3+F#3:3 | G2+D3:3 | G2+D3:3 | C3+G3:3 | G2+D3:3 | G2+D3:3 | D3+F#3:3 | G2+D3:3' },
  { id: 'silent', title: 'Silent Night', by: 'F. X. Gruber', level: 2, bpm: 90, meter: [3, 4],
    r: 'G4:1.5 A4:.5 G4 | E4:3 | G4:1.5 A4:.5 G4 | E4:3 | D5:2 D5 | B4:3 | C5:2 C5 | G4:3 | A4:2 A4 | C5:1.5 B4:.5 A4 | G4:1.5 A4:.5 G4 | E4:3 | A4:2 A4 | C5:1.5 B4:.5 A4 | G4:1.5 A4:.5 G4 | E4:3 | D5:2 D5 | F5:1.5 D5:.5 B4 | C5:3 | E5:3 | C5:1.5 G4:.5 E4 | G4:1.5 F4:.5 D4 | C4:3',
    l: 'C3+G3:3 | C3+G3:3 | C3+G3:3 | C3+G3:3 | G2+D3:3 | G2+D3:3 | C3+G3:3 | C3+G3:3 | F2+C3:3 | F2+C3:3 | C3+G3:3 | C3+G3:3 | F2+C3:3 | F2+C3:3 | C3+G3:3 | C3+G3:3 | G2+D3:3 | G2+D3:3 | C3+G3:3 | C3+G3:3 | C3+G3:3 | G2+D3:3 | C3+G3:3' },
  { id: 'elise', title: 'Für Elise (main theme)', by: 'Beethoven', level: 3, bpm: 66, meter: [3, 8], pickup: .5,
    r: 'E5:.25 D#5:.25 | E5:.25 D#5:.25 E5:.25 B4:.25 D5:.25 C5:.25 | A4:.5 r:.25 C4:.25 E4:.25 A4:.25 | B4:.5 r:.25 E4:.25 G#4:.25 B4:.25 | C5:.5 r:.25 E4:.25 E5:.25 D#5:.25 | E5:.25 D#5:.25 E5:.25 B4:.25 D5:.25 C5:.25 | A4:.5 r:.25 C4:.25 E4:.25 A4:.25 | B4:.5 r:.25 E4:.25 C5:.25 B4:.25 | A4:1.5',
    l: 'r:.5 | r:1.5 | A2:.25 E3:.25 A3:.25 r:.75 | E2:.25 E3:.25 G#3:.25 r:.75 | A2:.25 E3:.25 A3:.25 r:.75 | r:1.5 | A2:.25 E3:.25 A3:.25 r:.75 | E2:.25 E3:.25 G#3:.25 r:.75 | A2:.25 E3:.25 A3:1' },
  { id: 'minuet', title: 'Minuet in G (first part)', by: 'C. Petzold', level: 3, bpm: 104, meter: [3, 4],
    r: 'D5 G4:.5 A4:.5 B4:.5 C5:.5 | D5 G4 G4 | E5 C5:.5 D5:.5 E5:.5 F#5:.5 | G5 G4 G4 | C5 D5:.5 C5:.5 B4:.5 A4:.5 | B4 C5:.5 B4:.5 A4:.5 G4:.5 | F#4 G4:.5 A4:.5 B4:.5 G4:.5 | A4:3 | D5 G4:.5 A4:.5 B4:.5 C5:.5 | D5 G4 G4 | E5 C5:.5 D5:.5 E5:.5 F#5:.5 | G5 G4 G4 | C5 D5:.5 C5:.5 B4:.5 A4:.5 | B4 C5:.5 B4:.5 A4:.5 G4:.5 | A4 B4:.5 A4:.5 G4:.5 F#4:.5 | G4:3',
    l: 'G3+B3+D4:2 A3 | B3:3 | C4:3 | B3:3 | A3:3 | G3:3 | D4 B3 G3 | D4 D3:.5 C4:.5 B3:.5 A3:.5 | B3:2 A3 | G3 B3 G3 | C4:3 | B3 C4:.5 B3:.5 A3:.5 G3:.5 | A3:2 F#3 | G3:2 B3 | C4 D4 D3 | G3:2 G2' }
];
function buildSong(s) {
  const P = 480, name = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const beatsPerBar = s.meter[0] * 4 / s.meter[1], start = s.pickup ? beatsPerBar - s.pickup : 0;
  const read = (str, id, label) => {
    let t = start; const notes = [];
    for (const tok of str.split(/[\s|]+/).filter(Boolean)) {
      const [ns, b] = tok.split(':'), beats = b ? +b : 1;
      if (ns !== 'r') for (const x of ns.split('+')) {
        const m = x.match(/^([A-G])([#b]?)(\d)$/);
        notes.push({ t: Math.round(t * P), n: name[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12 * (+m[3] + 1), dur: beats * P, v: 80 });
      }
      t += beats;
    }
    return { id, name: label, prog: 0, ch: 0, notes, end: t };
  };
  return { ppq: P, parts: [read(s.r, 0, 'Right hand'), read(s.l, 1, 'Left hand')], tempos: [{ t: 0, us: 6e7 / s.bpm }], meters: [{ t: 0, n: s.meter[0], d: s.meter[1] }] };
}
if (typeof module !== 'undefined') module.exports = { SONGS, buildSong };
