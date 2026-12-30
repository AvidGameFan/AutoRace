export function createAudio(onError) {
  let context = null;
  let master = null;
  let engine = null;
  let engineGain = null;
  let volume = 0.6;

  function initialize() {
    if (context) {
      if (context.state === 'suspended') context.resume().catch(onError);
      return;
    }
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) throw new Error('Web Audio is not supported by this browser.');

    context = new AudioContextClass();
    master = context.createGain();
    master.gain.value = volume;
    master.connect(context.destination);
    engine = context.createOscillator();
    engine.type = 'sawtooth';
    engine.frequency.value = 48;
    engineGain = context.createGain();
    engineGain.gain.value = 0.0001;
    engine.connect(engineGain).connect(master);
    engine.start();
    if (context.state === 'suspended') context.resume().catch(onError);
  }

  function setVolume(value) {
    volume = Math.max(0, Math.min(1, value));
    if (master && context) master.gain.setTargetAtTime(volume, context.currentTime, 0.03);
  }

  function update(speed, throttle, braking, racing) {
    if (!context || context.state !== 'running') return;
    engine.frequency.setTargetAtTime(42 + speed * 7 + throttle * 32, context.currentTime, 0.06);
    const level = racing ? 0.018 + throttle * 0.035 + braking * 0.008 : 0;
    engineGain.gain.setTargetAtTime(level, context.currentTime, 0.08);
  }

  function tone(startFrequency, endFrequency, duration, type, loudness) {
    if (!context || context.state !== 'running' || volume === 0) return;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const now = context.currentTime;
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(startFrequency, now);
    oscillator.frequency.exponentialRampToValueAtTime(endFrequency, now + duration);
    gain.gain.setValueAtTime(loudness, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    oscillator.connect(gain).connect(master);
    oscillator.start(now);
    oscillator.stop(now + duration);
  }

  return {
    initialize,
    setVolume,
    update,
    interfaceSound: () => tone(620, 880, 0.08, 'triangle', 0.07),
    collisionSound: () => tone(125, 54, 0.22, 'sine', 0.18),
  };
}
