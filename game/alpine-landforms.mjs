import * as THREE from 'three';
import terrain from './materials/alpine-dem.json';
import cliffImage from './materials/cliff_side-diff.jpg';
import { bounds, noise } from './mountain.mjs';

const smooth = THREE.MathUtils.smoothstep;
const snow = new THREE.Color('#e7effa');
const shadeSnow = new THREE.Color('#adc3df');
const stone = new THREE.Color('#545c67');
const darkStone = new THREE.Color('#293442');

export function loadCliff(loader) {
  const image = loader.load(cliffImage);
  image.colorSpace = THREE.SRGBColorSpace;
  image.wrapS = image.wrapT = THREE.RepeatWrapping;
  image.anisotropy = 8;
  return image;
}

export function alpineLandforms(cliff) {
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .98 });
  material.onBeforeCompile = shader => {
    shader.uniforms.cliff = { value: cliff };
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
      attribute float exposedRock; varying vec3 cliffPoint; varying vec3 cliffNormal; varying float rockWeight;`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ncliffPoint = position; cliffNormal = normal; rockWeight = exposedRock;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D cliff; varying vec3 cliffPoint; varying vec3 cliffNormal; varying float rockWeight;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 rockUV = cliffPoint * vec3(.023,.036,.023);
        vec3 nx = dFdx(rockUV), ny = dFdy(rockUV);
        if (rockWeight > .04) {
          vec3 axis = pow(abs(normalize(cliffNormal)), vec3(4.0));
          axis /= max(.001, axis.x + axis.y + axis.z);
          vec3 rockColor = textureGrad(cliff,rockUV.zy,nx.zy,ny.zy).rgb * axis.x
            + textureGrad(cliff,rockUV.xz,nx.xz,ny.xz).rgb * axis.y
            + textureGrad(cliff,rockUV.xy,nx.xy,ny.xy).rgb * axis.z;
          float strata = dot(rockColor,vec3(.299,.587,.114));
          diffuseColor.rgb *= mix(1.0,.55 + strata * 1.9,rockWeight * .72);
        }
      `);
  };
  const ranges = [
    ['matterhorn', -5670, 2200, 8440, 8100, -0.14, .94, 1],
    ['monteRosa', 5820, 3470, 8780, 7700, .18, .85, 1],
    ['monteRosa', -4810, -4300, 8990, 7240, -2.67, .93, 2],
    ['matterhorn', 4590, -5090, 9050, 7430, 2.46, .91, 2]
  ];
  for (const [key, centerX, centerZ, spanX, spanZ, angle, stretch, stride] of ranges) {
    const { cols, rows, data } = terrain[key];
    const raw = Uint8Array.from(atob(data), char => char.charCodeAt(0));
    const elevation = new Uint16Array(raw.buffer);
    const columns = Math.floor((cols - 1) / stride) + 1, lines = Math.floor((rows - 1) / stride) + 1;
    const grid = new THREE.PlaneGeometry(spanX, spanZ, columns - 1, lines - 1).rotateX(-Math.PI / 2);
    const position = grid.attributes.position;
    const colors = new Float32Array(position.count * 3);
    const cliffMask = new Float32Array(position.count);
    const rockTint = new THREE.Color(), snowTint = new THREE.Color();
    const dx = spanX / (columns - 1), dz = spanZ / (lines - 1);
    const cosine = Math.cos(angle), sine = Math.sin(angle);
    const value = (r, c) => elevation[Math.max(0, Math.min(rows - 1, r * stride)) * cols +
      Math.max(0, Math.min(cols - 1, c * stride))];
    for (let i = 0; i < position.count; i++) {
      const col = i % columns, row = Math.floor(i / columns);
      const x = position.getX(i), z = position.getZ(i);
      const worldX = centerX + x * cosine + z * sine, worldZ = centerZ - x * sine + z * cosine;
      const nearby = Math.max(bounds.minX - worldX, worldX - bounds.maxX, bounds.minZ - worldZ, worldZ - bounds.maxZ);
      const pad = Math.min(col / (columns - 1), row / (lines - 1),
        1 - col / (columns - 1), 1 - row / (lines - 1));
      const base = value(row, col);
      const taper = smooth(pad, 0, .15) * smooth(nearby, -230, 1050);
      const fractured = noise(worldX / 41 + base / 96, worldZ / 49) - .5;
      position.setXYZ(i, worldX, -235 + (Math.max(0, base - 1640) * stretch + fractured * 17) * taper, worldZ);
      const gx = (value(row, col + 1) - value(row, col - 1)) * stretch / (2 * dx);
      const gz = (value(row + 1, col) - value(row - 1, col)) * stretch / (2 * dz);
      const slope = Math.hypot(gx, gz);
      const westShade = gx * cosine + gz * sine;
      const band = .5 + .5 * Math.sin(base * .027 + worldX * .009 + worldZ * .004);
      const coarse = noise(worldX / 144, worldZ / 119);
      const snowline = smooth(base, 2070, 2780);
      const exposed = Math.max((1 - snowline) * .77, smooth(slope + fractured * .31 + (band - .5) * .16, .54, 1.04));
      cliffMask[i] = exposed;
      rockTint.copy(stone).lerp(darkStone, .11 + .52 * coarse + .17 * band);
      snowTint.copy(snow).lerp(shadeSnow, smooth(-westShade + .15 * coarse, .14, 1.12) * .67 + coarse * .13);
      snowTint.lerp(rockTint, exposed).toArray(colors, i * 3);
    }
    grid.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    grid.setAttribute('exposedRock', new THREE.BufferAttribute(cliffMask, 1));
    grid.computeVertexNormals();
    group.add(new THREE.Mesh(grid, material));
  }
  return group;
}
