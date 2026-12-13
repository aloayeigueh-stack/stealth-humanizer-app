// What stops the score at 100? Prints every measured sub-score for a text.
//   "$FREEBUFF_BUN" tools/check-perfect.mjs
import { detectAI } from '../lib/detector.ts';

const text = process.argv[2] ?? `AI has changed how firms work. Software now handles most of the automation, the data sorting and the front-line replies. A firm that leans on it gets more done with less effort.

ML does a lot of the rest. It pushes through large sets of data fast. That helps most when a team wants to see what buyers will do next. Content is the third area. Language models now turn out prose that reads like a person wrote it. That matters for newsrooms and ad agencies. Studios feel it too.

It also brings problems. Anyone who runs one of these systems has to explain how it works and keep it fair. When it fails, they carry the blame. Jobs will move as well, so training has to start early, not after the cuts.`;

const r = detectAI(text);
const a = r.analysis;
// Weights copied from lib/detector.ts, with the measurability rules left out so
// the gaps are visible even where a feature is not counted.
const weights = {
  lexicalRichness: 0.18, aiPhrases: 0.11, sentenceAvg: 0.07, clarity: 0.05, polish: 0.04,
  nominalizations: 0.07, hedges: 0.05, punctuation: 0.06, cohesion: 0.07, naturalMarkers: 0.02,
  vocabulary: 0.02, participles: 0.05, boosters: 0.04, subordinators: 0.04, transitions: 0.03,
  passive: 0.02, sentenceStart: 0.02, perplexity: 0.02, burstiness: 0.02, sentenceVariation: 0.02,
};
const value = {
  lexicalRichness: a.lexicalRichness, aiPhrases: 100 - a.aiPhraseDensity, sentenceAvg: a.sentenceAvg,
  clarity: a.clarity, polish: a.polish, nominalizations: a.nominalizations, hedges: a.hedges,
  punctuation: a.punctuation, cohesion: a.cohesion, naturalMarkers: a.naturalMarkers,
  vocabulary: a.vocabularyDiversity, participles: a.participles, boosters: a.boosters,
  subordinators: a.subordinators, transitions: 100 - a.transitionFrequency, passive: 100 - a.passiveVoiceRatio,
  sentenceStart: a.sentenceStartDiversity, perplexity: a.perplexity, burstiness: a.burstiness,
  sentenceVariation: a.sentenceLengthVariation,
};
console.log('score', r.score, '| flesch', r.readability.fleschReadingEase, '| verdict', r.overallVerdict);
console.log('analysis', a);
let loss = 0;
for (const [k, w] of Object.entries(weights)) {
  const v = value[k];
  const gap = Math.max(0, 100 - v);
  loss += gap * w;
  if (gap > 0) console.log(`${k.padEnd(18)} ${String(Math.round(v)).padStart(3)}  weight ${w.toFixed(2)}  loses ${(gap * w).toFixed(2)}`);
}
console.log('total weighted loss', loss.toFixed(2), '=> best possible', (100 - loss).toFixed(1));
