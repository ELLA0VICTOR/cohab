export type ProviderId =
  | 'demo' | 'openrouter' | 'openai' | 'anthropic' | 'gemini' | 'xai' | 'groq' | 'mistral' | 'deepseek' | 'nvidia' | 'ollama' | 'custom'
  | 'cli-codex' | 'cli-claude' | 'cli-grok'

export type Panelist = {
  id: string
  name: string
  provider: ProviderId
  model: string
  lens: string
  color: string
  baseUrl?: string
}

export type PanelConfig = {
  panelists: Panelist[]
  chair: string
  ideasEach: 1 | 2
  debateRounds: 1 | 2
  revote: boolean
  rule: 'unanimous' | 'majority'
  review: boolean
}

export type Brief = {
  title: string
  question: string
  context: string
  constraints: string
}

export type Stage = 'brief' | 'research' | 'debate' | 'ballot' | 'decision'
export type Actor = string // a panelist id, 'panel' or 'you'

export type Status =
  | 'draft' | 'running' | 'pausing' | 'paused' | 'stopping' | 'stopped' | 'blocked'
  | 'agreed' | 'split' | 'decided'

export type EventKind = 'status' | 'request' | 'activity' | 'response' | 'note' | 'result' | 'error' | 'stream'

export type SessionEvent = {
  id: number
  time: string
  kind: EventKind
  stage: Stage
  actor: Actor
  title: string
  text: string
  key?: string
  status?: Status
  data?: unknown
  choice?: string
  checkpoint?: string
}

export type Claim = {
  claim: string
  url: string
  date: string
  establishes: string
  uncertainty: string
  kind: 'verified' | 'inference'
}

export type Pitch = { title: string; pitch: string; author: string }

export type Ballot = {
  choice: string
  backup: string
  reason: string
  blocker: string
  scores?: Record<string, string | number | Record<string, string | number>>
  sensitivity?: string
}

export type Decision = {
  choice?: string
  decidedBy?: 'you'
  ballots: Record<string, Ballot>
  pitches: Record<string, Pitch>
}

export type RunMode = 'live' | 'replay'

export type Snapshot = {
  id: string
  mode: RunMode
  created: string
  brief: Brief
  panel: PanelConfig
  status: Status
  events: SessionEvent[]
  source?: string
}

export const stageOrder: Stage[] = ['brief', 'research', 'debate', 'ballot', 'decision']

export const stageLabels: Record<Stage, string> = {
  brief: 'Brief', research: 'Research', debate: 'Cross-examine', ballot: 'Ballot', decision: 'Decision',
}

export const statusLabels: Record<Status, string> = {
  draft: 'Draft', running: 'Running', pausing: 'Pause queued', paused: 'Paused for review', stopping: 'Stopping',
  stopped: 'Stopped', blocked: 'Needs attention', agreed: 'Agreement', split: 'Panel split', decided: 'Your call',
}
