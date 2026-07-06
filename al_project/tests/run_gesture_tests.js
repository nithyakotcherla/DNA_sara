// Test suite for the hand-gesture pipeline embedded in al_project/frontend.html.
// Run with:  node al_project/tests/run_gesture_tests.js
//
// No framework/dependency - just plain Node, matching the project's
// no-build-tooling constraint. Exits with code 1 if any assertion fails
// (suitable for wiring into CI later).
'use strict';
const { extractAndRun } = require('./extract_gesture_module');
const { makeSyntheticHand } = require('./synthetic_hand');

const { exports: M, clock, window, raf } = extractAndRun();
const {
  GestureConfig, GestureNormalization, StaticPoseClassifier,
  createVotingBuffer, GestureVoting, quatFromBasisDelta, axisAngleFromQuat, GestureFSM, InteractionLayer,
  GesturePipeline, RotationMomentum, OneEuroFilter, LandmarkFilter, HandDetection, V3, CursorBridge,
} = M;

let passCount = 0;
let failCount = 0;
let currentTest = '';

function test(name, fn){
  currentTest = name;
  try{
    fn();
    console.log(`  ok  - ${name}`);
  }catch(e){
    failCount++;
    console.error(`FAIL - ${name}`);
    console.error(`       ${e.message}`);
  }
}

function assert(cond, msg){
  if(!cond) throw new Error(msg || 'assertion failed');
  passCount++;
}

function assertEqual(actual, expected, msg){
  assert(actual === expected, `${msg || 'expected equal'} (got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)})`);
}

function assertApprox(actual, expected, eps, msg){
  assert(Math.abs(actual - expected) <= eps, `${msg || 'expected approx equal'} (got ${actual}, expected ~${expected} +/- ${eps})`);
}

function resetFSM(){
  GestureFSM.state = 'IDLE';
  GestureFSM.armedPose = null;
  GestureFSM.cooldownUntil = 0;
  GestureFSM.neutralFrameCount = 0;
  GestureFSM.transitionLog = [];
  GestureVoting.reset();
  RotationMomentum.stop();
  RotationMomentum.continuousMode = false;
  LandmarkFilter.reset();
  clock.t = 0;
  // POINTER (real OS cursor) state - a singleton like everything else on
  // InteractionLayer, so it leaks between tests just like _prevWrist2D etc.
  // did before this reset existed (see feedback_gesture_pipeline_testing).
  InteractionLayer._cursorScreenPos = null;
  InteractionLayer._ringWasExtended = false;
  InteractionLayer._lastClickTimeMs = -Infinity;
  // CursorBridge.sendMove/sendClick are the mocked external boundary for
  // POINTER tests (same pattern as attachMockViewer() for the NGL viewer) -
  // reset to plain no-op stubs so a previous test's spy doesn't leak into
  // the next one. connect() is deliberately NOT stubbed: the real
  // implementation's `typeof WebSocket === 'undefined'` guard already
  // no-ops safely in Node, and leaving it real means every POINTER test
  // passively re-verifies that guard never throws.
  CursorBridge._ws = null;
  CursorBridge.sendMove = () => {};
  CursorBridge.sendClick = () => {};
}

// Rotates every landmark by `angleRad` about `axis` through the origin
// (Rodrigues' formula). Synthetic hands are wrist-at-origin, so this simulates
// a real wrist rotation between frames without disturbing finger curl/shape -
// exactly what's needed to produce a genuine, non-zero palm-basis delta for
// the momentum end-to-end test (a perfectly static hand has zero angular
// velocity by construction, so it can't exercise "coast after release").
function rotateHand(hand, axis, angleRad){
  const n = Math.hypot(axis[0], axis[1], axis[2]);
  const a = [axis[0]/n, axis[1]/n, axis[2]/n];
  const cos = Math.cos(angleRad), sin = Math.sin(angleRad);
  return hand.map((p) => {
    const v = [p.x, p.y, p.z];
    const dot = a[0]*v[0] + a[1]*v[1] + a[2]*v[2];
    const cross = [a[1]*v[2]-a[2]*v[1], a[2]*v[0]-a[0]*v[2], a[0]*v[1]-a[1]*v[0]];
    return {
      x: v[0]*cos + cross[0]*sin + a[0]*dot*(1-cos),
      y: v[1]*cos + cross[1]*sin + a[1]*dot*(1-cos),
      z: v[2]*cos + cross[2]*sin + a[2]*dot*(1-cos),
    };
  });
}

function classifySynthetic(curls, pinchClosed){
  const hand = makeSyntheticHand({ curls, pinchClosed });
  const features = GestureNormalization.extractFeatures(hand, 'Right');
  return StaticPoseClassifier.classify(features);
}

console.log('\n=== GestureConfig integrity ===');
test('all 5 documented poses exist with required display fields', () => {
  const expected = ['OPEN_PALM', 'SHAKA', 'PINCH', 'POINT', 'THUMBS_UP'];
  for(const key of expected){
    const p = GestureConfig.poses[key];
    assert(!!p, `pose ${key} should exist in GestureConfig.poses`);
    assert(typeof p.label === 'string' && p.label.length > 0, `pose ${key} needs a label`);
    assert(typeof p.emoji === 'string' && p.emoji.length > 0, `pose ${key} needs an emoji for the info box`);
    assert(typeof p.description === 'string' && p.description.length > 0, `pose ${key} needs a description for the info box`);
  }
});
test('confidence thresholds are ordered sensibly (hold < enter < switch)', () => {
  const T = GestureConfig.thresholds;
  assert(T.minConfidenceHold < T.minConfidenceEnter, 'hold threshold should be lower than enter (hysteresis)');
  assert(T.minConfidenceEnter <= T.minConfidenceSwitch, 'switch threshold should be at least as high as enter');
});

console.log('\n=== OneEuroFilter / LandmarkFilter (Temporal Filtering, Casiez/Roussel/Vogel 2012) ===');
test('OneEuroFilter passes the very first sample through unchanged (no history to smooth against yet)', () => {
  const f = new OneEuroFilter(1.0, 0.3);
  assertEqual(f.filter(5, 0), 5);
});
test('OneEuroFilter substantially reduces noise on a held-still (constant) signal', () => {
  const f = new OneEuroFilter(1.0, 0.3);
  let t = 0;
  f.filter(10, t);
  let maxDeviation = 0;
  for(let i = 0; i < 40; i++){
    t += 33; // ~30fps
    // Deterministic pseudo-noise (no RNG dependency) oscillating +-0.5 around 10.
    const noisy = 10 + 0.5 * Math.sin(i * 1.7);
    const filtered = f.filter(noisy, t);
    maxDeviation = Math.max(maxDeviation, Math.abs(filtered - 10));
  }
  assert(maxDeviation < 0.5, `filtered output should stay closer to the true value (10) than the raw noise amplitude - got max deviation ${maxDeviation}`);
});
test('OneEuroFilter tracks a real step change rather than permanently lagging behind it', () => {
  const f = new OneEuroFilter(1.0, 0.3);
  let t = 0;
  f.filter(0, t);
  for(let i = 0; i < 60; i++){ t += 33; f.filter(0, t); } // settle at 0
  let last = 0;
  for(let i = 0; i < 60; i++){ t += 33; last = f.filter(10, t); } // step to 10 and hold
  assertApprox(last, 10, 0.5, 'after enough held frames post-step, the filter should converge close to the new value, not stay stuck near the old one');
});
test('LandmarkFilter.apply() preserves landmark array shape (21 points) and is a drop-in for raw landmarks', () => {
  LandmarkFilter.reset();
  const hand = makeSyntheticHand({ curls: { thumb: 1, index: 1, middle: 1, ring: 1, pinky: 1 } });
  const filtered = LandmarkFilter.apply(0, hand, 0);
  assertEqual(filtered.length, 21, 'filtered output should have the same 21 landmarks');
  for(const p of filtered){
    assert(typeof p.x === 'number' && typeof p.y === 'number' && typeof p.z === 'number', 'each filtered landmark should still be a plain {x,y,z}');
  }
});
test('LandmarkFilter.reset() clears per-hand-slot filter state (no smearing across a hand re-acquisition)', () => {
  LandmarkFilter.reset();
  const hand = makeSyntheticHand({ curls: { thumb: 1, index: 1, middle: 1, ring: 1, pinky: 1 } });
  LandmarkFilter.apply(0, hand, 0);
  LandmarkFilter.apply(0, hand, 33);
  LandmarkFilter.reset();
  // Immediately after reset, the very next sample should pass through
  // unchanged (first-call behavior), not be pulled toward the pre-reset history.
  const farAway = hand.map((p) => ({ x: p.x + 5, y: p.y + 5, z: p.z + 5 }));
  const filtered = LandmarkFilter.apply(0, farAway, 100);
  assertApprox(filtered[0].x, farAway[0].x, 1e-9, 'post-reset, the filter should not pull the first new sample back toward stale pre-reset history');
});

console.log('\n=== GestureNormalization ===');
test('wrist maps to local origin', () => {
  const hand = makeSyntheticHand({ curls: { thumb: 1, index: 1, middle: 1, ring: 1, pinky: 1 } });
  const { local } = GestureNormalization.canonicalize(hand, 'Right');
  assertApprox(local[0][0], 0, 1e-9, 'wrist local.x');
  assertApprox(local[0][1], 0, 1e-9, 'wrist local.y');
  assertApprox(local[0][2], 0, 1e-9, 'wrist local.z');
});
test('canonical local coords are scale-invariant (hand-to-camera distance should not affect features)', () => {
  const hand = makeSyntheticHand({ curls: { thumb: 1, index: 0.2, middle: 1, ring: 1, pinky: 1 } });
  const scaled = hand.map(p => ({ x: p.x * 3.7, y: p.y * 3.7, z: p.z * 3.7 }));
  const a = GestureNormalization.canonicalize(hand, 'Right');
  const b = GestureNormalization.canonicalize(scaled, 'Right');
  for(let i = 0; i < a.local.length; i++){
    for(let axis = 0; axis < 3; axis++){
      assertApprox(a.local[i][axis], b.local[i][axis], 1e-6, `landmark ${i} axis ${axis} should be scale-invariant`);
    }
  }
});
test('left-hand mirroring folds into the same frame as a mirrored right hand', () => {
  const rightHand = makeSyntheticHand({ curls: { thumb: 1, index: 1, middle: 0.3, ring: 0.3, pinky: 0.3 } });
  // Physically mirror the hand across the x=0 plane to build a "left hand"
  // seeing the same pose - a correct mirror-fold should make both hands'
  // canonical `local` coordinates agree once handedness is passed correctly.
  const leftHand = rightHand.map(p => ({ x: -p.x, y: p.y, z: p.z }));
  const a = GestureNormalization.canonicalize(rightHand, 'Right');
  const b = GestureNormalization.canonicalize(leftHand, 'Left');
  for(let i = 0; i < a.local.length; i++){
    assertApprox(a.local[i][0], b.local[i][0], 1e-6, `landmark ${i} local.x should match after mirror-fold`);
    assertApprox(a.local[i][1], b.local[i][1], 1e-6, `landmark ${i} local.y should match after mirror-fold`);
  }
});

test('canonicalize flags degenerate=true when wrist/indexMCP/middleMCP go near-collinear', () => {
  // At extreme wrist angles the two vectors that define the palm-normal axis
  // (wrist->indexMCP, wrist->middleMCP) can nearly line up, collapsing their
  // cross product toward zero. V3.normalize() floors the divisor instead of
  // erroring on a true zero vector, so without this guard a collapsed basis
  // would silently produce a huge, garbage "unit" axis feeding a spurious
  // rotation rather than something detectably wrong.
  const hand = makeSyntheticHand({ curls: { thumb: 1, index: 1, middle: 1, ring: 1, pinky: 1 } });
  hand[5] = { x: 0, y: 0.3, z: 0 }; // force index-MCP parallel to the middle-MCP direction from wrist
  const { degenerate } = GestureNormalization.canonicalize(hand, 'Right');
  assertEqual(degenerate, true, 'a near-collinear basis should be flagged degenerate');
});
test('a normal, well-posed hand is never flagged degenerate', () => {
  const hand = makeSyntheticHand({ curls: { thumb: 1, index: 1, middle: 1, ring: 1, pinky: 1 } });
  const { degenerate } = GestureNormalization.canonicalize(hand, 'Right');
  assertEqual(degenerate, false);
});

console.log('\n=== StaticPoseClassifier ===');
test('open palm (all fingers extended) classifies as OPEN_PALM above enter threshold', () => {
  const r = classifySynthetic({ thumb: 1, index: 1, middle: 1, ring: 1, pinky: 1 });
  assertEqual(r.pose, 'OPEN_PALM');
  assert(r.confidence >= GestureConfig.thresholds.minConfidenceEnter, `confidence ${r.confidence} should clear minConfidenceEnter`);
});
test('thumb+pinky extended, index+middle+ring curled classifies as SHAKA above enter threshold', () => {
  const r = classifySynthetic({ thumb: 1, index: 0, middle: 0, ring: 0, pinky: 1 });
  assertEqual(r.pose, 'SHAKA');
  assert(r.confidence >= GestureConfig.thresholds.minConfidenceEnter, `confidence ${r.confidence} should clear minConfidenceEnter`);
});
test('a closed fist (all fingers curled) is intentionally unrecognized, not misread as anything (regression: this used to drive PAN and could get confused with PINCH)', () => {
  const r = classifySynthetic({ thumb: 0, index: 0, middle: 0, ring: 0, pinky: 0 });
  assertEqual(r.pose, null, 'a closed fist no longer maps to any gesture - PAN moved to SHAKA specifically to avoid this shape colliding with PINCH');
});
test('index-only extended (old single-finger POINT shape) no longer classifies as anything - POINT now requires index+middle both extended', () => {
  const r = classifySynthetic({ thumb: 0, index: 1, middle: 0, ring: 0, pinky: 0 });
  assertEqual(r.pose, null, 'a lone extended index (middle curled) should not match the new two-finger peace-sign cursor pose');
});
test('index+middle extended, pinky curled classifies as POINT (peace-sign cursor pose), regardless of ring state', () => {
  const withRingCurled = classifySynthetic({ thumb: 0, index: 1, middle: 1, ring: 0, pinky: 0 });
  assertEqual(withRingCurled.pose, 'POINT', 'ring curled: base cursor pose');
  // Ring is deliberately unconstrained in the classifier - it's the free
  // click-trigger finger and must be able to extend without dropping the
  // pose out of POINTER mode (see InteractionLayer.updatePointer).
  const withRingExtended = classifySynthetic({ thumb: 0, index: 1, middle: 1, ring: 1, pinky: 0 });
  assertEqual(withRingExtended.pose, 'POINT', 'ring extended (mid-click) must stay POINT');
});
test('thumb-only extended classifies as THUMBS_UP', () => {
  const r = classifySynthetic({ thumb: 1, index: 0, middle: 0, ring: 0, pinky: 0 });
  assertEqual(r.pose, 'THUMBS_UP');
});
test('pinch (thumb+index tips touching) classifies as PINCH regardless of other fingers', () => {
  const r = classifySynthetic({ thumb: 1, index: 1, middle: 1, ring: 1, pinky: 1 }, /* pinchClosed */ true);
  assertEqual(r.pose, 'PINCH');
});
test('ambiguous mid-curl pose (between CURL_THRESH and EXT_THRESH) is rejected (pose=null), not misclassified', () => {
  const r = classifySynthetic({ thumb: 0.5, index: 0.5, middle: 0.5, ring: 0.5, pinky: 0.5 });
  assertEqual(r.pose, null);
});
test('a thumb extended SIDEWAYS (not up) with other fingers curled is rejected, not classified as THUMBS_UP', () => {
  // Regression for the reported confusion with zoom/pinch: an extended thumb
  // alone used to be enough for THUMBS_UP regardless of which way it pointed,
  // so a thumb passing sideways through a fist-like shape (e.g. mid-transition
  // into/out of a pinch) could misfire the spin-toggle command. Build a fist
  // and manually replace the thumb chain with one that extends sideways
  // (+x) instead of up (+y) - same curlRatio (straight, so "extended" by the
  // classifier's finger-curl test) but the wrong orientation.
  const hand = require('./synthetic_hand').makeSyntheticHand({ curls: { thumb: 0, index: 0, middle: 0, ring: 0, pinky: 0 } });
  const thumbMcp = hand[1];
  const SEG = 0.28;
  hand[2] = { x: thumbMcp.x - SEG, y: thumbMcp.y, z: thumbMcp.z };
  hand[3] = { x: thumbMcp.x - 2 * SEG, y: thumbMcp.y, z: thumbMcp.z };
  hand[4] = { x: thumbMcp.x - 3 * SEG, y: thumbMcp.y, z: thumbMcp.z };
  const features = GestureNormalization.extractFeatures(hand, 'Right');
  assert(features.fingers.thumb.curlRatio >= GestureConfig.thresholds.extThresh, 'precondition: the hand-built sideways thumb should still read as "extended" by curl ratio alone');
  const r = StaticPoseClassifier.classify(features);
  assert(r.pose !== 'THUMBS_UP', `a sideways-pointing thumb must not fire THUMBS_UP (got pose=${r.pose})`);
});

console.log('\n=== GestureVoting (majority vote over sliding window) ===');
test('4-of-6 majority produces the winning pose with averaged confidence', () => {
  const buf = createVotingBuffer(6);
  buf.push('OPEN_PALM', 0.9); buf.push('OPEN_PALM', 0.8);
  buf.push(null, 0); buf.push('OPEN_PALM', 0.85);
  buf.push(null, 0); buf.push('OPEN_PALM', 0.95);
  const r = buf.result();
  assertEqual(r.pose, 'OPEN_PALM');
  assertApprox(r.confidence, (0.9+0.8+0.85+0.95)/4, 1e-9, 'averaged confidence of the winning pose only');
});
test('no majority (below half the window) yields null', () => {
  const buf = createVotingBuffer(6);
  buf.push('OPEN_PALM', 0.9); buf.push('SHAKA', 0.9);
  buf.push('PINCH', 0.9); buf.push(null, 0);
  buf.push(null, 0); buf.push(null, 0);
  const r = buf.result();
  assertEqual(r.pose, null);
});
test('buffer window slides (never grows past windowSize)', () => {
  const buf = createVotingBuffer(3);
  for(let i = 0; i < 10; i++) buf.push('SHAKA', 0.9);
  const r = buf.result();
  assertEqual(r.pose, 'SHAKA'); // sanity: still works after sliding well past the window size
});
test('reset() clears stale votes (regression: disabling then re-enabling hand control must not leak old poses)', () => {
  const buf = createVotingBuffer(6);
  for(let i = 0; i < 6; i++) buf.push('OPEN_PALM', 0.9);
  assertEqual(buf.result().pose, 'OPEN_PALM');
  buf.reset();
  assertEqual(buf.result().pose, null, 'buffer should be empty immediately after reset');
  buf.push('SHAKA', 0.9);
  assertEqual(buf.result().pose, 'SHAKA', 'the fresh vote should be SHAKA, not a leftover OPEN_PALM majority from before reset');
});
test('GesturePipeline.disable() clears the shared voting buffer (product-level check, not just the raw factory)', () => {
  resetFSM();
  GestureVoting.push('OPEN_PALM', 0.9); GestureVoting.push('OPEN_PALM', 0.9); GestureVoting.push('OPEN_PALM', 0.9);
  GesturePipeline.enabled = true; // disable() only runs its body when enabled was true
  GesturePipeline.disable();
  assertEqual(GestureVoting.result().pose, null, 'disable() should reset the voting buffer so re-enabling starts clean');
});

console.log('\n=== Quaternion delta from palm-basis rotation (used for rotate) ===');
test('identical basis frame-to-frame yields the identity quaternion (no spurious rotation)', () => {
  const basis = { xAxis: [1, 0, 0], yAxis: [0, 1, 0], zAxis: [0, 0, 1] };
  const q = quatFromBasisDelta(basis, basis);
  assertApprox(q[0], 0, 1e-9, 'x'); assertApprox(q[1], 0, 1e-9, 'y'); assertApprox(q[2], 0, 1e-9, 'z');
  assertApprox(q[3], 1, 1e-9, 'w');
});
test('a known 90-degree rotation about Z between frames recovers the correct quaternion', () => {
  const prev = { xAxis: [1, 0, 0], yAxis: [0, 1, 0], zAxis: [0, 0, 1] };
  // Rotating the basis vectors themselves by +90 deg about Z:
  const curr = { xAxis: [0, 1, 0], yAxis: [-1, 0, 0], zAxis: [0, 0, 1] };
  const q = quatFromBasisDelta(prev, curr);
  const s = Math.sin(Math.PI / 4), c = Math.cos(Math.PI / 4); // sin/cos(45deg)
  assertApprox(q[0], 0, 1e-6, 'x'); assertApprox(q[1], 0, 1e-6, 'y');
  assertApprox(Math.abs(q[2]), s, 1e-6, 'z (rotation axis component)');
  assertApprox(Math.abs(q[3]), c, 1e-6, 'w (half-angle cosine)');
  const recoveredAngleDeg = 2 * Math.acos(Math.min(1, Math.abs(q[3]))) * (180 / Math.PI);
  assertApprox(recoveredAngleDeg, 90, 1e-3, 'recovered rotation angle');
});
test('axisAngleFromQuat recovers the correct (axis, angle) from a known 90-degree-about-Z quaternion', () => {
  // This is the decomposition InteractionLayer now uses to scale sensitivity
  // correctly (multiply the ANGLE, not the quaternion's raw x/y/z components
  // then renormalize - confirmed against standard quaternion references to
  // only approximate linear scaling for small angles and distort for larger
  // ones) and to feed NGL's viewerControls.spin(axis, angle) directly.
  const prev = { xAxis: [1, 0, 0], yAxis: [0, 1, 0], zAxis: [0, 0, 1] };
  const curr = { xAxis: [0, 1, 0], yAxis: [-1, 0, 0], zAxis: [0, 0, 1] };
  const q = quatFromBasisDelta(prev, curr);
  const { axis, angle } = axisAngleFromQuat(q);
  assertApprox(angle, Math.PI / 2, 1e-6, 'angle should recover the true 90-degree rotation');
  assertApprox(Math.abs(axis[2]), 1, 1e-6, 'axis should be +-Z (the rotation axis)');
  assertApprox(axis[0], 0, 1e-6, 'axis.x'); assertApprox(axis[1], 0, 1e-6, 'axis.y');
});
test('axisAngleFromQuat on the identity quaternion gives zero angle (no spurious rotation)', () => {
  const { angle } = axisAngleFromQuat([0, 0, 0, 1]);
  assertApprox(angle, 0, 1e-9, 'identity quaternion should decompose to zero angle');
});

console.log('\n=== GestureFSM (explicit state graph + hysteresis + gesture-locking) ===');
test('THIS IS THE REPORTED BUG: holding a confident OPEN_PALM steadily reaches and STAYS in ACTIVE_ROTATE (not COOLDOWN)', () => {
  resetFSM();
  const vote = classifySynthetic({ thumb: 1, index: 1, middle: 1, ring: 1, pinky: 1 });
  assert(vote.confidence >= GestureConfig.thresholds.minConfidenceEnter, 'precondition: synthetic open palm must clear enter threshold');
  GestureFSM.step(vote); // IDLE -> ARMED_ROTATE
  assertEqual(GestureFSM.state, 'ARMED_ROTATE');
  GestureFSM.step(vote); // ARMED_ROTATE -> ACTIVE_ROTATE
  assertEqual(GestureFSM.state, 'ACTIVE_ROTATE');
  for(let i = 0; i < 20; i++){
    GestureFSM.step(vote);
    assertEqual(GestureFSM.state, 'ACTIVE_ROTATE', `frame ${i}: should still be actively rotating, not have fallen into COOLDOWN`);
  }
});
test('releasing the pose (hand goes neutral) ends the active gesture and enters COOLDOWN', () => {
  resetFSM();
  const vote = classifySynthetic({ thumb: 1, index: 0, middle: 0, ring: 0, pinky: 1 }); // SHAKA -> PAN
  GestureFSM.step(vote); GestureFSM.step(vote);
  assertEqual(GestureFSM.state, 'ACTIVE_PAN');
  GestureFSM.step({ pose: null, confidence: 0 });
  assertEqual(GestureFSM.state, 'COOLDOWN');
});
test('cooldown returns to IDLE only after both the timer AND neutral-hold frames elapse', () => {
  resetFSM();
  GestureFSM.armedPose = 'SHAKA';
  GestureFSM._enterCooldown('SHAKA', 0.9);
  assertEqual(GestureFSM.state, 'COOLDOWN');
  // Timer not yet elapsed - should stay in COOLDOWN even with neutral votes.
  for(let i = 0; i < GestureConfig.thresholds.neutralHoldFrames + 2; i++) GestureFSM.step({ pose: null, confidence: 0 });
  assertEqual(GestureFSM.state, 'COOLDOWN', 'must not exit cooldown before the timer elapses');
  clock.t += GestureConfig.thresholds.cooldownMs + 1;
  for(let i = 0; i < GestureConfig.thresholds.neutralHoldFrames; i++) GestureFSM.step({ pose: null, confidence: 0 });
  assertEqual(GestureFSM.state, 'IDLE', 'should return to IDLE once both conditions are satisfied');
});
test('a high-confidence DIFFERENT gesture can pre-empt cooldown immediately (gesture switch)', () => {
  resetFSM();
  GestureFSM.armedPose = 'OPEN_PALM';
  GestureFSM._enterCooldown('OPEN_PALM', 0.9);
  assertEqual(GestureFSM.state, 'COOLDOWN');
  const strongShaka = classifySynthetic({ thumb: 1, index: 0, middle: 0, ring: 0, pinky: 1 });
  assert(strongShaka.confidence >= GestureConfig.thresholds.minConfidenceSwitch, 'precondition: synthetic SHAKA must clear the switch threshold');
  GestureFSM.step(strongShaka);
  assertEqual(GestureFSM.state, 'ARMED_PAN', 'should re-arm the new gesture immediately, without waiting for neutral-hold');
});
test('THUMBS_UP fires the spin-toggle command and does not get stuck armed', () => {
  resetFSM();
  let clicked = false;
  InteractionLayer.fireCommand = (action) => { if(action === 'TOGGLE_SPIN') clicked = true; };
  const vote = classifySynthetic({ thumb: 1, index: 0, middle: 0, ring: 0, pinky: 0 });
  GestureFSM.step(vote);
  assert(clicked, 'TOGGLE_SPIN command should have fired');
  assertEqual(GestureFSM.state, 'COOLDOWN', 'thumbs-up is a momentary command, not a held mode');
});
test('no hand / no confident pose while IDLE is a safe no-op (confidence-gated fallback)', () => {
  resetFSM();
  GestureFSM.step({ pose: null, confidence: 0 });
  assertEqual(GestureFSM.state, 'IDLE');
});

console.log('\n=== InteractionLayer (absent-viewer safety) ===');
test('update*() methods no-op safely when there is no NGL viewer attached', () => {
  window.S = undefined;
  InteractionLayer._currentBasis = { xAxis: [1, 0, 0], yAxis: [0, 1, 0], zAxis: [0, 0, 1] };
  InteractionLayer._currentWrist2D = [0.1, 0.2];
  InteractionLayer._currentPinch = 0.3;
  InteractionLayer.beginRotate(); InteractionLayer.updateRotate(); InteractionLayer.updateRotate();
  InteractionLayer.beginPan(); InteractionLayer.updatePan(); InteractionLayer.updatePan();
  InteractionLayer.beginZoom(); InteractionLayer.updateZoom(); InteractionLayer.updateZoom();
  assert(true, 'no exception thrown with window.S undefined');
});

console.log('\n=== Regression guard: app state must actually reach window.S ===');
test('frontend.html exposes the app-state object on window.S right after declaring it', () => {
  // This is the exact bug that made every gesture silently no-op end-to-end:
  // `const S = {...}` in a classic <script> never becomes `window.S`, and the
  // gesture pipeline lives in a separate <script type="module"> that can only
  // reach app state through `window`. The unit tests above all mock window.S
  // directly, so they could not have caught this - only a source-level check
  // (or a real browser) can. If this ever regresses, every gesture will look
  // like it's classifying/FSM-transitioning correctly (visible in the debug
  // panel) while silently never touching the actual 3D viewer.
  const fs = require('fs');
  const path = require('path');
  const html = fs.readFileSync(path.join(__dirname, '..', 'frontend.html'), 'utf-8');
  const sIdx = html.indexOf('const S={');
  assert(sIdx !== -1, 'expected to find `const S={` app-state declaration');
  const nearby = html.slice(sIdx, sIdx + 1200);
  assert(/window\.S\s*=\s*S\s*;/.test(nearby), 'expected `window.S=S;` shortly after the S declaration so the module-scoped gesture pipeline can reach it');
});

console.log('\n=== End-to-end wiring: GesturePipeline actually drives a mock NGL viewer ===');
function mockFrame(curls, pinchClosed, handedness = 'Right'){
  const hand = require('./synthetic_hand').makeSyntheticHand({ curls, pinchClosed });
  return mockFrameFromLandmarks(hand, handedness);
}
function mockFrameFromLandmarks(hand, handedness = 'Right'){
  return { landmarks: [hand], handedness: [[{ categoryName: handedness, score: 0.95 }]], timestampMs: (clock.t += 33) };
}
// Mirrors the ACTUAL loaded NGL build (ngl@2.0.0-dev.37, confirmed by
// downloading and grepping the real bundle - not the newer GitHub master
// source an earlier pass mistakenly researched against). That build has no
// getCameraDistance() accessor at all (calling it threw and silently killed
// the whole HandDetection render loop, exactly the "points stuck" bug this
// mock is designed to catch a regression of); the real camera position is
// `viewer.camera.position.z`, a NEGATIVE number (camera behind the origin
// along -Z), which viewerControls.distance(t)/.zoom(t) both read/write
// directly.
function mockViewerControls(startingCameraZ = -10){
  return {
    rotate: [], spin: [], translate: [], zoom: [], distance: [],
    _cameraZ: startingCameraZ,
    rotateFn(q){ this.rotate.push(q); },
    spinFn(axis, angle){ this.spin.push({ axis, angle }); },
    translateFn(v){ this.translate.push(v); },
    zoomFn(d){ this.zoom.push(d); },
    distanceFn(d){ this.distance.push(d); this._cameraZ = d; },
  };
}
function attachMockViewer(startingCameraZ = -10){
  const vcCalls = mockViewerControls(startingCameraZ);
  window.S = { nglStage: {
    viewerControls: {
      // NGL's rotate(quaternion) SETS orientation absolutely - kept here only
      // so a regression back to calling it would be caught (see the "must
      // never call rotate()" test below). spin(axis, angle) is the real
      // incremental primitive the pipeline should use for all continuous rotation.
      rotate: (...a) => vcCalls.rotateFn(a[0]),
      spin: (...a) => vcCalls.spinFn(a[0], a[1]),
      translate: (...a) => vcCalls.translateFn(a[0]),
      // zoom() is NGL's incremental multiplicative primitive - kept here so a
      // regression back to using it (instead of the ratio-to-anchor distance()
      // model) would be caught, same pattern as rotate() above.
      zoom: (...a) => vcCalls.zoomFn(a[0]),
      distance: (...a) => vcCalls.distanceFn(a[0]),
      // Deliberately NO getCameraDistance - it doesn't exist on the real
      // build. If any code calls it, the test throws with a clear
      // "not a function" error instead of silently mocking a fake API back
      // into existence and hiding the exact bug that shipped.
    },
    // Real path InteractionLayer.getCameraZ() reads: window.S.nglStage.viewer.camera.position.z
    viewer: { camera: { position: { get z(){ return vcCalls._cameraZ; } } } },
  } };
  return vcCalls;
}

test('holding OPEN_PALM while tilting the hand a bit each frame calls viewerControls.spin() (never .rotate()) with a real NGL viewer attached', () => {
  resetFSM();
  const calls = attachMockViewer();
  // A perfectly static hand correctly produces a zero-angle delta each frame,
  // which InteractionLayer now deliberately skips (no reason to spin by
  // nothing) - so the hand needs to actually move a little, same as the
  // momentum end-to-end test below, to exercise real spin() calls.
  let hand = makeSyntheticHand({ curls: { thumb: 1, index: 1, middle: 1, ring: 1, pinky: 1 } });
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
  assertEqual(GestureFSM.state, 'ACTIVE_ROTATE', 'FSM should have armed and activated rotate');
  for(let i = 0; i < 3; i++){
    hand = rotateHand(hand, [0, 1, 0], 3 * Math.PI / 180);
    GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
  }
  assert(calls.spin.length >= 1, 'viewerControls.spin should have been called at least once');
  assertEqual(calls.rotate.length, 0, 'viewerControls.rotate must NEVER be called - it SETS orientation absolutely (confirmed against NGL source), which is the exact bug that made rotation feel broken');
  assert(Array.isArray(calls.spin[0].axis) && calls.spin[0].axis.length === 3, 'spin should be called with a 3-element axis vector');
  assert(typeof calls.spin[0].angle === 'number', 'spin should be called with a numeric angle (radians)');
});

test('holding SHAKA while moving the hand a bit each frame calls viewerControls.translate() (pan)', () => {
  resetFSM();
  const calls = attachMockViewer();
  // A perfectly static hand correctly produces a zero pan delta each frame,
  // which InteractionLayer now deliberately skips (dead zone - no reason to
  // translate by nothing) - so the wrist needs to actually move a little,
  // same as the rotate/zoom end-to-end tests need real motion to exercise.
  let hand = makeSyntheticHand({ curls: { thumb: 1, index: 0, middle: 0, ring: 0, pinky: 1 } });
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
  for(let i = 0; i < 3; i++){
    hand = hand.map((p) => ({ x: p.x + 0.02, y: p.y, z: p.z })); // whole hand shifts slightly = wrist moves
    GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
  }
  assertEqual(GestureFSM.state, 'ACTIVE_PAN');
  assert(calls.translate.length >= 1, 'viewerControls.translate should have been called at least once');
});

const SHAKA_CURLS = { thumb: 1, index: 0, middle: 0, ring: 0, pinky: 1 };
// Runs a jitter sequence (small alternating-sign wrist shifts, simulating
// hand tremor while trying to hold a pan pose steady) through the real
// pipeline, with panSmoothingAlpha temporarily overridden, returning the
// actually-applied translate() dx values.
function panJitterRun(alpha, jitters){
  resetFSM();
  const savedAlpha = GestureConfig.thresholds.panSmoothingAlpha;
  GestureConfig.thresholds.panSmoothingAlpha = alpha;
  try{
    const calls = attachMockViewer();
    let hand = makeSyntheticHand({ curls: SHAKA_CURLS });
    GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
    GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
    const dxs = [];
    for(const j of jitters){
      hand = hand.map((p) => ({ x: p.x + j, y: p.y, z: p.z }));
      GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
      if(calls.translate.length) dxs.push(calls.translate[calls.translate.length - 1][0]);
    }
    return dxs;
  }finally{
    GestureConfig.thresholds.panSmoothingAlpha = savedAlpha;
  }
}

test('panSmoothingAlpha meaningfully reduces frame-to-frame variance in applied translate() deltas (hand-tremor mitigation)', () => {
  const jitters = [0.01, -0.008, 0.009, -0.011, 0.007, -0.009, 0.01, -0.006, 0.008, -0.01];
  const smoothed = panJitterRun(0.7, jitters);
  const unsmoothed = panJitterRun(0, jitters);
  assert(smoothed.length > 0 && unsmoothed.length > 0, 'both runs should have produced translate calls');
  const smoothedStdDev = stdDev(smoothed), unsmoothedStdDev = stdDev(unsmoothed);
  assert(smoothedStdDev < unsmoothedStdDev * 0.7, `smoothing should meaningfully reduce frame-to-frame variance (smoothed stddev=${smoothedStdDev.toFixed(4)}, unsmoothed stddev=${unsmoothedStdDev.toFixed(4)})`);
});

test('pan smoothing does not introduce a slow ramp-up at the start of a gesture (first frame snaps to the real value)', () => {
  resetFSM();
  const calls = attachMockViewer();
  let hand = makeSyntheticHand({ curls: SHAKA_CURLS });
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand)); // IDLE -> ARMED_PAN
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand)); // ARMED_PAN -> ACTIVE_PAN
  hand = hand.map((p) => ({ x: p.x + 0.02, y: p.y, z: p.z }));
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand)); // establishes _prevWrist2D, no translate yet
  hand = hand.map((p) => ({ x: p.x + 0.02, y: p.y, z: p.z }));
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand)); // first real delta - should NOT be damped toward zero
  assert(calls.translate.length >= 1, 'should have produced a translate call on the first real delta');
  const firstDx = Math.abs(calls.translate[0][0]);
  hand = hand.map((p) => ({ x: p.x + 0.02, y: p.y, z: p.z }));
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
  const secondDx = Math.abs(calls.translate[calls.translate.length - 1][0]);
  assertApprox(firstDx, secondDx, secondDx * 0.3, `the first real pan frame (dx=${firstDx}) should already be close to steady-state (dx=${secondDx}), not artificially small from a zero-start ramp-up`);
});

test('pan dead zone (minPanDeltaPerFrame) suppresses sub-threshold residual jitter entirely', () => {
  resetFSM();
  const calls = attachMockViewer();
  let hand = makeSyntheticHand({ curls: SHAKA_CURLS });
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand)); // establishes _prevWrist2D
  hand = hand.map((p) => ({ x: p.x + 0.0000001, y: p.y, z: p.z })); // imperceptibly tiny movement
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
  assertEqual(calls.translate.length, 0, 'a pan delta this small should be treated as noise and never reach viewerControls.translate()');
});

test('InteractionLayer clamps a single spurious/huge pan delta instead of applying it as one jarring jump', () => {
  resetFSM();
  const calls = attachMockViewer();
  let hand = makeSyntheticHand({ curls: SHAKA_CURLS });
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand)); // establishes _prevWrist2D
  // Held for several frames so the Temporal Filtering layer's deliberate
  // damping of sudden single-frame jumps has time to converge first (same
  // pattern as the analogous rotate/zoom clamp tests).
  hand = hand.map((p) => ({ x: p.x + 5, y: p.y, z: p.z })); // a huge, spurious jump
  let lastDx;
  for(let i = 0; i < 10; i++){
    GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
    if(calls.translate.length) lastDx = Math.abs(calls.translate[calls.translate.length - 1][0]);
  }
  assert(lastDx !== undefined, 'the huge-delta frames should eventually produce a translate call (clamped, not dropped)');
  assert(lastDx <= GestureConfig.thresholds.maxPanDeltaPerFrame + 1e-9, `dx ${lastDx} should be clamped to maxPanDeltaPerFrame (${GestureConfig.thresholds.maxPanDeltaPerFrame})`);
});

test('panMaxSpeedPerSec ignores a fast wrist flick (reposition, not deliberate panning)', () => {
  resetFSM();
  const calls = attachMockViewer();
  let hand = makeSyntheticHand({ curls: SHAKA_CURLS });
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand)); // establishes _prevWrist2D
  // A single-frame jump this large produces a filtered-wrist speed far past
  // panMaxSpeedPerSec (2.5 raw units/sec, measured post-LandmarkFilter) - the
  // user's "if user move hands fastly, dont consider it" case. Note the
  // LandmarkFilter's own smoothing means small jumps (e.g. 0.2) don't
  // actually reach gate-tripping speed on the very first frame - this
  // magnitude was picked empirically against the real filtered signal, not
  // the raw jump size alone.
  hand = hand.map((p) => ({ x: p.x + 1.0, y: p.y, z: p.z }));
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
  assertEqual(calls.translate.length, 0, 'a wrist movement this fast should be treated as a reposition/flick and never reach viewerControls.translate()');
});

test('after a fast flick is gated, _prevWrist2D still tracks the real (filtered) hand position (no stale catch-up baseline)', () => {
  resetFSM();
  attachMockViewer();
  let hand = makeSyntheticHand({ curls: SHAKA_CURLS });
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand)); // establishes _prevWrist2D
  hand = hand.map((p) => ({ x: p.x + 1.0, y: p.y, z: p.z })); // fast flick, gated
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
  // Pan has no bounded-range anchor to reset the way zoom does (see
  // panMaxSpeedPerSec's config comment) - instead, _prevWrist2D must still
  // advance to wherever the (filtered) hand actually ended up during the
  // gated frame, so the next frame's delta is computed fresh from there
  // rather than jumping to "catch up" the whole ignored flick distance once
  // speed drops back down.
  assertEqual(InteractionLayer._prevWrist2D[0], InteractionLayer._currentWrist2D[0], '_prevWrist2D should be updated to the current filtered position even though the pan itself was gated');
});

test('holding PINCH for several frames calls viewerControls.distance() (ratio-to-anchor model, never the old delta-based zoom())', () => {
  resetFSM();
  const calls = attachMockViewer();
  // Regenerated each iteration (not one frame object reused) so the mock
  // clock genuinely advances between calls, same as real camera frames -
  // reusing a single frozen timestamp makes dt collapse toward zero in the
  // zoom speed-gate math, which misreads even a tiny pinchDist settle (from
  // the anchor floor to the true touching value) as an absurd speed spike.
  for(let i = 0; i < 4; i++){
    GesturePipeline._onFrame(mockFrame({ thumb: 1, index: 1, middle: 1, ring: 1, pinky: 1 }, /* pinchClosed */ true));
  }
  assertEqual(GestureFSM.state, 'ACTIVE_ZOOM');
  assert(calls.distance.length >= 1, 'viewerControls.distance() should have been called at least once');
});

console.log('\n=== Zoom: ratio-to-anchor model (NOT frame-to-frame delta accumulation) ===');
// Builds a hand with thumb-tip positioned so pinchDist (thumb-tip/index-tip
// distance normalized by palm width) comes out to ~exactly `target` - lets
// tests exercise a real in-between separation, not just the "touching" (0)
// pinchClosed shortcut makeSyntheticHand otherwise provides. This maps 1:1
// because canonicalize's scale-normalization divides both the thumb-index
// offset and palmWidth by the same factor, so it cancels out.
function handWithPinch(curls, target){
  const hand = makeSyntheticHand({ curls });
  const indexTip = hand[8];
  const RAW_PALM_WIDTH = 0.45; // |FINGER_X.pinky - FINGER_X.index| in synthetic_hand.js
  hand[4] = { x: indexTip.x + target * RAW_PALM_WIDTH, y: indexTip.y, z: indexTip.z };
  return hand;
}
const OPEN_CURLS = { thumb: 1, index: 1, middle: 1, ring: 1, pinky: 1 };
// The gesture the user actually described: thumb and index BOTH extended
// (spread apart, not yet touching) with the other three fingers folded down -
// arms PINCH via the curl-pattern path (not the tight-touch distance path),
// so the gesture starts in MediaPipe's reliable tracking zone (thumb/index
// clearly separated, not occluding each other) rather than requiring the
// tight, occlusion-prone touch just to begin.
const FOLDED_PINCH_CURLS = { thumb: 1, index: 1, middle: 0, ring: 0, pinky: 0 };

// handWithPinch() only moves the thumb TIP, leaving pip/dip behind - fine for
// the tight-touch path (unconditional on curl state), but it corrupts the
// thumb's OWN curlRatio (an artificial bend appears at the last joint),
// which breaks the curl-pattern path's `isExt('thumb')` check. This rebuilds
// the whole thumb chain as a straight line from mcp to the target tip
// position, so curlRatio genuinely reads as extended - needed for any test
// exercising the "spread, others folded" arm path specifically.
function handWithSpreadPinch(otherCurls, target){
  const hand = makeSyntheticHand({ curls: { ...otherCurls, thumb: 1, index: 1 } });
  const indexTip = hand[8];
  const RAW_PALM_WIDTH = 0.45;
  const thumbMcp = hand[1];
  const targetTip = { x: indexTip.x + target * RAW_PALM_WIDTH, y: indexTip.y, z: indexTip.z };
  for(let i = 1; i <= 3; i++){
    hand[1 + i] = {
      x: thumbMcp.x + (targetTip.x - thumbMcp.x) * (i / 3),
      y: thumbMcp.y + (targetTip.y - thumbMcp.y) * (i / 3),
      z: thumbMcp.z + (targetTip.z - thumbMcp.z) * (i / 3),
    };
  }
  return hand;
}

test('the exact user-described gesture: start with thumb+index spread and others folded (arms PINCH), then close thumb+index together -> continuous zoom OUT the whole way', () => {
  resetFSM();
  const calls = attachMockViewer(-10);
  // Start point: thumb and index expanded (spread), other three folded.
  let hand = handWithSpreadPinch(FOLDED_PINCH_CURLS, 1.0);
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand)); // IDLE -> ARMED_ZOOM
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand)); // ARMED_ZOOM -> ACTIVE_ZOOM
  assertEqual(GestureFSM.state, 'ACTIVE_ZOOM', 'starting spread with others folded should arm zoom via the curl-pattern path');

  // End point: thumb and index progressively approaching each other, others
  // still folded the whole time - curl pattern never changes, so the FSM
  // should never falsely release mid-motion. Gradual, small per-frame steps
  // (not one big jump) - this is real, deliberate, continuous hand motion,
  // and it also has to stay under the zoomMaxSpeedPerSec gate the same way
  // real hand motion would (a big single-frame jump would misread as a
  // "reposition" and get ignored, same as the reverse case this feature
  // exists to fix).
  let prevZ = -10;
  let stepsSinceCheckpoint = 0;
  for(let target = 1.0; target > 0.15; target -= 0.03){
    hand = handWithSpreadPinch(FOLDED_PINCH_CURLS, target);
    GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
    assertEqual(GestureFSM.state, 'ACTIVE_ZOOM', `should still be zooming while closing toward ${target.toFixed(2)} (others still folded)`);
    if(++stepsSinceCheckpoint >= 5){
      stepsSinceCheckpoint = 0;
      const z = calls.distance[calls.distance.length - 1];
      assert(z < prevZ, `closing further (toward pinchDist=${target.toFixed(2)}) should have zoomed out more than the last checkpoint (z=${z} should be < prevZ=${prevZ})`);
      prevZ = z;
    }
  }
});

test('a normal, fully open palm is never misclassified as PINCH (regression guard - a looser arm threshold was tried and reverted specifically because it broke this)', () => {
  const hand = makeSyntheticHand({ curls: OPEN_CURLS }); // unmodified natural geometry, no pinch construction
  const features = GestureNormalization.extractFeatures(hand, 'Right');
  const r = StaticPoseClassifier.classify(features);
  assertEqual(r.pose, 'OPEN_PALM', `a normal open palm (natural pinchDist=${features.pinchDist.toFixed(3)}) must classify as OPEN_PALM, not PINCH`);
});

test('a normal closed fist is never misclassified as PINCH (regression guard - the same reverted looser threshold also broke this)', () => {
  const hand = makeSyntheticHand({ curls: { thumb: 0, index: 0, middle: 0, ring: 0, pinky: 0 } });
  const features = GestureNormalization.extractFeatures(hand, 'Right');
  const r = StaticPoseClassifier.classify(features);
  assertEqual(r.pose, null, `a normal fist (natural pinchDist=${features.pinchDist.toFixed(3)}) must never classify as PINCH (it's intentionally unrecognized now - PAN moved to SHAKA)`);
});

test('unfolding the other three fingers (curl pattern breaks) releases the zoom gesture', () => {
  resetFSM();
  attachMockViewer();
  let hand = handWithSpreadPinch(FOLDED_PINCH_CURLS, 0.6);
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
  assertEqual(GestureFSM.state, 'ACTIVE_ZOOM');
  // Open the whole hand (others no longer folded) - the curl pattern that
  // armed this gesture no longer holds, so it should release like any other
  // gesture whose trigger condition stops matching.
  hand = handWithSpreadPinch(OPEN_CURLS, 0.6);
  let releasedAt = -1;
  for(let i = 0; i < 15; i++){
    GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
    if(GestureFSM.state === 'COOLDOWN'){ releasedAt = i; break; }
  }
  assertEqual(GestureFSM.state, 'COOLDOWN', 'unfolding the other three fingers should release zoom within a few frames');
  assert(releasedAt >= 0, 'should have observed the release transition');
});

test('thumb-index curl-pattern PINCH (spread, others folded) is recognized by the classifier directly', () => {
  const hand = makeSyntheticHand({ curls: FOLDED_PINCH_CURLS });
  const features = GestureNormalization.extractFeatures(hand, 'Right');
  const r = StaticPoseClassifier.classify(features);
  assertEqual(r.pose, 'PINCH', `thumb+index extended with others folded (pinchDist=${features.pinchDist.toFixed(3)}, well above pinchThresh) should still classify as PINCH via the curl-pattern path`);
});

function gradualZoomSteps(calls, fromTarget, toTarget, step){
  let last;
  for(let t = fromTarget; (step < 0 ? t > toTarget : t < toTarget); t += step){
    const hand = handWithSpreadPinch(FOLDED_PINCH_CURLS, t);
    GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
    if(calls.distance.length) last = calls.distance[calls.distance.length - 1];
  }
  return last;
}

test('the actual reported problem: repeatedly zoom out via close -> quick reset -> close again, without the quick reset undoing progress', () => {
  resetFSM();
  const calls = attachMockViewer(-10);
  let hand = handWithSpreadPinch(FOLDED_PINCH_CURLS, 0.9);
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand)); // IDLE -> ARMED_ZOOM
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand)); // ARMED_ZOOM -> ACTIVE_ZOOM
  assertEqual(GestureFSM.state, 'ACTIVE_ZOOM');

  // First deliberate close: zoom out for real.
  const zAfterFirstClose = gradualZoomSteps(calls, 0.9, 0.25, -0.03);
  assert(zAfterFirstClose < -10, `first close should have zoomed out (z=${zAfterFirstClose} should be < anchor -10)`);
  const distanceCallsBeforeReset = calls.distance.length;

  // Quick reset: re-expand thumb+index in ONE frame (fast - simulates the
  // user's described workaround of snapping back open to get more zoom-out
  // range). Others stay folded throughout, so the curl pattern never
  // releases - this is exactly the motion that used to read as "zoom in"
  // and cancel the progress just made.
  hand = handWithSpreadPinch(FOLDED_PINCH_CURLS, 0.9);
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
  assertEqual(GestureFSM.state, 'ACTIVE_ZOOM', 'the quick reset must not release the gesture');
  assertEqual(calls.distance.length, distanceCallsBeforeReset, 'a too-fast reposition must be ignored entirely - no viewer update, and certainly no "zoom in" jump back toward the anchor');

  // Second deliberate close, starting fresh from wherever the hand actually
  // is now (re-anchored after the fast reset) - this should push the zoom
  // OUT even further than the first close achieved, proving the reset let
  // the user continue rather than undoing their progress.
  const zAfterSecondClose = gradualZoomSteps(calls, 0.9, 0.25, -0.03);
  assert(zAfterSecondClose < zAfterFirstClose, `the second close (after the reset) should zoom out further than the first (z=${zAfterSecondClose} should be < ${zAfterFirstClose})`);
});

test('beginZoom() captures a fixed anchor (pinchDist + raw camera Z) exactly once, not re-read every frame', () => {
  resetFSM();
  const calls = attachMockViewer(-20); // starting camera Z = -20 (negative, per the real NGL convention)
  let hand = handWithPinch(OPEN_CURLS, 0.1);
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand)); // IDLE -> ARMED_ZOOM
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand)); // ARMED_ZOOM -> ACTIVE_ZOOM (beginZoom captures anchor here)
  assertEqual(InteractionLayer._zoomAnchorDistance, -20, 'anchor camera Z should be captured from getCameraZ() at arm time');
  assertApprox(InteractionLayer._zoomAnchorPinch, 0.1, 1e-6, 'anchor pinch distance should be captured at arm time');
});

test('spreading fingers apart (pinchDist increasing past the anchor) moves camera Z toward zero -> zoom IN', () => {
  resetFSM();
  const calls = attachMockViewer(-10);
  let hand = handWithPinch(OPEN_CURLS, 0.1);
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
  hand = handWithPinch(OPEN_CURLS, 0.2); // spread to double the anchor distance
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
  assert(calls.distance.length >= 1, 'viewerControls.distance() should have been called');
  assert(calls.zoom.length === 0, 'the old delta-based zoom() must never be called');
  const target = calls.distance[calls.distance.length - 1];
  // Camera Z is negative (camera behind the origin); zoom IN means moving
  // toward the origin, i.e. LESS negative / numerically GREATER than the anchor.
  assert(target > -10, `spreading (ratio>1) should move camera Z toward zero (numerically greater than the anchor -10) for zoom-in - got ${target}`);
  assert(InteractionLayer._lastZoomDelta > 0, 'debug readout should be positive (zoomed in) when spreading');
});

test('bringing thumb and index closer together (pinchDist decreasing below the anchor) moves camera Z away from zero -> zoom OUT', () => {
  resetFSM();
  const calls = attachMockViewer(-10);
  // Arm from a MODERATE (not maximally-tight) pinch so there's real room to
  // close further - this is exactly the user-reported scenario: thumb and
  // index getting closer together, pinch-like, should zoom out.
  let hand = handWithPinch(OPEN_CURLS, 0.3);
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
  hand = handWithPinch(OPEN_CURLS, 0.15); // close further, toward touching
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
  assert(calls.distance.length >= 1, 'viewerControls.distance() should have been called');
  assert(calls.zoom.length === 0, 'the old delta-based zoom() must never be called');
  const target = calls.distance[calls.distance.length - 1];
  // zoom OUT means moving away from the origin, i.e. MORE negative /
  // numerically SMALLER than the anchor.
  assert(target < -10, `closing further (ratio<1) should move camera Z away from zero (numerically less than the anchor -10) for zoom-out - got ${target}`);
  assert(InteractionLayer._lastZoomDelta < 0, 'debug readout should be negative (zoomed out) when closing further');
});

test('ratio is clamped to [minZoomRatio, maxZoomRatio] so sustained spreading cannot send the camera to an absurd distance', () => {
  resetFSM();
  const calls = attachMockViewer(-10);
  const T = GestureConfig.thresholds;
  // A small anchor so a moderate absolute pinchDist produces a ratio well
  // past maxZoomRatio without needing an implausibly large spread.
  let hand = handWithPinch(OPEN_CURLS, 0.05);
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
  // Gradually spread well past maxZoomRatio (0.05 * 4 = 0.2) using small,
  // realistic per-frame steps - a real deliberate motion, not one big jump
  // (which the zoom speed gate would treat as a reposition and ignore).
  let target;
  for(let d = 0.05; d <= 0.4; d += 0.02){
    hand = handWithPinch(OPEN_CURLS, d);
    GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
    target = calls.distance[calls.distance.length - 1];
  }
  assertEqual(GestureFSM.state, 'ACTIVE_ZOOM', 'precondition: should still be active throughout');
  const expectedClampedTarget = -10 / Math.pow(T.maxZoomRatio, T.zoomRatioExponent);
  assertApprox(target, expectedClampedTarget, Math.abs(expectedClampedTarget) * 0.15, `target Z should clamp at maxZoomRatio (got ${target}, expected ~${expectedClampedTarget})`);
});

test('the self-correcting property: one noisy frame does not permanently offset the zoom - a return to the anchor value returns the camera to the anchor distance', () => {
  // This is the core advantage of ratio-to-anchor over delta-accumulation
  // (confirmed via research on iOS/Android pinch gesture implementations):
  // a bad frame's error doesn't compound into a permanent drift, because
  // every frame recomputes fresh from the SAME fixed anchor rather than
  // building on the previous frame's already-computed output.
  resetFSM();
  const calls = attachMockViewer(-10);
  let hand = handWithPinch(OPEN_CURLS, 0.3);
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
  // Simulate a burst of noisy/spurious readings (e.g. tracking degradation
  // from finger occlusion), then a return to the original anchor value.
  for(const noisy of [0.5, 0.1, 0.6, 0.2]){
    hand = handWithPinch(OPEN_CURLS, noisy);
    GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
  }
  // Hold at the anchor value for several frames so the Temporal Filtering
  // layer (OneEuroFilter) fully converges - it deliberately damps sudden
  // jumps (that's what makes rotation/pan feel smooth), so the FILTERED
  // pinchDist takes a few frames to settle back to 0.3 after the noisy burst.
  hand = handWithPinch(OPEN_CURLS, 0.3);
  let target;
  for(let i = 0; i < 10; i++){
    GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
    target = calls.distance[calls.distance.length - 1];
  }
  assertApprox(target, -10, 0.5, `returning pinchDist to the anchor value should return the camera to (approximately) the anchor Z (-10), not a value drifted by the preceding noisy frames - got ${target}`);
});

test('zoomRatioExponent/minZoomRatio/maxZoomRatio are configured sensibly', () => {
  const T = GestureConfig.thresholds;
  assert(T.minZoomRatio > 0 && T.minZoomRatio < 1, 'minZoomRatio should allow closing below the anchor but never reach/cross zero');
  assert(T.maxZoomRatio > 1, 'maxZoomRatio should allow spreading above the anchor');
  assert(T.zoomRatioExponent >= 1, 'zoomRatioExponent should amplify (not dampen) the ratio, to compensate for the limited physical closing range');
});

test('a left hand drives the same rotate wiring as a right hand (mirrored normalization does not break interaction)', () => {
  resetFSM();
  const calls = attachMockViewer();
  let hand = makeSyntheticHand({ curls: { thumb: 1, index: 1, middle: 1, ring: 1, pinky: 1 } });
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand, 'Left'));
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand, 'Left'));
  assertEqual(GestureFSM.state, 'ACTIVE_ROTATE');
  for(let i = 0; i < 3; i++){
    hand = rotateHand(hand, [0, 1, 0], 3 * Math.PI / 180);
    GesturePipeline._onFrame(mockFrameFromLandmarks(hand, 'Left'));
  }
  assert(calls.spin.length >= 1, 'left-hand open palm should also drive viewerControls.spin');
});

test('no hand detected mid-gesture ends the gesture cleanly instead of leaving the viewer stuck mid-transform', () => {
  resetFSM();
  attachMockViewer();
  const frame = mockFrame({ thumb: 1, index: 0, middle: 0, ring: 0, pinky: 1 });
  GesturePipeline._onFrame(frame); GesturePipeline._onFrame(frame);
  assertEqual(GestureFSM.state, 'ACTIVE_PAN');
  GesturePipeline._onFrame({ landmarks: [], handedness: [] });
  assertEqual(GestureFSM.state, 'COOLDOWN', 'losing hand tracking mid-gesture should fall back to COOLDOWN, not stay stuck ACTIVE');
});

test('GesturePipeline skips a degenerate-basis frame entirely (confidence-gated freeze, not a false release)', () => {
  resetFSM();
  const calls = attachMockViewer();
  const goodHand = makeSyntheticHand({ curls: { thumb: 1, index: 1, middle: 1, ring: 1, pinky: 1 } });
  GesturePipeline._onFrame(mockFrameFromLandmarks(goodHand));
  GesturePipeline._onFrame(mockFrameFromLandmarks(goodHand));
  assertEqual(GestureFSM.state, 'ACTIVE_ROTATE');
  const spinsBefore = calls.spin.length;

  const badHand = goodHand.map((p) => ({ ...p }));
  badHand[5] = { x: 0, y: 0.3, z: 0 }; // collapse the basis, same trick as the canonicalize-level test above
  GesturePipeline._onFrame(mockFrameFromLandmarks(badHand));
  assertEqual(GestureFSM.state, 'ACTIVE_ROTATE', 'a single degenerate frame must not force a false release into COOLDOWN');
  assertEqual(calls.spin.length, spinsBefore, 'a degenerate frame must not apply any rotation to the viewer');

  // And a subsequent good frame should resume normally (this wasn't a
  // one-way lockup - the pipeline just held state through the bad frame).
  GesturePipeline._onFrame(mockFrameFromLandmarks(goodHand));
  assertEqual(GestureFSM.state, 'ACTIVE_ROTATE');
});

test('InteractionLayer clamps a single spurious/huge rotation delta instead of applying it as one jarring jump', () => {
  resetFSM();
  const calls = attachMockViewer();
  const openPalm = { thumb: 1, index: 1, middle: 1, ring: 1, pinky: 1 };
  let hand = makeSyntheticHand({ curls: openPalm });
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand)); // IDLE -> ARMED_ROTATE
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand)); // ARMED_ROTATE -> ACTIVE_ROTATE
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand)); // establishes _prevBasis, no spin yet
  // Simulate a single bad/spurious detection: a huge 170-degree jump in one frame.
  hand = rotateHand(hand, [0, 1, 0], 170 * Math.PI / 180);
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
  assert(calls.spin.length >= 1, 'the huge-delta frame should still produce a spin call (clamped, not dropped)');
  const lastAngle = Math.abs(calls.spin[calls.spin.length - 1].angle);
  assert(lastAngle <= GestureConfig.thresholds.maxRotateAnglePerFrame + 1e-9, `angle ${lastAngle} should be clamped to maxRotateAnglePerFrame (${GestureConfig.thresholds.maxRotateAnglePerFrame})`);
});

function stdDev(arr){
  const mean = arr.reduce((a, b) => a + b, 0) / arr.length;
  const variance = arr.reduce((a, b) => a + (b - mean) ** 2, 0) / arr.length;
  return Math.sqrt(variance);
}
// Runs the same small, alternating-sign jitter sequence (simulating hand
// tremor while trying to hold a rotate pose steady - not a deliberate
// rotation) through the real pipeline, with rotateSmoothingAlpha temporarily
// overridden, and returns the actually-applied spin() angles.
function rotateJitterRun(alpha, jitters){
  resetFSM();
  const savedAlpha = GestureConfig.thresholds.rotateSmoothingAlpha;
  GestureConfig.thresholds.rotateSmoothingAlpha = alpha;
  try{
    const calls = attachMockViewer();
    let hand = makeSyntheticHand({ curls: { thumb: 1, index: 1, middle: 1, ring: 1, pinky: 1 } });
    GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
    GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
    const angles = [];
    for(const j of jitters){
      hand = rotateHand(hand, [0, 1, 0], j);
      GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
      if(calls.spin.length) angles.push(calls.spin[calls.spin.length - 1].angle);
    }
    return angles;
  }finally{
    GestureConfig.thresholds.rotateSmoothingAlpha = savedAlpha;
  }
}

test('rotateSmoothingAlpha meaningfully reduces frame-to-frame variance in applied spin() angles (hand-tremor mitigation)', () => {
  // Small, sign-alternating rotations around a roughly-fixed orientation -
  // this is what tremor looks like (a hand trying to hold still, not
  // deliberately rotating): frame-to-frame jitter with no consistent net
  // direction. Landmark-level filtering alone doesn't fully catch this,
  // because the amplified (angle * sensitivity.rotate) OUTPUT is what
  // actually shows as shake, not just the raw input.
  const jitters = [0.02, -0.015, 0.018, -0.022, 0.012, -0.017, 0.02, -0.01, 0.015, -0.019];
  const smoothed = rotateJitterRun(0.7, jitters); // real configured alpha
  const unsmoothed = rotateJitterRun(0, jitters);  // alpha=0 disables smoothing (EMA always snaps to the raw value)
  assert(smoothed.length > 0 && unsmoothed.length > 0, 'both runs should have produced spin calls');
  const smoothedStdDev = stdDev(smoothed), unsmoothedStdDev = stdDev(unsmoothed);
  assert(smoothedStdDev < unsmoothedStdDev * 0.7, `smoothing should meaningfully reduce frame-to-frame variance (smoothed stddev=${smoothedStdDev.toFixed(4)}, unsmoothed stddev=${unsmoothedStdDev.toFixed(4)})`);
});

test('rotation smoothing does not introduce a slow ramp-up at the start of a gesture (first frame snaps to the real value)', () => {
  resetFSM();
  const calls = attachMockViewer();
  let hand = makeSyntheticHand({ curls: { thumb: 1, index: 1, middle: 1, ring: 1, pinky: 1 } });
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand)); // IDLE -> ARMED_ROTATE
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand)); // ARMED_ROTATE -> ACTIVE_ROTATE
  // A single, real, deliberate rotation step right after activating.
  hand = rotateHand(hand, [0, 1, 0], 5 * Math.PI / 180);
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand)); // establishes _prevBasis, no spin yet (first-ever delta)
  hand = rotateHand(hand, [0, 1, 0], 5 * Math.PI / 180);
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand)); // first REAL delta - should NOT be damped toward zero
  assert(calls.spin.length >= 1, 'should have produced a spin call on the first real delta');
  const firstAngle = Math.abs(calls.spin[0].angle);
  hand = rotateHand(hand, [0, 1, 0], 5 * Math.PI / 180);
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
  const secondAngle = Math.abs(calls.spin[calls.spin.length - 1].angle);
  // If the EMA wrongly started from zero (a "ramp up"), firstAngle would be
  // much smaller than secondAngle for this constant-rate rotation. They
  // should instead be comparable from the very first real frame.
  assertApprox(firstAngle, secondAngle, secondAngle * 0.3, `the first real rotation frame (angle=${firstAngle}) should already be close to steady-state (angle=${secondAngle}), not artificially small from a zero-start ramp-up`);
});

test('rotation dead zone (minRotateAnglePerFrame) suppresses sub-threshold residual jitter entirely', () => {
  resetFSM();
  const calls = attachMockViewer();
  let hand = makeSyntheticHand({ curls: { thumb: 1, index: 1, middle: 1, ring: 1, pinky: 1 } });
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand)); // establishes _prevBasis
  // An imperceptibly tiny rotation, well under the dead zone even after
  // sensitivity scaling.
  hand = rotateHand(hand, [0, 1, 0], 0.00001);
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
  assertEqual(calls.spin.length, 0, 'a rotation this small should be treated as noise and never reach viewerControls.spin()');
});

console.log('\n=== POINTER: real OS mouse cursor via CursorBridge (peace-sign move + ring-lift click) ===');
const PEACE_CURLS = { thumb: 0, index: 1, middle: 1, ring: 0, pinky: 0 };

// CursorBridge.sendMove/sendClick are the mocked external boundary here (a
// WebSocket -> backend pynput call in production) - same "mock the boundary,
// test the real logic" pattern attachMockViewer() uses for the NGL viewer.
// Returns arrays that fill up as InteractionLayer calls them.
function spyOnCursorBridge(){
  const moveCalls = [];
  const clickCalls = [];
  CursorBridge.sendMove = (x, y) => moveCalls.push([x, y]);
  CursorBridge.sendClick = () => clickCalls.push(true);
  return { moveCalls, clickCalls };
}

test('_mapToNormalizedScreen mirrors X (physical-right movement moves the cursor right) and maps the central box (cursorRangeMargin) to [0,1], clamped', () => {
  resetFSM();
  const margin = GestureConfig.thresholds.cursorRangeMargin;
  const [cx, cy] = InteractionLayer._mapToNormalizedScreen(0.5, 0.5);
  assertApprox(cx, 0.5, 0.01, 'center of frame should map to horizontal center (0.5)');
  assertApprox(cy, 0.5, 0.01, 'center of frame should map to vertical center (0.5)');
  // Raw x near the frame's left edge is the user's PHYSICAL right (camera
  // and user face each other) - should map toward 1 (screen-right),
  // mirroring the #gdp-video-mirror preview and matching physical intuition.
  const [physicalRightX] = InteractionLayer._mapToNormalizedScreen(margin, 0.5);
  assertApprox(physicalRightX, 1, 0.01, 'the usable box left edge (user\'s physical right) should map toward 1 (screen RIGHT)');
  const [physicalLeftX] = InteractionLayer._mapToNormalizedScreen(1 - margin, 0.5);
  assertApprox(physicalLeftX, 0, 0.01, 'the usable box right edge (user\'s physical left) should map toward 0 (screen LEFT)');
  // Y is not mirrored - image-space and screen-space y both increase downward.
  const [, topY] = InteractionLayer._mapToNormalizedScreen(0.5, margin);
  assertApprox(topY, 0, 0.01, 'the usable box top edge should map toward 0 (screen top)');
  const [, bottomY] = InteractionLayer._mapToNormalizedScreen(0.5, 1 - margin);
  assertApprox(bottomY, 1, 0.01, 'the usable box bottom edge should map toward 1 (screen bottom)');
  // Beyond the usable box should clamp to [0,1], not extrapolate past it -
  // the backend would otherwise be asked to move off-screen.
  const [clampedX] = InteractionLayer._mapToNormalizedScreen(-5, 0.5);
  assertApprox(clampedX, 1, 0.01, 'raw values beyond the usable box should clamp to 1, not extrapolate past it');
});

test('holding the peace-sign pose (POINTER mode) streams moves to CursorBridge.sendMove', () => {
  resetFSM();
  const { moveCalls } = spyOnCursorBridge();
  let hand = makeSyntheticHand({ curls: PEACE_CURLS });
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand)); // IDLE -> POINTING (beginPointer)
  assertEqual(moveCalls.length, 0, 'the very first frame only arms POINTER mode, no move yet');
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
  assert(moveCalls.length >= 1, 'CursorBridge.sendMove should be called while holding the peace-sign pose');
  const [x, y] = moveCalls[moveCalls.length - 1];
  assert(x >= 0 && x <= 1 && y >= 0 && y <= 1, `sendMove should receive [0,1] fractions, got [${x}, ${y}]`);
});

test('cursor position does not ramp up from zero on the first frame of a POINTER gesture', () => {
  resetFSM();
  spyOnCursorBridge();
  let hand = makeSyntheticHand({ curls: PEACE_CURLS });
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand)); // IDLE -> POINTING
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand)); // first real cursor position
  const firstPos = InteractionLayer._cursorScreenPos.slice();
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand)); // held steady - should already be ~settled
  const secondPos = InteractionLayer._cursorScreenPos.slice();
  assertApprox(firstPos[0], secondPos[0], 0.02, 'the first real frame should already be close to the steady-state position, not artificially near zero from a ramp-up');
});

// The Temporal Filtering layer (LandmarkFilter/OneEuroFilter) smooths a
// sudden curl-target change over a few frames rather than snapping
// instantly - confirmed empirically: switching ring curl target takes ~3
// frames to cross extThresh (rising) or curlThresh (falling). Feed exactly
// this many frames whenever flipping ring state in a test, same reasoning as
// the "establishes _prevWrist2D"/"establishes _prevBasis" settle-frames
// already used throughout this suite for wrist/basis deltas.
const RING_SETTLE_FRAMES = 3;
function feedRing(baseCurls, ringValue, frames = RING_SETTLE_FRAMES){
  const hand = makeSyntheticHand({ curls: { ...baseCurls, ring: ringValue } });
  for(let i = 0; i < frames; i++) GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
  return hand;
}

test('extending the ring finger while in POINTER mode calls CursorBridge.sendClick exactly once per lift, not repeatedly while held', () => {
  resetFSM();
  const { clickCalls } = spyOnCursorBridge();
  let hand = makeSyntheticHand({ curls: PEACE_CURLS });
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand)); // IDLE -> POINTING
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
  assertEqual(clickCalls.length, 0, 'no click yet - ring is still curled');
  feedRing(PEACE_CURLS, 1); // lift the ring finger, let the filter settle past extThresh
  assertEqual(clickCalls.length, 1, 'extending the ring finger should call CursorBridge.sendClick exactly once');
  assertEqual(GestureFSM.state, 'POINTING', 'extending ring must not drop the pose out of POINTER mode (ring is unconstrained in the classifier)');
  feedRing(PEACE_CURLS, 1); // still held extended
  assertEqual(clickCalls.length, 1, 'holding the ring extended should not repeat-fire clicks');
});

test('a second click requires the ring finger to curl back down first (edge-triggered, hysteresis-gated), once pointerClickCooldownMs has also elapsed', () => {
  resetFSM();
  const { clickCalls } = spyOnCursorBridge();
  let hand = makeSyntheticHand({ curls: PEACE_CURLS });
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
  feedRing(PEACE_CURLS, 1); // click #1
  assertEqual(clickCalls.length, 1);
  // Curl back down (below curlThresh, the Schmitt-trigger's release point)
  // and hold long enough in total to also clear pointerClickCooldownMs
  // (300ms) before lifting again.
  feedRing(PEACE_CURLS, 0, 10); // ~330ms at 33ms/frame
  feedRing(PEACE_CURLS, 1); // click #2
  assertEqual(clickCalls.length, 2, 'curling the ring back down (past curlThresh) and re-extending after the cooldown should register as a second click');
});

test('pointerClickCooldownMs blocks a second click if the ring re-extends before the cooldown window elapses, even on a genuine curl-then-extend edge', () => {
  resetFSM();
  const { clickCalls } = spyOnCursorBridge();
  let hand = makeSyntheticHand({ curls: PEACE_CURLS });
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
  feedRing(PEACE_CURLS, 1); // click #1
  assertEqual(clickCalls.length, 1);
  // Genuinely crosses back below curlThresh (satisfying the Schmitt trigger)
  // and back above extThresh again, but the whole round trip is only ~6
  // frames (~200ms) - still under the 300ms cooldown.
  feedRing(PEACE_CURLS, 0);
  feedRing(PEACE_CURLS, 1);
  assertEqual(clickCalls.length, 1, 'a genuine curl-then-extend this soon after the last click should still be blocked by pointerClickCooldownMs');
});

test('releasing the peace-sign pose stops streaming moves/clicks to CursorBridge', () => {
  resetFSM();
  const { moveCalls, clickCalls } = spyOnCursorBridge();
  let hand = makeSyntheticHand({ curls: PEACE_CURLS });
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
  assert(moveCalls.length >= 1, 'precondition: moves should have been streamed while POINTER is active');
  moveCalls.length = 0; clickCalls.length = 0;
  GesturePipeline._onFrame({ landmarks: [], handedness: [] }); // hand leaves frame
  assertEqual(GestureFSM.state, 'COOLDOWN', 'losing the hand should end POINTER mode');
  GesturePipeline._onFrame({ landmarks: [], handedness: [] });
  assertEqual(moveCalls.length, 0, 'no further moves should be sent once POINTER mode has ended');
});

test('POINTER methods no-op safely with no WebSocket global (e.g. this Node test harness) - test() itself fails the case if this throws', () => {
  resetFSM();
  CursorBridge.connect(); // real implementation: `typeof WebSocket === 'undefined'` guard
  let hand = makeSyntheticHand({ curls: PEACE_CURLS });
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
  hand = makeSyntheticHand({ curls: { ...PEACE_CURLS, ring: 1 } });
  GesturePipeline._onFrame(mockFrameFromLandmarks(hand));
  assertEqual(GestureFSM.state, 'POINTING', 'the FSM should still track POINTER state even without a real WebSocket to actually move a cursor over');
});

console.log('\n=== HandDetection._loop() resilience (regression for the "points stuck" crash) ===');
test('a throwing listener does not stop other listeners, and the RAF loop still reschedules itself', () => {
  // This is the exact failure mode reported live: InteractionLayer.beginZoom()
  // called viewerControls.getCameraDistance(), which does not exist on the
  // actual loaded NGL build - the uncaught TypeError aborted _loop() before
  // it reached requestAnimationFrame() at the bottom, permanently freezing
  // hand tracking (the video kept playing regardless, since that's native
  // browser playback) with the last-drawn skeleton stuck on screen forever.
  // _loop() must now survive ANY listener throwing, always reschedule itself.
  const savedListeners = HandDetection._listeners;
  const savedLandmarker = HandDetection._landmarker;
  const savedVideo = HandDetection._video;
  const savedLastVideoTime = HandDetection._lastVideoTime;
  try{
    HandDetection._listeners = new Set();
    HandDetection._landmarker = { detectForVideo: () => ({ landmarks: [], worldLandmarks: [], handedness: [] }) };
    HandDetection._video = { paused: false, ended: false, currentTime: 1, videoWidth: 640, videoHeight: 480 };
    HandDetection._lastVideoTime = -1;
    let goodListenerCalls = 0;
    HandDetection.subscribe(() => { throw new Error('simulated bug in a listener (e.g. calling a viewer method that does not exist)'); });
    HandDetection.subscribe(() => { goodListenerCalls++; });
    const pendingBefore = raf.pendingCount();
    HandDetection._loop();
    assertEqual(goodListenerCalls, 1, 'a listener registered after a throwing one must still be called this same frame');
    assert(raf.pendingCount() > pendingBefore, '_loop() must still reschedule itself via requestAnimationFrame even though a listener threw');
  }finally{
    // stop() cancels the requestAnimationFrame this test's _loop() call
    // scheduled, so it doesn't leave a dangling entry in the shared fake raf
    // queue that would pollute pendingCount() assertions in later tests.
    HandDetection.stop();
    HandDetection._listeners = savedListeners;
    HandDetection._landmarker = savedLandmarker;
    HandDetection._video = savedVideo;
    HandDetection._lastVideoTime = savedLastVideoTime;
  }
});

console.log('\n=== RotationMomentum (inertial spin integrator, Step 6) ===');
test('seeding below the stop threshold does not activate the integrator', () => {
  resetFSM();
  const calls = attachMockViewer();
  RotationMomentum.seed([0.0001, 0, 0]);
  assertEqual(RotationMomentum.active, false, 'a near-zero velocity should not start coasting');
  assertEqual(calls.spin.length, 0, 'no spin call should fire for a velocity this small');
});
test('seeding a real velocity immediately applies one spin() (never .rotate()) and schedules the next frame', () => {
  resetFSM();
  const calls = attachMockViewer();
  RotationMomentum.seed([0, 0.2, 0]);
  assertEqual(RotationMomentum.active, true);
  assertEqual(calls.spin.length, 1, 'the seed frame itself should apply a rotation, not just queue one for later');
  assertEqual(calls.rotate.length, 0, 'momentum must use spin() (incremental), never rotate() (absolute)');
  assertApprox(calls.spin[0].angle, 0.2, 1e-9, 'spin angle should equal the seeded velocity magnitude directly (velocity IS axis*angle)');
  assertEqual(raf.pendingCount(), 1, 'the next momentum frame should be queued via requestAnimationFrame');
});
test('ticking decays the velocity each frame (continuousMode=false) until it self-stops', () => {
  resetFSM();
  attachMockViewer();
  RotationMomentum.seed([0, 0.2, 0]);
  let prevMag = V3.norm(RotationMomentum.velocity);
  let ticks = 0;
  while(RotationMomentum.active && ticks < 500){
    raf.tick();
    ticks++;
    if(!RotationMomentum.active) break;
    const mag = V3.norm(RotationMomentum.velocity);
    assert(mag < prevMag, `velocity magnitude should strictly decrease each frame while damping (tick ${ticks}: ${mag} vs prev ${prevMag})`);
    prevMag = mag;
  }
  assert(ticks > 0 && ticks < 500, `expected the integrator to decay to a stop within a bounded number of frames (took ${ticks})`);
  assertEqual(RotationMomentum.active, false, 'integrator should have stopped itself once below threshold');
  assertEqual(raf.pendingCount(), 0, 'no dangling scheduled frame after self-stop');
});
test('continuousMode disables damping - velocity stays constant until stop() is called explicitly', () => {
  resetFSM();
  attachMockViewer();
  RotationMomentum.setContinuous(true);
  RotationMomentum.seed([0, 0.05, 0]);
  const startMag = V3.norm(RotationMomentum.velocity);
  for(let i = 0; i < 50; i++) raf.tick();
  assertEqual(RotationMomentum.active, true, 'continuous mode should never self-stop from decay');
  assertApprox(V3.norm(RotationMomentum.velocity), startMag, 1e-9, 'velocity must not decay in continuous mode');
  RotationMomentum.stop();
  assertEqual(RotationMomentum.active, false, 'the explicit stop-motion command must still work in continuous mode');
  assertEqual(raf.pendingCount(), 0);
});
test('stop() (the "stop motion" command) immediately zeroes velocity and cancels the pending frame', () => {
  resetFSM();
  attachMockViewer();
  RotationMomentum.seed([0.1, 0, 0]);
  RotationMomentum.stop();
  assertEqual(RotationMomentum.active, false);
  assertEqual(V3.norm(RotationMomentum.velocity), 0);
  assertEqual(raf.pendingCount(), 0, 'stop() must cancel the in-flight requestAnimationFrame, not just flag inactive');
});
test('grabbing a new gesture (beginRotate/beginPan/beginZoom) cancels residual momentum so modes never fight', () => {
  resetFSM(); attachMockViewer();
  RotationMomentum.seed([0, 0.1, 0]);
  InteractionLayer.beginRotate();
  assertEqual(RotationMomentum.active, false, 'beginRotate should stop momentum before taking over rotation itself');

  resetFSM(); attachMockViewer();
  RotationMomentum.seed([0, 0.1, 0]);
  InteractionLayer.beginPan();
  assertEqual(RotationMomentum.active, false, 'beginPan should stop residual spin momentum');

  resetFSM(); attachMockViewer();
  RotationMomentum.seed([0, 0.1, 0]);
  InteractionLayer.beginZoom();
  assertEqual(RotationMomentum.active, false, 'beginZoom should stop residual spin momentum');
});

console.log('\n=== End-to-end: releasing an active rotate seeds momentum that keeps spinning the viewer ===');
const frameFromHand = mockFrameFromLandmarks;
test('a real flick (rotating hand across several ACTIVE_ROTATE frames) keeps calling spin() via momentum after the hand releases', () => {
  resetFSM();
  const calls = attachMockViewer();
  const openPalm = { thumb: 1, index: 1, middle: 1, ring: 1, pinky: 1 };
  let hand = require('./synthetic_hand').makeSyntheticHand({ curls: openPalm });

  // Frames 1-2 just arm/activate rotate (per the FSM trace: IDLE->ARMED->ACTIVE
  // takes 2 steps before the first real updateRotate() call happens).
  GesturePipeline._onFrame(frameFromHand(hand));
  GesturePipeline._onFrame(frameFromHand(hand));
  assertEqual(GestureFSM.state, 'ACTIVE_ROTATE');

  // Now actually rotate the hand frame-to-frame to build up a real, non-zero
  // angular-velocity estimate (a static hand has zero velocity by construction).
  for(let i = 0; i < 6; i++){
    hand = rotateHand(hand, [0, 1, 0], 4 * Math.PI / 180);
    GesturePipeline._onFrame(frameFromHand(hand));
  }
  assertEqual(GestureFSM.state, 'ACTIVE_ROTATE', 'should still be actively rotating while the hand keeps moving');
  const spinCallsWhileActive = calls.spin.length;
  // 6 moving frames, but the first one after arming only establishes _prevBasis
  // (beginRotate() reset it, so there's nothing yet to diff against) - so 5 of
  // the 6 produce an actual spin() call, not 6.
  assert(spinCallsWhileActive >= 5, 'each moving frame (after the first, which just seeds _prevBasis) should have driven a direct hand->viewer spin() call');
  assertEqual(calls.rotate.length, 0, 'rotate() must never be called during active hand-driven rotation either');

  // Release: hand goes neutral -> FSM exits ACTIVE_ROTATE -> endRotate() seeds momentum.
  GesturePipeline._onFrame({ landmarks: [], handedness: [] });
  assertEqual(GestureFSM.state, 'COOLDOWN', 'releasing the pose should end the active gesture');
  assertEqual(RotationMomentum.active, true, 'a real flick should leave the momentum integrator coasting after release');
  assert(calls.spin.length > spinCallsWhileActive, 'momentum should apply at least one more spin() call immediately on release');

  const afterReleaseCount = calls.spin.length;
  let ticks = 0;
  while(RotationMomentum.active && ticks < 500){ raf.tick(); ticks++; }
  assertEqual(RotationMomentum.active, false, 'momentum should eventually decay to a stop on its own');
  assert(calls.spin.length > afterReleaseCount, 'momentum should keep calling spin() on its own render loop with no further camera frames, until it decays out');
  assertEqual(calls.rotate.length, 0, 'rotate() must never be called by momentum either');
});

console.log(`\n${passCount} assertions passed, ${failCount} test(s) failed.\n`);
process.exit(failCount > 0 ? 1 : 0);
