import { Coach, CUES, mistakes, readHand } from './engine.js';
import { EXERCISES, GROUPS } from './exercises.js';
import { HALFWAY, PRAISE, reason, talk } from './coach.js';
import { pose } from './demo.js';
import { rig, drawBody, pace } from './body.js';
import { drawSkeleton } from './skeleton.js';

const LIB = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0';
const MODELS = 'https://storage.googleapis.com/mediapipe-models';
const poseModel = (size) => `${MODELS}/pose_landmarker/pose_landmarker_${size}/float16/1/pose_landmarker_${size}.task`;
const HAND = `${MODELS}/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`;
const $ = (id) => document.getElementById(id);
const COLORS = { good: '#45dc83', bad: '#ff4b38', idle: '#b3a598' };

/* ---------- Stick figure ---------- */

const BONES = [
  [11, 13, 'L.upper'], [13, 15, 'L.fore'], [12, 14, 'R.upper'], [14, 16, 'R.fore'],
  [11, 12, 'torso'], [11, 23, 'torso'], [12, 24, 'torso'], [23, 24, 'torso'],
  [23, 25, ''], [25, 27, ''], [24, 26, ''], [26, 28, ''],
];

function fit(canvas) {
  const d = Math.min(devicePixelRatio || 1, 2);
  const w = Math.round(canvas.clientWidth * d), h = Math.round(canvas.clientHeight * d);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, w, h);
  return [g, w, h];
}

function bones(g, at, color, red, width) {
  g.lineCap = 'round';
  g.lineWidth = width;
  for (const isRed of [false, true]) for (const [a, b, part] of BONES) {
    if (red.includes(part) !== isRed) continue;
    g.strokeStyle = isRed ? COLORS.bad : color;
    g.beginPath(); g.moveTo(...at(a)); g.lineTo(...at(b)); g.stroke();
  }
}

// Simple stick figure for phones without WebGL 2.
function stick(canvas, pts, { live = 0, red = [], mirror = false }) {
  const [g, w, h] = fit(canvas);
  const k = Math.min(h / 1.9, w / 1.6), m = mirror ? -1 : 1;
  const at = (i) => [w / 2 + pts[i].x * k * m, h * 0.68 + pts[i].y * k];
  const color = live ? COLORS.good : COLORS.idle;
  bones(g, at, color, red, Math.max(3, k * 0.05));
  const [ax, ay] = at(7), [bx, by] = at(8);
  g.fillStyle = color;
  g.beginPath(); g.arc((ax + bx) / 2, (ay + by) / 2, k * 0.1, 0, 7); g.fill();
}

function body(canvas, key, pts, opts = {}) {
  const { grip, gear } = EXERCISES[key];
  const ok = drawBody(canvas, rig(pts, { grip, mirror: opts.mirror, vis: opts.vis }), { gear, ...opts });
  if (!ok) stick(canvas, pts, opts);
}

const still = matchMedia('(prefers-reduced-motion: reduce)');
function demoPose(key, ms, turn = 0) {
  const p = still.matches ? 0.6 : (1 - Math.cos((ms / 3000) * 2 * Math.PI)) / 2;
  return pose(key, p, { yaw: EXERCISES[key].yaw + turn });
}
// The demo also shows the worked muscles, the bench or seat, and a frame that fits the movement.
function demo(canvas, key, ms, turn, opts = {}) {
  const ex = EXERCISES[key], flat = ex.bench > 70 || ex.pose === 'pushup';
  body(canvas, key, demoPose(key, ms, turn), {
    muscles: ex.muscles, bench: !!ex.bench, seat: !!(ex.seat || (ex.bench && ex.bench < 70)),
    wide: ex.pose === 'pushup' ? 0.98 : 0.8,
    pin: ex.pose === 'pushup' ? -0.42 : ex.pin ?? null, bottom: flat ? -0.75 : ex.pin > 0 ? -1.05 : -0.72, top: flat ? 0.95 : 1.24, ...opts,
  });
}

/* ---------- Voice ---------- */

const voice = {
  on: true, busy: null, until: 0, last: {}, lastCue: -9e9, pending: null,
  pick() {
    const all = speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('en'));
    return all.find((v) => v.localService && v.default) || all.find((v) => v.localService) || all[0];
  },
  speak(text, kind) {
    if (!this.on || !('speechSynthesis' in window)) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const v = this.pick();
    if (v) u.voice = v;
    u.lang = v?.lang || 'en-US';
    u.rate = kind === 'count' ? 1.15 : 1.05;
    this.current = u;
    this.busy = kind;
    // Some phones never report the end of speech, so there is a time limit too.
    this.until = performance.now() + 700 + text.length * 80;
    u.onend = u.onerror = () => {
      if (this.current !== u) return;
      this.busy = null;
      const p = this.pending; this.pending = null;
      // After an explanation the latest count is always said, so nobody loses track.
      if (p && performance.now() - p.t < 9000) this.speak(p.text, 'count');
    };
    speechSynthesis.speak(u);
  },
  talking() { return this.busy === 'cue' && performance.now() < this.until; },
  count(text) {
    if (this.talking()) this.pending = { text, t: performance.now() };
    else this.speak(text, 'count');
  },
  // Explains fully the first time, then reminds. Never talks over an explanation that is still going.
  cue(r, { id, about }, n) {
    const now = performance.now();
    if (this.talking() || now - this.lastCue < 2800 || now < (this.last[id] ?? 0)) return false;
    const words = talk(r.key, id, about);
    const told = r.told[id] = (r.told[id] || 0) + 1;
    const text = told === 1 ? words.full : told % 4 === 0 ? words.tip : words.short;
    this.lastCue = now;
    this.last[id] = now + 5000 + text.length * 60;
    r.fixing = id;
    this.speak(n ? `${n} ${text}` : text, 'cue');
    return true;
  },
};
const briefed = new Set();

/* ---------- Pose model ---------- */

// The most exact body model first. About ten pictures a second are enough for it: on real video it judges width and grip better
// than the smaller one does at full speed. Phones that are too slow for it switch to the smaller one and remember that.
let filesPromise = null, size = localStorage.getItem('form-coach-model-2') || 'heavy';
const loaded = {};
const files = () => (filesPromise ??= (async () => {
  const lib = await import(`${LIB}/vision_bundle.mjs`);
  return { lib, set: await lib.FilesetResolver.forVisionTasks(`${LIB}/wasm`) };
})());
async function gpuOrCpu(make) {
  try { return await make('GPU'); } catch (e) { console.warn('GPU not available, using CPU', e); return make('CPU'); }
}
function load(name, build) {
  loaded[name] ??= files().then(build);
  loaded[name].catch(() => { delete loaded[name]; filesPromise = null; });
  return loaded[name];
}
const loadBody = (which) => load(which, ({ lib, set }) => gpuOrCpu((delegate) => lib.PoseLandmarker.createFromOptions(set, {
  baseOptions: { modelAssetPath: poseModel(which), delegate }, runningMode: 'VIDEO', numPoses: 1,
  minPoseDetectionConfidence: 0.6, minTrackingConfidence: 0.6,
})));
const loadHand = () => load('hand', ({ lib, set }) => gpuOrCpu((delegate) => lib.HandLandmarker.createFromOptions(set, {
  baseOptions: { modelAssetPath: HAND, delegate }, runningMode: 'IMAGE', numHands: 1,
  minHandDetectionConfidence: 0.35, minHandPresenceConfidence: 0.35,
})));

function checkSpeed(r, ms) {
  r.speed = r.speed ? r.speed * 0.95 + ms * 0.05 : ms;
  r.frames = (r.frames || 0) + 1;
  if (size !== 'heavy' || r.frames < 60 || r.speed < 95 || r.switching) return;
  r.switching = true;
  loadBody('full').then((m) => {
    size = 'full';
    localStorage.setItem('form-coach-model-2', size);
    r.model = m;
    r.coach.model = size;
  }).catch(console.warn);
}

// The frame that is being checked. The skeleton is drawn on this same frame, so lines and picture fit exactly.
const snap = $('frame');
// Cuts out one hand from the camera picture and reads its direction. Left and right take turns.
// From the side only the nearer hand can be read, so it gets all the attention.
const cut = document.createElement('canvas');
cut.width = cut.height = 256;
function lookAtHand(r, flat, world, vis, now) {
  if (!r.hand || now - (r.handAt ?? 0) < 60) return;
  r.handAt = now;
  r.side = r.coach.turn > 45 && r.coach.near ? r.coach.near : r.side === 'L' ? 'R' : 'L';
  const [el, wr, pinky, index] = r.side === 'L' ? [13, 15, 17, 19] : [14, 16, 18, 20];
  if (vis[wr] < 0.1) return;
  const W = snap.width, H = snap.height, px = (i) => ({ x: flat[i].x * W, y: flat[i].y * H });
  const s = px(11), o = px(12), h = px(23), a = px(wr), b = px(pinky), c = px(index);
  const torso = Math.hypot(s.x - h.x, s.y - h.y);
  const box = Math.max(60, Math.hypot(s.x - h.x, s.y - h.y, o.x - s.x) * 0.62);
  const x = (a.x + b.x + c.x) / 3 - box / 2, y = (a.y + b.y + c.y) / 3 - box / 2;
  const g = cut.getContext('2d');
  g.fillRect(0, 0, 256, 256);
  g.drawImage(snap, x, y, box, box, 0, 0, 256, 256);
  let res;
  try { res = r.hand.detect(cut); } catch (e) { console.warn(e); return; }
  // Unsure readings are often the wrong way round, so they are left out.
  if (!res.landmarks[0] || res.handedness[0][0].score < 0.7) return;
  const at = (i) => ({ x: res.landmarks[0][i].x * box, y: res.landmarks[0][i].y * box });
  // Make sure this is the right hand: it has to be near this wrist, and nearer to it than to the other one.
  const found = { x: x + at(0).x, y: y + at(0).y }, other = px(r.side === 'L' ? 16 : 15);
  const away = Math.hypot(found.x - a.x, found.y - a.y);
  if (away > torso * 0.4 || away > Math.hypot(found.x - other.x, found.y - other.y)) return;
  (r.hands ??= {})[r.side] = { t: now, from: [a.x, a.y], pts: res.landmarks[0].map((q) => [x + q.x * box, y + q.y * box]) };
  const match = res.handedness[0][0].categoryName === (r.side === 'L' ? 'Left' : 'Right');
  const reading = { match, ...readHand(res.worldLandmarks[0], world, r.side, { elbow: px(el), wrist: a, heel: at(0), middle: at(9), torso }) };
  r.lastHand = [r.side, reading];
  r.coach.hand(r.side, reading, now / 1000);
}

/* ---------- Workout ---------- */

const video = $('video');
let run = null;
let facing = 'user';

async function openCamera(r) {
  r.stream?.getTracks().forEach((t) => t.stop());
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false, video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 960 }, frameRate: { ideal: 30 } },
  });
  if (run !== r) { stream.getTracks().forEach((t) => t.stop()); return; }
  r.stream = stream;
  video.srcObject = stream;
  for (const el of [video, snap, $('overlay')]) el.classList.toggle('mirror', facing === 'user');
  await video.play();
}

async function keepAwake() {
  try { if (run && !document.hidden) run.lock = await navigator.wakeLock?.request('screen'); } catch { /* battery saver */ }
}

const screen = (id) => { for (const s of ['home', 'workout', 'result']) $(s).hidden = s !== id; scrollTo(0, 0); };

async function start(key, teach = false) {
  const ex = EXERCISES[key];
  const r = run = { key, ex, goal: teach ? 0 : goals[key], began: Date.now(), teach, coach: new Coach(key, { teach, learned: teach ? null : forms[key] ?? null }), told: {}, praise: 0, missing: performance.now(), hints: 0, nextHint: 0, lastFrame: -1 };
  screen('workout');
  $('name').textContent = ex.name;
  $('cue').className = '';
  $('cue').textContent = ex.place;
  $('msg').textContent = 'Starting the camera…';
  voice.last = {}; voice.lastCue = -9e9;
  // The full briefing plays once per visit. Lifting interrupts it.
  voice.speak(teach ? `Show me your best ${ex.name}. I need five slow, perfect reps, and I will learn your form from them. ${ex.setup} ${ex.place}`
    : briefed.has(key) ? `${ex.name}. Ready when you are.` : `${ex.name}. ${ex.setup} ${ex.place}`, 'brief');
  briefed.add(key);
  keepAwake();
  requestAnimationFrame(tick);
  try {
    await openCamera(r);
  } catch (e) {
    if (run === r) $('msg').textContent = e.name === 'NotAllowedError'
      ? 'The camera is blocked. Allow the camera for this site in Chrome, then try again.'
      : `The camera did not start: ${e.message}`;
    return;
  }
  if (run !== r) return;
  $('msg').textContent = 'Loading the coach. The first time takes a little longer.';
  try {
    const model = await loadBody(size);
    loadHand().then((h) => { r.hand = h; }).catch((e) => { console.warn('No hand tracking', e); r.handFailed = true; });
    if (run !== r) return;
    r.model = model;
    r.coach.model = size;
    r.missing = performance.now();
    $('msg').textContent = '';
  } catch (e) {
    console.error(e);
    if (run === r) $('msg').textContent = 'The pose model did not load. Check your internet and try again.';
  }
}

function stop() {
  const r = run;
  if (!r) return null;
  run = null;
  r.stream?.getTracks().forEach((t) => t.stop());
  r.lock?.release?.().catch(() => {});
  video.srcObject = null;
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  if (r.coach.set.log.length) { save(r.key, r.coach.set); r.coach.sets.push(r.coach.set); }
  return r;
}

function tick(now) {
  const r = run;
  if (!r) return;
  requestAnimationFrame(tick);
  pace(now);
  r.n = (r.n || 0) + 1;
  // On the home screen some bodies show their back. Here they face the same way as the person.
  const face = r.ex.yaw > 120 ? 20 - r.ex.yaw : 0;
  $('demo').hidden = !!r.person;
  if (!r.person && r.n % 3 === 0) demo($('demo'), r.key, now, face, { fade: 0 });
  if (!r.model || video.readyState < 2 || video.currentTime === r.lastFrame) return;
  r.lastFrame = video.currentTime;
  let res;
  const began = performance.now();
  const g = $('overlay'), ctx = g.getContext('2d');
  if (snap.width !== video.videoWidth || snap.height !== video.videoHeight) {
    // First frame, or the phone was turned. Positions in the old picture mean nothing in the new one.
    snap.width = g.width = video.videoWidth; snap.height = g.height = video.videoHeight;
    r.points = null; r.hands = {}; r.coach.smooth = null;
  }
  snap.getContext('2d').drawImage(video, 0, 0);
  try { res = r.model.detectForVideo(snap, now); } catch (e) { console.error(e); return; }
  checkSpeed(r, performance.now() - began);
  const world = res.worldLandmarks[0], flat = res.landmarks[0];
  ctx.clearRect(0, 0, g.width, g.height);

  if (!world) {
    r.points = null;
    if (now - (r.seenAt ?? -9e9) > 1000) r.person = false;
    hint(r, now, 'I cannot see you. Step into the camera view');
    show(r, { state: 'none', ...r.coach.finish(now / 1000, [], {}) }, now);
    return;
  }
  r.person = true;
  r.seenAt = now;
  // A joint just outside the picture is an estimate. Far outside, it is unknown.
  const vis = world.map((p, i) => {
    const off = Math.max(-flat[i].x, flat[i].x - 1, -flat[i].y, flat[i].y - 1);
    return off > 0.1 ? -1 : off > 0.02 ? Math.min(0.3, p.visibility ?? 1) : p.visibility ?? 1;
  });
  // Fast phones read the hands in every exercise, so the skeleton shows real fingers.
  if (r.ex.palm || r.ex.wrist || r.coach.hidden.length || r.speed < 45) lookAtHand(r, flat, r.coach.smooth ?? world, vis, now);
  const out = r.coach.update(world, vis, now / 1000);
  skeleton(r, ctx, flat, vis, out, now);
  record(r, flat, world, now);

  if (out.state === 'frame') hint(r, now, 'Step back. I need to see your arms and hips');
  else { r.missing = now; r.hints = 0; }
  show(r, out, now);
}

// Keeps the tracked points of the last minutes. If a rep was judged wrongly, the person can share them. No picture is kept.
function record(r, flat, world, now) {
  const n = (v) => Math.round(v * 1000) / 1000, pack = (a) => a.map((q) => [n(q.x), n(q.y), n(q.z), n(q.visibility ?? 1)]);
  (r.tape ??= []).push({ t: n(now / 1000), w: pack(world), f: pack(flat), ...(r.lastHand && { hand: r.lastHand }), model: r.coach.model });
  r.lastHand = null;
  if (r.tape.length > 3600) r.tape.shift();
}

function skeleton(r, ctx, flat, vis, out, now) {
  const { width: W, height: H } = snap, d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const raw = flat.map((q) => [q.x * W, q.y * H]), mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const size = Math.max(d(mid(raw[11], raw[12]), mid(raw[23], raw[24])), d(raw[11], raw[12]) * 1.25);
  r.size = r.points ? r.size + (size - r.size) * 0.08 : size;
  // Small jitter is smoothed away. Real movement is followed at once, so the lines stay on the body.
  r.points = r.points ? raw.map((q, i) => { const o = r.points[i], k = Math.min(1, 0.35 + (d(q, o) / r.size) * 14); return [o[0] + (q[0] - o[0]) * k, o[1] + (q[1] - o[1]) * k]; }) : raw;
  // A hand is read a few times a second. In between it moves along with the wrist.
  const hands = {};
  for (const [side, wr] of [['L', 15], ['R', 16]]) {
    const h = r.hands?.[side];
    if (h && now - h.t < 320) hands[side] = h.pts.map((q) => [q[0] + raw[wr][0] - h.from[0], q[1] + raw[wr][1] - h.from[1]]);
  }
  drawSkeleton(ctx, r.points, vis, { S: r.size, hands, red: out.red, live: out.state === 'live',
    width: r.ex.wide === undefined || out.state !== 'live' ? null : out.cue?.id === 'tooWide' ? 'bad' : 'good' });
}

function hint(r, now, text) {
  if (now - r.missing < 3500) return;
  r.hintText = text;
  if (now > r.nextHint && r.hints < 3 && !(voice.busy && now < voice.until) && !r.coach.restFrom) {
    r.hints++;
    r.nextHint = now + 9000;
    voice.speak(text, 'cue');
  }
}

function show(r, out, now) {
  const { coach } = r;
  const rep = out.events.find((e) => e.type === 'rep');
  const miss = out.events.find((e) => e.type === 'miss');
  const faults = out.events.filter((e) => e.type === 'fault');
  const fault = faults.find((e) => e.id === miss?.id) ?? faults[0];
  const set = out.events.find((e) => e.type === 'set');
  const lesson = out.events.find((e) => e.type === 'lesson'), learned = out.events.find((e) => e.type === 'learned');
  const refused = out.events.find((e) => e.type === 'refused'), unseen = out.events.some((e) => e.type === 'unseen');
  if (refused) {
    r.note = { text: 'Not saved. Fix this and show me again', until: now + 8000 };
    voice.speak(`I won't learn this one, because there is a mistake in it. ${talk(r.key, refused.id).full} Then show me five new reps.`, 'cue');
  }
  if (unseen) r.note = { text: 'I need to see both hands from the front to learn this', until: now + 5000 };
  if (learned) {
    forms[r.key] = learned.learned;
    write('form-coach-forms', forms);
    r.teach = false;
    r.goal = goals[r.key];
    r.note = { text: 'I know your form now', until: now + 6000 };
    voice.speak("Got it. I know your form now. From here on, I compare every rep with these five. Keep the phone in this spot.", 'cue');
  }
  if (rep || miss) coach.restFrom = null;
  // A wrong rep is always announced, even if its mistake was explained a moment ago.
  const about = fault ?? (miss && { id: miss.id, about: coach.about[miss.id] });
  const said = about && voice.cue(r, about, rep ? `${rep.n}.` : miss ? 'Not counted.' : '');
  if (miss) {
    if (!said) voice.count(`Not counted. ${reason(r.key, miss.id)}`);
    if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.([60, 50, 60]);
  }
  if (rep) {
    const left = r.goal - rep.n;
    if (!said) {
      const goal = lesson && !refused ? (lesson.n < lesson.of ? `. ${lesson.of - lesson.n} more to learn` : '') : !r.goal ? '' : left === 0 ? '. Target reached. Well done.' : left === 1 ? '. One more.' : left === 3 && r.goal > 5 ? '. Three more.' : '';
      // A clean rep right after a correction gets praise.
      const praise = !goal && rep.clean && r.fixing ? `. ${PRAISE[r.praise++ % PRAISE.length]}` : '';
      if (rep.clean) r.fixing = null;
      const half = !goal && !praise && r.goal >= 8 && rep.n === Math.ceil(r.goal / 2) && coach.set.clean === rep.n ? `. ${HALFWAY[coach.sets.length % HALFWAY.length]}` : '';
      voice.count(rep.n + (goal || praise || half));
    }
    const c = $('count'); c.classList.remove('hit'); void c.offsetWidth; c.classList.add('hit');
    if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(left === 0 ? [80, 60, 80] : 25);
  }
  if (set) {
    save(r.key, set);
    const tip = !set.focus ? 'Great form. Rest, then do it again.'
      : `The main thing to work on: ${CUES[set.focus].name}. ${talk(r.key, set.focus, coach.about[set.focus]).short}.`;
    const wrong = set.log.length - set.reps;
    const rest = ' Rest about ninety seconds.';
    r.restSaid = false;
    voice.speak(set.reps ? `Set done. ${plural(set.reps, 'good rep')}${wrong ? `, and ${wrong} that I did not count` : ''}. ${tip}${set.focus ? rest : ''}`
      : `Let's call that a practice set. ${tip}${rest}`, 'brief');
  }

  const last = coach.sets.at(-1);
  const resting = coach.restFrom && !coach.set.log.length && last;
  const s = resting ? last : coach.set;
  const reached = r.goal && s.reps >= r.goal;
  $('count').textContent = s.reps;
  $('of').textContent = r.goal ? `/ ${r.goal}` : s.reps === 1 ? 'rep' : 'reps';
  $('setNo').textContent = `Set ${coach.sets.length + (resting ? 0 : 1)}`;
  const palm = r.ex.palm && r.hand && out.state === 'live' ? coach.gripText(now / 1000) : '';
  const hidden = out.state === 'live' && coach.hidden.length === 1 ? `${coach.hidden[0] === 'L' ? 'Left' : 'Right'} hand hidden, estimating` : '';
  $('elbow').textContent = hidden || palm || (out.elbow ? `Elbow ${out.elbow}°` : '');
  // Reps per arm, for lifts where the arms can take turns.
  const per = (side) => s.log.filter((x) => x.counted && x.arms.includes(side)).length;
  $('arms').textContent = !r.ex.bilateral && s.log.length ? `Left ${per('L')}, right ${per('R')}` : '';
  benchCheck(r, out, now);
  help(r, out, now);
  if (resting && !r.restSaid && now / 1000 - coach.restFrom > 90) {
    r.restSaid = true;
    voice.speak(`Ready for set ${coach.sets.length + 1}?${last.focus ? ` Remember: ${talk(r.key, last.focus, coach.about[last.focus]).short}.` : ''}`, 'brief');
  }
  const marks = s.log.map((x) => (!x.counted ? 'no' : x.faults.length ? 'warn' : 'ok'));
  for (let i = s.reps; i < r.goal; i++) marks.push('');
  const sig = marks.join();
  if (r.sig !== sig) { r.sig = sig; $('ticks').replaceChildren(...marks.map((m) => Object.assign(document.createElement('i'), { className: m }))); }

  const bad = out.red.length > 0;
  $('top').className = bad ? 'bad' : out.state === 'live' ? 'good' : '';
  const cue = $('cue');
  cue.className = bad ? 'bad' : '';
  const rest = resting ? Math.round(now / 1000 - coach.restFrom) : 0;
  const text = bad && out.cue ? talk(r.key, out.cue.id, out.cue.about).short
    : resting ? `Rest ${Math.floor(rest / 60)}:${String(rest % 60).padStart(2, '0')}`
    : r.note && now < r.note.until ? r.note.text
    : r.teach && out.state === 'live' ? `Show me perfect reps: ${coach.lessons?.length ?? 0} of 5`
    : reached ? 'Target reached'
    : out.state === 'live' ? ''
    : out.state === 'position' ? 'Get into the start position'
    : now - r.missing > 3500 && r.hintText ? r.hintText : r.ex.place;
  if (cue.textContent !== text) cue.textContent = text;
}

// A trainer does not stay silent when something is off: wrong position, or hands that cannot be checked.
function help(r, out, now) {
  const { coach } = r, free = !voice.talking() && !(voice.busy && now < voice.until);
  // Lifting, but never reaching the position this exercise needs.
  const w = coach.smooth, arms = w ? [13, 14, 15, 16].reduce((n, i) => n + w[i].y - w[i < 15 ? i - 2 : i - 4].y, 0) : 0;
  r.armRange = out.state === 'position' ? { low: Math.min(r.armRange?.low ?? arms, arms), high: Math.max(r.armRange?.high ?? arms, arms), from: r.armRange?.from ?? now } : null;
  if (r.armRange && now - r.armRange.from > 3500 && r.armRange.high - r.armRange.low > 0.25 && free && now > (r.positionAt ?? 0) && !coach.restFrom) {
    r.positionAt = now + 12000;
    r.armRange = null;
    voice.speak(r.ex.live.toString().includes('bendOver') ? talk(r.key, 'bendOver').full : `Get into the start position first. ${r.ex.setup}`, 'cue');
  }
  if (out.state === 'live' && !coach.restFrom) {
    r.outFrom = coach.outside?.length ? r.outFrom ?? now : null;
    if (r.outFrom && now - r.outFrom > 900 && free && r.outSet !== coach.sets.length) {
      r.outSet = coach.sets.length;
      const text = `Your ${coach.outside.length > 1 ? 'hands leave' : `${coach.outside[0] === 'L' ? 'left' : 'right'} hand leaves`} the picture. Move the phone back a little${innerHeight > innerWidth ? ', or turn it on its side' : ''}.`;
      voice.speak(text, 'cue');
      r.note = { text: 'Your hand leaves the picture', until: now + 6000 };
    }
    // Grip and width can only be checked from the front.
    const side = r.ex.palm && coach.turn > 48, moved = coach.moved(), leans = coach.leansOff();
    if (moved) r.note = { text: 'Phone moved. Not comparing with your form', until: now + 500 };
    r.angleFrom = side || moved || leans ? r.angleFrom ?? now : null;
    if (r.angleFrom && now - r.angleFrom > 2500 && free && now > (r.angleAt ?? 0)) {
      r.angleAt = now + 45000;
      voice.speak(side && r.ex.wide !== undefined ? "I'm seeing you from the side. I can check your nearer hand and your width, but not everything. For a full check, move the phone more in front of you."
        : side ? "I'm seeing you from the side, so I can't check your grip or your width. Move the phone more in front of you, so I can see both hands."
        : moved ? 'The phone is not where it was when you showed me your form. Move it back, or teach me again from here.'
          : 'Your body angle is different from when you taught me. If you moved the phone or the bench, teach me again. If not, set your position like last time.', 'cue');
      r.note = { text: side ? 'Seen from the side: checking less' : moved ? 'Phone moved since I learned your form' : 'Different angle than when you taught me', until: now + 7000 };
    }
  }
  // The grip matters here, but the hands are not readable.
  if (!r.ex.palm || out.state !== 'live' || coach.restFrom || coach.turn > 45) { r.blindFrom = null; return; }
  if (!r.handFailed && (!r.hand || !coach.blind(now / 1000))) { r.blindFrom = null; return; }
  r.blindFrom ??= now;
  if (now - r.blindFrom > 3500 && free && r.blindSet !== coach.sets.length) {
    r.blindSet = coach.sets.length;
    const text = r.handFailed ? 'Hand check is not working right now. I will only check your arms and body.'
      : "I can't see your hands clearly, so I can't check your grip. Turn a little towards the camera, or add some light.";
    voice.speak(text, 'cue');
    r.note = { text: r.handFailed ? 'Grip is not being checked' : 'Show me your hands', until: now + 6000 };
  }
}

// Before the first rep, say it once if the bench angle looks clearly wrong.
function benchCheck(r, out, now) {
  const want = r.ex.bench;
  if (!want || r.benchDone || r.coach.set.reps || r.coach.sets.length || out.state !== 'live') { r.benchOff = null; return; }
  const text = want === 45 ? (out.lean < 25 ? 'Your bench looks too upright. Lower it to between 30 and 45 degrees.' : out.lean > 76 ? 'Your bench looks too flat. Raise it to at least 30 degrees.' : null)
    : want === 90 ? (out.lean < 68 ? 'Your bench looks tilted. Set it flat for this one.' : null)
    : out.lean < 93 ? 'Your bench looks flat. For a decline press, your head has to be lower than your hips.' : null;
  if (!text) { r.benchOff = null; return; }
  r.benchOff ??= now;
  if (now - r.benchOff > 1800) { r.benchDone = true; voice.speak(text, 'cue'); r.note = { text, until: now + 6000 }; }
}

/* ---------- Results ---------- */

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const el = (tag, text = '', cls = '') => Object.assign(document.createElement(tag), { textContent: text, className: cls });

function showResult(r) {
  const { sets } = r.coach;
  const reps = sets.reduce((n, s) => n + s.reps, 0), clean = sets.reduce((n, s) => n + s.clean, 0);
  const unseen = r.ex.palm ? sets.reduce((n, s) => n + s.log.filter((x) => x.unchecked && x.counted).length, 0) : 0;
  const missed = sets.reduce((n, s) => n + s.log.length, 0) - reps;
  const wrong = mistakes(sets);
  r.redParts = [...new Set(wrong.flatMap((m) => CUES[m.id].parts))].flatMap((p) => (p === 'torso' ? [p] : [`L.${p}`, `R.${p}`]));
  result = r;
  $('report').textContent = 'A rep was judged wrongly? Save the data';
  screen('result');

  $('resName').textContent = r.ex.name;
  $('resReps').textContent = reps;
  $('resWord').textContent = reps === 1 ? 'rep' : 'reps';
  $('resClean').textContent = missed ? `${plural(missed, 'wrong rep')} not counted` : clean === reps ? 'Every rep was clean' : `${clean} of ${reps} clean`;
  $('resClean').style.color = clean / (reps + missed) >= 0.7 ? '' : 'var(--bad)';

  const secs = Math.round((Date.now() - r.began) / 1000);
  // Average time between reps inside a set.
  const gaps = sets.flatMap((s) => s.log.slice(1).map((x, i) => x.t - s.log[i].t));
  const pace = gaps.length ? `${(gaps.reduce((a, b) => a + b, 0) / gaps.length).toFixed(1)} s` : '–';
  const facts = [['Clean reps', `${Math.round((clean / (reps + missed)) * 100)}%`], ['Time', `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`], ['Per rep', pace]];
  $('facts').replaceChildren(...facts.map(([k, v]) => { const d = el('div'); d.append(el('dt', k), el('dd', v)); return d; }));

  $('resSets').replaceChildren(...sets.map((s, i) => {
    const li = el('li'), bar = el('div');
    bar.setAttribute('role', 'img');
    bar.setAttribute('aria-label', `${s.clean} clean, ${s.log.length - s.reps} not counted`);
    bar.append(...s.log.map((x) => el('i', '', !x.counted ? 'no' : x.faults.length ? 'warn' : '')));
    li.append(el('span', `Set ${i + 1}`), bar, el('em', r.goal ? `${s.reps} / ${r.goal}` : plural(s.reps, 'rep')));
    return li;
  }));

  $('resNote').textContent = unseen ? `I could not see your hands from the front in ${plural(unseen, 'rep')}, so the grip was not checked there.` : '';
  $('fixTitle').textContent = wrong.length ? 'What to fix' : 'No mistakes found';
  $('fixes').replaceChildren(...(wrong.length ? wrong.map((m) => {
    const w = talk(r.key, m.id, r.coach.about[m.id]), li = el('li');
    li.append(el('strong', CUES[m.id].name), el('span', plural(m.reps, 'rep')), el('p', w.full), el('small', w.why));
    return li;
  }) : [el('li', 'Add a little weight or a few reps next time.')]));
  requestAnimationFrame(spin);
}
let result = null;
function spin(now) {
  if (!result || $('result').hidden) return;
  requestAnimationFrame(spin);
  if (scrollY > 330) return;
  demo($('resBody'), result.key, now, 0, { live: 1, red: result.redParts, muscles: [] });
}

/* ---------- Home and history ---------- */

const day = () => new Date().toLocaleDateString('en-CA');
function read(name) {
  try { return JSON.parse(localStorage.getItem(name) || '{}'); } catch { return {}; }
}
function write(name, value) {
  try { localStorage.setItem(name, JSON.stringify(value)); } catch { /* storage full or off */ }
}
function save(key, { reps, clean }) {
  const all = read('form-coach');
  ((all[day()] ??= {})[key] ??= []).push({ reps, clean });
  write('form-coach', all);
}

const KEYS = Object.keys(EXERCISES);
const forms = read('form-coach-forms'); // the person's own correct form for each exercise
const saved = read('form-coach-goals');
const goals = Object.fromEntries(KEYS.map((k) => [k, Number.isInteger(saved[k]) ? saved[k] : 10]));
let chosen = KEYS.includes(saved.last) ? saved.last : KEYS[0];

const chip = (text, go) => { const b = el('button', text); b.type = 'button'; b.onclick = go; return b; };
// Each muscle group remembers the exercise used last.
const recent = Object.fromEntries(GROUPS.map((g) => [g, KEYS.find((k) => EXERCISES[k].group === g)]));
$('groups').append(...GROUPS.map((g) => chip(g, () => choose(recent[g]))));
const center = (box, b) => box.scrollTo({ left: b.offsetLeft - (box.clientWidth - b.offsetWidth) / 2, behavior: still.matches ? 'auto' : 'smooth' });

function choose(key) {
  chosen = key;
  const today = read('form-coach')[day()] || {};
  const sets = today[key] || [];
  $('exName').textContent = EXERCISES[key].name;
  $('exWorks').textContent = EXERCISES[key].works;
  $('exPlace').textContent = EXERCISES[key].place;
  $('today').textContent = sets.length ? `Today: ${plural(sets.length, 'set')}, ${plural(sets.reduce((n, s) => n + s.reps, 0), 'rep')}` : '';
  const { group } = EXERCISES[key], keys = KEYS.filter((k) => EXERCISES[k].group === group);
  recent[group] = key;
  if ($('strip').dataset.group !== group) {
    $('strip').dataset.group = group;
    $('strip').replaceChildren(...keys.map((k) => chip(EXERCISES[k].name, () => choose(k))));
  }
  for (const [box, on] of [[$('groups'), GROUPS.indexOf(group)], [$('strip'), keys.indexOf(key)]]) {
    [...box.children].forEach((b, i) => b.setAttribute('aria-pressed', String(i === on)));
    center(box, box.children[on]);
  }
  $('teach').textContent = forms[key] ? 'I know your form. Teach again' : 'Teach me your correct form';
  setGoal(goals[key]);
}
function setGoal(n) {
  goals[chosen] = Math.max(0, Math.min(50, n));
  $('goal').textContent = goals[chosen] || 'No limit';
  $('goal').className = goals[chosen] ? '' : 'free';
  write('form-coach-goals', { ...goals, last: chosen });
}

// Tap to change by one. Hold to change quickly.
for (const [id, d] of [['less', -1], ['more', 1]]) {
  let timer, held = false;
  const end = () => { clearTimeout(timer); clearInterval(timer); };
  $(id).addEventListener('pointerdown', () => {
    held = false;
    timer = setTimeout(() => { held = true; timer = setInterval(() => setGoal(goals[chosen] + d), 90); }, 400);
  });
  for (const e of ['pointerup', 'pointerleave', 'pointercancel']) $(id).addEventListener(e, end);
  $(id).addEventListener('contextmenu', (e) => e.preventDefault());
  $(id).onclick = () => { if (!held) setGoal(goals[chosen] + d); held = false; };
}

// Swipe the body to change exercise.
let downX = null;
$('stage').addEventListener('pointerdown', (e) => { downX = e.clientX; });
addEventListener('pointerup', (e) => {
  const d = downX === null ? 0 : e.clientX - downX;
  downX = null;
  if (Math.abs(d) > 45) choose(KEYS[(KEYS.indexOf(chosen) + (d < 0 ? 1 : KEYS.length - 1)) % KEYS.length]);
});

function home() {
  result = null;
  screen('home');
  choose(chosen);
  requestAnimationFrame(animate);
}
function animate(now) {
  if ($('home').hidden) return;
  requestAnimationFrame(animate);
  pace(now);
  const turn = still.matches ? 0 : Math.sin(now / 2600) * 22;
  demo($('hero'), chosen, now, turn);
}
home();

$('start').onclick = () => { history.pushState({}, ''); start(chosen); };
$('teach').onclick = () => { history.pushState({}, ''); start(chosen, true); };
// Shares the tracked points of this workout as a file, to find out why a rep was judged wrongly.
$('report').onclick = async () => {
  const r = result;
  if (!r?.tape) return;
  const log = r.coach.sets.flatMap((s) => s.log.map(({ t, counted, faults }) => ({ t, counted, faults })));
  const file = new File([JSON.stringify({ app: 12, key: r.key, w: snap.width, h: snap.height, agent: navigator.userAgent, speed: Math.round(r.speed), log, learned: r.coach.learned, frames: r.tape })], `form-coach-${r.key}-${Date.now()}.json`, { type: 'application/json' });
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: file.name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  $('report').textContent = 'Saved in your Downloads';
};
$('again').onclick = () => { result = null; start(chosen); };
$('done').onclick = () => history.back();
$('end').onclick = () => {
  if (!run.coach.sets.length && !run.coach.set.log.length) return history.back();
  showResult(stop());
};
// The phone's back button during a workout also shows the results.
addEventListener('popstate', () => {
  const r = stop();
  if (r?.coach.sets.length) { history.pushState({}, ''); showResult(r); } else home();
});
$('flip').onclick = async () => {
  if (!run) return;
  facing = facing === 'user' ? 'environment' : 'user';
  try { await openCamera(run); } catch (e) { $('msg').textContent = `The camera did not start: ${e.message}`; }
};
$('mute').onclick = () => {
  voice.on = !voice.on;
  if (!voice.on) speechSynthesis.cancel();
  $('mute').textContent = voice.on ? 'Voice on' : 'Voice off';
  $('mute').setAttribute('aria-pressed', String(!voice.on));
};
document.addEventListener('visibilitychange', keepAwake);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(console.warn);
