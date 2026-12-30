export function createAudio(onError) {
  let context = null;
  let master = null;
  let engine = null;
  let engineGain = null;
  let tireGain = null;
  let volume = 0.6;

  function initialize() {
    if (context) {
      if (context.state === 'suspended') context.resume().catch(onError);
      return;
    }
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) throw new Error('Web Audio is not supported by this browser.');

    const nextContext = new AudioContextClass();
    try {
      const nextMaster = nextContext.createGain();
      nextMaster.gain.value = volume;
      nextMaster.connect(nextContext.destination);
      const nextEngine = nextContext.createOscillator();
      nextEngine.type = 'sawtooth';
      nextEngine.frequency.value = 48;
      const nextEngineGain = nextContext.createGain();
      nextEngineGain.gain.value = 0.0001;
      nextEngine.connect(nextEngineGain).connect(nextMaster);
      nextEngine.start();

      const noiseBuffer = nextContext.createBuffer(1, nextContext.sampleRate * 2, nextContext.sampleRate);
      const samples = noiseBuffer.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      const tireNoise = nextContext.createBufferSource();
      tireNoise.buffer = noiseBuffer;
      tireNoise.loop = true;
      const nextTireGain = nextContext.createGain();
      nextTireGain.gain.value = 0;
      tireNoise.connect(nextTireGain).connect(nextMaster);
      tireNoise.start();

      context = nextContext;
      master = nextMaster;
      engine = nextEngine;
      engineGain = nextEngineGain;
      tireGain = nextTireGain;
    } catch (error) {
      nextContext.close().catch(onError);
      throw error;
    }
    if (context.state === 'suspended') context.resume().catch(onError);
  }

  function setVolume(value) {
    volume = Math.max(0, Math.min(1, value));
    if (master && context) master.gain.setTargetAtTime(volume, context.currentTime, 0.03);
  }

  function update(car, input, racing) {
    if (!context || context.state !== 'running') return;
    const pitchPerSpeed = car.gear === 1 ? 10 : 8;
    engine.frequency.setTargetAtTime(42 + car.speed * pitchPerSpeed + input.accelerate * 32, context.currentTime, 0.06);
    const level = racing ? 0.018 + input.accelerate * 0.035 + input.brake * 0.008 : 0;
    engineGain.gain.setTargetAtTime(level, context.currentTime, 0.08);
    const slipping = car.frontSliding || car.rearSliding;
    tireGain.gain.setTargetAtTime(racing && slipping ? 0.022 : 0, context.currentTime, 0.04);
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
