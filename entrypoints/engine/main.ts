/**
 * Hidden page that owns the models. Chrome opens it as an offscreen document,
 * Firefox as a frame inside the background page; tabs talk to it over a port.
 */
import { browser } from 'wxt/browser';
import { pickVoice } from '@/src/languages';
import { encodePcm, PORT, type FromEngine, type ToEngine } from '@/src/protocol';
import { Speaker } from '@/src/engine/speaker';
import { NetworkError } from '@/src/engine/store';
import { PairError } from '@/src/engine/models';
import { Translator } from '@/src/engine/translator';

const IDLE_MS = 3 * 60_000;
const translator = new Translator();
const speaker = new Speaker();
let queue: Promise<unknown> = Promise.resolve();
let open = 0;
let idle: ReturnType<typeof setTimeout> | undefined;

/** One job at a time: tabs share the models. */
const enqueue = (job: () => Promise<void>) => (queue = queue.then(job, job));

function scheduleUnload() {
  clearTimeout(idle);
  if (open === 0) idle = setTimeout(() => browser.runtime.sendMessage({ t: 'engine-idle' }).catch(() => {}), IDLE_MS);
}

browser.runtime.onConnect.addListener((port) => {
  if (port.name !== PORT) return;
  open++;
  clearTimeout(idle);
  let alive = true;
  let route: { from: string; to: string; voice: string } | undefined;
  const send = (m: FromEngine) => alive && port.postMessage(m);

  port.onDisconnect.addListener(() => {
    alive = false;
    open--;
    scheduleUnload();
  });

  async function prepare(r: { from: string; to: string; voice: string }) {
    const voice = pickVoice(r.to, r.voice);
    if (!voice) throw new PairError(r.to);
    await translator.load(r.from, r.to, (loaded, total) => send({ t: 'progress', stage: 'translator', loaded, total }));
    await speaker.load(voice, (loaded, total) => send({ t: 'progress', stage: 'voice', loaded, total }));
  }

  port.onMessage.addListener((m: ToEngine) => {
    enqueue(async () => {
      if (!alive) return;
      const ref = m.t === 'say' ? { id: m.id } : {};
      try {
        if (m.t === 'prepare') {
          route = m;
          await prepare(m);
          send({ t: 'ready' });
        } else if (route) {
          await prepare(route); // no-op unless another tab switched the models
          const text = await translator.translate(m.text, route.from, route.to);
          const { audio, rate } = await speaker.say(text, m.slot);
          send({ t: 'audio', ...ref, pcm: encodePcm(audio), rate, text } as FromEngine);
        }
      } catch (e) {
        console.error('Kakadub:', e);
        const code = e instanceof PairError ? 'pair' : e instanceof NetworkError ? 'network' : 'engine';
        send({ t: 'error', ...ref, code, message: String((e as Error)?.message ?? e) });
      }
    });
  });
});
