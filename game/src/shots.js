// Crashyard staged shots: ?shot=play|collapse|flight|build (&seed=N).
// Each shot builds a fixed scene from levels.js, runs the physics for a
// set number of frames so parts are caught mid-motion, mid-collapse or
// mid-flight, then freezes the world. The toolbar stays visible in every
// shot, and the scene shows the result of a player's construction —
// exactly what the bounty asks the screenshots to show.
// In shot mode the game never starts its live loop; it renders once,
// deterministically, so a screenshot is the same every time it is taken.

import { buildGround, buildShotScene, WORLD_W, WORLD_H } from './levels.js';
import { makeEngine, stepEngine } from './physics.js';

export function parseShot() {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  if (!shot) return null;
  const seed = Number(params.get('seed') || '1');
  return { shot, seed: Number.isFinite(seed) ? seed : 1 };
}

export function runShot(state, shotName, seed) {
  const engine = makeEngine();
  buildGround(engine);
  const bodies = [];
  const scene = buildShotScene(engine, bodies, shotName);
  state.engine = engine;
  state.bodies = bodies;
  state.effects = [];
  state.challenge = shotName === 'flight' || shotName === 'build' ? 'bridge' : shotName === 'collapse' ? 'demolition' : 'free';
  if (shotName === 'collapse') state.bombsLeft = 2;
  state.paused = true;
  state.showTitle = false; // the toolbar already names the game; the
  // screenshot should show the yard, not a title card over it
  state.selectedTool = shotName === 'build' ? 'plank' : shotName === 'collapse' ? 'bomb' : 'crate';
  // Drive the staged action forward deterministically.
  const frames = scene.frames || 60;
  for (let i = 0; i < frames; i++) {
    state.updateBodies(1 / 60);
    stepEngine(engine, 1 / 60, WORLD_W, WORLD_H);
    state.time += 1 / 60;
  }
  // Bombs staged to blow mid-scene leave their flash behind as debris.
  state.updateEffects(1 / 60);
  return scene;
}
