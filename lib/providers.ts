// Unified Provider Interface for all AI providers
// StealthHumanizer v2 - Free AI Text Humanizer
//
// Browser-safe: this file is imported by client components (Settings.tsx)
// because they need PROVIDERS metadata and call testApiKey() from the browser
// (API keys go straight from the browser to the provider — no server proxy).
// Therefore NO node: builtins or subprocess imports here. CLI-runner providers
// (claude-code, codex) cannot execute through this file — call sites in
// server-only contexts must use lib/server/providers-runtime instead, which
// wraps this file's generateWithProvider and intercepts the CLI cases.

import { ModelProvider, Provider } from './types';
import { runAcademicInversion } from './academic-inversion';

export type { ModelProvider, Provider };

// ==================== FETCH WITH TIMEOUT + RETRY ====================

const ALLOWED_HOSTS = new Set([
  'api.openai.com', 'api.anthropic.com', 'generativelanguage.googleapis.com',
  'api.mistral.ai', 'api.cohere.ai', 'api.groq.com', 'api.together.xyz',
  'openrouter.ai', 'api.deepinfra.com', 'api.cloudflare.com',
  'api.gptzero.me', 'api.z.ai', 'router.huggingface.co', 'api.cerebras.ai',
  'opencode.ai', 'crof.ai', 'global.ocenza.com', 'token-plan-sgp.xiaomimimo.com',
  'integrate.api.nvidia.com', 'api.kilo.ai', 'inference-api.nousresearch.com',
  'api.perplexity.ai', 'api.fireworks.ai', 'api.openadapter.in',
  'www.codebuff.com', 'api.commandcode.ai', 'cloudcode-pa.googleapis.com',
  'translate.googleapis.com',
]);

// Local inference endpoints (Ollama, LM Studio, vLLM) listen on plain http over
// loopback. Loopback addresses can never reach an external network, so allowing
// them does not weaken the SSRF protection that the HTTPS + allowlist rule
// provides for remote providers.
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '0.0.0.0', '[::1]', '::1']);

function sanitizeUrl(input: string): string {
  const parsed = new URL(input);
  if (LOOPBACK_HOSTS.has(parsed.hostname)) {
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error(`Loopback URL must be http or https, got: ${parsed.protocol}`);
    }
    return parsed.href;
  }
  if (parsed.protocol !== 'https:') {
    throw new Error(`Only HTTPS is allowed, got: ${parsed.protocol}`);
  }
  if (!ALLOWED_HOSTS.has(parsed.hostname)) {
    throw new Error(`Host not in allowlist: ${parsed.hostname}`);
  }
  return parsed.href;
}

function sanitizeGeminiModel(model: string): string {
  const trimmed = model.trim();
  // Gemini model IDs are expected to be simple identifiers like "gemini-1.5-flash".
  // Restrict to safe characters so user input cannot alter URL structure.
  if (!/^[A-Za-z0-9._-]+$/.test(trimmed)) {
    throw new Error('Invalid Gemini model identifier');
  }
  return trimmed;
}

export async function fetchWithRetry(
  rawUrl: string,
  options: RequestInit = {},
  // 45s single attempt: LLM generations (thinking models especially) routinely
  // exceed 30s, and a 30s × 2-retry budget (60s+) overruns the Vercel Hobby
  // function clamp — the function gets killed mid-flight and the browser shows
  // a bare "Failed to fetch". One 45s attempt keeps the worst case inside the
  // function budget so callers always get a real JSON error they can display.
  timeoutMs: number = 45_000,
  maxRetries: number = 0,
): Promise<Response> {
  const url = sanitizeUrl(rawUrl);

  const defaultHeaders: Record<string, string> =
    typeof window === 'undefined'
      ? { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36' }
      : {};

  const mergedHeaders = {
    ...defaultHeaders,
    ...(options.headers as Record<string, string> || {}),
  };

  const finalOptions: RequestInit = {
    ...options,
    headers: mergedHeaders,
  };

  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    try {
      // eslint-disable-next-line no-restricted-syntax -- URL validated against provider allowlist above
      const response = await fetch(url, { ...finalOptions, signal: controller.signal }); // lgtm[js/request-forgery]
      clearTimeout(timeout);

      if (response.status >= 500 && attempt < maxRetries) {
        lastError = new Error(`Server error: ${response.status}`);
        continue;
      }
      return response;
    } catch (err: unknown) {
      clearTimeout(timeout);
      if (err instanceof Error && err.name === 'AbortError') {
        lastError = new Error(
          `The provider took over ${Math.round(timeoutMs / 1000)}s to respond and was stopped to avoid a gateway timeout. Try a shorter text, a faster model, or Rudra's Free Usage Model.`
        );
      } else {
        lastError = err instanceof Error ? err : new Error('Network error');
      }
      if (attempt < maxRetries) continue;
    }
  }

  throw lastError || new Error('Request failed');
}

// ==================== PROVIDER CONFIGURATIONS ====================

export const PROVIDERS: Provider[] = [
  {
    id: 'lm-studio',
    name: 'Buffy (local agent)',
    description: 'Every rewrite goes to the local Buffy agent endpoint on 127.0.0.1:1234. No API key and no outside model.',
    free: true,
    apiUrl: 'http://127.0.0.1:1234/v1/chat/completions',
    getApiKeyUrl: '',
    docsUrl: '',
    defaultModel: 'buffy',
    models: ['buffy'],
    placeholder: 'buffy',
  },
];

// Providers safe to surface in the browser UI. CLI-only runners are excluded:
// they spawn a local subprocess on the server, so they must never be selectable
// from the web client (the API routes also reject them — see isCliOnlyProvider).
export const WEB_PROVIDERS: Provider[] = PROVIDERS.filter((p) => !p.cliOnly);

// ==================== PROVIDER FUNCTIONS ====================

export function getProvider(id: ModelProvider): Provider | undefined {
  return PROVIDERS.find(p => p.id === id);
}

export function getAvailableProvider(keys: Record<string, string | undefined>): ModelProvider | null {
  // Priority order for free providers. CLI-only runners (claude-code, codex)
  // are intentionally omitted — they require a local binary and explicit
  // --model selection, so we never auto-select them.
  const priority: ModelProvider[] = [
    'rudra-free',
    'pro-academic',
    'gemini', 'groq', 'openrouter', 'together', 'cerebras', 'zai',
    'mistral', 'cohere', 'deepinfra', 'huggingface', 'cloudflare',
    'codebuff', 'command-code',
    'opencode-zen', 'opencode-go', 'crof', 'ocenza', 'mimo',
    'nvidia-nim', 'kilo-gateway', 'nous-research', 'perplexity',
    'fireworks', 'openadapter', 'zai-coding',
    'google-gemini-oauth', 'ollama', 'lm-studio',
    'vllm', 'opencode-zen-anthropic', 'opencode-go-anthropic',
    'openai', 'claude'
  ];

  for (const provider of priority) {
    if (keys[provider]) return provider;
  }
  return null;
}

export function isCliOnlyProvider(id: ModelProvider): boolean {
  return getProvider(id)?.cliOnly === true;
}

export function getProviderDisplayName(provider: ModelProvider): string {
  const p = getProvider(provider);
  return p?.name || provider;
}

// ==================== GENERATION FUNCTIONS ====================

interface GenerationOptions {
  temperature?: number;
  topP?: number;
  maxTokens?: number;
  model?: string;
  style?: string;
}

// OpenAI's GPT-5+ and o-series are reasoning models. Pick the lightest effort
// each one accepts — humanization is a single-pass rewrite. Returns null for
// non-reasoning models (gpt-4o etc.), which take no reasoning_effort.
// "none" is documented for the GPT-6 family (except Astra and 6.1 Sol); the
// GPT-5 family's lowest documented effort is "minimal".
function openAIReasoningEffort(model: string): 'none' | 'minimal' | 'low' | null {
  if (/^gpt-6-astra|^gpt-6\.1-sol/.test(model)) return 'low';
  if (/^gpt-6/.test(model)) return 'none';
  if (/^gpt-5/.test(model)) return 'minimal';
  if (/^o\d/.test(model)) return 'low';
  return null;
}

interface RequestExtras {
  body?: Record<string, unknown>;
  headers?: Record<string, string>;
  // Set when reasoning can't be fully turned off: reasoning tokens count
  // against the output limit, so the request needs extra room for them.
  reasoningHeadroom?: boolean;
}

// Most current open-weight models (Qwen 3.x, DeepSeek V4, GLM 5, gpt-oss,
// Gemma 4) reason by default. Humanization is a single-pass rewrite, so turn
// reasoning off where the host allows it, or down to its lowest level where it
// can't be disabled. Each host spells this differently.
function hostReasoningParams(provider: ModelProvider, model: string): RequestExtras {
  const lowGptOss = { body: { reasoning_effort: 'low' }, reasoningHeadroom: true };
  const lowGlm53 = { body: { reasoning_effort: 'low' }, reasoningHeadroom: true };
  switch (provider) {
    case 'groq':
      if (/gpt-oss/.test(model)) return { body: { reasoning_effort: 'low', include_reasoning: false }, reasoningHeadroom: true };
      if (/qwen3/.test(model)) return { body: { reasoning_effort: 'none' } };
      return {};
    case 'cerebras':
      if (/gpt-oss/.test(model)) return lowGptOss;
      if (/qwen/.test(model)) return { body: { reasoning_effort: 'none' } };
      return {};
    case 'mistral':
      // Small 4, Medium 3.5 and Large 4 are hybrid reasoning models.
      return /^mistral-(small|medium)|^mistral-large-4/.test(model) ? { body: { reasoning_effort: 'none' } } : {};
    case 'together':
      if (/gpt-oss/.test(model)) return lowGptOss;
      if (/GLM-5\.3/i.test(model)) return lowGlm53;
      if (/DeepSeek-V4|Qwen3\.5/i.test(model)) return { body: { reasoning: { enabled: false } } };
      return {};
    case 'openrouter':
      return /^(deepseek|qwen)\//.test(model) ? { body: { reasoning: { effort: 'none' } } } : {};
    case 'fireworks':
      if (/gpt-oss/.test(model)) return lowGptOss;
      if (/glm-5p3/.test(model)) return lowGlm53;
      if (/deepseek/.test(model)) return { body: { reasoning_effort: 'none' } };
      return {};
    case 'nvidia-nim':
      return /glm-5\.3/.test(model) ? lowGlm53 : {};
    case 'zai':
    case 'zai-coding':
      // GLM-5.3 thinking can't be disabled; older GLM models can turn it off.
      return /^glm-5\.3/.test(model) ? lowGlm53 : { body: { thinking: { type: 'disabled' } } };
    case 'ollama':
      return /^(gemma4|qwen3)/.test(model) ? { body: { reasoning_effort: 'none' } } : {};
    default:
      return {};
  }
}

// Generic OpenAI-compatible fetch (used by Groq, Together, OpenRouter, DeepInfra, Cerebras)
// Exact-host checks only: substring matching like apiUrl.includes('groq.com')
// accepts attacker-shaped URLs where "groq.com" appears anywhere
// (CodeQL js/incomplete-url-substring-sanitization).
function apiUrlHost(apiUrl: string): string {
  try {
    return new URL(apiUrl).hostname;
  } catch {
    return '';
  }
}

async function openAICompatibleGenerate(
  apiUrl: string,
  apiKey: string,
  systemPrompt: string,
  userPrompt: string,
  model: string,
  options: GenerationOptions = {},
  extras: RequestExtras = {}
): Promise<string> {
  const apiHost = apiUrlHost(apiUrl);
  const isGroq = apiHost === 'api.groq.com';
  const estimatedInputTokens = Math.ceil((userPrompt.length + systemPrompt.length) / 3);

  // Groq free tier enforces a strict 1000 Output Tokens Per Minute (OTPM) limit per request.
  // When max_tokens exceeds 950, Groq immediately returns a 400 limit error.
  // Cap Groq at 900 tokens maximum, with headroom proportional to expected output.
  let maxTokens = options.maxTokens;
  if (isGroq) {
    if (!maxTokens || maxTokens > 900) {
      maxTokens = Math.min(900, Math.max(250, Math.ceil(estimatedInputTokens * 1.5) + 100));
    }
  } else if (!maxTokens) {
    maxTokens = 4096;
  }

  // OpenAI reasoning models reject max_tokens, and reject temperature/top_p
  // unless reasoning effort is 'none'. Reasoning tokens also count against
  // max_completion_tokens, so give non-'none' efforts headroom to avoid an
  // empty reply cut off at finish_reason "length".
  const effort = apiHost === 'api.openai.com' ? openAIReasoningEffort(model) : null;
  const allowSampling = effort === null || effort === 'none';
  if (!allowSampling || extras.reasoningHeadroom) {
    maxTokens += isGroq ? 1024 : 4096;
  }
  // Cerebras also wants max_completion_tokens.
  const tokenParams = apiHost === 'api.openai.com' || apiHost === 'api.cerebras.ai'
    ? { max_completion_tokens: maxTokens }
    : { max_tokens: maxTokens };

  const response = await fetchWithRetry(apiUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
      ...(apiHost === 'openrouter.ai' && { 'HTTP-Referer': 'https://stealthhumanizer.app' }),
      ...extras.headers,
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      ...(allowSampling && {
        temperature: options.temperature ?? 0.9,
        top_p: options.topP ?? 0.95,
      }),
      ...(effort && { reasoning_effort: effort }),
      ...extras.body,
      ...tokenParams,
    }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    const detail = error.error?.message || error.message || `API error: ${response.status}`;
    throw new Error(detail);
  }

  const data = await response.json();
  const content = data.choices?.[0]?.message?.content;
  // Hybrid reasoning models (e.g. Mistral) can return content as a list of
  // thinking + text chunks instead of a string.
  if (Array.isArray(content)) {
    return content
      .filter((c: { type?: string }) => c.type === 'text')
      .map((c: { text?: string }) => c.text || '')
      .join('');
  }
  return content || '';
}

// Gemini 2.5 models are "thinking" models: with the default reasoning budget
// they can spend 30-60s+ thinking before the first output token, which blows
// through the fetch timeout and the Vercel function clamp. Humanization is a
// single-pass rewrite — no multi-step reasoning needed — so keep thinking as
// low as each model allows. 2.5 Flash/Flash-Lite take thinkingBudget 0 (2.5 Pro
// can't disable thinking). Gemini 3.x and 4 can't turn thinking off and take
// thinkingLevel instead; 3.8 Flash, 4 and the 3.1 Pro preview reject 'minimal'.
// Sending thinkingBudget and thinkingLevel together is a 400.
function geminiThinkingConfig(model: string): Record<string, unknown> | undefined {
  if (/^gemini-2\.5-flash/.test(model)) return { thinkingBudget: 0 };
  if (/^gemini-(4|3\.8)|^gemini-3\.1-pro/.test(model)) return { thinkingLevel: 'low' };
  if (/^gemini-3/.test(model)) return { thinkingLevel: 'minimal' };
  return undefined;
}

// Gemini 3 and later ignore temperature/topP/topK (deprecated, slated to become
// a 400), so only send sampling params to Gemini 2.x.
function geminiSamplingConfig(model: string, options: GenerationOptions): Record<string, unknown> {
  if (!/^gemini-2\./.test(model)) return {};
  return {
    ...(options.temperature !== undefined && { temperature: options.temperature }),
    ...(options.topP !== undefined && { topP: options.topP }),
  };
}

// Gemini API (uses SDK pattern but with fetch)
async function geminiGenerate(
  apiKey: string,
  systemPrompt: string,
  userPrompt: string,
  model: string = 'gemini-2.5-flash',
  options: GenerationOptions = {}
): Promise<string> {
  const safeModel = encodeURIComponent(sanitizeGeminiModel(model));
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${safeModel}:generateContent?key=${apiKey}`;

  const thinkingConfig = geminiThinkingConfig(safeModel);
  const response = await fetchWithRetry(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: systemPrompt }]
      },
      contents: [{
        role: "user",
        parts: [{ text: userPrompt }]
      }],
      generationConfig: {
        ...geminiSamplingConfig(safeModel, {
          temperature: options.temperature ?? 0.9,
          topP: options.topP ?? 0.95,
        }),
        ...(/^gemini-2\./.test(safeModel) && { topK: 40 }),
        maxOutputTokens: options.maxTokens ?? 8192,
        ...(thinkingConfig && { thinkingConfig }),
      },
    }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.error?.message || `Gemini API error: ${response.status}`);
  }

  const data = await response.json();
  const candidate = data.candidates?.[0];
  // Join non-thought text parts (thinking models can emit separate thought
  // parts); an empty text with a finishReason means the model produced nothing
  // usable — surface that instead of silently returning ''.
  const text = (candidate?.content?.parts || [])
    .filter((p: { thought?: boolean }) => !p.thought)
    .map((p: { text?: string }) => p.text || '')
    .join('')
    .trim();
  if (!text) {
    throw new Error(
      `Gemini returned an empty response (finishReason: ${candidate?.finishReason || 'unknown'}). Try a different Gemini model or a shorter text.`
    );
  }
  return text;
}

// Cohere API
// Cohere Chat v2. Command A+ and Command A Reasoning think by default; v2 is
// the only version that can turn that off.
async function cohereGenerate(
  apiKey: string,
  systemPrompt: string,
  userPrompt: string,
  model: string = 'command-a-03-2025',
  options: GenerationOptions = {}
): Promise<string> {
  const isReasoningModel = /^command-a-(plus|reasoning)/.test(model);
  const response = await fetchWithRetry('https://api.cohere.ai/v2/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: options.temperature ?? 0.9,
      p: Math.min(options.topP ?? 0.95, 0.99),
      max_tokens: options.maxTokens ?? 4096,
      ...(isReasoningModel && { thinking: { type: 'disabled' } }),
    }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.message || `Cohere API error: ${response.status}`);
  }

  const data = await response.json();
  const textBlock = data.message?.content?.find((c: { type?: string; text?: string }) => c.type === 'text');
  return textBlock?.text || '';
}

// Anthropic-compatible Inference API
async function anthropicCompatibleGenerate(
  apiUrl: string,
  apiKey: string,
  systemPrompt: string,
  userPrompt: string,
  model: string,
  options: GenerationOptions = {},
  extraHeaders: Record<string, string> = {}
): Promise<string> {
  // Claude Opus 4.7+, Sonnet 5+, Haiku 5+ and Fable reject temperature/top_p,
  // and some run thinking that can't be turned off — use low effort instead,
  // with max_tokens headroom since thinking counts against it. Older Claude
  // models reject temperature and top_p together, so send temperature only.
  // Non-Claude models behind Anthropic-compatible proxies keep both.
  const maxTokens = options.maxTokens ?? 4096;
  const isClaude = model.startsWith('claude-');
  const isModernClaude = /^claude-(opus-4-[78]|opus-5|sonnet-5|haiku-5|fable|mythos)/.test(model);
  const samplingParams = isModernClaude
    ? { output_config: { effort: 'low' } }
    : isClaude
      ? { temperature: options.temperature ?? 0.9 }
      : { temperature: options.temperature ?? 0.9, top_p: options.topP ?? 0.95 };

  const response = await fetchWithRetry(apiUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      ...extraHeaders,
    },
    body: JSON.stringify({
      model,
      max_tokens: isModernClaude ? maxTokens + 4096 : maxTokens,
      ...samplingParams,
      system: systemPrompt,
      messages: [{ role: 'user', content: userPrompt }],
    }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.error?.message || `Anthropic-compatible API error: ${response.status}`);
  }

  const data = await response.json();
  if (data.stop_reason === 'refusal') {
    throw new Error('The model declined this request (stop_reason: refusal).');
  }
  const textBlock = data.content?.find((b: { type?: string; text?: string }) => b.type === 'text');
  return textBlock?.text || '';
}

// Claude API
async function claudeGenerate(
  apiKey: string,
  systemPrompt: string,
  userPrompt: string,
  model: string = 'claude-sonnet-5-5',
  options: GenerationOptions = {}
): Promise<string> {
  return anthropicCompatibleGenerate('https://api.anthropic.com/v1/messages', apiKey, systemPrompt, userPrompt, model, options);
}

// Google Gemini OAuth API
async function googleOAuthGenerate(
  apiKey: string,
  systemPrompt: string,
  userPrompt: string,
  model: string,
  options: GenerationOptions = {}
): Promise<string> {
  const url = 'https://cloudcode-pa.googleapis.com/v1internal:generateContent';
  
  const contents = [
    {
      role: 'user',
      parts: [{ text: userPrompt }]
    }
  ];
  
  const systemInstruction = {
    parts: [{ text: systemPrompt }]
  };
  
  const requestBody: any = {
    contents,
    systemInstruction,
  };
  
  const thinkingConfig = geminiThinkingConfig(model);
  const generationConfig = {
    ...geminiSamplingConfig(model, options),
    ...(options.maxTokens !== undefined && { maxOutputTokens: options.maxTokens }),
    ...(thinkingConfig && { thinkingConfig }),
  };
  if (Object.keys(generationConfig).length > 0) {
    requestBody.generationConfig = generationConfig;
  }
  
  const wrapped: any = {
    model,
    request: requestBody,
  };
  
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${apiKey}`,
    'User-Agent': 'google-api-nodejs-client/9.15.1',
    'X-Goog-Api-Client': 'gl-node/22.17.0',
    'Client-Metadata': 'ideType=IDE_UNSPECIFIED,platform=PLATFORM_UNSPECIFIED,pluginType=GEMINI',
  };

  const response = await fetchWithRetry(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(wrapped),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.error?.message || `Google OAuth API error: ${response.status}`);
  }

  const data = await response.json();
  const candidates = data.response?.candidates || data.candidates;
  return candidates?.[0]?.content?.parts?.[0]?.text || '';
}

// Command Code custom generation using /alpha/generate
async function commandCodeGenerate(
  apiKey: string,
  systemPrompt: string,
  userPrompt: string,
  model: string = 'deepseek/deepseek-v4-flash',
  options: GenerationOptions = {}
): Promise<string> {
  const url = 'https://api.commandcode.ai/alpha/generate';
  const response = await fetchWithRetry(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
      'x-command-code-version': '0.26.8',
    },
    body: JSON.stringify({
      config: {},
      memory: '',
      taste: '',
      skills: '',
      params: {
        stream: false,
        max_tokens: options.maxTokens ?? 4096,
        temperature: options.temperature ?? 0.3,
        messages: [
          { role: 'user', content: `${systemPrompt}\n\n${userPrompt}` }
        ],
        model,
        tools: [],
      },
      threadId: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).substring(2),
    }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.error?.message || `Command Code API error: ${response.status}`);
  }

  const rawText = await response.text();
  let text = '';
  const lines = rawText.split('\n');
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    let dataStr = trimmed;
    if (trimmed.startsWith('data: ')) {
      dataStr = trimmed.slice(6);
    } else if (trimmed.startsWith('data:')) {
      dataStr = trimmed.slice(5);
    }
    if (dataStr === '[DONE]') continue;
    try {
      const d = JSON.parse(dataStr);
      if (d.type === 'text-delta' && d.text) {
        text += d.text;
      }
    } catch {}
  }
  return text;
}

// ==================== MAIN GENERATION FUNCTION ====================

const CLI_RUNTIME_REQUIRED_MESSAGE =
  'CLI-runner providers (claude-code, codex) require the server runtime. ' +
  'Import generateWithProvider from "@/lib/server/providers-runtime" in server-only code.';

// OpenCode Go rejects requests without a per-conversation session id
// (400 MissingSessionID). Each humanize call is its own conversation.
function openCodeGoHeaders(): Record<string, string> {
  return { 'x-opencode-session': globalThis.crypto.randomUUID() };
}

export async function generateWithProvider(
  provider: ModelProvider,
  apiKey: string,
  systemPrompt: string,
  userPrompt: string,
  options: GenerationOptions = {}
): Promise<string> {
  const providerConfig = getProvider(provider);
  if (!providerConfig) {
    throw new Error(`Unknown provider: ${provider}`);
  }

  const model = options.model || providerConfig.defaultModel;
  const fullUserPrompt = `Text to humanize:\n\n${userPrompt}`;
  const extras = hostReasoningParams(provider, model);

  switch (provider) {
    case 'pro-academic': {
      const invResult = await runAcademicInversion(userPrompt, { style: options.style });
      return invResult.text;
    }

    case 'gemini':
      return geminiGenerate(apiKey, systemPrompt, userPrompt, model, options);

    case 'claude':
      return claudeGenerate(apiKey, systemPrompt, fullUserPrompt, model, options);

    case 'cohere':
      return cohereGenerate(apiKey, systemPrompt, fullUserPrompt, model, options);

    case 'huggingface':
      return openAICompatibleGenerate(
        'https://router.huggingface.co/v1/chat/completions',
        apiKey, systemPrompt, fullUserPrompt, model, options, extras
      );

    case 'openai':
      return openAICompatibleGenerate(
        'https://api.openai.com/v1/chat/completions',
        apiKey, systemPrompt, fullUserPrompt, model, options, extras
      );

    case 'groq':
      return openAICompatibleGenerate(
        'https://api.groq.com/openai/v1/chat/completions',
        apiKey, systemPrompt, fullUserPrompt, model, options, extras
      );

    case 'mistral':
      return openAICompatibleGenerate(
        'https://api.mistral.ai/v1/chat/completions',
        apiKey, systemPrompt, fullUserPrompt, model, options, extras
      );

    case 'together':
      return openAICompatibleGenerate(
        'https://api.together.xyz/v1/chat/completions',
        apiKey, systemPrompt, fullUserPrompt, model, options, extras
      );

    case 'openrouter':
      return openAICompatibleGenerate(
        'https://openrouter.ai/api/v1/chat/completions',
        apiKey, systemPrompt, fullUserPrompt, model, options, extras
      );

    case 'cerebras':
      return openAICompatibleGenerate(
        'https://api.cerebras.ai/v1/chat/completions',
        apiKey, systemPrompt, fullUserPrompt, model, options, extras
      );

    case 'deepinfra':
      return openAICompatibleGenerate(
        'https://api.deepinfra.com/v1/openai/chat/completions',
        apiKey, systemPrompt, fullUserPrompt, model, options, extras
      );

    case 'cloudflare': {
      const accountId = apiKey.split(':')[0];
      const apiToken = apiKey.split(':')[1] || apiKey;
      // Validate accountId format to prevent SSRF
      if (!/^[a-f0-9]{32}$/i.test(accountId)) {
        throw new Error('Invalid Cloudflare account ID format. Expected 32-character hexadecimal string.');
      }
      // Model ids look like "@cf/meta/llama-3.3-70b-instruct-fp8-fast".
      if (!/^@?[a-zA-Z0-9._-]+(?:\/[a-zA-Z0-9._-]+)*$/.test(model)) {
        throw new Error('Invalid Cloudflare model format.');
      }
      return openAICompatibleGenerate(
        `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/v1/chat/completions`,
        apiToken, systemPrompt, fullUserPrompt, model, options, extras
      );
    }

    case 'zai':
      return openAICompatibleGenerate(
        'https://api.z.ai/api/paas/v4/chat/completions',
        apiKey, systemPrompt, fullUserPrompt, model, options, extras
      );

    case 'opencode-zen':
      return openAICompatibleGenerate(
        'https://opencode.ai/inference/openai/v1/chat/completions',
        apiKey, systemPrompt, fullUserPrompt, model, options, extras
      );

    case 'opencode-go':
      return openAICompatibleGenerate(
        'https://opencode.ai/inference/go/openai/v1/chat/completions',
        apiKey, systemPrompt, fullUserPrompt, model, options,
        { ...extras, headers: openCodeGoHeaders() }
      );

    case 'crof':
      return openAICompatibleGenerate(
        'https://crof.ai/v1/chat/completions',
        apiKey, systemPrompt, fullUserPrompt, model, options, extras
      );

    case 'ocenza':
      return openAICompatibleGenerate(
        'https://global.ocenza.com/v1/chat/completions',
        apiKey, systemPrompt, fullUserPrompt, model, options, extras
      );

    case 'mimo':
      return openAICompatibleGenerate(
        'https://token-plan-sgp.xiaomimimo.com/v1/chat/completions',
        apiKey, systemPrompt, fullUserPrompt, model, options, extras
      );

    case 'nvidia-nim':
      return openAICompatibleGenerate(
        'https://integrate.api.nvidia.com/v1/chat/completions',
        apiKey, systemPrompt, fullUserPrompt, model, options, extras
      );

    case 'kilo-gateway':
      return openAICompatibleGenerate(
        'https://api.kilo.ai/api/gateway/chat/completions',
        apiKey, systemPrompt, fullUserPrompt, model, options, extras
      );

    case 'nous-research':
      return openAICompatibleGenerate(
        'https://inference-api.nousresearch.com/v1/chat/completions',
        apiKey, systemPrompt, fullUserPrompt, model, options, extras
      );

    case 'perplexity':
      return openAICompatibleGenerate(
        'https://api.perplexity.ai/chat/completions',
        apiKey, systemPrompt, fullUserPrompt, model, options, extras
      );

    case 'fireworks':
      return openAICompatibleGenerate(
        'https://api.fireworks.ai/inference/v1/chat/completions',
        apiKey, systemPrompt, fullUserPrompt, model, options, extras
      );

    case 'openadapter':
      return openAICompatibleGenerate(
        'https://api.openadapter.in/v1/chat/completions',
        apiKey, systemPrompt, fullUserPrompt, model, options, extras
      );

    case 'zai-coding':
      return openAICompatibleGenerate(
        'https://api.z.ai/api/coding/paas/v4/chat/completions',
        apiKey, systemPrompt, fullUserPrompt, model, options, extras
      );

    case 'codebuff':
      return openAICompatibleGenerate(
        'https://www.codebuff.com/api/v1/chat/completions',
        apiKey, systemPrompt, fullUserPrompt, model, options, extras
      );

    case 'command-code':
      return commandCodeGenerate(
        apiKey, systemPrompt, fullUserPrompt, model, options
      );

    case 'google-gemini-oauth':
      return googleOAuthGenerate(
        apiKey, systemPrompt, fullUserPrompt, model, options
      );

    case 'ollama':
      return openAICompatibleGenerate(
        'http://localhost:11434/v1/chat/completions',
        apiKey || 'ollama', systemPrompt, fullUserPrompt, model, options, extras
      );

    case 'lm-studio':
      return openAICompatibleGenerate(
        'http://127.0.0.1:1234/v1/chat/completions',
        apiKey || 'lm-studio', systemPrompt, fullUserPrompt, model, options, extras
      );

    case 'vllm':
      return openAICompatibleGenerate(
        'http://localhost:8000/v1/chat/completions',
        apiKey || 'vllm', systemPrompt, fullUserPrompt, model, options, extras
      );

    case 'opencode-zen-anthropic':
      return anthropicCompatibleGenerate(
        'https://opencode.ai/inference/anthropic/v1/messages',
        apiKey, systemPrompt, fullUserPrompt, model, options
      );

    case 'opencode-go-anthropic':
      return anthropicCompatibleGenerate(
        'https://opencode.ai/inference/go/anthropic/v1/messages',
        apiKey, systemPrompt, fullUserPrompt, model, options, openCodeGoHeaders()
      );

    case 'claude-code':
    case 'codex':
      throw new Error(CLI_RUNTIME_REQUIRED_MESSAGE);

    default:
      throw new Error(`Provider ${provider} not implemented`);
  }
}

// ==================== ALTERNATIVE GENERATION ====================

export async function generateAlternatives(
  provider: ModelProvider,
  apiKey: string,
  originalSentence: string,
  currentHumanized: string,
  systemPrompt: string,
  count: number = 3
): Promise<string[]> {
  const altPrompt = `${systemPrompt}

ORIGINAL SENTENCE: "${originalSentence}"
CURRENT HUMANIZED VERSION: "${currentHumanized}"

Provide ${count} DIFFERENT alternative humanizations of the original sentence. Make each one noticeably different from the current version and from each other while still preserving meaning.

Return ONLY the ${count} alternative sentences, one per line. No numbering, no explanations.`;

  const altMaxTokens = provider === 'groq' ? 400 : 1024;
  const result = await generateWithProvider(provider, apiKey, altPrompt, '', { temperature: 1.0, maxTokens: altMaxTokens });

  return result
    .split('\n')
    .map(line => line.replace(/^[\d\-\*\.]+\s*/, '').trim())
    .filter(line => line.length > 10 && line !== currentHumanized)
    .slice(0, count);
}

// ==================== TEST API KEY ====================

export async function validateApiKey(provider: ModelProvider, apiKey: string): Promise<{ valid: boolean; error?: string }> {
  // CLI-runner providers don't have API keys to test from the browser. The
  // server-side equivalent is testCliProvider() in lib/server/providers-runtime.
  if (isCliOnlyProvider(provider)) return { valid: false, error: 'CLI-only provider cannot be tested in browser' };
  try {
    await generateWithProvider(provider, apiKey, 'You are a test assistant.', 'Say "ok" and nothing else.', { maxTokens: 10 });
    return { valid: true };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Unknown error';
    return { valid: false, error: msg };
  }
}

export async function testApiKey(provider: ModelProvider, apiKey: string): Promise<boolean> {
  const res = await validateApiKey(provider, apiKey);
  return res.valid;
}
