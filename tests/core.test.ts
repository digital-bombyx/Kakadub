import assert from 'node:assert/strict';
import { test } from 'node:test';
import { speedUp, tempo } from '../src/dub/stretch.ts';
import { cursorAt, isStale, slotOf } from '../src/dub/timeline.ts';
import { parseRegistry, parseRemoteSettings, selectModel } from '../src/engine/models.ts';
import { clauses, fixPhonemes, toIds } from '../src/engine/phonemes.ts';
import { spell } from '../src/engine/spell.ts';
import { normalizeLang, pickVoice, targetLanguages, voicesFor } from '../src/languages.ts';
import { toSegments } from '../src/segments.ts';
import { chooseTrack } from '../src/tracks.ts';

const asr = (words: [number, string][]) => ({
  events: [{ tStartMs: 0, dDurationMs: 60_000, segs: words.map(([tOffsetMs, utf8]) => ({ tOffsetMs, utf8 })) }],
});

test('auto captions are joined into sentences, sounds are dropped', () => {
  const s = toSegments(
    { events: [
      { tStartMs: 0, dDurationMs: 2000, segs: [{ utf8: '[Music]' }] },
      { tStartMs: 2000, dDurationMs: 3000, segs: [{ utf8: 'Hello' }, { utf8: ' Dr.', tOffsetMs: 400 }, { utf8: ' Smith.', tOffsetMs: 700 }] },
      { tStartMs: 3500, dDurationMs: 9, aAppend: 1, segs: [{ utf8: '\n' }] },
      { tStartMs: 3600, dDurationMs: 2000, segs: [{ utf8: 'Next' }, { utf8: ' one.', tOffsetMs: 300 }] },
    ] }, 'en');
  assert.deepEqual(s.map((x) => x.text), ['Hello Dr. Smith.', 'Next one.']);
  assert.equal(s[0]!.start, 2);
});

test('captions without punctuation are still cut into short pieces', () => {
  const s = toSegments(asr(Array.from({ length: 200 }, (_, i): [number, string] => [i * 300, 'word'])), 'en');
  assert.ok(s.length > 5);
  assert.ok(s.every((x) => x.text.length < 230));
});

test('manual subtitles split over two lines become one sentence', () => {
  const s = toSegments({ events: [
    { tStartMs: 0, dDurationMs: 2000, segs: [{ utf8: 'This is one\nlong' }] },
    { tStartMs: 2000, dDurationMs: 2000, segs: [{ utf8: 'sentence. And two.' }] },
  ] }, 'en');
  assert.deepEqual(s.map((x) => x.text), ['This is one long sentence.', 'And two.']);
});

test('Japanese is joined without spaces', () => {
  const s = toSegments({ events: [
    { tStartMs: 0, dDurationMs: 1000, segs: [{ utf8: 'こんにちは' }] },
    { tStartMs: 1000, dDurationMs: 1000, segs: [{ utf8: '世界。' }] },
  ] }, 'ja');
  assert.deepEqual(s.map((x) => x.text), ['こんにちは世界。']);
});

test('track choice', () => {
  const t = (languageCode: string, kind?: string) => ({ baseUrl: '', languageCode, kind });
  assert.equal(chooseTrack([], 'ru'), 'none');
  assert.equal(chooseTrack([t('ru', 'asr'), t('en')], 'ru'), 'same');
  assert.equal((chooseTrack([t('en', 'asr'), t('ru'), t('en')], 'ru') as any).languageCode, 'ru');
  assert.equal((chooseTrack([t('en', 'asr'), t('fr'), t('en')], 'ru') as any).kind, undefined);
  assert.equal((chooseTrack([t('de', 'asr'), t('en')], 'ru') as any).languageCode, 'de');
});

test('timeline', () => {
  const s = [{ start: 0, end: 2, text: 'a' }, { start: 3, end: 5, text: 'b' }];
  assert.equal(cursorAt(s, 0.5), 0);
  assert.equal(cursorAt(s, 2.5), 1);
  assert.equal(cursorAt(s, 9), 2);
  assert.equal(slotOf(s, 0, 2), 1.5);
  assert.equal(isStale(s[0]!, 2, 1), false);
  assert.equal(isStale(s[0]!, 4, 1), true);
});

test('Remote Settings: skips Android and nightly builds, takes the newest', () => {
  const r = (version: string, filter_expression = '') =>
    ['model', 'lex', 'vocab'].map((fileType) => ({
      fileType, version, filter_expression, architecture: 'base', sourceLanguage: 'en', targetLanguage: 'ru',
      attachment: { size: 1, location: version },
    }));
  const all = parseRemoteSettings({ data: [...r('3.1', "env.appinfo.OS == 'Android'"), ...r('3.0', "env.appinfo.OS != 'Android'"), ...r('2.0')] });
  assert.equal(selectModel(all, 'en', 'ru').version, '3.0');
  assert.throws(() => selectModel(all, 'en', 'xx'));
});

test('public registry: only released desktop models', () => {
  const m = (releaseStatus: string | null) => ({
    releaseStatus, sourceLanguage: 'en', targetLanguage: 'ru',
    files: { model: { path: `${releaseStatus}/m`, uncompressedHash: 'h' }, lexicalShortlist: { path: 'l' }, vocab: { path: 'v' } },
  });
  const all = parseRegistry({ baseUrl: 'https://x', models: { 'en-ru': [m('Release Android'), m(null), m('Release Desktop')] } });
  assert.equal(all.length, 1);
  assert.deepEqual(selectModel(all, 'en', 'ru').files[0], { type: 'model', url: 'https://x/Release Desktop/m', size: 700000, hash: 'h' });
});

test('clauses keep numbers whole and punctuation outside', () => {
  assert.deepEqual(clauses('Привет, мир! Версия 3.14 — в 10:30'), [
    { text: 'Привет', mark: ',' }, { text: 'мир', mark: '!' }, { text: 'Версия 3.14', mark: ',' }, { text: 'в 10:30', mark: '.' },
  ]);
  assert.deepEqual(clauses('...'), []);
  assert.deepEqual(toIds('(en)a(ru)b', { _: [0], '^': [1], $: [2], a: [3], b: [4], e: [9], n: [9] }), [1, 0, 3, 0, 4, 0, 2]);
});

test('every offered language has a voice, restricted licences are never the default if avoidable', () => {
  assert.ok(targetLanguages().length > 40);
  for (const l of targetLanguages()) {
    const list = voicesFor(l);
    assert.ok(pickVoice(l));
    if (list.some((v) => !v.restricted)) assert.ok(!pickVoice(l)!.restricted, l);
  }
  assert.equal(normalizeLang('zh-TW'), 'zh-Hant');
  assert.equal(normalizeLang('pt-BR'), 'pt');
  assert.equal(normalizeLang('iw'), 'he');
});

test('speeding up shortens speech but keeps its pitch', () => {
  const rate = 22050;
  const tone = Float32Array.from({ length: rate * 3 }, (_, i) => 0.5 * Math.sin((2 * Math.PI * 180 * i) / rate));
  const pitch = (a: Float32Array) => {
    let n = 0;
    for (let i = 1; i < a.length; i++) if (a[i - 1]! < 0 && a[i]! >= 0) n++;
    return n / (a.length / rate);
  };
  for (const factor of [1.3, 2, 3]) {
    const out = speedUp(tone, factor, rate);
    assert.ok(Math.abs(out.length / (tone.length / factor) - 1) < 0.05, `length at ${factor}`);
    assert.ok(Math.abs(pitch(out) - 180) < 6, `pitch at ${factor}: ${pitch(out)}`);
    assert.ok(out.every((v) => Math.abs(v) <= 0.51));
  }
  assert.equal(speedUp(tone, 1, rate), tone);
});

test('tempo is only as fast as needed and calmer at normal speed', () => {
  assert.equal(tempo(2, 3, 1, 1), 1);
  assert.equal(tempo(3, 2, 3, 3), 1.5);
  assert.equal(tempo(9, 1, 1, 1), 1.35);
  assert.equal(tempo(9, 1, 3, 1), 4);
});

test('voices without a licence are not offered', () => {
  for (const l of targetLanguages())
    for (const v of voicesFor(l)) assert.doesNotMatch(v.license, /^\W*(unknown|none)\b|all rights reserved/i, v.id);
  assert.ok(!voicesFor('ru').some((v) => v.name === 'irina'));
});

test('Russian ё keeps its [j] after a vowel, also in decomposed text', () => {
  assert.equal(fixPhonemes('rʌspʌznaˈɵt', 'ru'), 'rʌspʌznajˈɵt');
  assert.equal(fixPhonemes('mʌˈɵ', 'ru'), 'mʌjˈɵ');
  for (const same of ['ʒyvʲˈɵt', 'jˈɵɭka', 'jɪˈɵ'.replace('ˈ', 'jˈ'), 'fsʲˈɵ']) assert.equal(fixPhonemes(same, 'ru'), same);
  assert.equal(fixPhonemes('aˈɵ', 'sv'), 'aˈɵ');
  assert.equal(clauses('узнаёт й'.normalize('NFD'))[0]!.text, 'узнаёт й'.normalize('NFC'));
});

test('language marks with hidden joiners are never spoken', () => {
  const map = { _: [0], '^': [1], $: [2], a: [3], e: [9], n: [9], r: [9], u: [9] };
  assert.deepEqual(toIds('(\u200de\u200dn)a(\u200dr\u200du)', map), [1, 0, 3, 0, 2]);
});

test('Russian notation is written out', () => {
  const cases: [string, string][] = [
    ['28x28 пикселей,', '28 на 28 пикселей,'],
    ['1920×1080', '1920 на 1080'],
    ['28х28х3', '28 на 28 на 3'],
    ['21% и 52% и 11%', '21 процент и 52 процента и 11 процентов'],
    ['$100 и $5 миллионов', '100 долларов и 5 миллионов долларов'],
    ['3 млн $', '3 миллиона долларов'],
    ['Это 5 млн.', 'Это 5 миллионов.'],
    ['5 тыс. человек. 2 млрд рублей', '5 тысяч человек. 2 миллиарда рублей'],
    ['20°C, 1,5 км, 60 км/ч', '20 градусов Цельсия, 1,5 километра, 60 километров в час'],
    ['10,000 и 10 000 и 1.5', '10000 и 10000 и 1,5'],
    ['в 90-х и 1980-е, 2000-х', 'в девяностых и 1900 восьмидесятые, двухтысячных'],
    ['2x быстрее', 'в 2 раза быстрее'],
    ['4K и 3D', '4 ка и 3 дэ'],
    ['x + y = 5', 'икс + игрек = 5'],
    ['и/или, R&D, #1, ~100, >5', 'и или, R и D, номер 1, около 100, больше 5'],
    ['Версия 3.14.1, iPhone X-серии, Xbox и max.x', 'Версия 3.14.1, iPhone икс-серии, Xbox и max.x'],
    ['5 минут, 7 мест, 12 миллионов', '5 минут, 7 мест, 12 миллионов'],
  ];
  for (const [from, to] of cases) assert.equal(spell(from, 'ru'), to);
  assert.equal(spell('28x28 pixels, 5%', 'en-us'), '28 by 28 pixels, 5%');
  assert.equal(spell('28x28', 'fi'), '28x28');
});
