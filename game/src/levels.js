// Crashyard levels: the ground the game stands on, and the three
// challenges that give free play a goal. Every level is built from the
// same parts the player gets, so a challenge scene is just a saved build
// the player can take apart, improve and rebuild.
//
// World: 1280 wide, 720 tall, ground top at y = 640.

import { addSegment } from './physics.js';
import {
  spawnCrate, spawnPlank, spawnBall, spawnWheel, spawnBalloon,
  spawnRocket, spawnBomb, spawnRover, spawnPin, spawnRope,
} from './parts.js';

export const WORLD_W = 1280;
export const WORLD_H = 720;
export const GROUND_Y = 640;

export function buildGround(engine) {
  // Main floor, left cliff and right cliff with a gap between them.
  addSegment(engine, 0, GROUND_Y, 520, GROUND_Y, 0.5);
  addSegment(engine, 780, GROUND_Y, WORLD_W, GROUND_Y, 0.5);
  addSegment(engine, 520, GROUND_Y, 520, WORLD_H, 0.2);
  addSegment(engine, 780, GROUND_Y, 780, WORLD_H, 0.2);
  // A high ledge on the left for the tower challenge.
  addSegment(engine, 60, 430, 300, 430, 0.5);
  addSegment(engine, 60, 430, 60, GROUND_Y, 0.2);
}

// Free play: a starter yard — a small tower, a rover, loose balls and a
// rocket strapped to a crate, ready to be knocked over.
export function buildFreePlay(engine, bodies) {
  // A two-wide tower: crates in pairs with a plank across each level,
  // wide enough to stand on its own while the game runs.
  const tower = [];
  tower.push(spawnCrate(engine, 930, GROUND_Y - 23));
  tower.push(spawnCrate(engine, 976, GROUND_Y - 23));
  tower.push(spawnPlank(engine, 953, GROUND_Y - 53, true));
  tower.push(spawnCrate(engine, 930, GROUND_Y - 83));
  tower.push(spawnCrate(engine, 976, GROUND_Y - 83));
  tower.push(spawnPlank(engine, 953, GROUND_Y - 113, true));
  tower.push(spawnCrate(engine, 953, GROUND_Y - 143));
  bodies.push(...tower);
  const rover = spawnRover(engine, 280, GROUND_Y - 26);
  bodies.push(rover.chassis, rover.front, rover.rear);
  bodies.push(spawnBall(engine, 420, GROUND_Y - 60));
  bodies.push(spawnBall(engine, 470, GROUND_Y - 120));
  bodies.push(spawnBalloon(engine, 620, 300));
  const rocketCrate = spawnCrate(engine, 110, GROUND_Y - 23);
  bodies.push(rocketCrate);
  bodies.push(spawnRocket(engine, 110, GROUND_Y - 90));
  bodies.push(spawnWheel(engine, 1080, GROUND_Y - 26));
  return { rover };
}

// Bridge challenge: drive the rover across the gap to the green flag.
// The player builds the bridge from planks, ropes and pins.
export function buildBridge(engine, bodies) {
  const rover = spawnRover(engine, 180, GROUND_Y - 26);
  bodies.push(rover.chassis, rover.front, rover.rear);
  bodies.push(spawnPlank(engine, 380, GROUND_Y - 8, true));
  bodies.push(spawnPlank(engine, 430, GROUND_Y - 8, true));
  bodies.push(spawnCrate(engine, 1050, GROUND_Y - 23));
  bodies.push(spawnBalloon(engine, 900, 260));
  return { rover, flagX: 1080, flagY: GROUND_Y };
}

// Tower challenge: stack parts as high as you can. The gold line at
// y = 200 is the goal; anything touching it wins three stars.
export function buildTower(engine, bodies) {
  bodies.push(spawnCrate(engine, 640, GROUND_Y - 23));
  bodies.push(spawnCrate(engine, 640, GROUND_Y - 69));
  bodies.push(spawnPlank(engine, 640, GROUND_Y - 99, true));
  bodies.push(spawnCrate(engine, 640, GROUND_Y - 115));
  bodies.push(spawnBall(engine, 420, GROUND_Y - 20));
  bodies.push(spawnBall(engine, 860, GROUND_Y - 20));
  bodies.push(spawnBalloon(engine, 300, 260));
  return { goalY: 200 };
}

// Demolition challenge: a tall tower on the right cliff. Three bombs,
// placed anywhere, and gravity does the rest.
export function buildDemolition(engine, bodies) {
  // Levels are 60 apart: a crate pair, then a plank across the pair, so
  // every part sits exactly on the one below it with no overlap.
  const tower = [];
  for (let row = 0; row < 5; row++) {
    const y = GROUND_Y - 23 - row * 60;
    tower.push(spawnCrate(engine, 1020, y));
    tower.push(spawnCrate(engine, 1066, y));
    if (row < 4) tower.push(spawnPlank(engine, 1043, y - 30, true));
  }
  tower.push(spawnRocket(engine, 1043, GROUND_Y - 313));
  bodies.push(...tower);
  bodies.push(spawnBall(engine, 300, GROUND_Y - 20));
  bodies.push(spawnBall(engine, 360, GROUND_Y - 20));
  return { tower, bombsLeft: 3 };
}

// Staged scenes for screenshots (see shots.js): each one builds a scene
// and returns how many physics frames to run before the picture is taken.
export function buildShotScene(engine, bodies, shot) {
  if (shot === 'collapse') {
    const { tower } = buildDemolition(engine, bodies);
    const bomb = spawnBomb(engine, 1043, GROUND_Y - 120);
    bomb.lit = true; bomb.fuse = 0.15;
    bodies.push(bomb);
    return { frames: 48, tower };
  }
  if (shot === 'flight') {
    const { rover } = buildBridge(engine, bodies);
    // The rover is already airborne over the gap, rocket burning beside
    // it, a balloon trailing it and a plank tumbling below.
    const c = rover.chassis.particles;
    for (const p of [...c, ...rover.front.particles, ...rover.rear.particles]) {
      p.x += 380; p.y -= 110; p.px = p.x - 7; p.py = p.y + 6;
    }
    const rocket = spawnRocket(engine, 700, 480);
    rocket.burning = true; rocket.fuel = 0.5;
    bodies.push(rocket);
    bodies.push(spawnBalloon(engine, 760, 240));
    bodies.push(spawnPlank(engine, 680, 460, true));
    return { frames: 26, rover };
  }
  if (shot === 'build') {
    const { rover } = buildBridge(engine, bodies);
    // A half-built bridge: planks laid on the near cliff, one more crate
    // hanging from a rope tied to a pin overhead, a crate waiting nearby.
    bodies.push(spawnPlank(engine, 460, GROUND_Y - 8, true));
    bodies.push(spawnPlank(engine, 460, GROUND_Y - 22, true));
    const hanging = spawnCrate(engine, 600, 480);
    bodies.push(hanging);
    const pin = spawnPin(engine, 600, 220);
    bodies.push(pin);
    const rope = spawnRope(engine, 600, 220, hanging.particles[1].x, hanging.particles[1].y, pin.particles[0], hanging.particles[1]);
    bodies.push(rope);
    bodies.push(spawnCrate(engine, 380, GROUND_Y - 23));
    return { frames: 30, rover };
  }
  // 'play' (the cover): the free-play yard mid-action.
  const { rover } = buildFreePlay(engine, bodies);
  const ball = spawnBall(engine, 330, 160);
  ball.particles[0].px = 330 - 4; ball.particles[0].py = 160 - 6;
  bodies.push(ball);
  return { frames: 55, rover };
}

export const CHALLENGES = [
  { id: 'free', name: 'Free Play', hint: 'Build anything. Break everything.' },
  { id: 'bridge', name: 'Bridge the Gap', hint: 'Get the rover to the green flag.' },
  { id: 'tower', name: 'Sky Tower', hint: 'Stack parts up to the gold line.' },
  { id: 'demolition', name: 'Demolition', hint: 'Flatten the tower with 3 bombs.' },
];
