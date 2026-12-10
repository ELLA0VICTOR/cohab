import { spawn, spawnSync } from 'node:child_process'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { loadEnv, type Plugin } from 'vite'
import { demoProxy } from './demo.ts'

// Local-only bridge: lets the browser engine use the Codex, Claude and Grok CLIs with their saved sign-ins.
// It only exists under `vite` / `vite preview` on this machine; the hosted build has no server at all.

class RequestError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

function send(res: ServerResponse, status: number, value: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(value))
}

async function body(req: IncomingMessage) {
  if (!req.headers['content-type']?.startsWith('application/json')) throw new RequestError(415, 'Send a JSON request.')
  let raw = ''
  for await (const chunk of req) {
    raw += chunk
    if (raw.length > 600_000) throw new RequestError(413, 'The prompt is too long.')
  }
  try {
    const value: unknown = JSON.parse(raw)
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error()
    return value as Record<string, unknown>
  } catch {
    throw new RequestError(400, 'Invalid JSON request.')
  }
}

export function cohab(): Plugin {
  let root = process.cwd()
  let env: Record<string, string> = {}
  let clis: string[] | null = null
  const python = () => process.env.COHAB_PYTHON || 'python'
  const script = () => join(root, 'hackathon-relay', 'complete.py')
  const running = new Set<number>()

  function probe() {
    if (clis) return clis
    const result = spawnSync(python(), [script(), '--probe'], { cwd: root, windowsHide: true, encoding: 'utf8', timeout: 20_000 })
    try {
      clis = (JSON.parse(String(result.stdout ?? '').trim().split('\n').at(-1) || '{}') as { clis?: string[] }).clis ?? []
    } catch {
      clis = []
    }
    return clis
  }

  function kill(pid: number) {
    // The CLI is a grandchild of Python; on Windows only a tree kill reaches it.
    if (process.platform === 'win32') spawn('taskkill', ['/pid', String(pid), '/T', '/F'], { windowsHide: true })
    else process.kill(pid, 'SIGTERM')
  }

  async function handle(req: IncomingMessage, res: ServerResponse) {
    const host = req.headers.host ?? ''
    const origin = req.headers.origin
    if (!/^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(host) ||
        (origin && origin !== `http://${host}` && origin !== `https://${host}`)) {
      throw new RequestError(403, 'Open Cohab through its local address.')
    }
    const { pathname } = new URL(req.url ?? '/', 'http://localhost')
    if (pathname === '/api/health' && req.method === 'GET') return send(res, 200, { online: true, clis: probe() })
    if (pathname === '/api/complete' && req.method === 'POST') {
      const value = await body(req)
      const cli = String(value.cli)
      if (!['codex', 'claude', 'grok'].includes(cli)) throw new RequestError(400, 'Unknown CLI.')
      if (typeof value.prompt !== 'string' || !value.prompt.trim()) throw new RequestError(400, 'The prompt is empty.')
      if (running.size >= 8) throw new RequestError(429, 'Too many CLI calls at once.')
      const worker = spawn(python(), ['-u', script()], { cwd: root, windowsHide: true, stdio: 'pipe' })
      if (worker.pid) running.add(worker.pid)
      res.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store' })
      worker.stdin.on('error', () => undefined)
      worker.stdin.end(JSON.stringify({ cli, prompt: value.prompt, search: value.search === true, model: typeof value.model === 'string' ? value.model : '' }) + '\n')
      createInterface({ input: worker.stdout }).on('line', (line) => {
        if (line.startsWith('{') && !res.destroyed) res.write(line + '\n')
      })
      worker.stderr.resume()
      worker.on('error', () => {
        if (!res.destroyed) res.end(JSON.stringify({ type: 'error', message: 'Could not start Python. Install it or set COHAB_PYTHON.' }) + '\n')
      })
      worker.on('close', () => {
        if (worker.pid) running.delete(worker.pid)
        if (!res.destroyed) res.end()
      })
      res.on('close', () => {
        if (worker.exitCode === null && worker.pid) kill(worker.pid)
      })
      return
    }
    if (pathname === '/api/demo/chat/completions' && req.method === 'POST') {
      // Same demo panel as the hosted function; the key comes from .env.local (NVIDIA_API_KEY).
      const response = await demoProxy(await body(req), env.NVIDIA_API_KEY, env.COHAB_DEMO_UPSTREAM || undefined)
      res.writeHead(response.status, Object.fromEntries(response.headers))
      if (response.body) for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) res.write(chunk)
      return res.end()
    }
    throw new RequestError(404, 'Route not found.')
  }

  function middleware(req: IncomingMessage, res: ServerResponse, next: () => void) {
    if (!req.url?.startsWith('/api/')) return next()
    void handle(req, res).catch((error: unknown) => {
      if (res.headersSent) return res.end()
      if (error instanceof RequestError) return send(res, error.status, { error: error.message })
      return send(res, 500, { error: 'The local relay could not complete the request.' })
    })
  }

  return {
    name: 'cohab-local-relay',
    configResolved(config) { root = config.root; env = loadEnv(config.mode, config.root, '') },
    configureServer(server) { server.middlewares.use(middleware) },
    configurePreviewServer(server) { server.middlewares.use(middleware) },
  }
}
