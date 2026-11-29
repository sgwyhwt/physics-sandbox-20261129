// Crashyard input: mouse and keyboard. The mouse is the main tool —
// click to place a part, drag to grab and throw one, right-drag (or the
// Delete tool) to remove one. Keys are shortcuts for the same tools, so
// the game plays with keyboard and mouse together.

export const PART_TOOLS = ['crate', 'plank', 'wheel', 'ball', 'balloon', 'rocket', 'bomb', 'pin', 'rope'];
export const ACTION_TOOLS = ['grab', 'weld', 'delete'];

export function makeInput(canvas, state, actions) {
  const input = {
    mouse: { x: 0, y: 0, down: false, button: 0 },
    keys: {},
  };

  function canvasPos(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
    };
  }

  canvas.addEventListener('mousedown', (event) => {
    event.preventDefault();
    actions.audio.unlock();
    const pos = canvasPos(event);
    input.mouse = { x: pos.x, y: pos.y, down: true, button: event.button };
    if (event.button === 2) { actions.deleteAt(pos.x, pos.y); return; }
    actions.pressAt(pos.x, pos.y);
  });

  canvas.addEventListener('mousemove', (event) => {
    const pos = canvasPos(event);
    input.mouse.x = pos.x; input.mouse.y = pos.y;
    actions.moveTo(pos.x, pos.y);
  });

  window.addEventListener('mouseup', () => {
    if (input.mouse.down) actions.release();
    input.mouse.down = false;
  });

  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  // Touch: one finger places or drags, same as the mouse.
  canvas.addEventListener('touchstart', (event) => {
    event.preventDefault();
    actions.audio.unlock();
    const t = event.touches[0];
    const pos = canvasPos(t);
    input.mouse = { x: pos.x, y: pos.y, down: true, button: 0 };
    actions.pressAt(pos.x, pos.y);
  }, { passive: false });
  canvas.addEventListener('touchmove', (event) => {
    event.preventDefault();
    const t = event.touches[0];
    const pos = canvasPos(t);
    input.mouse.x = pos.x; input.mouse.y = pos.y;
    actions.moveTo(pos.x, pos.y);
  }, { passive: false });
  canvas.addEventListener('touchend', () => {
    if (input.mouse.down) actions.release();
    input.mouse.down = false;
  });

  window.addEventListener('keydown', (event) => {
    if (event.target && (event.target.tagName === 'INPUT' || event.target.tagName === 'SELECT')) return;
    input.keys[event.key.toLowerCase()] = true;
    const k = event.key.toLowerCase();
    if (k === ' ') { event.preventDefault(); actions.togglePause(); }
    else if (k === 'g') actions.flipGravity();
    else if (k === 'w') actions.toggleWind();
    else if (k === 'u' || (event.ctrlKey && k === 'z')) actions.undo();
    else if (k === 'c') actions.clearBodies();
    else if (k === 'a' || k === 'arrowleft') actions.drive(-1);
    else if (k === 'd' || k === 'arrowright') actions.drive(1);
    else if (k === '1') actions.selectTool('crate');
    else if (k === '2') actions.selectTool('plank');
    else if (k === '3') actions.selectTool('wheel');
    else if (k === '4') actions.selectTool('ball');
    else if (k === '5') actions.selectTool('balloon');
    else if (k === '6') actions.selectTool('rocket');
    else if (k === '7') actions.selectTool('bomb');
    else if (k === '8') actions.selectTool('pin');
    else if (k === '9') actions.selectTool('rope');
    else if (k === '0') actions.selectTool('grab');
    else if (k === 'x') actions.selectTool('delete');
    else if (k === 'v') actions.selectTool('weld');
    else if (k === 'r') actions.igniteAtCursor();
  });

  window.addEventListener('keyup', (event) => {
    input.keys[event.key.toLowerCase()] = false;
    if (event.key.toLowerCase() === 'a' || event.key.toLowerCase() === 'd'
      || event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      actions.drive(0);
    }
  });

  return input;
}
