import { palette } from './engine/providers'
import type { Brief, PanelConfig, Panelist, ProviderId, Snapshot } from './engine/types'

const RUNS = 'cohab.runs.v2'
const DRAFT = 'cohab.draft.v2'
const KEYS = 'cohab.keys'

export const lenses = [
  'Rules, judging criteria and weights, hard requirements and deadlines; what past winners did.',
  'Real users and recurring problems: issue trackers, forums, docs; what existing products still fail at.',
  'The required technology and sponsor priorities; what a judge will look for in the first minute.',
  'Feasibility: the smallest buildable version, the riskiest assumption and how to test it on day one.',
  'The contrarian: find the flaw in the obvious idea and the underserved angle nobody else will pick.',
]

let counter = 0
export const newId = (name: string) => `${name.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 10) || 'model'}${Date.now().toString(36).slice(-3)}${counter++}`

export function makePanelist(provider: ProviderId, model: string, name: string, index: number): Panelist {
  return { id: newId(name), name, provider, model, lens: lenses[index % lenses.length], color: palette[index % palette.length] }
}

export function defaultPanel(clis: string[]): PanelConfig {
  const panelists = clis.length >= 2
    ? clis.map((cli, index) => ({ ...makePanelist(`cli-${cli}` as ProviderId, 'default', cli[0].toUpperCase() + cli.slice(1), index), id: cli }))
    : [
        // Free OpenRouter models from three vendors (checked on openrouter.ai/models?max_price=0, 10 Dec 2026).
        makePanelist('openrouter', 'nvidia/nemotron-3-ultra-550b-a55b:free', 'Nemotron', 0),
        makePanelist('openrouter', 'google/gemma-4-31b-it:free', 'Gemma', 1),
        makePanelist('openrouter', 'meta/muse-ember-1.1:free', 'Muse', 2),
      ]
  return { panelists, chair: panelists[0].id, ideasEach: 1, debateRounds: 1, revote: true, rule: 'unanimous', review: true }
}

export const emptyBrief: Brief = {
  title: '',
  question: 'Which project should I build to win this hackathon?',
  context: '',
  constraints: '',
}

export function loadDraft(): { brief: Brief; panel: PanelConfig } | null {
  try {
    const value = JSON.parse(localStorage.getItem(DRAFT) ?? 'null')
    return value?.panel?.panelists?.length ? value : null
  } catch {
    return null
  }
}

export function saveDraft(draft: { brief: Brief; panel: PanelConfig }) {
  localStorage.setItem(DRAFT, JSON.stringify(draft))
}

export function loadRuns(): Snapshot[] {
  try {
    return JSON.parse(localStorage.getItem(RUNS) ?? '[]')
  } catch {
    return []
  }
}

export function saveRun(run: Snapshot) {
  let runs = [run, ...loadRuns().filter((item) => item.id !== run.id)]
  // Browser storage is small. Drop the oldest sessions until this one fits.
  for (;;) {
    try {
      localStorage.setItem(RUNS, JSON.stringify(runs))
      return
    } catch {
      if (runs.length <= 1) return
      runs = runs.slice(0, -1)
    }
  }
}

export function deleteRun(id: string) {
  localStorage.setItem(RUNS, JSON.stringify(loadRuns().filter((item) => item.id !== id)))
}

// API keys never leave this browser except in requests to the provider they belong to.
// They live in sessionStorage unless the user asks to remember them on this device.
export function loadKeys(): Record<string, string> {
  try {
    return { ...JSON.parse(localStorage.getItem(KEYS) ?? '{}'), ...JSON.parse(sessionStorage.getItem(KEYS) ?? '{}') }
  } catch {
    return {}
  }
}

export function saveKeys(keys: Record<string, string>, remember: boolean) {
  sessionStorage.setItem(KEYS, JSON.stringify(keys))
  if (remember) localStorage.setItem(KEYS, JSON.stringify(keys))
  else localStorage.removeItem(KEYS)
}

export const rememberingKeys = () => !!localStorage.getItem(KEYS)
