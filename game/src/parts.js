// Crashyard parts: every thing the player can build with, and how each one
// is made out of the engine's particles and links (see physics.js).
// A part is a body: { kind, label, particles, links, extra }.
// Bodies carry their own behaviour in updateBody (rockets burn, balloons
// float, bombs tick) and their own drawing hints (colour, shape).

import { makeParticle, makeLink, addParticle, addLink, bodyCenter } from './physics.js';

let nextBodyId = 1;

function newBody(kind, label, particles, links) {
  const body = { id: nextBodyId++, kind, label, particles, links, dead: false, angle: 0 };
  for (const p of particles) p.body = body;
  return body;
}

function boxBody(engine, kind, label, cx, cy, w, h, mass, breakStrain) {
  // Eight particles around the perimeter — corners plus an edge midpoint
  // on each side — so a box rests on a flat edge, not on two corner
  // points. Corner-only boxes slide and tip off each other in Verlet;
  // edge midpoints give stacked crates real contact and real friction.
  const hw = w / 2, hh = h / 2;
  const pts = [
    makeParticle(cx - hw, cy - hh, 7, mass),
    makeParticle(cx, cy - hh, 5, mass * 0.7),
    makeParticle(cx + hw, cy - hh, 7, mass),
    makeParticle(cx + hw, cy, 5, mass * 0.7),
    makeParticle(cx + hw, cy + hh, 7, mass),
    makeParticle(cx, cy + hh, 5, mass * 0.7),
    makeParticle(cx - hw, cy + hh, 7, mass),
    makeParticle(cx - hw, cy, 5, mass * 0.7),
  ];
  pts.forEach((p) => addParticle(engine, p));
  const links = [];
  for (let i = 0; i < 8; i++) links.push(makeLink(pts[i], pts[(i + 1) % 8], 'rod', breakStrain));
  links.push(makeLink(pts[0], pts[4], 'rod', breakStrain));
  links.push(makeLink(pts[2], pts[6], 'rod', breakStrain));
  links.push(makeLink(pts[1], pts[5], 'rod', breakStrain));
  links.push(makeLink(pts[3], pts[7], 'rod', breakStrain));
  links.forEach((l) => addLink(engine, l));
  const body = newBody(kind, label, pts, links);
  body.w = w; body.h = h;
  return body;
}

export function spawnCrate(engine, x, y) {
  const body = boxBody(engine, 'crate', 'Crate', x, y, 46, 46, 1.4, 0.5);
  body.color = '#c98a3d';
  body.edge = '#7a4d16';
  return body;
}

export function spawnPlank(engine, x, y, horizontal = true) {
  const w = horizontal ? 110 : 14;
  const h = horizontal ? 14 : 110;
  const body = boxBody(engine, 'plank', 'Plank', x, y, w, h, 1.0, 0.32);
  body.color = '#b5762e';
  body.edge = '#6e4513';
  return body;
}

export function spawnBall(engine, x, y) {
  const p = makeParticle(x, y, 20, 1.6);
  addParticle(engine, p);
  const body = newBody('ball', 'Ball', [p], []);
  body.color = '#3f8cff';
  body.edge = '#1d4f9e';
  body.r = 20;
  return body;
}

export function spawnWheel(engine, x, y) {
  const hub = makeParticle(x, y, 9, 1.2);
  addParticle(engine, hub);
  const rim = [];
  const spokes = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const p = makeParticle(x + Math.cos(a) * 24, y + Math.sin(a) * 24, 7, 0.7);
    addParticle(engine, p);
    rim.push(p);
    spokes.push(makeLink(hub, p, 'rod', 0.5));
  }
  for (let i = 0; i < 6; i++) {
    spokes.push(makeLink(rim[i], rim[(i + 1) % 6], 'rod', 0.5));
  }
  spokes.forEach((l) => addLink(engine, l));
  const body = newBody('wheel', 'Wheel', [hub, ...rim], spokes);
  body.color = '#2b2f36';
  body.edge = '#101216';
  body.hub = hub;
  body.motor = 0; // -1 reverse, 0 off, 1 forward; set by the rover driver
  body.r = 26;
  return body;
}

export function spawnBalloon(engine, x, y) {
  const p = makeParticle(x, y, 16, 0.5);
  p.lift = 1050; // buoyancy beats gravity for a light particle
  addParticle(engine, p);
  const body = newBody('balloon', 'Balloon', [p], []);
  body.color = '#ff5d73';
  body.edge = '#a12238';
  body.r = 26;
  return body;
}

export function spawnRocket(engine, x, y) {
  const body = boxBody(engine, 'rocket', 'Rocket', x, y, 26, 54, 1.1, 0.4);
  body.color = '#e8e8e8';
  body.edge = '#8a8f96';
  body.fuel = 1; // seconds of burn left
  body.burning = false;
  body.nozzle = body.particles[5]; // bottom edge midpoint, where the flame comes out
  return body;
}

export function spawnBomb(engine, x, y) {
  const p = makeParticle(x, y, 13, 1.0);
  addParticle(engine, p);
  const body = newBody('bomb', 'Bomb', [p], []);
  body.color = '#22252b';
  body.edge = '#000000';
  body.r = 13;
  body.fuse = 1.4; // seconds until it goes off
  body.lit = false;
  return body;
}

export function spawnPin(engine, x, y) {
  // A pin nails one point of whatever it touches to the sky: a fixed
  // anchor the player can hang ropes and bridges from.
  const p = makeParticle(x, y, 6, 1, true);
  addParticle(engine, p);
  const body = newBody('pin', 'Pin', [p], []);
  body.color = '#ffd23f';
  body.edge = '#8a6d00';
  body.r = 8;
  return body;
}

// A rover: a plank chassis on two motor wheels, the vehicle the bridge
// challenge is about. Wheels are separate bodies so they can spin free;
// the chassis is held to each hub by a short stiff link (an axle).
export function spawnRover(engine, x, y) {
  const chassis = spawnPlank(engine, x, y - 26, true);
  chassis.kind = 'chassis';
  chassis.label = 'Rover';
  chassis.color = '#2fa36b';
  chassis.edge = '#14532d';
  const front = spawnWheel(engine, x + 38, y);
  const rear = spawnWheel(engine, x - 38, y);
  // Two links per wheel (to the top and bottom corner of the chassis end)
  // triangulate the axle, so the chassis cannot scissor or tip off its
  // wheels when it lands hard.
  const axles = [
    makeLink(chassis.particles[2], front.hub, 'rod', 0.6),
    makeLink(chassis.particles[4], front.hub, 'rod', 0.6),
    makeLink(chassis.particles[0], rear.hub, 'rod', 0.6),
    makeLink(chassis.particles[6], rear.hub, 'rod', 0.6),
  ];
  axles.forEach((l) => addLink(engine, l));
  return { chassis, front, rear, axles, kind: 'rover', label: 'Rover' };
}

// Join two bodies with a link between their nearest particles: the Weld
// tool. Returns the link, or null when the bodies are too far apart.
export function weldBodies(engine, a, b) {
  let best = null;
  let bestD = 130;
  for (const pa of a.particles) {
    for (const pb of b.particles) {
      const d = Math.hypot(pa.x - pb.x, pa.y - pb.y);
      if (d < bestD) { bestD = d; best = [pa, pb]; }
    }
  }
  if (!best) return null;
  const link = makeLink(best[0], best[1], 'rod', 0.4);
  addLink(engine, link);
  return link;
}

// A rope between two points in the world, sagging in the middle: three
// particles joined by rope links that only pull when taut.
export function spawnRope(engine, x1, y1, x2, y2, anchorA, anchorB) {
  const mid = makeParticle((x1 + x2) / 2, (y1 + y2) / 2 + 24, 4, 0.4);
  addParticle(engine, mid);
  const links = [];
  const a = anchorA || makeParticle(x1, y1, 4, 0.4);
  const b = anchorB || makeParticle(x2, y2, 4, 0.4);
  if (!anchorA) addParticle(engine, a);
  if (!anchorB) addParticle(engine, b);
  links.push(makeLink(a, mid, 'rope', 0));
  links.push(makeLink(mid, b, 'rope', 0));
  links.forEach((l) => addLink(engine, l));
  const body = newBody('rope', 'Rope', [a, mid, b], links);
  body.color = '#d8c08a';
  return body;
}

export function bodyKindLabel(kind) {
  return {
    crate: 'Crate', plank: 'Plank', wheel: 'Wheel', ball: 'Ball',
    balloon: 'Balloon', rocket: 'Rocket', bomb: 'Bomb', pin: 'Pin',
    rope: 'Rope', spring: 'Spring', chassis: 'Rover',
  }[kind] || kind;
}

export { bodyCenter };
