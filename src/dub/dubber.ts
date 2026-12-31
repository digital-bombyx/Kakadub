import { browser } from 'wxt/browser';
import { decodePcm, PORT, type FromEngine, type ToEngine } from '../protocol';
import type { Segment } from '../segments';
import type { Settings } from '../settings';
import { speedUp, tempo } from './stretch';
import { cursorAt, isStale, slotOf } from './timeline';

const LOOKAHEAD = 60;
const IN_FLIGHT = 2;

export interface Route {
  from: string;
  to: string;
  voice: string;
}

export type DubEvent =
  | { t: 'progress'; loaded: number; total: number }
  | { t: 'speaking' }
  | { t: 'error'; code: 'pair' | 'network' | 'engine'; message: string };

interface Clip {
  pcm: Float32Array<ArrayBuffer>;
  rate: number;
  /** Video speed the phrase was made for. */
  videoRate: number;
}

/** Keeps the synthetic voice in step with a video element. */
export class Dubber {
  private port: ReturnType<typeof browser.runtime.connect>;
  private ctx = new AudioContext();
  private gain = this.ctx.createGain();
  private clips = new Map<number, Clip>();
  /** Requested phrases and the video speed they were requested for. */
  private pending = new Map<number, number>();
  private cursor = 0;
  private source?: AudioBufferSourceNode;
  private ready = false;
  private holding = false;
  private failures = 0;
  private timer: ReturnType<typeof setInterval>;
  private off = new AbortController();
  private userVolume: number;
  private setVolume: number;
  private wasAd = false;
  private running = true;
  private lowered = false;

  constructor(
    private video: HTMLVideoElement,
    private isAd: () => boolean,
    private segments: Segment[],
    route: Route,
    private settings: Settings,
    private emit: (e: DubEvent) => void,
  ) {
    this.userVolume = this.setVolume = video.volume;
    this.gain.connect(this.ctx.destination);
    this.port = browser.runtime.connect({ name: PORT });
    this.port.onMessage.addListener((m: FromEngine) => this.receive(m));
    this.port.onDisconnect.addListener(() => {
      if (!this.off.signal.aborted) this.emit({ t: 'error', code: 'engine', message: 'engine stopped' });
    });
    this.post({ t: 'prepare', ...route });

    const on = (names: string, f: () => void) => {
      for (const n of names.split(' ')) video.addEventListener(n, f, { signal: this.off.signal });
    };
    on('seeking', () => this.resync());
    on('play', () => (this.holding = false));
    on('volumechange', () => {
      if (Math.abs(video.volume - this.setVolume) > 0.005) this.userVolume = this.setVolume = video.volume;
    });
    // Without a click on the page the browser keeps audio blocked (auto mode).
    document.addEventListener('pointerdown', () => !video.paused && void this.ctx.resume(), { signal: this.off.signal });

    this.resync();
    // Hold the video until the first phrase exists, or its start would be silent.
    if (!video.paused && !isAd() && this.needsVoiceSoon()) {
      video.pause();
      this.holding = true;
    }
    this.timer = setInterval(() => this.tick(), 50);
  }

  update(settings: Settings) {
    this.settings = settings;
  }

  stop() {
    this.off.abort();
    clearInterval(this.timer);
    this.port.disconnect();
    this.silence();
    void this.ctx.close();
    if (Math.abs(this.video.volume - this.setVolume) < 0.01) this.video.volume = this.userVolume;
    this.release();
  }

  private post(m: ToEngine) {
    this.port.postMessage(m);
  }

  private needsVoiceSoon(): boolean {
    const s = this.segments[this.cursor];
    return !!s && s.start < this.video.currentTime + 4;
  }

  private release() {
    if (!this.holding) return;
    this.holding = false;
    void this.video.play().catch(() => {});
  }

  private receive(m: FromEngine) {
    if (this.off.signal.aborted) return;
    if (m.t === 'progress') this.emit(m);
    else if (m.t === 'ready') {
      this.ready = true;
      this.pump();
      if (!this.pending.size) this.started();
    } else if (m.t === 'audio') {
      this.failures = 0;
      this.clips.set(m.id, { pcm: decodePcm(m.pcm), rate: m.rate, videoRate: this.pending.get(m.id) ?? 1 });
      this.pending.delete(m.id);
      this.started();
      this.pump();
    } else {
      if (m.id !== undefined) {
        // One bad phrase is skipped; a streak means something is really broken.
        this.pending.delete(m.id);
        this.clips.set(m.id, { pcm: new Float32Array(0), rate: 22050, videoRate: 1 });
        if (++this.failures < 4) return this.pump();
      }
      this.release();
      this.emit(m);
    }
  }

  private started() {
    this.emit({ t: 'speaking' });
    this.release();
  }

  private resync() {
    this.silence();
    this.cursor = cursorAt(this.segments, this.video.currentTime);
    this.pump();
  }

  private silence() {
    if (!this.source) return;
    this.source.onended = null;
    this.source.stop();
    this.source = undefined;
  }

  /** Requests upcoming phrases and forgets distant ones. */
  private pump() {
    if (!this.ready || this.isAd()) return;
    const until = this.video.currentTime + LOOKAHEAD * this.video.playbackRate;
    for (const i of this.clips.keys())
      if (i < this.cursor - 3 || this.segments[i]!.start > until + 30) this.clips.delete(i);
    for (let i = this.cursor; i < this.segments.length && this.pending.size < IN_FLIGHT; i++) {
      const s = this.segments[i]!;
      if (s.start > until) break;
      if (this.pending.has(i) || (this.clips.has(i) && !this.isRushed(i))) continue;
      this.pending.set(i, this.video.playbackRate);
      this.post({ t: 'say', id: i, text: s.text, slot: slotOf(this.segments, i, this.video.playbackRate) });
    }
  }

  /**
   * Made for a faster video than now. Such a phrase is made again, but the old
   * one stays usable meanwhile: rushed speech is better than none. (Phrases made
   * for a slower video need nothing, they are sped up while playing.)
   */
  private isRushed(i: number): boolean {
    const { currentTime, playbackRate } = this.video;
    return this.clips.get(i)!.videoRate > playbackRate * 1.1 && this.segments[i]!.start > currentTime + 2 * playbackRate;
  }

  /** Follows the video by its state: events may come unpaired and leave us mute. */
  private syncClock() {
    const run = !this.video.paused && !this.video.seeking && this.video.readyState > 2;
    if (run === this.running) return;
    this.running = run;
    void (run ? this.ctx.resume() : this.ctx.suspend());
  }

  private tick() {
    this.syncClock();
    const ad = this.isAd();
    if (ad !== this.wasAd) {
      this.wasAd = ad;
      if (ad) this.silence();
      else this.resync();
    }
    const { video } = this;
    this.gain.gain.value = video.muted ? 0 : this.settings.dubVolume * this.userVolume;
    this.duck(ad);
    if (ad || video.paused || video.seeking || !this.ready) return;

    const t = video.currentTime;
    while (this.cursor < this.segments.length && isStale(this.segments[this.cursor]!, t, video.playbackRate)) this.cursor++;
    const s = this.segments[this.cursor];
    const clip = this.clips.get(this.cursor);
    if (!this.source && s && clip && t >= s.start - 0.05) this.play(clip, s, t);
    this.pump();
  }

  private play(clip: Clip, s: Segment, t: number) {
    const { playbackRate } = this.video;
    const late = Math.max(0, t - s.start) / playbackRate;
    const available = slotOf(this.segments, this.cursor, playbackRate) - late;
    const factor = tempo(clip.pcm.length / clip.rate, available, playbackRate, clip.videoRate);
    const pcm = speedUp(clip.pcm, factor, clip.rate);
    if (import.meta.env.DEV) console.debug('Kakadub play', JSON.stringify({ i: this.cursor, late, factor, sec: pcm.length / clip.rate }));
    const buffer = this.ctx.createBuffer(1, Math.max(1, pcm.length), clip.rate);
    buffer.copyToChannel(pcm, 0);
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.gain);
    source.onended = () => {
      this.source = undefined;
      this.tick();
    };
    source.start();
    this.source = source;
    this.cursor++;
  }

  /** Lowers the original sound while a phrase is spoken or about to be. */
  private duck(ad: boolean) {
    const next = this.segments[this.cursor];
    // Once lowered, stay so over short gaps; otherwise the sound keeps pumping.
    const near = !!next && this.clips.has(this.cursor) && next.start - this.video.currentTime < (this.lowered ? 3 : 0.8);
    this.lowered = !ad && !this.video.paused && (!!this.source || near);
    const factor = this.lowered ? this.settings.originalVolume : 1;
    const goal = this.userVolume * factor;
    const diff = goal - this.setVolume;
    if (Math.abs(diff) < 0.002) return;
    // Set before assigning: volumechange fires later and compares with it.
    this.setVolume = Math.abs(diff) < 0.02 ? goal : this.setVolume + diff * 0.25;
    this.video.volume = this.setVolume;
  }
}
