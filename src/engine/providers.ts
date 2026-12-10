import type { Panelist, ProviderId } from './types'

export type ProviderPreset = {
  id: ProviderId
  label: string
  short?: string
  kind: 'openai' | 'anthropic' | 'cli'
  baseUrl: string
  model: string
  needsKey: boolean
  keyHint?: string
  note?: string
}

// Every preset except Anthropic and the local CLIs speaks the OpenAI chat-completions format.
// Model IDs are editable: providers rename models often, so the default is only a starting point.
export const presets: ProviderPreset[] = [
  { id: 'demo', label: 'Cohab demo (no key needed)', short: 'Cohab demo', kind: 'openai', baseUrl: '/api/demo', model: 'nvidia/nemotron-3-ultra-550b-a55b', needsKey: false, note: 'Runs free on Cohab\'s own NVIDIA key, so anyone can try a live panel. Model IDs: nvidia/nemotron-3-ultra-550b-a55b, mistralai/mistral-large-4-1t-a52b or moonshotai/kimi-k3.1-pro. Shared and rate-limited; add your own key for heavy use.' },
  { id: 'openrouter', label: 'OpenRouter', kind: 'openai', baseUrl: 'https://openrouter.ai/api/v1', model: 'nvidia/nemotron-3-ultra-550b-a55b:free', needsKey: true, keyHint: 'sk-or-…', note: 'Create a free key at openrouter.ai/keys. One key covers every OpenRouter model; IDs ending in :free cost nothing but are rate-limited.' },
  { id: 'openai', label: 'OpenAI', kind: 'openai', baseUrl: 'https://api.openai.com/v1', model: 'gpt-5-mini', needsKey: true, keyHint: 'sk-…' },
  { id: 'anthropic', label: 'Anthropic', kind: 'anthropic', baseUrl: 'https://api.anthropic.com/v1', model: 'claude-sonnet-5-5', needsKey: true, keyHint: 'sk-ant-…' },
  { id: 'gemini', label: 'Google Gemini', short: 'Gemini', kind: 'openai', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-2.5-flash', needsKey: true, keyHint: 'AIza…', note: 'Google AI Studio offers a free tier.' },
  { id: 'xai', label: 'xAI Grok', short: 'xAI', kind: 'openai', baseUrl: 'https://api.x.ai/v1', model: 'grok-4', needsKey: true, keyHint: 'xai-…' },
  { id: 'groq', label: 'Groq', kind: 'openai', baseUrl: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile', needsKey: true, keyHint: 'gsk_…', note: 'Free tier with rate limits.' },
  { id: 'mistral', label: 'Mistral', kind: 'openai', baseUrl: 'https://api.mistral.ai/v1', model: 'mistral-large-latest', needsKey: true },
  { id: 'deepseek', label: 'DeepSeek', kind: 'openai', baseUrl: 'https://api.deepseek.com', model: 'deepseek-chat', needsKey: true },
  { id: 'nvidia', label: 'NVIDIA NIM', short: 'NVIDIA', kind: 'openai', baseUrl: 'https://integrate.api.nvidia.com/v1', model: 'nvidia/nemotron-3-ultra-550b-a55b', needsKey: true, keyHint: 'nvapi-…', note: 'Keys from build.nvidia.com. NVIDIA may refuse calls made straight from a browser; if Test connection fails, run this model through OpenRouter instead.' },
  { id: 'ollama', label: 'Ollama (local)', short: 'Ollama', kind: 'openai', baseUrl: 'http://localhost:11434/v1', model: 'llama3.2', needsKey: false, note: 'Start Ollama with OLLAMA_ORIGINS set to this page\'s origin.' },
  { id: 'custom', label: 'Any OpenAI-compatible API', short: 'Custom API', kind: 'openai', baseUrl: '', model: '', needsKey: false, note: 'LM Studio, vLLM, Together, Fireworks, a proxy, or anything else that serves /chat/completions.' },
  { id: 'cli-codex', label: 'Codex CLI (signed in)', short: 'Codex CLI', kind: 'cli', baseUrl: '', model: 'default', needsKey: false, note: 'Runs through the local relay with your saved sign-in. Can search the web.' },
  { id: 'cli-claude', label: 'Claude Code CLI (signed in)', short: 'Claude CLI', kind: 'cli', baseUrl: '', model: 'default', needsKey: false, note: 'Runs through the local relay with your saved sign-in. Can search the web.' },
  { id: 'cli-grok', label: 'Grok CLI (signed in)', short: 'Grok CLI', kind: 'cli', baseUrl: '', model: 'default', needsKey: false, note: 'Runs through the local relay with your saved sign-in. Can search the web.' },
]

export const presetFor = (id: ProviderId) => presets.find((preset) => preset.id === id) ?? presets[0]

export const palette = ['#5cc8b6', '#ee9775', '#a79bf2', '#ddbe63', '#6db2f0', '#eb8fb8', '#a8cf6a', '#9aa6b8']

export type CallOptions = {
  panelist: Panelist
  prompt: string
  key: string
  search: boolean
  signal: AbortSignal
  onText: (total: string) => void
  onActivity: (label: string, detail: string) => void
}

export class ProviderError extends Error {}

async function failure(response: Response, label: string) {
  let detail = ''
  try {
    const body = await response.json() as { error?: { message?: string } | string; message?: string }
    detail = typeof body.error === 'string' ? body.error : body.error?.message ?? body.message ?? ''
  } catch {
    detail = response.statusText
  }
  const hint = response.status === 401 || response.status === 403 ? ' Check the API key for this provider.'
    : response.status === 404 ? ' Check the model ID and base URL.'
    : response.status === 429 ? ' The provider is rate-limiting this key; wait a moment and resume.' : ''
  return new ProviderError(`${label} returned ${response.status}. ${detail.slice(0, 300)}${hint}`.trim())
}

async function* lines(response: Response) {
  const reader = response.body!.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    let index
    while ((index = buffer.indexOf('\n')) >= 0) {
      yield buffer.slice(0, index).replace(/\r$/, '')
      buffer = buffer.slice(index + 1)
    }
  }
  if (buffer.trim()) yield buffer
}

async function callOpenAI({ panelist, prompt, key, signal, onText }: CallOptions) {
  const preset = presetFor(panelist.provider)
  const base = (panelist.baseUrl || preset.baseUrl).replace(/\/+$/, '')
  if (!base) throw new ProviderError('Set a base URL for this model.')
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (key) headers.Authorization = `Bearer ${key}`
  if (panelist.provider === 'openrouter') {
    headers['HTTP-Referer'] = location.origin
    headers['X-Title'] = 'Cohab'
  }
  let response: Response
  try {
    response = await fetch(`${base}/chat/completions`, {
      method: 'POST', headers, signal,
      body: JSON.stringify({ model: panelist.model, stream: true, messages: [{ role: 'user', content: prompt }] }),
    })
  } catch (error) {
    if (signal.aborted) throw error
    throw new ProviderError(`Could not reach ${preset.short ?? preset.label}. The provider may block browser requests (CORS) or the base URL is wrong.`)
  }
  if (!response.ok) throw await failure(response, preset.short ?? preset.label)
  let text = ''
  for await (const line of lines(response)) {
    if (!line.startsWith('data:')) continue
    const data = line.slice(5).trim()
    if (data === '[DONE]') break
    try {
      const chunk = JSON.parse(data) as { choices?: { delta?: { content?: string } }[]; error?: { message?: string } }
      if (chunk.error) throw new ProviderError(chunk.error.message ?? 'The provider reported an error mid-stream.')
      const delta = chunk.choices?.[0]?.delta?.content
      if (delta) {
        text += delta
        onText(text)
      }
    } catch (error) {
      if (error instanceof ProviderError) throw error
    }
  }
  return text
}

async function callAnthropic({ panelist, prompt, key, signal, onText }: CallOptions) {
  const base = (panelist.baseUrl || presetFor('anthropic').baseUrl).replace(/\/+$/, '')
  let response: Response
  try {
    response = await fetch(`${base}/messages`, {
      method: 'POST', signal,
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({ model: panelist.model, max_tokens: 8000, stream: true, messages: [{ role: 'user', content: prompt }] }),
    })
  } catch (error) {
    if (signal.aborted) throw error
    throw new ProviderError('Could not reach the Anthropic API.')
  }
  if (!response.ok) throw await failure(response, 'Anthropic')
  let text = ''
  for await (const line of lines(response)) {
    if (!line.startsWith('data:')) continue
    try {
      const event = JSON.parse(line.slice(5)) as { type: string; delta?: { type: string; text?: string }; error?: { message?: string } }
      if (event.type === 'error') throw new ProviderError(event.error?.message ?? 'Anthropic reported an error mid-stream.')
      if (event.type === 'content_block_delta' && event.delta?.type === 'text_delta' && event.delta.text) {
        text += event.delta.text
        onText(text)
      }
    } catch (error) {
      if (error instanceof ProviderError) throw error
    }
  }
  return text
}

async function callCli({ panelist, prompt, search, signal, onText, onActivity }: CallOptions) {
  const cli = panelist.provider.replace('cli-', '')
  let response: Response
  try {
    response = await fetch('/api/complete', {
      method: 'POST', signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cli, prompt, search, model: panelist.model === 'default' ? '' : panelist.model }),
    })
  } catch (error) {
    if (signal.aborted) throw error
    throw new ProviderError('The local relay is offline. Run Cohab with npm run dev to use signed-in CLIs.')
  }
  if (!response.ok) throw await failure(response, 'The local relay')
  let reply = ''
  for await (const line of lines(response)) {
    if (!line.trim()) continue
    const event = JSON.parse(line) as { type: string; label?: string; detail?: string; text?: string; message?: string }
    if (event.type === 'activity') onActivity(event.label ?? 'Activity', event.detail ?? '')
    if (event.type === 'error') throw new ProviderError(event.message ?? 'The CLI failed.')
    if (event.type === 'reply') {
      reply = event.text ?? ''
      onText(reply)
    }
  }
  if (!reply) throw new ProviderError('The CLI finished without a readable reply.')
  return reply
}

export function complete(options: CallOptions) {
  const kind = presetFor(options.panelist.provider).kind
  if (kind === 'anthropic') return callAnthropic(options)
  if (kind === 'cli') return callCli(options)
  return callOpenAI(options)
}

export const shortLabel = (id: ProviderId) => presetFor(id).short ?? presetFor(id).label
