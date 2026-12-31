import ESpeak from 'espeak-ng';
import espeakWasm from 'espeak-ng/dist/espeak-ng.wasm?url';
import * as ort from 'onnxruntime-web/wasm';
import ortWasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import { clauses, fixPhonemes, toIds, type VoiceConfig } from './phonemes';
import { spell } from './spell';

ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = { wasm: new URL(ortWasm, self.location.origin).href };

let espeakModule: Promise<WebAssembly.Module> | undefined;
let session: ort.InferenceSession | undefined;
let config: VoiceConfig;
/** Seconds of speech per phoneme id, learned as we go, to hit time slots. */
let pace = 0.03;

async function phonemize(text: string): Promise<string> {
  const parts = clauses(spell(text, config.espeak.voice));
  if (!parts.length) return '';
  espeakModule ??= fetch(espeakWasm).then(async (r) => WebAssembly.compile(await r.arrayBuffer()));
  const compiled = await espeakModule;
  // eSpeak is a command-line program: every run needs a fresh instance.
  const e: any = await (ESpeak as any)({
    arguments: ['--phonout', 'out', '-q', '-b', '1', '--ipa=3', '-v', config.espeak.voice, '-f', 'in'],
    preRun: [(m: any) => m.FS.writeFile('in', parts.map((p) => p.text).join('\n\n'))],
    instantiateWasm: (imports: WebAssembly.Imports, done: (i: WebAssembly.Instance) => void) => {
      WebAssembly.instantiate(compiled, imports).then(done);
      return {};
    },
    print() {},
    printErr() {},
  });
  const lines = (e.FS.readFile('out', { encoding: 'utf8' }) as string).split('\n').map((l) => l.trim()).filter(Boolean);
  // If eSpeak split a clause itself, marks no longer line up; keep only the last.
  if (lines.length !== parts.length) return `${lines.join(' ')}${parts.at(-1)!.mark}`;
  return lines.map((l, i) => l + parts[i]!.mark).join(' ');
}

async function say(text: string, slot: number): Promise<Float32Array> {
  const ids = toIds(fixPhonemes(await phonemize(text), config.espeak.voice), config.phoneme_id_map);
  if (ids.length < 4) return new Float32Array(0);
  const natural = config.inference.length_scale;
  // The model itself speaks faster, so the pitch stays natural.
  const squeeze = Math.max(0.6, Math.min(1, slot / (ids.length * pace)));
  const feeds: Record<string, ort.Tensor> = {
    input: new ort.Tensor('int64', BigInt64Array.from(ids, BigInt), [1, ids.length]),
    input_lengths: new ort.Tensor('int64', BigInt64Array.of(BigInt(ids.length)), [1]),
    scales: new ort.Tensor('float32', Float32Array.of(config.inference.noise_scale, natural * squeeze, config.inference.noise_w), [3]),
  };
  if (session!.inputNames.includes('sid')) feeds.sid = new ort.Tensor('int64', BigInt64Array.of(0n), [1]);
  const result = await session!.run(feeds);
  const audio = trim(result[session!.outputNames[0]!]!.data as Float32Array);
  const seconds = audio.length / config.audio.sample_rate;
  if (ids.length > 40) pace = pace * 0.8 + (seconds / squeeze / ids.length) * 0.2;
  return audio;
}

/** Silence at the edges would eat into the time slot. */
function trim(a: Float32Array): Float32Array {
  const pad = Math.round(config.audio.sample_rate * 0.04);
  let from = 0;
  let to = a.length;
  while (from < to && Math.abs(a[from]!) < 0.01) from++;
  while (to > from && Math.abs(a[to - 1]!) < 0.01) to--;
  return a.slice(Math.max(0, from - pad), Math.min(a.length, to + pad));
}

self.onmessage = async ({ data }) => {
  try {
    if (data.t === 'load') {
      await session?.release();
      session = undefined;
      config = data.config;
      pace = 0.03;
      session = await ort.InferenceSession.create(data.model);
      self.postMessage({ id: data.id });
    } else {
      const audio = await say(data.text, data.slot);
      self.postMessage({ id: data.id, audio, rate: config.audio.sample_rate }, { transfer: [audio.buffer] });
    }
  } catch (e) {
    self.postMessage({ id: data.id, error: String((e as Error)?.message ?? e) });
  }
};
