// Alarm tones made in the browser (no audio file). Browsers allow sound only after a tap: call unlock() from one.
const TONES = {
  new: [[880, 0, 0.18], [1175, 0.22, 0.18], [1568, 0.44, 0.32]],
  cancel: [[440, 0, 0.35], [311, 0.42, 0.5]],
  ready: [[1047, 0, 0.15], [1568, 0.18, 0.3]],
};

export function createSound() {
  let ctx = null;
  const context = () => {
    const Ctx = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!ctx && Ctx) ctx = new Ctx();
    return ctx;
  };
  return {
    async unlock() {
      const c = context();
      if (!c) return false;
      try { await c.resume(); } catch { return false; }
      return c.state === 'running';
    },
    /** Returns false when the browser is still blocking sound. */
    play(kind) {
      const c = context();
      if (!c || c.state !== 'running') { c?.resume().catch(() => {}); return false; }
      for (const [freq, at, length] of TONES[kind] ?? []) {
        const osc = c.createOscillator();
        const gain = c.createGain();
        const start = c.currentTime + at;
        osc.type = 'square';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.5, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
        osc.connect(gain).connect(c.destination);
        osc.start(start);
        osc.stop(start + length + 0.02);
      }
      return true;
    },
    close() { ctx?.close().catch(() => {}); ctx = null; },
  };
}
