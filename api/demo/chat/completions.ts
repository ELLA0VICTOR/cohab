// Vercel function: the hosted demo panel. The key lives in the NVIDIA_API_KEY environment variable.
import { demoProxy } from '../../../server/demo'

export const config = { runtime: 'edge' }

export default async function handler(request: Request) {
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 })
  const origin = request.headers.get('origin')
  if (origin && new URL(origin).host !== new URL(request.url).host) return new Response('Forbidden', { status: 403 })
  let value: unknown
  try {
    value = await request.json()
  } catch {
    value = null
  }
  return demoProxy(value, process.env.NVIDIA_API_KEY)
}
