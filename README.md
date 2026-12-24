# Form Coach

Phone web app that watches dumbbell exercises through the camera, draws the person's skeleton over the camera picture (green = good, red = wrong) and speaks corrections. All processing happens on the phone.

- `exercises.js`: every exercise, with its angle limits. Change limits here.
- `engine.js`: measures the body and counts reps.
- `coach.js`: everything the coach says.
- `skeleton.js`: the skeleton over the camera picture.
- `body.js`: the shaded 3D body (WebGL shader).
- `demo.js`: the 3D demo body, also used by the tests.
- `app.js`: camera, pose model, drawing, voice, history.
- `sw.js`: offline support.

Test: `node test.mjs`
Run: `python -m http.server 8765`, then open http://localhost:8765
A phone needs an https address, otherwise the browser blocks the camera.
