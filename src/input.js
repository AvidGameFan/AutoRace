export const actions = ['left', 'right', 'accelerate', 'brake', 'restart', 'recover'];

export const defaults = {
  keyboard: {
    left: 'KeyA', right: 'KeyD', accelerate: 'KeyW',
    brake: 'KeyS', restart: 'KeyR', recover: 'Space',
  },
  gamepad: {
    left: 'axis:0:-1', right: 'axis:0:1', accelerate: 'button:7',
    brake: 'button:6', restart: 'button:9', recover: 'button:8',
  },
};

export function bindingValue(binding, pad, deadZone = 0.18) {
  if (!binding || !pad) return 0;
  const [type, indexText, directionText] = binding.split(':');
  const index = Number(indexText);
  if (!Number.isInteger(index) || index < 0) return 0;
  if (type === 'button') return Math.min(1, Math.max(0, pad.buttons[index]?.value ?? 0));
  if (type === 'axis') {
    const direction = Number(directionText);
    if (direction !== 1 && direction !== -1) return 0;
    const value = (pad.axes[index] ?? 0) * direction;
    return Math.min(1, Math.max(0, (value - deadZone) / (1 - deadZone)));
  }
  return 0;
}

export function readActions(keys, pad, bindings) {
  const values = {};
  for (const action of actions) {
    values[action] = Math.max(
      keys.has(bindings.keyboard[action]) ? 1 : 0,
      bindingValue(bindings.gamepad[action], pad),
    );
  }
  return values;
}

export function gamepadOptions(pad) {
  if (!pad) return [];
  const options = [];
  for (let i = 0; i < pad.axes.length; i++) {
    options.push([`axis:${i}:-1`, `Axis ${i} −`], [`axis:${i}:1`, `Axis ${i} +`]);
  }
  for (let i = 0; i < pad.buttons.length; i++) options.push([`button:${i}`, `Button ${i}`]);
  return options;
}
