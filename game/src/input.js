// Harbor Strikers — keyboard and mouse state, kept in one place so the
// world never reads the DOM directly. Keys are tracked by `code` so WASD and
// the arrow keys both work; the mouse position is kept in canvas pixels and
// converted to world units by the caller.

export function createInput(canvas) {
  const keys = new Set();
  const state = {
    keys,
    // Mouse in canvas CSS pixels, updated on every move over the canvas.
    mouseX: 0,
    mouseY: 0,
    mouseInside: false,
    // True on the frame the button went down; the game loop consumes it.
    clicked: false,
    clickButton: 0,
    // True while Space is held (shot charging); set on keydown, cleared on keyup.
    shootHeld: false,
    shootPressed: false,
    passPressed: false,
    sprintHeld: false,
    anyKeyPressed: false,
  };

  function onKeyDown(e) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (e.repeat) return;
    keys.add(e.code);
    state.anyKeyPressed = true;
    if (e.code === 'Space') {
      state.shootHeld = true;
      state.shootPressed = true;
    }
    if (e.code === 'KeyX') state.passPressed = true;
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') state.sprintHeld = true;
  }

  function onKeyUp(e) {
    keys.delete(e.code);
    if (e.code === 'Space') state.shootHeld = false;
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      state.sprintHeld = keys.has('ShiftLeft') || keys.has('ShiftRight');
    }
  }

  function onMouseMove(e) {
    const rect = canvas.getBoundingClientRect();
    state.mouseX = e.clientX - rect.left;
    state.mouseY = e.clientY - rect.top;
    state.mouseInside = true;
  }

  function onMouseDown(e) {
    state.clicked = true;
    state.clickButton = e.button;
    state.anyKeyPressed = true;
  }

  function onBlur() {
    keys.clear();
    state.shootHeld = false;
    state.sprintHeld = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('blur', onBlur);

  // Movement vector from WASD / arrows, normalised.
  state.moveVector = function moveVector() {
    let x = 0;
    let y = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) y -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) y += 1;
    if (x !== 0 && y !== 0) {
      const inv = 1 / Math.hypot(x, y);
      x *= inv;
      y *= inv;
    }
    return { x, y };
  };

  // One-frame presses, consumed by the game loop after each update.
  state.consumeFramePresses = function consumeFramePresses() {
    state.clicked = false;
    state.shootPressed = false;
    state.passPressed = false;
    state.anyKeyPressed = false;
  };

  return state;
}
