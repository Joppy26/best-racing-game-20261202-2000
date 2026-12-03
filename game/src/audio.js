// Every sound is synthesised with WebAudio: no audio files, no network. An
// engine hum whose pitch follows speed, a skid hiss, countdown beeps and a
// finish fanfare. It starts only after a user gesture, as browsers require.
export function createAudio() {
  let context = null;
  let engineOsc = null;
  let engineGain = null;
  let skidSource = null;
  let skidGain = null;
  let enabled = true;

  function ensure() {
    if (context) {
      if (context.state === 'suspended') context.resume().catch(() => {});
      return true;
    }
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      engineOsc = context.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 60;
      engineGain = context.createGain();
      engineGain.gain.value = 0;
      const engineFilter = context.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 900;
      engineOsc.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(context.destination);
      engineOsc.start();
      // Skid: looped white noise through a band-pass, silent until drifting.
      const noiseLength = context.sampleRate;
      const buffer = context.createBuffer(1, noiseLength, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < noiseLength; i += 1) data[i] = Math.random() * 2 - 1;
      skidSource = context.createBufferSource();
      skidSource.buffer = buffer;
      skidSource.loop = true;
      const skidFilter = context.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 1400;
      skidGain = context.createGain();
      skidGain.gain.value = 0;
      skidSource.connect(skidFilter);
      skidFilter.connect(skidGain);
      skidGain.connect(context.destination);
      skidSource.start();
    } catch {
      context = null;
      return false;
    }
    return true;
  }

  function beep(frequency, startAt, duration, volume) {
    if (!context) return;
    const osc = context.createOscillator();
    osc.type = 'square';
    osc.frequency.value = frequency;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, startAt);
    gain.gain.linearRampToValueAtTime(volume, startAt + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, startAt + duration);
    osc.connect(gain);
    gain.connect(context.destination);
    osc.start(startAt);
    osc.stop(startAt + duration + 0.05);
  }

  return {
    /** Call from any user gesture: unlocks the audio context. */
    unlock() {
      ensure();
    },
    /** Continuous engine + skid levels, called every frame while racing. */
    update(speed, maxSpeed, drifting, racing) {
      if (!context || !enabled) return;
      const ratio = Math.max(0, Math.min(1, Math.abs(speed) / maxSpeed));
      const target = racing ? 0.028 + ratio * 0.05 : 0;
      engineGain.gain.setTargetAtTime(target, context.currentTime, 0.08);
      engineOsc.frequency.setTargetAtTime(58 + ratio * 165, context.currentTime, 0.08);
      skidGain.gain.setTargetAtTime(drifting && racing ? 0.05 : 0, context.currentTime, 0.05);
    },
    countdownTick(final) {
      if (!ensure()) return;
      beep(final ? 880 : 440, context.currentTime, 0.16, 0.12);
    },
    boost() {
      if (!ensure()) return;
      beep(660, context.currentTime, 0.1, 0.08);
      beep(990, context.currentTime + 0.09, 0.14, 0.08);
    },
    finish() {
      if (!ensure()) return;
      const notes = [523, 659, 784, 1047];
      notes.forEach((note, i) => beep(note, context.currentTime + i * 0.14, 0.22, 0.12));
    },
    toggle() {
      enabled = !enabled;
      if (!enabled && context) {
        engineGain.gain.setTargetAtTime(0, context.currentTime, 0.02);
        skidGain.gain.setTargetAtTime(0, context.currentTime, 0.02);
      }
      return enabled;
    },
    get on() {
      return enabled;
    },
  };
}
