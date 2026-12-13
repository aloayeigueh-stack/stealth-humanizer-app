// Check the StoryScope discourse rules. Run with:
//   "$FREEBUFF_BUN" tools/check-story.mjs
import { rescueAiPatterns } from '../lib/ai-patterns.ts';
import { measureNarrativeDiversity, measureStoryPatterns, stripThemeMoralizing, trimVagueAllusions } from '../lib/story-scope.ts';
import { rescueText } from '../lib/rescue.ts';

const story = `Mara had carried her brother's notebook for eleven years. She found it in the attic the week the house was sold, and she did not open it until the train was already past Worcester.

Years earlier, the two of them had rowed out to the island with a thermos and no plan. He wrote in the boat while she counted birds. A well-known author once said that grief is love with nowhere to go, and Mara had always disliked the line.

Her heart pounded as she turned the first page. Her breath caught. Her stomach dropped when she saw her own name.

As the train slowed, Mara understood that the notebook was never about him. In the end, the story is really about the cost of keeping a promise. The lesson is that we cannot carry another person's voice for them. It serves as a reminder that love is mostly attention.

She put the notebook back in her bag and got off at the wrong stop.`;

const before = measureStoryPatterns(story);
const strip = trimVagueAllusions(stripThemeMoralizing(story));
const after = measureStoryPatterns(strip);
console.log('BEFORE', before);
console.log('AFTER ', after);
console.log('\n--- stripped ---\n' + strip);

const r = rescueText(story);
console.log('\napplied:', r.report.applied.join(', '));
console.log('rejected:', r.report.rejected.join(', ') || '(none)');
console.log('\n--- full rescue ---\n' + r.text);

// The plain word file must not crash on narrative text either.
const ap = rescueAiPatterns(story);
console.log('\nai-patterns changed:', ap.changed);

// Rarity stand-in: opener variety, paragraph spread, repeated trigrams.
console.log('\ndiversity (source):', measureNarrativeDiversity(story));
console.log('diversity (repaired):', measureNarrativeDiversity(r.text));
