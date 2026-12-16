import * as THREE from 'three';
import { bounds, clamp, noise } from './mountain.mjs';
import { createRider } from './rider.mjs';
import { boardStance, modelMesh } from './model-assets.mjs';
import { createSnowTracks } from './snow-tracks.mjs';
import { surfaceTexture } from './snow-texture.mjs';
import { makeHamlet, makeLift } from './alpine.mjs';
import { alpineLandforms, loadCliff } from './alpine-landforms.mjs';
import { driftingPowder } from './powder.mjs';
import panoramaImage from './materials/mont-verdan-panorama.png';
import snowImage from './materials/snow_02-diff.jpg';
import snowNormalImage from './materials/snow_02-nor_gl.jpg';

const mix = THREE.MathUtils.lerp;
const snow = new THREE.Color('#e2ebf5');
const blueSnow = new THREE.Color('#afc9e6');
const rock = new THREE.Color('#536578');
const darkRock = new THREE.Color('#303a44');

const glslNoise = `
float hash(vec2 p) {
  p = fract(p * vec2(.1031, .11369));
  p += dot(p, p.yx + 19.19);
  return fract((p.x + p.y) * p.x);
}
float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.0),f.x),f.y);
}`;

function terrainMesh(surface, texture, loader, cliffPhoto) {
  const { heights, height, columns, rows, dx, dz } = surface;
  const vertices = new Float32Array(heights.length * 3);
  const colors = new Float32Array(vertices.length);
  const indices = new Uint32Array((columns - 1) * (rows - 1) * 6);
  const tint = new THREE.Color();
  const tintRock = new THREE.Color();
  let index = 0;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      const i = row * columns + col;
      const x = bounds.minX + col * dx, z = bounds.minZ + row * dz, y = heights[i];
      vertices.set([x, y, z], i * 3);
      const sx = (height(x - 17, z) - height(x + 17, z)) / 34;
      const sz = (height(x, z - 17) - height(x, z + 17)) / 34;
      const slope = Math.hypot(sx, sz);
      const slabs = noise(x / 31 + z / 140, z / 133) * .76 + noise(x / 143, z / 93) * .24;
      const cliff = clamp((slope - .62 + (slabs - .58) * .8) * 1.77, 0, 1);
      const small = noise(x / 29 + 40, z / 43);
      const shade = [45, 120, 295, 560].reduce((occlusion, offset) => {
        const blocked = (height(x - offset, z - offset * .36) - y) / offset;
        return Math.max(occlusion, clamp((blocked - .43) * .64, 0, .46));
      }, 0);
      tint.copy(snow).lerp(blueSnow, clamp(.1 + shade + (small - .5) * .20, 0, .8));
      tintRock.copy(rock).lerp(darkRock, slabs * .75);
      tint.lerp(tintRock, cliff).multiplyScalar(1 - shade * .47);
      tint.toArray(colors, i * 3);
      if (col + 1 < columns && row + 1 < rows) {
        indices.set([i, i + columns, i + 1, i + 1, i + columns, i + columns + 1], index);
        index += 6;
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .98 });
  const photo = loader.load(snowImage), normalScan = loader.load(snowNormalImage);
  photo.colorSpace = THREE.SRGBColorSpace;
  for (const tile of [photo, normalScan]) {
    tile.wrapS = tile.wrapT = THREE.RepeatWrapping;
    tile.anisotropy = 8;
  }
  const mapContours = { value: 1 };
  material.onBeforeCompile = shader => {
    shader.uniforms.contours = mapContours;
    shader.uniforms.snowAndRock = { value: texture };
    shader.uniforms.snowPhoto = { value: photo };
    shader.uniforms.snowNormal = { value: normalScan };
    shader.uniforms.cliffPhoto = { value: cliffPhoto };
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 surfacePoint;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nsurfacePoint = position;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      uniform float contours;
      uniform sampler2D snowAndRock;
      uniform sampler2D snowPhoto;
      uniform sampler2D snowNormal;
      uniform sampler2D cliffPhoto;
      varying vec3 surfacePoint;
      ${glslNoise}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 ground = surfacePoint.xz;
        float distanceToEye = distance(cameraPosition,surfacePoint);
        float closeDetail = 1.0-smoothstep(45.0,260.0,distanceToEye);
        float mediumDetail = 1.0-smoothstep(120.0,1300.0,distanceToEye);
        float grain = valueNoise(ground*vec2(1.3,1.9))-.5;
        float lumps = valueNoise(ground*vec2(.24,.37))-.5;
        float wind = sin(ground.y*.59 + ground.x*.19 + valueNoise(ground*.12)*6.0);
        float drifts = valueNoise(ground*vec2(.066,.084))-.5;
        float softBank = smoothstep(.18,.86,valueNoise(ground*.43 + vec2(17.0,5.0)))-.48;
        float cliffTint = 1.0-smoothstep(.12,.46,diffuseColor.r);
        vec2 windUV=vec2(ground.x+ground.y*.21,ground.y-ground.x*.16);
        vec4 snowGrain=texture2D(snowAndRock,windUV*.067);
        float windpack=texture2D(snowAndRock,windUV*.008).r-.5;
        float strata=texture2D(snowAndRock,vec2((ground.x+ground.y*.47)*.026,surfacePoint.y*.065)).g-.46;
        vec3 stoneSample = texture2D(cliffPhoto,vec2((ground.x + ground.y*.57)*.049, surfacePoint.y*.065)).rgb;
        float fracturedCliff = dot(stoneSample,vec3(.299,.587,.114))-.23;
        vec2 scanNormal = vec2(0.0);
        float albedo = .58;
        vec2 photoUV = vec2(ground.x*.32 + ground.y*.071, ground.y*.38 - ground.x*.097);
        vec2 dx = dFdx(photoUV), dy = dFdy(photoUV);
        if (closeDetail > .002 && cliffTint < .98) {
          vec3 scan = textureGrad(snowPhoto,photoUV,dx,dy).rgb;
          scanNormal = textureGrad(snowNormal,photoUV,dx,dy).rg-.5;
          albedo = dot(scan,vec3(.299,.587,.114));
        }
        diffuseColor.rgb *= 1.0 + grain*.095*closeDetail + lumps*.135*mediumDetail
          + drifts*.14 + wind*.012*closeDetail + windpack*.15*mediumDetail
          + (softBank*.18*mediumDetail + (snowGrain.r-.5)*.24*closeDetail +
             (albedo-.58)*.14*closeDetail)*(1.0-cliffTint) +
          (strata*.46 + fracturedCliff*.49)*cliffTint;
        float contour = abs(fract(surfacePoint.y/100.0+.5)-.5);
        float reliefLine = 1.0-smoothstep(.002,.013+fwidth(contour)*.55,contour);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(.33,.60,1.05), contours*reliefLine*.50);
      `)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec2 rolling = vec2(valueNoise((ground + vec2(.18,0.0))*.43+vec2(17.0,5.0)),
          valueNoise((ground + vec2(0.0,.18))*.43+vec2(17.0,5.0))) -
          valueNoise(ground*.43+vec2(17.0,5.0));
        vec2 powderNormal = (((snowGrain.ba-vec2(.50196)) + scanNormal*.12) * closeDetail +
          rolling * mediumDetail * .86) * (1.0-cliffTint);
        normal = normalize(normal + mat3(viewMatrix)*vec3(-powderNormal.x,0.0,-powderNormal.y));
      `);
  };
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  return { mesh, mapContours };
}

function sky(loader) {
  const panoramaMix = { value: 0 };
  const panorama = loader.load(panoramaImage, () => { panoramaMix.value = 1; });
  panorama.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthTest: false, depthWrite: false,
    uniforms: { panorama: { value: panorama }, panoramaMix },
    vertexShader: `varying vec3 direction;
      void main(){ direction = position; vec4 clip = projectionMatrix*modelViewMatrix*vec4(position,1.0);
      gl_Position=clip.xyww; }`,
    fragmentShader: `
      varying vec3 direction;
      uniform sampler2D panorama;
      uniform float panoramaMix;
      ${glslNoise}
      void main(){
        vec3 ray=normalize(direction);
        float elevation=max(0.0,ray.y);
        vec3 high=vec3(.095,.252,.435), horizon=vec3(.60,.73,.81);
        vec3 color=mix(horizon,high,pow(smoothstep(0.0,.9,elevation),.47));
        vec2 p=ray.xz/(max(.015,ray.y)+.26)*2.45+vec2(12.1,4.3);
        float c=valueNoise(p)*.52+valueNoise(p*2.04)*.29+valueNoise(p*4.23)*.13+valueNoise(p*9.4)*.06;
    float cloud=smoothstep(.41,.61,c)*smoothstep(.0,.105,elevation)*(.82+.18*valueNoise(p*.8));
        color=mix(color,mix(vec3(.48,.56,.65),vec3(.91,.94,.96),smoothstep(.44,.69,c)),cloud);
        float sun=max(0.0,dot(ray,normalize(vec3(-.75,.52,-.35))));
        color+=vec3(.55,.43,.26)*pow(sun,18.0)*.21;
        vec2 plate=vec2(.5-atan(ray.x,ray.z)/2.24,.38+ray.y/.76);
        vec2 plateEdge=smoothstep(vec2(.0,.035),vec2(.105,.155),plate) *
          (1.0-smoothstep(vec2(.895,.92),vec2(1.0,1.0),plate));
        vec3 vista=texture2D(panorama,clamp(plate,vec2(.0),vec2(1.0))).rgb;
        color=mix(color,vista,plateEdge.x*plateEdge.y*panoramaMix);
        gl_FragColor=vec4(color,1.0);
        #include <colorspace_fragment>
      }`
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(8500, 36, 20), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}

function basinMist() {
  const cloudCanvas = document.createElement('canvas');
  cloudCanvas.width = 512;
  cloudCanvas.height = 192;
  const ctx = cloudCanvas.getContext('2d');
  for (let n = 0; n < 34; n++) {
    const x = 60 + noise(n * 2.1, 5) * 392;
    const y = 71 + noise(n * 2.15, 86) * 46;
    const radius = 22 + noise(n * 2.27, 9) * 44;
    const puff = ctx.createRadialGradient(x,y,2,x,y,radius);
    puff.addColorStop(0,'rgba(233,245,255,.115)');
    puff.addColorStop(.37,'rgba(234,245,255,.075)');
    puff.addColorStop(1,'rgba(236,246,255,0)');
    ctx.fillStyle = puff;
    ctx.fillRect(0,0,512,192);
  }
  const map = new THREE.CanvasTexture(cloudCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const mist = new THREE.Group();
  for (const [x,y,z,w,h] of [[-1550,473,5550,2850,540],[1200,574,6490,3890,620],
    [110,284,4910,2390,345],[-2700,426,3910,1990,406],[2380,434,4870,2750,460]]) {
    const plume = new THREE.Sprite(new THREE.SpriteMaterial({
      map, transparent:true, opacity:.75, depthWrite:false, fog:false
    }));
    plume.position.set(x,y,z);
    plume.scale.set(w,h,1);
    mist.add(plume);
  }
  return mist;
}

function pineCrown(segments, tiers) {
  const crown = new THREE.BufferGeometry();
  const positions = [], colors = [], triangles = [];
  const green = new THREE.Color('#304944'), snow = new THREE.Color('#deeaf0');
  tiers.forEach(([height, span], row) => {
    for (let i = 0; i < segments; i++) {
      const angle = Math.PI * 2 * i / segments;
      const branch = 1 + Math.sin(i * 2.79 + row * .32) * (.17 - row * .016)
        + Math.sin(i * .83) * .07;
      const radius = span * branch;
      positions.push(Math.cos(angle) * radius, height + span * Math.sin(i * 1.71 + row) * .074, Math.sin(angle) * radius);
      const snowLoad = clamp((row - .75) * .44 + .20 * Math.cos(i * 1.96 + row), 0, .94);
      green.clone().lerp(snow, snowLoad).toArray(colors, (row * segments + i) * 3);
      if (row + 1 < tiers.length) {
        const a = row * segments + i, b = row * segments + (i + 1) % segments;
        triangles.push(a, a + segments, b + segments, a, b + segments, b);
      }
    }
  });
  crown.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  crown.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  crown.setIndex(triangles);
  crown.computeVertexNormals();
  return crown;
}

function pines(sites) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .93, side: THREE.DoubleSide });
  const close = new THREE.InstancedMesh(pineCrown(20,
    [[-.49,.60],[-.415,1],[-.30,.83],[-.11,.61],[.17,.39],[.49,.025]]), material, sites.length * 4);
  close.castShadow = true;
  close.receiveShadow = true;
  const distant = new THREE.InstancedMesh(pineCrown(8,
    [[-.44,.81],[-.32,1],[.28,.26],[.49,.025]]), material, sites.length * 3);
  close.frustumCulled = distant.frustumCulled = false;
  const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(.09, .16, 1, 5),
    new THREE.MeshStandardMaterial({ color: '#4b4845' }), sites.length);
  const dummy = new THREE.Object3D();
  const tint = ['#c0d2d7', '#e2e9e8', '#eef4f4', '#b3c5c8'].map(color => new THREE.Color(color));
  sites.forEach(({ x, y, z, size }, i) => {
    dummy.position.set(x, y + size * .22, z);
    dummy.scale.set(size * .26, size * .57, size * .26);
    dummy.rotation.y = i * 1.12;
    dummy.updateMatrix();
    trunk.setMatrixAt(i, dummy.matrix);
  });
  let lastX, lastZ;
  function update(cameraX, cameraZ) {
    if (cameraX === undefined && lastX === undefined && distant.count === sites.length * 3) return;
    if (cameraX !== undefined && Math.hypot(lastX - cameraX, lastZ - cameraZ) < 64) return;
    lastX = cameraX;
    lastZ = cameraZ;
    close.count = distant.count = 0;
    sites.forEach(({ x, y, z, size }, i) => {
      const useDetail = cameraX !== undefined && Math.hypot(x - cameraX, z - cameraZ) < 290;
      const target = useDetail ? close : distant;
      const levels = useDetail ? 4 : 3;
      for (let level = 0; level < levels; level++) {
        const position = level / (levels - 1) * 3;
        dummy.position.set(x, y + size * (.37 + .173 * position), z);
        const spread = size * (.225 - .036 * position);
        dummy.scale.set(spread, size * (.43 - .048 * position), spread);
        dummy.rotation.y = i * 1.12 + level * .91;
        dummy.updateMatrix();
        target.setMatrixAt(target.count, dummy.matrix);
        target.setColorAt(target.count++, tint[(i + level) % tint.length]);
      }
    });
    for (const mesh of [close, distant]) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }
  distant.count = 0;
  update();
  return { group: new THREE.Group().add(close, distant, trunk), update };
}

function cliffSpurs(height) {
  const formations = [];
  for (let row = 0; row < 33; row++) {
    for (let col = 0; col < 47; col++) {
      const x = -1790 + col * 75 + noise(col, row * 1.82) * 61;
      const z = -570 + row * 69 + noise(row, col * 1.76) * 54;
      const sx = (height(x + 23, z) - height(x - 23, z)) / 46;
      const sz = (height(x, z + 25) - height(x, z - 25)) / 50;
      if (Math.abs(sx) > 1.47 && Math.abs(sz) < 1.7 && noise(row * 2.3, col * 2.4) > .55) {
        formations.push({ x, y: height(x, z), z, sx, scale: noise(x / 60, z / 70) });
      }
    }
  }
  const geometry = new THREE.IcosahedronGeometry(1, 1);
  const position = geometry.attributes.position;
  const colors = [];
  const seam = new THREE.Color('#505964'), face = new THREE.Color('#6a7682');
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    const shape = .78 + noise(x * 3.2 + y * .46, z * 4.5) * .53;
    position.setXYZ(i, x * shape + y * .31, y * shape, z * shape + y * .18);
    seam.clone().lerp(face, clamp(.28 + y * .37 + noise(z * 6, x * 6) * .28, 0, 1)).toArray(colors, i * 3);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const mesh = new THREE.InstancedMesh(geometry,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .97 }), formations.length);
  const dummy = new THREE.Object3D();
  formations.forEach(({ x, y, z, sx, scale }, i) => {
    const width = 11 + scale * 14;
    dummy.position.set(x + Math.sign(sx) * width * .64, y - 13, z);
    dummy.scale.set(width, 19 + scale * 30, 9 + scale * 17);
    dummy.rotation.set(.09 + scale * .39, i * 1.31, Math.sign(sx) * (.16 + scale * .32));
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  return mesh;
}

function riderShadow() {
  const mask = document.createElement('canvas');
  mask.width = mask.height = 64;
  const ctx = mask.getContext('2d');
  const gradient = ctx.createRadialGradient(32, 25, 4, 32, 31, 29);
  gradient.addColorStop(0, 'rgba(6,25,39,0.55)');
  gradient.addColorStop(.45, 'rgba(6,25,39,0.30)');
  gradient.addColorStop(1, 'rgba(6,25,39,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  const plane = new THREE.PlaneGeometry(1.65, 3.6, 6, 10).rotateX(-Math.PI / 2);
  const shadow = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(mask), transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
  }));
  shadow.frustumCulled = false;
  shadow.renderOrder = 2;
  return { shadow, base: plane.attributes.position.array.slice() };
}

function firstPersonEquipment(type) {
  const deck = modelMesh(type);
  const board = type === 'snowboard';
  const stance = board ? boardStance : [-1, 1].map(side => ({ x: side * .15, z: .031, yaw: 0 }));
  for (const { x, z, yaw } of stance) {
    const boot = modelMesh(board ? 'softboot' : 'boot');
    boot.position.set(x, .091, z);
    boot.rotation.y = yaw;
    const cuff = modelMesh('shin');
    const ankle = new THREE.Vector3(x, .148, z + .025);
    const underCamera = new THREE.Vector3(x + (board ? .16 : 0), .27, z + .43);
    const axis = underCamera.clone().sub(ankle);
    cuff.position.copy(ankle).lerp(underCamera, .5);
    cuff.scale.y = axis.length();
    cuff.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize());
    deck.add(boot, cuff);
  }
  return deck;
}

export function createView(surface, host) {
  const renderer = new THREE.WebGLRenderer({
    antialias: true, logarithmicDepthBuffer: true, powerPreference: 'high-performance'
  });
  const context = renderer.getContext();
  const debug = context.getExtension('WEBGL_debug_renderer_info');
  const software = debug && /swiftshader|llvmpipe|software/i.test(context.getParameter(debug.UNMASKED_RENDERER_WEBGL));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.type = software ? THREE.BasicShadowMap : THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.domElement.setAttribute('aria-hidden', 'true');
  host.append(renderer.domElement);
  const scene = new THREE.Scene();
  const mapColor = new THREE.Color('#102451');
  scene.background = mapColor;
  const mapCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 2, 21000);
  const rideCamera = new THREE.PerspectiveCamera(70, 1, .18, 22000);
  scene.add(rideCamera);
  const sun = new THREE.DirectionalLight('#fff0db', 2.65);
  sun.position.set(-5600, 3300, -2300);
  sun.castShadow = true;
  const shadowResolution = software ? 768 : 1536;
  sun.shadow.mapSize.set(shadowResolution, shadowResolution);
  Object.assign(sun.shadow.camera, { left:-54, right:54, top:54, bottom:-54, near:15, far:270 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -.00028;
  sun.shadow.normalBias = .12;
  scene.add(new THREE.HemisphereLight('#d1e5ff', '#8493a3', 1.22), sun, sun.target);
  const fog = new THREE.FogExp2('#cbdee8', .000119);
  const loader = new THREE.TextureLoader();
  const cliff = loadCliff(loader);
  const terrain = terrainMesh(surface, surfaceTexture(renderer), loader, cliff);
  const skybox = sky(loader), farMountains = alpineLandforms(cliff), trees = pines(surface.trees);
  const hamlet = makeHamlet(surface.height, loader);
  const lift = makeLift(surface.height);
  const mist = basinMist();
  const grid = new THREE.GridHelper(45000, 93, '#4e74bb', '#365b9f');
  grid.position.y = -25;
  grid.material.transparent = true;
  grid.material.opacity = .67;
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(45000, 45000),
    new THREE.MeshBasicMaterial({ color: mapColor }));
  backdrop.rotation.x = -Math.PI / 2;
  backdrop.position.y = -37;
  scene.add(terrain.mesh, skybox, farMountains, trees.group, cliffSpurs(surface.height), hamlet, lift, mist, grid, backdrop);

  const traceGeometry = new THREE.BufferGeometry();
  const snowTracks = createSnowTracks(surface.height);
  scene.add(snowTracks.mesh);
  const previousGeometry = new THREE.BufferGeometry();
  const previousTrace = new THREE.Line(previousGeometry, new THREE.LineDashedMaterial({
    color: '#ff5b27', dashSize: 46, gapSize: 26, transparent: true, opacity: .95, depthTest: false
  }));
  previousTrace.renderOrder = 4;
  previousTrace.frustumCulled = false;
  scene.add(previousTrace);
  const trackLimit = 4900;
  traceGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(trackLimit * 3), 3)
    .setUsage(THREE.DynamicDrawUsage));
  traceGeometry.setDrawRange(0, 0);
  let trackCount = 0;
  let lastTrack = null;

  const rideGear = { ski: firstPersonEquipment('ski'), snowboard: firstPersonEquipment('snowboard') };
  rideCamera.add(rideGear.ski, rideGear.snowboard);
  const rider = createRider(modelMesh('ski'), modelMesh('snowboard'));
  const riderAnchor = new THREE.Group().add(rider.model);
  riderAnchor.traverse(item => {
    if (item.isMesh) item.receiveShadow = true;
  });
  const contact = riderShadow();
  scene.add(riderAnchor, contact.shadow);
  const powder = driftingPowder(surface.height, software);
  scene.add(powder.mesh);
  const query = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const target = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  let width = 0, height = 0, zoom = 1, orbit = .14, eye = null, direction = 0, playing = false;
  let thirdPerson = false, tuck = 0, touchdown = 0, boardPitch = 0, carve = 0, deckRoll = 0, absorbed = 0, edgeChange = 0;
  let shadowFrame = 0;
  const motion = matchMedia('(prefers-reduced-motion: reduce)').matches ? .30 : 1;

  function size() {
    const parent = renderer.domElement.parentElement;
    const w = parent.clientWidth, h = parent.clientHeight;
    if (w <= 0 || h <= 0 || (width === w && height === h)) return false;
    width = w;
    height = h;
    const budget = Math.sqrt(4700000 / (width * height));
    renderer.setPixelRatio(Math.min(2, budget, Math.max(software ? 1 : 1.2, window.devicePixelRatio || 1)));
    renderer.setSize(w, h, false);
    rideCamera.aspect = w / h;
    rideCamera.updateProjectionMatrix();
    return true;
  }

  function renderMap(markers) {
    size();
    const aspect = width / Math.max(1, height);
    const span = Math.max(2790, 2450 / aspect) / zoom;
    mapCamera.left = -span * aspect;
    mapCamera.right = span * aspect;
    mapCamera.top = span;
    mapCamera.bottom = -span;
    const mapTarget = new THREE.Vector3(0, 615, 1125);
    mapCamera.position.set(Math.sin(orbit) * 5700, 8050, Math.cos(orbit) * 5400 + 1125);
    mapCamera.lookAt(mapTarget);
    mapCamera.updateProjectionMatrix();
    renderer.render(scene, mapCamera);
    for (const [drop, label] of markers) {
      const point = new THREE.Vector3(drop.x, surface.height(drop.x, drop.z) + 31, drop.z);
      point.project(mapCamera);
      label.style.left = `${(point.x + 1) * 50}%`;
      label.style.top = `${(1 - point.y) * 50}%`;
      label.hidden = Math.abs(point.x) > .94 || Math.abs(point.y) > .94;
    }
  }

  function mode(ride, parent) {
    playing = ride;
    parent.append(renderer.domElement);
    scene.background = ride ? null : mapColor;
    scene.fog = ride ? fog : null;
    renderer.shadowMap.enabled = ride;
    skybox.visible = ride;
    farMountains.visible = ride;
    mist.visible = ride;
    hamlet.visible = ride;
    lift.visible = ride;
    grid.visible = !ride;
    backdrop.visible = !ride;
    snowTracks.mesh.visible = ride;
    powder.mesh.visible = ride;
    riderAnchor.visible = ride && thirdPerson;
    contact.shadow.visible = ride && thirdPerson;
    if (!ride) trees.update();
    rideCamera.visible = ride;
    previousTrace.visible = !ride && previousGeometry.attributes.position?.count > 1;
    terrain.mapContours.value = ride ? 0 : 1;
    terrain.mesh.material.needsUpdate = true;
    size();
  }

  function redrawRide(run, dt) {
    size();
    snowTracks.flush();
    const ease = Math.min(1, dt * 13);
    const steeringEase = Math.min(1, dt * 8);
    direction = mix(direction, run.heading, steeringEase);
    tuck = mix(tuck, run.tuck ? 1 : 0, ease);
    touchdown = mix(touchdown, run.landing, ease);
    const carveTarget = run.steering * (.55 + .45 * clamp(run.speed / 9, 0, 1));
    const beforeCarve = carve;
    carve = mix(carve, carveTarget * (run.airborne ? .47 : 1), Math.min(1, dt * 11));
    edgeChange = mix(edgeChange, clamp((carve - beforeCarve) / Math.max(.016, dt) * .22, -1, 1), Math.min(1, dt * 7));
    const dirX = Math.sin(direction), dirZ = Math.cos(direction);
    const ground = surface.height(run.x, run.z);
    const airLift = run.airborne ? Math.max(0, run.y - ground) : 0;
    if (shadowFrame++ % (software ? 6 : 3) === 0) {
      const anchorX = Math.round(run.x * 3) / 3, anchorZ = Math.round(run.z * 3) / 3;
      sun.target.position.set(anchorX, ground, anchorZ);
      sun.position.set(anchorX - 77, ground + 117, anchorZ - 32);
      renderer.shadowMap.needsUpdate = true;
    }
    const grade = (surface.height(run.x + dirX * 35, run.z + dirZ * 35) - ground) / 35;
    const pitch = clamp(grade * .73, -.75, .13) - .067;
    rideCamera.up.copy(up);
    const surfacePitch = Math.atan((surface.height(run.x + dirX * 2, run.z + dirZ * 2) -
      surface.height(run.x - dirX * 2, run.z - dirZ * 2)) / 4);
    absorbed = mix(absorbed, run.airborne ? 0 :
      clamp((surfacePitch - boardPitch) * .23 * (run.speed / 12), -.027, .065), Math.min(1, dt * 6));
    const airPitch = Math.atan2(run.vertical, Math.max(5, run.speed)) * .42;
    boardPitch = mix(boardPitch, run.airborne ? airPitch : surfacePitch, ease);
    const turnAngle = part => {
      if (!part) return 0;
      const p = clamp(part.time / part.duration, 0, 1);
      return Math.PI * 2 * p * p * (3 - 2 * p) * part.turn;
    };
    const spin = turnAngle(run.trick?.spin), flip = turnAngle(run.trick?.flip);
    if (thirdPerson) {
      const back = 3.85 + run.speed * .048 + (run.airborne ? .49 : 0);
      const flank = (run.airborne ? .87 : .56) - carve * .41;
      const bx = run.x - dirX * back - dirZ * flank;
      const bz = run.z - dirZ * back + dirX * flank;
      const head = run.y + 1.18 - tuck * .10;
      let clear = surface.height(bx, bz) + 1.35;
      for (const fraction of [.34, .67]) {
        const floor = surface.height(mix(run.x, bx, fraction), mix(run.z, bz, fraction));
        clear = Math.max(clear, head + (floor + .45 - head) / fraction);
      }
      const goal = Math.max(clear, run.y - airLift * .46 + 2.47 + run.speed * .024);
      eye = Math.max(clear, eye === null ? goal : mix(eye, goal, Math.min(1, dt * 6)));
      rideCamera.position.set(bx, eye, bz);
      const lookY = Math.max(head + .43 - touchdown * .10 - airLift * .46, eye - (back + 2.2) * .71);
      target.set(run.x + dirX * 2.2, lookY, run.z + dirZ * 2.2);
      const crossGrade = (surface.height(run.x - dirZ * .65, run.z + dirX * .65) -
        surface.height(run.x + dirZ * .65, run.z - dirX * .65)) / 1.3;
      const naturalEdge = clamp(Math.atan(crossGrade), -.78, .78);
      deckRoll = mix(deckRoll, (run.airborne ? 0 : naturalEdge) + carve * .21, ease);
      riderAnchor.position.set(run.x, run.y + .075, run.z);
      riderAnchor.rotation.set(boardPitch, Math.PI + direction, deckRoll, 'YXZ');
      rider.model.position.set(0, .74 * (1 - Math.cos(flip)), -.74 * Math.sin(flip));
      const offAxis = run.trick?.spin && run.trick?.flip ? Math.sin(spin * .5) * Math.sin(flip * .5) * .41 : 0;
      rider.model.rotation.set(flip, spin, offAxis, 'YXZ');
      rider.pose(run, { tuck, touchdown, carve, deckRoll, absorbed, airLift, edgeChange });
      const shadow = contact.shadow.geometry.attributes.position;
      const spread = 1 + Math.min(airLift, 8) * .085;
      const shadowOffset = .64 + Math.min(airLift, 12) * .66;
      for (let index = 0; index < shadow.count; index++) {
        const localX = contact.base[index * 3] * spread, localZ = contact.base[index * 3 + 2] * spread;
        const along = localZ + shadowOffset;
        const x = run.x - .384 * localX + .923 * along;
        const z = run.z + .923 * localX + .384 * along;
        shadow.setXYZ(index, x, surface.height(x, z) + .078, z);
      }
      shadow.needsUpdate = true;
      contact.shadow.material.opacity = 1 / (1 + airLift * .52);
    } else {
      const goal = run.y + 1.66 - tuck * .24 - touchdown * .13 - run.jumpLoad * .13;
      eye = Math.max(ground + 1.04, eye === null ? goal : mix(eye, goal, ease));
      rideCamera.position.set(run.x, eye, run.z);
      target.set(run.x + dirX * 40, eye + pitch * 40, run.z + dirZ * 40);
    }
    rideCamera.lookAt(target);
    if (!thirdPerson) {
      rideCamera.rotateX((Math.sin(flip) * .148 + Math.min(airLift, 3) * .022) * motion);
      rideCamera.rotateZ((carve * -.102 + Math.sin(spin) * .145) * motion);
    }
    const fov = thirdPerson ? 57 + run.speed * .23 * motion : 68 + run.speed * .27 * motion;
    if (Math.abs(fov - rideCamera.fov) > .12) {
      rideCamera.fov = fov;
      rideCamera.updateProjectionMatrix();
    }
    skybox.position.copy(rideCamera.position);
    trees.update(run.x, run.z);
    for (const [type, item] of Object.entries(rideGear)) item.visible = !thirdPerson && type === run.gear;
    if (!thirdPerson) {
      const item = rideGear[run.gear];
      const board = run.gear === 'snowboard';
      const spinSweep = Math.sin(spin) * .28 + (1 - Math.cos(spin)) * .07 * Math.sign(spin);
      const flipLift = (1 - Math.cos(flip)) * .045;
      // Keep the gear in the lower field of view even when the rider tucks or rotates.
      item.position.set(carve * .16 + spinSweep - (board ? .11 : 0),
        -1.02 + tuck * .05 + Math.min(airLift, 2.3) * .032 + flipLift, board ? -.91 : -.79);
      const relativePitch = clamp(boardPitch - Math.atan(pitch), -.24, .15);
      item.rotation.set(relativePitch - .065 + Math.sin(flip) * .38,
        (board ? -.62 : 0) + carve * .23 + Math.sin(spin) * .75, carve * .23 + Math.sin(spin) * .21);
    }
    powder.update(run, carve, dt, height * renderer.getPixelRatio() / (2 * Math.tan(rideCamera.fov * Math.PI / 360)));
    if (!run.airborne && (!lastTrack || Math.hypot(lastTrack.x - run.x, lastTrack.z - run.z) > 2.1) && trackCount < trackLimit) {
      traceGeometry.attributes.position.setXYZ(trackCount++, run.x, surface.height(run.x, run.z) + .18, run.z);
      traceGeometry.attributes.position.needsUpdate = true;
      traceGeometry.setDrawRange(0, trackCount);
      lastTrack = { x: run.x, z: run.z };
    }
    renderer.render(scene, rideCamera);
  }

  function remember() {
    if (trackCount < 2) return false;
    const path = traceGeometry.attributes.position.array.slice(0, trackCount * 3);
    previousGeometry.setAttribute('position', new THREE.BufferAttribute(path, 3));
    previousGeometry.setDrawRange(0, trackCount);
    previousTrace.computeLineDistances();
    return true;
  }

  mode(false, host);
  return {
    canvas: renderer.domElement, renderMap, redrawRide, remember, markSnow: snowTracks.mark,
    restore(run, markers) {
      if (renderer.getContext().isContextLost()) throw new Error('WebGL is still unavailable.');
      width = height = shadowFrame = 0;
      renderer.resetState();
      if (playing) redrawRide(run, 0);
      else renderMap(markers);
    },
    begin(run, parent, perspective) {
      thirdPerson = perspective === 'third';
      powder.reset();
      eye = null;
      tuck = 0;
      touchdown = 0;
      boardPitch = 0;
      carve = 0;
      deckRoll = 0;
      absorbed = 0;
      edgeChange = 0;
      shadowFrame = 0;
      direction = run.heading;
      lastTrack = null;
      snowTracks.breakTrack();
      trackCount = 0;
      traceGeometry.setDrawRange(0, 0);
      mode(true, parent);
    },
    overview(parent) {
      sun.position.set(-5600,3300,-2300);
      sun.target.position.set(0,0,0);
      mode(false, parent);
    },
    setZoom(factor) { zoom = clamp(zoom * factor, .76, 1.44); },
    rotate(movement) { orbit = clamp(orbit + movement * .0026, -.70, .70); return orbit; },
    pointAt(x, y) {
      if (playing) return null;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.set((x - rect.left) / rect.width * 2 - 1, 1 - (y - rect.top) / rect.height * 2);
      query.setFromCamera(pointer, mapCamera);
      return query.intersectObject(terrain.mesh)[0]?.point;
    }
  };
}
