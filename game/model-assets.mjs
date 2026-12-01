import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import assets from './gear.json';
import fabricImage from './materials/ripstop.png';

const models = new Map();
const materials = new Map();
const decals = new Map();
let textile = null;
export const boardStance = assets.boardStance;

function deckDecal(type) {
  if (decals.has(type)) return decals.get(type);
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.translate(64, 256);
  ctx.rotate(-Math.PI / 2);
  ctx.strokeStyle = type === 'ski' ? '#562c23' : '#304849';
  ctx.fillStyle = ctx.strokeStyle;
  ctx.lineWidth = 2.3;
  ctx.beginPath();
  ctx.moveTo(-186, 35);
  ctx.lineTo(-165, 35);
  ctx.lineTo(-127, -25);
  ctx.lineTo(-113, -4);
  ctx.lineTo(-80, -39);
  ctx.lineTo(-34, 35);
  ctx.lineTo(-153, 35);
  ctx.stroke();
  ctx.font = 'bold 42px Arial, sans-serif';
  ctx.fillText('WHITEFALL', -17, 16, 218);
  ctx.font = '600 17px Arial, sans-serif';
  ctx.fillText(type === 'ski' ? 'VERDAN  /  108' : 'VERDAN  /  156', -16, 43);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  decals.set(type, texture);
  return texture;
}

function materialFor(data) {
  const { color, roughness, metalness, fabric, decal } = data;
  const key = `${color} ${roughness} ${metalness} ${fabric} ${decal}`;
  if (materials.has(key)) return materials.get(key);
  const art = decal ? { map: deckDecal(decal), transparent: true, depthWrite: false } : {};
  const material = new THREE.MeshStandardMaterial({ color, roughness, metalness, side: THREE.DoubleSide, ...art });
  if (fabric) {
    if (!textile) {
      textile = new THREE.TextureLoader().load(fabricImage);
      textile.colorSpace = THREE.SRGBColorSpace;
      textile.wrapS = textile.wrapT = THREE.RepeatWrapping;
      textile.anisotropy = 8;
    }
    material.onBeforeCompile = shader => {
      shader.uniforms.cloth = { value: textile };
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 weavePoint;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nweavePoint = position;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>',
        '#include <common>\nvarying vec3 weavePoint;\nuniform sampler2D cloth;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec2 twill = vec2(weavePoint.x + weavePoint.z*.88,weavePoint.y + weavePoint.z*.45);
          float spacing = max(fwidth(twill.x), fwidth(twill.y));
          float thread = sin(twill.x*1200.0 + .7*sin(twill.y*910.0))*sin(twill.y*1110.0);
          vec3 folded = texture2D(cloth,twill*vec2(2.4,1.51)+vec2(.24,.46)).rgb;
          float foldLight = dot(folded,vec3(.299,.587,.114));
          diffuseColor.rgb *= .99 + .064*thread*(1.0-smoothstep(.0006,.0034,spacing)) + (foldLight-.52)*.76;
        `);
    };
  }
  materials.set(key, material);
  return material;
}

export function modelMesh(name) {
  if (!models.has(name)) {
    const model = new THREE.Group();
    const groups = new Map();
    for (const data of assets[name]) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(data.positions, 3));
      geo.setIndex(data.indices);
      geo.computeVertexNormals();
      if (data.decal) {
        const uv = [];
        const positions = geo.attributes.position;
        const { left, right, start, end } = data.bounds;
        for (let i = 0; i < positions.count; i++) {
          uv.push((positions.getX(i) - left) / (right - left), (-positions.getZ(i) - start) / (end - start));
        }
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      }
      const material = materialFor(data);
      if (!groups.has(material)) groups.set(material, []);
      groups.get(material).push(geo);
    }
    for (const [material, shapes] of groups) {
      const geometry = shapes.length === 1 ? shapes[0] : mergeGeometries(shapes);
      model.add(new THREE.Mesh(geometry, material));
    }
    models.set(name, model);
  }
  return models.get(name).clone();
}
