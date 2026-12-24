// Draws the person's own skeleton over the camera picture. Every line sits exactly on the tracked points,
// so what is drawn is what is judged.

const COLOR = { good: '#45dc83', idle: '#f6efe6', bad: '#ff4b38' };
const FINGERS = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [5, 9, 10, 11, 12], [9, 13, 14, 15, 16], [13, 17, 18, 19, 20], [0, 17]];
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

/* g: canvas context. p: 33 body points in pixels. vis: how sure each one is. S: body size in pixels.
   hands: { L: 21 points or null, R }. red: wrong parts. width: null, 'good' or 'bad' draws the line between the hands. */
export function drawSkeleton(g, p, vis, { S, hands = {}, red = [], live = false, width = null }) {
  const base = live ? 'good' : 'idle', tone = (part) => (red.includes(part) ? 'bad' : base);
  const W = Math.max(4, S * 0.034);
  g.save();
  g.lineCap = g.lineJoin = 'round';
  // A dark edge keeps the lines readable on any background. Estimated parts are dashed and lighter.
  const line = (pts, color, w, sure = 1) => {
    const path = () => { g.beginPath(); pts.forEach((q, i) => (i ? g.lineTo(...q) : g.moveTo(...q))); g.stroke(); };
    g.setLineDash(sure ? [] : [w * 1.6, w * 1.8]);
    g.globalAlpha = sure ? 1 : 0.6;
    g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = w * 1.7; path();
    g.strokeStyle = COLOR[color]; g.lineWidth = w; path();
    g.setLineDash([]); g.globalAlpha = 1;
  };
  const joint = (q, color, r) => {
    g.beginPath(); g.arc(q[0], q[1], r, 0, 7); g.fillStyle = '#fff'; g.fill();
    g.lineWidth = r * 0.7; g.strokeStyle = COLOR[color]; g.stroke();
  };
  const seen = (...i) => i.every((n) => vis[n] >= 0.1), sure = (...i) => i.every((n) => vis[n] >= 0.4);

  const chest = mid(p[11], p[12]), hips = mid(p[23], p[24]), T = tone('torso');
  for (const [a, b, c] of [[23, 25, 27], [24, 26, 28]]) {
    // Only a leg that goes away from the chest. Hidden knees are sometimes guessed on top of the body.
    if (vis[b] < 0.6 || (p[b][0] - p[a][0]) * (hips[0] - chest[0]) + (p[b][1] - p[a][1]) * (hips[1] - chest[1]) < 0) continue;
    line(vis[c] > 0.6 ? [p[a], p[b], p[c]] : [p[a], p[b]], base, W * 0.8);
    joint(p[b], base, W * 0.7);
  }
  line([p[11], p[23], p[24], p[12]], T, W * 0.8, sure(23, 24));
  line([chest, hips], T, W, sure(23, 24));
  line([p[11], p[12]], T, W);
  if (vis[0] > 0.3) {
    const ears = mid(p[7], p[8]), r = S * 0.15;
    line([chest, ears], T, W * 0.8);
    g.beginPath(); g.arc(...mid(ears, p[0]), r, 0, 7); g.lineWidth = W * 1.4; g.strokeStyle = 'rgba(0,0,0,.45)'; g.stroke();
    g.lineWidth = W * 0.8; g.strokeStyle = COLOR[base]; g.stroke();
  }
  for (const i of [23, 24]) if (seen(i)) joint(p[i], T, W * 0.7);

  if (width && seen(15, 16)) line([p[15], p[16]], width, W * 0.6, 0);
  for (const [s, sh, el, wr, pinky, index] of [['L', 11, 13, 15, 17, 19], ['R', 12, 14, 16, 18, 20]]) {
    const U = tone(`${s}.upper`), F = tone(`${s}.fore`), h = hands[s];
    if (seen(sh, el)) line([p[sh], p[el]], U, W * 1.25, sure(el));
    if (seen(el, wr)) {
      line([p[el], p[wr]], F, W * 1.25, sure(el, wr));
      if (h) { line([p[wr], h[0]], F, W * 0.6); for (const f of FINGERS) line(f.map((i) => h[i]), F, W * 0.32); } else line([p[wr], p[pinky], p[index], p[wr]], F, W * 0.5, sure(wr));
      joint(p[wr], F, W * 0.75);
    }
    if (seen(el)) joint(p[el], U === 'bad' || F === 'bad' ? 'bad' : base, W * 0.95);
    joint(p[sh], U, W * 0.95);
  }
  g.restore();
}
