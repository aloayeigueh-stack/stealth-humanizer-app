// Measured AI-text patterns, as rules.
//
// Every list below comes from published work, not from guesswork:
//
// - Focal words (delve, showcasing, underscores, intricate, surpasses, garnered,
//   advancements, aligns ...): Juzek & Ward, COLING 2025, 21 focal words that
//   both rose in PubMed 2020-2024 and were overused by ChatGPT-3.5
//   (https://aclanthology.org/2025.coling-main.426.pdf). The 2025 Science
//   Advances study of 15.1M abstracts found 379 such style words and estimated
//   13.5% of 2024 abstracts were LLM-processed
//   (https://pmc.ncbi.nlm.nih.gov/articles/PMC12219543/).
// - Overrepresented words in matched corpora (tapestry 155x, camaraderie 162x,
//   palpable, amidst, solace, fleeting, unravel, cacophony, ignite, vibrant,
//   grapple): Reinhart et al., PNAS 2025
//   (https://www.pnas.org/doi/full/10.1073/pnas.2422455122).
// - Stock phrases ("in today's fast-paced world", "the ever-evolving landscape",
//   "a testament to", "blur the line between", "become a focal point"): Pangram
//   supporting-evidence page, which reports 30 AI phrase matches per 10,000
//   words against 3 in human text (https://www.pangram.com/supporting-evidence).
// - Present-participial tails 5.3x human rate, subject "that" clauses 2.6x,
//   nominalizations 2.1x, phrasal coordination 1.9x: Reinhart et al., PNAS 2025.
// - Triads 19 vs 5 per 10,000 words, bullet lists 28 vs 3, em dash 17 vs 2:
//   Pangram (vendor corpus, so treated as a signal, not a rule).
//
// Each function here is deterministic and meaning-preserving: it never drops a
// name, number, quote or link (rescue.ts guards that again with factsIntact).

// ==================== WORD TABLES ====================

/**
 * Overused word -> plain word. Inflections are listed one by one so the
 * grammar survives: a blind stem swap turns "boasts" into "have".
 */
export const PLAIN_WORDS: [RegExp, string][] = [
  // Delve family (the single strongest reported marker).
  [/\bdelving into\b/gi, 'looking into'],
  [/\bdelves into\b/gi, 'looks into'],
  [/\bdelved into\b/gi, 'looked into'],
  [/\bdelving\b/gi, 'looking'],
  [/\bdelves\b/gi, 'looks'],
  [/\bdelved\b/gi, 'looked'],
  // Showcase / underscore / boast families.
  [/\bshowcasing\b/gi, 'showing'],
  [/\bshowcased\b/gi, 'showed'],
  [/\bshowcases\b/gi, 'shows'],
  [/\bunderscoring\b/gi, 'showing'],
  [/\bunderscored\b/gi, 'showed'],
  [/\bunderscores\b/gi, 'shows'],
  [/\bunderscore\b/gi, 'show'],
  [/\bboasting\b/gi, 'having'],
  [/\bboasts\b/gi, 'has'],
  [/\bboasted\b/gi, 'had'],
  // "Upgrade" vocabulary that carries no information.
  [/\bintricacies\b/gi, 'details'],
  [/\bintricate\b/gi, 'detailed'],
  [/\bsurpassing\b/gi, 'beating'],
  [/\bsurpasses\b/gi, 'beats'],
  [/\bsurpassed\b/gi, 'beat'],
  [/\bgarnered\b/gi, 'gathered'],
  [/\bemphasizing\b/gi, 'stressing'],
  [/\bemphasizes\b/gi, 'stresses'],
  [/\bgroundbreaking\b/gi, 'new'],
  [/\badvancements\b/gi, 'advances'],
  [/\baligns\b/gi, 'fits'],
  [/\baligning\b/gi, 'fitting'],
  [/\bcomprehensive\b/gi, 'full'],
  [/\bcrucial\b/gi, 'key'],
  [/\benhancing\b/gi, 'improving'],
  [/\benhances\b/gi, 'improves'],
  [/\bexhibited\b/gi, 'showed'],
  [/\bvibrant\b/gi, 'lively'],
  [/\bamidst\b/gi, 'among'],
  [/\btapestries\b/gi, 'mixes'],
  [/\btapestry\b/gi, 'mix'],
  [/\bpalpable\b/gi, 'obvious'],
  [/\bcamaraderie\b/gi, 'friendship'],
  [/\bsolace\b/gi, 'comfort'],
  [/\bfleeting\b/gi, 'brief'],
  [/\bunraveling\b/gi, 'working out'],
  [/\bunravels\b/gi, 'works out'],
  [/\bunravel\b/gi, 'work out'],
  [/\bcacophony\b/gi, 'noise'],
  [/\bigniting\b/gi, 'starting'],
  [/\bignites\b/gi, 'starts'],
  [/\bignite\b/gi, 'start'],
  [/\bgrapples\b/gi, 'wrestles'],
  [/\bgrappling\b/gi, 'wrestling'],
  [/\bgrapple\b/gi, 'wrestle'],
  [/\bunspoken\b/gi, 'unsaid'],
  [/\bmyriad\b/gi, 'many'],
  [/\bplethora\b/gi, 'plenty'],
  [/\brealm of\b/gi, 'area of'],
  [/\brealms of\b/gi, 'areas of'],
  [/\brealm\b/gi, 'area'],
  // Late-2010s "business" vocabulary.
  [/\bleveraging\b/gi, 'using'],
  [/\bleverages\b/gi, 'uses'],
  [/\bleveraged\b/gi, 'used'],
  [/\bleverage\b/gi, 'use'],
  [/\bseamlessly\b/gi, 'smoothly'],
  [/\bseamless\b/gi, 'smooth'],
  [/\brobust\b/gi, 'strong'],
  [/\bfostering\b/gi, 'building'],
  [/\bfosters\b/gi, 'builds'],
  [/\bfostered\b/gi, 'built'],
  [/\bfoster\b/gi, 'build'],
  [/\bpivotal\b/gi, 'central'],
  [/\bmeticulously\b/gi, 'carefully'],
  [/\bmeticulous\b/gi, 'careful'],
  [/\butilizing\b/gi, 'using'],
  [/\butilizes\b/gi, 'uses'],
  [/\butilized\b/gi, 'used'],
  [/\butilize\b/gi, 'use'],
  [/\bfacilitating\b/gi, 'helping'],
  [/\bfacilitates\b/gi, 'helps'],
  [/\bfacilitated\b/gi, 'helped'],
  [/\bfacilitate\b/gi, 'help'],
  [/\boptimal\b/gi, 'best'],
  [/\bnumerous\b/gi, 'many'],
  [/\belucidate\b/gi, 'explain'],
  [/\bdelineate\b/gi, 'describe'],
  [/\bparadigm\b/gi, 'model'],
];

// ==================== STOCK PHRASES ====================

/** Phrase -> plain replacement. Longest first: the loop runs in order. */
export const STOCK_PHRASES: [RegExp, string][] = [
  [/\bin today's fast-paced world,?\s*/gi, ''],
  [/\bin today's fast paced world,?\s*/gi, ''],
  [/\bin today's digital age,?\s*/gi, ''],
  [/\bin the ever-evolving landscape of\b/gi, 'in'],
  [/\bthe ever-evolving landscape of\b/gi, 'the changing world of'],
  [/\bever-evolving\b/gi, 'changing'],
  [/\bnavigate the tapestry of\b/gi, 'deal with'],
  [/\bcomplex tapestry of\b/gi, 'tangle of'],
  [/\ba tapestry of\b/gi, 'a mix of'],
  [/\bblur(?:s|ring)? the line between\b/gi, 'mix'],
  [/\ba testament to\b/gi, 'a sign of'],
  [/\bplay(?:s|ed)? a significant role in shaping\b/gi, 'shaped'],
  [/\bplay(?:s|ed)? a crucial role in\b/gi, 'matters in'],
  [/\bbecome a focal point\b/gi, 'draw attention'],
  [/\bforces? (?:us|you) to (?:confront|navigate|reckon with)\b/gi, 'makes us face'],
  [/\bfascinating and complex\b/gi, 'complex'],
  [/\bmaking it simple to\b/gi, 'so you can'],
  [/\bcan vary depending on the specific\b/gi, 'depends on the'],
  [/\bit is worth noting that\b/gi, ''],
  [/\bworth noting that\b/gi, ''],
  [/\bin the realm of\b/gi, 'in'],
  [/\bwhen it comes to\b/gi, 'for'],
  [/\bthe fact that\b/gi, 'that'],
  [/\bdue to the fact that\b/gi, 'because'],
  [/\bin order to\b/gi, 'to'],
  [/\bat this point in time\b/gi, 'now'],
  [/\bhas the ability to\b/gi, 'can'],
  [/\bthe majority of\b/gi, 'most'],
  [/\ba large number of\b/gi, 'many'],
  [/\bfor the purpose of\b/gi, 'to'],
  [/\bin the event that\b/gi, 'if'],
  [/\bprior to\b/gi, 'before'],
  [/\bsubsequent to\b/gi, 'after'],
  [/\bin close proximity to\b/gi, 'near'],
  [/\bwith regard to\b/gi, 'about'],
  [/\bwith respect to\b/gi, 'about'],
  [/\bon a daily basis\b/gi, 'daily'],
  [/\bin a timely manner\b/gi, 'on time'],
  [/\bmake a decision\b/gi, 'decide'],
  [/\bprovide assistance\b/gi, 'help'],
  [/\bconduct an analysis\b/gi, 'analyse'],
  [/\bI am writing to provide\b/gi, "I'm writing to give"],
];

// ==================== PARTICIPIAL TAILS ====================

/**
 * Present-participial clauses are 5.3x more common in GPT-4o text than in human
 * text (PNAS 2025). ", highlighting X" becomes "That shows X." — same content,
 * one finite verb, one more sentence. This also raises burstiness, because the
 * clause becomes its own short sentence.
 */
const TAIL_VERBS: Record<string, string> = {
  // "showing" is here because the word table may have already turned
  // "showcasing" into "showing" before this rule runs.
  showing: 'shows',
  highlighting: 'shows',
  underscores: 'shows',
  underscoring: 'shows',
  showcasing: 'shows',
  demonstrating: 'shows',
  illustrating: 'shows',
  revealing: 'shows',
  reflecting: 'reflects',
  emphasizing: 'stresses',
  emphasising: 'stresses',
  signaling: 'signals',
  signalling: 'signals',
  reinforcing: 'backs up',
  cementing: 'locks in',
  solidifying: 'locks in',
  spotlighting: 'puts a light on',
  pointing: 'points',
};

const PARTICIPIAL_TAIL = new RegExp(
  String.raw`,\s*(${Object.keys(TAIL_VERBS).join('|')})\s+([^.;:!?]{3,110})(?=[.;:!?])`,
  'gi',
);

export function trimParticipialTails(text: string): string {
  return text.replace(PARTICIPIAL_TAIL, (_m, verb: string, rest: string) => {
    const finite = TAIL_VERBS[verb.toLowerCase()] ?? 'shows';
    const cleaned = rest.trim().replace(/^(that|how)\s+/i, '');
    // A clause starting with a bare verb cannot take "That shows X": keep it.
    if (/^(?:to|of|in|on|at|by|for|with|from|as)\b/i.test(cleaned)) {
      return `. That ${finite} ${cleaned}`;
    }
    return `. That ${finite} ${cleaned.replace(/^the\s+/i, 'the ')}`;
  });
}

/** Leading participial opener: "Highlighting X, the report says ..." -> "The report says ...". */
export function trimParticipialOpeners(text: string): string {
  return text.replace(
    /(^|[.!?]\s+)(?:Highlighting|Underscoring|Showcasing|Demonstrating|Reflecting|Emphasizing|Illustrating)\s+[^,.]{3,80},\s+/g,
    (_m, prefix: string) => prefix,
  );
}

// ==================== NOMINALIZATIONS ====================

/**
 * "the implementation of X" -> "implementing X". Nominalizations run 2.1x higher
 * in GPT-4o text than in human text (PNAS 2025). Only the simple, safe form is
 * rewritten: "the NOUN of" followed by a word, never a possessive.
 */
const GERUNDS: Record<string, string> = {
  implementation: 'implementing',
  utilization: 'using',
  integration: 'integrating',
  optimization: 'optimizing',
  optimisation: 'optimising',
  advancement: 'advancing',
  development: 'developing',
  consideration: 'considering',
  creation: 'creating',
  analysis: 'analysing',
  assessment: 'assessing',
  reduction: 'cutting',
  improvement: 'improving',
  adoption: 'adopting',
  application: 'applying',
  introduction: 'introducing',
  expansion: 'expanding',
  transformation: 'changing',
  evaluation: 'evaluating',
  examination: 'examining',
};

const NOMINALIZATION = new RegExp(
  String.raw`\bthe\s+(${Object.keys(GERUNDS).join('|')})\s+of\s+`,
  'gi',
);

export function denominalize(text: string): string {
  return text.replace(NOMINALIZATION, (_m, noun: string) => `${GERUNDS[noun.toLowerCase()]} `);
}

// ==================== MEASUREMENT ====================

export interface AiPatternCounts {
  /** Overused words still present. */
  plainWords: number;
  /** Stock AI phrases still present. */
  stockPhrases: number;
  /** Present-participial tails (", highlighting ..."). */
  participialTails: number;
  /** "the NOUN of" nominalizations. */
  nominalizations: number;
  /** Three-item lists ("X, Y, and Z"). */
  triads: number;
  /** Em dashes. */
  emDashes: number;
  /** Bullet or numbered list lines. */
  bulletLines: number;
  /** Words per sentence: mean, spread, coefficient of variation. */
  meanSentenceLength: number;
  sentenceLengthSpread: number;
  sentenceLengthVariation: number;
}

const LIST_ITEM = /(?:^|\s)[-*•]\s+\S/gm;
const NUMBERED = /^\s*\d+[.)]\s+\S/gm;
const TRIAD = /\b[\w'’-]+(?:\s+[\w'’-]+){0,3},\s+[\w'’-]+(?:\s+[\w'’-]+){0,3},\s+and\s+[\w'’-]+/g;

export function measureAiPatterns(text: string): AiPatternCounts {
  const sentences = text
    .split(/(?<=[.!?])\s+/)
    .map(s => s.trim())
    .filter(s => s.length > 0);
  const lengths = sentences.map(s => s.split(/\s+/).filter(Boolean).length);
  const mean = lengths.length ? lengths.reduce((a, b) => a + b, 0) / lengths.length : 0;
  const variance = lengths.length
    ? lengths.reduce((a, b) => a + (b - mean) ** 2, 0) / lengths.length
    : 0;
  const spread = Math.sqrt(variance);
  const count = (re: RegExp, t: string) => (t.match(re)?.length ?? 0);
  return {
    plainWords: PLAIN_WORDS.reduce((n, [re]) => n + count(re, text), 0),
    stockPhrases: STOCK_PHRASES.reduce((n, [re]) => n + count(re, text), 0),
    participialTails: count(PARTICIPIAL_TAIL, text),
    nominalizations: count(NOMINALIZATION, text),
    triads: count(TRIAD, text),
    emDashes: count(/[—–]/g, text),
    bulletLines: count(LIST_ITEM, text) + count(NUMBERED, text),
    meanSentenceLength: Number(mean.toFixed(1)),
    sentenceLengthSpread: Number(spread.toFixed(1)),
    sentenceLengthVariation: Number((mean ? spread / mean : 0).toFixed(2)),
  };
}

// ==================== PUBLIC PASS ====================

export interface AiPatternReport {
  before: AiPatternCounts;
  after: AiPatternCounts;
}

/**
 * "has facilitated unprecedented advancements" -> "has helped" + noun leaves a
 * verb without its object ("has helped unprecedented advances"). This restores it.
 */
const HELP_OBJ = /\b(help(?:s|ed)?)\s+(unprecedented|huge|major|significant|substantial|considerable|remarkable)\s+([a-z]+s)\b/gi;

export function repairHelpObject(text: string): string {
  return text.replace(HELP_OBJ, (_m, verb: string, adj: string, noun: string) => `${verb} bring ${adj} ${noun}`);
}

/** Apply every pattern rule once, in the order that keeps grammar sound. */
export function rescueAiPatterns(text: string): { text: string; changed: boolean } {
  let out = text;
  // Phrases first: "the realm of" must be caught before the single word.
  for (const [re, rep] of STOCK_PHRASES) out = out.replace(re, rep);
  for (const [re, rep] of PLAIN_WORDS) out = out.replace(re, rep);
  out = trimParticipialOpeners(out);
  out = trimParticipialTails(out);
  out = denominalize(out);
  out = repairHelpObject(out);
  out = out
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/([.!?])\s*([a-z])/g, (_m, p: string, c: string) => `${p} ${c.toUpperCase()}`)
    .replace(/^([a-z])/, (_m, c: string) => c.toUpperCase())
    .replace(/\.\s+that\b/g, '. That')
    .trim();
  return { text: out, changed: out !== text };
}
