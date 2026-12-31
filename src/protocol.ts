export type Stage = 'translator' | 'voice';

export type ToEngine =
  | { t: 'prepare'; from: string; to: string; voice: string }
  /** `slot` is how many seconds the phrase may take at normal playback speed. */
  | { t: 'say'; id: number; text: string; slot: number };

export type FromEngine =
  | { t: 'progress'; stage: Stage; loaded: number; total: number }
  | { t: 'ready' }
  | { t: 'audio'; id: number; pcm: string; rate: number; text: string }
  | { t: 'error'; id?: number; code: 'pair' | 'network' | 'engine'; message: string };

export const PORT = 'kakadub-engine';

/** Chrome serialises port messages as JSON, so audio travels as base64 PCM16. */
export function encodePcm(samples: Float32Array): string {
  const bytes = new Uint8Array(samples.length * 2);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < samples.length; i++) view.setInt16(i * 2, Math.max(-1, Math.min(1, samples[i]!)) * 32767, true);
  let s = '';
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s);
}

export function decodePcm(pcm: string): Float32Array<ArrayBuffer> {
  const bin = atob(pcm);
  const out = new Float32Array(bin.length / 2);
  for (let i = 0; i < out.length; i++) {
    const v = bin.charCodeAt(i * 2) | (bin.charCodeAt(i * 2 + 1) << 8);
    out[i] = (v > 32767 ? v - 65536 : v) / 32768;
  }
  return out;
}
