import * as THREE from 'three';

const profiles = { ski: { offsets: [-.158, .158], width: .103 }, snowboard: { offsets: [0], width: .255 } };
const stripVertices = 12;
const segmentVertices = stripVertices * 2;
const capacity = 16000;
const edge = [-1, 0, 1];
const opacity = [.04, .82, .04];
const triangles = [0, 1, 3, 3, 1, 4, 1, 2, 4, 4, 2, 5];

export function createSnowTracks(height) {
  const geometry = new THREE.BufferGeometry();
  const positions = new THREE.BufferAttribute(new Float32Array(capacity * segmentVertices * 3), 3)
    .setUsage(THREE.DynamicDrawUsage);
  const colors = new THREE.BufferAttribute(new Float32Array(capacity * segmentVertices * 4), 4)
    .setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', positions);
  geometry.setAttribute('color', colors);
  geometry.setDrawRange(0, 0);
  const material = new THREE.MeshBasicMaterial({
    color: '#516d8c', vertexColors: true, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  let previous = null, slot = 0, count = 0, dirty = false;
  const vertices = new Float64Array(18);

  function section(point, offset, width, start) {
    for (let i = 0; i < edge.length; i++) {
      const side = offset + edge[i] * width;
      const x = point.x - point.normalX * side, z = point.z - point.normalZ * side;
      const k = start + i * 3;
      vertices[k] = x;
      vertices[k + 1] = height(x, z) + .043;
      vertices[k + 2] = z;
    }
  }

  function mark(run) {
    if (run.airborne || run.speed < .75) {
      previous = null;
      return;
    }
    const point = { x: run.x, z: run.z, normalX: Math.cos(run.heading), normalZ: -Math.sin(run.heading) };
    if (!previous) {
      previous = point;
      return;
    }
    const spacing = Math.hypot(point.x - previous.x, point.z - previous.z);
    if (spacing < .30) return;
    if (spacing > 1.5) {
      previous = point;
      return;
    }
    const { offsets, width } = profiles[run.gear];
    const first = slot * segmentVertices;
    offsets.forEach((offset, index) => {
      section(previous, offset, width, 0);
      section(point, offset, width, 9);
      triangles.forEach((vertex, pointIndex) => {
        const out = first + index * stripVertices + pointIndex;
        const from = vertex * 3;
        positions.setXYZ(out, vertices[from], vertices[from + 1], vertices[from + 2]);
        colors.setXYZW(out, 1, 1, 1, opacity[vertex % 3]);
      });
    });
    if (offsets.length === 1) {
      for (let i = first + stripVertices; i < first + segmentVertices; i++) {
        positions.setXYZ(i, point.x, vertices[1], point.z);
        colors.setXYZW(i, 1, 1, 1, 0);
      }
    }
    positions.addUpdateRange(first * 3, segmentVertices * 3);
    colors.addUpdateRange(first * 4, segmentVertices * 4);
    dirty = true;
    previous = point;
    slot = (slot + 1) % capacity;
    count = Math.min(count + 1, capacity);
  }

  function flush() {
    if (!dirty) return;
    positions.needsUpdate = true;
    colors.needsUpdate = true;
    geometry.setDrawRange(0, count * segmentVertices);
    dirty = false;
  }

  return { mesh, mark, flush, breakTrack() { previous = null; } };
}
