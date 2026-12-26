import * as THREE from 'three';
import './style.css';
import { actions, defaults, gamepadOptions, readActions } from './input.js';
import { initialCar, stepCar } from './driving.js';
import { createCar } from './car.js';

const $ = (selector) => document.querySelector(selector);
const labels = {
  left: 'Steer left', right: 'Steer right', accelerate: 'Accelerate',
  brake: 'Brake', restart: 'Restart', recover: 'Recover',
};
const keys = new Set();
const bindings = structuredClone(defaults);
const storageKey = 'auto-race-controls-v1';
let selectedPad = null;
let capturing = null;
let padSignature = '';
let previousActions = {};
const pendingActions = new Set();
let car = initialCar();

function showBindingStatus(message) {
  $('#binding-status').textContent = message;
}

function loadBindings() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || 'null');
    if (!saved) return;
    for (const group of ['keyboard', 'gamepad']) {
      for (const action of actions) {
        if (typeof saved[group]?.[action] === 'string') bindings[group][action] = saved[group][action];
      }
    }
  } catch (error) {
    showBindingStatus(`Could not load saved controls: ${error.message}`);
  }
}

function saveBindings() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(bindings));
  } catch (error) {
    showBindingStatus(`Could not save controls: ${error.message}`);
  }
}

function keyLabel(code) {
  return code.replace(/^Key/, '').replace(/^Digit/, '').replace(/^Arrow/, '');
}

function connectedPads() {
  return Array.from(navigator.getGamepads?.() ?? []).filter(Boolean);
}

function activePad(pads) {
  if (!selectedPad) return null;
  const exact = pads.find((pad) => pad.index === selectedPad.index && pad.id === selectedPad.id);
  const pad = exact ?? pads.find((candidate) => candidate.id === selectedPad.id);
  if (pad) selectedPad.index = pad.index;
  return pad ?? null;
}

function renderBindings(pad) {
  const container = $('#bindings');
  container.replaceChildren();
  const options = gamepadOptions(pad);
  for (const action of actions) {
    const row = document.createElement('div');
    row.className = 'binding-row';
    const label = document.createElement('span');
    label.textContent = labels[action];
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'key-button';
    button.textContent = capturing === action ? 'Press key…' : keyLabel(bindings.keyboard[action]);
    button.setAttribute('aria-label', `Change keyboard binding for ${labels[action]}`);
    if (capturing === action) button.classList.add('capturing');
    button.addEventListener('click', () => {
      keys.clear();
      capturing = action;
      renderBindings(activePad(connectedPads()));
      showBindingStatus(`Press a key for ${labels[action]}, or Escape to cancel.`);
    });
    const select = document.createElement('select');
    select.setAttribute('aria-label', `Gamepad binding for ${labels[action]}`);
    const choices = [['', 'Unbound'], ...options];
    if (bindings.gamepad[action] && !choices.some(([value]) => value === bindings.gamepad[action])) {
      choices.push([bindings.gamepad[action], `${bindings.gamepad[action]} (unavailable)`]);
    }
    for (const [value, text] of choices) select.add(new Option(text, value));
    select.value = bindings.gamepad[action];
    select.disabled = !pad;
    select.addEventListener('change', () => {
      bindings.gamepad[action] = select.value;
      saveBindings();
    });
    row.append(label, button, select);
    container.append(row);
  }
}

function updatePads() {
  const pads = connectedPads();
  if (!selectedPad && pads.length) selectedPad = { index: pads[0].index, id: pads[0].id };
  const pad = activePad(pads);
  const signature = JSON.stringify([selectedPad, pads.map((p) => [p.index, p.id, p.mapping, p.axes.length, p.buttons.length])]);
  if (signature !== padSignature) {
    padSignature = signature;
    const select = $('#gamepad');
    select.replaceChildren();
    if (!pad) select.add(new Option(selectedPad ? 'Selected gamepad disconnected' : 'No gamepad connected', ''));
    for (const candidate of pads) select.add(new Option(candidate.id, String(candidate.index)));
    select.value = pad ? String(pad.index) : '';
    $('#gamepad-status').textContent = pad
      ? `${pad.mapping === 'standard' ? 'Standard mapping' : 'Non-standard mapping; configure bindings'} · ${pad.axes.length} axes · ${pad.buttons.length} buttons`
      : 'Connect a gamepad and press a button to detect it.';
    renderBindings(pad);
  }
  return pad;
}

$('#gamepad').addEventListener('change', (event) => {
  const pad = connectedPads().find((candidate) => String(candidate.index) === event.target.value);
  if (pad) selectedPad = { index: pad.index, id: pad.id };
  padSignature = '';
  updatePads();
});

$('#defaults').addEventListener('click', () => {
  Object.assign(bindings.keyboard, defaults.keyboard);
  Object.assign(bindings.gamepad, defaults.gamepad);
  capturing = null;
  keys.clear();
  showBindingStatus('Default controls restored.');
  saveBindings();
  renderBindings(activePad(connectedPads()));
});

window.addEventListener('keydown', (event) => {
  if (capturing) {
    event.preventDefault();
    if (event.code !== 'Escape') {
      bindings.keyboard[capturing] = event.code;
      showBindingStatus(`${labels[capturing]} assigned to ${keyLabel(event.code)}.`);
      saveBindings();
    } else {
      showBindingStatus('Key assignment cancelled.');
    }
    capturing = null;
    renderBindings(activePad(connectedPads()));
    return;
  }
  if (event.target instanceof HTMLElement && event.target.closest('button, select, input')) return;
  if (Object.values(bindings.keyboard).includes(event.code)) {
    event.preventDefault();
    if (!event.repeat) {
      for (const action of ['restart', 'recover']) {
        if (bindings.keyboard[action] === event.code) pendingActions.add(action);
      }
    }
    keys.add(event.code);
  }
});
window.addEventListener('keyup', (event) => keys.delete(event.code));
window.addEventListener('blur', () => {
  keys.clear();
  pendingActions.clear();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    keys.clear();
    pendingActions.clear();
  }
});

loadBindings();
renderBindings(null);

const viewport = $('#viewport');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true });
} catch (error) {
  const message = $('#render-error');
  message.hidden = false;
  message.textContent = `Unable to start 3D rendering: ${error.message}`;
  throw error;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setClearColor(0xa6c9c4);
viewport.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xa6c9c4, 65, 155);
scene.add(new THREE.HemisphereLight(0xfff0cf, 0x536d61, 2.1));
const sunlight = new THREE.DirectionalLight(0xffffff, 1.8);
sunlight.position.set(-20, 40, 15);
scene.add(sunlight);
const camera = new THREE.PerspectiveCamera(52, 1, 0.1, 250);
const material = (color) => new THREE.MeshStandardMaterial({ color, flatShading: true });
const grass = material(0x84a570);
const road = material(0x555f60);
const stripe = material(0xead6a1);
const bark = material(0x7d6951);
const foliage = material(0x4f8063);

function box(width, height, depth, mat, x, y, z, parent = scene) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), mat);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

box(300, 0.2, 300, grass, 0, -0.2, 0);
box(24, 0.05, 180, road, 0, -0.04, 0);
for (const x of [-11.2, 11.2]) box(0.16, 0.04, 180, stripe, x, 0.01, 0);
for (let z = -85; z <= 85; z += 10) box(0.35, 0.04, 4, stripe, 0, 0.01, z);
for (let z = -80; z <= 80; z += 16) {
  for (const side of [-1, 1]) {
    const x = side * (18 + ((z + 80) % 3) * 2);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.6, 3, 10), bark);
    trunk.position.set(x, 1.5, z);
    scene.add(trunk);
    const crown = new THREE.Mesh(new THREE.ConeGeometry(3, 6, 10), foliage);
    crown.position.set(x, 6, z);
    scene.add(crown);
  }
}
const { vehicle, wheels } = createCar();
scene.add(vehicle);

function resize() {
  const { clientWidth, clientHeight } = viewport;
  renderer.setSize(clientWidth, clientHeight, false);
  camera.aspect = clientWidth / clientHeight;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(viewport);
resize();

const fixedStep = 1 / 120;
let accumulator = 0;
let lastTime = null;
function frame(time) {
  requestAnimationFrame(frame);
  const elapsed = lastTime === null ? 0 : Math.min((time - lastTime) / 1000, 0.1);
  lastTime = time;
  accumulator += elapsed;
  const input = readActions(keys, updatePads(), bindings);
  for (const action of ['restart', 'recover']) {
    if (input[action] > 0.5 && !(previousActions[action] > 0.5)) pendingActions.add(action);
  }
  previousActions = input;
  while (accumulator >= fixedStep) {
    if (pendingActions.has('restart')) car = initialCar();
    if (pendingActions.has('recover')) {
      car.speed = 0;
      car.heading = 0;
      car.x = 0;
      car.z = Math.max(-80, Math.min(80, car.z));
    }
    pendingActions.clear();
    stepCar(car, input, fixedStep);
    accumulator -= fixedStep;
  }
  vehicle.position.set(car.x, 0, car.z);
  vehicle.rotation.y = car.heading;
  for (const wheel of wheels) wheel.rotation.x -= car.speed * elapsed / 0.43;
  const desired = new THREE.Vector3(Math.sin(car.heading) * 9, 5.2, Math.cos(car.heading) * 9).add(vehicle.position);
  camera.position.lerp(desired, 1 - Math.exp(-5 * elapsed));
  camera.lookAt(car.x, 1, car.z);
  renderer.render(scene, camera);
  $('#speed').textContent = String(Math.round(car.speed * 3.6));
  $('#input-display').textContent = `STEER ${(input.right - input.left).toFixed(2)}  /  GAS ${Math.round(input.accelerate * 100)}%  /  BRAKE ${Math.round(input.brake * 100)}%`;
}
camera.position.set(0, 5.2, 24);
requestAnimationFrame(frame);
