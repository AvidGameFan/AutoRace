import { surfaceTypes } from './track.js';

export function initialCar(start = { x: 0, z: 15, heading: 0 }) {
  return {
    x: start.x, z: start.z, heading: start.heading, speed: 0,
    velocityX: 0, velocityZ: 0, gear: 1, onRunoff: false, surface: null,
    frontSliding: false, rearSliding: false, wallContact: false,
  };
}

export function displayedSpeed(speed, unit) {
  return Math.round(speed * (unit === 'mph' ? 2.2369362920544 : 3.6));
}

export function stepCar(car, input, dt) {
  const forwardX = -Math.sin(car.heading);
  const forwardZ = -Math.cos(car.heading);
  const forwardSpeed = car.velocityX * forwardX + car.velocityZ * forwardZ;
  if (car.gear === 1 && forwardSpeed >= 20) car.gear = 2;
  else if (car.gear === 2 && forwardSpeed < 16) car.gear = 1;

  const steer = (input.left - input.right) * (input.sensitivity ?? 1);
  const steeringStrength = Math.min(car.speed / 4, 1) / (1 + car.speed * 0.04);
  const requestedTurn = steer * 1.8 * steeringStrength;
  const surfaceGrip = surfaceTypes[car.surface]?.grip ?? 1;
  const gripScale = car.onRunoff ? 0.7 : surfaceGrip;
  const frontGrip = 15.5 * gripScale;
  const corneringLoad = Math.abs(requestedTurn * forwardSpeed);
  const frontGripRatio = corneringLoad > frontGrip ? frontGrip / corneringLoad : 1;
  const turnRate = requestedTurn * (0.4 + 0.6 * frontGripRatio);
  const rearGrip = 14.25 * gripScale * (1 - 0.6 * input.brake * Math.min(1, corneringLoad / frontGrip));
  car.heading += turnRate * dt;

  const fx = -Math.sin(car.heading);
  const fz = -Math.cos(car.heading);
  const rx = Math.cos(car.heading);
  const rz = -Math.sin(car.heading);
  let forward = car.velocityX * fx + car.velocityZ * fz;
  let lateral = car.velocityX * rx + car.velocityZ * rz;
  const acceleration = car.gear === 1 ? 15 : 10.5;
  forward += (input.accelerate * acceleration - forward * 0.22) * dt;
  const braking = input.brake * 28 * surfaceGrip * dt;
  forward = Math.sign(forward) * Math.max(0, Math.abs(forward) - braking);
  forward = Math.min(36, forward);
  const lateralCorrection = Math.min(Math.abs(lateral), Math.min(Math.abs(lateral) * 7, rearGrip) * dt);
  lateral -= Math.sign(lateral) * lateralCorrection;
  if (Math.abs(lateral) < 0.0001) lateral = 0;

  car.frontSliding = corneringLoad > frontGrip;
  car.rearSliding = Math.abs(turnRate * forwardSpeed) > rearGrip || Math.abs(lateral) > 1.75;
  car.velocityX = fx * forward + rx * lateral;
  car.velocityZ = fz * forward + rz * lateral;
  car.speed = Math.hypot(car.velocityX, car.velocityZ);
  car.x += car.velocityX * dt;
  car.z += car.velocityZ * dt;
}
