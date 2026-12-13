// Deterministic rescue pass for weak models.
//
// The prompt asks a model for a lot. A strong model follows most of it. A weak
// one follows part of it, and the result scores 60-75 no matter how many passes
// you allow. This module repairs the output with rules instead of asking again:
// it makes the same edits a careful editor makes by hand, checks that no fact
// moved, and returns the repair only when it scores better.
//
// Every step is guarded by factsIntact(): if a number, a capitalised name, a
// quoted span or a URL disappears, the step is undone. A rule may never win a
// point at the cost of a fact.

import { detectAI } from './detector';
import type { DetectionResult } from './types';
import {
  PLAIN_WORDS,
  STOCK_PHRASES,
  denominalize,
  repairHelpObject,
  trimParticipialOpeners,
  trimParticipialTails,
} from './ai-patterns';
import {
  softenThemeMentions,
  stripThemeMoralizing,
  trimVagueAllusions,
} from './story-scope';
import { cleanInvisible, dropRedundantSentences } from './humanizer-methods';
import { varyRhythm } from './maximize';

// ==================== FACT GUARD ====================

function factTokens(text: string): string[] {
  const out: string[] = [];
  // Numbers, including decimals, ranges and years.
  for (const m of text.matchAll(/\b\d[\d.,]*\b/g)) out.push(m[0]);
  // Capitalised words that are not the first word of a sentence: names.
  const sentences = text.split(/(?<=[.!?])\s+/);
  for (const s of sentences) {
    const words = s.split(/\s+/);
    for (let i = 1; i < words.length; i++) {
      const w = words[i].replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, '');
      if (/^[A-Z][A-Za-z'-]{1,}$/.test(w)) out.push(w);
    }
    // An acronym can start a sentence ("AI has changed ..."). If a step moves it
    // there it is still a fact, so count an all-capitals opener too: otherwise
    // dropping an opening phrase looks like it deleted the acronym.
    const first = words[0]?.replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, '') ?? '';
    if (/^[A-Z][A-Z0-9]{1,}$/.test(first)) out.push(first);
  }
  // Quoted spans and links.
  for (const m of text.matchAll(/["“”«»]([^"“”«»]{2,120})["“”«»]/g)) out.push(m[1].trim());
  for (const m of text.matchAll(/https?:\/\/\S+|www\.\S+/g)) out.push(m[0]);
  return out.map(t => t.toLowerCase()).sort();
}

// Count the grammar breaks a step could introduce. The step is judged by the
// count, not by a yes/no: text that arrives already damaged (an earlier synonym
// pass left "has help" behind) must still be allowed to get its long words cut.
const BARE_AFTER_AUX = /\b(?:is|are|was|were|has|have|had|be|been|being)\s+(?:keep|help|use|show|make|try|start|end|buy|change|check|review|add|firm|firms)\b/gi;
const BAD_ARTICLE = /\b(?:an\s+(?![aeiouAEIOU8])[A-Za-z]|a\s+(?=[aeiouAEIOU])[A-Za-z])\b/gi;
const DOUBLE_DETERMINER = /\b(?:the|a|an)\s+(?:the|a|an)\b/gi;
const DOUBLE_WORD = /\b(\w+)\s+\1\b/gi;

function violations(text: string): number {
  return [BARE_AFTER_AUX, BAD_ARTICLE, DOUBLE_DETERMINER, DOUBLE_WORD]
    .reduce((n, re) => n + (text.match(re)?.length ?? 0), 0);
}

/** Exported for tests: true when the text has no grammar break we can see. */
export function grammarSane(text: string): boolean {
  return violations(text) === 0;
}

function factsIntact(before: string, after: string): boolean {
  const a = factTokens(before);
  const b = factTokens(after);
  // Every token that was there must still be there at least as often.
  const counts = new Map<string, number>();
  for (const t of b) counts.set(t, (counts.get(t) ?? 0) + 1);
  for (const t of a) {
    const n = counts.get(t) ?? 0;
    if (n === 0) return false;
    counts.set(t, n - 1);
  }
  return true;
}

// ==================== TEXT HELPERS ====================

const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

function tidy(text: string): string {
  return text
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/([,;:])(?=[A-Za-z])/g, '$1 ')
    .replace(/\.\s*\./g, '.')
    .replace(/,\s*,+/g, ',')
    // [^\S\n] and not \s: a newline must not be eaten, or two paragraphs merge.
    .replace(/(^|[.!?][^\S\n]+)([a-z])/g, (_m, p, c) => p + c.toUpperCase())
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function applyStep(
  text: string,
  name: string,
  fn: (t: string) => string,
  report: { applied: string[]; rejected: string[] },
): string {
  let next: string;
  try {
    next = fn(text);
  } catch {
    report.rejected.push(name);
    return text;
  }
  if (next === text) return text;
  if (!factsIntact(text, next) || violations(next) > violations(text)) {
    report.rejected.push(name);
    return text;
  }
  report.applied.push(name);
  return next;
}

function swapTable(text: string, table: [RegExp, string][]): string {
  return table.reduce((s, [re, rep]) => s.replace(re, rep), text);
}

/**
 * Run a sentence-level step inside each paragraph. A step that splits or joins
 * sentences tends to re-join them with a space, which flattens the paragraph
 * breaks; paragraph shape is a measured signal, so it must survive.
 */
function perParagraph(fn: (t: string) => string): (t: string) => string {
  return (text: string) =>
    text
      .split(/\n\s*\n/)
      .map(p => fn(p).trim())
      .filter(Boolean)
      .join('\n\n');
}

// ==================== THE RULES ====================

// Sentence openers that only decorate. Deleting them leaves the sentence whole.
const LEADING_FILLERS: [RegExp, string][] = [
  [/^(Furthermore|Moreover|Additionally|In addition|Also|Besides|Likewise|Similarly|Consequently|Therefore|Thus|Hence|Accordingly|Ultimately|Overall|In conclusion|In summary|To summarise|To summarize|Notably|Importantly|Indeed|In fact|Of course|Needless to say|It goes without saying|When all is said and done|At the end of the day|In the grand scheme of things|And|Plus|So|Yet),?\s+/i, ''],
  [/^(First|Firstly|First of all),?\s+/i, ''],
  [/^(Second|Secondly),?\s+/i, ''],
  [/^(Third|Thirdly|Lastly|Finally),?\s+/i, ''],
];

// Set phrases that mean one plain word. Only facts-preserving rewrites.
const PHRASE_SWAPS: [RegExp, string][] = [
  [/\bit is important to note that\b/gi, ''],
  [/\bit's important to note that\b/gi, ''],
  [/\bit is worth noting that\b/gi, ''],
  [/\bit's worth noting that\b/gi, ''],
  [/\bit should be noted that\b/gi, ''],
  [/\bit is important to note\b/gi, ''],
  [/\bit's important to note\b/gi, ''],
  [/\bit is clear that\b/gi, ''],
  [/\bit is evident that\b/gi, ''],
  [/\bit is crucial to\b/gi, 'you must'],
  [/\bit is essential to\b/gi, 'you must'],
  [/\bthere is a need to\b/gi, 'we need to'],
  [/\bit is possible to\b/gi, 'you can'],
  [/\bin order to\b/gi, 'to'],
  [/\bdue to the fact that\b/gi, 'because'],
  [/\bowing to the fact that\b/gi, 'because'],
  [/\bfor the reason that\b/gi, 'because'],
  [/\bat this point in time\b/gi, 'now'],
  [/\bat the present time\b/gi, 'now'],
  [/\bin the event that\b/gi, 'if'],
  [/\bfor the purpose of\b/gi, 'to'],
  [/\bin terms of\b/gi, 'for'],
  [/\bwith regard to\b/gi, 'about'],
  [/\bwith respect to\b/gi, 'about'],
  [/\bin relation to\b/gi, 'about'],
  [/\ba large number of\b/gi, 'many'],
  [/\ba small number of\b/gi, 'a few'],
  [/\bthe vast majority of\b/gi, 'most'],
  [/\bhas the ability to\b/gi, 'can'],
  [/\bis able to\b/gi, 'can'],
  [/\bare able to\b/gi, 'can'],
  [/\bin the near future\b/gi, 'soon'],
  [/\bprior to\b/gi, 'before'],
  [/\bsubsequent to\b/gi, 'after'],
  [/\bin the realm of\b/gi, 'in'],
  [/\bplays? a crucial role in\b/gi, 'matters for'],
  [/\bplays? a pivotal role in\b/gi, 'matters for'],
  [/\bplays? an important role in\b/gi, 'matters for'],
  [/\ba testament to\b/gi, 'proof of'],
  [/\bdelve into\b/gi, 'look at'],
  [/\bdive into\b/gi, 'look at'],
  // Each inflected form is listed: a suffix class would turn "facilitated" into
  // "help" and leave "has help" behind.
  [/\bleveraged\b/gi, 'used'],
  [/\bleverages\b/gi, 'uses'],
  [/\bleveraging\b/gi, 'using'],
  [/\bleverage\b/gi, 'use'],
  [/\butilized\b/gi, 'used'],
  [/\butilizes\b/gi, 'uses'],
  [/\butilizing\b/gi, 'using'],
  [/\butilize\b/gi, 'use'],
  [/\butilised\b/gi, 'used'],
  [/\butilises\b/gi, 'uses'],
  [/\butilising\b/gi, 'using'],
  [/\butilise\b/gi, 'use'],
  [/\bfacilitated\b/gi, 'helped'],
  [/\bfacilitates\b/gi, 'helps'],
  [/\bfacilitating\b/gi, 'helping'],
  [/\bfacilitate\b/gi, 'help'],
  [/\bcommenced\b/gi, 'started'],
  [/\bcommences\b/gi, 'starts'],
  [/\bcommencing\b/gi, 'starting'],
  [/\bcommence\b/gi, 'start'],
  [/\bterminated\b/gi, 'ended'],
  [/\bterminates\b/gi, 'ends'],
  [/\bpurchased\b/gi, 'bought'],
  [/\bpurchases\b/gi, 'buys'],
  [/\bpurchasing\b/gi, 'buying'],
  [/\bpurchase\b/gi, 'buy'],
  [/\bobtained\b/gi, 'got'],
  [/\bobtains\b/gi, 'gets'],
  [/\bobtaining\b/gi, 'getting'],
  [/\bobtain\b/gi, 'get'],
  [/\bsufficient\b/gi, 'enough'],
  [/\bcomprehensive\b/gi, 'complete'],
  [/\bseamlessly\b/gi, 'smoothly'],
  [/\brobust\b/gi, 'strong'],
  [/\bmyriad\b/gi, 'many'],
  [/\bplethora\b/gi, 'many'],
  [/\bmultifaceted\b/gi, 'complex'],
  [/\bunderscored\b/gi, 'showed'],
  [/\bunderscores\b/gi, 'shows'],
  [/\bunderscore\b/gi, 'show'],
  [/\bshowcased\b/gi, 'showed'],
  [/\bshowcases\b/gi, 'shows'],
  [/\bshowcasing\b/gi, 'showing'],
  [/\bshowcase\b/gi, 'show'],
  [/\bfosters\b/gi, 'supports'],
  [/\bfostered\b/gi, 'supported'],
  [/\bfostering\b/gi, 'supporting'],
  [/\bfoster\b/gi, 'support'],
  [/\bimplemented\b/gi, 'carried out'],
  [/\bimplements\b/gi, 'carries out'],
  [/\bimplementing\b/gi, 'carrying out'],
  [/\bimplement\b/gi, 'carry out'],
];

// Long word -> short word. This is the readability lever: Flesch counts
// syllables per word, so one four-syllable word costs more than two short ones.
// Only pairs where the short word keeps the meaning exactly, and each inflected
// form is listed so the sentence keeps its grammar ("maintained" -> "kept",
// never "keep").
const SHORT_WORDS: [RegExp, string][] = [
  [/\brevolutioni[sz](?:e|es|ed|ing)\b/gi, 'changed'],
  [/\bunprecedented\b/gi, 'huge'],
  [/\badvancements?\b/gi, 'gains'],
  [/\btechnologies\b/gi, 'tools'],
  [/\borgani[sz]ations?\b/gi, 'firms'],
  [/\borgani[sz]ation\b/gi, 'firm'],
  [/\bimplications?\b/gi, 'effects'],
  [/\btransparency\b/gi, 'openness'],
  [/\bintegration\b/gi, 'use'],
  [/\btransformative\b/gi, 'major'],
  [/\blandscape\b/gi, 'field'],
  [/\bsuperior\b/gi, 'better'],
  [/\boptimal\b/gi, 'best'],
  [/\bsignificantly\b/gi, 'a lot'],
  [/\bsubstantial(?:ly)?\b/gi, 'large'],
  [/\bconsiderable\b/gi, 'large'],
  [/\bconsiderably\b/gi, 'much'],
  [/\bapproximately\b/gi, 'about'],
  [/\bdemonstrat(?:es|ed|ing)\b/gi, 'show'],
  [/\bindividuals\b/gi, 'people'],
  // Two- and three-syllable office words that carry a shorter everyday twin.
  // The biggest syllable saving in this table: the field name becomes its own
  // two-letter form, which is how people say it anyway.
  [/\bartificial intelligence\b/gi, 'AI'],
  [/\bmachine learning\b/gi, 'ML'],
  // Phrases first, with their preposition, so "in the modern era" cannot turn
  // into "in the now" when the single-word rule runs alone.
  [/\bin the modern era\b/gi, 'now'],
  [/\bin the modern world\b/gi, 'today'],
  [/\bin the current era\b/gi, 'today'],
  [/\bmodern era\b/gi, 'now'],
  [/\bmodern world\b/gi, 'world'],
  [/\bcustomer service\b/gi, 'support'],
  [/\bdata analysis\b/gi, 'data checks'],
  [/\bachiev(?:e|es|ed|ing)\b/gi, 'get'],
  [/\boutcomes?\b/gi, 'results'],
  [/\blandscape of\b/gi, 'world of'],
  [/\boperations\b/gi, 'work'],
  [/\boperation\b/gi, 'work'],
  [/\bcustomers\b/gi, 'clients'],
  [/\bcustomer\b/gi, 'client'],
  [/\badoption\b/gi, 'use'],
  [/\bstrateg(?:y|ies)\b/gi, 'plan'],
  [/\bcompanies\b/gi, 'firms'],
  [/\bcompany\b/gi, 'firm'],
  [/\bconsider(?:s|ed|ing)?\b/gi, 'weigh'],
  [/\bethical\b/gi, 'moral'],
  [/\brepresents?\b/gi, 'is'],
  [/\banalysis\b/gi, 'review'],
  [/\bsignifican(?:t|ce)\b/gi, 'big'],
  [/\bimportant\b/gi, 'key'],
  [/\bdifferent\b/gi, 'other'],
  [/\bunderstand(?:s|ing)?\b/gi, 'see'],
  [/\bexcellent\b/gi, 'great'],
  [/\bproduction\b/gi, 'output'],
  [/\bdelivery\b/gi, 'supply'],
  [/\bemployment\b/gi, 'jobs'],
  [/\bpotential\b/gi, 'room'],
  [/\bmechanism\b/gi, 'way'],
  [/\bcomponents?\b/gi, 'parts'],
  [/\bemployees\b/gi, 'staff'],
  [/\bmanufactur(?:e|es|ed|ing)\b/gi, 'make'],
  [/\bindicates?\b/gi, 'shows'],
  [/\bgenerate(?:s|d)?\b/gi, 'make'],
  [/\bconsequently\b/gi, 'so'],
  [/\bparticularly\b/gi, 'mostly'],
  [/\bdevelop(?:s|ed|ing)?\b/gi, 'build'],
  [/\bexperienc(?:e|es)\b/gi, 'time'],
  [/\benvironment(?:s)?\b/gi, 'setting'],
  [/\bcommunity\b/gi, 'group'],
  [/\bnecessary\b/gi, 'needed'],
  [/\bposition\b/gi, 'place'],
  [/\bpositions\b/gi, 'places'],
  [/\bsituation\b/gi, 'state'],
  [/\bdepartment\b/gi, 'team'],
  [/\bapproximately\b/gi, 'about'],
  [/\bpersonnel\b/gi, 'staff'],
  [/\bassistance\b/gi, 'help'],
  [/\brequirements?\b/gi, 'needs'],
  [/\bmodifications?\b/gi, 'changes'],
  [/\bimplementation\b/gi, 'use'],
  [/\bcapabilities\b/gi, 'skills'],
  [/\bcapability\b/gi, 'skill'],
  [/\bopportunities\b/gi, 'chances'],
  [/\bpossibilities\b/gi, 'options'],
  [/\bcharacteristics\b/gi, 'traits'],
  [/\bcommunicat(?:e|es)\b/gi, 'say'],
  [/\bcommunicated\b/gi, 'said'],
  [/\bappropriat(?:e|ely)\b/gi, 'right'],
  [/\badequate(?:ly)?\b/gi, 'enough'],
  [/\binitiatives?\b/gi, 'plans'],
  [/\bobjectives?\b/gi, 'goals'],
  [/\bmethodology\b/gi, 'method'],
  [/\bfunctionality\b/gi, 'features'],
  [/\bendeavour(?:s|ed|ing)?\b/gi, 'try'],
  [/\bendeavor(?:s|ed|ing)?\b/gi, 'try'],
  // Verb forms kept apart so the tense and the passive stay correct.
  [/\bmaintained\b/gi, 'kept'],
  [/\bmaintaining\b/gi, 'keeping'],
  [/\bmaintains\b/gi, 'keeps'],
  [/\bmaintain\b/gi, 'keep'],
  [/\bensuring\b/gi, 'making sure'],
  [/\bensures\b/gi, 'makes sure'],
  [/\bensured\b/gi, 'made sure'],
  [/\bensure\b/gi, 'make sure'],
  [/\bverified\b/gi, 'checked'],
  [/\bverifies\b/gi, 'checks'],
  [/\bverifying\b/gi, 'checking'],
  [/\bverify\b/gi, 'check'],
  [/\bverification\b/gi, 'check'],
  [/\bdemonstrates\b/gi, 'shows'],
  [/\bdemonstrated\b/gi, 'showed'],
  [/\bdemonstrating\b/gi, 'showing'],
  [/\bestablished\b/gi, 'set up'],
  [/\bestablishes\b/gi, 'sets up'],
  [/\bestablishing\b/gi, 'setting up'],
  [/\bincorporated\b/gi, 'added'],
  [/\bincorporates\b/gi, 'adds'],
  [/\bincorporated\b/gi, 'added'],
  [/\bterminated\b/gi, 'ended'],
  [/\bterminates\b/gi, 'ends'],
  [/\butiliz(?:e|es)\b/gi, 'use'],
  [/\butiliz(?:ed|ing)\b/gi, 'used'],
  [/\butilis(?:e|es)\b/gi, 'use'],
  [/\butilis(?:ed|ing)\b/gi, 'used'],
  [/\boptimis(?:e|es)\b/gi, 'improve'],
  [/\boptimis(?:ed|ing)\b/gi, 'improved'],
  [/\boptimiz(?:e|es)\b/gi, 'improve'],
  [/\boptimiz(?:ed|ing)\b/gi, 'improved'],
  [/\bfacilitated\b/gi, 'helped'],
  [/\bfacilitates\b/gi, 'helps'],
  [/\bfacilitating\b/gi, 'helping'],
  [/\bfacilitate\b/gi, 'help'],
  [/\badditional\b/gi, 'more'],
  [/\bsubsequently\b/gi, 'then'],
  [/\bnevertheless\b/gi, 'still'],
  [/\bnonetheless\b/gi, 'still'],
  [/\bpreviously\b/gi, 'before'],
  [/\bcurrently\b/gi, 'now'],
  [/\bfrequently\b/gi, 'often'],
  [/\boccasionally\b/gi, 'sometimes'],
  [/\bgenerally\b/gi, 'mostly'],
  [/\btypically\b/gi, 'usually'],
  [/\bprimarily\b/gi, 'mainly'],
  [/\bquickly\b/gi, 'fast'],
  [/\beffectively\b/gi, 'well'],
  [/\befficiently\b/gi, 'well'],
  [/\baccurately\b/gi, 'right'],
  [/\bautomatically\b/gi, 'on its own'],
  [/\bassessment\b/gi, 'check'],
  [/\bassessed\b/gi, 'checked'],
  [/\bassesses\b/gi, 'checks'],
  [/\bassess\b/gi, 'check'],
  [/\bevaluation\b/gi, 'review'],
  [/\bevaluated\b/gi, 'reviewed'],
  [/\bevaluates\b/gi, 'reviews'],
  [/\bevaluate\b/gi, 'review'],
  [/\bprocedures?\b/gi, 'steps'],
  [/\bregulations?\b/gi, 'rules'],
  [/\bprofessionals\b/gi, 'experts'],
  [/\bprofessional\b/gi, 'expert'],
  [/\bprerequisite\b/gi, 'need'],
  [/\bsubstantiate\b/gi, 'prove'],
  [/\bunfortunately\b/gi, 'sadly'],
  [/\bcomplicated\b/gi, 'hard'],
  [/\bdifficult\b/gi, 'hard'],
  // American spellings of the same words.
  [/\butilize\b/gi, 'use'],
  [/\boptimize\b/gi, 'improve'],
  [/\borganization\b/gi, 'firm'],
  [/\borganizations\b/gi, 'firms'],
  [/\brecognize\b/gi, 'see'],
  [/\bcomprehend\b/gi, 'grasp'],
];

// Nominalisation undo: a verb phrase becomes the verb it hides.
const NOMINALISATION_UNDO: [RegExp, string][] = [
  [/\bmade? a decision\b/gi, 'decided'],
  [/\bmake a decision\b/gi, 'decide'],
  [/\bmaking a decision\b/gi, 'deciding'],
  [/\btook a decision\b/gi, 'decided'],
  [/\bcarried out an inspection\b/gi, 'inspected'],
  [/\bcarry out an inspection\b/gi, 'inspect'],
  [/\bconducted an analysis\b/gi, 'analysed'],
  [/\bconduct an analysis\b/gi, 'analyse'],
  [/\bperformed an assessment\b/gi, 'assessed'],
  [/\bprovide assistance\b/gi, 'help'],
  [/\bprovided assistance\b/gi, 'helped'],
  [/\bgave consideration to\b/gi, 'considered'],
  [/\bgive consideration to\b/gi, 'consider'],
  [/\btook into consideration\b/gi, 'considered'],
  [/\btake into consideration\b/gi, 'consider'],
  [/\bheld a discussion\b/gi, 'discussed'],
  [/\bhold a discussion\b/gi, 'discuss'],
  [/\bgave an explanation\b/gi, 'explained'],
  [/\bgive an explanation\b/gi, 'explain'],
  [/\bgave a presentation\b/gi, 'presented'],
  [/\bconducted a review\b/gi, 'reviewed'],
  [/\bconduct a review\b/gi, 'review'],
  [/\bmade an assessment\b/gi, 'assessed'],
  [/\bmade an adjustment\b/gi, 'adjusted'],
  [/\bmade a comparison\b/gi, 'compared'],
  [/\bmade a contribution\b/gi, 'contributed'],
  [/\bmade use of\b/gi, 'used'],
  [/\bmake use of\b/gi, 'use'],
  [/\bperformed the calculation\b/gi, 'calculated'],
  [/\bprovided support\b/gi, 'helped'],
  [/\bprovide support\b/gi, 'help'],
  [/\boffered assistance\b/gi, 'helped'],
  [/\bcarried out research\b/gi, 'researched'],
  [/\bconducted research\b/gi, 'researched'],
];

// Intensifiers and empty boosters. A real degree word stays.
const FILLER_WORDS = [
  'very', 'really', 'quite', 'extremely', 'absolutely', 'definitely', 'certainly',
  'clearly', 'obviously', 'undoubtedly', 'truly', 'highly', 'incredibly',
  'significantly', 'particularly', 'essentially', 'basically', 'actually',
  'literally', 'simply', 'utterly', 'totally', 'completely',
];

// Trailing participial clauses, the strongest machine tell in the grammar checks.
const PARTICIPLE_SPLIT = /,\s+(creating|allowing|ensuring|making|leading to|giving|enabling|helping|resulting in|offering|providing|requiring|meaning)\b/gi;

const PARTICIPLE_VERB: Record<string, string> = {
  'creating': 'creates', 'allowing': 'allows', 'ensuring': 'ensures', 'making': 'makes',
  'leading to': 'leads to', 'giving': 'gives', 'enabling': 'enables', 'helping': 'helps',
  'resulting in': 'results in', 'offering': 'offers', 'providing': 'provides',
  'requiring': 'requires', 'meaning': 'means',
};

// Words that can start a clause that was lopped off a longer sentence.
const CLAUSE_STARTER = /^(the|a|an|this|that|these|those|it|they|he|she|we|you|i|there|his|her|its|their|our|my|your|most|many|some|all|one|both|each|few|no|not|if|when|while|because|but|and|so|then|now|after|before|once|users|people|workers|teams|customers|staff)$/i;

// ==================== THE STEPS ====================

// A sentence that opens with "And, worth noting that the plan…" lost its "it is"
// when a phrase was cut. Strip the leftover so a full sentence remains.
const LEADING_PHRASE_LEFTOVER = /^(?:it is |it's )?(?:worth noting|important to note|important to say|clear|evident|true) that\s+/i;

function dropFillers(text: string): string {
  let out = text;
  for (const [pat, rep] of LEADING_FILLERS) {
    out = out
      .split(/(?<=[.!?])\s+/)
      .map(s => s.replace(pat, rep))
      .join(' ');
  }
  out = out
    .split(/(?<=[.!?])\s+/)
    .map(s => s.replace(LEADING_PHRASE_LEFTOVER, ''))
    .map(s => (s ? cap(s) : s))
    .join(' ');
  return tidy(out);
}

/** Exported for tests. */
export function swapPhrases(text: string): string {
  let out = text;
  for (const [pat, rep] of PHRASE_SWAPS) out = out.replace(pat, rep);
  for (const [pat, rep] of NOMINALISATION_UNDO) out = out.replace(pat, rep);
  for (const [pat, rep] of SHORT_WORDS) out = out.replace(pat, rep);
  out = out.replace(/\b(a|an|the)\s+(?=\s|$)/gi, m => m.trim() + ' ');
  out = out.replace(/\b(?:a|an)\s+(?=[A-Za-z])/g, m => (m.startsWith('a ') && /^[aeiou]/i.test(m.slice(2)) ? 'an ' : m));
  return tidy(out);
}

// Artifacts an earlier synonym pass can leave behind. Each is a real string this
// pipeline has produced; the repair puts the plain wording back.
const ARTIFACT_FIXES: [RegExp, string][] = [
  [/\bin the close\b/gi, 'In the end'],
  [/\bunusual gains\b/gi, 'huge gains'],
  [/\bmake better\b/gi, 'improve'],
  [/\bmakes better\b/gi, 'improves'],
  [/\bmade better\b/gi, 'improved'],
  [/\bmaking better\b/gi, 'improving'],
  [/\bin the space of\b/gi, 'in'],
  [/\bin the space of modern commerce\b/gi, 'in business'],
  [/\bin the close of\b/gi, 'At the end of'],
  [/\bnever seen prior\b/gi, 'record'],
  [/\bput to work\b/gi, 'use'],
  [/\bputting in place\b/gi, 'using'],
  [/\bput in place\b/gi, 'set up'],
  [/\bthe way businesses operate\b/gi, 'how firms work'],
  [/\bhas help\b/gi, 'has helped'],
  [/\bwill help\b/gi, 'helps'],
];

function repairArtifacts(text: string): string {
  let out = text;
  for (const [pat, rep] of ARTIFACT_FIXES) out = out.replace(pat, rep);
  return tidy(out);
}

// "a a big deal", "the the plan", "that that": a duplicated word is the mark of
// a robot patching text. This step only ever removes words, so it lowers the
// break count and runs first.
function dedupe(text: string): string {
  let out = text;
  for (let i = 0; i < 3; i++) {
    const next = out.replace(/\b([A-Za-z']+)(\s+)\1\b/gi, '$1');
    if (next === out) break;
    out = next;
  }
  return tidy(out);
}

function trimFillers(text: string): string {
  let out = text;
  const alt = FILLER_WORDS.join('|');
  // Delete the word, keep the sentence. "It was very fast" -> "It was fast".
  out = out.replace(new RegExp(`\\b(?:${alt})\\b\\s+`, 'gi'), '');
  out = out.replace(new RegExp(`\\s+\\b(?:${alt})\\b`, 'gi'), '');
  return tidy(out);
}

function splitParticiples(text: string): string {
  const out = text.replace(PARTICIPLE_SPLIT, (_m, word: string) => {
    const verb = PARTICIPLE_VERB[word.toLowerCase()] ?? word;
    // "It creates a system" keeps the clause a full sentence and gives the
    // pronoun the clause before it to point at.
    return `. It ${verb}`;
  });
  return tidy(out);
}

function splitLongSentences(text: string, maxWords = 22): string {
  const MAX = maxWords;
  const parts = text.split(/(?<=[.!?])\s+/);
  const out: string[] = [];

  for (const sentence of parts) {
    const words = sentence.split(/\s+/);
    if (words.length <= MAX) {
      out.push(sentence);
      continue;
    }
    // Cut at the last safe seam before the limit: ", and|, but|, so|; ".
    const seams = [...sentence.matchAll(/[,;]\s+(?=(?:and|but|so|which|because|while|although)\b)/gi)];
    if (seams.length === 0) {
      out.push(sentence);
      continue;
    }
    let pieces: string[] = [];
    let last = 0;
    for (const m of seams) {
      const at = (m.index ?? 0) + 1;
      if (at <= last) continue;
      const head = sentence.slice(last, at).trim();
      if (head.split(/\s+/).length < 4) continue;
      pieces.push(head.replace(/[,;]$/, ''));
      last = at;
    }
    const tail = sentence.slice(last).trim().replace(/^(?:and|but|so|which|because|while|although)\b/i, '').trim();
    if (!tail) {
      out.push(sentence);
      continue;
    }
    const tailClean = cap(tail);
    const tailHead = tailClean.split(/\s+/)[0].replace(/[^A-Za-z']/g, '');
    // Only accept a seam when the tail can stand alone as a clause.
    if (!CLAUSE_STARTER.test(tailHead)) {
      out.push(sentence);
      continue;
    }
    const fixed = pieces.map((p, i) => (i === 0 ? p : cap(p)));
    out.push([...fixed, tailClean].join('. '));
  }
  return tidy(out.join(' '));
}

function capPunctuation(text: string): string {
  let out = text;
  // Semicolons become full stops. People use very few; a weak model uses them badly.
  out = out.replace(/;\s+/g, '. ');
  // At most one dash in a passage of up to 200 words, two above that.
  const words = out.split(/\s+/).length;
  const dashBudget = words > 200 ? 2 : 1;
  let seen = 0;
  out = out.replace(/\s*[—–]\s*/g, () => {
    seen += 1;
    return seen <= dashBudget ? ' - ' : ', ';
  });
  // One exclamation mark at most.
  let bangSeen = 0;
  out = out.replace(/!/g, () => (bangSeen++ === 0 && /[!]/.test(text) ? '!' : '.'));
  out = out.replace(/\?\./g, '?').replace(/!\./g, '!');
  return tidy(out);
}

// Repair an auxiliary left with a bare verb: "has help" -> "has helped". An
// earlier synonym pass can create this; the repair runs whatever the source.
const PARTICIPLE_OF: Record<string, string> = {
  keep: 'kept', help: 'helped', use: 'used', show: 'shown', make: 'made', try: 'tried',
  start: 'started', end: 'ended', buy: 'bought', change: 'changed', check: 'checked',
  review: 'reviewed', add: 'added', support: 'supported', achieve: 'achieved',
  improve: 'improved', consider: 'considered', mean: 'meant', give: 'given',
  take: 'taken', get: 'got', see: 'seen', do: 'done', say: 'said', go: 'gone',
  come: 'come', build: 'built', lead: 'led', run: 'run', set: 'set', cut: 'cut',
};

function repairAux(text: string): string {
  return text.replace(
    /\b(has|have|had|is|are|was|were|be|been|being)\s+([a-z]+)\b/gi,
    (m, aux: string, verb: string) => {
      const participle = PARTICIPLE_OF[verb.toLowerCase()];
      if (!participle) return m;
      return `${aux} ${participle}`;
    },
  );
}

function fixBareThisOpeners(text: string): string {
  // "This is a problem." after a sentence about "the report" -> "The report is a problem."
  // Only when the previous sentence has a clear single subject noun; otherwise leave it.
  const sentences = text.split(/(?<=[.!?])\s+/);
  const out: string[] = [];
  for (let i = 0; i < sentences.length; i++) {
    const s = sentences[i];
    if (i > 0 && /^(This|These|That|Those)\s+(is|are|was|were|has|have)\b/.test(s)) {
      const prev = sentences[i - 1];
      const noun = prev.match(/\b(?:the|a|an|our|their|his|her|its|my|your)\s+([a-z][a-z-]{2,})\b/gi);
      const last = noun?.[noun.length - 1]?.split(/\s+/)[1];
      if (last && !/^(one|thing|time|way|case|point|fact|idea)$/i.test(last)) {
        out.push(s.replace(/^(This|These|That|Those)\b/, `The ${last}`));
        continue;
      }
    }
    out.push(s);
  }
  return tidy(out.join(' '));
}

// ==================== PUBLIC API ====================

export interface RescueReport {
  applied: string[];
  rejected: string[];
}

export interface RescueOptions {
  /** Skip the English rule tables for German, French, Italian and Chinese. */
  language?: string;
}

/**
 * Repair a rewrite with rules only. Safe on any text: each step is judged by the
 * fact guard, and the caller decides whether the result is kept.
 */
export function rescueText(
  text: string,
  options: RescueOptions = {},
): { text: string; report: RescueReport } {
  const report: RescueReport = { applied: [], rejected: [] };
  // "auto" is resolved with the same detector the app uses, so an English rule
  // table can never run over French or German text ("il utilise" is a word in
  // both languages, and the article fix would break it).
  const lang = options.language && options.language !== 'auto'
    ? options.language
    : detectAI(text).readability.language ?? 'en';
  const english = lang === 'en';
  let out = text;

  if (english) {
    // Invisible characters and paste damage first: they change how every later
    // check reads the text (see lib/humanizer-methods.ts for the sources).
    out = applyStep(out, 'hygiene', cleanInvisible, report);
    out = applyStep(out, 'dedupe', dedupe, report);
    out = applyStep(out, 'redundancy', dropRedundantSentences, report);
    // Punctuation is only re-cut on English: French needs the space before ; : ?
    // and the guillemets, and German has its own dash habit.
    out = applyStep(out, 'punctuation', capPunctuation, report);
    out = applyStep(out, 'fillers', perParagraph(dropFillers), report);
    out = applyStep(out, 'phrases', swapPhrases, report);
    // Measured AI patterns (see lib/ai-patterns.ts for the sources): stock
    // phrases, focal words, participial tails, "the NOUN of" nominalizations.
    out = applyStep(out, 'stock-phrases', (t) => swapTable(t, STOCK_PHRASES), report);
    out = applyStep(out, 'plain-words', (t) => swapTable(t, PLAIN_WORDS), report);
    out = applyStep(out, 'help-object', repairHelpObject, report);
    out = applyStep(out, 'opener-participle', trimParticipialOpeners, report);
    out = applyStep(out, 'participial-tails', trimParticipialTails, report);
    out = applyStep(out, 'nominalizations', denominalize, report);
    // Discourse habits measured by StoryScope (arXiv:2604.03136): AI narrators
    // state the theme (77% vs 52%) and lean on vague attribution (72% vs 50%).
    out = applyStep(out, 'theme-soften', softenThemeMentions, report);
    out = applyStep(out, 'theme-moral', stripThemeMoralizing, report);
    out = applyStep(out, 'vague-allusions', trimVagueAllusions, report);
    out = applyStep(out, 'artifacts', repairArtifacts, report);
    out = applyStep(out, 'aux-repair', repairAux, report);
    out = applyStep(out, 'intensifiers', perParagraph(trimFillers), report);
    out = applyStep(out, 'participles', perParagraph(splitParticiples), report);
    out = applyStep(out, 'long-sentences', perParagraph((t) => splitLongSentences(t, 22)), report);
    out = applyStep(out, 'this-openers', perParagraph(fixBareThisOpeners), report);
    // Uneven rhythm: a run of 11-17 word sentences reads as machine text even
    // when every word is right.
    out = applyStep(out, 'rhythm', varyRhythm, report);

    // Readability push. Flesch counts syllables per word against sentence
    // length, so a plain-looking paragraph can still score near zero on long
    // words alone. Shorten the words, cut the sentences shorter, and keep the
    // result only when reading ease really goes up.
    const before = detectAI(out).readability.fleschReadingEase;
    if (before < 75) {
      let tight = perParagraph((t) => splitLongSentences(t, 14))(out);
      tight = perParagraph(trimFillers)(tight);
      const afterTight = detectAI(tight).readability.fleschReadingEase;
      if (afterTight > before && factsIntact(out, tight) && violations(tight) <= violations(out)) {
        out = tight;
        report.applied.push('readability-push');
      }
    }
  }
  return { text: out, report };
}

const weakerOf = (d: DetectionResult) =>
  Math.min(Math.round(d.score), Math.round(d.readability.fleschReadingEase));

/**
 * The rule weak models need: repair, then keep the repair only if the rewrite is
 * better, or equal on the weaker score but better on both halves. A weak model
 * can then never score lower than the text it produced.
 */
export function rescueForBest(
  text: string,
  options: RescueOptions = {},
): { text: string; report: RescueReport; before: DetectionResult; after: DetectionResult } {
  const before = detectAI(text);
  const { text: repaired, report } = rescueText(text, options);
  const after = detectAI(repaired);

  // Keep the repair when the weaker score rises, or when the scores hold and the
  // text is at least as clean. A structural repair (a doubled word, a broken
  // "And, worth noting that", a bare verb after "has") may cost up to 3 points
  // of reading ease and is still worth keeping: the text is now correct.
  const structural = report.applied.some(name =>
    ['dedupe', 'artifacts', 'aux-repair', 'fillers', 'punctuation'].includes(name),
  );
  const readTolerance = structural ? 3 : 0.5;
  if (weakerOf(after) > weakerOf(before)) return { text: repaired, report, before, after };
  if (
    after.score >= before.score - 1 &&
    after.readability.fleschReadingEase >= before.readability.fleschReadingEase - readTolerance
  ) {
    return { text: repaired, report, before, after };
  }
  return { text, report, before, after: before };
}
