export const bounds = { minX: -2240, maxX: 2240, minZ: -1240, maxZ: 4370 };
export const valley = 3920;
export const baseAltitude = 1620;
const gravity = 9.81;
const jumpImpulse = 5.75;
export const tricks = {
  leftSpin: { group: 'spin', label: 'Left 360', turn: 1, duration: .51 },
  rightSpin: { group: 'spin', label: 'Right 360', turn: -1, duration: .51 },
  frontFlip: { group: 'flip', label: 'Front flip', turn: -1, duration: .55 },
  backFlip: { group: 'flip', label: 'Backflip', turn: 1, duration: .55 },
  indy: { group: 'grab', label: 'Indy', skiLabel: 'Safety', hand: -1, x: -.15, z: .03, duration: .41 },
  melon: { group: 'grab', label: 'Melon', skiLabel: 'Mute', hand: 1, x: .15, skiX: -.15, z: -.07, duration: .41 },
  nose: { group: 'grab', label: 'Nose grab', skiLabel: 'Tip grab', hand: 1, x: -.055, skiX: .15, z: -.74, duration: .45 },
  tail: { group: 'grab', label: 'Tail grab', hand: -1, x: .055, skiX: -.15, z: .70, duration: .45 }
};
export const drops = [
  { name: 'North Face', type: 'Steep face', x: 34, z: -465, detail: 'A steep powder face beneath the main ridgeline.' },
  { name: 'Glacier Bowl', type: 'Open bowl', x: -720, z: -180, detail: 'Open snowfields with room to build speed.' },
  { name: 'Needle Chute', type: 'Narrow chute', x: 660, z: -330, detail: 'A narrow entry between two rock ribs.' },
  { name: 'Stone Hamlet', type: 'Lower valley', x: 2, z: 2603, detail: 'A short line along the old stone houses and into the forest.' }
];
export const lodges = [
  { x: -32, z: 2641, width: 13, length: 18, height: 7.8, yaw: .17, style: 0 },
  { x: 53, z: 2666, width: 15, length: 19, height: 9.5, yaw: -.07, style: 1 },
  { x: -46, z: 2689, width: 17, length: 21, height: 8, yaw: .11, style: 2 },
  { x: 80, z: 2701, width: 12, length: 16, height: 7.2, yaw: -.21, style: 0 },
  { x: -21, z: 2725, width: 11, length: 14, height: 7.9, yaw: .08, style: 1 },
  { x: -59, z: 2733, width: 15, length: 20, height: 9, yaw: -.14, style: 2 },
  { x: 55, z: 2760, width: 17, length: 22, height: 9.2, yaw: -.14, style: 0 },
  { x: 116, z: 2777, width: 14, length: 20, height: 7, yaw: .11, style: 1 },
  { x: -52, z: 2802, width: 19, length: 23, height: 8.2, yaw: -.17, style: 0 }
];

export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = x => x * x * (3 - 2 * x);
const step = (a, b, x) => smooth(clamp((x - a) / (b - a), 0, 1));
const bell = (x, width) => Math.exp(-((x / width) ** 2));

function random(x, z) {
  let bits = Math.imul(x, 374761393) + Math.imul(z, 668265263);
  bits = Math.imul(bits ^ (bits >>> 13), 1274126177);
  return ((bits ^ (bits >>> 16)) >>> 0) / 4294967295;
}

export function noise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const a = smooth(x - ix), b = smooth(z - iz);
  return mix(mix(random(ix, iz), random(ix + 1, iz), a),
    mix(random(ix, iz + 1), random(ix + 1, iz + 1), a), b);
}

export function sculpt(x, z) {
  const upper = 1 - step(460, 2470, z);
  const front = step(-1050, -510, z);
  const drift = 63 * Math.sin(z / 420) + 38 * Math.sin(z / 177);
  const broad = 1 - step(950, 2300, Math.abs(x - drift));
  const grade = 1380 * (1 - step(-630, 2300, z)) + 440 * (1 - step(890, 4110, z));
  const back = 720 * (1 - front);
  const peakBand = bell(z + 670, 560);
  let h = 27 + (grade - back) * (0.48 + .52 * broad);
  h += 225 * peakBand * bell(x + 95, 340);
  h += 325 * peakBand * bell(x - 1020, 435);
  h += 238 * bell(z + 460, 620) * bell(x + 1150, 530);

  const ribs = [
    [-1490, 280, 240, 44, 1730],
    [-951, 135, 185, 38, 1000],
    [-338, 260, 385, 40, 1620],
    [361, 161, 270, 59, 1380],
    [861, 110, 282, 22, 950],
    [1320, 240, 355, 43, 2070],
    [1870, 265, 280, 41, 2300]
  ];
  for (const [center, width, rise, wave, foot] of ribs) {
    const axis = center + drift + wave * Math.sin(z / 185 + center);
    const reach = (1 - step(foot - 920, foot, z)) * (.63 + .37 * front);
    const rib = bell(x - axis, width);
    h += reach * rise * rib * (.74 + .26 * noise(x / 95 + 30, z / 135));
    h += reach * rib ** 2 * 100 * (noise(x / 45, z / 58) - .46);
  }
  h -= 100 * upper * bell(x + 744 - drift * .42, 390);
  h -= 48 * upper * bell(x - 630 + drift * .3, 115);
  h += 120 * bell(z - 1820, 1350) * (1 - bell(x - 85 * Math.sin(z / 460), 900));
  h += (noise(x / 280, z / 330) - .5) * (64 + 78 * upper);
  h += (noise(x / 69 + 1, z / 80) - .5) * (10 + 24 * upper);
  h += (noise(x / 27, z / 31) - .5) * (4 + 7 * upper);
  const snowbanks = noise(x / 24 + noise(x / 78,z / 83) * .55, z / 33);
  h += snowbanks * snowbanks * (1.75 + 3.4 * (1 - upper));
  h += 2.95 * bell(x - 5, 17) * bell(z - 2641, 19);
  return Math.max(8, h);
}

export function makeSurface(columns = 409, rows = 505) {
  const { minX, maxX, minZ, maxZ } = bounds;
  const dx = (maxX - minX) / (columns - 1), dz = (maxZ - minZ) / (rows - 1);
  const heights = new Float32Array(columns * rows);
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      heights[row * columns + col] = sculpt(minX + col * dx, minZ + row * dz);
    }
  }
  function height(x, z) {
    const px = clamp((x - minX) / dx, 0, columns - 1);
    const pz = clamp((z - minZ) / dz, 0, rows - 1);
    const col = Math.min(columns - 2, Math.floor(px)), row = Math.min(rows - 2, Math.floor(pz));
    const a = px - col, b = pz - row, i = row * columns + col;
    const topLeft = heights[i], bottomRight = heights[i + columns + 1];
    return a + b <= 1
      ? topLeft + a * (heights[i + 1] - topLeft) + b * (heights[i + columns] - topLeft)
      : bottomRight + (1 - a) * (heights[i + columns] - bottomRight) + (1 - b) * (heights[i + 1] - bottomRight);
  }
  const trees = [];
  for (let row = 0; row < 55; row++) {
    for (let col = 0; col < 83; col++) {
      const x = -2150 + col * 52 + noise(row * .72 + 50, col) * 45;
      const z = 1460 + row * 49 + noise(row, col * .78 + 69) * 48;
      const y = height(x, z);
      const cluster = noise(x / 146, z / 213);
      const openValley = Math.abs(x - 130 * Math.sin(z / 400)) < 220 + 39 * Math.sin(z / 250);
      if (y < 460 && y > 25 && !openValley && cluster > .42 && noise(row * 1.68, col * 1.76) > .32) {
        trees.push({ x, y, z, size: 4.4 + cluster * 12 });
      }
    }
  }
  for (let i = 0; i < 78; i++) {
    const side = i % 2 ? 1 : -1;
    const x = side * (71 + noise(i * 1.36, 39) * 175);
    const z = 2590 + noise(i * 1.98, 181) * 605;
    if (lodges.some(lodge => Math.hypot(x - lodge.x, z - lodge.z) < 18) ||
      trees.some(tree => Math.hypot(x - tree.x, z - tree.z) < 7.5)) continue;
    const size = 6 + noise(i * 1.25, 50) * 8.4;
    trees.push({ x, y: height(x,z), z, size });
  }
  const hitTree = treeCollisions(trees);
  const buildings = lodges.map(lodge => ({
    ...lodge, sine: Math.sin(lodge.yaw), cosine: Math.cos(lodge.yaw),
    ceiling: height(lodge.x, lodge.z) + lodge.height + 4, hitMessage: 'Building impact'
  }));
  function hitObstacle(x, z, nextX, nextZ, y) {
    if (z > 2605 && z < 2850 && Math.abs(x) < 148) {
      for (const lodge of buildings) {
        if (y > lodge.ceiling) continue;
        const localX = (nextX - lodge.x) * lodge.cosine - (nextZ - lodge.z) * lodge.sine;
        const localZ = (nextX - lodge.x) * lodge.sine + (nextZ - lodge.z) * lodge.cosine;
        if (Math.abs(localX) < lodge.width * .5 + .50 && Math.abs(localZ) < lodge.length * .5 + .50) return lodge;
      }
    }
    return hitTree(x, z, nextX, nextZ, y);
  }
  return { height, heights, rows, columns, dx, dz, trees, hitTree, hitObstacle };
}

export function treeCollisions(trees) {
  const grid = new Map();
  const cell = 52;
  for (const tree of trees) {
    const key = `${Math.floor(tree.x / cell)},${Math.floor(tree.z / cell)}`;
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push(tree);
  }
  return function hitTree(x, z, nextX, nextZ, y) {
    const dx = nextX - x, dz = nextZ - z;
    const distance = dx * dx + dz * dz;
    const clearance = 1.2;
    for (let row = Math.floor((Math.min(z, nextZ) - clearance) / cell); row <= Math.floor((Math.max(z, nextZ) + clearance) / cell); row++) {
      for (let col = Math.floor((Math.min(x, nextX) - clearance) / cell); col <= Math.floor((Math.max(x, nextX) + clearance) / cell); col++) {
        for (const tree of grid.get(`${col},${row}`) ?? []) {
          if (y > tree.y + tree.size) continue;
          const relX = tree.x - x, relZ = tree.z - z;
          const t = distance > 0 ? clamp((relX * dx + relZ * dz) / distance, 0, 1) : 0;
          const radius = .15 * tree.size * .26 + .36;
          if ((relX - t * dx) ** 2 + (relZ - t * dz) ** 2 < radius ** 2) return tree;
        }
      }
    }
    return null;
  };
}

export const difficulties = {
  forgiving: { turn: 1.12, response: 5.6, drag: .057, maximum: 27, impact: 12.5, rockSpeed: 24 },
  technical: { turn: .97, response: 3.4, drag: .043, maximum: 32, impact: 9.5, rockSpeed: 18 },
  expert: { turn: .89, response: 2.45, drag: .031, maximum: 37, impact: 7.6, rockSpeed: 15 }
};

export function newRun(drop, gear, difficulty, height) {
  const ground = height(drop.x, drop.z);
  return {
    x: drop.x, z: drop.z, y: ground, start: ground, heading: 0, steering: 0,
    speed: 5.5, vertical: 0, airborne: false, tuck: false, jumpLoad: 0, landing: 0, distance: 0, elapsed: 0,
    topSpeed: 0, hit: 0, hitMessage: '', jumps: 0, airTime: 0, trick: null, queuedTricks: [],
    trickNotice: '', noticeTime: 0,
    tricksLanded: 0, combosLanded: 0, finished: false, gear, difficulty
  };
}

export function move(run, input, dt, height, hitObstacle) {
  const tune = difficulties[run.difficulty];
  const board = run.gear === 'snowboard';
  const grounded = !run.airborne;
  const steering = (input.left ? 1 : 0) - (input.right ? 1 : 0);
  const tuck = input.up && !input.down;
  run.elapsed += dt;
  run.hit = Math.max(0, run.hit - dt);
  run.landing = Math.max(0, run.landing - dt * 3.8);
  if (grounded && input.jumpHeld) run.jumpLoad = Math.min(1, run.jumpLoad + dt * 2.9);
  run.noticeTime = Math.max(0, run.noticeTime - dt);
  if (input.tricks?.length) {
    for (const key of input.tricks) {
      if (!Object.hasOwn(tricks, key)) continue;
      const spec = tricks[key];
      if (!run.trick?.[spec.group] && !run.queuedTricks.some(queued => queued.spec.group === spec.group)) {
        run.queuedTricks.push({ spec, expires: run.elapsed + .23 });
      }
    }
  }
  run.tuck = tuck;
  run.steering += (steering - run.steering) * Math.min(1, tune.response * dt);
  if (grounded) {
    const response = board ? .85 : 1;
    run.heading = clamp(run.heading + run.steering * tune.turn * response * dt, -1.32, 1.32);
    if (tuck && !steering) run.heading *= 1 - dt * .66;
  }

  const dirX = Math.sin(run.heading), dirZ = Math.cos(run.heading);
  const ground = height(run.x, run.z);
  const slope = clamp((ground - height(run.x + dirX * 12, run.z + dirZ * 12)) / 12, -.9, 1.2);
  if (grounded) {
    const braking = input.down ? 7 + run.speed * .4 : 0;
    const drag = tune.drag * run.speed + .0039 * run.speed ** 2 + Math.abs(run.steering) * (board ? .24 : .55);
    const acceleration = slope * 8.6 + (tuck ? 3.6 : 1.35) - drag - braking;
    run.speed = clamp(run.speed + acceleration * dt, 0, tune.maximum + (board ? 1 : 0));
    if (input.jump) {
      const takeoffGrade = (height(run.x + dirX, run.z + dirZ) - height(run.x - dirX, run.z - dirZ)) / 2;
      const normalImpulse = (jumpImpulse + run.jumpLoad * 1.02) / Math.hypot(1, takeoffGrade);
      run.vertical = run.speed * takeoffGrade + normalImpulse;
      run.speed = Math.max(0, run.speed - takeoffGrade * normalImpulse);
      run.airborne = true;
      run.airTime = 0;
      run.noticeTime = 0;
      run.jumps++;
    }
  }
  if (!input.jumpHeld || run.airborne) run.jumpLoad = Math.max(0, run.jumpLoad - dt * (run.airborne ? 6.8 : 4.2));
  if (run.queuedTricks.length) {
    run.queuedTricks = run.queuedTricks.filter(queued => queued.expires >= run.elapsed);
    if (run.airborne && run.queuedTricks.length) {
      const clearance = Math.max(0, run.y - ground);
      const relativeSpeed = run.vertical + run.speed * slope;
      const remaining = (relativeSpeed + Math.sqrt(relativeSpeed ** 2 + 2 * gravity * clearance)) / gravity;
      run.trick ??= { parts: [], label: '' };
      for (const { spec } of run.queuedTricks) {
        const label = board ? spec.label : spec.skiLabel ?? spec.label;
        const part = { ...spec, label, duration: clamp(remaining - .04, spec.group === 'grab' ? .28 : .34, spec.duration), time: 0 };
        run.trick[spec.group] = part;
        run.trick.parts.push(part);
      }
      run.trick.label = run.trick.parts.map(part => part.label).join(' + ');
      run.queuedTricks.length = 0;
      run.noticeTime = 0;
    }
  }
  const advance = run.speed * dt;
  const x = clamp(run.x + dirX * advance, bounds.minX + 110, bounds.maxX - 110);
  const z = run.z + dirZ * advance;
  const nextGround = height(x, z);
  const projectedY = run.airborne ? run.y + run.vertical * dt - .5 * gravity * dt ** 2 : nextGround;
  const obstacle = hitObstacle?.(run.x, run.z, x, z, Math.min(run.y, projectedY));
  if (obstacle) {
    const side = (obstacle.x - run.x) * dirZ - (obstacle.z - run.z) * dirX;
    run.heading = clamp(run.heading + (side >= 0 ? -.62 : .62), -1.32, 1.32);
    run.speed *= .18;
    run.y = ground;
    run.vertical = 0;
    run.airborne = false;
    run.trick = null;
    run.queuedTricks.length = 0;
    run.landing = .85;
    run.hit = .9;
    run.hitMessage = obstacle.hitMessage ?? 'Tree impact';
    return;
  }
  const localRise = (nextGround - ground) / Math.max(.05, advance);
  run.distance += Math.hypot(x - run.x, z - run.z);
  run.x = x;
  run.z = z;
  if (run.airborne) {
    run.y = projectedY;
    run.vertical -= gravity * dt;
    run.airTime += dt;
    if (run.trick) for (const part of run.trick.parts) part.time += dt;
    if (run.y <= nextGround) {
      const landingSpeed = Math.max(0, (localRise * run.speed - run.vertical) / Math.hypot(1, localRise));
      run.landing = Math.min(1, landingSpeed / 5.5);
      if (landingSpeed > tune.impact) {
        run.speed *= .40;
        run.hit = .8;
        run.hitMessage = 'Hard landing';
      }
      if (run.trick) {
        const completed = run.trick.parts.every(part => part.time + dt * .5 >= part.duration);
        if (completed && landingSpeed <= tune.impact) {
          const combo = run.trick.parts.length > 1;
          run.trickNotice = combo ? `Special combo · ${run.trick.label}` : `${run.trick.label} landed`;
          run.tricksLanded += run.trick.parts.length;
          if (combo) run.combosLanded++;
        } else {
          run.trickNotice = `${run.trick.label} missed${landingSpeed > tune.impact ? ' · hard landing' : ' · rotation incomplete'}`;
          run.speed *= .64;
          run.landing = Math.max(run.landing, .8);
        }
        run.noticeTime = 2.4;
        run.trick = null;
      }
      run.airborne = false;
      run.vertical = 0;
      run.y = nextGround;
    }
  } else {
    run.y = nextGround;
    if (localRise > .92 && run.speed >= tune.rockSpeed && run.hit === 0) {
      run.speed *= .35;
      run.hit = .85;
      run.hitMessage = 'Hard impact';
      run.heading *= .69;
    }
  }
  run.topSpeed = Math.max(run.topSpeed, run.speed);
  run.finished = run.z >= valley;
}
