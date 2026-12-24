// Run with: node test.mjs
import { Coach, EXERCISES } from './engine.js';
import { pose } from './demo.js';

let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5);
const vis = Array(33).fill(1);
const wave = (t, period) => (1 - Math.cos((2 * Math.PI * t) / period)) / 2;

function run(key, { reps = 6, period = 2.6, opts = {}, lo = 0, hi = 1, alt = false, lagR = 0, noise = 0.012, v = vis, idle = 0, optsAt } = {}) {
  const c = new Coach(key), ev = [];
  const total = reps * period * (alt ? 2 : 1);
  for (let t = 0; t < total + idle; t += 1 / 24) {
    const tt = Math.min(t, total);
    let p;
    if (alt) {
      const i = Math.floor(tt / period), q = wave(tt % period, period);
      p = i % 2 ? { L: 0, R: q } : { L: q, R: 0 };
    } else p = { L: mix(lo, hi, wave(tt, period)), R: mix(lo, hi, wave(tt, period) * (1 - lagR)) };
    const w = pose(key, p, optsAt ? optsAt(tt) : opts).map((a) => ({ x: a.x + rnd() * noise, y: a.y + rnd() * noise, z: a.z + rnd() * noise * 2 }));
    ev.push(...c.update(w, v, t).events);
  }
  return { c, ev, reps: ev.filter((e) => e.type === 'rep').length, clean: ev.filter((e) => e.type === 'rep' && e.clean).length, faults: [...new Set(ev.filter((e) => e.type === 'fault').map((e) => e.id))], sets: ev.filter((e) => e.type === 'set') };
}
const mix = (a, b, p) => a + (b - a) * p;

let bad = 0;
const check = (name, ok, r) => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : JSON.stringify({ reps: r.reps, clean: r.clean, faults: r.faults, sets: r.sets })); };

for (const k of Object.keys(EXERCISES)) {
  let r = run(k); check(`${k}: 6 good reps, no false alarms`, r.reps === 6 && r.clean === 6 && !r.faults.length, r);
  r = run(k, { hi: 0.45 }); check(`${k}: half reps are caught`, r.faults.includes('top') && r.clean === 0 && r.reps === 6, r);
  r = run(k, { lo: 0.5 }); check(`${k}: not lowering is caught`, r.faults.includes('bottom'), r);
  r = run(k, { period: 0.9 }); check(`${k}: rushing is caught`, r.faults.includes('tooFast'), r);
  const one = vis.slice(); for (const i of [12, 14, 16]) one[i] = 0.2;
  r = run(k, { v: one }); check(`${k}: works with one arm hidden`, r.reps === 6 && r.clean === 6, r);
}
const expect = (name, key, o, id) => { const r = run(key, o); check(name, r.faults.includes(id) && r.reps === 6, r); };
expect('curl: elbow drifting', 'curl', { opts: { drift: 55 } }, 'elbowDrift');
expect('curl: swinging', 'curl', { optsAt: (t) => ({ lean: 24 * Math.sin((2 * Math.PI * t) / 2.6) }) }, 'swing');
expect('shoulder: leaning back', 'shoulder', { opts: { lean: -30 } }, 'leanBack');
expect('shoulder: wrists off line', 'shoulder', { opts: { tilt: 40 } }, 'stackWrist');
expect('shoulder: uneven', 'shoulder', { lagR: 0.5 }, 'uneven');
expect('chest: elbows flared', 'chest', { opts: { flare: 92 } }, 'flare');
expect('lateral: too high', 'lateral', { opts: { high: 125 } }, 'tooHigh');
expect('lateral: bent arms', 'lateral', { opts: { bend: 75 } }, 'bentArms');
expect('row: too upright', 'row', { opts: { lean: 21 } }, 'bendOver');
expect('triceps: elbows dropping', 'triceps', { opts: { drop: 55 } }, 'elbowUp');
let r = run('curl', { alt: true, reps: 4 }); check('curl: alternating arms count separately', r.reps === 8 && r.clean === 8, r);
r = run('curl', { idle: 12 }); check('set ends by itself after resting', r.sets.length === 1 && r.sets[0].reps === 6, r);
r = run('shoulder', { v: vis.map((x, i) => (i > 22 ? 0.1 : x)) }); check('hips out of frame: no counting', r.reps === 0, r);
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
