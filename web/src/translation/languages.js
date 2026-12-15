// Browser language codes used by Chrome Translator. Availability of a specific
// pair still has to be checked by the caller, in the active Chrome profile.

const names = Object.freeze({
  ar: '阿拉伯语',
  bg: '保加利亚语',
  bn: '孟加拉语',
  cs: '捷克语',
  da: '丹麦语',
  de: '德语',
  el: '希腊语',
  en: '英语',
  es: '西班牙语',
  fi: '芬兰语',
  fr: '法语',
  he: '希伯来语',
  hi: '印地语',
  hr: '克罗地亚语',
  hu: '匈牙利语',
  id: '印度尼西亚语',
  it: '意大利语',
  ja: '日语',
  kn: '卡纳达语',
  ko: '韩语',
  lt: '立陶宛语',
  mr: '马拉地语',
  nl: '荷兰语',
  no: '挪威语',
  pl: '波兰语',
  pt: '葡萄牙语',
  ro: '罗马尼亚语',
  ru: '俄语',
  sk: '斯洛伐克语',
  sl: '斯洛文尼亚语',
  sv: '瑞典语',
  ta: '泰米尔语',
  te: '泰卢固语',
  th: '泰语',
  tr: '土耳其语',
  uk: '乌克兰语',
  vi: '越南语',
  zh: '简体中文',
  'zh-Hant': '繁体中文',
});
const codes = Object.freeze(Object.keys(names));
const aliases = new Map([
  ['auto-detect', 'auto'],
  ['detect', 'auto'],
  ['自动检测', 'auto'],
  ['自动识别', 'auto'],
  ['zh-chs', 'zh'],
  ['zh-cht', 'zh-Hant'],
  ['chs', 'zh'],
  ['cht', 'zh-Hant'],
  ['zht', 'zh-Hant'],
  ['zhcn', 'zh'],
  ['zhtw', 'zh-Hant'],
  ['zhhans', 'zh'],
  ['zhhant', 'zh-Hant'],
  ['中文', 'zh'],
  ['简中', 'zh'],
  ['繁中', 'zh-Hant'],
  ['繁體中文', 'zh-Hant'],
  ['簡體中文', 'zh'],
  ['英文', 'en'],
  ['日文', 'ja'],
  ['韩文', 'ko'],
  ['西语', 'es'],
  ['印尼语', 'id'],
  ['in', 'id'],
  ['iw', 'he'],
  ['nb', 'no'],
  ['jp', 'ja'],
  ['kr', 'ko'],
  ['cmn', 'zh'],
]);
const englishNames = new Intl.DisplayNames(['en'], { type: 'language' });
for (const code of codes) {
  aliases.set(names[code], code);
  aliases.set(englishNames.of(code).toLowerCase(), code);
}

function canonical(code) {
  if (typeof code !== 'string') return null;
  const tag = code.trim().replaceAll('_', '-').toLowerCase();
  if (tag === 'auto') return 'auto';
  if (aliases.has(tag)) return aliases.get(tag);
  try {
    const locale = new Intl.Locale(tag);
    let lang = locale.language;
    if (lang === 'zh') {
      if (locale.script && !['Hans', 'Hant'].includes(locale.script)) return null;
      return locale.script === 'Hant' ||
        (!locale.script && ['HK', 'TW', 'MO'].includes(locale.region))
        ? 'zh-Hant'
        : 'zh';
    }
    if (lang === 'nb') lang = 'no';
    return codes.includes(lang) ? lang : null;
  } catch {
    return null;
  }
}

function label(code) {
  const c = canonical(code);
  return c === 'auto' ? '自动识别' : names[c] || null;
}

// Don't invoke create() for a downloadable detector. Explicit language pairs
// never need a detector. Reuse the detector for all segments on this page.
let detector = null;

async function nativeGuess(text) {
  const api = globalThis.LanguageDetector;
  if (!api) return null;
  try {
    if (!detector) {
      if ((await api.availability()) !== 'available') return null;
      detector ??= api.create();
    }
    const [first] = await (await detector).detect(text);
    return first ?? null;
  } catch {
    detector = null;
    return null;
  }
}

const kana = /[\p{Script=Hiragana}\p{Script=Katakana}]/u;
const hangul = /\p{Script=Hangul}/u;
const han = /\p{Script=Han}/u;
const traditional =
  /[這個們請謝說網頁檔譯體簡與為應點樣過開關會發裡歡訂儲檢讀寫還將嗎麼讓對時間電腦機圖處錯誤裝載於臺灣軟數據訊覽]/u;
const simplified =
  /[这个们请谢说网页档译简与为应点样过开关会发欢问订储资检视确认语讯读写还无将吗么让对时间电脑机图处错误装载于湾软数据览]/u;
const scripts = [
  [/\p{Script=Greek}/u, 'el'],
  [/\p{Script=Hebrew}/u, 'he'],
  [/\p{Script=Thai}/u, 'th'],
  [/\p{Script=Kannada}/u, 'kn'],
  [/\p{Script=Tamil}/u, 'ta'],
  [/\p{Script=Telugu}/u, 'te'],
  [/\p{Script=Bengali}/u, 'bn'],
];
const greetings = [
  [/^(?:bonjour(?: le monde)?|bonsoir|merci(?: beaucoup)?)$/iu, 'fr'],
  [/^(?:hola(?: mundo)?|buenos días|muchas gracias|gracias)$/iu, 'es'],
  [/^(?:guten (?:tag|morgen|abend)|hallo welt|danke schön)$/iu, 'de'],
  [
    /^(?:hello(?: world)?|thank(?:s| you)|good (?:morning|night|evening)|save|cancel|settings|file not found)$/iu,
    'en',
  ],
];
const sampleWords =
  /\b(?:the|is|are|this|that|your|you|my|would|please|have|could|should|and|our|with|from|will|how|when|before|after|where|only|what|there|does|any|now|unsent|messages|click|send|changes)\b/gi;

async function detect(value) {
  if (typeof value !== 'string') return null;
  const text = value
    .replace(/<\/?[a-z][^>]{0,160}>|\{[\w.:~-]+\}|https?:\/\/\S+/gi, ' ')
    .trim()
    .slice(0, 3000);
  const letters = text.match(/\p{L}/gu) || [];
  if (!letters.length) return null;
  const result = await nativeGuess(text);
  const confident =
    result &&
    result.detectedLanguage !== 'und' &&
    result.confidence >= (letters.length < 10 ? 0.9 : 0.7);
  const hint = confident ? canonical(result.detectedLanguage) : null;
  const east = letters.filter((c) => han.test(c) || kana.test(c) || hangul.test(c)).length;
  if (east && east * 3 >= letters.length) {
    if (kana.test(text) && !hangul.test(text)) return 'ja';
    if (hangul.test(text) && !kana.test(text)) return 'ko';
    if (!kana.test(text) && !hangul.test(text)) {
      if (hint === 'ja' || hint === 'zh-Hant') return hint;
      if (hint === 'zh') return traditional.test(text) && !simplified.test(text) ? 'zh-Hant' : 'zh';
      if (/^日本語$|[駅込払気円沢広図訳読続楽発伝]/u.test(text)) return 'ja';
      if (traditional.test(text) && !simplified.test(text)) return 'zh-Hant';
      if (simplified.test(text) || /中文|大家好|您|你|吧|正在|可以|不用|明天|今天/.test(text))
        return 'zh';
    }
  }
  if (confident) return hint; // A detected but unsupported language stays unknown.
  for (const [pattern, code] of scripts) {
    if (letters.filter((c) => pattern.test(c)).length > letters.length / 2) return code;
  }
  // Script alone cannot distinguish English, French, Spanish, German, etc.
  const short = text.replace(/[.,!¡?¿]/g, '').trim();
  for (const [pattern, code] of greetings) if (pattern.test(short)) return code;
  if (
    letters.every((c) => /[a-z]/i.test(c)) &&
    new Set(text.toLowerCase().match(sampleWords)).size >= 2
  )
    return 'en';
  return null;
}

export { codes, canonical, label, detect };
