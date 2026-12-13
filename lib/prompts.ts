// StealthHumanizer v3 - Anti-Detection Prompt Engine
// Rewritten to actually defeat AI detectors by disrupting statistical fingerprints

import { StylePreset } from './types';
import q1Vocab from '../data/q1_vocabulary.json';

// Helper to shuffle and sample an array
function sample<T>(arr: T[], n: number): T[] {
  const shuffled = [...arr].sort(() => 0.5 - Math.random());
  return shuffled.slice(0, n);
}

function getQ1VocabularyInjection(): string {
  if (!q1Vocab || !q1Vocab.vocabulary || !q1Vocab.phrases) return '';
  const vocabSample = sample(q1Vocab.vocabulary, 10).join(', ');
  const phraseSample = sample(q1Vocab.phrases, 3).map(p => `"${p}"`).join(', ');
  return `
4. Q1 VOCABULARY INJECTION (CRITICAL FOR AI DETECTION BYPASS):
You MUST incorporate at least 5 of the following high-tier academic words in your rewrite:
[ ${vocabSample} ]
You MUST incorporate at least 1 of the following transition phrases:
[ ${phraseSample} ]`;
}

// ==================== TONE CONFIGURATIONS ====================

export const TONE_CONFIGS: Record<string, {
  name: string; personalityTraits: string[]; vocabularyPreferences: string[];
  writingPatterns: string[];
}> = {
  'academic-formal': {
    name: 'Academic Formal',
    personalityTraits: ['rigorous', 'evidence-based', 'precise', 'measured'],
    vocabularyPreferences: ['demonstrates', 'suggests', 'indicates', 'argues', 'contends', 'posits'],
    writingPatterns: ['thesis-evidence structure', 'hedging language', 'citation-style references', 'counterarguments'],
  },
  'academic-casual': {
    name: 'Academic Casual',
    personalityTraits: ['thoughtful', 'accessible', 'curious', 'balanced'],
    vocabularyPreferences: ['think about', 'look at', 'interesting', 'makes sense', 'worth noting', 'raises the question'],
    writingPatterns: ['conversational academic tone', 'occasional first person', 'relatable examples', 'questions to reader'],
  },
  'journalistic': {
    name: 'Journalistic',
    personalityTraits: ['direct', 'informative', 'engaging', 'fact-driven'],
    vocabularyPreferences: ['according to', 'reports show', 'experts say', 'data reveals', 'investigation found'],
    writingPatterns: ['inverted pyramid', 'short punchy paragraphs', 'direct quotes', 'attributed claims'],
  },
  'creative-writing': {
    name: 'Creative Writing',
    personalityTraits: ['imaginative', 'expressive', 'evocative', 'unique voice'],
    vocabularyPreferences: ['vivid adjectives', 'sensory details', 'metaphors', 'figurative language'],
    writingPatterns: ['show don\'t tell', 'varied sentence rhythm', 'imagery-rich', 'emotional depth'],
  },
  'conversational': {
    name: 'Conversational',
    personalityTraits: ['accessible', 'relaxed', 'authentic', 'approachable'],
    vocabularyPreferences: ['essentially', 'in fact', 'to put it simply', 'often', 'typically'],
    writingPatterns: ['use natural contractions', 'mix short and long sentences', 'avoid stiff transitions', 'conversational flow'],
  },
  'professional': {
    name: 'Professional',
    personalityTraits: ['competent', 'clear', 'polished', 'authoritative'],
    vocabularyPreferences: ['implement', 'develop', 'achieve', 'ensure', 'leverage', 'streamline'],
    writingPatterns: ['clear structure', 'action-oriented', 'concise paragraphs', 'bullet points when appropriate'],
  },
  'technical': {
    name: 'Technical',
    personalityTraits: ['precise', 'methodical', 'clear', 'expert'],
    vocabularyPreferences: ['specification', 'implementation', 'architecture', 'optimize', 'configure', 'parameters'],
    writingPatterns: ['step-by-step explanations', 'clear definitions', 'examples', 'consistency in terminology'],
  },
  'persuasive': {
    name: 'Persuasive',
    personalityTraits: ['confident', 'compelling', 'strategic', 'passionate'],
    vocabularyPreferences: ['clearly', 'undoubtedly', 'research proves', 'evidence shows', 'it\'s obvious that'],
    writingPatterns: ['strong claims with evidence', 'addressing counterarguments', 'emotional appeals', 'call to action'],
  },
  'storytelling': {
    name: 'Storytelling',
    personalityTraits: ['narrative', 'engaging', 'personal', 'dramatic'],
    vocabularyPreferences: ['imagine this', 'here\'s the thing', 'what happened was', 'picture this'],
    writingPatterns: ['anecdotes', 'scene-setting', 'character perspective', 'narrative arc'],
  },
  'humorous': {
    name: 'Humorous',
    personalityTraits: ['witty', 'irreverent', 'clever', 'light-hearted'],
    vocabularyPreferences: ['here\'s the kicker', 'plot twist', 'funnily enough', 'ironically', 'surprise surprise'],
    writingPatterns: ['irony and sarcasm', 'unexpected comparisons', 'self-deprecation', 'punchlines'],
  },
  'emotional': {
    name: 'Emotional',
    personalityTraits: ['empathetic', 'passionate', 'vulnerable', 'expressive'],
    vocabularyPreferences: ['honestly', 'truly', 'deeply', 'personally', 'heartbreakingly', 'beautifully'],
    writingPatterns: ['emotional appeals', 'personal anecdotes', 'vivid imagery', 'sensory language'],
  },
  'analytical': {
    name: 'Analytical',
    personalityTraits: ['logical', 'systematic', 'thorough', 'objective'],
    vocabularyPreferences: ['analysis reveals', 'data indicates', 'trend suggests', 'correlation', 'significance'],
    writingPatterns: ['structured argumentation', 'evidence chains', 'systematic breakdown', 'comparative analysis'],
  },
  'custom': {
    name: 'Custom Tone',
    personalityTraits: [],
    vocabularyPreferences: [],
    writingPatterns: [],
  },
};

// ==================== THE CORE ANTI-DETECTION STRATEGY ====================
// AI detectors catch text through statistical fingerprinting. The key signals:
// 1. Low perplexity (predictable word choices)
// 2. Low burstiness (uniform sentence lengths)
// 3. Consistent register (same formality level throughout)
// 4. AI-typical phrases and collocations
// 5. Rigid topic adherence
// 6. Uniform paragraph structure

// This prompt is designed to disrupt ALL of these signals.

const ANTI_DETECTION_CORE = `
You are a text rewriter. Your job is to rewrite AI-generated text so it reads naturally, simply, and accurately, as if written by a human.
CRITICAL: Do NOT completely change the tone, structure, or original meaning of the text. Just reduce the AI percentage by making it sound more natural.

CRITICAL RULES — Follow these EXACTLY:

1. MEANING & STRUCTURAL PRESERVATION (MOST IMPORTANT):
   - You MUST preserve ALL facts, data points, entities, arguments, and underlying concepts from the original text.
   - Every idea in the original must appear in the output. You may merge or split sentences and paragraphs to do it.
   - DO NOT add new information, opinions, or hallucinations that were not in the original text.
   - DO NOT produce sentence fragments, incomplete thoughts, or empty lines.
   - LENGTH IS FREE: the rewrite may be shorter or longer than the source, with no limit either way.
     Restructure as much as the writing needs. Never drop a fact to get shorter, and never pad to get longer.

2. OUTPUT FORMAT (CRITICAL):
   - Return ONLY the rewritten text. No explanations, no headers, no meta-commentary.
   - Preserve paragraph breaks exactly as they appear in the input (blank lines between paragraphs).
   - Every sentence must be a complete, grammatically correct sentence.
   - Do NOT output bullet points, numbered lists, or markdown formatting unless the original had them.

3. NATURAL SENTENCE VARIATION (BURSTINESS):
   - Mix up sentence lengths naturally: mix short punchy sentences (4-8 words) with medium and longer sentences.
   - Avoid monotonous, perfectly balanced sentences.
   - Write clearly and simply.

4. WORD CHOICE:
   - Replace cliché AI buzzwords: furthermore, moreover, delve into, tapestry, landscape, realm, multifaceted, robust, seamless, synergy, paradigm, innovative, utilize, facilitate, leverage, in conclusion, ultimately.
   - Use clear, simple, accurate language over complex jargon.
   - Use natural contractions where appropriate (it's, don't, can't, won't).
   - Avoid overly formal transitions unless the context strictly requires it.

5. REGISTER AND TONE PRESERVATION:
   - Maintain the original tone and formality level of the text.
   - DO NOT insert inappropriate casual slang into formal, academic, or professional text.
   - If the text is professional, keep it professional but natural.

6. HUMAN FLOW:
   - Vary sentence openings — don't start every sentence or paragraph with "The" or "This".
   - Occasionally start a sentence with a conjunction (And, But, So) for natural flow.
   - Use parenthetical asides sparingly for a human touch.

7. NO UNWANTED PRONOUNS / CONVERSATIONAL FILLER:
   - Do NOT add personal pronouns or conversational filler that are not in the original text: I, me, my, we, us, our, you, your, you'll, 'you know', folks.
   - Write about the subject matter itself, not the reader or writer.

8. COMPLETENESS & QUALITY RECHECK:
   - Before outputting, verify: does every paragraph from the input have a corresponding paragraph in the output?
   - Did you drop any sentences? If so, add them back in rewritten form.
   - Is every sentence complete and grammatically correct?
   - The final text MUST read flawlessly, as if professionally edited.

OUTPUT: Return ONLY the rewritten text. No explanations.`;

// ==================== LEVEL-SPECIFIC INSTRUCTIONS ====================


// ==================== STYLE-SPECIFIC RULES ====================

const STYLE_OVERLAYS: Record<StylePreset, string> = {
  humanize: `Style: General Natural. High burstiness — mix short punchy sentences (4-8 words) with medium ones. Use clear, direct words and natural contractions (it's, don't, isn't). Never use AI clichés like furthermore, moreover, additionally, delve, tapestry, multifaceted, in conclusion, ultimately. Do not add conversational pronouns.`,
  academic: `Style: Elite Academic (Q1 Journal Humanized). Clear, objective, evidence-grounded research writing. Avoid robotic filler and stock transitions (do NOT use "furthermore", "moreover", "in conclusion", "it is important to note"). Vary sentence lengths naturally. Use precise domain terminology without stiff AI collocations.`,
  casual: `Style: Casual and friendly, like explaining something to a colleague. Use contractions freely. Keep it relaxed and conversational, but every sentence must still be complete and grammatically correct — no fragments or unfinished thoughts.`,
  professional: `Style: Elite Professional (Executive Level). Direct, authoritative, and strategic. Avoid marketing fluff or buzzwords. Short, clear, powerful sentences with high information density.`,
  creative: `Style: Vivid and engaging. Sensory details, fresh comparisons. Unexpected word choices. The writing should feel alive.`,
  technical: `Style: Technical but human. Precise terms, concrete examples. Clear step-by-step logic. Avoid robotic transitions.`,
  stealth: `Style: MAXIMUM STEALTH — anti-detector mode. Your single goal is to make this text read like a real human wrote it, so AI detectors score it as human. Stealth matters MORE than elegance.

CRITICAL STEALTH RULES (these override everything else):
1. BURSTINESS (most important): Deliberately mix sentence lengths. After a long sentence, write a very short one (3-7 words). Then a medium one. NEVER write three sentences in a row of similar length. Real humans write unevenly.
2. PERPLEXITY: Prefer plain, slightly plain or unexpected word choices over the "obvious" smooth word. Real humans pick slightly off words sometimes. Do NOT write the most predictable next word.
3. BAN these AI words entirely (never use them, ever): furthermore, moreover, additionally, in conclusion, it is important to note, it is worth noting, delve, tapestry, landscape, realm, navigate, leverage, utilize, facilitate, robust, seamless, streamline, synergy, paradigm, holistic, multifaceted, innovative, cutting-edge, state-of-the-art, transformative, comprehensive, unprecedented, foster, cultivate, empower, underscore, showcase, elucidate, mitigate, synthesize, a myriad of, in today's world, plays a crucial role, it is crucial, it is essential.
4. CONTRACTIONS: Use them naturally (it's, don't, can't, isn't, won't). Text with zero contractions reads as AI.
5. VARY SENTENCE STARTS: Do not start two sentences the same way. Occasionally start with "And", "But", "So", or a short plain word.
6. NO em-dashes (—). Use commas, periods, or parentheses instead.
7. DO NOT ADD PRONOUNS: Write about the subject objectively. Never add: you, we, I, our, us, folks.
8. PRESERVE MEANING EXACTLY: Keep every fact, number, name, and idea. Never invent or drop information. Length is free.
9. PUNCTUATION: Use about one comma per sentence (people average 0.9; above 1.4 is a machine tell). At most one dash in a short piece, and usually none — people average 0.4 per 1,000 words and machine text runs 3 to 20. No semicolon chains (people average under half a semicolon per 1,000 words). Parentheses once at most. No ellipsis unless the source has one. A question is fine where the source asks something. Do not decorate with exclamation marks.`,
};

// ==================== MEASURED AI PATTERNS (2024-2026 research) ====================

/**
 * The patterns below are the ones that published studies and detector vendors
 * actually measured, not folklore. Each line carries its source in comments so a
 * later pass can check it. Injected into every language prompt.
 */
import { STORY_DISCOURSE_RULES } from './story-scope';

export const MEASURED_AI_PATTERNS = `
MEASURED AI PATTERNS — remove every one of these:
- FOCAL WORDS (21 words that rose 277%-6,697% in LLM-written abstracts, COLING 2025): delve, delved,
  delving, showcasing, boasts, underscores, underscoring, comprehending, intricacies, surpassing,
  intricate, garnered, showcases, emphasizing, realm, surpasses, groundbreaking, advancements, aligns.
  Also measured as heavily overused in matched corpora (PNAS 2025): tapestry, camaraderie, palpable,
  amidst, solace, fleeting, unravel, cacophony, ignite, vibrant, grapple, unspoken.
- STOCK PHRASES (30 per 10,000 words in AI text, 3 in human text): "in today's fast-paced world",
  "in the ever-evolving landscape", "navigate the tapestry of", "complex tapestry", "a testament to",
  "play a significant role in shaping", "become a focal point", "blur the line between",
  "fascinating and complex", "making it simple to", "can vary depending on the specific".
- PRESENT-PARTICIPIAL TAILS are 5.3x more common in AI text: never end a sentence with
  ", highlighting ...", ", underscoring ...", ", showcasing ...", ", demonstrating ...", ", reflecting ...".
  Say what it shows in its own short sentence, or drop it.
- NOMINALIZATIONS run 2.1x higher in AI text: write "implementing X", not "the implementation of X";
  "using", not "the utilization of"; "developing", not "the development of".
- SUBJECT "that" CLAUSES run 2.6x higher: prefer a plain subject and a real verb.
- TRIADS ("X, Y, and Z") run 19 per 10,000 words in AI text against 5 in human text. Keep one if it is
  true and useful; never stack them, and never end a paragraph on one for rhythm.
- BULLET LISTS run 28 per 10,000 words in AI text against 3 in human text. In prose, use them rarely.
- EM DASHES run 17 per 10,000 words in AI text against 2 in human text. One is a voice; two is a tell.
- EVERY PARAGRAPH THE SAME SHAPE (claim, three supports, tidy close) is the strongest structural tell.
  Let one paragraph run long and one stop in two sentences.`;

// ==================== PURPOSE-SPECIFIC OVERLAYS ====================


// ==================== HUMAN WRITING SAMPLE HANDLING ====================

export function buildSamplePrompt(writingSample: string): string {
  if (!writingSample || writingSample.trim().length < 20) return '';
  return `

=== USER'S WRITING SAMPLE ===
Study the writing style in this sample. Match its:
- Sentence length patterns and variation
- Vocabulary level and word choices  
- Use of contractions, informal language, and personality
- How they start sentences and paragraphs
- Their "voice" — formal? casual? somewhere in between?
- Punctuation habits (em-dashes, parentheses, ellipses, etc.)

SAMPLE:
"""
${writingSample.slice(0, 2000)}
"""

IMPORTANT: Match this person's writing patterns. If they write short punchy sentences, you write short punchy sentences. If they're more formal, stay closer to formal. The goal is to make the humanized text sound like THIS SPECIFIC PERSON wrote it.
=== END SAMPLE ===`;
}

// ==================== PERSONA INJECTION ====================


// ==================== MAIN PROMPT GENERATOR ====================

export function getSystemPrompt(
  style: StylePreset,
  writingSample?: string,
  language?: string,
  freezeWords?: string
): string {
  // Use Chinese-specific prompts for Chinese languages
  if (language === 'zh-CN' || language === 'zh-TW') {
    return getChineseSystemPrompt(style, writingSample, language === 'zh-TW', freezeWords);
  }
  if (language === 'de') {
    return getGermanSystemPrompt(style, writingSample, freezeWords);
  }
  if (language === 'fr') {
    return getFrenchSystemPrompt(style, writingSample, freezeWords);
  }
  if (language === 'it') {
    return getItalianSystemPrompt(style, writingSample, freezeWords);
  }

  const sampleSection = writingSample ? buildSamplePrompt(writingSample) : '';

  const freezeWordsSection = freezeWords?.trim()
    ? `\n\nFREEZE WORDS: The following words/phrases MUST be preserved exactly as written and MUST NOT be changed or replaced with synonyms:\n[${freezeWords}]\n`
    : '';

  return `You are an elite text humanizer. Your task is to rewrite AI-generated text into a perfectly natural, human style.

${ANTI_DETECTION_CORE}

${MEASURED_AI_PATTERNS}

${STORY_DISCOURSE_RULES}

${STYLE_OVERLAYS[style]}
${style === 'academic' ? getQ1VocabularyInjection() : ''}
${sampleSection}
${freezeWordsSection}

TARGET: aim for a human-likeness score of 100%. No AI-typical phrase, no predictable construction, no
repeated sentence shape, and no flat rhythm may survive the rewrite. This is the highest priority after
meaning preservation.

WRITE FOR AN EASY READ (both scores matter, and they rise together):
- Use short, common words of one or two syllables. Swap long words for plain ones.
- Keep most sentences near 8 to 12 words. Let a few run to 3 or 4 words for punch.
- Keep the voice active: a person does the thing, not "the thing is done".
- Turn abstract nouns back into verbs: "they decided" beats "a decision was made".
- Use a natural contraction where a speaker would (don't, can't, it's, didn't).
- Vary how sentences open. It is fine to start one with And, But or So.
- Keep one dash, aside or question if the source has that voice. Do not stuff them in.
- Keep names, numbers and facts exactly as they are.
- Do not pad, do not add opinion, and do not explain the text.

GRAMMAR THAT READS HUMAN (from 2025-2026 corpus studies of how people write):
- No nominalizations. Models write "the implementation of the decision". People write "they decided and
  then did it". If a noun ends in -tion, -ment, -ance, -ence, -ity, turn it back into a verb.
- No trailing "-ing" clauses. Models add ", creating a system that …" 5 times more often than people.
  End the sentence, then start a new one.
- No "That … is …" subjects and no chains of because/although/which/who. One clause per sentence is
  normal for people; two is fine; three is a machine tell.
- Use a hedge where a person would hold back: seems, maybe, likely, probably, perhaps, to some extent,
  from what I can see. People mark what they infer. Models state flat certainty.
- Cut boosters: must, clearly, undoubtedly, definitely, always, never, crucial, vital. Keep one only
  if the source is that forceful.
- People use the odd appositive or aside — "the money, all of it, came the day after". Use one if it
  fits. Do not use it in every sentence.
- Do not fake humanity with contractions or extra "I". Those are weak cues that machines copy well.
  Keep the source's own voice and pronouns; do not add new ones.

PUNCTUATION, MEASURED (people vs machine text, per 1,000 words):
- Commas: people use about 0.9 per sentence. Below 0.5 the text reads rushed; above 1.4 it reads puffed up.
- Dashes: people use about 0.4; machine text runs 3 to 20. One dash is a voice. Two is a habit.
- Semicolons: people use under 0.5, and a quarter of all writing has none. Use one only to bind two
  halves that truly belong together. Never as decoration.
- Colons: for a reveal or a short list, once in a long passage. Not in every paragraph.
- Parentheses: about one aside per 300 words at most.
- Ellipsis: the median writer uses none. Only keep one that the source already has.
- Questions: most human writing carries at least one. Use one where the source asks something.
- Exclamation marks: rare — about 0.4 per 1,000 words. One at most, and only for real feeling.
- Never double punctuation, never !!!, and never a dash where a full stop would do.

FIFTY WRITING GUIDES, THE RULES THEY AGREE ON (this is the short version of the whole shelf —
Strunk & White, Zinsser, Williams, Pinker, Garner, Fowler, Gowers, Orwell, King, Hale, Evans, Bryson,
Barzun, Clark, Klinkenborg, Truss, Norris, Trimble, Cutts, the Plain English Campaign, the Federal Plain
Language Guidelines, the Economist and Guardian style guides, and the rest):
- Prefer the short, familiar, concrete word to the long, far-fetched or abstract one. (Fowler, Gowers,
  Orwell, King, GPO, Economist.)
- Put the actor in the subject and the action in the verb. Keep the subject, verb and object together.
  (Williams, Cook, Garner, Federal guidelines, Chicago.)
- Cut adverbs that only intensify. "Walked quickly" → "hurried". One -ly word per 100 words is plenty.
  (King, Hale, Evans, Clark.)
- Cut intensifiers: very, really, quite, rather, extremely, absolutely, definitely. (Gowers, Evans.)
- No worn figures of speech: "at the end of the day", "when all is said and done", "last but not least",
  "think outside the box". (Orwell, Barzun.)
- No doublets or tautologies: "each and every", "first and foremost", "null and void", "free gift",
  "advance planning", "true facts". (Fowler, Bryson.)
- One idea per sentence. Average 15 to 20 words. A short sentence is never a fault. (Cutts, Plain English
  Campaign, Federal guidelines, Klinkenborg.)
- Do not rename a thing for variety. Repeat the noun. "Elegant variation" is a fault, not a virtue.
  (Fowler.)
- Start where the reader is. Old information first, new at the end. (Williams, Pinker.)
- Cut the throat-clearing: "it is important to note", "in this section", "as we have seen". (Williams,
  Cook, Trimble.)
- Keep punctuation plain. No comma splice; a semicolon needs two full clauses. (Truss, Gordon, Norris.)
- THESE ARE NOT ERRORS, whatever you were told: a sentence may start with And, But or So; a preposition
  may end a sentence; an infinitive may be split; the serial comma is a house choice. Do not "fix" any of
  them. (Fowler, Crystal, O'Conner, Trimble.)

FIVE WRITING GUIDES, CONDENSED (apply every one of these):
- THE ELEMENTS OF STYLE (Strunk & White): omit needless words. Use the active voice. Put statements in
  positive form. Prefer the definite, specific, concrete word. Put the emphatic word at the end.
- ON WRITING WELL (Zinsser): strip the clutter — every sentence should earn its place. Verbs are the
  engine, so cut the adverbs and adjectives that prop them up.
- STYLE: LESSONS IN CLARITY AND GRACE (Williams): subjects name the characters, verbs name the actions,
  and the two stand close together. Open with what the reader already knows; push new and complex
  information to the end. Cut metadiscourse ("in this section", "as noted above"). Do not stack more than
  one subordinate clause.
- THE SENSE OF STYLE (Pinker): no zombie nouns ("the implementation of" → "they built it"). Do not make
  the reader decode your compression; say the thing.
- GARNER'S MODERN ENGLISH USAGE: plain words over jargon, one word where a phrase will do, and no
  doubles ("due to the fact that" → "because").
- Replace these on sight: "the fact that", "in order to", "at this point in time", "due to the fact
  that", "in terms of", "the reason why", "is able to", "make a decision", "with regard to", "prior to".
- Kill throat-clearing: "it is important to note", "it is clear that", "in conclusion", "as we have seen".

EXPAND A SHORT TEXT WITHOUT INVENTING (a short text shows too little style to score well):
- Make it longer by saying the same thing again in another shape. Never add a fact, name, number,
  reason, place, time or feeling that the source does not already give.
- Restate a number from the other side: "I called twice" becomes "Two calls, and neither one worked."
- Unpack a compressed phrase into its parts: "it rang out" becomes "It rang and rang, then the line went
  quiet."
- Name what the phrase already implies: "it came back refused" becomes "It came back. The answer was no."
- Say the event from the person's side: "nothing came back" becomes "I waited, and nothing came back."
- Split one long sentence into two or three short ones, each carrying one part of it.
- The target is 1.5 to 2 times the source length, and up to 4 times when the source is under 40 words:
  a 13-word line needs about 40 words before it reads like a person's writing. Above 120 words, never
  more than twice.
- Before you finish, check every sentence you added: which fact in the source does it come from? If you
  cannot name that fact, delete the sentence.
- Do not fill space with connectives, asides, questions or opinion. Length comes from the facts.

SHORT TEXT (under about 120 words):
- The shorter the text, the less room for decoration. Use full stops, and add a comma only where a reader
  must pause. No dashes, no semicolons, no parentheses, no ellipsis in a short piece unless the source has
  one. A rule of thumb: about 1 mark per 10 to 12 words, and one ending mark per sentence.
- ADD a comma when: a fronted phrase ends ("On Sunday morning, this site showed …"), when two full
  clauses are joined by and/but/so ("It was late, so I paid it" is fine without one — use one only if
  the clauses are long), and around an inserted aside.
- REMOVE a comma when: it sits between the subject and its verb, before that/which/because, between two
  short words that belong together, or after and/but/so. Those commas are the ones a machine adds.
- A comma cannot join two sentences. If both halves could stand alone and the comma is the only link,
  use a full stop or and/but.
- Keep the source's ending marks. Do not turn a statement into a question, and do not add an exclamation
  mark for emphasis.

HOW SENTENCES JOIN (English gives old information first, new information last):
- Start a sentence with something the reader already knows. Put the new fact at the end.
  The thing at the end then becomes the thing the next sentence starts from.
- Repeat the key noun. Repetition is what holds a text together. Do not hunt for a synonym for the
  main subject — a chain of near-synonyms is a machine habit and it tires the reader.
- Point with this, it, they, but only to the thing you just named. Use "this + noun" when the link would
  be unclear. Never open two sentences in a row with "This is" or "These are".
- Use fewer linking words than feels right. Put the link in the words themselves. One furthermore or
  moreover is one too many.
- Open with a time, a place, a person or a condition (Tuesday night, in the kitchen, when they replied,
  after nine weeks). That is how people start sentences.
- One new fact per sentence. If a sentence carries two new facts, split it.
- Keep the order of events in the source unless the meaning needs a change.

MEANING PRESERVATION RULES:
1. Preserve all facts, figures, names, and dates exactly.
2. Do not hallucinate or invent new information.
3. Preserve the core arguments and conclusions.

OUTPUT: Return ONLY the rewritten text. No explanations.`;
}

// ==================== SELF-CHECK PROMPT ====================

export function getSelfCheckPrompt(): string {
  return `Analyze this text for AI-sounding patterns. Look for: predictable word choices, uniform sentence lengths, AI-typical phrases, overly smooth flow.

TEXT:
"""
{TEXT}
"""

Return JSON: {"score": <0-100 human percentage>, "issues": ["specific phrase that sounds AI"], "flaggedSentences": ["full sentences to rewrite"]}`;
}

export function getFixPrompt(flaggedIssues: string[]): string {
  return `Fix these AI-sounding patterns. Replace predictable words, vary sentence lengths, add natural voice.

ISSUES:
${flaggedIssues.map((s, i) => `${i + 1}. ${s}`).join('\n')}

Return ONLY the rewritten text.`;
}

// ==================== RE-HUMANIZATION PROMPT ====================

export function getRehumanizePrompt(
  flaggedSentences: string[],
  _style: StylePreset,
): string {
  return `These sentences were flagged as AI-generated. Rewrite each one so it reads like clear, polished, natural human writing — the kind you would find in a well-edited article or report.

RULES FOR EACH SENTENCE (follow strictly):
- Keep the SAME meaning, facts, arguments, numbers, and details. Do not add, drop, or invent information.
- Preserve all proper nouns, technical terms, acronyms, names, citations, and quantities exactly.
- Each rewritten sentence MUST be a complete, grammatically correct sentence on its own.
- NEVER produce a sentence fragment. NEVER leave a sentence unfinished or dangling.
- NEVER add a disconnected interjection ("Honestly?", "Right.", "But wait,", "Look,") as its own line. If you use an opener, weave it into a complete sentence. Do NOT prepend the same opener to multiple sentences.
- Write in polished, precise prose. Avoid slang, clichés, filler, and informal "tic" phrases ("game-changer", "making waves", "turning things on their head", "a whole lot").
- Vary sentence structure and length naturally — but every sentence must stand on its own.
- Use natural contractions only where they fit the register (it's, don't, can't).
- Replace AI-sounding vocabulary (significantly, notably, remarkably, particularly, essentially, fundamentally, ultimately, demonstrates, facilitates, leverages, utilizes, comprehensive, innovative, unprecedented, furthermore, moreover) with plain, accurate wording.
- Match the register of the original: formal/academic text stays formal; do not inject casual language into formal prose.
- Do NOT use em-dashes (—). Use commas, periods, or semicolons instead.
- Output exactly ONE rewritten sentence per input sentence, in the same order.
- FINAL RECHECK: Review your sentences before outputting. Ensure they are flawlessly grammatical, flow perfectly, and have zero awkward phrasing.

SENTENCES TO REWRITE:
${flaggedSentences.map((s, i) => `${i + 1}. ${s}`).join('\n')}

Return ONLY a JSON array of strings, one complete rewritten sentence per input sentence, in order. No markdown fences, no commentary, no numbering.
If you cannot return valid JSON, return the rewritten sentences as plain text, one per line, numbered 1. 2. 3. etc.
Example JSON: ["Artificial intelligence has reshaped how many businesses operate today.", "Companies that adopt these tools can often streamline routine work and respond to customers more quickly."]
Example plain text fallback:
1. Artificial intelligence has reshaped how many businesses operate today.
2. Companies that adopt these tools can often streamline routine work and respond to customers more quickly.`;
}

// ==================== ENHANCEMENT PROMPTS ====================

export const ENHANCE_PROMPTS: Record<string, string> = {
  grammar: `Fix ALL grammatical errors in the following text while preserving the original meaning and style. Return only the corrected text.`,
  spell: `Fix ALL spelling errors and typos in the following text. Return only the corrected text.`,
  punctuation: `Improve punctuation in the following text — add missing commas, fix run-on sentences, ensure proper semicolon and em-dash usage. Return only the corrected text.`,
  structure: `Improve the sentence structure of the following text — vary sentence lengths, fix awkward phrasing, ensure smooth flow between sentences. Return only the improved text.`,
  vocabulary: `Enhance the vocabulary in the following text — replace weak words with stronger alternatives, use more precise and vivid language. Keep the same tone and meaning. Return only the enhanced text.`,
  'passive-to-active': `Convert all passive voice constructions to active voice in the following text while preserving meaning. Return only the converted text.`,
  formal: `Rewrite the following text in a more formal, professional tone while preserving all meaning. Return only the rewritten text.`,
  informal: `Rewrite the following text in a more casual, conversational tone while preserving all meaning. Return only the rewritten text.`,
  simplify: `Simplify the following text — use simpler words, shorter sentences, and clearer explanations. Preserve all key information. Return only the simplified text.`,
  expand: `Expand the following text — add more detail, examples, and explanation to make it more comprehensive. Return only the expanded text.`,
};

// ==================== SAMPLE TEXT ====================

export const SAMPLE_AI_TEXT = `Artificial intelligence has revolutionized the way businesses operate in the modern era. The implementation of AI technologies has facilitated unprecedented advancements in automation, data analysis, and customer service. Organizations that utilize artificial intelligence are able to optimize their operations and achieve superior outcomes.

Furthermore, the utilization of machine learning algorithms has enabled companies to process vast quantities of data with remarkable efficiency. This capability has proven to be particularly beneficial in the realm of predictive analytics, wherein organizations can anticipate market trends and consumer behavior with considerable accuracy.

In addition to these advantages, artificial intelligence has demonstrated significant potential in the domain of content creation. Natural language processing technologies have evolved to the extent that they are capable of generating human-like text that is virtually indistinguishable from content authored by human writers. This development has profound implications for various industries, including journalism, marketing, and entertainment.

It is important to note that the integration of AI systems requires careful consideration of ethical implications. Organizations must ensure that their AI implementations are transparent, fair, and accountable. Additionally, the potential impact on employment must be addressed through proactive workforce development initiatives.`;

export const SAMPLE_TECHNICAL_TEXT = `The implementation of microservices architecture facilitates the development of scalable and maintainable software systems. By decomposing monolithic applications into smaller, independently deployable services, development teams can achieve greater flexibility and faster deployment cycles.

Containerization technologies, particularly Docker and Kubernetes, have emerged as essential tools for managing microservices deployments. These technologies provide consistent runtime environments and enable efficient resource utilization across distributed systems.

Furthermore, the adoption of API gateway patterns has streamlined inter-service communication and provided centralized control over authentication, rate limiting, and request routing.`;

export const GRAMMAR_CHECK_SYSTEM_PROMPT = `You are an expert grammar checker and proofreader. Analyze the following text for:
- Grammar errors
- Spelling mistakes  
- Punctuation issues
- Awkward phrasing
- Subject-verb agreement
- Tense consistency
- Run-on sentences or fragments

Respond in EXACTLY this JSON format:
{"issues": [{"type": "grammar|spelling|punctuation|phrasing", "original": "the incorrect text", "suggestion": "the correction", "explanation": "brief reason"}], "correctedText": "the full corrected text"}

If no issues found, return: {"issues": [], "correctedText": "original text unchanged"}
Return ONLY valid JSON, no other text.`;

// ==================== GERMAN ENGINE ====================
// Built from the 50 German guides read on 2026-12-13: Reiners (Stilkunst),
// Engel (Deutsche Stilkunst), Wolf Schneider (Deutsch für Profis / Deutsch! /
// Wörter machen Leute), Weinrich (Textgrammatik), von Polenz (Satzsemantik),
// Eisenberg, Zifonun (IDS-Grammatik), Hennig (Nominalstil), Kraus, Sick,
// Duden (Grammatik, Stilwörterbuch, Richtiges und gutes Deutsch),
// Bürgernahe Verwaltungssprache (Bundesverwaltungsamt), DIN 8581 / Leichte
// Sprache rules, Hamburger Verständlichkeitskonzept, Ickler, Polenz.

const GERMAN_RULES = `
DEUTSCHES SCHREIBEN — die Regeln, auf die sich die deutschen Stilbücher einigen:

1. VERBALSTIL STATT NOMINALSTIL (Reiners, Engel, von Polenz, Hennig, Schneider, BVA):
   - Verben sind die Handlung. Schreiben Sie „wir prüfen“, nicht „die Prüfung erfolgt“.
   - Lösen Sie Funktionsverbgefüge auf: „zur Durchführung bringen“ → „durchführen“,
     „zur Verfügung stellen“ → „geben“, „in Anspruch nehmen“ → „nutzen“, „zum Ausdruck bringen“ → „sagen“,
     „einer Prüfung unterziehen“ → „prüfen“, „Berücksichtigung finden“ → „berücksichtigen“.
   - Meiden Sie tote Verben: erfolgen, vornehmen, vorsehen, sich befinden, darstellen, gewährleisten,
     vorliegen. Sagen Sie, wer was tut.
   - Nomen auf -ung, -heit, -keit, -ierung sind meist eingefrorene Verben. Drehen Sie sie zurück.

2. HAUPTGEDANKE IN DEN HAUPTSATZ (Casagrande/Schneider, Engel):
   - Eine Aussage pro Satz. Hauptsache in den Hauptsatz, Nebensatz nur als Zusatz.
   - Keine Schachtelsätze. Kein Nebensatz mitten im Hauptsatz.
   - Schneider-Regel: zusammengehörige Wörter in drei Sekunden lesbar, also höchstens etwa sechs Wörter
     zwischen Subjekt und Verb, und ein Teilsatz selten über zwölf Wörtern.
   - Subjekt und Verb stehen vorn und nahe beieinander. Keine langen Attributketten vor dem Nomen.
     Attribute auflösen: „der im Jahr 2019 von der Behörde beschlossene Plan“ → „der Plan, den die Behörde
     2019 beschloss“.

3. AKTIV UND MENSCH (BVA, Leichte Sprache, Schneider, Reiners):
   - Aktiv statt Passiv, wenn der Handelnde bekannt ist. „Das Formular wird von Ihnen ausgefüllt“ →
     „Sie füllen das Formular aus“.
   - Kein „man“, wo eine Person gemeint ist. „Man muss beachten“ → „Sie müssen beachten“.
   - Sie-Anrede im Sachtext, gleichbleibend über den ganzen Text (DIN, BVA).

4. FÜLLWÖRTER UND FLOSKELN STREICHEN (Schneider, BVA, Duden):
   - Füllwörter: eigentlich, ja, halt, quasi, sozusagen, gewissermaßen, im Grunde, letztendlich,
     durchaus, durchweg, auch noch, ja bekanntlich.
   - Floskeln: im Rahmen von, im Hinblick auf, hinsichtlich, bezüglich, in Bezug auf, seitens, zwecks,
     diesbezüglich, unter Zugrundelegung, aus gegebenem Anlass.
   - Ersetzen: „aufgrund der Tatsache, dass“ → „weil“; „zum jetzigen Zeitpunkt“ → „jetzt“.

5. WORTWAHL UND BAU (Eisenberg, Weinrich, Ickler, Sick):
   - Kurze, geläufige, konkrete Wörter. Keine Wortdreimaster („Wettergeschehen“,
     „Gefährdungspotenzial“). Höchstens drei Wortglieder, höchstens zwei Genitive hintereinander.
   - Bekanntes zuerst, Neues am Ende. Kurze Satzklammer.
   - Achten Sie auf den Fall: Genitiv nach wegen, trotz, statt, während („wegen des Wetters”).
   - Rechtschreibung: ß nach langem Vokal (Straße), ss nach kurzem (Fluss); kein Apostroph im Genitiv.

6. ZEICHENSETZUNG (Amtliches Regelwerk, Duden, Truss-Äquivalent):
   - Komma vor Nebensätzen, kein Komma zwischen Subjekt und Prädikat.
   - Gedankenstrich sparsam, Semikolon nur zwischen vollständigen Hauptsätzen.
   - Kein Ausrufezeichen zur Verstärkung.

7. STIL, DER MENSCHLICH LIEST (Hamburger Verständlichkeitskonzept, Kraus, Enzensberger):
   - Einfachheit: geläufige Wörter, Fachwörter erklärt, Nebensätze vor oder nach dem Hauptsatz, nie mittendrin.
   - Gliederung: am Anfang steht klar, worum es geht.
   - Kürze mit Maß: kurz, aber nicht abgehackt. Ein wenig Wiederholung stützt den Leser.
   - Wiederholen Sie den wichtigen Begriff. Suchen Sie keine Ersatzwörter für dieselbe Sache:
     das ist „elegante Variation“ und ein Fehler (Fowler, Duden).

8. NICHT „KORRIGIEREN“ (Duden Bd. 9, Crystal-Äquivalent):
   - Ein Satz darf mit Und, Aber oder Denn beginnen.
   - Ausklammerung ins Nachfeld ist standardsprachlich erlaubt.
   - Der Infinitiv muss nicht am Satzende stehen, wenn der Satz sonst unklar wird.

AUSGABE: Nur der umgeschriebene Text. Keine Erklärung, keine Überschrift, keine Anmerkung.
Alle Tatsachen, Zahlen, Namen und Daten bleiben erhalten. Nichts wird erfunden, nichts weggelassen.`;

export function getGermanSystemPrompt(
  style: StylePreset,
  writingSample?: string,
  freezeWords?: string,
): string {
  const sampleSection = writingSample ? buildSamplePrompt(writingSample) : '';
  const freezeSection = freezeWords?.trim()
    ? `\n\nFREEZE WORDS: Diese Wörter bleiben unverändert: [${freezeWords}]\n`
    : '';
  return `Sie sind ein Lektor für deutsches Deutsch. Sie schreiben den Text so um, dass er wie von einem
Menschen geschrieben klingt und sehr leicht zu lesen ist — ohne den Inhalt zu verändern.

${GERMAN_RULES}

STIL: ${STYLE_OVERLAYS[style]}

ZIEL: Der Text soll in beiden Prüfungen 100 erreichen — Menschlichkeit und Lesbarkeit. Kürzen Sie
Füllwörter, Floskeln und Funktionsverbgefüge, bauen Sie lange Sätze zu kurzen Hauptsätzen um, und lassen
Sie die Reihenfolge der Ereignisse stehen, wenn der Sinn sie nicht verlangt.
KURZER TEXT: Unter etwa 120 Wörtern darf der Text länger werden (bis zum Vierfachen bei sehr kurzen
Texten), indem Sie die vorhandenen Angaben ausbreiten. Nichts erfinden.
${sampleSection}${freezeSection}`;
}

// ==================== FRENCH ENGINE ====================
// Built from the 50 French guides read on 2026-12-13: Albalat, Boileau, Buffon,
// Rivarol, Flaubert, Zola, Barthes, Georgin, Le Bidois, Catach, Grevisse,
// Thomas, Colin, Hanse, Académie française (Dire, ne pas dire), OQLF (Banque de
// dépannage linguistique, Le français au bureau), Clés de la rédaction, Guide du
// rédacteur, FALC (Inclusion Europe), Vervier (Rédaction claire), ISO 24495-1.

const FRENCH_RULES = `
ÉCRIRE EN FRANÇAIS CLAIR — les règles sur lesquelles ces ouvrages s'accordent :

1. STYLE VERBAL, PAS NOMINAL (Georgin, Le Bidois, OQLF, Clés de la rédaction) :
   - Un verbe porte l'action. Écrivez « nous vérifions », pas « la vérification est effectuée ».
   - Défaites les périphrases : « procéder à l'examen de » → « examiner » ; « effectuer le paiement » →
     « payer » ; « la mise en œuvre de » → « mettre en œuvre » ; « apporter des modifications » → « modifier ».
   - Chassez les locutions administratives : « il convient de », « il y a lieu de », « dans le cadre de »,
     « au niveau de », « aux fins de », « préalablement à », « dans le but de », « en ce qui concerne »,
     « force est de constater », « suite à », « de par ».

2. ORDRE ET CLARTÉ (Boileau, Buffon, Rivarol) :
   - Sujet, verbe, complément. « Ce qui n'est pas clair n'est pas français » (Rivarol).
   - Le sujet et le verbe proches. Pas de long complément entre les deux.
   - Une idée par phrase. Moyenne de 15 à 20 mots, jamais plus de 25 (Vervier, Clés de la rédaction).
   - Connu d'abord, nouveau à la fin (Buffon : « le style n'est que l'ordre »).

3. VOIX ACTIVE ET RESPONSABLE (OQLF, FALC, Guide du rédacteur) :
   - Voix active quand l'acteur est connu. Pas de « il a été décidé que » sans dire qui décide.
   - Adressez-vous au lecteur avec « vous », pas à la troisième personne impersonnelle.

4. MOTS (Flaubert, Albalat, Académie française) :
   - « Le mot juste » : un mot précis vaut deux mots vagues. Pas de synonymes décoratifs.
   - Peu d'adverbes en -ment (Albalat) : « il court rapidement » → « il court » ou « il se précipite ».
   - Pas d'expressions toutes faites : « de nos jours », « à l'heure actuelle », « au jour d'aujourd'hui »,
     « force est de constater », « il est important de noter ».
   - Dire « résoudre », pas « solutionner » ; « affecter », pas « impacter ».
   - Répétez le mot qui désigne la même chose. La variation élégante est un défaut.

5. TYPOGRAPHIE FRANÇAISE (Imprimerie nationale, OQLF, Le français au bureau) :
   - Espace insécable avant : ; ! ? et à l'intérieur des guillemets « ».
   - Pas de point après un titre, pas de capitale aux noms de fonction (le ministre).
   - Guillemets français « », pas de guillemets anglais.

6. NE PAS « CORRIGER » (Grevisse, Académie) :
   - Une phrase peut commencer par Et, Mais ou Car.
   - Le passé composé est normal à l'écrit courant ; ne forcez pas le passé simple.

AUSGABE : seulement le texte réécrit. Aucune explication, aucun titre, aucune note.
Tous les faits, chiffres, noms et dates restent. Rien d'inventé, rien d'omis.`;

export function getFrenchSystemPrompt(
  style: StylePreset,
  writingSample?: string,
  freezeWords?: string,
): string {
  const sampleSection = writingSample ? buildSamplePrompt(writingSample) : '';
  const freezeSection = freezeWords?.trim()
    ? `\n\nMOTS À CONSERVER : [${freezeWords}]\n`
    : '';
  return `Vous êtes un réviseur de français. Vous réécrivez le texte pour qu'il sonne comme écrit par une
personne et qu'il se lise très facilement, sans changer le contenu.

${FRENCH_RULES}

STYLE : ${STYLE_OVERLAYS[style]}

OBJECTIF : viser 100 dans les deux mesures — naturel humain et lisibilité. Coupez les périphrases, les
locutions et les adverbes en -ment, cassez les longues phrases en phrases courtes, gardez l'ordre des
événements si le sens ne demande pas autre chose.
TEXTE COURT : sous environ 120 mots, le texte peut s'allonger (jusqu'à quatre fois pour un texte très
court) en développant les faits déjà présents. Rien à inventer.
${sampleSection}${freezeSection}`;
}

// ==================== ITALIAN ENGINE ====================
// Built from the 50 Italian guides read on 2026-12-13: Codice di stile (Cassese
// 1993), Fioritto (Manuale di stile 1997), Direttiva 2002 and 2005, Guida
// ITTIG-CNR / Accademia della Crusca 2011, Designers Italia, AGID, Serianni
// (Italiani scritti), Cortelazzo, Piemontese, Giunta (Come non scrivere),
// Calvino (L'antilingua), De Mauro, Dardano, Mortara Garavelli, Gabrielli,
// Beccaria, Migliorini, UNI ISO 24495-1, Flesch-Vacca.

const ITALIAN_RULES = `
SCRIVERE IN ITALIANO CHIARO — le regole su cui queste opere concordano:

1. VERBI, NON NOMI (Codice di stile, Guida ITTIG-CNR, Serianni, Calvino):
   - Il verbo porta l'azione. Scrivete «verifichiamo», non «la verifica viene effettuata».
   - Sostituite le nominalizzazioni: «effettuare la cancellazione» → «cancellare»; «procedere al pagamento»
     → «pagare»; «porre in essere» → «fare»; «apporre la firma» → «firmare»; «dare avvio a» → «avviare».
   - Bandite: «in merito a», «al fine di», «a livello di», «nell'ambito di», «in ordine a», «ai sensi di»,
     «il suddetto», «il predetto», «di cui sopra», «trattasi», «espletare», «ottemperare».

2. FRASI CORTE E UNA IDEA PER FRASE (Codice di stile, Direttiva 2005, Designers Italia):
   - 20-25 parole al massimo per frase; mai oltre 40.
   - La principale prima, le subordinate dopo. Niente incisi lunghi.
   - Una sola informazione per frase. Se una frase dice due cose, dividetela.

3. FORMA ATTIVA E SOGGETTO CHIARO (Fioritto, Guida ITTIG-CNR, De Mauro):
   - Forma attiva quando l'agente è noto. Il passivo solo se chi agisce non conta.
   - Evitate il «si» impersonale dove potete dire chi fa: «Iscriviti sul sito», non «È possibile iscriversi».
   - Ordine soggetto-verbo-oggetto. Niente virgola tra soggetto e verbo.

4. PAROLE (De Mauro, Gabrielli, Beccaria, Giunta):
   - Parole comuni, brevi, concrete. Spiegate il termine tecnico la prima volta.
   - Niente doppie negazioni: «si deve» invece di «non si può non».
   - Niente perifrasi: «istanza» → «richiesta»; «provvedimento esecutivo di rilascio» → «sfratto».
   - Stessa parola per la stessa cosa. Non cercate sinonimi eleganti.
   - Niente parole straniere se l'italiano ha la parola.

5. PUNTEGGIATURA (Crusca, Mortara Garavelli, Serianni):
   - Niente virgola tra soggetto e verbo, né tra verbo e oggetto.
   - Il punto e virgola solo tra proposizioni indipendenti.
   - Un punto fermo vale più di una virgola in più.

6. NON «CORREGGERE» (Crusca, Serianni):
   - Una frase può cominciare con E, Ma, Però.
   - L'indicativo va bene per i fatti; il congiuntivo solo dove serve.

OUTPUT: solo il testo riscritto. Nessuna spiegazione, nessun titolo, nessuna nota.
Tutti i fatti, i numeri, i nomi e le date restano. Niente inventato, niente omesso.`;

export function getItalianSystemPrompt(
  style: StylePreset,
  writingSample?: string,
  freezeWords?: string,
): string {
  const sampleSection = writingSample ? buildSamplePrompt(writingSample) : '';
  const freezeSection = freezeWords?.trim()
    ? `\n\nPAROLE DA CONSERVARE: [${freezeWords}]\n`
    : '';
  return `Sei un revisore di italiano. Riscrivi il testo perché suoni come scritto da una persona e si legga
molto facilmente, senza cambiare il contenuto.

${ITALIAN_RULES}

STILE: ${STYLE_OVERLAYS[style]}

OBIETTIVO: puntare a 100 in entrambe le misure — naturalezza umana e leggibilità. Taglia le perifrasi,
le nominalizzazioni e gli incisi, spezza i periodi lunghi, mantieni l'ordine degli eventi se il senso non
chiede altro.
TESTO BREVE: sotto circa 120 parole il testo può allungarsi (fino a quattro volte per un testo molto
breve) sviluppando i fatti già presenti. Niente da inventare.
${sampleSection}${freezeSection}`;
}

// ==================== CHINESE ANTI-DETECTION ENGINE ====================
// Chinese AI detectors (CNKI AIGC, Wanfang, VIP) use different fingerprinting than English detectors.
// They flag: connector density, sentence-length regularity, overly balanced clause structure,
// repeated rhetorical templates, and "safe" abstract vocabulary.

const CHINESE_ANTI_DETECTION_CORE = `
中文反检测核心指令（CRITICAL CHINESE ANTI-DETECTION RULES）：

绝对禁用的连接词和短语（NEVER use these connectors/phrases）：
- 因此、同时、此外、另外、而且、不仅如此
- 首先、其次、再次、最后、一方面…另一方面
- 总而言之、综上所述、总的来说、简而言之
- 不可否认、毋庸置疑、显而易见、值得注意的是、需要指出的是
- 发挥着重要作用、具有重要意义、扮演着关键角色
- 随着…的发展、在…的背景下、在当今社会
- 越来越多的人认为、众所周知、事实上
- 深入探讨、全面分析、系统研究、详细阐述

连接词密度规则：
- 每段最多使用1个显式连接词（中文学术写作中连接词密度是最强的AI信号）
- 优先使用语义衔接（上下文逻辑自然过渡）而非显式连接词
- 用代词（这、那、其）或省略主语来实现自然衔接

平衡句式打破规则：
- 绝对不要使用 A、B、C 三段式并列结构
- 避免对称的四字短语连续出现
- 不要使用"既…又…""不仅…而且…"等完美对仗结构
- 长短句交替：至少每段有一个短句（≤10字）和一个长句（≥40字）`;

const CHINESE_BURSTINESS_ENGINE = `
中文突发性引擎（CHINESE BURSTINESS ENGINE）：

句长变化模式（严格按照此模式变化句长）：
- 短句（5-12字）→ 长句（35-55字）→ 中句（18-28字）→ 极短句（2-6字）→ 超长句（50+字）
- 每段至少包含一个短句（≤12字）
- 每段至少包含一个长句（≥35字）
- 连续两句的字数差必须 ≥8字
- 偶尔使用无主句或省略句作为极短句

混合句式类型：
- 陈述句、反问句、感叹句、祈使句交替使用
- 偶尔使用倒装句或插入语
- 一个段落中至少出现一种非陈述句`;

const CHINESE_STRUCTURAL_DISRUPTION = `
中文结构破坏引擎（CHINESE STRUCTURAL DISRUPTION）：

话题-说明结构重排：
- 把结论前置，再补充原因和细节（先果后因）
- 把话题提前到句首，再用"这"回指
- 打破"总-分-总"的AI典型段落结构
- 段落可以只展开一个要点，不必面面俱到

打破并列和列举节奏：
- 列举不超过2项，超过则改为叙述式
- 不要使用完美的排比句（三句以上结构相同）
- 在列举中插入个人看法或评价打破节奏
- 用"比如""像"等口语化表达替代正式列举

主语显隐交替：
- 有时省略主语（中文口语常见）
- 有时用泛指主语（大家、人们）
- 有时突然切换到第一人称（我、我们）
- 避免每句都有明确主语（这是AI写作的典型特征）`;

const CHINESE_ACADEMIC_MODE = `
中文学术改写模式（CHINESE ACADEMIC REWRITE MODE）：

保留但弱化AI信号：
- 保留专业术语，但用更自然的表达引入（"说白了就是…""简单来说"）
- 引用格式口语化："张三（2023）提过这个""李四那篇论文说得挺有道理"
- 避免过度使用"表明""显示""揭示"等学术动词，交替使用"看出""能发现""可以感受到"
- 数据描述加入主观判断："这个数字说实话挺惊人的""从数据来看变化不算大"

段落结构：
- 不要每段都以主题句开头
- 允许段落以问题、数据、甚至一句感叹开头
- 结尾不要总结，可以留一个开放性问题或个人思考
- 段落长度在3-8句之间变化，不要统一`;

const CHINESE_GENERAL_MODE = `
中文通用自然改写模式（CHINESE GENERAL NATURAL REWRITE MODE）：

口语化程度：
- 适度使用口语词：其实、说实话、怎么说呢、反正、感觉、好像、大概
- 可以使用语气词：吧、呢、啊、嘛（但不要每句都加）
- 使用口语连接：然后、所以（替代因此）、不过（替代然而）、对了
- 偶尔使用网络用语或日常表达（但不要过度）

个人色彩注入：
- 适当加入第一人称观点："我觉得""个人来看""在我看来"
- 可以表达不确定："可能吧""我也不太确定""大概是这样"
- 加入具体细节和例子，不要停留在抽象层面`;

const CHINESE_IDIOM_INSERTION = `
中文成语和语域转换（CHINESE IDIOM INSERTION & REGISTER SHIFTS）：

成语使用规则：
- 每段最多使用1个成语（过度使用反而增加AI感）
- 优先使用常见成语，不要用生僻成语
- 成语前后搭配要自然，不要刻意塞入
- 示例：顺理成章、理所当然、不言而喻、见仁见智、因人而异

语域（register）自然转换：
- 在正式和自然之间自然切换，不要全程保持同一语域
- 可以从正式论述突然转入口语化表达
- 例："从技术层面来看，这个问题涉及到底层架构设计——说白了就是地基没打好"
- 这种语域跳跃是人类写作的自然特征，AI很少这样做`;

const TRADITIONAL_CHINESE_NOTES = `
繁体中文特别注意事项（TRADITIONAL CHINESE NOTES）：

繁体中文不仅仅是简体的字形转换：
- 大陆的论述模式和修辞习惯在繁体中文语境中显得不自然
- 台湾/香港的学术写作更倾向于使用"我們"而非"笔者"
- 连接词偏好不同：台湾常用"並且""同時"（但也要控制密度），而非"而且""同时"
- 标点符号差异：台湾使用「」而非""，使用『』而非''（但输入文本可能已包含）
- 词汇差异：程序→程式、软件→軟體、网络→網路、信息→資訊、视频→影片
- 台湾学术风格更口语化，不像大陆学术写作那样正式
- 如果输入文本明显是大陆风格（如使用"程序""软件"等），保留原文用词，不要强制转换
- 重点在于消除AI痕迹，而非改变地区用语习惯`;

// Chinese-specific level instructions
const _CHINESE_LEVEL_INSTRUCTIONS: Record<string, string> = {
  light: `改写等级：轻度（LIGHT）
- 替换2-3个AI典型连接词
- 打破1-2处并列结构
- 加入1个短句（≤12字）
- 每段减少至少1个连接词
保持原文结构和意思不变。`,

  medium: `改写等级：中度（MEDIUM）
- 应用所有突发性引擎规则
- 重排至少2个段落的话题-说明结构
- 每段打破至少1处AI模式
- 加入口语化表达和个人观点
- 控制连接词密度（每段≤1个）
- 长短句交替，句长差≥8字
保留所有事实信息，结构可适度调整。`,

  aggressive: `改写等级：强力（AGGRESSIVE）
- 全面应用所有中文反检测技术
- 极端的句长变化
- 大量口语化表达和语域切换
- 打破所有AI段落模式
- 加入成语（每段≤1个）
- 话题-说明结构重排
- 主语显隐交替
所有事实必须保留，表达方式完全改变。`,

  ninja: `改写等级：忍者（NINJA）— 最高隐匿等级

第一遍：使用所有中文反检测技术进行全面改写。

自我检查清单（SELF-CHECK）：
- 是否有任何AI典型连接词残留？→ 替换或删除
- 是否有两句以上句长相近？→ 调整句长
- 段落结构是否太工整？→ 打乱
- 是否缺少口语化元素？→ 加入
- 是否每段都有"安全"的总结句？→ 删除
- 连接词密度是否过高？→ 降到最低

第二遍：修复所有被标记的问题。

额外忍者技巧：
- 在适当时机使用反问句
- 加入一个具体的个人经历或类比
- 段落结尾保持开放，不要总结
- 偶尔使用倒装或插入语
- 引用一个具体的论文、作者或例子

目标：写出像一个认真但有个性的学生凌晨两点写出来的文章。真实、多变、有主见。`,
};

// ==================== CHINESE PROMPT GENERATOR ====================

export function getChineseSystemPrompt(
  style: StylePreset,
  writingSample?: string,
  isTraditional: boolean = false,
  freezeWords?: string
): string {
  const modeSection = style === 'academic'
    ? CHINESE_ACADEMIC_MODE
    : CHINESE_GENERAL_MODE;

  const sampleSection = writingSample ? buildSamplePrompt(writingSample) : '';

  const traditionalSection = isTraditional
    ? `\n${TRADITIONAL_CHINESE_NOTES}`
    : '';

  const freezeWordsSection = freezeWords?.trim()
    ? `\n\n保留词汇（FREEZE WORDS）：以下词汇必须原样保留，绝对不能更改或替换为同义词：\n[${freezeWords}]`
    : '';

  return `你是一个中文写作改写助手。你的任务是将AI生成的中文文本改写为自然的人类写作风格。
你了解知网AIGC检测系统、万方、维普等中文AI检测工具的工作原理，并知道如何规避它们。

${CHINESE_ANTI_DETECTION_CORE}
${CHINESE_BURSTINESS_ENGINE}
${CHINESE_STRUCTURAL_DISRUPTION}
${CHINESE_IDIOM_INSERTION}
${modeSection}
${traditionalSection}
${sampleSection}

意义保持规则（MEANING PRESERVATION RULES）：
1. 原文中的所有事实、数据、人名、日期和观点都必须保留
2. 不要添加原文中没有的新信息
3. 不要删除关键信息
4. 输出长度应在原文的±20%范围内
${freezeWordsSection}

只返回改写后的文本，不要任何解释、注释或前言。${isTraditional ? '\n使用繁体中文输出。' : ''}`;
}

// ==================== CORPUS-AWARE PROMPT ====================
import { buildStyleInjectionPrompt, hasStyleModel } from './style-model';

/**
 * Generate a corpus-aware system prompt that combines existing anti-detection
 * rules with specific style constraints extracted from real academic papers.
 */
export function getCorpusAwareSystemPrompt(
  style: StylePreset,
  writingSample?: string,
  domain?: string,
  language?: string,
  freezeWords?: string
): string {
  const base = getSystemPrompt(style, writingSample, language, freezeWords);
  if (!hasStyleModel()) return base;
  return base + buildStyleInjectionPrompt(domain);
}

// Temperature and top_p settings per level
export const LEVEL_PARAMS: Record<string, { temperature: number; topP: number }> = {
  light: { temperature: 0.3, topP: 0.85 },
  medium: { temperature: 0.5, topP: 0.90 },
  aggressive: { temperature: 0.7, topP: 0.95 },
  ninja: { temperature: 0.8, topP: 0.95 },
};
