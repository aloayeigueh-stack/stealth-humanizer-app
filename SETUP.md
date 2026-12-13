# Build and run

This is the full app: the screens, the API routes, the engine and the data files it reads. The engine is
also published on its own as `humanizer-core`, for an agent that only needs the prompt and the scoring.

Built from the MIT-licensed **StealthHumanizer** project (upstream `rudra496/StealthHumanizer`), with the
language support, the per-language readability bands, the rule-based repair pass and the auto language
detection added here.

## Requirements

- Node.js 20 or newer, or Bun.
- About 1 GB of disk for the install.

## Install and start

```bash
npm install          # or: bun install
cp .env.example .env.local
npm run dev          # http://127.0.0.1:3000
```

Open the page, paste text, press **Humanize Text**. With no key set, the app can run on its own local
endpoint instead (see below).

Production:

```bash
npm run build
npm run start
```

## Keys

The app talks to a model. Set one of these in `.env.local`:

| Variable | Use |
|---|---|
| `OPENAI_API_KEY` | OpenAI and any OpenAI-compatible gateway |
| `GEMINI_API_KEY` | Google Gemini |
| `ANTHROPIC_API_KEY` | Claude |
| `GROQ_API_KEY`, `MISTRAL_API_KEY`, `COHERE_API_KEY`, `TOGETHER_API_KEY` | the smaller hosts |
| `RUDRA_API_BASE_URL`, `RUDRA_HUMANIZER_API_KEY` | the upstream author's free proxy |

`STEALTHHUMANIZER_PROVIDER` and `STEALTHHUMANIZER_PROVIDER_API_KEY` set a default provider and key on the
server.

## Run it against your own local model

Any server that speaks the OpenAI chat format works: llama.cpp, LM Studio, Ollama, vLLM, or an agent's own
bridge.

1. Start that server on `http://127.0.0.1:1234/v1`.
2. In the app, open **Advanced Options**, pick the provider that points at a local endpoint, and enter the
   base URL and the model name.
3. Leave Model on your local entry and press **Humanize Text**.

The bridge used in this project answers `POST /v1/chat/completions` and returns one text message. A test:

```bash
curl -s http://127.0.0.1:1234/health
```

## What each part does

| Path | Contents |
|---|---|
| `app/` | the pages and the API route `app/api/humanize/route.ts` |
| `components/` | the panel, the detector view, the batch view |
| `lib/prompts.ts` | the rewrite instruction: English, German, French, Italian, Chinese |
| `lib/detector.ts` | the human score: 20 measured features |
| `lib/readability.ts` | Flesch, Amstad, Kandel-Moles, Flesch-Vacca, with a band set per language |
| `lib/rescue.ts` | the rule-based repair pass for weak models |
| `lib/language.ts` | the language detector that feeds all of the above |
| `data/q1_vocabulary.json` | the academic word list |
| `public/` | the style model the detector loads |

## Checks

```bash
npx tsc --noEmit        # types
npm run test:unit       # vitest
npm run lint            # eslint
```

Two of these are known to fail in this workspace itself: the unit suite needs `node`, and vitest cannot run
under Bun. On a normal Node install they run.

## Left out on purpose

- `node_modules/`, `.next/`, `.bun-cache/`, `*.log`, `tsconfig.tsbuildinfo`.
- `training/` (44 MB of model-training pairs) and `data/papers/` (research corpus). No part of the app reads
  them at runtime; the scripts that rebuild them are still in `scripts/papers/` and `scripts/model/`.
- `.env` and `.secrets/`.

## Licence

MIT, as upstream. Keep `LICENSE` and the upstream attribution when you publish a change.
