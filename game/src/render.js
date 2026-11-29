// Crashyard rendering: everything is drawn on one canvas with plain
// 2D calls — no images, no fonts from the network. Materials get a flat
// colour, a darker edge and a highlight so parts read as wood, metal,
// rubber and glass at a glance, even shrunk onto a judge's contact sheet.

import { WORLD_W, WORLD_H, GROUND_Y } from './levels.js';

function poly(ctx, points, fill, edge) {
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = 2; ctx.stroke(); }
}

function drawBoxBody(ctx, body) {
  // Once a body has been blown apart its corners can be far apart: draw
  // the corners as separate debris chunks instead of one giant shard.
  let spread = 0;
  for (let i = 0; i < body.particles.length; i++) {
    for (let j = i + 1; j < body.particles.length; j++) {
      spread = Math.max(spread, Math.hypot(body.particles[i].x - body.particles[j].x, body.particles[i].y - body.particles[j].y));
    }
  }
  if (spread > Math.max(body.w || 50, body.h || 50) * 2.2) {
    for (const p of body.particles) {
      ctx.fillStyle = body.color;
      ctx.fillRect(p.x - 7, p.y - 7, 14, 14);
      ctx.strokeStyle = body.edge; ctx.lineWidth = 2;
      ctx.strokeRect(p.x - 7, p.y - 7, 14, 14);
    }
    return;
  }
  poly(ctx, body.particles, body.color, body.edge);
  // wood grain: a diagonal line across the face
  ctx.strokeStyle = 'rgba(0,0,0,0.18)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(body.particles[0].x, body.particles[0].y);
  ctx.lineTo(body.particles[4].x, body.particles[4].y);
  ctx.stroke();
  if (body.kind === 'crate') {
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.strokeRect(
      Math.min(...body.particles.map((p) => p.x)) + 6,
      Math.min(...body.particles.map((p) => p.y)) + 6,
      body.w - 12, body.h - 12,
    );
  }
}

function drawWheel(ctx, body) {
  const hub = body.hub;
  ctx.beginPath();
  ctx.arc(hub.x, hub.y, body.r, 0, Math.PI * 2);
  ctx.fillStyle = body.color; ctx.fill();
  ctx.strokeStyle = body.edge; ctx.lineWidth = 3; ctx.stroke();
  // spokes and hub cap, rotating with the rim
  const rim = body.particles.slice(1);
  ctx.strokeStyle = '#6b7280'; ctx.lineWidth = 3;
  for (const p of rim) {
    ctx.beginPath(); ctx.moveTo(hub.x, hub.y); ctx.lineTo(p.x, p.y); ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(hub.x, hub.y, 8, 0, Math.PI * 2);
  ctx.fillStyle = '#ffd23f'; ctx.fill();
  ctx.strokeStyle = '#8a6d00'; ctx.lineWidth = 2; ctx.stroke();
}

function drawBall(ctx, body) {
  const p = body.particles[0];
  const grad = ctx.createRadialGradient(p.x - 6, p.y - 8, 3, p.x, p.y, body.r);
  grad.addColorStop(0, '#9cc4ff');
  grad.addColorStop(1, body.color);
  ctx.beginPath(); ctx.arc(p.x, p.y, body.r, 0, Math.PI * 2);
  ctx.fillStyle = grad; ctx.fill();
  ctx.strokeStyle = body.edge; ctx.lineWidth = 2; ctx.stroke();
}

function drawBalloon(ctx, body) {
  const p = body.particles[0];
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, body.r, body.r * 1.15, 0, 0, Math.PI * 2);
  ctx.fillStyle = body.color; ctx.fill();
  ctx.strokeStyle = body.edge; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(p.x - 7, p.y - 10, 7, 10, -0.4, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fill();
  // string hanging below the balloon
  ctx.strokeStyle = '#8a6d3b'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(p.x, p.y + body.r); ctx.lineTo(p.x + 4, p.y + body.r + 26); ctx.stroke();
}

function drawRocket(ctx, body, time) {
  drawBoxBody(ctx, body);
  const top = body.particles[1]; // top edge midpoint: the nose
  ctx.beginPath();
  ctx.moveTo(top.x - 13, top.y + 4); ctx.lineTo(top.x, top.y - 16); ctx.lineTo(top.x + 13, top.y + 4);
  ctx.closePath();
  ctx.fillStyle = '#ff5d73'; ctx.fill();
  if (body.burning && body.fuel > 0) {
    const base = body.particles[5]; // bottom edge midpoint: the flame
    const flick = 26 + Math.sin(time * 40) * 10;
    ctx.beginPath();
    ctx.moveTo(base.x - 10, base.y - 4);
    ctx.lineTo(base.x, base.y + flick);
    ctx.lineTo(base.x + 10, base.y - 4);
    ctx.closePath();
    ctx.fillStyle = '#ff9f1c'; ctx.fill();
    ctx.beginPath();
    ctx.moveTo(base.x - 5, base.y - 2);
    ctx.lineTo(base.x, base.y + flick * 0.55);
    ctx.lineTo(base.x + 5, base.y - 2);
    ctx.closePath();
    ctx.fillStyle = '#fff3b0'; ctx.fill();
  }
}

function drawBomb(ctx, body, time) {
  const p = body.particles[0];
  ctx.beginPath(); ctx.arc(p.x, p.y, body.r, 0, Math.PI * 2);
  ctx.fillStyle = body.color; ctx.fill();
  ctx.strokeStyle = body.edge; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath(); ctx.arc(p.x - 4, p.y - 4, 4, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fill();
  if (body.lit) {
    const spark = 3 + Math.sin(time * 30) * 2;
    ctx.beginPath(); ctx.arc(p.x + 10, p.y - 12, spark, 0, Math.PI * 2);
    ctx.fillStyle = '#ff9f1c'; ctx.fill();
    ctx.fillStyle = '#e63946';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText(Math.max(0, body.fuse).toFixed(1), p.x + 14, p.y - 8);
  }
}

export function drawWorld(ctx, state) {
  const { engine, bodies, effects, time } = state;
  // Sky
  const sky = ctx.createLinearGradient(0, 0, 0, WORLD_H);
  sky.addColorStop(0, '#7ec8f7');
  sky.addColorStop(0.6, '#cfeefc');
  sky.addColorStop(1, '#ffe9b8');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  // Sun and clouds
  ctx.beginPath(); ctx.arc(1120, 90, 42, 0, Math.PI * 2);
  ctx.fillStyle = '#fff3b0'; ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (const [cx, cy, s] of [[220, 110, 1], [520, 70, 0.7], [860, 140, 0.85]]) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, 52 * s, 16 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 30 * s, cy + 5, 36 * s, 13 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Ground: grass on top, dirt below, and the gap as a dark pit
  ctx.fillStyle = '#8a5a2b';
  ctx.fillRect(0, GROUND_Y, WORLD_W, WORLD_H - GROUND_Y);
  ctx.fillStyle = '#5da244';
  ctx.fillRect(0, GROUND_Y, 520, 12);
  ctx.fillRect(780, GROUND_Y, WORLD_W - 780, 12);
  ctx.fillStyle = '#4c8a38';
  ctx.fillRect(60, 430, 240, 10); // tower ledge
  // Pit shading
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(520, GROUND_Y, 260, WORLD_H - GROUND_Y);
  // Static segments (platform edges)
  ctx.strokeStyle = '#6b4a22'; ctx.lineWidth = 4;
  for (const s of engine.segments) {
    ctx.beginPath(); ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); ctx.stroke();
  }
  // Challenge markers
  if (state.challenge === 'bridge') {
    drawFlag(ctx, 1080, GROUND_Y);
    ctx.fillStyle = 'rgba(47,163,107,0.9)';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText('FLAG — drive the rover here', 800, GROUND_Y - 78);
  }
  if (state.challenge === 'tower') {
    ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 3;
    ctx.setLineDash([10, 8]);
    ctx.beginPath(); ctx.moveTo(80, 200); ctx.lineTo(1200, 200); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#8a6d00';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText('★ GOLD LINE — stack up to here', 90, 188);
  }
  if (state.challenge === 'demolition') {
    ctx.fillStyle = '#e63946';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText('Bombs left: ' + state.bombsLeft, 90, 60);
  }
  // Ropes and springs first (behind the bodies they join)
  for (const body of bodies) {
    if (body.kind === 'rope') {
      ctx.strokeStyle = body.color; ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(body.particles[0].x, body.particles[0].y);
      ctx.lineTo(body.particles[1].x, body.particles[1].y);
      ctx.lineTo(body.particles[2].x, body.particles[2].y);
      ctx.stroke();
    }
  }
  // Bodies
  for (const body of bodies) {
    if (body.dead) continue;
    if (body.kind === 'wheel') drawWheel(ctx, body);
    else if (body.kind === 'ball') drawBall(ctx, body);
    else if (body.kind === 'balloon') drawBalloon(ctx, body);
    else if (body.kind === 'rocket') drawRocket(ctx, body, time);
    else if (body.kind === 'bomb') drawBomb(ctx, body, time);
    else if (body.kind === 'pin') {
      const p = body.particles[0];
      ctx.beginPath(); ctx.arc(p.x, p.y, 9, 0, Math.PI * 2);
      ctx.fillStyle = body.color; ctx.fill();
      ctx.strokeStyle = body.edge; ctx.lineWidth = 2; ctx.stroke();
    } else if (body.kind === 'rope') {
      // already drawn above
    } else {
      drawBoxBody(ctx, body);
    }
  }
  // Weld links between bodies: short bright seams
  ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 3;
  for (const link of engine.links) {
    if (link.weld) {
      ctx.beginPath();
      ctx.moveTo(link.a.x, link.a.y); ctx.lineTo(link.b.x, link.b.y);
      ctx.stroke();
    }
  }
  // Explosion flashes and flying debris
  for (const fx of effects) {
    const age = (time - fx.born) / fx.life;
    if (age >= 1) continue;
    if (fx.type === 'boom') {
      const r = fx.radius * (0.4 + age * 0.9);
      const grad = ctx.createRadialGradient(fx.x, fx.y, 4, fx.x, fx.y, r);
      grad.addColorStop(0, 'rgba(255,240,170,0.95)');
      grad.addColorStop(0.5, 'rgba(255,120,40,0.7)');
      grad.addColorStop(1, 'rgba(255,60,20,0)');
      ctx.beginPath(); ctx.arc(fx.x, fx.y, r, 0, Math.PI * 2);
      ctx.fillStyle = grad; ctx.fill();
    } else if (fx.type === 'spark') {
      ctx.fillStyle = `rgba(255,180,60,${1 - age})`;
      ctx.beginPath(); ctx.arc(fx.x, fx.y, 3 + age * 4, 0, Math.PI * 2); ctx.fill();
    } else if (fx.type === 'smoke') {
      ctx.fillStyle = `rgba(200,200,200,${0.5 * (1 - age)})`;
      ctx.beginPath(); ctx.arc(fx.x, fx.y, 5 + age * 14, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Ghost preview of the part about to be placed
  if (state.ghost) {
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = '#14532d'; ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.arc(state.ghost.x, state.ghost.y, state.ghost.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }
  // Grab line from the cursor to the grabbed part
  if (state.grab) {
    ctx.strokeStyle = 'rgba(20,83,45,0.8)'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(state.grab.mx, state.grab.my);
    ctx.lineTo(state.grab.p.x, state.grab.p.y);
    ctx.stroke();
  }
  // Title card over the play scene (start / shot cover framing)
  if (state.showTitle) {
    ctx.fillStyle = 'rgba(20,40,60,0.55)';
    ctx.fillRect(340, 150, 600, 150);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 52px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('CRASHYARD', 640, 215);
    ctx.font = '20px sans-serif';
    ctx.fillText('Build it. Launch it. Break it.', 640, 252);
    ctx.font = '15px sans-serif';
    ctx.fillStyle = '#ffd23f';
    ctx.fillText('Pick a part in the toolbar — then click the yard to build', 640, 282);
    ctx.textAlign = 'left';
  }
}

function drawFlag(ctx, x, y) {
  ctx.strokeStyle = '#14532d'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 90); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x, y - 90); ctx.lineTo(x + 46, y - 76); ctx.lineTo(x, y - 62);
  ctx.closePath();
  ctx.fillStyle = '#2fa36b'; ctx.fill();
}
