export function windProfile(speed) {
  const fraction = Math.min(1, Math.max(0, (speed - 1.8) / 35));
  return {
    level: .27 * fraction ** 1.65,
    cutoff: 175 + 1740 * fraction ** 1.46,
    hiss: .013 + .23 * fraction ** 1.85
  };
}

export function createWind() {
  let context, rush, edge, output;
  let enabled = true, riding = false, previous = -100, nextUpdate = 0;

  function start() {
    riding = true;
    if (!enabled) return;
    try {
      if (!context) {
        const Audio = window.AudioContext ?? window.webkitAudioContext;
        if (!Audio) return;
        context = new Audio();
        const buffer = context.createBuffer(1, context.sampleRate * 3, context.sampleRate);
        const samples = buffer.getChannelData(0);
        let body = 0;
        for (let i = 0; i < samples.length; i++) {
          const gust = Math.random() * 2 - 1;
          body = body * .968 + gust * .032;
          samples[i] = body * 1.82 + gust * .31;
        }
        for (let i = 0; i < 160; i++) {
          const w = i / 159;
          samples[i] = samples[samples.length - 160 + i] * (1 - w) + samples[i] * w;
        }
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.loopEnd = (samples.length - 160) / context.sampleRate;
        rush = context.createBiquadFilter();
        rush.type = 'lowpass';
        rush.Q.value = .55;
        rush.frequency.value = 175;
        const air = context.createBiquadFilter();
        air.type = 'bandpass';
        air.frequency.value = 1880;
        air.Q.value = .61;
        edge = context.createGain();
        edge.gain.value = 0;
        output = context.createGain();
        output.gain.value = 0;
        source.connect(rush).connect(output);
        source.connect(air).connect(edge).connect(output);
        output.connect(context.destination);
        source.start();
      }
      if (context.state === 'suspended') context.resume().catch(() => {});
      previous = -100;
    } catch {
      enabled = false;
    }
  }

  function ramp(param, value, time) {
    param.cancelScheduledValues(context.currentTime);
    param.setTargetAtTime(value, context.currentTime, time);
  }

  function update(speed) {
    if (!context || !riding || !enabled || context.currentTime < nextUpdate || Math.abs(previous - speed) < .45) return;
    nextUpdate = context.currentTime + .065;
    previous = speed;
    const profile = windProfile(speed);
    ramp(output.gain, profile.level, .19);
    ramp(rush.frequency, profile.cutoff, .24);
    ramp(edge.gain, profile.hiss, .24);
  }

  function quiet() {
    previous = -100;
    if (output) ramp(output.gain, 0, .11);
  }

  return { start, update, stop() { riding = false; quiet(); }, toggle() {
    enabled = !enabled;
    if (enabled && riding) start();
    else quiet();
    return enabled;
  } };
}
