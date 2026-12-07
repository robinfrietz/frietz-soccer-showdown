// Keyboard and mouse, read fresh every frame. Actions are edge-triggered bits
// the main loop consumes once; movement and sprint are held state.

export const ACTION_CONFIRM = 1;
export const ACTION_PASS = 2;
export const ACTION_SHOOT = 4;
export const ACTION_RESTART = 8;

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  // The last mouse position in logical 1280x720 coordinates, for aimed passes/shots.
  let mouse = { x: 640, y: 360 };
  let mouseTarget = null; // { x, y, shoot } set by a click, consumed once
  let unlocked = false;

  function toLogical(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * 1280,
      y: ((event.clientY - rect.top) / rect.height) * 720,
    };
  }

  function onKeyDown(event) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) event.preventDefault();
    if (event.repeat) return;
    keys.add(event.key.toLowerCase());
    if (!unlocked) unlocked = true;
    if (event.key === 'Enter') actions |= ACTION_CONFIRM;
    if (event.key.toLowerCase() === 'r') actions |= ACTION_RESTART;
    if (event.key.toLowerCase() === 'j' || event.key.toLowerCase() === 'x') actions |= ACTION_PASS;
    if (event.key.toLowerCase() === 'k' || event.key === ' ') actions |= ACTION_SHOOT;
    if (event.key.toLowerCase() === 'm') {
      mouseTarget = { x: mouse.x, y: mouse.y, shoot: true };
    }
  }

  function onKeyUp(event) {
    keys.delete(event.key.toLowerCase());
  }

  function onMouseMove(event) {
    mouse = toLogical(event);
  }

  function onMouseDown(event) {
    if (!unlocked) unlocked = true;
    mouse = toLogical(event);
    if (event.button === 0) {
      // Left click: pass toward the cursor — or start the game on the title screen.
      if (actions & ACTION_CONFIRM) return;
      mouseTarget = { x: mouse.x, y: mouse.y, shoot: false };
      actions |= ACTION_PASS;
    } else if (event.button === 2) {
      mouseTarget = { x: mouse.x, y: mouse.y, shoot: true };
      actions |= ACTION_SHOOT;
    }
  }

  function onContextMenu(event) {
    event.preventDefault();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  canvas.addEventListener('contextmenu', onContextMenu);

  /** Held movement vector from WASD / arrows, normalised. */
  function direction() {
    let x = 0;
    let y = 0;
    if (keys.has('a') || keys.has('arrowleft')) x -= 1;
    if (keys.has('d') || keys.has('arrowright')) x += 1;
    if (keys.has('w') || keys.has('arrowup')) y -= 1;
    if (keys.has('s') || keys.has('arrowdown')) y += 1;
    if (x !== 0 && y !== 0) {
      x *= Math.SQRT1_2;
      y *= Math.SQRT1_2;
    }
    return { x, y };
  }

  function sprinting() {
    return keys.has('shift');
  }

  function takeActions() {
    const taken = actions;
    actions = 0;
    return taken;
  }

  function takeMouseTarget() {
    const target = mouseTarget;
    mouseTarget = null;
    return target;
  }

  return { direction, sprinting, takeActions, takeMouseTarget, mouse: () => mouse };
}
