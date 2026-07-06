// Builds a synthetic 21-point MediaPipe-shaped hand, parametrized by
// per-finger curl (1 = fully extended, 0 = fully curled), so classifier
// tests don't depend on hand-typed real landmark dumps that are tedious to
// get right and easy to get subtly wrong.
'use strict';

// Real thumb opposition rotates across a fundamentally different axis than
// finger flexion, so a real thumb sits noticeably farther from the index
// than these evenly-spaced offsets would suggest at rest (open palm or
// fist). This generator only bends fingers in the Y-Z plane at a FIXED
// per-finger X (see below) - since bending never moves X, thumb-to-index
// distance would otherwise be driven purely by |thumb.x - index.x|,
// CONSTANT regardless of curl. Confirmed: with the original -0.35, a fully
// open palm and a fully closed fist both produced the exact same thumb-index
// distance (0.2), making it impossible for any pinch-distance-based
// classifier to distinguish "deliberately pinching" from "any other pose" -
// every pose looked like a borderline pinch. Widening this offset is what
// lets pinch-distance thresholds actually mean something in tests.
const FINGER_X = { thumb: -0.65, index: -0.15, middle: 0, ring: 0.15, pinky: 0.3 };
const MCP_Y = 0.6;
const SEG = 0.28;

// Extended (curl=1): each of the 3 joints has zero flexion, so all 3
// segments point straight along +y and the finger is a straight line
// (straight-line MCP->TIP distance == summed segment length, curlRatio ~1).
// Curled (curl=0): each joint flexes by up to 100 degrees, cumulatively
// folding the segment chain back around toward the MCP so straight-line
// distance collapses relative to the path length (curlRatio well under the
// classifier's CURL_THRESH). Bend is applied in the Y-Z plane (fingers
// curl "into" the palm, which faces +z in this synthetic frame).
const MAX_BEND_DEG = 100;

function fingerPoints(name, curl){
  const mcp = { x: FINGER_X[name], y: MCP_Y, z: 0 };
  const pts = [mcp];
  let cur = mcp;
  const bendDeg = (1 - curl) * MAX_BEND_DEG;
  let cumulativeDeg = 0;
  for(let i = 0; i < 3; i++){
    cumulativeDeg += bendDeg;
    const rad = cumulativeDeg * Math.PI / 180;
    const dir = { x: 0, y: Math.cos(rad), z: Math.sin(rad) };
    cur = { x: cur.x + dir.x*SEG, y: cur.y + dir.y*SEG, z: cur.z + dir.z*SEG };
    pts.push(cur);
  }
  return pts; // [MCP, PIP, DIP, TIP]
}

/**
 * @param {object} curls - per-finger curl in [0,1], 1 = fully extended
 * @param {boolean} pinchClosed - if true, forces thumb tip to meet index tip
 * @returns {Array<{x,y,z}>} 21 landmarks in MediaPipe order
 */
function makeSyntheticHand({ curls = {}, pinchClosed = false } = {}){
  const c = { thumb: 1, index: 1, middle: 1, ring: 1, pinky: 1, ...curls };
  const wrist = { x: 0, y: 0, z: 0 };
  const thumb = fingerPoints('thumb', c.thumb);
  const index = fingerPoints('index', c.index);
  const middle = fingerPoints('middle', c.middle);
  const ring = fingerPoints('ring', c.ring);
  const pinky = fingerPoints('pinky', c.pinky);

  if(pinchClosed){
    const mid = {
      x: (thumb[3].x + index[3].x) / 2,
      y: (thumb[3].y + index[3].y) / 2,
      z: (thumb[3].z + index[3].z) / 2,
    };
    thumb[3] = { ...mid };
    index[3] = { ...mid };
  }

  return [wrist, ...thumb, ...index, ...middle, ...ring, ...pinky];
}

module.exports = { makeSyntheticHand };
