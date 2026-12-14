# AI-Pattern Engine — research notes and design

Date: 2026-12-14. Source: a five-minute research pass over detection studies, then the implementation in
`lib/human-pattern-engine.ts`.

## 1. How AI text is detected (what the evidence supports)

Detection is a family of methods, not one test. Four kinds matter:

| Method | Idea | Evidence |
|---|---|---|
| Perplexity / burstiness | A model is less surprised by machine text; machine text varies less in sentence length | GPTZero says it uses these ([link](https://gptzero.me/news/perplexity-and-burstiness-what-is-it)); the RAID benchmark shows scores swing with model and decoding ([RAID](https://aclanthology.org/2024.acl-long.674/)) |
| Token probability / curvature | DetectGPT compares the text's log-probability with lightly rewritten copies | 0.95 AUROC in its own setup, 0.81 for the best zero-shot baseline ([DetectGPT](https://proceedings.mlr.press/v202/mitchell23a)); Fast-DetectGPT 0.9887 AUROC ([link](https://proceedings.iclr.cc/paper_files/paper/2024/file/6b8c6f846c3575e1d1ad496abea28826-Paper-Conference.pdf)) |
| Trained classifier | RoBERTa, GPTZero, Originality, Pangram learn surface patterns | A GPT-2-trained RoBERTa detector held >95% on GPT-2 domains but rarely passed 60% on other models ([RAID](https://aclanthology.org/2024.acl-long.674/)) |
| Watermark | The generator biases a keyed token list | Works only when the generator inserted it; five rounds of paraphrase cut detection from 99.3% to 9.7% ([Sadasivan et al.](https://arxiv.org/html/2303.11156v3)) |

What this means for a humanizer: no single stylistic cue is a reliable lever. A 2026 matched-pair
replication found sentence-length burstiness at **AUROC 0.521** (chance), and passive voice at 0.601
([measurement](https://opace.agency/tools/ai/content-verification-integrity/research/ai-writing-myths-measured)).
The strongest documented lever is **whole-text rewriting with a detector in the loop**.

Humanizer effect, measured: at a 5% false-positive rate, GPTZero's true-positive rate fell from
**99.73% on unedited AI text to 60.04%** after humanization; Binoculars fell from 94.15% to 28.23%
([DAMAGE, GenAIDetect 2025](https://aclanthology.org/2025.genaidetect-1.9/)).

## 2. How words and sentences are changed (what works)

| Method | Result |
|---|---|
| DIPPER paraphrase (controls lexical and order diversity) | Cut DetectGPT accuracy from 70.3% to 4.6% at a 1% FPR, with little meaning change ([NeurIPS 2023](https://proceedings.neurips.cc/paper_files/paper/2023/file/575c450013d0e99e4b0ecf82bd1afaa4-Paper-Conference.pdf)) |
| Best-of-N candidate selection with a detector | Watermark detection fell from 99.8% to 4.0% ([Sadasivan](https://arxiv.org/html/2303.11156v3)); TempParaphraser: 21.4% detection with N=1 vs 13.6% with N=7 ([EMNLP 2025](https://aclanthology.org/2025.emnlp-main.1607/)) |
| Back-translation | Weak: 92.2% average detection vs 96.1% for the original ([same paper](https://aclanthology.org/2025.emnlp-main.1607/)) |
| Small edits (1% of words) | Enough to flip a detector on some texts: GLTR flags 26.85% of documents after a 1% polish ([ACL Findings 2025](https://aclanthology.org/2025.findings-acl.1303.pdf)) |

DAMAGE audited 19 tools. Its best tier made restrained, fluent edits. Lower tiers produced awkward
synonyms, errors and meaning changes — the pattern this engine's guards are built to stop.

**No controlled study isolates a single edit** (splitting, opener variation, contraction,
de-nominalisation, punctuation) and measures its score effect across detectors. So the engine does not
trust one edit. It tries edits and keeps only the ones that raise a measured score.

## 3. Human baselines the engine measures against

Per 1,000 words, from Reinhart et al., PNAS 2025 ([link](https://www.pnas.org/doi/10.1073/pnas.2422455122)):

| Feature | Human | GPT-4o |
|---|---|---|
| Nominalisations | 14.6 | 214% of human (d = 1.23) |
| Present participial clauses | 1.7 | 527% (d = 1.38) |
| "That" clauses as subject | 2.1 | 263% |
| Phrasal coordination | 6.1 | 194% |
| Agentless passive | 7.8 | 51–53% — **lower** than human |
| Contractions | 18.1 | 60% |

Two of these matter more than the rest for the engine:

- **Em dash**: 3.2 per 1,000 in human essays vs 12.5 for GPT-4o, called "the single most
  discriminating feature" in one corpus ([StyGenAI 2026](https://aclanthology.org/2026.stygenai-1.5.pdf)).
- **Sentence-length spread**: CV 0.449 human vs 0.376 machine over 60,779 paired texts
  ([paired corpus](https://textpulse.ai/research/ai-burstiness-sentence-length)). Weak as a
  discriminator on its own, kept as a secondary term.

Counter-intuitive findings that changed the design:

- Do **not** force opener variety. Humans repeat a sentence opener on 7.2 of 100 transitions; machine
  rewrites do it on 2.7 ([measured](https://textpulse.ai/research/textpulse-style-fingerprints-2026.pdf)).
- Do **not** force active voice. GPT-class output already uses fewer agentless passives than humans.

## 3b. Tone and naturalness (second research pass)

Tone is measured with Hyland's stance model. In a 30-text academic corpus (108k human tokens vs 90
GenAI texts), humans **hedge 9.34 vs 7.03** and **boost 4.82 vs 2.19** per 1,000 words
([ScienceDirect](https://www.sciencedirect.com/science/article/pii/S147515852500030X)). Self-mention is
the largest single gap in learner-essay data: median **29.0 vs 0 per 1,000 words**
([AJAL](https://caes.hku.hk/ajal/index.php/ajal/article/download/1554/780/4751)). So the engine
**rewards** a hedge and a booster. It does not strip them.

Machine tone also shows in **frame markers** — "in this article", "this essay will explore" — at
**14.55 vs 1.19 per 10,000 words**, and in goal announcements at 7.82 vs 0.89
([Tandfonline 2026](https://www.tandfonline.com/doi/full/10.1080/23311983.2026.2717067)). Those are
removed outright.

Naturalness comes from the plain-language tradition, where the evidence is strongest for one edit:
**nominalisation back to a verb**. Federal guidelines list "hidden verbs" (a light verb plus a noun:
*make a decision*, *conduct an analysis of*, *provide assistance to*) as the defect to collapse into the
verb ([plainlanguage.gov](https://www.plainlanguage.gov/guidelines/words/avoid-hidden-verbs)). Measured
effects: active prose reads **7% faster than passive and 9% faster than nominal**; nominalisations are
read significantly longer in an eye-tracking corpus; rewriting nominal to verbal raised paraphrase
accuracy **45%** in jury instructions
([review with tables](https://scholarship.law.marquette.edu/cgi/viewcontent.cgi?article=1716&context=facpub)).

Expletives ("there is a need to") and officialese ("prior to", "at this point in time") come from the
same guides. Their evidence is editorial, not experimental, so they are scored lower than the
nominalisation term.

## 4. What the engine does

`lib/human-pattern-engine.ts` exports `removeAIPatterns(text, options)`.

1. **Measure** the text: AI-phrase density, nominalisation, participial clauses, that-clauses, phrasal
   coordination, contractions, em dashes, comma rate, sentence-length CV, long and tiny sentences.
   Each rate is compared with the human baseline above, and the excess becomes a 0–100 penalty.
2. **Build one candidate per edit**: stock-phrase removal, de-nominalisation, participial-tail repair,
   long-sentence split, booster removal, dash trimming, contractions.
3. **Vet** each candidate with a fact guard (no number, name or link may vanish) and two grammar
   guards (no broken article or doubled word; no lowercase sentence start, no sentence opening with a
   subordinate word, no fragment left by a split).
4. **Score** the survivors: `0.6 × detector human score + 0.25 × Flesch + 0.15 × (100 − penalty)`.
5. **Keep** the single best candidate only when the combined score rises by at least 0.4, then repeat,
   up to 12 steps.

It never returns text that scores worse than its input, so a clean text is left untouched.

Measured on an AI-style test paragraph (nominalisations, stock phrases, em dashes, one 60-word sentence):

| | Detector | Flesch | Pattern score | Combined |
|---|---|---|---|---|
| Before | 59 | 20.3 | 33 | 45.4 |
| After | 70 | 28.2 | 45 | 55.8 |

Tone and naturalness pass, run on a stiff policy paragraph (frame markers, hidden verbs, officialese,
expletives):

| | Detector | Flesch | Pattern | Combined |
|---|---|---|---|---|
| Before | 81 | 60.5 | 0 | 56.7 |
| After | 80 | 69.9 | 78 | 77.5 |

Penalty fell 100 -> 22, hidden verbs 81 -> 0 per 1,000 and officialese 35 -> 0 per 1,000. Six steps kept:
stock phrases, frame markers, officialese, hidden verbs, de-nominalisation, contractions. The CD text
still made 0 steps.

Steps kept: stock-phrases, contractions, trim-dashes. On the human-written CD text the engine made
**0 steps** and returned the text unchanged.

Limit worth stating: the detector here is the app's local structural model. The published detector
results above come from GPTZero, Pangram, Binoculars and similar; a local score is evidence about the
text, not proof that a commercial detector will agree.
