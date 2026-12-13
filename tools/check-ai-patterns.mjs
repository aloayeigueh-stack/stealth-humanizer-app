// Quick check for lib/ai-patterns.ts. Run with:
//   "$FREEBUFF_BUN" --bun node_modules/next/dist/bin/next lint  (no)
//   "$FREEBUFF_BUN" tools/check-ai-patterns.mjs
import { readFileSync } from 'node:fs';
import { rescueAiPatterns, measureAiPatterns } from '../lib/ai-patterns.ts';

const sample = `Artificial intelligence has revolutionized the way businesses operate in the modern era. The implementation of AI technologies has facilitated unprecedented advancements in automation, data analysis, and customer service. Organizations that utilize artificial intelligence are able to optimize their operations and achieve superior outcomes.

Furthermore, the utilization of machine learning algorithms has enabled companies to process vast quantities of data with remarkable efficiency. This capability has proven to be particularly beneficial in the realm of predictive analytics, wherein organizations can anticipate market trends and consumer behavior with considerable accuracy.

In addition to these advantages, artificial intelligence has demonstrated significant potential in the domain of content creation. Natural language processing technologies have evolved to the extent that they are capable of generating human-like text that is virtually indistinguishable from content authored by human writers, showcasing the intricate tapestry of modern media.

It is important to note that the integration of AI systems requires careful consideration of ethical implications. Organizations must ensure that their AI implementations are transparent, fair, and accountable, underscoring the need for robust governance.`;

const before = measureAiPatterns(sample);
const { text } = rescueAiPatterns(sample);
const after = measureAiPatterns(text);
console.log('BEFORE', before);
console.log('AFTER ', after);
console.log('\n--- text ---\n' + text);
