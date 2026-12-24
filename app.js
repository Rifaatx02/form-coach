import { Coach, CUES, mistakes } from './engine.js';
import { EXERCISES, GROUPS } from './exercises.js';
import { PRAISE, talk } from './coach.js';
import { pose } from './demo.js';
import { rig, drawBody, pace } from './body.js';

const LIB = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task';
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

function bones(g, at, vis, color, red, width) {
  g.lineCap = 'round';
  g.lineWidth = width;
  for (const isRed of [false, true]) for (const [a, b, part] of BONES) {
    if (red.includes(part) !== isRed || vis(a) < 0.3 || vis(b) < 0.3) continue;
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
  bones(g, at, () => 1, color, red, Math.max(3, k * 0.05));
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
      if (p && performance.now() - p.t < 1500) this.speak(p.text, 'count');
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
    this.speak(n ? `${n}. ${text}` : text, 'cue');
    return true;
  },
};
const briefed = new Set();

/* ---------- Pose model ---------- */

let modelPromise = null;
function loadModel() {
  modelPromise ??= (async () => {
    const { FilesetResolver, PoseLandmarker } = await import(`${LIB}/vision_bundle.mjs`);
    const files = await FilesetResolver.forVisionTasks(`${LIB}/wasm`);
    const make = (delegate) => PoseLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: 'VIDEO', numPoses: 1,
    });
    try { return await make('GPU'); } catch (e) { console.warn('GPU not available, using CPU', e); return make('CPU'); }
  })();
  modelPromise.catch(() => { modelPromise = null; });
  return modelPromise;
}

/* ---------- Workout ---------- */

const video = $('video');
let run = null;
let facing = 'user';

async function openCamera(r) {
  r.stream?.getTracks().forEach((t) => t.stop());
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false, video: { facingMode: facing, width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } },
  });
  if (run !== r) { stream.getTracks().forEach((t) => t.stop()); return; }
  r.stream = stream;
  video.srcObject = stream;
  for (const el of [video, $('overlay')]) el.classList.toggle('mirror', facing === 'user');
  await video.play();
}

async function keepAwake() {
  try { if (run && !document.hidden) run.lock = await navigator.wakeLock?.request('screen'); } catch { /* battery saver */ }
}

const screen = (id) => { for (const s of ['home', 'workout', 'result']) $(s).hidden = s !== id; scrollTo(0, 0); };

async function start(key) {
  const ex = EXERCISES[key];
  const r = run = { key, ex, goal: goals[key], began: Date.now(), coach: new Coach(key), told: {}, praise: 0, missing: performance.now(), hints: 0, nextHint: 0, lastFrame: -1 };
  screen('workout');
  $('name').textContent = ex.name;
  $('cue').className = '';
  $('cue').textContent = ex.place;
  $('msg').textContent = 'Starting the camera…';
  voice.last = {}; voice.lastCue = -9e9;
  // The full briefing plays once per visit. Lifting interrupts it.
  voice.speak(briefed.has(key) ? `${ex.name}. Ready when you are.` : `${ex.name}. ${ex.setup} ${ex.place}`, 'brief');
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
  $('msg').textContent = 'Loading the pose model. The first time takes a little longer.';
  try {
    const model = await loadModel();
    if (run !== r) return;
    r.model = model;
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
  if (r.coach.set.reps) { save(r.key, r.coach.set); r.coach.sets.push(r.coach.set); }
  return r;
}

function tick(now) {
  const r = run;
  if (!r) return;
  requestAnimationFrame(tick);
  pace(now);
  r.n = (r.n || 0) + 1;
  if (!r.person) {
    fit($('demo'));
    demo($('figure'), r.key, now, 0);
  } else if (r.n % 3 === 0) {
    demo($('demo'), r.key, now, 0, { fade: 0 });
  }
  if (!r.model || video.readyState < 2 || video.currentTime === r.lastFrame) return;
  r.lastFrame = video.currentTime;
  let res;
  try { res = r.model.detectForVideo(video, now); } catch (e) { console.error(e); return; }
  const world = res.worldLandmarks[0], flat = res.landmarks[0];
  const g = $('overlay');
  if (g.width !== video.videoWidth || g.height !== video.videoHeight) { g.width = video.videoWidth; g.height = video.videoHeight; }
  const ctx = g.getContext('2d');
  ctx.clearRect(0, 0, g.width, g.height);

  if (!world) {
    if (now - (r.seenAt ?? -9e9) > 1000) r.person = false;
    hint(r, now, 'I cannot see you. Step into the camera view');
    show(r, { state: 'none', ...r.coach.finish(now / 1000, [], {}) }, now);
    return;
  }
  r.person = true;
  r.seenAt = now;
  const vis = world.map((p) => p.visibility ?? 1);
  const out = r.coach.update(world, vis, now / 1000);
  const color = out.state === 'live' ? COLORS.good : COLORS.idle;
  // Extra smoothing for the picture only. The form check uses the faster points.
  const k = 1 - Math.exp(-Math.min(300, now - (r.drawn ?? 0)) / 90);
  r.drawn = now;
  const sm = r.coach.smooth ?? world;
  r.shown ??= sm.map((p) => ({ ...p }));
  r.shown.forEach((p, i) => { for (const a of ['x', 'y', 'z']) p[a] += (sm[i][a] - p[a]) * k; });
  r.live = (r.live ?? 0) + ((out.state === 'live' ? 1 : 0) - (r.live ?? 0)) * k;
  body($('figure'), r.key, r.shown, { live: r.live, red: out.red, mirror: facing === 'user', vis });
  bones(ctx, (i) => [flat[i].x * g.width, flat[i].y * g.height], (i) => vis[i], color, out.red, g.width * 0.008);

  if (out.state === 'frame') hint(r, now, 'Step back. I need to see your arms and hips');
  else { r.missing = now; r.hints = 0; }
  show(r, out, now);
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
  const fault = out.events.find((e) => e.type === 'fault');
  const set = out.events.find((e) => e.type === 'set');
  if (rep) coach.restFrom = null;
  const said = fault && voice.cue(r, fault, rep?.n);
  if (rep) {
    const left = r.goal - rep.n;
    if (!said) {
      const goal = !r.goal ? '' : left === 0 ? '. Target reached. Well done.' : left === 1 ? '. One more.' : left === 3 && r.goal > 5 ? '. Three more.' : '';
      // A clean rep right after a correction gets praise.
      const praise = !goal && rep.clean && r.fixing ? `. ${PRAISE[r.praise++ % PRAISE.length]}` : '';
      if (rep.clean) r.fixing = null;
      voice.count(rep.n + (goal || praise));
    }
    const c = $('count'); c.classList.remove('hit'); void c.offsetWidth; c.classList.add('hit');
    if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(left === 0 ? [80, 60, 80] : 25);
  }
  if (set) {
    save(r.key, set);
    const tip = !set.focus ? 'Great form. Rest, then do it again.'
      : `The main thing to work on: ${CUES[set.focus].name}. ${talk(r.key, set.focus, coach.about[set.focus]).short}.`;
    voice.speak(`Set done. ${plural(set.reps, 'rep')}, ${set.clean} clean. ${tip}`, 'brief');
  }

  const last = coach.sets.at(-1);
  const resting = coach.restFrom && !coach.set.reps && last;
  const s = resting ? last : coach.set;
  const reached = r.goal && s.reps >= r.goal;
  $('count').textContent = s.reps;
  $('of').textContent = r.goal ? `/ ${r.goal}` : s.reps === 1 ? 'rep' : 'reps';
  $('setNo').textContent = `Set ${coach.sets.length + (resting ? 0 : 1)}`;
  $('elbow').textContent = out.elbow ? `Elbow ${out.elbow}°` : '';
  benchCheck(r, out, now);
  const marks = s.log.map((x) => (x.faults.length ? 'no' : 'ok'));
  while (marks.length < r.goal) marks.push('');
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
    : reached ? 'Target reached'
    : out.state === 'live' ? ''
    : out.state === 'position' ? 'Get into the start position'
    : now - r.missing > 3500 && r.hintText ? r.hintText : r.ex.place;
  if (cue.textContent !== text) cue.textContent = text;
}

// Before the first rep, say it once if the bench angle looks clearly wrong.
function benchCheck(r, out, now) {
  const want = r.ex.bench;
  if (!want || r.benchDone || r.coach.set.reps || r.coach.sets.length || out.state !== 'live') { r.benchOff = null; return; }
  const text = want === 45 ? (out.lean < 25 ? 'Your bench looks too upright. Lower it to about 45 degrees.' : out.lean > 68 ? 'Your bench looks too flat. Raise it to about 45 degrees.' : null)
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
  const wrong = mistakes(sets);
  r.redParts = [...new Set(wrong.flatMap((m) => CUES[m.id].parts))].flatMap((p) => (p === 'torso' ? [p] : [`L.${p}`, `R.${p}`]));
  result = r;
  screen('result');

  $('resName').textContent = r.ex.name;
  $('resReps').textContent = reps;
  $('resWord').textContent = reps === 1 ? 'rep' : 'reps';
  $('resClean').textContent = clean === reps ? 'Every rep was clean' : `${clean} of ${reps} clean`;
  $('resClean').style.color = clean / reps >= 0.7 ? '' : 'var(--bad)';

  const secs = Math.round((Date.now() - r.began) / 1000);
  // Average time between reps inside a set.
  const gaps = sets.flatMap((s) => s.log.slice(1).map((x, i) => x.t - s.log[i].t));
  const pace = gaps.length ? `${(gaps.reduce((a, b) => a + b, 0) / gaps.length).toFixed(1)} s` : '–';
  const facts = [['Clean reps', `${Math.round((clean / reps) * 100)}%`], ['Time', `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`], ['Per rep', pace]];
  $('facts').replaceChildren(...facts.map(([k, v]) => { const d = el('div'); d.append(el('dt', k), el('dd', v)); return d; }));

  $('resSets').replaceChildren(...sets.map((s, i) => {
    const li = el('li'), bar = el('div');
    bar.setAttribute('role', 'img');
    bar.setAttribute('aria-label', `${s.clean} of ${s.reps} reps clean`);
    bar.append(...s.log.map((x) => el('i', '', x.faults.length ? 'no' : '')));
    li.append(el('span', `Set ${i + 1}`), bar, el('em', r.goal ? `${s.reps} / ${r.goal}` : plural(s.reps, 'rep')));
    return li;
  }));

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
$('again').onclick = () => { result = null; start(chosen); };
$('done').onclick = () => history.back();
$('end').onclick = () => {
  if (!run.coach.sets.length && !run.coach.set.reps) return history.back();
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
