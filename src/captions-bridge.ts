export const ASK = 'kakadub:ask';
export const ANSWER = 'kakadub:answer';

export type CaptionError = 'none' | 'same' | 'live' | 'blocked';

export interface CaptionRequest {
  id: number;
  videoId: string;
  target: string;
}

export type CaptionAnswer = { id: number } & (
  | { ok: true; lang: string; body: string }
  | { ok: false; error: CaptionError }
);

/** Runs in the isolated world: asks the page-side script for captions. */
export function requestCaptions(videoId: string, target: string): Promise<CaptionAnswer> {
  const id = Math.floor(Math.random() * 1e9);
  return new Promise((resolve) => {
    const done = (a: CaptionAnswer) => {
      clearTimeout(timer);
      document.removeEventListener(ANSWER, listen);
      resolve(a);
    };
    const listen = (e: Event) => {
      const a = JSON.parse((e as CustomEvent<string>).detail) as CaptionAnswer;
      if (a.id === id) done(a);
    };
    const timer = setTimeout(() => done({ id, ok: false, error: 'blocked' }), 25_000);
    document.addEventListener(ANSWER, listen);
    document.dispatchEvent(new CustomEvent(ASK, { detail: JSON.stringify({ id, videoId, target } satisfies CaptionRequest) }));
  });
}
