import * as THREE from 'three';
import './style.css';
import { createAudio } from './audio.js';
import { actions, defaults, gamepadOptions, readActions } from './input.js';
import { displayedSpeed, initialCar, stepCar } from './driving.js';
import { createCar } from './car.js';
import { createMinimap } from './minimap.js';
import { applyTrackLimits, createTrack, surfaceTypes, trackDefinitions } from './track.js';
import { createTrackScene, disposeTrackScene } from './track-scene.js';
import { advanceRace, createRace, formatRaceState, formatTime, startRace } from './race.js';

const $ = (selector) => document.querySelector(selector);
const labels = {
  left: 'Steer left', right: 'Steer right', accelerate: 'Accelerate',
  brake: 'Brake', restart: 'Restart', recover: 'Recover',
};
const keys = new Set();
const bindings = structuredClone(defaults);
const storageKey = 'auto-race-controls-v1';
const settingsKey = 'auto-race-settings-v1';
let selectedPad = null;
let capturing = null;
let padSignature = '';
let previousActions = {};
const pendingActions = new Set();
let track = createTrack(trackDefinitions[0]);
let car = initialCar(track.start);
let race = createRace(track);
let sensitivity = 100;
let volume = 60;
let speedUnit = 'kmh';
let showDebugHud = false;
let showMinimap = true;
let waitForAcceleratorRelease = false;

const audio = createAudio((error) => {
  $('#audio-status').textContent = `Audio unavailable: ${error.message}`;
});

function activateAudio() {
  try {
    audio.initialize();
    $('#audio-status').textContent = volume === 0 ? 'Audio muted.' : 'Audio ready.';
  } catch (error) {
    $('#audio-status').textContent = `Audio unavailable: ${error.message}`;
  }
}

function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(settingsKey) || 'null');
    if (Number.isFinite(saved?.sensitivity)) sensitivity = Math.max(50, Math.min(150, saved.sensitivity));
    if (Number.isFinite(saved?.volume)) volume = Math.max(0, Math.min(100, saved.volume));
    if (saved?.speedUnit === 'mph' || saved?.speedUnit === 'kmh') speedUnit = saved.speedUnit;
    if (typeof saved?.showDebugHud === 'boolean') showDebugHud = saved.showDebugHud;
    if (typeof saved?.showMinimap === 'boolean') showMinimap = saved.showMinimap;
  } catch (error) {
    $('#audio-status').textContent = `Could not load saved settings: ${error.message}`;
  }
  $('#sensitivity').value = String(sensitivity);
  $('#sensitivity-value').value = `${sensitivity}%`;
  $('#volume').value = String(volume);
  $('#volume-value').value = `${volume}%`;
  $('#speed-unit').value = speedUnit;
  $('#show-debug-hud').checked = showDebugHud;
  $('#debug-hud').hidden = !showDebugHud;
  $('#show-minimap').checked = showMinimap;
  // SVG elements have no `hidden` property, so set the attribute.
  $('#minimap').toggleAttribute('hidden', !showMinimap);
  audio.setVolume(volume / 100);
}

function saveSettings() {
  try {
    localStorage.setItem(settingsKey, JSON.stringify({ sensitivity, volume, speedUnit, showDebugHud, showMinimap }));
  } catch (error) {
    $('#audio-status').textContent = `Could not save settings: ${error.message}`;
  }
}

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

$('#sensitivity').addEventListener('input', (event) => {
  sensitivity = Number(event.target.value);
  $('#sensitivity-value').value = `${sensitivity}%`;
  saveSettings();
});
$('#volume').addEventListener('input', (event) => {
  volume = Number(event.target.value);
  $('#volume-value').value = `${volume}%`;
  audio.setVolume(volume / 100);
  $('#audio-status').textContent = volume === 0 ? 'Audio muted.' : 'Audio volume updated.';
  saveSettings();
});
$('#speed-unit').addEventListener('change', (event) => {
  speedUnit = event.target.value;
  saveSettings();
});
$('#show-debug-hud').addEventListener('change', (event) => {
  showDebugHud = event.target.checked;
  $('#debug-hud').hidden = !showDebugHud;
  saveSettings();
});
$('#show-minimap').addEventListener('change', (event) => {
  showMinimap = event.target.checked;
  $('#minimap').toggleAttribute('hidden', !showMinimap);
  saveSettings();
});
window.addEventListener('pointerdown', activateAudio, { once: true });

for (const action of ['start', 'restart', 'recover']) {
  $(`#${action}`).addEventListener('click', () => {
    activateAudio();
    audio.interfaceSound();
    pendingActions.add(action);
    $('#viewport').focus({ preventScroll: true });
  });
}

function setMaximized(maximized) {
  document.body.classList.toggle('maximized', maximized);
  $('#maximize').textContent = maximized ? 'Exit maximized (Esc)' : 'Maximize';
  // The controls panel is hidden while maximized, so abandon any pending key assignment.
  if (maximized && capturing) {
    capturing = null;
    showBindingStatus('Key assignment cancelled.');
    renderBindings(activePad(connectedPads()));
  }
  $('#viewport').focus({ preventScroll: true });
}

$('#maximize').addEventListener('click', () => {
  audio.interfaceSound();
  setMaximized(!document.body.classList.contains('maximized'));
});

window.addEventListener('keydown', (event) => {
  activateAudio();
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
  if (event.code === 'Escape' && document.body.classList.contains('maximized')) {
    event.preventDefault();
    setMaximized(false);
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
loadSettings();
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
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.setClearColor(0xa6c9c4);
viewport.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xa6c9c4, 90, 215);
scene.add(new THREE.HemisphereLight(0xfff0cf, 0x536d61, 1.8));
const sunlight = new THREE.DirectionalLight(0xffe6c6, 2.4);
sunlight.position.set(-35, 55, 25);
sunlight.castShadow = true;
sunlight.shadow.mapSize.set(2048, 2048);
sunlight.shadow.camera.left = -110;
sunlight.shadow.camera.right = 110;
sunlight.shadow.camera.top = 110;
sunlight.shadow.camera.bottom = -110;
sunlight.shadow.camera.near = 1;
sunlight.shadow.camera.far = 180;
sunlight.shadow.bias = -0.00025;
scene.add(sunlight, sunlight.target);
const camera = new THREE.PerspectiveCamera(56, 1, 0.1, 300);
let trackScene = createTrackScene(track);
scene.add(trackScene);
const { vehicle, wheels } = createCar();
scene.add(vehicle);
$('#track-name').textContent = track.name;
$('#race-mode').textContent = `${track.laps} LAP TIME TRIAL`;

const minimap = createMinimap($('#minimap'));
minimap.draw(track);

const trackSelect = $('#track-select');
for (const definition of trackDefinitions) {
  trackSelect.add(new Option(`${definition.name} — ${definition.laps} laps`, definition.id));
}
trackSelect.value = track.id;

function resetCamera() {
  camera.position.set(
    car.x + Math.sin(car.heading) * 10,
    6.4,
    car.z + Math.cos(car.heading) * 10,
  );
  camera.lookAt(car.x, 0.9, car.z);
}

trackSelect.addEventListener('change', () => {
  const definition = trackDefinitions.find((candidate) => candidate.id === trackSelect.value);
  if (race.status === 'racing' || !definition) {
    trackSelect.value = track.id;
    if (!definition) $('#track-status').textContent = 'Could not select that circuit.';
    return;
  }
  if (definition.id === track.id) return;
  const nextTrack = createTrack(definition);
  const nextScene = createTrackScene(nextTrack);
  scene.remove(trackScene);
  disposeTrackScene(trackScene);
  track = nextTrack;
  trackScene = nextScene;
  scene.add(trackScene);
  car = initialCar(track.start);
  race = createRace(track);
  waitForAcceleratorRelease = readActions(keys, activePad(connectedPads()), bindings).accelerate > 0.05;
  keys.clear();
  pendingActions.clear();
  $('#track-name').textContent = track.name;
  $('#race-mode').textContent = `${track.laps} LAP TIME TRIAL`;
  minimap.draw(track);
  resetCamera();
});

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
  if (waitForAcceleratorRelease) {
    if (input.accelerate <= 0.05) waitForAcceleratorRelease = false;
    else input.accelerate = 0;
  }
  for (const action of ['restart', 'recover']) {
    if (input[action] > 0.5 && !(previousActions[action] > 0.5)) {
      pendingActions.add(action);
      audio.interfaceSound();
    }
  }
  previousActions = input;
  while (accumulator >= fixedStep) {
    if (pendingActions.has('start') && race.status === 'ready') startRace(race, time / 1000);
    if (pendingActions.has('restart')) {
      car = initialCar(track.start);
      race = createRace(track);
      if (input.accelerate > 0.05) waitForAcceleratorRelease = true;
      input.accelerate = 0;
    }
    if (pendingActions.has('recover')) {
      car = initialCar(race.recovery);
    }
    pendingActions.clear();
    if (race.status === 'ready' && input.accelerate > 0.05) startRace(race, time / 1000);
    if (race.status === 'racing') {
      const previous = { x: car.x, z: car.z };
      stepCar(car, { ...input, sensitivity: sensitivity / 100 }, fixedStep);
      const wasInContact = car.wallContact;
      applyTrackLimits(track, car, fixedStep);
      if (!wasInContact && car.wallContact) audio.collisionSound();
      advanceRace(race, track, previous, car, time / 1000);
      if (race.status === 'finished') {
        car.speed = 0;
        car.velocityX = 0;
        car.velocityZ = 0;
        car.gear = 1;
        car.frontSliding = false;
        car.rearSliding = false;
      }
    }
    accumulator -= fixedStep;
  }
  vehicle.position.set(car.x, 0, car.z);
  vehicle.rotation.y = car.heading;
  // Keep the shadowed area centred on the car so long circuits have shadows everywhere.
  sunlight.position.set(car.x - 35, 55, car.z + 25);
  sunlight.target.position.set(car.x, 0, car.z);
  const surface = surfaceTypes[car.surface];
  $('#surface-warning').hidden = !surface;
  const surfaceMessage = surface ? `${surface.label} — LESS GRIP` : '';
  if ($('#surface-warning').textContent !== surfaceMessage) $('#surface-warning').textContent = surfaceMessage;
  for (const wheel of wheels) wheel.rotation.x -= car.speed * elapsed / 0.43;
  const desired = new THREE.Vector3(Math.sin(car.heading) * 10, 6.4, Math.cos(car.heading) * 10).add(vehicle.position);
  camera.position.lerp(desired, 1 - Math.exp(-5 * elapsed));
  camera.lookAt(car.x, 0.9, car.z);
  renderer.render(scene, camera);
  minimap.update(car, track.gates[race.nextGate]);
  audio.update(car, input, race.status === 'racing');
  $('#speed').textContent = String(displayedSpeed(car.speed, speedUnit));
  $('#speed-label').textContent = speedUnit === 'mph' ? 'MPH' : 'KM/H';
  $('#gear').textContent = `GEAR ${car.gear}`;
  $('#grip-state').textContent = car.frontSliding && car.rearSliding ? 'FRONT + REAR SLIP'
    : car.rearSliding ? 'REAR SLIP' : car.frontSliding ? 'FRONT SLIP' : 'GRIP OK';
  $('#lap').textContent = `${Math.min(race.completedLaps.length + 1, track.laps)} / ${track.laps}`;
  const endTime = race.finishedAt ?? time / 1000;
  $('#elapsed').textContent = formatTime(race.startedAt === null ? 0 : endTime - race.startedAt);
  const exitHint = race.status === 'finished' && document.body.classList.contains('maximized')
    ? ' · Press Esc to return to the full view'
    : '';
  const stateMessage = formatRaceState(race) + exitHint;
  if ($('#race-state').textContent !== stateMessage) $('#race-state').textContent = stateMessage;
  $('#start').disabled = race.status !== 'ready';
  trackSelect.disabled = race.status === 'racing';
  const trackMessage = trackSelect.disabled
    ? 'Finish or restart the run to change circuits.'
    : 'Choose a circuit before starting or after finishing.';
  if ($('#track-status').textContent !== trackMessage) $('#track-status').textContent = trackMessage;
  $('#lap-times').textContent = race.completedLaps.map((lap, index) => `Lap ${index + 1}: ${formatTime(lap)}`).join('  ·  ');
  $('#input-display').textContent = `STEER ${(input.right - input.left).toFixed(2)}  /  GAS ${Math.round(input.accelerate * 100)}%  /  BRAKE ${Math.round(input.brake * 100)}%`;
}
resetCamera();
requestAnimationFrame(frame);
