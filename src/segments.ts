/** Turns YouTube's json3 captions into sentences that can be translated and spoken. */

export interface Segment {
  start: number;
  end: number;
  text: string;
}

interface Json3 {
  events?: { tStartMs?: number; dDurationMs?: number; aAppend?: number; segs?: { utf8?: string; tOffsetMs?: number }[] }[];
}

interface Word {
  start: number;
  end: number;
  text: string;
}

const NO_SPACES = /^(ja|zh|th)/;
const SENTENCE_END = /[.!?…。！？]["'”’»)\]]*$/;
const ABBREVIATION = /(?:^|\s)(?:mr|mrs|ms|dr|st|vs|etc|e\.g|i\.e|no|jr|sr|[a-z])\.$/i;
const CLAUSE_END = /[,;:，、；：]$/;

function words(data: Json3, spaced: boolean): Word[] {
  const out: Word[] = [];
  for (const e of data.events ?? []) {
    if (!e.segs || e.aAppend) continue;
    const from = e.tStartMs ?? 0;
    const to = from + (e.dDurationMs ?? 0);
    // Speaker marks and sound descriptions such as [Music] should not be read out.
    const raw = e.segs.map((s) => s.utf8 ?? '').join('');
    if (!raw.replace(/\[[^\]]*\]|\([^)]*\)|[♪♫]/g, '').trim()) continue;
    const timed = e.segs.some((s) => s.tOffsetMs);
    if (timed) {
      const segs = e.segs.filter((s) => s.utf8?.trim());
      segs.forEach((s, i) => {
        const start = from + (s.tOffsetMs ?? 0);
        const next = segs[i + 1];
        // Auto captions stay on screen long after the word; assume at most 0.6 s.
        out.push({ start, end: Math.min(next ? from + (next.tOffsetMs ?? 0) : to, start + 600), text: s.utf8!.trim() });
      });
    } else {
      const clean = raw.replace(/\[[^\]]*\]|[♪♫]/g, ' ').replace(/\s+/g, ' ').trim();
      const parts = spaced ? clean.split(' ') : clean.split(/(?<=[。！？、，])/);
      const total = parts.reduce((n, p) => n + p.length, 0) || 1;
      let at = from;
      for (const p of parts) {
        const end = at + ((to - from) * p.length) / total;
        out.push({ start: at, end, text: p });
        at = end;
      }
    }
  }
  return out.sort((a, b) => a.start - b.start);
}

export function toSegments(data: Json3, lang: string): Segment[] {
  const spaced = !NO_SPACES.test(lang);
  const list = words(data, spaced);
  const punctuated = list.filter((w) => SENTENCE_END.test(w.text)).length > list.length / 60;
  const limit = spaced ? 170 : 70;
  const out: Segment[] = [];
  let cur: Word[] = [];
  let length = 0;

  const flush = () => {
    const text = cur
      .map((w) => w.text)
      .join(spaced ? ' ' : '')
      .replace(/\[[^\]]*\]/g, '')
      .replace(/(^|\s)(>>+|-)\s*/g, '$1')
      .replace(/\s+/g, ' ')
      .trim();
    if (/[\p{L}\p{N}]/u.test(text)) out.push({ start: cur[0]!.start / 1000, end: cur[cur.length - 1]!.end / 1000, text });
    cur = [];
    length = 0;
  };

  list.forEach((w, i) => {
    cur.push(w);
    length += w.text.length + 1;
    const next = list[i + 1];
    if (!next) return;
    const gap = next.start - w.end;
    const sofar = cur.map((x) => x.text).join(' ');
    const sentence = SENTENCE_END.test(w.text) && !(ABBREVIATION.test(sofar) && gap < 500);
    if (
      sentence ||
      gap > 1500 ||
      (!punctuated && length > limit / 4 && gap > 350) ||
      (length > limit * 0.6 && CLAUSE_END.test(w.text)) ||
      length > limit * 1.3 ||
      (!punctuated && length > limit * 0.7)
    )
      flush();
  });
  if (cur.length) flush();
  return out;
}
