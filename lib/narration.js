const speakers = {
  en: 'ishita', hi: 'priya', te: 'priya', ta: 'ishita', kn: 'ishita',
  ml: 'pooja', mr: 'priya', bn: 'roopa', gu: 'priya', pa: 'roopa', od: 'ritu'
};
const scripts = [
  ['te', /\p{Script=Telugu}/u], ['ta', /\p{Script=Tamil}/u],
  ['hi', /\p{Script=Devanagari}/u], ['kn', /\p{Script=Kannada}/u],
  ['ml', /\p{Script=Malayalam}/u], ['bn', /\p{Script=Bengali}/u],
  ['gu', /\p{Script=Gujarati}/u], ['pa', /\p{Script=Gurmukhi}/u],
  ['od', /\p{Script=Oriya}/u]
];

export function narrationVoice(text, language) {
  const hint = String(language || '').trim().toLowerCase().split(/[-_]/)[0];
  const code = hint === 'or' ? 'od' : hint;
  let lang = Object.hasOwn(speakers, code) ? code : scripts.find(([, pattern]) => pattern.test(text))?.[0];
  if (!lang && (!code || code === 'unknown') && /\p{Script=Latin}/u.test(text)) lang = 'en';
  return lang ? {language_code: lang + '-IN', speaker: speakers[lang]} : null;
}

// Use shorter segments to start playback sooner and preserve sentence boundaries.
export function narrationParts(summary) {
  const parts = [];
  let remaining = summary.trim();
  while (remaining.length > 1200) {
    const prefix = remaining.slice(0, 1200);
    const sentence = [...prefix.matchAll(/[.!?।॥](?=\s)/gu)].at(-1);
    const space = prefix.lastIndexOf(' ');
    const end = sentence ? sentence.index + 1 : space > 0 ? space : /[\uD800-\uDBFF]$/.test(prefix) ? 1199 : 1200;
    parts.push(remaining.slice(0, end));
    remaining = remaining.slice(end).trimStart();
  }
  if (remaining) parts.push(remaining);
  return parts;
}
