// Discourse-level AI patterns, taken from StoryScope.
//
// Source: Russell, Rajendhran, Pham, Iyyer & Wieting, "StoryScope: Investigating
// idiosyncrasies in AI fiction", COLM 2026, arXiv:2604.03136.
// They featurised 61,608 stories (10,272 prompts x 1 human + 5 LLMs) on 10
// narrative dimensions and found that narrative choices alone separate human
// from AI fiction (93.2 macro-F1). The measured gaps a rule engine can act on:
//
//   Feature                              Human   AI
//   Thematic explicitness & moralizing    3.28    3.94  (1-5)
//   Narratorial thematic commentary       52%     77%
//   Dialogue as philosophical debate      34%     59%
//   Reference explicitness: implicit      50%     72%
//   Emotional expression: embodied        38%     81%
//   Emotional expression: named           29%      8%
//   Setting as psychological mirror       3.58    4.07
//   Agency in resolution: protagonist     46%     69%
//   No subplots                           57%     79%
//   Resolution: internal understanding    27%     47%
//   Explicit named reference              47%     24%
//   Direct reader address                 28%      7%
//   Chronological discontinuity           2.40    2.12
//   Moral polarity: ambivalent            59%     38%
//
// The two that a deterministic pass can fix without inventing content are the
// top two: AI states its theme and its moral, and human writing leaves it to the
// reader. Everything else needs the writer's hand, so it is measured, or passed
// to the model as an instruction — never faked by a regex.

// ==================== RULES ====================

/** Phrases that announce the theme or the moral. Deleted, never guessed at. */
const THEME_ANNOUNCEMENTS: RegExp[] = [
  /^(?:In the end|Ultimately|At its heart|At its core|In the final analysis|Looking back),?\s+(?:the|this)\s+(?:story|tale|narrative|piece|book|novel)\s+(?:is|was|becomes|turns out to be)\s+(?:really\s+|essentially\s+|ultimately\s+|simply\s+)?(?:about|a story about|a tale about|a meditation on)\b/i,
  /^(?:The|This)\s+(?:story|tale|narrative)\s+(?:serves|works|stands)\s+as\s+a\s+(?:reminder|warning|lesson|cautionary tale)\b/i,
  /^(?:The|This)\s+(?:real\s+|main\s+|central\s+|whole\s+)?(?:lesson|message|point|takeaway)\s+(?:is|here is|was)\b/i,
  /^(?:It|This)\s+(?:is|serves as)\s+a\s+(?:cautionary tale|reminder|testament)\b/i,
  /^(?:And\s+)?that,?\s+(?:in the end|ultimately),?\s+is\s+(?:the point|what matters|the whole point)\b/i,
  /^(?:What|All)\s+(?:this|it)\s+(?:shows|teaches|tells)\s+(?:us|you)\s+(?:is\s+)?(?:that\b)?/i,
];

/** In-sentence announcements that can be softened to a plain verb. */
const SOFTENINGS: [RegExp, string][] = [
  [/\b(?:it|this|that)\s+(?:is|was)\s+a\s+(?:powerful\s+|stark\s+|sobering\s+)?(?:reminder|lesson|warning)\s+(?:that|of)\b/gi, 'it shows'],
  [/\bserves?\s+as\s+a\s+(?:powerful\s+|stark\s+|sobering\s+)?(?:reminder|testament|warning)\s+(?:to|that|of)\b/gi, 'shows'],
  [/\bthe\s+(?:real\s+|deeper\s+|underlying\s+)?(?:lesson|message)\s+(?:here\s+)?is\s+that\b/gi, 'the point is'],
  [/\bwhich\s+(?:is|was)\s+(?:the\s+)?(?:whole\s+)?point\b/gi, ''],
];

/** Vague attribution: the paper's "implicit echoes" share is 72% in AI text. */
const VAGUE_ALLUSIONS: [RegExp, string][] = [
  // Whole phrase, not the adjective alone: stripping "well-known" from
  // "a well-known author" leaves "a author", which is worse than the marker.
  [/\b(?:as|like)\s+(?:a|the)\s+(?:well-known|famous|wise|great|old)\s+(?:man|woman|writer|author|philosopher)\s+(?:once\s+)?(?:said|put it|wrote|tells us)\b/gi, 'as people say'],
  [/\b(?:a|an|the)\s+(?:well-known|famous|wise|great|old)\s+(?:man|woman|writer|author|philosopher|saying|proverb)\s+(?:once\s+)?(?:said|put it|wrote|tells us)\b/gi, 'people say'],
  [/\ba\s+(?:well-known|famous|popular|renowned|celebrated)\s+(study|book|novel|scientist|philosopher)\b/gi, 'a $1'],
  [/\b(?:it is|it's)\s+often\s+said\s+that\b/gi, 'people say'],
  [/\bthere is a (?:saying|proverb) that\b/gi, 'people say'],
  [/\b(?:many|some|several)\s+(?:experts|scientists|researchers)\s+(?:believe|say|argue|agree)\b/gi, 'researchers argue'],
];

/**
 * Remove whole sentences that only comment on the theme. A sentence is dropped
 * only when it matches a listed shape; the caller's fact guard checks again that
 * no name, number, quote or link went with it.
 */
export function stripThemeMoralizing(text: string): string {
  // Paragraph by paragraph: a sentence removed from the middle of a paragraph
  // must not glue two paragraphs together, because paragraph shape is itself a
  // measured signal (uniform blocks read as AI).
  return text
    .split(/\n\s*\n/)
    .map(paragraph => {
      const sentences = paragraph.split(/(?<=[.!?])["')\]]?\s+/);
      return sentences
        .filter(s => !THEME_ANNOUNCEMENTS.some(re => re.test(s.trim())))
        .join(' ')
        .replace(/[ \t]{2,}/g, ' ')
        .trim();
    })
    .filter(Boolean)
    .join('\n\n');
}

export function softenThemeMentions(text: string): string {
  return SOFTENINGS.reduce((s, [re, rep]) => s.replace(re, rep), text);
}

export function trimVagueAllusions(text: string): string {
  return VAGUE_ALLUSIONS.reduce((s, [re, rep]) => s.replace(re, rep), text);
}

// ==================== MEASUREMENT ====================

export interface StoryPatternCounts {
  /** Sentences that announce the theme or moral. */
  themeAnnouncements: number;
  /** Sentences that call an emotion "it shows/reminder". */
  themeSoftenings: number;
  /** Vague attributions ("a well-known study"). */
  vagueAllusions: number;
  /** Stock body metaphors for emotion (AI: 81% of stories). */
  embodiedEmotion: number;
  /** Share of the text inside quotation marks, 0-1 (AI sits lower). */
  dialogueShare: number;
  /** Time-jump markers (human stories jump more). */
  timeJumps: number;
  /** Personal moral judgement markers ("should have", "the right thing"). */
  moralJudgement: number;
}

const EMBODIED = /\b(?:heart|stomach|breath|throat|chest|jaw|blood|spine|hands?|shoulders?|skin|eyes)\s+(?:pounded|hammered|raced|sank|dropped|caught|hitched|tightened|churned|shook|prickled|widened|sagged|clenched)\b|\bblood ran cold\b|\bheart skipped a beat\b/gi;

const TIME_JUMP = /\b(?:years? (?:earlier|later|before|ago)|decades? (?:earlier|later|before|ago)|months? (?:earlier|later|before)|the (?:next|following) (?:morning|night|week|year)|before that|later that (?:night|day)|back then|as a child|when she was|when he was|had once|would later|in the years that followed)\b/gi;

const MORAL_JUDGEMENT = /\b(?:should have|shouldn't have|the right thing|did the right thing|was wrong to|it was unfair|deserved|had every right)\b/gi;

export interface NarrativeDiversityCounts {
  /** Share of sentences that open with a word already used to open another sentence. */
  repeatedOpenerShare: number;
  /** Paragraph lengths (words), and how uneven they are. */
  paragraphLengths: number[];
  /** Coefficient of variation of paragraph length (low = uniform mould). */
  paragraphVariation: number;
  /** Share of 3-word runs that appear more than once (AI repeats itself more). */
  repeatedTrigramShare: number;
}

/**
 * A cheap stand-in for the paper's "rarity": how much the text repeats its own
 * shapes. The paper measures rarity in narrative feature space; this measures it
 * in surface shape, where a rule engine can see it.
 */
export function measureNarrativeDiversity(text: string): NarrativeDiversityCounts {
  const sentences = text.split(/(?<=[.!?])\s+/).map(s => s.trim()).filter(Boolean);
  const openers = sentences.map(s => (s.split(/\s+/)[0] ?? '').toLowerCase().replace(/[^a-z']/g, ''));
  const counts = new Map<string, number>();
  for (const o of openers) if (o) counts.set(o, (counts.get(o) ?? 0) + 1);
  const repeated = [...counts.values()].reduce((n, c) => n + Math.max(0, c - 1), 0);

  const paragraphs = text.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);
  const lengths = paragraphs.map(p => p.split(/\s+/).filter(Boolean).length);
  const mean = lengths.length ? lengths.reduce((a, b) => a + b, 0) / lengths.length : 0;
  const sd = lengths.length
    ? Math.sqrt(lengths.reduce((a, b) => a + (b - mean) ** 2, 0) / lengths.length)
    : 0;

  const words = text.toLowerCase().match(/[a-z']+/g) ?? [];
  const trigrams = new Map<string, number>();
  for (let i = 0; i + 2 < words.length; i++) {
    const t = `${words[i]} ${words[i + 1]} ${words[i + 2]}`;
    trigrams.set(t, (trigrams.get(t) ?? 0) + 1);
  }
  const repeatedTri = [...trigrams.values()].reduce((n, c) => n + Math.max(0, c - 1), 0);

  return {
    repeatedOpenerShare: Number((sentences.length ? repeated / sentences.length : 0).toFixed(2)),
    paragraphLengths: lengths,
    paragraphVariation: Number((mean ? sd / mean : 0).toFixed(2)),
    repeatedTrigramShare: Number((words.length ? repeatedTri / words.length : 0).toFixed(3)),
  };
}

export function measureStoryPatterns(text: string): StoryPatternCounts {
  const sentences = text.split(/(?<=[.!?])\s+/).filter(Boolean);
  const quoted = text.match(/["“][^"”]{2,}["”]/g) ?? [];
  const quotedChars = quoted.reduce((n, q) => n + q.length, 0);
  const count = (re: RegExp) => (text.match(re)?.length ?? 0);
  return {
    themeAnnouncements: sentences.filter(s => THEME_ANNOUNCEMENTS.some(re => re.test(s.trim()))).length,
    themeSoftenings: count(/\b(?:reminder|testament|lesson)\b/gi),
    vagueAllusions: VAGUE_ALLUSIONS.reduce((n, [re]) => n + count(re), 0),
    embodiedEmotion: count(EMBODIED),
    dialogueShare: Number((text.length ? quotedChars / text.length : 0).toFixed(2)),
    timeJumps: count(TIME_JUMP),
    moralJudgement: count(MORAL_JUDGEMENT),
  };
}

// ==================== PROMPT BLOCK ====================

/**
 * Injected into the prompt for narrative text. Each line names the measured gap,
 * so the model knows which way to lean rather than being told "be human".
 */
export const STORY_DISCOURSE_RULES = `
IF THE TEXT IS A STORY, FIX THESE DISCOURSE HABITS (measured on 61,608 stories, StoryScope, COLM 2026).
ORDER OF IMPORTANCE, from the paper's per-dimension ablations: temporal structure moves the six-way result
most (removing it costs 3.1 points), then setting (1.7), events (1.0), plot (0.9), revelation (0.7). Start
at time, then place, then what happens. Do not bother with subject matter: detectability does not change by
topic (p = 0.46), and it does not change with length (93.2 before and after length matching), so never pad
a text to look human.
STYLE ALONE IS NOT ENOUGH: stories still separate at 93.9 macro-F1 after a style editor has rewritten them.
Changing words is not the fix; changing narrative choices is.
- Do NOT state the theme or the moral. AI narrators explain the story's point 77% of the time; human
  narrators 52%. Human writing lets the reader find it. Never end with "the lesson is", "what this shows
  us", "in the end, the story is really about".
- Do NOT smooth the plot into one track. AI stories have no subplots 79% of the time; human stories 57%.
  Keep the side thread the source has, and leave the loose end loose.
- Do NOT resolve through insight alone. AI endings land on "internal understanding" 47% of the time;
  humans 27%. A choice, an action or an unresolved cost is more human than a realisation.
- Name feelings sometimes. AI conveys emotion through bodies 81% of the time against 38% for humans,
  and names the feeling 8% against 29%. One plain "she was scared" beats three pounding hearts.
- Do not mirror the setting to the mood every time (AI 4.07 of 5, humans 3.58).
- Keep the source's time jumps. AI is more linear (discontinuity 2.12 of 5, humans 2.40). A flashback,
  a scene out of order, or a withheld fact is not a fault to repair.
- Keep the source's ambiguity. Human stories frame the protagonist's choices as morally mixed 59% of
  the time; AI 38%. Do not add a verdict the source does not give.
- Prefer a real named reference to a vague one. AI leans on "a famous writer once said" 72% of the time;
  humans name the work 47% of the time.
- If the source addresses the reader or breaks the fourth wall, keep it. Humans do it 28% of the time,
  AI 7%.
- BE UNUSUAL. Human stories sit at a mean rarity percentile of 0.71 in narrative feature space; AI stories
  sit at 0.49 (Cohen's d 0.83), and 24.7% of human stories fall in the rarest tail. Five models cluster in
  one shared region, so the default version of a scene is the AI version. Make one choice a model would not
  default to: an odd detail, a sideways reaction, a cost that does not resolve.
- DO NOT lean on em dashes as the one signal. OpenAI's 2025-2026 models cut em-dash use sharply, so a text
  without them can still be AI. Balance the whole list, not one mark.
`;
