// Keys and captured fingers own separate contacts. Releasing one must not
// release the other; a cancelled jump must never launch the rider.
export function createRideInput(pad, canRide, airborne) {
  const state = { left: false, right: false, up: false, down: false, jump: false, jumpHeld: false, tricks: [] };
  const contacts = new Map();
  const buttons = [...pad.querySelectorAll('[data-ride]')];

  function sync() {
    const held = new Set(contacts.values());
    for (const action of ['left', 'right', 'up', 'down', 'jumpHeld']) state[action] = held.has(action);
    for (const button of buttons) button.classList.toggle('held', held.has(button.dataset.ride));
  }

  function press(id, action) {
    if (!canRide() || contacts.has(id) || (action === 'jumpHeld' && airborne())) return;
    contacts.set(id, action);
    sync();
  }

  function release(id, cancelled = false) {
    const action = contacts.get(id);
    if (!contacts.delete(id)) return;
    sync();
    if (action === 'jumpHeld' && !cancelled && !state.jumpHeld && canRide() && !airborne()) state.jump = true;
  }

  for (const button of buttons) {
    button.addEventListener('pointerdown', event => {
      if (!canRide() || event.button !== 0) return;
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      press(event.pointerId, button.dataset.ride);
    });
    button.addEventListener('pointerup', event => release(event.pointerId));
    for (const type of ['pointercancel', 'lostpointercapture']) {
      button.addEventListener(type, event => release(event.pointerId, true));
    }
  }
  for (const button of pad.querySelectorAll('[data-trick]')) {
    button.addEventListener('pointerdown', event => {
      if (!canRide() || event.button !== 0 || !airborne()) return;
      event.preventDefault();
      state.tricks.push(button.dataset.trick);
    });
  }
  pad.addEventListener('contextmenu', event => event.preventDefault());

  function clear() {
    contacts.clear();
    sync();
    state.jump = false;
    state.tricks.length = 0;
  }
  return { state, press, release, clear };
}
