// gesture-config.js — THE single source of truth for the hand-gesture pipeline's
// tunable numbers and the gesture -> action mapping (al_project/frontend.html).
//
// Every static pose and dynamic gesture is defined here, once. The classifier
// only ever produces one of these `poses` keys; the FSM only ever transitions
// using this table; the interaction layer only ever reads `mode`/`action`/
// `continuous` from here. Adding gesture #9-30 later means adding an entry
// here - never touching classifier/FSM/interaction code. Continuous values
// (rotation/pan/zoom deltas) are NEVER produced by the classifier itself (see
// `continuous` below) - they're always computed by direct geometry on
// filtered landmark deltas in the interaction layer.
//
// This file is intentionally kept separate from frontend.html (served as its
// own static file, imported as an ES module) so every threshold that affects
// gesture feel/accuracy lives in one place you can tune without touching
// pipeline logic.
export const GestureConfig = {
  // `emoji`/`description` are display-only (used by the in-panel gesture
  // legend) but live on the same record as `mode`/`continuous` so the legend
  // can never drift out of sync with what the pipeline actually does.
  poses: {
    // `description` is the SHORT action word shown next to the emoji in the
    // always-visible legend (e.g. "✋ Rotate") - deliberately terse, not a
    // how-to paragraph, per explicit feedback that a longer description was
    // "too much." Keep it to one word/short phrase.
    OPEN_PALM:  { label: 'Open palm',   mode: 'ROTATE',         continuous: 'palmQuaternionDelta', emoji: '✋', description: 'Rotate' },
    // Thumb+pinky extended ("shaka"/hang-loose), index+middle+ring curled -
    // deliberately NOT a closed fist (tried first, then THREE_UP, then
    // ROCK_SIGN, all retired): a real fist naturally rests the thumb close
    // to the curled index finger, which the PINCH tight-touch check
    // (unconditional on other fingers) could misread as a pinch. Since
    // index/middle/ring are all curled here (not extended), and thumbs-up
    // requires pinky curled (this requires pinky extended), there's no
    // overlap with THUMBS_UP either.
    SHAKA:      { label: 'Shaka',       mode: 'PAN',            continuous: 'wristAnchorDelta',     emoji: '\u{1F919}', description: 'Pan' },
    PINCH:      { label: 'Pinch',       mode: 'ZOOM_OR_SELECT', continuous: 'pinchDistanceDelta',   emoji: '\u{1F90F}', description: 'Zoom' },
    // Index+middle extended ("peace sign"), pinky curled, ring/thumb free -
    // ring is deliberately NOT part of this pose's own definition because
    // it's the dedicated click trigger (extending it fires a click without
    // dropping out of POINTER mode - see InteractionLayer.updatePointer).
    // Drives the REAL OS mouse cursor (via CursorBridge -> WebSocket ->
    // backend/routes/cursor.py, pynput) - not a separate on-screen pointer.
    POINT:      { label: 'Peace sign',  mode: 'POINTER',        continuous: 'screenCursorPosition', emoji: '✌️', description: 'Mouse' },
    THUMBS_UP:  { label: 'Thumbs up',   mode: 'COMMAND',        action: 'TOGGLE_SPIN',              emoji: '\u{1F44D}', description: 'Spin' },
  },

  // Populated in a later step (dynamic gesture recognizer). Not classified
  // per-frame - only evaluated over a sliding window when motion energy
  // exceeds a threshold.
  dynamicGestures: {
    // SWIPE_LEFT:  { label: 'Swipe left',  action: 'PREV_POCKET' },
    // SWIPE_RIGHT: { label: 'Swipe right', action: 'NEXT_POCKET' },
  },

  // FSM transition table - reserved for a future data-driven FSM; the state
  // graph itself currently lives in GestureFSM.step() in frontend.html.
  fsm: {},

  thresholds: {
    // --- StaticPoseClassifier: engineered-feature thresholds ---
    extThresh: 0.85,          // curlRatio at/above this = finger considered extended
    curlThresh: 0.6,          // curlRatio at/below this = finger considered curled
    // Real fingertips have physical width, so even a genuinely-touching pinch
    // leaves landmark tips (point locations, not finger surfaces) separated
    // by a residual gap - pinchDist realistically never approaches 0. This is
    // the TIGHT-touch PINCH path only (see StaticPoseClassifier.classify) -
    // there's also a curl-pattern path (thumb+index extended, other three
    // folded) that doesn't depend on this threshold at all, specifically so
    // the gesture can be armed from a wide, easily-tracked spread position
    // rather than requiring the tight, occlusion-prone touch to start.
    pinchThresh: 0.5,         // pinchDist (palm-width units) at/below this = pinch (tight-touch path only)
    // Thumbs-up must actually point UP (not sideways/down), so it can't be
    // confused with a pinch/zoom transition where the thumb passes near the
    // curled fingers at odd angles. Checked against the thumb tip's position
    // in the canonical local frame (Y = up the hand, X = across the palm),
    // both normalized by wrist-to-middle-MCP distance (scale-invariant).
    thumbUpMinLocalY: 0.5,    // thumb tip must extend at least this far in +Y (up) from the wrist
    thumbUpAxisRatio: 1.2,    // and Y must dominate |X| by at least this ratio (mostly-vertical, not sideways)

    // --- GestureFSM: hysteresis / voting / cooldown ---
    minConfidenceEnter: 0.7,     // bar to ARM a new gesture (classifier baseline is 0.78 once gated true)
    minConfidenceHold: 0.55,     // lower bar to remain armed/active (hysteresis)
    minConfidenceSwitch: 0.9,    // even higher bar to jump straight into a different gesture
    votingWindowFrames: 6,       // majority vote over last N frames
    cooldownMs: 220,             // ignore new command classification after a gesture completes
    neutralHoldFrames: 5,        // frames of neutral pose required before re-arming (gesture lock)
    pinchCommitDelayMs: 150,     // pinch dead-zone window before committing to SELECT vs DRAG
    pinchDeadZoneNorm: 0.15,     // movement threshold (palm-width units) within that window

    // --- Rotation output smoothing: hand tremor is small, high-frequency
    // jitter that survives landmark-level filtering (LandmarkFilter below)
    // and then gets AMPLIFIED by sensitivity.rotate (8x) before being
    // applied - filtering the INPUT landmarks alone isn't enough to stop it
    // showing up as shake in the rendered rotation, so the actual angular
    // velocity applied to the viewer is itself smoothed via EMA. This same
    // EMA'd value also seeds RotationMomentum on release, so a release
    // mid-flick hands off exactly the smoothed trend already being shown,
    // not a separately-computed value.
    rotateSmoothingAlpha: 0.7,     // higher = smoother/more lag; lower = snappier/more residual shake
    // rad/frame floor below which the (already-smoothed) rotation is treated
    // as residual jitter, not intent, and simply not applied that frame.
    minRotateAnglePerFrame: 0.001,

    // --- Pan output smoothing: identical problem and fix as rotation above -
    // the raw wrist-position delta is amplified by sensitivity.pan (220x)
    // before being applied, so small hand tremor shows up as jitter in the
    // panned view unless the OUTPUT velocity (not just the input landmarks)
    // is smoothed too.
    panSmoothingAlpha: 0.7,        // higher = smoother/more lag; lower = snappier/more residual shake
    // Pan-units/frame floor below which the (already-smoothed) pan is
    // treated as residual jitter, not intent, and simply not applied.
    minPanDeltaPerFrame: 0.05,
    // Pan-units/frame ceiling guarding against a single spurious/degenerate
    // detection producing a huge, jarring jump (pan had no equivalent guard
    // before - mirrors maxRotateAnglePerFrame's role for rotation).
    maxPanDeltaPerFrame: 60,
    // Speed gate (raw wrist-position units/sec, BEFORE sensitivity scaling):
    // a fast wrist movement is treated as a reposition/flick, not deliberate
    // panning, same philosophy as zoomMaxSpeedPerSec - a too-fast frame just
    // doesn't move the camera that frame (pan has no bounded-range anchor to
    // reset the way zoom does, so no re-anchor step is needed here).
    panMaxSpeedPerSec: 2.5,

    // --- RotationMomentum: inertial spin integrator ---
    momentumDamping: 0.92,         // per-frame velocity decay while coasting (continuousMode=false)
    momentumStopThreshold: 0.0025, // rad/frame magnitude below which the momentum loop halts itself

    // --- LandmarkFilter (1-euro filter, Casiez/Roussel/Vogel 2012): Temporal
    // Filtering layer applied to raw landmark x/y/z before anything else runs.
    // Starting point is the algorithm's own neutral defaults (min_cutoff=1.0,
    // beta=0) with a modest beta bump for responsiveness during fast motion;
    // MediaPipe's own shipped presets (e.g. pose: min_cutoff=0.05, beta=80)
    // are tuned for large slow body motion, not fast small hand articulation,
    // so they aren't a drop-in starting point here - tune to taste.
    filterMinCutoff: 1.0,  // Hz - lower = smoother/more lag at rest
    // A deliberate pinch-close (zoom-out) motion is fast AND small-amplitude
    // - exactly the combination a conservative beta over-smooths, since the
    // filter's cutoff only rises with estimated velocity, and a small
    // absolute motion (limited by real finger width) produces a smaller
    // velocity estimate than a big sweeping rotate/pan gesture would for the
    // same "intent." Raised so fast pinch motions aren't read as jitter.
    filterBeta: 0.7,       // higher = less lag during fast motion, at the cost of more jitter at rest
    filterDCutoff: 1.0,    // Hz - cutoff for the internal velocity estimate used to adapt the above

    // --- Rotation safety guards ---
    // rad/frame ceiling on the (already sensitivity-scaled) rotation angle
    // applied to the viewer in one frame - guards against a single spurious/
    // degenerate detection producing a huge, jarring jump. Well above normal
    // energetic-gesture range; raise if fast intentional flicks feel capped.
    maxRotateAnglePerFrame: 1.0,
    // Cross-product magnitude (of the two vectors that define the palm-normal
    // axis) below which the palm basis is too ill-conditioned to trust (wrist/
    // index-MCP/middle-MCP gone near-collinear at an extreme wrist angle).
    degenerateBasisNorm: 1e-3,
    // --- Zoom: ratio-to-anchor model (NOT frame-to-frame delta accumulation -
    // see InteractionLayer.updateZoom for why: confirmed via research this
    // matches how iOS UIPinchGestureRecognizer.scale / Android
    // ScaleGestureDetector both work, and is specifically more robust against
    // MediaPipe's documented tracking degradation when thumb+index occlude
    // each other in the tight-pinch/zoom-out configuration). ratio = current
    // pinchDist / pinchDist-when-armed; minZoomRatio/maxZoomRatio clamp how
    // far that ratio can swing from 1.0 before it stops affecting the target
    // distance further (guards a single noisy frame from sending the camera
    // to an absurd distance).
    minZoomRatio: 0.2,
    maxZoomRatio: 4,
    // Real finger width limits how far you can physically close further much
    // more than how far you can spread apart - this exponent amplifies the
    // ratio so that limited closing range still produces a full, usable
    // zoom-out sweep (matching the non-linear input remapping production
    // pinch-zoom implementations use to compensate for this same asymmetry).
    zoomRatioExponent: 1.5,
    // Speed gate for zoom (pinchDist units/sec): one ratio-to-anchor arm
    // cycle only covers a fixed swing range, so zooming out (or in) further
    // than that requires repositioning your fingers (e.g. re-expanding right
    // after closing) to get more range - but the curl pattern that arms
    // PINCH doesn't break during that reposition, so without this gate the
    // reposition itself reads as deliberate zoom-in and cancels the zoom-out
    // you just did. Motion faster than this is treated as a reposition, not
    // intentional input: it's ignored, and the anchor resets once speed
    // drops back down, so your next deliberate (slower) motion starts fresh
    // instead of jumping to "catch up" to the stale original anchor. Tune
    // down if deliberate fast zoom swipes get ignored; tune up if reposition
    // flicks still sneak through as zoom input.
    zoomMaxSpeedPerSec: 2.5,

    // --- POINTER (real OS mouse cursor): index+middle "peace sign" moves the
    // actual system mouse cursor (via CursorBridge -> WebSocket -> backend's
    // pynput, NOT a separate on-screen element - a browser page has no API
    // to move the OS cursor itself) using the index fingertip position;
    // extending the ring finger clicks whatever the cursor is over.
    // Fraction of the raw camera frame trimmed from each edge before mapping
    // the remaining central box to the full [0,1] range sent to the backend
    // (which multiplies by its own real screen-size query) - without this,
    // reaching the screen's corners/edges would require moving your hand to
    // the literal edge of the camera's field of view, which is uncomfortable.
    // 0.15 means the middle 70% of the frame (in each axis) covers 0-100% of
    // the screen; raise if the cursor feels like it needs too big a reach,
    // lower if a small hand movement overshoots too much of the screen.
    cursorRangeMargin: 0.15,
    // EMA smoothing for the cursor's position (same tremor-vs-lag tradeoff as
    // rotateSmoothingAlpha/panSmoothingAlpha) - lower than those because a
    // cursor used for precise hovering needs to feel responsive, not laggy,
    // so some residual tremor is an acceptable tradeoff here.
    cursorSmoothingAlpha: 0.5,
    // Minimum time between two clicks (ms). The ring-extend click is already
    // edge-triggered (must curl back down before firing again), but curlRatio
    // can flicker for a frame or two right at the isExt/isCurl boundary -
    // this is a second, time-based guard against that flicker registering as
    // a rapid double-click.
    pointerClickCooldownMs: 300,
  },

  // --- InteractionLayer: hand-delta -> viewer-command sensitivity ---
  // zoom has no entry here - it's not delta-based any more (see
  // zoomRatioExponent/minZoomRatio/maxZoomRatio above), since it's computed
  // as a ratio-to-anchor, not a per-frame multiplier on a difference.
  sensitivity: { rotate: 8, pan: 220 },
};
