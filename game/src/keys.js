// NEON SWARM — keyboard and mouse input.
// One object holds everything the game needs to know about the player's
// hands: which way they are steering, whether they are firing, where the
// mouse is, and which confirmation keys were just pressed. The game loop
// reads it; the demo driver writes into it.

export function makeControls(canvas) {
  const held = new Set();
  const state = {
    left: false,
    right: false,
    up: false,
    down: false,
    firing: false,
    mouseX: null,
    mouseY: null,
    usingMouse: false,
    // Edge-triggered: true only on the frame the key went down.
    confirmPressed: false,
    mutePressed: false,
  };

  const steerKeys = {
    ArrowLeft: 'left',
    KeyA: 'left',
    ArrowRight: 'right',
    KeyD: 'right',
    ArrowUp: 'up',
    KeyW: 'up',
    ArrowDown: 'down',
    KeyS: 'down',
  };

  function refresh() {
    state.left = held.has('left');
    state.right = held.has('right');
    state.up = held.has('up');
    state.down = held.has('down');
    state.firing = held.has('fire');
  }

  window.addEventListener('keydown', (event) => {
    if (event.code === 'Enter' || event.code === 'Space') {
      if (!event.repeat) state.confirmPressed = true;
    }
    if (event.code === 'KeyM' && !event.repeat) state.mutePressed = true;
    const dir = steerKeys[event.code];
    if (dir) {
      held.add(dir);
      event.preventDefault();
    }
    if (event.code === 'Space') {
      held.add('fire');
      event.preventDefault();
    }
    refresh();
  });

  window.addEventListener('keyup', (event) => {
    const dir = steerKeys[event.code];
    if (dir) held.delete(dir);
    if (event.code === 'Space') held.delete('fire');
    refresh();
  });

  canvas.addEventListener('mousemove', (event) => {
    const box = canvas.getBoundingClientRect();
    state.mouseX = ((event.clientX - box.left) / box.width) * canvas.width;
    state.mouseY = ((event.clientY - box.top) / box.height) * canvas.height;
    state.usingMouse = true;
  });

  canvas.addEventListener('mousedown', (event) => {
    if (event.button === 0) {
      held.add('fire');
      state.confirmPressed = true;
      refresh();
    }
  });

  window.addEventListener('mouseup', (event) => {
    if (event.button === 0) {
      held.delete('fire');
      refresh();
    }
  });

  // The loop calls this after each frame so a press is seen exactly once.
  state.clearEdges = () => {
    state.confirmPressed = false;
    state.mutePressed = false;
  };

  return state;
}
