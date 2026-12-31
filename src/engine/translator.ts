import { decompress } from 'fzstd';
import { browser } from 'wxt/browser';
import { parseRegistry, parseRemoteSettings, selectModel, type FileType, type Model, type ModelFile } from './models';
import { download, getFile, NetworkError, putFile } from './store';

const DAY = 86_400_000;

// Mozilla's CDN turns Chromium browsers away, so those use the public registry.
const SOURCE = import.meta.env.FIREFOX
  ? {
      url: 'https://firefox.settings.services.mozilla.com/v1/buckets/main/collections/translations-models-v2/records',
      parse: parseRemoteSettings,
    }
  : {
      url: 'https://storage.googleapis.com/moz-fx-translations-data--303e-prod-translations-data/db/models.json',
      parse: parseRegistry,
    };

async function catalogue(): Promise<Model[]> {
  const cached = await getFile('models');
  if (cached && Date.now() - cached.at < 7 * DAY) return cached.models;
  try {
    const models = SOURCE.parse(JSON.parse(new TextDecoder().decode(await download(SOURCE.url, () => {}))));
    await putFile('models', { at: Date.now(), models });
    return models;
  } catch (e) {
    if (cached) return cached.models;
    throw e;
  }
}

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');

async function unpack(data: Uint8Array<ArrayBuffer>): Promise<ArrayBuffer> {
  if (data[0] === 0x1f && data[1] === 0x8b)
    return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  if (data[0] === 0x28 && data[1] === 0xb5) return decompress(data).slice().buffer as ArrayBuffer;
  return data.slice().buffer; // the server already unpacked it
}

async function file(f: ModelFile, onBytes: (n: number) => void): Promise<ArrayBuffer> {
  const key = `mt/${f.url}`;
  const saved: Uint8Array<ArrayBuffer> | undefined = await getFile(key);
  if (saved) onBytes(f.size);
  const packed = saved ?? (await download(f.url, onBytes));
  const raw = await unpack(packed);
  if (!saved) {
    if (f.hash && hex(await crypto.subtle.digest('SHA-256', raw)) !== f.hash) throw new NetworkError('checksum mismatch');
    await putFile(key, packed);
  }
  return raw;
}

export class Translator {
  private worker?: Worker;
  private ready?: Promise<unknown>;
  private calls = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void }>();
  private seq = 0;
  private loaded: string[] = [];

  private start(): Promise<unknown> {
    if (!this.worker) {
      const worker = new Worker(browser.runtime.getURL('/bergamot/translator-worker.js' as any));
      this.worker = worker;
      worker.onmessage = ({ data }) => {
        const c = this.calls.get(data.id);
        this.calls.delete(data.id);
        if (data.error) c?.reject(new Error(data.error.message ?? 'translator failed'));
        else c?.resolve(data.result);
      };
      worker.onerror = (e) => {
        for (const c of this.calls.values()) c.reject(new Error(e.message));
        this.calls.clear();
      };
      this.ready = this.call('initialize', [{ cacheSize: 0 }]);
    }
    return this.ready!;
  }

  private call(name: string, args: unknown[], transfer: Transferable[] = []): Promise<any> {
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      this.calls.set(id, { resolve, reject });
      this.worker!.postMessage({ id, name, args }, transfer);
    });
  }

  /** Loads the direct model, or both halves of a route through English. */
  async load(from: string, to: string, progress: (loaded: number, total: number) => void): Promise<void> {
    if (from === to) return;
    const legs = from === 'en' || to === 'en' ? [[from, to]] : [[from, 'en'], ['en', to]];
    const route = legs.map((l) => l.join('-'));
    if (route.every((k) => this.loaded.includes(k))) return;
    const all = await catalogue();
    await this.start();
    const sets = legs.map(([a, b]) => ({ a: a!, b: b!, files: selectModel(all, a!, b!).files }));
    const total = sets.flatMap((s) => s.files).reduce((n, r) => n + r.size, 0);
    let done = 0;
    const onBytes = (n: number) => progress((done += n), total);

    for (const s of sets) {
      const key = `${s.a}-${s.b}`;
      if (this.loaded.includes(key)) {
        onBytes(s.files.reduce((n, r) => n + r.size, 0));
        continue;
      }
      const get = async (t: FileType) => {
        const r = s.files.find((f) => f.type === t);
        return r && file(r, onBytes);
      };
      const [model, shortlist, vocab, src, trg] = await Promise.all((['model', 'lex', 'vocab', 'srcvocab', 'trgvocab'] as const).map(get));
      const vocabs = vocab ? [vocab] : [src!, trg!];
      await this.call('loadTranslationModel', [{ from: s.a, to: s.b }, { model, shortlist, vocabs }], [model!, shortlist!, ...vocabs]);
      this.loaded.push(key);
    }
    // Models outside the current route only waste memory.
    for (const old of this.loaded.filter((k) => !route.includes(k))) {
      this.loaded.splice(this.loaded.indexOf(old), 1);
      const [a, b] = split(old);
      await this.call('freeTranslationModel', [{ from: a, to: b }]);
    }
  }

  async translate(text: string, from: string, to: string): Promise<string> {
    if (from === to) return text;
    const models = from === 'en' || to === 'en' ? [{ from, to }] : [{ from, to: 'en' }, { from: 'en', to }];
    const [r] = await this.call('translate', [{ models, texts: [{ text, html: false }] }]);
    return r.target.text;
  }
}

/** "en-zh-Hans" → ["en", "zh-Hans"]; one side is always English. */
const split = (key: string): [string, string] => (key.startsWith('en-') ? ['en', key.slice(3)] : [key.slice(0, -3), 'en']);
