// Full repair pass on an AI-sounding sample. Run with:
//   "$FREEBUFF_BUN" tools/check-rescue.mjs
import { rescueForBest } from '../lib/rescue.ts';
import { measureAiPatterns } from '../lib/ai-patterns.ts';

const raw = `In today's fast-paced world, artificial intelligence has revolutionized the way businesses operate. The implementation of AI technologies has facilitated unprecedented advancements in automation, data analysis, and customer service. Organizations that utilize artificial intelligence are able to optimize their operations.

Furthermore, the utilization of machine learning algorithms has enabled companies to process vast quantities of data with remarkable efficiency, showcasing the intricate tapestry of predictive analytics. This capability has proven to be particularly beneficial in the realm of forecasting.

It is important to note that the integration of AI systems requires careful consideration of ethical implications, underscoring the need for robust governance. Ultimately, organizations must ensure that their AI implementations are transparent, fair, and accountable.`;

const { text, report, before, after } = rescueForBest(raw);
console.log('applied:', report.applied.join(', ') || '(none)');
console.log('rejected:', report.rejected.join(', ') || '(none)');
console.log('score', Math.round(before.score), '->', Math.round(after.score));
console.log('flesch', before.readability.fleschReadingEase.toFixed(1), '->', after.readability.fleschReadingEase.toFixed(1));
console.log('patterns before', measureAiPatterns(raw));
console.log('patterns after ', measureAiPatterns(text));
console.log('\n--- text ---\n' + text);
