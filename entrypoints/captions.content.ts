/**
 * Page-side script. YouTube only serves captions to requests signed by its own
 * player, so we let the player make one, read the signature from the browser's
 * resource timings and reuse it. No page function is patched.
 */
import { ANSWER, ASK, type CaptionAnswer, type CaptionError, type CaptionRequest } from '@/src/captions-bridge';
import { chooseTrack, type Track } from '@/src/tracks';

export default defineContentScript({
  matches: ['https://www.youtube.com/*'],
  world: 'MAIN',
  runAt: 'document_start',
  main() {
    const signed = new Map<string, URLSearchParams>();
    const waiting = new Set<() => void>();
    new PerformanceObserver((list) => {
      for (const { name } of list.getEntries()) {
        if (!name.includes('/api/timedtext')) continue;
        const q = new URL(name).searchParams;
        if (!q.get('v') || !q.get('pot')) continue;
        signed.set(q.get('v')!, q);
        for (const f of waiting) f();
      }
    }).observe({ type: 'resource', buffered: true });

    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const player = (): any => document.querySelector(location.pathname.startsWith('/shorts') ? '#shorts-player' : '#movie_player');

    async function signature(videoId: string): Promise<URLSearchParams | undefined> {
      if (signed.has(videoId)) return signed.get(videoId);
      const p = player();
      const wasOn = !!p?.isSubtitlesOn?.();
      if (wasOn) p.toggleSubtitles?.();
      p?.toggleSubtitlesOn?.();
      await new Promise<void>((resolve) => {
        const check = () => {
          if (!signed.has(videoId)) return;
          waiting.delete(check);
          resolve();
        };
        waiting.add(check);
        setTimeout(() => (waiting.delete(check), resolve()), 10_000);
      });
      if (!wasOn && p?.isSubtitlesOn?.()) p.toggleSubtitles?.();
      return signed.get(videoId);
    }

    async function captions({ videoId, target }: CaptionRequest): Promise<{ lang: string; body: string } | CaptionError> {
      // During an ad the player describes the ad, so wait for the video itself.
      let data: any;
      for (let i = 0; i < 40; i++) {
        data = player()?.getPlayerResponse?.();
        if (data?.videoDetails?.videoId === videoId && !player().classList.contains('ad-showing')) break;
        await sleep(250);
      }
      if (data?.videoDetails?.videoId !== videoId) return 'blocked';
      if (data.videoDetails.isLive) return 'live';
      const tracks: Track[] = data.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? [];
      const track = chooseTrack(tracks, target);
      if (typeof track === 'string') return track;

      const sig = await signature(videoId);
      const url = new URL(track.baseUrl, location.origin);
      if (url.origin !== location.origin) return 'blocked';
      for (const k of ['pot', 'potc', 'c', 'cver', 'cplayer', 'cbr', 'cbrver', 'cos', 'cosver', 'cplatform', 'xorb', 'xobt', 'xovt'])
        if (sig?.has(k)) url.searchParams.set(k, sig.get(k)!);
      url.searchParams.set('fmt', 'json3');
      const body = await fetch(url, { credentials: 'include' }).then((r) => (r.ok ? r.text() : ''));
      return body ? { lang: track.languageCode, body } : 'blocked';
    }

    document.addEventListener(ASK, async (e) => {
      const req = JSON.parse((e as CustomEvent<string>).detail) as CaptionRequest;
      const r = await captions(req).catch((err) => (console.warn('Kakadub:', err), 'blocked' as const));
      const answer: CaptionAnswer = typeof r === 'string' ? { id: req.id, ok: false, error: r } : { id: req.id, ok: true, ...r };
      document.dispatchEvent(new CustomEvent(ANSWER, { detail: JSON.stringify(answer) }));
    });
  },
});
