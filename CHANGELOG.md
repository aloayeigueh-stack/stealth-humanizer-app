# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and
this project follows [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Fixed — the layers now agree on one humanized answer

A full pass over every endpoint found three places where one layer fought another:

- **Fidelity called a good rewrite "drift".** A 55-word rewrite scored 55 and listed four warnings
  while every fact was intact. The score now weighs facts over wording (entity 0.14, number 0.12,
  negation 0.08, n-gram overlap 0.22/0.10), and the verdict reads `preserved` when every fact holds.
- **Numbers written as words counted as lost.** "2 accounts" -> "two accounts" read as a lost number;
  number words now map to digits.
- **Negation was a tally.** "Neither could explain" for "they could not explain" read as an inverted
  meaning; the check now compares direction, not count.
- **Entity check fused two sentences.** The name pattern used `\s+`, so a paragraph break produced an
  entity like "Nothing.\n\nTwo". It now uses spaces and tabs only, and a lowercased common noun
  ("the App" -> "the app") counts as kept.
- **Grammar routine ate the paragraphs.** The repeated-space rule used `\s{2,}`, so it flagged and
  collapsed the blank line between paragraphs. It now matches spaces and tabs only.

End-to-end run after the fix: `/api/humanize` 200, `finalScore` 93, 4 passes, 102 words, fidelity
`preserved` (65, 0 warnings), `/api/detect` 19% -> 7% AI, `/api/model-score` 85, `/api/grammar` 0
issues with all 4 paragraphs kept.

### Improved — tone and naturalness in the pattern engine

Second research pass on tone and naturalisation, then four new measured terms and four new edit
operations in `lib/human-pattern-engine.ts`:

- **Tone:** frame markers ("in this article", "this essay will explore") are measured and removed.
  Hedges (human 9.34 vs 7.03 per 1,000) and boosters (4.82 vs 2.19) are now scored as a **human
  signal** — the engine no longer treats them as a defect. That reverses the old cut-the-boosters rule.
- **Naturalness:** hidden verbs ("make a decision" -> "decide", "conduct an analysis of" -> "study",
  "provide assistance to" -> "help"), officialese ("prior to" -> "before", "at this point in time" ->
  "now") and expletives ("there is a need to" -> "you need to") are measured and collapsed into the
  verb, the edit with the strongest plain-language evidence (active prose reads 7-9% faster; nominal
  to verbal raised paraphrase accuracy 45%).
- The pattern term now carries tone and naturalness, so the composite is 0.55 detector + 0.2 Flesch +
  0.25 pattern.
- Two new grammar guards stop the edits from leaving "you need adjust" or a bare imperative.

Measured on a stiff policy paragraph: combined 56.7 -> 77.5, detector 81 -> 80, Flesch 60.5 -> 69.9,
pattern 0 -> 78, penalty 100 -> 22. Hidden verbs 81 -> 0 per 1,000. CD text: 0 steps, unchanged.

### Added — the AI-pattern engine, a measured core function

`lib/human-pattern-engine.ts` exports `removeAIPatterns(text)`. It is not a rule list. It measures the
 text against the published human-writing rates, builds one candidate per edit, vets each candidate
with a fact guard and two grammar guards, scores it on detector + readability + pattern distance, and
keeps the best candidate only when the combined score rises. It repeats up to 12 steps and never
returns text that scores worse than its input.

Baselines and edits come from the research summarized in `AI-PATTERN-ENGINE.md`: Reinhart et al. PNAS
2025 rates (nominalisation 14.6/1k, participial clauses 1.7/1k, contractions 18.1/1k), the em-dash gap
(3.2 human vs 12.5 GPT-4o), the paired sentence-length corpus, and the DAMAGE / DIPPER / best-of-N
results. The route calls it as the last stage, before the final detector reading.

Measured on an AI-style test paragraph: combined 45.4 -> 55.8 (detector 59 -> 70, Flesch 20.3 -> 28.2,
pattern 33 -> 45), three steps kept. On the human-written CD text: 0 steps, text unchanged.

### Changed — the app spends the time a perfect rewrite needs

Every early cut-off is raised, so a slow model or a longer push loop is no
longer stopped before it finishes:

- Model call timeout: 45 s -> **15 min** (`lib/providers.ts`, `fetchWithRetry`).
- Route budget: `maxDuration` 120 -> **3600** s (`app/api/humanize/route.ts`).
- Score-push loop: 8 -> **40 passes**, and it stops only after **3 flat passes
  in a row**, so one unlucky pass no longer ends the run.
- Browser bound: 170 s -> **60 min** (`components/Humanizer.tsx`).
- Agent bridge wait: 40 s -> **15 min** (`.tools/agent-model/server.mjs`,
  `AGENT_MODEL_WAIT_MS`).
- Settings copy now says the app waits up to 15 minutes and keeps asking until
  the text reaches the score (`components/Settings.tsx`).

Time is spent on work that raises the score: a pass is kept only when the weaker
of the two scores rises, so more passes cost time, not quality.

### Changed — rewrite freedom, and the rules that blocked it

The app must be able to change the ideas and rewrite the text until no AI
pattern is left. Several prompt rules stopped that, so they are rewritten:

- **Core rewrite rule:** "Do NOT completely change the tone, structure, or
  original meaning", "PRESERVE MEANING EXACTLY" and "Every idea in the original
  must appear" became one rule: ideas, order, emphasis, structure and tone are
  free; names, numbers, dates and what happened must stay true. The one hard
  line is inventing a fact.
- **Pronouns:** "Do NOT add pronouns / never add I, we, us" became "keep the
  source's first person as first person; never turn 'I' into 'the writer';
  do not add a new we/you the source does not use." The old rule contradicted
  the first-person output the app is meant to keep.
- **Paragraphs:** "preserve paragraph breaks exactly" and "every paragraph from
  the input must have a corresponding paragraph" became "lay out the paragraphs
  for the reader; merge or split them freely."
- **Register:** "maintain the original tone and formality" became "keep the
  register the reader needs; change the tone when a plainer tone reads human."
- **Rehumanize prompt:** "keep the SAME meaning / do not add or drop" opens up
  to idea and order change inside a sentence; the one-sentence-in, one-sentence-
  out contract stays, because the caller puts each line back in place.
- **Completeness check** now asks for zero AI patterns (stock phrases, repeated
  sentence shapes, flat rhythm, zombie nouns, three-clause chains), not for a
  sentence-for-sentence copy.
- **Route:** the local agent now takes part in the score-push loop, with the
  deterministic layers still off, so a remaining AI pattern can be removed by a
  rewrite rather than by a blind word swap. The rewrite guard bounds drop to
  0.2 lexical overlap and 0.45–1.9 length ratio, so a real restructure is not
  reverted.

### Fixed — empty answers, and post-processing damage on the local agent

Two faults made `/api/humanize` give a wrong result on the local agent.

1. **Empty success.** The agent bridge returns 200 with empty content when the
   answer file it watches exists but is not written yet (a writer that redirects
   creates the file first). The route passed that empty string to the response:
   `success: true`, `wordCount.output: 0`, blank panel. The route now returns
   502 `empty_model_output`, and `.tools/agent-model/server.mjs` waits for a
   non-empty file instead of returning it.
2. **Mangled text.** The deterministic layers were built for weak model output.
   On the CD/funds text they wrote "an set up ACH link" for "an established ACH
   link" and "should obvious overnight" for "should clear overnight". The local
   agent (`model: local` or `lm-studio`) now counts as a finished engine, like
   Rudra and Pro Academic: its text is kept as written, and only the detector
   scores it. `lib/prompts.ts` now states the bracket-aside rule directly, since
   the deterministic aside step no longer runs on the agent's text.

### Added — safe bracket aside in the deterministic layer

`addSafeAside()` in `lib/postprocess.ts` wraps one subordinate clause that is
already in the sentence in parentheses, so the text carries the bracket-aside
signal without adding a word. Meaning cannot change: no word is inserted, and
"words before / words after" is equal. Rate follows the prompt rule — one aside
per 300 words, two at most — and the step is skipped when the text already has a
parenthesis, when the text is under 60 words, and in the academic and technical
registers. It runs from `postprocess()` and `stealthPostprocess()`, so the
`aggressive` and `ninja` intensities apply it; `light` and `medium` do not.
The old stock aside ("(if you think about it)") stays removed: it invented words
and opinion, which this transform does not.

### Fixed — security hardening sweep (training scripts + server runtime)

Static security review flagged defense gaps in the training utilities and
server runtime; all addressed with behavior-preserving hardening:

- Outbound calls in `training/` scripts (compare_suite, gen_pairs, mine_raid)
  validate scheme and target host (https/http only; loopback, private, and
  reserved addresses refused) before every request.
- CLI output paths (`benchmark.py --out`, `extract_q1_vocabulary.py`,
  `compare_suite.py`, `nginx_add_cors.py`, Kaggle kernels) resolve through
  `pathlib` containment checks — traversal components are rejected.
- `build_hc3.py` installs missing deps via `subprocess.run` (argv array)
  instead of `os.system` (breaks on paths with spaces, injection-prone).
- CLI-runner executables (`claude`/`codex`) resolve only through a fixed
  literal allowlist; environment overrides can no longer supply arbitrary
  binary paths. `runCli` additionally rejects metacharacter-carrying values
  at spawn time.
- `lib/style-model.ts` no longer fetches from an environment-provided base
  URL — browser loads use `window.location.origin`, server loads use the
  existing filesystem strategies.

### Fixed — humanization quality regression (blind rewrite cascade)

The rewrite-guarantee added on 2026-11-02/05 fixed verbatim-echo outputs by
force, and the force broke the prose. All of the following are repaired:

- Literal replacement-group tokens could leak into output ("examine$1",
  "As a branch of $2, $1 focuses on") — one scrubber pattern referenced a
  capture group that did not exist, and the offline phrase engine passed
  replacements as callbacks, which never interpolate `$1`/`$2`.
- Nominalization rewrites ignored sentence position and following verbs:
  "benefit from the implementation of AI" became "benefit from implementing
  of AI", and "The implementation of X has enabled Y" was remapped to
  "Deploying X accelerates", inventing a different claim.
- Contractions were injected unconditionally, so academic and technical text
  came back with "can't", "it's", and "I'm" mid-paragraph.
- A last-resort random synonym swap replaced arbitrary words, producing
  2010-era article-spinner prose.

New guardrails: shared `lib/humanize-transforms.ts` engine — position-aware,
verb-preserving nominalization rewrites; register-aware contractions
(academic/technical never receive them); a mechanical-grammar gate
(`sentenceLooksBroken`) that vetoes any candidate with doubled prepositions,
bare gerund+"of", literal `$N` tokens, or unbalanced brackets; number-multiset
preservation gating for translation pivots; and a bounded adverb-only
variation as the non-identity fallback. The translation pivot is a two-hop
round trip (en→de→en, then en→es→en) with per-paragraph acceptance gating;
failed paragraphs fall back to the deterministic pass instead of the cascade.
The inversion tier bypasses the corpus/synonym post-processing layers again,
and the humanize route's non-zero guard uses the grammar-gated pass.

### Changed — current models for every provider

Model lists and defaults now point at models that exist as of October 2026
(checked against each provider's docs or public model list). Retired IDs that
returned 404s are gone: Gemini 2.0, Cerebras Llama 3.1, DeepInfra/NVIDIA Llama 3,
Groq Compound, Mistral Nemo, Cohere `command-light`, the old Cloudflare Llama 3
models, and Fireworks' placeholder `default`.

New defaults: OpenAI `gpt-6-luna`, Claude `claude-sonnet-5-5` (Opus 5.5 stays
available in the list; the default rewrite model shouldn't be the flagship),
Gemini `gemini-3.5-flash-lite`, Mistral `mistral-small-latest`,
Together/OpenRouter DeepSeek V4.1 Flash, Cerebras `qwen-3.8-27b`, Z.ai
`glm-5.3-flash`, Codex CLI `gpt-6.1-sol` (GPT-5.5 left Codex for ChatGPT
sign-in on 2026-10-14).

### Fixed

- OpenAI GPT-5/6 and o-series: send `max_completion_tokens` and the lowest
  `reasoning_effort` each model accepts; only send temperature/top_p when
  reasoning is `none`.
- Claude Opus 4.7+, Sonnet/Haiku 5.x: drop temperature/top_p (rejected) and use
  `output_config.effort: low`; older Claude models get temperature only. A
  `refusal` stop reason now raises instead of returning empty text.
- Gemini 3.x/4: use `thinkingLevel` instead of `thinkingBudget`, and stop
  sending ignored sampling params.
- Reasoning-by-default open models (Qwen 3.x, DeepSeek V4, GLM 5, gpt-oss,
  Gemma 4) get each host's switch to turn reasoning off or down, plus output
  headroom where it can't be turned off.
- HuggingFace moved to `router.huggingface.co` (the old Inference API host no
  longer resolves). Cloudflare uses the Workers AI OpenAI-compatible endpoint,
  so every text model's reply parses. Cohere moved to Chat v2.
- OpenCode moved to the `/inference/...` base URLs; OpenCode Go requests send the
  required `x-opencode-session` header.
- The fetch host allowlist (and CSP `connect-src`) was missing Perplexity,
  Fireworks, NVIDIA NIM, OpenCode, Codebuff, Command Code and other configured
  providers, so their requests failed before being sent.
- Per-host request tweaks (Groq token caps, OpenAI reasoning params, Cerebras
  token param, OpenRouter referer) now match the exact URL hostname instead of
  substring checks (CodeQL js/incomplete-url-substring-sanitization).

## [2.4.2] - 2026-07-04

### Changed — sub-1B specialized humanizer for short text

After a deeper HuggingFace audit + on-VPS testing of every candidate, swapped
the short-text backend from Qwen2.5-0.5B (general instruct) to
**`cive202/humanize-ai-text-bart-large`** (BART, 406M params).

- Peer-reviewed paper (Paneru 2026, "Make it Sound like Human")
- BERTScore 0.924 on test set — measurable fidelity, not marketing
- 25,140 training pairs with document-disjoint splits
- MIT license, updated April 2026
- The ONLY sub-1B specialized humanizer that ACTUALLY preserves length + facts
  on real inputs (verified on 84-word + 319-word test cases)

Auto-routing by input word count:
- ≤150 words → cive202 BART (sub-1B, 5–12s, faithful)
- >150 words → Ollama gemma3:4b (4B, 25–90s, only faithful option for long form)

Why the swap: Qwen2.5-0.5B worked on short text but hallucinated fake awards
and publications on long inputs ("Euratom Medal of the Russian Federation",
invented grants, etc.). Ateeqq/Text-Rewriter-Paraphraser produced garbage
tokens. amicus summarized. No sub-1B model is faithful on long text — cive202
BART-large is the only one that works on short, gemma3:4b is the only one
that works on long. Auto-routing was the honest compromise.

## [2.4.1] - 2026-07-04

### Changed — swapped humanizer backend to gemma3:4b

The first version of Rudra's Free Usage Model used `WhiteRoomProdigy/amicus-humanizer-v1-onnx`
(T5-base, 60M params). On real inputs it produced lossy, repetitive summaries
(84 words in → 19 words out, "scalable and maintainable" repeated in the same
sentence). The new backend is **Ollama `gemma3:4b`** with a 7-rule humanize
system prompt — faithful rewrites that preserve length, facts, names, and
structure. Same external API (no client change needed), same Oracle VPS, same
API keys.

- Latency: 1.2s → ~25s for a 100-word input (acceptable on free-tier ARM CPU).
- Quality: input 84 words → output 140 words, all facts preserved, detector
  score drops to ~6% AI probability on the humanized text.
- Free-tier footprint: stealth-models container dropped from 1.1 GB → 249 MB
  RAM because we no longer load the ONNX model in-process. The Python service
  now proxies `/humanize/` to Ollama over the docker bridge.

## [2.4.0] - 2026-07-04

### Added — Rudra's Free Usage Model (zero-config default)

- **New default provider: "Rudra's Free Usage Model."** The public Vercel
  deployment now ships with a pre-configured humanizer + detector pair hosted on
  the maintainer's free Oracle Cloud ARM VPS. No API key needed from the user —
  just paste text and click Humanize.
  - Humanizer: `WhiteRoomProdigy/amicus-humanizer-v1-onnx` (T5-base, 60M, ONNX INT8)
  - Detector: `fakespot-ai/roberta-base-ai-text-detection-v1` (RoBERTa-base, 125M)
- **Independent AI-detector verdict now shown below every humanize result.**
  After each successful humanize, the app automatically fires the hosted
  RoBERTa detector on the output and renders the verdict (Likely Human / Likely
  AI + AI probability) in a separate panel, distinct from the heuristic
  `finalScore`.
- **Server-side proxy module** (`lib/server/rudra-free.ts`) keeps the API keys
  in Vercel env vars (`RUDRA_HUMANIZER_API_KEY`, `RUDRA_DETECTOR_API_KEY`,
  `RUDRA_API_BASE_URL`). Keys never reach the browser bundle.
- **Settings UI** hides the API key field for Rudra's Free Usage Model and
  shows a "Pre-configured" notice instead.
- **Self-hosters** can opt out by setting `NEXT_PUBLIC_DEFAULT_PROVIDER=gemini`
  (or any other provider id). See `.env.example` for the full set of new vars.

### Notes

- The detector's verdict is intentionally shown as a separate panel rather than
  blended into the heuristic score — RoBERTa detectors have a known high
  false-positive rate on formal prose, so the two numbers measure different
  things.

## [2.3.0] - 2026-06-28

### Fixed — humanization quality overhaul

This release fixes the root causes of broken output: incomplete sentences,
grammar/punctuation errors, and over-casual rewrites that "changed everything."

- **Re-humanize prompt rewritten.** The old prompt instructed the model to inject
  casual openers ("Honestly,"), em-dashes, rhetorical questions, and to split every
  long sentence — which produced orphan fragments ("Honestly?", "But get this—?").
  The new prompt forbids fragments and disconnected interjections, demands complete,
  grammatical sentences, and preserves meaning, facts, and register.
- **Post-processing no longer creates orphan sentences.** `disruptFlow` previously
  spliced in standalone interjections ("Right.", "Funny enough.") and rhetorical
  questions as their own sentences. It now only softens stiff AI openers in place.
- **Em-dash stripping is now punctuation-aware.** "word—?" no longer becomes the
  broken "word,?"; trailing/leading and parenthetical dashes are all handled cleanly.
  Numeric ranges (2020–2025) are still preserved.
- **Sentence-start capitalization safety net.** A final `capitalizeSentenceStarts`
  pass restores correct casing after every transformation, with abbreviation guards.
- **Removed casing-mangling transforms.** The random semicolon-merge and the
  short-sentence-merge both lowercased the following word, which broke proper nouns
  and safety-critical phrasing ("Never share keys" → "and never share keys").
- **Collocations now use word boundaries.** "facilitate" no longer matches inside
  "facilitated" leaving "make easierd"; inflected words are left intact. Literal
  "..." placeholders that injected stray ellipses were removed.
- **`thing→stuff` and similar context-blind safe-synonym swaps removed.**
- **`injectHumanVoice` no longer breaks proper nouns** (removed the conjunction
  prepend that forced-lowercased the next word).
- **Empty-string AI-phrase replacements** (`in conclusion → ''`) that left dangling
  commas now produce clean transitions.

### Changed

- **Removed the GPTZero API scoring panel** from the UI. With no `GPTZERO_API_KEY`
  configured it only ever showed a local fallback, which was confusing. Detection
  still runs locally (Human Score, heatmap, readability); external checking is a
  one-click link to GPTZero, ZeroGPT, and Copyleaks for anyone who wants it.
- **Humanize is now a single pass by default.** The automatic multi-round
  "refine to 90%+" loop that ran after every humanize (up to 8 extra API calls,
  blocking, and silently copying to the clipboard) is gone. Refinement is opt-in
  via the "Refine further" button (bounded to 3 rounds, no silent clipboard write).
- **Simpler, more professional UI.** Collapsed Advanced options by default, replaced
  the redundant 7-card stats grid with a slim footer bar, cleaned emoji-heavy action
  labels, and grouped external detector links. The sentence diff folds stray
  fragments into the previous row instead of showing misleading pairings.

### Fixed — tooling / CI

- **`npm run lint` works again.** Next.js 16 removed `next lint`; switched to a
  flat ESLint 9 config (`eslint.config.mjs`) using the TypeScript-ESLint tooling
  bundled with `eslint-config-next` (FlatCompat hit a circular-structure bug with
  this version combo).
- **CLI runners work on Windows.** `cli-providers.ts` now spawns `.mjs`/`.js`
  runners through `node`, avoiding Windows `spawn EFTYPE` on shebang scripts.
- **Browser extension least-privilege.** Removed the redundant always-on
  `<all_urls>` content script (the web app already reads `?text=` itself); kept
  `activeTab` as the minimal permission for tab messaging.

## [2.2.0] - 2026-06-02

### Added

- Full CLI tool (`stealthhumanizer` / `stealth-humanize`) with `humanize`, `detect`,
  and `providers` commands. Supports stdin, file I/O, JSON output, all rewrite levels,
  styles, tones, languages, and domains.
- Two local CLI-runner providers (`claude-code`, `codex`) that use existing CLI logins
  instead of API keys — confined with disabled tools, read-only sandbox, and isolated
  working directories.
- Batch humanization API (`POST /api/humanize-batch`) for up to 20 texts concurrently
  with 3 parallel API calls.
- GPTZero API integration with local heuristic fallback for AI detection scoring.
- Grammar checking API (`POST /api/grammar`) with LLM-backed analysis and local fallback.
- Protected region extraction/restoration — code blocks, links, URLs, and mentions are
  preserved verbatim during humanization.
- Rehumanize API (`POST /api/rehumanize`) with regression guard that falls back to
  lighter rewrites when semantic drift is detected (Jaccard + n-gram overlap).
- Logistic regression human-likeness scorer (`POST /api/model-score`) with 11 text
  features.
- File upload with magic-byte validation for PDF (pdfjs-dist), DOCX (mammoth), and TXT
  extraction (max 10 MB).
- Standardized API error handling module (`lib/api-response.ts`) with consistent error
  response format across all routes.
- Shared text utilities module (`lib/text-utils.ts`) deduplicating sentence splitting
  and word counting.
- Unit test suites for detector engine (25+ tests), rate limiter, and input validation.
- CLI regression test suite (18 tests) with mocked provider fetch and fake CLI runners.
- SEO: JSON-LD structured data, FAQ schema, programmatic robots.txt and sitemap.xml.
- `.env.example` documenting all 15 provider API key variables plus CLI overrides.
- SECURITY.md supported versions table and responsible disclosure policy.
- Comprehensive troubleshooting guide (`docs/TROUBLESHOOTING.md`).
- GitHub issue templates for bug reports, feature requests, and API key issues.
- Release workflow for tag-based GitHub releases with changelog validation.

### Changed

- Security hardening: Content-Security-Policy headers, X-Frame-Options DENY, HSTS,
  X-Content-Type-Options nosniff, per-IP rate limiting (30 req/min default), SSRF
  prevention via Cloudflare account ID validation, XSS-safe error responses.
- API routes enforce CLI-only provider rejection — browser and serverless contexts
  cannot spawn `claude-code` or `codex` subprocesses.
- Detector calibrated with corpus-derived thresholds instead of static heuristics.
- Architecture doc updated to reflect current provider count and module structure.
- CLI binary path configurable via `STEALTHHUMANIZER_CLAUDE_CODE_BIN` and
  `STEALTHHUMANIZER_CODEX_BIN` environment variables.

### Fixed

- Performance: `detectAI()` no longer re-runs on every React render (useMemo fix).
- EPIPE crash on CLI stdin when child process exits early.
- PDF upload parsing stability (pdfjs-dist replacing pdf-parse).
- Score regressions in rehumanize loop — regression guard prevents semantic drift.
- pnpm-lock.yaml synced with package.json (dotenv dependency added).
- CI/CD workflow branch triggers updated for `master` branch.
- Client bundle crash from `node:fs` import in browser-targeted `style-model.ts`.
- LinkedIn URL corrected in `Footer.tsx`.

### Security

- Per-IP rate limiting on all API routes with configurable window.
- Input validation on all endpoints (length, type, format checks).
- File upload magic-byte validation prevents content-type spoofing.
- CLI runners confined: `claude-code` runs with `--tools ""` (all tools disabled);
  `codex` runs with `--sandbox read-only`, isolated directory, no env inheritance.
- SSRF prevention: Cloudflare account IDs validated as 32-char hex strings.
- API error responses sanitized to prevent information leakage.

## [2.1.0] - 2026-04-11

### Added

- Style-aware humanization engine calibrated from academic writing statistics
  (OpenAlex, 11 domains, 2018–2025).
- Style model capturing real human writing patterns: sentence length distribution
  (mean 20.5, median 20, stddev 9.4), burstiness (0.426), vocabulary diversity
  (69.4%), passive voice ratio (18.1%), transition word frequencies, and sentence
  starter distributions.
- Style-aware prompt builder that injects corpus-calibrated statistical targets
  directly into LLM rewrite prompts.
- Corpus-calibrated detection thresholds — dynamic baselines derived from real
  academic writing rather than hardcoded values.
- Corpus-aware post-processing engine for output refinement.
- Expanded collocation database with 50+ new AI phrase replacements (150+ total).
- Bulk paper download and ingestion pipeline (`scripts/papers/`).

### Changed

- Style model (`public/corpus-style-model.json`) now loads via `fetch()` for
  client-side compatibility (no `node:fs` in browser bundle).
- AI detector uses dynamic corpus-calibrated thresholds instead of static
  heuristics.

### Fixed

- LinkedIn URL corrected in `Footer.tsx`.
- CI/CD workflow branch triggers updated from `main` to `master`.
- Client bundle crash resolved by isolating `node:fs` usage from browser-targeted
  `style-model.ts`.
- Markdown lint configuration fixed for Quality workflow.

## [2.0.0] - 2026-03-31

### Added

- 13 AI provider support with configurable API keys
- 4 rewrite levels including multi-pass ninja mode
- 13 preset writing tones and style controls
- Integrated AI detection heuristic scoring
- Readability analysis layer (Flesch-Kincaid, Gunning Fog)
- PDF and DOCX file upload support
- Grammar check integration
- Multi-language humanization support
- Browser-first API key storage (no server-side persistence)
- Side-by-side humanizer/detector workflow
- Dark/light theme toggle
- Research pipeline scripts for benchmark and training
- Comprehensive docs site with GitHub Pages deployment

### Changed

- Major rewrite from initial prototype to production Next.js application
- Upgraded to Next.js 16, React 19, TypeScript 6
- Modernized CI with Node 20/22 matrix testing
- Overhauled UI with Tailwind CSS and glass-morphism design

### Security

- All user data (API keys, history) stored client-side only
- No server-side persistence of user prompts or outputs

## [1.0.0] - 2026-04-09

### Added

- Comprehensive governance and support documentation (`SUPPORT.md`, improved
  contribution/security policies).
- Professionalized GitHub community templates and automation (`CODEOWNERS`,
  Dependabot, workflow modernization).
- Structured Markdown docs information architecture under `docs/` for onboarding
  and usage.
- Release workflow for tag-based GitHub release publishing.

### Changed

- Overhauled `README.md` for professional onboarding, architecture overview, and
  policy links.
- Modernized CI and Pages workflows for `main` branch and clearer quality gates.
- Added repository hygiene baselines (`.editorconfig`, `.gitattributes`, refined
  `.gitignore`).

### Removed

- Removed duplicate root-level `FUNDING.yml` in favor of `.github/FUNDING.yml`.
