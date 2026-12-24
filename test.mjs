// Run with: node test.mjs
import { Coach, mistakes, CUES } from './engine.js';
import { EXERCISES } from './exercises.js';
import { talk } from './coach.js';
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
  r = run(k, { hi: ['arnold', 'inclinefly'].includes(k) ? 0.6 : 0.45 }); check(`${k}: half reps are caught`, r.faults.includes('top') && r.clean === 0 && r.reps === 6, r);
  r = run(k, { lo: EXERCISES[k].group === 'Biceps' ? 0.4 : 0.5 }); check(`${k}: not lowering is caught`, r.faults.includes('bottom'), r);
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
expect('fly: arms bending', 'fly', { opts: { bend: 85 } }, 'bentArms');
expect('fly: too deep', 'fly', { opts: { deep: true } }, 'tooDeep');
expect('incline: elbows flared', 'incline', { opts: { flare: 92 } }, 'flare');
expect('push-up: hips sagging', 'pushup', { opts: { sag: 35 } }, 'hipsSag');
expect('push-up: hips high', 'pushup', { opts: { sag: -42 } }, 'hipsHigh');
expect('front raise: too high', 'front', { opts: { high: 130 } }, 'tooHigh');
expect('rear fly: too upright', 'rear', { opts: { lean: 27 } }, 'bendOver');
expect('upright row: too high', 'upright', { opts: { high: 122 } }, 'tooHigh');
expect('incline curl: elbow forward', 'inclinecurl', { opts: { drift: 48 } }, 'elbowDrift');
expect('concentration: elbow off the thigh', 'concentration', { opts: { drift: true } }, 'elbowDrift');
expect('skull crusher: elbows moving', 'skull', { opts: { drop: 50 } }, 'elbowUp');
expect('kickback: elbow dropping', 'kickback', { opts: { drop: 45 } }, 'elbowDrop');
expect('pushdown: elbows forward', 'pushdown', { opts: { drift: 54 } }, 'elbowDrift');
expect('dip: too deep', 'dip', { opts: { deep: true } }, 'tooDeep');
expect('pulldown: leaning back', 'pulldown', { opts: { lean: -42 } }, 'leanBack');
let r = run('curl', { alt: true, reps: 4 }); check('curl: alternating arms count separately', r.reps === 8 && r.clean === 8, r);
r = run('curl', { idle: 12 }); check('set ends by itself after resting', r.sets.length === 1 && r.sets[0].reps === 6, r);
r = run('shoulder', { v: vis.map((x, i) => (i > 22 ? 0.1 : x)) }); check('hips out of frame: no counting', r.reps === 0, r);
r = run('curl', { hi: 0.45, idle: 12 });
const mm = mistakes(r.c.sets); check('mistakes are listed per rep', mm[0]?.id === 'top' && mm[0].reps === 6 && r.sets[0].log.length === 6 && r.sets[0].focus === 'top', r);
for (const k of Object.keys(EXERCISES)) { r = run(k, { period: 0.9 }); const s = r.c.set; check(`${k}: clean count matches the log`, s.clean === s.log.filter((x) => !x.faults.length).length && s.reps === s.log.length, r); }
const about = (o) => { const x = run('shoulder', o); return [x.ev.find((e) => e.id === 'stackWrist')?.about, x]; };
let [ab, x] = about({ opts: { tilt: 45 } }); check('shoulder: hands drifting out, both arms', ab?.dir === 'out' && ab.both, x);
[ab, x] = about({ opts: { tilt: -45 } }); check('shoulder: hands tipping in', ab?.dir === 'in', x);
r = run('shoulder', { lagR: 0.5 }); ab = r.ev.find((e) => e.id === 'uneven')?.about; check('shoulder: names the slower arm', ab?.side === 'right' && !ab.both, r);
for (const k of Object.keys(EXERCISES)) {
  const src = EXERCISES[k].live.toString(), ids = ['top', 'bottom', 'tooFast', ...(EXERCISES[k].bilateral ? ['uneven'] : []), ...[...src.matchAll(/'(\w+)'/g)].map((m) => m[1])];
  const ok = EXERCISES[k].setup && ids.every((id) => CUES[id] && [true, false].every((both) => ['in', 'out', 'front', 'back', 'head', 'feet'].every((dir) => { const w = talk(k, id, { side: 'right', both, dir }); return ['short', 'full', 'why', 'tip'].every((f) => w[f] && !w[f].includes('undefined')) && w.short.length < 50; })));
  check(`${k}: coach has words for every mistake (${ids.length})`, ok, run(k, { reps: 1 }));
}
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
