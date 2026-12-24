// A simple 3D body that performs each exercise correctly.
// Used for the on-screen demo and for the automatic tests, which also add mistakes through opts.
import { EXERCISES } from './exercises.js';

const R = Math.PI / 180;
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };
const pitch = ([x, y, z], a) => [x, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
const yaw = ([x, y, z], a) => [x * Math.cos(a) + z * Math.sin(a), y, -x * Math.sin(a) + z * Math.cos(a)];
const mix = (a, b, p) => a + (b - a) * p;
const UP = [0, 1, 0];
// Turn from direction a towards direction b by an angle.
const towards = (a, b, deg) => {
  const w = unit(add(b, a, -dot(a, b)));
  return a.map((x, i) => x * Math.cos(deg * R) + w[i] * Math.sin(deg * R));
};
// A forearm that makes the given elbow angle, folding towards `to`.
const fold = (u, to, elbow) => towards(u, to, 180 - elbow);

// Each returns [upper arm, forearm] for one side, in world directions. x = away from the body.
// T turns a body direction (y = towards the head, z = in front of the chest) into a world direction.
const ARMS = {
  curl: (p, o, T) => { const u = T(pitch([0, -1, 0], -(o.drift ?? 6) * R)); return [u, fold(u, T([0, 0, 1]), mix(165, 45, p))]; },
  inclinecurl: (p, o) => { const u = pitch([0, -1, 0], -(o.drift ?? 0) * R); return [u, fold(u, [0, 0, 1], mix(165, 50, p))]; },
  concentration: (p, o, T, side) => {
    if (side < 0) p = 0;
    const u = unit([0.05, -1, o.drift === true ? 3.4 : o.drift ?? 0.12]); return [u, fold(u, unit([-0.5, 0.5, 0.8]), mix(165, 50, p))]; },
  preacher: (p) => { const u = unit([0, -1, 1]); return [u, fold(u, unit([0, 1, 0.2]), mix(165, 55, p))]; },
  shoulder: (p, o, T) => {
    const a = mix(78, 165, p) * R, t = (o.tilt || 0) * R;
    return [T([Math.sin(a), -Math.cos(a), 0]), T([Math.sin(t), Math.cos(t), 0])];
  },
  arnold: (p) => {
    const q = Math.min(1, p * 1.2), s = Math.sin(q * Math.PI / 2);
    const u = unit([mix(0.15, 0.5, s), mix(-0.55, 0.95, p), mix(0.8, 0.05, s)]);
    return [u, unit([0, 1, mix(-0.12, 0, p)])];
  },
  press: (p, o, T) => {
    const f = (o.flare ?? 60) * R, b = T([Math.sin(f), -Math.cos(f), 0]), t = (o.tilt || 0) * R;
    return [towards(b, UP, mix(-20, Math.acos(dot(b, UP)) / R - 14, p)), unit([Math.sin(t), Math.cos(t), 0])];
  },
  fly: (p, o, T) => {
    const b = unit([1, 0.02, 0]), low = unit(add(b, T([0, -1, 0]), 0.25));
    const u = towards(low, UP, mix(o.deep ? -46 : -8, 72, p));
    return [u, fold(u, unit(add([-1, 0, 0], UP, 1.2)), o.bend ?? 145)];
  },
  pushup: (p, o, T) => {
    const out = T([0.62, -0.72, 0]);
    return [towards(unit(out), [0, -1, 0], mix(-20, 68, p)), [0, -1, 0]];
  },
  lateral: (p, o) => {
    const a = mix(10, o.high ?? 88, p) * R, u = [Math.sin(a), -Math.cos(a), 0];
    return [u, fold(u, [0, 0, 1], 180 - (o.bend ?? 18))];
  },
  front: (p, o) => {
    const a = mix(8, o.high ?? 88, p) * R, u = unit([0.06, -Math.cos(a), Math.sin(a)]);
    return [u, fold(u, unit([0, Math.sin(a) + 0.2, Math.cos(a)]), 180 - (o.bend ?? 14))];
  },
  rear: (p, o) => {
    const a = mix(8, 84, p) * R, u = [Math.sin(a), -Math.cos(a), 0];
    return [u, fold(u, [0, -1, 0.3], o.bend ?? 155)];
  },
  upright: (p, o) => {
    const a = mix(8, o.high ?? 80, p) * R, u = unit([Math.sin(a), -Math.cos(a), 0.15]);
    return [u, unit([mix(-0.05, -0.62, p), -1, 0.2])];
  },
  row: (p, o) => { const a = mix(3, o.lean + 8, p) * R; return [[0, -Math.cos(a), -Math.sin(a)], [0, -1, 0.05]]; },
  onearm: (p, o, T, side) => (side < 0 ? [[0.1, -0.99, 0.12], [0, -1, 0.05]] : ARMS.row(p, o)),
  pull: (p) => {
    const a = mix(152, 42, p) * R;
    return [[Math.sin(a), -Math.cos(a), 0.05], unit([mix(0.25, 0.12, p), 1, 0.12])];
  },
  cablerow: (p) => {
    const a = mix(68, -28, p) * R, u = unit([0.12, -Math.cos(a), Math.sin(a)]);
    return [u, fold(u, unit([0, 0.35, 1]), mix(168, 75, p))];
  },
  triceps: (p, o, T) => { const u = T(pitch([0, 1, 0], (o.drop ?? 8) * R)); return [u, fold(u, T([0, 0, -1]), mix(65, 165, p))]; },
  skull: (p, o) => { const u = unit([0, Math.cos((o.drop ?? 10) * R), -Math.sin((o.drop ?? 10) * R)]); return [u, fold(u, unit([0, -0.4, -1]), mix(70, 168, p))]; },
  kickback: (p, o, T) => { const u = T(pitch([0, -1, 0], -(o.drop ?? 0) * R)); return [u, fold(u, [0, -1, 0.1], mix(85, 168, p))]; },
  pushdown: (p, o, T) => { const u = T(pitch([0, -1, 0], -(o.drift ?? 8) * R)); return [u, fold(u, T([-0.1, 0, 1]), mix(75, 168, p))]; },
  dip: (p, o) => { const a = mix(o.deep ? 118 : 82, 14, p) * R, u = unit([0.15, -Math.cos(a), -Math.sin(a)]); return [u, unit([0, -1, 0.05])]; },
};

// p may be a number or { L, R }.
export function pose(key, p, opts = {}) {
  const ex = EXERCISES[key];
  const o = { yaw: ex.yaw, ...ex.opts, ...opts };
  // Positive = bent forward, negative = lying back.
  const lean = o.lean ?? (ex.bench ? -ex.bench : ex.pose === 'pushup' ? 78 : ex.pose === 'concentration' ? 35 : 0);
  o.lean = lean;
  const T = (v) => pitch(v, lean * R);
  const at = { L: p.L ?? p, R: p.R ?? p };
  const pts = Array.from({ length: 33 }, () => [0, 0, 0]);

  pts[0] = T([0, 0.72, 0.12]);
  pts[7] = T([0.07, 0.72, 0]); pts[8] = T([-0.07, 0.72, 0]);
  const legs = o.legs ?? (ex.bench ? 'lie' : ex.seat ? 'sit' : ex.pose === 'pushup' ? 'plank' : 'stand');
  for (const [s, side, b] of [['L', 1, 11], ['R', -1, 12]]) {
    const sh = T([0.18 * side, 0.5, 0]);
    // Turn the bones for the other side by mirroring left and right.
    const flip = ([x, y, z]) => [x * side, y, z];
    const [u, f] = ARMS[ex.pose](at[s], o, T, side).map(flip);
    const el = add(sh, u, 0.29), wr = add(el, f, 0.26), hip = [0.1 * side, 0, 0];
    pts[b] = sh; pts[b + 2] = el; pts[b + 4] = wr; pts[b + 12] = hip;
    const wide = ex.pose === 'concentration' ? 0.55 : 0.08;
    const [thigh, shin] = {
      stand: [[0.02 * side, -1, lean > 20 ? 0.28 : 0.03], [0, -1, lean > 20 ? -0.2 : 0]],
      sit: [[wide * side, -0.05, 1], [0, -1, 0.1]],
      lie: ex.bench > 95 ? [[0, 0.35, 0.9], [0, -0.9, 0.35]] : ex.bench < 70 ? [[0.1 * side, -0.05, 1], [0, -1, 0.1]] : [[0, 0.25, 0.9], [0, -1, 0.12]],
      plank: [T(pitch([0, -1, 0], (o.sag || 0) * R)), T([0, -1, 0])],
    }[legs].map(unit);
    pts[b + 14] = add(hip, thigh, 0.42); pts[b + 16] = add(pts[b + 14], shin, 0.42);
  }
  // Body axes to MediaPipe axes.
  return pts.map((v) => { const [x, y, z] = yaw(v, o.yaw * R); return { x, y: -y, z: -z }; });
}
