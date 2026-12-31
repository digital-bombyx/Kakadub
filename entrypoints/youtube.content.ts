import { browser } from 'wxt/browser';
import { requestCaptions } from '@/src/captions-bridge';
import { Dubber } from '@/src/dub/dubber';
import { t } from '@/src/i18n';
import { normalizeLang, pickVoice } from '@/src/languages';
import { toSegments } from '@/src/segments';
import { loadSettings, saveSettings } from '@/src/settings';
import { PlayerUI } from '@/src/ui/player';

export default defineContentScript({
  matches: ['https://www.youtube.com/*'],
  runAt: 'document_idle',
  async main() {
    let settings = await loadSettings();
    let dubber: Dubber | undefined;
    /** Grows on every start or stop, so late answers can be recognised. */
    let session = 0;
    let videoId = '';

    const currentId = () =>
      location.pathname === '/watch'
        ? (new URLSearchParams(location.search).get('v') ?? '')
        : (location.pathname.match(/^\/shorts\/([\w-]+)/)?.[1] ?? '');
    const player = () =>
      document.querySelector<HTMLElement>(location.pathname.startsWith('/shorts') ? '#shorts-player' : '#movie_player');

    const ui = new PlayerUI(settings, () => (dubber || busy ? stop() : void start(true)), (next) => {
      const restart = next.target !== settings.target || next.voices[next.target] !== settings.voices[next.target];
      settings = next;
      void saveSettings(next);
      dubber?.update(next);
      if (restart && (dubber || busy)) {
        stop();
        void start(true);
      }
    });
    let busy = false;

    function stop() {
      session++;
      busy = false;
      dubber?.stop();
      dubber = undefined;
      ui.setStatus('off');
    }

    /** `manual` is false in auto mode, where expected refusals stay quiet. */
    async function start(manual: boolean) {
      const mine = ++session;
      const el = player();
      const video = el?.querySelector('video');
      if (!el || !video || !videoId) return;
      busy = true;
      ui.setStatus('loading', t('preparing'));
      const fail = (code: Parameters<typeof t>[0]) => {
        if (mine !== session) return;
        stop();
        if (manual || (code !== 'same' && code !== 'none' && code !== 'live')) ui.setStatus('error', t(code));
      };
      try {
        const target = settings.target;
        const voice = pickVoice(target, settings.voices[target]);
        if (!voice) return fail('pair');
        const captions = await requestCaptions(videoId, target);
        if (mine !== session) return;
        if (!captions.ok) return fail(captions.error);
        const from = normalizeLang(captions.lang);
        const segments = toSegments(JSON.parse(captions.body), from);
        if (!segments.length) return fail('none');
        const started = (await browser.runtime.sendMessage({ t: 'engine-start' })) as { ok: boolean; error?: string };
        if (mine !== session) return;
        if (!started?.ok) throw new Error(started?.error ?? 'engine did not start');

        dubber = new Dubber(video, () => el.classList.contains('ad-showing'), segments, { from, to: target, voice: voice.id }, settings, (e) => {
          if (mine !== session) return;
          if (e.t === 'progress') ui.setStatus('loading', `${t('downloading')} ${Math.min(100, Math.round((e.loaded / e.total) * 100))}%`);
          else if (e.t === 'speaking') {
            if (busy) ui.setStatus('on');
            busy = false;
          } else {
            console.error('Kakadub:', e.message);
            fail(e.code);
          }
        });
      } catch (e) {
        console.error('Kakadub:', e);
        fail('engine');
      }
    }

    function navigate() {
      const el = player();
      if (el) ui.attach(el);
      const id = currentId();
      if (id === videoId && el) return;
      stop();
      videoId = el ? id : '';
      if (videoId && settings.auto) void start(false);
    }

    document.addEventListener('yt-navigate-start', () => videoId && stop());
    document.addEventListener('yt-navigate-finish', navigate);
    navigate();
    // YouTube builds the player late on a cold load and may rebuild it, which
    // throws our button away, so make sure it is still there.
    setInterval(() => {
      if (currentId() && (!videoId || !ui.host.isConnected)) navigate();
    }, 1000);
  },
});
