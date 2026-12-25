importScripts('detector.js');
let d;
onmessage = ({ data: m }) => {
  if (m.type === 'init') d = new PianoDetector(m.rate, m.size);
  else if (m.type === 'expect') d.expect(m.notes);
  else if (m.type === 'audio') { const r = d.process(m.buf, m.t); r.step = m.step; r.buf = m.buf; postMessage(r, [m.buf.buffer]); }
};
