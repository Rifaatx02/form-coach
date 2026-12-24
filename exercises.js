// Every exercise: how it looks, how to set up, and the rules for good form.
// The limits come from measuring real people in start and end photos of each exercise, not from theory:
// the model reads a full curl as 70 to 97 degrees, and for lying lifts the height of the hands is far more
// reliable than the elbow angle.
//
// Measurements in m (degrees unless noted):
//   elbow, upperToTorso (0 = arm along the body), upperToDown / upperToUp (against gravity), foreToUp,
//   wristAboveShoulder and elbowAboveShoulder (metres), lean (0 = upright, 90 = lying), leanBack, sway, hipBend (+ sagging, - too high), p (progress)
// progress: 0 = start of the rep, 1 = full squeeze or lockout.
// ready: is the arm in position for this exercise.   live: mistakes that can be seen at any moment.
// palm: 'up', 'forward', 'down' or 'side' (hammer), judged once p is above palmFrom. Needs a view from the front.
// handGap, elbowGap: distance between hands and elbows, in shoulder widths. wide = handGap - elbowGap.
// wide: extra room for the hand gap over the whole press. Incline is measured on the person this app was built for, so 0.
// wrist: largest allowed bend of the wrist. vis: how hidden an arm may be. soft: mistakes that are explained
// but do not cancel the rep, because one camera cannot measure them exactly.
// bench: wanted lean of the body. pose / opts: the demo movement in demo.js.

// top: widest hand gap allowed at the top of a press.
// teachIf: checks on five shown reps, given the start (low) and the top (high) of the form. Bad form is not learned.
const ramp = (v, from, to) => (v - from) / (to - from);
const FRONT = 'Prop the phone at chest height. Face the camera.';
const TURN = 'Prop the phone at waist height, about two metres away. Face the camera, turned just a little.';
const SIDE = 'Prop the phone at waist height. Stand side-on.';
const BENCH = 'Put the phone past your feet, a little to one side, higher than your knees, pointing at your chest. I need to see both hands.';
const FEET = 'Put the phone past your feet, higher than the bench, pointing at you.';

const press = (bench, flare = 88, top = 1.95) => ({
  top, teachIf: ({ low }) => (low && low.upperToTorso > (bench === 45 ? 76 : bench > 100 ? 86 : 80) ? 'flare' : null),
  bilateral: true, place: BENCH, bench, fast: 0.18, wide: bench === 45 ? 0 : 0.6,
  ready: (m) => m.lean > (bench < 70 ? 18 : 35) && m.wristAboveShoulder > -0.16,
  // From low down a raised hand looks lower than it is. A clearly raised hand on a straight arm is also the top.
  progress: (m) => Math.max(ramp(m.wristAboveShoulder, 0.2, 0.43), m.wristAboveShoulder > 0.25 ? Math.min(0.95, ramp(m.elbow, 93, 137)) : 0),
  live: (m) => [m.low < 0.03 && m.flare > flare && 'flare', m.tilt > (m.p > 0.1 ? 48 : 64) && 'stackWrist',
    m.wide > 0.6 && 'tooWide', m.p > 0.9 && m.handGap > 2.5 && 'tooWide', m.p < 0.2 && m.handGap > 2.85 && 'tooWide'],
  soft: ['flare', 'stackWrist'], vis: 0.2, palm: 'forward',
  pose: 'press', yaw: 38, grip: 'side',
});
const fly = (bench) => ({
  bilateral: true, place: FEET, bench, fast: 0.16,
  ready: (m) => m.lean > (bench < 70 ? 18 : 35) && m.wristAboveShoulder > -0.4,
  progress: (m) => ramp(m.wristAboveShoulder, 0.13, 0.4),
  live: (m) => [m.elbow < 95 && 'bentArms', m.upperToUp > 124 && 'tooDeep'],
  teachIf: ({ low }) => (low && low.elbow < 120 ? 'bentArms' : null),
  soft: ['tooDeep', 'grip'], vis: 0.2, palm: 'side',
  pose: 'fly', yaw: 40, grip: 'front',
});
const curl = (over = {}) => ({
  place: TURN, fast: 0.16,
  ready: (m) => m.lean < 45 && m.upperToTorso < 110,
  progress: (m) => ramp(m.elbow, 145, 94),
  live: (m) => [Math.min(m.upperToTorso, m.upperToDown + 4) > 46 && 'elbowDrift', m.sway > 12 && 'swing', m.leanBack > 24 && 'leanBack'],
  palm: 'up', palmFrom: 0.45, wrist: 50,
  works: 'Biceps', muscles: ['biceps'], pose: 'curl', yaw: 28, grip: 'side',
  ...over,
});
const overhead = (over = {}) => ({
  place: FRONT, bilateral: true,
  ready: (m) => m.lean < 45 && m.wristAboveShoulder > -0.08,
  progress: (m) => ramp(m.elbow, 95, 150),
  live: (m) => [m.leanBack > 28 && 'leanBack', m.p > 0.3 && m.foreToUp > 40 && 'stackWrist'],
  wrist: 55,
  palm: 'forward', teachIf: ({ high }) => (high && high.lean > 26 ? 'leanBack' : null),
  works: 'Shoulders and triceps', muscles: ['delts', 'triceps'], pose: 'shoulder', yaw: 15, grip: 'side',
  ...over,
});
const row = (over = {}) => ({
  place: SIDE,
  ready: (m) => m.lean > 15,
  progress: (m) => ramp(m.upperToDown, 12, Math.max(35, Math.min(85, m.lean)) + 3),
  live: (m) => [m.lean < 28 && 'bendOver', m.sway > 14 && 'swing', m.p > 0.6 && m.outward > 0.85 && 'path'],
  works: 'Upper back and biceps', muscles: ['back', 'biceps'], pose: 'row', yaw: 105, grip: 'front', opts: { lean: 50 },
  ...over,
});
const pull = (over = {}) => ({
  bilateral: true, place: 'Prop the phone in front of you, far enough back to see your hands on the bar and your hips.', fast: 0.1,
  ready: (m) => m.lean < 45 && m.wristAboveShoulder > -0.2,
  progress: (m) => ramp(m.wristAboveShoulder, 0.35, 0.13),
  live: (m) => [m.leanBack > 35 && 'leanBack', m.sway > 25 && 'swing'],
  works: 'Back and biceps', muscles: ['back', 'biceps'], pose: 'pull', yaw: 160, grip: 'side',
  ...over,
});

export const EXERCISES = {
  /* Chest */
  chest: { group: 'Chest', name: 'Flat chest press', works: 'Middle chest and triceps', muscles: ['chest', 'triceps'], ...press(90),
    setup: 'Set the bench flat. Lie down with your feet on the floor. Pull your shoulder blades together, and hold the dumbbells above your chest.' },
  incline: { group: 'Chest', name: 'Incline chest press', works: 'Upper chest and front shoulders', muscles: ['chest', 'delts'], ...press(45, 84), opts: { flare: 48 },
    setup: 'Set the bench to about 30 degrees. Up to 45 is fine. Back flat on the pad, feet on the floor, dumbbells above your upper chest.' },
  decline: { group: 'Chest', name: 'Decline chest press', works: 'Lower chest and triceps', muscles: ['chest', 'triceps'], ...press(110),
    setup: 'Set the bench so your head is lower than your hips. Hook your feet in tight, and hold the dumbbells above your lower chest. Ask someone to hand you the dumbbells and take them back.' },
  benchbar: { group: 'Chest', name: 'Barbell bench press', works: 'Chest and triceps', muscles: ['chest', 'triceps'], ...press(90, 88, 2.5), wide: undefined, gear: 'barbell',
    setup: 'Lie flat with your eyes under the bar. Hands a little wider than your shoulders, shoulder blades together, feet on the floor. Use safety arms or a spotter.' },
  fly: { group: 'Chest', name: 'Flat dumbbell fly', works: 'Chest', muscles: ['chest'], ...fly(90),
    setup: 'Set the bench flat. Pull your shoulder blades together. Hold the dumbbells above your chest, palms facing each other, with a small bend in your elbows.' },
  inclinefly: { group: 'Chest', name: 'Incline dumbbell fly', works: 'Upper chest', muscles: ['chest'], ...fly(45),
    setup: 'Set the bench to about 45 degrees. Shoulder blades together. Dumbbells above your upper chest, palms facing each other, small bend in your elbows.' },
  pushup: { group: 'Chest', name: 'Push-up', works: 'Chest, triceps and core', muscles: ['chest', 'triceps'], bilateral: true, place: 'Put the phone on the floor, to your side, far enough to see your whole body.', fast: 0.13,
    ready: (m) => m.lean > 50 && m.wristAboveShoulder < 0.02,
    progress: (m) => ramp(m.wristAboveShoulder, -0.2, -0.38),
    live: (m) => [m.hipBend > 24 && 'hipsSag', m.hipBend < -30 && 'hipsHigh', m.p < 0.3 && m.upperToTorso > 78 && 'flare'],
    soft: ['flare'], knees: true, teachIf: ({ high }) => (high && high.hipBend > 15 ? 'hipsSag' : null),
    pose: 'pushup', yaw: 75, grip: 'side', gear: 'none',
    setup: 'Hands under your shoulders. Make one straight line from your head to your heels, and squeeze your stomach and glutes.' },

  /* Shoulders */
  shoulder: { group: 'Shoulders', name: 'Shoulder press', ...overhead(),
    setup: 'Hold the dumbbells beside your ears, palms forward. Elbows at shoulder height and slightly in front of you, stomach tight. If you sit, set the bench just short of upright.' },
  arnold: { group: 'Shoulders', name: 'Arnold press', ...overhead({ palm: null, pose: 'arnold', works: 'Front shoulders and triceps',
      live: (m) => [m.leanBack > 28 && 'leanBack', m.p > 0.6 && m.foreToUp > 40 && 'stackWrist', m.p < 0.1 && m.outward > 0.92 && 'path'] }),
    setup: 'Start with the dumbbells in front of your face, palms towards you. Turn your palms forward while you press, not before.' },
  lateral: { group: 'Shoulders', name: 'Lateral raise', works: 'Side shoulders', muscles: ['delts'], bilateral: true, place: FRONT,
    ready: (m) => m.lean < 40,
    progress: (m) => ramp(m.upperToTorso, 25, 80),
    live: (m) => [(m.wristAboveShoulder > 0.2 || (m.p > 0.6 && m.elbow < 128 && m.wristAboveShoulder - m.elbowAboveShoulder > 0.1)) && 'tooHigh', m.upperToTorso > 40 && m.elbow < 118 && m.wristAboveShoulder - m.elbowAboveShoulder <= 0.1 && 'bentArms', m.sway > 14 && 'swing', m.leanBack > 24 && 'leanBack', m.p > 0.6 && m.outward < 0.45 && 'path'],
    teachIf: ({ high }) => (high && high.elbow < 135 ? 'bentArms' : null),
    pose: 'lateral', yaw: 12, grip: 'front',
    setup: 'Stand tall, dumbbells by your sides, with a small bend in your elbows. Lift out to the side and slightly in front of you.' },
  front: { group: 'Shoulders', name: 'Front raise', works: 'Front shoulders', muscles: ['delts'], place: TURN,
    ready: (m) => m.lean < 40,
    progress: (m) => ramp(m.upperToTorso, 25, 76),
    live: (m) => [m.wristAboveShoulder > 0.24 && 'tooHigh', m.upperToTorso > 40 && m.elbow < 98 && 'bentArms', m.sway > 14 && 'swing', m.leanBack > 24 && 'leanBack', m.p > 0.6 && m.outward > 0.72 && 'path'],
   
    teachIf: ({ high }) => (high && high.elbow < 118 ? 'bentArms' : null),
    palm: null, pose: 'front', yaw: 28, grip: 'side',
    setup: 'Stand tall, dumbbells in front of your thighs, arms almost straight. Palms facing you, or thumbs up if that feels better on your shoulders.' },
  rear: { group: 'Shoulders', name: 'Rear delt fly', works: 'Rear shoulders and upper back', muscles: ['delts', 'back'], bilateral: true, place: 'Prop the phone at waist height. Face the camera, then bend forward towards it. Nobody else should be in the picture.',
    ready: (m) => m.lean > 20,
    progress: (m) => ramp(m.upperToDown, 22, 68),
    live: (m) => [m.lean < (m.p < 0.3 ? 35 : 24) && 'bendOver', m.upperToDown > 40 && m.elbow < 100 && 'bentArms', m.sway > 16 && 'swing'],
    pose: 'rear', yaw: 150, grip: 'front', opts: { lean: 65 },
    setup: 'Push your hips back and bend forward until your chest almost faces the floor. Let the dumbbells hang, with a small bend in your elbows.' },
  upright: { group: 'Shoulders', name: 'Upright row', works: 'Side shoulders and traps', muscles: ['delts', 'back'], bilateral: true, place: FRONT,
    ready: (m) => m.lean < 40,
    progress: (m) => ramp(m.upperToDown, 22, 68),
    live: (m) => [m.elbowAboveShoulder > 0.12 && 'tooHigh', m.sway > 14 && 'swing', m.leanBack > 24 && 'leanBack', m.p > 0.6 && m.elbow > 153 && 'path'],
    palm: 'down', pose: 'upright', yaw: 15, grip: 'side',
    setup: 'Stand tall, dumbbells in front of your thighs, a little wider than your hips. Your elbows will lead the movement.' },

  /* Back */
  row: { group: 'Back', name: 'Bent-over row', ...row(),
    setup: 'Bend your knees a little, push your hips back and lean forward until your back is nearly flat, like a table. Let your arms hang.' },
  onearm: { group: 'Back', name: 'One-arm row', ...row({ pose: 'onearm', opts: { lean: 65 }, yaw: 105, soft: ['swing'], live: (m) => [m.lean < 28 && 'bendOver', m.sway > 14 && 'swing', m.p > 0.6 && m.outward > 0.85 && 'path'] }),
    setup: 'Lean forward and rest one hand on a bench or a chair. Keep your back flat like a table, and let the other arm hang straight down. Pull towards your hip, not straight up. Do one side, then the other.' },
  pulldown: { group: 'Back', name: 'Lat pulldown', ...pull({ gear: 'bar', opts: { legs: 'sit' }, seat: true }),
    setup: 'Lock your knees under the pad. Hands wider than your shoulders, chest up, and lean back only a little. Pull your elbows down and slightly in front of you. Always pull to your upper chest, never behind your neck.' },
  pullup: { group: 'Back', name: 'Pull-up', ...pull({ gear: 'bar', pin: 0.86 }),
    setup: 'Hang from the bar with your hands a little wider than your shoulders. Arms straight, legs still, stomach tight. Pull your shoulder blades down first, then bend your arms.' },
  cablerow: { group: 'Back', name: 'Seated cable row', works: 'Middle back and biceps', muscles: ['back', 'biceps'], bilateral: true, place: 'Prop the phone at chest height, to your side.', fast: 0.16,
    ready: (m) => m.lean < 45 && m.wristAboveShoulder < 0.1,
    progress: (m) => ramp(m.elbow, 140, 95),
    live: (m) => [m.leanBack > 28 && 'leanBack', m.sway > 15 && 'swing'],
    pose: 'cablerow', yaw: 110, grip: 'front', gear: 'none', opts: { legs: 'sit' }, seat: true,
    setup: 'Sit tall with your knees slightly bent. Arms straight in front of you, chest up, shoulders down.' },

  /* Biceps */
  curl: { group: 'Biceps', name: 'Bicep curl', ...curl(),
    setup: 'Stand tall with your feet under your hips. Arms straight, palms forward, elbows by your sides. If you change arms, each arm counts as one rep.' },
  hammer: { group: 'Biceps', name: 'Hammer curl', ...curl({ works: 'Biceps and forearms', grip: 'front', palm: 'side' }),
    setup: 'Stand tall, arms straight, palms facing each other. Keep your thumbs up the whole time.' },
  inclinecurl: { group: 'Biceps', name: 'Incline curl', ...curl({ works: 'Biceps, long head', bench: 45, place: 'Prop the phone at waist height, in front of the bench, a little to one side. I need to see both hands.', yaw: 28, pose: 'inclinecurl',
      ready: (m) => m.lean > 12 && m.lean < 75 && m.upperToDown < 110,
      live: (m) => [m.p < 0.35 && m.upperToDown > 72 && 'elbowDrift'], palm: 'up' }),
    setup: 'Set the bench between 45 and 60 degrees. Keep your head and shoulders on the pad, and let your arms hang straight down.' },
  concentration: { group: 'Biceps', name: 'Concentration curl', ...curl({ pose: 'concentration', yaw: 30, seat: true, place: 'Prop the phone at knee height. Face the camera, turned slightly.',
      ready: (m) => m.lean < 75 && m.upperToDown < 60,
      live: (m) => [m.upperToDown > 45 && 'elbowDrift', m.sway > 15 && 'swing'], palm: null, vis: 0.2 }),
    setup: 'Sit with your legs wide. Lean forward, and rest the back of your upper arm on the inside of your thigh.' },
  preacher: { group: 'Biceps', name: 'Preacher curl', ...curl({ pose: 'preacher', yaw: 28, seat: true, place: 'Prop the phone at chest height, in front of the pad, a little to one side. I need to see both hands.',
      ready: (m) => m.lean < 65 && m.upperToDown > 3 && m.upperToDown < 95, progress: (m) => ramp(m.elbow, 132, 94),
      live: (m) => [m.sway > 20 && 'swing'], palm: 'up' }),
    setup: 'Sit with your armpits at the top of the pad. Upper arms flat on the pad, palms up.' },
  barcurl: { group: 'Biceps', name: 'Barbell curl', ...curl({ bilateral: true, gear: 'barbell', yaw: 20,
      // Near the top of a barbell curl the elbows come forward a little, also for good lifters.
      live: (m) => [Math.min(m.upperToTorso, m.upperToDown + 4) > (m.p < 0.7 ? 46 : 80) && 'elbowDrift', m.sway > 12 && 'swing', m.leanBack > 24 && 'leanBack'] }),
    setup: 'Stand tall, hands at shoulder width, palms up. Elbows by your sides, and the bar at your thighs.' },

  /* Triceps */
  triceps: { group: 'Triceps', name: 'Overhead extension', works: 'Triceps, long head', muscles: ['triceps'], place: 'Prop the phone at chest height. Turn slightly to the side.', fast: 0.2,
    ready: (m) => m.lean < 45 && m.upperToDown > 85, vis: 0,
    // From the side a straight arm never reads straight. The forearm against the ceiling does show it.
    progress: (m) => (m.upperToDown > 125 ? ramp(m.foreToUp, 58, 18) : ramp(m.elbow, 102, 145)),
    live: (m) => [m.upperToDown < 132 && 'elbowUp', m.leanBack > 22 && 'leanBack'],
    teachIf: ({ low }) => (low && low.upperToTorso < 146 ? 'elbowUp' : null),
    pose: 'triceps', yaw: 40, grip: 'front',
    setup: 'Lift the dumbbells over your head. Elbows point up, close to your ears. Then bend them and lower behind your head. With one arm, rest your other hand on your stomach and keep it tight.' },
  skull: { group: 'Triceps', name: 'Skull crusher', works: 'Triceps', muscles: ['triceps'], place: BENCH, bench: 90, fast: 0.2,
    ready: (m) => m.lean > 40 && m.upperToUp < 70, vis: 0,
    progress: (m) => ramp(m.wristAboveShoulder, 0.21, 0.41),
    live: (m) => [m.upperToUp > 50 && 'elbowUp'],
    pose: 'skull', yaw: 38, grip: 'front',
    setup: 'Lie flat. Hold the dumbbells above your shoulders, palms facing each other. Only your forearms will move.' },
  closegrip: { group: 'Triceps', name: 'Dumbbell close-grip press', works: 'Triceps and chest', muscles: ['triceps', 'chest'], ...press(90, 62), wide: undefined, palm: 'side', opts: { flare: 22 },
    setup: 'Lie flat. Press the dumbbells lightly against each other above your chest, palms facing each other, elbows near your ribs.' },
  kickback: { group: 'Triceps', name: 'Triceps kickback', works: 'Triceps', muscles: ['triceps'], place: SIDE, fast: 0.2,
    ready: (m) => m.lean > 20 && m.upperToTorso < 78,
    progress: (m) => ramp(m.elbow, 108, 138),
    live: (m) => [m.lean < 32 && 'bendOver', m.upperToDown < m.lean - 28 && 'elbowDrop', m.sway > 14 && 'swing'],
    pose: 'kickback', yaw: 95, grip: 'front', opts: { lean: 60 },
    setup: 'Push your hips back and lean forward with a flat back. Lift your elbows until your upper arms are in line with your body.' },
  pushdown: { group: 'Triceps', name: 'Cable pushdown', works: 'Triceps', muscles: ['triceps'], bilateral: true, place: TURN, fast: 0.16,
    ready: (m) => m.lean < 55 && Math.min(m.upperToTorso, m.upperToDown + 4) < 70,
    progress: (m) => ramp(m.elbow, 104, 132),
    live: (m) => [Math.min(m.upperToTorso, m.upperToDown + 4) > 46 && 'elbowDrift', m.sway > 14 && 'swing'],
    pose: 'pushdown', yaw: 40, grip: 'side', gear: 'bar',
    setup: 'Stand a step back from the cable. Push your hips back a little and lean forward. Elbows by your sides, hands at chest height.' },
  dip: { group: 'Triceps', name: 'Bench dip', works: 'Triceps and chest', muscles: ['triceps', 'chest'], bilateral: true, place: 'Put the phone to your side, at knee height.', fast: 0.16,
    ready: (m) => m.lean < 45 && m.wristAboveShoulder < -0.12,
    progress: (m) => ramp(m.elbow, 105, 136),
    live: (m) => [m.p < 0.4 && m.upperToDown > 102 && 'tooDeep'],
    pose: 'dip', yaw: 65, grip: 'side', gear: 'none', opts: { legs: 'sit' }, pin: -0.12,
    setup: 'Hands on the edge of the bench beside your hips. Slide your hips just off the bench. Chest up, shoulders down, and point your elbows straight back.' },
};
export const GROUPS = [...new Set(Object.values(EXERCISES).map((e) => e.group))];
