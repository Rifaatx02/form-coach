// What the coach says. Every mistake has:
//   short: the quick reminder, also shown on screen
//   full:  the first explanation, what is wrong and how to fix it
//   why:   the reason, shown in the results
//   tip:   something different to try when the mistake keeps coming back
// c = { side: 'left' | 'right', both: true | false, dir: where the hand is leaning }

const arm = (c) => (c.both ? 'your arms' : `your ${c.side} arm`);
const hand = (c) => (c.both ? 'your hands' : `your ${c.side} hand`);
const elbow = (c) => (c.both ? 'your elbows' : `your ${c.side} elbow`);
const is = (c) => (c.both ? 'are' : 'is');
const it = (c) => (c.both ? 'them' : 'it');
const cap = (s) => s[0].toUpperCase() + s.slice(1);

const LEAN = {
  in: ['tipping in towards your head', 'out'],
  out: ['drifting out to the side', 'in'],
  front: ['drifting forward', 'back'],
  back: ['falling behind you', 'forward'],
  head: ['drifting towards your face', 'down towards your chest', 'down'],
  feet: ['drifting towards your stomach', 'up towards your chest', 'up'],
};

const COMMON = {
  swing: () => ({
    short: 'Stop the swing. Only your arms move',
    full: "You're using your body to throw the weight up. Tighten your stomach, squeeze your glutes, and let only your arms move.",
    why: 'Swinging takes the work away from the muscle and puts it on your lower back.',
    tip: 'Still swinging. That usually means the weight is too heavy. Go lighter, or stand with your back against a wall.',
  }),
  leanBack: () => ({
    short: 'Ribs down. Stand tall',
    full: "You're leaning back. Pull your ribs down, squeeze your stomach and glutes, and keep your body straight.",
    why: 'Leaning back loads your lower back instead of the muscle you want to train.',
    tip: "You're leaning back again. Try a lighter weight, or sit with your back supported.",
  }),
  tooFast: () => ({
    short: 'Slower on the way back',
    full: "You're dropping the weight. Control it on the way back. Count two seconds: one, two.",
    why: 'The way back builds as much muscle as the lift, but only if you control it.',
    tip: 'Fight the weight all the way back. Pretend you must not make a sound.',
  }),
  uneven: (c) => ({
    short: `${cap(c.side)} arm is behind. Bring it level`,
    full: `Your ${c.side} arm is behind the other one. Slow down, and move both dumbbells together at the same height.`,
    why: 'When one arm lags, the stronger side does more of the work.',
    tip: `Watch your ${c.side} hand, and let the other arm wait for it.`,
  }),
};

const stack = (press) => (c) => {
  const [what, where, quick = where] = LEAN[c.dir] || LEAN.out;
  return {
    short: `Bring ${hand(c)} ${quick}, over the elbow`,
    full: `${cap(hand(c))} ${is(c)} ${what}. Bring ${it(c)} ${where}, until the dumbbell sits right on top of ${elbow(c)}. Then ${press}.`,
    why: 'With the dumbbell right above your elbow, the force goes into the muscle and not into your wrist and shoulder.',
    tip: 'Imagine your forearm is a pillar, straight up and down. Lower the weight, set the pillar first, then press.',
  };
};

const TALK = {
  curl: {
    setup: 'Stand tall with your feet under your hips. Arms straight, palms forward, elbows by your sides.',
    elbowDrift: (c) => ({
      short: `Pin ${elbow(c)} to your side`,
      full: `${cap(elbow(c))} ${is(c)} moving away from your body. Pin ${it(c)} to your ribs and bend only at the elbow.`,
      why: 'When the elbow moves, your shoulder takes over and your biceps rests.',
      tip: 'Imagine you are holding a towel between your elbow and your ribs. Do not let it fall.',
    }),
    top: (c) => ({
      short: 'Higher. Bring the dumbbell to your shoulder',
      full: `You stopped halfway up. Keep curling until the dumbbell is close to your shoulder, and squeeze ${c.both ? 'your' : `your ${c.side}`} biceps for a moment.`,
      why: 'The top of the curl is where your biceps squeezes the hardest.',
      tip: "You're still stopping short. Drop the weight a little and get the full curl.",
    }),
    bottom: (c) => ({
      short: 'Go all the way down',
      full: `You're starting the next rep too early. Lower until ${arm(c)} ${is(c)} almost straight, feel the stretch, then curl again.`,
      why: 'The stretch at the bottom is a big part of what makes the muscle grow.',
      tip: 'Touch the dumbbells to your thighs before every rep.',
    }),
  },
  shoulder: {
    setup: 'Hold the dumbbells beside your ears, palms forward. Elbows at shoulder height, stomach tight.',
    stackWrist: stack('press straight up'),
    top: () => ({
      short: 'Press higher. Arms almost straight',
      full: "You're stopping too low. Push the dumbbells up over your head until your arms are almost straight.",
      why: 'Your shoulders have to work all the way to the top.',
      tip: 'Reach for the ceiling on every rep. If you cannot get there, take a lighter pair.',
    }),
    bottom: () => ({
      short: 'Lower down to your ears',
      full: "You're not coming down enough. Lower the dumbbells until your elbows are level with your shoulders, then press again.",
      why: 'Short reps at the top train your triceps more than your shoulders.',
      tip: 'Bring the dumbbells back beside your ears every time.',
    }),
  },
  chest: {
    setup: 'Lie down with your feet flat. Pull your shoulder blades together, and hold the dumbbells above your chest.',
    flare: (c) => ({
      short: `Tuck ${elbow(c)} in a little`,
      full: `${cap(elbow(c))} ${is(c)} too wide. Bring ${it(c)} closer to your ribs, about halfway between your side and your shoulder.`,
      why: 'Elbows straight out to the side put a lot of stress on the front of your shoulder.',
      tip: 'From above, your body should look like an arrow and not like the letter T.',
    }),
    stackWrist: stack('press'),
    top: () => ({
      short: 'Push all the way up',
      full: "You're stopping halfway. Push until your arms are almost straight, and squeeze your chest at the top.",
      why: 'The squeeze at the top finishes the work for your chest.',
      tip: 'Imagine you are pushing the ceiling away.',
    }),
    bottom: () => ({
      short: 'Lower. Dumbbells next to your chest',
      full: "You're not going low enough. Bring the dumbbells down next to your chest, feel the stretch, then push up.",
      why: 'Your chest works hardest when it is stretched at the bottom.',
      tip: 'Pause for one second at the bottom of every rep.',
    }),
  },
  lateral: {
    setup: 'Stand tall, dumbbells by your sides, with a small bend in your elbows.',
    tooHigh: (c) => ({
      short: 'Too high. Stop at shoulder height',
      full: `You're lifting ${arm(c)} too high. Stop when your elbow is level with your shoulder, hold for a moment, then lower slowly.`,
      why: 'Above shoulder height, your neck muscles take over from your shoulders.',
      tip: 'Think about pushing the dumbbells out to the walls, not up to the ceiling.',
    }),
    bentArms: (c) => ({
      short: `Straighten ${arm(c)} a little`,
      full: `${cap(arm(c))} ${is(c)} bending too much. Open your elbow until there is only a small bend, and lift with your elbow, not your hand.`,
      why: 'Bending your arm makes the lift easier, so your shoulder does less.',
      tip: 'If you have to bend your arms to lift it, the weight is too heavy. Go lighter.',
    }),
    top: (c) => ({
      short: 'Higher. Up to shoulder height',
      full: `You're stopping too low. Lift ${arm(c)} out to the side until your elbow is level with your shoulder.`,
      why: 'The last part of the lift is the hardest for your side shoulders.',
      tip: 'Take a lighter pair and reach shoulder height every time.',
    }),
    bottom: () => ({
      short: 'Lower all the way to your sides',
      full: "You're turning around too early. Lower the dumbbells slowly, all the way to your sides, then lift again.",
      why: 'A full rep gives your shoulders more work than a short one.',
      tip: 'Stop for a moment at your sides before you lift again.',
    }),
  },
  row: {
    setup: 'Bend your knees a little, push your hips back and lean forward. Keep your back flat, and let your arms hang.',
    bendOver: () => ({
      short: 'Push your hips back and lean forward',
      full: "You're standing up too much. Push your hips back, as if you're closing a door behind you, and lean your chest forward with a flat back.",
      why: 'If you stand up, your neck and arms do the pulling instead of your back.',
      tip: 'Lower the weight and set your position first: soft knees, hips back, chest forward.',
    }),
    swing: () => ({
      short: 'Keep your body still. Only pull',
      full: "Your body is bouncing up and down. Lock your back in place, tighten your stomach, and let only your arms pull.",
      why: 'Bouncing takes the work off your back muscles and loads your spine.',
      tip: 'Still bouncing. Go lighter, or rest your head or one hand on something solid.',
    }),
    top: (c) => ({
      short: `Pull ${elbow(c)} higher`,
      full: `Pull further. Drive ${elbow(c)} up and back towards your hip, until the dumbbell reaches your ribs, then squeeze your back.`,
      why: 'Your back only works fully when your elbow reaches your body or goes past it.',
      tip: 'Forget your hands. Think about putting your elbow in your back pocket.',
    }),
    bottom: () => ({
      short: 'Let your arms hang straight',
      full: "You're cutting the bottom short. Let the dumbbell go all the way down until your arm is straight, then pull.",
      why: 'The stretch at the bottom gives your back a longer, better rep.',
      tip: 'Feel your shoulder blade slide forward at the bottom of every rep.',
    }),
  },
  triceps: {
    setup: 'Lift the dumbbells over your head. Elbows point up, close to your ears. Then bend them and lower behind your head.',
    elbowUp: (c) => ({
      short: `Lift ${elbow(c)}. Point up`,
      full: `${cap(elbow(c))} ${is(c)} dropping forward. Point ${it(c)} at the ceiling, close to your ears, and move only your forearms.`,
      why: 'When the elbow drops, your shoulder helps and your triceps gets less work.',
      tip: 'Imagine your upper arms are stuck to your ears.',
    }),
    top: (c) => ({
      short: 'Straighten your arms fully',
      full: `You're not finishing the rep. Push up until ${arm(c)} ${is(c)} straight, and squeeze the back of your arm.`,
      why: 'Your triceps squeezes hardest when your arm is fully straight.',
      tip: 'Go lighter, and hold every rep at the top for one second.',
    }),
    bottom: () => ({
      short: 'Lower behind your head',
      full: "You're not going deep enough. Bend your elbows more and lower the dumbbell behind your head until you feel a stretch.",
      why: 'The deep stretch trains the biggest part of your triceps.',
      tip: 'Take two slow seconds to go down on every rep.',
    }),
  },
};

export const setup = (key) => TALK[key].setup;
export const talk = (key, id, c = {}) => (TALK[key][id] || COMMON[id])({ side: 'left', both: true, ...c });
export const PRAISE = ["That's it. Much better", 'Yes. Just like that', 'Good fix. Keep it there', 'Perfect. Hold that form'];
