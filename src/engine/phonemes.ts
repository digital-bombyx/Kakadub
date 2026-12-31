export interface VoiceConfig {
  audio: { sample_rate: number };
  espeak: { voice: string };
  inference: { noise_scale: number; length_scale: number; noise_w: number };
  num_speakers: number;
  phoneme_id_map: Record<string, number[]>;
}

export interface Clause {
  text: string;
  mark: string;
}

const MARKS: Record<string, string> = { '…': '.', '。': '.', '！': '!', '？': '?', '،': ',', '؛': ';', '؟': '?', '।': '.', '—': ',', '–': ',' };

/** eSpeak swallows punctuation, but the voices need it for intonation. */
export function clauses(text: string): Clause[] {
  const out: Clause[] = [];
  // eSpeak misreads letters stored in two parts, such as й and ё in NFD.
  const plain = text.normalize('NFC').replace(/["«»“”„()[\]{}*_<>|]/g, ' ').replace(/\s+-\s+/g, ', ');
  // A mark only ends a clause before a space, so 3.14 and 10:30 stay whole.
  for (const part of plain.split(/(?<=[.,!?;:…।،؛؟。！？])(?=\s|$)|\s*[—–]\s*/)) {
    const body = part.trim();
    const m = body.match(/[.,!?;:…।،؛؟。！？]+$/);
    const words = m ? body.slice(0, m.index).trim() : body;
    if (!/[\p{L}\p{N}]/u.test(words)) continue;
    const last = m?.[0].at(-1) ?? ',';
    out.push({ text: words.replace(/\s+/g, ' '), mark: MARKS[last] ?? last });
  }
  const end = out.at(-1);
  if (end && end.mark === ',') end.mark = '.';
  return out;
}

/**
 * eSpeak drops the [j] of Russian ё after a vowel: "узнаёт" becomes "узнаот",
 * which the voices slur into "узно". It keeps it for е and at a word start.
 */
export const fixPhonemes = (phonemes: string, lang: string): string =>
  lang === 'ru' ? phonemes.replace(/([aeiouyɑɛɪʌəɵʊæɐɨ]ː?)([ˈˌ]?)ɵ/g, '$1j$2ɵ') : phonemes;

export function toIds(phonemes: string, map: Record<string, number[]>): number[] {
  const pad = map['_'] ?? [0];
  const ids = [...(map['^'] ?? []), ...pad];
  // eSpeak marks foreign words with (en)…(ru), hiding zero-width joiners inside;
  // left in place, the marks would be read aloud.
  for (const c of phonemes.replace(/\u200d/g, '').replace(/\([a-z-]+\)/g, '').normalize('NFD')) if (c !== '_' && map[c]) ids.push(...map[c]!, ...pad);
  return [...ids, ...(map['$'] ?? [])];
}
