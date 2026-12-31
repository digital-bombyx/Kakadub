import { normalizeLang } from './lang-codes.ts';

export interface Track {
  baseUrl: string;
  languageCode: string;
  kind?: string;
}

/** Chooses what to voice: human subtitles first, then automatic ones. */
export function chooseTrack(tracks: Track[], target: string): Track | 'none' | 'same' {
  if (!tracks.length) return 'none';
  const auto = tracks.find((t) => t.kind === 'asr');
  const manual = tracks.filter((t) => t.kind !== 'asr');
  const is = (lang: string) => (t: Track) => normalizeLang(t.languageCode) === lang;
  // Automatic captions reveal the language actually spoken in the video.
  const spoken = auto && normalizeLang(auto.languageCode);
  if (spoken === target) return 'same';
  return manual.find(is(target)) ?? (spoken ? manual.find(is(spoken)) : undefined) ?? auto ?? manual.find(is('en')) ?? manual[0]!;
}
