// A simple 3D body that performs each exercise correctly.
// Used for the on-screen demo and for the automatic tests.

const R = Math.PI / 180;
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const pitch = ([x, y, z], a) => [x, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
const yaw = ([x, y, z], a) => [x * Math.cos(a) + z * Math.sin(a), y, -x * Math.sin(a) + z * Math.cos(a)];
const mix = (a, b, p) => a + (b - a) * p;

// Arm directions for one side. x = away from the body, y = towards the head, z = in front.
const ARMS = {
  curl: (p, o) => {
    const e = mix(165, 45, p) * R, d = (o.drift || 6) * R;
    return [pitch([0, -1, 0], -d), pitch([0, Math.cos(e), Math.sin(e)], -d)];
  },
  shoulder: (p, o) => {
    const a = mix(78, 165, p) * R, tilt = (o.tilt || 0) * R;
    return [[Math.sin(a), -Math.cos(a), 0], [Math.sin(tilt), Math.cos(tilt), 0]];
  },
  chest: (p, o) => {
    const a = mix(2, 75, p) * R, f = (o.flare || 60) * R;
    return [[Math.cos(a) * Math.sin(f), -Math.cos(a) * Math.cos(f), Math.sin(a)], [0, 0, 1]];
  },
  lateral: (p, o) => {
    const a = mix(10, o.high || 88, p) * R, b = (o.bend || 18) * R;
    const u = [Math.sin(a), -Math.cos(a), 0];
    return [u, [u[0] * Math.cos(b), u[1] * Math.cos(b), Math.sin(b)]];
  },
  triceps: (p, o) => {
    const e = mix(65, 165, p) * R, d = (o.drop || 8) * R;
    return [pitch([0, 1, 0], d), pitch([0, -Math.cos(e), -Math.sin(e)], d)];
  },
};

// p may be a number or { L, R }. opts can add mistakes, which the tests use.
export function pose(key, p, opts = {}) {
  const o = { yaw: { curl: 35, triceps: 40, row: 80, chest: 60 }[key] || 0, lean: 0, ...opts };
  const lean = key === 'chest' ? -88 : key === 'row' ? (opts.lean ?? 50) : o.lean;
  const tilt = (v) => pitch(v, lean * R);
  const at = { L: p.L ?? p, R: p.R ?? p };
  const pts = Array.from({ length: 33 }, () => [0, 0, 0]);

  pts[0] = tilt([0, 0.72, 0.12]);
  pts[7] = tilt([0.07, 0.72, 0]); pts[8] = tilt([-0.07, 0.72, 0]);
  for (const [s, side, b] of [['L', 1, 11], ['R', -1, 12]]) {
    const sh = tilt([0.18 * side, 0.5, 0]);
    let u, f;
    if (key === 'row') {
      const a = mix(3, lean + 8, at[s]) * R;
      u = [0, -Math.cos(a), -Math.sin(a)]; f = [0, -1, 0.05];
    } else {
      [u, f] = ARMS[key](at[s], o).map(([x, y, z]) => tilt([x * side, y, z]));
    }
    const el = add(sh, u, 0.29), wr = add(el, f, 0.26);
    pts[b] = sh; pts[b + 2] = el; pts[b + 4] = wr;
    const hip = [0.1 * side, 0, 0];
    pts[b + 12] = hip;
    if (key === 'chest') { pts[b + 14] = add(hip, [0, 0.12, 0.38]); pts[b + 16] = add(pts[b + 14], [0, -0.4, 0.06]); }
    else { pts[b + 14] = add(hip, [0.02 * side, -0.42, key === 'row' ? 0.1 : 0.02]); pts[b + 16] = add(pts[b + 14], [0, -0.42, key === 'row' ? -0.08 : 0]); }
  }
  // Body axes to MediaPipe axes.
  return pts.map((v) => { const [x, y, z] = yaw(v, o.yaw * R); return { x, y: -y, z: -z }; });
}
