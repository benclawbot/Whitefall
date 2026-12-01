import * as THREE from 'three';
import { noise } from './mountain.mjs';

export function surfaceTexture(renderer) {
  const size = 1024;
  const snow = new Float32Array(size * size);
  const pixels = new Uint8Array(size * size * 4);
  function tile(x, z, steps, salt) {
    const u = x * steps, v = z * steps;
    const col = Math.floor(u), row = Math.floor(v);
    const ax = u - col, az = v - row;
    const a = ax * ax * (3 - 2 * ax), b = az * az * (3 - 2 * az);
    const l = col + salt, r = (col + 1) % steps + salt;
    const top = row + salt, bottom = (row + 1) % steps + salt;
    const near = noise(l, top) * (1 - a) + noise(r, top) * a;
    const far = noise(l, bottom) * (1 - a) + noise(r, bottom) * a;
    return near * (1 - b) + far * b;
  }
  for (let z = 0; z < size; z++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = z / size, index = z * size + x;
      const broad = tile(u, v, 7, 40);
      const folds = tile(u, v, 29, 85);
      const crystals = tile(u, v, 137, 11);
      const sastrugi = .5 + .5 * Math.sin((v * 17 + u * 3 + broad * 1.25 + folds * .21) * Math.PI * 2);
      snow[index] = broad * .39 + folds * .28 + crystals * .12 + sastrugi * .21;
      const slate = tile(u, v, 61, 125) * .55 + crystals * .24;
      const seams = .5 + .5 * Math.sin((v * 23 + u * 7 + folds * .85) * Math.PI * 2);
      pixels[index * 4 + 1] = Math.round(255 * (slate + seams ** 5 * .21));
    }
  }
  for (let z = 0; z < size; z++) {
    for (let x = 0; x < size; x++) {
      const i = z * size + x, at = i * 4, mask = size - 1;
      pixels[at] = Math.round(255 * snow[i]);
      pixels[at + 2] = Math.round(128 + 110 * (snow[z * size + ((x + 1) & mask)] - snow[z * size + ((x - 1) & mask)]));
      pixels[at + 3] = Math.round(128 + 110 * (snow[((z + 1) & mask) * size + x] - snow[((z - 1) & mask) * size + x]));
    }
  }
  const texture = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  texture.needsUpdate = true;
  return texture;
}
