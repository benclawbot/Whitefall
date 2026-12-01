import assert from 'node:assert/strict';
import { difficulties, drops, makeSurface, move, newRun, treeCollisions, tricks, valley } from './mountain.mjs';
import { createSnowTracks } from './snow-tracks.mjs';
import { windProfile } from './wind.mjs';

const { height, hitObstacle } = makeSurface();
const dt = 1 / 60;
const step = (run, input, frames) => {
  for (let i = 0; i < frames && !run.finished; i++) move(run, input, dt, height, hitObstacle);
};
for (const drop of drops) {
  for (const difficulty of Object.keys(difficulties)) {
    for (const gear of ['ski', 'snowboard']) {
      const run = newRun(drop, gear, difficulty, height);
      step(run, {}, 60 * 450);
      assert.ok(run.finished && run.z >= valley, `${drop.name} / ${difficulty} / ${gear} must reach the valley`);
      if (drop.z < 0) {
        assert.ok(run.elapsed > 125 && run.distance > 3900, 'Summit routes should be long descents');
        assert.ok(run.y + 1650 < run.start, 'Summit routes need substantial elevation loss');
      }
    }
  }
}
const makeRun = (gear = 'ski', difficulty = 'forgiving') => newRun(drops[0], gear, difficulty, height);
const coast = makeRun(), tuck = makeRun(), braking = makeRun(), left = makeRun(), right = makeRun();
step(coast, {}, 180);
step(tuck, { up: true }, 180);
step(braking, { down: true }, 180);
step(left, { left: true }, 60);
step(right, { right: true }, 60);
assert.ok(tuck.speed > coast.speed + 2);
assert.ok(braking.speed < coast.speed - 2);
assert.ok(left.x > drops[0].x && right.x < drops[0].x);
move(tuck, { jump: true }, dt, height);
assert.ok(tuck.airborne && tuck.jumps === 1);
step(tuck, {}, 240);
assert.ok(!tuck.airborne, 'The snapped surface should catch a jump');
const board = makeRun('snowboard'), expert = makeRun('ski', 'expert');
step(board, { left: true }, 60);
step(expert, { left: true }, 60);
assert.ok(left.heading > board.heading && left.heading > expert.heading);

const flat = () => 600;
const slope = (x, z) => 600 - .65 * z;
const trainingDrop = { x: 0, z: 0 };
const jumpRun = newRun(trainingDrop, 'ski', 'technical', flat);
move(jumpRun, { jump: true }, dt, flat);
let highest = jumpRun.y;
const vertical = jumpRun.vertical;
const heading = jumpRun.heading;
move(jumpRun, { left: true }, dt, flat);
assert.ok(Math.abs(vertical - jumpRun.vertical - 9.81 * dt) < 1e-8);
assert.equal(jumpRun.heading, heading, 'Airborne steering cannot change the jump trajectory');
while (jumpRun.airborne) {
  move(jumpRun, {}, dt, flat);
  highest = Math.max(highest, jumpRun.y);
}
assert.ok(jumpRun.elapsed >= 1.16 && jumpRun.elapsed <= 1.20);
assert.ok(highest > 601.67 && highest < 601.70);
const loaded = newRun(trainingDrop, 'ski', 'technical', flat);
for (let i = 0; i < 25; i++) move(loaded, { jumpHeld: true }, dt, flat);
assert.equal(loaded.airborne, false);
assert.equal(loaded.jumpLoad, 1);
move(loaded, { jump: true }, dt, flat);
assert.ok(loaded.vertical > 6.5, 'Holding jump loads the legs for a bigger takeoff');
const steepJump = newRun(trainingDrop, 'snowboard', 'technical', slope);
steepJump.speed = 18;
move(steepJump, { jump: true }, dt, slope);
assert.ok(steepJump.y < 600 && steepJump.y > slope(steepJump.x, steepJump.z));
assert.ok(steepJump.vertical < 0, 'A steep downhill takeoff retains downward momentum');

for (const [name, trick] of Object.entries(tricks)) {
  const clean = newRun(trainingDrop, 'ski', 'technical', flat);
  move(clean, { jump: true }, dt, flat);
  for (let i = 0; i < 24; i++) move(clean, {}, dt, flat);
  move(clean, { tricks: [name] }, dt, flat);
  while (clean.airborne) move(clean, {}, dt, flat);
  assert.equal(clean.tricksLanded, 1);
  assert.equal(clean.trickNotice, `${trick.skiLabel ?? trick.label} landed`);
}
const buffered = newRun(trainingDrop, 'snowboard', 'technical', flat);
move(buffered, { tricks: ['leftSpin'] }, dt, flat);
for (let i = 0; i < 8; i++) move(buffered, {}, dt, flat);
move(buffered, { jump: true }, dt, flat);
assert.equal(buffered.trick.label, 'Left 360');
const late = newRun(trainingDrop, 'ski', 'technical', flat);
move(late, { jump: true }, dt, flat);
for (let i = 0; i < 60; i++) move(late, {}, dt, flat);
move(late, { tricks: ['backFlip'] }, dt, flat);
while (late.airborne) move(late, {}, dt, flat);
assert.equal(late.tricksLanded, 0);
assert.equal(late.trickNotice, 'Backflip missed · rotation incomplete');

const combo = newRun(trainingDrop, 'snowboard', 'technical', flat);
move(combo, { jump: true, tricks: ['rightSpin', 'indy', 'leftSpin'] }, dt, flat);
for (let i = 0; i < 13; i++) move(combo, {}, dt, flat);
move(combo, { tricks: ['backFlip'] }, dt, flat);
assert.equal(combo.trick.parts.length, 3, 'A jump can combine a spin, a flip and a grab');
while (combo.airborne) move(combo, {}, dt, flat);
assert.equal(combo.tricksLanded, 3);
assert.equal(combo.combosLanded, 1);
assert.equal(combo.trickNotice, 'Special combo · Right 360 + Indy + Backflip');

const pine = { x: 0, z: 1.4, y: flat(), size: 10 };
const collision = treeCollisions([pine]);
assert.equal(collision(0, 0, 0, 3, flat()), pine, 'A fast crossing must hit the trunk');
assert.equal(collision(1, 0, 1, 3, flat()), null);
assert.equal(collision(0, 0, 0, 3, flat() + 12), null);
const crash = newRun(trainingDrop, 'ski', 'technical', flat);
crash.speed = 31;
for (let i = 0; i < 5 && !crash.hit; i++) move(crash, {}, dt, flat, collision);
assert.equal(crash.hitMessage, 'Tree impact');
assert.ok(crash.z < pine.z && crash.speed < 10);
assert.equal(hitObstacle(-32, 2641, -32, 2641, height(-32, 2641)).hitMessage, 'Building impact');
const tracks = createSnowTracks(flat);
const mark = (z, gear, airborne = false) => tracks.mark({ x: 0, z, heading: 0, gear, airborne, speed: 8 });
mark(0, 'ski');
mark(.40, 'ski');
tracks.flush();
const geometry = tracks.mesh.geometry;
assert.equal(geometry.drawRange.count, 24, 'A ski mark has two ribbons');
assert.ok(geometry.attributes.position.getX(0) > 0 && geometry.attributes.position.getX(12) < 0);
mark(1.4, 'ski', true);
mark(3, 'ski');
tracks.flush();
assert.equal(geometry.drawRange.count, 24, 'A jump produces a gap in the tracks');
tracks.breakTrack();
mark(0, 'snowboard');
mark(.40, 'snowboard');
tracks.flush();
assert.equal(geometry.drawRange.count, 48, 'A new run preserves earlier tracks');
assert.ok(geometry.attributes.color.getW(25) > 0 && geometry.attributes.color.getW(36) === 0);
assert.equal(windProfile(0).level, 0);
for (const key of ['level', 'cutoff', 'hiss']) {
  assert.ok(windProfile(10)[key] < windProfile(21)[key] && windProfile(21)[key] < windProfile(32)[key]);
}
console.log('All 24 preset runs, charged jumps, eight tricks, a three-part combo, collisions, snow tracks, and the speed-dependent wind passed.');
