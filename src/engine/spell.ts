/**
 * Writes out notation that eSpeak reads badly: "28x28", "$5", "60 км/ч".
 * To improve another language, add a function to `rules`.
 */

/** The word between two sizes, as in "28 by 28". */
const BY: Record<string, string> = {
  ru: 'на', uk: 'на', be: 'на', bg: 'на', pl: 'na', en: 'by', de: 'mal', nl: 'bij', es: 'por', pt: 'por', it: 'per', fr: 'par',
};

/** Forms for 1, 2 and 5, in that order. */
type Forms = [string, string, string];

const NUM = String.raw`\d+(?:,\d+)?`;
const END = String.raw`(?![\p{L}\p{N}])`;

function count(n: string, [one, few, many]: Forms): string {
  if (n.includes(',')) return few;
  const d = Number(n.slice(-2));
  if (d > 10 && d < 20) return many;
  const last = d % 10;
  return last === 1 ? one : last > 1 && last < 5 ? few : many;
}

const RU_MONEY: Record<string, Forms> = {
  $: ['доллар', 'доллара', 'долларов'],
  '€': ['евро', 'евро', 'евро'],
  '£': ['фунт', 'фунта', 'фунтов'],
  '₽': ['рубль', 'рубля', 'рублей'],
};
const RU_UNITS: Record<string, Forms> = {
  '%': ['процент', 'процента', 'процентов'],
  '°C': ['градус Цельсия', 'градуса Цельсия', 'градусов Цельсия'],
  '°F': ['градус Фаренгейта', 'градуса Фаренгейта', 'градусов Фаренгейта'],
  '°': ['градус', 'градуса', 'градусов'],
  'км/ч': ['километр в час', 'километра в час', 'километров в час'],
  'м/с': ['метр в секунду', 'метра в секунду', 'метров в секунду'],
  км: ['километр', 'километра', 'километров'],
  см: ['сантиметр', 'сантиметра', 'сантиметров'],
  мм: ['миллиметр', 'миллиметра', 'миллиметров'],
  м: ['метр', 'метра', 'метров'],
  кг: ['килограмм', 'килограмма', 'килограммов'],
  КБ: ['килобайт', 'килобайта', 'килобайт'],
  МБ: ['мегабайт', 'мегабайта', 'мегабайт'],
  ГБ: ['гигабайт', 'гигабайта', 'гигабайт'],
  ТБ: ['терабайт', 'терабайта', 'терабайт'],
  мин: ['минута', 'минуты', 'минут'],
  сек: ['секунда', 'секунды', 'секунд'],
};
const RU_LARGE: Record<string, Forms> = {
  тыс: ['тысяча', 'тысячи', 'тысяч'],
  млн: ['миллион', 'миллиона', 'миллионов'],
  млрд: ['миллиард', 'миллиарда', 'миллиардов'],
};
const RU_DECADES: Record<string, string> = {
  10: 'десят', 20: 'двадцат', 30: 'тридцат', 40: 'сороков', 50: 'пятидесят', 60: 'шестидесят', 70: 'семидесят', 80: 'восьмидесят', 90: 'девяност',
};

const re = (source: string) => new RegExp(source, 'gu');
const oneOf = (table: object) => Object.keys(table).sort((a, b) => b.length - a.length).map((k) => k.replace('$', '\\$')).join('|');

function russian(text: string): string {
  return (
    text
      // English separators often survive translation: 10,000 and 1.5.
      .replace(/(?<![\d,])\d{1,3}(?:,\d{3})+(?![\d,])/g, (n) => n.replaceAll(',', ''))
      .replace(/(?<![\d.])(\d+)\.(\d{1,2})(?![\d.])/g, '$1,$2')
      .replace(re(`(${NUM})\\s?(${oneOf(RU_LARGE)})${END}(?:\\.(?=\\s+[\\p{Ll}$€£₽]))?`), (_, n, u) => `${n} ${count(n, RU_LARGE[u]!)}`)
      .replace(re(`([$€£₽])\\s?(${NUM})((?:\\s(?:тысяч|миллион|миллиард|триллион)\\p{L}*)?)`), (_, c, n, large) => `${n}${large} ${large ? RU_MONEY[c]![2] : count(n, RU_MONEY[c]!)}`)
      .replace(re(`(${NUM})((?:\\s(?:тысяч|миллион|миллиард|триллион)\\p{L}*)?)\\s?([$€£₽])`), (_, n, large, c) => `${n}${large} ${large ? RU_MONEY[c]![2] : count(n, RU_MONEY[c]!)}`)
      .replace(re(`(${NUM})\\s?(${oneOf(RU_UNITS)})${END}`), (_, n, u) => `${n} ${count(n, RU_UNITS[u]!)}`)
      .replace(re(`(?<!\\d)2000-(х|е)${END}`), (_, e) => (e === 'х' ? 'двухтысячных' : 'двухтысячные'))
      .replace(re(`(?<!\\d)(\\d\\d)?([1-9]0)-(х|е)${END}`), (_, century, ten, e) => `${century ? `${century}00 ` : ''}${RU_DECADES[ten]}${e === 'х' ? 'ых' : 'ые'}`)
      .replace(re(`(\\d+)[xх](?=\\s(?:\\p{L}+ее|больше|меньше|дешевле|дороже|выше|ниже)${END})`), (_, n) => `в ${n} ${count(n, ['раз', 'раза', 'раз'])}`)
      .replace(re(`(?<=\\d)[KК]${END}`), ' ка')
      .replace(re(`(?<=\\d)D${END}`), ' дэ')
      .replace(re(`(?<![\\p{L}'’.-])[xX]${END}`), ' икс')
      .replace(re(`(?<![\\p{L}'’.-])[yY]${END}`), ' игрек')
      .replace(/#(?=\d)/g, 'номер ')
      .replace(/~\s?(?=\d)/g, 'около ')
      .replace(/>\s?(?=\d)/g, 'больше ')
      .replace(/<\s?(?=\d)/g, 'меньше ')
      .replace(/\s?&\s?/g, ' и ')
      .replace(/(?<=\p{L})\/(?=\p{L})/gu, ' ')
  );
}

const rules: Record<string, (text: string) => string> = { ru: russian };

/** `voice` is an eSpeak voice name such as "ru" or "en-us". */
export function spell(text: string, voice: string): string {
  const lang = voice.split('-')[0]!;
  let out = text
    .normalize('NFC')
    // 10 000 is one number, not "ten, zero".
    .replace(/(?<![\d.,])\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?![\d])/g, (n) => n.replace(/\s/g, ''));
  if (BY[lang]) out = out.replace(/(?<=\d)\s?[xх×*]\s?(?=\d)/g, ` ${BY[lang]} `);
  return (rules[lang]?.(out) ?? out).replace(/ {2,}/g, ' ').trim();
}
