// Extracts the gesture-pipeline <script type="module"> block straight out of
// frontend.html and runs it in a sandboxed vm context, so tests always run
// against the actual shipped code - never a hand-copied duplicate that can
// silently drift out of sync.
//
// The DOM-wiring IIFE at the end of that script (button clicks, canvas
// drawing, video element) needs a real browser and isn't pure logic, so it's
// cut before evaluation. Everything before it - GestureConfig, normalization,
// classifier, voting, quaternion math, FSM, interaction layer, pipeline
// orchestrator - has no DOM dependency at *definition* time and is exported
// for testing via `globalThis.__TEST_EXPORTS__`.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const HTML_PATH = path.join(__dirname, '..', 'frontend.html');
const CONFIG_PATH = path.join(__dirname, '..', 'gesture-config.js');
const CUT_MARKER = '/* ── Gesture window wiring';

function extractAndRun(){
  const html = fs.readFileSync(HTML_PATH, 'utf-8');
  const matches = [...html.matchAll(/<script type="module">([\s\S]*?)<\/script>/g)];
  if(matches.length === 0){
    throw new Error('No <script type="module"> block found in frontend.html - has the gesture pipeline moved?');
  }
  let src = matches[matches.length - 1][1];

  // MediaPipe's ESM import is network-only and irrelevant to the pure logic
  // under test; replace with local stubs so this runs standalone in Node.
  const importRe = /import\s*\{\s*HandLandmarker\s*,\s*FilesetResolver\s*\}\s*from\s*'[^']*';/;
  if(!importRe.test(src)){
    throw new Error('Could not find the expected MediaPipe import line - frontend.html structure changed unexpectedly.');
  }
  src = src.replace(importRe, [
    "const HandLandmarker = { HAND_CONNECTIONS: [] };",
    "const FilesetResolver = { forVisionTasks: async () => ({}) };",
  ].join('\n'));

  // GestureConfig now lives in its own real ES module (gesture-config.js),
  // loaded by frontend.html via `import { GestureConfig } from '/gesture-config.js'`.
  // vm.runInContext here runs the extracted source as a plain script, not a
  // module, so that import can't be resolved directly - instead read the
  // ACTUAL shipped config file (never a hand-copied duplicate), strip its
  // `export` keyword, and prepend it as a plain `const GestureConfig = {...}`
  // ahead of the rest of the source.
  const configImportRe = /import\s*\{\s*GestureConfig\s*\}\s*from\s*'[^']*';/;
  if(!configImportRe.test(src)){
    throw new Error('Could not find the expected GestureConfig import line - frontend.html structure changed unexpectedly.');
  }
  src = src.replace(configImportRe, '');
  const configSrc = fs.readFileSync(CONFIG_PATH, 'utf-8').replace(/export\s+const/, 'const');
  src = configSrc + '\n' + src;

  const cutIdx = src.indexOf(CUT_MARKER);
  if(cutIdx === -1){
    throw new Error('Could not find the DOM-wiring cut marker - frontend.html structure changed unexpectedly.');
  }
  src = src.slice(0, cutIdx);

  src += `
globalThis.__TEST_EXPORTS__ = {
  GestureDebug, GestureConfig, GestureNormalization, StaticPoseClassifier,
  createVotingBuffer, GestureVoting, quatFromBasisDelta, axisAngleFromQuat, matFromBasis, matMulTransposeB, quatFromMat,
  InteractionLayer, GestureFSM, GesturePipeline, HandDetection, RotationMomentum,
  OneEuroFilter, LandmarkFilter, V3, MP_HAND, CursorBridge,
};
`;

  const clock = { t: 0 };
  // RotationMomentum drives itself via requestAnimationFrame, a browser global
  // this code references directly (not window.requestAnimationFrame) - Node has
  // neither, so a deterministic fake stands in: `raf.tick()` runs exactly the
  // callbacks queued *before* the tick (each of which re-queues itself for the
  // next tick, same recursive pattern the real rAF loop uses), so tests can
  // step the momentum decay frame-by-frame without real timers.
  let rafQueue = [];
  let rafNextId = 1;
  const raf = {
    tick(){ const batch = rafQueue; rafQueue = []; for(const { fn } of batch) fn(); },
    pendingCount(){ return rafQueue.length; },
  };
  const sandbox = {
    window: { location: { search: '' } },
    URLSearchParams,
    console,
    performance: { now: () => clock.t },
    requestAnimationFrame: (fn) => { const id = rafNextId++; rafQueue.push({ id, fn }); return id; },
    cancelAnimationFrame: (id) => { rafQueue = rafQueue.filter((item) => item.id !== id); },
  };
  vm.createContext(sandbox);
  vm.runInContext(src, sandbox, { filename: 'frontend.html (extracted gesture module)' });

  if(!sandbox.__TEST_EXPORTS__){
    throw new Error('Extraction ran but __TEST_EXPORTS__ was not populated.');
  }
  return { exports: sandbox.__TEST_EXPORTS__, clock, window: sandbox.window, raf };
}

module.exports = { extractAndRun };
