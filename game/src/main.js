// Crashyard — the game itself. Wires the toolbar (index.html) to the
// physics (physics.js), the parts (parts.js), the levels (levels.js) and
// the renderer (render.js), and runs the frame loop.
//
// How to play: pick a part in the toolbar, click the yard to place it.
// Grab drags and throws parts, Weld joins two parts, Delete removes one.
// A/D drive the rover, Space pauses, G flips gravity, W blows wind,
// R lights the rocket or bomb under the cursor, U undoes a placement.

import { makeEngine, stepEngine, addSegment, bodyCenter, particleSpeed } from './physics.js';
import {
  spawnCrate, spawnPlank, spawnWheel, spawnBall, spawnBalloon,
  spawnRocket, spawnBomb, spawnPin, spawnRope, spawnRover, weldBodies,
} from './parts.js';
import { buildGround, buildFreePlay, buildBridge, buildTower, buildDemolition, WORLD_W, WORLD_H, GROUND_Y, CHALLENGES } from './levels.js';
import { drawWorld } from './render.js';
import { makeAudio } from './audio.js';
import { makeInput } from './input.js';
import { parseShot, runShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const scoreEl = document.getElementById('score');
const audio = makeAudio();

const state = {
  engine: makeEngine(),
  bodies: [],
  effects: [],
  time: 0,
  paused: false,
  challenge: 'free',
  selectedTool: 'crate',
  driveDir: 0,
  score: 0,
  partsPlaced: 0,
  breaks: 0,
  explosions: 0,
  maxHeight: 0,
  best: Number(localStorage.getItem('crashyard-best') || 0),
  bombsLeft: 3,
  won: false,
  showTitle: true,
  ghost: null,
  grab: null,
  weldFirst: null,
  history: [], // spawned bodies, for Undo
  rover: null,
  towerBodies: [],
  windOn: false,
};

function setStatus(text) {
  statusEl.textContent = text;
  document.title = 'Crashyard — ' + text;
}

function refreshScore() {
  const heightBonus = Math.max(0, Math.round(state.maxHeight / 10));
  state.score = state.partsPlaced * 10 + state.breaks * 15 + state.explosions * 20 + heightBonus;
  scoreEl.textContent = `Score ${state.score} · Parts ${state.partsPlaced} · Breaks ${state.breaks} · Best ${Math.max(state.best, state.score)}`;
  if (state.score > state.best) {
    state.best = state.score;
    localStorage.setItem('crashyard-best', String(state.best));
  }
}

// --- explosions -------------------------------------------------------
function explode(x, y, radius) {
  state.explosions++;
  state.effects.push({ type: 'boom', x, y, radius, born: state.time, life: 0.5 });
  for (let i = 0; i < 14; i++) {
    const a = Math.random() * Math.PI * 2;
    state.effects.push({
      type: 'spark', x: x + Math.cos(a) * radius * 0.4, y: y + Math.sin(a) * radius * 0.4,
      born: state.time, life: 0.4 + Math.random() * 0.3,
    });
  }
  for (const p of state.engine.particles) {
    if (p.fixed) continue;
    const dx = p.x - x, dy = p.y - y;
    const d = Math.hypot(dx, dy);
    if (d > radius || d === 0) continue;
    const force = (1 - d / radius) * 11;
    p.px = p.x - (dx / d) * force;
    p.py = p.y - (dy / d) * force - 6;
  }
  for (const link of state.engine.links) {
    const midX = (link.a.x + link.b.x) / 2;
    const midY = (link.a.y + link.b.y) / 2;
    if (Math.hypot(midX - x, midY - y) < radius * 0.75) link.broken = true;
  }
  audio.boom();
  refreshScore();
}

// --- per-frame body behaviour ----------------------------------------
state.updateBodies = function updateBodies(dt) {
  for (const body of state.bodies) {
    if (body.dead) continue;
    if (body.kind === 'rocket' && body.burning && body.fuel > 0) {
      body.fuel -= dt;
      for (const p of body.particles) p.py += 14; // thrust: push it skyward
      if (Math.random() < 0.6) {
        const base = body.particles[5];
        state.effects.push({ type: 'smoke', x: base.x, y: base.y + 8, born: state.time, life: 0.7 });
      }
      if (body.fuel <= 0) body.burning = false;
    }
    if (body.kind === 'bomb' && body.lit) {
      body.fuse -= dt;
      if (body.fuse <= 0) {
        body.dead = true;
        const c = bodyCenter(body);
        explode(c.x, c.y, 175);
      }
    }
    if (body.kind === 'wheel' && body.motor) {
      const hub = body.hub;
      hub.px = hub.x - body.motor * 3.2; // rolling drive
      body.angle += body.motor * 0.12;
    }
    if (body.kind === 'wheel' && !body.motor) {
      // A loose wheel parks itself: bleed off drift so it does not roll
      // away on its own while the player is building elsewhere.
      for (const p of body.particles) {
        p.px = p.x - (p.x - p.px) * 0.35;
        p.py = p.y - (p.y - p.py) * 0.35;
      }
    }
  }
  // Track the highest any part has reached (tower challenge).
  for (const body of state.bodies) {
    if (body.dead) continue;
    for (const p of body.particles) {
      const h = GROUND_Y - p.y;
      if (h > state.maxHeight) state.maxHeight = h;
    }
  }
};

state.updateEffects = function updateEffects() {
  state.effects = state.effects.filter((fx) => (state.time - fx.born) < fx.life);
};

// --- building ---------------------------------------------------------
const SPAWNERS = {
  crate: (x, y) => spawnCrate(state.engine, x, y),
  plank: (x, y) => spawnPlank(state.engine, x, y),
  wheel: (x, y) => spawnWheel(state.engine, x, y),
  ball: (x, y) => spawnBall(state.engine, x, y),
  balloon: (x, y) => spawnBalloon(state.engine, x, y),
  rocket: (x, y) => { const b = spawnRocket(state.engine, x, y); b.burning = true; return b; },
  bomb: (x, y) => {
    if (state.challenge === 'demolition' && state.bombsLeft <= 0) {
      setStatus('Out of bombs! Press C to clear and try again.');
      return null;
    }
    const b = spawnBomb(state.engine, x, y);
    b.lit = true;
    if (state.challenge === 'demolition') state.bombsLeft--;
    return b;
  },
  pin: (x, y) => spawnPin(state.engine, x, y),
};

function nearestBody(x, y, maxDist) {
  let best = null;
  let bestD = maxDist || 60;
  for (const body of state.bodies) {
    if (body.dead) continue;
    const c = bodyCenter(body);
    const d = Math.hypot(c.x - x, c.y - y);
    if (d < bestD) { bestD = d; best = body; }
  }
  return best;
}

function nearestParticle(x, y, maxDist) {
  let best = null;
  let bestD = maxDist || 50;
  for (const p of state.engine.particles) {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

function removeBody(body) {
  body.dead = true;
  state.engine.particles = state.engine.particles.filter((p) => p.body !== body);
  state.engine.links = state.engine.links.filter((l) => l.a.body !== body && l.b.body !== body);
}

function placePart(kind, x, y) {
  if (kind === 'rope') {
    const a = nearestParticle(x, y, 80);
    if (!a) { setStatus('Rope needs a part to tie to — click near a part first.'); return; }
    const b = nearestParticle(x + 90, y + 40, 120);
    const rope = spawnRope(state.engine, a.x, a.y, a.x + 110, a.y + 60, a, b || null);
    state.bodies.push(rope);
    state.history.push(rope);
    state.partsPlaced++;
    audio.pop();
    refreshScore();
    return;
  }
  const spawn = SPAWNERS[kind];
  if (!spawn) return;
  const body = spawn(x, y);
  if (!body) return;
  state.bodies.push(body);
  state.history.push(body);
  state.partsPlaced++;
  audio.pop();
  refreshScore();
  setStatus(`${body.label} placed — ${state.partsPlaced} parts built.`);
}

const actions = {
  audio,
  selectTool(tool) {
    state.selectedTool = tool;
    state.weldFirst = null;
    document.querySelectorAll('[data-tool]').forEach((b) => b.classList.toggle('active', b.dataset.tool === tool));
    const names = { crate: 'Crate', plank: 'Plank', wheel: 'Wheel', ball: 'Ball', balloon: 'Balloon', rocket: 'Rocket', bomb: 'Bomb', pin: 'Pin', rope: 'Rope', grab: 'Grab', weld: 'Weld', delete: 'Delete' };
    setStatus(`${names[tool] || tool} selected — click the yard to use it.`);
    audio.click();
  },
  pressAt(x, y) {
    state.showTitle = false; // the title card leaves once the player acts
    const tool = state.selectedTool;
    if (tool === 'grab') {
      const p = nearestParticle(x, y, 70);
      if (p) { state.grab = { p, mx: x, my: y }; audio.click(); }
      return;
    }
    if (tool === 'delete') { actions.deleteAt(x, y); return; }
    if (tool === 'weld') {
      const body = nearestBody(x, y, 70);
      if (!body) return;
      if (!state.weldFirst) {
        state.weldFirst = body;
        setStatus(`Weld: ${body.label} picked — now click a second part to join them.`);
      } else if (body !== state.weldFirst) {
        const link = weldBodies(state.engine, state.weldFirst, body);
        if (link) {
          link.weld = true;
          state.breaks += 0; // welds are free; breaks are earned by snapping
          audio.snap();
          setStatus(`Welded ${state.weldFirst.label} to ${body.label}.`);
        } else setStatus('Too far apart to weld — move the parts closer.');
        state.weldFirst = null;
      }
      return;
    }
    placePart(tool, x, y);
  },
  moveTo(x, y) {
    state.ghost = state.selectedTool in SPAWNERS ? { x, y, r: 24 } : null;
    if (state.grab) {
      state.grab.mx = x; state.grab.my = y;
      const p = state.grab.p;
      const nx = p.x + (x - p.x) * 0.4;
      const ny = p.y + (y - p.y) * 0.4;
      p.px = p.x; p.py = p.y;
      p.x = nx; p.y = ny;
    }
  },
  release() {
    if (state.grab) {
      const p = state.grab.p;
      const speed = particleSpeed(p);
      if (speed > 8) audio.whoosh();
      state.grab = null;
    }
  },
  deleteAt(x, y) {
    const body = nearestBody(x, y, 70);
    if (!body) return;
    removeBody(body);
    audio.snap();
    setStatus(`${body.label} removed.`);
  },
  togglePause() {
    state.paused = !state.paused;
    setStatus(state.paused ? 'Paused — Space to resume.' : 'Playing.');
  },
  flipGravity() {
    state.engine.gravityScale *= -1;
    setStatus(state.engine.gravityScale < 0 ? 'Gravity flipped! Everything falls up.' : 'Gravity back to normal.');
    audio.whoosh();
  },
  toggleWind() {
    state.windOn = !state.windOn;
    state.engine.wind = state.windOn ? 260 : 0;
    setStatus(state.windOn ? 'Wind on — parts drift right.' : 'Wind off.');
  },
  undo() {
    const body = state.history.pop();
    if (!body) { setStatus('Nothing to undo.'); return; }
    removeBody(body);
    state.partsPlaced = Math.max(0, state.partsPlaced - 1);
    refreshScore();
    setStatus('Undid the last placement.');
  },
  clearBodies() {
    for (const body of [...state.bodies]) removeBody(body);
    state.bodies = [];
    state.history = [];
    state.partsPlaced = 0;
    state.breaks = 0;
    state.bombsLeft = state.challenge === 'demolition' ? 3 : 3;
    state.won = false;
    loadChallenge(state.challenge, true);
    setStatus('Yard cleared — fresh challenge loaded.');
  },
  drive(dir) {
    state.driveDir = dir;
    if (state.rover) {
      state.rover.front.motor = dir;
      state.rover.rear.motor = dir;
    }
  },
  igniteAtCursor() {
    const m = state.ghost || { x: 640, y: 360 };
    const body = nearestBody(m.x, m.y, 90);
    if (body && body.kind === 'rocket') { body.burning = true; body.fuel = Math.max(body.fuel, 0.6); }
    if (body && body.kind === 'bomb' && !body.lit) { body.lit = true; }
  },
};

// --- challenges -------------------------------------------------------
function loadChallenge(id, keepScore) {
  state.engine = makeEngine();
  state.engine.onBreak = () => { state.breaks++; audio.snap(); refreshScore(); };
  state.engine.onImpact = (p, speed) => { if (speed > 420) audio.thud(speed); };
  buildGround(state.engine);
  state.bodies = [];
  state.effects = [];
  state.rover = null;
  state.towerBodies = [];
  state.challenge = id;
  state.bombsLeft = 3;
  state.won = false;
  state.showTitle = id === 'free';
  state.paused = false;
  if (id === 'bridge') {
    const s = buildBridge(state.engine, state.bodies);
    state.rover = s.rover;
  } else if (id === 'tower') {
    buildTower(state.engine, state.bodies);
  } else if (id === 'demolition') {
    const s = buildDemolition(state.engine, state.bodies);
    state.towerBodies = s.tower;
  } else {
    const s = buildFreePlay(state.engine, state.bodies);
    state.rover = s.rover;
  }
  document.querySelectorAll('[data-challenge]').forEach((b) => b.classList.toggle('active', b.dataset.challenge === id));
  const ch = CHALLENGES.find((c) => c.id === id);
  setStatus(`${ch.name}: ${ch.hint}`);
  if (!keepScore) { state.partsPlaced = 0; state.breaks = 0; state.maxHeight = 0; refreshScore(); }
}

function checkWin() {
  if (state.won) return;
  if (state.challenge === 'bridge' && state.rover) {
    const c = bodyCenter(state.rover.chassis);
    if (c.x > 1000 && c.y > GROUND_Y - 120) {
      state.won = true;
      audio.win();
      setStatus('🏁 Rover reached the flag! Bridge challenge complete — try it with fewer parts.');
    }
  } else if (state.challenge === 'tower') {
    if (state.maxHeight > GROUND_Y - 210) {
      state.won = true;
      audio.win();
      setStatus('★ Tower touched the gold line! Sky Tower complete.');
    }
  } else if (state.challenge === 'demolition' && state.towerBodies.length) {
    const fallen = state.towerBodies.filter((b) => !b.dead && bodyCenter(b).y > 560).length;
    if (fallen / state.towerBodies.length > 0.7) {
      state.won = true;
      audio.win();
      setStatus('💥 Tower flattened! Demolition complete.');
    }
  }
}

// --- toolbar wiring ---------------------------------------------------
document.querySelectorAll('[data-tool]').forEach((btn) => {
  btn.addEventListener('click', () => actions.selectTool(btn.dataset.tool));
});
document.querySelectorAll('[data-challenge]').forEach((btn) => {
  btn.addEventListener('click', () => { loadChallenge(btn.dataset.challenge); audio.click(); });
});
document.getElementById('pauseBtn').addEventListener('click', () => actions.togglePause());
document.getElementById('gravityBtn').addEventListener('click', () => actions.flipGravity());
document.getElementById('windBtn').addEventListener('click', () => actions.toggleWind());
document.getElementById('undoBtn').addEventListener('click', () => actions.undo());
document.getElementById('clearBtn').addEventListener('click', () => actions.clearBodies());
document.getElementById('soundBtn').addEventListener('click', (e) => {
  const muted = audio.toggleMute();
  e.target.textContent = muted ? '🔇 Sound off' : '🔊 Sound on';
});
document.getElementById('helpBtn').addEventListener('click', () => {
  alert('CRASHYARD — build with parts, then break what you built.\n\n'
    + 'Click a part in the toolbar, then click the yard to place it.\n'
    + 'Grab drags and throws. Weld joins two parts. Delete removes one.\n'
    + 'A/D drive the rover. R lights rockets and bombs. G flips gravity.\n'
    + 'W blows wind. Space pauses. U undoes. C clears the yard.\n\n'
    + 'Challenges: Bridge the Gap, Sky Tower, Demolition — pick one above.');
});

// --- boot -------------------------------------------------------------
const shot = parseShot();
makeInput(canvas, state, actions);
if (shot) {
  runShot(state, shot.shot, shot.seed);
  drawWorld(ctx, state);
  setStatus(`Crashyard — ${shot.shot} scene (seed ${shot.seed}).`);
} else {
  loadChallenge('free');
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(1 / 30, (now - last) / 1000 || 1 / 60);
    last = now;
    if (!state.paused) {
      state.time += dt;
      if (state.time > 6) state.showTitle = false;
      state.updateBodies(dt);
      stepEngine(state.engine, dt, WORLD_W, WORLD_H);
      state.updateEffects();
      checkWin();
    }
    drawWorld(ctx, state);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

// Exposed for debugging and for the screenshot harness.
window.__crashyard = { state, actions, loadChallenge };
