/** Two soft notes: an answer is done. */
export function ding() {
  try {
    const at = new AudioContext();
    const out = at.createGain();
    out.gain.value = 0.09;
    out.connect(at.destination);
    [587.33, 880].forEach((hz, i) => {
      const from = at.currentTime + 0.02 + i * 0.11;
      const note = at.createOscillator();
      const loud = at.createGain();
      note.frequency.value = hz;
      loud.gain.setValueAtTime(0, from);
      loud.gain.linearRampToValueAtTime(1, from + 0.012);
      loud.gain.exponentialRampToValueAtTime(0.001, from + 0.5);
      note.connect(loud).connect(out);
      note.start(from);
      note.stop(from + 0.55);
    });
    setTimeout(() => void at.close(), 1200);
  } catch {
    /* no sound here */
  }
}
