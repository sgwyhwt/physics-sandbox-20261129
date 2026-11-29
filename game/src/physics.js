// Crashyard physics: a small Verlet engine written for this game.
// Everything in the world is a particle (a point with a radius and a mass)
// joined by links. A crate is four particles held square by rods, a plank
// is two particles held apart by a rod, a wheel is a hub with rim particles
// and spokes, a rope is a link that only pulls, a spring is a soft link.
// Links can snap when they are stretched too far, which is what makes
// towers collapse and bridges fail in a satisfying way.
//
// No library is used here: gravity, collision and constraint solving are
// all in this file, in plain steps the rest of the game calls once a frame.

export const GRAVITY = 1500; // px per second squared, tuned for 1280x720

export function makeParticle(x, y, radius, mass, fixed = false) {
  return {
    x, y, px: x, py: y, radius, mass: mass || 1,
    fixed: !!fixed, id: 0, body: null,
  };
}

export function makeLink(a, b, kind, breakStrain) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return {
    a, b, kind: kind || 'rod',
    rest: Math.hypot(dx, dy),
    // rods are rigid, springs are soft, ropes only pull when taut
    stiffness: kind === 'spring' ? 0.25 : 1,
    breakStrain: breakStrain == null ? 0.45 : breakStrain,
    broken: false,
  };
}

export function makeEngine() {
  return {
    particles: [],
    links: [],
    segments: [], // static {x1,y1,x2,y2, friction} walls, floors, platforms
    wind: 0,      // horizontal acceleration, px/s^2
    gravityScale: 1,
    time: 0,
    onBreak: null,    // called with (link) when a link snaps
    onImpact: null,   // called with (particle, speed) on hard hits
    nextId: 1,
  };
}

export function addParticle(engine, p) {
  p.id = engine.nextId++;
  engine.particles.push(p);
  return p;
}

export function addLink(engine, link) {
  engine.links.push(link);
  return link;
}

export function addSegment(engine, x1, y1, x2, y2, friction) {
  const seg = { x1, y1, x2, y2, friction: friction == null ? 0.4 : friction };
  engine.segments.push(seg);
  return seg;
}

function integrate(engine, dt) {
  const g = GRAVITY * engine.gravityScale * dt * dt;
  const wind = engine.wind * dt * dt;
  for (const p of engine.particles) {
    if (p.fixed) continue;
    let vx = (p.x - p.px) * 0.998;
    let vy = (p.y - p.py) * 0.998;
    // Cap speed so a blast never flings a part through a thin plank.
    const speed = Math.hypot(vx, vy);
    if (speed > 16) { vx = (vx / speed) * 16; vy = (vy / speed) * 16; }
    p.px = p.x; p.py = p.y;
    // Balloons rise, rockets are pushed by their own code; here only
    // gravity and wind act, so every part obeys the same rules.
    const lift = p.lift || 0;
    p.x += vx + wind * p.mass;
    p.y += vy + g * p.mass - lift * dt * dt;
  }
}

function solveLinks(engine) {
  for (const link of engine.links) {
    if (link.broken) continue;
    const { a, b } = link;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy) || 0.0001;
    const strain = (dist - link.rest) / link.rest;
    if (link.breakStrain > 0 && Math.abs(strain) > link.breakStrain) {
      link.broken = true;
      if (engine.onBreak) engine.onBreak(link);
      continue;
    }
    if (link.kind === 'rope' && dist <= link.rest) continue; // slack rope
    const diff = (dist - link.rest) / dist;
    const k = link.stiffness;
    const wa = a.fixed ? 0 : 1 / a.mass;
    const wb = b.fixed ? 0 : 1 / b.mass;
    const sum = wa + wb;
    if (sum === 0) continue;
    const offx = dx * diff * k;
    const offy = dy * diff * k;
    if (!a.fixed) { a.x += offx * (wa / sum); a.y += offy * (wa / sum); }
    if (!b.fixed) { b.x -= offx * (wb / sum); b.y -= offy * (wb / sum); }
  }
}

function collideParticles(engine) {
  const ps = engine.particles;
  for (let i = 0; i < ps.length; i++) {
    const a = ps[i];
    for (let j = i + 1; j < ps.length; j++) {
      const b = ps[j];
      if (a.body === b.body && a.body !== null) continue; // same rigid part
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const min = a.radius + b.radius;
      const d2 = dx * dx + dy * dy;
      if (d2 >= min * min || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const push = (min - d) / d;
      const wa = a.fixed ? 0 : 1 / a.mass;
      const wb = b.fixed ? 0 : 1 / b.mass;
      const sum = wa + wb;
      if (sum === 0) continue;
      const px = dx * push * 0.5;
      const py = dy * push * 0.5;
      if (!a.fixed) { a.x -= px * (wa / sum) * 2; a.y -= py * (wa / sum) * 2; }
      if (!b.fixed) { b.x += px * (wb / sum) * 2; b.y += py * (wb / sum) * 2; }
      // Friction between touching parts: bleed off the relative sliding
      // velocity along the contact tangent, so stacked crates grip instead
      // of wedging each other sideways off the pile.
      const nx = dx / d;
      const ny = dy / d;
      const rvx = (a.x - a.px) - (b.x - b.px);
      const rvy = (a.y - a.py) - (b.y - b.py);
      const vn = rvx * nx + rvy * ny;
      const tx = rvx - vn * nx;
      const ty = rvy - vn * ny;
      const f = 0.4;
      if (!a.fixed) { a.px += tx * f * (wa / sum); a.py += ty * f * (wa / sum); }
      if (!b.fixed) { b.px -= tx * f * (wb / sum); b.py -= ty * f * (wb / sum); }
    }
  }
}

function collideSegments(engine) {
  for (const p of engine.particles) {
    if (p.fixed) continue;
    for (const s of engine.segments) {
      const dx = s.x2 - s.x1;
      const dy = s.y2 - s.y1;
      const len2 = dx * dx + dy * dy || 1;
      let t = ((p.x - s.x1) * dx + (p.y - s.y1) * dy) / len2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const cx = s.x1 + dx * t;
      const cy = s.y1 + dy * t;
      const ox = p.x - cx;
      const oy = p.y - cy;
      const d = Math.hypot(ox, oy);
      if (d >= p.radius) continue;
      // Push the particle back to the side it came from (its previous
      // position), never to whichever side it happens to sit on now:
      // a particle that has sunk a hair below the floor must be pushed
      // up out of it, not down to a radius beneath it.
      let nx = p.px - cx;
      let ny = p.py - cy;
      let nd = Math.hypot(nx, ny);
      if (nd < 0.001) { nx = 0; ny = -1; nd = 1; }
      nx /= nd; ny /= nd;
      // Signed distance along the exit normal: negative when the particle
      // has crossed to the far side, so the push carries it all the way
      // back to a radius on the side it came from.
      const signed = ox * nx + oy * ny;
      const push = p.radius - signed;
      p.x += nx * push;
      p.y += ny * push;
      // Friction: bleed off the sliding velocity along the surface.
      const vx = p.x - p.px;
      const vy = p.y - p.py;
      const along = vx * -ny + vy * nx;
      p.px += -ny * along * s.friction * 0.4;
      p.py += nx * along * s.friction * 0.4;
      const speed = Math.hypot(vx, vy);
      if (speed > 260 && engine.onImpact) engine.onImpact(p, speed);
    }
  }
}

function keepInBounds(engine, width, height) {
  for (const p of engine.particles) {
    if (p.fixed) continue;
    if (p.x < p.radius) { p.x = p.radius; }
    if (p.x > width - p.radius) { p.x = width - p.radius; }
    if (p.y > height - p.radius) {
      p.y = height - p.radius;
      // bounce a little off the bottom edge, then settle
      p.py = p.y + (p.y - p.py) * 0.3;
    }
  }
}

// Advance the world one frame. Substeps keep fast parts from tunnelling
// through thin planks; several constraint passes keep structures stiff.
export function stepEngine(engine, dt, width, height) {
  const sub = 2;
  const h = dt / sub;
  for (let s = 0; s < sub; s++) {
    integrate(engine, h);
    for (let i = 0; i < 8; i++) solveLinks(engine);
    collideParticles(engine);
    collideSegments(engine);
    keepInBounds(engine, width, height);
  }
  engine.links = engine.links.filter((l) => !l.broken || l.keep);
  engine.time += dt;
}

export function particleSpeed(p) {
  return Math.hypot(p.x - p.px, p.y - p.py);
}

export function bodyCenter(body) {
  let x = 0, y = 0;
  for (const p of body.particles) { x += p.x; y += p.y; }
  return { x: x / body.particles.length, y: y / body.particles.length };
}
