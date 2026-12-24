// Run with: node test.mjs
import { Coach, measure, mistakes, CUES } from './engine.js';
import { EXERCISES } from './exercises.js';
import { talk } from './coach.js';
import { pose } from './demo.js';

let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5);
const vis = Array(33).fill(1);
const wave = (t, period) => (1 - Math.cos((2 * Math.PI * t) / period)) / 2;

function run(key, { reps = 6, period = 2.6, opts = {}, lo = 0, hi = 1, alt = false, lagR = 0, noise = 0.012, v = vis, idle = 0, optsAt, hand, only } = {}) {
  const c = new Coach(key), ev = [];
  // Width on an incline is judged by the camera angle. This perfect body only behaves like the real tracker from the front.
  if (key === 'incline') opts = { yaw: 15, ...opts };
  const total = reps * period * (alt ? 2 : 1);
  // One second in the start position first, like a real set. `lo` starts after the first rep.
  const from = lo;
  for (let t = -1; t < total + idle; t += 1 / 24) {
    const tt = Math.max(0, Math.min(t, total));
    lo = tt < period / 2 ? 0 : from;
    let p;
    if (alt) {
      const i = Math.floor(tt / period), q = wave(tt % period, period);
      p = i % 2 ? { L: 0, R: q } : { L: q, R: 0 };
    } else if (only) p = { L: wave(tt, period), R: 0 };
    else p = { L: mix(lo, hi, wave(tt, period)), R: mix(lo, hi, wave(tt, period) * (1 - lagR)) };
    const w = pose(key, p, optsAt ? optsAt(tt) : opts).map((a) => ({ x: a.x + rnd() * noise, y: a.y + rnd() * noise, z: a.z + rnd() * noise * 2 }));
    if (hand && Math.round(t * 24) % 4 === 0) for (const s of ['L', 'R']) c.hand(s, { palm: 0, bend: 10, open: false, ...hand, ...(hand.noise ? { palm: hand.palm + rnd() * hand.noise } : {}) }, t);
    ev.push(...c.update(w, v, t).events);
  }
  return { c, ev, tries: ev.filter((e) => e.type === 'rep' || (e.type === 'miss' && !e.late)).length, reps: ev.filter((e) => e.type === 'rep').length - ev.filter((e) => e.type === 'miss' && e.late).length, clean: ev.filter((e) => e.type === 'rep' && e.clean).length, faults: [...new Set(ev.filter((e) => e.type === 'fault').map((e) => e.id))], sets: ev.filter((e) => e.type === 'set') };
}
// The demo position where the coach reads a given progress.
const find = (k, want) => { for (let q = 0; q <= 1; q += 0.01) if (measure(pose(k, q), vis, k).arms.L.p >= want) return q; return 1; };
const mix = (a, b, p) => a + (b - a) * p;

let bad = 0;
const check = (name, ok, r) => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : JSON.stringify({ reps: r.reps, clean: r.clean, faults: r.faults, sets: r.sets })); };

for (const k of Object.keys(EXERCISES)) {
  let r = run(k); check(`${k}: 6 good reps, no false alarms`, r.reps === 6 && r.clean === 6 && !r.faults.length, r);
  r = run(k, { hi: find(k, 0.62) }); check(`${k}: half reps are caught`, r.faults.includes('top') && r.reps === 0 && r.tries >= 5, r);
  r = run(k, { lo: find(k, 0.42) }); check(`${k}: not lowering is caught`, r.faults.includes('bottom'), r);
  r = run(k, { period: 0.9 }); check(`${k}: rushing is caught`, r.faults.includes('tooFast'), r);
  const one = vis.slice(); for (const i of [12, 14, 16]) one[i] = 0.2;
  r = run(k, { v: one }); check(`${k}: works with one arm hidden`, r.reps === 6 && r.clean === 6, r);
}
// A real mistake is named and the rep does not count. Soft mistakes are named, but the rep counts.
const expect = (name, key, o, id) => { const r = run(key, o), soft = id === 'uneven' || EXERCISES[key].soft?.includes(id); check(name, r.faults.includes(id) && (soft ? r.reps === 6 : r.reps <= 1), r); };
expect('curl: elbow drifting', 'curl', { opts: { drift: 55 } }, 'elbowDrift');
expect('curl: swinging', 'curl', { optsAt: (t) => ({ lean: 24 * Math.sin((2 * Math.PI * t) / 2.6) }) }, 'swing');
expect('shoulder: leaning back', 'shoulder', { opts: { lean: -30 } }, 'leanBack');
expect('shoulder: wrists off line', 'shoulder', { opts: { tilt: 40 } }, 'stackWrist');
expect('shoulder: uneven', 'shoulder', { lagR: 0.5 }, 'oneArm');
expect('lateral: too high', 'lateral', { opts: { high: 125 } }, 'tooHigh');
expect('lateral: bent arms', 'lateral', { opts: { bend: 75 } }, 'bentArms');
expect('row: too upright', 'row', { opts: { lean: 21 } }, 'bendOver');
expect('triceps: elbows dropping', 'triceps', { opts: { drop: 55 } }, 'elbowUp');
expect('fly: arms bending', 'fly', { opts: { bend: 85 } }, 'bentArms');
expect('fly: too deep', 'fly', { opts: { deep: true } }, 'tooDeep');
// Flared elbows alone only warn. On an incline they also take the hands out wide, so there the reps are refused.
for (const [k, flare, most] of [['chest', 92, 6], ['incline', 104, 1]]) { const r = run(k, { opts: { flare } }); check(`${k}: flared elbows are named`, r.reps <= most && r.faults.some((f) => f === 'flare' || f === 'tooWide'), r); }
// Reversed grip (palms towards the face), measured on real video. Only readings that fit the arm are trusted.
for (const k of ['chest', 'incline', 'decline']) for (const yaw of [10, 70]) {
  // From the side the real tracker squashes depth, which this perfect body does not. 40 degrees is what a real correct press showed.
  const flare = yaw > 45 ? 40 : 60;
  const right = run(k, { opts: { yaw, flare }, hand: { palm: -0.85, noise: 0.3, match: true } }), turned = run(k, { opts: { yaw, flare }, hand: { palm: 0.8, noise: 0.3, match: true } }), mixedUp = run(k, { opts: { yaw, flare }, hand: { palm: 0.8, noise: 0.3, match: false } });
  check(`${k}, seen from ${yaw}: palms forward is right`, !right.faults.includes('grip') && (yaw > 45 || right.reps === 6), right);
  check(`${k}, seen from ${yaw}: fists turned round does not count`, turned.reps <= 1 && turned.faults.includes('grip'), turned);
  check(`${k}, seen from ${yaw}: a mixed-up hand reading is ignored`, !mixedUp.faults.includes('grip'), mixedUp);
}
expect('push-up: hips sagging', 'pushup', { opts: { sag: 35 } }, 'hipsSag');
expect('push-up: hips high', 'pushup', { opts: { sag: -42 } }, 'hipsHigh');
expect('front raise: too high', 'front', { opts: { high: 130 } }, 'tooHigh');
expect('rear fly: too upright', 'rear', { opts: { lean: 27 } }, 'bendOver');
expect('upright row: too high', 'upright', { opts: { high: 122 } }, 'tooHigh');
expect('incline curl: elbow forward', 'inclinecurl', { opts: { drift: 85 } }, 'elbowDrift');
expect('concentration: elbow off the thigh', 'concentration', { opts: { drift: 1.3 } }, 'elbowDrift');
expect('skull crusher: elbows moving', 'skull', { opts: { drop: 50 } }, 'elbowUp');
expect('kickback: elbow dropping', 'kickback', { opts: { drop: 45 } }, 'elbowDrop');
expect('pushdown: elbows forward', 'pushdown', { opts: { drift: 54 } }, 'elbowDrift');
expect('dip: too deep', 'dip', { opts: { deep: true } }, 'tooDeep');
expect('pulldown: leaning back', 'pulldown', { opts: { lean: -42 } }, 'leanBack');
let r = run('curl', { alt: true, reps: 4 }); check('curl: alternating arms count separately', r.reps === 8 && r.clean === 8, r);
r = run('barcurl', { period: 6, lagR: 0.25 }); check('barbell curl: slow reps with one arm behind count once', r.reps === 6, r);
r = run('curl', { idle: 12 }); check('set ends by itself after resting', r.sets.length === 1 && r.sets[0].reps === 6, r);
r = run('shoulder', { v: vis.map((x, i) => (i > 22 ? 0.1 : x)) }); check('hips out of frame: no counting', r.reps === 0, r);
r = run('curl', { hand: { palm: 0.85, noise: 0.5 } }); check('curl: palms up counts', r.reps === 6 && !r.faults.length, r);
r = run('curl', { hand: { palm: 0, noise: 0.5 } }); check('curl: hammer grip does not count', r.reps === 0 && r.faults.includes('grip'), r);
r = run('curl', { hand: { palm: -0.9, noise: 0.3 } }); check('curl: palms down does not count', r.reps === 0 && r.faults.includes('grip'), r);
r = run('hammer', { hand: { palm: 0, noise: 0.5 } }); check('hammer: thumbs up counts', r.reps === 6 && !r.faults.length, r);
r = run('hammer', { hand: { palm: 0.9 } }); check('hammer: palms up does not count', r.reps === 0 && r.faults.includes('grip'), r);
r = run('curl', { hand: { palm: 0.9, bend: 68 } }); check('curl: bent wrists are named', r.reps === 6 && r.clean <= 1 && r.faults.includes('wrist'), r);
r = run('curl', { hand: { palm: 0.9, open: true } }); check('curl: open empty hand is named', r.faults.includes('empty'), r);
for (const k of ['shoulder', 'chest', 'lateral', 'barcurl']) { r = run(k, { only: true }); check(`${k}: one arm alone does not count`, r.reps === 0, r); }
for (const k of ['curl', 'hammer', 'shoulder', 'lateral']) { // lifting a hand to the head, waving, reaching up
  const c = new Coach(k), ev = [], P = pose('curl', 0, { yaw: 10 });
  for (let t = 0; t < 14; t += 1 / 24) {
    const q = Math.max(0, Math.sin(t * 1.6)), w = P.map((a) => ({ ...a }));
    const a = q * 1.9, sh = w[12], el = { x: sh.x - 0.1 * q, y: sh.y + Math.cos(a) * 0.29, z: sh.z - Math.sin(a) * 0.27 };
    w[14] = el; w[16] = { x: el.x + 0.05, y: el.y + 0.26 * Math.cos(a + 1.6 * q), z: el.z - 0.26 * Math.sin(a + 1.6 * q) * 0.6 };
    ev.push(...c.update(w, vis, t).events);
  }
  check(`${k}: just lifting a hand is not a rep`, !c.sets.concat(c.set).some((s) => s.reps), run(k, { reps: 1 }));
}
r = run('curl', { hi: 0.45, idle: 12 });
const mm = mistakes(r.c.sets); check('mistakes are listed per rep', mm[0]?.id === 'top' && mm[0].reps === 6 && r.sets[0].log.length === 6 && r.sets[0].focus === 'top', r);
for (const k of Object.keys(EXERCISES)) { r = run(k, { period: 0.9 }); const s = r.c.set; check(`${k}: clean count matches the log`, s.clean === s.log.filter((x) => !x.faults.length).length && s.reps === s.log.filter((x) => x.counted).length, r); }
const about = (o) => { const x = run('shoulder', o); return [x.ev.find((e) => e.id === 'stackWrist')?.about, x]; };
let [ab, x] = about({ opts: { tilt: 45 } }); check('shoulder: hands drifting out, both arms', ab?.dir === 'out' && ab.both, x);
[ab, x] = about({ opts: { tilt: -45 } }); check('shoulder: hands tipping in', ab?.dir === 'in', x);
r = run('shoulder', { lagR: 0.5 }); ab = r.ev.find((e) => e.type === 'fault' && e.id === 'oneArm')?.about; check('shoulder: names the slower arm', ab?.side === 'right' && !ab.both, r);
for (const k of Object.keys(EXERCISES)) {
  const src = EXERCISES[k].live.toString(), ids = ['top', 'bottom', 'tooFast', ...(EXERCISES[k].bilateral ? ['uneven', 'oneArm'] : []), ...[...src.matchAll(/'(\w+)'/g)].map((m) => m[1])];
  const ok = EXERCISES[k].setup && ids.every((id) => CUES[id] && [true, false].every((both) => ['in', 'out', 'front', 'back', 'head', 'feet'].every((dir) => { const w = talk(k, id, { side: 'right', both, dir }); return ['short', 'full', 'why', 'tip'].every((f) => w[f] && !w[f].includes('undefined')) && w.short.length < 50; })));
  check(`${k}: coach has words for every mistake (${ids.length})`, ok, run(k, { reps: 1 }));
}
// From the trainer review
const script = (key, parts, hand) => { // parts: [seconds, (0..1) => points]
  const c = new Coach(key), ev = []; let t = 0, n = 0;
  for (const [sec, f] of parts) for (let q = 0; q < sec; q += 1 / 24, t += 1 / 24) {
    const w = f(q / sec, q).map((a) => ({ x: a.x + rnd() * 0.012, y: a.y + rnd() * 0.012, z: a.z + rnd() * 0.024 }));
    if (hand && n++ % 4 === 0) for (const s of ['L', 'R']) c.hand(s, { palm: 0.9, bend: 5, open: false }, t);
    ev.push(...c.update(w, vis, t).events);
  }
  return { c, ev, reps: ev.filter((e) => e.type === 'rep').length - ev.filter((e) => e.type === 'miss' && e.late).length, faults: [...new Set(ev.filter((e) => e.type === 'fault').map((e) => e.id))], sets: ev.filter((e) => e.type === 'set') };
};
const reps5 = (k, o) => [13, (x, q) => pose(k, wave(q, 2.6), o)];
for (const k of ['row', 'onearm', 'rear', 'kickback']) {
  const L = EXERCISES[k].opts.lean;
  r = script(k, [[2, () => pose(k, 0, { lean: 2 })], [1, (x) => pose(k, 0, { lean: mix(2, L, x) })], [1, () => pose(k, 0)], reps5(k)]);
  check(`${k}: good reps right after bending down all count`, r.reps === 5 && !r.faults.includes('swing'), r);
}
r = script('curl', [[3, () => pose('curl', 0, { lean: 60 })], [1, (x) => pose('curl', 0, { lean: mix(60, 0, x) })], [1, () => pose('curl', 0)], reps5('curl')], true);
check('curl: good reps right after picking up the weights count', r.reps === 5, r);
r = script('curl', [[1, () => pose('curl', 0)], reps5('curl'), [1, (x) => pose('curl', 0, { lean: mix(0, 60, x) })], [2, () => pose('curl', 0, { lean: 60 })]], true);
check('curl: putting the weights down is not called swinging', !r.faults.includes('swing'), r);
for (const [k, wrong] of [['lateral', 'front'], ['front', 'lateral'], ['upright', 'lateral'], ['row', 'rear'], ['arnold', 'shoulder']]) {
  r = script(k, [[1, () => pose(wrong, 0, { yaw: 15 })], reps5(wrong, { yaw: 15 })]);
  check(`${k}: a ${wrong} movement does not count`, r.reps <= 1, r);
}
for (const k of ['curl', 'lateral']) { r = run(k, { opts: { lean: -32 } }); check(`${k}: leaning back the whole set is caught`, r.faults.includes('leanBack') && r.reps === 0, r); }
r = script('shoulder', [[1, () => pose('shoulder', 0)], [2, (x) => pose('shoulder', x)], [9, () => pose('shoulder', 1)], [2, (x) => pose('shoulder', 1 - x)], reps5('shoulder')]);
check('shoulder: holding at the top does not end the set', r.sets.length === 0 && r.reps === 6, r);
r = run('shoulder', { only: true }); check('shoulder: names the arm that stayed down', r.ev.filter((e) => e.type === 'fault' && e.id === 'oneArm').every((e) => e.about.side === 'right'), r);
r = run('curl', { opts: { drift: 80 } }); check('curl: arm lifted far forward is named, not ignored', r.faults.includes('elbowDrift') && r.reps === 0, r);
// Partly hidden right arm
const dim = (n) => vis.map((x, i) => ([14, 16].includes(i) ? n : x));
for (const n of [0.4, 0.2, 0.12]) { r = run('curl', { alt: true, reps: 4, v: dim(n), noise: 0.03 }); check(`curl: right arm hidden (${n}) still counts`, r.reps === 8, r); }
r = run('curl', { v: dim(0.2), noise: 0.03 }); check('curl: both arms together, one hidden, count once', r.reps === 6 && r.clean === 6, r);
r = run('curl', { only: true, v: dim(0.2), noise: 0.05 }); check('curl: a hidden arm that rests adds no reps', r.reps === 6, r);
r = run('hammer', { alt: true, reps: 4, v: dim(0.2) }); check('hammer: right arm hidden still counts', r.reps === 8, r);
// Wrong grip on every exercise that has a right one, seen from the front
const front = { yaw: 10 };
for (const [k, e] of Object.entries(EXERCISES)) if (e.palm) {
  const good = e.palm === 'side' ? 0.05 : 0.9, wrong = e.palm === 'side' ? 0.95 : 0.05, w = e.palm === 'down' || e.palm === 'forward' ? -1 : 1;
  r = run(k, { opts: front, hand: { palm: good * w, noise: 0.3 } }); check(`${k}: right grip counts`, r.reps === 6 && !r.faults.includes('grip'), r);
  r = run(k, { opts: front, hand: { palm: wrong * w, noise: 0.3 } }); check(`${k}: wrong grip ${e.soft?.includes('grip') ? 'is named' : 'does not count'}`, r.reps === (e.soft?.includes('grip') ? 6 : 0) && r.faults.includes('grip'), r);
  r = run(k, { opts: { yaw: 80 }, hand: { palm: wrong * w } }); check(`${k}: from the side the grip is not guessed`, !r.faults.includes('grip'), r);
}
for (const k of ['chest', 'incline', 'decline', 'benchbar', 'closegrip']) { r = run(k, { opts: { ...front, tilt: 45 } }); check(`${k}: hands too wide does not count`, r.reps <= 1 && r.faults.includes('tooWide'), r); }
for (const k of ['chest', 'incline', 'decline']) { r = script(k, [[1, () => pose('fly', 0, { lean: -EXERCISES[k].bench, ...front })], [13, (x, q) => pose('fly', wave(q, 2.6), { lean: -EXERCISES[k].bench, ...front })]]); check(`${k}: a fly does not count as a press`, r.reps <= 1, r); }
// Teach mode: learn five reps, accept the same form, reject a changed one
const teach = (k, o = {}) => {
  const c = new Coach(k, { teach: true }); let got = null;
  const h = !EXERCISES[k].palm ? null : EXERCISES[k].palm === 'side' ? 0.05 : EXERCISES[k].palm === 'up' ? 0.9 : -0.9;
  for (let t = -1, n = 0; t < 16; t += 1 / 24) {
    if (h !== null && n++ % 4 === 0) for (const s of ['L', 'R']) c.hand(s, { palm: h, bend: 5, open: false }, t);
    const w = pose(k, wave(Math.max(0, t), 3), { yaw: Math.min(25, EXERCISES[k].yaw), ...o }).map((a) => ({ x: a.x + rnd() * 0.012, y: a.y + rnd() * 0.012, z: a.z + rnd() * 0.024 }));
    for (const e of c.update(w, vis, t).events) if (e.type === 'learned') got = e.learned; else if (e.type === 'refused') teach.refused = e.id;
  }
  return got;
};
const after = (k, learned, o) => {
  const c = new Coach(k, { learned }), ev = [];
  for (let t = -1; t < 15; t += 1 / 24) ev.push(...c.update(pose(k, wave(Math.max(0, t), 3), { yaw: Math.min(25, EXERCISES[k].yaw), ...o }).map((a) => ({ x: a.x + rnd() * 0.012, y: a.y + rnd() * 0.012, z: a.z + rnd() * 0.024 })), vis, t).events);
  return { reps: ev.filter((e) => e.type === 'rep').length - ev.filter((e) => e.type === 'miss' && e.late).length, faults: [...new Set(ev.filter((e) => e.type === 'fault').map((e) => e.id))], ev };
};
const own = {};
for (const k of Object.keys(EXERCISES)) {
  own[k] = teach(k); check(`${k}: learns the form from five reps`, !!own[k], run(k, { reps: 1 }));
  if (own[k]) { r = after(k, own[k]); check(`${k}: the learned form still counts`, r.reps === 5, r); }
}
for (const [k, o] of [['incline', { flare: 85 }], ['chest', { flare: 85 }], ['decline', { flare: 85 }], ['closegrip', { flare: 50 }], ['incline', { tilt: 28 }], ['shoulder', { tilt: 28 }], ['curl', { drift: 34 }], ['pushdown', { drift: 34 }], ['skull', { drop: 32 }], ['triceps', { drop: 34 }], ['lateral', { bend: 50 }], ['row', { lean: 32 }], ['kickback', { drop: 26 }], ['fly', { bend: 110 }]]) {
  if (own[k]) { r = after(k, own[k], o); check(`${k}: after learning, ${JSON.stringify(o)} does not count`, r.reps <= 1, r); }
}
// From the second trainer review
for (const [k, o, id] of [['chest', { flare: 88 }, 'flare'], ['incline', { flare: 88 }, 'flare'], ['fly', { bend: 105 }, 'bentArms'], ['shoulder', { lean: -34 }, 'leanBack'], ['pushup', { sag: 21 }, 'hipsSag'], ['lateral', { bend: 52 }, 'bentArms'], ['triceps', { drop: 40 }, 'elbowUp']]) {
  teach.refused = null; const g = teach(k, o); check(`${k}: does not learn bad form (${id})`, !g && [id, null].includes(teach.refused), run(k, { reps: 1 }));
}
const mixed = (k, badRep, o, extra = {}) => { // one bad rep between good ones: only that rep is refused
  const c = new Coach(k); for (let t = -1; t < 15; t += 1 / 24) { const q = Math.max(0, t); c.update(pose(k, wave(q, 3), { yaw: 15, ...(Math.floor(q / 3) === badRep ? o : extra) }).map((a) => ({ x: a.x + rnd() * 0.01, y: a.y + rnd() * 0.01, z: a.z + rnd() * 0.02 })), vis, t); }
  return c.set.log.map((x) => (x.counted ? 1 : 0)).join('');
};
let mx = mixed('lateral', 1, { high: 128 }); check('lateral: only the bad rep is refused', mx === '10111', { faults: [mx] });
r = run('arnold', { period: 6 }); check('arnold: slow correct reps count', r.reps === 6, r);
for (const k of ['inclinecurl', 'preacher']) { r = run(k, { hand: { palm: 0 } }); check(`${k}: hammer grip is seen from the recommended place`, r.reps === 0 && r.faults.includes('grip'), r); }
for (const k of Object.keys(EXERCISES)) for (const period of [2.6, 4, 6]) { r = run(k, { period }); check(`${k}: correct reps count at ${period} s`, r.reps === 6, r); }
check('barbell bench: never tells you to move your hands under the bar', ['tooWide', 'tooNarrow', 'grip', 'empty'].every((id) => /rack the bar/i.test(talk('benchbar', id).full)), run('benchbar', { reps: 1 }));
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
