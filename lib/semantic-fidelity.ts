import { splitIntoSentences } from '@/lib/text-utils';
import { countWords } from '@/lib/storage';

export interface SemanticFidelityReport {
  score: number;
  verdict: 'preserved' | 'review' | 'drift';
  lexicalOverlap: number;
  keywordRecall: number;
  lengthRatio: number;
  sentenceAlignment: number;
  entityRecall: number;
  numberRecall: number;
  negationConsistency: number;
  urlRecall: number;
  emailRecall: number;
  codeRecall: number;
  markdownRecall: number;
  protectedTokenRecall: number;
  warnings: string[];
}

const NEGATION_TERMS = new Set(['no', 'not', 'never', 'none', 'without', 'cannot', 'cant', 'wont', 'isnt', 'arent', 'wasnt', 'werent', 'dont', 'doesnt', 'didnt']);

const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'but', 'by', 'for', 'from', 'has', 'have',
  'in', 'into', 'is', 'it', 'its', 'of', 'on', 'or', 'that', 'the', 'their', 'this', 'to',
  'was', 'were', 'will', 'with', 'you', 'your', 'we', 'our', 'they', 'them', 'i', 'me',
]);

function normalizeTokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[’']/g, '')
    .match(/[\p{L}\p{N}]+/gu)?.filter(token => token.length > 2 && !STOP_WORDS.has(token)) ?? [];
}

function cosineSimilarity(a: Map<string, number>, b: Map<string, number>): number {
  let dot = 0;
  let aMag = 0;
  let bMag = 0;
  for (const value of a.values()) aMag += value * value;
  for (const value of b.values()) bMag += value * value;
  for (const [key, value] of a) dot += value * (b.get(key) ?? 0);
  if (aMag === 0 || bMag === 0) return 0;
  return dot / (Math.sqrt(aMag) * Math.sqrt(bMag));
}

function vectorize(tokens: string[], ngramSize = 1): Map<string, number> {
  const vector = new Map<string, number>();
  for (let i = 0; i <= tokens.length - ngramSize; i++) {
    const gram = tokens.slice(i, i + ngramSize).join(' ');
    vector.set(gram, (vector.get(gram) ?? 0) + 1);
  }
  return vector;
}

function topKeywords(tokens: string[], limit = 24): string[] {
  const counts = vectorize(tokens);
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)
    .slice(0, limit)
    .map(([token]) => token);
}

function extractUrls(text: string): string[] {
  return text.match(/https?:\/\/[^\s)\]}>"']+/gi) ?? [];
}

function extractEmails(text: string): string[] {
  return text.match(/[A-Z0-9][A-Z0-9._%-]{0,30}@[A-Z0-9][A-Z0-9.-]{0,30}\.[A-Z]{2,10}/gi) ?? [];
}

function extractCodeSnippets(text: string): string[] {
  const fenced = text.match(/```[\s\S]*?```/g) ?? [];
  const inline = text.match(/`[^`]+`/g) ?? [];
  return [...fenced, ...inline];
}

function extractMarkdownMarkers(text: string): string[] {
  const markers: string[] = [];
  for (const m of text.matchAll(/#{1,6}\s+\S+/g)) markers.push(m[0]);
  for (const m of text.matchAll(/\*\*[^*]{1,200}\*\*/g)) markers.push(m[0]);
  for (const m of text.matchAll(/\[[^\]]{1,200}\]\([^)]{1,200}\)/g)) markers.push(m[0]);
  return markers;
}

function extractProtectedTokens(text: string): string[] {
  return text.match(/\b(?:sk-[A-Za-z0-9_-]{8,}|[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}|[A-Fa-f0-9]{32,})\b/g) ?? [];
}

// A rewrite may spell a number out ("2 accounts" -> "two accounts"). Both
// forms must count as the same fact, or a good rewrite reads as a lost number.
const NUMBER_WORDS: Record<string, string> = {
  once: '1', one: '1', twice: '2', two: '2', three: '3', four: '4', five: '5',
  six: '6', seven: '7', eight: '8', nine: '9', ten: '10', eleven: '11',
  twelve: '12', half: '0.5',
};

function extractNumbers(text: string): string[] {
  const digits = text.match(/[-+]?\d+(?:[.,:]\d+)*(?:%|x|×)?/g) ?? [];
  const spelled = (text.toLowerCase().match(/\b(?:once|one|twice|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|half)\b/g) ?? [])
    .map(word => NUMBER_WORDS[word]);
  return [...digits, ...spelled];
}

function extractEntities(text: string): string[] {
  // Spaces and tabs only: "\s+" let a name run across a paragraph break and
  // produced an entity like "Nothing.\n\nTwo".
  const matches = text.match(/\b(?:[A-Z][\p{L}\p{N}&.-]*(?:[ \t]+[A-Z][\p{L}\p{N}&.-]*){0,3})\b/gu) ?? [];
  // A single capitalised word at the start of a sentence is usually just the
  // first word ("Two reps ..."), not a name. Multi-word names always count.
  const sentenceStarts = new Set(
    text.split(/(?<=[.!?])\s+/).map(sentence => (sentence.split(/\s+/)[0] || '').toLowerCase()),
  );
  return matches
    .filter(entity => !STOP_WORDS.has(entity.toLowerCase()))
    .filter(entity => !(entity.split(/\s+/).length === 1 && sentenceStarts.has(entity.toLowerCase())))
    .slice(0, 32);
}

function recall(expected: string[], actual: string[]): number {
  if (expected.length === 0) return 1;
  const actualSet = new Set(actual.map(item => item.toLowerCase()));
  return expected.filter(item => actualSet.has(item.toLowerCase())).length / expected.length;
}

function negationSignature(text: string): string[] {
  return normalizeTokens(text).filter(token => NEGATION_TERMS.has(token));
}

function clampPercent(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value * 100)));
}

export function assessSemanticFidelity(original: string, rewritten: string): SemanticFidelityReport {
  const originalTokens = normalizeTokens(original);
  const rewrittenTokens = normalizeTokens(rewritten);
  const unigramCosine = cosineSimilarity(vectorize(originalTokens), vectorize(rewrittenTokens));
  const bigramCosine = cosineSimilarity(vectorize(originalTokens, 2), vectorize(rewrittenTokens, 2));
  const keywords = topKeywords(originalTokens);
  const rewrittenSet = new Set(rewrittenTokens);
  const keywordRecall = keywords.length === 0
    ? 1
    : keywords.filter(keyword => rewrittenSet.has(keyword)).length / keywords.length;

  const inputWords = Math.max(1, countWords(original));
  const outputWords = Math.max(1, countWords(rewritten));
  const lengthRatioRaw = Math.min(inputWords, outputWords) / Math.max(inputWords, outputWords);
  const originalSentences = Math.max(1, splitIntoSentences(original).length);
  const rewrittenSentences = Math.max(1, splitIntoSentences(rewritten).length);
  const sentenceAlignment = Math.min(originalSentences, rewrittenSentences) / Math.max(originalSentences, rewrittenSentences);
  // A rewrite may lowercase a common noun ("the App" -> "the app"). A
  // one-word entity that appears as a plain word still counts as kept.
  const entityRecallRaw = (() => {
    const expected = extractEntities(original);
    if (expected.length === 0) return 1;
    const actualEntities = new Set(extractEntities(rewritten).map(item => item.toLowerCase()));
    const actualWords = new Set(rewritten.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean));
    const kept = expected.filter(entity => actualEntities.has(entity.toLowerCase())
      || (entity.split(/\s+/).length === 1 && actualWords.has(entity.toLowerCase())));
    return kept.length / expected.length;
  })();
  const numberRecallRaw = recall(extractNumbers(original), extractNumbers(rewritten));
  const originalNegations = negationSignature(original);
  const rewrittenNegations = negationSignature(rewritten);
  // Count the direction, not the tally: a rewrite may say "neither could" for
  // "they could not" and keep the meaning. Only a flip from no negation to some
  // negation (or the reverse) is a real risk.
  const negationConsistencyRaw = (originalNegations.length === 0) === (rewrittenNegations.length === 0) ? 1 : 0;
  const urlRecallRaw = recall(extractUrls(original), extractUrls(rewritten));
  const emailRecallRaw = recall(extractEmails(original), extractEmails(rewritten));
  const codeRecallRaw = recall(extractCodeSnippets(original), extractCodeSnippets(rewritten));
  const markdownRecallRaw = recall(extractMarkdownMarkers(original), extractMarkdownMarkers(rewritten));
  const protectedTokenRecallRaw = recall(extractProtectedTokens(original), extractProtectedTokens(rewritten));
  const protectedRecallRaw = Math.min(urlRecallRaw, emailRecallRaw, codeRecallRaw, markdownRecallRaw, protectedTokenRecallRaw);

  // Facts weigh more than wording. A free rewrite changes the words on purpose,
  // so n-gram overlap is a weak signal and the fact checks carry the report.
  const weightedScore = (unigramCosine * 0.22) + (bigramCosine * 0.10) + (keywordRecall * 0.18) + (lengthRatioRaw * 0.08) + (sentenceAlignment * 0.04) + (entityRecallRaw * 0.14) + (numberRecallRaw * 0.12) + (negationConsistencyRaw * 0.08) - ((1 - protectedRecallRaw) * 0.12);
  const warnings: string[] = [];
  const factsHeld = entityRecallRaw >= 0.9 && numberRecallRaw >= 1 && negationConsistencyRaw >= 1 && protectedRecallRaw >= 1;
  // Wording warnings only matter when a fact is missing. Otherwise they would
  // flag every good rewrite, which is the whole point of the app.
  if (!factsHeld) {
    if (keywordRecall < 0.55) warnings.push('Important keywords may have been dropped.');
    if (lengthRatioRaw < 0.55) warnings.push('Output length changed substantially; review for omissions or additions.');
    if (sentenceAlignment < 0.6) warnings.push('Sentence structure changed substantially; verify meaning manually.');
    if (unigramCosine < 0.5 && inputWords > 30) warnings.push('Vocabulary diverged significantly; check that core concepts are preserved.');
    if (bigramCosine < 0.15 && inputWords > 30) warnings.push('Phrase-level overlap is low; check for semantic drift.');
  }
  if (entityRecallRaw < 0.8) warnings.push('Some named entities may have changed or disappeared.');
  if (numberRecallRaw < 1) warnings.push('A number, percentage, date, or measurement may have changed or disappeared.');
  if (negationConsistencyRaw < 1) warnings.push('Negation count changed; verify that the meaning was not inverted.');
  if (urlRecallRaw < 1) warnings.push('A URL may have changed or disappeared.');
  if (emailRecallRaw < 1) warnings.push('An email address may have changed or disappeared.');
  if (codeRecallRaw < 1) warnings.push('A code snippet may have changed or disappeared.');
  if (markdownRecallRaw < 1) warnings.push('Markdown structure may have changed or disappeared.');
  if (protectedTokenRecallRaw < 1) warnings.push('A protected token/API-key-like value may have changed or disappeared.');

  const score = clampPercent(weightedScore);
  return {
    score,
    // Every fact held and the text is a sane length: call it preserved, even
    // when the wording moved a long way.
    verdict: factsHeld && lengthRatioRaw >= 0.5 && score >= 45
      ? 'preserved'
      : score >= 74 ? 'preserved' : score >= 58 ? 'review' : 'drift',
    lexicalOverlap: clampPercent(unigramCosine),
    keywordRecall: clampPercent(keywordRecall),
    lengthRatio: clampPercent(lengthRatioRaw),
    sentenceAlignment: clampPercent(sentenceAlignment),
    entityRecall: clampPercent(entityRecallRaw),
    numberRecall: clampPercent(numberRecallRaw),
    negationConsistency: clampPercent(negationConsistencyRaw),
    urlRecall: clampPercent(urlRecallRaw),
    emailRecall: clampPercent(emailRecallRaw),
    codeRecall: clampPercent(codeRecallRaw),
    markdownRecall: clampPercent(markdownRecallRaw),
    protectedTokenRecall: clampPercent(protectedTokenRecallRaw),
    warnings,
  };
}
