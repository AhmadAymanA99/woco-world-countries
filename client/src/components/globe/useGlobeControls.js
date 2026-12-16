import { useEffect, useRef } from 'react';
import { DEG, clampTilt } from '../../utils/globe';

const KEY_STEP = 10; // degrees per arrow-key press
const DRAG_THRESHOLD = 4; // SVG units before a press counts as a drag, not a click

// Like panning a map: Left shows more of the west, Up more of the north.
const KEY_TURNS = {
  ArrowLeft: [KEY_STEP, 0],
  ArrowRight: [-KEY_STEP, 0],
  ArrowUp: [0, -KEY_STEP],
  ArrowDown: [0, KEY_STEP],
};

/**
 * Dragging and arrow keys for a globe. `rotation` is the current [lambda, phi];
 * `onTurn` runs when the user starts turning it (to stop any animation).
 * `wasDrag()` tells a click handler whether the press was really a drag.
 */
export function useGlobeControls({ rotation, setRotation, size, radius, svgRef, onTurn }) {
  const dragged = useRef(false);
  const stopDrag = useRef(null);

  // End a drag in progress if the globe goes away mid-drag.
  useEffect(() => () => stopDrag.current?.(), []);

  const [lambda, phi] = rotation;

  const onPointerDown = (event) => {
    if (event.button !== 0) return;
    stopDrag.current?.();
    dragged.current = false;
    const from = [lambda, phi];
    const startX = event.clientX;
    const startY = event.clientY;
    // Screen pixels to SVG units, then SVG units on the globe's face to degrees.
    const scale = size / (svgRef.current?.getBoundingClientRect().width || size);
    const move = (e) => {
      const dx = (e.clientX - startX) * scale;
      const dy = (e.clientY - startY) * scale;
      if (!dragged.current && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      if (!dragged.current) onTurn?.();
      dragged.current = true;
      setRotation([from[0] + (dx / radius) * DEG, clampTilt(from[1] - (dy / radius) * DEG)]);
    };
    const stop = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
      stopDrag.current = null;
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
    stopDrag.current = stop;
  };

  const onKeyDown = (event) => {
    const turn = KEY_TURNS[event.key];
    if (!turn) return;
    event.preventDefault();
    onTurn?.();
    setRotation([lambda + turn[0], clampTilt(phi + turn[1])]);
  };

  return { onPointerDown, onKeyDown, wasDrag: () => dragged.current };
}
