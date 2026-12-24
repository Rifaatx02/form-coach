// Draws the person's own skeleton over the camera picture, like a live X-ray.
// Everything follows the tracked points, so if tracking slips, the bones visibly leave the body.

const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
const len = (a) => Math.hypot(a[0], a[1]);
const unit = (a, or = [0, -1]) => { const l = len(a); return l > 1e-3 ? [a[0] / l, a[1] / l] : or; };
const perp = (a) => [-a[1], a[0]];

const TONE = { good: '190,255,214', idle: '196,222,240', bad: '255,72,52' };
const rgba = (tone, a) => `rgba(${TONE[tone]},${a})`;
const FINGERS = [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];

// A long bone: thick ends, thin shaft, bright edges and a darker core, as on an X-ray.
function bone(g, a, b, w, tone, k = 1) {
  const d = sub(b, a), l = len(d);
  if (l < 1) return;
  const u = [d[0] / l, d[1] / l], n = perp(u), e = Math.min(w, l * 0.3);
  const at = (along, out) => { const p = add(a, u, along); return [p[0] + n[0] * out * w, p[1] + n[1] * out * w]; };
  const curve = (c, p) => g.quadraticCurveTo(...c, ...p);
  g.beginPath();
  g.moveTo(...at(-e * 0.35, 0));
  for (const s of [1, -1]) {
    const x = (t) => (s > 0 ? t : l - t);
    curve(at(x(-e * 0.4), 0.72 * s), at(x(e * 0.35), 0.62 * s));
    curve(at(x(e * 1.1), 0.36 * s), at(x(l * 0.5), 0.29 * s));
    curve(at(x(l - e * 1.1), 0.36 * s), at(x(l - e * 0.35), 0.62 * s));
    curve(at(x(l + e * 0.4), 0.72 * s), at(x(l + e * 0.35), 0));
  }
  g.closePath();
  g.fillStyle = rgba(tone, 0.42 * k); g.fill();
  g.strokeStyle = rgba(tone, 0.95 * k); g.lineWidth = Math.max(1.2, w * 0.1); g.stroke();
}
function ball(g, c, r, tone, k = 1) {
  g.beginPath(); g.arc(c[0], c[1], r, 0, 7);
  g.fillStyle = rgba(tone, 0.4 * k); g.fill();
  g.strokeStyle = rgba(tone, 0.9 * k); g.lineWidth = Math.max(1.2, r * 0.18); g.stroke();
}
// The soft shadow of the flesh around a bone.
function flesh(g, pts, w, tone) {
  g.lineCap = g.lineJoin = 'round';
  for (const [k, a] of [[1, 0.07], [0.72, 0.08], [0.45, 0.09]]) {
    g.strokeStyle = rgba(tone, a); g.lineWidth = w * k;
    g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.stroke();
  }
}

/* g: canvas context. p: 33 body points in pixels. vis: how sure each one is. S: body size in pixels.
   hands: { L: 21 points or null, R }. red: parts that are wrong. live: in position. turn: 0 front, 90 side.
   muscles and effort (0 to 1): where the exercise should be felt. This is a guide, not a measurement. */
export function drawXray(g, p, vis, { S, hands = {}, red = [], live = false, turn = 0, muscles = [], effort = 0 }) {
  const base = live ? 'good' : 'idle';
  const tone = (part) => (red.includes(part) ? 'bad' : base);
  const sure = (...i) => { const v = Math.min(...i.map((x) => vis[x])); return v < 0 ? 0 : v < 0.1 ? 0.25 : v < 0.4 ? 0.55 : 1; };
  g.save();
  g.globalCompositeOperation = 'screen';
  g.lineJoin = 'round';

  const chest = mix(p[11], p[12], 0.5), hips = mix(p[23], p[24], 0.5), T = tone('torso'), up = unit(sub(chest, hips));
  const tk = sure(23, 24) || 0.25;
  // Seen from the side the ribcage is as deep as it is wide, so it never collapses into a line.
  const c = Math.cos((turn * Math.PI) / 180), s = Math.sin((turn * Math.PI) / 180);
  let across = unit(sub(p[11], p[12]), perp(up));
  if (Math.abs(across[0] * up[0] + across[1] * up[1]) > 0.6) across = perp(up);
  const wide = S * Math.hypot(0.31 * c, 0.21 * s), neck = add(chest, up, S * 0.06), long = len(sub(neck, hips));
  const body = (x, y) => add(add(hips, up, long * y), across, wide * x);

  flesh(g, [hips, chest], S * 0.62, T);
  for (const m of muscles) for (const [q, sh, el] of [[1, 11, 13], [-1, 12, 14]]) {
    const arm = sub(p[el], p[sh]), spots = { chest: [body(0.48 * q, 0.76), 0.2], delts: [p[sh], 0.15], biceps: [add(p[sh], arm, 0.6), 0.13], triceps: [add(p[sh], arm, 0.55), 0.13], back: [body(0.55 * q, 0.6), 0.22] };
    const [at, r] = spots[m], R = r * S, f = g.createRadialGradient(...at, 0, ...at, R), a = 0.2 + 0.5 * effort;
    f.addColorStop(0, `rgba(255,150,30,${a})`); f.addColorStop(1, 'rgba(255,120,0,0)');
    g.fillStyle = f; g.beginPath(); g.arc(...at, R, 0, 7); g.fill();
  }

  // Ribs: the back half first and fainter, then the front half down to the breastbone.
  g.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const y = 0.95 - i * 0.066, w = [0.55, 0.76, 0.9, 0.98, 1.02, 1.02, 0.99, 0.92, 0.8][i], stop = i < 7 ? 0.1 : 0.42;
    for (const q of [1, -1]) {
      g.lineWidth = S * 0.013; g.strokeStyle = rgba(T, 0.38 * tk);
      g.beginPath(); g.moveTo(...body(0.05 * q, y)); g.quadraticCurveTo(...body(0.95 * w * q, y + 0.05), ...body(w * q, y - 0.08)); g.stroke();
      g.lineWidth = S * 0.017; g.strokeStyle = rgba(T, 0.72 * tk);
      g.beginPath(); g.moveTo(...body(w * q, y - 0.08)); g.quadraticCurveTo(...body(0.92 * w * q, y - 0.19), ...body(stop * q, y - 0.13 + i * 0.012)); g.stroke();
    }
  }
  bone(g, body(0, 0.93), body(0, 0.5), S * 0.075, T, 0.7 * tk);
  // Spine, from the pelvis to the skull.
  const ears = mix(p[7], p[8], 0.5), headUp = unit(add(unit(sub(ears, chest)), unit(sub(mix(p[2], p[5], 0.5), mix(p[9], p[10], 0.5))), 0.8), up);
  const skullBase = add(ears, headUp, -S * 0.06);
  for (let i = 0; i < 22; i++) {
    const t = i / 21, at = t < 0.76 ? mix(hips, neck, t / 0.76) : mix(neck, skullBase, (t - 0.76) / 0.24);
    const d = t < 0.76 ? up : unit(sub(skullBase, neck), up), n = perp(d), w = S * (0.05 - 0.026 * t), h = S * 0.014;
    g.beginPath();
    g.moveTo(...add(add(at, n, -w), d, -h)); g.lineTo(...add(add(at, n, w), d, -h)); g.lineTo(...add(add(at, n, w * 0.8), d, h)); g.lineTo(...add(add(at, n, -w * 0.8), d, h));
    g.closePath(); g.fillStyle = rgba(T, 0.5 * tk); g.fill(); g.strokeStyle = rgba(T, 0.75 * tk); g.lineWidth = S * 0.006; g.stroke();
  }
  // Pelvis
  for (const q of [1, -1]) {
    g.beginPath(); g.moveTo(...body(0.12 * q, 0.1));
    g.bezierCurveTo(...body(0.5 * q, 0.27), ...body(1.05 * q, 0.2), ...body(0.92 * q, 0.06));
    g.bezierCurveTo(...body(0.8 * q, -0.04), ...body(0.6 * q, -0.1), ...body(0.1 * q, -0.13));
    g.bezierCurveTo(...body(0.42 * q, -0.03), ...body(0.36 * q, 0.03), ...body(0.12 * q, 0.1));
    g.fillStyle = rgba(T, 0.34 * tk); g.fill(); g.strokeStyle = rgba(T, 0.8 * tk); g.lineWidth = S * 0.012; g.stroke();
  }

  // Legs, only as far as they are really seen.
  for (const [h, k, a] of [[23, 25, 27], [24, 26, 28]]) {
    if (vis[k] < 0.7) continue;
    flesh(g, vis[a] > 0.4 ? [p[h], p[k], p[a]] : [p[h], p[k]], S * 0.26, base);
    bone(g, p[h], p[k], S * 0.1, base, 0.85); ball(g, p[k], S * 0.035, base, 0.8);
    if (vis[a] > 0.4) { const n = perp(unit(sub(p[a], p[k]))); bone(g, p[k], p[a], S * 0.08, base, 0.8); bone(g, add(p[k], n, S * 0.045), add(p[a], n, S * 0.03), S * 0.04, base, 0.6); }
  }

  // Skull, facing the way the nose points.
  if (vis[0] > 0.3) {
    const r = S * 0.17, n = perp(headUp), look = sub(p[0], ears), turnX = Math.max(-1, Math.min(1, (look[0] * n[0] + look[1] * n[1]) / r));
    const mid = add(mix(ears, p[0], 0.3), headUp, r * 0.35), at = (x, y) => add(add(mid, n, x * r), headUp, y * r);
    const a = Math.atan2(headUp[0], -headUp[1]);
    g.fillStyle = rgba(base, 0.26); g.strokeStyle = rgba(base, 0.85); g.lineWidth = S * 0.013;
    g.beginPath(); g.ellipse(...at(-turnX * 0.18, 0.2), r * 0.82, r * 0.86, a, 0, 7); g.fill(); g.stroke();
    // Jaw and cheeks hang from the skull. When the head turns, the chin moves and the far side gets shorter.
    const side = 1 - Math.abs(turnX) * 0.45, l = -0.64 * (turnX > 0 ? side : 1), rr = 0.64 * (turnX < 0 ? side : 1), chin = turnX * 0.55;
    g.beginPath(); g.moveTo(...at(l, -0.38)); g.bezierCurveTo(...at(l * 0.95 + chin * 0.35, -0.95), ...at(chin - 0.32, -1.16), ...at(chin, -1.16));
    g.bezierCurveTo(...at(chin + 0.32, -1.16), ...at(rr * 0.95 + chin * 0.35, -0.95), ...at(rr, -0.38)); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(...at(-0.3 + turnX * 0.5, -0.72)); g.lineTo(...at(0.3 + turnX * 0.5, -0.72)); g.setLineDash([S * 0.012, S * 0.01]); g.stroke(); g.setLineDash([]);
    g.globalCompositeOperation = 'source-over'; g.fillStyle = 'rgba(4,14,24,.6)';
    for (const x of [-0.33, 0.33]) { g.beginPath(); g.ellipse(...at(x + turnX * 0.5, -0.02), r * 0.2 * (1 - Math.abs(turnX) * 0.35), r * 0.19, a, 0, 7); g.fill(); }
    g.beginPath(); g.moveTo(...at(turnX * 0.6, -0.2)); g.lineTo(...at(-0.1 + turnX * 0.6, -0.44)); g.lineTo(...at(0.1 + turnX * 0.6, -0.44)); g.fill();
    g.globalCompositeOperation = 'screen';
  }

  // Arms last, because they matter most.
  for (const [q, side, sh, el, wr, pinky, index] of [[1, 'L', 11, 13, 15, 17, 19], [-1, 'R', 12, 14, 16, 18, 20]]) {
    const U = tone(`${side}.upper`), F = tone(`${side}.fore`), ku = sure(sh, el), kf = sure(el, wr);
    // Collarbone and shoulder blade
    bone(g, body(0.08 * q, 0.97), add(p[sh], up, S * 0.03), S * 0.045, T, 0.8 * tk);
    g.beginPath(); g.moveTo(...p[sh]); g.lineTo(...body(0.38 * q, 0.86)); g.lineTo(...body(0.5 * q, 0.56)); g.closePath();
    g.fillStyle = rgba(T, 0.16 * tk); g.fill();
    if (ku) { flesh(g, [p[sh], p[el]], S * 0.24, U); bone(g, p[sh], p[el], S * 0.1, U, ku); ball(g, p[sh], S * 0.045, U, ku); }
    if (!kf) continue;
    flesh(g, [p[el], p[wr]], S * 0.18, F);
    const h = hands[side], n = perp(unit(sub(p[wr], p[el])));
    // The two forearm bones cross when the fist turns, so a wrong grip is visible in the arm itself.
    const little = h ? h[17] : p[pinky], first = h ? h[5] : p[index], spread = sub(first, little);
    const roll = Math.max(-1, Math.min(1, (spread[0] * n[0] + spread[1] * n[1]) / (S * 0.1)));
    const outside = Math.sign((p[el][0] - body(0, 0.8)[0]) * n[0] + (p[el][1] - body(0, 0.8)[1]) * n[1]) || 1;
    bone(g, add(p[el], n, -outside * S * 0.026), add(p[wr], n, -roll * S * 0.028), S * 0.058, F, kf);
    bone(g, add(p[el], n, outside * S * 0.026), add(p[wr], n, roll * S * 0.028), S * 0.062, F, kf);
    ball(g, p[el], S * 0.032, F === 'bad' ? F : U, Math.max(ku, kf));
    if (h) {
      for (const i of [5, 9, 13, 17]) bone(g, mix(h[0], h[i], 0.22), h[i], S * 0.024, F);
      bone(g, h[0], h[1], S * 0.026, F);
      for (const f of FINGERS) for (let i = 0; i < 3; i++) bone(g, h[f[i]], h[f[i + 1]], S * 0.021, F);
      for (let i = 0; i < 4; i++) ball(g, add(mix(h[0], h[5], 0.12), sub(h[17], h[5]), (i - 1) * 0.16), S * 0.009, F);
    } else for (const t of [0, 0.33, 0.67, 1]) bone(g, p[wr], mix(p[pinky], p[index], t), S * 0.022, F, 0.6 * kf);
  }
  g.restore();
}
