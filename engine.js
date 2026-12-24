// Form rules and rep counting. No DOM in here, so it can be tested in Node.
// Input: MediaPipe pose landmarks (33 points) in metres: x right, y down, z away from the camera.

export const IDX = {
  nose: 0,
  L: { sh: 11, el: 13, wr: 15, hip: 23, knee: 25, ankle: 27 },
  R: { sh: 12, el: 14, wr: 16, hip: 24, knee: 26, ankle: 28 },
};

const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 });
const len = (a) => Math.hypot(a.x, a.y, a.z) || 1e-6;
export const angle = (a, b) => {
  const c = (a.x * b.x + a.y * b.y + a.z * b.z) / (len(a) * len(b));
  return (Math.acos(Math.max(-1, Math.min(1, c))) * 180) / Math.PI;
};
const neg = (a) => ({ x: -a.x, y: -a.y, z: -a.z });
const UP = { x: 0, y: -1, z: 0 };
const DOWN = { x: 0, y: 1, z: 0 };
const ramp = (v, from, to) => (v - from) / (to - from);

// Mistakes. `parts` are the body parts that turn red. The coach's words are in coach.js.
export const CUES = {
  elbowDrift: { name: 'Elbow drifting', parts: ['upper'] },
  swing: { name: 'Swinging your body', parts: ['torso'] },
  leanBack: { name: 'Leaning back', parts: ['torso'] },
  stackWrist: { name: 'Wrists out of line', parts: ['fore'] },
  uneven: { name: 'Arms not level', parts: ['upper', 'fore'] },
  flare: { name: 'Elbows too wide', parts: ['upper'] },
  tooHigh: { name: 'Raising too high', parts: ['upper', 'fore'] },
  bentArms: { name: 'Arms too bent', parts: ['fore'] },
  bendOver: { name: 'Standing too upright', parts: ['torso'] },
  elbowUp: { name: 'Elbows dropping', parts: ['upper'] },
  top: { name: 'Half reps', parts: ['upper', 'fore'] },
  bottom: { name: 'Not going all the way back', parts: ['upper', 'fore'] },
  tooFast: { name: 'Lowering too fast', parts: ['fore'] },
};

// Elbow limits are looser than real joint angles: on real footage the model reads a full curl as 70 to 97 degrees.
// progress: 0 = start of the rep, 1 = full squeeze or lockout.
// live(m): faults that can be seen at any moment. ready(m): is the arm in position for this exercise.
export const EXERCISES = {
  curl: {
    name: 'Bicep curl',
    place: 'Prop the phone at waist height. Turn slightly to the side.',
    ready: (m) => m.lean < 40 && m.upperToTorso < 75,
    progress: (m) => ramp(m.elbow, 145, 90),
    fast: 0.16, // seconds; lowering quicker than this is too fast (default 0.25)
    live: (m) => [m.upperToTorso > 48 && 'elbowDrift', m.sway > 14 && 'swing'],
  },
  shoulder: {
    name: 'Shoulder press',
    place: 'Prop the phone at chest height. Face the camera.',
    bilateral: true,
    ready: (m) => m.lean < 45 && m.wristAboveShoulder > -0.08,
    progress: (m) => ramp(m.elbow, 95, 150),
    live: (m) => [m.leanBack > 22 && 'leanBack', m.foreToUp > 35 && 'stackWrist'],
  },
  chest: {
    name: 'Chest press',
    place: 'Put the phone to your side, near your feet, above bench height.',
    bilateral: true,
    ready: (m) => m.lean > 35 && m.wristAboveShoulder > 0.05,
    progress: (m) => ramp(m.elbow, 100, 150),
    live: (m) => [m.p < 0.4 && m.upperToTorso > 82 && 'flare', m.foreToUp > 35 && 'stackWrist'],
  },
  lateral: {
    name: 'Lateral raise',
    place: 'Prop the phone at chest height. Face the camera.',
    bilateral: true,
    ready: (m) => m.lean < 40,
    progress: (m) => ramp(m.upperToTorso, 25, 80),
    live: (m) => [
      m.upperToTorso > 110 && 'tooHigh',
      m.upperToTorso > 40 && m.elbow < 120 && 'bentArms',
      m.sway > 14 && 'swing',
    ],
  },
  row: {
    name: 'Bent-over row',
    place: 'Prop the phone at waist height. Stand side-on.',
    ready: (m) => m.lean > 15,
    progress: (m) => ramp(m.upperToDown, 12, Math.max(35, Math.min(85, m.lean)) + 3),
    live: (m) => [m.lean < 28 && 'bendOver', m.sway > 16 && 'swing'],
  },
  triceps: {
    name: 'Triceps extension',
    fast: 0.2,
    place: 'Prop the phone at chest height. Turn slightly to the side.',
    ready: (m) => m.lean < 45 && m.upperToDown > 105,
    progress: (m) => ramp(m.elbow, 90, 145),
    live: (m) => [m.upperToDown < 138 && 'elbowUp', m.leanBack > 22 && 'leanBack'],
  },
};

// Mistakes across several sets, most frequent first: [{ id, reps }]
export function mistakes(sets) {
  const n = {};
  for (const s of sets) for (const r of s.log) for (const id of r.faults) n[id] = (n[id] || 0) + 1;
  return Object.entries(n).map(([id, reps]) => ({ id, reps })).sort((a, b) => b.reps - a.reps);
}

const newSet = () => ({ reps: 0, clean: 0, log: [] });

const HOLD = 0.35;        // a live fault must last this long before it counts
const SHOW = 0.9;         // keep a fault red for at least this long
const SWING = 0.3;        // progress change that means the arm turned around
const FULL = 0.85;        // progress needed at the top
const EMPTY = 0.25;       // progress needed at the bottom
const IDLE = 9;           // seconds without movement that end a set
const VIS = 0.5;

const newArm = () => ({
  dir: 'low', min: 9, max: -9, counted: true, upStart: 0, leftTop: 0, seen: false,
  faults: new Set(), since: {}, last: {}, p: 0,
});

export class Coach {
  constructor(key) {
    this.ex = EXERCISES[key];
    this.key = key;
    this.arms = { L: newArm(), R: newArm() };
    this.set = newSet();
    this.sets = [];
    this.lastRep = { t: -9, arm: null, upStart: -9 };
    this.lastMove = -99;
    this.lastT = null;
    this.smooth = null;
    this.base = null;
    this.red = {};
    this.about = {}; // latest details of each mistake, for the results
    this.notReadySince = null;
  }

  // Returns { state, ready, red: ['L.upper', ...], cue, events: [...], p, elbow }
  update(world, vis, t) {
    const dt = this.lastT == null ? 0.033 : Math.max(0.001, t - this.lastT);
    this.lastT = t;
    const events = [];

    // Light smoothing removes jitter without adding visible lag.
    const k = 1 - Math.exp(-dt / 0.06);
    if (!this.smooth || dt > 0.6) this.smooth = world.map((p) => ({ x: p.x, y: p.y, z: p.z }));
    else world.forEach((p, i) => {
      const s = this.smooth[i];
      s.x += (p.x - s.x) * k; s.y += (p.y - s.y) * k; s.z += (p.z - s.z) * k;
    });
    const w = this.smooth;

    const sides = ['L', 'R'].filter((s) => {
      const i = IDX[s];
      return vis[i.sh] > VIS && vis[i.el] > VIS && vis[i.wr] > VIS;
    });
    const hips = Math.max(vis[23], vis[24]) > 0.4;
    if (!sides.length || !hips) return this.finish(t, events, { state: 'frame' });

    const torsoUp = sub(mid(w[11], w[12]), mid(w[23], w[24]));
    const n = len(torsoUp);
    const unit = { x: torsoUp.x / n, y: torsoUp.y / n, z: torsoUp.z / n };
    if (!this.base) this.base = unit;
    const kb = 1 - Math.exp(-dt / 4);
    for (const a of ['x', 'y', 'z']) this.base[a] += (unit[a] - this.base[a]) * kb;

    const lean = angle(torsoUp, UP);
    // Leaning back means the shoulders move behind the hips, on the side away from the face.
    const facing = sub(w[0], mid(w[7], w[8]));
    const back = -(facing.x * unit.x + facing.z * unit.z) / (Math.hypot(facing.x, facing.z) || 1e-6);
    const leanBack = back > 0 ? (Math.asin(Math.min(1, back)) * 180) / Math.PI : 0;
    const sway = angle(unit, this.base);

    // Which way a hand leans away from the line above the elbow.
    const across = sub(w[11], w[12]);
    const leaning = (fore, s) => {
      const out = ((fore.x * across.x + fore.y * across.y + fore.z * across.z) / len(across)) * (s === 'L' ? 1 : -1);
      const lying = lean > 45;
      const axis = lying ? unit : facing;
      const along = (fore.x * axis.x + (lying ? fore.y * axis.y : 0) + fore.z * axis.z) / len(axis);
      // Depth is less exact than left and right, so it has to be clearly larger to win.
      if (Math.abs(along) > Math.abs(out) * 1.6) return along > 0 ? (lying ? 'head' : 'front') : (lying ? 'feet' : 'back');
      return out > 0 ? 'out' : 'in';
    };

    const live = [];
    let ready = false;
    let best = null;
    for (const s of sides) {
      const i = IDX[s];
      const upper = sub(w[i.el], w[i.sh]);
      const fore = sub(w[i.wr], w[i.el]);
      this.arms[s].leans = leaning(fore, s);
      const m = {
        elbow: angle(neg(upper), fore),
        upperToTorso: angle(upper, neg(torsoUp)),
        upperToDown: angle(upper, DOWN),
        foreToUp: angle(fore, UP),
        wristAboveShoulder: w[i.sh].y - w[i.wr].y,
        lean, leanBack, sway,
      };
      m.p = Math.max(0, Math.min(1, this.ex.progress(m)));
      if (!this.ex.ready(m)) {
        this.arms[s] = newArm();
        continue;
      }
      const arm = this.arms[s];
      ready = true;
      arm.seen = t;
      this.track(arm, s, m.p, t, events);
      if (!best || m.p > best.p) best = m;
      for (const id of this.ex.live(m)) if (id) live.push([s, id]);
    }

    // Both arms should move together on two-arm lifts.
    if (this.ex.bilateral && sides.length === 2 && this.arms.L.seen === t && this.arms.R.seen === t) {
      const d = this.arms.L.p - this.arms.R.p;
      if (Math.abs(d) > 0.35) live.push([d > 0 ? 'R' : 'L', 'uneven']);
    }

    for (const s of ['L', 'R']) {
      const arm = this.arms[s];
      const now = live.filter((f) => f[0] === s).map((f) => f[1]);
      for (const id of Object.keys(arm.since)) if (!now.includes(id)) delete arm.since[id];
      for (const id of now) {
        arm.since[id] ??= t;
        if (t - arm.since[id] >= HOLD) this.fault(s, id, t, events, arm);
      }
    }

    if (!ready) return this.finish(t, events, { state: 'position' });
    return this.finish(t, events, {
      state: 'live', p: best.p, elbow: Math.round(best.elbow),
    });
  }

  fault(side, id, t, events, arm) {
    const other = this.arms[side === 'L' ? 'R' : 'L'];
    const about = {
      side: side === 'L' ? 'left' : 'right',
      both: id !== 'uneven' && (other.since[id] !== undefined || t - (other.last[id] ?? -9) < 0.6),
      dir: arm.leans,
    };
    arm.last[id] = t;
    for (const part of CUES[id].parts) this.red[part === 'torso' ? 'torso' : `${side}.${part}`] = t + SHOW;
    this.cue = { id, about, until: t + 1.6 };
    // Between sets the figure still turns red, but nothing is counted or spoken.
    if (t - this.lastMove >= 4) return;
    // Lowering too fast is only seen after the rep was counted, so it belongs to that rep.
    if (id === 'tooFast' && this.set.log.length) this.blame(this.set.log.at(-1), [id]);
    else arm.faults.add(id);
    this.about[id] = about;
    events.push({ type: 'fault', id, about });
  }

  blame(rep, ids) {
    if (ids.length && !rep.faults.length) this.set.clean--;
    for (const id of ids) if (!rep.faults.includes(id)) rep.faults.push(id);
  }

  // Follow one arm up and down. A rep counts at the top, so the last rep is never missed.
  track(arm, side, p, t, events) {
    arm.p = p;
    if (arm.dir === 'low') {
      arm.min = Math.min(arm.min, p);
      if (arm.leftTop && p < EMPTY + 0.05) {
        if (t - arm.leftTop < (this.ex.fast ?? 0.25)) this.fault(side, 'tooFast', t, events, arm);
        arm.leftTop = 0;
      }
      if (p > arm.min + SWING) {
        if (arm.min > EMPTY && this.set.reps > 0) this.fault(side, 'bottom', t, events, arm);
        Object.assign(arm, { dir: 'up', max: p, counted: false, upStart: t, leftTop: 0 });
        this.lastMove = t;
      }
    } else {
      if (p > arm.max) arm.max = p;
      if (p >= FULL) {
        arm.leftTop = t;
        if (!arm.counted) this.count(arm, side, t, events);
      }
      if (p < arm.max - SWING) {
        if (!arm.counted) {
          this.fault(side, 'top', t, events, arm);
          this.count(arm, side, t, events);
        }
        Object.assign(arm, { dir: 'low', min: p });
        this.lastMove = t;
      }
    }
  }

  count(arm, side, t, events) {
    arm.counted = true;
    this.lastMove = t;
    const faults = [...arm.faults];
    const clean = faults.length === 0;
    arm.faults.clear();
    const l = this.lastRep;
    // Left and right moving together are one rep. Alternating arms are separate reps.
    const same = l.arm !== null && l.arm !== side &&
      (Math.abs(l.upStart - arm.upStart) < 0.8 || t - l.t < 0.5);
    if (same) {
      if (this.set.log.length) this.blame(this.set.log.at(-1), faults);
      this.lastRep.arm = null;
      return;
    }
    this.set.reps++;
    if (clean) this.set.clean++;
    this.set.log.push({ t, faults });
    this.lastRep = { t, arm: side, upStart: arm.upStart };
    events.push({ type: 'rep', n: this.set.reps, clean });
  }

  finish(t, events, out) {
    if (this.set.reps > 0 && t - this.lastMove > IDLE) {
      const worst = mistakes([this.set])[0];
      const done = { ...this.set, focus: worst ? worst.id : null };
      this.sets.push(done);
      this.set = newSet();
      this.arms = { L: newArm(), R: newArm() };
      this.restFrom = this.lastMove;
      events.push({ type: 'set', ...done });
    }
    const red = Object.keys(this.red).filter((k) => this.red[k] > t);
    const cue = this.cue && this.cue.until > t ? this.cue : null;
    return { p: 0, elbow: null, ...out, red, cue, events };
  }
}
