import { browser } from 'wxt/browser';

export default defineBackground(() => {
  const url = browser.runtime.getURL('/engine.html');
  const offscreen = (globalThis as any).chrome?.offscreen;
  let starting: Promise<void> | undefined;
  let frame: HTMLIFrameElement | undefined;

  async function start(): Promise<void> {
    if (import.meta.env.FIREFOX) {
      if (frame) return;
      const el = document.createElement('iframe');
      frame = el;
      await new Promise((resolve) => {
        el.onload = resolve;
        el.src = url;
        document.body.append(el);
      });
      return;
    }
    if (await offscreen.hasDocument()) return;
    await offscreen.createDocument({
      url,
      reasons: ['WORKERS'],
      justification: 'Runs the translation and speech models locally.',
    });
  }

  browser.runtime.onMessage.addListener((m: any, _sender, reply: (r: unknown) => void) => {
    if (m?.t === 'engine-start') {
      starting ??= start().finally(() => (starting = undefined));
      starting.then(() => reply({ ok: true }), (e) => reply({ ok: false, error: String(e) }));
      return true;
    }
    if (m?.t === 'engine-idle') {
      // Closing the page is what actually gives the models' memory back.
      if (import.meta.env.FIREFOX) {
        frame?.remove();
        frame = undefined;
      } else offscreen.closeDocument().catch(() => {});
    }
  });
});
