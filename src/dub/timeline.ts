import type { Segment } from '../segments.ts';

/** First phrase still worth starting at time `t`. */
export function cursorAt(segments: Segment[], t: number): number {
  const i = segments.findIndex((s) => s.start >= t - 1);
  return i === -1 ? segments.length : i;
}

/** Real seconds available for phrase `i` before the next one begins. */
export function slotOf(segments: Segment[], i: number, rate: number): number {
  const s = segments[i]!;
  const next = segments[i + 1];
  const end = next ? Math.max(next.start, s.start + 0.8) : s.end + 3;
  return (end - s.start) / rate;
}

/** Too late to start: better to drop a phrase than to talk over the next scene. */
export const isStale = (s: Segment, t: number, rate: number) => (t - s.start) / rate > Math.max(3, (s.end - s.start) * 0.7);
