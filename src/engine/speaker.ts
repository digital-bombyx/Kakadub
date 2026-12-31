import type { Voice } from '../languages';
import { voiceUrl } from '../languages';
import type { VoiceConfig } from './phonemes';
import { download, getFile, NetworkError, putFile } from './store';

export class Speaker {
  private worker?: Worker;
  private calls = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void }>();
  private seq = 0;
  private voice = '';

  private call(msg: object, transfer: Transferable[] = []): Promise<any> {
    if (!this.worker) {
      this.worker = new Worker(new URL('./tts.worker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = ({ data }) => {
        const c = this.calls.get(data.id);
        this.calls.delete(data.id);
        if (data.error) c?.reject(new Error(data.error));
        else c?.resolve(data);
      };
      this.worker.onerror = (e) => {
        for (const c of this.calls.values()) c.reject(new Error(e.message));
        this.calls.clear();
      };
    }
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      this.calls.set(id, { resolve, reject });
      this.worker!.postMessage({ ...msg, id }, transfer);
    });
  }

  async load(voice: Voice, progress: (loaded: number, total: number) => void): Promise<void> {
    if (this.voice === voice.id) return;
    const url = voiceUrl(voice.path);
    let saved: { config: VoiceConfig; model: Uint8Array<ArrayBuffer> } | undefined = await getFile(`tts/${url}`);
    if (!saved) {
      let done = 0;
      const [model, config] = await Promise.all([
        download(url, (n) => progress((done += n), voice.size)),
        download(`${url}.json`, () => {}),
      ]);
      if (model.length !== voice.size) throw new NetworkError('incomplete voice file');
      saved = { model, config: JSON.parse(new TextDecoder().decode(config)) };
      await putFile(`tts/${url}`, saved);
    }
    this.voice = '';
    await this.call({ t: 'load', model: saved.model, config: saved.config }, [saved.model.buffer]);
    this.voice = voice.id;
  }

  say(text: string, slot: number): Promise<{ audio: Float32Array; rate: number }> {
    return this.call({ t: 'say', text, slot });
  }
}
