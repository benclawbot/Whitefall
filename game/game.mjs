import { baseAltitude, bounds, drops, makeSurface, move, newRun, valley } from './mountain.mjs';
import { createView } from './view.mjs';
import { createWind } from './wind.mjs';
import { createRideInput } from './ride-input.mjs';

const $ = id => document.getElementById(id);
const setup = $('setup'), base = $('base'), ride = $('ride');
const mapHost = $('map-scene'), rideHost = $('ride-scene');
const modes = {
  forgiving: 'Quick steering and softer landings.',
  technical: 'More speed and less room for hard landings.',
  expert: 'More momentum and a sharper penalty for hitting rock.'
};
const controls = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', Space: 'jumpHeld' };
const trickKeys = { a: 'leftSpin', d: 'rightSpin', w: 'frontFlip', s: 'backFlip', 1: 'indy', 2: 'melon', 3: 'nose', 4: 'tail' };
const airArrows = { ArrowLeft: 'leftSpin', ArrowRight: 'rightSpin', ArrowUp: 'frontFlip', ArrowDown: 'backFlip' };
const pad = $('ride-pad');
const pausePanel = $('ride-pause');
const rideInput = createRideInput(pad, canRide, () => run.airborne);
const input = rideInput.state;
const wind = createWind();
const formatNumber = value => Math.round(value).toLocaleString('en-US');
const formatAltitude = value => `${formatNumber(value + baseAltitude)} m`;
function formatTime(seconds) {
  const rounded = Math.floor(seconds);
  return `${Math.floor(rounded / 60)}:${String(rounded % 60).padStart(2, '0')}`;
}

let surface, view, run, frame = 0, mapFrame = 0, lastTime = 0, accumulator = 0, prevHud = 0;
let selected = drops[0], customDrop, gesture;
let graphicsLost = false;
function canRide() {
  return !!run && !run.finished && !ride.hidden && pausePanel.hidden && !graphicsLost;
}

function status(text, kind = '') {
  $('status').textContent = text;
  $('status').dataset.kind = kind;
}
const markers = [];
function mapUpdate() {
  if (!view || base.hidden || mapFrame || graphicsLost) return;
  mapFrame = requestAnimationFrame(() => {
    mapFrame = 0;
    if (!graphicsLost && !base.hidden) view.renderMap(markers);
  });
}

function addMarker(drop) {
  const marker = document.createElement('button');
  marker.type = 'button';
  marker.className = 'marker';
  marker.textContent = drop.name;
  marker.title = `${drop.detail} ${formatAltitude(surface.height(drop.x, drop.z))}`;
  marker.addEventListener('click', () => chooseDrop(drop));
  $('map-markers').append(marker);
  markers.push([drop, marker]);
}

function chooseDrop(drop) {
  if ($('status').dataset.kind === 'slope') status('');
  selected = drop;
  $('drop-name').textContent = drop.name;
  $('drop-altitude').textContent = formatAltitude(surface.height(drop.x, drop.z));
  $('drop-altitude').title = drop.detail;
  for (const [point, marker] of markers) marker.setAttribute('aria-pressed', point === selected);
  mapUpdate();
}

function pickSlope(x, y) {
  const point = view.pointAt(x, y);
  if (!point) return;
  const limitX = Math.max(Math.abs(bounds.minX), bounds.maxX) - 130;
  if (point.z < -635 || point.z > valley - 550 || Math.abs(point.x) > limitX) {
    status('Choose a slope below the main ridgeline and above the valley.', 'slope');
    return;
  }
  const { height } = surface;
  const side = (height(point.x + 9, point.z) - height(point.x - 9, point.z)) / 18;
  const fall = (height(point.x, point.z + 34) - height(point.x, point.z)) / 34;
  if (surface.hitObstacle(point.x, point.z, point.x, point.z, point.y)) {
    status('Choose a drop point with room to land away from obstacles.', 'slope');
    return;
  }
  if (Math.hypot(side, fall) > 1.2 || fall > .28) {
    status('Choose a snow slope with a clear downhill entry.', 'slope');
    return;
  }
  if (customDrop) {
    const index = markers.findIndex(([drop]) => drop === customDrop);
    markers[index][1].remove();
    markers.splice(index, 1);
  }
  customDrop = { name: 'Custom drop', x: point.x, z: point.z, detail: 'Your selected slope.' };
  addMarker(customDrop);
  chooseDrop(customDrop);
}

function setHelp(open) {
  $('help').hidden = !open;
  $('help-toggle').setAttribute('aria-expanded', open);
  (open ? $('help-close') : $('help-toggle')).focus();
}

function pauseRide() {
  rideInput.clear();
  if (!run || run.finished || ride.hidden) return;
  cancelAnimationFrame(frame);
  wind.stop();
  $('ride-hud').hidden = true;
  pausePanel.hidden = false;
  if (!graphicsLost) $('resume').focus();
}

function resumeRide() {
  if (graphicsLost || document.hidden || pausePanel.hidden || !run || run.finished) return;
  rideInput.clear();
  pausePanel.hidden = true;
  $('ride-hud').hidden = false;
  ride.focus();
  wind.start();
  lastTime = performance.now();
  frame = requestAnimationFrame(tick);
}

function updateAirPad() {
  const hidden = !run.airborne;
  if ($('air-pad').hidden !== hidden) $('air-pad').hidden = hidden;
}

function updateHud() {
  $('speed').textContent = formatNumber(run.speed * 3.6);
  $('altitude').textContent = formatAltitude(run.y);
  $('time').textContent = formatTime(run.elapsed);
  const remaining = Math.max(0, valley - run.z);
  $('remaining').textContent = remaining >= 1000 ? `${(remaining / 1000).toFixed(1)} km` : `${formatNumber(remaining)} m`;
  $('progress').value = (run.z - selected.z) / (valley - selected.z);
  const alert = $('ride-alert');
  const message = run.noticeTime > 0 ? run.trickNotice : run.hit > 0 ? run.hitMessage
    : run.trick?.label || (run.airborne
      ? pad.offsetWidth ? 'Airborne · Tap a trick' : 'Airborne · A/D spin · W/S flip · 1–4 grab'
      : '');
  if (alert.textContent !== message) alert.textContent = message;
}

function start() {
  if (!view || graphicsLost) return;
  const choices = new FormData(setup);
  if (run) view.remember();
  run = newRun(selected, choices.get('gear'), choices.get('difficulty'), surface.height);
  wind.start();
  rideInput.clear();
  pausePanel.hidden = true;
  updateAirPad();
  for (const button of pad.querySelectorAll('[data-ski]')) {
    button.textContent = run.gear === 'ski' ? button.dataset.ski : button.dataset.board;
  }
  $('help').hidden = true;
  $('help-toggle').setAttribute('aria-expanded', 'false');
  $('finish').hidden = true;
  $('ride-hud').hidden = false;
  $('ride-setup').textContent = `${run.gear === 'ski' ? 'SKIS' : 'SNOWBOARD'} · ${run.difficulty.toUpperCase()}`;
  $('ride-title').textContent = selected.name;
  base.hidden = true;
  ride.hidden = false;
  ride.focus();
  view.begin(run, rideHost, choices.get('camera'));
  updateHud();
  view.redrawRide(run, 0);
  lastTime = performance.now();
  accumulator = 0;
  prevHud = 0;
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(tick);
}

function tick(now) {
  if (!canRide()) return;
  const elapsed = Math.max(0, Math.min(.12, (now - lastTime) / 1000));
  lastTime = now;
  accumulator += elapsed;
  const step = 1 / 60;
  while (accumulator >= step && !run.finished) {
    move(run, input, step, surface.height, surface.hitObstacle);
    view.markSnow(run);
    input.jump = false;
    input.tricks.length = 0;
    accumulator -= step;
  }
  updateAirPad();
  view.redrawRide(run, elapsed);
  wind.update(run.speed);
  if (now - prevHud > 95 || run.finished) {
    updateHud();
    prevHud = now;
  }
  if (run.finished) {
    rideInput.clear();
    wind.stop();
    $('finish-time').textContent = formatTime(run.elapsed);
    $('finish-distance').textContent = `${(run.distance / 1000).toFixed(2)} km`;
    $('finish-speed').textContent = `${formatNumber(run.topSpeed * 3.6)} km/h`;
    $('finish-tricks').textContent = run.tricksLanded;
    $('finish-combos').textContent = run.combosLanded ? `${run.combosLanded} combo${run.combosLanded === 1 ? '' : 's'}` : '';
    $('ride-hud').hidden = true;
    $('finish').hidden = false;
    $('again').focus();
  } else {
    frame = requestAnimationFrame(tick);
  }
}

function backToMap() {
  if (ride.hidden || graphicsLost) return;
  cancelAnimationFrame(frame);
  wind.stop();
  rideInput.clear();
  pausePanel.hidden = true;
  const traced = view.remember();
  run = null;
  ride.hidden = true;
  base.hidden = false;
  $('map-hint').textContent = traced ? 'Your last descent is marked in orange.' : 'Click to place a drop · Drag to rotate';
  view.overview(mapHost);
  mapUpdate();
  $('start').focus();
}

function graphicsState(lost, message) {
  graphicsLost = lost;
  for (const id of ['start', 'again', 'resume', 'pause-map', 'finish-back']) $(id).disabled = lost;
  if (!ride.hidden) {
    $('graphics-note').textContent = message;
    $('graphics-note').hidden = !lost;
  } else if (lost || $('status').dataset.kind === 'graphics') {
    status(message, lost ? 'graphics' : '');
  }
}

function init() {
  try {
    surface = makeSurface();
    view = createView(surface, mapHost);
  } catch (error) {
    console.error(error);
    $('status').textContent = 'The mountain needs WebGL 2. Try opening Whitefall in a browser with graphics acceleration enabled.';
    return;
  }
  drops.forEach(addMarker);
  chooseDrop(drops[0]);
  const mainDrop = surface.height(drops[0].x, drops[0].z) - surface.height(0, valley);
  $('map-elevation').textContent = `${formatNumber(mainDrop)} m summit-to-valley descent`;
  $('status').textContent = '';
  $('start').disabled = false;
  view.canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    gesture = null;
    view.canvas.classList.remove('grabbing');
    cancelAnimationFrame(mapFrame);
    mapFrame = 0;
    graphicsState(true, 'Restoring graphics… Reload if this message stays on screen.');
    pauseRide();
  });
  view.canvas.addEventListener('webglcontextrestored', () => {
    if (!graphicsLost) return;
    try {
      // Three.js has already restored its context. Repaint the retained
      // scene before enabling input, without rebuilding the run or drop.
      view.restore(run, markers);
      graphicsState(false, '');
      if (!pausePanel.hidden) $('resume').focus();
    } catch (error) {
      console.error(error);
      graphicsState(true, 'Graphics could not be restored. Reload the game to try again.');
    }
  });
  view.canvas.addEventListener('pointerdown', event => {
    if (graphicsLost || !ride.hidden || event.button !== 0) return;
    gesture = { x: event.clientX, y: event.clientY, last: event.clientX, drag: false };
    view.canvas.setPointerCapture(event.pointerId);
  });
  view.canvas.addEventListener('pointermove', event => {
    if (!gesture) return;
    if (!gesture.drag && Math.hypot(gesture.x - event.clientX, gesture.y - event.clientY) > 5) {
      gesture.drag = true;
      view.canvas.classList.add('grabbing');
    }
    if (gesture.drag) {
      const orbit = view.rotate(event.clientX - gesture.last);
      $('compass-point').style.transform = `rotate(${orbit * -50}deg)`;
      mapUpdate();
    }
    gesture.last = event.clientX;
  });
  view.canvas.addEventListener('pointerup', event => {
    if (gesture && !gesture.drag) pickSlope(event.clientX, event.clientY);
    gesture = null;
    view.canvas.classList.remove('grabbing');
  });
  view.canvas.addEventListener('pointercancel', () => {
    gesture = null;
    view.canvas.classList.remove('grabbing');
  });
  new ResizeObserver(mapUpdate).observe($('map'));
}

setup.addEventListener('submit', event => {
  event.preventDefault();
  start();
});
setup.addEventListener('change', ({ target }) => {
  if (target.name === 'difficulty') $('difficulty-detail').textContent = modes[target.value];
});
$('zoom-in').addEventListener('click', () => { view?.setZoom(1.16); mapUpdate(); });
$('zoom-out').addEventListener('click', () => { view?.setZoom(1 / 1.16); mapUpdate(); });
$('help-toggle').addEventListener('click', () => setHelp($('help').hidden));
$('help-close').addEventListener('click', () => setHelp(false));
$('back').addEventListener('click', backToMap);
$('finish-back').addEventListener('click', backToMap);
$('again').addEventListener('click', start);
$('resume').addEventListener('click', resumeRide);
$('pause-map').addEventListener('click', backToMap);
function toggleWind() {
  const enabled = wind.toggle();
  $('wind-label').textContent = enabled ? 'Wind on' : 'Wind off';
  $('wind-toggle').setAttribute('aria-pressed', enabled);
}
$('wind-toggle').addEventListener('click', event => {
  toggleWind();
  if (event.detail) ride.focus();
});
window.addEventListener('blur', pauseRide);
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseRide(); });
window.addEventListener('keydown', event => {
  if (event.code === 'Escape') {
    if (!ride.hidden) backToMap();
    else if (!$('help').hidden) setHelp(false);
    return;
  }
  if (canRide()) {
    if (event.key.toLowerCase() === 'm' && !event.repeat) {
      toggleWind();
      return;
    }
    const letterTrick = trickKeys[event.key.toLowerCase()];
    const arrowTrick = (run.airborne || input.jump) && airArrows[event.code];
    if (letterTrick || (arrowTrick && !event.repeat)) {
      event.preventDefault();
      if (!event.repeat) input.tricks.push(letterTrick || arrowTrick);
    } else if (controls[event.code]) {
      if (event.code === 'Space' && event.target instanceof HTMLButtonElement) return;
      event.preventDefault();
      if (!event.repeat) rideInput.press(event.code, controls[event.code]);
    }
  } else if (!base.hidden && event.key === '?') {
    setHelp($('help').hidden);
  }
});
window.addEventListener('keyup', event => rideInput.release(event.code));
requestAnimationFrame(init);
