import catalog from './voices.json' with { type: 'json' };

export { normalizeLang } from './lang-codes.ts';

export interface Voice {
  id: string;
  lang: string;
  region: string;
  name: string;
  quality: string;
  path: string;
  size: number;
  license: string;
  /** Non-commercial or unclear licence: never picked by default. */
  restricted?: boolean;
}

const voices = catalog.voices as Voice[];

export const voiceUrl = (path: string) =>
  `https://huggingface.co/rhasspy/piper-voices/resolve/${catalog.revision}/${path}`;

/** Languages the Mozilla models can translate into (English is the pivot). */
const TRANSLATABLE = new Set(
  ('en af ar az be bg bn bs ca cs da de el es et eu fa fi fr gl gu he hi hr hu id is it ja kn ko lt lv ml mr ms nb ' +
    'nl pl pt ro ru sk sl sq sr sv ta te th tl tr ug uk ur vi zh-Hans zh-Hant').split(' '),
);

/** Our voice catalogue follows Piper's codes; everything else uses Mozilla's. */
const voiceLang = (lang: string) => (lang === 'nb' ? 'no' : lang);

const PREFERRED: Record<string, string> = { ru: 'ru_RU-natasha-medium', en: 'en_US-joe-medium' };
const QUALITY = ['medium', 'high', 'low', 'x_low'];

export function voicesFor(lang: string): Voice[] {
  return voices
    .filter((v) => v.lang === voiceLang(lang))
    .sort(
      (a, b) =>
        Number(!!a.restricted) - Number(!!b.restricted) ||
        Number(b.id === PREFERRED[lang]) - Number(a.id === PREFERRED[lang]) ||
        QUALITY.indexOf(a.quality) - QUALITY.indexOf(b.quality),
    );
}

export const pickVoice = (lang: string, saved?: string): Voice | undefined => {
  const list = voicesFor(lang);
  return list.find((v) => v.id === saved) ?? list[0];
};

export const targetLanguages = (): string[] => [...TRANSLATABLE].filter((l) => voicesFor(l).length > 0);
