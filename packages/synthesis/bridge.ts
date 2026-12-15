// Read delayed output while the synth reloads. Writing the blended signal
// back into the ring also smooths the seam for buffers shorter than the gap.
export class Bridge {
  private left: Float32Array;
  private right: Float32Array;
  private cursor = 0;
  private filled = 0;
  private remaining = 0;
  private delay = 0;
  private fade = 1;
  private mix = 0;
  constructor(private rate: number) {
    this.left = new Float32Array(Math.ceil(rate * 0.3) + 1);
    this.right = new Float32Array(this.left.length);
  }
  // Match a short section of the recent signal to reduce cancellation on entry.
  private alignedDelay(limit: number) {
    const size = this.left.length;
    let best = Infinity,
      delay = limit;
    const min = Math.max(1, limit - Math.ceil(this.rate * 0.012));
    for (let d = limit - 64; d >= min; d--) {
      let error = 0;
      for (let j = 1; j <= 64; j += 4) {
        const a = (this.cursor + size - j) % size,
          b = (a + size - d) % size;
        const l = this.left[a] - this.left[b],
          r = this.right[a] - this.right[b];
        error += l * l + r * r;
        if (error >= best) break;
      }
      if (error < best) {
        best = error;
        delay = d;
      }
    }
    return delay;
  }
  cover(ms: number, buffer: number, fade: number) {
    const samples = this.rate / 1000;
    if (this.filled < samples * 20) return;
    if (!this.mix)
      this.delay = this.alignedDelay(
        Math.min(this.filled, Math.round(samples * buffer)),
      );
    this.fade = Math.max(1, Math.round(samples * fade));
    this.remaining = Math.ceil(samples * ms);
  }
  reset() {
    this.filled = this.remaining = this.mix = 0;
  }
  process(input: Float32Array[], output: Float32Array[]) {
    const a = input[0],
      b = input[1] ?? a;
    const size = this.left.length;
    for (let i = 0; i < output[0].length; i++) {
      // Only sample a fresh tail on the next transition, even at short intervals.
      if (this.remaining > 0) {
        this.filled = 0;
        this.remaining--;
        this.mix = Math.min(1, this.mix + 1 / (0.005 * this.rate));
      } else {
        this.mix = Math.max(0, this.mix - 1 / this.fade);
        if (!this.mix && this.filled < size - 1) this.filled++;
      }
      const read = (this.cursor + size - this.delay) % size;
      const wet = this.mix * this.mix * (3 - 2 * this.mix);
      const l = (a?.[i] ?? 0) * (1 - wet) + this.left[read] * wet;
      const r = (b?.[i] ?? 0) * (1 - wet) + this.right[read] * wet;
      this.left[this.cursor] = output[0][i] = l;
      this.right[this.cursor] = output[1][i] = r;
      this.cursor = (this.cursor + 1) % size;
    }
  }
}
