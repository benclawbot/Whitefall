import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lodges, noise } from './mountain.mjs';
import stoneColor from './materials/plaster_stone_wall_02-diff.jpg';
import stoneNormal from './materials/plaster_stone_wall_02-nor_gl.jpg';
import woodColor from './materials/raw_plank_wall-diff.jpg';
import woodNormal from './materials/raw_plank_wall-nor_gl.jpg';
import slateColor from './materials/roof_slates_02-diff.jpg';
import slateNormal from './materials/roof_slates_02-nor_gl.jpg';

function scannedMaterial(loader, colorMap, normalMap, tint, strength) {
  const map = loader.load(colorMap);
  const normal = loader.load(normalMap);
  map.colorSpace = THREE.SRGBColorSpace;
  for (const texture of [map, normal]) {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 8;
  }
  return new THREE.MeshStandardMaterial({
    color: tint, map, normalMap: normal, normalScale: new THREE.Vector2(strength, strength), roughness: .9
  });
}

function surfaceBox(x, y, z, tile = 2.2) {
  const box = new THREE.BoxGeometry(x, y, z);
  const positions = box.attributes.position, normal = box.attributes.normal, uv = box.attributes.uv;
  for (let i = 0; i < positions.count; i++) {
    const side = Math.abs(normal.getX(i)) === 1;
    const top = Math.abs(normal.getY(i)) === 1;
    const a = side ? positions.getZ(i) : positions.getX(i);
    const b = top ? positions.getZ(i) : positions.getY(i);
    uv.setXY(i, a / tile, b / tile);
  }
  return box;
}

function movable(parent, geometry, material, x, y, z, shadow = true) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function mergeScenery(root) {
  const merged = new THREE.Group();
  const groups = new Map();
  root.updateMatrixWorld(true);
  root.traverse(mesh => {
    if (!mesh.isMesh) return;
    const key = `${mesh.material.uuid}-${mesh.castShadow}`;
    if (!groups.has(key)) groups.set(key, { material: mesh.material, cast: mesh.castShadow, shapes: [] });
    const local = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    groups.get(key).shapes.push(local.applyMatrix4(mesh.matrixWorld));
  });
  for (const { material, cast, shapes } of groups.values()) {
    movable(merged, mergeGeometries(shapes), material, 0, 0, 0, cast);
  }
  return merged;
}

export function makeHamlet(height, loader) {
  const model = new THREE.Group();
  const stone = scannedMaterial(loader, stoneColor, stoneNormal, '#ded2c1', .87);
  const wood = scannedMaterial(loader, woodColor, woodNormal, '#918173', .77);
  const slate = scannedMaterial(loader, slateColor, slateNormal, '#a3a9af', .66);
  const dark = new THREE.MeshStandardMaterial({ color: '#30383b', roughness: .87 });
  const frame = new THREE.MeshStandardMaterial({ color: '#738a88', roughness: .64 });
  const glass = new THREE.MeshStandardMaterial({ color: '#263e53', roughness: .27, metalness: .16 });
  const drift = new THREE.MeshStandardMaterial({ color: '#eef3fc', roughness: .85 });
  const glow = new THREE.MeshStandardMaterial({ color: '#71838a', roughness: .54 });
  for (const [index, lodge] of lodges.entries()) {
    const { x, z, width: w, length: d, height: eave, yaw, style } = lodge;
    const house = new THREE.Group();
    house.position.set(x, height(x,z), z);
    house.rotation.y = yaw;
    model.add(house);
    const bottom = Math.min(-2.0, height(x - w * .54, z - d * .56) - house.position.y - .9,
      height(x + w * .54, z + d * .56) - house.position.y - .9,
      height(x + w * .54, z - d * .56) - house.position.y - .9,
      height(x - w * .54, z + d * .56) - house.position.y - .9);
    const seam = style === 1 ? eave * .51 : eave;
    movable(house, surfaceBox(w, seam - bottom, d), stone, 0, (seam + bottom) * .5, 0);
    if (seam < eave) movable(house, surfaceBox(w + .045, eave - seam, d + .045), wood, 0, (seam + eave) * .5, 0);
    const span = w * .5 + .82, rise = w * (style === 2 ? .23 : .32);
    const gable = new THREE.BufferGeometry();
    gable.setAttribute('position', new THREE.Float32BufferAttribute([
      -w * .5, eave, d * .5, w * .5, eave, d * .5, 0, eave + rise, d * .5,
      w * .5, eave, -d * .5, -w * .5, eave, -d * .5, 0, eave + rise, -d * .5
    ], 3));
    gable.setAttribute('uv', new THREE.Float32BufferAttribute([0,0,w/2,0,w/4,rise/2,0,0,w/2,0,w/4,rise/2], 2));
    gable.computeVertexNormals();
    movable(house, gable, style === 0 ? stone : wood, 0, 0, 0);
    const diagonal = Math.hypot(span, rise);
    for (const side of [-1, 1]) {
      const section = movable(house, surfaceBox(diagonal, .29, d + 1.6, 2.7), slate,
        side * span * .5, eave + rise * .49, 0);
      section.rotation.z = -side * Math.atan2(rise, span);
      const snow = new THREE.PlaneGeometry(diagonal, d + 1.58, 8, 22).rotateX(-Math.PI / 2);
      const points = snow.attributes.position;
      for (let p = 0; p < points.count; p++) {
        const u = (points.getX(p) + diagonal / 2) / diagonal;
        const v = points.getZ(p);
        const cut = .56 + .16 * noise(v * .71 + index, side * 34);
        const vx = side * (u * cut * span);
        const vy = eave + rise * (1 - u * cut) + .23 + .17 * Math.sin(u * Math.PI) + noise(v * .7, u * 24) * .10;
        points.setXYZ(p, vx, vy, v);
      }
      if (side < 0) {
        const tri = snow.index;
        for (let i = 0; i < tri.count; i += 3) {
          const a = tri.getX(i);
          tri.setX(i, tri.getX(i + 1));
          tri.setX(i + 1, a);
        }
      }
      snow.computeVertexNormals();
      movable(house, snow, drift, 0, 0, 0);
    }
    const chimneyX = index % 2 ? -1.7 : 2.0;
    movable(house, surfaceBox(1.02, 2.95, .93, 1.6), stone, chimneyX, eave + rise, -d * .19);
    movable(house, new THREE.BoxGeometry(1.22, .16, 1.15), dark, chimneyX, eave + rise + 1.52, -d * .19);
    const windowOn = (x0, z0, angle, levels, bays, y0 = 2.1, spacing = 3.15) => {
      const facade = new THREE.Group();
      facade.position.set(x0, 0, z0);
      facade.rotation.y = angle;
      house.add(facade);
      for (let row = 0; row < levels; row++) {
        for (let col = 0; col < bays; col++) {
          const u = (col - (bays - 1) * .5) * spacing, v = y0 + row * 2.6;
          const w0 = 1.10, h0 = 1.50;
          movable(facade, new THREE.BoxGeometry(w0 + .25, h0 + .21, .12), dark, u, v, .05);
          movable(facade, new THREE.BoxGeometry(w0, h0, .06), (index + row + col) % 7 === 0 ? glow : glass, u, v, .12);
          for (const edge of [-1, 1]) {
            movable(facade, new THREE.BoxGeometry(.115, h0 + .19, .12), frame, u + edge * w0 * .49, v, .17);
            movable(facade, new THREE.BoxGeometry(w0 + .13, .108, .12), frame, u, v + edge * h0 * .49, .17);
          }
          movable(facade, new THREE.BoxGeometry(.064, h0, .13), frame, u, v, .18);
          movable(facade, new THREE.BoxGeometry(w0, .064, .13), frame, u, v + .07, .18);
          movable(facade, new THREE.BoxGeometry(w0 + .38, .13, .29), drift, u, v - h0 * .52, .16);
        }
      }
    };
    windowOn(0, d * .5, 0, 2, 3);
    windowOn(0, -d * .5, Math.PI, 2, 3);
    windowOn(w * .5, 0, Math.PI / 2, 2, style === 1 ? 4 : 3);
    windowOn(-w * .5, 0, -Math.PI / 2, 2, 3);
    movable(house, surfaceBox(1.39, 2.63, .16, 1.4), wood, w * .29, 1.31, -d * .5 -.08);
    const bank = new THREE.SphereGeometry(1, 16, 9);
    for (const side of [-1, 1]) {
      const snowdrift = movable(house, bank, drift, side * w * .54, side * .45, -d * .28, false);
      const worldX = x + snowdrift.position.x * Math.cos(yaw) + snowdrift.position.z * Math.sin(yaw);
      const worldZ = z - snowdrift.position.x * Math.sin(yaw) + snowdrift.position.z * Math.cos(yaw);
      snowdrift.position.y = height(worldX,worldZ) - house.position.y;
      snowdrift.scale.set(2.5, 1.04 + (index % 3) * .23, d * .32);
    }
  }
  return mergeScenery(model);
}

export function makeLift(height) {
  const model = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: '#364955', metalness: .38, roughness: .67 });
  const cable = new THREE.MeshStandardMaterial({ color: '#43515a', roughness: .91 });
  const stops = [];
  for (let i = 0; i < 12; i++) {
    const x = 170 + i * 46, z = 3685 - i * 169, y = height(x, z);
    const tower = new THREE.Group();
    tower.position.set(x, y, z);
    tower.rotation.y = -.24;
    model.add(tower);
    movable(tower, new THREE.CylinderGeometry(.31, .54, 12.8, 10), metal, 0, 5.8, 0);
    movable(tower, new THREE.BoxGeometry(7.1,.38,.59), metal, 0, 11.6, 0);
    for (const side of [-1,1]) {
      movable(tower, new THREE.BoxGeometry(.71,.28,2.56), metal, side*3.12,11.71,0);
      movable(tower, new THREE.BoxGeometry(.45,2.40,.37), metal, side*1.75,10.86,0).rotation.z = -side * .86;
    }
    stops.push(new THREE.Vector3(x, y+11.85, z));
  }
  for (const side of [-1,1]) {
    const points = [];
    stops.forEach((stop, i) => {
      const edge = stop.clone().add(new THREE.Vector3(side * 3.1, 0, side * .74));
      points.push(edge);
      if (i < stops.length - 1) {
        const mid = stop.clone().lerp(stops[i + 1], .5);
        mid.add(new THREE.Vector3(side * 3.1, -5.35, side * .74));
        points.push(mid);
        movable(model, new THREE.BoxGeometry(.072, 2.38, .09), metal, mid.x, mid.y - 1.12, mid.z);
        movable(model, new THREE.BoxGeometry(2.66, .13, .85), metal, mid.x, mid.y - 2.37, mid.z);
        movable(model, new THREE.BoxGeometry(2.68, .67, .13), metal, mid.x, mid.y - 2.05, mid.z + .38);
      }
    });
    const path = new THREE.CatmullRomCurve3(points);
    movable(model, new THREE.TubeGeometry(path, 164, .026, 4, false), cable, 0, 0, 0, false);
  }
  return mergeScenery(model);
}
