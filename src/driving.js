export function initialCar(start = { x: 0, z: 15, heading: 0 }) {
  return { x: start.x, z: start.z, heading: start.heading, speed: 0, wallContact: false };
}

export function stepCar(car, input, dt) {
  const acceleration = input.accelerate * 15 - input.brake * 28;
  car.speed = Math.max(0, Math.min(32, car.speed + (acceleration - car.speed * 0.22) * dt));
  const steer = (input.left - input.right) * (input.sensitivity ?? 1);
  const steeringStrength = Math.min(car.speed / 4, 1) / (1 + car.speed * 0.04);
  car.heading += steer * 1.8 * steeringStrength * dt;
  car.x -= Math.sin(car.heading) * car.speed * dt;
  car.z -= Math.cos(car.heading) * car.speed * dt;
}
