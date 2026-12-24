// Keyboard & mouse drag-orbit camera input handler.

export function createInput(canvas, callbacks) {
  const keys = new Set();
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let orbitDX = 0;
  let orbitDY = 0;
  let wheelDelta = 0;

  function onKeyDown(e) {
    const code = e.code;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(code)) {
      e.preventDefault();
    }
    if (!keys.has(code)) {
      if (code === 'KeyE') callbacks.onInteract?.();
      else if (code === 'KeyF') callbacks.onFlip?.();
      else if (code === 'KeyV') callbacks.onToggleGlider?.();
      else if (code === 'KeyG') callbacks.onCallGlider?.();
      else if (code === 'Tab') callbacks.onToggleMap?.();
      else if (code === 'KeyR') callbacks.onReset?.();
      else if (code === 'Enter') callbacks.onEnter?.();
    }
    keys.add(code);
    callbacks.onUserGesture?.();
  }

  function onKeyUp(e) {
    keys.delete(e.code);
  }

  function onPointerDown(e) {
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    callbacks.onUserGesture?.();
  }

  function onPointerMove(e) {
    if (!dragging) return;
    orbitDX += e.clientX - lastX;
    orbitDY += e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
  }

  function onPointerUp() {
    dragging = false;
  }

  function onWheel(e) {
    wheelDelta += e.deltaY;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('wheel', onWheel, { passive: true });

  return {
    sample() {
      const s = {
        forward: keys.has('KeyW') || keys.has('ArrowUp'),
        back: keys.has('KeyS') || keys.has('ArrowDown'),
        left: keys.has('KeyA') || keys.has('ArrowLeft'),
        right: keys.has('KeyD') || keys.has('ArrowRight'),
        sprint: keys.has('ShiftLeft') || keys.has('ShiftRight'),
        jump: keys.has('Space'),
        descend: keys.has('KeyC') || keys.has('ControlLeft'),
        orbitDX,
        orbitDY,
        wheelDelta,
      };
      orbitDX = 0;
      orbitDY = 0;
      wheelDelta = 0;
      return s;
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('wheel', onWheel);
    },
  };
}
