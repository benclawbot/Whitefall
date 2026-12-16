// Run the real game entry point and terrain with a deterministic clock.
// Only browser, WebGL and audio boundaries are faked.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { buildSync } from 'esbuild';
import * as mountain from './mountain.mjs';
const { tricks } = mountain;

const html = readFileSync(new URL('index.html', import.meta.url), 'utf8');
const bundle = buildSync({
  entryPoints: [new URL('game.mjs', import.meta.url).pathname],
  bundle: true, write: false, format: 'cjs', external: ['./view.mjs', './wind.mjs', './mountain.mjs']
}).outputFiles[0].text;

class Element extends EventTarget {
  children = [];
  dataset = {};
  classList = { toggle() {}, remove() {}, add() {} };
  style = {};
  emit(type, fields) {
    const event = Object.assign(new Event(type, { cancelable: true }), fields);
    this.dispatchEvent(event);
    return event;
  }
  setPointerCapture(id) { this.captured = id; }
  setAttribute(name, value) { this[name] = String(value); }
  append(node) { this.children.push(node); }
  focus() {}
}
const elements = new Map();
const el = id => {
  assert.ok(elements.has(id), 'Missing #' + id);
  return elements.get(id);
};
for (const [tag,id] of html.matchAll(/<[^>]*?\bid="([^"]+)"[^>]*>/g)) {
  const element = new Element();
  element.hidden = /\shidden\b/.test(tag);
  elements.set(id, element);
}
const buttons = {};
for (const [tag,kind,name] of html.matchAll(/<button [^>]*data-(ride|trick)="([^"]+)"[^>]*>/g)) {
  const button = buttons[name] = new Element();
  button.dataset[kind] = name;
  for (const [,key,label] of tag.matchAll(/data-(ski|board)="([^"]+)"/g)) button.dataset[key] = label;
}
el('ride-pad').querySelectorAll = selector =>
  Object.values(buttons).filter(button => selector.slice(6, -1) in button.dataset);
assert.equal(el('ride-pad').querySelectorAll('[data-ride]').length, 5);
assert.deepEqual(Object.keys(buttons).filter(name => buttons[name].dataset.trick).sort(), Object.keys(tricks).sort());

const window = new Element(), document = new Element(), canvas = new Element();
const frames = new Map();
let id = 0, now = 0, run, gear = 'ski', restored, windOn, restoreError = false;
document.getElementById = el;
document.createElement = () => new Element();
const view = {
  canvas, pointAt: () => ({ x: 10, z: -900 }),
  begin(rider) { run = rider; },
  restore(rider) { if (restoreError) throw new Error('Simulated interruption'); restored = rider; },
  renderMap() {}, overview() {}, redrawRide() {}, remember() {}, markSnow() {}
};
const errors = [];
runInNewContext(bundle, {
  document, window, console: { error(err) { errors.push(err); } },
  performance: { now: () => now },
  FormData: class { get(name) { return { gear, camera:'first', difficulty:'forgiving' }[name]; } },
  ResizeObserver: class { observe() {} }, HTMLButtonElement: class extends Element {},
  requestAnimationFrame(fn) { frames.set(++id, fn); return id; },
  cancelAnimationFrame(key) { frames.delete(key); },
  require: path => path === './mountain.mjs' ? mountain : ({
    createView: () => view,
    createWind: () => ({ start() { windOn = true; }, stop() { windOn = false; }, update() {} })
  })
});
function advance(ms = 18) {
  now += ms;
  for (const [key, fn] of [...frames]) { frames.delete(key); fn(now); }
}
function press(name, pointerId) {
  buttons[name].emit('pointerdown', { pointerId, button: 0 });
  if (buttons[name].dataset.ride) assert.equal(buttons[name].captured, pointerId);
}
const up = (name, pointerId, type = 'pointerup') => buttons[name].emit(type, { pointerId });
advance(); advance();
canvas.emit('pointerdown', { pointerId: 1, button:0, clientX: 12, clientY: 17 });
canvas.emit('pointerup', { pointerId: 1 });
assert.match(el('status').textContent, /slope/);
const preset = el('map-markers').children[1];
preset.emit('click');
assert.equal(el('status').textContent, '');
assert.equal(el('drop-name').textContent, 'Glacier Bowl');
assert(canvas.emit('webglcontextlost').defaultPrevented);
preset.emit('click');
assert.match(el('status').textContent, /Restoring/);
assert(el('start').disabled);
el('setup').emit('submit');
assert.equal(run, undefined);
canvas.emit('webglcontextrestored');
assert.equal(el('status').textContent, '');
assert(!el('start').disabled);
assert.equal(preset['aria-pressed'], 'true');

for (gear of ['ski','snowboard']) {
  el('setup').emit('submit');
  assert.equal(el('ride-title').textContent, 'Glacier Bowl');
  assert.equal(buttons.indy.textContent, gear === 'ski' ? 'Safety' : 'Indy');
  const speed = run.speed;
  press('left', 1); press('down', 2); advance(100);
  assert(run.steering > 0 && run.speed < speed);
  up('down', 2);
  press('up', 2); advance();
  assert(run.steering > 0 && run.tuck);
  up('up', 2);
  press('jumpHeld', 3); advance();
  up('jumpHeld', 3, 'pointercancel'); advance();
  assert.equal(run.jumps, 0);
  press('jumpHeld', 4); advance(100); advance(100);
  assert(run.jumpLoad > .5);
  up('jumpHeld', 4); up('jumpHeld', 4, 'lostpointercapture'); advance();
  assert(run.airborne && !el('air-pad').hidden);
  press('rightSpin', 5); press('indy', 6); advance();
  assert(run.trick.spin && run.trick.grab && run.steering > 0);
  assert.equal(run.jumps, 1);
  const paused = [run.elapsed, run.z, run.x];
  window.emit('blur');
  assert(!el('ride-pause').hidden && !windOn);
  window.emit('focus'); advance(5000);
  assert.deepEqual([run.elapsed, run.z, run.x], paused);
  assert.equal(frames.size, 0);
  el('resume').emit('click'); advance();
  assert(run.elapsed > paused[0] && run.elapsed < paused[0]+.04 && windOn);
  document.hidden = true;
  document.emit('visibilitychange');
  el('resume').emit('click');
  assert.equal(frames.size, 0);
  document.hidden = false; document.emit('visibilitychange');
  el('resume').emit('click');
  assert.equal(frames.size, 1);
  const elapsed = run.elapsed;
  canvas.emit('webglcontextlost');
  advance(7000);
  assert(el('resume').disabled && !el('graphics-note').hidden && !windOn);
  restoreError = true;
  canvas.emit('webglcontextrestored');
  assert.match(el('graphics-note').textContent, /Reload/);
  assert(el('resume').disabled);
  restoreError = false;
  canvas.emit('webglcontextrestored');
  assert.equal(restored, run);
  assert.equal(run.elapsed, elapsed);
  assert(!el('resume').disabled && el('graphics-note').hidden);
  assert.equal(frames.size, 0);
  el('resume').emit('click'); advance();
  assert(run.elapsed > elapsed);
  el('back').emit('click'); advance();
  assert(!el('base').hidden && !windOn);
}
assert.equal(errors.length, 2);
assert(errors.every(error => error.message === 'Simulated interruption'));
console.log('Ride controls, pause, slope message and graphics-loss events passed with both equipment types.');
