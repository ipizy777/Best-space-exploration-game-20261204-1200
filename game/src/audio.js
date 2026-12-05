// Sound, synthesized in the browser with WebAudio — no audio files, no network.
// Four short voices: a scan ping, a discovery chime, a rock-hit thud and a soft
// pickup tick. Created lazily on the first user gesture; silent when muted or
// when the browser refuses audio, so the game never depends on it.

export function createAudio() {
  let context = null;
  let muted = false;

  function ensure() {
    if (context !== null) return context;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    } catch {
      context = null;
    }
    return context;
  }

  function tone(frequency, duration, type, gain, slideTo) {
    if (muted) return;
    const ctx = ensure();
    if (ctx === null || ctx.state === 'suspended') return;
    try {
      const oscillator = ctx.createOscillator();
      const amp = ctx.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency, ctx.currentTime);
      if (slideTo) oscillator.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + duration);
      amp.gain.setValueAtTime(gain, ctx.currentTime);
      amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
      oscillator.connect(amp);
      amp.connect(ctx.destination);
      oscillator.start();
      oscillator.stop(ctx.currentTime + duration + 0.02);
    } catch {
      // Audio is garnish: a failure here never stops the game.
    }
  }

  /** Unlock audio on a gesture (browsers block sound before one). */
  function unlock() {
    const ctx = ensure();
    if (ctx !== null && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function scanPing() {
    tone(880, 0.5, 'sine', 0.08, 220);
  }

  function discovery() {
    tone(523.25, 0.22, 'triangle', 0.1);
    window.setTimeout(() => tone(783.99, 0.35, 'triangle', 0.1), 120);
  }

  function hit() {
    tone(140, 0.25, 'square', 0.12, 60);
  }

  function pickup() {
    tone(1174.66, 0.12, 'sine', 0.07);
  }

  function toggleMute() {
    muted = !muted;
    return muted;
  }

  return { unlock, scanPing, discovery, hit, pickup, toggleMute, isMuted: () => muted };
}
