import { crossedGate } from './track.js';

export function createRace(track) {
  return {
    status: 'ready',
    nextGate: 0,
    startedLap: false,
    completedLaps: [],
    startedAt: null,
    lapStartedAt: null,
    finishedAt: null,
    missedCheckpoint: null,
    recovery: { ...track.start },
  };
}

export function startRace(race, now) {
  if (race.status !== 'ready') return;
  race.status = 'racing';
  race.startedAt = now;
}

export function advanceRace(race, track, previous, current, now) {
  if (race.status !== 'racing') return;
  const gate = track.gates[race.nextGate];
  const gateHalfWidth = track.halfWidth + track.runoffWidth;
  if (!crossedGate(gate, gateHalfWidth, previous, current)) {
    if (race.startedLap && race.nextGate !== 0
      && crossedGate(track.gates[0], gateHalfWidth, previous, current)) {
      race.missedCheckpoint = race.nextGate;
    }
    return;
  }

  race.missedCheckpoint = null;
  race.recovery = {
    x: gate.x + gate.tx * 4,
    z: gate.z + gate.tz * 4,
    heading: Math.atan2(-gate.tx, -gate.tz),
  };
  if (race.nextGate === 0) {
    if (race.startedLap) {
      race.completedLaps.push(now - race.lapStartedAt);
      race.lapStartedAt = now;
      if (race.completedLaps.length >= track.laps) {
        race.status = 'finished';
        race.finishedAt = now;
        return;
      }
    } else {
      race.startedLap = true;
      race.lapStartedAt = now;
    }
    race.nextGate = 1;
  } else {
    race.nextGate = (race.nextGate + 1) % track.gates.length;
  }
}

export function formatFinishMessage(laps) {
  return `Finished! Fastest lap: ${formatTime(Math.min(...laps))}. Press restart to race again.`;
}

export function formatRaceState(race) {
  if (race.status === 'ready') return 'Ready — accelerate to start';
  if (race.status === 'finished') return formatFinishMessage(race.completedLaps);
  if (!race.startedLap) return 'Cross the start line';
  if (race.missedCheckpoint !== null) {
    return `Lap not counted — pass checkpoint ${race.missedCheckpoint}. Recover to retry.`;
  }
  return `Next checkpoint: ${race.nextGate || 'finish'}`;
}

export function formatTime(seconds) {
  const centiseconds = Math.max(0, Math.floor(seconds * 100));
  const minutes = Math.floor(centiseconds / 6000);
  const remainder = centiseconds % 6000;
  return `${String(minutes).padStart(2, '0')}:${String(Math.floor(remainder / 100)).padStart(2, '0')}.${String(remainder % 100).padStart(2, '0')}`;
}
