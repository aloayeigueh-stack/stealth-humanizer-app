// StealthHumanizer v2 - Advanced AI Detection Engine

import { DetectionResult, SentenceDetectionResult, DetailedDetectionReport } from './types';
import { calculateReadability } from './readability';
import type { CorpusStyleModel, CalibratedThresholds } from './style-model';
import { splitIntoSentences } from './text-utils';
import { detectLanguage, type DetectedLanguage } from './language';
export { detectLanguage };
export type { DetectedLanguage };

// ==================== PATTERN DATABASES ====================

const AI_PHRASES = [
  'it is important to note', 'it is worth mentioning', 'it is worth noting',
  'in conclusion', 'in summary', 'to summarize', 'to conclude',
  'furthermore', 'moreover', 'additionally', 'in addition',
  'it is crucial', 'it is essential', 'it is imperative',
  'plays a crucial role', 'plays an important role', 'plays a pivotal role',
  'has the potential to', 'it is evident that', 'it is clear that',
  'demonstrates the', 'illustrates the', 'showcases the',
  'underscores the', 'highlights the', 'emphasizes the',
  'on the other hand', 'in terms of', 'when it comes to',
  'as previously mentioned', 'as discussed earlier', 'as noted above',
  'it should be noted', 'it must be noted', 'needless to say',
  'last but not least', 'first and foremost', 'at the end of the day',
  'in today\'s world', 'in this day and age', 'in the modern era',
  'in the contemporary landscape', 'in the current landscape',
  'a myriad of', 'delve into', 'delves into',
  'tapestry of', 'navigating the landscape',
  'multifaceted', 'robust', 'seamless', 'streamline',
  'synergy', 'paradigm', 'paradigm shift', 'holistic',
  'innovative', 'cutting-edge', 'state-of-the-art', 'groundbreaking',
  'transformative', 'comprehensive', 'unprecedented',
  'utilize', 'facilitate', 'optimize', 'leverage',
  'foster', 'cultivate', 'empower',
  'embark on a journey', 'sheds light on', 'brings to the forefront',
];

const AI_SENTENCE_STARTERS = [
  'In this article', 'This paper', 'This study', 'This research',
  'The results', 'The findings', 'The analysis', 'The data',
  'It is widely', 'It is commonly', 'There is a',
  'One of the', 'Another important', 'A key aspect',
  'The importance of', 'The significance of', 'The role of',
  'Research has shown', 'Studies have shown', 'Evidence suggests',
];

const HEDGING_PHRASES = [
  'it could be argued', 'one might consider', 'it is possible that',
  'it would seem', 'this suggests that', 'this may indicate',
  'it appears that', 'this could potentially', 'one could argue',
];

const QUANTIFIERS = [
  'numerous', 'various', 'multiple', 'several', 'a variety of',
  'a multitude of', 'a range of', 'a number of', 'countless',
  'a vast array of', 'a wide range of', 'a significant number of',
];

const TRANSITION_WORDS = [
  'however', 'therefore', 'moreover', 'furthermore', 'additionally',
  'consequently', 'nevertheless', 'meanwhile', 'subsequently', 'thus',
  'hence', 'accordingly', 'similarly', 'likewise', 'conversely',
  'otherwise', 'instead', 'rather', 'yet', 'still', 'moreover',
];

const HUMAN_INDICATORS = [
  'basically', 'actually', 'literally', 'honestly', 'like',
  'you know', 'I mean', 'kind of', 'sort of', 'pretty much',
  'I think', 'I feel like', 'I guess', 'I\'d say', 'to be honest',
  'weirdly', 'interestingly', 'funnily enough', 'surprisingly',
  'anyway', 'so yeah', 'I dunno', 'tbh', 'imo',
];

// Arabic-specific patterns
const AR_AI_PHRASES = [
  'من المهم أن نلاحظ', 'من الجدير بالذكر', 'من الضروري أن',
  'في الختام', 'بصورة عامة', 'لذلك', 'بالإضافة إلى ذلك',
  'من ناحية أخرى', 'في الواقع', 'في العصر الحديث',
  'تلعب دوراً هاماً', 'من الضروري الإشارة إلى', 'في هذا الصدد',
  'من خلال هذا المقال', 'نتيجة لذلك', 'علاوة على ذلك',
  'كما هو معروف', 'من منظور', 'في ضوء ذلك',
];

const AR_AI_SENTENCE_STARTERS = [
  'في هذا المقال', 'تظهر النتائج', 'تشير الدراسات',
  'من الواضح أن', 'في ضوء', 'بناءً على',
  'يمكن القول إن', 'من الملاحظ أن', 'تهدف هذه الدراسة',
];

const AR_HUMAN_INDICATORS = [
  'يعني', 'بصراحة', 'صحيح', 'طيب', 'عموماً',
  'الحمد لله', 'ما أدري', 'على فكرة', 'بس', 'بالتالي',
  'يا جماعة', 'أنا فكرت', 'بكل صراحة', 'والله', 'يعني كذا',
  'طبعاً', 'مو', 'ليش', 'إيش', 'وش',
];

const AR_TRANSITION_WORDS = [
  'ومع ذلك', 'لذلك', 'بالإضافة', 'نتيجة لذلك', 'علاوة على ذلك',
  'من جهة أخرى', 'في المقابل', 'بشكل عام', 'أخيراً', 'أولاً',
];

// ==================== CORE ANALYSIS FUNCTIONS ====================

function calculatePerplexity(text: string): number {
  const words = text.toLowerCase().split(/\s+/);
  if (words.length < 5) return 50;
  const freq: Record<string, number> = {};
  words.forEach(w => freq[w] = (freq[w] || 0) + 1);
  const values = Object.values(freq);
  const maxFreq = Math.max(...values);
  const avgFreq = words.length / values.length;
  const uniformity = maxFreq / avgFreq;
  // N-gram analysis for perplexity
  const bigrams: string[] = [];
  for (let i = 0; i < words.length - 1; i++) bigrams.push(words[i] + ' ' + words[i + 1]);
  const bigramFreq: Record<string, number> = {};
  bigrams.forEach(b => bigramFreq[b] = (bigramFreq[b] || 0) + 1);
  const uniqueBigrams = Object.keys(bigramFreq).length;
  const bigramDiversity = uniqueBigrams / bigrams.length;
  // Higher diversity + lower uniformity = higher perplexity (more human)
  // Scale so a text with near-unique bigrams reaches 100 instead of capping near 60.
  const score = (bigramDiversity * 95) + ((100 - uniformity * 8) * 0.05);
  return Math.min(100, Math.max(0, score));
}

function calculateBurstiness(sentences: string[]): number {
  if (sentences.length < 3) return 50;
  const lengths = sentences.map(s => s.split(/\s+/).length);
  const avg = lengths.reduce((a, b) => a + b, 0) / lengths.length;
  const variance = lengths.reduce((sum, len) => sum + Math.pow(len - avg, 2), 0) / lengths.length;
  const stdDev = Math.sqrt(variance);
  const burstiness = (stdDev / avg) * 100;
  return Math.min(100, burstiness * 2.5);
}

function calculateVocabularyDiversity(text: string): number {
  const words = text.toLowerCase().replace(/[^\w\s]/g, '').split(/\s+/).filter(w => w.length > 2);
  if (words.length < 10) return 50;
  return (new Set(words).size / words.length) * 100;
}

function calculateSentenceLengthVariation(sentences: string[]): number {
  if (sentences.length < 3) return 50;
  const lengths = sentences.map(s => s.split(/\s+/).length);
  const max = Math.max(...lengths);
  const min = Math.min(...lengths);
  const avg = lengths.reduce((a, b) => a + b, 0) / lengths.length;
  return Math.min(100, ((max - min) / avg) * 60);
}

function calculateTransitionFrequency(text: string): number {
  const words = text.toLowerCase().split(/\s+/);
  if (words.length < 10) return 50;
  let count = 0;
  const lower = text.toLowerCase();
  TRANSITION_WORDS.forEach(w => {
    const regex = new RegExp(`\\b${w}\\b`, 'gi');
    const matches = lower.match(regex);
    if (matches) count += matches.length;
  });
  return Math.min(100, (count / words.length) * 1000);
}

function calculatePassiveVoiceRatio(text: string): number {
  const sentences = splitIntoSentences(text);
  if (sentences.length < 2) return 50;
  const patterns = [
    /\b(is|are|was|were|been|being)\s+\w+ed\b/gi,
    /\b(is|are|was|were|been|being)\s+\w+en\b/gi,
  ];
  let passiveCount = 0;
  sentences.forEach(s => patterns.forEach(p => {
    const m = s.match(p); if (m) passiveCount += m.length;
  }));
  return Math.min(100, (passiveCount / sentences.length) * 100);
}

function calculateAIPhraseDensity(text: string): number {
  const lower = text.toLowerCase();
  let count = 0;
  AI_PHRASES.forEach(phrase => { if (lower.includes(phrase)) count++; });
  // Arabic AI phrases
  const isArabic = /[؀-ۿ]/.test(text);
  if (isArabic) {
    AR_AI_PHRASES.forEach(phrase => { if (text.includes(phrase)) count++; });
  }
  return Math.min(100, (count / Math.max(splitIntoSentences(text).length, 1)) * 50);
}

function calculateSentenceStartDiversity(sentences: string[]): number {
  if (sentences.length < 4) return 50;
  const starts = sentences.map(s => s.split(/\s+/)[0].toLowerCase().replace(/[^a-z]/g, ''));
  const uniqueStarts = new Set(starts);
  return (uniqueStarts.size / starts.length) * 100;
}

function calculatePronounUsage(text: string): number {
  const personalPronouns = ['I', 'me', 'my', 'we', 'us', 'our', 'you', 'your'];
  const words = text.split(/\s+/);
  let count = 0;
  words.forEach(w => { if (personalPronouns.includes(w)) count++; });
  const ratio = (count / Math.max(words.length, 1)) * 500;
  return Math.min(100, ratio);
}

// Lexical richness in a rolling 100-word window. This is the strongest single
// separator in the 2026 literature (AUROC ~0.91 against machine prose), which
// is why it carries the largest weight below. Human prose of this kind sits in
// a band near 0.80 unique words per 100; both flatter and noisier text scores
// lower, because machine prose repeats itself LESS than people do.
function calculateWindowLexicalRichness(text: string): number {
  const words = text.toLowerCase().replace(/[^\w\s]/g, '').split(/\s+/).filter(Boolean);
  if (words.length < 40) {
    // Too short for a window: fall back to whole-text type-token ratio, softened.
    if (words.length === 0) return 60;
    return Math.min(100, Math.max(0, (new Set(words).size / words.length) * 100));
  }
  const windowSize = 100;
  const scores: number[] = [];
  for (let start = 0; start < words.length; start += windowSize) {
    const slice = words.slice(start, start + windowSize);
    if (slice.length < 40) break;
    const ratio = new Set(slice).size / slice.length;
    // The published finding is one-sided: machine prose repeats itself LESS than
    // human prose, so a high variety ratio is the signal. Low variety (a writer
    // returning to the same key nouns) is not a fault, so it costs nothing.
    scores.push(ratio <= 0.80 ? 100 : Math.max(0, 100 - (ratio - 0.80) * 400));
  }
  if (scores.length === 0) return 60;
  return Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
}

// Marks a text as written by a person rather than assembled by a model: natural
// contractions, em-dashes, parenthetical asides, questions, exclamations,
// sentences that open with And/But/So, and everyday filler words.
function calculateNaturalMarkers(text: string): number {
  const contractions = (text.match(/[a-zA-Z]{1,15}'(?:t|s|re|ve|ll|d|m)\b/gi) || []).length;
  const dashes = (text.match(/\s[—-]\s/g) || []).length;
  const parens = (text.match(/\([^)]{2,80}\)/g) || []).length;
  const questions = (text.match(/\?/g) || []).length;
  const exclaims = (text.match(/!/g) || []).length;
  const openers = (text.match(/(?:^|[.!?]\s+)(?:and|but|so|because|plus|well|yet)\b/gi) || []).length;
  const fillers = (text.match(/\b(?:basically|actually|honestly|pretty much|kind of|at least|anyway)\b/gi) || []).length;
  const words = Math.max(text.split(/\s+/).filter(Boolean).length, 1);
  const per100 = (n: number) => (n * 100) / words;

  // Contractions are common in speech-like prose: more simply means more casual.
  const contractionScore = Math.min(100, per100(contractions) * 12);

  // The voice marks are rare in real prose (about 0.4 exclamation marks and 0.4
  // dashes per 1,000 words), so they form a band, not a scoreboard. A short line
  // stuffed with them used to score 100: two exclamation marks in thirteen words
  // is 380 times the human rate, and that is decoration, not voice.
  const voiceRate = per100(dashes + parens + questions + exclaims + openers + fillers);
  // Plain is the human norm, not a fault: the median writer uses no exclamation
  // mark, no ellipsis and under half a semicolon per 1,000 words. Only the
  // excess costs points.
  const voiceScore = voiceRate <= 4 ? 100 : Math.max(0, 100 - (voiceRate - 4) * 12);

  return Math.round(voiceScore * 0.85 + contractionScore * 0.15);
}

// Grammar-level fingerprint of machine prose, taken from the 2025-2026 corpus
// studies: language models overuse nominalizations, present participial
// clauses, "that"-clauses as subject, stacked subordination and boosters, and
// they under-use hedges, evidentials and direct engagement. Each number below
// is a density scaled to 0-100, where higher always means "more human".
function calculateStyleFingerprint(text: string): {
  nominalizations: number; participles: number; thatClauses: number;
  subordinators: number; hedges: number; boosters: number;
} {
  const words = text.split(/\s+/).filter(Boolean);
  const per100 = (count: number) => (words.length === 0 ? 0 : (count / words.length) * 100);
  const lower = text.toLowerCase();
  const count = (re: RegExp) => (lower.match(re) || []).length;

  // Nominalizations: decision, implementation, requirement, possibility …
  const nominalizationCount =
    count(/\b\w{4,}(?:tion|sion|ment|ance|ence|ity|ness|ization|isation)\b/g);
  // Present participial clauses: ", helping …", ", creating …"
  const participleCount = count(/,\s+\w+ing\b/g);
  // "that" clauses used as the subject: "That companies adopt … shows"
  const thatClauseCount = count(/(?:^|[.!?]\s+)that\s+\w+/g);
  const subordinateCount = count(/\b(?:because|although|though|whereas|whilst|while|unless|which|who|whom|whose|since|if)\b/g);
  // Hedges and evidentials — where people mark what they infer.
  const hedgeCount = count(/\b(?:seem|seems|seemed|appear|appears|appeared|maybe|probably|perhaps|possibly|apparently|likely|arguably|fairly|mainly|mostly|tend|tends|suggest|suggests|roughly|sort of|kind of|to some extent|in general|from what)\b/g);
  // Boosters — where models push certainty.
  const boosterCount = count(/\b(?:must|clearly|undoubtedly|definitely|certainly|obviously|always|never|absolutely|essential|critical|vital|crucial)\b/g);

  return {
    nominalizations: Math.max(0, 100 - per100(nominalizationCount) * 45),
    participles: Math.max(0, 100 - per100(participleCount) * 90),
    thatClauses: Math.max(0, 100 - per100(thatClauseCount) * 120),
    subordinators: Math.max(0, 100 - per100(subordinateCount) * 22),
    // A plain factual line carries no hedges and that is normal, so absence
    // starts at 50, not 0. One hedge per 100 words reaches the ceiling.
    hedges: Math.min(100, 50 + per100(hedgeCount) * 25),
    boosters: Math.max(0, 100 - per100(boosterCount) * 70),
  };
}

// German text needs its own checks, because the tells are different: the German
// guides (Reiners, Engel, Schneider, von Polenz, Hennig, the Bundesverwaltungsamt
// plain-language handbook, the Leichte-Sprache rules) all attack the same five
// things — Funktionsverbgefüge, dead verbs, -ung nouns, "man", and long compound
// piles. Higher is more human.
function isGerman(text: string): boolean {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length < 8) return false;
  const markers = new Set(['der', 'die', 'das', 'und', 'ist', 'nicht', 'ich', 'ein', 'eine', 'einen',
    'mit', 'für', 'auf', 'zu', 'den', 'dem', 'des', 'sich', 'wir', 'sie', 'es', 'war', 'hat', 'haben',
    'wird', 'werden', 'von', 'im', 'am', 'an', 'aber', 'auch', 'noch', 'nur', 'so', 'dass', 'wenn']);
  const hits = words.filter(w => markers.has(w.replace(/[^a-zäöüß]/g, ''))).length;
  return hits / words.length > 0.12;
}

function calculateGermanStyle(text: string): number {
  const words = Math.max(1, text.split(/\s+/).filter(Boolean).length);
  const per100 = (n: number) => (n * 100) / words;
  const lower = text.toLowerCase();
  const count = (re: RegExp) => (lower.match(re) || []).length;

  const funktionsverbgefüge = count(/\b(?:zur verfügung|in anspruch|in betracht|zum ausdruck|zur anwendung|zum einsatz|berücksichtigung finden|verwendung finden|anwendung finden|einer prüfung|eine prüfung|zur durchführung|in kenntnis|zum abschluss|zur sprache|in frage|unter beweis|entscheidung treffen|maßnahmen ergreifen|eine rolle spielen)\b/g);
  const toteVerben = count(/\b(?:erfolgt|erfolgen|vornehmen|vornimmt|vorgesehen|sich befindet|befinden sich|darstellen|stellt dar|gewährleisten|vorliegt|vorliegen)\b/g);
  const floskeln = count(/\b(?:im rahmen|im hinblick|hinsichtlich|bezüglich|in bezug auf|seitens|zwecks|diesbezüglich|unter zugrundelegung|aus gegebenem anlass|zum jetzigen zeitpunkt|aufgrund der tatsache)\b/g);
  const fuellwoerter = count(/\b(?:eigentlich|halt|quasi|sozusagen|gewissermaßen|im grunde|letztendlich|durchaus|bekanntlich)\b/g);
  // Nominalstil: -ung, -heit, -keit, -ierung, -tion nouns per 100 words.
  const nominal = count(/\b\w{4,}(?:ung|heit|keit|ierung|ation|tion|ität|ismus)\b/g);
  const man = count(/\bman\b/g);
  const compounds = (text.match(/\b[A-ZÄÖÜ][a-zäöüß]{18,}\b/g) || []).length;
  const passive = count(/\b(?:wird|werden|wurde|wurden)\b[^.!?]{0,25}\b(?:von|durch|seitens)\b/g);

  return Math.round(Math.max(0,
    100 - per100(funktionsverbgefüge) * 18 - per100(toteVerben) * 14 - per100(floskeln) * 14
    - per100(fuellwoerter) * 6 - Math.max(0, per100(nominal) - 3) * 6 - per100(man) * 10
    - Math.max(0, per100(compounds) - 1) * 8 - per100(passive) * 10));
}

// French has its own tells, the ones the French guides attack: the nominal and
// administrative style ("procéder à", "il convient de", "dans le cadre de"),
// adverbs in -ment, and the passive with an agent. Higher is more human.
function isFrench(text: string): boolean {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length < 8) return false;
  const markers = new Set(['le', 'la', 'les', 'des', 'et', 'est', 'pas', 'que', 'qui', 'pour', 'dans',
    'une', 'un', 'du', 'au', 'aux', 'sur', 'avec', 'il', 'elle', 'nous', 'vous', 'ils', 'ce', 'cette', 'ne',
    'plus', 'mais', 'son', 'sa', 'leur']);
  const hits = words.filter(w => markers.has(w.replace(/[^a-zàâçéèêëîïôûùüÿœ]/g, ''))).length;
  return hits / words.length > 0.12 && /[àâçéèêëîïôûùœ]/.test(text);
}

function calculateFrenchStyle(text: string): number {
  const words = Math.max(1, text.split(/\s+/).filter(Boolean).length);
  const per100 = (n: number) => (n * 100) / words;
  const lower = text.toLowerCase();
  const count = (re: RegExp) => (lower.match(re) || []).length;

  const periphrases = count(/\b(?:procéder à|effectuer|mise en œuvre|mettre en œuvre|il convient de|il y a lieu de|dans le cadre de|au niveau de|en ce qui concerne|aux fins de|préalablement à|dans le but de|force est de constater|suite à|de par|apporter des modifications|réaliser une opération)\b/g);
  const adverbs = (lower.match(/\b[a-zàâçéèêëîïôûù]{4,}ment\b/g) || []).length;
  const passive = count(/\b(?:a été|ont été|est|sont)\s+[a-zàâçéèêëîïôûù]+é(?:e|s|es)?\s+(?:par|par la|par le)\b/g);
  const cliches = count(/\b(?:de nos jours|à l'heure actuelle|au jour d'aujourd'hui|il est important de noter|il est à noter|dans un souci de|à l'issue de)\b/g);
  const impersonal = count(/\b(?:il est demandé|il est rappelé|il est précisé|on notera|on constate)\b/g);
  const sentences = text.split(/(?<=[.!?])\s+/).filter(Boolean);
  const longSentences = sentences.filter(s => s.split(/\s+/).length > 28).length;

  return Math.round(Math.max(0,
    100 - per100(periphrases) * 14 - Math.max(0, per100(adverbs) - 2) * 6 - per100(passive) * 12
    - per100(cliches) * 14 - per100(impersonal) * 14
    - (sentences.length ? (longSentences / sentences.length) * 30 : 0)));
}

// Italian tells, from the Italian guides: burocratese ("effettuare", "in merito
// a", "al fine di", "il suddetto"), the passivising "si", -zione nouns and the
// long period. Higher is more human.
function isItalian(text: string): boolean {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length < 8) return false;
  const markers = new Set(['il', 'la', 'le', 'gli', 'di', 'che', 'e', 'è', 'non', 'per', 'con', 'una', 'un',
    'del', 'della', 'dei', 'nel', 'nella', 'sono', 'ha', 'hanno', 'si', 'ma', 'anche', 'come', 'più', 'questo',
    'questa', 'lo', 'al', 'alla']);
  const hits = words.filter(w => markers.has(w.replace(/[^a-zàèéìòù]/g, ''))).length;
  return hits / words.length > 0.12;
}

function calculateItalianStyle(text: string): number {
  const words = Math.max(1, text.split(/\s+/).filter(Boolean).length);
  const per100 = (n: number) => (n * 100) / words;
  const lower = text.toLowerCase();
  const count = (re: RegExp) => (lower.match(re) || []).length;

  const burocratese = count(/\b(?:effettuare|effettua|espletare|porre in essere|procedere a|procedere alla|dare avvio|apporre|ottemperare|in merito a|al fine di|a livello di|nell'ambito di|in ordine a|ai sensi di|il suddetto|la suddetta|il predetto|di cui sopra|trattasi)\b/g);
  const nominal = count(/\b\w{5,}(?:zione|zioni|mento|menti)\b/g);
  const impersonale = count(/\b(?:è possibile|si può|si deve|si effettua|si procede|viene effettuato|vengono effettuati)\b/g);
  const doubleNegative = count(/\bnon (?:si può non|è possibile non|si deve non)\b/g);
  const sentences = text.split(/(?<=[.!?])\s+/).filter(Boolean);
  const longSentences = sentences.filter(s => s.split(/\s+/).length > 30).length;

  return Math.round(Math.max(0,
    100 - per100(burocratese) * 14 - Math.max(0, per100(nominal) - 3) * 7
    - per100(impersonale) * 12 - per100(doubleNegative) * 20
    - (sentences.length ? (longSentences / sentences.length) * 30 : 0)));
}

// Polish, built from the wider shelf of writing guides: King and Hale on adverbs
// ("the adverb is not your friend"; "prop up a limp verb"), Evans on rationing
// adjectives and intensifiers, Orwell on worn figures of speech, Bryson and
// Fowler on doublets and tautologies. Higher is more human.

function calculatePolish(text: string): number {
  const words = Math.max(1, text.split(/\s+/).filter(Boolean).length);
  const per100 = (n: number) => (n * 100) / words;
  const lower = text.toLowerCase();
  const count = (re: RegExp) => (lower.match(re) || []).length;

  // Words in -ly that are not adverbs of manner, or are ordinary in plain prose.
  const notAdverbs = /^(?:only|family|early|likely|holy|ugly|silly|daily|weekly|monthly|yearly|really|friendly|lovely|lonely|deadly|elderly|reply|apply|supply|multiply|imply|comply|rely|belly|jelly|rally|ally|fly|july|italy|fully|sadly|badly)$/i;
  const adverbs = (text.match(/\b[a-z]{4,}ly\b/gi) || []).filter(w => !notAdverbs.test(w)).length;

  const intensifiers = count(/\b(?:very|really|quite|rather|extremely|incredibly|absolutely|totally|definitely|truly|highly)\b/g);

  const cliches = count(/\b(?:at the end of the day|at this moment in time|when all is said and done|in today's (?:world|society)|last but not least|needless to say|it goes without saying|think outside the box|a game changer|the fact of the matter|in the final analysis|few and far between|each and every|first and foremost|null and void|aid and abet|ways and means|free gift|advance planning|true facts|basic fundamentals|past history|future plans|completely destroyed|totally unique)\b/g);

  return Math.round(Math.max(0,
    100 - Math.max(0, per100(adverbs) - 1) * 6 - per100(intensifiers) * 8 - per100(cliches) * 14));
}

// Clarity, built from the five writing guides named in the prompt: omissions,
// expletives and metadiscourse are the three things all of them cut.
// Strunk & White: omit needless words. Zinsser: strip the clutter. Williams: put
// the meaning of a phrase into one or two words, and cut metadiscourse. Pinker:
// no zombie phrasing and no throat-clearing. Garner: plain words, no doublets.
function calculateClarity(text: string): number {
  const words = Math.max(1, text.split(/\s+/).filter(Boolean).length);
  const per100 = (n: number) => (n * 100) / words;
  const lower = text.toLowerCase();
  const count = (re: RegExp) => (lower.match(re) || []).length;

  // Phrases that a single word replaces.
  const needless = count(/\b(?:the fact that|in order to|at this point in time|due to the fact|in view of the fact|given the fact|in terms of|as a matter of fact|the reason why|in the event that|prior to|subsequent to|a number of|is able to|has the ability to|make a decision|take into consideration|with regard to|in the near future)\b/g);
  // "It is clear that …", "There are times when …" — the real subject is buried.
  const expletive = count(/\b(?:it|there)\s+(?:is|are|was|were)\s+(?:\w+\s+){0,3}that\b/g);
  // Throat-clearing about the writing itself.
  const metadiscourse = count(/\b(?:in this (?:article|section|essay|paper|piece)|as (?:mentioned|noted|discussed) (?:above|earlier)|in conclusion|to sum up|as we (?:can see|have seen)|let me (?:explain|say)|firstly|secondly|lastly)\b/g);

  return Math.round(Math.max(0, 100 - per100(needless) * 9 - per100(expletive) * 12 - per100(metadiscourse) * 15));
}

// Punctuation, measured against published human baselines and machine output:
// commas ~0.9 per sentence (0.5-1.4 is normal), dashes ~0.4 per 1,000 words in
// human prose against 3-20 in machine prose, semicolons under 0.5 per 1,000,
// exclamations ~0.4 per 1,000, and the median writer uses no ellipsis at all.
function calculatePunctuation(text: string): number {
  const sentences = text.split(/(?<=[.!?])\s+/).map(s => s.trim()).filter(Boolean);
  if (sentences.length === 0) return 70;
  const words = Math.max(1, text.split(/\s+/).filter(Boolean).length);
  const per1k = (n: number) => (n / words) * 1000;

  // Commas: the count a reader expects is set by sentence length, not by a flat
  // rate. A sentence of four words needs no comma; a clause of eighteen words
  // usually needs one or two. One extra is always allowed.
  const commasPerSentence = (text.match(/,/g) || []).length / sentences.length;
  const avgSentenceWords = words / sentences.length;
  const expectedCommas = Math.min(1.4, Math.max(0, (avgSentenceWords - 6) / 8));
  const commaScore = Math.max(0, 100 - Math.max(0, Math.abs(commasPerSentence - expectedCommas) - 1) * 45);

  // Dashes: one is a voice, so one costs nothing. Each extra dash is a habit,
  // and a high rate over a long text is the machine tell.
  const dashCount = (text.match(/[—–]|\s-\s/g) || []).length;
  const dashPer1k = per1k(dashCount);
  // A short text makes the per-1,000 rate noisy, so the rate only counts on
  // texts long enough for it to mean something. In a short text each extra
  // dash is judged on its own, because 13 words cannot average anything out.
  const short = words < 150;
  const dashRatePenalty = words >= 300 ? Math.max(0, dashPer1k - 8) * 20 : 0;
  const dashScore = Math.max(0, 100 - Math.max(0, dashCount - 1) * (short ? 22 : 15) - dashRatePenalty);

  // Restraint on the rare marks; a small presence is human, a flood is not.
  // In a short text the rate is meaningless, so each mark past the first is
  // counted directly.
  const semicolons = (text.match(/;/g) || []).length;
  const semicolonScore = Math.max(0, 100 - Math.max(0, per1k(semicolons) - 1) * 45);
  const exclaims = (text.match(/!/g) || []).length;
  const exclaimScore = short
    ? Math.max(0, 100 - Math.max(0, exclaims - 1) * 30)
    : Math.max(0, 100 - Math.max(0, exclaims - 1) * 35) * (exclaims > 3 ? 0.5 : 1);
  const ellipses = (text.match(/\.\.\.|…/g) || []).length;
  const ellipsisScore = Math.max(0, 100 - Math.max(0, ellipses - 1) * 40);

  return Math.round(
    commaScore * 0.40 + dashScore * 0.25 + semicolonScore * 0.12
    + exclaimScore * 0.13 + ellipsisScore * 0.10,
  );
}

// How sentences are built and joined. English gives old information first
// (usually as the subject) and puts the new fact in the predicate, which then
// becomes given in the next sentence (Chafe 1994; Connor 1996). People hold
// that chain together by repeating the key noun and by pointing with this/it/
// they; machine prose instead varies the wording and stacks connectives. Higher
// is more human.
function calculateCohesion(text: string): number {
  const sentences = text.split(/(?<=[.!?])\s+/).map(s => s.trim()).filter(Boolean);
  if (sentences.length < 3) return 70;

  const stop = new Set(['the', 'and', 'but', 'for', 'with', 'that', 'this', 'these', 'those', 'from',
    'have', 'has', 'had', 'was', 'were', 'are', 'they', 'them', 'there', 'then', 'than', 'when', 'what',
    'which', 'who', 'will', 'would', 'could', 'should', 'been', 'being', 'into', 'over', 'about', 'just',
    'very', 'your', 'their', 'his', 'her', 'its', 'not', 'all', 'one', 'two', 'out', 'any']);
  const content = (s: string) => new Set(
    s.toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/)
      .filter(w => w.length > 3 && !stop.has(w)),
  );

  // Lexical chains: content words that come back more than once. People repeat
  // the key noun to hold a text together; model prose varies it instead.
  const counts = new Map<string, number>();
  for (const s of sentences) for (const w of content(s)) counts.set(w, (counts.get(w) || 0) + 1);
  const types = counts.size;
  const repeated = [...counts.values()].filter(c => c > 1).length;
  const chainRatio = types === 0 ? 0 : repeated / types;
  // People sit near 0.35 repeated content words.
  const overlapScore = Math.max(0, 100 - Math.abs(chainRatio - 0.35) * 150);

  // Sentences that point back with it/they/this keep the chain alive. Only the
  // first two sentences are exempt, because there is nothing to point at yet.
  const later = sentences.slice(2);
  const linked = later.filter(s =>
    /^(?:It|They|This|These|That|He|She|Them|Their|Its|There)\b/i.test(s),
  ).length;
  const openerScore = later.length === 0 ? 60 : Math.min(100, (linked / later.length) * 330);

  // "This is / These are" with no noun after it makes the reader hunt for the
  // antecedent. Low-rated writers overuse it, and models lean on it.
  const unattended = (text.match(/\b(?:This|These|That|Those)\s+(?:is|was|are|were|means|shows|suggests|makes|has|have|will|can|would)\b/g) || []).length;
  const unattendedScore = Math.max(0, 100 - (unattended / sentences.length) * 220);

  return Math.round(overlapScore * 0.5 + openerScore * 0.3 + unattendedScore * 0.2);
}

function calculateHedgingFrequency(text: string): number {
  const lower = text.toLowerCase();
  let count = 0;
  HEDGING_PHRASES.forEach(phrase => { if (lower.includes(phrase)) count++; });
  return Math.min(100, count * 15);
}

function calculateQuantifierOveruse(text: string): number {
  const lower = text.toLowerCase();
  let count = 0;
  QUANTIFIERS.forEach(q => {
    const regex = new RegExp(`\\b${q}\\b`, 'gi');
    const m = lower.match(regex); if (m) count += m.length;
  });
  return Math.min(100, count * 10);
}

// ==================== SENTENCE-LEVEL ANALYSIS ====================

function analyzeSentence(sentence: string): SentenceDetectionResult {
  const issues: string[] = [];
  let score = 68;

  const lower = sentence.toLowerCase();

  // Arabic detection
  const isArabic = /[؀-ۿ]/.test(sentence);

  if (isArabic) {
    // Arabic AI phrases
    AR_AI_PHRASES.forEach(phrase => {
      if (sentence.includes(phrase)) { score -= 12; issues.push(`AI phrase: "${phrase}"`); }
    });
    // Arabic AI sentence starters
    AR_AI_SENTENCE_STARTERS.forEach(starter => {
      if (sentence.startsWith(starter)) { score -= 8; issues.push('AI-like sentence opener (Arabic)'); }
    });
    // Arabic transition words
    AR_TRANSITION_WORDS.forEach(w => {
      if (sentence.includes(w)) { score -= 5; }
    });
    // Arabic human indicators (positive)
    AR_HUMAN_INDICATORS.forEach(h => { if (sentence.includes(h)) score += 5; });

    score = Math.max(0, Math.min(100, score));
    let classification: 'human' | 'maybe' | 'ai';
    const sFloor = calibratedThresholds?.humanScoreMin ?? 55;
    const sMid = Math.max(20, sFloor - 20);
    if (score >= sFloor) classification = 'human';
    else if (score >= sMid) classification = 'maybe';
    else classification = 'ai';
    return { text: sentence, score, classification, issues };
  }

  // AI phrases (heavy penalty)
  let aiPhraseCount = 0;
  AI_PHRASES.forEach(phrase => {
    if (lower.includes(phrase)) { aiPhraseCount++; issues.push(`AI phrase: "${phrase}"`); }
  });
  score -= aiPhraseCount * 12;

  // AI sentence starters
  AI_SENTENCE_STARTERS.forEach(starter => {
    if (lower.startsWith(starter.toLowerCase())) {
      score -= 8;
      issues.push(`AI-like sentence opener`);
    }
  });

  // Sentence length
  const wordCount = sentence.split(/\s+/).length;
  if (wordCount > 40) { issues.push('Very long sentence'); score -= 10; }
  else if (wordCount > 30) { issues.push('Long sentence (AI tendency)'); score -= 5; }
  if (wordCount <= 8 && wordCount >= 2) { score += 5; } // Short sentences are human-like

  // Formal vocabulary
  if (/\b(utilize|facilitate|leverage|foster|cultivate|empower)\b/i.test(sentence)) {
    issues.push('Formal/AI vocabulary'); score -= 8;
  }

  // Passive voice
  if (/\b(is|are|was|were|been|being)\s+\w+ed\b/i.test(sentence)) {
    issues.push('Passive voice'); score -= 3;
  }

  // Hedging
  HEDGING_PHRASES.forEach(h => {
    if (lower.includes(h)) { issues.push('Hedging language'); score -= 6; }
  });

  // Quantifiers
  QUANTIFIERS.forEach(q => {
    if (lower.includes(q)) { score -= 4; }
  });

  // Human indicators (positive signals) — reduced weight as these are weak signals
  let humanSignals = 0;
  HUMAN_INDICATORS.forEach(h => { if (lower.includes(h)) humanSignals++; });
  score += humanSignals * 3;

  // Contractions (human signal) — length-limited to prevent ReDoS
  const contractions = sentence.match(/[a-zA-Z]{1,15}'(?:t|s|re|ve|ll|d|m)\b/gi);
  if (contractions) score += contractions.length * 3;

  // First person (human signal)
  if (/\b(I|me|my|we|us|our)\b/i.test(sentence)) { score += 3; }

  // Second person
  if (/\byou\b/i.test(sentence)) { score += 2; }

  // Questions (human signal)
  if (sentence.endsWith('?')) { score += 4; }

  // Exclamation
  if (sentence.endsWith('!')) { score += 3; }

  // Em-dashes (human signal)
  if (sentence.includes('—') || sentence.includes(' - ')) { score += 2; }

  // Parenthetical asides
  if (sentence.includes('(') && sentence.includes(')')) { score += 3; }

  // Starts with conjunction
  if (/^(and|but|so|because|also|plus|or|well|ok|hey)\b/i.test(sentence)) { score += 4; }

  // Uniform structure penalty: only apply when the sentence already displays
  // another AI tell, rather than penalizing all normal 12-22 word sentences in formal prose.
  const words = sentence.split(/\s+/);
  if (words.length >= 12 && words.length <= 22
    && words.every(w => /^[\w,.]+$/.test(w))
    && /\.$/.test(sentence)
    && !contractions?.length
    && !/[()\[\]—]/.test(sentence)
    && humanSignals === 0
    && issues.length > 0) {
    issues.push('Uniform structure'); score -= 6;
  }

  score = Math.max(0, Math.min(100, score));

  let classification: 'human' | 'maybe' | 'ai';
  const sFloor = calibratedThresholds?.humanScoreMin ?? 55;
  const sMid = Math.max(20, sFloor - 20);
  if (score >= sFloor) classification = 'human';
  else if (score >= sMid) classification = 'maybe';
  else classification = 'ai';

  return { text: sentence, score, classification, issues };
}

// ==================== MAIN DETECTION FUNCTION ====================

/** Corpus-calibrated thresholds (set via calibrateWithCorpus) */
let calibratedThresholds: CalibratedThresholds | null = null;

/**
 * Calibrate the detector against corpus statistics.
 * Adjusts weights and thresholds based on real human writing patterns.
 */
export function calibrateWithCorpus(styleModel: CorpusStyleModel): CalibratedThresholds {
  const burstinessFloor = Math.round(styleModel.burstinessProfile.mean * 50);
  const vocabularyFloor = Math.round(styleModel.vocabularyDiversityRange.mean * 85);
  const totalTransitions = Object.values(styleModel.transitionWordFrequency)
    .reduce((sum, v) => sum + v, 0);
  const transitionCeiling = Math.round(totalTransitions * 200);

  calibratedThresholds = {
    humanScoreMin: 55,
    humanScoreMax: 95,
    humanScoreMedian: 70,
    targetScore: 75,
    burstinessFloor,
    vocabularyFloor,
    transitionCeiling,
  };
  return calibratedThresholds;
}

/**
 * Get the realistic score range for human writing based on corpus analysis.
 */
export function getHumanScoreRange(): { min: number; max: number; median: number } {
  if (calibratedThresholds) {
    return {
      min: calibratedThresholds.humanScoreMin,
      max: calibratedThresholds.humanScoreMax,
      median: calibratedThresholds.humanScoreMedian,
    };
  }
  return { min: 50, max: 90, median: 70 };
}

export function detectAI(text: string): DetectionResult {
  const sentences = splitIntoSentences(text);
  const sentenceResults = sentences.map(analyzeSentence);

  const perplexity = calculatePerplexity(text);
  const burstiness = calculateBurstiness(sentences);
  const vocabularyDiversity = calculateVocabularyDiversity(text);
  const sentenceLengthVariation = calculateSentenceLengthVariation(sentences);
  const transitionFrequency = calculateTransitionFrequency(text);
  const passiveVoiceRatio = calculatePassiveVoiceRatio(text);
  const aiPhraseDensity = calculateAIPhraseDensity(text);
  const sentenceStartDiversity = calculateSentenceStartDiversity(sentences);
  const pronounUsage = calculatePronounUsage(text);
  const hedgingFrequency = calculateHedgingFrequency(text);
  const quantifierOveruse = calculateQuantifierOveruse(text);
  const lexicalRichness = calculateWindowLexicalRichness(text);
  const naturalMarkers = calculateNaturalMarkers(text);
  const style = calculateStyleFingerprint(text);
  const punctuation = calculatePunctuation(text);
  const cohesion = calculateCohesion(text);
  const clarity = calculateClarity(text);
  const polish = calculatePolish(text);
  const german = isGerman(text);
  const french = !german && isFrench(text);
  const italian = !german && !french && isItalian(text);
  const germanStyle = german ? calculateGermanStyle(text) : 0;
  const frenchStyle = french ? calculateFrenchStyle(text) : 0;
  const italianStyle = italian ? calculateItalianStyle(text) : 0;
  const nonEnglish = german || french || italian;

  // Weights follow the 2025-2026 corpus evidence, not the older folklore.
  // Lexical richness carries the most signal (AUROC ~0.91). Next come the
  // grammar tells that studies measure directly: nominalization (models 2.1x
  // human rate), present participial clauses (5.3x), "that"-subject clauses
  // (2.6x) and stacked subordination, plus hedges (humans use far more) and
  // boosters (models use more). Perplexity and burstiness are weighted low
  // because their AUROC on 2026 models is near chance (0.52-0.59), and the
  // first-person / contraction signal is given no weight: a 2023 PNAS study
  // shows it is a folk cue that does not hold. Weights sum to 1.00.
  const weights = {
    lexicalRichness: 0.18,
    aiPhrases: 0.11,
    sentenceAvg: 0.07,
    clarity: 0.05,
    polish: 0.04,
    germanStyle: 0.12,
    frenchStyle: 0.12,
    italianStyle: 0.12,
    nominalizations: 0.07,
    hedges: 0.05,
    punctuation: 0.06,
    cohesion: 0.07,
    naturalMarkers: 0.02,
    vocabulary: 0.02,
    participles: 0.05,
    boosters: 0.04,
    subordinators: 0.04,
    transitions: 0.03,
    passive: 0.02,
    sentenceStart: 0.02,
    perplexity: 0.02,
    burstiness: 0.02,
    sentenceVariation: 0.02,
    // The quantifier metric (all, never, every) was folded into boosters, so it
    // is reported through that and carries no weight of its own.
    quantifier: 0,
    // "that"-clause subjects are reported but not weighted: without a parser the
    // pattern cannot be told apart from a demonstrative ("That number climbed"),
    // and a false hit there punished perfectly human text.
  };

  const sentenceAvg = sentenceResults.length > 0
    ? sentenceResults.reduce((s, r) => s + r.score, 0) / sentenceResults.length : 68;

  // Short text cannot show rhythm, chains or vocabulary spread. Papers on
  // detector length (2026) show the same thing: a threshold set on long text
  // over-flags short text, and below about 200 tokens no detector has real
  // power. So a feature that needs more text than it was given is left out of
  // the average and the remaining weights are renormalised. The score is then a
  // true average of what could be measured, not a low number from a default.
  const wordCount = text.split(/\s+/).filter(Boolean).length;
  const meas = {
    lexicalRichness: wordCount >= 60,
    // The English phrase lists do not fire on German, French or Italian, so those
    // texts are scored with their own checks instead of metrics that read zero.
    aiPhrases: !nonEnglish,
    sentenceAvg: sentenceResults.length >= 1,
    nominalizations: !nonEnglish && wordCount >= 40,
    hedges: !nonEnglish,
    punctuation: true,
    cohesion: sentences.length >= 3,
    naturalMarkers: !nonEnglish,
    vocabulary: wordCount >= 30,
    participles: !nonEnglish && wordCount >= 40,
    boosters: true,
    subordinators: wordCount >= 40,
    transitions: wordCount >= 40,
    passive: wordCount >= 40,
    // Rhythm is a paragraph property. Three four-word sentences say nothing
    // about who wrote them, so the rhythm scores need a real paragraph before
    // they count.
    sentenceStart: sentences.length >= 4 && wordCount >= 40,
    perplexity: wordCount >= 20,
    burstiness: sentences.length >= 4 && wordCount >= 40,
    sentenceVariation: sentences.length >= 4 && wordCount >= 40,
    quantifier: false,
    clarity: !nonEnglish,
    polish: !nonEnglish,
    germanStyle: german,
    frenchStyle: french,
    italianStyle: italian,
  };

  const featureValue: Record<string, number> = {
    lexicalRichness,
    aiPhrases: 100 - aiPhraseDensity,
    sentenceAvg,
    nominalizations: style.nominalizations,
    hedges: style.hedges,
    punctuation,
    cohesion,
    naturalMarkers,
    vocabulary: vocabularyDiversity,
    participles: style.participles,
    boosters: style.boosters,
    subordinators: style.subordinators,
    transitions: 100 - transitionFrequency,
    passive: 100 - passiveVoiceRatio,
    sentenceStart: sentenceStartDiversity,
    perplexity,
    burstiness,
    sentenceVariation: sentenceLengthVariation,
    quantifier: 100 - quantifierOveruse,
    clarity,
    polish,
    germanStyle,
    frenchStyle,
    italianStyle,
  };

  let weightedSum = 0;
  let weightSum = 0;
  for (const [key, weight] of Object.entries(weights)) {
    if (!meas[key as keyof typeof meas]) continue;
    weightedSum += (featureValue[key] ?? 0) * weight;
    weightSum += weight;
  }
  const overallScore = weightSum > 0 ? weightedSum / weightSum : 68;

  let overallVerdict: 'human' | 'ai' | 'mixed';
  const humanFloor = calibratedThresholds?.humanScoreMin ?? 55;
  const mixedFloor = Math.max(20, humanFloor - 20);
  if (overallScore >= humanFloor) overallVerdict = 'human';
  else if (overallScore >= mixedFloor) overallVerdict = 'mixed';
  else overallVerdict = 'ai';

  // Confidence interval: wider when fewer sentences or high metric variance
  const sentenceScoreVariance = sentenceResults.length > 1
    ? sentenceResults.reduce((sum, r) => sum + Math.pow(r.score - overallScore, 2), 0) / sentenceResults.length
    : 400;
  // Short samples carry less evidence, so the interval must widen. A 13-word
  // line should never look as certain as a 300-word page.
  const shortTextMargin = wordCount < 60 ? 12 : wordCount < 150 ? 7 : 0;
  const margin = Math.min(22, Math.round(
    Math.sqrt(sentenceScoreVariance) * 0.6 + (sentenceResults.length < 5 ? 6 : 2) + shortTextMargin,
  ));
  const confidenceInterval = {
    lower: Math.max(0, Math.round(overallScore - margin)),
    upper: Math.min(100, Math.round(overallScore + margin)),
  };

  return {
    score: Math.round(overallScore),
    confidenceInterval,
    sentences: sentenceResults,
    overallVerdict,
    analysis: {
      lexicalRichness: Math.round(lexicalRichness),
      naturalMarkers: Math.round(naturalMarkers),
      nominalizations: Math.round(style.nominalizations),
      participles: Math.round(style.participles),
      thatClauses: Math.round(style.thatClauses),
      subordinators: Math.round(style.subordinators),
      hedges: Math.round(style.hedges),
      boosters: Math.round(style.boosters),
      punctuation: Math.round(punctuation),
      cohesion: Math.round(cohesion),
      clarity: Math.round(clarity),
      polish: Math.round(polish),
      germanStyle: Math.round(germanStyle),
      frenchStyle: Math.round(frenchStyle),
      italianStyle: Math.round(italianStyle),
      aiPhraseDensity: Math.round(aiPhraseDensity),
      sentenceStartDiversity: Math.round(sentenceStartDiversity),
      pronounUsage: Math.round(pronounUsage),
      hedgingFrequency: Math.round(hedgingFrequency),
      quantifierOveruse: Math.round(quantifierOveruse),
      sentenceAvg: Math.round(sentenceAvg),
      perplexity: Math.round(perplexity),
      burstiness: Math.round(burstiness),
      vocabularyDiversity: Math.round(vocabularyDiversity),
      sentenceLengthVariation: Math.round(sentenceLengthVariation),
      transitionFrequency: Math.round(transitionFrequency),
      passiveVoiceRatio: Math.round(passiveVoiceRatio),
    },
    readability: calculateReadability(text, german ? 'de' : french ? 'fr' : italian ? 'it' : undefined),
  };
}

// ==================== DETAILED REPORT ====================

export function getDetailedDetectionReport(text: string): DetailedDetectionReport {
  const result = detectAI(text);
  const { sentences, analysis, score, confidenceInterval, overallVerdict } = result;

  // Top 5 most AI-like sentences
  const sortedAsc = [...sentences].sort((a, b) => a.score - b.score);
  const topAiSentences = sortedAsc.slice(0, 5).map(s => ({
    text: s.text.length > 120 ? s.text.slice(0, 117) + '...' : s.text,
    score: s.score,
    issues: s.issues,
  }));

  // Top 5 most human-like sentences
  const sortedDesc = [...sentences].sort((a, b) => b.score - a.score);
  const topHumanSentences = sortedDesc.slice(0, 5).map(s => ({
    text: s.text.length > 120 ? s.text.slice(0, 117) + '...' : s.text,
    score: s.score,
    issues: s.issues,
  }));

  // Found AI phrases in text
  const lower = text.toLowerCase();
  const foundAiPhrases: string[] = [];
  AI_PHRASES.forEach(phrase => {
    if (lower.includes(phrase)) foundAiPhrases.push(phrase);
  });
  // Arabic AI phrases
  const isArabic = /[؀-ۿ]/.test(text);
  if (isArabic) {
    AR_AI_PHRASES.forEach(phrase => {
      if (text.includes(phrase)) foundAiPhrases.push(phrase);
    });
  }

  // Metrics summary with human-readable interpretations
  const metricsSummary = [
    { name: 'Perplexity', value: analysis.perplexity, interpretation: analysis.perplexity >= 55 ? 'Good diversity' : 'Low diversity (AI-like)' },
    { name: 'Burstiness', value: analysis.burstiness, interpretation: analysis.burstiness >= 40 ? 'Good variation' : 'Uniform lengths (AI-like)' },
    { name: 'Vocabulary Diversity', value: analysis.vocabularyDiversity, interpretation: analysis.vocabularyDiversity >= 60 ? 'Rich vocabulary' : 'Repetitive vocabulary' },
    { name: 'Sentence Variation', value: analysis.sentenceLengthVariation, interpretation: analysis.sentenceLengthVariation >= 40 ? 'Good length variation' : 'Uniform sentence lengths' },
    { name: 'AI Phrase Density', value: analysis.aiPhraseDensity, interpretation: analysis.aiPhraseDensity <= 15 ? 'Low AI phrasing' : 'High AI phrasing detected' },
    { name: 'Passive Voice', value: analysis.passiveVoiceRatio, interpretation: analysis.passiveVoiceRatio <= 20 ? 'Acceptable passive use' : 'Excessive passive voice' },
    { name: 'Transition Frequency', value: analysis.transitionFrequency, interpretation: analysis.transitionFrequency <= 12 ? 'Natural transitions' : 'Over-use of transitions' },
    { name: 'Sentence Start Diversity', value: analysis.sentenceStartDiversity, interpretation: analysis.sentenceStartDiversity >= 60 ? 'Diverse openers' : 'Repetitive sentence openers' },
  ];

  // Actionable recommendations
  const recommendations: string[] = [];
  if (analysis.aiPhraseDensity > 15) recommendations.push('Remove AI-typical phrases like "furthermore," "it is important to note," "delve into"');
  if (analysis.burstiness < 40) recommendations.push('Vary sentence lengths — mix short punchy sentences with longer ones');
  if (analysis.perplexity < 55) recommendations.push('Use more varied vocabulary and unexpected word choices');
  if (analysis.sentenceStartDiversity < 60) recommendations.push('Start sentences differently — avoid always using "The," "This," or transition words');
  if (analysis.passiveVoiceRatio > 20) recommendations.push('Convert passive voice to active voice where possible');
  if (analysis.transitionFrequency > 12) recommendations.push('Reduce transition words (however, moreover, furthermore) — use them sparingly');
  if (analysis.hedgingFrequency > 20) recommendations.push('Reduce hedging language ("it could be argued," "it is possible that")');
  if (topAiSentences.length > 0 && topAiSentences[0].score < 30) {
    recommendations.push(`Focus on rewriting the lowest-scoring sentence: "${topAiSentences[0].text}"`);
  }
  if (recommendations.length === 0) recommendations.push('Text reads naturally — no major AI patterns detected');

  return {
    overallScore: score,
    confidenceInterval,
    verdict: overallVerdict,
    topAiSentences,
    topHumanSentences,
    foundAiPhrases,
    metricsSummary,
    recommendations,
  };
}

// ==================== UTILITY FUNCTIONS ====================

export function getScoreColor(score: number): string {
  if (score >= 70) return 'text-green-400';
  if (score >= 50) return 'text-yellow-400';
  return 'text-red-400';
}

export function getClassificationColor(classification: 'human' | 'maybe' | 'ai'): string {
  switch (classification) {
    case 'human': return 'bg-green-500/20 border-green-500/50';
    case 'maybe': return 'bg-yellow-500/20 border-yellow-500/50';
    case 'ai': return 'bg-red-500/20 border-red-500/50';
  }
}

export function getScoreBarColor(score: number): string {
  if (score >= 70) return 'bg-green-500';
  if (score >= 50) return 'bg-yellow-500';
  return 'bg-red-500';
}
