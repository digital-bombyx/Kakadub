/**
 * Speeds speech up without raising its pitch (WSOLA): overlapping slices are
 * taken further apart than they are put back, each shifted slightly to where
 * its waveform continues the previous one best.
 */
export function speedUp(input: Float32Array<ArrayBuffer>, factor: number, rate: number): Float32Array<ArrayBuffer> {
  const hop = Math.round(rate * 0.015);
  if (factor <= 1.01 || input.length < hop * 6) return input;
  const reach = Math.round(rate * 0.008);
  const out = new Float32Array(Math.ceil(input.length / factor) + hop);
  out.set(input.subarray(0, hop));
  let from = 0;
  let at = hop;
  for (let n = 1; ; n++) {
    // What would naturally follow the slice written last.
    const follow = from + hop;
    const ideal = Math.round(n * hop * factor);
    if (ideal + reach + hop * 2 > input.length || follow + hop > input.length) break;
    let best = ideal;
    let score = -Infinity;
    for (let c = Math.max(0, ideal - reach); c <= ideal + reach; c += 2) {
      let dot = 0;
      let energy = 1e-6;
      for (let i = 0; i < hop; i += 4) {
        const v = input[c + i]!;
        dot += v * input[follow + i]!;
        energy += v * v;
      }
      const s = dot / Math.sqrt(energy);
      if (s > score) {
        score = s;
        best = c;
      }
    }
    for (let i = 0; i < hop; i++) {
      const w = 0.5 - 0.5 * Math.cos((Math.PI * i) / hop);
      out[at + i] = input[follow + i]! * (1 - w) + input[best + i]! * w;
    }
    from = best;
    at += hop;
  }
  const tail = input.subarray(from + hop, Math.min(input.length, from + hop * 2));
  out.set(tail.subarray(0, out.length - at), at);
  return out.slice(0, Math.min(out.length, at + tail.length));
}

/**
 * How much faster a clip must be played to end on time. The limit grows with
 * the video speed: whoever watches at 3x expects fast speech, at 1x nobody does.
 */
export function tempo(duration: number, available: number, videoRate: number, clipRate: number): number {
  const limit = Math.min(4, (1 + 0.35 * videoRate) * Math.max(1, videoRate / clipRate));
  return Math.max(1, Math.min(limit, duration / Math.max(0.2, available)));
}
