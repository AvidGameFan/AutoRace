import { surfaceTypes } from './track.js';

const toPath = (points) => points.map(({ x, z }, i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${z.toFixed(1)}`).join('');

// The map is north-up: world x runs right and world z runs down.
export function minimapGeometry(track) {
  const xs = track.points.map(({ x }) => x);
  const zs = track.points.map(({ z }) => z);
  const padding = track.halfWidth * 2;
  const x = Math.min(...xs) - padding;
  const z = Math.min(...zs) - padding;
  const width = Math.max(...xs) + padding - x;
  const height = Math.max(...zs) + padding - z;
  const count = track.points.length;
  return {
    viewBox: { x, z, width, height },
    road: `${toPath(track.points)}Z`,
    surfaces: (track.surfaces ?? []).map(({ type, from, to }) => ({
      type,
      path: toPath(track.points.slice(Math.round(from * count), Math.round(to * count) + 1)),
    })),
  };
}

export function createMinimap(svg) {
  const element = (name, attributes) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', name);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    return node;
  };
  let marker;
  let target;
  let unit;

  return {
    draw(track) {
      const { viewBox, road, surfaces } = minimapGeometry(track);
      svg.setAttribute('viewBox', `${viewBox.x} ${viewBox.z} ${viewBox.width} ${viewBox.height}`);
      // Approximate world units per screen pixel, so markers look the same size on every circuit.
      unit = Math.max(viewBox.width, viewBox.height) / 160;
      const start = track.gates[0];
      const across = track.halfWidth + unit * 3;
      target = element('circle', { class: 'minimap-target', r: unit * 5 });
      marker = element('polygon', { class: 'minimap-car', points: '0,-7 5,6 0,3 -5,6' });
      svg.replaceChildren(
        element('path', { class: 'minimap-edge', d: road }),
        element('path', { class: 'minimap-road', d: road }),
        ...surfaces.map(({ type, path }) => element('path', {
          class: 'minimap-surface', d: path, stroke: `#${surfaceTypes[type].color.toString(16).padStart(6, '0')}`,
        })),
        element('line', {
          class: 'minimap-start',
          x1: start.x + start.tz * across, y1: start.z - start.tx * across,
          x2: start.x - start.tz * across, y2: start.z + start.tx * across,
        }),
        target,
        marker,
      );
    },
    update(car, gate) {
      marker.setAttribute('transform', `translate(${car.x} ${car.z}) rotate(${-car.heading * 180 / Math.PI}) scale(${unit})`);
      target.setAttribute('cx', gate.x);
      target.setAttribute('cy', gate.z);
    },
  };
}
