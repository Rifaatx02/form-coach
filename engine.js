// Form rules and rep counting. No DOM in here, so it can be tested in Node.
// Input: MediaPipe pose landmarks (33 points) in metres: x right, y down, z away from the camera.

import { EXERCISES } from './exercises.js';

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
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const median = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
const neg = (a) => ({ x: -a.x, y: -a.y, z: -a.z });
const UP = { x: 0, y: -1, z: 0 };
const DOWN = { x: 0, y: 1, z: 0 };

// Mistakes. `parts` are the body parts that turn red. The coach's words are in coach.js.
export const CUES = {
  elbowDrift: { name: 'Elbow drifting', parts: ['upper'] },
  swing: { name: 'Swinging your body', parts: ['torso'] },
  leanBack: { name: 'Leaning back', parts: ['torso'] },
  stackWrist: { name: 'Wrists out of line', parts: ['fore'] },
  uneven: { name: 'Arms not level', parts: ['upper', 'fore'] },
  flare: { name: 'Elbows too wide', parts: ['upper'] },
  tooDeep: { name: 'Going too deep', parts: ['upper'] },
  elbowDrop: { name: 'Elbows dropping', parts: ['upper'] },
  hipsSag: { name: 'Hips sagging', parts: ['torso'] },
  hipsHigh: { name: 'Hips too high', parts: ['torso'] },
  grip: { name: 'Wrong grip', parts: ['fore'] },
  wrist: { name: 'Bent wrist', parts: ['fore'] },
  empty: { name: 'No weight in your hand', parts: ['fore'] },
  path: { name: 'Wrong direction', parts: ['upper'] },
  tooHigh: { name: 'Raising too high', parts: ['upper', 'fore'] },
  bentArms: { name: 'Arms too bent', parts: ['fore'] },
  bendOver: { name: 'Standing too upright', parts: ['torso'] },
  elbowUp: { name: 'Elbows dropping', parts: ['upper'] },
  top: { name: 'Half reps', parts: ['upper', 'fore'] },
  bottom: { name: 'Not going all the way back', parts: ['upper', 'fore'] },
  oneArm: { name: 'Only one arm moved', parts: ['upper', 'fore'] },
  tooFast: { name: 'Lowering too fast', parts: ['fore'] },
};

// Mistakes across several sets, most frequent first: [{ id, reps }]
export function mistakes(sets) {
  const n = {};
  for (const s of sets) for (const r of s.log) for (const id of r.faults) n[id] = (n[id] || 0) + 1;
  return Object.entries(n).map(([id, reps]) => ({ id, reps })).sort((a, b) => b.reps - a.reps);
}

const newSet = () => ({ reps: 0, clean: 0, log: [] });

const HOLD = 0.2;         // a live fault must last this long before it counts
const JERK = 0.15;        // an arm that gets to the top faster than this was not lifting
const SHOW = 0.9;         // keep a fault red for at least this long
const SWING = 0.3;        // progress change that means the arm turned around
const FULL = 0.85;        // progress needed at the top
const EMPTY = 0.25;       // progress needed at the bottom
const IDLE = 12;          // seconds without movement that end a set
const GUESS = 0.1;        // below VIS but above this, an arm is estimated: reps count, form details are not judged
const VIS = 0.5;          // how sure the model must be that it sees a joint

const newArm = () => ({
  hand: [], readySince: null, waiting: false, turnAt: null, emptyAt: null,
  dir: 'low', min: 9, max: -9, counted: true, upStart: 0, leftTop: 0, seen: false,
  faults: new Set(), since: {}, last: {}, p: 0,
});

// All angles for one moment. Used live and by the photo tests.
export function measure(w, vis, key) {
  const ex = EXERCISES[key];
  const torsoUp = sub(mid(w[11], w[12]), mid(w[23], w[24]));
  const n = len(torsoUp);
  const unit = { x: torsoUp.x / n, y: torsoUp.y / n, z: torsoUp.z / n };
  const lean = angle(torsoUp, UP);
  // Leaning back means the shoulders move behind the hips, on the side away from the face.
  const facing = sub(w[0], mid(w[7], w[8]));
  const back = -(facing.x * unit.x + facing.z * unit.z) / (Math.hypot(facing.x, facing.z) || 1e-6);
  const leanBack = back > 0 ? (Math.asin(Math.min(1, back)) * 180) / Math.PI : 0;
  // Bend at the hips for push-ups. Positive = hips sagging to the floor, negative = hips in the air.
  let hipBend = 0;
  if (Math.max(vis[25], vis[26]) > 0.5) {
    const thigh = sub(mid(w[23], w[24]), mid(w[25], w[26]));
    const line = sub(mid(w[11], w[12]), mid(w[25], w[26]));
    const share = Math.max(0, Math.min(1, dot(thigh, line) / len(line) ** 2));
    hipBend = angle(torsoUp, thigh) * Math.sign(thigh.y - line.y * share);
  }
  // Which way a hand leans away from the line above the elbow.
  const across = sub(w[11], w[12]);
  const leaning = (fore, s) => {
    const out = (dot(fore, across) / len(across)) * (s === 'L' ? 1 : -1);
    const lying = lean > 45;
    const axis = lying ? unit : { ...facing, y: 0 };
    const along = dot(fore, axis) / len(axis);
    // Depth is less exact than left and right, so it has to be clearly larger to win.
    if (Math.abs(along) > Math.abs(out) * 1.6) return along > 0 ? (lying ? 'head' : 'front') : (lying ? 'feet' : 'back');
    return out > 0 ? 'out' : 'in';
  };
  const arms = {};
  // A partly hidden arm is still used. With the hand covered in real photos, the elbow estimate stayed within
  // 3 to 9 degrees, so only arms the model has almost no idea about are left out.
  const seen = (s) => Math.min(vis[IDX[s].sh], vis[IDX[s].el], vis[IDX[s].wr]);
  let use = ['L', 'R'].filter((s) => seen(s) > GUESS);
  if (!use.length) use = [seen('L') > seen('R') ? 'L' : 'R'].filter((s) => seen(s) >= (ex.vis ?? VIS));
  for (const s of use) {
    const i = IDX[s];
    const upper = sub(w[i.el], w[i.sh]), fore = sub(w[i.wr], w[i.el]);
    const m = arms[s] = {
      elbow: angle(neg(upper), fore),
      upperToTorso: angle(upper, neg(torsoUp)),
      upperToDown: angle(upper, DOWN),
      upperToUp: angle(upper, UP),
      foreToUp: angle(fore, UP),
      outward: (dot(upper, across) / len(across) / len(upper)) * (s === 'L' ? 1 : -1),
      wristAboveShoulder: w[i.sh].y - w[i.wr].y,
      elbowAboveShoulder: w[i.sh].y - w[i.el].y,
      lean, leanBack, hipBend, sway: 0,
      guess: seen(s) <= VIS,
      leans: leaning(fore, s), sure: Math.min(vis[i.el], vis[i.wr]),
    };
    m.p = Math.max(0, Math.min(1, ex.progress(m)));
  }
  return { unit, lean, arms, hips: Math.max(vis[23], vis[24]) > 0.4 };
}

/* What a hand is doing.
   hand: 21 points of the hand model in metres. w: body points. flat: the same moment in picture pixels,
   { elbow, wrist, heel, middle }, because a wrist bend is only measured reliably in the picture itself.
   palm: +1 palm up or forward (underhand), 0 sideways (hammer), -1 palm down (overhand).
   bend: degrees between hand and forearm, or null when the arm points at the camera. */
export function readHand(hand, w, side, flat) {
  const across = sub(w[11], w[12]), knuckles = sub(hand[5], hand[17]);
  const far = [8, 12, 16, 20].filter((tip) => len(sub(hand[tip], hand[0])) > len(sub(hand[tip - 2], hand[0])) * 1.18).length;
  let bend = null;
  if (flat) {
    const f = { x: flat.wrist.x - flat.elbow.x, y: flat.wrist.y - flat.elbow.y, z: 0 };
    const h = { x: flat.middle.x - flat.heel.x, y: flat.middle.y - flat.heel.y, z: 0 };
    if (len(f) > flat.torso * 0.35 && len(h) > flat.torso * 0.1) bend = angle(f, h);
  }
  return { palm: (dot(knuckles, across) / len(knuckles) / len(across)) * (side === 'L' ? 1 : -1), bend, open: far >= 3 };
}

export class Coach {
  constructor(key) {
    this.ex = EXERCISES[key];
    this.key = key;
    this.arms = { L: newArm(), R: newArm() };
    this.set = newSet();
    this.sets = [];
    this.lastRep = { t: -9, arm: null };
    this.lastMove = -99;
    this.lastT = null;
    this.smooth = null;
    this.base = null;
    this.red = {};
    this.proof = {};  // when each hand was last recognised
    this.hidden = []; // arms that are estimated right now
    this.about = {}; // latest details of each mistake, for the results
    this.notReadySince = null;
  }

  // Returns { state, ready, red: ['L.upper', ...], cue, events: [...], p, elbow }
  update(world, vis, t) {
    const dt = this.lastT == null ? 0.033 : Math.max(0.001, t - this.lastT);
    this.lastT = t;
    const events = [];

    // Light smoothing removes jitter without adding visible lag.
    // Hidden joints are smoothed more, because their position is an estimate.
    const k = 1 - Math.exp(-dt / 0.06), soft = 1 - Math.exp(-dt / 0.12);
    // A hand that was just recognised proves where that arm is.
    vis = [...vis];
    for (const s of ['L', 'R']) if (t - (this.proof[s] ?? -9) < 0.5) for (const i of [IDX[s].el, IDX[s].wr]) if (vis[i] > GUESS) vis[i] = Math.max(vis[i], 0.55);
    if (!this.smooth || dt > 0.6) this.smooth = world.map((p) => ({ x: p.x, y: p.y, z: p.z }));
    else world.forEach((p, i) => {
      const s = this.smooth[i], q = vis[i] > VIS ? k : soft;
      s.x += (p.x - s.x) * q; s.y += (p.y - s.y) * q; s.z += (p.z - s.z) * q;
    });
    const w = this.smooth;

    const { unit, lean, arms, hips } = measure(w, vis, this.key);
    const sides = Object.keys(arms);
    if (!sides.length || !hips) return this.finish(t, events, { state: 'frame' });
    if (!this.base) this.base = unit;
    // Between reps the reference follows quickly, so bending down or standing up is not mistaken for swinging.
    const quiet = ['L', 'R'].every((s) => this.arms[s].dir === 'low' && this.arms[s].turnAt === null && this.arms[s].p < 0.3);
    const kb = 1 - Math.exp(-dt / (quiet ? 0.35 : 3));
    for (const a of ['x', 'y', 'z']) this.base[a] += (unit[a] - this.base[a]) * kb;
    // In real video of steady curls, depth wobbles up to 15 degrees but the angle in the picture only 4.
    // So a swing in the picture counts more, and a swing in depth has to be much larger.
    const flat = (a) => (Math.atan2(a.x, -a.y) * 180) / Math.PI;
    const tilt = Math.abs(((flat(unit) - flat(this.base) + 540) % 360) - 180);
    const upright = Math.hypot(unit.x, unit.y) > 0.6;
    const sway = Math.max(upright ? tilt * 1.4 : 0, angle(unit, this.base) * 0.65);

    const live = [];
    let best = null;
    this.both = this.ex.bilateral && sides.length === 2 && Math.min(arms.L.sure, arms.R.sure) > 0.6;
    for (const s of sides) {
      const m = arms[s];
      m.sway = sway;
      if (!this.ex.ready(m)) { this.arms[s] = { ...newArm(), hand: this.arms[s].hand }; continue; }
      const arm = this.arms[s];
      arm.leans = m.leans;
      arm.guess = m.guess;
      arm.seen = t;
      arm.readySince ??= t;
      // Moving the body between reps, such as putting the weights down, is not swinging.
      for (const id of this.ex.live(m)) if (id && !(id === 'swing' && quiet) && !(m.guess && CUES[id].parts[0] !== 'torso')) live.push([s, id]);
      if (this.wrongGrip(arm, t)) live.push([s, 'grip']);
      if (this.bentWrist(arm, t)) live.push([s, 'wrist']);
      if (this.emptyHand(arm, t)) live.push([s, 'empty']);
      if (!best || m.p > best.p) best = m;
    }
    const ready = !!best;
    // Both arms should move together on two-arm lifts.
    this.hidden = sides.filter((s) => arms[s].guess);
    if (this.both && this.arms.L.seen === t && this.arms.R.seen === t) {
      const d = arms.L.p - arms.R.p;
      if (Math.abs(d) > 0.4) live.push([d > 0 ? 'R' : 'L', 'uneven']);
    }

    for (const s of ['L', 'R']) {
      const arm = this.arms[s];
      const now = live.filter((f) => f[0] === s).map((f) => f[1]);
      for (const id of Object.keys(arm.since)) if (!now.includes(id)) delete arm.since[id];
      for (const id of now) {
        arm.since[id] ??= t;
        if (t - arm.since[id] >= (id === 'uneven' ? 0.6 : HOLD)) this.fault(s, id, t, events, arm);
      }
    }
    // Faults are checked first, so a wrong rep is known to be wrong before it can count.
    for (const s of sides) if (this.arms[s].seen === t) this.track(this.arms[s], s, arms[s].p, t, events);

    if (!ready) return this.finish(t, events, { state: 'position' });
    return this.finish(t, events, {
      state: 'live', lean: Math.round(lean), p: best.p, elbow: Math.round(best.elbow),
    });
  }

  // Hand readings arrive a few times a second. Single readings can be wrong, so only a clear majority counts.
  hand(side, reading, t) {
    const h = this.arms[side].hand;
    this.proof[side] = t;
    h.push({ ...reading, t, p: this.arms[side].p });
    while (h.length && t - h[0].t > 2.5) h.shift();
  }
  // The middle value of the latest readings, or null when there are too few to be sure.
  vote(arm, t, pick, need = 3) {
    const v = arm.hand.filter((x) => t - x.t < 1.6 && x.p >= (this.ex.palmFrom ?? 0)).map(pick).filter((x) => x !== null);
    return v.length >= need ? median(v) : null;
  }
  /* The hand model is sure about "sideways or not", but on a single hand it can mix up palm and back of hand.
     So a hammer grip is judged per hand, and palms down only when both hands clearly show it. */
  // True when neither hand has been read lately, so the grip cannot be checked.
  blind(t) { return !!this.ex.palm && ['L', 'R'].every((s) => !this.arms[s].hand.some((x) => t - x.t < 2)); }
  wrongGrip(arm, t, need) {
    if (!this.ex.palm) return false;
    const turned = this.vote(arm, t, (x) => Math.abs(x.palm), need);
    if (turned === null) return false;
    if (this.ex.palm === 'side') { arm.palm = 'turned'; return turned > 0.65; }
    if (turned < 0.4) {
      // When the other hand clearly shows palms up, a bar settles it. With dumbbells, this hand has to be
      // read sideways again and again before it is called wrong.
      const other = this.arms[arm === this.arms.L ? 'R' : 'L'];
      if (this.vote(other, t, (x) => Math.abs(x.palm), 2) > 0.6) {
        const own = arm.hand.filter((x) => t - x.t < 2.5 && x.p >= (this.ex.palmFrom ?? 0));
        if (this.ex.bilateral || own.length < 5 || own.filter((x) => Math.abs(x.palm) < 0.45).length < own.length * 0.8) return false;
      }
      arm.palm = 'side';
      return true;
    }
    if (this.palmsDown(t)) { arm.palm = 'down'; return true; }
    return false;
  }
  palmsDown(t) {
    return ['L', 'R'].every((s) => {
      const h = this.arms[s].hand.filter((x) => t - x.t < 2.5);
      return h.length >= 4 && h.filter((x) => x.palm < -0.5).length >= h.length * 0.75;
    });
  }
  // Single wrist readings jump around, so nearly all of the last few have to agree.
  bentWrist(arm, t) {
    if (!this.ex.wrist) return false;
    const v = arm.hand.filter((x) => t - x.t < 2.5 && x.bend !== null);
    return v.length >= 5 && v.filter((x) => x.bend > this.ex.wrist).length >= v.length * 0.8;
  }
  // Short text for the screen: how the coach reads the grip right now.
  gripText(t) {
    const v = ['L', 'R'].flatMap((s) => this.arms[s].hand.filter((x) => t - x.t < 1.4).map((x) => Math.abs(x.palm)));
    if (v.length < 2) return 'Hands not visible';
    return median(v) < 0.4 ? 'Hammer grip' : this.palmsDown(t) ? 'Palms down' : this.ex.palm === 'side' ? 'Palms turned' : 'Palms up';
  }
  // The hand is visible, but there are not enough readings yet to judge this rep.
  unsure(arm, t) {
    if (!this.ex.palm && !this.ex.wrist) return false;
    const n = arm.hand.filter((x) => t - x.t < 1.6).length;
    return n > 0 && this.vote(arm, t, (x) => x.palm) === null;
  }
  emptyHand(arm, t) {
    const v = arm.hand.filter((x) => t - x.t < 2.5);
    return this.ex.gear !== 'none' && v.length >= 7 && v.filter((x) => x.open).length >= v.length * 0.9;
  }

  fault(side, id, t, events, arm) {
    const other = this.arms[side === 'L' ? 'R' : 'L'];
    const about = {
      side: side === 'L' ? 'left' : 'right',
      both: id !== 'uneven' && id !== 'oneArm' && (other.since[id] !== undefined || t - (other.last[id] ?? -9) < 0.6),
      dir: arm.leans,
      palm: arm.palm,
    };
    arm.last[id] = t;
    for (const part of CUES[id].parts) this.red[part === 'torso' ? 'torso' : `${side}.${part}`] = t + SHOW;
    this.cue = { id, about, until: t + 1.6 };
    // Between sets the figure still turns red, but nothing is counted or spoken.
    if (t - this.lastMove >= 4 && arm.dir !== 'up') return;
    // Lowering too fast is only seen after the rep was counted, so it belongs to that rep.
    if (id === 'tooFast' && this.set.log.length) this.blame(this.set.log.at(-1), [id]);
    // The grip is judged again at the top of every rep, so a reading while lowering is not carried over.
    else if (id !== 'grip' || arm.dir === 'up') arm.faults.add(id);
    this.about[id] = about;
    events.push({ type: 'fault', id, about });
  }

  // Follow one arm up and down. A rep is judged at the top, so the last rep is never missed.
  track(arm, side, p, t, events) {
    arm.p = p;
    if (arm.leftTop && p < EMPTY + 0.05) arm.emptyAt ??= t;
    if (arm.dir === 'low') {
      if (p < arm.min) { arm.min = p; }
      if (p < arm.min + 0.08) arm.lowAt = t;
      if (arm.leftTop && p < EMPTY + 0.05) {
        if (arm.emptyAt - arm.leftTop < (this.ex.fast ?? 0.25)) this.fault(side, 'tooFast', t, events, arm);
        arm.leftTop = 0;
      }
      if (p <= arm.min + SWING) arm.turnAt = null;
      else arm.turnAt ??= t;
      // A single jumpy frame is not a turn.
      if (arm.turnAt !== null && t - arm.turnAt >= 0.06) {
        arm.turnAt = null;
        const started = arm.min <= EMPTY;
        // Before the first rep, only a movement from the real start position is a rep.
        const real = (started || this.set.log.length > 0) && t - arm.readySince > 0.5;
        if (!started && this.set.log.length > 0) this.fault(side, 'bottom', t, events, arm);
        Object.assign(arm, { dir: 'up', max: p, counted: !real, upStart: arm.lowAt ?? t, leftTop: 0, waiting: false, top: false });
        if (real) this.lastMove = t;
      }
    } else {
      if (p > arm.max) arm.max = p;
      if (p >= FULL) Object.assign(arm, { leftTop: t, emptyAt: null });
      if (p >= FULL && !arm.counted) {
        const other = this.arms[side === 'L' ? 'R' : 'L'];
        // An estimated arm has to move clearly and not too suddenly.
        if (t - arm.upStart < (arm.guess ? 0.2 : JERK) || (arm.guess && arm.max - arm.min < 0.5)) arm.counted = true;
        // On two-arm lifts the other arm has to come along.
        else if (this.both && other.p < 0.6) arm.waiting = true;
        // Wait for the hand to be read. The turn below judges it at the latest.
        else if (!this.unsure(arm, t)) this.judge(arm, side, t, events);
        else { arm.waiting = false; arm.top = true; }
      }
      if (p >= arm.max - SWING) arm.turnAt = null;
      else arm.turnAt ??= t;
      if (arm.turnAt !== null && t - arm.turnAt >= 0.06) {
        arm.turnAt = null;
        if (!arm.counted) {
          if (arm.waiting) {
            // The arm that stayed behind made the mistake. The arm that went up carries it into the judgement.
            this.fault(side === 'L' ? 'R' : 'L', 'oneArm', t, events, arm);
          } else if (!arm.top && !(this.sameRep(arm, side) && arm.max >= 0.6)) this.fault(side, 'top', t, events, arm);
          this.judge(arm, side, t, events);
        }
        Object.assign(arm, { dir: 'low', min: p, lowAt: t });
        this.lastMove = t;
      }
    }
  }

  // Mistakes that are explained but do not cancel the rep.
  minor(id) { return ['tooFast', 'wrist', 'uneven', 'empty'].includes(id) || !!this.ex.soft?.includes(id); }

  sameRep(arm, side) {
    const l = this.lastRep;
    return l.arm !== null && l.arm !== side && arm.upStart < l.t;
  }

  judge(arm, side, t, events) {
    arm.counted = true;
    this.lastMove = t;
    // A mistake that is happening right now also counts, even if it only just started.
    for (const [id, from] of Object.entries(arm.since)) if (id !== 'uneven' && t - from >= 0.07 && !arm.faults.has(id)) this.fault(side, id, t, events, arm);
    if (!arm.faults.has('grip') && this.wrongGrip(arm, t, this.sameRep(arm, side) ? 3 : 2)) this.fault(side, 'grip', t, events, arm);
    const faults = [...arm.faults];
    arm.faults.clear();
    const before = this.set.log.at(-1);
    // An arm that was already on its way up when the other arm finished belongs to the same rep.
    // Alternating arms start after the other one has finished, so they are separate reps.
    if (before && this.sameRep(arm, side)) {
      before.arms.push(side);
      // An estimate never cancels a rep that was seen clearly.
      if (arm.guess) { this.lastRep.arm = null; return; }
      this.lastRep.arm = null;
      // One arm was read as full, so a slightly short reading of the other one is not a mistake.
      if (arm.max >= 0.6) for (const id of ['top', 'bottom']) if (faults.includes(id)) faults.splice(faults.indexOf(id), 1);
      const was = before.counted;
      this.blame(before, faults);
      if (was && !before.counted) events.push({ type: 'miss', id: faults.find((f) => !this.minor(f)), n: this.set.reps, late: true });
      return;
    }
    const counted = faults.every((f) => this.minor(f));
    if (counted) this.set.reps++;
    if (!faults.length) this.set.clean++;
    const unchecked = this.blind(t);
    this.set.log.push({ t, faults, counted, unchecked, arms: [side] });
    this.lastRep = { t, arm: side };
    events.push(counted ? { type: 'rep', n: this.set.reps, clean: !faults.length }
      : { type: 'miss', id: faults.find((f) => !this.minor(f)), n: this.set.reps });
  }

  blame(rep, ids) {
    if (ids.length && !rep.faults.length) this.set.clean--;
    for (const id of ids) if (!rep.faults.includes(id)) rep.faults.push(id);
    if (rep.counted && !rep.faults.every((f) => this.minor(f))) { rep.counted = false; this.set.reps--; }
  }

  finish(t, events, out) {
    // Holding the weight at the top is still part of the set.
    const holding = ['L', 'R'].some((s) => this.arms[s].dir === 'up' && this.arms[s].p > 0.5 && t - this.arms[s].seen < 1);
    if (this.set.log.length > 0 && t - this.lastMove > IDLE && !(holding && t - this.lastMove < 40)) {
      const worst = mistakes([this.set])[0];
      const done = { ...this.set, focus: worst ? worst.id : null };
      this.sets.push(done);
      this.set = newSet();
      this.arms = { L: newArm(), R: newArm() };
      this.lastRep = { t: -9, arm: null };
      this.restFrom = this.lastMove;
      events.push({ type: 'set', ...done });
    }
    const red = Object.keys(this.red).filter((k) => this.red[k] > t);
    const cue = this.cue && this.cue.until > t ? this.cue : null;
    return { p: 0, elbow: null, ...out, red, cue, events };
  }
}
