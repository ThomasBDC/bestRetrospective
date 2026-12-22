/** Petits sons façon console portable, synthétisés : aucun fichier à charger. */
type Sound = 'blip' | 'open' | 'close' | 'found' | 'warp' | 'bump' | 'grab' | 'drop' | 'all';
const NOTES: Record<Sound, [freq: number, at: number, len: number][]> = {
  blip: [[660, 0, 0.025]],
  open: [[523, 0, 0.06], [784, 0.06, 0.09]],
  close: [[784, 0, 0.05], [523, 0.05, 0.07]],
  bump: [[110, 0, 0.07]],
  grab: [[520, 0, 0.05], [760, 0.05, 0.05], [620, 0.1, 0.05], [900, 0.15, 0.08]],
  drop: [[300, 0, 0.05], [150, 0.05, 0.09]],
  warp: [[392, 0, 0.06], [523, 0.06, 0.06], [659, 0.12, 0.06], [1047, 0.18, 0.12]],
  found: [[659, 0, 0.09], [784, 0.09, 0.09], [1047, 0.18, 0.09], [1319, 0.27, 0.25]],
  all: [[523, 0, 0.12], [659, 0.12, 0.12], [784, 0.24, 0.12], [1047, 0.36, 0.2], [784, 0.56, 0.1], [1047, 0.66, 0.5]],
};

export function createAudio(muted: boolean) {
  let ctx: AudioContext | null = null;
  return {
    muted,
    play(sound: Sound) {
      if (this.muted) return;
      ctx ??= new AudioContext();
      if (ctx.state === 'suspended') void ctx.resume();
      for (const [freq, at, len] of NOTES[sound]) {
        const osc = ctx.createOscillator(), gain = ctx.createGain(), t = ctx.currentTime + at;
        osc.type = 'square';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(sound === 'blip' ? 0.012 : 0.035, t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + len);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + len);
      }
    },
    close() { void ctx?.close(); },
  };
}
export type Audio = ReturnType<typeof createAudio>;
