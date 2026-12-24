import { Coach, EXERCISES } from './engine.js';
import { pose } from './demo.js';

const LIB = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task';
const $ = (id) => document.getElementById(id);
const COLORS = { good: '#3fe08a', bad: '#ff5145', idle: '#7c8d85' };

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

// Draws body points in metres. The hips stay in one place so the movement is easy to read.
function figure(canvas, pts, { color, red = [], mirror = false, vis = null }) {
  const [g, w, h] = fit(canvas);
  if (!w || !pts) return;
  const s = Math.min(h / 1.75, w / 1.5), x0 = w / 2, y0 = h * 0.7, m = mirror ? -1 : 1;
  const at = (i) => [x0 + pts[i].x * s * m, y0 + pts[i].y * s];
  const line = Math.max(3, s * 0.05);
  bones(g, at, (i) => (vis ? vis[i] : 1), color, red, line);
  const [ax, ay] = at(7), [bx, by] = at(8);
  g.fillStyle = red.includes('torso') ? COLORS.bad : color;
  g.beginPath(); g.arc((ax + bx) / 2, (ay + by) / 2, s * 0.105, 0, 7); g.fill();
  for (const [i, part] of [[15, 'L.fore'], [16, 'R.fore']]) {
    if (vis && vis[i] < 0.3) continue;
    const [x, y] = at(i);
    g.fillStyle = red.includes(part) ? COLORS.bad : '#eef3ee';
    g.beginPath(); g.arc(x, y, line * 1.25, 0, 7); g.fill();
  }
}

const demoAt = (key, ms) => pose(key, (1 - Math.cos((ms / 3000) * 2 * Math.PI)) / 2);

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
  count(n) {
    if (this.talking()) this.pending = { text: String(n), t: performance.now() };
    else this.speak(String(n), 'count');
  },
  cue(id, text, n) {
    const now = performance.now();
    if (now - this.lastCue < 2800 || now - (this.last[id] ?? -9e9) < 5000) return false;
    this.lastCue = this.last[id] = now;
    this.speak(n ? `${n}. ${text}` : text, 'cue');
    return true;
  },
};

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

async function start(key) {
  const ex = EXERCISES[key];
  const r = run = { key, ex, coach: new Coach(key), seen: 0, missing: performance.now(), hints: 0, nextHint: 0, lastFrame: -1 };
  $('home').hidden = true;
  $('workout').hidden = false;
  $('name').textContent = ex.name;
  $('cue').className = '';
  $('cue').textContent = ex.place;
  $('msg').textContent = 'Starting the camera…';
  voice.last = {}; voice.lastCue = -9e9;
  voice.speak(`${ex.name}. ${ex.place}`, 'cue');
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
  if (!r) return;
  run = null;
  r.stream?.getTracks().forEach((t) => t.stop());
  r.lock?.release?.().catch(() => {});
  video.srcObject = null;
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  if (r.coach.set.reps) save(r.key, r.coach.set);
  $('workout').hidden = true;
  $('home').hidden = false;
  home();
}

function tick(now) {
  const r = run;
  if (!r) return;
  requestAnimationFrame(tick);
  figure($('demo'), r.person ? demoAt(r.key, now) : null, { color: COLORS.idle });
  if (!r.person) figure($('figure'), demoAt(r.key, now), { color: COLORS.idle });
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
  figure($('figure'), r.coach.smooth, { color, red: out.red, mirror: facing === 'user', vis });
  bones(ctx, (i) => [flat[i].x * g.width, flat[i].y * g.height], (i) => vis[i], color, out.red, g.width * 0.012);

  if (out.state === 'frame') hint(r, now, 'Step back. I need to see your arms and hips');
  else { r.missing = now; r.hints = 0; }
  show(r, out, now);
}

function hint(r, now, text) {
  if (now - r.missing < 3500) return;
  r.hintText = text;
  if (now > r.nextHint && r.hints < 3 && !voice.talking() && !r.coach.restFrom) {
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
  const said = fault && voice.cue(fault.id, fault.say, rep?.n);
  if (rep && !said) voice.count(rep.n);
  if (set) {
    save(r.key, set);
    const tip = set.focus ? ` Next set: ${set.focus}.` : ' Great form.';
    voice.speak(`Set done. ${set.reps} reps, ${set.clean} clean.${tip}`, 'cue');
  }

  const last = coach.sets.at(-1);
  const resting = coach.restFrom && !coach.set.reps && last;
  const s = resting ? last : coach.set;
  $('count').textContent = s.reps;
  $('clean').textContent = `${s.clean} clean`;
  $('elbow').textContent = `Set ${coach.sets.length + (resting ? 0 : 1)}${out.elbow ? ` · elbow ${out.elbow}°` : ''}`;

  const bad = out.red.length > 0;
  $('top').className = bad ? 'bad' : out.state === 'live' ? 'good' : '';
  const cue = $('cue');
  cue.className = bad ? 'bad' : '';
  const rest = resting ? Math.round(now / 1000 - coach.restFrom) : 0;
  const text = bad && out.cue ? out.cue
    : resting ? `Rest ${Math.floor(rest / 60)}:${String(rest % 60).padStart(2, '0')}`
    : out.state === 'live' ? ''
    : out.state === 'position' ? 'Get into the start position'
    : now - r.missing > 3500 && r.hintText ? r.hintText : r.ex.place;
  if (cue.textContent !== text) cue.textContent = text;
}

/* ---------- Home and history ---------- */

const day = () => new Date().toLocaleDateString('en-CA');
function log() {
  try { return JSON.parse(localStorage.getItem('form-coach') || '{}'); } catch { return {}; }
}
function save(key, { reps, clean }) {
  const all = log();
  ((all[day()] ??= {})[key] ??= []).push({ reps, clean });
  try { localStorage.setItem('form-coach', JSON.stringify(all)); } catch { /* storage full or off */ }
}

const thumbs = [];
for (const [key, ex] of Object.entries(EXERCISES)) {
  const li = document.createElement('li');
  li.innerHTML = '<button type="button"><canvas aria-hidden="true"></canvas><span><strong></strong><small></small></span><em></em></button>';
  li.querySelector('strong').textContent = ex.name;
  li.querySelector('button').onclick = () => { history.pushState({ key }, ''); start(key); };
  thumbs.push({ key, canvas: li.querySelector('canvas'), small: li.querySelector('small'), em: li.querySelector('em') });
  $('list').append(li);
}

function home() {
  const today = log()[day()] || {};
  for (const t of thumbs) {
    const sets = today[t.key] || [];
    const reps = sets.reduce((n, s) => n + s.reps, 0), clean = sets.reduce((n, s) => n + s.clean, 0);
    t.small.textContent = sets.length ? `Today: ${sets.length} ${sets.length === 1 ? 'set' : 'sets'}, ${clean} of ${reps} reps clean` : EXERCISES[t.key].place;
    t.em.textContent = sets.length ? reps : '';
  }
  requestAnimationFrame(animate);
}
function animate(now) {
  if (run) return;
  for (const t of thumbs) figure(t.canvas, demoAt(t.key, now), { color: COLORS.good });
  requestAnimationFrame(animate);
}
home();

$('end').onclick = () => history.back();
addEventListener('popstate', stop);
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
