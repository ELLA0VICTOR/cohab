// The demo panel: lets anyone run Cohab with no key, on the server's free NVIDIA key.
// Used by the hosted function (api/demo/chat/completions.ts) and by the local dev server.
// It accepts only the models below, so the key can't be used for anything else.

export const demoModels = [
  'nvidia/nemotron-3-ultra-550b-a55b',
  'mistralai/mistral-large-4-1t-a52b',
  'z-ai/glm-5.3-flash',
]

const UPSTREAM = 'https://integrate.api.nvidia.com/v1'
const MAX_PROMPT = 400_000

const error = (status: number, message: string) =>
  new Response(JSON.stringify({ error: { message } }), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })

export async function demoProxy(value: unknown, rawKey: string | undefined, upstream = UPSTREAM): Promise<Response> {
  const key = rawKey?.trim().replace(/^["']|["']$/g, '')
  if (!key) return error(503, 'The demo panel is not set up on this server. Use your own key instead.')
  if (!value || typeof value !== 'object') return error(400, 'Send a JSON request.')
  const { model, messages } = value as { model?: unknown; messages?: unknown }
  if (typeof model !== 'string' || !demoModels.includes(model)) return error(400, `The demo panel runs only these models: ${demoModels.join(', ')}.`)
  if (!Array.isArray(messages) || !messages.length) return error(400, 'The prompt is empty.')
  const clean = messages.map((message) => ({ role: (message as { role?: unknown }).role === 'system' ? 'system' : 'user', content: String((message as { content?: unknown }).content ?? '') }))
  if (clean.reduce((total, message) => total + message.content.length, 0) > MAX_PROMPT) return error(413, 'The prompt is too long for the demo panel.')

  let response: Response
  try {
    response = await fetch(`${upstream}/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Accept: 'text/event-stream' },
      body: JSON.stringify({ model, messages: clean, stream: true, max_tokens: 8192 }),
    })
  } catch {
    return error(502, 'Could not reach NVIDIA. Try again in a moment.')
  }
  if (!response.ok) {
    const status = response.status === 401 || response.status === 403 ? 503 : response.status
    const message = status === 429 ? 'The demo panel is busy (rate limit). Wait a minute and press Resume, or use your own key.'
      : status === 503 ? `The demo key was refused by NVIDIA (${response.status}${key.startsWith('nvapi-') ? '' : ', and it does not look like an nvapi- key'}). Use your own key instead.`
      : `NVIDIA returned ${response.status}.`
    return error(status, message)
  }
  return new Response(response.body, { status: 200, headers: { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store' } })
}
