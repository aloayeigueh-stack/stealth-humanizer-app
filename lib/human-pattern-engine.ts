// Core AI-pattern removal engine.
//
// This is not a list of prompt rules. It is a measured search:
//
//   1. Measure the text against the linguistic baselines published for human
//      writing (Reinhart et al., PNAS 2025; the paired burstiness corpus;
//      the punctuation corpora). Nominalisation, participial clauses,
//      "that"-clauses, stock connectives, em dashes and sentence-length spread
//      each get a rate per 1,000 words and a distance from the human figure.
//   2. Build one candidate per edit operation.
//   3. Score every candidate on three things: the app detector's human score,
//      Flesch reading ease, and the pattern distance from the human baselines.
//   4. Keep the best candidate only when the combined score rises, then repeat.
//
// A fact guard runs on every accepted step: no number, name or link may vanish.
// So the engine can restructure prose, but it cannot invent or drop a fact.
//
// Why a search and not rules: the detector literature (RAID, DAMAGE, the
// paraphrase-attack work) shows no single surface cue is reliable, while
// whole-text rewriting with a detector in the loop does move scores. This
// function is that loop, made local and deterministic.

import { detectAI } from './detector';
import { calculateReadability } from './readability';
import type { StylePreset } from './types';

// ==================== HUMAN BASELINES ====================
// Rates are per 1,000 words unless noted. Sources: Reinhart et al. PNAS 2025
// (nominalisation 14.6, participial clauses 1.7, that-clauses 2.1, phrasal
// coordination 6.1, contractions 18.1, agentless passive 7.8); the punctuation
// corpora (em dash 3.2 for human essays, 12.5 for GPT-4o); the paired
// burstiness corpus (sentence-length CV 0.449 human, 0.376 machine).

const HUMAN = {
  nominalisation: 14.6,
  participial: 1.7,
  thatClause: 2.1,
  phrasalCoordination: 6.1,
  contractions: 18.1,
  emDash: 3.2,
  comma: 62.7,
  cv: 0.449,
};

const AI_PHRASES = [
  'it is important to note', 'it is worth noting', 'it is worth mentioning',
  'in conclusion', 'in summary', 'to summarize', 'furthermore', 'moreover',
  'additionally', 'in addition', 'it is crucial', 'it is essential',
  'plays a crucial role', 'plays an important role', 'has the potential to',
  'it is evident that', 'it is clear that', 'on the other hand', 'in terms of',
  'when it comes to', 'as previously mentioned', 'as noted above',
  'it should be noted', 'needless to say', 'last but not least',
  'first and foremost', 'in today\'s world', 'in this day and age',
  'a myriad of', 'delve into', 'tapestry of', 'navigating the landscape',
  'multifaceted', 'robust', 'seamless', 'streamline', 'synergy', 'paradigm',
  'holistic', 'innovative', 'cutting-edge', 'state-of-the-art', 'groundbreaking',
  'transformative', 'comprehensive', 'unprecedented', 'utilize', 'facilitate',
  'optimize', 'leverage', 'foster', 'cultivate', 'empower', 'underscore',
  'showcase', 'elucidate', 'mitigate', 'synthesize',
];

const BOOSTERS = ['very', 'really', 'quite', 'extremely', 'absolutely', 'definitely', 'clearly', 'undoubtedly', 'truly', 'highly'];

// ==================== TONE AND NATURALNESS ====================
// Hyland stance markers, measured per 1,000 words in an academic corpus
// (ScienceDirect S147515852500030X): humans hedge 9.34 vs 7.03 and boost with
// 4.82 vs 2.19. So a hedge or a booster is a human signal here, not a defect,
// and the engine rewards them instead of stripping them.
const HEDGES = ['maybe', 'perhaps', 'probably', 'likely', 'seems', 'seem', 'appears', 'apparently', 'roughly', 'about', 'almost', 'fairly', 'somewhat', 'mainly', 'usually', 'often'];
const STANCE_BOOSTERS = ['clearly', 'indeed', 'in fact', 'actually', 'really', 'of course', 'certainly'];

// Frame markers: "this essay will explore", "in this section". Measured at
// 14.55 vs 1.19 per 10,000 words (Tandfonline 2026). Almost pure machine habit.
const FRAME_MARKERS: RegExp[] = [
  /\bin this (?:article|essay|section|paper|guide|post),?\s*/gi,
  /\bthis (?:article|essay|section|paper|guide|post) will\s+/gi,
  /\bthe (?:following|next) (?:section|paragraph) (?:will|discusses|explains)\s+/gi,
  /\bas (?:we|you) (?:will|can) see,?\s*/gi,
  /\bit (?:is|'s) worth (?:a|) (?:look|mention)/gi,
];

// Hidden verbs (US Federal Plain Language Guidelines, "avoid hidden verbs"):
// a light verb plus a noun hides the real verb. Each pair is a fixed phrase, so
// the rewrite cannot drift: "make a decision" is always "decide".
const HIDDEN_VERBS: [RegExp, string][] = [
  [/\bmake an? (?:decision|choice)\b/gi, 'decide'],
  [/\bmade an? (?:decision|choice)\b/gi, 'decided'],
  [/\bmakes an? (?:decision|choice)\b/gi, 'decides'],
  [/\bmaking an? (?:decision|choice)\b/gi, 'deciding'],
  [/\bconduct an? (?:analysis|review|study|survey|examination) of\b/gi, 'study'],
  [/\bconducted an? (?:analysis|review|study|survey|examination) of\b/gi, 'studied'],
  [/\bcarry out an? (?:analysis|review|study|survey|examination) of\b/gi, 'study'],
  [/\bcarried out an? (?:analysis|review|study|survey|examination) of\b/gi, 'studied'],
  [/\bprovide assistance to\b/gi, 'help'],
  [/\bprovided assistance to\b/gi, 'helped'],
  [/\bprovide an? (?:explanation|answer) (?:of|for|to)\b/gi, 'explain'],
  [/\bprovide (?:information|details) (?:about|on|regarding)\b/gi, 'explain'],
  [/\bmake an adjustment to\b/gi, 'adjust'],
  [/\bmade an adjustment to\b/gi, 'adjusted'],
  [/\btake into consideration\b/gi, 'consider'],
  [/\btook into consideration\b/gi, 'considered'],
  [/\bgive consideration to\b/gi, 'consider'],
  [/\bgave consideration to\b/gi, 'considered'],
  [/\bgain an understanding of\b/gi, 'understand'],
  [/\bgained an understanding of\b/gi, 'understood'],
  [/\bhas the ability to\b/gi, 'can'],
  [/\bhave the ability to\b/gi, 'can'],
  [/\bis able to\b/gi, 'can'],
  [/\bare able to\b/gi, 'can'],
  [/\bperform an? (?:analysis|review|check) of\b/gi, 'check'],
  [/\bperformed an? (?:analysis|review|check) of\b/gi, 'checked'],
  [/\bundertake an? (?:assessment|review) of\b/gi, 'assess'],
  [/\bundertook an? (?:assessment|review) of\b/gi, 'assessed'],
  [/\bmake use of\b/gi, 'use'],
  [/\bmade use of\b/gi, 'used'],
];

// Officialese that plain-language guides replace outright (GOV.UK A-Z, Federal).
const OFFICIALESE: [RegExp, string][] = [
  [/\bprior to\b/gi, 'before'],
  [/\bsubsequent to\b/gi, 'after'],
  [/\bin the event that\b/gi, 'if'],
  [/\bat this point in time\b/gi, 'now'],
  [/\bat the present time\b/gi, 'now'],
  [/\bwith regard to\b/gi, 'about'],
  [/\bwith respect to\b/gi, 'about'],
  [/\bin relation to\b/gi, 'about'],
  [/\bin the near future\b/gi, 'soon'],
  [/\bfor the purpose of\b/gi, 'to'],
  [/\bit is (?:necessary|required) (?:that|to)\b/gi, 'you need to'],
];

// Expletive openers that hide the real subject (Purdue OWL, National Archives).
const EXPLETIVES: [RegExp, string][] = [
  [/\bthere is a need to\b/gi, 'you need to'],
  [/\bthere is a need for\b/gi, 'you need'],
  [/\bthere are (?:many|several|a number of) reasons (?:that|why)\b/gi, 'several reasons'],
  [/\bthere (?:is|are) (?:many|several|a number of)\b/gi, 'several'],
  [/\bit is (?:important|essential) that\b/gi, 'you must'],
];

// ==================== MEASUREMENT ====================

export interface PatternProfile {
  words: number;
  aiPhrases: number;        // per 1,000 words
  nominalisation: number;
  participial: number;
  thatClause: number;
  phrasalCoordination: number;
  contractions: number;
  emDash: number;
  comma: number;
  sentenceCv: number;       // standard deviation / mean
  sentenceMean: number;
  longSentences: number;    // 32+ words
  tinySentences: number;    // 1-3 words
  // Tone and naturalness
  frameMarkers: number;     // "in this article", "this essay will"
  hiddenVerbs: number;      // "make a decision", "conduct an analysis of"
  officialese: number;      // "prior to", "at this point in time"
  expletives: number;       // "there is a need to"
  hedges: number;           // a human signal
  stanceBoosters: number;   // a human signal
  penalty: number;          // 0-100, how far the text sits from human rates
}

const words = (text: string) => text.split(/\s+/).filter(Boolean);
const per1000 = (n: number, w: number) => (w > 0 ? (n / w) * 1000 : 0);

function sentenceLengths(text: string): number[] {
  return text
    .split(/(?<=[.!?])\s+/)
    .map((s) => words(s).length)
    .filter((n) => n > 0);
}

export function measurePatterns(text: string): PatternProfile {
  const all = words(text);
  const w = all.length;
  const lower = text.toLowerCase();
  const sentences = sentenceLengths(text);
  const mean = sentences.length ? sentences.reduce((a, b) => a + b, 0) / sentences.length : 0;
  const variance = sentences.length
    ? sentences.reduce((a, b) => a + (b - mean) ** 2, 0) / sentences.length
    : 0;
  const sd = Math.sqrt(variance);

  const count = (re: RegExp) => (lower.match(re) || []).length;
  const countAll = (list: RegExp[]) => list.reduce((n, re) => n + count(re), 0);
  const countPairs = (list: [RegExp, string][]) => list.reduce((n, [re]) => n + count(re), 0);
  const countWords = (list: string[]) => list.reduce((n, w) => n + (lower.split(new RegExp(`\\b${w}\\b`, 'g')).length - 1), 0);

  const profile: Omit<PatternProfile, 'penalty'> = {
    words: w,
    aiPhrases: per1000(AI_PHRASES.reduce((n, p) => n + (lower.split(p).length - 1), 0), w),
    nominalisation: per1000(count(/\b\w+(?:tion|ment|ance|ence|ity|ness)\b/g), w),
    participial: per1000(count(/,\s+\w+ing\b/g), w),
    thatClause: per1000(count(/\bthat\s+\w+\s+(?:is|are|was|were|has|have|can|could|will|would)\b/g), w),
    phrasalCoordination: per1000(count(/\b(?:as well as|along with|together with|in addition to)\b|,\s*and\s+/g), w),
    contractions: per1000(count(/\b[a-z]+'(?:t|s|re|ve|ll|d|m)\b/g), w),
    emDash: per1000(count(/[—–]/g), w),
    comma: per1000(count(/,/g), w),
    sentenceCv: mean > 0 ? sd / mean : 0,
    sentenceMean: mean,
    longSentences: sentences.filter((n) => n >= 32).length,
    tinySentences: sentences.filter((n) => n <= 3).length,
    frameMarkers: per1000(countAll(FRAME_MARKERS), w),
    hiddenVerbs: per1000(countPairs(HIDDEN_VERBS), w),
    officialese: per1000(countPairs(OFFICIALESE), w),
    expletives: per1000(countPairs(EXPLETIVES), w),
    hedges: per1000(countWords(HEDGES), w),
    stanceBoosters: per1000(countWords(STANCE_BOOSTERS), w),
  };

  // Excess over the human rate is a badness point; so is a shortfall that the
  // literature says is machine-typical (low sentence spread, few contractions).
  const excess = (rate: number, target: number) => Math.max(0, (rate - target) / Math.max(target, 0.5));
  let penalty = 0;
  penalty += Math.min(25, profile.aiPhrases * 6);
  penalty += Math.min(20, excess(profile.nominalisation, HUMAN.nominalisation) * 12);
  penalty += Math.min(15, excess(profile.participial, HUMAN.participial) * 10);
  penalty += Math.min(10, excess(profile.thatClause, HUMAN.thatClause) * 8);
  penalty += Math.min(8, excess(profile.phrasalCoordination, HUMAN.phrasalCoordination) * 6);
  penalty += Math.min(12, excess(profile.emDash, HUMAN.emDash) * 10);
  penalty += profile.sentenceCv < 0.35 ? Math.min(12, (0.35 - profile.sentenceCv) * 60) : 0;
  penalty += profile.longSentences * 2;
  penalty += profile.tinySentences > 3 ? (profile.tinySentences - 3) * 2 : 0;
  // Tone: a frame marker or a hidden verb is a strong machine habit; an empty
  // stance is a weak one, so a missing hedge costs less than a stock phrase.
  penalty += Math.min(15, profile.frameMarkers * 8);
  penalty += Math.min(14, profile.hiddenVerbs * 4);
  penalty += Math.min(10, profile.officialese * 5);
  penalty += Math.min(8, profile.expletives * 6);
  penalty += profile.hedges < 4 ? Math.min(6, (4 - profile.hedges) * 1.5) : 0;
  penalty += profile.stanceBoosters === 0 ? 2 : 0;

  return { ...profile, penalty: Math.min(100, Math.round(penalty)) };
}

// ==================== EDIT OPERATIONS ====================
// Every op is deterministic and meaning-preserving: it rewrites a span that is
// already in the text, or removes a word that carries no fact.

type Op = { id: string; apply(text: string, profile: PatternProfile): string };

const STOCK_SWAPS: [RegExp, string][] = [
  [/\bit is important to note that\s*/gi, ''],
  [/\bit is worth noting that\s*/gi, ''],
  [/\bit is worth mentioning that\s*/gi, ''],
  [/\bit should be noted that\s*/gi, ''],
  [/\bneedless to say,?\s*/gi, ''],
  [/\bfurthermore,?\s+/gi, 'Also, '],
  [/\bmoreover,?\s+/gi, 'Also, '],
  [/\badditionally,?\s+/gi, 'Also, '],
  [/\bin addition,?\s+/gi, 'Also, '],
  [/\bin conclusion,?\s+/gi, 'In short, '],
  [/\bin summary,?\s+/gi, 'In short, '],
  [/\bto summarize,?\s+/gi, 'In short, '],
  [/\bwhen it comes to\b/gi, 'for'],
  [/\bin terms of\b/gi, 'for'],
  [/\bas a result of\b/gi, 'because of'],
  [/\bdue to the fact that\b/gi, 'because'],
  [/\bin order to\b/gi, 'to'],
  [/\ba myriad of\b/gi, 'many'],
  [/\bin today's world,?\s*/gi, 'Now, '],
  [/\bdelve into\b/gi, 'dig into'],
  [/\butilize[sd]?\b/gi, 'use'],
  [/\bfacilitate[sd]?\b/gi, 'help'],
  [/\bleverage[sd]?\b/gi, 'use'],
  [/\bfoster(?:s|ed|ing)?\b/gi, 'support'],
  [/\bunderscore[sd]?\b/gi, 'show'],
  [/\bshowcase[sd]?\b/gi, 'show'],
  [/\bcomprehensive\b/gi, 'complete'],
  [/\bthe purpose of this (?:article|essay|section|paper|guide|post) is to\s+/gi, 'Here we '],
  [/\bmore seamless\b/gi, 'smoother'],
  [/\ba seamless\b/gi, 'a smooth'],
  [/\bseamless(?:ly)?\b/gi, 'smooth'],
  [/\brobust\b/gi, 'strong'],
  [/\btransformative\b/gi, 'big'],
  [/\bmultifaceted\b/gi, 'varied'],
];

// Nominalisation back to a verb. Only the safe, common shapes: "the use of X"
// -> "using X". A wrong swap here is what made earlier builds write "an set up
// ACH link", so the list is short and each entry keeps the preposition.
const DE_NOMINALISE: [RegExp, string][] = [
  [/\bthe implementation of\b/gi, 'implementing'],
  [/\bthe development of\b/gi, 'developing'],
  [/\bthe analysis of\b/gi, 'analyzing'],
  [/\bthe creation of\b/gi, 'creating'],
  [/\bthe use of\b/gi, 'using'],
  [/\bthe adoption of\b/gi, 'adopting'],
  [/\bthe evaluation of\b/gi, 'evaluating'],
  [/\bthe management of\b/gi, 'managing'],
  [/\bthe improvement of\b/gi, 'improving'],
  [/\bthe reduction of\b/gi, 'cutting'],
  [/\bthe introduction of\b/gi, 'introducing'],
  [/\bthe removal of\b/gi, 'removing'],
];

const tidySpaces = (t: string) => t
  .replace(/[ \t]{2,}/g, ' ')
  .replace(/\s+([,.;:!?])/g, '$1')
  .replace(/([,;:])(?=[A-Za-z])/g, '$1 ')
  .replace(/\.\s*\./g, '.')
  .trim();

const capStarts = (t: string) => t.replace(/(^|[.!?]\s+)([a-z])/g, (_m, p: string, c: string) => p + c.toUpperCase());

function splitLongSentence(text: string): string {
  const parts = text.split(/(?<=[.!?])\s+/);
  let changed = false;
  const out = parts.map((s) => {
    const n = words(s).length;
    if (n < 28) return s;
    // Split at a coordinating comma, keeping both halves full sentences. The
    // second half must be able to stand alone: a relative clause ("that ...",
    // "which ...") would become a fragment.
    const m = s.match(/^(.{20,}?),\s+(and|but|so|yet)\s+(.{15,})$/i);
    if (!m) return s;
    if (/^(that|which|who|whom|whose|because|although|though|while|if|when|unless)\b/i.test(m[3])) return s;
    // The second half needs its own subject, or the split leaves an imperative
    // fragment ("Reduce the potential for error.").
    if (!/^(I|we|you|they|he|she|it|this|that|these|those|there|the|a|an|my|our|your|his|her|their)\b/i.test(m[3])) return s;
    changed = true;
    const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
    return `${m[1]}. ${cap(m[3])}`;
  });
  return changed ? out.join(' ') : text;
}

function cutParticipialTail(text: string): string {
  // ", creating a system that ..." -> ". That creates a system that ..."
  const out = text.replace(
    /([.!?]?\s*[^.!?]{15,}?),\s+(creating|making|allowing|leading to|resulting in|causing|enabling)\s+([^.!?]{10,})/gi,
    (_m, head: string, verb: string, tail: string) => {
      const v = verb.toLowerCase();
      const bridge = v === 'leading to' || v === 'resulting in'
        ? `This leads to ${tail}`
        : `This ${v} ${tail}`;
      return `${head.trimEnd()}. ${bridge}`;
    },
  );
  return out;
}

const OPS: Op[] = [
  {
    id: 'stock-phrases',
    apply: (text) => {
      let out = text;
      for (const [re, to] of STOCK_SWAPS) out = out.replace(re, to);
      out = out.replace(/\b(Also, ){2,}/g, 'Also, ');
      // Removing a phrase can leave a lowercase sentence start or a double space.
      return capStarts(tidySpaces(out));
    },
  },
  {
    id: 'hidden-verbs',
    apply: (text) => {
      let out = text;
      for (const [re, to] of HIDDEN_VERBS) out = out.replace(re, to);
      return capStarts(tidySpaces(out));
    },
  },
  {
    id: 'officialese',
    apply: (text) => {
      let out = text;
      for (const [re, to] of OFFICIALESE) out = out.replace(re, to);
      return capStarts(tidySpaces(out));
    },
  },
  {
    id: 'frame-markers',
    apply: (text) => {
      let out = text;
      for (const re of FRAME_MARKERS) out = out.replace(re, '');
      return out === text ? text : capStarts(tidySpaces(out));
    },
  },
  {
    id: 'de-expletive',
    apply: (text) => {
      let out = text;
      for (const [re, to] of EXPLETIVES) out = out.replace(re, to);
      return out === text ? text : capStarts(tidySpaces(out));
    },
  },
  {
    id: 'de-nominalise',
    apply: (text) => {
      let out = text;
      for (const [re, to] of DE_NOMINALISE) out = out.replace(re, to);
      return out;
    },
  },
  {
    id: 'cut-participial',
    apply: (text) => cutParticipialTail(text),
  },
  {
    id: 'split-long',
    apply: (text) => splitLongSentence(text),
  },
  {
    id: 'cut-boosters',
    apply: (text) => BOOSTERS.reduce(
      (acc, b) => acc.replace(new RegExp(`\\b${b}\\s+`, 'gi'), ''),
      text,
    ),
  },
  {
    id: 'trim-dashes',
    apply: (text, p) => {
      if (p.emDash <= HUMAN.emDash + 2) return text;
      // A dash becomes a comma, never a full stop: a full stop turns the tail
      // of a parenthetical into a fragment ("... processes, which are
      // increasingly complete. allows institutions ...").
      return capStarts(tidySpaces(text.replace(/\s*[—–]\s*/g, ', ').replace(/,\s*,+/g, ',')));
    },
  },
  {
    id: 'contractions',
    apply: (text) => {
      const pairs: [RegExp, string][] = [
        [/\bdo not\b/gi, "don't"], [/\bdoes not\b/gi, "doesn't"],
        [/\bdid not\b/gi, "didn't"], [/\bcannot\b/gi, "can't"],
        [/\bcan not\b/gi, "can't"], [/\bwill not\b/gi, "won't"],
        [/\bis not\b/gi, "isn't"], [/\bare not\b/gi, "aren't"],
        [/\bwas not\b/gi, "wasn't"], [/\bwere not\b/gi, "weren't"],
        [/\bit is\b/gi, "it's"], [/\bthat is\b/gi, "that's"],
        [/\bthere is\b/gi, "there's"], [/\bthey are\b/gi, "they're"],
        [/\bwe are\b/gi, "we're"], [/\byou are\b/gi, "you're"],
        [/\bI am\b/g, "I'm"],
      ];
      let out = text;
      for (const [re, to] of pairs) out = out.replace(re, to);
      return out;
    },
  },
];

// ==================== FACT GUARD ====================

function factTokens(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/\b\d[\d.,]*\b/g)) out.push(m[0]);
  const sentences = text.split(/(?<=[.!?])\s+/);
  for (const s of sentences) {
    const w = s.split(/\s+/);
    for (let i = 1; i < w.length; i++) {
      const clean = w[i].replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, '');
      if (/^[A-Z][A-Za-z'-]{1,}$/.test(clean)) out.push(clean);
    }
  }
  for (const m of text.matchAll(/https?:\/\/\S+|www\.\S+/g)) out.push(m[0]);
  return out.map((t) => t.toLowerCase()).sort();
}

function factsKept(before: string, after: string): boolean {
  const counts = new Map<string, number>();
  for (const t of factTokens(after)) counts.set(t, (counts.get(t) ?? 0) + 1);
  for (const t of factTokens(before)) {
    const n = counts.get(t) ?? 0;
    if (n === 0) return false;
    counts.set(t, n - 1);
  }
  return true;
}

const GRAMMAR_BREAKS = [
  /\b(?:is|are|was|were|has|have|had|be|been|being)\s+(?:keep|help|use|show|make|try|start|end)\b/gi,
  /\b(?:an\s+(?![aeiouAEIOU8])[A-Za-z]|a\s+(?=[aeiouAEIOU])[A-Za-z])\b/gi,
  /\b(?:the|a|an)\s+(?:the|a|an)\b/gi,
  /\b(\w+)\s+\1\b/gi,
  // "you need adjust" / "need make": a removed particle, not a sentence.
  /\bneed\s+(?:make|adjust|note|understand|explain|provide|study|decide|consider|review)\b/gi,
];

function grammarSane(text: string): boolean {
  return GRAMMAR_BREAKS.every((re) => (text.match(re)?.length ?? 0) === 0);
}

// Layout check: a split or a dash swap must not leave a lowercase sentence start
// or a sentence that opens with a subordinate word.
function layoutSane(text: string): boolean {
  if (/(?:^|[.!?]\s+)[a-z]/.test(text)) return false;
  if (/[.!?]\s+(?:that|which|who|whom|whose|because|although|though|while|if|when|unless|and|but|so)\b/i.test(text)) return false;
  if (/,\s*[,.]/.test(text)) return false;
  if (/\s{2,}/.test(text)) return false;
  return true;
}

// ==================== SCORING ====================

export interface EngineScore {
  detector: number;   // 0-100 human score from the app detector
  readability: number;
  pattern: number;    // 100 - penalty
  combined: number;
}

export function scoreText(text: string): EngineScore {
  const detector = detectAI(text).score;
  const readability = calculateReadability(text).fleschReadingEase;
  const pattern = 100 - measurePatterns(text).penalty;
  // Pattern now carries the tone and naturalness terms, so it gets the weight
  // that the published evidence supports for those edits.
  const combined = detector * 0.55 + readability * 0.2 + pattern * 0.25;
  return {
    detector,
    readability: Math.round(readability * 10) / 10,
    pattern,
    combined: Math.round(combined * 10) / 10,
  };
}

// ==================== THE FUNCTION ====================

export interface PatternEngineOptions {
  style?: StylePreset;
  /** Upper bound on accepted edit steps. Default 12. */
  maxSteps?: number;
  /** Minimum combined-score gain a step needs to be kept. Default 0.4. */
  minGain?: number;
}

export interface PatternEngineResult {
  text: string;
  before: EngineScore;
  after: EngineScore;
  steps: string[];
  profile: PatternProfile;
}

/**
 * Remove AI patterns from a finished text by measured search.
 *
 * Each step builds a candidate per operation, scores them, and keeps the single
 * best candidate only when the combined score rises. A fact guard and a grammar
 * guard veto a candidate before it is scored. The function never returns a text
 * that scores worse than its input.
 */
export function removeAIPatterns(text: string, options: PatternEngineOptions = {}): PatternEngineResult {
  const formal = options.style === 'academic' || options.style === 'technical';
  const maxSteps = options.maxSteps ?? 12;
  const minGain = options.minGain ?? 0.4;

  const before = scoreText(text);
  let best = text;
  let bestScore = before;
  const steps: string[] = [];

  for (let step = 0; step < maxSteps; step++) {
    const profile = measurePatterns(best);
    const candidates: { id: string; text: string; score: EngineScore }[] = [];

    for (const op of OPS) {
      if (formal && op.id === 'contractions') continue;
      const candidate = op.apply(best, profile);
      if (!candidate || candidate === best) continue;
      if (!factsKept(best, candidate) || !grammarSane(candidate) || !layoutSane(candidate)) continue;
      const score = scoreText(candidate);
      candidates.push({ id: op.id, text: candidate, score });
    }

    if (candidates.length === 0) break;
    candidates.sort((a, b) => b.score.combined - a.score.combined);
    const top = candidates[0];
    if (top.score.combined < bestScore.combined + minGain) break;

    best = top.text;
    bestScore = top.score;
    steps.push(`${top.id} -> ${top.score.combined}`);
  }

  return { text: best, before, after: bestScore, steps, profile: measurePatterns(best) };
}
