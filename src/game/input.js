const KEYS = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'hand', ShiftLeft: 'boost', ShiftRight: 'boost' };

/** Keyboard, and a gamepad if one is there. */
export function createInput({ onReset, onCamera, onMute, onFirst }) {
  const held = new Set(), out = { throttle: 0, steer: 0, handbrake: false, boost: false }; let first = true, padR = false, padC = false;
  const wake = () => { if (first) { first = false; onFirst?.(); } };
  addEventListener('keydown', (e) => { wake(); if (KEYS[e.code]) { held.add(KEYS[e.code]); e.preventDefault(); } if (e.repeat) return; if (e.code === 'KeyR') onReset(); if (e.code === 'KeyC') onCamera(); if (e.code === 'KeyM') onMute(); });
  addEventListener('keyup', (e) => { if (KEYS[e.code]) { held.delete(KEYS[e.code]); if (e.code.startsWith('Shift')) held.delete('boost'); } }); addEventListener('blur', () => held.clear()); addEventListener('pointerdown', wake);
  return {
    held, read() {
      out.throttle = (held.has('up') ? 1 : 0) - (held.has('down') ? 1 : 0); out.steer = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0); out.handbrake = held.has('hand'); out.boost = held.has('boost');
      const pad = navigator.getGamepads?.().find((p) => p?.connected && p.mapping === 'standard'); if (pad) { const x = Math.abs(pad.axes[0]) > 0.12 ? pad.axes[0] : 0, t = pad.buttons[7].value - pad.buttons[6].value; if (x) out.steer = x; if (Math.abs(t) > 0.05) { out.throttle = t; wake(); } if (pad.buttons[0].pressed || pad.buttons[5].pressed) out.handbrake = true; if (pad.buttons[2].pressed || pad.buttons[1].pressed) out.boost = true; const r = pad.buttons[8].pressed, c = pad.buttons[3].pressed; if (r && !padR) onReset(); if (c && !padC) onCamera(); padR = r; padC = c; }
      return out;
    },
  };
}
