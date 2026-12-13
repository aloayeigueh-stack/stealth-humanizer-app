// Language detection, in one place.
//
// The detector, the readability scale, the prompt routing and the repair rules
// all have to agree on which language a text is in. They now ask this module,
// so a text can never be scored as German while its prompt is built for English.

export type DetectedLanguage = 'en' | 'de' | 'fr' | 'it';

// Function words that carry little meaning and a lot of signal.
const DE_MARKERS = new Set([
  'der', 'die', 'das', 'und', 'ist', 'nicht', 'ich', 'ein', 'eine', 'einen',
  'mit', 'für', 'auf', 'zu', 'den', 'dem', 'des', 'sich', 'wir', 'sie', 'es', 'war', 'hat', 'haben',
  'wird', 'werden', 'von', 'im', 'am', 'an', 'aber', 'auch', 'noch', 'nur', 'so', 'dass', 'wenn',
  'kein', 'keine', 'durch', 'bei', 'nach', 'über', 'unter', 'kann', 'können', 'muss', 'soll',
  'dieser', 'diese', 'dieses', 'wurde', 'wurden', 'seit', 'ohne', 'gegen', 'zwischen',
]);

const FR_MARKERS = new Set([
  'le', 'la', 'les', 'des', 'et', 'est', 'pas', 'que', 'qui', 'pour', 'dans',
  'une', 'un', 'du', 'au', 'aux', 'sur', 'avec', 'il', 'elle', 'nous', 'vous', 'ils', 'ce', 'cette',
  'ne', 'plus', 'mais', 'son', 'sa', 'leur', 'par', 'sont', 'être', 'avoir', 'fait', 'tout', 'comme',
  'aussi', 'cette', 'ces', 'dont', 'ainsi', 'entre', 'après', 'avant', 'chez', 'très',
]);

const IT_MARKERS = new Set([
  'il', 'la', 'le', 'gli', 'di', 'che', 'e', 'è', 'non', 'per', 'con', 'una', 'un',
  'del', 'della', 'dei', 'nel', 'nella', 'sono', 'ha', 'hanno', 'si', 'ma', 'anche', 'come', 'più',
  'questo', 'questa', 'lo', 'al', 'alla', 'dal', 'dai', 'sul', 'tra', 'fra', 'suo', 'loro', 'quando',
  'perché', 'gli', 'delle', 'degli', 'nel', 'sulla', 'essere', 'fare', 'tutti', 'ogni',
]);

const EN_MARKERS = new Set([
  'the', 'and', 'is', 'of', 'to', 'a', 'in', 'it', 'was', 'that', 'for', 'on',
  'with', 'as', 'at', 'but', 'not', 'this', 'are', 'be', 'have', 'from', 'by', 'or', 'they', 'we',
  'you', 'an', 'their', 'there', 'which', 'will', 'would', 'can', 'has', 'been',
]);

function words(text: string): string[] {
  return text.toLowerCase().split(/\s+/).filter(Boolean);
}

/** Share of a text's words that are function words of one language. */
export function markerRatio(text: string, markers: Set<string>, strip: RegExp): number {
  const list = words(text);
  if (list.length === 0) return 0;
  const hits = list.filter(w => markers.has(w.replace(strip, ''))).length;
  return hits / list.length;
}

/**
 * The language of a text, from its own function words.
 *
 * A word like "die" or "la" is shared between languages, so the test is not a
 * single hit but the share of such words across the text. Accented letters add
 * a small weight to French, because its function words overlap with Italian and
 * English the most.
 */
export function detectLanguage(text: string): DetectedLanguage {
  const list = words(text);
  if (list.length < 4) return 'en';

  const de = markerRatio(text, DE_MARKERS, /[^a-zäöüß]/g);
  const fr = markerRatio(text, FR_MARKERS, /[^a-zàâçéèêëîïôûùüÿœ]/g)
    + (/[àâçéèêëîïôûùœ]/.test(text) ? 0.05 : 0);
  const it = markerRatio(text, IT_MARKERS, /[^a-zàèéìòù]/g);
  const en = markerRatio(text, EN_MARKERS, /[^a-z']/g);

  const best = Math.max(de, fr, it, en);
  // Too few signal words to call it: English is the safe default, and a text
  // that short gets help from the English rules only.
  if (best < 0.08) return 'en';
  if (best === de) return 'de';
  if (best === fr) return 'fr';
  if (best === it) return 'it';
  return 'en';
}

/** The name a person would use, for the interface. */
export function languageName(language: DetectedLanguage): string {
  return language === 'de' ? 'German'
    : language === 'fr' ? 'French'
    : language === 'it' ? 'Italian'
    : 'English';
}
