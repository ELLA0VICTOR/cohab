import type { IconType } from 'react-icons'
import { LuUser } from 'react-icons/lu'
import { RiGrokAiFill, RiOpenaiFill } from 'react-icons/ri'
import { SiClaude, SiDeepseek, SiGooglegemini, SiMeta, SiMistralai, SiNvidia, SiOllama, SiOpenrouter, SiQwen } from 'react-icons/si'
import type { Panelist } from '../engine/types'

type Vendor = { name: string; Icon: IconType; color: string }

const vendors: Record<string, Vendor> = {
  openai: { name: 'OpenAI', Icon: RiOpenaiFill, color: '#e6e8eb' },
  anthropic: { name: 'Anthropic', Icon: SiClaude, color: '#d97757' },
  xai: { name: 'xAI', Icon: RiGrokAiFill, color: '#e6e8eb' },
  google: { name: 'Google', Icon: SiGooglegemini, color: '#8ab4f8' },
  nvidia: { name: 'NVIDIA', Icon: SiNvidia, color: '#76b900' },
  meta: { name: 'Meta', Icon: SiMeta, color: '#4a8ff7' },
  mistral: { name: 'Mistral', Icon: SiMistralai, color: '#fa520f' },
  deepseek: { name: 'DeepSeek', Icon: SiDeepseek, color: '#6f8cff' },
  qwen: { name: 'Qwen', Icon: SiQwen, color: '#8b7cf6' },
  ollama: { name: 'Ollama', Icon: SiOllama, color: '#e6e8eb' },
  openrouter: { name: 'OpenRouter', Icon: SiOpenrouter, color: '#e6e8eb' },
}

/** Works out whose model this is from the provider and the model ID, e.g. openrouter + google/gemma-4 is Google. */
export function vendorOf(member: Pick<Panelist, 'provider' | 'model'>): Vendor | null {
  const direct: Partial<Record<string, string>> = {
    'cli-codex': 'openai', 'cli-claude': 'anthropic', 'cli-grok': 'xai', openai: 'openai', anthropic: 'anthropic',
    xai: 'xai', gemini: 'google', mistral: 'mistral', deepseek: 'deepseek', nvidia: 'nvidia',
  }
  if (direct[member.provider]) return vendors[direct[member.provider]!]
  const model = member.model.toLowerCase()
  const rules: [RegExp, string][] = [
    [/^openai\/|gpt|^o\d/, 'openai'], [/anthropic|claude/, 'anthropic'], [/x-ai|grok/, 'xai'],
    [/google|gemini|gemma/, 'google'], [/nvidia|nemotron/, 'nvidia'], [/meta|llama|muse/, 'meta'],
    [/mistral|mixtral|codestral/, 'mistral'], [/deepseek/, 'deepseek'], [/qwen|qwq/, 'qwen'], [/^openrouter\//, 'openrouter'],
  ]
  const hit = rules.find(([pattern]) => pattern.test(model))
  if (hit) return vendors[hit[1]]
  return member.provider === 'ollama' ? vendors.ollama : null
}

export function initials(name: string) {
  return (name.trim()[0] ?? '?').toUpperCase()
}

/** The model's own logo on a quiet tile. Falls back to a plain initial for unknown vendors. */
export function ModelMark({ member, size = 20 }: { member?: Pick<Panelist, 'name' | 'provider' | 'model'> | null; size?: number }) {
  const vendor = member ? vendorOf(member) : null
  return (
    <span className="mark" style={{ width: size, height: size }} title={vendor?.name}>
      {vendor ? <vendor.Icon size={Math.round(size * 0.58)} color={vendor.color} />
        : <span className="mark-initial" style={{ fontSize: Math.round(size * 0.5) }}>{member ? initials(member.name) : '?'}</span>}
    </span>
  )
}

export function PanelMark({ size = 20 }: { size?: number }) {
  return <span className="mark" style={{ width: size, height: size }}><Logo size={Math.round(size * 0.62)} bare /></span>
}

export function YouMark({ size = 20 }: { size?: number }) {
  return <span className="mark you" style={{ width: size, height: size }}><LuUser size={Math.round(size * 0.56)} /></span>
}

/** Cohab: several independent lines converging on one point. */
export function Logo({ size = 22, bare = false }: { size?: number; bare?: boolean }) {
  const ink = bare ? '#a3a9b2' : '#0b0c0e'
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      {!bare && <rect width="24" height="24" rx="6.5" fill="#e6e8eb" />}
      <path d="M6 6.5c4.5 0 5 5.5 11 5.5M6 17.5c4.5 0 5-5.5 11-5.5M6 12h11" stroke={ink} strokeWidth={bare ? 1.8 : 1.6} fill="none" strokeLinecap="round" />
      <circle cx="6" cy="6.5" r="1.7" fill={ink} /><circle cx="6" cy="12" r="1.7" fill={ink} /><circle cx="6" cy="17.5" r="1.7" fill={ink} />
      <circle cx="17.6" cy="12" r="2.4" fill={ink} />
    </svg>
  )
}

/** Decision glyph: three lines merging into one. Replaces the generic gavel. */
export function MergeGlyph({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" aria-hidden="true">
      <path d="M2 3.5c3.5 0 3.5 4.5 7 4.5M2 12.5c3.5 0 3.5-4.5 7-4.5M2 8h12" />
      <path d="m11.5 5.5 2.5 2.5-2.5 2.5" />
    </svg>
  )
}
