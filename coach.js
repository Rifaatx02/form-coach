// What the coach says. Every mistake has:
//   short: the quick reminder, also shown on screen
//   full:  the first explanation, what is wrong and how to fix it
//   why:   the reason, shown in the results
//   tip:   something different to try when the mistake keeps coming back
// c = { side: 'left' | 'right', both: true | false, dir: where the hand is leaning }

import { EXERCISES } from './exercises.js';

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

// Palm direction. c.palm is what the coach sees: 'up', 'side' or 'down'.
const palmsUp = (c) => ({
  short: c.palm === 'down' ? 'Wrong grip. Turn your palms up' : 'That is a hammer curl. Turn your palms up',
  full: `${c.palm === 'down' ? 'Your palms are facing down.' : "That's a hammer curl."} Turn your ${c.both ? 'palms' : `${c.side} palm`} up to the ceiling, and keep ${it(c)} there the whole way up.`,
  why: 'Your biceps also turns your palm up. If the palm stays sideways or down, your forearm takes over.',
  tip: 'Lift your little finger towards the ceiling at the top. That turns your palm up.',
});
// Palms for presses, raises and flies. c.want is the right grip for the exercise.
const gripFor = (c) => (c.want === 'side' ? {
  short: 'Turn your palms to face each other',
  full: 'Your palms are turned the wrong way. Turn them so they face each other, with your thumbs pointing the same way as your head.',
  why: 'With the palms facing each other, the right muscle does the work and your shoulders stay safe.',
  tip: 'Imagine you are holding two hammers.',
} : c.want === 'down' ? {
  short: 'Palms facing down, not sideways',
  full: 'Your fists are turned sideways. Turn them so your palms face your body at the bottom and the floor at the top.',
  why: 'Turning the fist changes which part of the shoulder does the work.',
  tip: 'Keep your knuckles facing forward for the whole rep.',
} : c.palm === 'up' ? {
  short: 'Fists turned round. Palms forward',
  full: `Your ${c.both ? 'fists are' : `${c.side} fist is`} turned round, with the palm towards your face. Turn your palms ${c.lying ? 'forward, towards your feet' : 'forward, away from you'}, so you see the back of your hands.`,
  why: 'With the palms towards you, your elbows drop in. The front of your shoulders and your biceps take over, and the weight is harder to hold safely.',
  tip: 'Look up before you press. You should see the back of your hands, not your fingers.',
} : {
  short: 'Turn your palms forward, not sideways',
  full: `Your ${c.both ? 'fists are' : `${c.side} fist is`} turned sideways. That's a hammer press. Turn your palms ${c.lying ? 'forward, towards your feet' : 'forward, away from you'}, with your thumbs pointing at each other.`,
  why: 'Turning the fist sideways brings your elbows in and moves the work away from your chest and side shoulders.',
  tip: 'Imagine you are holding one long bar with both hands.',
});

const COMMON = {
  grip: gripFor,
  tooWide: () => ({
    short: 'Too wide. Bring your hands in',
    full: 'Your hands are too wide. Bring the dumbbells in until your wrists are right above your elbows.',
    why: 'Wide hands put the load on your shoulder joint and take it away from the muscle.',
    tip: 'From the front, your forearms should be two straight pillars, not a V.',
  }),
  tooNarrow: () => ({
    short: 'Too close. Hands a bit wider',
    full: 'Your hands are closer together than in the form you showed me. Open them a little, until your wrists are above your elbows.',
    why: 'Going too narrow moves the work to your triceps.',
    tip: 'Set the width before the first rep, and keep it for the whole set.',
  }),
  posture: () => ({
    short: 'Go back to your start position',
    full: 'Your body moved from the position you showed me. Set your back and hips again, then go on.',
    why: 'When your body shifts, other muscles start to help.',
    tip: 'Take one breath, tighten your stomach, and set your position before the next rep.',
  }),
  notTaught: (c) => ({
    short: 'Not the form you showed me',
    full: `That rep was different from the form you showed me: ${c.what || 'your arm took another path'}. Slow down, and copy your good reps.`,
    why: 'Every rep should look the same. When it changes, the weight is usually too heavy or you are getting tired.',
    tip: 'Stop for a second, set up again, and do one slow, perfect rep.',
  }),
  wrist: (c) => ({
    short: `Straighten ${c.both ? 'your wrists' : `your ${c.side} wrist`}`,
    full: `${c.both ? 'Your wrists are' : `Your ${c.side} wrist is`} bent. Make a straight line from your elbow to your knuckles, and squeeze the handle hard.`,
    why: 'A bent wrist carries the weight in the joint instead of the muscle, and it can hurt over time.',
    tip: 'If your wrist keeps bending, the weight is too heavy for your grip. Go lighter.',
  }),
  empty: () => ({
    short: 'Close your hand around the weight',
    full: "Your hand looks open. Hold the weight with your whole hand, thumb wrapped around it, then start again.",
    why: 'A full, firm grip keeps the weight safe and your wrist strong.',
    tip: 'If you are holding a weight, turn a little so I can see your hand.',
  }),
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
  oneArm: (c) => ({
    short: 'Both arms together',
    full: `Only one arm came up. Your ${c.side} arm stayed behind. Lift both arms together, at the same speed.`,
    why: 'This exercise trains both sides at once. If one arm rests, that side falls behind.',
    tip: `If your ${c.side} arm cannot keep up, use a lighter weight on both sides.`,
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
    grip: palmsUp,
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
    tooHigh: (c) => ({
      short: 'Too high. Stop at shoulder height',
      full: `You're lifting ${arm(c)} too high. Stop when your elbow is level with your shoulder, and never let your hand rise above your elbow. Then lower slowly.`,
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
  incline: {
    top: () => ({
      short: 'Push all the way up',
      full: "You're stopping halfway. Push the dumbbells up over your upper chest until your arms are almost straight.",
      why: 'The squeeze at the top finishes the work for your upper chest.',
      tip: 'Press straight up to the ceiling, not forward over your stomach.',
    }),
    bottom: () => ({
      short: 'Lower. Down to your upper chest',
      full: "You're not going low enough. Bring the dumbbells down beside your upper chest, just under your collarbone, then push up.",
      why: 'The stretch at the bottom is where your upper chest works the hardest.',
      tip: 'Pause for one second at the bottom of every rep.',
    }),
  },
  decline: {
    bottom: () => ({
      short: 'Lower. Down to your lower chest',
      full: "You're not going low enough. Bring the dumbbells down beside your lower chest, feel the stretch, then push up.",
      why: 'A full stretch makes your lower chest do the work.',
      tip: 'Pause for one second at the bottom of every rep.',
    }),
  },
  benchbar: {
    bottom: () => ({
      short: 'Bring the bar down to your chest',
      full: "You're stopping too early. Lower the bar with control until it is close to your chest, then push it up.",
      why: 'Your chest works hardest at the bottom of the press.',
      tip: 'If you cannot control it down to your chest, take some weight off.',
    }),
  },
  closegrip: {
    flare: (c) => ({
      short: `Keep ${elbow(c)} next to your ribs`,
      full: `${cap(elbow(c))} ${is(c)} opening up. Keep ${it(c)} close to your ribs all the way down and all the way up.`,
      why: 'When your elbows open, your chest takes the work away from your triceps.',
      tip: 'Let your upper arms brush your ribs on every rep.',
    }),
  },
  fly: {
    bentArms: (c) => ({
      short: 'Open your elbows. Hug a big tree',
      full: "You're bending your elbows too much, so this is turning into a press. Keep only a small bend, and move as if you're hugging a big tree.",
      why: 'With almost straight arms, your chest does the work and not your triceps.',
      tip: 'If you have to bend your arms, the dumbbells are too heavy. Go lighter.',
    }),
    tooDeep: (c) => ({
      short: 'Too deep. Stop at chest level',
      full: `You're dropping ${arm(c)} too low. Stop when your elbows are level with your chest, then squeeze back up.`,
      why: 'Going far below your chest puts a lot of stress on your shoulder joint.',
      tip: 'Stop as soon as you feel the stretch in your chest.',
    }),
    top: () => ({
      short: 'Bring the dumbbells together',
      full: "You're stopping too early. Bring the dumbbells together above your chest, and squeeze your chest hard.",
      why: 'The squeeze at the top is what your chest is working for.',
      tip: 'Try to touch your elbows together at the top.',
    }),
    bottom: () => ({
      short: 'Open wider. Feel the stretch',
      full: "You're not opening enough. Lower your arms wide until your elbows are level with your chest, and feel the stretch.",
      why: 'The stretch is the most useful part of a fly.',
      tip: 'Go lighter, and take three slow seconds to open.',
    }),
  },
  pushup: {
    hipsSag: () => ({
      short: 'Lift your hips. Body in one line',
      full: "Your hips are sagging. Squeeze your glutes and your stomach, and lift your hips until your body is one straight line.",
      why: 'Sagging hips put the load on your lower back.',
      tip: 'If you cannot hold the line, put your knees on the floor and keep going with good form.',
    }),
    hipsHigh: () => ({
      short: 'Lower your hips. Body in one line',
      full: 'Your hips are too high. Lower them until your shoulders, hips and heels make one straight line.',
      why: 'High hips take the weight off your chest.',
      tip: 'Look at the floor just in front of your hands, and squeeze your glutes.',
    }),
    top: () => ({
      short: 'Push all the way up',
      full: "You're not finishing the push-up. Push the floor away until your arms are almost straight.",
      why: 'Finishing the push makes your chest and triceps work through the full rep.',
      tip: 'Do fewer reps, and finish every one of them.',
    }),
    bottom: () => ({
      short: 'Go lower. Chest to the floor',
      full: "You're not going down enough. Lower your chest until it is just above the floor, then push up.",
      why: 'The bottom half is where your chest works the most.',
      tip: 'If that is too hard, put your hands on a bench and go all the way down.',
    }),
  },
  front: {
    top: (c) => ({
      short: 'Higher. Up to shoulder height',
      full: `You're stopping too low. Raise ${arm(c)} in front of you until your hand is level with your shoulder.`,
      why: 'The top part is the hardest for your front shoulders.',
      tip: 'Go lighter, and hold for one second at shoulder height.',
    }),
    bottom: () => ({
      short: 'Lower all the way to your thighs',
      full: "You're turning around too early. Lower the dumbbell slowly to your thigh, then lift again.",
      why: 'A full rep gives your shoulders more work than a short one.',
      tip: 'Stop for a moment at your thighs before you lift again.',
    }),
  },
  rear: {
    bendOver: () => ({
      short: 'Bend forward more. Chest to the floor',
      full: "You're too upright. Push your hips back and lean forward until your chest almost faces the floor, with a flat back.",
      why: 'If you stand up, your side shoulders and traps do the work instead of your rear shoulders.',
      tip: 'Try it with your chest resting on an incline bench.',
    }),
    bentArms: (c) => ({
      short: `Straighten ${arm(c)} a little`,
      full: `${cap(arm(c))} ${is(c)} bending too much, like a row. Keep only a small bend and open your arms wide to the sides.`,
      why: 'With bent arms your back does the pulling.',
      tip: 'This one needs light dumbbells. Go lighter than you think.',
    }),
    top: () => ({
      short: 'Open your arms wider',
      full: "You're stopping too low. Open your arms out to the sides until they are level with your back.",
      why: 'Your rear shoulders squeeze hardest at the top.',
      tip: 'Go lighter, and squeeze for one second at the top.',
    }),
    bottom: () => ({
      short: 'Let your arms hang down',
      full: "You're cutting the bottom short. Let the dumbbells come all the way down under your chest, then open again.",
      why: 'A full stretch gives your rear shoulders a better rep.',
      tip: 'Bring the dumbbells almost together at the bottom.',
    }),
  },
  upright: {
    tooHigh: () => ({
      short: 'Too high. Elbows at shoulder height',
      full: "You're pulling too high. Stop when your elbows are level with your shoulders, then lower slowly.",
      why: 'Pulling higher than your shoulders can pinch the shoulder joint.',
      tip: 'Hold the dumbbells a little wider, and stop at your lower chest.',
    }),
    top: () => ({
      short: 'Higher. Lead with your elbows',
      full: "You're stopping too low. Lead with your elbows and lift them until they are almost at shoulder height.",
      why: 'Your side shoulders do most of their work near the top.',
      tip: 'Imagine strings are pulling your elbows up and out.',
    }),
    bottom: () => ({
      short: 'Lower down to your thighs',
      full: "You're turning around too early. Lower the dumbbells to your thighs until your arms are almost straight.",
      why: 'A full rep works your shoulders for longer.',
      tip: 'Take two slow seconds to lower.',
    }),
  },
  onearm: {
    bendOver: () => ({
      short: 'Lower your chest. Back like a table',
      full: "You're standing up too much. Lower your chest, and keep your back flat like a table.",
      why: 'With a flat back, the pull goes into your back and not into your neck.',
      tip: 'Put your hand further forward on the bench. That brings your chest down.',
    }),
  },
  pulldown: {
    leanBack: () => ({
      short: 'Sit up. Lean back only a little',
      full: "You're leaning back too far. Sit up, lift your chest, and pull with your elbows instead of your body.",
      why: 'When you lean back, your body weight does the work and not your back.',
      tip: 'Take some weight off, and keep your chest in the same place for the whole set.',
    }),
    swing: () => ({
      short: 'Stop swinging. Keep your body still',
      full: "You're swinging your body to move the weight. Tighten your stomach, keep your body still, and pull with your elbows.",
      why: 'Swinging takes the work away from your back.',
      tip: 'Do fewer reps, and start every one from a dead stop.',
    }),
    top: () => ({
      short: 'Pull down to your upper chest',
      full: "You're stopping too early. Drive your elbows down to your ribs until the bar is at your upper chest, then squeeze your back.",
      why: 'Your back only squeezes fully when your elbows come all the way down.',
      tip: 'Forget your hands. Imagine you are putting your elbows into your back pockets.',
    }),
    bottom: () => ({
      short: 'Let your arms go up straight',
      full: "You're cutting the stretch short. Let the bar go up slowly until your arms are straight, then pull again.",
      why: 'The stretch at the top of the movement is a big part of growing your back.',
      tip: 'Feel your shoulder blades slide up before you pull again.',
    }),
  },
  pullup: {
    top: () => ({
      short: 'Higher. Chin over the bar',
      full: "You're stopping too low. Pull your elbows down to your ribs until your chin is over the bar.",
      why: 'The last part of the pull is where your back works the hardest.',
      tip: 'Use a band or put a foot on a box, so you can finish every rep.',
    }),
    bottom: () => ({
      short: 'Go down to straight arms',
      full: "You're not going all the way down. Lower yourself with control until your arms are straight, then pull up again.",
      why: 'Starting from straight arms gives your back a full rep.',
      tip: 'Take three slow seconds to go down.',
    }),
  },
  cablerow: {
    swing: () => ({
      short: 'Sit still. Only your arms pull',
      full: "You're rocking back and forth. A small lean forward for the stretch is fine. Come back to upright, stop there, and pull with your back and arms.",
      why: 'Rocking uses your lower back instead of your upper back.',
      tip: 'Take some weight off, and imagine a wall behind you.',
    }),
    top: () => ({
      short: 'Pull to your stomach',
      full: "You're stopping too early. Pull the handle all the way to your stomach, and squeeze your shoulder blades together.",
      why: 'The squeeze at the end is what builds your middle back.',
      tip: 'Hold for one second with your elbows behind you.',
    }),
    bottom: () => ({
      short: 'Reach forward. Arms straight',
      full: "You're not reaching far enough. Let your arms go straight in front of you, feel the stretch, but keep your chest up.",
      why: 'A full stretch makes each rep longer and better.',
      tip: 'Let your shoulder blades slide forward before you pull.',
    }),
  },
  inclinecurl: {
    elbowDrift: (c) => ({
      short: `Keep ${elbow(c)} back, pointing down`,
      full: `${cap(elbow(c))} ${is(c)} coming forward. Let your upper arm hang straight down behind you, and move only your forearm.`,
      why: 'The arm behind your body is what stretches your biceps on this exercise.',
      tip: 'Go lighter, and keep your shoulders glued to the pad.',
    }),
    bottom: () => ({
      short: 'Go all the way down',
      full: "You're starting the next rep too early. Lower until your arm hangs straight, and feel the stretch in your biceps.",
      why: 'The deep stretch is the whole reason to use the incline bench.',
      tip: 'Stop for one second at the bottom of every rep.',
    }),
  },
  concentration: {
    elbowDrift: () => ({
      short: 'Keep your elbow on your thigh',
      full: "Your elbow is coming off your leg. Press the back of your upper arm into your inner thigh, and move only your forearm.",
      why: 'Your thigh holds the arm still, so your biceps does all the work.',
      tip: 'Move your feet a little wider, and lean in until the elbow locks in place.',
    }),
  },
  preacher: {
    swing: () => ({
      short: 'Chest on the pad. Stay down',
      full: "You're lifting your body to help. Keep your chest against the pad and your upper arms flat on it.",
      why: 'The pad stops you from cheating, but only if you stay on it.',
      tip: 'Take some weight off, and keep your seat down.',
    }),
    bottom: () => ({
      short: 'Lower until almost straight',
      full: "You're stopping too early. Lower slowly until your arms are almost straight, but don't drop into it.",
      why: 'The stretch at the bottom is the best part of this exercise.',
      tip: 'Take three slow seconds on the way down.',
    }),
  },
  skull: {
    elbowUp: (c) => ({
      short: `Keep ${elbow(c)} pointing up`,
      full: `${cap(elbow(c))} ${is(c)} moving. Keep your upper arms still, pointing at the ceiling, and bend only at the elbow.`,
      why: 'When the upper arm moves, your shoulders and chest take over.',
      tip: 'Imagine your upper arms are set in concrete.',
    }),
    bottom: () => ({
      short: 'Lower them beside your head',
      full: "You're not going deep enough. Bend your elbows and lower the dumbbells slowly beside your head, then push up.",
      why: 'The deep bend stretches your triceps, and that is where it grows.',
      tip: 'Take two slow seconds to go down.',
    }),
  },
  kickback: {
    bendOver: () => ({
      short: 'Lean forward more',
      full: "You're too upright. Push your hips back and lean forward until your back is almost flat like a table.",
      why: 'If you stand up, the dumbbell gets easy and your triceps does very little.',
      tip: 'Put one hand on a bench and train one arm at a time.',
    }),
    elbowDrop: (c) => ({
      short: `Lift ${elbow(c)}. Keep it by your side`,
      full: `${cap(elbow(c))} ${is(c)} dropping. Lift ${it(c)} until your upper arm is in line with your body, and keep it there.`,
      why: 'If the elbow drops, your triceps has nothing to push against.',
      tip: 'Pin your upper arm to your ribs, and move only your forearm.',
    }),
    top: () => ({
      short: 'Straighten your arm behind you',
      full: "You're not finishing the rep. Push the dumbbell back until your arm is straight, and squeeze the back of your arm.",
      why: 'This exercise is hardest when your arm is straight. That is the part that counts.',
      tip: 'Go lighter, and hold the straight arm for one second.',
    }),
    bottom: () => ({
      short: 'Bend to a right angle',
      full: 'Bring your forearm down until it points at the floor, then kick back again.',
      why: 'A full bend gives your triceps a longer rep.',
      tip: 'Stop for a moment with your forearm pointing down.',
    }),
  },
  pushdown: {
    elbowDrift: (c) => ({
      short: `Pin ${elbow(c)} to your ribs`,
      full: `${cap(elbow(c))} ${is(c)} moving forward. Pin ${it(c)} to your ribs, and move only your forearms.`,
      why: 'When your elbows move, your shoulders and back help too much.',
      tip: 'Take some weight off, and press your elbows against your ribs.',
    }),
    top: () => ({
      short: 'Push down until your arms are straight',
      full: "You're not finishing the rep. Push down until your arms are straight, and squeeze your triceps.",
      why: 'Your triceps squeezes hardest when your arm is fully straight.',
      tip: 'Hold for one second at the bottom of every rep.',
    }),
    bottom: () => ({
      short: 'Let your hands come up higher',
      full: "You're cutting it short. Let your hands come up to chest height, with your elbows still by your sides, then push down.",
      why: 'A longer way up means more work for your triceps.',
      tip: 'Go slowly on the way up, and stop when your forearms pass level.',
    }),
  },
  dip: {
    tooDeep: () => ({
      short: 'Too deep. Stop at a right angle',
      full: "You're going too deep. Stop when your elbows make a right angle, then push up.",
      why: 'Going deeper pulls hard on the front of your shoulders.',
      tip: 'Bend your knees more. That makes it easier to control.',
    }),
    top: () => ({
      short: 'Push up until your arms are straight',
      full: "You're not finishing the dip. Push the bench down until your arms are straight, and squeeze your triceps.",
      why: 'Your triceps works hardest near the top.',
      tip: 'Bring your feet closer to you to make it easier.',
    }),
    bottom: () => ({
      short: 'Go lower. Bend to a right angle',
      full: "You're not going down enough. Lower your hips straight down until your elbows make a right angle.",
      why: 'Short dips train only a small part of the movement.',
      tip: 'Keep your back close to the bench as you go down.',
    }),
  },
};

// Exercises that share most of their coaching. Their own words win.
TALK.hammer = {
  grip: (c) => ({
    short: 'Thumbs up. Palms face each other',
    full: `Your palms are turning, so this is not a hammer curl any more. Turn ${hand(c)} so your thumb points up, like you're holding a hammer.`,
    why: 'The hammer grip trains the outside of your arm and your forearm. Turning the palm changes the exercise.',
    tip: 'Keep your thumb pointing at your shoulder at the top.',
  }),
};
const SAME = {
  incline: 'chest', decline: 'chest', benchbar: 'chest', closegrip: 'chest', inclinefly: 'fly', arnold: 'shoulder',
  hammer: 'curl', inclinecurl: 'curl', concentration: 'curl', preacher: 'curl', barcurl: 'curl',
  onearm: 'row', pullup: 'pulldown', cablerow: 'row', front: 'lateral', skull: 'triceps',
};
// Changes to the shared words above, for exercises where they would be wrong. Only the listed parts change.
const EDIT = {
  lateral: { path: { short: 'Out to the side, not forward', full: "You're lifting in front of you. That is a front raise. Lift your arms out to the sides, just slightly in front of your body.", why: 'Lifting to the side is what trains your side shoulders.', tip: 'Imagine you are pouring two jugs of water out to your sides.' } },
  front: {
    path: { short: 'Straight in front, not to the side', full: 'Your arms are going out to the side. That is a lateral raise. Lift straight up in front of you.', why: 'Lifting to the front is what trains your front shoulders.', tip: 'Point your knuckles at the wall in front of you the whole time.' },
    tooHigh: { full: "You're lifting too high. Stop when your hands are level with your shoulders, hold for a moment, then lower slowly.", tip: 'Reach for the wall in front of you, not for the ceiling.' },
    bentArms: { full: 'Your arms are bending too much. Open your elbows until there is only a small bend, and lift the whole arm as one piece.' },
  },
  row: { path: { short: 'Elbows back, not out', full: 'Your elbows are opening out like a fly. Keep them close, and pull back towards your hip.', why: 'Close elbows put the pull into your back and not your rear shoulders.', tip: 'Let your elbows brush past your ribs on every rep.' } },
  upright: { path: { short: 'Bend your elbows. Hands close to you', full: 'Your arms are opening out like a lateral raise. Keep the dumbbells close to your body, and lead with your elbows.', why: 'The weight has to travel straight up along your body to train your shoulders and traps.', tip: 'Imagine you are pulling up a zip on your jacket.' } },
  arnold: {
    path: { short: 'Elbows in front at the bottom', full: "You're starting like a normal shoulder press. Bring your elbows in front of you, palms facing you, then turn your palms out as you press.", why: 'The turn from front to side is what makes this an Arnold press.', tip: 'Start every rep as if you had just finished a curl.' },
    bottom: { short: 'Lower to the front of your face', full: "You're not coming down enough. Lower the dumbbells in front of your face, elbows in front of you, palms turning back towards you.", why: 'The low start gives your front shoulders the longest rep.', tip: 'Finish every rep where you started: palms facing you.' },
  },
  pullup: {
    leanBack: { short: 'Hang straight. Do not lean back', full: "You're leaning back too far. Squeeze your stomach and glutes, and pull your chest straight up to the bar.", tip: 'Cross your ankles and squeeze your glutes before you pull.' },
    swing: { full: "You're swinging. Stop, hang still with your legs together, then pull up without a kick." },
    tooFast: 'body',
  },
  pushup: {
    tooFast: 'body',
    flare: { short: 'Elbows closer to your body', full: 'Your elbows are pointing straight out. Bring them in, about halfway to your ribs, so your body looks like an arrow.', why: 'Elbows straight out put a lot of stress on the front of your shoulders.', tip: 'Turn your hands out a little. That brings your elbows in.' },
  },
  dip: { tooFast: 'body', top: { why: 'Locking out finishes the rep and squeezes your triceps.' } },
  cablerow: { leanBack: { short: 'Sit tall. Do not lean back', full: "You're leaning back to move the weight. Sit tall, chest up, and pull your elbows past your ribs.", tip: 'Take some weight off, and imagine a wall right behind you.' } },
  closegrip: {
    top: { full: 'Push until your arms are straight, and squeeze the back of your arms.', why: 'Your triceps does its hardest work as your arms lock out.' },
    bottom: { full: 'Lower the dumbbells to your lower chest, elbows brushing your ribs, then push up.', why: 'The deep elbow bend is what works your triceps.' },
  },
  concentration: {
    bottom: { tip: 'Let your arm hang almost straight for one second before every rep.' },
    swing: { short: 'Keep your chest still', full: "You're using your body to lift the weight. Keep your chest still, and let only your forearm move.", tip: 'Rest your other hand on your other knee, and keep your chest still.' },
  },
  rear: { swing: { short: 'Chest still. Only your arms open', full: 'Your chest is lifting to throw the weight up. Keep your chest still over the floor, and open only your arms.', tip: 'Go lighter, or rest your chest on an incline bench.' } },
  kickback: { swing: { short: 'Body still. Only your forearm moves', full: 'Your body is moving to throw the weight back. Keep your back still, and let only your forearm move.', why: 'When your body swings, your triceps does very little.', tip: 'Rest your other hand on a bench or a chair to stay still.' } },
  pushdown: { swing: { short: 'Stand still. Only your forearms push', full: "You're leaning your body weight onto the bar. Stand still, elbows at your ribs, and push only with your forearms.", why: 'When you lean on the bar, your body does the work and not your triceps.', tip: 'Take some weight off, and stand up tall.' } },
  barcurl: {
    grip: { short: 'Hold the bar from below, palms up', full: 'Your grip looks wrong. Hold the bar from below, palms up, with your thumbs on the outside.' },
    top: { short: 'Higher. Bring the bar to your chest', full: 'You stopped halfway up. Keep curling until the bar is close to your upper chest, and squeeze your biceps for a moment.' },
    bottom: { tip: 'Touch the bar to your thighs before every rep.' },
  },
  benchbar: { stackWrist: { full: 'Your forearms are tilted. Move your hands until your wrists sit right above your elbows, then press.' } },
};
EDIT.onearm = EDIT.row;
const BODY = { short: 'Slower on the way down', full: "You're dropping down too fast. Lower your body slowly. Count two seconds: one, two.", tip: 'Lower yourself as if you must not make a sound.' };
// With a loaded bar over the chest, nobody should move their hands. Rack it first.
const RACK = {
  tooWide: { short: 'Too wide. Finish, then rack the bar', full: 'Your grip is too wide. Finish this rep, rack the bar, then move your hands in a little.', tip: 'Use the rings on the bar to find the same width every time.' },
  tooNarrow: { short: 'Too close. Finish, then rack the bar', full: 'Your grip is closer than before. Finish this rep, rack the bar, then move your hands out a little.' },
  grip: { short: 'Wrong grip. Rack the bar first', full: 'Your grip looks wrong. Rack the bar first, then take it with your palms towards your feet and your thumbs around the bar.' },
  empty: { short: 'Rack the bar. Thumbs around it', full: 'Your hand looks open. Rack the bar, and wrap your thumbs around it before the next rep.' },
};
const NO_DUMBBELLS = ['benchbar', 'barcurl', 'pushup', 'pulldown', 'pullup', 'cablerow', 'pushdown', 'dip'];

// Two or three words that say why a rep did not count.
const REASON = {
  grip: 'Palms up', wrist: 'Straight wrists', tooWide: 'Hands too wide', tooNarrow: 'Hands too close', posture: 'Set your position', notTaught: 'Not your form', flare: 'Elbows in', empty: 'Hold the weight', top: 'Full rep', bottom: 'All the way back', swing: 'No swinging',
  leanBack: 'Stand straight', elbowDrift: 'Elbows still', elbowUp: 'Elbows up', elbowDrop: 'Elbow up', oneArm: 'Both arms', path: 'Wrong direction',
  bentArms: 'Straighter arms', tooHigh: 'Too high', bendOver: 'Lean forward', hipsSag: 'Hips up', hipsHigh: 'Hips down', stackWrist: 'Hands over elbows',
};
export const reason = (key, id) => (id === 'grip' && EXERCISES[key].palm !== 'up' ? (key === 'hammer' ? 'Thumbs up' : EXERCISES[key].palm === 'side' ? 'Palms facing each other' : `Palms ${EXERCISES[key].palm || 'as before'}`) : key === 'cablerow' && id === 'leanBack' ? 'Sit tall' : REASON[id] || 'Watch your form');

export const talk = (key, id, about = {}) => {
  const ex = EXERCISES[key], c = { side: 'left', both: true, want: ex.palm, lying: !!ex.bench, ...about };
  const words = (TALK[key]?.[id] || TALK[SAME[key]]?.[id] || COMMON[id])?.(c);
  let edit = EDIT[key]?.[id];
  if (edit === 'body') edit = BODY;
  // Width advice for lifts where the wrists do not belong above the elbows.
  if (id === 'tooWide' && !['press', 'shoulder', 'arnold', 'pushup'].includes(ex.pose)) edit = { short: 'Hands too wide', full: 'Your hands are wider than in your good reps. Bring them in to the same width.', why: 'The same width on every rep keeps the work in the same muscle.', tip: 'Set your hands before the first rep, and keep them there.' };
  if (id === 'tooNarrow' && !['press', 'shoulder', 'arnold', 'pushup'].includes(ex.pose)) edit = { short: 'Hands too close', full: 'Your hands are closer than in your good reps. Open them to the same width.', why: 'The same width on every rep keeps the work in the same muscle.' };
  if (id === 'tooNarrow' && key === 'closegrip') edit = { why: 'Hands that are too close bend your wrists and strain them.' };
  if (key === 'benchbar' && RACK[id]) edit = RACK[id];
  if (key === 'pushup' && id === 'tooWide') edit = { full: 'Your hands are too wide. Put them just outside your shoulders, so your forearms point straight up at the bottom.', tip: 'Set your hands before you start, right below your shoulders.' };
  if (id === 'uneven' && NO_DUMBBELLS.includes(key)) edit = { full: `Your ${c.side} arm is behind the other one. Slow down, and move both arms together at the same speed.` };
  return { ...words, ...edit };
};
// Said around the middle of a longer clean set.
export const HALFWAY = ['Good control. Keep going', 'Looking strong. Keep breathing', 'Nice and steady'];
export const PRAISE = ["That's it. Much better", 'Yes. Just like that', 'Good fix. Keep it there', 'Perfect. Hold that form'];
